#!/usr/bin/env node

/**
 * Test image upload to storage
 */

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Missing Supabase configuration');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testImageUpload() {
    console.log('🖼️ Testing Image Upload...\n');
    
    try {
        // Create a simple test "image" (actually just fake image data)
        const fakeImageData = Buffer.from('fake-image-data-for-testing');
        const testFileName = `test-image-${Date.now()}.jpg`;
        
        console.log('1️⃣ Testing upload to logos bucket...');
        const { data: uploadData, error: uploadError } = await supabase.storage
            .from('logos')
            .upload(testFileName, fakeImageData, {
                contentType: 'image/jpeg'
            });
            
        if (uploadError) {
            console.log('❌ Image upload failed:', uploadError.message);
            console.log('Error details:', uploadError);
            
            if (uploadError.message.includes('row-level security')) {
                console.log('\n🔐 RLS is blocking the upload!');
                console.log('💡 Fix: Go to Supabase Dashboard → Storage → Policies');
                console.log('   - Delete restrictive policies');
                console.log('   - Or create a policy like:');
                console.log('   CREATE POLICY "Allow uploads" ON storage.objects');
                console.log('   FOR INSERT WITH CHECK (true);');
            }
        } else {
            console.log('✅ Image upload successful!');
            console.log('File path:', uploadData.path);
            
            // Get public URL
            const { data: { publicUrl } } = supabase.storage
                .from('logos')
                .getPublicUrl(testFileName);
                
            console.log('Public URL:', publicUrl);
            
            // Clean up
            await supabase.storage.from('logos').remove([testFileName]);
            console.log('🧹 Test file cleaned up');
        }
        
        console.log('\n📋 Quick Fix Instructions:');
        console.log('If upload failed due to RLS:');
        console.log('1. Go to https://supabase.com/dashboard');
        console.log('2. Select your project');
        console.log('3. Go to Storage → Policies');
        console.log('4. Click "New Policy" and create:');
        console.log('   Policy name: Allow all uploads');
        console.log('   Table: storage.objects');
        console.log('   Policy definition: true');
        console.log('   Allowed operations: INSERT, SELECT, UPDATE, DELETE');

    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

if (require.main === module) {
    testImageUpload();
}

module.exports = testImageUpload;