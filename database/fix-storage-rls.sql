-- Fix storage bucket RLS policies
-- Run this in Supabase SQL Editor

-- Check current storage policies
SELECT * FROM storage.policies;

-- Drop all storage policies that might be blocking uploads
DO $$
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN SELECT policyname, tablename FROM storage.policies LOOP
        EXECUTE 'DROP POLICY IF EXISTS "' || pol.policyname || '" ON storage.' || pol.tablename;
        RAISE NOTICE 'Dropped policy: % on storage.%', pol.policyname, pol.tablename;
    END LOOP;
END
$$;

-- Create simple permissive policies for storage buckets
-- Allow authenticated users to manage files

-- Policy for objects table (file uploads)
CREATE POLICY "Allow authenticated uploads" ON storage.objects
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- Policy for buckets table
CREATE POLICY "Allow authenticated bucket access" ON storage.buckets
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- Alternative: Disable RLS on storage completely (simpler but less secure)
-- Uncomment if the above policies don't work

/*
ALTER TABLE storage.objects DISABLE ROW LEVEL SECURITY;
ALTER TABLE storage.buckets DISABLE ROW LEVEL SECURITY;
*/

-- Test storage access
SELECT 
    'Storage buckets:' as info,
    name,
    public,
    created_at
FROM storage.buckets
ORDER BY created_at;

-- Show current policies
SELECT 
    'Current storage policies:' as info,
    policyname,
    tablename,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM storage.policies;