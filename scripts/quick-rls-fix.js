#!/usr/bin/env node

/**
 * Quick fix for RLS issues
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

async function quickRLSFix() {
    console.log('🔧 Quick RLS Fix for Admin Operations...\n');
    
    try {
        // Test current product creation
        console.log('1️⃣ Testing product creation with current RLS...');
        
        const testProduct = {
            name: 'RLS Test Product',
            slug: 'rls-test-product',
            description: 'Testing RLS fix',
            price: 15.99,
            status: 'active'
        };
        
        const { data: productTest, error: productError } = await supabase
            .from('products')
            .insert([testProduct])
            .select()
            .single();
            
        if (productError) {
            console.log('❌ Product creation failed with RLS:', productError.message);
            console.log('🔧 RLS needs to be disabled for admin operations');
        } else {
            console.log('✅ Product creation works!');
            console.log(`   Product ID: ${productTest.id}`);
            
            // Clean up
            await supabase.from('products').delete().eq('id', productTest.id);
        }
        
        // Test category creation
        console.log('\n2️⃣ Testing category creation...');
        
        const testCategory = {
            name: 'RLS Test Category',
            slug: 'rls-test-category',
            is_active: true
        };
        
        const { data: categoryTest, error: categoryError } = await supabase
            .from('categories')
            .insert([testCategory])
            .select()
            .single();
            
        if (categoryError) {
            console.log('❌ Category creation failed with RLS:', categoryError.message);
        } else {
            console.log('✅ Category creation works!');
            await supabase.from('categories').delete().eq('id', categoryTest.id);
        }
        
        console.log('\n🎯 SOLUTION:');
        console.log('Go to Supabase Dashboard → SQL Editor and run:');
        console.log('\n-- Disable RLS on main tables');
        console.log('ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;');
        console.log('ALTER TABLE public.categories DISABLE ROW LEVEL SECURITY;');
        console.log('ALTER TABLE public.products DISABLE ROW LEVEL SECURITY;');
        console.log('ALTER TABLE public.product_images DISABLE ROW LEVEL SECURITY;');
        console.log('ALTER TABLE public.notifications DISABLE ROW LEVEL SECURITY;');
        console.log('ALTER TABLE public.site_settings DISABLE ROW LEVEL SECURITY;');
        
        console.log('\n💡 Alternative: Use the complete SQL file:');
        console.log('   /home/hassan/xrtech/database/disable-all-rls.sql');
        
        console.log('\n🔐 Security Note:');
        console.log('   Disabling RLS removes database-level access control.');
        console.log('   Make sure your application code handles permissions properly.');
        console.log('   For production, implement proper RLS policies without recursion.');

    } catch (error) {
        console.error('❌ Fix failed:', error.message);
    }
}

if (require.main === module) {
    quickRLSFix();
}

module.exports = quickRLSFix;