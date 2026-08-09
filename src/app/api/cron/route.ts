import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';
import TelegramService from '@/lib/telegram';
import { v4 as uuidv4 } from 'uuid';

// Cron secret for security
const CRON_SECRET = process.env.CRON_SECRET || 'your-secure-cron-secret';
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';

// Configuration
const DEFAULT_TIMEOUT = 28000;
const DEFAULT_BATCH_SIZE = 50; // Reduced for better timeout handling
const DEFAULT_CHECK_INTERVAL = 5; // minutes
const NIGHTLY_RESET_START_HOUR = 23; // 23:00 Jakarta time (11 PM)
const NIGHTLY_RESET_END_HOUR = 3; // 03:00 Jakarta time (3 AM)
const NIGHTLY_DECREASE_INTERVAL = 2; // minutes between decreases
const NIGHTLY_DECREASE_STEPS = 3; // steps per decrease
const NIGHTLY_DECREASE_DELAY = 2000; // 2 seconds delay between steps

// Jakarta timezone helper - Using Intl API for accurate timezone conversion
// IMPORTANT: This works correctly regardless of server timezone (Vercel, etc.)
function getJakartaDateParts(): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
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
  const getPart = (type: string) => parts.find(p => p.type === type)?.value || '0';
  
  return {
    year: parseInt(getPart('year')),
    month: parseInt(getPart('month')),
    day: parseInt(getPart('day')),
    hour: parseInt(getPart('hour')),
    minute: parseInt(getPart('minute')),
    second: parseInt(getPart('second'))
  };
}

function getJakartaDate(): Date {
  const parts = getJakartaDateParts();
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function getJakartaToday(): string {
  const parts = getJakartaDateParts();
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

function getJakartaNow(): string {
  const parts = getJakartaDateParts();
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}T${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}:${String(parts.second).padStart(2, '0')}+07:00`;
}

function getJakartaHour(): number {
  return getJakartaDateParts().hour;
}

// Check if currently in nightly reset window
function isNightlyResetWindow(): boolean {
  const hour = getJakartaHour();
  // Active from 23:00 to 03:00 Jakarta time
  return hour >= NIGHTLY_RESET_START_HOUR || hour < NIGHTLY_RESET_END_HOUR;
}

// Budget steps array - step 0 sampai 26
const BUDGET_STEPS = [
  100000, 120000, 144000, 172800, 207360, 248832, 298598, 358317,
  429981, 515977, 619172, 743007, 891608, 1069930, 1283916, 1540699,
  1848839, 2218606, 2662328, 3194793, 3833752, 4600503, 5520603,
  6624723, 7949668, 9539601, 11447522
];

// Get step index berdasarkan budget - mencari step tertinggi yang <= budget
function getStepIndex(budget: number): number {
  for (let i = BUDGET_STEPS.length - 1; i >= 0; i--) {
    if (budget >= BUDGET_STEPS[i]) return i;
  }
  return 0;
}

// Get max step index berdasarkan max_budget
function getMaxStepIndex(maxBudget: number): number {
  if (!maxBudget || maxBudget === 0) return BUDGET_STEPS.length - 1;
  for (let i = BUDGET_STEPS.length - 1; i >= 0; i--) {
    if (BUDGET_STEPS[i] <= maxBudget) return i;
  }
  return BUDGET_STEPS.length - 1;
}

// Default scaling rules - Standard mode (naik 1 step per purchase)
const DEFAULT_STANDARD_RULES = [
  { purchase_count: 1, min_spent: 0, step_index: 0 },      // Step 0: 100,000
  { purchase_count: 2, min_spent: 0, step_index: 1 },      // Step 1: 120,000
  { purchase_count: 3, min_spent: 0, step_index: 2 },      // Step 2: 144,000
  { purchase_count: 4, min_spent: 0, step_index: 3 },      // Step 3: 172,800
  { purchase_count: 5, min_spent: 0, step_index: 4 },      // Step 4: 207,360
  { purchase_count: 6, min_spent: 0, step_index: 5 },      // Step 5: 248,832
  { purchase_count: 7, min_spent: 0, step_index: 6 },      // Step 6: 298,598
  { purchase_count: 8, min_spent: 0, step_index: 7 },      // Step 7: 358,317
  { purchase_count: 9, min_spent: 0, step_index: 8 },      // Step 8: 429,981
  { purchase_count: 10, min_spent: 0, step_index: 9 },     // Step 9: 515,977
  { purchase_count: 11, min_spent: 0, step_index: 10 },    // Step 10: 619,172
  { purchase_count: 12, min_spent: 0, step_index: 11 },    // Step 11: 743,007
  { purchase_count: 13, min_spent: 100000, step_index: 12 }, // Step 12: 891,608
  { purchase_count: 14, min_spent: 100000, step_index: 13 }, // Step 13: 1,069,930
  { purchase_count: 15, min_spent: 120000, step_index: 14 }, // Step 14: 1,283,916
  { purchase_count: 16, min_spent: 120000, step_index: 15 }, // Step 15: 1,540,699
  { purchase_count: 17, min_spent: 140000, step_index: 16 }, // Step 16: 1,848,839
  { purchase_count: 18, min_spent: 140000, step_index: 17 }, // Step 17: 2,218,606
  { purchase_count: 19, min_spent: 160000, step_index: 18 }, // Step 18: 2,662,328
  { purchase_count: 20, min_spent: 160000, step_index: 19 }, // Step 19: 3,194,793
  { purchase_count: 21, min_spent: 180000, step_index: 20 }, // Step 20: 3,833,752
  { purchase_count: 22, min_spent: 200000, step_index: 21 }, // Step 21: 4,600,503
  { purchase_count: 24, min_spent: 240000, step_index: 22 }, // Step 22: 5,520,603
  { purchase_count: 25, min_spent: 300000, step_index: 23 }, // Step 23: 6,624,723
  { purchase_count: 26, min_spent: 400000, step_index: 24 }, // Step 24: 7,949,668
  { purchase_count: 27, min_spent: 500000, step_index: 25 }, // Step 25: 9,539,601
  { purchase_count: 28, min_spent: 890000, step_index: 26 }, // Step 26: 11,447,522
];

// Default scaling rules - Barbar mode (konsisten naik +2 step per purchase)
const DEFAULT_BARBAR_RULES = [
  { purchase_count: 1, min_spent: 0, step_index: 0 },       // Step 0: 100,000 (starting)
  { purchase_count: 2, min_spent: 0, step_index: 2 },       // Step 2: 144,000
  { purchase_count: 3, min_spent: 0, step_index: 4 },       // Step 4: 207,360
  { purchase_count: 4, min_spent: 0, step_index: 6 },       // Step 6: 298,598
  { purchase_count: 5, min_spent: 0, step_index: 8 },       // Step 8: 429,981
  { purchase_count: 6, min_spent: 0, step_index: 10 },      // Step 10: 619,172
  { purchase_count: 7, min_spent: 89000, step_index: 12 },  // Step 12: 891,608
  { purchase_count: 8, min_spent: 120000, step_index: 14 }, // Step 14: 1,283,916
  { purchase_count: 9, min_spent: 140000, step_index: 16 }, // Step 16: 1,848,839
  { purchase_count: 10, min_spent: 160000, step_index: 18 },// Step 18: 2,662,328
  { purchase_count: 11, min_spent: 180000, step_index: 20 },// Step 20: 3,833,752
  { purchase_count: 12, min_spent: 200000, step_index: 22 },// Step 22: 5,520,603
  { purchase_count: 13, min_spent: 300000, step_index: 24 },// Step 24: 7,949,668
  { purchase_count: 14, min_spent: 500000, step_index: 26 } // Step 26: 11,447,522 (Max)
];
// Log cronjob run
async function logCronRun(type: string, status: string, message: string, details?: any) {
  try {
    await supabaseAdmin
      .from('cron_logs')
      .insert({
        id: uuidv4(),
        type, status, message,
        details: details || null,
        created_at: new Date().toISOString()
      });
  } catch (e) {
    console.error('Failed to log cron run:', e);
  }
}

// Send Telegram notification
async function sendTelegramNotification(
  telegramChatId: string,
  type: 'pause' | 'resume' | 'increase' | 'decrease' | 'nightly_reset',
  data: any
) {
  if (!TELEGRAM_BOT_TOKEN || !telegramChatId) return;
  
  try {
    const telegram = new TelegramService(TELEGRAM_BOT_TOKEN);
    
    switch (type) {
      case 'pause': await telegram.sendPauseNotification(telegramChatId, data); break;
      case 'resume': await telegram.sendResumeNotification(telegramChatId, data); break;
      case 'increase': await telegram.sendIncreaseNotification(telegramChatId, data); break;
      case 'decrease': await telegram.sendDecreaseNotification(telegramChatId, data); break;
      case 'nightly_reset': 
        await telegram.sendDecreaseNotification(telegramChatId, { ...data, isNightly: true }); 
        break;
    }
    console.log(`[Telegram] Sent ${type} notification`);
  } catch (e) {
    console.error('[Telegram] Failed:', e);
  }
}

// Find applicable rule
function findApplicableRule(
  rules: any[], 
  purchaseCount: number, 
  spent: number
): { rule: any | null; reason: string } {
  const eligibleRules = rules.filter(r => r.purchase_count <= purchaseCount);
  
  if (eligibleRules.length === 0) {
    return { rule: null, reason: `No rule for purchase_count <= ${purchaseCount}` };
  }
  
  const affordableRules = eligibleRules.filter(r => spent >= r.min_spent);
  
  if (affordableRules.length === 0) {
    const highestEligible = eligibleRules[eligibleRules.length - 1];
    return { 
      rule: null, 
      reason: `Spent ${spent} < min_spent ${highestEligible.min_spent} for ${highestEligible.purchase_count} purchases (waiting for more spend)` 
    };
  }
  
  const bestRule = affordableRules.reduce((best, current) => 
    current.step_index > best.step_index ? current : best
  );
  
  return { 
    rule: bestRule, 
    reason: `Found rule: purchase ${bestRule.purchase_count}, target step ${bestRule.step_index}, min_spent ${bestRule.min_spent}` 
  };
}

// POST - Cron job endpoint
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    const authHeader = request.headers.get('authorization');
    const providedSecret = authHeader?.replace('Bearer ', '');
    
    const urlSecret = request.nextUrl.searchParams.get('secret');
    
    if (providedSecret !== CRON_SECRET && urlSecret !== CRON_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Query parameters for batch processing
    const querySyncType = request.nextUrl.searchParams.get('syncType');
    const queryBatchSize = request.nextUrl.searchParams.get('batchSize');
    const queryTimeout = request.nextUrl.searchParams.get('timeout');
    const queryForce = request.nextUrl.searchParams.get('force');
    const queryNightlyOnly = request.nextUrl.searchParams.get('nightlyOnly');
    
    // NEW: Batch processing parameters for multiple cron jobs
    const queryBatchNumber = request.nextUrl.searchParams.get('batchNumber'); // 1, 2, 3, etc.
    const queryTotalBatches = request.nextUrl.searchParams.get('totalBatches'); // Total number of batches
    const querySchedulerBatch = request.nextUrl.searchParams.get('schedulerBatch'); // For scheduler batch
    const queryTotalSchedulerBatches = request.nextUrl.searchParams.get('totalSchedulerBatches'); // Total scheduler batches
    
    const body = await request.json().catch(() => ({}));
    const { 
      syncType = querySyncType || 'automation',
      batchSize = queryBatchSize ? parseInt(queryBatchSize) : DEFAULT_BATCH_SIZE,
      timeout = queryTimeout ? parseInt(queryTimeout) : DEFAULT_TIMEOUT,
      force = queryForce === 'true' || body.force || false,
      nightlyOnly = queryNightlyOnly === 'true' || body.nightlyOnly || false,
      batchNumber = queryBatchNumber ? parseInt(queryBatchNumber) : 0,
      totalBatches = queryTotalBatches ? parseInt(queryTotalBatches) : 1,
      schedulerBatch = querySchedulerBatch ? parseInt(querySchedulerBatch) : 0,
      totalSchedulerBatches = queryTotalSchedulerBatches ? parseInt(queryTotalSchedulerBatches) : 1
    } = body;

    const maxProcessingTime = Math.min(timeout * 0.9, 300000);
    
    console.log(`[Cron] Starting ${syncType} - batch: ${batchNumber}/${totalBatches}, schedulerBatch: ${schedulerBatch}/${totalSchedulerBatches}`);
    console.log(`[Cron] Jakarta time: ${getJakartaNow()}, Hour: ${getJakartaHour()}`);
    
    // Nightly reset is now handled by scheduler, not automatic time window
    // Use syncType='nightly_reset' for manual trigger or create a scheduler with scheduler_type='nightly_reset'

    if (syncType === 'automation') {
      const result = await runAutomationCheck(batchSize, maxProcessingTime, force, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      
      await logCronRun('automation', 'completed', `Processed ${result.processed} automations`, {
        ...result,
        batchNumber,
        totalBatches,
        duration: `${duration}ms`
      });
      
      return NextResponse.json({ 
        success: true, 
        message: `Automation check completed in ${duration}ms`,
        batch: { number: batchNumber, total: totalBatches },
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }

    if (syncType === 'campaigns') {
      const result = await runCampaignsSync(batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      
      await logCronRun('campaigns', 'completed', `Synced campaigns`, {
        ...result,
        duration: `${duration}ms`
      });
      
      return NextResponse.json({ 
        success: true, 
        message: `Campaigns sync completed in ${duration}ms`,
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }

    if (syncType === 'nightly_reset') {
      // Force run nightly reset regardless of time window
      console.log(`[Cron] 🌙 Force running nightly reset (outside normal window)`);
      const result = await runNightlyReset(batchSize, maxProcessingTime, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      
      await logCronRun('nightly_reset', 'completed', `Nightly reset processed ${result.processed} automations`, {
        ...result,
        batchNumber,
        totalBatches,
        duration: `${duration}ms`
      });
      
      return NextResponse.json({ 
        success: true, 
        message: `Nightly reset completed in ${duration}ms`,
        batch: { number: batchNumber, total: totalBatches },
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }

    if (syncType === 'scheduler') {
      const result = await runSchedulerExecution(schedulerBatch, totalSchedulerBatches);
      const duration = Date.now() - startTime;
      
      await logCronRun('scheduler', 'completed', `Scheduler execution completed`, {
        ...result,
        schedulerBatch,
        totalSchedulerBatches,
        duration: `${duration}ms`
      });
      
      return NextResponse.json({ 
        success: true, 
        message: `Scheduler execution completed in ${duration}ms`,
        batch: { number: schedulerBatch, total: totalSchedulerBatches },
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }

    // Default: run both automation and scheduler
    const automationResult = await runAutomationCheck(batchSize, maxProcessingTime, force, batchNumber, totalBatches);
    const schedulerResult = await runSchedulerExecution(schedulerBatch, totalSchedulerBatches);
    const duration = Date.now() - startTime;
    
    return NextResponse.json({ 
      success: true, 
      message: `Completed in ${duration}ms`,
      batch: { 
        automation: { number: batchNumber, total: totalBatches },
        scheduler: { number: schedulerBatch, total: totalSchedulerBatches }
      },
      automation: automationResult,
      scheduler: schedulerResult,
      timestamp: new Date().toISOString()
    }, { status: 200 });

  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    await logCronRun('cron', 'error', errorMessage, { duration: `${duration}ms` });
    
    console.error('[Cron] Error:', error);
    return NextResponse.json({ 
      error: 'Internal server error', 
      message: errorMessage,
      duration: `${duration}ms`
    }, { status: 500 });
  }
}

// Run nightly reset - decrease budget towards starting_budget
async function runNightlyReset(
  batchSize: number = 50,
  maxProcessingTime: number = 28000,
  batchNumber: number = 0,
  totalBatches: number = 1
) {
  console.log(`[Nightly] 🌙 Starting nightly budget reset (batch ${batchNumber}/${totalBatches})...`);
  const startTime = Date.now();
  
  // Calculate offset for batch processing
  const offset = batchNumber > 0 ? (batchNumber - 1) * batchSize : 0;
  
  let query = supabaseAdmin
    .from('budget_automations')
    .select(`
      *,
      ad_accounts (
        id,
        fb_account_id,
        name
      )
    `)
    .eq('status', 'active')
    .eq('automation_mode', 'automation')
    .order('last_nightly_decrease', { ascending: true, nullsFirst: true });
  
  // Apply batch offset if using multiple batches
  if (batchNumber > 0) {
    query = query.range(offset, offset + batchSize - 1);
  } else {
    query = query.limit(batchSize);
  }
  
  const { data: automations, error: fetchError } = await query;
  
  if (fetchError) {
    console.error('[Nightly] Error fetching:', fetchError);
    return { processed: 0, error: fetchError.message };
  }
  
  if (!automations || automations.length === 0) {
    return { processed: 0, message: 'No automations found' };
  }
  
  const automationsToDecrease = automations.filter(a => {
    const startingBudget = a.starting_budget || BUDGET_STEPS[0];
    return a.current_budget > startingBudget;
  });
  
  if (automationsToDecrease.length === 0) {
    return { processed: 0, message: 'All automations already at starting budget' };
  }
  
  const nowJakarta = getJakartaDate();
  const decreaseIntervalAgo = new Date(nowJakarta.getTime() - NIGHTLY_DECREASE_INTERVAL * 60 * 1000).toISOString();
  
  const eligibleAutomations = automationsToDecrease.filter(a => {
    if (!a.last_nightly_decrease) return true;
    return a.last_nightly_decrease < decreaseIntervalAgo;
  });
  
  if (eligibleAutomations.length === 0) {
    return { processed: 0, message: `Waiting for ${NIGHTLY_DECREASE_INTERVAL} minute interval` };
  }
  
  console.log(`[Nightly] Found ${eligibleAutomations.length} automations to decrease`);
  
  const results = [];
  let processed = 0;
  let errors = 0;
  
  const credentialsCache: Record<string, any> = {};
  
  for (const automation of eligibleAutomations) {
    const elapsed = Date.now() - startTime;
    if (elapsed >= maxProcessingTime) {
      console.log(`[Nightly] Timeout (${elapsed}ms) - stopping`);
      break;
    }
    
    try {
      console.log(`[Nightly] Processing: ${automation.campaign_name}`);
      
      let creds = credentialsCache[automation.user_id];
      if (!creds) {
        const { data: credsData } = await supabaseAdmin
          .from('fb_credentials')
          .select('*')
          .eq('user_id', automation.user_id)
          .single();
        
        if (credsData && credsData.is_valid) {
          credentialsCache[automation.user_id] = credsData;
          creds = credsData;
        }
      }
      
      if (!creds) {
        console.log(`[Nightly] ⚠️ No valid credentials`);
        continue;
      }
      
      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
      
      // ==================== REALTIME: Fetch current budget from Facebook ====================
      let realTimeBudget = automation.current_budget;
      try {
        const campaignData = await fbApi.getCampaign(automation.fb_campaign_id);
        if (campaignData?.daily_budget) {
          realTimeBudget = parseFloat(campaignData.daily_budget);
          console.log(`[Nightly] 📊 Realtime budget from FB: ${realTimeBudget} (DB: ${automation.current_budget})`);
          
          // Update database if different
          if (realTimeBudget !== automation.current_budget) {
            await supabaseAdmin
              .from('budget_automations')
              .update({ 
                current_budget: realTimeBudget,
                current_step: getStepIndex(realTimeBudget)
              })
              .eq('id', automation.id);
            console.log(`[Nightly] 🔄 Updated DB budget to match FB: ${realTimeBudget}`);
          }
        }
      } catch (fbError) {
        console.log(`[Nightly] ⚠️ Could not fetch realtime budget: ${fbError}`);
      }
      
      const startingBudget = automation.starting_budget || BUDGET_STEPS[0];
      const startingStepIndex = getStepIndex(startingBudget);
      
      // Use realtime budget
      let currentBudget = realTimeBudget;
      let currentStep = getStepIndex(currentBudget);
      let totalStepsDecreased = 0;
      
      for (let stepNum = 1; stepNum <= NIGHTLY_DECREASE_STEPS; stepNum++) {
        if (currentStep <= startingStepIndex) {
          console.log(`[Nightly] Already at starting step ${startingStepIndex}`);
          break;
        }
        
        const prevStep = Math.max(currentStep - 1, startingStepIndex);
        const prevBudget = BUDGET_STEPS[prevStep];
        
        if (prevBudget >= currentBudget) {
          console.log(`[Nightly] Cannot decrease further`);
          break;
        }
        
        console.log(`[Nightly] 📉 Step ${stepNum}: ${currentBudget} → ${prevBudget}`);
        
        const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, prevBudget);
        
        if (budgetResult.success) {
          totalStepsDecreased++;
          
          await supabaseAdmin
            .from('budget_automations')
            .update({
              current_budget: prevBudget,
              current_step: prevStep,
              total_decreases: (automation.total_decreases || 0) + 1,
              last_action_at: getJakartaNow(),
              last_action_type: 'nightly_decrease',
              last_nightly_decrease: getJakartaNow()
            })
            .eq('id', automation.id);
          
          await supabaseAdmin
            .from('budget_automation_logs')
            .insert({
              automation_id: automation.id,
              action_type: 'nightly_decrease',
              previous_budget: currentBudget,
              new_budget: prevBudget,
              reason: `Nightly reset: step ${currentStep} → ${prevStep} (towards starting budget ${startingBudget})`
            });
          
          currentBudget = prevBudget;
          currentStep = prevStep;
          
          console.log(`[Nightly] ✅ Step ${stepNum} success`);
          
          if (stepNum < NIGHTLY_DECREASE_STEPS && currentStep > startingStepIndex) {
            console.log(`[Nightly] ⏳ Waiting 2 seconds...`);
            await new Promise(resolve => setTimeout(resolve, NIGHTLY_DECREASE_DELAY));
          }
        } else {
          console.log(`[Nightly] ❌ Failed: ${budgetResult.error}`);
          break;
        }
      }
      
      if (totalStepsDecreased > 0) {
        processed++;
        
        if (automation.telegram_notifications && automation.telegram_chat_id) {
          await sendTelegramNotification(automation.telegram_chat_id, 'nightly_reset', {
            campaignName: automation.campaign_name,
            accountName: automation.ad_accounts?.name || 'Unknown',
            previousBudget: realTimeBudget,
            newBudget: currentBudget,
            startingBudget,
            stepsDecreased: totalStepsDecreased
          });
        }
      }
      
      results.push({
        campaign: automation.campaign_name,
        previousBudget: realTimeBudget,
        newBudget: currentBudget,
        stepsDecreased: totalStepsDecreased,
        startingBudget
      });
      
    } catch (error) {
      console.error(`[Nightly] ❌ Error:`, error);
      errors++;
      results.push({
        campaign: automation.campaign_name,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
  
  const duration = Date.now() - startTime;
  console.log(`[Nightly] ✅ Done. Processed: ${processed}, Errors: ${errors}, Duration: ${duration}ms`);
  
  return { 
    processed, 
    errors, 
    total: eligibleAutomations.length, 
    batch: { number: batchNumber, total: totalBatches },
    duration, 
    results 
  };
}

// Run automation check - DENGAN REALTIME BUDGET FROM FACEBOOK
async function runAutomationCheck(
  batchSize: number = 50,
  maxProcessingTime: number = 28000,
  force: boolean = false,
  batchNumber: number = 0,
  totalBatches: number = 1
) {
  console.log(`[Automation] Starting check (force: ${force}, batch ${batchNumber}/${totalBatches})...`);
  const startTime = Date.now();
  
  // Fetch rules from database or use defaults
  let { data: standardRules } = await supabaseAdmin
    .from('standard_scaling_rules')
    .select('*')
    .order('purchase_count', { ascending: true });
  
  let { data: barbarRules } = await supabaseAdmin
    .from('barbar_scaling_rules')
    .select('*')
    .order('purchase_count', { ascending: true });
  
  if (!standardRules || standardRules.length === 0) {
    standardRules = DEFAULT_STANDARD_RULES as any;
    console.log('[Automation] Using default standard rules');
  }
  if (!barbarRules || barbarRules.length === 0) {
    barbarRules = DEFAULT_BARBAR_RULES as any;
    console.log('[Automation] Using default barbar rules');
  }
  
  // Calculate offset for batch processing
  const offset = batchNumber > 0 ? (batchNumber - 1) * batchSize : 0;
  
  let query = supabaseAdmin
    .from('budget_automations')
    .select(`
      *,
      ad_accounts (
        id,
        fb_account_id,
        name
      )
    `)
    .eq('status', 'active')
    .eq('automation_mode', 'automation')
    .order('last_check_at', { ascending: true, nullsFirst: true });
  
  if (!force) {
    const nowJakarta = getJakartaDate();
    const checkIntervalAgo = new Date(nowJakarta.getTime() - DEFAULT_CHECK_INTERVAL * 60 * 1000).toISOString();
    query = query.or(`last_check_at.is.null,last_check_at.lt.${checkIntervalAgo}`);
  }
  
  // Apply batch offset if using multiple batches
  if (batchNumber > 0) {
    query = query.range(offset, offset + batchSize - 1);
  } else {
    query = query.limit(batchSize);
  }
  
  const { data: automations, error: fetchError } = await query;
  
  if (fetchError) {
    console.error('[Automation] Error fetching:', fetchError);
    return { processed: 0, error: fetchError.message };
  }
  
  if (!automations || automations.length === 0) {
    return { processed: 0, message: 'No automations need checking' };
  }
  
  const today = getJakartaToday();
  
  console.log(`[Automation] Found ${automations.length} automations to process`);
  
  const results = [];
  let processed = 0;
  let skipped = 0;
  let noData = 0;
  let errors = 0;
  
  const credentialsCache: Record<string, any> = {};
  
  for (const automation of automations) {
    const elapsed = Date.now() - startTime;
    if (elapsed >= maxProcessingTime) {
      console.log(`[Automation] Timeout (${elapsed}ms) - stopping`);
      break;
    }
    
    try {
      console.log(`[Automation] Processing: ${automation.campaign_name} (user: ${automation.user_id})`);
      
      let creds = credentialsCache[automation.user_id];
      if (!creds) {
        console.log(`[Automation] Fetching credentials for user ${automation.user_id}...`);
        const { data: credsData, error: credsError } = await supabaseAdmin
          .from('fb_credentials')
          .select('*')
          .eq('user_id', automation.user_id)
          .single();
        
        if (credsData && credsData.is_valid) {
          credentialsCache[automation.user_id] = credsData;
          creds = credsData;
          console.log(`[Automation] ✅ Credentials found`);
        }
      }
      
      if (!creds) {
        console.log(`[Automation] ⚠️ No valid credentials`);
        skipped++;
        results.push({
          campaign: automation.campaign_name,
          userId: automation.user_id,
          action: 'skipped',
          reason: 'No valid Facebook credentials'
        });
        continue;
      }
      
      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
      
      // ==================== REALTIME: Fetch campaign data from Facebook ====================
      console.log(`[Automation] 📊 Fetching REALTIME data from FB for ${automation.fb_campaign_id}...`);
      
      let fbCampaignData: any = null;
      let realTimeBudget = automation.current_budget;
      let fbCampaignStatus = 'unknown';
      
      try {
        // Get campaign details (status + budget)
        fbCampaignData = await fbApi.getCampaign(automation.fb_campaign_id);
        
        if (fbCampaignData) {
          fbCampaignStatus = fbCampaignData.status?.toLowerCase() || 'unknown';
          
          if (fbCampaignData.daily_budget) {
            realTimeBudget = parseFloat(fbCampaignData.daily_budget);
            console.log(`[Automation] 💰 Realtime budget from FB: ${realTimeBudget} (DB: ${automation.current_budget})`);
            
            // Update database if different
            if (realTimeBudget !== automation.current_budget) {
              await supabaseAdmin
                .from('budget_automations')
                .update({ 
                  current_budget: realTimeBudget,
                  current_step: getStepIndex(realTimeBudget)
                })
                .eq('id', automation.id);
              console.log(`[Automation] 🔄 Synced DB budget to match FB`);
            }
          }
        }
      } catch (fbError) {
        console.log(`[Automation] ⚠️ Could not fetch campaign data: ${fbError}`);
      }
      
      // Get insights for today
      let insights;
      try {
        insights = await fbApi.getCampaignInsights(automation.fb_campaign_id, { start: today, end: today });
      } catch (insightError) {
        console.log(`[Automation] ⚠️ Insights error: ${insightError}`);
        insights = null;
      }
      
      if (!insights) {
        console.log(`[Automation] ⚠️ No insights data`);
        
        await supabaseAdmin
          .from('budget_automations')
          .update({ 
            last_check_at: getJakartaNow(),
            campaign_status: fbCampaignStatus.toUpperCase()
          })
          .eq('id', automation.id);
        
        noData++;
        results.push({
          campaign: automation.campaign_name,
          userId: automation.user_id,
          action: 'no_data',
          reason: 'No insights from Facebook'
        });
        continue;
      }
      
      const spent = parseFloat(insights.spend) || 0;
      
      // Check for purchase actions - Facebook has multiple action types
      let purchaseCount = 0;
      if (insights.actions && Array.isArray(insights.actions)) {
        console.log(`[Automation] All actions:`, JSON.stringify(insights.actions));
        
        // Try exact matches first, in order of preference
        const exactMatchTypes = [
          'purchase',
          'omni_purchase',
          'offsite_conversion.fb_pixel_purchase',
        ];
        
        for (const actionType of exactMatchTypes) {
          const action = insights.actions.find((a: { action_type: string; value: string }) => 
            a.action_type === actionType
          );
          if (action && parseInt(action.value) > 0) {
            purchaseCount = parseInt(action.value);
            console.log(`[Automation] Found purchase via exact match: ${action.action_type} = ${purchaseCount}`);
            break;
          }
        }
        
        // If still no purchase, try partial matches (anything containing 'purchase')
        if (purchaseCount === 0) {
          for (const action of insights.actions) {
            if (action.action_type.toLowerCase().includes('purchase') && parseInt(action.value) > 0) {
              purchaseCount = parseInt(action.value);
              console.log(`[Automation] Found purchase via partial match: ${action.action_type} = ${purchaseCount}`);
              break;
            }
          }
        }
        
        // Log all actions if still no purchase found
        if (purchaseCount === 0 && insights.actions.length > 0) {
          console.log(`[Automation] No purchase found. Available action types:`, 
            insights.actions.map((a: { action_type: string; value: string }) => `${a.action_type}=${a.value}`).join(', '));
        }
      }
      
      // CPR: null jika tidak ada purchase
      const cpr = purchaseCount > 0 ? spent / purchaseCount : null;
      
      // Get spend_pause_limit
      const spendPauseLimit = automation.spend_pause_limit || 0;
      
      // Calculate actual step from REALTIME budget
      const actualCurrentStep = getStepIndex(realTimeBudget);
      
      await supabaseAdmin
        .from('budget_automations')
        .update({
          last_check_at: getJakartaNow(),
          last_cpr: cpr,
          last_purchase_count: purchaseCount,
          last_spent: spent,
          campaign_status: fbCampaignStatus.toUpperCase(),
          current_budget: realTimeBudget,
          current_step: actualCurrentStep
        })
        .eq('id', automation.id);
      
      processed++;
      
      const maxBudget = automation.max_budget || 0;
      const maxStepIndex = getMaxStepIndex(maxBudget);
      let actionTaken = 'none';
      
      console.log(`[Automation] 📈 ${automation.campaign_name}:`);
      console.log(`   - Spent: ${spent}, Purchases: ${purchaseCount}, CPR: ${cpr ? Math.round(cpr) : 'N/A'}`);
      console.log(`   - Realtime Budget: ${realTimeBudget}, Actual Step: ${actualCurrentStep}`);
      console.log(`   - FB Status: ${fbCampaignStatus}, SpendPauseLimit: ${spendPauseLimit}`);
      
      // === PAUSE LOGIC ===
      const shouldPauseForSpend = purchaseCount === 0 && spendPauseLimit > 0 && spent >= spendPauseLimit;
      const shouldPauseForCPR = purchaseCount > 0 && cpr !== null && cpr >= automation.cpr_pause_limit;
      
      if ((shouldPauseForSpend || shouldPauseForCPR) && fbCampaignStatus !== 'paused') {
        const pauseReason = shouldPauseForSpend 
          ? `Spend ${spent} >= limit ${spendPauseLimit} with 0 purchases`
          : `CPR ${Math.round(cpr!)} >= pause limit ${automation.cpr_pause_limit}`;
        
        console.log(`[Automation] 🔴 PAUSING: ${pauseReason}`);
        const pauseResult = await fbApi.updateCampaignStatus(automation.fb_campaign_id, 'PAUSED');
        
        if (pauseResult.success) {
          actionTaken = 'paused';
          console.log(`[Automation] ✅ Campaign PAUSED`);
          
          await supabaseAdmin
            .from('budget_automations')
            .update({
              campaign_status: 'PAUSED',
              total_paused_events: (automation.total_paused_events || 0) + 1,
              last_action_at: getJakartaNow(),
              last_action_type: 'pause'
            })
            .eq('id', automation.id);
          
          await supabaseAdmin
            .from('budget_automation_logs')
            .insert({
              automation_id: automation.id,
              action_type: 'pause',
              previous_status: 'active',
              new_status: 'paused',
              cpr, spent, purchase_count: purchaseCount,
              reason: pauseReason
            });
          
          if (automation.telegram_notifications && automation.telegram_chat_id) {
            await sendTelegramNotification(automation.telegram_chat_id, 'pause', {
              campaignName: automation.campaign_name,
              accountName: automation.ad_accounts?.name || 'Unknown',
              cpr, cprLimit: automation.cpr_pause_limit, spent, purchases: purchaseCount,
              spendPauseLimit, pauseReason
            });
          }
        } else {
          console.log(`[Automation] ❌ Failed to pause: ${pauseResult.error}`);
        }
      }
      // === RESUME LOGIC ===
      else if (fbCampaignStatus === 'paused' && automation.auto_resume) {
        const shouldResume = (cpr === null && (spendPauseLimit === 0 || spent < spendPauseLimit)) ||
                             (cpr !== null && cpr < automation.cpr_scale_limit);
        
        if (shouldResume) {
          console.log(`[Automation] 🟢 RESUMING campaign`);
          const resumeResult = await fbApi.updateCampaignStatus(automation.fb_campaign_id, 'ACTIVE');
          
          if (resumeResult.success) {
            actionTaken = 'resumed';
            console.log(`[Automation] ✅ Campaign RESUMED`);
            
            await supabaseAdmin
              .from('budget_automations')
              .update({
                campaign_status: 'ACTIVE',
                total_resumed_events: (automation.total_resumed_events || 0) + 1,
                last_action_at: getJakartaNow(),
                last_action_type: 'resume'
              })
              .eq('id', automation.id);
            
            await supabaseAdmin
              .from('budget_automation_logs')
              .insert({
                automation_id: automation.id,
                action_type: 'resume',
                previous_status: 'paused',
                new_status: 'active',
                cpr, spent, purchase_count: purchaseCount,
                reason: cpr === null 
                  ? 'Auto Resume (no purchase data, spend under limit)' 
                  : `CPR ${Math.round(cpr)} < scale limit - Auto Resume`
              });
            
            if (automation.telegram_notifications && automation.telegram_chat_id) {
              await sendTelegramNotification(automation.telegram_chat_id, 'resume', {
                campaignName: automation.campaign_name,
                accountName: automation.ad_accounts?.name || 'Unknown',
                cpr, cprLimit: automation.cpr_scale_limit
              });
            }
          }
        }
      }
      // === BUDGET INCREASE - Standard Mode ===
      else if (fbCampaignStatus === 'active' && cpr !== null && cpr < automation.cpr_scale_limit && automation.scaling_mode === 'standard') {
        const { rule: applicableRule, reason: ruleReason } = findApplicableRule(standardRules!, purchaseCount, spent);
        
        console.log(`[Automation] 📊 Standard mode: ${ruleReason}`);
        
        if (applicableRule) {
          const targetStepIndex = Math.min(applicableRule.step_index, maxStepIndex);
          
          if (targetStepIndex > actualCurrentStep) {
            const nextStep = Math.min(actualCurrentStep + 1, targetStepIndex, maxStepIndex);
            const nextBudget = BUDGET_STEPS[nextStep];
            
            console.log(`[Automation] 📈 Standard increase: step ${actualCurrentStep} → ${nextStep}, budget ${realTimeBudget} → ${nextBudget}`);
            
            const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, nextBudget);
            
            if (budgetResult.success) {
              actionTaken = 'increase';
              realTimeBudget = nextBudget;
              
              await supabaseAdmin
                .from('budget_automations')
                .update({
                  current_budget: nextBudget,
                  current_step: nextStep,
                  total_increases: (automation.total_increases || 0) + 1,
                  last_action_at: getJakartaNow(),
                  last_action_type: 'increase'
                })
                .eq('id', automation.id);
              
              await supabaseAdmin
                .from('budget_automation_logs')
                .insert({
                  automation_id: automation.id,
                  action_type: 'increase',
                  previous_budget: realTimeBudget,
                  new_budget: nextBudget,
                  cpr, spent, purchase_count: purchaseCount,
                  reason: `Standard: step ${actualCurrentStep} → ${nextStep} (target: ${targetStepIndex})`
                });
              
              if (automation.telegram_notifications && automation.telegram_chat_id) {
                await sendTelegramNotification(automation.telegram_chat_id, 'increase', {
                  campaignName: automation.campaign_name,
                  accountName: automation.ad_accounts?.name || 'Unknown',
                  previousBudget: realTimeBudget,
                  newBudget: nextBudget,
                  cpr, mode: 'Standard'
                });
              }
              
              console.log(`[Automation] ✅ Budget increased to ${nextBudget}`);
            } else {
              console.log(`[Automation] ❌ Failed: ${budgetResult.error}`);
            }
          } else {
            console.log(`[Automation] ℹ️ Already at target step (${actualCurrentStep} >= ${targetStepIndex})`);
          }
        }
      }
      // === BUDGET INCREASE - Barbar Mode ===
      else if (fbCampaignStatus === 'active' && cpr !== null && cpr < automation.cpr_scale_limit && automation.scaling_mode === 'barbar') {
        const { rule: applicableRule, reason: ruleReason } = findApplicableRule(barbarRules!, purchaseCount, spent);
        
        console.log(`[Automation] 📊 Barbar mode: ${ruleReason}`);
        
        if (applicableRule) {
          const targetStepIndex = Math.min(applicableRule.step_index, maxStepIndex);
          
          if (targetStepIndex > actualCurrentStep) {
            let currentBudget = realTimeBudget;
            let currentStep = actualCurrentStep;
            let totalStepsIncreased = 0;
            const maxStepsPerRun = 2;
            
            for (let stepNum = 1; stepNum <= maxStepsPerRun; stepNum++) {
              if (currentStep >= targetStepIndex) break;
              
              const nextStep = Math.min(currentStep + 1, targetStepIndex, maxStepIndex);
              const nextBudget = BUDGET_STEPS[nextStep];
              
              console.log(`[Automation] 📈 Barbar step ${stepNum}: ${currentBudget} → ${nextBudget}`);
              
              const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, nextBudget);
              
              if (budgetResult.success) {
                totalStepsIncreased++;
                
                await supabaseAdmin
                  .from('budget_automations')
                  .update({
                    current_budget: nextBudget,
                    current_step: nextStep,
                    total_increases: (automation.total_increases || 0) + 1,
                    last_action_at: getJakartaNow(),
                    last_action_type: 'increase'
                  })
                  .eq('id', automation.id);
                
                await supabaseAdmin
                  .from('budget_automation_logs')
                  .insert({
                    automation_id: automation.id,
                    action_type: 'increase',
                    previous_budget: currentBudget,
                    new_budget: nextBudget,
                    cpr, spent, purchase_count: purchaseCount,
                    reason: `Barbar step ${stepNum}: ${currentStep} → ${nextStep} (target: ${targetStepIndex})`
                  });
                
                currentBudget = nextBudget;
                currentStep = nextStep;
                actionTaken = `increase_barbar_${stepNum}`;
                
                console.log(`[Automation] ✅ Barbar step ${stepNum} success`);
                
                if (stepNum < maxStepsPerRun && currentStep < targetStepIndex) {
                  await new Promise(resolve => setTimeout(resolve, 2000));
                }
              } else {
                console.log(`[Automation] ❌ Failed: ${budgetResult.error}`);
                break;
              }
            }
            
            realTimeBudget = currentBudget;
            
            if (totalStepsIncreased > 0 && automation.telegram_notifications && automation.telegram_chat_id) {
              await sendTelegramNotification(automation.telegram_chat_id, 'increase', {
                campaignName: automation.campaign_name,
                accountName: automation.ad_accounts?.name || 'Unknown',
                previousBudget: realTimeBudget,
                newBudget: currentBudget,
                cpr, mode: 'Barbar',
                stepsIncreased: totalStepsIncreased
              });
            }
          } else {
            console.log(`[Automation] ℹ️ Already at target step (${actualCurrentStep} >= ${targetStepIndex})`);
          }
        }
      }
      // === BUDGET DECREASE ===
      else if (fbCampaignStatus === 'active' && cpr !== null && cpr >= automation.cpr_scale_limit && cpr < automation.cpr_pause_limit && actualCurrentStep > 0) {
        const prevStep = actualCurrentStep - 1;
        const prevBudget = BUDGET_STEPS[prevStep];
        
        if (prevBudget < realTimeBudget && prevStep >= 0) {
          console.log(`[Automation] 📉 Decreasing: ${realTimeBudget} → ${prevBudget}`);
          const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, prevBudget);
          
          if (budgetResult.success) {
            actionTaken = 'decrease';
            
            await supabaseAdmin
              .from('budget_automations')
              .update({
                current_budget: prevBudget,
                current_step: prevStep,
                total_decreases: (automation.total_decreases || 0) + 1,
                last_action_at: getJakartaNow(),
                last_action_type: 'decrease'
              })
              .eq('id', automation.id);
            
            await supabaseAdmin
              .from('budget_automation_logs')
              .insert({
                automation_id: automation.id,
                action_type: 'decrease',
                previous_budget: realTimeBudget,
                new_budget: prevBudget,
                cpr, spent, purchase_count: purchaseCount,
                reason: `CPR ${Math.round(cpr)} >= scale limit ${automation.cpr_scale_limit}`
              });
            
            if (automation.telegram_notifications && automation.telegram_chat_id) {
              await sendTelegramNotification(automation.telegram_chat_id, 'decrease', {
                campaignName: automation.campaign_name,
                accountName: automation.ad_accounts?.name || 'Unknown',
                previousBudget: realTimeBudget,
                newBudget: prevBudget,
                cpr, cprScaleLimit: automation.cpr_scale_limit
              });
            }
          }
        }
      } else {
        console.log(`[Automation] ℹ️ No action needed`);
      }
      
      results.push({
        campaign: automation.campaign_name,
        userId: automation.user_id,
        action: actionTaken,
        spent, 
        purchaseCount,
        cpr: cpr ? Math.round(cpr) : null,
        campaignStatus: fbCampaignStatus,
        realtimeBudget: realTimeBudget,
        actualStep: actualCurrentStep
      });
      
    } catch (error) {
      console.error(`[Automation] ❌ Error:`, error);
      errors++;
      results.push({
        campaign: automation.campaign_name,
        userId: automation.user_id,
        action: 'error',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
  
  const duration = Date.now() - startTime;
  console.log(`[Automation] ✅ Done. Processed: ${processed}, Skipped: ${skipped}, NoData: ${noData}, Errors: ${errors}, Duration: ${duration}ms`);
  
  return { 
    processed, 
    skipped, 
    noData,
    errors, 
    total: automations.length, 
    batch: { number: batchNumber, total: totalBatches },
    duration, 
    results 
  };
}

// Run scheduler execution - ON/OFF campaigns based on schedule
async function runSchedulerExecution(
  schedulerBatch: number = 0,
  totalSchedulerBatches: number = 1
) {
  console.log(`[Scheduler] Starting execution (batch ${schedulerBatch}/${totalSchedulerBatches})...`);
  const startTime = Date.now();
  
  function getJakartaTimeString(): string {
    const now = new Date();
    const jakartaFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const parts = jakartaFormatter.formatToParts(now);
    const hour = parts.find(p => p.type === 'hour')?.value || '00';
    const minute = parts.find(p => p.type === 'minute')?.value || '00';
    return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  }
  
  function getJakartaDayName(): string {
    const now = new Date();
    const jakartaFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short'
    });
    const dayName = jakartaFormatter.format(now).toLowerCase();
    return dayName.substring(0, 3);
  }
  
  function isTimeMatch(schedulerTime: string, currentTime: string): boolean {
    const [schedHour, schedMin] = schedulerTime.split(':').map(Number);
    const [currHour, currMin] = currentTime.split(':').map(Number);
    
    const schedTotalMin = schedHour * 60 + schedMin;
    const currTotalMin = currHour * 60 + currMin;
    
    // Match within 2 minute tolerance (for cron reliability)
    return Math.abs(schedTotalMin - currTotalMin) <= 2;
  }
  
  const currentTime = getJakartaTimeString();
  const currentDay = getJakartaDayName();
  
  console.log(`[Scheduler] Current time: ${currentTime} WIB, Day: ${currentDay}`);
  
  // Fetch all enabled schedulers
  let query = supabaseAdmin
    .from('campaign_schedulers')
    .select(`
      *,
      ad_accounts (
        id,
        fb_account_id,
        name
      ),
      user_id
    `)
    .eq('is_enabled', true);
  
  // Apply batch offset for multiple cron jobs
  if (schedulerBatch > 0 && totalSchedulerBatches > 1) {
    const batchSize = Math.ceil(100 / totalSchedulerBatches); // Approximate
    const offset = (schedulerBatch - 1) * batchSize;
    query = query.range(offset, offset + batchSize - 1);
  }
  
  const { data: schedulers, error } = await query;

  if (error) {
    console.error('[Scheduler] Error fetching schedulers:', error);
    return { processed: 0, error: error.message };
  }

  if (!schedulers || schedulers.length === 0) {
    return { processed: 0, message: 'No enabled schedulers found' };
  }

  const results = {
    onActions: 0,
    offActions: 0,
    nightlyResets: 0,
    errors: 0,
    skipped: 0,
    details: [] as string[]
  };

  const credentialsCache: Record<string, any> = {};

  for (const scheduler of schedulers) {
    try {
      // Check if today is an active day
      if (!scheduler.active_days?.includes(currentDay)) {
        console.log(`[Scheduler] Skipping ${scheduler.name} - not active on ${currentDay}`);
        results.skipped++;
        continue;
      }
      
      let creds = credentialsCache[scheduler.user_id];
      if (!creds) {
        const { data: credsData } = await supabaseAdmin
          .from('fb_credentials')
          .select('*')
          .eq('user_id', scheduler.user_id)
          .single();
        
        if (credsData && credsData.is_valid) {
          credentialsCache[scheduler.user_id] = credsData;
          creds = credsData;
        }
      }

      if (!creds) {
        console.error(`[Scheduler] No FB credentials for user ${scheduler.user_id}`);
        results.errors++;
        continue;
      }

      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

      // ============================================
      // ON_OFF SCHEDULER (DEFAULT)
      // ============================================

      // Check ON time
      if (isTimeMatch(scheduler.on_time, currentTime)) {
        console.log(`[Scheduler] 🔔 ON time matched for ${scheduler.name} (${scheduler.on_time})`);

        for (const campaignId of scheduler.campaign_ids || []) {
          try {
            // Get current status first
            const campaignData = await fbApi.getCampaign(campaignId);
            const currentStatus = campaignData?.status?.toLowerCase();
            
            if (currentStatus !== 'active') {
              await fbApi.updateCampaignStatus(campaignId, 'ACTIVE');
              results.onActions++;
              console.log(`[Scheduler] ✅ Turned ON campaign ${campaignId}`);
            } else {
              console.log(`[Scheduler] ℹ️ Campaign ${campaignId} already active`);
            }
          } catch (e) {
            console.error(`[Scheduler] ❌ Failed to turn ON campaign ${campaignId}:`, e);
            results.errors++;
          }
        }

        await supabaseAdmin
          .from('campaign_schedulers')
          .update({ 
            last_on_at: new Date().toISOString(),
            last_action: 'on'
          })
          .eq('id', scheduler.id);

        results.details.push(`✅ Turned ON ${scheduler.campaign_ids?.length || 0} campaigns for "${scheduler.name}"`);
      }

      // Check OFF time
      if (isTimeMatch(scheduler.off_time, currentTime)) {
        console.log(`[Scheduler] 🔔 OFF time matched for ${scheduler.name} (${scheduler.off_time})`);

        for (const campaignId of scheduler.campaign_ids || []) {
          try {
            // Get current status first
            const campaignData = await fbApi.getCampaign(campaignId);
            const currentStatus = campaignData?.status?.toLowerCase();
            
            if (currentStatus !== 'paused') {
              await fbApi.updateCampaignStatus(campaignId, 'PAUSED');
              results.offActions++;
              console.log(`[Scheduler] ✅ Turned OFF campaign ${campaignId}`);
            } else {
              console.log(`[Scheduler] ℹ️ Campaign ${campaignId} already paused`);
            }
          } catch (e) {
            console.error(`[Scheduler] ❌ Failed to turn OFF campaign ${campaignId}:`, e);
            results.errors++;
          }
        }

        await supabaseAdmin
          .from('campaign_schedulers')
          .update({ 
            last_off_at: new Date().toISOString(),
            last_action: 'off'
          })
          .eq('id', scheduler.id);

        results.details.push(`✅ Turned OFF ${scheduler.campaign_ids?.length || 0} campaigns for "${scheduler.name}"`);
      }
    } catch (schedulerError) {
      console.error(`[Scheduler] Error processing scheduler ${scheduler.id}:`, schedulerError);
      results.errors++;
    }
  }

  // ============================================
  // AUTOMATIC NIGHTLY RESET (23:00 - 03:00 WIB)
  // ============================================
  // This runs inside the scheduler cron, no separate cron needed
  if (isNightlyResetWindow()) {
    console.log(`[Scheduler] 🌙 Nightly reset window active (23:00 - 03:00 Jakarta)`);
    
    const nightlyResetResult = await runAutomaticNightlyReset(credentialsCache);
    results.nightlyResets = nightlyResetResult.processed;
    results.details.push(...nightlyResetResult.details);
    
    if (nightlyResetResult.errors > 0) {
      results.errors += nightlyResetResult.errors;
    }
  }

  const duration = Date.now() - startTime;
  console.log(`[Scheduler] ✅ Completed in ${duration}ms: ON=${results.onActions}, OFF=${results.offActions}, NightlyResets=${results.nightlyResets}, Errors=${results.errors}`);

  return {
    currentTime,
    currentDay,
    batch: { number: schedulerBatch, total: totalSchedulerBatches },
    ...results,
    duration
  };
}

// Run automatic nightly reset - called from scheduler when in reset window
async function runAutomaticNightlyReset(credentialsCache: Record<string, any>) {
  console.log(`[NightlyReset] 🌙 Starting automatic nightly reset...`);
  const startTime = Date.now();
  
  const results = {
    processed: 0,
    errors: 0,
    details: [] as string[]
  };

  // Get all active automations that need reset
  const { data: automations, error: fetchError } = await supabaseAdmin
    .from('budget_automations')
    .select(`
      *,
      ad_accounts (
        id,
        fb_account_id,
        name
      )
    `)
    .eq('status', 'active')
    .eq('automation_mode', 'automation')
    .order('last_nightly_decrease', { ascending: true, nullsFirst: true })
    .limit(50);

  if (fetchError) {
    console.error('[NightlyReset] Error fetching automations:', fetchError);
    return { processed: 0, errors: 1, details: ['Error fetching automations'] };
  }

  if (!automations || automations.length === 0) {
    console.log('[NightlyReset] No automations found');
    return { processed: 0, errors: 0, details: ['No automations found'] };
  }

  // Filter automations that need reset
  const nowJakarta = getJakartaDate();
  const decreaseIntervalAgo = new Date(nowJakarta.getTime() - NIGHTLY_DECREASE_INTERVAL * 60 * 1000).toISOString();

  const eligibleAutomations = automations.filter(a => {
    // Check if last_nightly_decrease was more than NIGHTLY_DECREASE_INTERVAL minutes ago
    if (!a.last_nightly_decrease) return true;
    return a.last_nightly_decrease < decreaseIntervalAgo;
  });

  if (eligibleAutomations.length === 0) {
    console.log(`[NightlyReset] Waiting for ${NIGHTLY_DECREASE_INTERVAL} minute interval`);
    return { processed: 0, errors: 0, details: [`Waiting for ${NIGHTLY_DECREASE_INTERVAL} min interval`] };
  }

  console.log(`[NightlyReset] Found ${eligibleAutomations.length} automations to process`);

  for (const automation of eligibleAutomations) {
    try {
      console.log(`[NightlyReset] Processing: ${automation.campaign_name}`);

      let creds = credentialsCache[automation.user_id];
      if (!creds) {
        const { data: credsData } = await supabaseAdmin
          .from('fb_credentials')
          .select('*')
          .eq('user_id', automation.user_id)
          .single();

        if (credsData && credsData.is_valid) {
          credentialsCache[automation.user_id] = credsData;
          creds = credsData;
        }
      }

      if (!creds) {
        console.log(`[NightlyReset] ⚠️ No valid credentials for ${automation.campaign_name}`);
        continue;
      }

      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

      // Fetch realtime budget from Facebook
      let realTimeBudget = automation.current_budget;
      try {
        const campaignData = await fbApi.getCampaign(automation.fb_campaign_id);
        if (campaignData?.daily_budget) {
          realTimeBudget = parseFloat(campaignData.daily_budget);
          console.log(`[NightlyReset] 📊 Realtime budget from FB: ${realTimeBudget} (DB: ${automation.current_budget})`);

          // Update database if different
          if (realTimeBudget !== automation.current_budget) {
            await supabaseAdmin
              .from('budget_automations')
              .update({
                current_budget: realTimeBudget,
                current_step: getStepIndex(realTimeBudget)
              })
              .eq('id', automation.id);
            console.log(`[NightlyReset] 🔄 Updated DB budget to match FB: ${realTimeBudget}`);
          }
        }
      } catch (fbError) {
        console.log(`[NightlyReset] ⚠️ Could not fetch realtime budget: ${fbError}`);
      }

      const startingBudget = automation.starting_budget || BUDGET_STEPS[0];
      const startingStepIndex = getStepIndex(startingBudget);

      let currentBudget = realTimeBudget;
      let currentStep = getStepIndex(currentBudget);
      let totalStepsDecreased = 0;

      // Check if already at starting budget
      if (currentStep <= startingStepIndex) {
        console.log(`[NightlyReset] ℹ️ Already at starting step ${startingStepIndex}`);
        continue;
      }

      // Decrease budget towards starting budget (max 3 steps per run)
      for (let stepNum = 1; stepNum <= NIGHTLY_DECREASE_STEPS; stepNum++) {
        if (currentStep <= startingStepIndex) {
          console.log(`[NightlyReset] ✅ Reached starting step ${startingStepIndex}`);
          break;
        }

        const prevStep = Math.max(currentStep - 1, startingStepIndex);
        const prevBudget = BUDGET_STEPS[prevStep];

        if (prevBudget >= currentBudget) {
          console.log(`[NightlyReset] Cannot decrease further`);
          break;
        }

        console.log(`[NightlyReset] 📉 Step ${stepNum}: ${currentBudget} → ${prevBudget}`);

        const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, prevBudget);

        if (budgetResult.success) {
          totalStepsDecreased++;

          await supabaseAdmin
            .from('budget_automations')
            .update({
              current_budget: prevBudget,
              current_step: prevStep,
              total_decreases: (automation.total_decreases || 0) + 1,
              last_action_at: getJakartaNow(),
              last_action_type: 'nightly_decrease',
              last_nightly_decrease: getJakartaNow()
            })
            .eq('id', automation.id);

          await supabaseAdmin
            .from('budget_automation_logs')
            .insert({
              automation_id: automation.id,
              action_type: 'nightly_decrease',
              previous_budget: currentBudget,
              new_budget: prevBudget,
              reason: `Nightly reset: step ${currentStep} → ${prevStep} (towards starting budget ${startingBudget})`
            });

          currentBudget = prevBudget;
          currentStep = prevStep;

          console.log(`[NightlyReset] ✅ Step ${stepNum} success`);

          if (stepNum < NIGHTLY_DECREASE_STEPS && currentStep > startingStepIndex) {
            console.log(`[NightlyReset] ⏳ Waiting 2 seconds...`);
            await new Promise(resolve => setTimeout(resolve, NIGHTLY_DECREASE_DELAY));
          }
        } else {
          console.log(`[NightlyReset] ❌ Failed: ${budgetResult.error}`);
          break;
        }
      }

      if (totalStepsDecreased > 0) {
        results.processed++;

        if (automation.telegram_notifications && automation.telegram_chat_id) {
          await sendTelegramNotification(automation.telegram_chat_id, 'nightly_reset', {
            campaignName: automation.campaign_name,
            accountName: automation.ad_accounts?.name || 'Unknown',
            previousBudget: realTimeBudget,
            newBudget: currentBudget,
            startingBudget,
            stepsDecreased: totalStepsDecreased
          });
        }

        results.details.push(`🌙 ${automation.campaign_name}: ${realTimeBudget} → ${currentBudget} (-${totalStepsDecreased} steps)`);
      }

    } catch (error) {
      console.error(`[NightlyReset] ❌ Error:`, error);
      results.errors++;
    }
  }

  const duration = Date.now() - startTime;
  console.log(`[NightlyReset] ✅ Done. Processed: ${results.processed}, Errors: ${results.errors}, Duration: ${duration}ms`);

  return results;
}

// Run campaigns sync
async function runCampaignsSync(
  batchNumber: number = 0,
  totalBatches: number = 1
) {
  console.log(`[Campaigns] Starting sync (batch ${batchNumber}/${totalBatches})...`);
  
  const offset = batchNumber > 0 ? (batchNumber - 1) * 50 : 0;
  
  const { data: credentials } = await supabase
    .from('fb_credentials')
    .select('user_id, access_token, app_id, app_secret, is_valid')
    .eq('is_valid', true);

  if (!credentials || credentials.length === 0) {
    return { message: 'No users with valid credentials' };
  }

  const results = [];
  
  for (const cred of credentials) {
    try {
      const fbApi = new FacebookApiService(cred.access_token, cred.app_id, cred.app_secret);
      
      const { data: userAccounts } = await supabase
        .from('user_ad_accounts')
        .select('ad_account:ad_accounts(*)')
        .eq('user_id', cred.user_id)
        .eq('is_selected', true);

      const accounts = userAccounts?.map((ua: any) => ua.ad_account).filter(Boolean) || [];
      if (accounts.length === 0) continue;

      for (const account of accounts) {
        try {
          const { campaigns } = await fbApi.getCampaigns(account.fb_account_id);
          
          const campaignsToUpsert = campaigns.map(camp => {
            const insights = (camp as any).insights?.data?.[0] || {};
            const actions = insights.actions || [];
            const actionValues = insights.action_values || [];
            
            // Check for purchase actions - Facebook has multiple action types
            let purchaseCount = 0;
            let purchaseValue = 0;
            
            // Try exact matches first, in order of preference
            const exactMatchTypes = [
              'purchase',
              'omni_purchase',
              'offsite_conversion.fb_pixel_purchase',
            ];
            
            for (const actionType of exactMatchTypes) {
              const action = actions.find((a: any) => a.action_type === actionType);
              if (action && parseInt(action.value) > 0) {
                purchaseCount = parseInt(action.value);
                break;
              }
            }
            
            // If still no purchase, try partial matches
            if (purchaseCount === 0) {
              for (const action of actions) {
                if (action.action_type.toLowerCase().includes('purchase') && parseInt(action.value) > 0) {
                  purchaseCount = parseInt(action.value);
                  break;
                }
              }
            }
            
            // Get purchase value
            for (const actionType of exactMatchTypes) {
              const actionVal = actionValues.find((a: any) => a.action_type === actionType);
              if (actionVal && parseFloat(actionVal.value) > 0) {
                purchaseValue = parseFloat(actionVal.value);
                break;
              }
            }
            
            return {
              id: uuidv4(),
              fb_campaign_id: camp.id,
              ad_account_id: account.id,
              name: camp.name,
              status: camp.status,
              objective: camp.objective,
              daily_budget: camp.daily_budget ? parseFloat(camp.daily_budget) : null,
              lifetime_budget: camp.lifetime_budget ? parseFloat(camp.lifetime_budget) : null,
              spent: parseFloat(insights.spend) || 0,
              impressions: parseInt(insights.impressions) || 0,
              clicks: parseInt(insights.clicks) || 0,
              reach: parseInt(insights.reach) || 0,
              purchase_count: purchaseCount,
              purchase_value: purchaseValue,
              start_time: camp.start_time || null,
              stop_time: camp.stop_time || null,
            };
          });

          if (campaignsToUpsert.length > 0) {
            await supabase.from('campaigns').upsert(campaignsToUpsert, { onConflict: 'fb_campaign_id' });
          }
        } catch (e) {
          console.error(`Error syncing account:`, e);
        }
      }

      results.push({ userId: cred.user_id });
    } catch (e) {
      console.error(`Error processing user:`, e);
    }
  }

  return { processedUsers: results.length, results };
}

// GET - Health check and manual trigger
export async function GET(request: NextRequest) {
  const nowJakarta = getJakartaDate();
  const checkIntervalAgo = new Date(nowJakarta.getTime() - DEFAULT_CHECK_INTERVAL * 60 * 1000).toISOString();
  
  const urlSecret = request.nextUrl.searchParams.get('secret');
  const querySyncType = request.nextUrl.searchParams.get('syncType');
  const queryBatchNumber = request.nextUrl.searchParams.get('batchNumber');
  const queryTotalBatches = request.nextUrl.searchParams.get('totalBatches');
  const querySchedulerBatch = request.nextUrl.searchParams.get('schedulerBatch');
  const queryTotalSchedulerBatches = request.nextUrl.searchParams.get('totalSchedulerBatches');
  const isVercelCron = request.headers.get('x-vercel-cron') === 'true';
  
  // If it's a cron call with secret, run the appropriate sync
  if (isVercelCron || urlSecret) {
    if (urlSecret && urlSecret !== CRON_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const syncType = querySyncType || 'scheduler';
    const batchNumber = queryBatchNumber ? parseInt(queryBatchNumber) : 0;
    const totalBatches = queryTotalBatches ? parseInt(queryTotalBatches) : 1;
    const schedulerBatch = querySchedulerBatch ? parseInt(querySchedulerBatch) : 0;
    const totalSchedulerBatches = queryTotalSchedulerBatches ? parseInt(queryTotalSchedulerBatches) : 1;
    
    const startTime = Date.now();
    
    console.log(`[Cron GET] Running ${syncType} (batch ${batchNumber}/${totalBatches})...`);
    console.log(`[Cron GET] Jakarta time: ${getJakartaNow()}`);
    
    if (syncType === 'scheduler') {
      const result = await runSchedulerExecution(schedulerBatch, totalSchedulerBatches);
      const duration = Date.now() - startTime;
      
      await logCronRun('scheduler', 'completed', 'Scheduler execution completed', {
        ...result,
        duration: `${duration}ms`
      });
      
      return NextResponse.json({
        success: true,
        message: `Scheduler execution completed in ${duration}ms`,
        batch: { number: schedulerBatch, total: totalSchedulerBatches },
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }
    
    if (syncType === 'automation') {
      const result = await runAutomationCheck(DEFAULT_BATCH_SIZE, 28000, false, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      
      await logCronRun('automation', 'completed', `Processed ${result.processed} automations`, {
        ...result,
        duration: `${duration}ms`
      });
      
      return NextResponse.json({
        success: true,
        message: `Automation check completed in ${duration}ms`,
        batch: { number: batchNumber, total: totalBatches },
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }
    
    if (syncType === 'nightly_reset') {
      // Force run nightly reset regardless of time window
      console.log(`[Cron GET] 🌙 Force running nightly reset`);
      const result = await runNightlyReset(DEFAULT_BATCH_SIZE, 28000, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      
      await logCronRun('nightly_reset', 'completed', `Nightly reset processed ${result.processed} automations`, {
        ...result,
        duration: `${duration}ms`
      });
      
      return NextResponse.json({
        success: true,
        message: `Nightly reset completed in ${duration}ms`,
        batch: { number: batchNumber, total: totalBatches },
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }
    
    if (syncType === 'all') {
      const schedulerResult = await runSchedulerExecution(schedulerBatch, totalSchedulerBatches);
      const automationResult = await runAutomationCheck(DEFAULT_BATCH_SIZE, 28000, false, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      
      return NextResponse.json({
        success: true,
        message: `Completed in ${duration}ms`,
        batch: {
          automation: { number: batchNumber, total: totalBatches },
          scheduler: { number: schedulerBatch, total: totalSchedulerBatches }
        },
        scheduler: schedulerResult,
        automation: automationResult,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }
  }
  
  // Health check response
  const { count: totalAutomations } = await supabaseAdmin
    .from('budget_automations')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'active')
    .eq('automation_mode', 'automation');
  
  const { count: needsCheck } = await supabaseAdmin
    .from('budget_automations')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'active')
    .eq('automation_mode', 'automation')
    .or(`last_check_at.is.null,last_check_at.lt.${checkIntervalAgo}`);
  
  const { count: totalUsers } = await supabaseAdmin
    .from('fb_credentials')
    .select('*', { count: 'exact', head: true })
    .eq('is_valid', true);
  
  const { count: totalSchedulers } = await supabaseAdmin
    .from('campaign_schedulers')
    .select('*', { count: 'exact', head: true })
    .eq('is_enabled', true);
  
  const { data: lastRuns } = await supabaseAdmin
    .from('cron_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(5);
  
  return NextResponse.json({ 
    status: 'ok', 
    message: 'Cron endpoint is active',
    timestamp: new Date().toISOString(),
    jakartaTime: getJakartaNow(),
    jakartaHour: getJakartaHour(),
    isNightlyResetWindow: isNightlyResetWindow(),
    stats: {
      totalActiveAutomations: totalAutomations || 0,
      needsCheckAutomations: needsCheck || 0,
      totalValidUsers: totalUsers || 0,
      totalEnabledSchedulers: totalSchedulers || 0
    },
    cronjobConfig: {
      // For multiple cron jobs
      singleCron: `?secret=${CRON_SECRET}&syncType=all`,
      nightlyReset: `?secret=${CRON_SECRET}&syncType=nightly_reset`,
      multipleCrons: [
        `?secret=${CRON_SECRET}&syncType=scheduler`,
        `?secret=${CRON_SECRET}&syncType=automation&batchNumber=1&totalBatches=5`,
        `?secret=${CRON_SECRET}&syncType=automation&batchNumber=2&totalBatches=5`,
        `?secret=${CRON_SECRET}&syncType=automation&batchNumber=3&totalBatches=5`,
        `?secret=${CRON_SECRET}&syncType=automation&batchNumber=4&totalBatches=5`,
        `?secret=${CRON_SECRET}&syncType=automation&batchNumber=5&totalBatches=5`
      ]
    },
    lastRuns
  }, { status: 200 });
}
