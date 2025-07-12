-- Add missing columns to products table for admin routes compatibility
-- Run this in Supabase SQL Editor

-- Add images column as JSONB array
ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;

-- Add model_url column for 3D models
ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS model_url TEXT;

-- Add comments to explain these columns
COMMENT ON COLUMN public.products.images IS 'Array of image objects for backward compatibility with admin routes';
COMMENT ON COLUMN public.products.model_url IS 'Primary 3D model URL for backward compatibility with admin routes';

-- Update existing products to have empty images array if null
UPDATE public.products 
SET images = '[]'::jsonb 
WHERE images IS NULL;

-- Verify the changes
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_schema = 'public' 
AND table_name = 'products' 
AND column_name IN ('images', 'model_url');

-- Test insert to verify it works
INSERT INTO public.products (
    name, 
    slug, 
    description, 
    price, 
    status,
    images,
    model_url
) VALUES (
    'Test Product After Fix',
    'test-product-after-fix',
    'Testing product creation after adding missing columns',
    25.99,
    'active',
    '[]'::jsonb,
    null
) RETURNING id, name, images, model_url;

-- Clean up test product (uncomment to clean up)
-- DELETE FROM public.products WHERE slug = 'test-product-after-fix';