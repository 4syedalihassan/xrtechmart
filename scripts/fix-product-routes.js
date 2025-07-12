#!/usr/bin/env node

/**
 * Fix product creation and update issues by adding missing columns
 * or adjusting the database schema to match the routes
 */

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Missing Supabase configuration');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function fixProductRoutes() {
    console.log('🔧 Fixing Product Creation Issues...\n');
    
    try {
        // The route expects 'images' and 'model_url' columns in products table
        // Let's add these columns to match the route expectations
        
        console.log('1️⃣ Adding missing columns to products table...');
        
        const alterTableSQL = `
-- Add missing columns to products table to match admin routes
ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS model_url TEXT;

-- Add comment to explain these columns
COMMENT ON COLUMN public.products.images IS 'Array of image objects for backward compatibility';
COMMENT ON COLUMN public.products.model_url IS 'Primary 3D model URL for backward compatibility';
        `;
        
        // We can't execute DDL directly through Supabase client, so we'll create the SQL file
        console.log('📝 SQL commands generated. Please run in Supabase SQL Editor:');
        console.log(alterTableSQL);
        
        // Test product creation with current schema
        console.log('\n2️⃣ Testing product creation...');
        
        const testProduct = {
            name: 'Test Product',
            slug: 'test-product-' + Date.now(),
            description: 'This is a test product to verify creation works',
            short_description: 'Test product',
            sku: 'TEST-' + Date.now(),
            price: 19.99,
            inventory_quantity: 10,
            status: 'active',
            featured: false,
            tags: ['test', 'demo']
        };
        
        const { data: productData, error: productError } = await supabase
            .from('products')
            .insert([testProduct])
            .select()
            .single();
            
        if (productError) {
            console.log('❌ Product creation failed:', productError.message);
            console.log('💡 Missing columns need to be added to products table');
        } else {
            console.log('✅ Product creation successful!');
            console.log(`   Product ID: ${productData.id}`);
            console.log(`   Name: ${productData.name}`);
            
            // Clean up test product
            await supabase.from('products').delete().eq('id', productData.id);
            console.log('🧹 Test product cleaned up');
        }
        
        // Test if we can create categories
        console.log('\n3️⃣ Testing category creation...');
        
        const testCategory = {
            name: 'Test Category',
            slug: 'test-category-' + Date.now(),
            description: 'Test category',
            is_active: true
        };
        
        const { data: categoryData, error: categoryError } = await supabase
            .from('categories')
            .insert([testCategory])
            .select()
            .single();
            
        if (categoryError) {
            console.log('❌ Category creation failed:', categoryError.message);
        } else {
            console.log('✅ Category creation successful!');
            console.log(`   Category ID: ${categoryData.id}`);
            
            // Clean up test category
            await supabase.from('categories').delete().eq('id', categoryData.id);
            console.log('🧹 Test category cleaned up');
        }
        
        console.log('\n🎉 Product routes analysis completed!');
        console.log('\n📋 Required Actions:');
        console.log('1. Run the SQL commands above in Supabase SQL Editor');
        console.log('2. Test product creation in admin panel');
        console.log('3. Check for any JavaScript errors in browser console');

    } catch (error) {
        console.error('❌ Fix failed:', error.message);
    }
}

if (require.main === module) {
    fixProductRoutes();
}

module.exports = fixProductRoutes;