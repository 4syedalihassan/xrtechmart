// routes/adminRoutes.js
// Complete admin route handlers for the e-commerce system with PKR support

const express = require('express');
const multer = require('multer');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Multer configuration for file uploads
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
        files: 5
    },
    fileFilter: (req, file, cb) => {
        if (file.fieldname === 'images' || file.fieldname === 'logo') {
            // Image files
            if (file.mimetype.startsWith('image/')) {
                cb(null, true);
            } else {
                cb(new Error('Only image files are allowed for images'), false);
            }
        } else if (file.fieldname === 'model') {
            // 3D model files
            if (file.mimetype === 'model/gltf-binary' || file.mimetype === 'application/octet-stream') {
                cb(null, true);
            } else {
                cb(new Error('Only GLB files are allowed for 3D models'), false);
            }
        } else {
            cb(new Error('Invalid file field'), false);
        }
    }
});

// Middleware to check admin access
const requireAdmin = (req, res, next) => {
    if (!req.session.user || !['admin', 'super_admin'].includes(req.session.user.role)) {
        const error = new Error('Admin access required');
        error.status = 403;
        return next(error);
    }
    next();
};

// Apply admin middleware to all routes
router.use(requireAdmin);

// ============================================================================
// DASHBOARD ROUTES
// ============================================================================

// Admin Dashboard
router.get('/', asyncHandler(async (req, res) => {
    try {
        // Get dashboard statistics
        const [productsResult, ordersResult, usersResult, revenueResult] = await Promise.all([
            supabase.from('products').select('*', { count: 'exact' }),
            supabase.from('orders').select('*', { count: 'exact' }),
            supabase.from('users').select('*', { count: 'exact' }),
            supabase.from('orders').select('total_amount').eq('status', 'delivered')
        ]);

        // Calculate total revenue
        const totalRevenue = revenueResult.data?.reduce((sum, order) =>
            sum + parseFloat(order.total_amount || 0), 0) || 0;

        // Get recent orders
        const { data: recentOrders } = await supabase
            .from('orders')
            .select(`
                *,
                users(full_name, email)
            `)
            .order('created_at', { ascending: false })
            .limit(10);

        // Get recent products
        const { data: recentProducts } = await supabase
            .from('products')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(10);

        // Get low stock products
        const { data: lowStockProducts } = await supabase
            .from('products')
            .select('*')
            .lt('inventory_quantity', 10)
            .order('inventory_quantity', { ascending: true });

        res.render('admin/dashboard', {
            title: `Admin Dashboard - ${res.locals.siteName}`,
            stats: {
                totalProducts: productsResult.count || 0,
                totalOrders: ordersResult.count || 0,
                totalUsers: usersResult.count || 0,
                totalRevenue: totalRevenue.toFixed(2),
                pendingOrders: ordersResult.data?.filter(order => order.status === 'pending').length || 0,
                deliveredOrders: ordersResult.data?.filter(order => order.status === 'delivered').length || 0
            },
            recentOrders: recentOrders || [],
            recentProducts: recentProducts || [],
            lowStockProducts: lowStockProducts || []
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        req.flash('error', 'Error loading dashboard');
        res.render('admin/dashboard', {
            title: `Admin Dashboard - ${res.locals.siteName}`,
            stats: { totalProducts: 0, totalOrders: 0, totalUsers: 0, totalRevenue: '0.00' },
            recentOrders: [],
            recentProducts: [],
            lowStockProducts: []
        });
    }
}));

// ============================================================================
// PRODUCT ROUTES
// ============================================================================

// List all products (FIXED VERSION)
router.get('/products', asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = 20;
    const offset = (page - 1) * limit;

    // Create filters object - THIS WAS MISSING!
    const filters = {
        search: req.query.search || '',
        category: req.query.category || '',
        status: req.query.status || ''
    };

    // Build the query
    let query = supabase
        .from('products')
        .select(`
            *,
            categories(name)
        `, { count: 'exact' });

    // Apply filters if they exist
    if (filters.search) {
        query = query.or(`name.ilike.%${filters.search}%,description.ilike.%${filters.search}%`);
    }
    if (filters.category) {
        query = query.eq('category_id', filters.category);
    }
    if (filters.status) {
        query = query.eq('status', filters.status);
    }

    const { data: products, count } = await query
        .range(offset, offset + limit - 1)
        .order('created_at', { ascending: false });

    // Calculate totalPages safely
    const totalCount = count || 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));

    // Get categories for dropdown
    const { data: categories } = await supabase
        .from('categories')
        .select('id, name')
        .order('name');

    res.render('admin/products', {
        title: `Manage Products - ${res.locals.siteName}`,
        products: products || [],
        categories: categories || [],
        currentPage: page,
        totalPages: totalPages,
        totalProducts: totalCount,
        filters: filters  // THIS WAS MISSING - causing the error!
    });
}));

// New product form
router.get('/products/new', asyncHandler(async (req, res) => {
    const { data: categories } = await supabase
        .from('categories')
        .select('*')
        .order('name');

    res.render('admin/product-form', {
        title: `Add New Product - ${res.locals.siteName}`,
        product: null,
        categories: categories || [],
        isEditing: false
    });
}));

// Create new product
router.post('/products', upload.fields([
    { name: 'images', maxCount: 5 },
    { name: 'model', maxCount: 1 }
]), asyncHandler(async (req, res) => {
    const {
        name, slug, description, short_description, sku, category_id,
        price, compare_price, inventory_quantity, status, featured, tags,
        nutrition_facts
    } = req.body;

    // Handle image uploads
    const imageUrls = [];
    if (req.files && req.files.images) {
        for (const file of req.files.images) {
            const fileName = `${Date.now()}-${file.originalname}`;
            const { data: uploadData, error: uploadError } = await supabase.storage
                .from('product-images')
                .upload(fileName, file.buffer, {
                    contentType: file.mimetype
                });

            if (uploadError) throw uploadError;

            const { data: { publicUrl } } = supabase.storage
                .from('product-images')
                .getPublicUrl(fileName);

            imageUrls.push({
                url: publicUrl,
                alt: name,
                is_primary: imageUrls.length === 0
            });
        }
    }

    // Handle 3D model upload
    let modelUrl = null;
    if (req.files && req.files.model && req.files.model[0]) {
        const modelFile = req.files.model[0];
        const modelFileName = `${Date.now()}-${modelFile.originalname}`;

        const { data: modelUploadData, error: modelUploadError } = await supabase.storage
            .from('product-models')
            .upload(modelFileName, modelFile.buffer, {
                contentType: modelFile.mimetype
            });

        if (modelUploadError) throw modelUploadError;

        const { data: { publicUrl: modelPublicUrl } } = supabase.storage
            .from('product-models')
            .getPublicUrl(modelFileName);

        modelUrl = modelPublicUrl;
    }

    // Create product
    const { data, error } = await supabase
        .from('products')
        .insert({
            name,
            slug: slug || name.toLowerCase().replace(/\s+/g, '-'),
            description,
            short_description,
            sku,
            category_id: category_id || null,
            price: parseFloat(price),
            compare_price: compare_price ? parseFloat(compare_price) : null,
            inventory_quantity: parseInt(inventory_quantity) || 0,
            status: status || 'active',
            featured: featured === 'on',
            tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
            nutrition_facts: nutrition_facts ? JSON.parse(nutrition_facts) : null,
            images: imageUrls,
            model_url: modelUrl
        })
        .select()
        .single();

    if (error) throw error;

    req.flash('success', 'Product created successfully!');
    res.redirect('/admin/products');
}));

// Edit product form
router.get('/products/:id/edit', asyncHandler(async (req, res) => {
    const { data: product } = await supabase
        .from('products')
        .select(`
            *,
            categories(id, name)
        `)
        .eq('id', req.params.id)
        .single();

    if (!product) {
        req.flash('error', 'Product not found');
        return res.redirect('/admin/products');
    }

    const { data: categories } = await supabase
        .from('categories')
        .select('*')
        .order('name');

    res.render('admin/product-form', {
        title: `Edit Product - ${res.locals.siteName}`,
        product,
        categories: categories || [],
        isEditing: true
    });
}));

// Update product
router.put('/products/:id', upload.fields([
    { name: 'images', maxCount: 5 },
    { name: 'model', maxCount: 1 }
]), asyncHandler(async (req, res) => {
    const productId = req.params.id;
    const {
        name, slug, description, short_description, sku, category_id,
        price, compare_price, inventory_quantity, status, featured, tags,
        nutrition_facts, existing_images
    } = req.body;

    // Get existing product
    const { data: existingProduct } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .single();

    if (!existingProduct) {
        req.flash('error', 'Product not found');
        return res.redirect('/admin/products');
    }

    // Handle image updates
    let imageUrls = existingProduct.images || [];

    // Remove deleted images
    if (existing_images) {
        const keepImages = Array.isArray(existing_images) ? existing_images : [existing_images];
        imageUrls = imageUrls.filter(img => keepImages.includes(img.url));
    } else {
        imageUrls = [];
    }

    // Add new images
    if (req.files && req.files.images) {
        for (const file of req.files.images) {
            const fileName = `${Date.now()}-${file.originalname}`;
            const { data: uploadData, error: uploadError } = await supabase.storage
                .from('product-images')
                .upload(fileName, file.buffer, {
                    contentType: file.mimetype
                });

            if (uploadError) throw uploadError;

            const { data: { publicUrl } } = supabase.storage
                .from('product-images')
                .getPublicUrl(fileName);

            imageUrls.push({
                url: publicUrl,
                alt: name,
                is_primary: imageUrls.length === 0
            });
        }
    }

    // Handle 3D model update
    let modelUrl = existingProduct.model_url;
    if (req.files && req.files.model && req.files.model[0]) {
        const modelFile = req.files.model[0];
        const modelFileName = `${Date.now()}-${modelFile.originalname}`;

        const { data: modelUploadData, error: modelUploadError } = await supabase.storage
            .from('product-models')
            .upload(modelFileName, modelFile.buffer, {
                contentType: modelFile.mimetype
            });

        if (modelUploadError) throw modelUploadError;

        const { data: { publicUrl: modelPublicUrl } } = supabase.storage
            .from('product-models')
            .getPublicUrl(modelFileName);

        modelUrl = modelPublicUrl;
    }

    // Update product
    const { error } = await supabase
        .from('products')
        .update({
            name,
            slug: slug || name.toLowerCase().replace(/\s+/g, '-'),
            description,
            short_description,
            sku,
            category_id: category_id || null,
            price: parseFloat(price),
            compare_price: compare_price ? parseFloat(compare_price) : null,
            inventory_quantity: parseInt(inventory_quantity) || 0,
            status: status || 'active',
            featured: featured === 'on',
            tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
            nutrition_facts: nutrition_facts ? JSON.parse(nutrition_facts) : null,
            images: imageUrls,
            model_url: modelUrl,
            updated_at: new Date().toISOString()
        })
        .eq('id', productId);

    if (error) throw error;

    req.flash('success', 'Product updated successfully!');
    res.redirect('/admin/products');
}));

// Delete product
router.delete('/products/:id', asyncHandler(async (req, res) => {
    const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
}));

// ============================================================================
// ORDER ROUTES
// ============================================================================

// List all orders
router.get('/orders', asyncHandler(async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 20;
        const offset = (page - 1) * limit;

        let query = supabase
            .from('orders')
            .select(`
                *,
                users(full_name, email)
            `, { count: 'exact' });

        // Apply filters
        if (req.query.status) {
            query = query.eq('status', req.query.status);
        }
        if (req.query.customer) {
            query = query.ilike('shipping_name', `%${req.query.customer}%`);
        }
        if (req.query.date) {
            const date = new Date();
            if (req.query.date === 'today') {
                date.setHours(0, 0, 0, 0);
                query = query.gte('created_at', date.toISOString());
            } else if (req.query.date === 'week') {
                date.setDate(date.getDate() - 7);
                query = query.gte('created_at', date.toISOString());
            } else if (req.query.date === 'month') {
                date.setMonth(date.getMonth() - 1);
                query = query.gte('created_at', date.toISOString());
            }
        }

        const { data: orders, count, error } = await query
            .range(offset, offset + limit - 1)
            .order('created_at', { ascending: false });

        if (error) throw error;

        // Calculate totalPages safely
        const totalCount = count || 0;
        const totalPages = Math.max(1, Math.ceil(totalCount / limit));

        // Calculate statistics safely
        const stats = {
            totalOrders: totalCount,
            totalRevenue: orders?.reduce((sum, order) => sum + parseFloat(order.total_amount || 0), 0) || 0,
            pendingOrders: orders?.filter(order => order.status === 'pending').length || 0,
            deliveredOrders: orders?.filter(order => order.status === 'delivered').length || 0
        };

        res.render('admin/orders', {
            title: `Orders Management - ${res.locals.siteName}`,
            orders: orders || [],
            currentPage: page,
            totalPages: totalPages,
            totalOrders: totalCount,
            stats,
            filters: {
                status: req.query.status || '',
                customer: req.query.customer || '',
                date: req.query.date || ''
            }
        });

    } catch (error) {
        console.error('Admin orders route error:', error);
        req.flash('error', 'Error loading orders. Please try again.');

        res.render('admin/orders', {
            title: `Orders Management - ${res.locals.siteName}`,
            orders: [],
            currentPage: 1,
            totalPages: 1,
            totalOrders: 0,
            stats: {
                totalOrders: 0,
                totalRevenue: 0,
                pendingOrders: 0,
                deliveredOrders: 0
            },
            filters: {
                status: '',
                customer: '',
                date: ''
            }
        });
    }
}));

// Get single order details
router.get('/orders/:id', asyncHandler(async (req, res) => {
    const { data: order } = await supabase
        .from('orders')
        .select(`
            *,
            users(full_name, email),
            order_items(
                quantity,
                price,
                products(name, images)
            )
        `)
        .eq('id', req.params.id)
        .single();

    if (!order) {
        return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
}));

// Update order status
router.patch('/orders/:id/status', asyncHandler(async (req, res) => {
    const { status } = req.body;

    const { error } = await supabase
        .from('orders')
        .update({
            status,
            updated_at: new Date().toISOString()
        })
        .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
}));

// Bulk update orders
router.post('/orders/bulk-update', asyncHandler(async (req, res) => {
    const { orderIds, status } = req.body;

    const { error } = await supabase
        .from('orders')
        .update({
            status,
            updated_at: new Date().toISOString()
        })
        .in('id', orderIds);

    if (error) throw error;

    res.json({ success: true });
}));

// Export orders
router.get('/orders/export', asyncHandler(async (req, res) => {
    const { data: orders } = await supabase
        .from('orders')
        .select(`
            *,
            users(full_name, email)
        `)
        .order('created_at', { ascending: false });

    // Convert to CSV
    const csv = [
        'Order ID,Customer,Email,Date,Status,Total,Payment Method',
        ...orders.map(order => [
            order.order_number || order.id,
            order.shipping_name || order.users?.full_name || '',
            order.users?.email || '',
            new Date(order.created_at).toLocaleDateString(),
            order.status,
            order.total_amount,
            order.payment_method || 'Card'
        ].join(','))
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=orders.csv');
    res.send(csv);
}));

// Delete order
router.delete('/orders/:id', asyncHandler(async (req, res) => {
    const { error } = await supabase
        .from('orders')
        .delete()
        .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
}));

// ============================================================================
// CATEGORY MANAGEMENT ROUTES
// ============================================================================

// List all categories
router.get('/categories', asyncHandler(async (req, res) => {
    const { data: categories } = await supabase
        .from('categories')
        .select('*')
        .order('sort_order');

    res.render('admin/categories', {
        title: `Manage Categories - ${res.locals.siteName}`,
        categories: categories || []
    });
}));

// New category form
router.get('/categories/new', asyncHandler(async (req, res) => {
    res.render('admin/category-form', {
        title: `Add New Category - ${res.locals.siteName}`,
        category: null,
        isEditing: false
    });
}));

// Create new category
router.post('/categories', asyncHandler(async (req, res) => {
    const { name, description, slug, sort_order, is_active } = req.body;

    const { error } = await supabase
        .from('categories')
        .insert({
            name,
            description,
            slug: slug || name.toLowerCase().replace(/\s+/g, '-'),
            sort_order: parseInt(sort_order) || 0,
            is_active: is_active === 'on',
            created_at: new Date().toISOString()
        });

    if (error) throw error;

    req.flash('success', 'Category created successfully!');
    res.redirect('/admin/categories');
}));

// Edit category form
router.get('/categories/:id/edit', asyncHandler(async (req, res) => {
    const { data: category } = await supabase
        .from('categories')
        .select('*')
        .eq('id', req.params.id)
        .single();

    if (!category) {
        req.flash('error', 'Category not found');
        return res.redirect('/admin/categories');
    }

    res.render('admin/category-form', {
        title: `Edit Category - ${res.locals.siteName}`,
        category,
        isEditing: true
    });
}));

// Update category
router.put('/categories/:id', asyncHandler(async (req, res) => {
    const { name, description, slug, sort_order, is_active } = req.body;

    const { error } = await supabase
        .from('categories')
        .update({
            name,
            description,
            slug,
            sort_order: parseInt(sort_order) || 0,
            is_active: is_active === 'on',
            updated_at: new Date().toISOString()
        })
        .eq('id', req.params.id);

    if (error) throw error;

    req.flash('success', 'Category updated successfully!');
    res.redirect('/admin/categories');
}));

// Delete category
router.delete('/categories/:id', asyncHandler(async (req, res) => {
    const { error } = await supabase
        .from('categories')
        .delete()
        .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
}));

// ============================================================================
// USER MANAGEMENT ROUTES
// ============================================================================

// List all users
router.get('/users', asyncHandler(async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 20;
        const offset = (page - 1) * limit;

        // CUSTOMERS ONLY - Never show admin users here
        let query = supabase
            .from('users')
            .select('*', { count: 'exact' })
            .eq('role', 'customer'); // Only show customers, not admins

        console.log('Customer page query - filtering for role: customer only');

        // Apply additional filters (but still only customers)
        if (req.query.search) {
            query = query.or(`full_name.ilike.%${req.query.search}%,email.ilike.%${req.query.search}%`);
        }
        if (req.query.status) {
            query = query.eq('status', req.query.status);
        }

        const { data: users, count, error } = await query
            .range(offset, offset + limit - 1)
            .order('created_at', { ascending: false });

        if (error) throw error;

        // Calculate totalPages safely
        const totalCount = count || 0;
        const totalPages = Math.max(1, Math.ceil(totalCount / limit));

        res.render('admin/users', {
            title: `Manage Users - ${res.locals.siteName}`,
            users: users || [],
            currentPage: page,
            totalPages: totalPages,
            totalUsers: totalCount,
            filters: {
                role: req.query.role || '',
                status: req.query.status || '',
                search: req.query.search || ''
            }
        });

    } catch (error) {
        console.error('Admin users route error:', error);
        req.flash('error', 'Error loading users. Please try again.');

        res.render('admin/users', {
            title: `Manage Users - ${res.locals.siteName}`,
            users: [],
            currentPage: 1,
            totalPages: 1,
            totalUsers: 0,
            filters: {
                role: '',
                status: '',
                search: ''
            }
        });
    }
}));

// User details
router.get('/users/:id', asyncHandler(async (req, res) => {
    const { data: user } = await supabase
        .from('users')
        .select(`
            *,
            orders(id, total_amount, status, created_at),
            addresses(*)
        `)
        .eq('id', req.params.id)
        .single();

    if (!user) {
        req.flash('error', 'User not found');
        return res.redirect('/admin/users');
    }

    res.render('admin/user-details', {
        title: `User Details - ${res.locals.siteName}`,
        user
    });
}));

// Update user role
router.patch('/users/:id/role', asyncHandler(async (req, res) => {
    const { role } = req.body;

    const { error } = await supabase
        .from('users')
        .update({ role })
        .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
}));

// Ban/Unban user
router.patch('/users/:id/status', asyncHandler(async (req, res) => {
    const { status } = req.body;

    const { error } = await supabase
        .from('users')
        .update({ status })
        .eq('id', req.params.id);

    if (error) throw error;

    res.json({ success: true });
}));

// ============================================================================
// INVENTORY MANAGEMENT ROUTES
// ============================================================================

// Inventory overview
router.get('/inventory', asyncHandler(async (req, res) => {
    const { data: products } = await supabase
        .from('products')
        .select('id, name, sku, inventory_quantity, status')
        .order('inventory_quantity', { ascending: true });

    const lowStockProducts = products?.filter(p => p.inventory_quantity < 10) || [];
    const outOfStockProducts = products?.filter(p => p.inventory_quantity <= 0) || [];

    res.render('admin/inventory', {
        title: `Inventory Management - ${res.locals.siteName}`,
        products: products || [],
        lowStockProducts,
        outOfStockProducts
    });
}));

// Bulk update inventory
router.post('/inventory/bulk-update', asyncHandler(async (req, res) => {
    const { updates } = req.body; // Array of {id, quantity}

    const promises = updates.map(update =>
        supabase
            .from('products')
            .update({
                inventory_quantity: parseInt(update.quantity),
                updated_at: new Date().toISOString()
            })
            .eq('id', update.id)
    );

    await Promise.all(promises);

    res.json({ success: true });
}));

// ============================================================================
// ANALYTICS ROUTES
// ============================================================================

// Analytics dashboard
router.get('/analytics', asyncHandler(async (req, res) => {
    const dateRange = req.query.range || '30'; // days
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(dateRange));

    // Sales data
    const { data: salesData } = await supabase
        .from('orders')
        .select('total_amount, created_at')
        .gte('created_at', startDate.toISOString())
        .eq('status', 'delivered');

    // Product performance
    const { data: productPerformance } = await supabase
        .from('order_items')
        .select(`
            product_id,
            quantity,
            price,
            products(name)
        `)
        .gte('created_at', startDate.toISOString());

    // Calculate metrics
    const totalRevenue = salesData?.reduce((sum, order) => sum + parseFloat(order.total_amount), 0) || 0;
    const averageOrderValue = salesData?.length ? totalRevenue / salesData.length : 0;

    res.render('admin/analytics', {
        title: `Analytics - ${res.locals.siteName}`,
        salesData: salesData || [],
        productPerformance: productPerformance || [],
        totalRevenue,
        averageOrderValue,
        dateRange
    });
}));

// ============================================================================
// REPORTS ROUTES
// ============================================================================

// Reports dashboard
router.get('/reports', asyncHandler(async (req, res) => {
    res.render('admin/reports', {
        title: `Reports - ${res.locals.siteName}`
    });
}));

// Sales report
router.get('/reports/sales', asyncHandler(async (req, res) => {
    const { start_date, end_date } = req.query;

    let query = supabase
        .from('orders')
        .select(`
            *,
            users(full_name, email),
            order_items(quantity, price, products(name))
        `)
        .eq('status', 'delivered');

    if (start_date) query = query.gte('created_at', start_date);
    if (end_date) query = query.lte('created_at', end_date);

    const { data: orders } = await query.order('created_at', { ascending: false });

    res.json(orders || []);
}));

// Product performance report
router.get('/reports/products', asyncHandler(async (req, res) => {
    const { data: productStats } = await supabase
        .from('order_items')
        .select(`
            product_id,
            quantity,
            price,
            products(name, inventory_quantity)
        `);

    // Aggregate by product
    const productPerformance = {};
    productStats?.forEach(item => {
        if (!productPerformance[item.product_id]) {
            productPerformance[item.product_id] = {
                name: item.products.name,
                totalSold: 0,
                revenue: 0,
                currentStock: item.products.inventory_quantity
            };
        }
        productPerformance[item.product_id].totalSold += item.quantity;
        productPerformance[item.product_id].revenue += item.quantity * item.price;
    });

    res.json(Object.values(productPerformance));
}));

// ============================================================================
// SETTINGS ROUTES
// ============================================================================

// Settings page
router.get('/settings', asyncHandler(async (req, res) => {
    const { data: settings } = await supabase
        .from('site_settings')
        .select('*');

    // Convert settings array to object
    const settingsObj = {};
    settings?.forEach(setting => {
        try {
            settingsObj[setting.key] = JSON.parse(setting.value);
        } catch {
            settingsObj[setting.key] = setting.value;
        }
    });

    res.render('admin/settings', {
        title: `Settings - ${res.locals.siteName}`,
        settings: settingsObj
    });
}));

// Update general settings
router.post('/settings/general', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// Update store settings (includes PKR currency support)
router.post('/settings/store', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// Update payment settings
router.post('/settings/payment', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// Update shipping settings
router.post('/settings/shipping', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// Update email settings
router.post('/settings/email', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// Update SEO settings
router.post('/settings/seo', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// Update XR settings
router.post('/settings/xr', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// Upload logo
router.post('/settings/upload-logo', upload.single('logo'), asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    const fileName = `logo-${Date.now()}-${req.file.originalname}`;
    const { data: uploadData, error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(fileName, req.file.buffer, {
            contentType: req.file.mimetype
        });

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage
        .from('product-images')
        .getPublicUrl(fileName);

    // Update logo URL in settings
    await supabase
        .from('site_settings')
        .upsert({
            key: 'logo_url',
            value: JSON.stringify(publicUrl),
            updated_at: new Date().toISOString()
        });

    res.json({ success: true, url: publicUrl });
}));

// Test email
router.post('/settings/test-email', asyncHandler(async (req, res) => {
    // Implement email testing functionality here
    // This would use the SMTP settings to send a test email
    res.json({ success: true, message: 'Test email functionality would be implemented here' });
}));

// Export settings
router.get('/settings/export', asyncHandler(async (req, res) => {
    const { data: settings } = await supabase
        .from('site_settings')
        .select('*');

    const settingsObj = {};
    settings?.forEach(setting => {
        try {
            settingsObj[setting.key] = JSON.parse(setting.value);
        } catch {
            settingsObj[setting.key] = setting.value;
        }
    });

    res.json(settingsObj);
}));

// Import settings
router.post('/settings/import', asyncHandler(async (req, res) => {
    const settings = req.body;

    for (const [key, value] of Object.entries(settings)) {
        await supabase
            .from('site_settings')
            .upsert({
                key,
                value: JSON.stringify(value),
                updated_at: new Date().toISOString()
            });
    }

    res.json({ success: true });
}));

// ============================================================================
// SYSTEM ROUTES
// ============================================================================

// System information
router.get('/system-info', asyncHandler(async (req, res) => {
    const systemInfo = {
        uptime: process.uptime(),
        memory: process.memoryUsage().heapUsed,
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development'
    };

    res.json(systemInfo);
}));

// Clear cache
router.post('/clear-cache', asyncHandler(async (req, res) => {
    // Implement cache clearing logic here
    res.json({ success: true });
}));

// Backup data
router.get('/backup', asyncHandler(async (req, res) => {
    // This would implement a full database backup
    res.json({ message: 'Backup functionality would be implemented here' });
}));

module.exports = router;