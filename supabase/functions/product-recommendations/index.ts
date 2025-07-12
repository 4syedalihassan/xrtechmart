import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface RecommendationRequest {
  userId?: string
  productId?: string
  type: 'user_based' | 'product_based' | 'trending' | 'ar_vr_focused'
  limit?: number
  categoryId?: string
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { userId, productId, type, limit = 10, categoryId }: RecommendationRequest = await req.json()

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    let recommendations = []

    switch (type) {
      case 'user_based':
        // Recommend based on user's order history and preferences
        if (userId) {
          // Get user's order history
          const { data: orderHistory } = await supabase
            .from('order_items')
            .select(`
              product_id,
              quantity,
              orders!inner(user_id)
            `)
            .eq('orders.user_id', userId)

          // Get categories user has bought from
          const { data: userCategories } = await supabase
            .from('order_items')
            .select(`
              products!inner(category_id),
              orders!inner(user_id)
            `)
            .eq('orders.user_id', userId)

          const categoryIds = [...new Set(userCategories?.map(item => item.products.category_id) || [])]

          // Find similar products in those categories
          let query = supabase
            .from('products')
            .select(`
              *,
              categories(name),
              product_images(image_url, is_primary)
            `)
            .eq('status', 'active')
            .limit(limit)

          if (categoryIds.length > 0) {
            query = query.in('category_id', categoryIds)
          }

          const { data: products } = await query

          recommendations = products?.map(product => ({
            ...product,
            reason: 'Based on your previous purchases',
            confidence: 0.8
          })) || []
        }
        break

      case 'product_based':
        // Recommend similar products
        if (productId) {
          // Get the current product's category and tags
          const { data: currentProduct } = await supabase
            .from('products')
            .select('category_id, tags, price')
            .eq('id', productId)
            .single()

          if (currentProduct) {
            // Find products in same category with similar price range
            const priceMin = currentProduct.price * 0.7
            const priceMax = currentProduct.price * 1.3

            const { data: products } = await supabase
              .from('products')
              .select(`
                *,
                categories(name),
                product_images(image_url, is_primary)
              `)
              .eq('category_id', currentProduct.category_id)
              .neq('id', productId)
              .eq('status', 'active')
              .gte('price', priceMin)
              .lte('price', priceMax)
              .limit(limit)

            recommendations = products?.map(product => ({
              ...product,
              reason: 'Similar products you might like',
              confidence: 0.7
            })) || []
          }
        }
        break

      case 'trending':
        // Get trending products based on recent orders and views
        const { data: trendingProducts } = await supabase
          .from('products')
          .select(`
            *,
            categories(name),
            product_images(image_url, is_primary),
            order_items(quantity)
          `)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(limit)

        recommendations = trendingProducts?.map(product => ({
          ...product,
          reason: 'Trending now',
          confidence: 0.6,
          popularity_score: product.order_items?.reduce((sum, item) => sum + item.quantity, 0) || 0
        })) || []
        break

      case 'ar_vr_focused':
        // Recommend VR/AR compatible products
        const { data: xrProducts } = await supabase
          .from('products')
          .select(`
            *,
            categories(name),
            product_images(image_url, is_primary),
            product_3d_models(model_url, is_vr_ready, is_ar_ready)
          `)
          .eq('status', 'active')
          .not('product_3d_models', 'is', null)
          .limit(limit)

        recommendations = xrProducts?.map(product => ({
          ...product,
          reason: 'Perfect for VR/AR experience',
          confidence: 0.9,
          xr_features: {
            has_3d_model: product.product_3d_models?.length > 0,
            vr_ready: product.product_3d_models?.some(model => model.is_vr_ready),
            ar_ready: product.product_3d_models?.some(model => model.is_ar_ready)
          }
        })) || []
        break

      default:
        // Default to featured products
        const { data: featuredProducts } = await supabase
          .from('products')
          .select(`
            *,
            categories(name),
            product_images(image_url, is_primary)
          `)
          .eq('status', 'active')
          .eq('featured', true)
          .limit(limit)

        recommendations = featuredProducts?.map(product => ({
          ...product,
          reason: 'Featured products',
          confidence: 0.5
        })) || []
    }

    // Sort by confidence and add additional scoring
    recommendations = recommendations
      .sort((a, b) => (b.confidence || 0) - (a.confidence || 0))
      .map((product, index) => ({
        ...product,
        recommendation_rank: index + 1,
        primary_image: product.product_images?.find(img => img.is_primary)?.image_url || 
                      product.product_images?.[0]?.image_url || 
                      '/images/placeholder.jpg'
      }))

    // Add personalization boost if user data is available
    if (userId) {
      // Get user's wishlist to boost those products
      const { data: wishlist } = await supabase
        .from('wishlist_items')
        .select('product_id')
        .eq('user_id', userId)

      const wishlistIds = new Set(wishlist?.map(item => item.product_id) || [])

      recommendations = recommendations.map(product => ({
        ...product,
        confidence: wishlistIds.has(product.id) ? 
          Math.min((product.confidence || 0) + 0.2, 1.0) : 
          product.confidence,
        is_in_wishlist: wishlistIds.has(product.id)
      }))
    }

    // Log recommendation request for analytics
    await supabase
      .from('recommendation_logs')
      .insert({
        user_id: userId,
        product_id: productId,
        recommendation_type: type,
        results_count: recommendations.length,
        category_id: categoryId,
        created_at: new Date().toISOString()
      })

    return new Response(
      JSON.stringify({
        success: true,
        recommendations: recommendations.slice(0, limit),
        metadata: {
          type,
          count: recommendations.length,
          generated_at: new Date().toISOString()
        }
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      }
    )

  } catch (error) {
    console.error('Recommendation error:', error)
    
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
        recommendations: []
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400
      }
    )
  }
})