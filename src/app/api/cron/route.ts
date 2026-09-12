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
const DEFAULT_BATCH_SIZE = 50;
const DEFAULT_CHECK_INTERVAL = 5; // minutes
const NIGHTLY_RESET_START_HOUR = 23;
const NIGHTLY_RESET_END_HOUR = 3;
const NIGHTLY_DECREASE_INTERVAL = 2; // minutes between decreases
const NIGHTLY_DECREASE_STEPS = 3;    // steps per run
const NIGHTLY_DECREASE_DELAY = 2000; // 2 seconds delay between steps
const NIGHTLY_BATCH_SIZE = 20;       // lebih kecil dari default supaya tidak timeout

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

function isNightlyResetWindow(): boolean {
  const hour = getJakartaHour();
  return hour >= NIGHTLY_RESET_START_HOUR || hour < NIGHTLY_RESET_END_HOUR;
}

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

function getMaxStepIndex(maxBudget: number): number {
  if (!maxBudget || maxBudget === 0) return BUDGET_STEPS.length - 1;
  for (let i = BUDGET_STEPS.length - 1; i >= 0; i--) {
    if (BUDGET_STEPS[i] <= maxBudget) return i;
  }
  return BUDGET_STEPS.length - 1;
}

const DEFAULT_STANDARD_RULES = [
  { purchase_count: 1, min_spent: 0, step_index: 0 },
  { purchase_count: 2, min_spent: 0, step_index: 1 },
  { purchase_count: 3, min_spent: 0, step_index: 2 },
  { purchase_count: 4, min_spent: 0, step_index: 3 },
  { purchase_count: 5, min_spent: 0, step_index: 4 },
  { purchase_count: 6, min_spent: 0, step_index: 5 },
  { purchase_count: 7, min_spent: 0, step_index: 6 },
  { purchase_count: 8, min_spent: 0, step_index: 7 },
  { purchase_count: 9, min_spent: 0, step_index: 8 },
  { purchase_count: 10, min_spent: 0, step_index: 9 },
  { purchase_count: 11, min_spent: 0, step_index: 10 },
  { purchase_count: 12, min_spent: 0, step_index: 11 },
  { purchase_count: 13, min_spent: 100000, step_index: 12 },
  { purchase_count: 14, min_spent: 100000, step_index: 13 },
  { purchase_count: 15, min_spent: 120000, step_index: 14 },
  { purchase_count: 16, min_spent: 120000, step_index: 15 },
  { purchase_count: 17, min_spent: 140000, step_index: 16 },
  { purchase_count: 18, min_spent: 140000, step_index: 17 },
  { purchase_count: 19, min_spent: 160000, step_index: 18 },
  { purchase_count: 20, min_spent: 160000, step_index: 19 },
  { purchase_count: 21, min_spent: 180000, step_index: 20 },
  { purchase_count: 22, min_spent: 200000, step_index: 21 },
  { purchase_count: 24, min_spent: 240000, step_index: 22 },
  { purchase_count: 25, min_spent: 300000, step_index: 23 },
  { purchase_count: 26, min_spent: 400000, step_index: 24 },
  { purchase_count: 27, min_spent: 500000, step_index: 25 },
  { purchase_count: 28, min_spent: 890000, step_index: 26 },
];

const DEFAULT_BARBAR_RULES = [
  { purchase_count: 1, min_spent: 0, step_index: 0 },
  { purchase_count: 2, min_spent: 0, step_index: 2 },
  { purchase_count: 3, min_spent: 0, step_index: 4 },
  { purchase_count: 4, min_spent: 0, step_index: 6 },
  { purchase_count: 5, min_spent: 0, step_index: 8 },
  { purchase_count: 6, min_spent: 0, step_index: 10 },
  { purchase_count: 7, min_spent: 89000, step_index: 12 },
  { purchase_count: 8, min_spent: 120000, step_index: 14 },
  { purchase_count: 9, min_spent: 140000, step_index: 16 },
  { purchase_count: 10, min_spent: 160000, step_index: 18 },
  { purchase_count: 11, min_spent: 180000, step_index: 20 },
  { purchase_count: 12, min_spent: 200000, step_index: 22 },
  { purchase_count: 13, min_spent: 300000, step_index: 24 },
  { purchase_count: 14, min_spent: 500000, step_index: 26 }
];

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
      reason: `Spent ${spent} < min_spent ${highestEligible.min_spent} for ${highestEligible.purchase_count} purchases`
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

// ============================================================
// NIGHTLY RESET - FIXED
// Perubahan vs versi lama:
// 1. Pagination benar: batchNumber=1→offset=0, batchNumber=2→offset=20, dst
// 2. Order by id (konsisten), bukan last_nightly_decrease
// 3. Selalu pakai .range() bukan .limit()
// 4. Load semua credentials sekaligus sebelum loop (batch query)
// 5. Skip FB getCampaign untuk hemat waktu, langsung updateCampaignBudget
// 6. Log detail per campaign untuk debug
// ============================================================
async function runNightlyReset(
  batchSize: number = NIGHTLY_BATCH_SIZE,
  maxProcessingTime: number = 25000,
  batchNumber: number = 1,
  totalBatches: number = 1
) {
  console.log(`[Nightly] 🌙 Starting batch ${batchNumber}/${totalBatches}, batchSize=${batchSize}`);
  const startTime = Date.now();

  // FIX 1: Pagination benar
  // batchNumber=1 → offset=0  (row 1–20)
  // batchNumber=2 → offset=20 (row 21–40)
  // batchNumber=3 → offset=40 (row 41–60)
  const offset = (batchNumber - 1) * batchSize;

  // FIX 2: Ambil semua active automation di range ini
  // Filter current_budget > starting_budget dilakukan di memory
  // karena Supabase tidak support compare dua kolom langsung
  const { data: automations, error: fetchError } = await supabaseAdmin
    .from('budget_automations')
    .select(`
      id,
      user_id,
      campaign_name,
      fb_campaign_id,
      current_budget,
      current_step,
      starting_budget,
      total_decreases,
      last_nightly_decrease,
      telegram_notifications,
      telegram_chat_id,
      ad_accounts (
        id,
        fb_account_id,
        name
      )
    `)
    .eq('status', 'active')
    .eq('automation_mode', 'automation')
    .order('id', { ascending: true }) // FIX 3: order by id agar tiap batch selalu dapat slice yang sama
    .range(offset, offset + batchSize - 1); // FIX 4: selalu pakai range

  if (fetchError) {
    console.error('[Nightly] ❌ Error fetching:', fetchError);
    return { processed: 0, skipped: 0, errors: 0, total: 0, batch: { number: batchNumber, total: totalBatches }, error: fetchError.message };
  }

  if (!automations || automations.length === 0) {
    console.log(`[Nightly] Batch ${batchNumber} kosong - tidak ada data di range ini`);
    return {
      processed: 0, skipped: 0, errors: 0, total: 0,
      batch: { number: batchNumber, total: totalBatches },
      message: `Batch ${batchNumber} kosong`
    };
  }

  console.log(`[Nightly] Batch ${batchNumber}: fetched ${automations.length} automations (offset ${offset})`);

  // FIX 5: Filter di memory
  const nowJakarta = getJakartaDate();
  const decreaseIntervalAgo = new Date(
    nowJakarta.getTime() - NIGHTLY_DECREASE_INTERVAL * 60 * 1000
  ).toISOString();

  const eligibleAutomations = automations.filter(a => {
    const startingBudget = a.starting_budget || BUDGET_STEPS[0];

    // Skip jika sudah di starting budget
    if (a.current_budget <= startingBudget) {
      console.log(`[Nightly] Skip "${a.campaign_name}": current_budget(${a.current_budget}) <= starting_budget(${startingBudget})`);
      return false;
    }

    // Skip jika baru saja di-decrease (interval belum lewat)
    if (a.last_nightly_decrease && a.last_nightly_decrease >= decreaseIntervalAgo) {
      console.log(`[Nightly] Skip "${a.campaign_name}": interval belum lewat (last: ${a.last_nightly_decrease})`);
      return false;
    }

    return true;
  });

  const skippedCount = automations.length - eligibleAutomations.length;
  console.log(`[Nightly] ${automations.length} fetched → ${eligibleAutomations.length} eligible, ${skippedCount} skipped`);

  if (eligibleAutomations.length === 0) {
    return {
      processed: 0,
      skipped: skippedCount,
      errors: 0,
      total: automations.length,
      batch: { number: batchNumber, total: totalBatches },
      message: 'Semua campaign di batch ini sudah di starting budget atau interval belum lewat'
    };
  }

  // FIX 6: Load semua credentials sekaligus (1 query, bukan N query)
  const userIds = [...new Set(eligibleAutomations.map(a => a.user_id))];
  const { data: allCreds } = await supabaseAdmin
    .from('fb_credentials')
    .select('user_id, access_token, app_id, app_secret, is_valid')
    .in('user_id', userIds)
    .eq('is_valid', true);

  const credentialsMap: Record<string, any> = {};
  (allCreds || []).forEach(c => { credentialsMap[c.user_id] = c; });

  console.log(`[Nightly] Credentials loaded: ${Object.keys(credentialsMap).length}/${userIds.length} users valid`);

  const results = [];
  let processed = 0;
  let skipped = skippedCount;
  let errors = 0;

  for (const automation of eligibleAutomations) {
    // Cek timeout sebelum proses tiap campaign
    const elapsed = Date.now() - startTime;
    if (elapsed >= maxProcessingTime) {
      console.log(`[Nightly] ⏰ Timeout ${elapsed}ms - berhenti di campaign ke-${processed + 1}`);
      break;
    }

    const startingBudget = automation.starting_budget || BUDGET_STEPS[0];
    const startingStepIndex = getStepIndex(startingBudget);
    let currentBudget = automation.current_budget;
    let currentStep = getStepIndex(currentBudget);

    console.log(`[Nightly] Processing "${automation.campaign_name}": budget=${currentBudget} (step ${currentStep}) → target step ${startingStepIndex} (${startingBudget})`);

    // Validasi step - double check sebelum call FB API
    if (currentStep <= startingStepIndex) {
      console.log(`[Nightly] Skip "${automation.campaign_name}": step sudah sama/lebih rendah dari starting (${currentStep} <= ${startingStepIndex})`);
      skipped++;
      results.push({
        campaign: automation.campaign_name,
        action: 'skipped',
        reason: `currentStep(${currentStep}) <= startingStepIndex(${startingStepIndex})`,
        currentBudget,
        startingBudget
      });
      continue;
    }

    // Cek credentials
    const creds = credentialsMap[automation.user_id];
    if (!creds) {
      console.log(`[Nightly] ⚠️ No valid credentials untuk user ${automation.user_id} - skip "${automation.campaign_name}"`);
      skipped++;
      results.push({
        campaign: automation.campaign_name,
        action: 'skipped',
        reason: 'No valid Facebook credentials'
      });
      continue;
    }

    try {
      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
      const budgetBefore = currentBudget;
      let totalStepsDecreased = 0;

      // Loop decrease: maksimal NIGHTLY_DECREASE_STEPS step per run
      for (let stepNum = 1; stepNum <= NIGHTLY_DECREASE_STEPS; stepNum++) {
        if (currentStep <= startingStepIndex) {
          console.log(`[Nightly] "${automation.campaign_name}" sudah mencapai starting step`);
          break;
        }

        const prevStep = Math.max(currentStep - 1, startingStepIndex);
        const prevBudget = BUDGET_STEPS[prevStep];

        if (prevBudget >= currentBudget) {
          console.log(`[Nightly] Cannot decrease further`);
          break;
        }

        console.log(`[Nightly] 📉 "${automation.campaign_name}" step ${stepNum}: ${currentBudget} → ${prevBudget} (step ${currentStep}→${prevStep})`);

        const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, prevBudget);

        if (budgetResult.success) {
          totalStepsDecreased++;
          currentBudget = prevBudget;
          currentStep = prevStep;

          // Update DB setiap step berhasil
          await supabaseAdmin
            .from('budget_automations')
            .update({
              current_budget: prevBudget,
              current_step: prevStep,
              total_decreases: (automation.total_decreases || 0) + totalStepsDecreased,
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
              previous_budget: stepNum === 1 ? budgetBefore : BUDGET_STEPS[currentStep + 1],
              new_budget: prevBudget,
              reason: `Nightly reset step ${currentStep + 1}→${prevStep} (target: step ${startingStepIndex}, starting: ${startingBudget})`
            });

          console.log(`[Nightly] ✅ Step ${stepNum} berhasil: ${automation.campaign_name} = ${prevBudget}`);

          // Delay antar step kecuali step terakhir
          if (stepNum < NIGHTLY_DECREASE_STEPS && currentStep > startingStepIndex) {
            await new Promise(r => setTimeout(r, NIGHTLY_DECREASE_DELAY));
          }
        } else {
          console.log(`[Nightly] ❌ FB update gagal untuk "${automation.campaign_name}": ${budgetResult.error}`);
          break;
        }
      }

      if (totalStepsDecreased > 0) {
        processed++;

        // Kirim notif Telegram kalau aktif
        if (automation.telegram_notifications && automation.telegram_chat_id) {
          await sendTelegramNotification(automation.telegram_chat_id, 'nightly_reset', {
            campaignName: automation.campaign_name,
            accountName: (automation.ad_accounts as any)?.name || 'Unknown',
            previousBudget: budgetBefore,
            newBudget: currentBudget,
            startingBudget,
            stepsDecreased: totalStepsDecreased
          });
        }
      }

      results.push({
        campaign: automation.campaign_name,
        action: totalStepsDecreased > 0 ? 'decreased' : 'no_change',
        previousBudget: budgetBefore,
        newBudget: currentBudget,
        stepsDecreased: totalStepsDecreased,
        startingBudget,
        startingStep: startingStepIndex,
        finalStep: currentStep
      });

    } catch (error) {
      errors++;
      console.error(`[Nightly] ❌ Error processing "${automation.campaign_name}":`, error);
      results.push({
        campaign: automation.campaign_name,
        action: 'error',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  const duration = Date.now() - startTime;
  console.log(`[Nightly] ✅ Batch ${batchNumber} selesai: processed=${processed}, skipped=${skipped}, errors=${errors}, duration=${duration}ms`);

  return {
    processed,
    skipped,
    errors,
    total: automations.length,
    eligible: eligibleAutomations.length,
    batch: { number: batchNumber, total: totalBatches },
    duration,
    results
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

    const querySyncType = request.nextUrl.searchParams.get('syncType');
    const queryBatchSize = request.nextUrl.searchParams.get('batchSize');
    const queryTimeout = request.nextUrl.searchParams.get('timeout');
    const queryForce = request.nextUrl.searchParams.get('force');
    const queryBatchNumber = request.nextUrl.searchParams.get('batchNumber');
    const queryTotalBatches = request.nextUrl.searchParams.get('totalBatches');
    const querySchedulerBatch = request.nextUrl.searchParams.get('schedulerBatch');
    const queryTotalSchedulerBatches = request.nextUrl.searchParams.get('totalSchedulerBatches');

    const body = await request.json().catch(() => ({}));
    const {
      syncType = querySyncType || 'automation',
      batchSize = queryBatchSize ? parseInt(queryBatchSize) : DEFAULT_BATCH_SIZE,
      timeout = queryTimeout ? parseInt(queryTimeout) : DEFAULT_TIMEOUT,
      force = queryForce === 'true' || body.force || false,
      batchNumber = queryBatchNumber ? parseInt(queryBatchNumber) : 1,
      totalBatches = queryTotalBatches ? parseInt(queryTotalBatches) : 1,
      schedulerBatch = querySchedulerBatch ? parseInt(querySchedulerBatch) : 0,
      totalSchedulerBatches = queryTotalSchedulerBatches ? parseInt(queryTotalSchedulerBatches) : 1
    } = body;

    const maxProcessingTime = Math.min(timeout * 0.9, 300000);

    console.log(`[Cron] Starting ${syncType} - batch: ${batchNumber}/${totalBatches}`);
    console.log(`[Cron] Jakarta time: ${getJakartaNow()}, Hour: ${getJakartaHour()}`);

    if (syncType === 'automation') {
      const result = await runAutomationCheck(batchSize, maxProcessingTime, force, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      await logCronRun('automation', 'completed', `Processed ${result.processed} automations`, { ...result, batchNumber, totalBatches, duration: `${duration}ms` });
      return NextResponse.json({ success: true, message: `Automation check completed in ${duration}ms`, batch: { number: batchNumber, total: totalBatches }, result, timestamp: new Date().toISOString() }, { status: 200 });
    }

    if (syncType === 'campaigns') {
      const result = await runCampaignsSync(batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      await logCronRun('campaigns', 'completed', `Synced campaigns`, { ...result, duration: `${duration}ms` });
      return NextResponse.json({ success: true, message: `Campaigns sync completed in ${duration}ms`, result, timestamp: new Date().toISOString() }, { status: 200 });
    }

    if (syncType === 'nightly_reset') {
      if (!isNightlyResetWindow()) {
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: 'Not in nightly reset window (23:00-03:00 WIB)',
          jakartaHour: getJakartaHour()
        }, { status: 200 });
      }

      // Gunakan NIGHTLY_BATCH_SIZE (20) bukan DEFAULT_BATCH_SIZE (50)
      const nightlyBatchSize = queryBatchSize ? parseInt(queryBatchSize) : NIGHTLY_BATCH_SIZE;
      console.log(`[Cron] 🌙 Running nightly reset batch ${batchNumber}/${totalBatches}, batchSize=${nightlyBatchSize}`);

      const result = await runNightlyReset(nightlyBatchSize, maxProcessingTime, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      await logCronRun('nightly_reset', 'completed', `Nightly reset batch ${batchNumber}: processed ${result.processed}`, { ...result, batchNumber, totalBatches, duration: `${duration}ms` });

      return NextResponse.json({
        success: true,
        message: `Nightly reset batch ${batchNumber}/${totalBatches} completed in ${duration}ms`,
        batch: { number: batchNumber, total: totalBatches },
        result,
        timestamp: new Date().toISOString()
      }, { status: 200 });
    }

    if (syncType === 'scheduler') {
      const result = await runSchedulerExecution(schedulerBatch, totalSchedulerBatches);
      const duration = Date.now() - startTime;
      await logCronRun('scheduler', 'completed', `Scheduler execution completed`, { ...result, schedulerBatch, totalSchedulerBatches, duration: `${duration}ms` });
      return NextResponse.json({ success: true, message: `Scheduler execution completed in ${duration}ms`, batch: { number: schedulerBatch, total: totalSchedulerBatches }, result, timestamp: new Date().toISOString() }, { status: 200 });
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
    return NextResponse.json({ error: 'Internal server error', message: errorMessage, duration: `${duration}ms` }, { status: 500 });
  }
}

// Semua fungsi di bawah ini TIDAK DIUBAH sama sekali
// =====================================================

async function runAutomationCheck(
  batchSize: number = 50,
  maxProcessingTime: number = 28000,
  force: boolean = false,
  batchNumber: number = 0,
  totalBatches: number = 1
) {
  console.log(`[Automation] Starting check (force: ${force}, batch ${batchNumber}/${totalBatches})...`);
  const startTime = Date.now();

  let { data: standardRules } = await supabaseAdmin.from('standard_scaling_rules').select('*').order('purchase_count', { ascending: true });
  let { data: barbarRules } = await supabaseAdmin.from('barbar_scaling_rules').select('*').order('purchase_count', { ascending: true });

  if (!standardRules || standardRules.length === 0) { standardRules = DEFAULT_STANDARD_RULES as any; }
  if (!barbarRules || barbarRules.length === 0) { barbarRules = DEFAULT_BARBAR_RULES as any; }

  const offset = batchNumber > 0 ? (batchNumber - 1) * batchSize : 0;

  let query = supabaseAdmin
    .from('budget_automations')
    .select(`*, ad_accounts (id, fb_account_id, name)`)
    .eq('status', 'active')
    .eq('automation_mode', 'automation')
    .order('last_check_at', { ascending: true, nullsFirst: true });

  if (!force) {
    const nowJakarta = getJakartaDate();
    const checkIntervalAgo = new Date(nowJakarta.getTime() - DEFAULT_CHECK_INTERVAL * 60 * 1000).toISOString();
    query = query.or(`last_check_at.is.null,last_check_at.lt.${checkIntervalAgo}`);
  }

  if (batchNumber > 0) {
    query = query.range(offset, offset + batchSize - 1);
  } else {
    query = query.limit(batchSize);
  }

  const { data: automations, error: fetchError } = await query;

  if (fetchError) { return { processed: 0, error: fetchError.message }; }
  if (!automations || automations.length === 0) { return { processed: 0, message: 'No automations need checking' }; }

  const today = getJakartaToday();
  const results = [];
  let processed = 0, skipped = 0, noData = 0, errors = 0;
  const credentialsCache: Record<string, any> = {};

  for (const automation of automations) {
    const elapsed = Date.now() - startTime;
    if (elapsed >= maxProcessingTime) { break; }

    try {
      let creds = credentialsCache[automation.user_id];
      if (!creds) {
        const { data: credsData } = await supabaseAdmin.from('fb_credentials').select('*').eq('user_id', automation.user_id).single();
        if (credsData && credsData.is_valid) { credentialsCache[automation.user_id] = credsData; creds = credsData; }
      }

      if (!creds) {
        skipped++;
        results.push({ campaign: automation.campaign_name, userId: automation.user_id, action: 'skipped', reason: 'No valid Facebook credentials' });
        continue;
      }

      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
      let fbCampaignData: any = null;
      let realTimeBudget = automation.current_budget;
      let fbCampaignStatus = 'unknown';

      try {
        fbCampaignData = await fbApi.getCampaign(automation.fb_campaign_id);
        if (fbCampaignData) {
          fbCampaignStatus = fbCampaignData.status?.toLowerCase() || 'unknown';
          if (fbCampaignData.daily_budget) {
            realTimeBudget = parseFloat(fbCampaignData.daily_budget);
            if (realTimeBudget !== automation.current_budget) {
              await supabaseAdmin.from('budget_automations').update({ current_budget: realTimeBudget, current_step: getStepIndex(realTimeBudget) }).eq('id', automation.id);
            }
          }
        }
      } catch (fbError) { console.log(`[Automation] ⚠️ Could not fetch campaign data: ${fbError}`); }

      let insights;
      try {
        insights = await fbApi.getCampaignInsights(automation.fb_campaign_id, { start: today, end: today });
      } catch (insightError) { insights = null; }

      if (!insights) {
        await supabaseAdmin.from('budget_automations').update({ last_check_at: getJakartaNow(), campaign_status: fbCampaignStatus.toUpperCase() }).eq('id', automation.id);
        noData++;
        results.push({ campaign: automation.campaign_name, userId: automation.user_id, action: 'no_data', reason: 'No insights from Facebook' });
        continue;
      }

      const spent = parseFloat(insights.spend) || 0;
      let purchaseCount = 0;

      if (insights.actions && Array.isArray(insights.actions)) {
        const exactMatchTypes = ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'];
        for (const actionType of exactMatchTypes) {
          const action = insights.actions.find((a: any) => a.action_type === actionType);
          if (action && parseInt(action.value) > 0) { purchaseCount = parseInt(action.value); break; }
        }
        if (purchaseCount === 0) {
          for (const action of insights.actions) {
            if (action.action_type.toLowerCase().includes('purchase') && parseInt(action.value) > 0) { purchaseCount = parseInt(action.value); break; }
          }
        }
      }

      const cpr = purchaseCount > 0 ? spent / purchaseCount : null;
      const spendPauseLimit = automation.spend_pause_limit || 0;
      const actualCurrentStep = getStepIndex(realTimeBudget);

      await supabaseAdmin.from('budget_automations').update({
        last_check_at: getJakartaNow(), last_cpr: cpr, last_purchase_count: purchaseCount,
        last_spent: spent, campaign_status: fbCampaignStatus.toUpperCase(),
        current_budget: realTimeBudget, current_step: actualCurrentStep
      }).eq('id', automation.id);

      processed++;
      const maxBudget = automation.max_budget || 0;
      const maxStepIndex = getMaxStepIndex(maxBudget);
      let actionTaken = 'none';

      const shouldPauseForSpend = purchaseCount === 0 && spendPauseLimit > 0 && spent >= spendPauseLimit;
      const shouldPauseForCPR = purchaseCount > 0 && cpr !== null && cpr >= automation.cpr_pause_limit;

      if ((shouldPauseForSpend || shouldPauseForCPR) && fbCampaignStatus !== 'paused') {
        const pauseReason = shouldPauseForSpend ? `Spend ${spent} >= limit ${spendPauseLimit} with 0 purchases` : `CPR ${Math.round(cpr!)} >= pause limit ${automation.cpr_pause_limit}`;
        const pauseResult = await fbApi.updateCampaignStatus(automation.fb_campaign_id, 'PAUSED');
        if (pauseResult.success) {
          actionTaken = 'paused';
          await supabaseAdmin.from('budget_automations').update({ campaign_status: 'PAUSED', total_paused_events: (automation.total_paused_events || 0) + 1, last_action_at: getJakartaNow(), last_action_type: 'pause' }).eq('id', automation.id);
          await supabaseAdmin.from('budget_automation_logs').insert({ automation_id: automation.id, action_type: 'pause', previous_status: 'active', new_status: 'paused', cpr, spent, purchase_count: purchaseCount, reason: pauseReason });
          if (automation.telegram_notifications && automation.telegram_chat_id) {
            await sendTelegramNotification(automation.telegram_chat_id, 'pause', { campaignName: automation.campaign_name, accountName: automation.ad_accounts?.name || 'Unknown', cpr, cprLimit: automation.cpr_pause_limit, spent, purchases: purchaseCount, spendPauseLimit, pauseReason });
          }
        }
      } else if (fbCampaignStatus === 'paused' && automation.auto_resume) {
        const shouldResume = (cpr === null && (spendPauseLimit === 0 || spent < spendPauseLimit)) || (cpr !== null && cpr < automation.cpr_scale_limit);
        if (shouldResume) {
          const resumeResult = await fbApi.updateCampaignStatus(automation.fb_campaign_id, 'ACTIVE');
          if (resumeResult.success) {
            actionTaken = 'resumed';
            await supabaseAdmin.from('budget_automations').update({ campaign_status: 'ACTIVE', total_resumed_events: (automation.total_resumed_events || 0) + 1, last_action_at: getJakartaNow(), last_action_type: 'resume' }).eq('id', automation.id);
            await supabaseAdmin.from('budget_automation_logs').insert({ automation_id: automation.id, action_type: 'resume', previous_status: 'paused', new_status: 'active', cpr, spent, purchase_count: purchaseCount, reason: cpr === null ? 'Auto Resume (no purchase data, spend under limit)' : `CPR ${Math.round(cpr)} < scale limit - Auto Resume` });
            if (automation.telegram_notifications && automation.telegram_chat_id) {
              await sendTelegramNotification(automation.telegram_chat_id, 'resume', { campaignName: automation.campaign_name, accountName: automation.ad_accounts?.name || 'Unknown', cpr, cprLimit: automation.cpr_scale_limit });
            }
          }
        }
      } else if (fbCampaignStatus === 'active' && cpr !== null && cpr < automation.cpr_scale_limit && automation.scaling_mode === 'standard') {
        const { rule: applicableRule } = findApplicableRule(standardRules!, purchaseCount, spent);
        if (applicableRule) {
          const targetStepIndex = Math.min(applicableRule.step_index, maxStepIndex);
          if (targetStepIndex > actualCurrentStep) {
            const nextStep = Math.min(actualCurrentStep + 1, targetStepIndex, maxStepIndex);
            const nextBudget = BUDGET_STEPS[nextStep];
            const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, nextBudget);
            if (budgetResult.success) {
              actionTaken = 'increase';
              await supabaseAdmin.from('budget_automations').update({ current_budget: nextBudget, current_step: nextStep, total_increases: (automation.total_increases || 0) + 1, last_action_at: getJakartaNow(), last_action_type: 'increase' }).eq('id', automation.id);
              await supabaseAdmin.from('budget_automation_logs').insert({ automation_id: automation.id, action_type: 'increase', previous_budget: realTimeBudget, new_budget: nextBudget, cpr, spent, purchase_count: purchaseCount, reason: `Standard: step ${actualCurrentStep} → ${nextStep}` });
              if (automation.telegram_notifications && automation.telegram_chat_id) {
                await sendTelegramNotification(automation.telegram_chat_id, 'increase', { campaignName: automation.campaign_name, accountName: automation.ad_accounts?.name || 'Unknown', previousBudget: realTimeBudget, newBudget: nextBudget, cpr, mode: 'Standard' });
              }
            }
          }
        }
      } else if (fbCampaignStatus === 'active' && cpr !== null && cpr < automation.cpr_scale_limit && automation.scaling_mode === 'barbar') {
        const { rule: applicableRule } = findApplicableRule(barbarRules!, purchaseCount, spent);
        if (applicableRule) {
          const targetStepIndex = Math.min(applicableRule.step_index, maxStepIndex);
          if (targetStepIndex > actualCurrentStep) {
            let currentBudget = realTimeBudget;
            let currentStep = actualCurrentStep;
            let totalStepsIncreased = 0;
            for (let stepNum = 1; stepNum <= 2; stepNum++) {
              if (currentStep >= targetStepIndex) break;
              const nextStep = Math.min(currentStep + 1, targetStepIndex, maxStepIndex);
              const nextBudget = BUDGET_STEPS[nextStep];
              const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, nextBudget);
              if (budgetResult.success) {
                totalStepsIncreased++;
                await supabaseAdmin.from('budget_automations').update({ current_budget: nextBudget, current_step: nextStep, total_increases: (automation.total_increases || 0) + 1, last_action_at: getJakartaNow(), last_action_type: 'increase' }).eq('id', automation.id);
                await supabaseAdmin.from('budget_automation_logs').insert({ automation_id: automation.id, action_type: 'increase', previous_budget: currentBudget, new_budget: nextBudget, cpr, spent, purchase_count: purchaseCount, reason: `Barbar step ${stepNum}: ${currentStep}→${nextStep}` });
                currentBudget = nextBudget; currentStep = nextStep;
                actionTaken = `increase_barbar_${stepNum}`;
                if (stepNum < 2 && currentStep < targetStepIndex) { await new Promise(r => setTimeout(r, 2000)); }
              } else { break; }
            }
            realTimeBudget = currentBudget;
            if (totalStepsIncreased > 0 && automation.telegram_notifications && automation.telegram_chat_id) {
              await sendTelegramNotification(automation.telegram_chat_id, 'increase', { campaignName: automation.campaign_name, accountName: automation.ad_accounts?.name || 'Unknown', previousBudget: realTimeBudget, newBudget: currentBudget, cpr, mode: 'Barbar', stepsIncreased: totalStepsIncreased });
            }
          }
        }
      } else if (fbCampaignStatus === 'active' && cpr !== null && cpr >= automation.cpr_scale_limit && cpr < automation.cpr_pause_limit && actualCurrentStep > 0) {
        const prevStep = actualCurrentStep - 1;
        const prevBudget = BUDGET_STEPS[prevStep];
        if (prevBudget < realTimeBudget && prevStep >= 0) {
          const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, prevBudget);
          if (budgetResult.success) {
            actionTaken = 'decrease';
            await supabaseAdmin.from('budget_automations').update({ current_budget: prevBudget, current_step: prevStep, total_decreases: (automation.total_decreases || 0) + 1, last_action_at: getJakartaNow(), last_action_type: 'decrease' }).eq('id', automation.id);
            await supabaseAdmin.from('budget_automation_logs').insert({ automation_id: automation.id, action_type: 'decrease', previous_budget: realTimeBudget, new_budget: prevBudget, cpr, spent, purchase_count: purchaseCount, reason: `CPR ${Math.round(cpr)} >= scale limit ${automation.cpr_scale_limit}` });
            if (automation.telegram_notifications && automation.telegram_chat_id) {
              await sendTelegramNotification(automation.telegram_chat_id, 'decrease', { campaignName: automation.campaign_name, accountName: automation.ad_accounts?.name || 'Unknown', previousBudget: realTimeBudget, newBudget: prevBudget, cpr, cprScaleLimit: automation.cpr_scale_limit });
            }
          }
        }
      }

      results.push({ campaign: automation.campaign_name, userId: automation.user_id, action: actionTaken, spent, purchaseCount, cpr: cpr ? Math.round(cpr) : null, campaignStatus: fbCampaignStatus, realtimeBudget: realTimeBudget, actualStep: actualCurrentStep });

    } catch (error) {
      errors++;
      results.push({ campaign: automation.campaign_name, userId: automation.user_id, action: 'error', error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  const duration = Date.now() - startTime;
  return { processed, skipped, noData, errors, total: automations.length, batch: { number: batchNumber, total: totalBatches }, duration, results };
}

async function runSchedulerExecution(
  schedulerBatch: number = 0,
  totalSchedulerBatches: number = 1
) {
  console.log(`[Scheduler] Starting execution (batch ${schedulerBatch}/${totalSchedulerBatches})...`);
  const startTime = Date.now();

  function getJakartaTimeString(): string {
    const now = new Date();
    const jakartaFormatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false });
    const parts = jakartaFormatter.formatToParts(now);
    const hour = parts.find(p => p.type === 'hour')?.value || '00';
    const minute = parts.find(p => p.type === 'minute')?.value || '00';
    return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  }

  function getJakartaDayName(): string {
    const now = new Date();
    const jakartaFormatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', weekday: 'short' });
    return jakartaFormatter.format(now).toLowerCase().substring(0, 3);
  }

  function isTimeMatch(schedulerTime: string, currentTime: string): boolean {
    const [schedHour, schedMin] = schedulerTime.split(':').map(Number);
    const [currHour, currMin] = currentTime.split(':').map(Number);
    return Math.abs((schedHour * 60 + schedMin) - (currHour * 60 + currMin)) <= 2;
  }

  function wasRecentlyExecuted(lastExecutedAt: string | null): boolean {
    if (!lastExecutedAt) return false;
    return new Date(lastExecutedAt).getTime() > Date.now() - 5 * 60 * 1000;
  }

  const currentTime = getJakartaTimeString();
  const currentDay = getJakartaDayName();
  console.log(`[Scheduler] Current time: ${currentTime} WIB, Day: ${currentDay}`);

  let query = supabaseAdmin.from('campaign_schedulers').select(`*, ad_accounts (id, fb_account_id, name), user_id`).eq('is_enabled', true);
  if (schedulerBatch > 0 && totalSchedulerBatches > 1) {
    const batchSize = Math.ceil(100 / totalSchedulerBatches);
    const offset = (schedulerBatch - 1) * batchSize;
    query = query.range(offset, offset + batchSize - 1);
  }

  const { data: schedulers, error } = await query;
  if (error) { return { processed: 0, error: error.message }; }
  if (!schedulers || schedulers.length === 0) { return { processed: 0, message: 'No enabled schedulers found' }; }

  const results = { onActions: 0, offActions: 0, errors: 0, skipped: 0, details: [] as string[] };
  const credentialsCache: Record<string, any> = {};

  for (const scheduler of schedulers) {
    try {
      if (!scheduler.active_days?.includes(currentDay)) { results.skipped++; continue; }

      let creds = credentialsCache[scheduler.user_id];
      if (!creds) {
        const { data: credsData } = await supabaseAdmin.from('fb_credentials').select('*').eq('user_id', scheduler.user_id).single();
        if (credsData && credsData.is_valid) { credentialsCache[scheduler.user_id] = credsData; creds = credsData; }
      }
      if (!creds) { results.errors++; continue; }

      const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

      if (isTimeMatch(scheduler.on_time, currentTime)) {
        if (wasRecentlyExecuted(scheduler.last_on_at)) {
          results.details.push(`⏭️ Skipped ON "${scheduler.name}" (already executed within 5 min)`);
        } else {
          for (const campaignId of scheduler.campaign_ids || []) {
            try {
              const campaignData = await fbApi.getCampaign(campaignId);
              if (campaignData?.status?.toLowerCase() !== 'active') { await fbApi.updateCampaignStatus(campaignId, 'ACTIVE'); results.onActions++; }
            } catch (e) { results.errors++; }
          }
          await supabaseAdmin.from('campaign_schedulers').update({ last_on_at: new Date().toISOString(), last_action: 'on' }).eq('id', scheduler.id);
          results.details.push(`✅ Turned ON ${scheduler.campaign_ids?.length || 0} campaigns for "${scheduler.name}"`);
        }
      }

      if (isTimeMatch(scheduler.off_time, currentTime)) {
        if (wasRecentlyExecuted(scheduler.last_off_at)) {
          results.details.push(`⏭️ Skipped OFF "${scheduler.name}" (already executed within 5 min)`);
        } else {
          for (const campaignId of scheduler.campaign_ids || []) {
            try {
              const campaignData = await fbApi.getCampaign(campaignId);
              if (campaignData?.status?.toLowerCase() !== 'paused') { await fbApi.updateCampaignStatus(campaignId, 'PAUSED'); results.offActions++; }
            } catch (e) { results.errors++; }
          }
          await supabaseAdmin.from('campaign_schedulers').update({ last_off_at: new Date().toISOString(), last_action: 'off' }).eq('id', scheduler.id);
          results.details.push(`✅ Turned OFF ${scheduler.campaign_ids?.length || 0} campaigns for "${scheduler.name}"`);
        }
      }
    } catch (schedulerError) { results.errors++; }
  }

  const duration = Date.now() - startTime;
  return { currentTime, currentDay, batch: { number: schedulerBatch, total: totalSchedulerBatches }, ...results, duration };
}

async function runCampaignsSync(batchNumber: number = 0, totalBatches: number = 1) {
  console.log(`[Campaigns] Starting sync (batch ${batchNumber}/${totalBatches})...`);

  const { data: credentials } = await supabase.from('fb_credentials').select('user_id, access_token, app_id, app_secret, is_valid').eq('is_valid', true);
  if (!credentials || credentials.length === 0) { return { message: 'No users with valid credentials' }; }

  const results = [];
  for (const cred of credentials) {
    try {
      const fbApi = new FacebookApiService(cred.access_token, cred.app_id, cred.app_secret);
      const { data: userAccounts } = await supabase.from('user_ad_accounts').select('ad_account:ad_accounts(*)').eq('user_id', cred.user_id).eq('is_selected', true);
      const accounts = userAccounts?.map((ua: any) => ua.ad_account).filter(Boolean) || [];
      if (accounts.length === 0) continue;

      for (const account of accounts) {
        try {
          const { campaigns } = await fbApi.getCampaigns(account.fb_account_id);
          const campaignsToUpsert = campaigns.map(camp => {
            const insights = (camp as any).insights?.data?.[0] || {};
            const actions = insights.actions || [];
            const actionValues = insights.action_values || [];
            let purchaseCount = 0, purchaseValue = 0;
            const exactMatchTypes = ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'];
            for (const actionType of exactMatchTypes) {
              const action = actions.find((a: any) => a.action_type === actionType);
              if (action && parseInt(action.value) > 0) { purchaseCount = parseInt(action.value); break; }
            }
            if (purchaseCount === 0) {
              for (const action of actions) {
                if (action.action_type.toLowerCase().includes('purchase') && parseInt(action.value) > 0) { purchaseCount = parseInt(action.value); break; }
              }
            }
            for (const actionType of exactMatchTypes) {
              const actionVal = actionValues.find((a: any) => a.action_type === actionType);
              if (actionVal && parseFloat(actionVal.value) > 0) { purchaseValue = parseFloat(actionVal.value); break; }
            }
            return {
              id: uuidv4(), fb_campaign_id: camp.id, ad_account_id: account.id, name: camp.name,
              status: camp.status, objective: camp.objective,
              daily_budget: camp.daily_budget ? parseFloat(camp.daily_budget) : null,
              lifetime_budget: camp.lifetime_budget ? parseFloat(camp.lifetime_budget) : null,
              spent: parseFloat(insights.spend) || 0, impressions: parseInt(insights.impressions) || 0,
              clicks: parseInt(insights.clicks) || 0, reach: parseInt(insights.reach) || 0,
              purchase_count: purchaseCount, purchase_value: purchaseValue,
              start_time: camp.start_time || null, stop_time: camp.stop_time || null,
            };
          });
          if (campaignsToUpsert.length > 0) { await supabase.from('campaigns').upsert(campaignsToUpsert, { onConflict: 'fb_campaign_id' }); }
        } catch (e) { console.error(`Error syncing account:`, e); }
      }
      results.push({ userId: cred.user_id });
    } catch (e) { console.error(`Error processing user:`, e); }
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

  if (isVercelCron || urlSecret) {
    if (urlSecret && urlSecret !== CRON_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const syncType = querySyncType || 'scheduler';
    const batchNumber = queryBatchNumber ? parseInt(queryBatchNumber) : 1;
    const totalBatches = queryTotalBatches ? parseInt(queryTotalBatches) : 1;
    const schedulerBatch = querySchedulerBatch ? parseInt(querySchedulerBatch) : 0;
    const totalSchedulerBatches = queryTotalSchedulerBatches ? parseInt(queryTotalSchedulerBatches) : 1;
    const startTime = Date.now();

    if (syncType === 'scheduler') {
      const result = await runSchedulerExecution(schedulerBatch, totalSchedulerBatches);
      const duration = Date.now() - startTime;
      await logCronRun('scheduler', 'completed', 'Scheduler execution completed', { ...result, duration: `${duration}ms` });
      return NextResponse.json({ success: true, message: `Scheduler execution completed in ${duration}ms`, batch: { number: schedulerBatch, total: totalSchedulerBatches }, result, timestamp: new Date().toISOString() }, { status: 200 });
    }

    if (syncType === 'automation') {
      const result = await runAutomationCheck(DEFAULT_BATCH_SIZE, 28000, false, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      await logCronRun('automation', 'completed', `Processed ${result.processed} automations`, { ...result, duration: `${duration}ms` });
      return NextResponse.json({ success: true, message: `Automation check completed in ${duration}ms`, batch: { number: batchNumber, total: totalBatches }, result, timestamp: new Date().toISOString() }, { status: 200 });
    }

    if (syncType === 'nightly_reset') {
      if (!isNightlyResetWindow()) {
        return NextResponse.json({ success: true, skipped: true, reason: 'Not in nightly reset window (23:00-03:00 WIB)', jakartaHour: getJakartaHour() }, { status: 200 });
      }
      const nightlyBatchSize = request.nextUrl.searchParams.get('batchSize') ? parseInt(request.nextUrl.searchParams.get('batchSize')!) : NIGHTLY_BATCH_SIZE;
      const result = await runNightlyReset(nightlyBatchSize, 25000, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      await logCronRun('nightly_reset', 'completed', `Nightly reset batch ${batchNumber}: processed ${result.processed}`, { ...result, duration: `${duration}ms` });
      return NextResponse.json({ success: true, message: `Nightly reset batch ${batchNumber}/${totalBatches} completed in ${duration}ms`, batch: { number: batchNumber, total: totalBatches }, result, timestamp: new Date().toISOString() }, { status: 200 });
    }

    if (syncType === 'all') {
      const schedulerResult = await runSchedulerExecution(schedulerBatch, totalSchedulerBatches);
      const automationResult = await runAutomationCheck(DEFAULT_BATCH_SIZE, 28000, false, batchNumber, totalBatches);
      const duration = Date.now() - startTime;
      return NextResponse.json({ success: true, message: `Completed in ${duration}ms`, batch: { automation: { number: batchNumber, total: totalBatches }, scheduler: { number: schedulerBatch, total: totalSchedulerBatches } }, scheduler: schedulerResult, automation: automationResult, timestamp: new Date().toISOString() }, { status: 200 });
    }
  }

  const { count: totalAutomations } = await supabaseAdmin.from('budget_automations').select('*', { count: 'exact', head: true }).eq('status', 'active').eq('automation_mode', 'automation');
  const { count: needsCheck } = await supabaseAdmin.from('budget_automations').select('*', { count: 'exact', head: true }).eq('status', 'active').eq('automation_mode', 'automation').or(`last_check_at.is.null,last_check_at.lt.${checkIntervalAgo}`);
  const { count: totalUsers } = await supabaseAdmin.from('fb_credentials').select('*', { count: 'exact', head: true }).eq('is_valid', true);
  const { count: totalSchedulers } = await supabaseAdmin.from('campaign_schedulers').select('*', { count: 'exact', head: true }).eq('is_enabled', true);
  const { data: lastRuns } = await supabaseAdmin.from('cron_logs').select('*').order('created_at', { ascending: false }).limit(5);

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
      // Setup di cron-job.org: semua jalan setiap 2 menit, jam 23:00-03:00
      nightly_reset_batch_1: `?secret=${CRON_SECRET}&syncType=nightly_reset&batchNumber=1&totalBatches=5`,
      nightly_reset_batch_2: `?secret=${CRON_SECRET}&syncType=nightly_reset&batchNumber=2&totalBatches=5`,
      nightly_reset_batch_3: `?secret=${CRON_SECRET}&syncType=nightly_reset&batchNumber=3&totalBatches=5`,
      nightly_reset_batch_4: `?secret=${CRON_SECRET}&syncType=nightly_reset&batchNumber=4&totalBatches=5`,
      nightly_reset_batch_5: `?secret=${CRON_SECRET}&syncType=nightly_reset&batchNumber=5&totalBatches=5`,
    },
    lastRuns
  }, { status: 200 });
}
