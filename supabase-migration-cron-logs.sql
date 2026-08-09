-- ============================================
-- CRON LOGS TABLE
-- ============================================
-- Run this SQL in your Supabase SQL Editor
-- ============================================

-- Create cron_logs table to track cronjob runs
CREATE TABLE IF NOT EXISTS cron_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type VARCHAR(50) NOT NULL, -- 'automation' or 'campaigns'
    status VARCHAR(20) NOT NULL, -- 'completed' or 'error'
    message TEXT,
    details JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_cron_logs_type ON cron_logs(type);
CREATE INDEX IF NOT EXISTS idx_cron_logs_created ON cron_logs(created_at DESC);

-- Enable RLS
ALTER TABLE cron_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view cron logs" ON cron_logs;
CREATE POLICY "Users can view cron logs" ON cron_logs FOR SELECT USING (true);

-- Comment
COMMENT ON TABLE cron_logs IS 'Logs for cronjob runs to track automation and sync status';

-- Success message
DO $$ 
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'CRON LOGS TABLE CREATED!';
    RAISE NOTICE '========================================';
END $$;
