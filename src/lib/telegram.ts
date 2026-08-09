/**
 * Telegram Bot Service for OtoAds Notifications
 * 
 * This service handles sending notifications to Telegram users
 * about budget automation events (pause, resume, increase, decrease)
 */

interface TelegramResponse {
  ok: boolean;
  result?: any;
  description?: string;
  error_code?: number;
}

interface PauseNotificationData {
  campaignName: string;
  accountName: string;
  cpr: number;
  cprLimit: number;
  spent: number;
  purchases: number;
}

interface ResumeNotificationData {
  campaignName: string;
  accountName: string;
  cpr: number;
  cprLimit: number;
}

interface IncreaseNotificationData {
  campaignName: string;
  accountName: string;
  previousBudget: number;
  newBudget: number;
  cpr: number;
  mode: string;
}

interface DecreaseNotificationData {
  campaignName: string;
  accountName: string;
  previousBudget: number;
  newBudget: number;
  cpr: number;
  cprScaleLimit: number;
}

class TelegramService {
  private token: string;
  private baseUrl: string;

  constructor(token: string) {
    this.token = token;
    this.baseUrl = `https://api.telegram.org/bot${token}`;
  }

  /**
   * Make a request to Telegram API
   */
  private async request(method: string, params: Record<string, any> = {}): Promise<TelegramResponse> {
    try {
      const url = `${this.baseUrl}/${method}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      });

      const data = await response.json();
      return data as TelegramResponse;
    } catch (error) {
      console.error('[Telegram] API request error:', error);
      return { ok: false, description: 'Network error' };
    }
  }

  /**
   * Send a text message
   */
  async sendMessage(chatId: string, text: string, parseMode: string = 'HTML'): Promise<TelegramResponse> {
    return this.request('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: parseMode,
    });
  }

  /**
   * Test connection by sending a test message
   */
  async testConnection(chatId: string): Promise<TelegramResponse> {
    const message = `
<b>✅ OtoAds Test Notification</b>

Ini adalah pesan test dari OtoAds Budget Automation.

Jika Anda menerima pesan ini, berarti notifikasi Telegram sudah terkonfigurasi dengan benar.

<i>Timestamp: ${new Date().toISOString()}</i>
    `.trim();

    return this.sendMessage(chatId, message);
  }

  /**
   * Send pause notification
   */
  async sendPauseNotification(chatId: string, data: PauseNotificationData): Promise<TelegramResponse> {
    const cprDisplay = data.cpr === Infinity ? '∞' : this.formatCurrency(data.cpr);
    const cprLimitDisplay = this.formatCurrency(data.cprLimit);
    const spentDisplay = this.formatCurrency(data.spent);

    const message = `
<b>⏸️ Campaign Di-Pause</b>

<b>Campaign:</b> ${this.escapeHtml(data.campaignName)}
<b>Akun:</b> ${this.escapeHtml(data.accountName)}

<b>📊 Performa Hari Ini:</b>
• CPR: ${cprDisplay}
• Limit Pause: ${cprLimitDisplay}
• Spent: ${spentDisplay}
• Purchases: ${data.purchases}

<b>⚠️ Alasan:</b>
CPR (${cprDisplay}) ≥ Limit Pause (${cprLimitDisplay})

<i>Campaign telah di-pause otomatis oleh sistem.</i>
    `.trim();

    return this.sendMessage(chatId, message);
  }

  /**
   * Send resume notification
   */
  async sendResumeNotification(chatId: string, data: ResumeNotificationData): Promise<TelegramResponse> {
    const cprDisplay = data.cpr === Infinity ? '∞' : this.formatCurrency(data.cpr);
    const cprLimitDisplay = this.formatCurrency(data.cprLimit);

    const message = `
<b>▶️ Campaign Di-Resume</b>

<b>Campaign:</b> ${this.escapeHtml(data.campaignName)}
<b>Akun:</b> ${this.escapeHtml(data.accountName)}

<b>📊 CPR Saat Ini:</b> ${cprDisplay}
<b>Limit Scale:</b> ${cprLimitDisplay}

<b>✅ Alasan:</b>
CPR (${cprDisplay}) < Limit Scale (${cprLimitDisplay})

<i>Campaign telah di-resume otomatis oleh sistem.</i>
    `.trim();

    return this.sendMessage(chatId, message);
  }

  /**
   * Send budget increase notification
   */
  async sendIncreaseNotification(chatId: string, data: IncreaseNotificationData): Promise<TelegramResponse> {
    const prevBudgetDisplay = this.formatCurrency(data.previousBudget);
    const newBudgetDisplay = this.formatCurrency(data.newBudget);
    const cprDisplay = data.cpr === Infinity ? '∞' : this.formatCurrency(data.cpr);
    const increase = ((data.newBudget - data.previousBudget) / data.previousBudget * 100).toFixed(1);

    const message = `
<b>📈 Budget Naik (${data.mode} Mode)</b>

<b>Campaign:</b> ${this.escapeHtml(data.campaignName)}
<b>Akun:</b> ${this.escapeHtml(data.accountName)}

<b>💰 Perubahan Budget:</b>
• Sebelum: ${prevBudgetDisplay}
• Sesudah: ${newBudgetDisplay}
• Kenaikan: +${increase}%

<b>📊 CPR Saat Ini:</b> ${cprDisplay}

<i>Budget dinaikkan otomatis karena performa baik.</i>
    `.trim();

    return this.sendMessage(chatId, message);
  }

  /**
   * Send budget decrease notification
   */
  async sendDecreaseNotification(chatId: string, data: DecreaseNotificationData): Promise<TelegramResponse> {
    const prevBudgetDisplay = this.formatCurrency(data.previousBudget);
    const newBudgetDisplay = this.formatCurrency(data.newBudget);
    const cprDisplay = data.cpr === Infinity ? '∞' : this.formatCurrency(data.cpr);
    const cprScaleLimitDisplay = this.formatCurrency(data.cprScaleLimit);
    const decrease = ((data.previousBudget - data.newBudget) / data.previousBudget * 100).toFixed(1);

    const message = `
<b>📉 Budget Turun</b>

<b>Campaign:</b> ${this.escapeHtml(data.campaignName)}
<b>Akun:</b> ${this.escapeHtml(data.accountName)}

<b>💰 Perubahan Budget:</b>
• Sebelum: ${prevBudgetDisplay}
• Sesudah: ${newBudgetDisplay}
• Penurunan: -${decrease}%

<b>📊 CPR Saat Ini:</b> ${cprDisplay}
<b>Limit Scale:</b> ${cprScaleLimitDisplay}

<b>⚠️ Alasan:</b>
CPR (${cprDisplay}) ≥ Limit Scale (${cprScaleLimitDisplay})

<i>Budget diturunkan otomatis untuk mengoptimalkan performa.</i>
    `.trim();

    return this.sendMessage(chatId, message);
  }

  /**
   * Get bot information
   */
  async getMe(): Promise<TelegramResponse> {
    return this.request('getMe');
  }

  /**
   * Get recent updates (for finding chat IDs)
   */
  async getUpdates(limit: number = 10): Promise<TelegramResponse> {
    return this.request('getUpdates', { limit });
  }

  /**
   * Format currency to Indonesian Rupiah format
   */
  private formatCurrency(amount: number): string {
    if (amount === null || amount === undefined || isNaN(amount)) {
      return 'N/A';
    }
    
    // Format as Indonesian Rupiah
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  }

  /**
   * Escape HTML special characters
   */
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

export default TelegramService;
