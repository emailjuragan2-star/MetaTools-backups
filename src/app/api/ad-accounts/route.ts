import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';
import { v4 as uuidv4 } from 'uuid';

// GET - Get ad accounts for user
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    const status = request.nextUrl.searchParams.get('status') || 'all';
    const search = request.nextUrl.searchParams.get('search') || '';
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    // Get user's selected ad accounts
    let query = supabase
      .from('user_ad_accounts')
      .select(`
        *,
        ad_account:ad_accounts(*)
      `)
      .eq('user_id', userId);

    const { data: userAccounts, error } = await query;

    if (error) {
      return NextResponse.json({ error: 'Failed to fetch ad accounts' }, { status: 500 });
    }

    // Extract ad accounts and apply filters
    let accounts = userAccounts?.map(ua => ua.ad_account).filter(Boolean) || [];

    // Apply status filter
    if (status !== 'all') {
      accounts = accounts.filter(acc => {
        if (status === 'active') return acc.account_status === 1;
        if (status === 'spending') return acc.amount_spent > 0;
        if (status === 'disabled') return acc.account_status === 2;
        return true;
      });
    }

    // Apply search filter
    if (search) {
      const searchLower = search.toLowerCase();
      accounts = accounts.filter(acc => 
        acc.name.toLowerCase().includes(searchLower) ||
        acc.fb_account_id.toLowerCase().includes(searchLower)
      );
    }

    return NextResponse.json({ accounts }, { status: 200 });
  } catch (error) {
    console.error('Get ad accounts error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Fetch ad accounts from Facebook API
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, limit = 500 } = body;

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
      return NextResponse.json({ error: 'No Facebook credentials found' }, { status: 400 });
    }

    console.log(`[Ad Accounts] Fetching ad accounts for user ${userId}...`);

    // Fetch ad accounts from Facebook
    const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);
    
    let fbAccounts;
    try {
      fbAccounts = await fbApi.getAllAdAccounts(limit);
    } catch (fbError: any) {
      console.error('[Ad Accounts] Facebook API error:', fbError.message);
      return NextResponse.json({ 
        error: fbError.message || 'Failed to fetch from Facebook',
        accounts: []
      }, { status: 200 });
    }

    if (fbAccounts.length === 0) {
      console.log('[Ad Accounts] No accounts found');
      return NextResponse.json({ 
        accounts: [], 
        message: 'No ad accounts found. Make sure your token has ads_read permission.' 
      }, { status: 200 });
    }

    console.log(`[Ad Accounts] Fetched ${fbAccounts.length} accounts from Facebook`);

    // Get existing accounts to preserve IDs
    const { data: existingAccounts } = await supabase
      .from('ad_accounts')
      .select('id, fb_account_id')
      .in('fb_account_id', fbAccounts.map(a => a.id));

    const existingMap = new Map(existingAccounts?.map(a => [a.fb_account_id, a.id]) || []);

    // Prepare accounts to insert/update
    const accountsToUpsert = fbAccounts.map(acc => {
      const existingId = existingMap.get(acc.id);
      return {
        id: existingId || uuidv4(), // Use existing ID if available
        fb_account_id: acc.id,
        name: acc.name,
        account_status: acc.account_status,
        currency: acc.currency,
        timezone_name: acc.timezone_name,
        amount_spent: parseFloat(acc.amount_spent) || 0,
        balance: parseFloat(acc.balance) || 0,
        spend_cap: acc.spend_cap ? parseFloat(acc.spend_cap) : null,
        owner_name: acc.owner,
      };
    });

    // Upsert ad accounts - only update specific fields to preserve relationships
    const { data: upsertedAccounts, error: upsertError } = await supabase
      .from('ad_accounts')
      .upsert(accountsToUpsert, { 
        onConflict: 'fb_account_id',
        ignoreDuplicates: false 
      })
      .select();

    if (upsertError) {
      console.error('Upsert error:', upsertError);
      return NextResponse.json({ error: 'Failed to save ad accounts: ' + upsertError.message }, { status: 500 });
    }

    // Get existing user_ad_accounts to avoid duplicates
    const { data: existingRelations } = await supabase
      .from('user_ad_accounts')
      .select('ad_account_id')
      .eq('user_id', userId);

    const existingRelationIds = new Set(existingRelations?.map(r => r.ad_account_id) || []);

    // Only insert new relations
    const newRelations = upsertedAccounts
      ?.filter(acc => !existingRelationIds.has(acc.id))
      .map(acc => ({
        id: uuidv4(),
        user_id: userId,
        ad_account_id: acc.id,
        is_selected: true,
      })) || [];

    if (newRelations.length > 0) {
      const { error: relationError } = await supabase
        .from('user_ad_accounts')
        .insert(newRelations);

      if (relationError) {
        console.error('Relation error:', relationError);
      }
    }

    console.log(`[Ad Accounts] ✅ Saved ${upsertedAccounts?.length || 0} accounts`);

    return NextResponse.json({ 
      accounts: upsertedAccounts,
      total: upsertedAccounts?.length || 0
    }, { status: 200 });
  } catch (error) {
    console.error('Fetch ad accounts error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update user's selected ad accounts
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, accountIds } = body;

    if (!userId || !Array.isArray(accountIds)) {
      return NextResponse.json({ error: 'User ID and account IDs required' }, { status: 400 });
    }

    // First, delete all existing selections for this user
    const { error: deleteError } = await supabase
      .from('user_ad_accounts')
      .delete()
      .eq('user_id', userId);

    if (deleteError) {
      return NextResponse.json({ error: 'Failed to update selections' }, { status: 500 });
    }

    // Insert new selections
    if (accountIds.length > 0) {
      const selections = accountIds.map(accId => ({
        id: uuidv4(),
        user_id: userId,
        ad_account_id: accId,
        is_selected: true,
      }));

      const { error: insertError } = await supabase
        .from('user_ad_accounts')
        .insert(selections);

      if (insertError) {
        return NextResponse.json({ error: 'Failed to save selections' }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, selectedCount: accountIds.length }, { status: 200 });
  } catch (error) {
    console.error('Update selections error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
