#!/usr/bin/env node

/**
 * Create Super Admin user in Supabase Auth
 * This script should be run only once during initial setup
 */

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Missing Supabase configuration');
    console.error('Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env file');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function createSuperAdmin() {
    console.log('🚀 Creating Super Admin user...');
    
    try {
        const superAdminEmail = process.env.SUPER_ADMIN_EMAIL || 'superadmin@xrtechmart.com';
        const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD || 'superadmin123';
        
        console.log(`👤 Creating Super Admin: ${superAdminEmail}...`);
        
        // Check if super admin already exists
        const { data: existingUser } = await supabase
            .from('users')
            .select('id, email, role')
            .eq('email', superAdminEmail)
            .single();
        
        if (existingUser) {
            if (existingUser.role === 'super_admin') {
                console.log('✅ Super Admin already exists');
                return;
            } else {
                console.log('⚠️  User exists but is not super admin. Updating role...');
                
                // Update existing user to super admin
                const { error: updateError } = await supabase
                    .from('users')
                    .update({ role: 'super_admin' })
                    .eq('id', existingUser.id);
                
                if (updateError) {
                    console.error('❌ Failed to update user role:', updateError.message);
                    throw updateError;
                }
                
                console.log('✅ User role updated to super_admin');
                return;
            }
        }
        
        // Create auth user
        const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
            email: superAdminEmail,
            password: superAdminPassword,
            email_confirm: true,
            user_metadata: {
                full_name: 'Super Admin'
            }
        });
        
        if (authError) {
            console.error('❌ Failed to create auth user:', authError.message);
            throw authError;
        }
        
        console.log('✅ Auth user created');
        
        // Create profile
        const { data: profile, error: profileError } = await supabase
            .from('users')
            .insert([{
                id: authUser.user.id,
                email: superAdminEmail,
                full_name: 'Super Admin',
                role: 'super_admin',
                created_at: new Date().toISOString()
            }])
            .select()
            .single();
        
        if (profileError) {
            console.error('❌ Failed to create user profile:', profileError.message);
            // Clean up auth user
            await supabase.auth.admin.deleteUser(authUser.user.id);
            throw profileError;
        }
        
        console.log('✅ Super Admin profile created');
        
        // Test authentication
        console.log('🔐 Testing authentication...');
        const { data: testAuth, error: testError } = await supabase.auth.signInWithPassword({
            email: superAdminEmail,
            password: superAdminPassword
        });
        
        if (testError) {
            console.error('❌ Authentication test failed:', testError.message);
            throw testError;
        }
        
        console.log('✅ Authentication test passed');
        
        // Sign out test user
        await supabase.auth.signOut();
        
        console.log('\n🎉 Super Admin created successfully!');
        console.log('\n👑 Super Admin Credentials:');
        console.log(`   Email: ${superAdminEmail}`);
        console.log(`   Password: ${superAdminPassword}`);
        console.log('\n⚠️  IMPORTANT SECURITY NOTES:');
        console.log('   1. Change the password immediately after first login');
        console.log('   2. Store these credentials securely');
        console.log('   3. Only the Super Admin can create other admins');
        console.log('   4. Regular users sign up as customers only');
        console.log('\n🔗 Next steps:');
        console.log('   1. Start your server: npm run dev');
        console.log('   2. Visit: http://localhost:3000/login');
        console.log('   3. Login with Super Admin credentials');
        console.log('   4. Create additional admins via Admin Panel');
        
    } catch (error) {
        console.error('❌ Failed to create Super Admin:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    createSuperAdmin();
}

module.exports = createSuperAdmin;