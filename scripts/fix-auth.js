#!/usr/bin/env node

/**
 * Fix authentication issues and test with valid email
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

async function fixAuth() {
    console.log('🔧 Fixing XRTech Mart Authentication Issues...\n');
    
    try {
        // Test 1: Create customer with valid email
        console.log('1️⃣ Testing customer signup with valid email...');
        const testEmail = 'customer@gmail.com';
        const testPassword = 'password123';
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

        // Try signup with admin API (bypasses email confirmation)
        console.log('📧 Creating customer account...');
        const { data: signupData, error: signupError } = await supabase.auth.admin.createUser({
            email: testEmail,
            password: testPassword,
            email_confirm: true, // Auto-confirm email
            user_metadata: {
                full_name: testName
            }
        });

        if (signupError) {
            console.log('❌ Customer creation failed:', signupError.message);
        } else {
            console.log('✅ Customer created successfully!');
            console.log(`   User: ${signupData.user.email}`);
            console.log(`   ID: ${signupData.user.id}`);
            console.log(`   Confirmed: ${signupData.user.email_confirmed_at ? 'Yes' : 'No'}`);

            // Create profile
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

        // Test 2: Test customer login
        console.log('\n2️⃣ Testing customer login...');
        const { data: customerAuth, error: customerError } = await supabase.auth.signInWithPassword({
            email: testEmail,
            password: testPassword
        });

        if (customerError) {
            console.log('❌ Customer login failed:', customerError.message);
        } else {
            console.log('✅ Customer login successful!');
            await supabase.auth.signOut();
        }

        // Test 3: Verify all users
        console.log('\n3️⃣ Checking all users in database...');
        const { data: allUsers, error: usersError } = await supabase
            .from('users')
            .select('email, role, full_name, created_at')
            .order('created_at', { ascending: false });

        if (usersError) {
            console.log('❌ Users fetch failed:', usersError.message);
        } else {
            console.log(`✅ Found ${allUsers.length} users in database:`);
            allUsers.forEach(user => {
                console.log(`   - ${user.email} (${user.role}) - ${user.full_name}`);
            });
        }

        console.log('\n🎉 Authentication fix completed!');
        console.log('\n📋 Test Credentials:');
        console.log('   🔑 Admin Login:');
        console.log('      Email: superadmin@xrtechmart.com');
        console.log('      Password: superadmin123');
        console.log('   👤 Customer Login:');
        console.log('      Email: customer@gmail.com');
        console.log('      Password: password123');
        console.log('\n🚀 Start server: npm run dev');
        console.log('🌐 Login at: http://localhost:3000/login');

    } catch (error) {
        console.error('❌ Fix failed:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    fixAuth();
}

module.exports = fixAuth;