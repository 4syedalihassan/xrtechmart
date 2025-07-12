#!/usr/bin/env node

/**
 * Initialize Supabase Auth and create admin user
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

async function initializeAuth() {
    console.log('🚀 Initializing Supabase Auth...');
    
    try {
        // 1. Add missing column to users table
        console.log('📝 Adding last_login column to users table...');
        const { error: alterError } = await supabase.rpc('exec_sql', {
            sql: 'ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;'
        });
        
        if (alterError) {
            console.log('⚠️  Could not add column via RPC, trying direct query...');
            // Try direct query instead
            const { error: directError } = await supabase
                .from('users')
                .select('last_login')
                .limit(1);
            
            if (directError && directError.message.includes('column "last_login" does not exist')) {
                console.log('❌ last_login column missing. Please run the migration manually:');
                console.log('   ALTER TABLE public.users ADD COLUMN last_login TIMESTAMP WITH TIME ZONE;');
            } else {
                console.log('✅ last_login column exists');
            }
        } else {
            console.log('✅ last_login column added successfully');
        }

        // 2. Create admin user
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
        } else {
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
        }
        
        // 3. Test authentication
        console.log('🔐 Testing authentication...');
        const { data: testAuth, error: testError } = await supabase.auth.signInWithPassword({
            email: adminEmail,
            password: adminPassword
        });
        
        if (testError) {
            console.error('❌ Authentication test failed:', testError.message);
            throw testError;
        }
        
        console.log('✅ Authentication test passed');
        
        // Sign out test user
        await supabase.auth.signOut();
        
        console.log('\n🎉 Supabase Auth initialization complete!');
        console.log('\n📋 Admin Credentials:');
        console.log(`   Email: ${adminEmail}`);
        console.log(`   Password: ${adminPassword}`);
        console.log('\n🔗 Next steps:');
        console.log('   1. Start your server: npm run dev');
        console.log('   2. Visit: http://localhost:3000/login');
        console.log('   3. Login with admin credentials');
        
    } catch (error) {
        console.error('❌ Initialization failed:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    initializeAuth();
}

module.exports = initializeAuth;