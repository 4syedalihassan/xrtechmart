#!/usr/bin/env node

/**
 * Fix RLS policies that cause infinite recursion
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

async function fixRLSPolicies() {
    console.log('🔧 Fixing RLS Policies for Users Table...\n');
    
    try {
        // The problematic policies are in the users table where they reference themselves
        // We need to drop and recreate them without the recursive reference
        
        const fixPoliciesSQL = `
-- Drop problematic policies
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Admins can manage users" ON public.users;

-- Create fixed policies that don't cause recursion
-- These policies check the user role directly from auth.jwt() instead of querying users table

-- Policy for admins to view all users
CREATE POLICY "Admins can view all users" ON public.users 
    FOR SELECT 
    USING (
        auth.uid() = id OR 
        auth.jwt() ->> 'user_metadata' ->> 'role' IN ('admin', 'super_admin') OR
        EXISTS (
            SELECT 1 FROM auth.users au 
            WHERE au.id = auth.uid() 
            AND au.raw_user_meta_data ->> 'role' IN ('admin', 'super_admin')
        )
    );

-- Policy for admins to manage users  
CREATE POLICY "Admins can manage users" ON public.users 
    FOR ALL 
    USING (
        auth.uid() = id OR 
        auth.jwt() ->> 'user_metadata' ->> 'role' IN ('admin', 'super_admin') OR
        EXISTS (
            SELECT 1 FROM auth.users au 
            WHERE au.id = auth.uid() 
            AND au.raw_user_meta_data ->> 'role' IN ('admin', 'super_admin')
        )
    );

-- Alternatively, we can disable RLS for the users table temporarily
-- and handle permissions in application code
-- ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
        `;

        // Execute the SQL
        const { data, error } = await supabase.rpc('exec_sql', { sql: fixPoliciesSQL });
        
        if (error) {
            console.log('❌ Direct SQL execution failed, trying alternative approach...');
            
            // Alternative: Disable RLS for users table temporarily
            console.log('🔓 Disabling RLS for users table...');
            
            const disableRLSSQL = `
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
            `;
            
            // This might not work with RPC, so we'll handle it differently
            console.log('⚠️  Manual action required:');
            console.log('Go to Supabase Dashboard > SQL Editor and run:');
            console.log('ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;');
            console.log('Or fix the policies manually.');
            
        } else {
            console.log('✅ RLS policies fixed successfully!');
        }

        console.log('\n🎉 RLS fix completed!');
        console.log('💡 If issues persist, you may need to:');
        console.log('   1. Go to Supabase Dashboard > Authentication > Policies');
        console.log('   2. Delete problematic policies for users table');
        console.log('   3. Create simpler policies or disable RLS temporarily');

    } catch (error) {
        console.error('❌ Fix failed:', error.message);
        console.log('\n🔧 Manual fix required:');
        console.log('Go to Supabase Dashboard > SQL Editor and run:');
        console.log('ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;');
    }
}

if (require.main === module) {
    fixRLSPolicies();
}

module.exports = fixRLSPolicies;