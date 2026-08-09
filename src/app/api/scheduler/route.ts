import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { v4 as uuidv4 } from 'uuid';
import FacebookApiService from '@/lib/facebook-api';

// Jakarta timezone helpers
function getJakartaNow(): Date {
  const now = new Date();
  const jakartaTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
  return jakartaTime;
}

function getJakartaTimeString(): string {
  const now = getJakartaNow();
  return now.toTimeString().slice(0, 5); // "HH:MM" format
}

function getJakartaDayName(): string {
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return days[getJakartaNow().getDay()];
}

// GET - Get user's schedulers
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const { data: schedulers, error } = await supabaseAdmin
      .from('campaign_schedulers')
      .select(`
        *,
        ad_accounts (
          id,
          fb_account_id,
          name,
          currency
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching schedulers:', error);
      return NextResponse.json({ error: 'Failed to fetch schedulers' }, { status: 500 });
    }

    // Get campaign names for each scheduler
    const schedulersWithCampaigns = await Promise.all((schedulers || []).map(async (scheduler) => {
      if (!scheduler.campaign_ids || scheduler.campaign_ids.length === 0) {
        return { ...scheduler, campaign_names: [] };
      }

      // Get campaign names from campaigns table
      const { data: campaigns } = await supabaseAdmin
        .from('campaigns')
        .select('fb_campaign_id, name, status')
        .in('fb_campaign_id', scheduler.campaign_ids);

      return {
        ...scheduler,
        campaign_names: campaigns || []
      };
    }));

    return NextResponse.json({ 
      schedulers: schedulersWithCampaigns,
      jakartaTime: getJakartaTimeString(),
      jakartaDay: getJakartaDayName()
    }, { status: 200 });
  } catch (error) {
    console.error('Get schedulers error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create new scheduler
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    console.log('[Scheduler] Create request body:', JSON.stringify(body, null, 2));
    
    const { 
      userId, 
      adAccountId, 
      name,
      campaigns,
      onTime,
      offTime,
      activeDays,
      isEnabled
    } = body;

    if (!userId || !adAccountId || !campaigns || campaigns.length === 0) {
      console.error('[Scheduler] Missing required fields:', { 
        userId: !!userId, 
        adAccountId: !!adAccountId, 
        campaigns: campaigns?.length || 0 
      });
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Validate times
    if (!onTime || !offTime) {
      return NextResponse.json({ error: 'ON time and OFF time are required' }, { status: 400 });
    }

    // Validate active days
    if (!activeDays || activeDays.length === 0) {
      return NextResponse.json({ error: 'At least one active day is required' }, { status: 400 });
    }

    const schedulerData = {
      id: uuidv4(),
      user_id: userId,
      ad_account_id: adAccountId,
      name: name || `Scheduler ${new Date().toLocaleDateString('id-ID')}`,
      campaign_ids: campaigns.map((c: any) => c.fbCampaignId),
      on_time: onTime,
      off_time: offTime,
      active_days: activeDays,
      is_enabled: isEnabled ?? true,
    };

    const { data: scheduler, error: createError } = await supabaseAdmin
      .from('campaign_schedulers')
      .insert(schedulerData)
      .select()
      .single();

    if (createError) {
      console.error('[Scheduler] Error creating scheduler:', createError);
      return NextResponse.json({ error: 'Failed to create scheduler: ' + createError.message }, { status: 500 });
    }
    
    console.log('[Scheduler] Successfully created scheduler:', scheduler.id);

    return NextResponse.json({ scheduler }, { status: 200 });
  } catch (error) {
    console.error('[Scheduler] Create scheduler error:', error);
    return NextResponse.json({ error: 'Internal server error: ' + (error as Error).message }, { status: 500 });
  }
}

// PUT - Update scheduler
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      schedulerId, 
      name,
      campaigns,
      onTime,
      offTime,
      activeDays,
      isEnabled
    } = body;

    if (!schedulerId) {
      return NextResponse.json({ error: 'Scheduler ID required' }, { status: 400 });
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (campaigns !== undefined) updateData.campaign_ids = campaigns.map((c: any) => c.fbCampaignId);
    if (onTime !== undefined) updateData.on_time = onTime;
    if (offTime !== undefined) updateData.off_time = offTime;
    if (activeDays !== undefined) updateData.active_days = activeDays;
    if (isEnabled !== undefined) updateData.is_enabled = isEnabled;
    updateData.updated_at = new Date().toISOString();

    if (Object.keys(updateData).length === 1) { // Only updated_at
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const { data: scheduler, error: updateError } = await supabaseAdmin
      .from('campaign_schedulers')
      .update(updateData)
      .eq('id', schedulerId)
      .select()
      .single();

    if (updateError) {
      console.error('Error updating scheduler:', updateError);
      return NextResponse.json({ error: 'Failed to update scheduler' }, { status: 500 });
    }

    return NextResponse.json({ scheduler }, { status: 200 });
  } catch (error) {
    console.error('Update scheduler error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete scheduler
export async function DELETE(request: NextRequest) {
  try {
    const schedulerId = request.nextUrl.searchParams.get('schedulerId');
    
    if (!schedulerId) {
      return NextResponse.json({ error: 'Scheduler ID required' }, { status: 400 });
    }

    const { error: deleteError } = await supabaseAdmin
      .from('campaign_schedulers')
      .delete()
      .eq('id', schedulerId);

    if (deleteError) {
      console.error('Error deleting scheduler:', deleteError);
      return NextResponse.json({ error: 'Failed to delete scheduler' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Delete scheduler error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
 
