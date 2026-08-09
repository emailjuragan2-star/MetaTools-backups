-- ============================================
-- MIGRATION SCRIPT - Run AFTER first SQL
-- Run this in Supabase SQL Editor
-- ============================================

-- ============================================
-- 1. DROP VIEWS FIRST (to avoid column rename error)
-- ============================================

DROP VIEW IF EXISTS ad_account_stats CASCADE;
DROP VIEW IF EXISTS campaign_performance CASCADE;
DROP VIEW IF EXISTS user_dashboard_stats CASCADE;

-- ============================================
-- 2. ADD NEW COLUMNS TO EXISTING TABLES
-- ============================================

-- Add missing columns to users table
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'password') THEN
        ALTER TABLE users ADD COLUMN password VARCHAR(255);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'is_active') THEN
        ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT true;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'last_login') THEN
        ALTER TABLE users ADD COLUMN last_login TIMESTAMP WITH TIME ZONE;
    END IF;
END $$;

-- Add user_id to alerts table
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'alerts' AND column_name = 'user_id') THEN
        ALTER TABLE alerts ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'alerts' AND column_name = 'telegram_sent') THEN
        ALTER TABLE alerts ADD COLUMN telegram_sent BOOLEAN DEFAULT false;
    END IF;
END $$;

-- ============================================
-- 3. CREATE MISSING TABLES
-- ============================================

-- Telegram Settings Table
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

-- Notification Logs Table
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

-- System Settings Table
CREATE TABLE IF NOT EXISTS system_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    key VARCHAR(100) UNIQUE NOT NULL,
    value TEXT,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- 4. CREATE MISSING INDEXES
-- ============================================

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_status ON ad_accounts(account_status);
CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_alerts_unread ON alerts(is_read);
CREATE INDEX IF NOT EXISTS idx_notification_logs_user ON notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_telegram_settings_user ON telegram_settings(user_id);

-- ============================================
-- 5. ENABLE RLS ON NEW TABLES
-- ============================================

ALTER TABLE telegram_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;

-- ============================================
-- 6. CREATE MISSING POLICIES
-- ============================================

-- Telegram Settings Policies
DROP POLICY IF EXISTS "Users can view own telegram settings" ON telegram_settings;
DROP POLICY IF EXISTS "Users can insert own telegram settings" ON telegram_settings;
DROP POLICY IF EXISTS "Users can update own telegram settings" ON telegram_settings;
DROP POLICY IF EXISTS "Users can delete own telegram settings" ON telegram_settings;

CREATE POLICY "Users can view own telegram settings" ON telegram_settings FOR SELECT USING (true);
CREATE POLICY "Users can insert own telegram settings" ON telegram_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own telegram settings" ON telegram_settings FOR UPDATE USING (true);
CREATE POLICY "Users can delete own telegram settings" ON telegram_settings FOR DELETE USING (true);

-- Notification Logs Policies
DROP POLICY IF EXISTS "Users can view own notification logs" ON notification_logs;
DROP POLICY IF EXISTS "Users can insert own notification logs" ON notification_logs;

CREATE POLICY "Users can view own notification logs" ON notification_logs FOR SELECT USING (true);
CREATE POLICY "Users can insert own notification logs" ON notification_logs FOR INSERT WITH CHECK (true);

-- System Settings Policies
DROP POLICY IF EXISTS "System settings readable" ON system_settings;
DROP POLICY IF EXISTS "Admin can manage system settings" ON system_settings;

CREATE POLICY "System settings readable" ON system_settings FOR SELECT USING (true);
CREATE POLICY "Admin can manage system settings" ON system_settings FOR ALL USING (true);

-- Alerts Policies
DROP POLICY IF EXISTS "Users can view own alerts" ON alerts;
DROP POLICY IF EXISTS "Users can insert own alerts" ON alerts;
DROP POLICY IF EXISTS "Users can update own alerts" ON alerts;

CREATE POLICY "Users can view own alerts" ON alerts FOR SELECT USING (true);
CREATE POLICY "Users can insert own alerts" ON alerts FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own alerts" ON alerts FOR UPDATE USING (true);

-- ============================================
-- 7. CREATE MISSING TRIGGERS
-- ============================================

DROP TRIGGER IF EXISTS update_telegram_settings_updated_at ON telegram_settings;
DROP TRIGGER IF EXISTS update_system_settings_updated_at ON system_settings;

CREATE TRIGGER update_telegram_settings_updated_at 
BEFORE UPDATE ON telegram_settings 
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_system_settings_updated_at 
BEFORE UPDATE ON system_settings 
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 8. UPDATE/INSERT DEFAULT DATA
-- ============================================

-- Update admin user with password
UPDATE users SET 
    password = 'admin123',
    is_active = true
WHERE email = 'admin@example.com';

-- Insert user settings for admin
INSERT INTO user_settings (user_id, auto_refresh_interval, batch_size)
SELECT id, 300, 10 FROM users WHERE email = 'admin@example.com'
ON CONFLICT (user_id) DO NOTHING;

-- Insert system settings
INSERT INTO system_settings (key, value, description) VALUES
    ('max_accounts_per_user', '500', 'Maximum ad accounts per user'),
    ('default_batch_size', '10', 'Default sync batch size'),
    ('api_rate_limit', '100', 'API calls per minute limit'),
    ('maintenance_mode', 'false', 'System maintenance mode'),
    ('cron_secret', 'your-secure-cron-secret-here', 'Secret key for cron jobs')
ON CONFLICT (key) DO NOTHING;

-- ============================================
-- 9. CREATE VIEWS (after drop at top)
-- ============================================

-- Ad Account Stats View
CREATE VIEW ad_account_stats AS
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

-- Campaign Performance View
CREATE VIEW campaign_performance AS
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

-- User Dashboard Stats View
CREATE VIEW user_dashboard_stats AS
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
-- 10. CREATE HELPER FUNCTIONS
-- ============================================

-- Function to get user stats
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

-- Function to create alert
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
    INSERT INTO alerts (user_id, alert_type, severity, message, ad_account_id, campaign_id)
    VALUES (p_user_id, p_alert_type, p_severity, p_message, p_ad_account_id, p_campaign_id)
    RETURNING id INTO v_alert_id;
    
    SELECT * INTO v_telegram_settings 
    FROM telegram_settings 
    WHERE user_id = p_user_id AND is_active = true;
    
    IF v_telegram_settings IS NOT NULL THEN
        INSERT INTO notification_logs (user_id, type, message, status)
        VALUES (p_user_id, p_alert_type, p_message, 'pending');
    END IF;
    
    RETURN v_alert_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- DONE!
-- ============================================
SELECT '✅ Migration completed successfully!' as status;
