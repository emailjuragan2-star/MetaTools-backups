import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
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

// Compare time strings (HH:MM format)
function isTimeMatch(schedulerTime: string, currentTime: string): boolean {
  // Check if current time is within 1 minute of scheduler time
  const [schedHour, schedMin] = schedulerTime.split(':').map(Number);
  const [currHour, currMin] = currentTime.split(':').map(Number);
  
  const schedTotalMin = schedHour * 60 + schedMin;
  const currTotalMin = currHour * 60 + currMin;
  
  // Match if within 1 minute window
  return Math.abs(schedTotalMin - currTotalMin) <= 1;
}

// POST - Execute schedulers (called by cron)
export async function POST(request: NextRequest) {
  try {
    const currentTime = getJakartaTimeString();
    const currentDay = getJakartaDayName();
    
    console.log(`[Scheduler Execute] Running at ${currentTime} WIB, day: ${currentDay}`);

    // Get all enabled schedulers
    const { data: schedulers, error } = await supabaseAdmin
      .from('campaign_schedulers')
      .select(`
        *,
        ad_accounts (
          id,
          fb_account_id,
          name,
          currency
        ),
        user_id
      `)
      .eq('is_enabled', true);

    if (error) {
      console.error('[Scheduler Execute] Error fetching schedulers:', error);
      return NextResponse.json({ error: 'Failed to fetch schedulers' }, { status: 500 });
    }

    if (!schedulers || schedulers.length === 0) {
      return NextResponse.json({ message: 'No enabled schedulers found' }, { status: 200 });
    }

    const results = {
      onActions: 0,
      offActions: 0,
      errors: 0,
      details: [] as string[]
    };

    // Process each scheduler
    for (const scheduler of schedulers) {
      try {
        // Check if today is an active day
        if (!scheduler.active_days?.includes(currentDay)) {
          continue;
        }

        // Check for ON time match
        if (isTimeMatch(scheduler.on_time, currentTime)) {
          console.log(`[Scheduler Execute] ON time matched for scheduler ${scheduler.id}`);
          
          // Get user's Facebook credentials
          const { data: creds } = await supabaseAdmin
            .from('fb_credentials')
            .select('*')
            .eq('user_id', scheduler.user_id)
            .single();

          if (!creds) {
            console.error(`[Scheduler Execute] No FB credentials for user ${scheduler.user_id}`);
            results.errors++;
            results.details.push(`No FB credentials for scheduler ${scheduler.name}`);
            continue;
          }

          const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

          // Turn ON all campaigns
          for (const campaignId of scheduler.campaign_ids || []) {
            try {
              await fbApi.updateCampaignStatus(campaignId, 'ACTIVE');
              results.onActions++;
              console.log(`[Scheduler Execute] Turned ON campaign ${campaignId}`);
            } catch (e) {
              console.error(`[Scheduler Execute] Failed to turn ON campaign ${campaignId}:`, e);
              results.errors++;
            }
          }

          // Update last_on_at
          await supabaseAdmin
            .from('campaign_schedulers')
            .update({ last_on_at: new Date().toISOString() })
            .eq('id', scheduler.id);

          results.details.push(`Turned ON ${scheduler.campaign_ids?.length || 0} campaigns for "${scheduler.name}"`);
        }

        // Check for OFF time match
        if (isTimeMatch(scheduler.off_time, currentTime)) {
          console.log(`[Scheduler Execute] OFF time matched for scheduler ${scheduler.id}`);
          
          // Get user's Facebook credentials
          const { data: creds } = await supabaseAdmin
            .from('fb_credentials')
            .select('*')
            .eq('user_id', scheduler.user_id)
            .single();

          if (!creds) {
            console.error(`[Scheduler Execute] No FB credentials for user ${scheduler.user_id}`);
            results.errors++;
            results.details.push(`No FB credentials for scheduler ${scheduler.name}`);
            continue;
          }

          const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

          // Turn OFF all campaigns
          for (const campaignId of scheduler.campaign_ids || []) {
            try {
              await fbApi.updateCampaignStatus(campaignId, 'PAUSED');
              results.offActions++;
              console.log(`[Scheduler Execute] Turned OFF campaign ${campaignId}`);
            } catch (e) {
              console.error(`[Scheduler Execute] Failed to turn OFF campaign ${campaignId}:`, e);
              results.errors++;
            }
          }

          // Update last_off_at
          await supabaseAdmin
            .from('campaign_schedulers')
            .update({ last_off_at: new Date().toISOString() })
            .eq('id', scheduler.id);

          results.details.push(`Turned OFF ${scheduler.campaign_ids?.length || 0} campaigns for "${scheduler.name}"`);
        }
      } catch (schedulerError) {
        console.error(`[Scheduler Execute] Error processing scheduler ${scheduler.id}:`, schedulerError);
        results.errors++;
      }
    }

    console.log(`[Scheduler Execute] Completed: ON=${results.onActions}, OFF=${results.offActions}, Errors=${results.errors}`);

    return NextResponse.json({
      success: true,
      currentTime,
      currentDay,
      ...results
    }, { status: 200 });
  } catch (error) {
    console.error('[Scheduler Execute] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// GET - Check scheduler status
export async function GET(request: NextRequest) {
  const currentTime = getJakartaTimeString();
  const currentDay = getJakartaDayName();

  return NextResponse.json({
    currentTime,
    currentDay,
    timezone: 'Asia/Jakarta (WIB)'
  }, { status: 200 });
}
