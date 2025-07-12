-- Migration: Add last_login column to users table
-- Date: 2025-07-09
-- Description: Add last_login timestamp column to track user login activity

-- Add last_login column if it doesn't exist
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;

-- Add comment for documentation
COMMENT ON COLUMN public.users.last_login IS 'Timestamp of user last login';