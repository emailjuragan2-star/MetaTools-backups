import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { v4 as uuidv4 } from 'uuid';

// GET - Get current user
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error('Get user error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Login, Register, or Login As
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, name, action, adminUserId, targetUserId } = body;

    // Login As (Admin impersonation)
    if (action === 'loginAs') {
      if (!adminUserId || !targetUserId) {
        return NextResponse.json({ error: 'Admin User ID and Target User ID required' }, { status: 400 });
      }

      // Verify admin
      const { data: admin, error: adminError } = await supabaseAdmin
        .from('users')
        .select('id, role')
        .eq('id', adminUserId)
        .single();

      if (adminError || !admin || admin.role !== 'admin') {
        return NextResponse.json({ error: 'Unauthorized - Admin only' }, { status: 403 });
      }

      // Get target user
      const { data: targetUser, error: targetError } = await supabaseAdmin
        .from('users')
        .select('*')
        .eq('id', targetUserId)
        .single();

      if (targetError || !targetUser) {
        return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
      }

      // Log admin action
      console.log(`[ADMIN LOGIN AS] Admin ${adminUserId} logged in as ${targetUserId}`);

      return NextResponse.json({ 
        user: targetUser,
        isImpersonating: true,
        originalAdminId: adminUserId
      }, { status: 200 });
    }

    // Register
    if (action === 'register') {
      if (!email || !password || !name) {
        return NextResponse.json({ error: 'Email, password, and name are required' }, { status: 400 });
      }

      // Check if user already exists
      const { data: existingUser } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('email', email.toLowerCase())
        .single();

      if (existingUser) {
        return NextResponse.json({ error: 'Email already registered' }, { status: 400 });
      }

      // Validate password
      if (password.length < 6) {
        return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
      }

      // Create new user
      const newUser = {
        id: uuidv4(),
        email: email.toLowerCase(),
        name: name.trim(),
        password: password,
        role: 'user' as const,
        is_active: true,
      };

      const { data: createdUser, error: createError } = await supabaseAdmin
        .from('users')
        .insert(newUser)
        .select()
        .single();

      if (createError) {
        console.error('Create user error:', createError);
        return NextResponse.json({ error: 'Failed to create account' }, { status: 500 });
      }

      // Create default user settings
      await supabaseAdmin
        .from('user_settings')
        .insert({
          user_id: createdUser.id,
          auto_refresh_interval: 300,
          batch_size: 10,
        });

      return NextResponse.json({ 
        user: createdUser,
        message: 'Account created successfully'
      }, { status: 201 });
    }

    // Login (default action)
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password required' }, { status: 400 });
    }

    // Check if user exists
    const { data: existingUser, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('email', email.toLowerCase())
      .single();

    if (!existingUser) {
      return NextResponse.json({ error: 'Email not registered' }, { status: 401 });
    }

    // Check if user is active
    if (!existingUser.is_active) {
      return NextResponse.json({ error: 'Account is deactivated. Contact admin.' }, { status: 403 });
    }

    // Verify password
    if (existingUser.password && existingUser.password !== password) {
      return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
    }

    // Update last login
    await supabaseAdmin
      .from('users')
      .update({ last_login: new Date().toISOString() })
      .eq('id', existingUser.id);

    return NextResponse.json({ user: existingUser }, { status: 200 });
  } catch (error) {
    console.error('Auth error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update user
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, name, password } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const updates: Record<string, any> = {};
    if (name) updates.name = name;
    if (password) updates.password = password;

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
    }

    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
