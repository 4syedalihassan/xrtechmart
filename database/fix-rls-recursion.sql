-- Fix RLS infinite recursion in users table
-- Run this in Supabase SQL Editor

-- Drop problematic policies that cause recursion
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Admins can manage users" ON public.users;

-- Temporarily disable RLS for users table to allow authentication
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- Alternative: Create simpler policies without recursion
-- Uncomment these if you want to re-enable RLS with fixed policies

/*
-- Simple policy for users to view their own profile
CREATE POLICY "Users can view own profile" ON public.users 
    FOR SELECT USING (auth.uid() = id);

-- Simple policy for users to update their own profile  
CREATE POLICY "Users can update own profile" ON public.users 
    FOR UPDATE USING (auth.uid() = id);

-- Service role bypasses RLS, so admin operations will work
-- through the application code using service role key
*/

-- Re-enable RLS if using the simple policies above
-- ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;