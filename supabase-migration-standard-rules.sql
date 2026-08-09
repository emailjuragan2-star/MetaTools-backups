-- ============================================
-- STANDARD SCALING RULES TABLE
-- ============================================
-- Run this SQL in your Supabase SQL Editor
-- ============================================

-- Standard Scaling Rules Table
CREATE TABLE IF NOT EXISTS standard_scaling_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Purchase threshold
    purchase_count INTEGER NOT NULL UNIQUE, -- Target purchase count to trigger this rule
    
    -- Minimum spent requirement
    min_spent DECIMAL(20, 2) DEFAULT 0, -- Minimum spent required (0 = no minimum)
    
    -- Target budget after rule applied
    target_budget DECIMAL(20, 2) NOT NULL,
    
    -- Step index in BUDGET_STEPS array
    step_index INTEGER NOT NULL,
    
    -- Sort order
    sort_order INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert default rules based on user's specification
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
(28, 890000, 11447522, 26, 27)
ON CONFLICT (purchase_count) DO UPDATE SET
    min_spent = EXCLUDED.min_spent,
    target_budget = EXCLUDED.target_budget,
    step_index = EXCLUDED.step_index,
    sort_order = EXCLUDED.sort_order;

-- Create index
CREATE INDEX IF NOT EXISTS idx_standard_scaling_rules_purchase ON standard_scaling_rules(purchase_count);
CREATE INDEX IF NOT EXISTS idx_standard_scaling_rules_sort ON standard_scaling_rules(sort_order);

-- Add last_purchase_count column to budget_automations
ALTER TABLE budget_automations 
ADD COLUMN IF NOT EXISTS last_purchase_count INTEGER DEFAULT 0;

-- Add last_spent column to budget_automations  
ALTER TABLE budget_automations
ADD COLUMN IF NOT EXISTS last_spent DECIMAL(20, 2) DEFAULT 0;

-- Enable RLS
ALTER TABLE standard_scaling_rules ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Users can view scaling rules" ON standard_scaling_rules;
CREATE POLICY "Users can view scaling rules" ON standard_scaling_rules FOR SELECT USING (true);

-- Success message
DO $$ 
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Standard Scaling Rules Table Created!';
    RAISE NOTICE '========================================';
END $$;
