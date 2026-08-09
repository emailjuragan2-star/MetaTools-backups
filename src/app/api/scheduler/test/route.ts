import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';

// Cron secret for security
const CRON_SECRET = process.env.CRON_SECRET || 'your-secure-cron-secret';

// POST or GET - Test scheduler execution (bypass time check)
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    // Check auth
    const urlSecret = request.nextUrl.searchParams.get('secret');
    const authHeader = request.headers.get('authorization');
    const providedSecret = authHeader?.replace('Bearer ', '');
    
    if (providedSecret !== CRON_SECRET && urlSecret !== CRON_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get parameters
    const schedulerId = request.nextUrl.searchParams.get('schedulerId');
    const action = request.nextUrl.searchParams.get('action'); // 'on' or 'off'

    if (!schedulerId) {
      // List all schedulers if no ID provided
      const { data: schedulers, error } = await supabaseAdmin
        .from('campaign_schedulers')
        .select('id, name, on_time, off_time, active_days, is_enabled, campaign_ids, last_on_at, last_off_at, user_id');

      if (error) {
        return NextResponse.json({ error: 'Failed to fetch schedulers', details: error }, { status: 500 });
      }

      return NextResponse.json({
        message: 'No schedulerId provided. Here are all schedulers:',
        schedulers,
        usage: {
          turn_on: '/api/scheduler/test?schedulerId=xxx&action=on&secret=xxx',
          turn_off: '/api/scheduler/test?schedulerId=xxx&action=off&secret=xxx'
        }
      }, { status: 200 });
    }

    // Validate action
    if (action && action !== 'on' && action !== 'off') {
      return NextResponse.json({ 
        error: 'Invalid action. Use "on" or "off"' 
      }, { status: 400 });
    }

    // Get specific scheduler
    const { data: scheduler, error: fetchError } = await supabaseAdmin
      .from('campaign_schedulers')
      .select('id, name, on_time, off_time, active_days, is_enabled, campaign_ids, last_on_at, last_off_at, user_id')
      .eq('id', schedulerId)
      .single();

    if (fetchError || !scheduler) {
      return NextResponse.json({ 
        error: 'Scheduler not found', 
        schedulerId,
        details: fetchError 
      }, { status: 404 });
    }

    // Get user's Facebook credentials
    const { data: creds, error: credsError } = await supabaseAdmin
      .from('fb_credentials')
      .select('*')
      .eq('user_id', scheduler.user_id)
      .single();

    if (credsError || !creds) {
      return NextResponse.json({ 
        error: 'No Facebook credentials found for this user',
        userId: scheduler.user_id,
        details: credsError
      }, { status: 400 });
    }

    if (!creds.is_valid) {
      return NextResponse.json({ 
        error: 'Facebook credentials are not valid',
        userId: scheduler.user_id
      }, { status: 400 });
    }

    const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
    const campaignIds = scheduler.campaign_ids || [];

    if (campaignIds.length === 0) {
      return NextResponse.json({ 
        error: 'No campaigns selected in this scheduler',
        scheduler: scheduler.name
      }, { status: 400 });
    }

    const results = {
      scheduler: scheduler.name,
      action: action?.toUpperCase() || 'NONE',
      campaigns: [] as any[],
      success: 0,
      failed: 0
    };

    // If no action specified, just return scheduler info
    if (!action) {
      return NextResponse.json({
        message: 'No action specified. Add &action=on or &action=off to the URL',
        scheduler: {
          id: scheduler.id,
          name: scheduler.name,
          on_time: scheduler.on_time,
          off_time: scheduler.off_time,
          campaign_count: campaignIds.length,
          campaign_ids: campaignIds,
          is_enabled: scheduler.is_enabled,
          last_on_at: scheduler.last_on_at,
          last_off_at: scheduler.last_off_at
        },
        usage: {
          turn_on: '/api/scheduler/test?schedulerId=' + schedulerId + '&action=on&secret=xxx',
          turn_off: '/api/scheduler/test?schedulerId=' + schedulerId + '&action=off&secret=xxx'
        }
      }, { status: 200 });
    }

    // Execute action on all campaigns
    const status = action === 'on' ? 'ACTIVE' : 'PAUSED';
    
    console.log('[Scheduler Test] ' + action.toUpperCase() + ' scheduler "' + scheduler.name + '" - ' + campaignIds.length + ' campaigns');

    for (const campaignId of campaignIds) {
      try {
        console.log('[Scheduler Test] Setting campaign ' + campaignId + ' to ' + status + '...');
        
        const result = await fbApi.updateCampaignStatus(campaignId, status);
        
        if (result.success) {
          results.success++;
          results.campaigns.push({
            campaign_id: campaignId,
            status: status,
            success: true
          });
          console.log('[Scheduler Test] SUCCESS Campaign ' + campaignId + ' set to ' + status);
        } else {
          results.failed++;
          results.campaigns.push({
            campaign_id: campaignId,
            status: status,
            success: false,
            error: result.error
          });
          console.log('[Scheduler Test] FAILED Campaign ' + campaignId + ': ' + result.error);
        }
      } catch (e) {
        results.failed++;
        results.campaigns.push({
          campaign_id: campaignId,
          status: status,
          success: false,
          error: e instanceof Error ? e.message : 'Unknown error'
        });
        console.error('[Scheduler Test] ERROR Campaign ' + campaignId + ':', e);
      }
    }

    // Update last_on_at or last_off_at
    const updateField = action === 'on' ? 'last_on_at' : 'last_off_at';
    await supabaseAdmin
      .from('campaign_schedulers')
      .update({ [updateField]: new Date().toISOString() })
      .eq('id', scheduler.id);

    const duration = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      message: 'Scheduler "' + scheduler.name + '" - Turned ' + action.toUpperCase() + ' ' + results.success + '/' + campaignIds.length + ' campaigns',
      scheduler: scheduler.name,
      action: action.toUpperCase(),
      duration: duration + 'ms',
      results
    }, { status: 200 });

  } catch (error) {
    const duration = Date.now() - startTime;
    console.error('[Scheduler Test] Error:', error);
    
    return NextResponse.json({ 
      error: 'Internal server error', 
      message: error instanceof Error ? error.message : 'Unknown error',
      duration: duration + 'ms'
    }, { status: 500 });
  }
}

// POST handler (same as GET)
export async function POST(request: NextRequest) {
  return GET(request);
}
