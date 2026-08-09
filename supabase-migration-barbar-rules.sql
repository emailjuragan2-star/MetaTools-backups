-- Barbar Scaling Rules Table
-- Rules for barbar mode budget scaling based on purchase count

CREATE TABLE IF NOT EXISTS barbar_scaling_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_count INTEGER NOT NULL UNIQUE,
  target_budget BIGINT NOT NULL,
  min_spent BIGINT NOT NULL DEFAULT 0,
  step_index INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Clear existing rules
TRUNCATE TABLE barbar_scaling_rules;

-- Insert barbar scaling rules
-- Budget increases 2 steps per execution for barbar mode
-- Budget steps: 100000, 120000, 144000, 172800, 207360, 248832, 298598, 358317,
--               429981, 515977, 619172, 743007, 891608, 1069930, 1283916, 1540699,
--               1848839, 2218606, 2662328, 3194793, 3833752, 4600503, 5520603,
--               6624723, 7949668, 9539601, 11447522 (27 steps, index 0-26)

INSERT INTO barbar_scaling_rules (purchase_count, target_budget, min_spent, step_index) VALUES
-- Purchase 1: Start at step 0 (100000), no min spent
(1, 100000, 0, 0),
-- Purchase 2: Target step 2 (144000), no min spent
(2, 144000, 0, 2),
-- Purchase 3: Target step 3 (207360), no min spent
(3, 207360, 0, 3),
-- Purchase 4: Target step 4 (298598), no min spent
(4, 298598, 0, 4),
-- Purchase 5: Target step 5 (429981), no min spent
(5, 429981, 0, 5),
-- Purchase 6: Target step 6 (619172), no min spent
(6, 619172, 0, 6),
-- Purchase 7: Target step 7 (891608), min spent 89000
(7, 891608, 89000, 7),
-- Purchase 8: Target step 8 (1283916), min spent 120000
(8, 1283916, 120000, 8),
-- Purchase 9: Target step 9 (1540699), min spent 130000
(9, 1540699, 130000, 9),
-- Purchase 10: Target step 10 (1848839), min spent 140000
(10, 1848839, 140000, 10),
-- Purchase 11: Target step 11 (2218606), min spent 150000
(11, 2218606, 150000, 11),
-- Purchase 12: Target step 12 (2662328), min spent 160000
(12, 2662328, 160000, 12),
-- Purchase 13: Target step 13 (3194793), min spent 170000
(13, 3194793, 170000, 13),
-- Purchase 14: Target step 14 (3833752), min spent 180000
(14, 3833752, 180000, 14),
-- Purchase 15: Target step 15 (4600503), min spent 190000
(15, 4600503, 190000, 15),
-- Purchase 16: Target step 16 (5520603), min spent 200000
(16, 5520603, 200000, 16),
-- Purchase 17: Target step 17 (6624723), min spent 250000
(17, 6624723, 250000, 17),
-- Purchase 18: Target step 18 (7949668), min spent 300000
(18, 7949668, 300000, 18),
-- Purchase 19: Target step 19 (9539601), min spent 350000
(19, 9539601, 350000, 19),
-- Purchase 20: Target step 20 (11447522), min spent 500000
(20, 11447522, 500000, 20);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_barbar_rules_purchase ON barbar_scaling_rules(purchase_count);

-- Add comment
COMMENT ON TABLE barbar_scaling_rules IS 'Barbar mode scaling rules - budget increases 2 steps per execution based on purchase count';
