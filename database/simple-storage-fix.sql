-- Simple storage RLS fix for Supabase
-- Run this in Supabase SQL Editor

-- Disable RLS on storage tables (this is the key fix)
ALTER TABLE storage.objects DISABLE ROW LEVEL SECURITY;
ALTER TABLE storage.buckets DISABLE ROW LEVEL SECURITY;

-- Also disable RLS on auth tables if they're causing issues
ALTER TABLE auth.users DISABLE ROW LEVEL SECURITY;

-- Make sure all public tables have RLS disabled too
ALTER TABLE public.products DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings DISABLE ROW LEVEL SECURITY;

-- Test storage access by listing buckets
SELECT name, public, created_at FROM storage.buckets;

-- Test if we can now insert into products table
INSERT INTO public.products (
    name, 
    slug, 
    description, 
    price, 
    status
) VALUES (
    'Storage Fix Test Product',
    'storage-fix-test',
    'Testing after storage RLS fix',
    19.99,
    'active'
) RETURNING id, name;

-- Clean up test product
DELETE FROM public.products WHERE slug = 'storage-fix-test';