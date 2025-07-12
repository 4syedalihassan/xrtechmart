#!/usr/bin/env node

/**
 * Add debug logging to track form submissions
 */

require('dotenv').config();

console.log('🔍 Server Debugging Tips:');
console.log('\n1. Check if server is receiving the requests:');
console.log('   - Look for POST /admin/products in server logs');
console.log('   - Check if middleware is blocking requests');
console.log('\n2. Common issues to check:');
console.log('   ❌ Session middleware not working');
console.log('   ❌ CSRF protection blocking requests');
console.log('   ❌ File upload middleware failing');
console.log('   ❌ Admin authentication middleware failing');
console.log('   ❌ Form validation errors');
console.log('\n3. Browser debugging:');
console.log('   - Open browser dev tools (F12)');
console.log('   - Go to Network tab');
console.log('   - Submit the form');
console.log('   - Check if request is sent and response received');
console.log('\n4. Manual test URLs:');
console.log('   - Admin login: http://localhost:3000/login');
console.log('   - Admin dashboard: http://localhost:3000/admin');
console.log('   - Add product: http://localhost:3000/admin/products/new');
console.log('\n5. Test with simple form:');

const simpleFormHTML = `
<!DOCTYPE html>
<html>
<head><title>Simple Product Test</title></head>
<body>
<h1>Simple Product Creation Test</h1>
<form action="/admin/products" method="POST">
    <p>Name: <input type="text" name="name" value="Simple Test Product" required></p>
    <p>Price: <input type="number" name="price" value="19.99" step="0.01" required></p>
    <p>Status: 
        <select name="status">
            <option value="active">Active</option>
            <option value="draft">Draft</option>
        </select>
    </p>
    <p><button type="submit">Create Product</button></p>
</form>
</body>
</html>
`;

require('fs').writeFileSync('/tmp/simple-product-test.html', simpleFormHTML);
console.log('\n✅ Created simple test form at: /tmp/simple-product-test.html');
console.log('   Open this file in browser and test product creation');

console.log('\n📝 Check these server files for issues:');
console.log('   - /home/hassan/xrtech/server.js (around line 2000+)');
console.log('   - /home/hassan/xrtech/routes/adminRoutes.js (line 207+)');
console.log('   - Check for any middleware that might be blocking requests');

console.log('\n🐛 Add this debug code to server.js before the admin routes:');
console.log(`
// Add this debug middleware before admin routes
app.use('/admin/*', (req, res, next) => {
    console.log('🔍 Admin route accessed:', req.method, req.path);
    console.log('🔍 User session:', req.session.user ? 'Logged in' : 'Not logged in');
    console.log('🔍 Body data:', Object.keys(req.body));
    next();
});
`);

console.log('\n🔧 Quick server restart:');
console.log('   1. Stop current server (Ctrl+C)');
console.log('   2. Add debug code above');
console.log('   3. Restart: node server.js');
console.log('   4. Try creating product again');
console.log('   5. Watch console for debug messages');

console.log('\n🎯 If you see the form submission in logs but no database entry:');
console.log('   - The issue is in the database insert logic');
console.log('   - Check for missing required fields');
console.log('   - Check for database permission issues');
console.log('   - Check for validation errors that are being silently caught');

console.log('\n💡 Most likely causes:');
console.log('   1. Form not submitting (JavaScript error)');
console.log('   2. Session authentication failing');
console.log('   3. Missing database columns (already fixed)');
console.log('   4. File upload middleware failing on empty files');
console.log('   5. Async/await error handling swallowing errors');

module.exports = {};