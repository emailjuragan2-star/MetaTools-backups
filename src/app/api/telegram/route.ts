import { NextRequest, NextResponse } from 'next/server';
import TelegramService from '@/lib/telegram';

// Telegram bot token
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';

// POST - Test Telegram notification
export async function POST(request: NextRequest) {
  try {
    if (!TELEGRAM_BOT_TOKEN) {
      return NextResponse.json({ 
        error: 'Telegram bot token not configured',
        hint: 'Add TELEGRAM_BOT_TOKEN to environment variables'
      }, { status: 400 });
    }

    const body = await request.json();
    const { action, chatId, data } = body;

    if (!chatId) {
      return NextResponse.json({ error: 'Chat ID required' }, { status: 400 });
    }

    const telegram = new TelegramService(TELEGRAM_BOT_TOKEN);

    // Test connection
    if (action === 'test') {
      const result = await telegram.testConnection(chatId);
      
      if (result.ok) {
        return NextResponse.json({ 
          success: true, 
          message: 'Test notification sent successfully' 
        });
      } else {
        return NextResponse.json({ 
          error: result.description || 'Failed to send test notification',
          hint: 'Make sure you have started a conversation with the bot first'
        }, { status: 400 });
      }
    }

    // Send specific notification type
    if (action === 'pause' && data) {
      const result = await telegram.sendPauseNotification(chatId, data);
      return NextResponse.json({ success: result.ok, error: result.description });
    }

    if (action === 'resume' && data) {
      const result = await telegram.sendResumeNotification(chatId, data);
      return NextResponse.json({ success: result.ok, error: result.description });
    }

    if (action === 'increase' && data) {
      const result = await telegram.sendIncreaseNotification(chatId, data);
      return NextResponse.json({ success: result.ok, error: result.description });
    }

    if (action === 'decrease' && data) {
      const result = await telegram.sendDecreaseNotification(chatId, data);
      return NextResponse.json({ success: result.ok, error: result.description });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });

  } catch (error) {
    console.error('Telegram API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// GET - Get bot info and updates
export async function GET(request: NextRequest) {
  try {
    if (!TELEGRAM_BOT_TOKEN) {
      return NextResponse.json({ 
        error: 'Telegram bot token not configured',
        hint: 'Add TELEGRAM_BOT_TOKEN to environment variables'
      }, { status: 400 });
    }

    const telegram = new TelegramService(TELEGRAM_BOT_TOKEN);
    
    // Get bot info
    const botInfo = await telegram.getMe();
    
    // Get recent updates (to help user find their chat_id)
    const updates = await telegram.getUpdates();
    
    // Extract unique chat IDs from updates
    const chatIds: { chatId: string, type: string, username?: string, firstName?: string }[] = [];
    if (updates.ok && updates.result) {
      const seen = new Set<string>();
      for (const update of updates.result) {
        const chat = update.message?.chat;
        if (chat && !seen.has(chat.id.toString())) {
          seen.add(chat.id.toString());
          chatIds.push({
            chatId: chat.id.toString(),
            type: chat.type,
            username: chat.username,
            firstName: chat.first_name
          });
        }
      }
    }

    return NextResponse.json({
      bot: botInfo.ok ? botInfo.result : null,
      chatIds,
      instructions: {
        step1: 'Open Telegram and search for your bot',
        step2: 'Start a conversation with the bot (send /start)',
        step3: 'The chat_id will appear in the chatIds array above',
        step4: 'Copy the chatId and use it in your automation settings'
      }
    });

  } catch (error) {
    console.error('Telegram API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
