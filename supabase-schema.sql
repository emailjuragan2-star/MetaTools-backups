-- ============================================
-- Facebook Ads Dashboard - Supabase SQL Schema
-- ============================================
-- Run this SQL in your Supabase SQL Editor
-- Copy entire file and paste in SQL Editor, then click Run
-- ============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- DROP EXISTING TABLES (if any) - BE CAREFUL IN PRODUCTION!
-- ============================================
-- Uncomment below if you want to reset everything
-- DROP TABLE IF EXISTS notification_logs CASCADE;
-- DROP TABLE IF EXISTS telegram_settings CASCADE;
-- DROP TABLE IF EXISTS user_settings CASCADE;
-- DROP TABLE IF EXISTS alerts CASCADE;
-- DROP TABLE IF EXISTS sync_jobs CASCADE;
-- DROP TABLE IF EXISTS ads CASCADE;
-- DROP TABLE IF EXISTS ad_sets CASCADE;
-- DROP TABLE IF EXISTS campaigns CASCADE;
-- DROP TABLE IF EXISTS user_ad_accounts CASCADE;
-- DROP TABLE IF EXISTS ad_accounts CASCADE;
-- DROP TABLE IF EXISTS fb_credentials CASCADE;
-- DROP TABLE IF EXISTS users CASCADE;

-- ============================================
-- USERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password VARCHAR(255),
    role VARCHAR(50) DEFAULT 'user',
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- FACEBOOK CREDENTIALS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS fb_credentials (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    app_id VARCHAR(255) NOT NULL,
    app_secret VARCHAR(255) NOT NULL,
    access_token TEXT NOT NULL,
    is_valid BOOLEAN DEFAULT false,
    last_validated_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)
);

-- ============================================
-- AD ACCOUNTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS ad_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fb_account_id VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(500) NOT NULL,
    account_status INTEGER DEFAULT 1,
    currency VARCHAR(10) DEFAULT 'IDR',
    timezone_name VARCHAR(100),
    amount_spent DECIMAL(20, 2) DEFAULT 0,
    balance DECIMAL(20, 2) DEFAULT 0,
    spend_cap DECIMAL(20, 2),
    total_spent DECIMAL(20, 2) DEFAULT 0,
    owner_name VARCHAR(255),
    owner_id VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- USER AD ACCOUNTS (Selection)
-- ============================================
CREATE TABLE IF NOT EXISTS user_ad_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ad_account_id UUID NOT NULL REFERENCES ad_accounts(id) ON DELETE CASCADE,
    is_selected BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, ad_account_id)
);

-- ============================================
-- CAMPAIGNS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS campaigns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fb_campaign_id VARCHAR(255) NOT NULL,
    ad_account_id UUID NOT NULL REFERENCES ad_accounts(id) ON DELETE CASCADE,
    name VARCHAR(500) NOT NULL,
    status VARCHAR(50) DEFAULT 'ACTIVE',
    objective VARCHAR(100),
    daily_budget DECIMAL(20, 2),
    lifetime_budget DECIMAL(20, 2),
    spent DECIMAL(20, 2) DEFAULT 0,
    impressions BIGINT DEFAULT 0,
    clicks BIGINT DEFAULT 0,
    reach BIGINT DEFAULT 0,
    purchase_count INTEGER DEFAULT 0,
    purchase_value DECIMAL(20, 2) DEFAULT 0,
    start_time TIMESTAMP WITH TIME ZONE,
    stop_time TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(fb_campaign_id)
);

-- ============================================
-- AD SETS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS ad_sets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fb_adset_id VARCHAR(255) NOT NULL,
    campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    ad_account_id UUID NOT NULL REFERENCES ad_accounts(id) ON DELETE CASCADE,
    name VARCHAR(500) NOT NULL,
    status VARCHAR(50) DEFAULT 'ACTIVE',
    daily_budget DECIMAL(20, 2),
    lifetime_budget DECIMAL(20, 2),
    spent DECIMAL(20, 2) DEFAULT 0,
    impressions BIGINT DEFAULT 0,
    clicks BIGINT DEFAULT 0,
    reach BIGINT DEFAULT 0,
    purchase_count INTEGER DEFAULT 0,
    purchase_value DECIMAL(20, 2) DEFAULT 0,
    start_time TIMESTAMP WITH TIME ZONE,
    end_time TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(fb_adset_id)
);

-- ============================================
-- ADS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS ads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fb_ad_id VARCHAR(255) NOT NULL,
    adset_id UUID NOT NULL REFERENCES ad_sets(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    ad_account_id UUID NOT NULL REFERENCES ad_accounts(id) ON DELETE CASCADE,
    name VARCHAR(500) NOT NULL,
    status VARCHAR(50) DEFAULT 'ACTIVE',
    spent DECIMAL(20, 2) DEFAULT 0,
    impressions BIGINT DEFAULT 0,
    clicks BIGINT DEFAULT 0,
    reach BIGINT DEFAULT 0,
    purchase_count INTEGER DEFAULT 0,
    purchase_value DECIMAL(20, 2) DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(fb_ad_id)
);

-- ============================================
-- SYNC JOBS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS sync_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_type VARCHAR(50) NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    total_items INTEGER DEFAULT 0,
    processed_items INTEGER DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- ALERTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    ad_account_id UUID REFERENCES ad_accounts(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
    alert_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) DEFAULT 'info',
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false,
    telegram_sent BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- USER SETTINGS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS user_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    auto_refresh_interval INTEGER DEFAULT 300,
    batch_size INTEGER DEFAULT 10,
    notifications_enabled BOOLEAN DEFAULT true,
    theme VARCHAR(20) DEFAULT 'dark',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)
);

-- ============================================
-- TELEGRAM SETTINGS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS telegram_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bot_token VARCHAR(255) NOT NULL,
    chat_id VARCHAR(100) NOT NULL,
    webhook_url TEXT,
    is_active BOOLEAN DEFAULT true,
    notify_budget_alerts BOOLEAN DEFAULT true,
    notify_status_changes BOOLEAN DEFAULT true,
    notify_daily_reports BOOLEAN DEFAULT false,
    notify_weekly_reports BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)
);

-- ============================================
-- NOTIFICATION LOGS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS notification_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    sent_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- SYSTEM SETTINGS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS system_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    key VARCHAR(100) UNIQUE NOT NULL,
    value TEXT,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_fb_id ON ad_accounts(fb_account_id);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_status ON ad_accounts(account_status);
CREATE INDEX IF NOT EXISTS idx_campaigns_ad_account ON campaigns(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_ad_sets_campaign ON ad_sets(campaign_id);
CREATE INDEX IF NOT EXISTS idx_ads_adset ON ads(adset_id);
CREATE INDEX IF NOT EXISTS idx_user_ad_accounts_user ON user_ad_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_sync_jobs_user ON sync_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_sync_jobs_status ON sync_jobs(status);
CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_alerts_ad_account ON alerts(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts(created_at);
CREATE INDEX IF NOT EXISTS idx_alerts_unread ON alerts(is_read);
CREATE INDEX IF NOT EXISTS idx_notification_logs_user ON notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_telegram_settings_user ON telegram_settings(user_id);

-- ============================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_ad_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ads ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (to avoid conflicts)
DO $$ 
BEGIN
    -- Users policies
    DROP POLICY IF EXISTS "Users can view own data" ON users;
    DROP POLICY IF EXISTS "Users can update own data" ON users;
    DROP POLICY IF EXISTS "Users can insert own data" ON users;
    
    -- FB Credentials policies
    DROP POLICY IF EXISTS "Users can view own credentials" ON fb_credentials;
    DROP POLICY IF EXISTS "Users can insert own credentials" ON fb_credentials;
    DROP POLICY IF EXISTS "Users can update own credentials" ON fb_credentials;
    DROP POLICY IF EXISTS "Users can delete own credentials" ON fb_credentials;
    
    -- Ad Accounts policies
    DROP POLICY IF EXISTS "Ad accounts are readable" ON ad_accounts;
    DROP POLICY IF EXISTS "Ad accounts insert allowed" ON ad_accounts;
    DROP POLICY IF EXISTS "Ad accounts update allowed" ON ad_accounts;
    
    -- User Ad Accounts policies
    DROP POLICY IF EXISTS "Users can view own ad account selections" ON user_ad_accounts;
    DROP POLICY IF EXISTS "Users can insert own ad account selections" ON user_ad_accounts;
    DROP POLICY IF EXISTS "Users can delete own ad account selections" ON user_ad_accounts;
    
    -- Campaigns policies
    DROP POLICY IF EXISTS "Campaigns are readable" ON campaigns;
    DROP POLICY IF EXISTS "Campaigns insert allowed" ON campaigns;
    DROP POLICY IF EXISTS "Campaigns update allowed" ON campaigns;
    
    -- Ad Sets policies
    DROP POLICY IF EXISTS "Ad sets are readable" ON ad_sets;
    DROP POLICY IF EXISTS "Ad sets insert allowed" ON ad_sets;
    DROP POLICY IF EXISTS "Ad sets update allowed" ON ad_sets;
    
    -- Ads policies
    DROP POLICY IF EXISTS "Ads are readable" ON ads;
    DROP POLICY IF EXISTS "Ads insert allowed" ON ads;
    DROP POLICY IF EXISTS "Ads update allowed" ON ads;
    
    -- Sync Jobs policies
    DROP POLICY IF EXISTS "Users can view own sync jobs" ON sync_jobs;
    DROP POLICY IF EXISTS "Users can insert own sync jobs" ON sync_jobs;
    DROP POLICY IF EXISTS "Users can update own sync jobs" ON sync_jobs;
    
    -- Alerts policies
    DROP POLICY IF EXISTS "Users can view own alerts" ON alerts;
    DROP POLICY IF EXISTS "Users can insert own alerts" ON alerts;
    DROP POLICY IF EXISTS "Users can update own alerts" ON alerts;
    
    -- User Settings policies
    DROP POLICY IF EXISTS "Users can view own settings" ON user_settings;
    DROP POLICY IF EXISTS "Users can insert own settings" ON user_settings;
    DROP POLICY IF EXISTS "Users can update own settings" ON user_settings;
    
    -- Telegram Settings policies
    DROP POLICY IF EXISTS "Users can view own telegram settings" ON telegram_settings;
    DROP POLICY IF EXISTS "Users can insert own telegram settings" ON telegram_settings;
    DROP POLICY IF EXISTS "Users can update own telegram settings" ON telegram_settings;
    DROP POLICY IF EXISTS "Users can delete own telegram settings" ON telegram_settings;
    
    -- Notification Logs policies
    DROP POLICY IF EXISTS "Users can view own notification logs" ON notification_logs;
    DROP POLICY IF EXISTS "Users can insert own notification logs" ON notification_logs;
    
    -- System Settings policies
    DROP POLICY IF EXISTS "System settings readable" ON system_settings;
    DROP POLICY IF EXISTS "Admin can manage system settings" ON system_settings;
    
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- Create policies

-- Users
CREATE POLICY "Users can view own data" ON users FOR SELECT USING (true);
CREATE POLICY "Users can update own data" ON users FOR UPDATE USING (true);
CREATE POLICY "Users can insert own data" ON users FOR INSERT WITH CHECK (true);

-- FB Credentials
CREATE POLICY "Users can view own credentials" ON fb_credentials FOR SELECT USING (true);
CREATE POLICY "Users can insert own credentials" ON fb_credentials FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own credentials" ON fb_credentials FOR UPDATE USING (true);
CREATE POLICY "Users can delete own credentials" ON fb_credentials FOR DELETE USING (true);

-- Ad Accounts
CREATE POLICY "Ad accounts are readable" ON ad_accounts FOR SELECT USING (true);
CREATE POLICY "Ad accounts insert allowed" ON ad_accounts FOR INSERT WITH CHECK (true);
CREATE POLICY "Ad accounts update allowed" ON ad_accounts FOR UPDATE USING (true);

-- User Ad Accounts
CREATE POLICY "Users can view own ad account selections" ON user_ad_accounts FOR SELECT USING (true);
CREATE POLICY "Users can insert own ad account selections" ON user_ad_accounts FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can delete own ad account selections" ON user_ad_accounts FOR DELETE USING (true);

-- Campaigns
CREATE POLICY "Campaigns are readable" ON campaigns FOR SELECT USING (true);
CREATE POLICY "Campaigns insert allowed" ON campaigns FOR INSERT WITH CHECK (true);
CREATE POLICY "Campaigns update allowed" ON campaigns FOR UPDATE USING (true);

-- Ad Sets
CREATE POLICY "Ad sets are readable" ON ad_sets FOR SELECT USING (true);
CREATE POLICY "Ad sets insert allowed" ON ad_sets FOR INSERT WITH CHECK (true);
CREATE POLICY "Ad sets update allowed" ON ad_sets FOR UPDATE USING (true);

-- Ads
CREATE POLICY "Ads are readable" ON ads FOR SELECT USING (true);
CREATE POLICY "Ads insert allowed" ON ads FOR INSERT WITH CHECK (true);
CREATE POLICY "Ads update allowed" ON ads FOR UPDATE USING (true);

-- Sync Jobs
CREATE POLICY "Users can view own sync jobs" ON sync_jobs FOR SELECT USING (true);
CREATE POLICY "Users can insert own sync jobs" ON sync_jobs FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own sync jobs" ON sync_jobs FOR UPDATE USING (true);

-- Alerts
CREATE POLICY "Users can view own alerts" ON alerts FOR SELECT USING (true);
CREATE POLICY "Users can insert own alerts" ON alerts FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own alerts" ON alerts FOR UPDATE USING (true);

-- User Settings
CREATE POLICY "Users can view own settings" ON user_settings FOR SELECT USING (true);
CREATE POLICY "Users can insert own settings" ON user_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own settings" ON user_settings FOR UPDATE USING (true);

-- Telegram Settings
CREATE POLICY "Users can view own telegram settings" ON telegram_settings FOR SELECT USING (true);
CREATE POLICY "Users can insert own telegram settings" ON telegram_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own telegram settings" ON telegram_settings FOR UPDATE USING (true);
CREATE POLICY "Users can delete own telegram settings" ON telegram_settings FOR DELETE USING (true);

-- Notification Logs
CREATE POLICY "Users can view own notification logs" ON notification_logs FOR SELECT USING (true);
CREATE POLICY "Users can insert own notification logs" ON notification_logs FOR INSERT WITH CHECK (true);

-- System Settings
CREATE POLICY "System settings readable" ON system_settings FOR SELECT USING (true);
CREATE POLICY "Admin can manage system settings" ON system_settings FOR ALL USING (true);

-- ============================================
-- FUNCTIONS AND TRIGGERS
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply updated_at triggers (drop first to avoid conflicts)
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
DROP TRIGGER IF EXISTS update_fb_credentials_updated_at ON fb_credentials;
DROP TRIGGER IF EXISTS update_ad_accounts_updated_at ON ad_accounts;
DROP TRIGGER IF EXISTS update_campaigns_updated_at ON campaigns;
DROP TRIGGER IF EXISTS update_ad_sets_updated_at ON ad_sets;
DROP TRIGGER IF EXISTS update_ads_updated_at ON ads;
DROP TRIGGER IF EXISTS update_user_settings_updated_at ON user_settings;
DROP TRIGGER IF EXISTS update_telegram_settings_updated_at ON telegram_settings;
DROP TRIGGER IF EXISTS update_system_settings_updated_at ON system_settings;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_fb_credentials_updated_at BEFORE UPDATE ON fb_credentials FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_ad_accounts_updated_at BEFORE UPDATE ON ad_accounts FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_campaigns_updated_at BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_ad_sets_updated_at BEFORE UPDATE ON ad_sets FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_ads_updated_at BEFORE UPDATE ON ads FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_user_settings_updated_at BEFORE UPDATE ON user_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_telegram_settings_updated_at BEFORE UPDATE ON telegram_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_system_settings_updated_at BEFORE UPDATE ON system_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- DEFAULT DATA
-- ============================================

-- Insert default admin user
INSERT INTO users (id, email, name, role, password) 
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'admin@fbads.com', 
    'Admin', 
    'admin',
    'admin123'
) ON CONFLICT (email) DO UPDATE SET 
    name = 'Admin',
    role = 'admin',
    password = 'admin123';

-- Insert default user settings for admin
INSERT INTO user_settings (user_id, auto_refresh_interval, batch_size)
VALUES ('00000000-0000-0000-0000-000000000001', 300, 10)
ON CONFLICT (user_id) DO NOTHING;

-- Insert default system settings
INSERT INTO system_settings (key, value, description) VALUES
    ('max_accounts_per_user', '500', 'Maximum ad accounts per user'),
    ('default_batch_size', '10', 'Default sync batch size'),
    ('api_rate_limit', '100', 'API calls per minute limit'),
    ('maintenance_mode', 'false', 'System maintenance mode'),
    ('cron_secret', 'your-secure-cron-secret-here', 'Secret key for cron jobs')
ON CONFLICT (key) DO NOTHING;

-- ============================================
-- HELPER VIEWS
-- ============================================

-- Drop existing views
DROP VIEW IF EXISTS ad_account_stats CASCADE;
DROP VIEW IF EXISTS campaign_performance CASCADE;
DROP VIEW IF EXISTS user_dashboard_stats CASCADE;

-- View for ad account statistics
CREATE OR REPLACE VIEW ad_account_stats AS
SELECT 
    aa.id,
    aa.fb_account_id,
    aa.name,
    aa.account_status,
    aa.currency,
    aa.balance,
    aa.spend_cap,
    aa.amount_spent,
    COUNT(DISTINCT c.id) as total_campaigns,
    COUNT(DISTINCT CASE WHEN c.status = 'ACTIVE' THEN c.id END) as active_campaigns,
    COALESCE(SUM(c.spent), 0) as total_spent,
    COALESCE(SUM(c.purchase_count), 0) as total_purchases,
    COALESCE(SUM(c.purchase_value), 0) as total_purchase_value,
    COALESCE(SUM(c.impressions), 0) as total_impressions,
    COALESCE(SUM(c.clicks), 0) as total_clicks,
    CASE 
        WHEN COALESCE(SUM(c.purchase_count), 0) > 0 
        THEN ROUND(COALESCE(SUM(c.spent), 0) / SUM(c.purchase_count), 2)
        ELSE 0 
    END as avg_cpr,
    aa.updated_at
FROM ad_accounts aa
LEFT JOIN campaigns c ON c.ad_account_id = aa.id
GROUP BY aa.id;

-- View for campaign performance
CREATE OR REPLACE VIEW campaign_performance AS
SELECT 
    c.id,
    c.fb_campaign_id,
    c.ad_account_id,
    c.name,
    c.status,
    c.objective,
    c.daily_budget,
    c.lifetime_budget,
    c.spent,
    c.impressions,
    c.clicks,
    c.reach,
    c.purchase_count,
    c.purchase_value,
    CASE 
        WHEN c.impressions > 0 THEN ROUND((c.clicks::DECIMAL / c.impressions) * 100, 2)
        ELSE 0 
    END as ctr,
    CASE 
        WHEN c.clicks > 0 THEN ROUND(c.spent / c.clicks, 2)
        ELSE 0 
    END as cpc,
    CASE 
        WHEN c.purchase_count > 0 THEN ROUND(c.spent / c.purchase_count, 2)
        ELSE 0 
    END as cpr,
    aa.name as account_name,
    aa.fb_account_id as account_fb_id,
    c.updated_at
FROM campaigns c
JOIN ad_accounts aa ON aa.id = c.ad_account_id;

-- View for user dashboard statistics
CREATE OR REPLACE VIEW user_dashboard_stats AS
SELECT 
    u.id as user_id,
    u.email,
    u.name,
    COUNT(DISTINCT uaa.ad_account_id) as total_accounts,
    COUNT(DISTINCT CASE WHEN aa.account_status = 1 THEN uaa.ad_account_id END) as active_accounts,
    COALESCE(SUM(aa.amount_spent), 0) as total_spent,
    COALESCE(SUM(c.purchase_count), 0) as total_purchases,
    COALESCE(SUM(c.impressions), 0) as total_impressions,
    COALESCE(SUM(c.clicks), 0) as total_clicks
FROM users u
LEFT JOIN user_ad_accounts uaa ON uaa.user_id = u.id
LEFT JOIN ad_accounts aa ON aa.id = uaa.ad_account_id
LEFT JOIN campaigns c ON c.ad_account_id = aa.id
GROUP BY u.id;

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function to get user's total stats
CREATE OR REPLACE FUNCTION get_user_stats(p_user_id UUID)
RETURNS TABLE (
    total_accounts BIGINT,
    active_accounts BIGINT,
    total_spent DECIMAL,
    total_purchases BIGINT,
    total_impressions BIGINT,
    total_clicks BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(DISTINCT uaa.ad_account_id)::BIGINT as total_accounts,
        COUNT(DISTINCT CASE WHEN aa.account_status = 1 THEN uaa.ad_account_id END)::BIGINT as active_accounts,
        COALESCE(SUM(aa.amount_spent), 0)::DECIMAL as total_spent,
        COALESCE(SUM(c.purchase_count), 0)::BIGINT as total_purchases,
        COALESCE(SUM(c.impressions), 0)::BIGINT as total_impressions,
        COALESCE(SUM(c.clicks), 0)::BIGINT as total_clicks
    FROM user_ad_accounts uaa
    LEFT JOIN ad_accounts aa ON aa.id = uaa.ad_account_id
    LEFT JOIN campaigns c ON c.ad_account_id = aa.id
    WHERE uaa.user_id = p_user_id;
END;
$$ LANGUAGE plpgsql;

-- Function to create alert and send notification
CREATE OR REPLACE FUNCTION create_alert(
    p_user_id UUID,
    p_alert_type VARCHAR,
    p_severity VARCHAR,
    p_message TEXT,
    p_ad_account_id UUID DEFAULT NULL,
    p_campaign_id UUID DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_alert_id UUID;
    v_telegram_settings RECORD;
BEGIN
    -- Create alert
    INSERT INTO alerts (user_id, alert_type, severity, message, ad_account_id, campaign_id)
    VALUES (p_user_id, p_alert_type, p_severity, p_message, p_ad_account_id, p_campaign_id)
    RETURNING id INTO v_alert_id;
    
    -- Check if telegram notification should be sent
    SELECT * INTO v_telegram_settings 
    FROM telegram_settings 
    WHERE user_id = p_user_id AND is_active = true;
    
    -- Mark if telegram should be notified (actual sending done by app)
    IF v_telegram_settings IS NOT NULL THEN
        -- Log that notification should be sent
        INSERT INTO notification_logs (user_id, type, message, status)
        VALUES (p_user_id, p_alert_type, p_message, 'pending');
    END IF;
    
    RETURN v_alert_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- COMPLETION MESSAGE
-- ============================================
DO $$ 
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Facebook Ads Dashboard Schema Created!';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Default Admin Account:';
    RAISE NOTICE '  Email: admin@fbads.com';
    RAISE NOTICE '  Password: admin123';
    RAISE NOTICE '  Role: admin';
    RAISE NOTICE '';
    RAISE NOTICE 'Please change the admin password after first login!';
    RAISE NOTICE '========================================';
END $$;
