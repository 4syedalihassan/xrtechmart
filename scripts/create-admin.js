#!/usr/bin/env node

/**
 * Create admin user in Supabase Auth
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

async function createAdmin() {
    console.log('🚀 Creating admin user...');
    
    try {
        const adminEmail = process.env.ADMIN_EMAIL || 'admin@xrtechmart.com';
        const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
        
        console.log(`👤 Creating admin user: ${adminEmail}...`);
        
        // Check if admin user already exists
        const { data: existingUser } = await supabase
            .from('users')
            .select('id, email')
            .eq('email', adminEmail)
            .single();
        
        if (existingUser) {
            console.log('✅ Admin user already exists');
            return;
        }
        
        // Create auth user
        const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
            email: adminEmail,
            password: adminPassword,
            email_confirm: true,
            user_metadata: {
                full_name: 'Admin User'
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
                email: adminEmail,
                full_name: 'Admin User',
                role: 'admin',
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
        
        console.log('✅ Admin profile created');
        
        console.log('\n🎉 Admin user created successfully!');
        console.log('\n📋 Admin Credentials:');
        console.log(`   Email: ${adminEmail}`);
        console.log(`   Password: ${adminPassword}`);
        console.log('\n🔗 Next steps:');
        console.log('   1. Start your server: npm run dev');
        console.log('   2. Visit: http://localhost:3000/login');
        console.log('   3. Login with admin credentials');
        
    } catch (error) {
        console.error('❌ Failed to create admin user:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    createAdmin();
}

module.exports = createAdmin;