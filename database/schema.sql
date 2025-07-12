-- XRTech Mart Database Schema for Supabase
-- Run this in your Supabase SQL Editor

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create custom types
CREATE TYPE user_role AS ENUM ('customer', 'admin', 'super_admin');
CREATE TYPE order_status AS ENUM ('pending', 'processing', 'shipped', 'delivered', 'cancelled');
CREATE TYPE product_status AS ENUM ('active', 'inactive', 'draft', 'out_of_stock');

-- Users table (extends Supabase auth.users)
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

-- Categories table
CREATE TABLE public.categories (
                                   id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
                                   name TEXT NOT NULL UNIQUE,
                                   slug TEXT NOT NULL UNIQUE,
                                   description TEXT,
                                   image_url TEXT,
                                   parent_id UUID REFERENCES public.categories(id),
                                   sort_order INTEGER DEFAULT 0,
                                   is_active BOOLEAN DEFAULT true,
                                   created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                                   updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Products table
CREATE TABLE public.products (
                                 id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
                                 name TEXT NOT NULL,
                                 slug TEXT NOT NULL UNIQUE,
                                 description TEXT,
                                 short_description TEXT,
                                 sku TEXT UNIQUE,
                                 category_id UUID REFERENCES public.categories(id),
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

-- Product images table
CREATE TABLE public.product_images (
                                       id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
                                       product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
                                       image_url TEXT NOT NULL,
                                       alt_text TEXT,
                                       sort_order INTEGER DEFAULT 0,
                                       is_primary BOOLEAN DEFAULT false,
                                       created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Product 3D models table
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

-- Addresses table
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

-- Orders table
CREATE TABLE public.orders (
                               id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
                               order_number TEXT NOT NULL UNIQUE,
                               user_id UUID REFERENCES public.users(id),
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

-- Order items table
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

-- Reviews table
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

-- Shopping cart table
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

-- Wishlist table
CREATE TABLE public.wishlist_items (
                                       id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
                                       user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
                                       product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
                                       created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                                       UNIQUE(user_id, product_id)
);

-- Site settings table
CREATE TABLE public.site_settings (
                                      id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
                                      key TEXT NOT NULL UNIQUE,
                                      value JSONB,
                                      description TEXT,
                                      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                                      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Newsletter subscribers table
CREATE TABLE public.newsletter_subscribers (
                                               id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
                                               email TEXT NOT NULL UNIQUE,
                                               is_active BOOLEAN DEFAULT true,
                                               subscribed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                                               unsubscribed_at TIMESTAMP WITH TIME ZONE
);

-- Notifications table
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

-- Color schemes table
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

-- Create indexes for better performance
CREATE INDEX idx_products_category ON public.products(category_id);
CREATE INDEX idx_products_status ON public.products(status);
CREATE INDEX idx_products_featured ON public.products(featured);
CREATE INDEX idx_product_images_product ON public.product_images(product_id);
CREATE INDEX idx_orders_user ON public.orders(user_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_order_items_order ON public.order_items(order_id);
CREATE INDEX idx_reviews_product ON public.reviews(product_id);
CREATE INDEX idx_cart_items_user ON public.cart_items(user_id);
CREATE INDEX idx_cart_items_session ON public.cart_items(session_id);

-- Create functions for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers for updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_categories_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_reviews_updated_at BEFORE UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cart_items_updated_at BEFORE UPDATE ON public.cart_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_site_settings_updated_at BEFORE UPDATE ON public.site_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security (RLS) Policies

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
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- Users policies
CREATE POLICY "Users can view their own profile" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update their own profile" ON public.users FOR UPDATE USING (auth.uid() = id);

-- Public read policies for products and categories
CREATE POLICY "Anyone can view active categories" ON public.categories FOR SELECT USING (is_active = true);
CREATE POLICY "Anyone can view active products" ON public.products FOR SELECT USING (status = 'active');
CREATE POLICY "Anyone can view product images" ON public.product_images FOR SELECT USING (true);
CREATE POLICY "Anyone can view product 3D models" ON public.product_3d_models FOR SELECT USING (true);

-- Addresses policies
CREATE POLICY "Users can manage their own addresses" ON public.addresses FOR ALL USING (auth.uid() = user_id);

-- Orders policies
CREATE POLICY "Users can view their own orders" ON public.orders FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own order items" ON public.order_items FOR SELECT USING (
                                                                                   EXISTS (SELECT 1 FROM public.orders WHERE orders.id = order_items.order_id AND orders.user_id = auth.uid())
                                                                                   );

-- Reviews policies
CREATE POLICY "Anyone can view approved reviews" ON public.reviews FOR SELECT USING (is_approved = true);
CREATE POLICY "Users can create reviews" ON public.reviews FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own reviews" ON public.reviews FOR UPDATE USING (auth.uid() = user_id);

-- Cart policies
CREATE POLICY "Users can manage their own cart" ON public.cart_items FOR ALL USING (auth.uid() = user_id);

-- Wishlist policies
CREATE POLICY "Users can manage their own wishlist" ON public.wishlist_items FOR ALL USING (auth.uid() = user_id);

-- Admin policies (users with admin role)
CREATE POLICY "Admins can manage everything" ON public.categories FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role IN ('admin', 'super_admin'))
);

CREATE POLICY "Admins can manage products" ON public.products FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role IN ('admin', 'super_admin'))
);

CREATE POLICY "Admins can manage product images" ON public.product_images FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role IN ('admin', 'super_admin'))
);

CREATE POLICY "Admins can manage 3D models" ON public.product_3d_models FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role IN ('admin', 'super_admin'))
);

CREATE POLICY "Admins can view all orders" ON public.orders FOR SELECT USING (
                                                                                                              EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role IN ('admin', 'super_admin'))
                                                                                                              );

CREATE POLICY "Admins can manage reviews" ON public.reviews FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role IN ('admin', 'super_admin'))
);

CREATE POLICY "Admins can manage site settings" ON public.site_settings FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role IN ('admin', 'super_admin'))
);

-- Insert initial data

-- Default categories
INSERT INTO public.categories (name, slug, description, sort_order) VALUES
                                                                        ('Produce', 'produce', 'Fresh fruits and vegetables', 1),
                                                                        ('Bakery', 'bakery', 'Fresh bread, pastries, and baked goods', 2),
                                                                        ('Dairy', 'dairy', 'Milk, cheese, yogurt, and dairy products', 3),
                                                                        ('Beverages', 'beverages', 'Juices, soft drinks, and beverages', 4),
                                                                        ('Meat & Seafood', 'meat-seafood', 'Fresh meat, poultry, and seafood', 5),
                                                                        ('Frozen Foods', 'frozen', 'Frozen vegetables, meals, and desserts', 6),
                                                                        ('Pantry', 'pantry', 'Canned goods, pasta, rice, and dry goods', 7),
                                                                        ('Snacks', 'snacks', 'Chips, crackers, nuts, and snack foods', 8);

-- Site settings
INSERT INTO public.site_settings (key, value, description) VALUES
                                                               ('site_name', '"XRTech Mart"', 'The name of the website'),
                                                               ('site_description', '"Experience grocery shopping in a new dimension with VR and AR technology"', 'Site description for SEO'),
                                                               ('logo_url', '"/images/logo.png"', 'Main logo URL'),
                                                               ('favicon_url', '"/images/favicon.ico"', 'Favicon URL'),
                                                               ('currency', '"USD"', 'Default currency'),
                                                               ('tax_rate', '0.08', 'Default tax rate (8%)'),
                                                               ('shipping_rate', '5.99', 'Standard shipping rate'),
                                                               ('free_shipping_threshold', '50.00', 'Minimum order for free shipping'),
                                                               ('enable_xr_features', 'true', 'Enable VR/AR features'),
                                                               ('admin_email', '"admin@xrtechmart.com"', 'Admin contact email'),
                                                               ('support_email', '"support@xrtechmart.com"', 'Customer support email'),
                                                               ('social_facebook', '"https://facebook.com/xrtechmart"', 'Facebook page URL'),
                                                               ('social_twitter', '"https://twitter.com/xrtechmart"', 'Twitter profile URL'),
                                                               ('social_instagram', '"https://instagram.com/xrtechmart"', 'Instagram profile URL'),
                                                               ('primary_color', '"#3b82f6"', 'Primary brand color'),
                                                               ('secondary_color', '"#8b5cf6"', 'Secondary brand color'),
                                                               ('accent_color', '"#10b981"', 'Accent color'),
                                                               ('background_light', '"#f8fafc"', 'Light theme background'),
                                                               ('background_dark', '"#1e293b"', 'Dark theme background'),
                                                               ('text_light', '"#1f2937"', 'Light theme text color'),
                                                               ('text_dark', '"#f1f5f9"', 'Dark theme text color');

-- Default color schemes
INSERT INTO public.color_schemes (name, primary_color, secondary_color, accent_color, background_light, background_dark, text_light, text_dark, is_default) VALUES
                                                                                                                                                                    ('Default Blue', '#3b82f6', '#8b5cf6', '#10b981', '#f8fafc', '#1e293b', '#1f2937', '#f1f5f9', true),
                                                                                                                                                                    ('Ocean Breeze', '#0ea5e9', '#06b6d4', '#10b981', '#f0f9ff', '#0c4a6e', '#0f172a', '#f8fafc', false),
                                                                                                                                                                    ('Forest Green', '#059669', '#16a34a', '#eab308', '#f0fdf4', '#14532d', '#1f2937', '#f1f5f9', false),
                                                                                                                                                                    ('Sunset Orange', '#ea580c', '#f97316', '#eab308', '#fff7ed', '#9a3412', '#1f2937', '#f1f5f9', false),
                                                                                                                                                                    ('Royal Purple', '#7c3aed', '#a855f7', '#ec4899', '#faf5ff', '#581c87', '#1f2937', '#f1f5f9', false),
                                                                                                                                                                    ('Crimson Red', '#dc2626', '#ef4444', '#f97316', '#fef2f2', '#7f1d1d', '#1f2937', '#f1f5f9', false);

-- Sample products (you can remove these and add via admin panel)
DO $$
DECLARE
produce_id UUID;
    dairy_id UUID;
    bakery_id UUID;
    beverages_id UUID;
BEGIN
    -- Get category IDs
SELECT id INTO produce_id FROM public.categories WHERE slug = 'produce';
SELECT id INTO dairy_id FROM public.categories WHERE slug = 'dairy';
SELECT id INTO bakery_id FROM public.categories WHERE slug = 'bakery';
SELECT id INTO beverages_id FROM public.categories WHERE slug = 'beverages';

-- Insert sample products
INSERT INTO public.products (name, slug, description, short_description, sku, category_id, price, compare_price, inventory_quantity, status, featured, tags, nutrition_facts, specifications) VALUES
                                                                                                                                                                                                  ('Premium Organic Bananas', 'premium-organic-bananas', 'Experience the finest quality bananas sourced directly from organic farms in Ecuador. These premium bananas are hand-picked at the perfect ripeness and delivered fresh to ensure maximum flavor and nutritional value.', 'Fresh, organic bananas from Ecuador - Perfect for smoothies, baking, or snacking', 'BANANA-ORG-001', produce_id, 2.99, 3.49, 45, 'active', true, ARRAY['organic', 'fresh', 'healthy'], '{"calories": "89 kcal", "carbs": "22.8g", "fiber": "2.6g", "potassium": "358mg", "vitamin_b6": "0.4mg", "vitamin_c": "8.7mg"}', '{"origin": "Ecuador", "weight": "~1.5 lbs per bunch", "storage": "Room temperature", "shelf_life": "5-7 days", "organic": "USDA Certified Organic"}'),

                                                                                                                                                                                                  ('Fresh Whole Milk', 'fresh-whole-milk', 'Rich and creamy whole milk from local farms. Perfect for drinking, cereal, coffee, and cooking. Our milk is pasteurized and comes from grass-fed cows.', 'Rich, creamy whole milk from local farms', 'MILK-WHOLE-001', dairy_id, 4.49, NULL, 32, 'active', true, ARRAY['fresh', 'local', 'dairy'], '{"calories": "150 kcal", "protein": "8g", "calcium": "276mg", "vitamin_d": "2.9mcg", "fat": "8g"}', '{"volume": "1 gallon", "fat_content": "3.25%", "pasteurized": "Yes", "source": "Local farms", "shelf_life": "7-10 days refrigerated"}'),

                                                                                                                                                                                                  ('Artisan Sourdough Bread', 'artisan-sourdough-bread', 'Handcrafted sourdough bread made with traditional fermentation methods. Our bakers use only flour, water, salt, and time to create this perfect loaf with a crispy crust and soft interior.', 'Handcrafted sourdough bread with traditional fermentation', 'BREAD-SOUR-001', bakery_id, 5.99, NULL, 18, 'active', true, ARRAY['artisan', 'handmade', 'fresh'], '{"calories": "80 kcal", "carbs": "15g", "protein": "3g", "fiber": "1g", "sodium": "170mg"}', '{"weight": "1.5 lbs", "ingredients": "Flour, water, salt, sourdough starter", "baking_method": "Stone oven", "shelf_life": "3-5 days"}'),

                                                                                                                                                                                                  ('Premium Orange Juice', 'premium-orange-juice', 'Freshly squeezed orange juice made from premium Valencia oranges. No added sugars, preservatives, or artificial flavors. Just pure, natural orange goodness packed with Vitamin C.', 'Freshly squeezed orange juice from Valencia oranges', 'JUICE-ORA-001', beverages_id, 6.99, NULL, 24, 'active', false, ARRAY['fresh', 'natural', 'vitamin-c'], '{"calories": "110 kcal", "vitamin_c": "124mg", "folate": "40mcg", "potassium": "496mg", "sugar": "21g"}', '{"volume": "64 fl oz", "variety": "Valencia oranges", "no_additives": "No added sugar or preservatives", "shelf_life": "7-10 days refrigerated"}'
                                                                                                                                                                                                  );
END $$;