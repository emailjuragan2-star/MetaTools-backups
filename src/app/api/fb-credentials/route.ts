import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import FacebookApiService from '@/lib/facebook-api';
import { v4 as uuidv4 } from 'uuid';

// GET - Get user's Facebook credentials
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const { data: credentials, error } = await supabaseAdmin
      .from('fb_credentials')
      .select('id, user_id, app_id, is_valid, last_validated_at, created_at')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      return NextResponse.json({ error: 'Failed to fetch credentials' }, { status: 500 });
    }

    return NextResponse.json({ 
      credentials: credentials || null,
      hasCredentials: !!credentials 
    }, { status: 200 });
  } catch (error) {
    console.error('Get credentials error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Save Facebook credentials
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, appId, appSecret, accessToken } = body;

    if (!userId || !appId || !appSecret || !accessToken) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }

    // Test the credentials first
    const fbApi = new FacebookApiService(accessToken, appId, appSecret);
    const testResult = await fbApi.testToken();

    if (!testResult.valid) {
      return NextResponse.json({ 
        error: 'Invalid credentials', 
        details: testResult.error 
      }, { status: 400 });
    }

    // Check for permissions (log only, don't reject - let fetch ad accounts validate)
    const grantedPermissions = testResult.data?.scopes || [];
    
    console.log('[FB Credentials] Token scopes:', grantedPermissions);
    console.log('[FB Credentials] Token is valid, proceeding to save...');

    // Check if credentials exist
    const { data: existing } = await supabaseAdmin
      .from('fb_credentials')
      .select('id')
      .eq('user_id', userId)
      .single();

    let result;
    if (existing) {
      // Update
      const { data, error } = await supabaseAdmin
        .from('fb_credentials')
        .update({
          app_id: appId,
          app_secret: appSecret,
          access_token: accessToken,
          is_valid: true,
          last_validated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .select('id, user_id, app_id, is_valid, last_validated_at')
        .single();
      
      result = { data, error };
    } else {
      // Insert
      const { data, error } = await supabaseAdmin
        .from('fb_credentials')
        .insert({
          id: uuidv4(),
          user_id: userId,
          app_id: appId,
          app_secret: appSecret,
          access_token: accessToken,
          is_valid: true,
          last_validated_at: new Date().toISOString(),
        })
        .select('id, user_id, app_id, is_valid, last_validated_at')
        .single();
      
      result = { data, error };
    }

    if (result.error) {
      return NextResponse.json({ error: 'Failed to save credentials' }, { status: 500 });
    }

    return NextResponse.json({
      credentials: result.data,
      testResult: testResult.data,
      permissions: grantedPermissions
    }, { status: 200 });
  } catch (error) {
    console.error('Save credentials error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Test Facebook credentials
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { appId, appSecret, accessToken } = body;

    if (!appId || !appSecret || !accessToken) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }

    const fbApi = new FacebookApiService(accessToken, appId, appSecret);
    const testResult = await fbApi.testToken();

    return NextResponse.json({
      valid: testResult.valid,
      error: testResult.error,
      data: testResult.data
    }, { status: 200 });
  } catch (error) {
    console.error('Test credentials error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Remove Facebook credentials
export async function DELETE(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('fb_credentials')
      .delete()
      .eq('user_id', userId);

    if (error) {
      return NextResponse.json({ error: 'Failed to delete credentials' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Delete credentials error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
