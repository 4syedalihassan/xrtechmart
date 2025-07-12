-- ============================================================================
-- XRTech Mart - Complete Database Schema for Supabase
-- Run this in your Supabase SQL Editor to create everything from scratch
-- ============================================================================

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- DROP EXISTING TABLES (if any) - CAUTION: This will delete all data!
-- ============================================================================

-- Drop tables in reverse dependency order
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.cart_items CASCADE;
DROP TABLE IF EXISTS public.wishlist_items CASCADE;
DROP TABLE IF EXISTS public.order_items CASCADE;
DROP TABLE IF EXISTS public.orders CASCADE;
DROP TABLE IF EXISTS public.reviews CASCADE;
DROP TABLE IF EXISTS public.product_images CASCADE;
DROP TABLE IF EXISTS public.product_3d_models CASCADE;
DROP TABLE IF EXISTS public.products CASCADE;
DROP TABLE IF EXISTS public.categories CASCADE;
DROP TABLE IF EXISTS public.addresses CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
DROP TABLE IF EXISTS public.site_settings CASCADE;
DROP TABLE IF EXISTS public.color_schemes CASCADE;
DROP TABLE IF EXISTS public.newsletter_subscribers CASCADE;

-- Drop existing types
DROP TYPE IF EXISTS user_role CASCADE;
DROP TYPE IF EXISTS order_status CASCADE;
DROP TYPE IF EXISTS product_status CASCADE;

-- ============================================================================
-- CREATE CUSTOM TYPES
-- ============================================================================

-- User roles
CREATE TYPE user_role AS ENUM ('customer', 'admin', 'super_admin');

-- Order statuses
CREATE TYPE order_status AS ENUM ('pending', 'processing', 'shipped', 'delivered', 'cancelled');

-- Product statuses
CREATE TYPE product_status AS ENUM ('active', 'inactive', 'draft', 'out_of_stock');

-- ============================================================================
-- USERS TABLE (extends Supabase auth.users)
-- ============================================================================

CREATE TABLE public.users (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    role user_role DEFAULT 'customer',
    avatar_url TEXT,
    phone TEXT,
    date_of_birth DATE,
    last_login TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- CATEGORIES TABLE
-- ============================================================================

CREATE TABLE public.categories (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    image_url TEXT,
    parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- PRODUCTS TABLE
-- ============================================================================

CREATE TABLE public.products (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    short_description TEXT,
    sku TEXT UNIQUE,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    price DECIMAL(10,2) NOT NULL,
    compare_price DECIMAL(10,2),
    cost_price DECIMAL(10,2),
    track_inventory BOOLEAN DEFAULT true,
    inventory_quantity INTEGER DEFAULT 0,
    allow_backorder BOOLEAN DEFAULT false,
    weight DECIMAL(10,2),
    dimensions JSONB,
    status product_status DEFAULT 'draft',
    featured BOOLEAN DEFAULT false,
    tags TEXT[],
    seo_title TEXT,
    seo_description TEXT,
    nutrition_facts JSONB,
    specifications JSONB,
    created_by UUID REFERENCES public.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- PRODUCT IMAGES TABLE
-- ============================================================================

CREATE TABLE public.product_images (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    alt_text TEXT,
    sort_order INTEGER DEFAULT 0,
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- PRODUCT 3D MODELS TABLE
-- ============================================================================

CREATE TABLE public.product_3d_models (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    model_url TEXT NOT NULL,
    model_type TEXT NOT NULL, -- glb, gltf, obj, fbx
    file_size INTEGER,
    thumbnail_url TEXT,
    is_vr_ready BOOLEAN DEFAULT false,
    is_ar_ready BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- ADDRESSES TABLE
-- ============================================================================

CREATE TABLE public.addresses (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    type TEXT DEFAULT 'shipping', -- shipping, billing
    first_name TEXT,
    last_name TEXT,
    company TEXT,
    address_line_1 TEXT NOT NULL,
    address_line_2 TEXT,
    city TEXT NOT NULL,
    state TEXT,
    postal_code TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'US',
    phone TEXT,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- ORDERS TABLE
-- ============================================================================

CREATE TABLE public.orders (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE,
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    email TEXT NOT NULL,
    status order_status DEFAULT 'pending',
    subtotal DECIMAL(10,2) NOT NULL,
    tax_amount DECIMAL(10,2) DEFAULT 0,
    shipping_amount DECIMAL(10,2) DEFAULT 0,
    discount_amount DECIMAL(10,2) DEFAULT 0,
    total_amount DECIMAL(10,2) NOT NULL,
    currency TEXT DEFAULT 'USD',
    payment_method TEXT,
    payment_status TEXT,
    notes TEXT,
    billing_address JSONB,
    shipping_address JSONB,
    shipped_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- ORDER ITEMS TABLE
-- ============================================================================

CREATE TABLE public.order_items (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id),
    product_name TEXT NOT NULL,
    product_sku TEXT,
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    product_snapshot JSONB, -- Store product details at time of order
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- REVIEWS TABLE
-- ============================================================================

CREATE TABLE public.reviews (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.orders(id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    title TEXT,
    content TEXT NOT NULL,
    verified_purchase BOOLEAN DEFAULT false,
    helpful_count INTEGER DEFAULT 0,
    is_featured BOOLEAN DEFAULT false,
    is_approved BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- SHOPPING CART TABLE
-- ============================================================================

CREATE TABLE public.cart_items (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    session_id TEXT,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, product_id),
    UNIQUE(session_id, product_id)
);

-- ============================================================================
-- WISHLIST TABLE
-- ============================================================================

CREATE TABLE public.wishlist_items (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, product_id)
);

-- ============================================================================
-- NOTIFICATIONS TABLE
-- ============================================================================

CREATE TABLE public.notifications (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT DEFAULT 'info', -- info, success, warning, error
    read BOOLEAN DEFAULT false,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- COLOR SCHEMES TABLE
-- ============================================================================

CREATE TABLE public.color_schemes (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    primary_color TEXT NOT NULL,
    secondary_color TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    background_light TEXT NOT NULL,
    background_dark TEXT NOT NULL,
    text_light TEXT NOT NULL,
    text_dark TEXT NOT NULL,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- SITE SETTINGS TABLE
-- ============================================================================

CREATE TABLE public.site_settings (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    value JSONB,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- NEWSLETTER SUBSCRIBERS TABLE
-- ============================================================================

CREATE TABLE public.newsletter_subscribers (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    is_active BOOLEAN DEFAULT true,
    subscribed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    unsubscribed_at TIMESTAMP WITH TIME ZONE
);

-- ============================================================================
-- CREATE INDEXES FOR PERFORMANCE
-- ============================================================================

-- Users indexes
CREATE INDEX idx_users_role ON public.users(role);
CREATE INDEX idx_users_email ON public.users(email);
CREATE INDEX idx_users_last_login ON public.users(last_login);

-- Products indexes
CREATE INDEX idx_products_category ON public.products(category_id);
CREATE INDEX idx_products_status ON public.products(status);
CREATE INDEX idx_products_featured ON public.products(featured);
CREATE INDEX idx_products_price ON public.products(price);
CREATE INDEX idx_products_slug ON public.products(slug);

-- Categories indexes
CREATE INDEX idx_categories_slug ON public.categories(slug);
CREATE INDEX idx_categories_is_active ON public.categories(is_active);
CREATE INDEX idx_categories_parent ON public.categories(parent_id);

-- Orders indexes
CREATE INDEX idx_orders_user ON public.orders(user_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_number ON public.orders(order_number);
CREATE INDEX idx_orders_created ON public.orders(created_at);

-- Order items indexes
CREATE INDEX idx_order_items_order ON public.order_items(order_id);
CREATE INDEX idx_order_items_product ON public.order_items(product_id);

-- Reviews indexes
CREATE INDEX idx_reviews_product ON public.reviews(product_id);
CREATE INDEX idx_reviews_user ON public.reviews(user_id);
CREATE INDEX idx_reviews_approved ON public.reviews(is_approved);

-- Cart indexes
CREATE INDEX idx_cart_items_user ON public.cart_items(user_id);
CREATE INDEX idx_cart_items_session ON public.cart_items(session_id);

-- Notifications indexes
CREATE INDEX idx_notifications_user ON public.notifications(user_id);
CREATE INDEX idx_notifications_read ON public.notifications(read);

-- Product images indexes
CREATE INDEX idx_product_images_product ON public.product_images(product_id);
CREATE INDEX idx_product_images_primary ON public.product_images(is_primary);

-- ============================================================================
-- CREATE FUNCTIONS FOR UPDATED_AT TIMESTAMPS
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- ============================================================================
-- CREATE TRIGGERS FOR UPDATED_AT
-- ============================================================================

CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON public.users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_categories_updated_at 
    BEFORE UPDATE ON public.categories 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_products_updated_at 
    BEFORE UPDATE ON public.products 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_addresses_updated_at 
    BEFORE UPDATE ON public.addresses 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_orders_updated_at 
    BEFORE UPDATE ON public.orders 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_reviews_updated_at 
    BEFORE UPDATE ON public.reviews 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cart_items_updated_at 
    BEFORE UPDATE ON public.cart_items 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_site_settings_updated_at 
    BEFORE UPDATE ON public.site_settings 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_notifications_updated_at 
    BEFORE UPDATE ON public.notifications 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_3d_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.color_schemes ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- USER POLICIES
-- ============================================================================

-- Users can view their own profile
CREATE POLICY "Users can view their own profile" ON public.users 
    FOR SELECT USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users can update their own profile" ON public.users 
    FOR UPDATE USING (auth.uid() = id);

-- Admins can view all users
CREATE POLICY "Admins can view all users" ON public.users 
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

-- Admins can manage users
CREATE POLICY "Admins can manage users" ON public.users 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

-- ============================================================================
-- PUBLIC READ POLICIES
-- ============================================================================

-- Anyone can view active categories
CREATE POLICY "Anyone can view active categories" ON public.categories 
    FOR SELECT USING (is_active = true);

-- Anyone can view active products
CREATE POLICY "Anyone can view active products" ON public.products 
    FOR SELECT USING (status = 'active');

-- Anyone can view product images
CREATE POLICY "Anyone can view product images" ON public.product_images 
    FOR SELECT USING (true);

-- Anyone can view product 3D models
CREATE POLICY "Anyone can view product 3D models" ON public.product_3d_models 
    FOR SELECT USING (true);

-- Anyone can view approved reviews
CREATE POLICY "Anyone can view approved reviews" ON public.reviews 
    FOR SELECT USING (is_approved = true);

-- Anyone can view color schemes
CREATE POLICY "Anyone can view color schemes" ON public.color_schemes 
    FOR SELECT USING (true);

-- ============================================================================
-- USER-SPECIFIC POLICIES
-- ============================================================================

-- Users can manage their own addresses
CREATE POLICY "Users can manage their own addresses" ON public.addresses 
    FOR ALL USING (auth.uid() = user_id);

-- Users can view their own orders
CREATE POLICY "Users can view their own orders" ON public.orders 
    FOR SELECT USING (auth.uid() = user_id);

-- Users can view their own order items
CREATE POLICY "Users can view their own order items" ON public.order_items 
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.orders 
            WHERE orders.id = order_items.order_id 
            AND orders.user_id = auth.uid()
        )
    );

-- Users can create reviews
CREATE POLICY "Users can create reviews" ON public.reviews 
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own reviews
CREATE POLICY "Users can update their own reviews" ON public.reviews 
    FOR UPDATE USING (auth.uid() = user_id);

-- Users can manage their own cart
CREATE POLICY "Users can manage their own cart" ON public.cart_items 
    FOR ALL USING (auth.uid() = user_id);

-- Users can manage their own wishlist
CREATE POLICY "Users can manage their own wishlist" ON public.wishlist_items 
    FOR ALL USING (auth.uid() = user_id);

-- Users can view their own notifications
CREATE POLICY "Users can view their own notifications" ON public.notifications 
    FOR SELECT USING (auth.uid() = user_id);

-- Users can update their own notifications
CREATE POLICY "Users can update their own notifications" ON public.notifications 
    FOR UPDATE USING (auth.uid() = user_id);

-- ============================================================================
-- ADMIN POLICIES
-- ============================================================================

-- Admins can manage everything
CREATE POLICY "Admins can manage categories" ON public.categories 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage products" ON public.products 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage product images" ON public.product_images 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage 3D models" ON public.product_3d_models 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can view all orders" ON public.orders 
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage orders" ON public.orders 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can view all order items" ON public.order_items 
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage reviews" ON public.reviews 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage site settings" ON public.site_settings 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage notifications" ON public.notifications 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage color schemes" ON public.color_schemes 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Admins can manage newsletter" ON public.newsletter_subscribers 
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('admin', 'super_admin')
        )
    );

-- ============================================================================
-- INSERT INITIAL DATA
-- ============================================================================

-- Default categories
INSERT INTO public.categories (name, slug, description, sort_order, is_active) VALUES
    ('Electronics', 'electronics', 'Electronic devices and gadgets with VR/AR capabilities', 1, true),
    ('Gaming', 'gaming', 'VR games, controllers, and gaming accessories', 2, true),
    ('Home & Living', 'home-living', 'Smart home devices and AR-enhanced furniture', 3, true),
    ('Fashion', 'fashion', 'AR-tryable clothing and accessories', 4, true),
    ('Health & Fitness', 'health-fitness', 'VR fitness equipment and health monitoring devices', 5, true),
    ('Education', 'education', 'VR/AR educational content and tools', 6, true),
    ('Entertainment', 'entertainment', 'VR/AR entertainment and media content', 7, true),
    ('Tools & Equipment', 'tools-equipment', 'Professional VR/AR tools and equipment', 8, true);

-- Default color schemes
INSERT INTO public.color_schemes (name, primary_color, secondary_color, accent_color, background_light, background_dark, text_light, text_dark, is_default) VALUES
    ('Default Blue', '#3b82f6', '#8b5cf6', '#10b981', '#f8fafc', '#1e293b', '#1f2937', '#f1f5f9', true),
    ('Ocean Breeze', '#0ea5e9', '#06b6d4', '#10b981', '#f0f9ff', '#0c4a6e', '#0f172a', '#f8fafc', false),
    ('Forest Green', '#059669', '#16a34a', '#eab308', '#f0fdf4', '#14532d', '#1f2937', '#f1f5f9', false),
    ('Sunset Orange', '#ea580c', '#f97316', '#eab308', '#fff7ed', '#9a3412', '#1f2937', '#f1f5f9', false),
    ('Royal Purple', '#7c3aed', '#a855f7', '#ec4899', '#faf5ff', '#581c87', '#1f2937', '#f1f5f9', false),
    ('Crimson Red', '#dc2626', '#ef4444', '#f97316', '#fef2f2', '#7f1d1d', '#1f2937', '#f1f5f9', false);

-- Site settings
INSERT INTO public.site_settings (key, value, description) VALUES
    ('site_name', '"XRTech Mart"', 'The name of the website'),
    ('site_tagline', '"Experience Shopping in a New Dimension"', 'Site tagline'),
    ('site_description', '"Experience the future of shopping with XRTech Mart. Browse products in VR, preview items with AR, and enjoy immersive e-commerce like never before."', 'Site description for SEO'),
    ('logo_url', '"/images/logo.png"', 'Main logo URL'),
    ('logo_url_dark', '"/images/logo-dark.png"', 'Dark theme logo URL'),
    ('favicon_url', '"/images/favicon.ico"', 'Favicon URL'),
    ('currency', '"USD"', 'Default currency'),
    ('currency_symbol', '"$"', 'Currency symbol'),
    ('tax_rate', '0.08', 'Default tax rate (8%)'),
    ('shipping_rate', '5.99', 'Standard shipping rate'),
    ('free_shipping_threshold', '50.00', 'Minimum order for free shipping'),
    ('enable_xr_features', 'true', 'Enable VR/AR features'),
    ('enable_guest_checkout', 'true', 'Allow guest checkout'),
    ('admin_email', '"admin@xrtechmart.com"', 'Admin contact email'),
    ('support_email', '"support@xrtechmart.com"', 'Customer support email'),
    ('contact_phone', '"+1-800-XR-TECH"', 'Contact phone number'),
    ('business_address', '"123 XR Tech Street, Future City, FC 12345"', 'Business address'),
    ('social_facebook', '"https://facebook.com/xrtechmart"', 'Facebook page URL'),
    ('social_twitter', '"https://twitter.com/xrtechmart"', 'Twitter profile URL'),
    ('social_instagram', '"https://instagram.com/xrtechmart"', 'Instagram profile URL'),
    ('social_youtube', '"https://youtube.com/xrtechmart"', 'YouTube channel URL'),
    ('primary_color', '"#3b82f6"', 'Primary brand color'),
    ('secondary_color', '"#8b5cf6"', 'Secondary brand color'),
    ('accent_color', '"#10b981"', 'Accent color'),
    ('background_light', '"#f8fafc"', 'Light theme background'),
    ('background_dark', '"#1e293b"', 'Dark theme background'),
    ('text_light', '"#1f2937"', 'Light theme text color'),
    ('text_dark', '"#f1f5f9"', 'Dark theme text color'),
    ('enable_notifications', 'true', 'Enable notification system'),
    ('enable_reviews', 'true', 'Enable product reviews'),
    ('enable_wishlist', 'true', 'Enable wishlist functionality'),
    ('enable_newsletter', 'true', 'Enable newsletter signup'),
    ('maintenance_mode', 'false', 'Enable maintenance mode'),
    ('vr_store_enabled', 'true', 'Enable VR store feature'),
    ('ar_preview_enabled', 'true', 'Enable AR preview feature');

-- Sample products for demonstration
DO $$
DECLARE
    electronics_id UUID;
    gaming_id UUID;
    home_id UUID;
BEGIN
    -- Get category IDs
    SELECT id INTO electronics_id FROM public.categories WHERE slug = 'electronics';
    SELECT id INTO gaming_id FROM public.categories WHERE slug = 'gaming';
    SELECT id INTO home_id FROM public.categories WHERE slug = 'home-living';

    -- Insert sample products
    INSERT INTO public.products (name, slug, description, short_description, sku, category_id, price, compare_price, inventory_quantity, status, featured, tags, specifications) VALUES
        ('Meta Quest 3 VR Headset', 'meta-quest-3-vr-headset', 'Experience next-generation VR with the Meta Quest 3. Features advanced mixed reality capabilities, stunning 4K+ display, and intuitive hand tracking. Perfect for gaming, productivity, and social experiences.', 'Next-gen VR headset with mixed reality and 4K+ display', 'VR-QUEST3-128', electronics_id, 499.99, 549.99, 25, 'active', true, ARRAY['vr', 'headset', 'gaming', 'mixed-reality'], '{"display": "4K+ per eye", "tracking": "Inside-out 6DOF", "audio": "Integrated spatial audio", "storage": "128GB", "battery": "2-3 hours", "weight": "515g"}'),
        
        ('Apple Vision Pro', 'apple-vision-pro', 'Revolutionary spatial computer that seamlessly blends digital content with your physical space. Features ultra-high-resolution displays, advanced sensors, and intuitive eye and hand tracking.', 'Apple spatial computer with ultra-high-res displays', 'AR-VISION-PRO', electronics_id, 3499.99, NULL, 5, 'active', true, ARRAY['ar', 'vr', 'spatial-computing', 'apple'], '{"display": "23 million pixels", "tracking": "Eye and hand tracking", "audio": "Spatial audio pods", "storage": "256GB", "battery": "2 hours external", "weight": "600-650g"}'),
        
        ('PlayStation VR2', 'playstation-vr2', 'Immerse yourself in breathtaking virtual worlds with PS VR2. Features OLED display, haptic feedback, adaptive triggers, and finger touch detection for unparalleled gaming experiences.', 'Next-gen PlayStation VR with OLED and haptic feedback', 'VR-PSVR2-STD', gaming_id, 549.99, 599.99, 15, 'active', true, ARRAY['vr', 'gaming', 'playstation', 'oled'], '{"display": "OLED 2000x2040 per eye", "refresh": "90Hz/120Hz", "tracking": "Inside-out", "controllers": "Sense controllers", "haptics": "Headset and controller haptics", "connection": "USB-C"}'),
        
        ('Magic Leap 2', 'magic-leap-2', 'Enterprise-grade augmented reality platform designed for professional use. Features exceptional visual quality, comfortable design, and powerful computing for industrial applications.', 'Enterprise AR platform with exceptional visual quality', 'AR-ML2-ENT', electronics_id, 3299.99, NULL, 8, 'active', false, ARRAY['ar', 'enterprise', 'professional', 'industrial'], '{"display": "1440x1760 per eye", "fov": "70° diagonal", "tracking": "6DOF head and hand", "battery": "7 hours", "weight": "260g", "os": "Android based"}'),
        
        ('HTC Vive Pro 2', 'htc-vive-pro-2', 'Professional VR headset with industry-leading 5K resolution. Perfect for enterprise training, design visualization, and premium gaming experiences with lighthouse tracking.', 'Professional 5K VR headset with lighthouse tracking', 'VR-VIVE-PRO2', electronics_id, 799.99, 899.99, 12, 'active', true, ARRAY['vr', 'professional', '5k', 'lighthouse'], '{"display": "2448x2448 per eye", "refresh": "90Hz/120Hz", "tracking": "SteamVR 2.0", "audio": "Hi-Res headphones", "comfort": "Deluxe strap", "adjustable": "IPD 57-72mm"}'),
        
        ('Smart Mirror AR Display', 'smart-mirror-ar-display', 'Transform your daily routine with our AR-enabled smart mirror. Features fitness tracking, weather updates, news, and virtual try-on capabilities for clothing and makeup.', 'AR-enabled smart mirror for daily routines and virtual try-on', 'HOME-MIRROR-AR', home_id, 1299.99, 1499.99, 10, 'active', true, ARRAY['ar', 'smart-home', 'mirror', 'fitness'], '{"display": "32-inch 4K touchscreen", "camera": "HD with depth sensing", "connectivity": "WiFi, Bluetooth", "features": "Virtual try-on, fitness tracking", "voice": "Alexa and Google Assistant", "installation": "Wall mountable"}');
END $$;

-- ============================================================================
-- FINAL SUCCESS MESSAGE
-- ============================================================================

-- Create a function to show success message
CREATE OR REPLACE FUNCTION show_setup_success() 
RETURNS TEXT AS $$
BEGIN
    RETURN '
    ✅ XRTech Mart Database Setup Complete!
    
    📋 What was created:
    • All tables with proper relationships
    • Row Level Security policies
    • Performance indexes
    • Sample categories and products
    • Site settings and color schemes
    
    🚀 Next steps:
    1. Run: npm run auth:create-super-admin
    2. Start server: npm run dev
    3. Test at: http://localhost:3000
    
    👑 Super Admin can create additional admins
    👥 Customers can signup at /signup
    🛍️ Products ready for VR/AR experiences
    ';
END;
$$ LANGUAGE plpgsql;

-- Show success message
SELECT show_setup_success();

-- ============================================================================
-- END OF SCHEMA
-- ============================================================================