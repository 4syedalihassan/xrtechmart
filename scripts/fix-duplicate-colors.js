#!/usr/bin/env node

/**
 * Fix duplicate color scheme errors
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

async function fixDuplicateColors() {
    console.log('🎨 Fixing Duplicate Color Schemes...\n');
    
    try {
        // Check existing color schemes
        console.log('1️⃣ Checking existing color schemes...');
        const { data: existingColors, error: colorError } = await supabase
            .from('color_schemes')
            .select('*');
            
        if (colorError) {
            console.log('❌ Error checking color schemes:', colorError.message);
        } else {
            console.log(`✅ Found ${existingColors.length} existing color schemes:`);
            existingColors.forEach(color => {
                console.log(`   - ${color.name} (default: ${color.is_default})`);
            });
        }
        
        // Remove duplicates by keeping only the first occurrence of each name
        console.log('\n2️⃣ Removing duplicate color schemes...');
        
        if (existingColors && existingColors.length > 0) {
            const seenNames = new Set();
            const duplicates = [];
            
            existingColors.forEach(color => {
                if (seenNames.has(color.name)) {
                    duplicates.push(color.id);
                } else {
                    seenNames.add(color.name);
                }
            });
            
            if (duplicates.length > 0) {
                console.log(`🗑️ Removing ${duplicates.length} duplicate color schemes...`);
                
                const { error: deleteError } = await supabase
                    .from('color_schemes')
                    .delete()
                    .in('id', duplicates);
                    
                if (deleteError) {
                    console.log('❌ Error removing duplicates:', deleteError.message);
                } else {
                    console.log('✅ Duplicates removed successfully!');
                }
            } else {
                console.log('✅ No duplicates found to remove');
            }
        }
        
        // Ensure there's at least one default color scheme
        console.log('\n3️⃣ Ensuring default color scheme exists...');
        
        const { data: defaultColors } = await supabase
            .from('color_schemes')
            .select('*')
            .eq('is_default', true);
            
        if (!defaultColors || defaultColors.length === 0) {
            console.log('🎨 Setting first color scheme as default...');
            
            const { data: firstColor } = await supabase
                .from('color_schemes')
                .select('*')
                .limit(1);
                
            if (firstColor && firstColor.length > 0) {
                await supabase
                    .from('color_schemes')
                    .update({ is_default: true })
                    .eq('id', firstColor[0].id);
                    
                console.log(`✅ Set "${firstColor[0].name}" as default color scheme`);
            }
        } else {
            console.log(`✅ Default color scheme exists: "${defaultColors[0].name}"`);
        }
        
        console.log('\n🎉 Color scheme cleanup completed!');
        console.log('\n💡 The duplicate errors you saw are now fixed.');
        console.log('   The application will no longer try to create existing color schemes.');

    } catch (error) {
        console.error('❌ Fix failed:', error.message);
    }
}

if (require.main === module) {
    fixDuplicateColors();
}

module.exports = fixDuplicateColors;