#!/usr/bin/env node

/**
 * Test storage access and upload functionality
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

async function testStorageAccess() {
    console.log('🗄️ Testing Storage Access...\n');
    
    try {
        // Test 1: List buckets
        console.log('1️⃣ Testing bucket access...');
        const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
        
        if (bucketError) {
            console.log('❌ Bucket access failed:', bucketError.message);
        } else {
            console.log('✅ Bucket access successful!');
            console.log('Available buckets:');
            buckets.forEach(bucket => {
                console.log(`   - ${bucket.name} (public: ${bucket.public})`);
            });
        }
        
        // Test 2: Try to upload a test file
        console.log('\n2️⃣ Testing file upload...');
        const testContent = 'This is a test file for storage access verification';
        const testFileName = `test-${Date.now()}.txt`;
        
        const { data: uploadData, error: uploadError } = await supabase.storage
            .from('logos') // Try uploading to logos bucket
            .upload(testFileName, testContent, {
                contentType: 'text/plain'
            });
            
        if (uploadError) {
            console.log('❌ File upload failed:', uploadError.message);
            console.log('Error details:', uploadError);
            
            // Try different bucket
            console.log('\n🔄 Trying different bucket...');
            const { data: uploadData2, error: uploadError2 } = await supabase.storage
                .from('documents')
                .upload(testFileName, testContent, {
                    contentType: 'text/plain'
                });
                
            if (uploadError2) {
                console.log('❌ Upload to documents bucket also failed:', uploadError2.message);
            } else {
                console.log('✅ Upload to documents bucket successful!');
                console.log('File path:', uploadData2.path);
                
                // Clean up
                await supabase.storage.from('documents').remove([testFileName]);
                console.log('🧹 Test file cleaned up');
            }
        } else {
            console.log('✅ File upload successful!');
            console.log('File path:', uploadData.path);
            
            // Clean up
            await supabase.storage.from('logos').remove([testFileName]);
            console.log('🧹 Test file cleaned up');
        }
        
        // Test 3: Check bucket policies through API
        console.log('\n3️⃣ Checking bucket configuration...');
        
        // Try to get bucket details
        const { data: bucketDetails, error: detailsError } = await supabase.storage
            .from('logos')
            .list('', { limit: 1 });
            
        if (detailsError) {
            console.log('❌ Bucket details failed:', detailsError.message);
            console.log('This suggests RLS is blocking access');
        } else {
            console.log('✅ Bucket listing successful!');
        }
        
        console.log('\n🎯 Results Summary:');
        if (uploadError) {
            console.log('❌ Storage uploads are blocked by RLS policies');
            console.log('💡 Solutions:');
            console.log('   1. Go to Supabase Dashboard → Storage → Policies');
            console.log('   2. Delete restrictive policies or create permissive ones');
            console.log('   3. Make sure buckets are public or have proper auth policies');
            console.log('\n🔧 Alternative: Check if uploads are happening from frontend');
            console.log('   - Frontend uploads use anon key, which has RLS restrictions');
            console.log('   - Backend uploads should use service role (bypasses RLS)');
        } else {
            console.log('✅ Storage access works with service role key!');
            console.log('💡 The upload errors might be coming from frontend/client-side uploads');
        }

    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

if (require.main === module) {
    testStorageAccess();
}

module.exports = testStorageAccess;