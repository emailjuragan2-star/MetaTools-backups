import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { v4 as uuidv4 } from 'uuid';

// GET - Get user's Telegram settings
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const { data: settings, error } = await supabase
      .from('telegram_settings')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
    }

    // Mask bot token for security
    if (settings) {
      settings.bot_token = settings.bot_token.substring(0, 10) + '...';
    }

    return NextResponse.json({ 
      settings: settings || null,
      hasSettings: !!settings 
    }, { status: 200 });
  } catch (error) {
    console.error('Get telegram settings error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Save Telegram settings
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, botToken, chatId, notifyBudgetAlerts, notifyStatusChanges, notifyDailyReports, notifyWeeklyReports, notifyLowBalance } = body;

    if (!userId || !botToken || !chatId) {
      return NextResponse.json({ error: 'User ID, Bot Token, and Chat ID are required' }, { status: 400 });
    }

    // Check if settings exist
    const { data: existing } = await supabase
      .from('telegram_settings')
      .select('id')
      .eq('user_id', userId)
      .single();

    const settingsData = {
      bot_token: botToken,
      chat_id: chatId,
      notify_budget_alerts: notifyBudgetAlerts ?? true,
      notify_status_changes: notifyStatusChanges ?? true,
      notify_daily_reports: notifyDailyReports ?? false,
      notify_weekly_reports: notifyWeeklyReports ?? true,
      notify_low_balance: notifyLowBalance ?? true,
      is_active: true,
    };

    let result;
    if (existing) {
      const { data, error } = await supabase
        .from('telegram_settings')
        .update(settingsData)
        .eq('user_id', userId)
        .select()
        .single();
      result = { data, error };
    } else {
      const { data, error } = await supabase
        .from('telegram_settings')
        .insert({
          id: uuidv4(),
          user_id: userId,
          ...settingsData,
        })
        .select()
        .single();
      result = { data, error };
    }

    if (result.error) {
      return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
    }

    // Mask bot token in response
    if (result.data) {
      result.data.bot_token = result.data.bot_token.substring(0, 10) + '...';
    }

    return NextResponse.json({ settings: result.data }, { status: 200 });
  } catch (error) {
    console.error('Save telegram settings error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Test Telegram bot
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { botToken, chatId } = body;

    if (!botToken || !chatId) {
      return NextResponse.json({ error: 'Bot Token and Chat ID required' }, { status: 400 });
    }

    // Send test message via Telegram API
    const telegramApi = `https://api.telegram.org/bot${botToken}/sendMessage`;
    
    const response = await fetch(telegramApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: '✅ <b>OtoAds</b>\n\nTest notification berhasil! Bot Anda sudah terkoneksi dengan benar.',
        parse_mode: 'HTML',
      }),
    });

    const result = await response.json();

    if (!result.ok) {
      return NextResponse.json({ 
        error: 'Failed to send test message', 
        details: result.description 
      }, { status: 400 });
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Test message sent successfully' 
    }, { status: 200 });
  } catch (error) {
    console.error('Test telegram error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Remove Telegram settings
export async function DELETE(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const { error } = await supabase
      .from('telegram_settings')
      .delete()
      .eq('user_id', userId);

    if (error) {
      return NextResponse.json({ error: 'Failed to delete settings' }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Delete telegram settings error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
