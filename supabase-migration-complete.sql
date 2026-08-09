-- ============================================
-- COMPLETE AUTOMATION MIGRATION
-- ============================================
-- Run this SQL ONCE in your Supabase SQL Editor
-- Includes: Automation Mode, Standard Rules, Barbar Rules
-- ============================================

-- ============================================
-- PART 1: ADD AUTOMATION MODE FIELD
-- ============================================

-- Add automation_mode column to budget_automations
ALTER TABLE budget_automations 
ADD COLUMN IF NOT EXISTS automation_mode VARCHAR(20) DEFAULT 'automation';
-- Values: 'automation' (follow scaling rules) or 'hybrid' (manual control)

COMMENT ON COLUMN budget_automations.automation_mode IS 
'automation: follows scaling mode rules, hybrid: manual budget control only';

-- Add last_purchase_count column to budget_automations
ALTER TABLE budget_automations 
ADD COLUMN IF NOT EXISTS last_purchase_count INTEGER DEFAULT 0;

-- Add last_spent column to budget_automations  
ALTER TABLE budget_automations
ADD COLUMN IF NOT EXISTS last_spent DECIMAL(20, 2) DEFAULT 0;

-- ============================================
-- PART 2: STANDARD SCALING RULES TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS standard_scaling_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    purchase_count INTEGER NOT NULL UNIQUE,
    min_spent DECIMAL(20, 2) DEFAULT 0,
    target_budget DECIMAL(20, 2) NOT NULL,
    step_index INTEGER NOT NULL,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Clear and insert standard scaling rules
TRUNCATE TABLE standard_scaling_rules;

INSERT INTO standard_scaling_rules (purchase_count, min_spent, target_budget, step_index, sort_order) VALUES
(1, 0, 100000, 0, 1),
(2, 0, 120000, 1, 2),
(3, 0, 144000, 2, 3),
(4, 0, 172800, 3, 4),
(5, 0, 207360, 4, 5),
(6, 0, 248832, 5, 6),
(7, 0, 298598, 6, 7),
(8, 0, 358317, 7, 8),
(9, 0, 429981, 8, 9),
(10, 0, 515977, 9, 10),
(11, 0, 619172, 10, 11),
(12, 0, 743007, 11, 12),
(13, 100000, 891608, 12, 13),
(14, 100000, 1069930, 13, 14),
(15, 120000, 1283916, 14, 15),
(16, 120000, 1540699, 15, 16),
(17, 140000, 1848839, 16, 17),
(18, 140000, 2218606, 17, 18),
(19, 160000, 2662328, 18, 19),
(20, 160000, 3194793, 19, 20),
(21, 180000, 3833752, 20, 21),
(22, 200000, 4600503, 21, 22),
(24, 240000, 5520603, 22, 23),
(25, 300000, 6624723, 23, 24),
(26, 400000, 7949668, 24, 25),
(27, 500000, 9539601, 25, 26),
(28, 890000, 11447522, 26, 27);

CREATE INDEX IF NOT EXISTS idx_standard_scaling_rules_purchase ON standard_scaling_rules(purchase_count);
CREATE INDEX IF NOT EXISTS idx_standard_scaling_rules_sort ON standard_scaling_rules(sort_order);

-- Enable RLS on standard_scaling_rules
ALTER TABLE standard_scaling_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view scaling rules" ON standard_scaling_rules;
CREATE POLICY "Users can view scaling rules" ON standard_scaling_rules FOR SELECT USING (true);

-- ============================================
-- PART 3: BARBAR SCALING RULES TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS barbar_scaling_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_count INTEGER NOT NULL UNIQUE,
    target_budget BIGINT NOT NULL,
    min_spent BIGINT NOT NULL DEFAULT 0,
    step_index INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Clear and insert barbar scaling rules
TRUNCATE TABLE barbar_scaling_rules;

INSERT INTO barbar_scaling_rules (purchase_count, target_budget, min_spent, step_index) VALUES
(1, 100000, 0, 0),
(2, 144000, 0, 2),
(3, 207360, 0, 3),
(4, 298598, 0, 4),
(5, 429981, 0, 5),
(6, 619172, 0, 6),
(7, 891608, 89000, 7),
(8, 1283916, 120000, 8),
(9, 1540699, 130000, 9),
(10, 1848839, 140000, 10),
(11, 2218606, 150000, 11),
(12, 2662328, 160000, 12),
(13, 3194793, 170000, 13),
(14, 3833752, 180000, 14),
(15, 4600503, 190000, 15),
(16, 5520603, 200000, 16),
(17, 6624723, 250000, 17),
(18, 7949668, 300000, 18),
(19, 9539601, 350000, 19),
(20, 11447522, 500000, 20);

CREATE INDEX IF NOT EXISTS idx_barbar_rules_purchase ON barbar_scaling_rules(purchase_count);

-- Enable RLS on barbar_scaling_rules
ALTER TABLE barbar_scaling_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view barbar rules" ON barbar_scaling_rules;
CREATE POLICY "Users can view barbar rules" ON barbar_scaling_rules FOR SELECT USING (true);

COMMENT ON TABLE barbar_scaling_rules IS 'Barbar mode scaling rules - budget increases 2 steps per execution based on purchase count';

-- ============================================
-- SUCCESS MESSAGE
-- ============================================
DO $$ 
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'COMPLETE MIGRATION SUCCESS!';
    RAISE NOTICE '========================================';
    RAISE NOTICE '1. automation_mode column added';
    RAISE NOTICE '2. standard_scaling_rules table created';
    RAISE NOTICE '3. barbar_scaling_rules table created';
    RAISE NOTICE '========================================';
END $$;
