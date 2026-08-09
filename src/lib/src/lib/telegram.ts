// Telegram Bot API Service

const TELEGRAM_API_BASE = 'https://api.telegram.org/bot';

export interface TelegramMessage {
  chat_id: string;
  text: string;
  parse_mode?: 'HTML' | 'Markdown' | 'MarkdownV2';
  disable_notification?: boolean;
}

export interface TelegramResponse {
  ok: boolean;
  result?: any;
  description?: string;
  error_code?: number;
}

class TelegramService {
  private botToken: string;

  constructor(botToken: string) {
    this.botToken = botToken;
  }

  // Send text message
  async sendMessage(message: TelegramMessage): Promise<TelegramResponse> {
    try {
      const url = `${TELEGRAM_API_BASE}${this.botToken}/sendMessage`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: message.chat_id,
          text: message.text,
          parse_mode: message.parse_mode || 'HTML',
          disable_notification: message.disable_notification || false,
        }),
      });
      
      const data = await response.json();
      
      if (!data.ok) {
        console.error('[Telegram] API Error:', data.description);
        return { ok: false, description: data.description, error_code: data.error_code };
      }
      
      return { ok: true, result: data.result };
    } catch (error) {
      console.error('[Telegram] Send message error:', error);
      return { ok: false, description: 'Failed to send message' };
    }
  }

  // Send automation notification - Campaign Paused
  async sendPauseNotification(chatId: string, data: {
    campaignName: string;
    accountName: string;
    cpr: number;
    cprLimit: number;
    spent: number;
    purchases: number;
  }): Promise<TelegramResponse> {
    const text = `🛑 <b>CAMPAIGN PAUSED</b>

📢 <b>${data.campaignName}</b>
👤 ${data.accountName}

📊 <b>Performance Hari Ini:</b>
├─ Spend: Rp ${data.spent.toLocaleString('id-ID')}
├─ Purchases: ${data.purchases}
└─ CPR: Rp ${Math.round(data.cpr).toLocaleString('id-ID')}

⚠️ <b>Alasan:</b>
CPR ≥ Pause Limit (Rp ${data.cprLimit.toLocaleString('id-ID')})

⏰ ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
───────────────
<i>OtoAds Automation</i>`;

    return this.sendMessage({ chat_id: chatId, text });
  }

  // Send automation notification - Campaign Resumed
  async sendResumeNotification(chatId: string, data: {
    campaignName: string;
    accountName: string;
    cpr: number;
    cprLimit: number;
  }): Promise<TelegramResponse> {
    const text = `✅ <b>CAMPAIGN RESUMED</b>

📢 <b>${data.campaignName}</b>
👤 ${data.accountName}

📊 <b>Performance:</b>
└─ CPR: Rp ${Math.round(data.cpr).toLocaleString('id-ID')}

✨ <b>Alasan:</b>
CPR < Scale Limit (Rp ${data.cprLimit.toLocaleString('id-ID')})

⏰ ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
───────────────
<i>OtoAds Automation</i>`;

    return this.sendMessage({ chat_id: chatId, text });
  }

  // Send automation notification - Budget Increased
  async sendIncreaseNotification(chatId: string, data: {
    campaignName: string;
    accountName: string;
    previousBudget: number;
    newBudget: number;
    cpr: number;
    mode: string;
  }): Promise<TelegramResponse> {
    const text = `📈 <b>BUDGET INCREASED</b>

📢 <b>${data.campaignName}</b>
👤 ${data.accountName}

💰 <b>Budget Change:</b>
├─ Previous: Rp ${data.previousBudget.toLocaleString('id-ID')}
└─ New: Rp ${data.newBudget.toLocaleString('id-ID')}

📊 <b>Performance:</b>
├─ CPR: Rp ${Math.round(data.cpr).toLocaleString('id-ID')}
└─ Mode: ${data.mode}

⏰ ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
───────────────
<i>OtoAds Automation</i>`;

    return this.sendMessage({ chat_id: chatId, text });
  }

  // Send automation notification - Budget Decreased
  async sendDecreaseNotification(chatId: string, data: {
    campaignName: string;
    accountName: string;
    previousBudget: number;
    newBudget: number;
    cpr: number;
    cprScaleLimit: number;
  }): Promise<TelegramResponse> {
    const text = `📉 <b>BUDGET DECREASED</b>

📢 <b>${data.campaignName}</b>
👤 ${data.accountName}

💰 <b>Budget Change:</b>
├─ Previous: Rp ${data.previousBudget.toLocaleString('id-ID')}
└─ New: Rp ${data.newBudget.toLocaleString('id-ID')}

📊 <b>Performance:</b>
├─ CPR: Rp ${Math.round(data.cpr).toLocaleString('id-ID')}
└─ Scale Limit: Rp ${data.cprScaleLimit.toLocaleString('id-ID')}

⚠️ CPR tinggi, budget diturunkan

⏰ ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
───────────────
<i>OtoAds Automation</i>`;

    return this.sendMessage({ chat_id: chatId, text });
  }

  // Send daily summary
  async sendDailySummary(chatId: string, data: {
    totalAutomations: number;
    totalIncreases: number;
    totalDecreases: number;
    totalPauses: number;
    totalResumes: number;
    totalSpent: number;
    totalPurchases: number;
    avgCPR: number;
  }): Promise<TelegramResponse> {
    const text = `📊 <b>DAILY SUMMARY</b>

📈 <b>Automation Stats:</b>
├─ Total Campaigns: ${data.totalAutomations}
├─ Budget Naik: ${data.totalIncreases}x
├─ Budget Turun: ${data.totalDecreases}x
├─ Paused: ${data.totalPauses}
└─ Resumed: ${data.totalResumes}

💰 <b>Performance Hari Ini:</b>
├─ Total Spend: Rp ${data.totalSpent.toLocaleString('id-ID')}
├─ Total Purchases: ${data.totalPurchases}
└─ Avg CPR: Rp ${Math.round(data.avgCPR).toLocaleString('id-ID')}

⏰ ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
───────────────
<i>OtoAds Automation</i>`;

    return this.sendMessage({ chat_id: chatId, text });
  }

  // Test connection
  async testConnection(chatId: string): Promise<TelegramResponse> {
    const text = `✅ <b>Telegram Bot Connected!</b>

Bot OtoAds berhasil terhubung. 
Anda akan menerima notifikasi:
• Campaign paused/resumed
• Budget increased/decreased
• Daily summary (opsional)

⏰ ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
───────────────
<i>OtoAds Automation</i>`;

    return this.sendMessage({ chat_id: chatId, text });
  }

  // Get bot info
  async getMe(): Promise<TelegramResponse> {
    try {
      const url = `${TELEGRAM_API_BASE}${this.botToken}/getMe`;
      const response = await fetch(url);
      const data = await response.json();
      return data;
    } catch (error) {
      return { ok: false, description: 'Failed to get bot info' };
    }
  }

  // Get updates (for getting chat_id)
  async getUpdates(): Promise<TelegramResponse> {
    try {
      const url = `${TELEGRAM_API_BASE}${this.botToken}/getUpdates`;
      const response = await fetch(url);
      const data = await response.json();
      return data;
    } catch (error) {
      return { ok: false, description: 'Failed to get updates' };
    }
  }
}

export default TelegramService;
