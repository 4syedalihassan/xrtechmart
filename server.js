/**
 * XRTech Mart - Main Server File
 * Complete e-commerce platform with VR/AR capabilities
 */

// ============================================================================
// DEPENDENCIES
// ============================================================================

const express = require('express');
const path = require('path');
const session = require('express-session');
const flash = require('express-flash');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');
require('dotenv').config();

// ============================================================================
// EMAIL CONFIGURATION
// ============================================================================

let emailTransporter;
try {
    // Configure email transporter based on environment variables
    const emailConfig = {
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: process.env.SMTP_PORT || 587,
        secure: false, // true for 465, false for other ports
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    };

    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
        emailTransporter = nodemailer.createTransporter(emailConfig);
        console.log('✅ Email transporter configured');
    } else {
        console.log('⚠️  Email credentials not found - email notifications disabled');
    }
} catch (error) {
    console.log('⚠️  Email setup failed:', error.message);
}

// ============================================================================
// FILE UPLOAD SETUP
// ============================================================================

const multer = require('multer');
const fs = require('fs').promises;

// Try to load sharp, fallback if not available
let sharp;
try {
    sharp = require('sharp');
} catch (error) {
    console.log('Sharp not available, using basic file handling:', error.message);
    sharp = null;
}

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 50 * 1024 * 1024, // 50MB limit for 3D models
    },
    fileFilter: (req, file, cb) => {
        // Allow images and 3D model files
        if (file.mimetype.startsWith('image/') || 
            file.mimetype === 'model/gltf-binary' ||
            file.mimetype === 'application/octet-stream' ||
            file.originalname.toLowerCase().endsWith('.glb') ||
            file.originalname.toLowerCase().endsWith('.gltf')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files and 3D models (GLB/GLTF) are allowed!'), false);
        }
    }
});

// ============================================================================
// SUPABASE SETUP
// ============================================================================

let supabaseAdmin;
try {
    const { createClient } = require('@supabase/supabase-js');
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (supabaseUrl && supabaseKey) {
        supabaseAdmin = createClient(supabaseUrl, supabaseKey);
        console.log('✅ Supabase client initialized');
    } else {
        console.log('⚠️  Supabase credentials missing');
    }
} catch (error) {
    console.log('⚠️  Supabase setup failed:', error.message);
}

// ============================================================================
// APP INITIALIZATION
// ============================================================================

const app = express();
const PORT = process.env.PORT || 4000;

// ============================================================================
// SECURITY MIDDLEWARE
// ============================================================================

// Security headers
app.use(helmet({
    contentSecurityPolicy: false, // Disable for development
    crossOriginEmbedderPolicy: false
}));

// CORS configuration
app.use(cors({
    origin: process.env.NODE_ENV === 'production'
        ? process.env.ALLOWED_ORIGINS?.split(',') || []
        : true,
    credentials: true
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false
});
app.use(limiter);

// Stricter rate limiting for auth routes
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // limit each IP to 5 auth requests per windowMs
    skipSuccessfulRequests: true
});

// ============================================================================
// MIDDLEWARE SETUP
// ============================================================================

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Method override middleware for PUT/DELETE forms
const methodOverride = require('method-override');
app.use(methodOverride('_method'));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-super-secret-key-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Flash messages
app.use(flash());

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ============================================================================
// GLOBAL MIDDLEWARE & HELPERS
// ============================================================================

// Global variables for templates
app.use(async (req, res, next) => {
    try {
        // Get site settings from database or use defaults
        let settings = {
            site_name: 'XRTech Mart',
            site_tagline: 'Your VR/AR Shopping Experience',
            logo_url: '/images/logo.png',
            enable_vr: true,
            enable_ar: true,
            enable_3d: true
        };

        if (supabaseAdmin) {
            try {
                const { data: settingsData } = await supabaseAdmin
                    .from('site_settings')
                    .select('*');

                if (settingsData) {
                    settingsData.forEach(setting => {
                        try {
                            settings[setting.key] = JSON.parse(setting.value);
                        } catch {
                            settings[setting.key] = setting.value;
                        }
                    });
                }
            } catch (dbError) {
                console.log('Settings fetch failed, using defaults:', dbError.message);
            }
        }

        // Calculate cart count
        const cartItems = req.session.cart || [];
        const cartCount = cartItems.reduce((total, item) => total + (item.quantity || 1), 0);

        // Set global template variables
        res.locals.siteName = settings.site_name;
        res.locals.siteTagline = settings.site_tagline;
        res.locals.logoUrl = settings.logo_url;
        res.locals.logoUrlDark = settings.logo_url_dark;
        res.locals.currentPage = req.path.split('/')[1] || 'home';
        res.locals.theme = req.session.theme || 'light';
        res.locals.user = req.session.user || null;
        res.locals.isLoggedIn = !!req.session.user;
        res.locals.messages = req.flash();
        res.locals.cartCount = cartCount; // Add cart count
        res.locals.cartItems = cartItems; // Add cart items
        res.locals.settings = settings; // Make full settings available to templates
        res.locals.currency = settings.currency || 'PKR'; // Make currency easily accessible

        // Load categories dynamically
        res.locals.categories = await getCategories();

        next();
    } catch (error) {
        console.error('Global middleware error:', error);
        // Set minimal defaults if everything fails
        res.locals.siteName = 'XRTech Mart';
        res.locals.siteTagline = 'Your VR/AR Shopping Experience';
        res.locals.logoUrl = '/images/logo.png';
        res.locals.currentPage = 'home';
        res.locals.theme = 'light';
        res.locals.user = null;
        res.locals.isLoggedIn = false;
        res.locals.messages = {};
        res.locals.categories = [];
        res.locals.cartCount = 0; // Default cart count
        res.locals.cartItems = []; // Default cart items
        next();
    }
});

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

async function getProducts(adminView = false) {
    if (supabaseAdmin) {
        try {
            let query = supabaseAdmin
                .from('products')
                .select(`
                    *,
                    category:categories(id, name, slug)
                `)
                .order('created_at', { ascending: false });

            // For public view, only show active products
            if (!adminView) {
                query = query.eq('status', 'active');
            }

            const { data, error } = await query;

            if (error) throw error;
            return data || [];
        } catch (error) {
            console.log('Database products fetch failed:', error.message);
            return [];
        }
    }
    return [];
}

async function getProductById(id) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('products')
                .select(`
                    *,
                    category:categories(id, name, slug)
                `)
                .eq('id', id)
                .single();

            if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows found
            if (data) return data;
        } catch (error) {
            console.log('Database products fetch failed:', error.message);
        }
    }

    // Fallback: try to find in current products
    const products = await getProducts();
    return products.find(p => p.id === id || p.slug === id) || null;
}

// Demo categories fallback
const demoCategories = [
    { id: '1', name: 'Electronics', slug: 'electronics', description: 'Electronic devices and gadgets', is_active: true, sort_order: 1, created_at: new Date() },
    { id: '2', name: 'Home & Garden', slug: 'home-garden', description: 'Home and garden products', is_active: true, sort_order: 2, created_at: new Date() },
    { id: '3', name: 'Clothing', slug: 'clothing', description: 'Fashion and apparel', is_active: true, sort_order: 3, created_at: new Date() },
    { id: '4', name: 'Sports', slug: 'sports', description: 'Sports and fitness equipment', is_active: true, sort_order: 4, created_at: new Date() }
];

async function getCategories() {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('categories')
                .select('*')
                .order('sort_order', { ascending: true });

            if (error) throw error;
            return data || [];
        } catch (error) {
            console.log('Database categories fetch failed:', error.message);
            return [];
        }
    }
    return [];
}

async function getCategoryById(id) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('categories')
                .select('*')
                .eq('id', id)
                .single();

            if (error && error.code !== 'PGRST116') throw error;
            if (data) return data;
        } catch (error) {
            console.log('Database category fetch failed:', error.message);
        }
    }

    // Fallback to demo categories
    const categories = await getCategories();
    return categories.find(c => c.id === id || c.slug === id);
}

async function createCategory(categoryData) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('categories')
                .insert([categoryData])
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.log('Category creation failed:', error.message);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available (demo mode)' };
}

async function updateCategory(id, categoryData) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('categories')
                .update(categoryData)
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.log('Category update failed:', error.message);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available (demo mode)' };
}

async function deleteCategory(id) {
    if (supabaseAdmin) {
        try {
            //First Check if any product use this category
            const {data:products, error: checkError } = await supabaseAdmin
                .from('products')
                .select('id')
                .eq('category_id', id)
                .limit(1);

            if (checkError) throw checkError;

            if (products && products.length > 0) {
                return {success: false, error: 'Cannot delete category that has products. Please move or delete the products first.' };
            }
            // safe to delete category
            const { error } = await supabaseAdmin
                .from('categories')
                .delete()
                .eq('id', id);

            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.log('Category deletion failed:', error.message);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available (demo mode)' };
}

async function updateProduct(id, productData) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('products')
                .update(productData)
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.log('Product update failed:', error.message);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available (demo mode)' };
}

async function createProduct(productData) {
    if (supabaseAdmin) {
        try {
            console.log('Creating product with data:', productData);
            
            const { data, error } = await supabaseAdmin
                .from('products')
                .insert([productData])
                .select()
                .single();

            if (error) {
                console.error('Database error details:', error);
                throw error;
            }
            
            console.log('Product created successfully:', data);
            return { success: true, data };
        } catch (error) {
            console.error('Product creation failed:', error.message);
            console.error('Error details:', error);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available (demo mode)' };
}

async function deleteProduct(id) {
    if (supabaseAdmin) {
        try {
            const { error } = await supabaseAdmin
                .from('products')
                .delete()
                .eq('id', id);

            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.log('Product deletion failed:', error.message);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available (demo mode)' };
}

// ============================================================================
// NOTIFICATION FUNCTIONS
// ============================================================================

async function getUserNotifications(userId) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('notifications')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .limit(50);

            if (error) throw error;
            return data || [];
        } catch (error) {
            console.log('Notifications fetch failed:', error.message);
            return [];
        }
    }
    return [];
}

async function createNotification(userId, title, message, type = 'info', sendEmail = true) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('notifications')
                .insert([{
                    user_id: userId,
                    title: title,
                    message: message,
                    type: type,
                    read: false,
                    created_at: new Date().toISOString()
                }])
                .select()
                .single();

            if (error) throw error;
            
            // Send email notification if requested
            if (sendEmail) {
                try {
                    const { data: userData } = await supabaseAdmin
                        .from('users')
                        .select('email, full_name')
                        .eq('id', userId)
                        .single();
                    
                    if (userData && userData.email) {
                        await sendNotificationEmail(userData.email, userData.full_name || 'User', {
                            title: title,
                            message: message,
                            type: type
                        });
                    }
                } catch (emailError) {
                    console.log('Email notification failed:', emailError.message);
                }
            }
            
            return { success: true, data };
        } catch (error) {
            console.log('Notification creation failed:', error.message);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available' };
}

async function markNotificationAsRead(notificationId, userId) {
    if (supabaseAdmin) {
        try {
            const { error } = await supabaseAdmin
                .from('notifications')
                .update({ read: true, read_at: new Date().toISOString() })
                .eq('id', notificationId)
                .eq('user_id', userId);

            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.log('Notification update failed:', error.message);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Database not available' };
}

// ============================================================================
// COLOR SCHEME FUNCTIONS
// ============================================================================

// Get all color schemes
async function getColorSchemes() {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('color_schemes')
                .select('*')
                .order('is_default', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) throw error;
            return data || [];
        } catch (error) {
            console.error('Error fetching color schemes:', error);
            return [];
        }
    }
    
    // Fallback demo color schemes
    return [
        {
            id: 'default',
            name: 'Default Blue',
            primary_color: '#3b82f6',
            secondary_color: '#8b5cf6',
            accent_color: '#10b981',
            background_light: '#f8fafc',
            background_dark: '#1e293b',
            text_light: '#1f2937',
            text_dark: '#f1f5f9',
            is_default: true,
            created_at: new Date().toISOString()
        }
    ];
}

// Create a new color scheme
async function createColorScheme(colorSchemeData) {
    if (supabaseAdmin) {
        try {
            const { data, error } = await supabaseAdmin
                .from('color_schemes')
                .insert([{
                    name: colorSchemeData.name,
                    primary_color: colorSchemeData.primary_color,
                    secondary_color: colorSchemeData.secondary_color,
                    accent_color: colorSchemeData.accent_color,
                    background_light: colorSchemeData.background_light,
                    background_dark: colorSchemeData.background_dark,
                    text_light: colorSchemeData.text_light,
                    text_dark: colorSchemeData.text_dark,
                    is_default: false
                }])
                .select()
                .single();

            if (error) throw error;
            return data;
        } catch (error) {
            console.error('Error creating color scheme:', error);
            throw error;
        }
    } else {
        // Demo mode - return mock data
        return {
            id: 'demo-' + Date.now(),
            ...colorSchemeData,
            is_default: false,
            created_at: new Date().toISOString()
        };
    }
}

// Apply a color scheme (set as default)
async function applyColorScheme(schemeId) {
    if (supabaseAdmin) {
        try {
            // First, remove default from all other schemes
            await supabaseAdmin
                .from('color_schemes')
                .update({ is_default: false })
                .neq('id', schemeId);

            // Then set the selected scheme as default
            const { error } = await supabaseAdmin
                .from('color_schemes')
                .update({ is_default: true })
                .eq('id', schemeId);

            if (error) throw error;
            
            // Get the applied scheme and update site settings
            const { data: scheme } = await supabaseAdmin
                .from('color_schemes')
                .select('*')
                .eq('id', schemeId)
                .single();

            if (scheme) {
                // Update site settings with the new color scheme
                await supabaseAdmin
                    .from('site_settings')
                    .upsert([
                        { key: 'primary_color', value: `"${scheme.primary_color}"` },
                        { key: 'secondary_color', value: `"${scheme.secondary_color}"` },
                        { key: 'accent_color', value: `"${scheme.accent_color}"` },
                        { key: 'background_light', value: `"${scheme.background_light}"` },
                        { key: 'background_dark', value: `"${scheme.background_dark}"` },
                        { key: 'text_light', value: `"${scheme.text_light}"` },
                        { key: 'text_dark', value: `"${scheme.text_dark}"` }
                    ], { onConflict: 'key' });
            }
            
            return { success: true };
        } catch (error) {
            console.error('Error applying color scheme:', error);
            throw error;
        }
    } else {
        // Demo mode
        console.log('Demo mode: Applied color scheme', schemeId);
        return { success: true };
    }
}

// Delete a color scheme
async function deleteColorScheme(schemeId) {
    if (supabaseAdmin) {
        try {
            // Check if it's the default scheme
            const { data: scheme } = await supabaseAdmin
                .from('color_schemes')
                .select('is_default')
                .eq('id', schemeId)
                .single();

            if (scheme && scheme.is_default) {
                throw new Error('Cannot delete the default color scheme');
            }

            const { error } = await supabaseAdmin
                .from('color_schemes')
                .delete()
                .eq('id', schemeId);

            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.error('Error deleting color scheme:', error);
            throw error;
        }
    } else {
        // Demo mode
        console.log('Demo mode: Deleted color scheme', schemeId);
        return { success: true };
    }
}

// ============================================================================
// EMAIL FUNCTIONS
// ============================================================================

// Send email notification
async function sendEmailNotification(to, subject, htmlContent, textContent = null) {
    if (!emailTransporter) {
        console.log('Email transporter not configured - skipping email notification');
        return { success: false, error: 'Email not configured' };
    }

    try {
        const mailOptions = {
            from: `"${process.env.SITE_NAME || 'XRTech Mart'}" <${process.env.SMTP_USER}>`,
            to: to,
            subject: subject,
            html: htmlContent,
            text: textContent || htmlContent.replace(/<[^>]*>/g, '') // Strip HTML for text version
        };

        const result = await emailTransporter.sendMail(mailOptions);
        console.log('Email sent successfully:', result.messageId);
        return { success: true, messageId: result.messageId };
    } catch (error) {
        console.error('Error sending email:', error);
        return { success: false, error: error.message };
    }
}

// Send welcome email
async function sendWelcomeEmail(userEmail, userName) {
    const subject = `Welcome to ${process.env.SITE_NAME || 'XRTech Mart'}!`;
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
            <div style="background-color: white; padding: 40px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                <h1 style="color: #3b82f6; text-align: center; margin-bottom: 30px;">Welcome to ${process.env.SITE_NAME || 'XRTech Mart'}!</h1>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    Hi ${userName},
                </p>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    Thank you for joining ${process.env.SITE_NAME || 'XRTech Mart'}! We're excited to have you as part of our community.
                </p>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    Experience the future of shopping with our VR/AR enhanced platform. You can now:
                </p>
                
                <ul style="color: #4b5563; font-size: 16px; line-height: 1.6; margin-left: 20px;">
                    <li>Browse our extensive product catalog</li>
                    <li>Experience products in virtual reality</li>
                    <li>Try products in your space with AR</li>
                    <li>Get personalized recommendations</li>
                </ul>
                
                <div style="text-align: center; margin: 30px 0;">
                    <a href="${process.env.SITE_URL || 'http://localhost:3000'}" 
                       style="background-color: #3b82f6; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                        Start Shopping
                    </a>
                </div>
                
                <p style="color: #6b7280; font-size: 14px; text-align: center; margin-top: 30px;">
                    If you have any questions, feel free to contact us at ${process.env.SUPPORT_EMAIL || 'support@xrtechmart.com'}
                </p>
            </div>
        </div>
    `;

    return await sendEmailNotification(userEmail, subject, htmlContent);
}

// Send order confirmation email
async function sendOrderConfirmationEmail(userEmail, userName, orderData) {
    const subject = `Order Confirmation - ${orderData.orderNumber}`;
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
            <div style="background-color: white; padding: 40px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                <h1 style="color: #10b981; text-align: center; margin-bottom: 30px;">Order Confirmed!</h1>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    Hi ${userName},
                </p>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    Thank you for your order! We've received your order and are preparing it for shipment.
                </p>
                
                <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
                    <h3 style="color: #374151; margin-top: 0;">Order Details</h3>
                    <p><strong>Order Number:</strong> ${orderData.orderNumber}</p>
                    <p><strong>Order Date:</strong> ${new Date(orderData.createdAt).toLocaleDateString()}</p>
                    <p><strong>Total:</strong> $${orderData.total}</p>
                </div>
                
                <div style="text-align: center; margin: 30px 0;">
                    <a href="${process.env.SITE_URL || 'http://localhost:3000'}/orders/${orderData.id}" 
                       style="background-color: #3b82f6; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                        View Order Details
                    </a>
                </div>
                
                <p style="color: #6b7280; font-size: 14px; text-align: center; margin-top: 30px;">
                    Questions? Contact us at ${process.env.SUPPORT_EMAIL || 'support@xrtechmart.com'}
                </p>
            </div>
        </div>
    `;

    return await sendEmailNotification(userEmail, subject, htmlContent);
}

// Send notification email
async function sendNotificationEmail(userEmail, userName, notificationData) {
    const subject = `${process.env.SITE_NAME || 'XRTech Mart'} - ${notificationData.title}`;
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
            <div style="background-color: white; padding: 40px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                <h1 style="color: #3b82f6; text-align: center; margin-bottom: 30px;">${notificationData.title}</h1>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    Hi ${userName},
                </p>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    ${notificationData.message}
                </p>
                
                <div style="text-align: center; margin: 30px 0;">
                    <a href="${process.env.SITE_URL || 'http://localhost:3000'}/notifications" 
                       style="background-color: #3b82f6; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                        View All Notifications
                    </a>
                </div>
                
                <p style="color: #6b7280; font-size: 14px; text-align: center; margin-top: 30px;">
                    You can manage your email preferences in your account settings.
                </p>
            </div>
        </div>
    `;

    return await sendEmailNotification(userEmail, subject, htmlContent);
}

// Test email function
async function sendTestEmail(userEmail) {
    const subject = `Test Email from ${process.env.SITE_NAME || 'XRTech Mart'}`;
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
            <div style="background-color: white; padding: 40px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                <h1 style="color: #3b82f6; text-align: center; margin-bottom: 30px;">Test Email</h1>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    This is a test email from ${process.env.SITE_NAME || 'XRTech Mart'}.
                </p>
                
                <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
                    If you received this email, your email configuration is working correctly!
                </p>
                
                <p style="color: #6b7280; font-size: 14px; text-align: center; margin-top: 30px;">
                    Sent at: ${new Date().toLocaleString()}
                </p>
            </div>
        </div>
    `;

    return await sendEmailNotification(userEmail, subject, htmlContent);
}

// ============================================================================
// SUPABASE STORAGE FUNCTIONS
// ============================================================================

// Initialize storage buckets
async function initializeStorageBuckets() {
    if (!supabaseAdmin) {
        console.log('Supabase not configured - skipping storage bucket initialization');
        return;
    }

    try {
        // Define required buckets
        const buckets = [
            { name: 'logos', public: true },
            { name: 'profile-images', public: true },
            { name: 'product-images', public: true },
            { name: 'product-models', public: true },
            { name: 'documents', public: false }
        ];

        for (const bucket of buckets) {
            // Check if bucket exists
            const { data: existingBucket } = await supabaseAdmin.storage.getBucket(bucket.name);
            
            if (!existingBucket) {
                // Create bucket if it doesn't exist
                const { error } = await supabaseAdmin.storage.createBucket(bucket.name, {
                    public: bucket.public,
                    fileSizeLimit: 52428800, // 50MB limit
                    allowedMimeTypes: bucket.name === 'product-models' 
                        ? ['model/gltf-binary', 'model/gltf+json', 'application/octet-stream']
                        : ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
                });

                if (error) {
                    console.error(`Failed to create bucket ${bucket.name}:`, error);
                } else {
                    console.log(`✅ Created storage bucket: ${bucket.name}`);
                }
            } else {
                console.log(`✅ Storage bucket exists: ${bucket.name}`);
            }
        }
    } catch (error) {
        console.error('Error initializing storage buckets:', error);
    }
}

// Upload file to Supabase storage
async function uploadToStorage(bucketName, fileName, fileBuffer, contentType) {
    if (!supabaseAdmin) {
        throw new Error('Supabase not configured');
    }

    try {
        const { data, error } = await supabaseAdmin.storage
            .from(bucketName)
            .upload(fileName, fileBuffer, {
                contentType: contentType,
                upsert: true
            });

        if (error) throw error;

        // Get public URL
        const { data: publicUrlData } = supabaseAdmin.storage
            .from(bucketName)
            .getPublicUrl(fileName);

        return {
            success: true,
            path: data.path,
            publicUrl: publicUrlData.publicUrl
        };
    } catch (error) {
        console.error('Upload error:', error);
        throw error;
    }
}

// Delete file from Supabase storage
async function deleteFromStorage(bucketName, fileName) {
    if (!supabaseAdmin) {
        throw new Error('Supabase not configured');
    }

    try {
        const { error } = await supabaseAdmin.storage
            .from(bucketName)
            .remove([fileName]);

        if (error) throw error;

        return { success: true };
    } catch (error) {
        console.error('Delete error:', error);
        throw error;
    }
}

// Get file URL from Supabase storage
function getStorageUrl(bucketName, fileName) {
    if (!supabaseAdmin) {
        return null;
    }

    const { data } = supabaseAdmin.storage
        .from(bucketName)
        .getPublicUrl(fileName);

    return data.publicUrl;
}

// Upload logo with optimization
async function uploadLogo(fileBuffer, fileName, theme = 'light') {
    try {
        let processedBuffer = fileBuffer;
        
        // Optimize image if Sharp is available
        if (sharp) {
            processedBuffer = await sharp(fileBuffer)
                .resize(200, 200, { fit: 'inside', withoutEnlargement: true })
                .png({ quality: 90 })
                .toBuffer();
        }

        const bucketName = 'logos';
        const storagePath = `${theme}/${fileName}`;
        
        const result = await uploadToStorage(bucketName, storagePath, processedBuffer, 'image/png');
        
        // Update site settings with new logo URL
        if (supabaseAdmin) {
            const settingKey = theme === 'dark' ? 'logo_url_dark' : 'logo_url';
            await supabaseAdmin
                .from('site_settings')
                .upsert([{
                    key: settingKey,
                    value: `"${result.publicUrl}"`,
                    description: `${theme === 'dark' ? 'Dark' : 'Light'} theme logo URL`
                }], { onConflict: 'key' });
        }

        return result;
    } catch (error) {
        console.error('Logo upload error:', error);
        throw error;
    }
}

// Upload profile image
async function uploadProfileImage(userId, fileBuffer, fileName) {
    try {
        let processedBuffer = fileBuffer;
        
        // Optimize image if Sharp is available
        if (sharp) {
            processedBuffer = await sharp(fileBuffer)
                .resize(400, 400, { fit: 'cover' })
                .jpeg({ quality: 85 })
                .toBuffer();
        }

        const bucketName = 'profile-images';
        const storagePath = `${userId}/${fileName}`;
        
        const result = await uploadToStorage(bucketName, storagePath, processedBuffer, 'image/jpeg');
        
        // Update user's avatar_url
        if (supabaseAdmin) {
            await supabaseAdmin
                .from('users')
                .update({ avatar_url: result.publicUrl })
                .eq('id', userId);
        }

        return result;
    } catch (error) {
        console.error('Profile image upload error:', error);
        throw error;
    }
}

// ============================================================================
// MAIN ROUTES
// ============================================================================

// Homepage
app.get('/', async (req, res) => {
    try {
        const products = await getProducts();
        const featuredProducts = products.slice(0, 8); // Get first 8 products as featured

        res.render('index', {
            title: `${res.locals.siteName} - ${res.locals.siteTagline}`,
            featuredProducts: featuredProducts
        });
    } catch (error) {
        console.error('Homepage error:', error);
        res.render('index', {
            title: `${res.locals.siteName} - ${res.locals.siteTagline}`,
            featuredProducts: []
        });
    }
});

// Products page
app.get('/products', async (req, res) => {
    try {
        const products = await getProducts();
        const categories = await getCategories();
        const categoryFilter = req.query.category;
        const priceFilter = req.query.price;

        let filteredProducts = products;
        let selectedCategory = null;
        
        // Apply category filter
        if (categoryFilter) {
            console.log('🔍 Category filter:', categoryFilter);
            console.log('🔍 Available categories:', categories.map(c => c.slug));
            
            // Find category by slug
            selectedCategory = categories.find(c => c.slug === categoryFilter);
            
            filteredProducts = filteredProducts.filter(p => {
                const match = p.category && p.category.slug === categoryFilter;
                if (match) {
                    console.log('✅ Product matches category:', p.name, p.category.slug);
                }
                return match;
            });
            
            console.log(`🔍 Found ${filteredProducts.length} products for category: ${categoryFilter}`);
        }

        // Apply price filter
        if (priceFilter) {
            const [min, max] = priceFilter.split('-').map(p => parseFloat(p));
            filteredProducts = filteredProducts.filter(p => {
                const price = parseFloat(p.price) || 0;
                if (max) {
                    return price >= min && price <= max;
                } else {
                    return price >= min; // For "over X" ranges
                }
            });
        }

        // Calculate dynamic price ranges from all products
        const prices = products.map(p => parseFloat(p.price) || 0).filter(p => p > 0).sort((a, b) => a - b);
        const priceRanges = [];
        
        if (prices.length > 0) {
            const minPrice = Math.floor(prices[0]);
            const maxPrice = Math.ceil(prices[prices.length - 1]);
            
            // Create dynamic ranges based on price distribution
            if (maxPrice <= 50) {
                priceRanges.push(
                    { label: `Under ${res.locals.settings.currency === 'PKR' ? 'Rs 20' : '$20'}`, value: '0-20' },
                    { label: `${res.locals.settings.currency === 'PKR' ? 'Rs 20 - Rs 50' : '$20 - $50'}`, value: '20-50' }
                );
            } else if (maxPrice <= 200) {
                priceRanges.push(
                    { label: `Under ${res.locals.settings.currency === 'PKR' ? 'Rs 50' : '$50'}`, value: '0-50' },
                    { label: `${res.locals.settings.currency === 'PKR' ? 'Rs 50 - Rs 100' : '$50 - $100'}`, value: '50-100' },
                    { label: `${res.locals.settings.currency === 'PKR' ? 'Rs 100 - Rs 200' : '$100 - $200'}`, value: '100-200' }
                );
            } else {
                priceRanges.push(
                    { label: `Under ${res.locals.settings.currency === 'PKR' ? 'Rs 100' : '$100'}`, value: '0-100' },
                    { label: `${res.locals.settings.currency === 'PKR' ? 'Rs 100 - Rs 500' : '$100 - $500'}`, value: '100-500' },
                    { label: `${res.locals.settings.currency === 'PKR' ? 'Rs 500 - Rs 1000' : '$500 - $1000'}`, value: '500-1000' },
                    { label: `Over ${res.locals.settings.currency === 'PKR' ? 'Rs 1000' : '$1000'}`, value: '1000' }
                );
            }
            
            // Always add the "over" range
            if (maxPrice > 50 && maxPrice <= 200) {
                priceRanges.push({ label: `Over ${res.locals.settings.currency === 'PKR' ? 'Rs 200' : '$200'}`, value: '200' });
            } else if (maxPrice <= 50) {
                priceRanges.push({ label: `Over ${res.locals.settings.currency === 'PKR' ? 'Rs 50' : '$50'}`, value: '50' });
            }
        }

        // Set title based on category
        let pageTitle = 'Products - ' + res.locals.siteName;
        if (selectedCategory) {
            pageTitle = `${selectedCategory.name} - ${res.locals.siteName}`;
        }

        res.render('products', {
            title: pageTitle,
            products: filteredProducts,
            categories: categories,
            priceRanges: priceRanges,
            currentCategory: categoryFilter || 'All',
            currentPrice: priceFilter || '',
            currentPage: parseInt(req.query.page) || 1,
            totalPages: 1,
            selectedCategory: selectedCategory
        });
    } catch (error) {
        console.error('Products route error:', error);
        res.status(500).render('error', {
            title: 'Error - ' + res.locals.siteName,
            message: 'Unable to load products',
            error: process.env.NODE_ENV === 'development' ? error : {}
        });
    }
});

// Product detail page
app.get('/product/:id', async (req, res) => {
    try {
        const product = await getProductById(req.params.id);

        if (!product) {
            return res.status(404).render('404', {
                title: 'Product Not Found - ' + res.locals.siteName
            });
        }

        // Get related products (same category or random products)
        const allProducts = await getProducts();
        const relatedProducts = allProducts
            .filter(p => p.id !== product.id) // Exclude current product
            .slice(0, 4); // Get first 4 as related products

        res.render('product-detail', {
            title: `${product.name} - ${res.locals.siteName}`,
            product: product,
            relatedProducts: relatedProducts
        });
    } catch (error) {
        console.error('Product detail error:', error);
        res.status(500).render('error', {
            title: 'Error - ' + res.locals.siteName,
            message: 'Unable to load product',
            error: process.env.NODE_ENV === 'development' ? error : {}
        });
    }
});

// Shopping Cart
app.get('/cart', (req, res) => {
    const cartItems = req.session.cart || [];

    res.render('cart', {
        title: 'Shopping Cart - ' + res.locals.siteName,
        cartItems: cartItems,
        cartTotal: cartItems.reduce((total, item) => total + (item.price * item.quantity), 0)
    });
});

// Add to cart
app.post('/cart/add', async (req, res) => {
    try {
        const { productId, quantity = 1 } = req.body;
        const product = await getProductById(productId);

        if (!product) {
            return res.status(404).json({ error: 'Product not found' });
        }

        if (!req.session.cart) {
            req.session.cart = [];
        }

        const existingItem = req.session.cart.find(item => item.id === productId);

        if (existingItem) {
            existingItem.quantity += parseInt(quantity);
        } else {
            req.session.cart.push({
                id: product.id,
                name: product.name,
                price: product.price,
                image: product.images && product.images[0] ? product.images[0] : '/images/placeholder.jpg',
                quantity: parseInt(quantity)
            });
        }

        res.json({
            success: true,
            message: 'Product added to cart',
            cartCount: req.session.cart.reduce((total, item) => total + item.quantity, 0)
        });
    } catch (error) {
        console.error('Add to cart error:', error);
        res.status(500).json({ error: 'Failed to add product to cart' });
    }
});

// Remove from cart
app.post('/cart/remove', (req, res) => {
    try {
        const { productId, itemId } = req.body;
        const idToRemove = itemId || productId; // Support both parameter names

        if (req.session.cart) {
            req.session.cart = req.session.cart.filter(item => item.id !== idToRemove);
        }

        res.json({ success: true, message: 'Product removed from cart' });
    } catch (error) {
        console.error('Remove from cart error:', error);
        res.status(500).json({ error: 'Failed to remove product from cart' });
    }
});

// Update cart item quantity
app.post('/cart/update', (req, res) => {
    try {
        const { itemId, productId, quantity } = req.body;
        const idToUpdate = itemId || productId; // Support both parameter names
        const newQuantity = parseInt(quantity);

        if (!idToUpdate || !newQuantity || newQuantity < 1) {
            return res.status(400).json({ error: 'Invalid item ID or quantity' });
        }

        if (req.session.cart) {
            const itemIndex = req.session.cart.findIndex(item => item.id === idToUpdate);
            
            if (itemIndex !== -1) {
                req.session.cart[itemIndex].quantity = newQuantity;
                res.json({ 
                    success: true, 
                    message: 'Cart updated successfully',
                    newQuantity: newQuantity
                });
            } else {
                res.status(404).json({ error: 'Item not found in cart' });
            }
        } else {
            res.status(404).json({ error: 'Cart is empty' });
        }
    } catch (error) {
        console.error('Update cart error:', error);
        res.status(500).json({ error: 'Failed to update cart' });
    }
});

// Checkout page
app.get('/checkout', (req, res) => {
    const cartItems = req.session.cart || [];

    if (cartItems.length === 0) {
        req.flash('warning', 'Your cart is empty');
        return res.redirect('/cart');
    }

    res.render('checkout', {
        title: 'Checkout - ' + res.locals.siteName,
        cartItems: cartItems,
        cartTotal: cartItems.reduce((total, item) => total + (item.price * item.quantity), 0)
    });
});

// Process checkout
app.post('/checkout', (req, res) => {
    try {
        // For demo purposes, just clear the cart and redirect to success
        req.session.cart = [];
        req.flash('success', 'Order placed successfully! (Demo Mode)');
        res.redirect('/');
    } catch (error) {
        console.error('Checkout error:', error);
        req.flash('error', 'Checkout failed. Please try again.');
        res.redirect('/checkout');
    }
});

// ============================================================================
// AUTHENTICATION MIDDLEWARE
// ============================================================================

// Authentication middleware
async function requireAuth(req, res, next) {
    if (!req.session.user) {
        req.flash('error', 'Please log in to access this page');
        return res.redirect('/login');
    }

    // Check if user has valid Supabase Auth session (for non-demo users)
    if (req.session.authData && !req.session.user.isDemoUser && supabaseAdmin) {
        try {
            // Check if access token is expired
            const now = new Date().getTime();
            const expiresAt = new Date(req.session.user.expires_at).getTime();
            
            if (now >= expiresAt) {
                // Try to refresh the token
                const { data, error } = await supabaseAdmin.auth.refreshSession({
                    refresh_token: req.session.user.refresh_token
                });

                if (error) {
                    console.error('Token refresh error:', error);
                    req.session.destroy(() => {
                        req.flash('error', 'Your session has expired. Please log in again.');
                        res.redirect('/login');
                    });
                    return;
                }

                // Update session with new tokens
                req.session.user.access_token = data.session.access_token;
                req.session.user.refresh_token = data.session.refresh_token;
                req.session.user.expires_at = data.session.expires_at;
                req.session.authData = data;
            }
        } catch (error) {
            console.error('Session validation error:', error);
            req.session.destroy(() => {
                req.flash('error', 'Session validation failed. Please log in again.');
                res.redirect('/login');
            });
            return;
        }
    }

    next();
}

// Admin authentication middleware
async function requireAdmin(req, res, next) {
    console.log('🔍 requireAdmin middleware hit:', req.method, req.path);
    console.log('🔍 Session user:', req.session.user ? req.session.user.email : 'No user');
    console.log('🔍 Request body keys:', Object.keys(req.body || {}));
    
    if (!req.session.user) {
        console.log('❌ No user in session, redirecting to login');
        req.flash('error', 'Please log in to access this page');
        return res.redirect('/login');
    }

    if (req.session.user.role !== 'admin' && req.session.user.role !== 'super_admin') {
        req.flash('error', 'Admin access required');
        return res.redirect('/login');
    }

    // Check session validity for non-demo users
    if (req.session.authData && !req.session.user.isDemoUser && supabaseAdmin) {
        try {
            const now = new Date().getTime();
            const expiresAt = new Date(req.session.user.expires_at).getTime();
            
            if (now >= expiresAt) {
                const { data, error } = await supabaseAdmin.auth.refreshSession({
                    refresh_token: req.session.user.refresh_token
                });

                if (error) {
                    console.error('Admin token refresh error:', error);
                    req.session.destroy(() => {
                        req.flash('error', 'Your session has expired. Please log in again.');
                        res.redirect('/login');
                    });
                    return;
                }

                req.session.user.access_token = data.session.access_token;
                req.session.user.refresh_token = data.session.refresh_token;
                req.session.user.expires_at = data.session.expires_at;
                req.session.authData = data;
            }
        } catch (error) {
            console.error('Admin session validation error:', error);
            req.session.destroy(() => {
                req.flash('error', 'Session validation failed. Please log in again.');
                res.redirect('/login');
            });
            return;
        }
    }

    next();
}

// Super admin authentication middleware
async function requireSuperAdmin(req, res, next) {
    if (!req.session.user) {
        req.flash('error', 'Please log in to access this page');
        return res.redirect('/login');
    }

    if (req.session.user.role !== 'super_admin') {
        req.flash('error', 'Super admin access required');
        return res.redirect('/login');
    }

    // Check session validity for non-demo users
    if (req.session.authData && !req.session.user.isDemoUser && supabaseAdmin) {
        try {
            const now = new Date().getTime();
            const expiresAt = new Date(req.session.user.expires_at).getTime();
            
            if (now >= expiresAt) {
                const { data, error } = await supabaseAdmin.auth.refreshSession({
                    refresh_token: req.session.user.refresh_token
                });

                if (error) {
                    console.error('Super admin token refresh error:', error);
                    req.session.destroy(() => {
                        req.flash('error', 'Your session has expired. Please log in again.');
                        res.redirect('/login');
                    });
                    return;
                }

                req.session.user.access_token = data.session.access_token;
                req.session.user.refresh_token = data.session.refresh_token;
                req.session.user.expires_at = data.session.expires_at;
                req.session.authData = data;
            }
        } catch (error) {
            console.error('Super admin session validation error:', error);
            req.session.destroy(() => {
                req.flash('error', 'Session validation failed. Please log in again.');
                res.redirect('/login');
            });
            return;
        }
    }

    next();
}

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

// Login page
app.get('/login', (req, res) => {
    if (req.session.user) {
        return res.redirect('/dashboard');
    }

    res.render('login', {
        title: 'Login - ' + res.locals.siteName
    });
});

// Login process
app.post('/login', authLimiter, async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            req.flash('error', 'Email and password are required');
            return res.redirect('/login');
        }

        let user = null;
        let authData = null;

        if (supabaseAdmin) {
            try {
                // Use Supabase Auth for authentication
                const { data, error } = await supabaseAdmin.auth.signInWithPassword({
                    email: email.toLowerCase().trim(),
                    password: password
                });

                if (error) {
                    console.error('Supabase auth error:', error);
                    // Check for specific error types
                    if (error.message.includes('Invalid login credentials') || 
                        error.message.includes('Email not confirmed')) {
                        req.flash('error', 'Invalid email or password');
                    } else {
                        req.flash('error', 'Login failed. Please try again.');
                    }
                    return res.redirect('/login');
                }

                if (data.user) {
                    authData = data;
                    
                    // Get user profile from database
                    const { data: userProfile, error: profileError } = await supabaseAdmin
                        .from('users')
                        .select('id, email, full_name, role, avatar_url, last_login')
                        .eq('id', data.user.id)
                        .single();

                    if (profileError) {
                        console.error('User profile fetch error:', profileError);
                        req.flash('error', 'Unable to load user profile');
                        return res.redirect('/login');
                    }

                    user = {
                        id: userProfile.id,
                        email: userProfile.email,
                        full_name: userProfile.full_name,
                        role: userProfile.role,
                        avatar_url: userProfile.avatar_url,
                        access_token: data.session.access_token,
                        refresh_token: data.session.refresh_token,
                        expires_at: data.session.expires_at
                    };

                    // Update last login
                    await supabaseAdmin
                        .from('users')
                        .update({ last_login: new Date().toISOString() })
                        .eq('id', data.user.id);
                }
            } catch (authError) {
                console.error('Authentication error:', authError);
                req.flash('error', 'Login failed. Please try again.');
                return res.redirect('/login');
            }
        }

        // Demo credentials fallback (only in development)
        if (!user && process.env.NODE_ENV === 'development') {
            // Demo admin login
            if (email === (process.env.ADMIN_EMAIL || 'admin@xrtechmart.com') &&
                password === (process.env.ADMIN_PASSWORD || 'admin123')) {

                user = {
                    id: 'demo-admin-1',
                    email: email,
                    full_name: 'Demo Admin User',
                    role: 'admin',
                    isDemoUser: true
                };
            }
            // Demo user login
            else if (email === 'user@demo.com' && password === 'demo123') {
                user = {
                    id: 'demo-user-2',
                    email: email,
                    full_name: 'Demo User',
                    role: 'customer',
                    isDemoUser: true
                };
            }
        }

        if (user) {
            req.session.user = user;
            req.session.authData = authData; // Store auth data for session management
            req.flash('success', `Welcome back, ${user.full_name}!`);

            // Redirect based on role
            if (user.role === 'admin' || user.role === 'super_admin') {
                return res.redirect('/admin');
            } else {
                return res.redirect('/dashboard');
            }
        } else {
            req.flash('error', 'Invalid email or password');
            res.redirect('/login');
        }

    } catch (error) {
        console.error('Login error:', error);
        req.flash('error', 'Login failed. Please try again.');
        res.redirect('/login');
    }
});

// Signup page
app.get('/signup', (req, res) => {
    if (req.session.user) {
        return res.redirect('/dashboard');
    }

    res.render('signup', {
        title: 'Sign Up - ' + res.locals.siteName
    });
});

// Signup process (customers only)
app.post('/signup', authLimiter, async (req, res) => {
    try {
        const { full_name, email, password, confirm_password } = req.body;

        // Validation
        if (!full_name || !email || !password || !confirm_password) {
            req.flash('error', 'All fields are required');
            return res.redirect('/signup');
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            req.flash('error', 'Please enter a valid email address');
            return res.redirect('/signup');
        }

        if (password !== confirm_password) {
            req.flash('error', 'Passwords do not match');
            return res.redirect('/signup');
        }

        if (password.length < 6) {
            req.flash('error', 'Password must be at least 6 characters long');
            return res.redirect('/signup');
        }

        if (supabaseAdmin) {
            try {
                // Use Supabase Auth to create user
                const { data, error } = await supabaseAdmin.auth.signUp({
                    email: email.toLowerCase().trim(),
                    password: password,
                    options: {
                        emailRedirectTo: `${process.env.SITE_URL || 'http://localhost:3000'}/login`,
                        data: {
                            full_name: full_name.trim()
                        }
                    }
                });

                if (error) {
                    console.error('Supabase signup error:', error);
                    
                    // Handle specific errors
                    if (error.message.includes('User already registered') || error.message.includes('already been registered')) {
                        req.flash('error', 'An account with this email already exists');
                    } else if (error.message.includes('Password should be at least 6 characters')) {
                        req.flash('error', 'Password must be at least 6 characters long');
                    } else if (error.message.includes('Invalid email') || error.message.includes('email_address_invalid')) {
                        req.flash('error', 'Please enter a valid email address');
                    } else if (error.message.includes('signup_disabled')) {
                        req.flash('error', 'New account registration is currently disabled');
                    } else {
                        req.flash('error', `Signup failed: ${error.message}`);
                    }
                    return res.redirect('/signup');
                }

                if (data.user) {
                    // Create user profile in users table
                    const { data: userProfile, error: profileError } = await supabaseAdmin
                        .from('users')
                        .insert([{
                            id: data.user.id,
                            full_name: full_name.trim(),
                            email: email.toLowerCase().trim(),
                            role: 'customer', // Always customer for public signup
                            created_at: new Date().toISOString()
                        }])
                        .select()
                        .single();

                    if (profileError) {
                        console.error('User profile creation error:', profileError);
                        // Clean up auth user if profile creation fails
                        try {
                            await supabaseAdmin.auth.admin.deleteUser(data.user.id);
                        } catch (cleanupError) {
                            console.error('Cleanup error:', cleanupError);
                        }
                        req.flash('error', 'Failed to create account. Please try again.');
                        return res.redirect('/signup');
                    }

                    // Send welcome email
                    try {
                        await sendWelcomeEmail(userProfile.email, userProfile.full_name);
                        console.log('Welcome email sent to:', userProfile.email);
                    } catch (emailError) {
                        console.log('Welcome email failed:', emailError.message);
                        // Don't fail the signup process if email fails
                    }

                    // Create welcome notification
                    try {
                        await createNotification(
                            userProfile.id,
                            'Welcome to XRTech Mart!',
                            'Thank you for joining us! Explore our VR/AR shopping experience and discover amazing products.',
                            'success',
                            false // Don't send email notification since we just sent welcome email
                        );
                    } catch (notificationError) {
                        console.log('Welcome notification failed:', notificationError.message);
                    }

                    // Check if email confirmation is required
                    if (data.user.email_confirmed_at) {
                        req.flash('success', 'Account created successfully! Please log in.');
                    } else {
                        req.flash('success', 'Account created successfully! Please check your email to confirm your account before logging in.');
                    }
                    
                    res.redirect('/login');
                } else {
                    req.flash('error', 'Failed to create account. Please try again.');
                    res.redirect('/signup');
                }

            } catch (dbError) {
                console.error('Signup error:', dbError);
                req.flash('error', 'Failed to create account. Please try again.');
                res.redirect('/signup');
            }
        } else {
            // Demo mode fallback
            req.flash('success', 'Account created successfully! Please log in. (Demo Mode)');
            res.redirect('/login');
        }

    } catch (error) {
        console.error('Signup error:', error);
        req.flash('error', 'Signup failed. Please try again.');
        res.redirect('/signup');
    }
});

// Forgot password page
app.get('/forgot-password', (req, res) => {
    if (req.session.user) {
        return res.redirect('/dashboard');
    }

    res.render('forgot-password', {
        title: 'Forgot Password - ' + res.locals.siteName
    });
});

// Forgot password process
app.post('/forgot-password', authLimiter, async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            req.flash('error', 'Email is required');
            return res.redirect('/forgot-password');
        }

        if (supabaseAdmin) {
            const { error } = await supabaseAdmin.auth.resetPasswordForEmail(email, {
                redirectTo: `${process.env.SITE_URL || 'http://localhost:3000'}/reset-password`
            });

            if (error) {
                console.error('Password reset error:', error);
                req.flash('error', 'Failed to send reset email. Please try again.');
                return res.redirect('/forgot-password');
            }

            req.flash('success', 'Password reset instructions have been sent to your email.');
            res.redirect('/login');
        } else {
            req.flash('success', 'Password reset instructions have been sent to your email. (Demo Mode)');
            res.redirect('/login');
        }
    } catch (error) {
        console.error('Forgot password error:', error);
        req.flash('error', 'Failed to send reset email. Please try again.');
        res.redirect('/forgot-password');
    }
});

// Reset password page
app.get('/reset-password', (req, res) => {
    if (req.session.user) {
        return res.redirect('/dashboard');
    }

    const { access_token, refresh_token } = req.query;

    if (!access_token || !refresh_token) {
        req.flash('error', 'Invalid reset link. Please request a new password reset.');
        return res.redirect('/forgot-password');
    }

    res.render('reset-password', {
        title: 'Reset Password - ' + res.locals.siteName,
        access_token,
        refresh_token
    });
});

// Reset password process
app.post('/reset-password', authLimiter, async (req, res) => {
    try {
        const { password, confirm_password, access_token, refresh_token } = req.body;

        if (!password || !confirm_password) {
            req.flash('error', 'All fields are required');
            return res.redirect('/reset-password');
        }

        if (password !== confirm_password) {
            req.flash('error', 'Passwords do not match');
            return res.redirect('/reset-password');
        }

        if (password.length < 6) {
            req.flash('error', 'Password must be at least 6 characters long');
            return res.redirect('/reset-password');
        }

        if (supabaseAdmin) {
            // Set the session for password update
            const { error: sessionError } = await supabaseAdmin.auth.setSession({
                access_token,
                refresh_token
            });

            if (sessionError) {
                console.error('Session error:', sessionError);
                req.flash('error', 'Invalid reset link. Please request a new password reset.');
                return res.redirect('/forgot-password');
            }

            // Update password
            const { error } = await supabaseAdmin.auth.updateUser({
                password: password
            });

            if (error) {
                console.error('Password update error:', error);
                req.flash('error', 'Failed to update password. Please try again.');
                return res.redirect('/reset-password');
            }

            req.flash('success', 'Password updated successfully! Please log in with your new password.');
            res.redirect('/login');
        } else {
            req.flash('success', 'Password updated successfully! Please log in with your new password. (Demo Mode)');
            res.redirect('/login');
        }
    } catch (error) {
        console.error('Reset password error:', error);
        req.flash('error', 'Failed to update password. Please try again.');
        res.redirect('/reset-password');
    }
});

// Logout
app.get('/logout', async (req, res) => {
    try {
        // Sign out from Supabase Auth if we have auth data
        if (req.session.authData && supabaseAdmin) {
            try {
                await supabaseAdmin.auth.signOut();
            } catch (authError) {
                console.error('Supabase auth logout error:', authError);
                // Continue with session destruction even if Supabase logout fails
            }
        }

        // Destroy the session
        req.session.destroy((err) => {
            if (err) {
                console.error('Session destroy error:', err);
                req.flash('error', 'Logout failed. Please try again.');
                return res.redirect('/dashboard');
            }
            
            // Clear any remaining cookies
            res.clearCookie('connect.sid');
            
            // Redirect to home page
            res.redirect('/');
        });
    } catch (error) {
        console.error('Logout error:', error);
        req.flash('error', 'Logout failed. Please try again.');
        res.redirect('/dashboard');
    }
});

// Dashboard
app.get('/dashboard', requireAuth, (req, res) => {
    res.render('dashboard', {
        title: 'Dashboard - ' + res.locals.siteName,
        orders: [] // Demo empty orders
    });
});

// Notifications page
app.get('/notifications', requireAuth, async (req, res) => {
    try {
        const notifications = await getUserNotifications(req.session.user.id);
        
        res.render('notifications', {
            title: 'Notifications - ' + res.locals.siteName,
            notifications: notifications
        });
    } catch (error) {
        console.error('Notifications page error:', error);
        res.render('notifications', {
            title: 'Notifications - ' + res.locals.siteName,
            notifications: []
        });
    }
});

// ============================================================================
// ADMIN MANAGEMENT ROUTES (Super Admin Only)
// ============================================================================

// Admin Management Page
app.get('/admin/manage-admins', requireSuperAdmin, async (req, res) => {
    try {
        // Get all admin users
        const { data: adminUsers, error } = await supabaseAdmin
            .from('users')
            .select('id, email, full_name, role, created_at, last_login')
            .in('role', ['admin', 'super_admin'])
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching admin users:', error);
            req.flash('error', 'Failed to load admin users');
            return res.redirect('/admin');
        }

        res.render('admin/manage-admins', {
            title: 'Manage Admins - ' + res.locals.siteName,
            adminUsers: adminUsers || [],
            user: req.session.user
        });
    } catch (error) {
        console.error('Admin management page error:', error);
        req.flash('error', 'Failed to load admin management page');
        res.redirect('/admin');
    }
});

// Create Admin Form
app.get('/admin/create-admin', requireSuperAdmin, (req, res) => {
    res.render('admin/create-admin', {
        title: 'Create Admin - ' + res.locals.siteName,
        user: req.session.user
    });
});

// Create Admin Process
app.post('/admin/create-admin', requireSuperAdmin, async (req, res) => {
    try {
        const { full_name, email, password, role } = req.body;

        // Validation
        if (!full_name || !email || !password || !role) {
            req.flash('error', 'All fields are required');
            return res.redirect('/admin/create-admin');
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            req.flash('error', 'Please enter a valid email address');
            return res.redirect('/admin/create-admin');
        }

        // Role validation
        if (!['admin', 'super_admin'].includes(role)) {
            req.flash('error', 'Invalid role selected');
            return res.redirect('/admin/create-admin');
        }

        // Password validation
        if (password.length < 8) {
            req.flash('error', 'Password must be at least 8 characters long');
            return res.redirect('/admin/create-admin');
        }

        // Only super admin can create other super admins
        if (role === 'super_admin' && req.session.user.role !== 'super_admin') {
            req.flash('error', 'Only Super Admin can create other Super Admins');
            return res.redirect('/admin/create-admin');
        }

        // Check if user already exists
        const { data: existingUser } = await supabaseAdmin
            .from('users')
            .select('id')
            .eq('email', email.toLowerCase().trim())
            .single();

        if (existingUser) {
            req.flash('error', 'An account with this email already exists');
            return res.redirect('/admin/create-admin');
        }

        // Create auth user
        const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: email.toLowerCase().trim(),
            password: password,
            email_confirm: true,
            user_metadata: {
                full_name: full_name.trim()
            }
        });

        if (authError) {
            console.error('Admin auth user creation error:', authError);
            req.flash('error', `Failed to create admin account: ${authError.message}`);
            return res.redirect('/admin/create-admin');
        }

        // Create profile
        const { data: profile, error: profileError } = await supabaseAdmin
            .from('users')
            .insert([{
                id: authUser.user.id,
                full_name: full_name.trim(),
                email: email.toLowerCase().trim(),
                role: role,
                created_at: new Date().toISOString()
            }])
            .select()
            .single();

        if (profileError) {
            console.error('Admin profile creation error:', profileError);
            // Clean up auth user
            await supabaseAdmin.auth.admin.deleteUser(authUser.user.id);
            req.flash('error', 'Failed to create admin profile. Please try again.');
            return res.redirect('/admin/create-admin');
        }

        // Send welcome email to new admin
        try {
            await sendWelcomeEmail(profile.email, profile.full_name, true); // true for admin
            console.log('Admin welcome email sent to:', profile.email);
        } catch (emailError) {
            console.log('Admin welcome email failed:', emailError.message);
        }

        // Create notification for new admin
        try {
            await createNotification(
                profile.id,
                'Welcome to XRTech Mart Admin!',
                `You have been granted ${role} access to the XRTech Mart admin panel. Please review your permissions and change your password.`,
                'info',
                false
            );
        } catch (notificationError) {
            console.log('Admin notification failed:', notificationError.message);
        }

        req.flash('success', `${role.charAt(0).toUpperCase() + role.slice(1)} account created successfully!`);
        res.redirect('/admin/manage-admins');

    } catch (error) {
        console.error('Admin creation error:', error);
        req.flash('error', 'Failed to create admin account. Please try again.');
        res.redirect('/admin/create-admin');
    }
});

// Delete Admin
app.post('/admin/delete-admin/:id', requireSuperAdmin, async (req, res) => {
    try {
        const adminId = req.params.id;

        // Prevent super admin from deleting themselves
        if (adminId === req.session.user.id) {
            req.flash('error', 'You cannot delete your own account');
            return res.redirect('/admin/manage-admins');
        }

        // Get admin user details
        const { data: adminUser, error: fetchError } = await supabaseAdmin
            .from('users')
            .select('id, email, role')
            .eq('id', adminId)
            .single();

        if (fetchError || !adminUser) {
            req.flash('error', 'Admin user not found');
            return res.redirect('/admin/manage-admins');
        }

        // Delete from auth
        const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(adminId);
        if (authError) {
            console.error('Auth user deletion error:', authError);
            req.flash('error', 'Failed to delete admin account from authentication');
            return res.redirect('/admin/manage-admins');
        }

        // Delete from users table (cascading should handle this, but let's be explicit)
        const { error: profileError } = await supabaseAdmin
            .from('users')
            .delete()
            .eq('id', adminId);

        if (profileError) {
            console.error('Profile deletion error:', profileError);
            // Auth user already deleted, so just log the error
            console.log('Profile deletion failed but auth user was deleted');
        }

        req.flash('success', `Admin account ${adminUser.email} deleted successfully`);
        res.redirect('/admin/manage-admins');

    } catch (error) {
        console.error('Admin deletion error:', error);
        req.flash('error', 'Failed to delete admin account. Please try again.');
        res.redirect('/admin/manage-admins');
    }
});

// Update Admin Role
app.post('/admin/update-admin-role/:id', requireSuperAdmin, async (req, res) => {
    try {
        const adminId = req.params.id;
        const { role } = req.body;

        // Validation
        if (!['admin', 'super_admin'].includes(role)) {
            req.flash('error', 'Invalid role selected');
            return res.redirect('/admin/manage-admins');
        }

        // Prevent super admin from changing their own role
        if (adminId === req.session.user.id) {
            req.flash('error', 'You cannot change your own role');
            return res.redirect('/admin/manage-admins');
        }

        // Update role
        const { data, error } = await supabaseAdmin
            .from('users')
            .update({ role: role })
            .eq('id', adminId)
            .select('email')
            .single();

        if (error) {
            console.error('Role update error:', error);
            req.flash('error', 'Failed to update admin role');
            return res.redirect('/admin/manage-admins');
        }

        // Create notification for role change
        try {
            await createNotification(
                adminId,
                'Role Updated',
                `Your role has been updated to ${role} by ${req.session.user.full_name}.`,
                'info',
                false
            );
        } catch (notificationError) {
            console.log('Role change notification failed:', notificationError.message);
        }

        req.flash('success', `Role updated to ${role} for ${data.email}`);
        res.redirect('/admin/manage-admins');

    } catch (error) {
        console.error('Role update error:', error);
        req.flash('error', 'Failed to update admin role. Please try again.');
        res.redirect('/admin/manage-admins');
    }
});

// ============================================================================
// XR EXPERIENCE ROUTES
// ============================================================================

// VR Store
app.get('/vr-store', (req, res) => {
    res.render('vr-store', {
        title: `VR Store - ${res.locals.siteName}`
    });
});

// AR Experience
app.get('/ar-experience', (req, res) => {
    res.render('ar-experience', {
        title: `AR Experience - ${res.locals.siteName}`
    });
});

// ============================================================================
// API ROUTES
// ============================================================================

// API: Get products
app.get('/api/products', async (req, res) => {
    try {
        const products = await getProducts();

        // Apply filters
        let filteredProducts = products;

        if (req.query.vr_ready === 'true') {
            filteredProducts = filteredProducts.filter(p => p.vr_ready);
        }

        if (req.query.ar_ready === 'true') {
            filteredProducts = filteredProducts.filter(p => p.ar_ready);
        }

        if (req.query.limit) {
            filteredProducts = filteredProducts.slice(0, parseInt(req.query.limit));
        }

        res.json(filteredProducts);
    } catch (error) {
        console.error('API products error:', error);
        res.status(500).json({ error: 'Failed to fetch products' });
    }
});

// API: Get single product
app.get('/api/product/:id', async (req, res) => {
    try {
        const product = await getProductById(req.params.id);

        if (!product) {
            return res.status(404).json({ error: 'Product not found' });
        }

        res.json(product);
    } catch (error) {
        console.error('API product error:', error);
        res.status(500).json({ error: 'Failed to fetch product' });
    }
});

// API: Get notifications
app.get('/api/notifications', requireAuth, async (req, res) => {
    try {
        const notifications = await getUserNotifications(req.session.user.id);
        const unreadCount = notifications.filter(n => !n.read).length;

        res.json({
            notifications: notifications.slice(0, 10), // Only return latest 10
            unreadCount: unreadCount
        });
    } catch (error) {
        console.error('API notifications error:', error);
        res.status(500).json({ error: 'Failed to fetch notifications' });
    }
});

// API: Mark notification as read
app.post('/api/notifications/:id/read', requireAuth, async (req, res) => {
    try {
        await markNotificationAsRead(req.params.id, req.session.user.id);
        res.json({ success: true });
    } catch (error) {
        console.error('API notification read error:', error);
        res.status(500).json({ error: 'Failed to mark notification as read' });
    }
});

// ============================================================================
// DEBUG MIDDLEWARE FOR ADMIN ROUTES
// ============================================================================

// Add debug middleware for all admin routes
app.use('/admin*', (req, res, next) => {
    console.log('🔍 Admin route accessed:', req.method, req.originalUrl);
    console.log('🔍 Content-Type:', req.get('Content-Type'));
    console.log('🔍 Body size:', JSON.stringify(req.body || {}).length);
    next();
});

// ============================================================================
// ADMIN ROUTES (Basic)
// ============================================================================

// Admin dashboard
app.get('/admin', requireAdmin, async (req, res) => {

    try {
        // Get products for admin dashboard
        const products = await getProducts(true); // Admin view: show all products
        const recentProducts = products.slice(0, 5); // Get 5 most recent products

        // Calculate some basic stats
        const stats = {
            totalProducts: products.length,
            totalOrders: 0,
            totalUsers: 1,
            totalRevenue: 0,
            activeProducts: products.filter(p => p.status === 'active').length,
            draftProducts: products.filter(p => p.status === 'draft').length,
            vrReadyProducts: products.filter(p => p.vr_ready).length,
            arReadyProducts: products.filter(p => p.ar_ready).length
        };

        res.render('admin/dashboard', {
            title: 'Admin Dashboard - ' + res.locals.siteName,
            stats: stats,
            recentProducts: recentProducts,
            recentOrders: [], // Empty for demo
            currentPage: 'dashboard'
        });
    } catch (error) {
        console.error('Admin dashboard error:', error);
        res.status(500).render('error', {
            title: 'Error - ' + res.locals.siteName,
            message: 'Unable to load admin dashboard',
            error: process.env.NODE_ENV === 'development' ? error : {}
        });
    }
});

// Admin products page
app.get('/admin/products', requireAdmin, async (req, res) => {

    try {
        let products = await getProducts(true); // Admin view: show all products
        const filters = req.query || {};

        // Apply filters
        if (filters.search) {
            const searchTerm = filters.search.toLowerCase();
            products = products.filter(p =>
                (p.name && p.name.toLowerCase().includes(searchTerm)) ||
                (p.description && p.description.toLowerCase().includes(searchTerm))
            );
        }

        if (filters.status) {
            products = products.filter(p => p.status === filters.status);
        }

        // Calculate stats for products page (use original unfiltered data for stats)
        const allProducts = await getProducts(true);
        const stats = {
            totalProducts: allProducts.length,
            activeProducts: allProducts.filter(p => p.status === 'active').length,
            draftProducts: allProducts.filter(p => p.status === 'draft').length,
            inactiveProducts: allProducts.filter(p => p.status === 'inactive').length,
            vrReadyProducts: allProducts.filter(p => p.vr_ready).length,
            arReadyProducts: allProducts.filter(p => p.ar_ready).length
        };

        res.render('admin/products', {
            title: 'Products Management - ' + res.locals.siteName,
            products: products,
            stats: stats,
            totalProducts: products.length, // For backward compatibility
            currentPage: 'products',
            filters: filters // Add filters for form values
        });
    } catch (error) {
        console.error('Admin products error:', error);
        res.status(500).render('error', {
            title: 'Error - ' + res.locals.siteName,
            message: 'Unable to load products',
            error: process.env.NODE_ENV === 'development' ? error : {}
        });
    }
});

// Admin orders page
app.get('/admin/orders', requireAdmin, (req, res) => {

    // Demo orders data
    const orders = [];

    const stats = {
        totalOrders: orders.length,
        pendingOrders: orders.filter(o => o.status === 'pending').length,
        completedOrders: orders.filter(o => o.status === 'completed').length,
        totalRevenue: orders.reduce((sum, o) => sum + (o.total || 0), 0)
    };

    res.render('admin/orders', {
        title: 'Orders Management - ' + res.locals.siteName,
        orders: orders,
        stats: stats,
        currentPage: 'orders'
    });
});

// Admin users page
app.get('/admin/users', requireAdmin, async (req, res) => {

    try {
        let users = [];

        if (supabaseAdmin) {
            const { data, error } = await supabaseAdmin
                .from('users')
                .select('id, full_name, email, role, created_at, last_login')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Users fetch error:', error);
                // Fall back to demo data if error
                users = [
                    {
                        id: '1',
                        full_name: 'Admin User',
                        email: 'admin@xrtechmart.com',
                        role: 'admin',
                        created_at: new Date(),
                        last_login: new Date()
                    }
                ];
            } else {
                users = data || [];
            }
        } else {
            // Demo users data when no database
            users = [
                {
                    id: '1',
                    full_name: 'Admin User',
                    email: 'admin@xrtechmart.com',
                    role: 'admin',
                    created_at: new Date(),
                    last_login: new Date()
                }
            ];
        }

        const stats = {
            totalUsers: users.length,
            adminUsers: users.filter(u => u.role === 'admin').length,
            customerUsers: users.filter(u => u.role === 'customer').length,
            superAdminUsers: users.filter(u => u.role === 'super_admin').length,
            activeUsers: users.length
        };

        res.render('admin/users', {
            title: 'Users Management - ' + res.locals.siteName,
            users: users,
            stats: stats,
            currentPage: 'users'
        });
    } catch (error) {
        console.error('Admin users error:', error);
        req.flash('error', 'Unable to load users');
        res.redirect('/admin');
    }
});

// New user page
app.get('/admin/users/new', requireAdmin, (req, res) => {

    res.render('admin/user-form', {
        title: 'Add New User - ' + res.locals.siteName,
        user: null,
        isEditing: false,
        currentPage: 'users',
        currentUserRole: req.session.user.role
    });
});

// Create new user
app.post('/admin/users', requireAdmin, async (req, res) => {

    try {
        const { full_name, email, password, role } = req.body;

        if (!full_name || !email || !password || !role) {
            req.flash('error', 'All fields are required');
            return res.redirect('/admin/users/new');
        }

        // Security: Only super_admin can create super_admin users
        if (role === 'super_admin' && req.session.user.role !== 'super_admin') {
            req.flash('error', 'Only super administrators can create super admin accounts');
            return res.redirect('/admin/users/new');
        }

        // Security: Validate role is allowed
        if (!['customer', 'admin', 'super_admin'].includes(role)) {
            req.flash('error', 'Invalid user role');
            return res.redirect('/admin/users/new');
        }

        if (supabaseAdmin) {
            // Hash password
            const bcrypt = require('bcryptjs');
            const hashedPassword = await bcrypt.hash(password, 10);

            const { data, error } = await supabaseAdmin
                .from('users')
                .insert([{
                    full_name: full_name.trim(),
                    email: email.toLowerCase().trim(),
                    password: hashedPassword,
                    role: role,
                    created_at: new Date().toISOString()
                }])
                .select()
                .single();

            if (error) {
                console.error('User creation error:', error);
                req.flash('error', `Failed to create user: ${error.message}`);
            } else {
                req.flash('success', 'User created successfully!');
            }
        } else {
            req.flash('success', 'User created successfully! (Demo mode)');
        }
    } catch (error) {
        console.error('Create user error:', error);
        req.flash('error', 'Failed to create user');
    }

    res.redirect('/admin/users');
});

// Edit user page
app.get('/admin/users/:id/edit', requireAdmin, async (req, res) => {

    try {
        let user = null;

        if (supabaseAdmin) {
            const { data, error } = await supabaseAdmin
                .from('users')
                .select('id, full_name, email, role, created_at')
                .eq('id', req.params.id)
                .single();

            if (error) {
                console.error('User fetch error:', error);
                req.flash('error', 'User not found');
                return res.redirect('/admin/users');
            }
            user = data;
        } else {
            // Demo user data
            user = {
                id: req.params.id,
                full_name: 'Demo User',
                email: 'demo@example.com',
                role: 'customer'
            };
        }

        res.render('admin/user-form', {
            title: 'Edit User - ' + res.locals.siteName,
            user: user,
            isEditing: true,
            currentPage: 'users',
            currentUserRole: req.session.user.role
        });
    } catch (error) {
        console.error('Edit user error:', error);
        req.flash('error', 'Unable to load user for editing');
        res.redirect('/admin/users');
    }
});

// Update user
app.post('/admin/users/:id', async (req, res) => {
    return await updateUserHandler(req, res);
});

app.put('/admin/users/:id', requireAdmin, async (req, res) => {
    return await updateUserHandler(req, res);
});

async function updateUserHandler(req, res) {
    // Auth check handled by middleware

    try {
        const { full_name, email, role, password } = req.body;

        if (!full_name || !email || !role) {
            req.flash('error', 'Name, email and role are required');
            return res.redirect(`/admin/users/${req.params.id}/edit`);
        }

        let updateData = {
            full_name: full_name.trim(),
            email: email.toLowerCase().trim(),
            role: role,
            updated_at: new Date().toISOString()
        };

        // Only update password if provided
        if (password && password.trim()) {
            const bcrypt = require('bcryptjs');
            updateData.password = await bcrypt.hash(password.trim(), 10);
        }

        if (supabaseAdmin) {
            const { data, error } = await supabaseAdmin
                .from('users')
                .update(updateData)
                .eq('id', req.params.id)
                .select()
                .single();

            if (error) {
                console.error('User update error:', error);
                req.flash('error', `Failed to update user: ${error.message}`);
            } else {
                req.flash('success', 'User updated successfully!');
            }
        } else {
            req.flash('success', 'User updated successfully! (Demo mode)');
        }
    } catch (error) {
        console.error('Update user error:', error);
        req.flash('error', 'Failed to update user');
    }

    res.redirect('/admin/users');
}

// Delete user
app.delete('/admin/users/:id', requireAdmin, async (req, res) => {

    try {
        if (supabaseAdmin) {
            const { error } = await supabaseAdmin
                .from('users')
                .delete()
                .eq('id', req.params.id);

            if (error) {
                console.error('User deletion error:', error);
                return res.status(500).json({ error: `Failed to delete user: ${error.message}` });
            }

            res.json({ success: true, message: 'User deleted successfully!' });
        } else {
            res.json({ success: true, message: 'User deleted successfully!' });
        }
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ error: 'Failed to delete user' });
    }
});

// Admin settings page
app.get('/admin/settings', requireAdmin, async (req, res) => {

    try {
        // Get settings from database or use defaults
        let settings = {
            site_name: 'XRTech Mart',
            site_tagline: 'Your VR/AR Shopping Experience',
            site_description: 'Experience the future of online shopping with our VR/AR enhanced grocery store.',
            contact_email: 'admin@xrtechmart.com',
            support_phone: '+92-XXX-XXXXXXX',
            logo_url: '/images/logo.png',
            enable_vr: true,
            enable_ar: true,
            enable_3d: true,
            currency: 'PKR', // Default to PKR for Pakistan
            timezone: 'Asia/Karachi', // Default to Pakistan timezone
            tax_rate: 0.17, // 17% GST in Pakistan
            shipping_fee: 200, // PKR 200 shipping
            enable_reviews: true,
            enable_wishlist: true,
            enable_notifications: true,
            maintenance_mode: false
        };

        if (supabaseAdmin) {
            try {
                const { data: settingsData } = await supabaseAdmin
                    .from('site_settings')
                    .select('*');

                if (settingsData && settingsData.length > 0) {
                    settingsData.forEach(setting => {
                        try {
                            settings[setting.key] = JSON.parse(setting.value);
                        } catch {
                            settings[setting.key] = setting.value;
                        }
                    });
                }
            } catch (dbError) {
                console.log('Settings fetch failed, using defaults:', dbError.message);
            }
        }

        res.render('admin/settings', {
            title: 'Settings - ' + res.locals.siteName,
            settings: settings,
            currentPage: 'settings'
        });
    } catch (error) {
        console.error('Settings page error:', error);
        req.flash('error', 'Unable to load settings');
        res.redirect('/admin');
    }
});

// Admin analytics page
app.get('/admin/analytics', requireAdmin, async (req, res) => {

    try {
        const products = await getProducts(true); // Admin view: show all products

        // Analytics data
        const analytics = {
            totalProducts: products.length,
            totalOrders: 0,
            totalRevenue: 0,
            conversionRate: 0,
            topProducts: products.slice(0, 5),
            recentActivity: [],
            monthlyStats: [],
            xrUsage: {
                vrSessions: 0,
                arPreviews: 0,
                totalXrInteractions: 0
            }
        };

        res.render('admin/analytics', {
            title: 'Analytics - ' + res.locals.siteName,
            analytics: analytics,
            currentPage: 'analytics'
        });
    } catch (error) {
        console.error('Admin analytics error:', error);
        res.status(500).render('error', {
            title: 'Error - ' + res.locals.siteName,
            message: 'Unable to load analytics',
            error: process.env.NODE_ENV === 'development' ? error : {}
        });
    }
});

// Save settings
app.post('/admin/settings', requireAdmin, async (req, res) => {

    try {
        const settingsData = req.body;

        if (supabaseAdmin) {
            // Save settings to database
            const settingsArray = Object.entries(settingsData).map(([key, value]) => ({
                key: key,
                value: typeof value === 'object' ? JSON.stringify(value) : value.toString(),
                updated_at: new Date().toISOString()
            }));

            // Use upsert to update existing settings or insert new ones
            for (const setting of settingsArray) {
                const { error } = await supabaseAdmin
                    .from('site_settings')
                    .upsert(setting, {
                        onConflict: 'key',
                        ignoreDuplicates: false
                    });

                if (error) {
                    console.error('Error saving setting:', setting.key, error);
                }
            }

            req.flash('success', 'Settings saved successfully!');
        } else {
            console.log('Settings saved):', settingsData);
            req.flash('success', 'Settings saved successfully!)');
        }

        res.redirect('/admin/settings');
    } catch (error) {
        console.error('Settings save error:', error);
        req.flash('error', 'Failed to save settings');
        res.redirect('/admin/settings');
    }
});

// Handle settings sections
app.post('/admin/settings/general', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'General settings');
});

app.post('/admin/settings/store', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'Store settings');
});

app.post('/admin/settings/payment', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'Payment & shipping settings');
});

app.post('/admin/settings/email', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'Email & notification settings');
});

app.post('/admin/settings/advanced', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'Advanced settings');
});

app.post('/admin/settings/shipping', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'Shipping settings');
});

app.post('/admin/settings/seo', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'SEO settings');
});

app.post('/admin/settings/xr', requireAdmin, async (req, res) => {
    return await handleSettingsUpdate(req, res, 'XR settings');
});

// Test email endpoint
app.post('/admin/settings/test-email', requireAdmin, async (req, res) => {

    try {
        const testEmail = req.body.email || req.session.user.email || process.env.ADMIN_EMAIL;
        
        if (!testEmail) {
            return res.status(400).json({ error: 'No email address provided' });
        }

        const result = await sendTestEmail(testEmail);
        
        if (result.success) {
            res.json({ success: true, message: `Test email sent to ${testEmail}` });
        } else {
            res.status(500).json({ error: result.error || 'Failed to send test email' });
        }
    } catch (error) {
        console.error('Error sending test email:', error);
        res.status(500).json({ error: 'Failed to send test email' });
    }
});

// Color scheme management endpoints
app.get('/admin/color-schemes', requireAdmin, async (req, res) => {

    try {
        const colorSchemes = await getColorSchemes();
        res.json(colorSchemes);
    } catch (error) {
        console.error('Error fetching color schemes:', error);
        res.status(500).json({ error: 'Failed to fetch color schemes' });
    }
});

app.post('/admin/color-schemes', requireAdmin, async (req, res) => {

    try {
        const colorScheme = await createColorScheme(req.body);
        res.json({ success: true, colorScheme });
    } catch (error) {
        console.error('Error creating color scheme:', error);
        res.status(500).json({ error: 'Failed to create color scheme' });
    }
});

app.post('/admin/color-schemes/:id/apply', requireAdmin, async (req, res) => {

    try {
        await applyColorScheme(req.params.id);
        res.json({ success: true });
    } catch (error) {
        console.error('Error applying color scheme:', error);
        res.status(500).json({ error: 'Failed to apply color scheme' });
    }
});

app.delete('/admin/color-schemes/:id', requireAdmin, async (req, res) => {

    try {
        await deleteColorScheme(req.params.id);
        res.json({ success: true });
    } catch (error) {
        console.error('Error deleting color scheme:', error);
        res.status(500).json({ error: 'Failed to delete color scheme' });
    }
});

// Logo upload route (light theme)
app.post('/admin/settings/upload-logo', requireAdmin, upload.single('logo'), async (req, res) => {
    return await handleSupabaseLogoUpload(req, res, 'light');
});

// Dark logo upload route
app.post('/admin/settings/upload-logo-dark', requireAdmin, upload.single('logo'), async (req, res) => {
    return await handleSupabaseLogoUpload(req, res, 'dark');
});

// Profile image upload route
app.post('/upload-profile-image', requireAuth, upload.single('profile_image'), async (req, res) => {

    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const timestamp = Date.now();
        const extension = path.extname(req.file.originalname) || '.jpg';
        const filename = `profile-${timestamp}${extension}`;

        const result = await uploadProfileImage(req.session.user.id, req.file.buffer, filename);

        // Update session with new avatar URL
        req.session.user.avatar_url = result.publicUrl;

        res.json({
            success: true,
            message: 'Profile image uploaded successfully!',
            avatar_url: result.publicUrl
        });
    } catch (error) {
        console.error('Profile image upload error:', error);
        res.status(500).json({ error: 'Failed to upload profile image' });
    }
});

// Helper function for logo upload
async function handleLogoUpload(req, res, theme = 'light') {
    // Auth check handled by middleware

    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Create uploads directory if it doesn't exist
        const uploadsDir = path.join(__dirname, 'public', 'uploads');
        try {
            await fs.access(uploadsDir);
        } catch {
            await fs.mkdir(uploadsDir, { recursive: true });
        }

        // Generate unique filename
        const timestamp = Date.now();
        const extension = path.extname(req.file.originalname) || '.png';
        const filename = `logo-${theme}-${timestamp}${extension}`;
        const filepath = path.join(uploadsDir, filename);
        const publicUrl = `/uploads/${filename}`;

        // Process image with Sharp if available, otherwise save directly
        if (sharp) {
            const bgColor = theme === 'dark' ? 
                { r: 0, g: 0, b: 0, alpha: 0 } : // Transparent for dark logos
                { r: 255, g: 255, b: 255, alpha: 0 }; // Transparent for light logos
                
            await sharp(req.file.buffer)
                .resize(400, 200, {
                    fit: 'contain',
                    background: bgColor
                })
                .png({ quality: 90 })
                .toFile(filepath);
        } else {
            // Fallback: save the file directly without processing
            await fs.writeFile(filepath, req.file.buffer);
        }

        // Save logo URL to settings
        if (supabaseAdmin) {
            const settingKey = theme === 'dark' ? 'logo_url_dark' : 'logo_url';
            const { error } = await supabaseAdmin
                .from('site_settings')
                .upsert({
                    key: settingKey,
                    value: publicUrl,
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'key',
                    ignoreDuplicates: false
                });

            if (error) {
                console.error('Error saving logo URL to database:', error);
                return res.status(500).json({ error: 'Failed to save logo URL to database' });
            }
        }

        res.json({ 
            success: true, 
            message: `${theme === 'dark' ? 'Dark theme logo' : 'Light theme logo'} uploaded successfully!`,
            logo_url: publicUrl,
            theme: theme
        });

    } catch (error) {
        console.error('Logo upload error:', error);
        res.status(500).json({ error: 'Failed to upload logo' });
    }
}

// Helper function for Supabase logo upload
async function handleSupabaseLogoUpload(req, res, theme = 'light') {
    // Auth check handled by middleware

    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Generate unique filename
        const timestamp = Date.now();
        const extension = path.extname(req.file.originalname) || '.png';
        const filename = `logo-${theme}-${timestamp}${extension}`;

        // Upload to Supabase storage
        const result = await uploadLogo(req.file.buffer, filename, theme);

        res.json({ 
            success: true, 
            message: `${theme === 'dark' ? 'Dark theme logo' : 'Light theme logo'} uploaded successfully!`,
            logo_url: result.publicUrl,
            theme: theme
        });
    } catch (error) {
        console.error('Logo upload error:', error);
        
        // Fallback to local storage if Supabase fails
        try {
            const uploadsDir = path.join(__dirname, 'public', 'uploads');
            await fs.mkdir(uploadsDir, { recursive: true });
            
            const timestamp = Date.now();
            const extension = path.extname(req.file.originalname) || '.png';
            const filename = `logo-${theme}-${timestamp}${extension}`;
            const filepath = path.join(uploadsDir, filename);
            const publicUrl = `/uploads/${filename}`;
            
            await fs.writeFile(filepath, req.file.buffer);
            
            res.json({ 
                success: true, 
                message: `${theme === 'dark' ? 'Dark theme logo' : 'Light theme logo'} uploaded successfully! (Local storage fallback)`,
                logo_url: publicUrl,
                theme: theme
            });
        } catch (fallbackError) {
            console.error('Fallback upload error:', fallbackError);
            res.status(500).json({ error: 'Failed to upload logo' });
        }
    }
}

async function handleSettingsUpdate(req, res, settingsType) {
    // Auth check handled by middleware

    try {
        const settingsData = req.body;

        if (supabaseAdmin) {
            // Save settings to database
            const settingsArray = Object.entries(settingsData).map(([key, value]) => ({
                key: key,
                value: typeof value === 'object' ? JSON.stringify(value) : value.toString(),
                updated_at: new Date().toISOString()
            }));

            // Use upsert to update existing settings or insert new ones
            for (const setting of settingsArray) {
                const { error } = await supabaseAdmin
                    .from('site_settings')
                    .upsert(setting, {
                        onConflict: 'key',
                        ignoreDuplicates: false
                    });

                if (error) {
                    console.error('Error saving setting:', setting.key, error);
                }
            }

            req.flash('success', `${settingsType} saved successfully!`);
        } else {
            console.log('Settings saved:', settingsData);
            req.flash('success', `${settingsType} saved successfully!`);
        }

        res.redirect('/admin/settings');
    } catch (error) {
        console.error('Settings save error:', error);
        req.flash('error', `Failed to save ${settingsType.toLowerCase()}`);
        res.redirect('/admin/settings');
    }
}

// ============================================================================
// MISSING ADMIN ROUTES
// ============================================================================

// Admin categories page
app.get('/admin/categories', requireAdmin, async (req, res) => {

    try {
        const categories = await getCategories();

        // Calculate stats
        const stats = {
            totalCategories: categories.length,
            activeCategories: categories.filter(c => c.is_active).length,
            inactiveCategories: categories.filter(c => !c.is_active).length
        };

        res.render('admin/categories', {
            title: 'Categories Management - ' + res.locals.siteName,
            categories: categories,
            stats: stats,
            currentPage: 'categories'
        });
    } catch (error) {
        console.error('Admin categories error:', error);
        req.flash('error', 'Unable to load categories');
        res.redirect('/admin');
    }
});

// New category page  
app.get('/admin/categories/new', requireAdmin, (req, res) => {

    res.render('admin/category-form', {
        title: 'Add New Category - ' + res.locals.siteName,
        category: null,
        isEditing: false,
        currentPage: 'categories'
    });
});

// Create new category
app.post('/admin/categories', requireAdmin, async (req, res) => {

    try {
        const { name, description, is_active } = req.body;

        // Generate slug from name
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

        // Get current max sort_order
        const categories = await getCategories();
        const maxSortOrder = Math.max(...categories.map(c => c.sort_order || 0), 0);

        const categoryData = {
            name: name.trim(),
            slug: slug,
            description: description?.trim() || '',
            is_active: is_active === 'on' || is_active === true,
            sort_order: maxSortOrder + 1,
            created_at: new Date().toISOString()
        };

        const result = await createCategory(categoryData);

        if (result.success) {
            req.flash('success', 'Category created successfully!');
        } else {
            req.flash('error', `Failed to create category: ${result.error}`);
        }
    } catch (error) {
        console.error('Create category error:', error);
        req.flash('error', 'Failed to create category');
    }

    res.redirect('/admin/categories');
});

// Edit category page
app.get('/admin/categories/:id/edit', requireAdmin, async (req, res) => {

    try {
        const category = await getCategoryById(req.params.id);

        if (!category) {
            req.flash('error', 'Category not found');
            return res.redirect('/admin/categories');
        }

        res.render('admin/category-form', {
            title: 'Edit Category - ' + res.locals.siteName,
            category: category,
            isEditing: true,
            currentPage: 'categories'
        });
    } catch (error) {
        console.error('Edit category error:', error);
        req.flash('error', 'Unable to load category for editing');
        res.redirect('/admin/categories');
    }
});

// Update category (handles both POST with _method=PUT and direct PUT)
app.post('/admin/categories/:id', async (req, res) => {
    return await updateCategoryHandler(req, res);
});

app.put('/admin/categories/:id', requireAdmin, async (req, res) => {
    return await updateCategoryHandler(req, res);
});

async function updateCategoryHandler(req, res) {
    // Auth check handled by middleware

    try {
        const { name, description, is_active, sort_order } = req.body;

       // Generate slug from name
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

        const categoryData = {
            name: name.trim(),
            slug: slug,
            description: description?.trim() || '',
            is_active: is_active === 'on' || is_active === true,
            sort_order: parseInt(sort_order) || 1,
            updated_at: new Date().toISOString()
        };

        const result = await updateCategory(req.params.id, categoryData);

        if (result.success) {
            req.flash('success', 'Category updated successfully!');
        } else {
            req.flash('error', `Failed to update category: ${result.error}`);
        }
    } catch (error) {
        console.error('Update category error:', error);
        req.flash('error', 'Failed to update category');
    }

    res.redirect('/admin/categories');
}

// Delete category
app.delete('/admin/categories/:id', requireAdmin, async (req, res) => {

    try {
        const result = await deleteCategory(req.params.id);

        if (result.success) {
            res.json({ success: true, message: 'Category deleted successfully!' });
        } else {
            res.status(500).json({ error: `Failed to delete category: ${result.error}` });
        }
    } catch (error) {
        console.error('Delete category error:', error);
        res.status(500).json({ error: 'Failed to delete category' });
    }
});

// Admin XR settings page
app.get('/admin/xr-settings', requireAdmin, (req, res) => {

    res.render('admin/xr-settings', {
        title: 'XR Settings - ' + res.locals.siteName,
        settings: {
            enable_vr: true,
            enable_ar: true,
            enable_3d: true,
            vr_quality: 'high',
            ar_tracking: 'enhanced',
            model_compression: 'optimized'
        },
        currentPage: 'xr-settings'
    });
});

// Admin 3D models page
app.get('/admin/models', requireAdmin, (req, res) => {

    // 3D models data
    const models = [
        { id: '1', name: 'VR Headset Model', file_size: '2.4 MB', format: 'GLB', product_id: '1', status: 'active' },
        { id: '2', name: 'Coffee Table Model', file_size: '1.8 MB', format: 'GLTF', product_id: '2', status: 'active' },
        { id: '3', name: 'Earbuds Model', file_size: '0.9 MB', format: 'GLB', product_id: '3', status: 'active' }
    ];

    res.render('admin/models', {
        title: '3D Models Management - ' + res.locals.siteName,
        models: models,
        currentPage: 'models'
    });
});

// Edit product page
app.get('/admin/products/:id/edit', requireAdmin, async (req, res) => {

    try {
        const product = await getProductById(req.params.id);

        if (!product) {
            req.flash('error', 'Product not found');
            return res.redirect('/admin/products');
        }

        const categories = await getCategories();

        // Get settings for currency display
        let settings = {
            currency: 'PKR',
            timezone: 'Asia/Karachi'
        };

        if (supabaseAdmin) {
            try {
                const { data: settingsData } = await supabaseAdmin
                    .from('site_settings')
                    .select('*')
                    .in('key', ['currency', 'timezone']);

                if (settingsData) {
                    settingsData.forEach(setting => {
                        settings[setting.key] = setting.value;
                    });
                }
            } catch (dbError) {
                console.log('Settings fetch failed, using defaults:', dbError.message);
            }
        }

        res.render('admin/product-form-new', {
            title: 'Edit Product - ' + res.locals.siteName,
            product: product,
            categories: categories,
            settings: settings,
            isEditing: true,
            currentPage: 'products'
        });
    } catch (error) {
        console.error('Edit product error:', error);
        req.flash('error', 'Unable to load product for editing');
        res.redirect('/admin/products');
    }
});

// Update product (handles both POST with _method=PUT and direct PUT)
app.post('/admin/products/:id', async (req, res) => {
    return await updateProductHandler(req, res);
});

app.put('/admin/products/:id', requireAdmin, async (req, res) => {
    return await updateProductHandler(req, res);
});

async function updateProductHandler(req, res) {
    // Auth check handled by middleware

    try {
        const { name, description, short_description, price, compare_price, category_id, status, vr_ready, ar_ready } = req.body;

        // Validate required fields                                                                                                                               │ │
        if (!name || name.trim() === '') {
            req.flash('error', 'Product name is required');
            return res.redirect('/admin/products/' + req.params.id + '/edit');
        }

        // Generate slug from name
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

        const productData = {
            name: name?.trim(),
            slug: slug,
            description: description?.trim() || '',
            short_description: short_description?.trim() || '',
            price: parseFloat(price) || 0,
            compare_price: compare_price ? parseFloat(compare_price) : null,
            category_id: category_id || null,
            status: status || 'draft',
            vr_ready: vr_ready === 'on' || vr_ready === true,
            ar_ready: ar_ready === 'on' || ar_ready === true,
            updated_at: new Date().toISOString()
        };

        const result = await updateProduct(req.params.id, productData);

        if (result.success) {
            req.flash('success', 'Product updated successfully!');
        } else {
            req.flash('error', `Failed to update product: ${result.error}`);
        }

        res.redirect('/admin/products');
    } catch (error) {
        console.error('Update product error:', error);
        req.flash('error', 'Failed to update product');
        res.redirect('/admin/products');
    }
}

// Delete product
app.delete('/admin/products/:id', requireAdmin, async (req, res) => {

    try {
        const result = await deleteProduct(req.params.id);

        if (result.success) {
            res.json({ success: true, message: 'Product deleted successfully!' });
        } else {
            res.status(500).json({ error: `Failed to delete product: ${result.error}` });
        }
    } catch (error) {
        console.error('Delete product error:', error);
        res.status(500).json({ error: 'Failed to delete product' });
    }
});

// New product page
app.get('/admin/products/new', requireAdmin, async (req, res) => {

    try {
        const categories = await getCategories();

        // Get settings for currency display
        let settings = {
            currency: 'PKR',
            timezone: 'Asia/Karachi'
        };

        if (supabaseAdmin) {
            try {
                const { data: settingsData } = await supabaseAdmin
                    .from('site_settings')
                    .select('*')
                    .in('key', ['currency', 'timezone']);

                if (settingsData) {
                    settingsData.forEach(setting => {
                        settings[setting.key] = setting.value;
                    });
                }
            } catch (dbError) {
                console.log('Settings fetch failed, using defaults:', dbError.message);
            }
        }

        res.render('admin/product-form-new', {
            title: 'Add New Product - ' + res.locals.siteName,
            product: null,
            categories: categories,
            settings: settings,
            isEditing: false,
            currentPage: 'products'
        });
    } catch (error) {
        console.error('New product page error:', error);
        req.flash('error', 'Unable to load product form');
        res.redirect('/admin/products');
    }
});

// Keep this test route for debugging if needed
app.get('/admin/test', requireAdmin, async (req, res) => {
    res.redirect('/admin/products/new');
});

// VR Store Designer Routes
app.get('/admin/vr-store-designer', requireAdmin, async (req, res) => {
    try {
        res.render('admin/vr-store-designer', {
            title: 'VR Store Designer - ' + res.locals.siteName,
            currentPage: 'vr-store-designer'
        });
    } catch (error) {
        console.error('VR Store Designer error:', error);
        res.status(500).render('error', {
            title: 'Error - ' + res.locals.siteName,
            message: 'Unable to load VR Store Designer',
            error: process.env.NODE_ENV === 'development' ? error : {}
        });
    }
});

// Get VR Store Layout
app.get('/admin/vr-store/layout', requireAdmin, async (req, res) => {
    try {
        if (supabaseAdmin) {
            const { data, error } = await supabaseAdmin
                .from('vr_store_layouts')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(1);

            if (error && error.code !== 'PGRST116') { // PGRST116 = table doesn't exist
                console.error('Layout fetch error:', error);
                res.status(500).json({ error: 'Failed to fetch layout' });
                return;
            }

            const layout = data && data.length > 0 ? data[0] : { shelves: [] };
            res.json(layout);
        } else {
            // Return default layout when no database
            res.json({
                shelves: [
                    {
                        type: 'standard',
                        size: 'medium',
                        x: 100,
                        z: 100,
                        rotation: 0,
                        category: 'electronics',
                        name: 'Electronics Shelf',
                        maxProducts: 6
                    },
                    {
                        type: 'standard',
                        size: 'medium',
                        x: 300,
                        z: 100,
                        rotation: 0,
                        category: 'home-living',
                        name: 'Home & Living Shelf',
                        maxProducts: 6
                    }
                ]
            });
        }
    } catch (error) {
        console.error('Layout fetch error:', error);
        res.status(500).json({ error: 'Failed to fetch layout' });
    }
});

// Save VR Store Layout
app.post('/admin/vr-store/layout', requireAdmin, async (req, res) => {
    try {
        const { shelves } = req.body;
        
        if (!Array.isArray(shelves)) {
            res.status(400).json({ error: 'Invalid layout data' });
            return;
        }

        if (supabaseAdmin) {
            // Try to create table if it doesn't exist
            const createTableQuery = `
                CREATE TABLE IF NOT EXISTS vr_store_layouts (
                    id SERIAL PRIMARY KEY,
                    layout_data JSONB NOT NULL,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                    created_by TEXT
                );
            `;

            try {
                await supabaseAdmin.rpc('exec_sql', { sql: createTableQuery });
            } catch (createError) {
                console.log('Table creation note:', createError.message);
            }

            // Save the layout
            const { data, error } = await supabaseAdmin
                .from('vr_store_layouts')
                .insert({
                    layout_data: { shelves },
                    created_by: req.session.user?.email || 'admin'
                });

            if (error) {
                console.error('Layout save error:', error);
                res.status(500).json({ error: 'Failed to save layout' });
                return;
            }

            res.json({ success: true, message: 'Layout saved successfully' });
        } else {
            // Just return success when no database (demo mode)
            res.json({ success: true, message: 'Layout saved successfully (demo mode)' });
        }
    } catch (error) {
        console.error('Layout save error:', error);
        res.status(500).json({ error: 'Failed to save layout' });
    }
});

// Generate VR Store from Layout
app.post('/admin/vr-store/generate', requireAdmin, async (req, res) => {
    try {
        const { shelves } = req.body;
        
        if (!Array.isArray(shelves)) {
            res.status(400).json({ error: 'Invalid layout data' });
            return;
        }

        // Here we would update the VR store template with the new layout
        // For now, we'll just return success and let the VR store read from the database
        res.json({ 
            success: true, 
            message: 'VR Store updated successfully',
            vrStoreUrl: '/vr-store'
        });
    } catch (error) {
        console.error('VR Store generation error:', error);
        res.status(500).json({ error: 'Failed to generate VR store' });
    }
});

// Create new product with file uploads
app.post('/admin/products', upload.fields([
    { name: 'images', maxCount: 5 },
    { name: 'models', maxCount: 3 }
]), requireAdmin, async (req, res) => {
    console.log('🔍 Product creation route hit!');
    console.log('🔍 Request body:', req.body);
    console.log('🔍 Files:', req.files);
    console.log('🔍 User:', req.session.user ? req.session.user.email : 'Not logged in');

    try {
        const { 
            name, description, short_description, price, compare_price, 
            category_id, status, vr_ready, ar_ready, action, sku, 
            inventory_quantity, featured 
        } = req.body;
        
        // Handle form action (draft/publish)
        let productStatus = status;
        if (action === 'draft') {
            productStatus = 'draft';
        } else if (action === 'publish') {
            productStatus = 'active';
        }
        
        console.log('🔍 Action:', action, 'Status:', productStatus);
        console.log('🔍 All form fields received:', Object.keys(req.body));

        // Handle image uploads
        const imageUrls = [];
        if (req.files && req.files.images) {
            console.log(`📸 Processing ${req.files.images.length} image(s)...`);
            for (const file of req.files.images) {
                try {
                    const fileName = `${Date.now()}-${file.originalname}`;
                    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
                        .from('product-images')
                        .upload(fileName, file.buffer, {
                            contentType: file.mimetype
                        });

                    if (uploadError) {
                        console.error('Image upload error:', uploadError);
                        throw uploadError;
                    }

                    const { data: { publicUrl } } = supabaseAdmin.storage
                        .from('product-images')
                        .getPublicUrl(fileName);

                    imageUrls.push({
                        url: publicUrl,
                        alt: name,
                        is_primary: imageUrls.length === 0
                    });
                    
                    console.log(`✅ Image uploaded: ${fileName}`);
                } catch (imageError) {
                    console.error('Image processing failed:', imageError);
                    req.flash('error', `Image upload failed: ${imageError.message}`);
                    return res.redirect('/admin/products/new');
                }
            }
        }

        // Handle 3D model uploads
        let modelUrl = null;
        if (req.files && req.files.models && req.files.models[0]) {
            console.log(`🥽 Processing 3D model: ${req.files.models[0].originalname}...`);
            try {
                const modelFile = req.files.models[0];
                const modelFileName = `${Date.now()}-${modelFile.originalname}`;

                const { data: modelUploadData, error: modelUploadError } = await supabaseAdmin.storage
                    .from('product-models')
                    .upload(modelFileName, modelFile.buffer, {
                        contentType: modelFile.mimetype
                    });

                if (modelUploadError) {
                    console.error('Model upload error:', modelUploadError);
                    throw modelUploadError;
                }

                const { data: { publicUrl: modelPublicUrl } } = supabaseAdmin.storage
                    .from('product-models')
                    .getPublicUrl(modelFileName);

                modelUrl = modelPublicUrl;
                console.log(`✅ 3D model uploaded: ${modelFileName}`);
            } catch (modelError) {
                console.error('Model processing failed:', modelError);
                req.flash('error', `3D model upload failed: ${modelError.message}`);
                return res.redirect('/admin/products/new');
            }
        }

        // Validate required fields
        if (!name || !name.trim()) {
            req.flash('error', 'Product name is required');
            return res.redirect('/admin/products/new');
        }

        // Generate slug from name
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

        const productData = {
            name: name?.trim(),
            slug: slug,
            description: description?.trim() || '',
            short_description: short_description?.trim() || '',
            sku: sku?.trim() || null,
            price: parseFloat(price) || 0,
            compare_price: compare_price ? parseFloat(compare_price) : null,
            category_id: category_id || null,
            status: productStatus || 'draft',
            track_inventory: true,
            inventory_quantity: parseInt(inventory_quantity) || 0,
            allow_backorder: false,
            featured: featured === 'true' || featured === 'on',
            images: imageUrls,
            model_url: modelUrl
        };

        const result = await createProduct(productData);

        if (result.success) {
            req.flash('success', 'Product created successfully!');
            return res.redirect('/admin/products');
        } else {
            req.flash('error', `Failed to create product: ${result.error}`);
            return res.redirect('/admin/products/new');
        }
    } catch (error) {
        console.error('Create product error:', error);
        req.flash('error', 'Failed to create product');
        res.redirect('/admin/products/new');
    }
});

// ============================================================================
// UTILITY ROUTES
// ============================================================================

// Newsletter subscription
app.post('/newsletter/subscribe', async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        // For purposes, just return success
        console.log('Newsletter subscription:', email);
        res.json({ success: true, message: 'Subscribed successfully!' });
    } catch (error) {
        console.error('Newsletter subscription error:', error);
        res.status(500).json({ error: 'Subscription failed' });
    }
});

// Theme toggle
app.post('/toggle-theme', (req, res) => {
    req.session.theme = req.session.theme === 'dark' ? 'light' : 'dark';
    res.json({ theme: req.session.theme });
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// ============================================================================
// ERROR HANDLING
// ============================================================================

// 404 handler
app.use((req, res) => {
    res.status(404).render('404', {
        title: 'Page Not Found - ' + res.locals.siteName,
        url: req.originalUrl
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Global error handler:', err);

    const status = err.status || 500;
    const message = err.message || 'Something went wrong';

    res.status(status).render('error', {
        title: 'Error - ' + res.locals.siteName,
        message: message,
        error: process.env.NODE_ENV === 'development' ? err : {}
    });
});

// ============================================================================
// ADMIN ROUTES MOUNTING
// ============================================================================

// Admin routes are defined inline above

// ============================================================================
// SERVER STARTUP
// ============================================================================

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully');
    process.exit(0);
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`📱 Homepage: http://localhost:${PORT}`);
    console.log(`⚙️  Admin Panel: http://localhost:${PORT}/admin`);
    console.log(`🥽 VR Store: http://localhost:${PORT}/vr-store`);
    console.log(`📱 AR Experience: http://localhost:${PORT}/ar-experience`);

    if (process.env.NODE_ENV === 'development') {
        console.log('  Admin: admin@xrtechmart.com / admin123');
        console.log('\n🛍️  Quick Start:');
        console.log('  1. Visit the homepage');
        console.log('  2. Browse products at /products');
        console.log('  3. Try VR store at /vr-store');
        console.log('  4. Test AR at /ar-experience');
        console.log('  5. Login to admin at /admin\n');
    }
    
    // Initialize storage buckets
    initializeStorageBuckets();
});

module.exports = app;