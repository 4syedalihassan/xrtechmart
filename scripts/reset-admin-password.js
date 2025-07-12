#!/usr/bin/env node

/**
 * Reset admin password in Supabase Auth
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

async function resetAdminPassword() {
    console.log('🔐 Resetting admin password...');
    
    try {
        const adminEmail = process.env.SUPER_ADMIN_EMAIL || 'superadmin@xrtechmart.com';
        const newPassword = process.env.NEW_ADMIN_PASSWORD || 'newadmin123';
        
        console.log(`👤 Resetting password for: ${adminEmail}...`);
        
        // Check if admin exists
        const { data: existingUser } = await supabase
            .from('users')
            .select('id, email, role')
            .eq('email', adminEmail)
            .single();
        
        if (!existingUser) {
            console.log('❌ Admin user not found in database');
            console.log('Creating new super admin instead...');
            
            // Create new super admin
            const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
                email: adminEmail,
                password: newPassword,
                email_confirm: true,
                user_metadata: {
                    full_name: 'Super Admin'
                }
            });
            
            if (authError) {
                console.error('❌ Failed to create new admin:', authError.message);
                throw authError;
            }
            
            // Create profile
            const { error: profileError } = await supabase
                .from('users')
                .insert([{
                    id: authUser.user.id,
                    email: adminEmail,
                    full_name: 'Super Admin',
                    role: 'super_admin',
                    created_at: new Date().toISOString()
                }]);
            
            if (profileError) {
                console.error('❌ Failed to create profile:', profileError.message);
                await supabase.auth.admin.deleteUser(authUser.user.id);
                throw profileError;
            }
            
            console.log('✅ New super admin created');
        } else {
            // Reset existing user password
            const { error } = await supabase.auth.admin.updateUserById(existingUser.id, {
                password: newPassword
            });
            
            if (error) {
                console.error('❌ Failed to reset password:', error.message);
                throw error;
            }
            
            console.log('✅ Password reset successfully');
        }
        
        // Test login
        console.log('🔐 Testing new credentials...');
        const { data: testAuth, error: testError } = await supabase.auth.signInWithPassword({
            email: adminEmail,
            password: newPassword
        });
        
        if (testError) {
            console.error('❌ Login test failed:', testError.message);
            throw testError;
        }
        
        console.log('✅ Login test passed');
        await supabase.auth.signOut();
        
        console.log('\n🎉 Admin password reset successful!');
        console.log('\n👑 Updated Admin Credentials:');
        console.log(`   Email: ${adminEmail}`);
        console.log(`   Password: ${newPassword}`);
        console.log('\n🔗 Next steps:');
        console.log('   1. Start your server: npm run dev');
        console.log('   2. Visit: http://localhost:3000/login');
        console.log('   3. Login with updated credentials');
        
    } catch (error) {
        console.error('❌ Password reset failed:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    resetAdminPassword();
}

module.exports = resetAdminPassword;