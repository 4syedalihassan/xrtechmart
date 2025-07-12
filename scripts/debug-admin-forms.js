#!/usr/bin/env node

/**
 * Debug admin form submissions and product creation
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

async function debugAdminForms() {
    console.log('🐛 Debugging Admin Form Issues...\n');
    
    try {
        // Test 1: Check if products table has the expected columns
        console.log('1️⃣ Checking products table structure...');
        
        // Try to insert a product with all the fields the admin route uses
        const testProductData = {
            name: 'Debug Test Product',
            slug: 'debug-test-product',
            description: 'Testing product creation',
            short_description: 'Debug test',
            sku: 'DEBUG-001',
            price: 29.99,
            compare_price: 39.99,
            inventory_quantity: 5,
            status: 'active',
            featured: true,
            tags: ['debug', 'test'],
            nutrition_facts: { calories: 100 },
            images: [],
            model_url: null
        };
        
        const { data: productResult, error: productError } = await supabase
            .from('products')
            .insert([testProductData])
            .select()
            .single();
            
        if (productError) {
            console.log('❌ Products table missing columns:', productError.message);
            
            // Check what columns exist
            const { data: tableInfo, error: tableError } = await supabase
                .from('information_schema.columns')
                .select('column_name, data_type')
                .eq('table_schema', 'public')
                .eq('table_name', 'products');
                
            if (!tableError && tableInfo) {
                console.log('📋 Current products table columns:');
                tableInfo.forEach(col => {
                    console.log(`   - ${col.column_name}: ${col.data_type}`);
                });
            }
        } else {
            console.log('✅ Product creation with all fields successful!');
            console.log(`   Product ID: ${productResult.id}`);
            
            // Clean up
            await supabase.from('products').delete().eq('id', productResult.id);
            console.log('🧹 Test product cleaned up');
        }
        
        // Test 2: Check categories table
        console.log('\n2️⃣ Testing category creation...');
        
        const testCategoryData = {
            name: 'Debug Category',
            slug: 'debug-category',
            description: 'Debug test category',
            is_active: true,
            sort_order: 1
        };
        
        const { data: categoryResult, error: categoryError } = await supabase
            .from('categories')
            .insert([testCategoryData])
            .select()
            .single();
            
        if (categoryError) {
            console.log('❌ Category creation failed:', categoryError.message);
        } else {
            console.log('✅ Category creation successful!');
            await supabase.from('categories').delete().eq('id', categoryResult.id);
            console.log('🧹 Test category cleaned up');
        }
        
        // Test 3: Check if admin middleware is working
        console.log('\n3️⃣ Checking admin access...');
        
        // Get current admin users
        const { data: adminUsers, error: adminError } = await supabase
            .from('users')
            .select('id, email, role')
            .in('role', ['admin', 'super_admin']);
            
        if (adminError) {
            console.log('❌ Admin users check failed:', adminError.message);
        } else {
            console.log(`✅ Found ${adminUsers.length} admin users:`);
            adminUsers.forEach(user => {
                console.log(`   - ${user.email} (${user.role})`);
            });
        }
        
        // Test 4: Check storage buckets
        console.log('\n4️⃣ Checking storage buckets...');
        
        const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
        
        if (bucketError) {
            console.log('❌ Storage buckets check failed:', bucketError.message);
        } else {
            console.log('✅ Storage buckets available:');
            buckets.forEach(bucket => {
                console.log(`   - ${bucket.name}`);
            });
        }
        
        console.log('\n🎉 Debug analysis completed!');
        console.log('\n🔍 Common Issues to Check:');
        console.log('1. Browser console for JavaScript errors');
        console.log('2. Network tab for failed AJAX requests');
        console.log('3. Flash messages not appearing');
        console.log('4. Form validation preventing submission');
        console.log('5. Missing CSRF tokens');
        console.log('6. File upload size limits');
        console.log('\n💡 Try:');
        console.log('- Open browser dev tools');
        console.log('- Go to admin panel: http://localhost:3000/admin');
        console.log('- Try creating a simple product with just name and price');
        console.log('- Check console for errors');

    } catch (error) {
        console.error('❌ Debug failed:', error.message);
    }
}

if (require.main === module) {
    debugAdminForms();
}

module.exports = debugAdminForms;