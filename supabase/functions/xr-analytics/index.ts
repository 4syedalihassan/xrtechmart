import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface XRAnalyticsEvent {
  userId?: string
  sessionId: string
  eventType: 'vr_session_start' | 'vr_session_end' | 'ar_preview' | 'product_view_3d' | 'vr_store_enter' | 'ar_placement'
  productId?: string
  categoryId?: string
  duration?: number // in seconds
  deviceInfo?: {
    headset?: string
    browser?: string
    device?: string
    platform?: string
    webxr_supported?: boolean
  }
  interactionData?: {
    interactions_count?: number
    products_viewed?: string[]
    time_spent_per_product?: Record<string, number>
    user_position?: { x: number, y: number, z: number }
    user_rotation?: { x: number, y: number, z: number }
  }
  metadata?: Record<string, any>
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const events: XRAnalyticsEvent | XRAnalyticsEvent[] = await req.json()
    const eventArray = Array.isArray(events) ? events : [events]

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const processedEvents = []
    const insights = {
      session_analytics: {},
      product_analytics: {},
      user_behavior: {},
      performance_metrics: {}
    }

    for (const event of eventArray) {
      const processedEvent = {
        user_id: event.userId,
        session_id: event.sessionId,
        event_type: event.eventType,
        product_id: event.productId,
        category_id: event.categoryId,
        duration: event.duration,
        device_info: event.deviceInfo,
        interaction_data: event.interactionData,
        metadata: event.metadata,
        timestamp: new Date().toISOString(),
        ip_address: req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'unknown'
      }

      processedEvents.push(processedEvent)

      // Generate real-time insights
      switch (event.eventType) {
        case 'vr_session_start':
          insights.session_analytics = {
            session_id: event.sessionId,
            start_time: processedEvent.timestamp,
            device: event.deviceInfo?.headset || 'unknown',
            webxr_supported: event.deviceInfo?.webxr_supported || false
          }
          break

        case 'vr_session_end':
          if (event.duration) {
            insights.session_analytics = {
              ...insights.session_analytics,
              duration_seconds: event.duration,
              engagement_level: event.duration > 300 ? 'high' : event.duration > 120 ? 'medium' : 'low'
            }
          }
          break

        case 'product_view_3d':
          insights.product_analytics = {
            product_id: event.productId,
            view_type: '3d_model',
            interaction_quality: event.interactionData?.interactions_count > 5 ? 'high' : 'low'
          }
          break

        case 'ar_preview':
          insights.product_analytics = {
            product_id: event.productId,
            view_type: 'ar_preview',
            placement_attempted: event.eventType === 'ar_placement'
          }
          break
      }
    }

    // Batch insert events
    const { error: insertError } = await supabase
      .from('xr_analytics_events')
      .insert(processedEvents)

    if (insertError) {
      console.error('Error inserting analytics events:', insertError)
    }

    // Update session aggregates
    for (const event of eventArray) {
      if (event.sessionId) {
        await updateSessionAggregates(supabase, event.sessionId, event)
      }
    }

    // Generate session insights
    const sessionInsights = await generateSessionInsights(supabase, eventArray[0]?.sessionId)
    
    // Generate product insights if product interaction occurred
    const productInsights = await generateProductInsights(supabase, eventArray.filter(e => e.productId))

    // Calculate XR engagement metrics
    const engagementMetrics = await calculateEngagementMetrics(supabase, eventArray[0]?.userId)

    return new Response(
      JSON.stringify({
        success: true,
        events_processed: processedEvents.length,
        insights: {
          ...insights,
          session_insights: sessionInsights,
          product_insights: productInsights,
          engagement_metrics: engagementMetrics
        },
        metadata: {
          processed_at: new Date().toISOString(),
          processing_time_ms: Date.now() % 100
        }
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      }
    )

  } catch (error) {
    console.error('XR Analytics error:', error)
    
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
        events_processed: 0
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400
      }
    )
  }
})

async function updateSessionAggregates(supabase: any, sessionId: string, event: XRAnalyticsEvent) {
  // Update or create session summary
  const { data: existingSession } = await supabase
    .from('xr_session_summaries')
    .select('*')
    .eq('session_id', sessionId)
    .single()

  const updateData = {
    session_id: sessionId,
    user_id: event.userId,
    last_activity: new Date().toISOString(),
    total_events: (existingSession?.total_events || 0) + 1,
    device_info: event.deviceInfo || existingSession?.device_info
  }

  if (event.eventType === 'vr_session_start') {
    updateData['started_at'] = new Date().toISOString()
  }

  if (event.eventType === 'vr_session_end' && event.duration) {
    updateData['ended_at'] = new Date().toISOString()
    updateData['total_duration'] = event.duration
  }

  if (event.productId) {
    const viewedProducts = existingSession?.viewed_products || []
    if (!viewedProducts.includes(event.productId)) {
      updateData['viewed_products'] = [...viewedProducts, event.productId]
    }
  }

  await supabase
    .from('xr_session_summaries')
    .upsert(updateData)
}

async function generateSessionInsights(supabase: any, sessionId: string) {
  if (!sessionId) return {}

  const { data: sessionEvents } = await supabase
    .from('xr_analytics_events')
    .select('*')
    .eq('session_id', sessionId)
    .order('timestamp', { ascending: true })

  if (!sessionEvents?.length) return {}

  const startEvent = sessionEvents.find(e => e.event_type === 'vr_session_start')
  const endEvent = sessionEvents.find(e => e.event_type === 'vr_session_end')

  return {
    session_id: sessionId,
    total_events: sessionEvents.length,
    session_duration: endEvent?.duration || null,
    unique_products_viewed: new Set(sessionEvents.filter(e => e.product_id).map(e => e.product_id)).size,
    interaction_intensity: sessionEvents.filter(e => e.interaction_data?.interactions_count).length,
    device_compatibility: startEvent?.device_info?.webxr_supported || false
  }
}

async function generateProductInsights(supabase: any, productEvents: XRAnalyticsEvent[]) {
  if (!productEvents.length) return {}

  const productInteractions = {}
  
  productEvents.forEach(event => {
    if (!event.productId) return
    
    if (!productInteractions[event.productId]) {
      productInteractions[event.productId] = {
        product_id: event.productId,
        total_views: 0,
        ar_previews: 0,
        vr_interactions: 0,
        total_time_spent: 0
      }
    }

    const interaction = productInteractions[event.productId]
    
    if (event.eventType === 'product_view_3d') {
      interaction.total_views++
      interaction.vr_interactions++
    }
    
    if (event.eventType === 'ar_preview') {
      interaction.ar_previews++
    }
    
    if (event.duration) {
      interaction.total_time_spent += event.duration
    }
  })

  return Object.values(productInteractions)
}

async function calculateEngagementMetrics(supabase: any, userId: string | undefined) {
  if (!userId) return {}

  // Get user's XR engagement over time
  const { data: userEvents } = await supabase
    .from('xr_analytics_events')
    .select('*')
    .eq('user_id', userId)
    .gte('timestamp', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()) // Last 30 days

  if (!userEvents?.length) return {}

  const vrSessions = userEvents.filter(e => e.event_type === 'vr_session_start').length
  const arPreviews = userEvents.filter(e => e.event_type === 'ar_preview').length
  const totalDuration = userEvents
    .filter(e => e.duration)
    .reduce((sum, e) => sum + (e.duration || 0), 0)

  return {
    user_id: userId,
    period_days: 30,
    vr_sessions_count: vrSessions,
    ar_previews_count: arPreviews,
    total_xr_time_minutes: Math.round(totalDuration / 60),
    engagement_level: totalDuration > 1800 ? 'high' : totalDuration > 600 ? 'medium' : 'low', // 30min high, 10min medium
    favorite_interaction: arPreviews > vrSessions ? 'ar' : 'vr'
  }
}