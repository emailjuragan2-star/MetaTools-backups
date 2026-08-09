import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { v4 as uuidv4 } from 'uuid';
import FacebookApiService from '@/lib/facebook-api';

// Global max budget cap
const GLOBAL_MAX_BUDGET = 11447522;

// Jakarta timezone helper
function getJakartaToday(): string {
  const now = new Date();
  const jakartaFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return jakartaFormatter.format(now);
}

function getJakartaNow(): string {
  const now = new Date();
  const jakartaFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const parts = jakartaFormatter.formatToParts(now);
  const getPart = (type: string) => parts.find(p => p.type === type)?.value || '00';
  return `${getPart('year')}-${getPart('month')}-${getPart('day')}T${getPart('hour')}:${getPart('minute')}:${getPart('second')}+07:00`;
}

// Budget steps
const BUDGET_STEPS = [
  100000, 120000, 144000, 172800, 207360, 248832, 298598, 358317,
  429981, 515977, 619172, 743007, 891608, 1069930, 1283916, 1540699,
  1848839, 2218606, 2662328, 3194793, 3833752, 4600503, 5520603,
  6624723, 7949668, 9539601, 11447522
];

function getStepIndex(budget: number): number {
  for (let i = BUDGET_STEPS.length - 1; i >= 0; i--) {
    if (budget >= BUDGET_STEPS[i]) return i;
  }
  return 0;
}

// Get purchase count from actions
function getPurchaseCount(actions: Array<{ action_type: string; value: string }> | undefined): number {
  if (!actions || !Array.isArray(actions)) return 0;
  
  const exactMatchTypes = [
    'purchase',
    'omni_purchase',
    'offsite_conversion.fb_pixel_purchase',
  ];
  
  for (const actionType of exactMatchTypes) {
    const action = actions.find(a => a.action_type === actionType);
    if (action && parseInt(action.value) > 0) {
      return parseInt(action.value);
    }
  }
  
  for (const action of actions) {
    if (action.action_type.toLowerCase().includes('purchase') && parseInt(action.value) > 0) {
      return parseInt(action.value);
    }
  }
  
  return 0;
}

// GET - Get user's automations
// Default: load from database (fast, no timeout)
// With refresh=true (Sync button): also sync realtime data from Facebook per automation
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    const status = request.nextUrl.searchParams.get('status') || 'all';
    const campaignStatus = request.nextUrl.searchParams.get('campaignStatus') || 'all';
    const refresh = request.nextUrl.searchParams.get('refresh') === 'true';
    const clientDate = request.nextUrl.searchParams.get('date');

    console.log(`\n${'='.repeat(60)}`);
    console.log(`[Automation API] GET request - userId: ${userId}, refresh: ${refresh}`);
    console.log(`[Automation API] Jakarta time: ${getJakartaNow()}`);
    console.log(`${'='.repeat(60)}\n`);

    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const today = clientDate || getJakartaToday();

    // Always fetch from database first (fast)
    let query = supabaseAdmin
      .from('budget_automations')
      .select(`
        *,
        ad_accounts (
          id,
          fb_account_id,
          name,
          currency
        )
      `)
      .eq('user_id', userId);

    if (status !== 'all') {
      query = query.eq('status', status);
    }

    if (campaignStatus !== 'all') {
      query = query.eq('campaign_status', campaignStatus.toUpperCase());
    }

    const { data: automations, error } = await query;

    if (error) {
      console.error('[Automation API] Error fetching automations:', error);
      return NextResponse.json({ error: 'Failed to fetch automations' }, { status: 500 });
    }

    if (!automations || automations.length === 0) {
      console.log('[Automation API] No automations found');
      return NextResponse.json({ automations: [], jakartaToday: today, jakartaNow: getJakartaNow() }, { status: 200 });
    }

    console.log(`[Automation API] Loaded ${automations.length} automations from database`);

    // Only sync from Facebook when refresh=true (user clicked Sync button)
    // This prevents timeout on page load
    if (refresh) {
      console.log(`\n[Automation API] 🔄 SYNC FROM FACEBOOK (user requested)...`);

      const { data: creds } = await supabaseAdmin
        .from('fb_credentials')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (!creds) {
        console.error('[Automation API] ❌ No credentials found for user');
      } else if (!creds.is_valid) {
        console.error('[Automation API] ❌ Credentials are not valid');
      }

      if (creds && creds.is_valid) {
        const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

        // Use Promise.allSettled to run all FB calls in parallel (much faster than serial loop)
        const syncResults = await Promise.allSettled(
          automations.map(async (auto: any) => {
            try {
              console.log(`[Automation API] 📡 Syncing: ${auto.campaign_name}`);

              const [campaignData, insights] = await Promise.allSettled([
                fbApi.getCampaign(auto.fb_campaign_id),
                fbApi.getCampaignInsights(auto.fb_campaign_id, { start: today, end: today }),
              ]);

              const campaign = campaignData.status === 'fulfilled' ? campaignData.value : null;
              const insight = insights.status === 'fulfilled' ? insights.value : null;

              if (!campaign) {
                console.warn(`[Automation API] ⚠️ No FB data for ${auto.campaign_name}, keeping DB values`);
                return;
              }

              const fbStatus = campaign.status?.toUpperCase() || auto.campaign_status;
              const fbBudget = campaign.daily_budget ? parseFloat(campaign.daily_budget) : auto.current_budget;
              const newStep = getStepIndex(fbBudget);

              let spent = 0;
              let purchaseCount = 0;
              let cpr: number | null = null;

              if (insight) {
                spent = parseFloat(insight.spend) || 0;
                purchaseCount = getPurchaseCount(insight.actions);
                cpr = purchaseCount > 0 ? spent / purchaseCount : null;
              }

              const updateData: any = {
                last_check_at: getJakartaNow(),
                last_spent: spent,
                last_purchase_count: purchaseCount,
                last_cpr: cpr,
                current_step: newStep,
                campaign_status: fbStatus,
                current_budget: fbBudget,
              };

              const { error: updateError } = await supabaseAdmin
                .from('budget_automations')
                .update(updateData)
                .eq('id', auto.id);

              if (!updateError) {
                // Update local object so response reflects fresh data
                Object.assign(auto, updateData);
                console.log(`[Automation API] ✅ Synced: ${auto.campaign_name} → ${fbStatus}, budget=${fbBudget}`);
              } else {
                console.error(`[Automation API] ❌ DB update failed for ${auto.campaign_name}:`, updateError);
              }
            } catch (e) {
              console.error(`[Automation API] ❌ Error syncing ${auto.campaign_name}:`, e);
            }
          })
        );

        console.log(`\n[Automation API] ✅ SYNC COMPLETE (${syncResults.length} campaigns processed)`);
      }
    } else {
      console.log(`[Automation API] Returning DB data (no FB sync). Use Sync button for realtime data.`);
    }

    // Sort: Campaign ACTIVE first, then automation active, then newest
    const sortedAutomations = automations.sort((a: any, b: any) => {
      const aCampaignActive = a.campaign_status === 'ACTIVE' ? 0 : 1;
      const bCampaignActive = b.campaign_status === 'ACTIVE' ? 0 : 1;
      if (aCampaignActive !== bCampaignActive) return aCampaignActive - bCampaignActive;

      const aAutoActive = a.status === 'active' ? 0 : 1;
      const bAutoActive = b.status === 'active' ? 0 : 1;
      if (aAutoActive !== bAutoActive) return aAutoActive - bAutoActive;

      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return NextResponse.json({
      automations: sortedAutomations,
      jakartaToday: today,
      jakartaNow: getJakartaNow(),
    }, { status: 200 });
  } catch (error) {
    console.error('[Automation API] Unhandled error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create new automation(s)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      userId, 
      adAccountId, 
      campaigns,
      startingBudget,
      maxBudget,
      cprScaleLimit,
      cprPauseLimit,
      spendPauseLimit,
      scalingMode,
      checkInterval,
      autoResume,
      telegramNotifications,
      telegramChatId
    } = body;

    if (!userId || !adAccountId || !campaigns || campaigns.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const { data: creds } = await supabaseAdmin
      .from('fb_credentials')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    const automationsToCreate = await Promise.all(campaigns.map(async (camp: any) => {
      const effectiveBudget = Math.max(startingBudget || 100000, camp.currentBudget || 0);
      const effectiveMaxBudget = maxBudget > 0 
        ? Math.min(maxBudget, GLOBAL_MAX_BUDGET) 
        : GLOBAL_MAX_BUDGET;
      const stepIndex = getStepIndex(effectiveBudget);
      
      let campaignStatus = 'ACTIVE';
      let currentBudgetFromFb = effectiveBudget;
      
      if (creds && creds.is_valid) {
        try {
          const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
          const campaignData = await fbApi.getCampaign(camp.fbCampaignId);
          
          if (campaignData) {
            if (campaignData.status) {
              campaignStatus = campaignData.status.toUpperCase();
            }
            if (campaignData.daily_budget) {
              currentBudgetFromFb = parseFloat(campaignData.daily_budget);
            }
          }
        } catch (e) {
          console.log(`Failed to fetch campaign status for ${camp.name}:`, e);
        }
      }
      
      return {
        id: uuidv4(),
        user_id: userId,
        ad_account_id: adAccountId,
        fb_campaign_id: camp.fbCampaignId,
        campaign_name: camp.name,
        starting_budget: startingBudget || 100000,
        current_budget: currentBudgetFromFb,
        max_budget: effectiveMaxBudget,
        cpr_scale_limit: cprScaleLimit || 25000,
        cpr_pause_limit: cprPauseLimit || 30000,
        spend_pause_limit: spendPauseLimit || 0,
        scaling_mode: scalingMode || 'standard',
        automation_mode: 'automation',
        check_interval: checkInterval || 10,
        auto_resume: autoResume ?? true,
        telegram_notifications: telegramNotifications ?? false,
        telegram_chat_id: telegramChatId || null,
        status: 'active',
        campaign_status: campaignStatus,
        current_step: stepIndex,
      };
    }));

    const { data: automations, error: createError } = await supabaseAdmin
      .from('budget_automations')
      .insert(automationsToCreate)
      .select();

    if (createError) {
      console.error('Error creating automations:', createError);
      return NextResponse.json({ error: 'Failed to create automations' }, { status: 500 });
    }

    return NextResponse.json({ 
      automations,
      created: automations?.length || 0 
    }, { status: 200 });
  } catch (error) {
    console.error('Create automation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update automation
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      automationId, 
      status,
      startingBudget,
      currentBudget,
      maxBudget,
      cprScaleLimit,
      cprPauseLimit,
      spendPauseLimit,
      scalingMode,
      automationMode,
      checkInterval,
      autoResume,
      telegramNotifications,
      telegramChatId,
      currentStep,
      budgetAdjustment
    } = body;

    if (!automationId) {
      return NextResponse.json({ error: 'Automation ID required' }, { status: 400 });
    }

    const updateData: any = {};
    if (status) updateData.status = status;
    if (startingBudget !== undefined) updateData.starting_budget = startingBudget;
    if (currentBudget !== undefined) updateData.current_budget = currentBudget;
    if (maxBudget !== undefined) updateData.max_budget = Math.min(maxBudget, GLOBAL_MAX_BUDGET);
    if (cprScaleLimit !== undefined) updateData.cpr_scale_limit = cprScaleLimit;
    if (cprPauseLimit !== undefined) updateData.cpr_pause_limit = cprPauseLimit;
    if (spendPauseLimit !== undefined) updateData.spend_pause_limit = spendPauseLimit;
    if (scalingMode) updateData.scaling_mode = scalingMode;
    if (automationMode) updateData.automation_mode = automationMode;
    if (checkInterval !== undefined) updateData.check_interval = checkInterval;
    if (autoResume !== undefined) updateData.auto_resume = autoResume;
    if (telegramNotifications !== undefined) updateData.telegram_notifications = telegramNotifications;
    if (telegramChatId !== undefined) updateData.telegram_chat_id = telegramChatId || null;
    if (currentStep !== undefined) updateData.current_step = currentStep;

    if (budgetAdjustment) {
      const { data: currentAuto, error: fetchError } = await supabaseAdmin
        .from('budget_automations')
        .select('*, ad_accounts(fb_account_id), user_id')
        .eq('id', automationId)
        .single();
      
      if (fetchError || !currentAuto) {
        return NextResponse.json({ error: 'Automation not found' }, { status: 404 });
      }
      
      const currentStep = currentAuto.current_step || 0;
      let newStep = currentStep;
      let newBudget = currentAuto.current_budget;
      
      if (budgetAdjustment === 'increase') {
        if (currentAuto.automation_mode === 'hybrid') {
          if (currentStep >= BUDGET_STEPS.length - 1) {
            newBudget = Math.round(currentAuto.current_budget * 1.2);
            newStep = currentStep + 1;
          } else {
            newStep = currentStep + 1;
            newBudget = BUDGET_STEPS[newStep];
          }
        } else {
          const maxStep = currentAuto.max_budget ? getStepIndex(currentAuto.max_budget) : BUDGET_STEPS.length - 1;
          newStep = Math.min(currentStep + 1, maxStep);
          newBudget = BUDGET_STEPS[newStep];
        }
      } else if (budgetAdjustment === 'decrease') {
        newStep = Math.max(currentStep - 1, 0);
        newBudget = newStep < BUDGET_STEPS.length ? BUDGET_STEPS[newStep] : Math.round(currentAuto.current_budget / 1.2);
      }
      
      const { data: creds, error: credsError } = await supabaseAdmin
        .from('fb_credentials')
        .select('*')
        .eq('user_id', currentAuto.user_id)
        .single();
      
      if (credsError || !creds) {
        return NextResponse.json({ error: 'Facebook credentials not found' }, { status: 400 });
      }
      
      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
      const fbResult = await fbApi.updateCampaignBudget(currentAuto.fb_campaign_id, newBudget);
      
      if (!fbResult.success) {
        return NextResponse.json({ error: `Failed to update Facebook: ${fbResult.error}` }, { status: 400 });
      }
      
      updateData.current_step = newStep;
      updateData.current_budget = newBudget;
      updateData.updated_at = new Date().toISOString();
      
      if (budgetAdjustment === 'increase') {
        updateData.total_increases = (currentAuto.total_increases || 0) + 1;
      } else {
        updateData.total_decreases = (currentAuto.total_decreases || 0) + 1;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const { data: automation, error: updateError } = await supabaseAdmin
      .from('budget_automations')
      .update(updateData)
      .eq('id', automationId)
      .select()
      .single();

    if (updateError) {
      console.error('Error updating automation:', updateError);
      return NextResponse.json({ error: 'Failed to update automation' }, { status: 500 });
    }

    return NextResponse.json({ automation }, { status: 200 });
  } catch (error) {
    console.error('Update automation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete automation
export async function DELETE(request: NextRequest) {
  try {
    const automationId = request.nextUrl.searchParams.get('automationId');
    
    if (!automationId) {
      return NextResponse.json({ error: 'Automation ID required' }, { status: 400 });
    }

    const { error: deleteError } = await supabaseAdmin
      .from('budget_automations')
      .delete()
      .eq('id', automationId);

    if (deleteError) {
      console.error('Error deleting automation:', deleteError);
      return NextResponse.json({ error: 'Failed to delete automation' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Delete automation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
