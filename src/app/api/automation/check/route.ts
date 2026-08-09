import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';

// Budget steps array
const BUDGET_STEPS = [
  100000, 120000, 144000, 172800, 207360, 248832, 298598, 358317,
  429981, 515977, 619172, 743007, 891608, 1069930, 1283916, 1540699,
  1848839, 2218606, 2662328, 3194793, 3833752, 4600503, 5520603,
  6624723, 7949668, 9539601, 11447522
];

// Delay helper
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Get step index for budget
function getStepIndex(budget: number): number {
  for (let i = BUDGET_STEPS.length - 1; i >= 0; i--) {
    if (budget >= BUDGET_STEPS[i]) return i;
  }
  return 0;
}

// Get the max step index based on max_budget
function getMaxStepIndex(maxBudget: number): number {
  if (!maxBudget || maxBudget === 0) return BUDGET_STEPS.length - 1;
  for (let i = BUDGET_STEPS.length - 1; i >= 0; i--) {
    if (BUDGET_STEPS[i] <= maxBudget) return i;
  }
  return BUDGET_STEPS.length - 1;
}

// POST - Run automation checks for all active automations
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId } = body;
    
    // Get all active automations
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
      .eq('automation_mode', 'automation');
    
    if (userId) {
      query = query.eq('user_id', userId);
    }
    
    const { data: automations, error: fetchError } = await query;
    
    if (fetchError) {
      console.error('Error fetching automations:', fetchError);
      return NextResponse.json({ error: 'Failed to fetch automations' }, { status: 500 });
    }
    
    if (!automations || automations.length === 0) {
      return NextResponse.json({ message: 'No active automations to process', processed: 0 });
    }
    
    // Get standard scaling rules
    const { data: standardRules, error: standardRulesError } = await supabaseAdmin
      .from('standard_scaling_rules')
      .select('*')
      .order('purchase_count', { ascending: true });
    
    // Get barbar scaling rules
    const { data: barbarRules, error: barbarRulesError } = await supabaseAdmin
      .from('barbar_scaling_rules')
      .select('*')
      .order('purchase_count', { ascending: true });
    
    if (standardRulesError || !standardRules) {
      console.error('Error fetching standard rules:', standardRulesError);
      return NextResponse.json({ error: 'Failed to fetch standard scaling rules' }, { status: 500 });
    }
    
    if (barbarRulesError || !barbarRules) {
      console.error('Error fetching barbar rules:', barbarRulesError);
      return NextResponse.json({ error: 'Failed to fetch barbar scaling rules' }, { status: 500 });
    }
    
    const results = [];
    const today = new Date().toISOString().split('T')[0];
    
    // Process each automation
    for (const automation of automations) {
      try {
        // Get user's Facebook credentials
        const { data: creds, error: credsError } = await supabaseAdmin
          .from('fb_credentials')
          .select('*')
          .eq('user_id', automation.user_id)
          .single();
        
        if (credsError || !creds) {
          results.push({
            automationId: automation.id,
            campaign: automation.campaign_name,
            success: false,
            error: 'No Facebook credentials'
          });
          continue;
        }
        
        // Get campaign insights from Facebook (today's data)
        const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
        const insights = await fbApi.getCampaignInsights(automation.fb_campaign_id, { start: today, end: today });
        
        if (!insights) {
          results.push({
            automationId: automation.id,
            campaign: automation.campaign_name,
            success: false,
            error: 'Failed to fetch campaign insights'
          });
          continue;
        }
        
        // Parse insights
        const spent = parseFloat(insights.spend) || 0;
        const purchaseCount = parseInt(
          insights.actions?.find((a: { action_type: string; value: string }) => a.action_type === 'purchase')?.value || '0'
        ) || 0;
        
        // Calculate CPR (Cost Per Result)
        const cpr = purchaseCount > 0 ? spent / purchaseCount : (spent > 0 ? Infinity : 0);
        
        // Get campaign status from Facebook
        const campaignData = await fbApi.getCampaign(automation.fb_campaign_id);
        const fbCampaignStatus = campaignData?.status?.toLowerCase() || 'unknown';
        
        // Update last check data
        await supabaseAdmin
          .from('budget_automations')
          .update({
            last_check_at: new Date().toISOString(),
            last_cpr: cpr === Infinity ? null : cpr,
            last_purchase_count: purchaseCount,
            last_spent: spent
          })
          .eq('id', automation.id);
        
        // Get max step index based on user's max_budget setting
        const maxBudget = automation.max_budget || 0;
        const maxStepIndex = getMaxStepIndex(maxBudget);
        
        let actionTaken = 'none';
        let newBudget = automation.current_budget;
        let newStep = automation.current_step;
        let newStatus = automation.status;
        
        // === PAUSE LOGIC ===
        // If CPR >= pause limit, pause the campaign
        if (cpr >= automation.cpr_pause_limit && fbCampaignStatus !== 'paused') {
          // Pause campaign on Facebook
          const pauseResult = await fbApi.updateCampaignStatus(automation.fb_campaign_id, 'PAUSED');
          
          if (pauseResult.success) {
            newStatus = 'paused';
            actionTaken = 'paused';
            
            await supabaseAdmin
              .from('budget_automations')
              .update({
                status: 'paused',
                total_paused_events: (automation.total_paused_events || 0) + 1,
                last_action_at: new Date().toISOString(),
                last_action_type: 'pause'
              })
              .eq('id', automation.id);
            
            // Log the action
            await supabaseAdmin
              .from('budget_automation_logs')
              .insert({
                automation_id: automation.id,
                action_type: 'pause',
                previous_status: automation.status,
                new_status: 'paused',
                cpr: cpr === Infinity ? null : cpr,
                spent: spent,
                purchase_count: purchaseCount,
                reason: `CPR ${cpr === Infinity ? '∞' : Math.round(cpr)} >= pause limit ${automation.cpr_pause_limit}`
              });
          }
        }
        // === RESUME LOGIC ===
        // If campaign is paused and auto_resume is enabled and CPR improved (below scale limit)
        else if (automation.status === 'paused' && automation.auto_resume && cpr < automation.cpr_scale_limit) {
          const resumeResult = await fbApi.updateCampaignStatus(automation.fb_campaign_id, 'ACTIVE');
          
          if (resumeResult.success) {
            newStatus = 'active';
            actionTaken = 'resumed';
            
            await supabaseAdmin
              .from('budget_automations')
              .update({
                status: 'active',
                total_resumed_events: (automation.total_resumed_events || 0) + 1,
                last_action_at: new Date().toISOString(),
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
                cpr: cpr === Infinity ? null : cpr,
                spent: spent,
                purchase_count: purchaseCount,
                reason: `CPR ${Math.round(cpr)} < scale limit ${automation.cpr_scale_limit}, auto resume enabled`
              });
          }
        }
        // === BUDGET INCREASE LOGIC (Standard Mode) ===
        else if (automation.status === 'active' && cpr < automation.cpr_scale_limit && automation.scaling_mode === 'standard') {
          // Find the rule that matches current purchase count
          // Get the highest applicable rule (where purchase_count <= current purchaseCount)
          let applicableRule = null;
          for (let i = standardRules.length - 1; i >= 0; i--) {
            if (purchaseCount >= standardRules[i].purchase_count) {
              applicableRule = standardRules[i];
              break;
            }
          }
          
          if (applicableRule) {
            // Check minimum spent requirement
            const minSpentMet = spent >= applicableRule.min_spent;
            
            // Get target step
            let targetStepIndex = applicableRule.step_index;
            
            // Cap at max step based on user's max_budget
            if (targetStepIndex > maxStepIndex) {
              targetStepIndex = maxStepIndex;
            }
            
            // STEP-BY-STEP INCREASE (no jumping)
            // Only increase 1 step per check, not directly to target
            if (targetStepIndex > automation.current_step && minSpentMet) {
              const nextStep = Math.min(automation.current_step + 1, targetStepIndex, maxStepIndex);
              const nextBudget = BUDGET_STEPS[nextStep];
              
              // Only increase if new budget is higher than current
              if (nextBudget > automation.current_budget) {
                // Update budget on Facebook
                const budgetResult = await fbApi.updateCampaignBudget(automation.fb_campaign_id, nextBudget);
                
                if (budgetResult.success) {
                  newBudget = nextBudget;
                  newStep = nextStep;
                  actionTaken = 'increase';
                  
                  await supabaseAdmin
                    .from('budget_automations')
                    .update({
                      current_budget: nextBudget,
                      current_step: nextStep,
                      total_increases: (automation.total_increases || 0) + 1,
                      last_action_at: new Date().toISOString(),
                      last_action_type: 'increase'
                    })
                    .eq('id', automation.id);
                  
                  await supabaseAdmin
                    .from('budget_automation_logs')
                    .insert({
                      automation_id: automation.id,
                      action_type: 'increase',
                      previous_budget: automation.current_budget,
                      new_budget: nextBudget,
                      cpr: cpr === Infinity ? null : cpr,
                      spent: spent,
                      purchase_count: purchaseCount,
                      reason: `Standard mode: Purchase ${purchaseCount} >= rule ${applicableRule.purchase_count}, min spent ${minSpentMet ? 'met' : 'not met'}, step ${automation.current_step} → ${nextStep}, CPR ${Math.round(cpr)} < scale limit`
                    });
                }
              }
            }
          }
        }
        // === BUDGET INCREASE LOGIC (Barbar Mode) ===
        // Barbar mode: Increases 2 steps per execution
        // But increases 1 step, waits 3 seconds, then increases another step (for safety)
        else if (automation.status === 'active' && cpr < automation.cpr_scale_limit && automation.scaling_mode === 'barbar') {
          // Find the rule that matches current purchase count
          let applicableRule = null;
          for (let i = barbarRules.length - 1; i >= 0; i--) {
            if (purchaseCount >= barbarRules[i].purchase_count) {
              applicableRule = barbarRules[i];
              break;
            }
          }
          
          if (applicableRule) {
            // Check minimum spent requirement
            const minSpentMet = spent >= applicableRule.min_spent;
            
            // Get target step
            let targetStepIndex = applicableRule.step_index;
            
            // Cap at max step based on user's max_budget
            if (targetStepIndex > maxStepIndex) {
              targetStepIndex = maxStepIndex;
            }
            
            // STEP-BY-STEP INCREASE for Barbar Mode
            // Increase 2 steps per execution: 1 step + 3 seconds + 1 step
            if (targetStepIndex > automation.current_step && minSpentMet) {
              // First step increase
              const firstStep = Math.min(automation.current_step + 1, targetStepIndex, maxStepIndex);
              const firstBudget = BUDGET_STEPS[firstStep];
              
              if (firstBudget > automation.current_budget) {
                // Update budget on Facebook (first step)
                const budgetResult1 = await fbApi.updateCampaignBudget(automation.fb_campaign_id, firstBudget);
                
                if (budgetResult1.success) {
                  newBudget = firstBudget;
                  newStep = firstStep;
                  actionTaken = 'increase_barbar_step1';
                  
                  // Update database after first step
                  await supabaseAdmin
                    .from('budget_automations')
                    .update({
                      current_budget: firstBudget,
                      current_step: firstStep,
                      total_increases: (automation.total_increases || 0) + 1,
                      last_action_at: new Date().toISOString(),
                      last_action_type: 'increase'
                    })
                    .eq('id', automation.id);
                  
                  await supabaseAdmin
                    .from('budget_automation_logs')
                    .insert({
                      automation_id: automation.id,
                      action_type: 'increase',
                      previous_budget: automation.current_budget,
                      new_budget: firstBudget,
                      cpr: cpr === Infinity ? null : cpr,
                      spent: spent,
                      purchase_count: purchaseCount,
                      reason: `Barbar mode step 1/2: Purchase ${purchaseCount}, step ${automation.current_step} → ${firstStep}, CPR ${Math.round(cpr)} < scale limit`
                    });
                  
                  // Wait 3 seconds before second step (safety)
                  await delay(3000);
                  
                  // Second step increase (if not at target yet)
                  if (firstStep < targetStepIndex) {
                    const secondStep = Math.min(firstStep + 1, targetStepIndex, maxStepIndex);
                    const secondBudget = BUDGET_STEPS[secondStep];
                    
                    if (secondBudget > firstBudget) {
                      // Update budget on Facebook (second step)
                      const budgetResult2 = await fbApi.updateCampaignBudget(automation.fb_campaign_id, secondBudget);
                      
                      if (budgetResult2.success) {
                        newBudget = secondBudget;
                        newStep = secondStep;
                        actionTaken = 'increase_barbar';
                        
                        await supabaseAdmin
                          .from('budget_automations')
                          .update({
                            current_budget: secondBudget,
                            current_step: secondStep,
                            total_increases: (automation.total_increases || 0) + 2,
                            last_action_at: new Date().toISOString(),
                            last_action_type: 'increase'
                          })
                          .eq('id', automation.id);
                        
                        await supabaseAdmin
                          .from('budget_automation_logs')
                          .insert({
                            automation_id: automation.id,
                            action_type: 'increase',
                            previous_budget: firstBudget,
                            new_budget: secondBudget,
                            cpr: cpr === Infinity ? null : cpr,
                            spent: spent,
                            purchase_count: purchaseCount,
                            reason: `Barbar mode step 2/2: Purchase ${purchaseCount}, step ${firstStep} → ${secondStep}, CPR ${Math.round(cpr)} < scale limit`
                          });
                      }
                    }
                  }
                }
              }
            }
          }
        }
        
        results.push({
          automationId: automation.id,
          campaign: automation.campaign_name,
          success: true,
          action: actionTaken,
          cpr: cpr === Infinity ? '∞' : Math.round(cpr),
          purchaseCount,
          spent,
          previousBudget: automation.current_budget,
          newBudget,
          previousStep: automation.current_step,
          newStep,
          status: newStatus
        });
        
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error(`Error processing automation ${automation.id}:`, errorMessage);
        results.push({
          automationId: automation.id,
          campaign: automation.campaign_name,
          success: false,
          error: errorMessage
        });
      }
    }
    
    return NextResponse.json({
      processed: results.length,
      results,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Automation check error:', errorMessage);
    return NextResponse.json({ error: 'Internal server error', message: errorMessage }, { status: 500 });
  }
}

// GET - Get automation status for a user
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }
    
    // Get automations with latest data
    const { data: automations, error } = await supabaseAdmin
      .from('budget_automations')
      .select(`
        *,
        ad_accounts (
          id,
          fb_account_id,
          name
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    
    if (error) {
      return NextResponse.json({ error: 'Failed to fetch automations' }, { status: 500 });
    }
    
    // Get scaling rules
    const { data: standardRules } = await supabaseAdmin
      .from('standard_scaling_rules')
      .select('*')
      .order('purchase_count', { ascending: true });
    
    const { data: barbarRules } = await supabaseAdmin
      .from('barbar_scaling_rules')
      .select('*')
      .order('purchase_count', { ascending: true });
    
    return NextResponse.json({
      automations,
      standardRules,
      barbarRules,
      budgetSteps: BUDGET_STEPS
    });
    
  } catch (error) {
    console.error('Get automation status error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
