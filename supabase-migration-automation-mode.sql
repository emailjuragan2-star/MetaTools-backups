-- ============================================
-- ADD AUTOMATION MODE FIELD
-- ============================================
-- Run this SQL in your Supabase SQL Editor
-- ============================================

-- Add automation_mode column to budget_automations
ALTER TABLE budget_automations 
ADD COLUMN IF NOT EXISTS automation_mode VARCHAR(20) DEFAULT 'automation';
-- Values: 'automation' (follow scaling rules) or 'hybrid' (manual control)

-- Add comment
COMMENT ON COLUMN budget_automations.automation_mode IS 
'automation: follows scaling mode rules, hybrid: manual budget control only';

-- Success message
DO $$ 
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Automation Mode Column Added!';
    RAISE NOTICE '========================================';
END $$;
