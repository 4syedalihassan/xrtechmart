/**
 * XRTech Mart - Main JavaScript File
 * Handles theme switching, cart functionality, and general UI interactions
 */

// ============================================================================
// INITIALIZATION
// ============================================================================

document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 XRTech Mart JavaScript loaded');

    // Initialize all functionality
    initializeTheme();
    initializeNavigation();
    initializeCart();
    initializeNotifications();
    initializeSearch();
    initializeXRFeatures();

    console.log('✅ All JavaScript modules initialized');
});

// ============================================================================
// THEME MANAGEMENT
// ============================================================================

function initializeTheme() {
    console.log('🎨 Initializing theme system...');

    // Get current theme from HTML data attribute or default to light
    const html = document.documentElement;
    const currentTheme = html.getAttribute('data-theme') || 'light';

    // Apply theme immediately
    applyTheme(currentTheme);

    // Set up theme toggle button
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', toggleTheme);
        console.log('✅ Theme toggle button initialized');
    }

    // Listen for system theme changes
    if (window.matchMedia) {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        mediaQuery.addEventListener('change', handleSystemThemeChange);
    }

    console.log(`🎨 Theme system initialized with theme: ${currentTheme}`);
}

function toggleTheme() {
    console.log('🔄 Toggling theme...');

    const html = document.documentElement;
    const currentTheme = html.getAttribute('data-theme') || 'light';
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';

    // Apply new theme immediately for instant feedback
    applyTheme(newTheme);

    // Save theme preference to server
    fetch('/toggle-theme', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ theme: newTheme })
    })
        .then(response => response.json())
        .then(data => {
            console.log('✅ Theme preference saved:', data.theme);
            // Ensure server and client themes are in sync
            if (data.theme !== newTheme) {
                applyTheme(data.theme);
            }
            if (typeof showNotification === 'function') {
                showNotification(`Switched to ${data.theme} mode`, 'success');
            }
        })
        .catch(error => {
            console.error('❌ Failed to save theme preference:', error);
            // Revert theme on error
            applyTheme(currentTheme);
            if (typeof showNotification === 'function') {
                showNotification('Failed to save theme preference', 'error');
            }
        });
}

function applyTheme(theme) {
    const html = document.documentElement;

    // Set data attribute
    html.setAttribute('data-theme', theme);

    // Add/remove dark class for Tailwind
    if (theme === 'dark') {
        html.classList.add('dark');
    } else {
        html.classList.remove('dark');
    }

    // Update theme toggle button icon
    updateThemeToggleIcon(theme);

    console.log(`🎨 Applied ${theme} theme`);
}

function updateThemeToggleIcon(theme) {
    const themeToggle = document.getElementById('themeToggle');
    if (!themeToggle) return;

    const lightIcon = themeToggle.querySelector('span:first-child'); // 🌙 moon icon
    const darkIcon = themeToggle.querySelector('span:last-child');   // ☀️ sun icon

    if (lightIcon && darkIcon) {
        if (theme === 'dark') {
            // In dark mode, show sun icon (to switch to light)
            lightIcon.style.display = 'none';
            darkIcon.style.display = 'inline';
        } else {
            // In light mode, show moon icon (to switch to dark)
            lightIcon.style.display = 'inline';
            darkIcon.style.display = 'none';
        }
    }
}

function handleSystemThemeChange(e) {
    const prefersDark = e.matches;
    const theme = prefersDark ? 'dark' : 'light';
    console.log('🖥️ System theme changed to:', theme);
    applyTheme(theme);
}

// ============================================================================
// NAVIGATION
// ============================================================================

function initializeNavigation() {
    console.log('🧭 Initializing navigation...');

    // Mobile menu toggle
    const mobileMenuButton = document.getElementById('mobile-menu-button');
    const mobileMenu = document.getElementById('mobile-menu');

    if (mobileMenuButton && mobileMenu) {
        mobileMenuButton.addEventListener('click', function() {
            mobileMenu.classList.toggle('hidden');
            console.log('📱 Mobile menu toggled');
        });
    }

    // User menu toggle
    const userMenuButton = document.getElementById('userMenuButton');
    const userMenu = document.getElementById('userMenu');

    if (userMenuButton && userMenu) {
        userMenuButton.addEventListener('click', function(e) {
            e.stopPropagation();
            userMenu.classList.toggle('hidden');
        });

        // Close user menu when clicking outside
        document.addEventListener('click', function(e) {
            if (!userMenuButton.contains(e.target) && !userMenu.contains(e.target)) {
                userMenu.classList.add('hidden');
            }
        });
    }

    // Sticky navigation on scroll
    let lastScrollY = window.scrollY;
    const navbar = document.querySelector('.navbar');

    if (navbar) {
        window.addEventListener('scroll', function() {
            const currentScrollY = window.scrollY;

            if (currentScrollY > lastScrollY && currentScrollY > 100) {
                // Scrolling down
                navbar.style.transform = 'translateY(-100%)';
            } else {
                // Scrolling up
                navbar.style.transform = 'translateY(0)';
            }

            lastScrollY = currentScrollY;
        });
    }

    console.log('✅ Navigation initialized');
}

// ============================================================================
// CART FUNCTIONALITY
// ============================================================================

function initializeCart() {
    console.log('🛒 Initializing cart functionality...');

    // Update cart count on page load
    updateCartCount();

    // Add global addToCart function
    window.addToCart = addToCart;
    window.removeFromCart = removeFromCart;
    window.updateCartQuantity = updateCartQuantity;

    console.log('✅ Cart functionality initialized');
}

async function addToCart(productId, quantity = 1) {
    console.log(`🛒 Adding product ${productId} to cart (qty: ${quantity})`);

    try {
        const response = await fetch('/cart/add', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ productId, quantity })
        });

        const result = await response.json();

        if (result.success) {
            showNotification(result.message, 'success');
            updateCartCount(result.cartCount);

            // Add visual feedback
            const button = event.target;
            if (button) {
                const originalText = button.textContent;
                button.textContent = 'Added!';
                button.disabled = true;
                button.classList.add('bg-green-600');

                setTimeout(() => {
                    button.textContent = originalText;
                    button.disabled = false;
                    button.classList.remove('bg-green-600');
                }, 1500);
            }
        } else {
            showNotification(result.error || 'Failed to add to cart', 'error');
        }
    } catch (error) {
        console.error('❌ Add to cart error:', error);
        showNotification('Failed to add to cart', 'error');
    }
}

async function removeFromCart(productId) {
    console.log(`🗑️ Removing product ${productId} from cart`);

    try {
        const response = await fetch('/cart/remove', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ productId })
        });

        const result = await response.json();

        if (result.success) {
            showNotification(result.message, 'success');
            location.reload(); // Reload to update cart display
        } else {
            showNotification(result.error || 'Failed to remove from cart', 'error');
        }
    } catch (error) {
        console.error('❌ Remove from cart error:', error);
        showNotification('Failed to remove from cart', 'error');
    }
}

function updateCartCount(count) {
    const cartCountElement = document.getElementById('cartCount');

    if (cartCountElement) {
        if (count !== undefined) {
            cartCountElement.textContent = count;
        } else {
            // If count not provided, you could fetch it from server
            console.log('🔄 Cart count updated');
        }

        // Show/hide cart count badge
        if (count > 0) {
            cartCountElement.style.display = 'inline-flex';
        } else {
            cartCountElement.style.display = 'none';
        }
    }
}

// ============================================================================
// NOTIFICATIONS
// ============================================================================

function initializeNotifications() {
    console.log('🔔 Initializing notifications...');

    // Create notification container if it doesn't exist
    if (!document.getElementById('notification-container')) {
        const container = document.createElement('div');
        container.id = 'notification-container';
        container.className = 'fixed top-4 right-4 z-50 space-y-2';
        document.body.appendChild(container);
    }

    // Make showNotification globally available
    window.showNotification = showNotification;

    console.log('✅ Notifications initialized');
}

function showNotification(message, type = 'info', duration = 4000) {
    const container = document.getElementById('notification-container');
    if (!container) return;

    console.log(`🔔 Showing ${type} notification:`, message);

    // Create notification element
    const notification = document.createElement('div');
    notification.className = `
        notification max-w-sm p-4 rounded-lg shadow-lg transform transition-all duration-300 translate-x-full opacity-0
        ${getNotificationClasses(type)}
    `;

    notification.innerHTML = `
        <div class="flex items-center">
            <div class="flex-shrink-0">
                ${getNotificationIcon(type)}
            </div>
            <div class="ml-3 flex-1">
                <p class="text-sm font-medium">${message}</p>
            </div>
            <div class="ml-4 flex-shrink-0">
                <button class="inline-flex text-gray-400 hover:text-gray-600 focus:outline-none" onclick="this.parentElement.parentElement.parentElement.remove()">
                    <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                    </svg>
                </button>
            </div>
        </div>
    `;

    // Add to container
    container.appendChild(notification);

    // Animate in
    setTimeout(() => {
        notification.classList.remove('translate-x-full', 'opacity-0');
        notification.classList.add('translate-x-0', 'opacity-100');
    }, 100);

    // Auto remove
    setTimeout(() => {
        notification.classList.add('translate-x-full', 'opacity-0');
        setTimeout(() => {
            if (notification.parentElement) {
                notification.parentElement.removeChild(notification);
            }
        }, 300);
    }, duration);
}

function getNotificationClasses(type) {
    switch (type) {
        case 'success':
            return 'bg-green-100 text-green-800 border border-green-200';
        case 'error':
            return 'bg-red-100 text-red-800 border border-red-200';
        case 'warning':
            return 'bg-yellow-100 text-yellow-800 border border-yellow-200';
        default:
            return 'bg-blue-100 text-blue-800 border border-blue-200';
    }
}

function getNotificationIcon(type) {
    const iconClass = 'h-5 w-5';

    switch (type) {
        case 'success':
            return `<svg class="${iconClass} text-green-400" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"></path>
            </svg>`;
        case 'error':
            return `<svg class="${iconClass} text-red-400" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"></path>
            </svg>`;
        case 'warning':
            return `<svg class="${iconClass} text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"></path>
            </svg>`;
        default:
            return `<svg class="${iconClass} text-blue-400" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"></path>
            </svg>`;
    }
}

// ============================================================================
// SEARCH FUNCTIONALITY
// ============================================================================

function initializeSearch() {
    console.log('🔍 Initializing search...');

    const searchInputs = document.querySelectorAll('#searchInput');

    searchInputs.forEach(input => {
        input.addEventListener('input', debounce(handleSearch, 300));
        input.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                performSearch(this.value);
            }
        });
    });

    console.log('✅ Search initialized');
}

function handleSearch(event) {
    const query = event.target.value.trim();

    if (query.length > 2) {
        console.log('🔍 Searching for:', query);
        // Implement live search suggestions here
        showSearchSuggestions(query);
    } else {
        hideSearchSuggestions();
    }
}

function performSearch(query) {
    if (query.trim()) {
        window.location.href = `/products?search=${encodeURIComponent(query)}`;
    }
}

function showSearchSuggestions(query) {
    // This would typically fetch suggestions from an API
    console.log('💡 Would show search suggestions for:', query);
}

function hideSearchSuggestions() {
    // Hide search suggestions dropdown
    console.log('❌ Hiding search suggestions');
}

function formatCurrency(amount, currency = 'USD') {
    // Handle PKR specifically for Pakistan locale
    if (currency === 'PKR') {
        return new Intl.NumberFormat('en-PK', {
            style: 'currency',
            currency: 'PKR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(amount);
    }

    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency
    }).format(amount);
}

// ============================================================================
// 2. MISSING ADMIN FUNCTIONS TO COMPLETE
// ============================================================================

// Add these routes to adminRoutes.js

// ============================================================================
// CATEGORY MANAGEMENT ROUTES (MISSING)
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
// USER MANAGEMENT ROUTES (MISSING)
// ============================================================================

// List all users
router.get('/users', asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = 20;
    const offset = (page - 1) * limit;

    const { data: users, count } = await supabase
        .from('users')
        .select('*', { count: 'exact' })
        .range(offset, offset + limit - 1)
        .order('created_at', { ascending: false });

    res.render('admin/users', {
        title: `Manage Users - ${res.locals.siteName}`,
        users: users || [],
        currentPage: page,
        totalPages: Math.ceil((count || 0) / limit),
        totalUsers: count || 0
    });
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
// INVENTORY MANAGEMENT ROUTES (MISSING)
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
// ANALYTICS ROUTES (MISSING)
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
// SETTINGS MANAGEMENT ROUTES (ENHANCE EXISTING)
// ============================================================================

// Enhanced settings route
router.post('/settings', asyncHandler(async (req, res) => {
    const settings = req.body;

    // Update multiple settings
    const promises = Object.entries(settings).map(([key, value]) =>
        supabase
            .from('site_settings')
            .upsert({ key, value }, { onConflict: 'key' })
    );

    await Promise.all(promises);

    req.flash('success', 'Settings updated successfully!');
    res.redirect('/admin/settings');
}));

// ============================================================================
// REPORTS ROUTES (MISSING)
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
// XR FEATURES
// ============================================================================

function initializeXRFeatures() {
    console.log('🥽 Initializing XR features...');

    // VR store button
    const vrButton = document.getElementById('vr-store-button');
    if (vrButton) {
        vrButton.addEventListener('click', launchVRStore);
    }

    // AR preview buttons
    const arButtons = document.querySelectorAll('.ar-preview-button');
    arButtons.forEach(button => {
        button.addEventListener('click', function() {
            const productId = this.dataset.productId;
            launchARPreview(productId);
        });
    });

    // Check XR support
    checkXRSupport();

    console.log('✅ XR features initialized');
}

function isXRSupported() {
    return 'xr' in navigator && 'requestSession' in navigator.xr;
}

async function launchVRStore() {
    console.log('🥽 Launching VR store...');

    if (!isXRSupported()) {
        showNotification('VR is not supported on this device', 'warning');
        return;
    }

    try {
        const supported = await navigator.xr.isSessionSupported('immersive-vr');
        if (supported) {
            window.location.href = '/vr-store';
        } else {
            showNotification('VR headset not detected', 'warning');
        }
    } catch (error) {
        console.error('VR launch error:', error);
        showNotification('Failed to launch VR store', 'error');
    }
}

async function launchARPreview(productId) {
    console.log('📱 Launching AR preview for product:', productId);

    if (!isXRSupported()) {
        showNotification('AR is not supported on this device', 'warning');
        return;
    }

    try {
        const supported = await navigator.xr.isSessionSupported('immersive-ar');
        if (supported) {
            window.location.href = `/ar-experience?product=${productId}`;
        } else {
            showNotification('AR is not supported on this device', 'warning');
        }
    } catch (error) {
        console.error('AR launch error:', error);
        showNotification('Failed to launch AR preview', 'error');
    }
}

function checkXRSupport() {
    if (isXRSupported()) {
        console.log('✅ WebXR is supported');
        document.body.classList.add('xr-supported');
    } else {
        console.log('❌ WebXR is not supported');
        document.body.classList.add('xr-not-supported');
    }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function throttle(func, limit) {
    let inThrottle;
    return function() {
        const args = arguments;
        const context = this;
        if (!inThrottle) {
            func.apply(context, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

// ============================================================================
// GLOBAL ERROR HANDLING
// ============================================================================

window.addEventListener('error', function(e) {
    console.error('Global JavaScript error:', e.error);
});

window.addEventListener('unhandledrejection', function(e) {
    console.error('Unhandled promise rejection:', e.reason);
});

// ============================================================================
// EXPORT FOR OTHER SCRIPTS
// ============================================================================

// Make functions available globally
window.XRTechMart = {
    toggleTheme,
    showNotification,
    addToCart,
    removeFromCart,
    launchVRStore,
    launchARPreview
};

console.log('🎯 XRTech Mart JavaScript fully loaded and ready!');