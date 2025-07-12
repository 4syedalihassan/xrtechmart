const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Supabase configuration
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
throw new Error('Missing Supabase configuration. Please check your .env file.');
}

// Public client (for general queries)
const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client (for admin operations)
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);

// Database helper functions
class Database {
constructor() {
this.client = supabase;
this.admin = supabaseAdmin;
}

// Products
async getProducts(filters = {}) {
let query = this.client
.from('products')
.select(`
*,
categories(name, slug),
product_images(image_url, alt_text, is_primary),
product_3d_models(model_url, model_type, is_vr_ready, is_ar_ready)
`)
.eq('status', 'active');

if (filters.category) {
query = query.eq('categories.slug', filters.category);
}

if (filters.search) {
query = query.or(`name.ilike.%${filters.search}%,description.ilike.%${filters.search}%`);
}

if (filters.featured) {
query = query.eq('featured', true);
}

const { data, error } = await query;
if (error) throw error;
return data;
}

async getProductById(id) {
const { data, error } = await this.client
.from('products')
.select(`
*,
categories(name, slug),
product_images(image_url, alt_text, is_primary, sort_order),
product_3d_models(model_url, model_type, is_vr_ready, is_ar_ready),
reviews(id, rating, title, content, created_at, users(full_name))
`)
.eq('id', id)
.single();

if (error) throw error;
return data;
}

async getProductBySlug(slug) {
const { data, error } = await this.client
.from('products')
.select(`
*,
categories(name, slug),
product_images(image_url, alt_text, is_primary, sort_order),
product_3d_models(model_url, model_type, is_vr_ready, is_ar_ready),
reviews(id, rating, title, content, created_at, users(full_name))
`)
.eq('slug', slug)
.single();

if (error) throw error;
return data;
}

// Categories
async getCategories() {
const { data, error } = await this.client
.from('categories')
.select('*')
.eq('is_active', true)
.order('sort_order');

if (error) throw error;
return data;
}

// Users
async getUserById(id) {
const { data, error } = await this.client
.from('users')
.select('*')
.eq('id', id)
.single();

if (error) throw error;
return data;
}

async createUser(userData) {
const { data, error } = await this.admin
.from('users')
.insert(userData)
.select()
.single();

if (error) throw error;
return data;
}

async updateUser(id, userData) {
const { data, error } = await this.client
.from('users')
.update(userData)
.eq('id', id)
.select()
.single();

if (error) throw error;
return data;
}

// Cart
async getCartItems(userId, sessionId) {
let query = this.client
.from('cart_items')
.select(`
*,
products(id, name, slug, price, product_images(image_url, is_primary))
`);

if (userId) {
query = query.eq('user_id', userId);
} else if (sessionId) {
query = query.eq('session_id', sessionId);
}

const { data, error } = await query;
if (error) throw error;
return data || [];
}

async addToCart(productId, quantity, userId, sessionId) {
const cartData = {
product_id: productId,
quantity: quantity,
user_id: userId,
session_id: sessionId
};

const { data, error } = await this.client
.from('cart_items')
.upsert(cartData, {
onConflict: userId ? 'user_id,product_id' : 'session_id,product_id',
ignoreDuplicates: false
})
.select()
.single();

if (error) throw error;
return data;
}

async updateCartItem(id, quantity) {
const { data, error } = await this.client
.from('cart_items')
.update({ quantity })
.eq('id', id)
.select()
.single();

if (error) throw error;
return data;
}

async removeFromCart(id) {
const { error } = await this.client
.from('cart_items')
.delete()
.eq('id', id);

if (error) throw error;
return true;
}

async clearCart(userId, sessionId) {
let query = this.client.from('cart_items').delete();

if (userId) {
query = query.eq('user_id', userId);
} else if (sessionId) {
query = query.eq('session_id', sessionId);
}

const { error } = await query;
if (error) throw error;
return true;
}

// Orders
async createOrder(orderData) {
const { data, error } = await this.client
.from('orders')
.insert(orderData)
.select()
.single();

if (error) throw error;
return data;
}

async getOrdersByUser(userId) {
const { data, error } = await this.client
.from('orders')
.select(`
*,
order_items(*)
`)
.eq('user_id', userId)
.order('created_at', { ascending: false });

if (error) throw error;
return data;
}

async getOrderById(id) {
const { data, error } = await this.client
.from('orders')
.select(`
*,
order_items(*)
`)
.eq('id', id)
.single();

if (error) throw error;
return data;
}

// Reviews
async getProductReviews(productId) {
const { data, error } = await this.client
.from('reviews')
.select(`
*,
users(full_name, avatar_url)
`)
.eq('product_id', productId)
.eq('is_approved', true)
.order('created_at', { ascending: false });

if (error) throw error;
return data;
}

async createReview(reviewData) {
const { data, error } = await this.client
.from('reviews')
.insert(reviewData)
.select()
.single();

if (error) throw error;
return data;
}

// Newsletter
async subscribeNewsletter(email) {
const { data, error } = await this.client
.from('newsletter_subscribers')
.upsert({ email }, { onConflict: 'email' })
.select()
.single();

if (error) throw error;
return data;
}

// Site Settings
async getSiteSettings() {
const { data, error } = await this.client
.from('site_settings')
.select('*');

if (error) throw error;

// Convert to key-value object
const settings = {};
data.forEach(setting => {
settings[setting.key] = setting.value;
});

return settings;
}

async updateSiteSetting(key, value) {
const { data, error } = await this.admin
.from('site_settings')
.upsert({ key, value }, { onConflict: 'key' })
.select()
.single();

if (error) throw error;
return data;
}

// Admin functions
async getAllProducts(page = 1, limit = 20) {
const from = (page - 1) * limit;
const to = from + limit - 1;

const { data, error, count } = await this.admin
.from('products')
.select(`
*,
categories(name, slug),
product_images(image_url, is_primary)
`, { count: 'exact' })
.range(from, to)
.order('created_at', { ascending: false });

if (error) throw error;
return { data, count };
}

async createProduct(productData) {
const { data, error } = await this.admin
.from('products')
.insert(productData)
.select()
.single();

if (error) throw error;
return data;
}

async updateProduct(id, productData) {
const { data, error } = await this.admin
.from('products')
.update(productData)
.eq('id', id)
.select()
.single();

if (error) throw error;
return data;
}

async deleteProduct(id) {
const { error } = await this.admin
.from('products')
.delete()
.eq('id', id);

if (error) throw error;
return true;
}

async getAllOrders(page = 1, limit = 20) {
const from = (page - 1) * limit;
const to = from + limit - 1;

const { data, error, count } = await this.admin
.from('orders')
.select(`
*,
users(full_name, email),
order_items(*)
`, { count: 'exact' })
.range(from, to)
.order('created_at', { ascending: false });

if (error) throw error;
return { data, count };
}

async updateOrderStatus(id, status) {
const { data, error } = await this.admin
.from('orders')
.update({ status })
.eq('id', id)
.select()
.single();

if (error) throw error;
return data;
}

// File upload helpers
async uploadFile(bucket, path, file) {
const { data, error } = await this.admin.storage
.from(bucket)
.upload(path, file, {
cacheControl: '3600',
upsert: false
});

if (error) throw error;
return data;
}

async getPublicUrl(bucket, path) {
const { data } = this.admin.storage
.from(bucket)
.getPublicUrl(path);

return data.publicUrl;
}

async deleteFile(bucket, path) {
const { error } = await this.admin.storage
.from(bucket)
.remove([path]);

if (error) throw error;
return true;
}
}

// Export instances
module.exports = {
supabase,
supabaseAdmin,
Database: new Database()
};