-- ============================================
-- BUDGET AUTOMATION TABLE
-- ============================================
-- Run this SQL in your Supabase SQL Editor
-- ============================================

-- Budget Automations Table
CREATE TABLE IF NOT EXISTS budget_automations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ad_account_id UUID NOT NULL REFERENCES ad_accounts(id) ON DELETE CASCADE,
    fb_campaign_id VARCHAR(255) NOT NULL,
    campaign_name VARCHAR(500) NOT NULL,
    
    -- Budget Settings
    starting_budget DECIMAL(20, 2) NOT NULL,
    current_budget DECIMAL(20, 2) NOT NULL,
    max_budget DECIMAL(20, 2) DEFAULT 0, -- 0 = use global max (11,447,522)
    current_step INTEGER DEFAULT 0, -- Current step index in budget steps
    
    -- Performance Limits
    cpr_scale_limit DECIMAL(20, 2) NOT NULL DEFAULT 25000, -- Scale up when CPR < this
    cpr_pause_limit DECIMAL(20, 2) NOT NULL DEFAULT 30000, -- Pause when CPR >= this
    
    -- Automation Mode
    scaling_mode VARCHAR(20) DEFAULT 'standard', -- 'standard' or 'barbar'
    check_interval INTEGER DEFAULT 10, -- minutes: 5, 10, 15
    
    -- Features
    auto_resume BOOLEAN DEFAULT true, -- Auto resume when CPR improves
    telegram_notifications BOOLEAN DEFAULT false,
    
    -- Status
    status VARCHAR(20) DEFAULT 'active', -- 'active', 'paused', 'deleted'
    
    -- Stats
    total_increases INTEGER DEFAULT 0,
    total_decreases INTEGER DEFAULT 0,
    total_paused_events INTEGER DEFAULT 0,
    total_resumed_events INTEGER DEFAULT 0,
    last_check_at TIMESTAMP WITH TIME ZONE,
    last_action_at TIMESTAMP WITH TIME ZONE,
    last_action_type VARCHAR(50), -- 'increase', 'decrease', 'pause', 'resume', 'reset'
    last_cpr DECIMAL(20, 2),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(user_id, fb_campaign_id)
);

-- Budget Automation Logs Table
CREATE TABLE IF NOT EXISTS budget_automation_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    automation_id UUID NOT NULL REFERENCES budget_automations(id) ON DELETE CASCADE,
    
    -- Action details
    action_type VARCHAR(50) NOT NULL, -- 'increase', 'decrease', 'pause', 'resume', 'check'
    previous_budget DECIMAL(20, 2),
    new_budget DECIMAL(20, 2),
    previous_status VARCHAR(50),
    new_status VARCHAR(50),
    
    -- Performance at time of action
    cpr DECIMAL(20, 2),
    spent DECIMAL(20, 2),
    purchase_count INTEGER,
    purchase_value DECIMAL(20, 2),
    
    -- Reason
    reason TEXT,
    
    -- Timestamp
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_budget_automations_user ON budget_automations(user_id);
CREATE INDEX IF NOT EXISTS idx_budget_automations_ad_account ON budget_automations(ad_account_id);
CREATE INDEX IF NOT EXISTS idx_budget_automations_status ON budget_automations(status);
CREATE INDEX IF NOT EXISTS idx_budget_automations_campaign ON budget_automations(fb_campaign_id);
CREATE INDEX IF NOT EXISTS idx_budget_automation_logs_automation ON budget_automation_logs(automation_id);
CREATE INDEX IF NOT EXISTS idx_budget_automation_logs_created ON budget_automation_logs(created_at);

-- Enable RLS
ALTER TABLE budget_automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_automation_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Users can view own automations" ON budget_automations;
DROP POLICY IF EXISTS "Users can insert own automations" ON budget_automations;
DROP POLICY IF EXISTS "Users can update own automations" ON budget_automations;
DROP POLICY IF EXISTS "Users can delete own automations" ON budget_automations;

CREATE POLICY "Users can view own automations" ON budget_automations FOR SELECT USING (true);
CREATE POLICY "Users can insert own automations" ON budget_automations FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own automations" ON budget_automations FOR UPDATE USING (true);
CREATE POLICY "Users can delete own automations" ON budget_automations FOR DELETE USING (true);

DROP POLICY IF EXISTS "Users can view own automation logs" ON budget_automation_logs;
DROP POLICY IF EXISTS "Users can insert own automation logs" ON budget_automation_logs;

CREATE POLICY "Users can view own automation logs" ON budget_automation_logs FOR SELECT USING (true);
CREATE POLICY "Users can insert own automation logs" ON budget_automation_logs FOR INSERT WITH CHECK (true);

-- Trigger for updated_at
DROP TRIGGER IF EXISTS update_budget_automations_updated_at ON budget_automations;
CREATE TRIGGER update_budget_automations_updated_at BEFORE UPDATE ON budget_automations FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Success message
DO $$ 
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Budget Automation Tables Created!';
    RAISE NOTICE '========================================';
END $$;
