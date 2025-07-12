#!/usr/bin/env node

/**
 * Test form submission to admin routes directly
 */

const http = require('http');
const FormData = require('form-data');

async function testFormSubmission() {
    console.log('🧪 Testing Admin Form Submission...\n');
    
    try {
        // Test 1: Simple product creation via HTTP POST
        console.log('1️⃣ Testing direct HTTP POST to /admin/products...');
        
        const form = new FormData();
        form.append('name', 'Test Product Direct');
        form.append('slug', 'test-product-direct');
        form.append('description', 'Testing direct form submission');
        form.append('price', '19.99');
        form.append('inventory_quantity', '10');
        form.append('status', 'active');
        
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/admin/products',
            method: 'POST',
            headers: {
                ...form.getHeaders(),
                'Cookie': 'connect.sid=test' // You'll need actual session cookie
            }
        };

        const req = http.request(options, (res) => {
            console.log(`Status Code: ${res.statusCode}`);
            console.log(`Headers:`, res.headers);
            
            let data = '';
            res.on('data', (chunk) => {
                data += chunk;
            });
            
            res.on('end', () => {
                if (res.statusCode === 302) {
                    console.log('✅ Form submitted successfully (redirect)');
                    console.log('Redirect to:', res.headers.location);
                } else if (res.statusCode === 200) {
                    console.log('✅ Form processed successfully');
                } else {
                    console.log('❌ Form submission failed');
                    console.log('Response body:', data.substring(0, 500));
                }
            });
        });

        req.on('error', (error) => {
            console.log('❌ Request failed:', error.message);
        });

        form.pipe(req);

    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

// Also test with curl command
function generateCurlCommand() {
    console.log('\n🔧 Test with curl command:');
    console.log(`
curl -X POST http://localhost:3000/admin/products \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -d "name=Test Product&slug=test-product&description=Test&price=19.99&inventory_quantity=10&status=active" \\
  -v
    `);
}

if (require.main === module) {
    testFormSubmission();
    generateCurlCommand();
}

module.exports = testFormSubmission;