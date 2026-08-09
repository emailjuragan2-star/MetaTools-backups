import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';
import { v4 as uuidv4 } from 'uuid';

// GET - Get sync job status
export async function GET(request: NextRequest) {
  try {
    const jobId = request.nextUrl.searchParams.get('jobId');
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (jobId) {
      const { data: job, error } = await supabase
        .from('sync_jobs')
        .select('*')
        .eq('id', jobId)
        .single();

      if (error) {
        return NextResponse.json({ error: 'Job not found' }, { status: 404 });
      }

      return NextResponse.json({ job }, { status: 200 });
    }

    if (userId) {
      const { data: jobs, error } = await supabase
        .from('sync_jobs')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) {
        return NextResponse.json({ error: 'Failed to fetch jobs' }, { status: 500 });
      }

      return NextResponse.json({ jobs }, { status: 200 });
    }

    return NextResponse.json({ error: 'Job ID or User ID required' }, { status: 400 });
  } catch (error) {
    console.error('Get sync job error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Start a new sync job
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, jobType, batchSize = 10, accountIds, syncSelectedOnly = false } = body;

    if (!userId || !jobType) {
      return NextResponse.json({ error: 'User ID and job type required' }, { status: 400 });
    }

    // Get user's Facebook credentials
    const { data: creds } = await supabase
      .from('fb_credentials')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (!creds) {
      return NextResponse.json({ error: 'No Facebook credentials found' }, { status: 400 });
    }

    // Get accounts to sync
    let accountsToSync: any[] = [];
    
    if (jobType === 'ad_accounts') {
      // For ad accounts sync, we don't need specific accounts
    } else if (accountIds && accountIds.length > 0) {
      const { data } = await supabase
        .from('ad_accounts')
        .select('*')
        .in('id', accountIds);
      accountsToSync = data || [];
    } else {
      // Get user's selected ad accounts only
      const { data } = await supabase
        .from('user_ad_accounts')
        .select('ad_account:ad_accounts(*)')
        .eq('user_id', userId)
        .eq('is_selected', true);
      accountsToSync = data?.map((ua: any) => ua.ad_account).filter(Boolean) || [];
    }

    // Create sync job
    const jobId = uuidv4();
    const { error: jobError } = await supabase
      .from('sync_jobs')
      .insert({
        id: jobId,
        user_id: userId,
        job_type: jobType,
        status: 'processing',
        total_items: accountsToSync.length || 1,
        processed_items: 0,
        started_at: new Date().toISOString(),
      });

    if (jobError) {
      return NextResponse.json({ error: 'Failed to create sync job' }, { status: 500 });
    }

    // Start sync in background (don't await)
    processSyncJob(jobId, userId, jobType, accountsToSync, creds, batchSize, syncSelectedOnly);

    return NextResponse.json({ 
      jobId, 
      status: 'processing',
      totalItems: accountsToSync.length 
    }, { status: 200 });
  } catch (error) {
    console.error('Start sync error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Background sync processor
async function processSyncJob(
  jobId: string, 
  userId: string, 
  jobType: string, 
  accounts: any[], 
  creds: any,
  batchSize: number,
  syncSelectedOnly: boolean = false
) {
  const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
  
  try {
    let processedItems = 0;
    const totalItems = accounts.length || 1;

    if (jobType === 'ad_accounts') {
      // Sync all ad accounts
      const fbAccounts = await fbApi.getAllAdAccounts(500);
      
      for (let i = 0; i < fbAccounts.length; i += batchSize) {
        const batch = fbAccounts.slice(i, i + batchSize);
        
        // Note: Facebook returns amount_spent, balance, spend_cap in cents (divide by 100)
                // Note: All values from Facebook are already in currency units (IDR)
        const accountsToUpsert = batch.map(acc => ({
          id: uuidv4(),
          fb_account_id: acc.id,
          name: acc.name,
          account_status: acc.account_status,
          currency: acc.currency,
          timezone_name: acc.timezone_name,
          amount_spent: parseFloat(acc.amount_spent) || 0,
          balance: parseFloat(acc.balance) || 0,
          spend_cap: acc.spend_cap ? parseFloat(acc.spend_cap) : null,
          owner_name: acc.owner,
        }));

        await supabase.from('ad_accounts').upsert(accountsToUpsert, { onConflict: 'fb_account_id' });
        
        processedItems += batch.length;
        await supabase
          .from('sync_jobs')
          .update({ processed_items: processedItems })
          .eq('id', jobId);
      }

      // Create user relations
      const { data: allAccounts } = await supabase.from('ad_accounts').select('id');
      if (allAccounts) {
        const relations = allAccounts.map(acc => ({
          id: uuidv4(),
          user_id: userId,
          ad_account_id: acc.id,
          is_selected: true,
        }));
        await supabase.from('user_ad_accounts').upsert(relations, { onConflict: 'user_id,ad_account_id', ignoreDuplicates: true });
      }
    } else if (jobType === 'campaigns' || jobType === 'full_sync') {
      // Sync campaigns for each account with today's date range for insights
      const today = new Date().toISOString().split('T')[0];
      const dateRange = { start: today, end: today };
      
      for (let i = 0; i < accounts.length; i += batchSize) {
        const batch = accounts.slice(i, i + batchSize);
        
        for (const account of batch) {
          try {
            const { campaigns } = await fbApi.getCampaigns(account.fb_account_id, 100, dateRange);
            
                        const campaignsToUpsert = campaigns.map(camp => {
              const insights = (camp as any).insights?.data?.[0] || {};
              const actions = insights.actions || [];
              const actionValues = insights.action_values || [];
              
              return {
                id: uuidv4(),
                fb_campaign_id: camp.id,
                ad_account_id: account.id,
                name: camp.name,
                status: camp.status,
                objective: camp.objective,
                // Note: daily_budget from Facebook is already in currency units (NOT cents)
                daily_budget: camp.daily_budget ? parseFloat(camp.daily_budget) : null,
                lifetime_budget: camp.lifetime_budget ? parseFloat(camp.lifetime_budget) : null,
                spent: parseFloat(insights.spend) || 0,
                impressions: parseInt(insights.impressions) || 0,
                clicks: parseInt(insights.clicks) || 0,
                reach: parseInt(insights.reach) || 0,
                purchase_count: parseInt(actions.find((a: any) => a.action_type === 'purchase')?.value) || 0,
                purchase_value: parseFloat(actionValues.find((a: any) => a.action_type === 'purchase')?.value) || 0,
                start_time: camp.start_time || null,
                stop_time: camp.stop_time || null,
              };
            });
            
            if (campaignsToUpsert.length > 0) {
              await supabase.from('campaigns').upsert(campaignsToUpsert, { onConflict: 'fb_campaign_id' });
            }
          } catch (e) {
            console.error(`Error syncing campaigns for account ${account.fb_account_id}:`, e);
          }
          
          processedItems++;
          await supabase
            .from('sync_jobs')
            .update({ processed_items: processedItems })
            .eq('id', jobId);
        }
      }
    }

    // Mark job as completed
    await supabase
      .from('sync_jobs')
      .update({
        status: 'completed',
        processed_items: totalItems,
        completed_at: new Date().toISOString(),
      })
      .eq('id', jobId);

  } catch (error) {
    console.error('Sync job error:', error);
    await supabase
      .from('sync_jobs')
      .update({
        status: 'failed',
        error_message: error instanceof Error ? error.message : 'Unknown error',
        completed_at: new Date().toISOString(),
      })
      .eq('id', jobId);
  }
}
