// Facebook Marketing API Service

const FB_API_VERSION = 'v19.0';
const FB_API_BASE = `https://graph.facebook.com/${FB_API_VERSION}`;

export interface FbAdAccount {
  id: string;
  name: string;
  account_status: number;
  currency: string;
  timezone_name: string;
  amount_spent: string;
  balance: string;
  spend_cap: string;
  owner: string;
  owner_id?: string;
}

export interface FbCampaign {
  id: string;
  name: string;
  status: string;
  objective: string;
  daily_budget?: string;
  lifetime_budget?: string;
  start_time?: string;
  stop_time?: string;
  insights?: FbInsights;
}

export interface FbAdSet {
  id: string;
  name: string;
  status: string;
  daily_budget?: string;
  lifetime_budget?: string;
  start_time?: string;
  end_time?: string;
  campaign_id: string;
  insights?: FbInsights;
}

export interface FbAd {
  id: string;
  name: string;
  status: string;
  adset_id: string;
  campaign_id: string;
  insights?: FbInsights;
}

export interface FbInsights {
  spend: string;
  impressions: string;
  clicks: string;
  reach: string;
  actions?: Array<{ action_type: string; value: string }>;
  action_values?: Array<{ action_type: string; value: string }>;
}

export interface FbDebugToken {
  is_valid: boolean;
  app_id: string;
  user_id: string;
  expires_at: number;
  scopes: string[];
  type: string;
}

export interface FbApiError {
  message: string;
  type: string;
  code: number;
  error_subcode?: number;
}

class FacebookApiService {
  private accessToken: string;
  private appId: string;
  private appSecret: string;

  constructor(accessToken: string, appId: string = '', appSecret: string = '') {
    this.accessToken = accessToken;
    this.appId = appId;
    this.appSecret = appSecret;
  }

  // Test the access token
  async testToken(): Promise<{ valid: boolean; error?: string; data?: FbDebugToken }> {
    try {
      const response = await fetch(
        `${FB_API_BASE}/debug_token?input_token=${this.accessToken}&access_token=${this.appId}|${this.appSecret}`
      );
      const data = await response.json();
      
      if (data.error) {
        return { valid: false, error: data.error.message };
      }
      
      return { 
        valid: data.data?.is_valid || false,
        data: data.data
      };
    } catch (error) {
      return { valid: false, error: 'Failed to validate token' };
    }
  }

  // Get all ad accounts (with pagination support)
  async getAdAccounts(limit: number = 100, after?: string): Promise<{
    accounts: FbAdAccount[];
    paging?: { cursors: { after: string } };
    error?: string;
  }> {
    try {
      const fields = 'id,name,account_status,currency,timezone_name,amount_spent,balance,spend_cap,owner';
      let url = `${FB_API_BASE}/me/adaccounts?fields=${fields}&limit=${limit}&access_token=${this.accessToken}`;
      
      if (after) {
        url += `&after=${after}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        return { accounts: [], error: data.error.message };
      }
      
      return {
        accounts: data.data || [],
        paging: data.paging
      };
    } catch (error) {
      return { accounts: [], error: 'Failed to fetch ad accounts' };
    }
  }

  // Get all ad accounts (handles pagination automatically)
  async getAllAdAccounts(maxAccounts: number = 500): Promise<FbAdAccount[]> {
    const allAccounts: FbAdAccount[] = [];
    let after: string | undefined;
    const batchSize = 100;
    
    do {
      const result = await this.getAdAccounts(batchSize, after);
      if (result.error || result.accounts.length === 0) break;
      
      allAccounts.push(...result.accounts);
      after = result.paging?.cursors?.after;
      
      if (allAccounts.length >= maxAccounts || !after) break;
      
    } while (true);
    
    return allAccounts.slice(0, maxAccounts);
  }

  // Get single ad account by ID (real-time balance)
  async getAdAccount(adAccountId: string): Promise<FbAdAccount | null> {
    try {
      const fields = 'id,name,account_status,currency,timezone_name,amount_spent,balance,spend_cap,owner';
      const url = `${FB_API_BASE}/${adAccountId}?fields=${fields}&access_token=${this.accessToken}`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        console.error('Error fetching ad account:', data.error);
        return null;
      }
      
      return data;
    } catch (error) {
      console.error('Failed to fetch ad account:', error);
      return null;
    }
  }

  // Get campaigns for an ad account
  async getCampaigns(adAccountId: string, limit: number = 100, dateRange?: { start: string; end: string }): Promise<{
    campaigns: FbCampaign[];
    error?: string;
  }> {
    try {
      const fields = 'id,name,status,objective,daily_budget,lifetime_budget,start_time,stop_time';
      const insightsFields = 'spend,impressions,clicks,reach,actions,action_values';
      
      let url: string;
      
      if (dateRange) {
        const timeRangeParam = JSON.stringify({ since: dateRange.start, until: dateRange.end });
        url = `${FB_API_BASE}/${adAccountId}/campaigns?fields=${fields},insights.time_range(${encodeURIComponent(timeRangeParam)}){${insightsFields}}&limit=${limit}&access_token=${this.accessToken}`;
      } else {
        url = `${FB_API_BASE}/${adAccountId}/campaigns?fields=${fields},insights{${insightsFields}}&limit=${limit}&access_token=${this.accessToken}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        return { campaigns: [], error: data.error.message };
      }
      
      return { campaigns: data.data || [] };
    } catch (error) {
      return { campaigns: [], error: 'Failed to fetch campaigns' };
    }
  }

  // Get ad sets for a campaign
  async getAdSets(campaignId: string, dateRange?: { start: string; end: string }): Promise<{
    adSets: FbAdSet[];
    error?: string;
  }> {
    try {
      const fields = 'id,name,status,daily_budget,lifetime_budget,start_time,end_time,campaign_id';
      const insightsFields = 'spend,impressions,clicks,reach,actions,action_values';
      
      let url: string;
      
      if (dateRange) {
        const timeRangeParam = JSON.stringify({ since: dateRange.start, until: dateRange.end });
        url = `${FB_API_BASE}/${campaignId}/adsets?fields=${fields},insights.time_range(${encodeURIComponent(timeRangeParam)}){${insightsFields}}&access_token=${this.accessToken}`;
      } else {
        url = `${FB_API_BASE}/${campaignId}/adsets?fields=${fields},insights{${insightsFields}}&access_token=${this.accessToken}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        return { adSets: [], error: data.error.message };
      }
      
      return { adSets: data.data || [] };
    } catch (error) {
      return { adSets: [], error: 'Failed to fetch ad sets' };
    }
  }

  // Get ads for an ad set
  async getAds(adSetId: string): Promise<{
    ads: FbAd[];
    error?: string;
  }> {
    try {
      const fields = 'id,name,status,adset_id,campaign_id';
      const insightsFields = 'spend,impressions,clicks,reach,actions,action_values';
      
      const url = `${FB_API_BASE}/${adSetId}/ads?fields=${fields},insights{${insightsFields}}&access_token=${this.accessToken}`;
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        return { ads: [], error: data.error.message };
      }
      
      return { ads: data.data || [] };
    } catch (error) {
      return { ads: [], error: 'Failed to fetch ads' };
    }
  }

  // Update campaign status (on/off)
  async updateCampaignStatus(campaignId: string, status: 'ACTIVE' | 'PAUSED'): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const url = `${FB_API_BASE}/${campaignId}?access_token=${this.accessToken}`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      
      const data = await response.json();
      
      if (data.error) {
        return { success: false, error: data.error.message };
      }
      
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to update campaign status' };
    }
  }

  // Update campaign budget
  async updateCampaignBudget(campaignId: string, dailyBudget?: number, lifetimeBudget?: number): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const url = `${FB_API_BASE}/${campaignId}?access_token=${this.accessToken}`;
      const body: Record<string, string> = {};
      
      // Budget is already in currency units (IDR), no need to multiply
      if (dailyBudget !== undefined) {
        body.daily_budget = Math.round(dailyBudget).toString();
      }
      if (lifetimeBudget !== undefined) {
        body.lifetime_budget = Math.round(lifetimeBudget).toString();
      }
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      const data = await response.json();
      
      if (data.error) {
        return { success: false, error: data.error.message };
      }
      
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to update campaign budget' };
    }
  }

  // Update ad set status
  async updateAdSetStatus(adSetId: string, status: 'ACTIVE' | 'PAUSED'): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const url = `${FB_API_BASE}/${adSetId}?access_token=${this.accessToken}`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      
      const data = await response.json();
      
      if (data.error) {
        return { success: false, error: data.error.message };
      }
      
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to update ad set status' };
    }
  }

  // Update ad set budget
  async updateAdSetBudget(adSetId: string, dailyBudget?: number, lifetimeBudget?: number): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const url = `${FB_API_BASE}/${adSetId}?access_token=${this.accessToken}`;
      const body: Record<string, string> = {};
      
      // Budget is already in currency units (IDR), no need to multiply
      if (dailyBudget !== undefined) {
        body.daily_budget = Math.round(dailyBudget).toString();
      }
      if (lifetimeBudget !== undefined) {
        body.lifetime_budget = Math.round(lifetimeBudget).toString();
      }
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      const data = await response.json();
      
      if (data.error) {
        return { success: false, error: data.error.message };
      }
      
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to update ad set budget' };
    }
  }

  // Get ad account insights
  async getAdAccountInsights(adAccountId: string, dateRange?: { start: string; end: string }): Promise<{
    insights: FbInsights | null;
    error?: string;
  }> {
    try {
      const fields = 'spend,impressions,clicks,reach,actions,action_values';
      let url = `${FB_API_BASE}/${adAccountId}/insights?fields=${fields}&access_token=${this.accessToken}`;
      
      if (dateRange) {
        const timeRange = JSON.stringify({ since: dateRange.start, until: dateRange.end });
        url += `&time_range=${encodeURIComponent(timeRange)}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        return { insights: null, error: data.error.message };
      }
      
      return { insights: data.data?.[0] || null };
    } catch (error) {
      return { insights: null, error: 'Failed to fetch insights' };
    }
  }

  // Get single campaign by ID
  async getCampaign(campaignId: string): Promise<FbCampaign | null> {
    try {
      const fields = 'id,name,status,objective,daily_budget,lifetime_budget,start_time,stop_time';
      const url = `${FB_API_BASE}/${campaignId}?fields=${fields}&access_token=${this.accessToken}`;
      
      console.log(`[FB API] Fetching campaign ${campaignId}...`);
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        console.error(`[FB API] Error fetching campaign ${campaignId}:`, data.error);
        return null;
      }
      
      console.log(`[FB API] Campaign ${campaignId} status: ${data.status}, budget: ${data.daily_budget}`);
      return data;
    } catch (error) {
      console.error(`[FB API] Exception fetching campaign ${campaignId}:`, error);
      return null;
    }
  }

  // Get campaign insights for a specific campaign
  async getCampaignInsights(campaignId: string, dateRange?: { start: string; end: string }): Promise<FbInsights | null> {
    try {
      const fields = 'spend,impressions,clicks,reach,actions,action_values';
      let url = `${FB_API_BASE}/${campaignId}/insights?fields=${fields}&access_token=${this.accessToken}`;
      
      if (dateRange) {
        const timeRange = JSON.stringify({ since: dateRange.start, until: dateRange.end });
        url += `&time_range=${encodeURIComponent(timeRange)}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();
      
      if (data.error) {
        return null;
      }
      
      return data.data?.[0] || null;
    } catch (error) {
      return null;
    }
  }
}

export default FacebookApiService;
export { FacebookApiService };
