#!/usr/bin/env node

/**
 * Test authentication functionality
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

async function testAuth() {
    console.log('🔐 Testing XRTech Mart Authentication...\n');
    
    try {
        // Test 1: Check admin user existence
        console.log('1️⃣ Testing admin user existence...');
        const { data: adminUsers, error: adminError } = await supabase
            .from('users')
            .select('*')
            .in('role', ['admin', 'super_admin']);
        
        if (adminError) {
            console.log('❌ Admin user check failed:', adminError.message);
        } else {
            console.log(`✅ Found ${adminUsers.length} admin users:`);
            adminUsers.forEach(user => {
                console.log(`   - ${user.email} (${user.role})`);
            });
        }

        // Test 2: Try admin login
        console.log('\n2️⃣ Testing admin login...');
        const adminEmail = process.env.ADMIN_EMAIL || 'superadmin@xrtechmart.com';
        const adminPassword = process.env.ADMIN_PASSWORD || 'superadmin123';
        
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
            email: adminEmail,
            password: adminPassword
        });

        if (authError) {
            console.log('❌ Admin login failed:', authError.message);
            console.log('💡 Try resetting the admin password');
        } else {
            console.log('✅ Admin login successful!');
            console.log(`   User: ${authData.user.email}`);
            console.log(`   ID: ${authData.user.id}`);
            
            // Sign out immediately
            await supabase.auth.signOut();
        }

        // Test 3: Create test customer
        console.log('\n3️⃣ Testing customer signup...');
        const testEmail = 'test-customer@example.com';
        const testPassword = 'test123456';
        const testName = 'Test Customer';

        // First, clean up if user exists
        const { data: existingUsers } = await supabase
            .from('users')
            .select('id')
            .eq('email', testEmail);

        if (existingUsers && existingUsers.length > 0) {
            console.log('🧹 Cleaning up existing test user...');
            await supabase.auth.admin.deleteUser(existingUsers[0].id);
            await supabase.from('users').delete().eq('email', testEmail);
        }

        // Now try signup
        const { data: signupData, error: signupError } = await supabase.auth.signUp({
            email: testEmail,
            password: testPassword,
            options: {
                data: {
                    full_name: testName
                }
            }
        });

        if (signupError) {
            console.log('❌ Customer signup failed:', signupError.message);
            
            // Check if it's just email confirmation required
            if (signupError.message.includes('email_confirm')) {
                console.log('💡 Email confirmation may be required in Supabase settings');
            }
        } else {
            console.log('✅ Customer signup successful!');
            console.log(`   User: ${signupData.user.email}`);
            console.log(`   Confirmed: ${signupData.user.email_confirmed_at ? 'Yes' : 'No'}`);

            // Create profile
            if (signupData.user.id) {
                const { data: profileData, error: profileError } = await supabase
                    .from('users')
                    .insert([{
                        id: signupData.user.id,
                        full_name: testName,
                        email: testEmail,
                        role: 'customer'
                    }])
                    .select()
                    .single();

                if (profileError) {
                    console.log('❌ Profile creation failed:', profileError.message);
                } else {
                    console.log('✅ Customer profile created successfully!');
                }
            }
        }

        // Test 4: Check Supabase Auth settings
        console.log('\n4️⃣ Checking Supabase Auth settings...');
        
        // Try to get auth config (this might not work with service role)
        console.log('💡 Please verify in Supabase Dashboard > Authentication > Settings:');
        console.log('   - Enable signup: Should be ON');
        console.log('   - Enable email confirmations: Should be OFF for testing');
        console.log('   - Site URL: Should be http://localhost:3000');

        console.log('\n🎉 Authentication test completed!');
        console.log('\n📋 Summary:');
        console.log('   - Admin users found and tested');
        console.log('   - Customer signup process tested');
        console.log('   - Database profile creation tested');
        console.log('\n🚀 Try logging in now at: http://localhost:3000/login');
        console.log(`   Admin: ${adminEmail}`);
        console.log(`   Customer: ${testEmail} (if signup worked)`);

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    testAuth();
}

module.exports = testAuth;