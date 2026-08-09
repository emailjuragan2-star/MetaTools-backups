import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';
import { v4 as uuidv4 } from 'uuid';

// GET - Get campaigns for ad account
export async function GET(request: NextRequest) {
  try {
    const adAccountId = request.nextUrl.searchParams.get('adAccountId');
    const status = request.nextUrl.searchParams.get('status') || 'all';
    
    if (!adAccountId) {
      return NextResponse.json({ error: 'Ad Account ID required' }, { status: 400 });
    }

    let query = supabase
      .from('campaigns')
      .select('*')
      .eq('ad_account_id', adAccountId)
      .order('updated_at', { ascending: false });

    if (status !== 'all') {
      query = query.eq('status', status.toUpperCase());
    }

    const { data: campaigns, error } = await query;

    if (error) {
      return NextResponse.json({ error: 'Failed to fetch campaigns' }, { status: 500 });
    }

    return NextResponse.json({ campaigns: campaigns || [] }, { status: 200 });
  } catch (error) {
    console.error('Get campaigns error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Sync campaigns from Facebook
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, adAccountId, fbAccountId } = body;

    if (!userId || !adAccountId) {
      return NextResponse.json({ error: 'User ID and Ad Account ID required' }, { status: 400 });
    }

    // Get user's Facebook credentials
    const { data: creds, error: credsError } = await supabase
      .from('fb_credentials')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (credsError || !creds) {
      return NextResponse.json({ error: 'No Facebook credentials found' }, { status: 400 });
    }

    // Get ad account's FB ID
    const { data: adAccount } = await supabase
      .from('ad_accounts')
      .select('fb_account_id')
      .eq('id', adAccountId)
      .single();

    const fbAccountIdToUse = fbAccountId || adAccount?.fb_account_id;

    if (!fbAccountIdToUse) {
      return NextResponse.json({ error: 'Ad Account FB ID not found' }, { status: 400 });
    }

    // Fetch campaigns from Facebook with today's date range for insights
    const today = new Date().toISOString().split('T')[0];
    const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
    const { campaigns: fbCampaigns, error: fbError } = await fbApi.getCampaigns(fbAccountIdToUse, 100, { start: today, end: today });

    if (fbError) {
      return NextResponse.json({ error: fbError }, { status: 400 });
    }

    // Parse insights helper
    const parseInsights = (insights: any) => {
      if (!insights || !insights.data || insights.data.length === 0) {
        return { spent: 0, impressions: 0, clicks: 0, reach: 0, purchaseCount: 0, purchaseValue: 0 };
      }
      const data = insights.data[0];
      const actions = data.actions || [];
      const actionValues = data.action_values || [];
      
      const purchase = actions.find((a: any) => a.action_type === 'purchase')?.value || 0;
      const purchaseValue = actionValues.find((a: any) => a.action_type === 'purchase')?.value || 0;
      
      return {
        spent: parseFloat(data.spend) || 0,
        impressions: parseInt(data.impressions) || 0,
        clicks: parseInt(data.clicks) || 0,
        reach: parseInt(data.reach) || 0,
        purchaseCount: parseInt(purchase) || 0,
        purchaseValue: parseFloat(purchaseValue) || 0,
      };
    };

    // Save campaigns to database
    const campaignsToUpsert = fbCampaigns.map(camp => {
      const insights = parseInsights((camp as any).insights);
      return {
        id: uuidv4(),
        fb_campaign_id: camp.id,
        ad_account_id: adAccountId,
        name: camp.name,
        status: camp.status,
        objective: camp.objective,
        daily_budget: camp.daily_budget ? parseFloat(camp.daily_budget) : null,
        lifetime_budget: camp.lifetime_budget ? parseFloat(camp.lifetime_budget) : null,
        spent: insights.spent,
        impressions: insights.impressions,
        clicks: insights.clicks,
        reach: insights.reach,
        purchase_count: insights.purchaseCount,
        purchase_value: insights.purchaseValue,
        start_time: camp.start_time || null,
        stop_time: camp.stop_time || null,
      };
    });

    const { data: campaigns, error: upsertError } = await supabase
      .from('campaigns')
      .upsert(campaignsToUpsert, { onConflict: 'fb_campaign_id' })
      .select();

    if (upsertError) {
      console.error('Upsert error:', upsertError);
      return NextResponse.json({ error: 'Failed to save campaigns' }, { status: 500 });
    }

    return NextResponse.json({ 
      campaigns,
      total: campaigns?.length || 0 
    }, { status: 200 });
  } catch (error) {
    console.error('Sync campaigns error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update campaign status or budget
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    
    // Support both fbCampaignId (direct Facebook ID) and campaignId (database ID)
    // Also support bulkUpdates for bulk operations
    const { 
      campaignId, 
      fbCampaignId, 
      status, 
      dailyBudget, 
      userId,
      bulkUpdates 
    } = body;

    // Handle bulk updates
    if (bulkUpdates && Array.isArray(bulkUpdates) && userId) {
      const { data: creds } = await supabase
        .from('fb_credentials')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (!creds) {
        return NextResponse.json({ error: 'Facebook credentials not found' }, { status: 400 });
      }

      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
      const results = [];

      for (const update of bulkUpdates) {
        const { fbCampaignId: bulkId, status: bulkStatus, dailyBudget: bulkBudget } = update;
        
        try {
          if (bulkStatus) {
            const result = await fbApi.updateCampaignStatus(bulkId, bulkStatus);
            if (!result.success) {
              results.push({ id: bulkId, error: result.error });
              continue;
            }
          }
          
          if (bulkBudget !== undefined) {
            const result = await fbApi.updateCampaignBudget(bulkId, bulkBudget);
            if (!result.success) {
              results.push({ id: bulkId, error: result.error });
              continue;
            }
          }
          
          // Update local database
          await supabase
            .from('campaigns')
            .update({
              ...(bulkStatus && { status: bulkStatus }),
              ...(bulkBudget !== undefined && { daily_budget: bulkBudget }),
            })
            .eq('fb_campaign_id', bulkId);
          
          results.push({ id: bulkId, success: true });
        } catch (e) {
          results.push({ id: bulkId, error: 'Failed to update' });
        }
      }

      return NextResponse.json({ success: true, results }, { status: 200 });
    }

    // Single update - use fbCampaignId directly if provided, otherwise look up from database
    const effectiveCampaignId = fbCampaignId || campaignId;
    
    if (!effectiveCampaignId) {
      return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
    }

    // Get user's Facebook credentials
    const { data: creds } = await supabase
      .from('fb_credentials')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (!creds) {
      return NextResponse.json({ error: 'Facebook credentials not found' }, { status: 400 });
    }

    const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

    // If status update
    if (status) {
      const result = await fbApi.updateCampaignStatus(effectiveCampaignId, status);
      
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
    }

    // If budget update
    if (dailyBudget !== undefined) {
      const result = await fbApi.updateCampaignBudget(effectiveCampaignId, dailyBudget);
      
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
    }

    // Update local database
    const updateData: any = {};
    if (status) updateData.status = status;
    if (dailyBudget !== undefined) updateData.daily_budget = dailyBudget;

    if (Object.keys(updateData).length > 0) {
      await supabase
        .from('campaigns')
        .update(updateData)
        .eq('fb_campaign_id', effectiveCampaignId);
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Update campaign error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
