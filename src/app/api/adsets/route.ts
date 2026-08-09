import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';

// GET - Get adsets for campaign
export async function GET(request: NextRequest) {
  try {
    const campaignId = request.nextUrl.searchParams.get('campaignId');
    
    if (!campaignId) {
      return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
    }

    const { data: adsets, error } = await supabase
      .from('ad_sets')
      .select('*')
      .eq('campaign_id', campaignId)
      .order('updated_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: 'Failed to fetch adsets' }, { status: 500 });
    }

    return NextResponse.json({ adsets: adsets || [] }, { status: 200 });
  } catch (error) {
    console.error('Get adsets error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update adset status or budget
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { adsetId, fbAdsetId, status, dailyBudget, userId } = body;

    // Support both fbAdsetId (direct Facebook ID) and adsetId
    const effectiveAdsetId = fbAdsetId || adsetId;
    
    if (!effectiveAdsetId) {
      return NextResponse.json({ error: 'Adset ID required' }, { status: 400 });
    }

    // Get user's Facebook credentials using admin client (bypasses RLS)
    const { data: creds, error: credsError } = await supabaseAdmin
      .from('fb_credentials')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (credsError || !creds) {
      return NextResponse.json({ error: 'Facebook credentials not found' }, { status: 400 });
    }

    const fbApi = new FacebookApiService(creds.access_token, creds.app_id, creds.app_secret);

    // If status update - use the ID directly as it's already a Facebook Adset ID
    if (status) {
      const result = await fbApi.updateAdSetStatus(effectiveAdsetId, status);
      
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
    }

    // If budget update
    if (dailyBudget !== undefined) {
      const result = await fbApi.updateAdSetBudget(effectiveAdsetId, dailyBudget);
      
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
    }

    return NextResponse.json({ success: true, fbAdsetId: effectiveAdsetId }, { status: 200 });
  } catch (error) {
    console.error('Update adset error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
