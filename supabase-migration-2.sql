-- Migration: Add notify_low_balance column to telegram_settings
-- Run this SQL in your Supabase SQL Editor

-- Add notify_low_balance column if it doesn't exist
ALTER TABLE telegram_settings 
ADD COLUMN IF NOT EXISTS notify_low_balance BOOLEAN DEFAULT true;

-- Add comment
COMMENT ON COLUMN telegram_settings.notify_low_balance IS 'Send alert when remaining balance < 100000 IDR';

-- Add spend_cap column to ad_accounts if it doesn't exist
ALTER TABLE ad_accounts 
ADD COLUMN IF NOT EXISTS spend_cap DECIMAL(20, 2);

-- Update existing records to have default value
UPDATE telegram_settings 
SET notify_low_balance = true 
WHERE notify_low_balance IS NULL;
