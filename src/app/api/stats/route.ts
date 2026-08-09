import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';

// Jakarta timezone helper - using Intl API for accurate timezone conversion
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

// GET - Get dashboard stats for user with real-time data from Facebook API
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    // Default ke Jakarta timezone, bukan UTC
    const jakartaToday = getJakartaToday();
    const from = request.nextUrl.searchParams.get('from') || jakartaToday;
    const to = request.nextUrl.searchParams.get('to') || jakartaToday;
    
    console.log(`[Stats] Fetching data for user ${userId}, date: ${from} to ${to} (Jakarta)`);
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    // Get user's Facebook credentials
    const { data: creds, error: credsError } = await supabase
      .from('fb_credentials')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (credsError || !creds) {
      return NextResponse.json({ 
        stats: {
          totalSpent: 0,
          totalPurchases: 0,
          avgCPR: 0,
          avgROAS: 0,
          totalPurchaseValue: 0,
        },
        accounts: [],
        campaigns: [],
        adsets: [],
        alerts: [],
        hasData: false,
        dateRange: { from, to },
      }, { status: 200 });
    }

    // Get user's selected ad accounts (from database for mapping)
    const { data: userAccounts, error: uaError } = await supabase
      .from('user_ad_accounts')
      .select(`
        ad_account_id,
        is_selected,
        ad_accounts (
          id,
          fb_account_id,
          name,
          account_status,
          currency,
          amount_spent,
          balance,
          spend_cap
        )
      `)
      .eq('user_id', userId)
      .eq('is_selected', true);  // Only get SELECTED accounts

    if (uaError) {
      console.error('[Stats] Error fetching user accounts:', uaError);
    }
    
    console.log(`[Stats] Found ${userAccounts?.length || 0} selected accounts for user ${userId}`);

    // Filter out any null ad_accounts (in case foreign key doesn't match)
    const dbAccounts = userAccounts?.map(ua => ua.ad_accounts).filter(Boolean) || [];
    
    console.log(`[Stats] After filtering, ${dbAccounts.length} valid accounts to process`);

    // Fetch real-time data from Facebook API
    const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
    const dateRange = { start: from, end: to };
    
    // Fetch campaigns with date-filtered insights for each account
    let allCampaigns: any[] = [];
    let allAccounts: any[] = [];
    let totalSpent = 0;
    let totalPurchases = 0;
    let totalPurchaseValue = 0;
    
    // Process accounts with delay to avoid rate limiting
    for (let i = 0; i < dbAccounts.length; i++) {
      const account = dbAccounts[i];
      try {
        const acc = account as any;
        if (!acc.fb_account_id) continue;
        
        // Add delay between accounts to avoid rate limiting (500ms)
        if (i > 0) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
        
        console.log(`[Stats] Fetching realtime data for account: ${acc.name} (${acc.fb_account_id})`);
        
        // ==================== REALTIME ACCOUNT DATA FROM FACEBOOK ====================
        // Get real-time account balance from Facebook
        const fbAccount = await fbApi.getAdAccount(acc.fb_account_id);
        
        // Use realtime data from Facebook, fallback to database
        const realtimeBalance = fbAccount?.balance ? parseFloat(fbAccount.balance) : (acc.balance || 0);
        const realtimeAmountSpent = fbAccount?.amount_spent ? parseFloat(fbAccount.amount_spent) : (acc.amount_spent || 0);
        const realtimeSpendCap = fbAccount?.spend_cap ? parseFloat(fbAccount.spend_cap) : (acc.spend_cap || 0);
        const realtimeStatus = fbAccount?.account_status ?? acc.account_status;
        
        console.log(`[Stats] Account ${acc.name}: balance=${realtimeBalance}, spent=${realtimeAmountSpent}, cap=${realtimeSpendCap}, status=${realtimeStatus}`);
        
        // Get campaigns with date-filtered insights
        const { campaigns: fbCampaigns, error: campError } = await fbApi.getCampaigns(
          acc.fb_account_id, 
          100, 
          dateRange
        );
        
        if (campError) {
          console.error(`[Stats] ⚠️ Rate limit or error for account ${acc.fb_account_id}: ${campError}`);
        }
        
        console.log(`[Stats] Fetched ${fbCampaigns?.length || 0} campaigns for account ${acc.name} (ID: ${acc.id})`);
        
        // Process campaigns
        let accTotalSpent = 0;
        let accTotalPurchases = 0;
        let accTotalPurchaseValue = 0;
        
        for (const camp of fbCampaigns || []) {
          // Insights might be directly in the object or in a data array
          const insightsData = (camp as any).insights;
          const insights = insightsData?.data?.[0] || insightsData || {};
          const actions = insights.actions || [];
          const actionValues = insights.action_values || [];
          
          const spent = parseFloat(insights.spend) || 0;
          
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
          
          accTotalSpent += spent;
          accTotalPurchases += purchaseCount;
          accTotalPurchaseValue += purchaseValue;
          
          totalSpent += spent;
          totalPurchases += purchaseCount;
          totalPurchaseValue += purchaseValue;
          
          allCampaigns.push({
            id: camp.id,
            fb_campaign_id: camp.id,
            ad_account_id: acc.id,
            name: camp.name,
            status: camp.status,
            objective: camp.objective,
            daily_budget: camp.daily_budget ? parseFloat(camp.daily_budget) : null,
            lifetime_budget: camp.lifetime_budget ? parseFloat(camp.lifetime_budget) : null,
            spent,
            impressions: parseInt(insights.impressions) || 0,
            clicks: parseInt(insights.clicks) || 0,
            reach: parseInt(insights.reach) || 0,
            purchase_count: purchaseCount,
            purchase_value: purchaseValue,
          });
        }
        
        // Add account with REALTIME data from Facebook
        allAccounts.push({
          ...acc,
          // Override with realtime data from Facebook
          balance: realtimeBalance,
          amount_spent: realtimeAmountSpent,
          spend_cap: realtimeSpendCap,
          account_status: realtimeStatus,
          // Computed values for this account
          total_spent: accTotalSpent,
          total_purchases: accTotalPurchases,
          total_purchase_value: accTotalPurchaseValue,
        });
        
      } catch (e) {
        console.error('Error processing account:', e);
        // Still add the account with database data as fallback
        allAccounts.push(account);
      }
    }

    // Calculate average CPR and ROAS
    const avgCPR = totalPurchases > 0 
      ? Math.round(totalSpent / totalPurchases) 
      : 0;

    const avgROAS = totalSpent > 0 
      ? totalPurchaseValue / totalSpent 
      : 0;

    const stats = {
      totalSpent,
      totalPurchases,
      totalPurchaseValue,
      totalImpressions: 0,
      totalClicks: 0,
      totalAccounts: allAccounts.length,
      activeAccounts: allAccounts.filter((a: any) => a.account_status === 1).length,
      totalCampaigns: allCampaigns.length,
      activeCampaigns: allCampaigns.filter(c => c.status === 'ACTIVE').length,
      avgCPR,
      avgROAS,
    };

    // Get alerts
    const { data: alerts, error: alertError } = await supabase
      .from('alerts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10);

    if (alertError) {
      console.error('Error fetching alerts:', alertError);
    }

    console.log(`[Stats] ✅ Done. Total spent: ${totalSpent}, purchases: ${totalPurchases}, accounts: ${allAccounts.length}, campaigns: ${allCampaigns.length}`);

    return NextResponse.json({
      stats,
      accounts: allAccounts,
      campaigns: allCampaigns,
      adsets: [],
      alerts: alerts || [],
      hasData: allAccounts.length > 0,
      dateRange: { from, to },
      jakartaToday,
    }, { status: 200 });

  } catch (error) {
    console.error('Stats error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
