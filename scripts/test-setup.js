#!/usr/bin/env node

/**
 * Test the complete setup and functionality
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

async function testSetup() {
    console.log('🧪 Testing XRTech Mart Setup...\n');
    
    try {
        // Test 1: Check database connection
        console.log('1️⃣ Testing database connection...');
        const { data: settings, error: settingsError } = await supabase
            .from('site_settings')
            .select('*')
            .limit(1);
        
        if (settingsError) {
            console.log('❌ Database connection failed:', settingsError.message);
        } else {
            console.log('✅ Database connection successful');
        }

        // Test 2: Check users table structure
        console.log('\n2️⃣ Checking users table structure...');
        const { data: users, error: usersError } = await supabase
            .from('users')
            .select('id, email, role, last_login')
            .limit(1);
        
        if (usersError) {
            console.log('❌ Users table error:', usersError.message);
            if (usersError.message.includes('last_login')) {
                console.log('💡 Fix: Run "ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;"');
            }
        } else {
            console.log('✅ Users table structure is correct');
        }

        // Test 3: Check for admin users
        console.log('\n3️⃣ Checking for admin users...');
        const { data: admins, count: adminCount } = await supabase
            .from('users')
            .select('email, role', { count: 'exact' })
            .in('role', ['admin', 'super_admin']);
        
        console.log(`👑 Found ${adminCount || 0} admin users`);
        if (admins && admins.length > 0) {
            admins.forEach(admin => {
                console.log(`   - ${admin.email} (${admin.role})`);
            });
        } else {
            console.log('💡 No admin users found. Run "npm run auth:create-super-admin"');
        }

        // Test 4: Check for customer users
        console.log('\n4️⃣ Checking for customer users...');
        const { data: customers, count: customerCount } = await supabase
            .from('users')
            .select('email, created_at', { count: 'exact' })
            .eq('role', 'customer')
            .limit(5);
        
        console.log(`👥 Found ${customerCount || 0} customer users`);
        if (customers && customers.length > 0) {
            customers.forEach(customer => {
                console.log(`   - ${customer.email} (${new Date(customer.created_at).toLocaleDateString()})`);
            });
        } else {
            console.log('💡 No customer users found. Test signup at /signup');
        }

        // Test 5: Check storage buckets
        console.log('\n5️⃣ Checking storage buckets...');
        const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
        
        if (bucketsError) {
            console.log('❌ Storage error:', bucketsError.message);
        } else {
            const requiredBuckets = ['logos', 'profile-images', 'product-images', 'product-models', 'documents'];
            requiredBuckets.forEach(bucketName => {
                const exists = buckets.find(b => b.name === bucketName);
                if (exists) {
                    console.log(`✅ Bucket "${bucketName}" exists`);
                } else {
                    console.log(`❌ Bucket "${bucketName}" missing`);
                }
            });
        }

        // Test 6: Test authentication
        console.log('\n6️⃣ Testing authentication...');
        const testEmail = process.env.SUPER_ADMIN_EMAIL || 'superadmin@xrtechmart.com';
        const testPassword = process.env.SUPER_ADMIN_PASSWORD || 'superadmin123';
        
        const { data: authTest, error: authError } = await supabase.auth.signInWithPassword({
            email: testEmail,
            password: testPassword
        });
        
        if (authError) {
            console.log(`❌ Auth test failed: ${authError.message}`);
            console.log('💡 Try running "npm run auth:reset-password"');
        } else {
            console.log('✅ Authentication test successful');
            await supabase.auth.signOut();
        }

        console.log('\n🎉 Setup test completed!');
        console.log('\n📋 Next Steps:');
        console.log('   1. Start server: npm run dev');
        console.log('   2. Visit: http://localhost:3000');
        console.log('   3. Test customer signup: http://localhost:3000/signup');
        console.log('   4. Test admin login: http://localhost:3000/login');

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    testSetup();
}

module.exports = testSetup;