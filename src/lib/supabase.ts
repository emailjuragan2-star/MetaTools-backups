import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://lnaligqfxqzzdhtnsfkz.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxuYWxpZ3FmeHF6emRodG5zZmt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE0Mzc0ODEsImV4cCI6MjA4NzAxMzQ4MX0.VlbMz74bGtF419XR-JphH1VOdQMQgQd5Zf5Acsw-0xo';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxuYWxpZ3FmeHF6emRodG5zZmt6Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MTQzNzQ4MSwiZXhwIjoyMDg3MDEzNDgxfQ.f5IyN5eH3hvNRAA_0RsnpwtZL_TnZA1WjG54ZHYPP30';

// Regular client with RLS
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client that bypasses RLS (use only on server side!)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// Types
export interface User {
  id: string;
  email: string;
  name: string | null;
  role: 'admin' | 'user';
  created_at: string;
  updated_at: string;
}

export interface FbCredential {
  id: string;
  user_id: string;
  app_id: string;
  app_secret: string;
  access_token: string;
  is_valid: boolean;
  last_validated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdAccount {
  id: string;
  fb_account_id: string;
  name: string;
  account_status: number;
  currency: string;
  timezone_name: string | null;
  amount_spent: number;
  balance: number;
  spend_cap: number | null;
  total_spent: number;
  owner_name: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserAdAccount {
  id: string;
  user_id: string;
  ad_account_id: string;
  is_selected: boolean;
  created_at: string;
  ad_account?: AdAccount;
}

export interface Campaign {
  id: string;
  fb_campaign_id: string;
  ad_account_id: string;
  name: string;
  status: 'ACTIVE' | 'PAUSED' | 'DELETED' | 'PENDING_REVIEW' | 'DISAPPROVED' | 'PREAPPROVED' | 'PENDING_BILLING_INFO' | 'CAMPAIGN_PAUSED' | 'ARCHIVED' | 'ADSET_PAUSED' | 'IN_PROCESS';
  objective: string | null;
  daily_budget: number | null;
  lifetime_budget: number | null;
  spent: number;
  impressions: number;
  clicks: number;
  reach: number;
  purchase_count: number;
  purchase_value: number;
  start_time: string | null;
  stop_time: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdSet {
  id: string;
  fb_adset_id: string;
  campaign_id: string;
  ad_account_id: string;
  name: string;
  status: string;
  daily_budget: number | null;
  lifetime_budget: number | null;
  spent: number;
  impressions: number;
  clicks: number;
  reach: number;
  purchase_count: number;
  purchase_value: number;
  start_time: string | null;
  end_time: string | null;
  created_at: string;
  updated_at: string;
}

export interface CampaignScheduler {
  id: string;
  user_id: string;
  name: string;
  ad_account_id: string;
  campaign_ids: string[];  // JSON array of Facebook campaign IDs
  on_time: string;         // "HH:MM" format (WIB)
  off_time: string;        // "HH:MM" format (WIB)
  active_days: string[];   // ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
  is_enabled: boolean;
  last_on_at: string | null;
  last_off_at: string | null;
  created_at: string;
  updated_at: string;
  ad_accounts?: {
    id: string;
    fb_account_id: string;
    name: string;
    currency: string;
  };
}

export interface Ad {
  id: string;
  fb_ad_id: string;
  adset_id: string;
  campaign_id: string;
  ad_account_id: string;
  name: string;
  status: string;
  spent: number;
  impressions: number;
  clicks: number;
  reach: number;
  purchase_count: number;
  purchase_value: number;
  created_at: string;
  updated_at: string;
}

export interface SyncJob {
  id: string;
  user_id: string;
  job_type: 'ad_accounts' | 'campaigns' | 'adsets' | 'ads' | 'full_sync';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  total_items: number;
  processed_items: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface Alert {
  id: string;
  ad_account_id: string | null;
  campaign_id: string | null;
  alert_type: string;
  severity: 'info' | 'warning' | 'error' | 'success';
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  auto_refresh_interval: number;
  batch_size: number;
  notifications_enabled: boolean;
  theme: 'light' | 'dark' | 'system';
  created_at: string;
  updated_at: string;
}

// Ad Account with stats view
export interface AdAccountStats extends AdAccount {
  total_campaigns: number;
  active_campaigns: number;
  total_spent: number;
  total_purchases: number;
  total_purchase_value: number;
  total_impressions: number;
  total_clicks: number;
}

// Campaign with performance view
export interface CampaignPerformance extends Campaign {
  ctr: number;
  cpc: number;
  cost_per_purchase: number;
  account_name: string;
  account_fb_id: string;
}
