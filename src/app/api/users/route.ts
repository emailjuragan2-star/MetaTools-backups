import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

// GET - Get all users (admin only)
export async function GET(request: NextRequest) {
  try {
    const adminUserId = request.nextUrl.searchParams.get('adminUserId');
    
    if (!adminUserId) {
      return NextResponse.json({ error: 'Admin User ID required' }, { status: 400 });
    }

    // Check if requesting user is admin (use admin client to bypass RLS)
    const { data: requestingUser } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', adminUserId)
      .single();

    if (!requestingUser || requestingUser.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Get all users with counts
    const { data: users, error } = await supabaseAdmin
      .from('users')
      .select('id, email, name, role, is_active, created_at, last_login')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
    }

    // Get FB credentials count per user
    const { data: fbCreds } = await supabaseAdmin
      .from('fb_credentials')
      .select('user_id');

    const fbCredsCount = (fbCreds || []).reduce((acc, cred) => {
      acc[cred.user_id] = true;
      return acc;
    }, {} as Record<string, boolean>);

    // Get Telegram settings count per user
    const { data: tgSettings } = await supabaseAdmin
      .from('telegram_settings')
      .select('user_id');

    const tgSettingsCount = (tgSettings || []).reduce((acc, setting) => {
      acc[setting.user_id] = true;
      return acc;
    }, {} as Record<string, boolean>);

    // Get ad accounts count per user
    const { data: userAccounts } = await supabaseAdmin
      .from('user_ad_accounts')
      .select('user_id');

    const accountsCount = (userAccounts || []).reduce((acc, ua) => {
      acc[ua.user_id] = (acc[ua.user_id] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Combine data
    const usersWithData = (users || []).map(user => ({
      ...user,
      hasFbCredentials: fbCredsCount[user.id] || false,
      hasTelegram: tgSettingsCount[user.id] || false,
      accountsCount: accountsCount[user.id] || 0,
    }));

    return NextResponse.json({ users: usersWithData }, { status: 200 });
  } catch (error) {
    console.error('Get users error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update user role
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { adminUserId, targetUserId, role, isActive } = body;

    if (!adminUserId || !targetUserId) {
      return NextResponse.json({ error: 'User IDs required' }, { status: 400 });
    }

    // Check if requesting user is admin
    const { data: requestingUser } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', adminUserId)
      .single();

    if (!requestingUser || requestingUser.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const updates: Record<string, any> = {};
    if (role) updates.role = role;
    if (typeof isActive === 'boolean') updates.is_active = isActive;

    const { error } = await supabaseAdmin
      .from('users')
      .update(updates)
      .eq('id', targetUserId);

    if (error) {
      return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete user
export async function DELETE(request: NextRequest) {
  try {
    const adminUserId = request.nextUrl.searchParams.get('adminUserId');
    const targetUserId = request.nextUrl.searchParams.get('userId');
    
    if (!adminUserId || !targetUserId) {
      return NextResponse.json({ error: 'User IDs required' }, { status: 400 });
    }

    // Check if requesting user is admin
    const { data: requestingUser } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', adminUserId)
      .single();

    if (!requestingUser || requestingUser.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Don't allow deleting yourself
    if (adminUserId === targetUserId) {
      return NextResponse.json({ error: 'Cannot delete your own account' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('users')
      .delete()
      .eq('id', targetUserId);

    if (error) {
      return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Delete user error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
