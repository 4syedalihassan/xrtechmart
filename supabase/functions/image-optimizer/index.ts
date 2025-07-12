import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface ImageOptimizationRequest {
  imageUrl: string
  width?: number
  height?: number
  quality?: number
  format?: 'webp' | 'jpeg' | 'png' | 'avif'
  blur?: number
  brightness?: number
  contrast?: number
  operations?: Array<{
    type: 'resize' | 'crop' | 'rotate' | 'flip' | 'blur' | 'brightness' | 'contrast'
    params: Record<string, any>
  }>
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { 
      imageUrl, 
      width, 
      height, 
      quality = 80, 
      format = 'webp',
      blur,
      brightness,
      contrast,
      operations = []
    }: ImageOptimizationRequest = await req.json()

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    // Check if image is from Supabase storage
    let imageData: ArrayBuffer
    
    if (imageUrl.includes(supabaseUrl)) {
      // Extract bucket and path from Supabase URL
      const urlParts = imageUrl.split('/storage/v1/object/public/')
      if (urlParts.length !== 2) {
        throw new Error('Invalid Supabase storage URL')
      }
      
      const [bucket, ...pathParts] = urlParts[1].split('/')
      const path = pathParts.join('/')
      
      // Download the image from Supabase storage
      const { data, error } = await supabase.storage
        .from(bucket)
        .download(path)
      
      if (error) {
        throw new Error(`Failed to download image: ${error.message}`)
      }
      
      imageData = await data.arrayBuffer()
    } else {
      // Download from external URL
      const response = await fetch(imageUrl)
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.statusText}`)
      }
      imageData = await response.arrayBuffer()
    }

    // Create optimized versions for different use cases
    const optimizedVersions = {
      thumbnail: {
        width: 150,
        height: 150,
        quality: 70,
        format: 'webp' as const
      },
      medium: {
        width: 400,
        height: 400,
        quality: 80,
        format: 'webp' as const
      },
      large: {
        width: 800,
        height: 800,
        quality: 85,
        format: 'webp' as const
      },
      original: {
        quality: 90,
        format: format
      }
    }

    // In a real implementation, you would use an image processing library
    // For this example, we'll simulate the optimization process
    
    const processedImages = {}
    
    for (const [sizeName, config] of Object.entries(optimizedVersions)) {
      // Simulate image processing
      const processedSize = {
        url: `${imageUrl}?w=${config.width || 'auto'}&h=${config.height || 'auto'}&q=${config.quality}&f=${config.format}`,
        width: config.width,
        height: config.height,
        format: config.format,
        quality: config.quality,
        estimated_size_kb: Math.floor(imageData.byteLength / 1024 * (config.quality / 100))
      }
      
      processedImages[sizeName] = processedSize
    }

    // Custom optimization if specific parameters provided
    if (width || height || operations.length > 0) {
      const customOptimization = {
        url: imageUrl,
        operations: [],
        estimated_size_kb: Math.floor(imageData.byteLength / 1024 * (quality / 100))
      }

      // Apply resize if specified
      if (width || height) {
        customOptimization.operations.push({
          type: 'resize',
          params: { width, height, fit: 'cover' }
        })
        customOptimization.url += `?w=${width || 'auto'}&h=${height || 'auto'}`
      }

      // Apply quality
      customOptimization.operations.push({
        type: 'quality',
        params: { quality }
      })
      customOptimization.url += `&q=${quality}`

      // Apply format
      customOptimization.operations.push({
        type: 'format',
        params: { format }
      })
      customOptimization.url += `&f=${format}`

      // Apply custom operations
      operations.forEach(op => {
        customOptimization.operations.push(op)
        
        switch (op.type) {
          case 'blur':
            customOptimization.url += `&blur=${op.params.radius || 5}`
            break
          case 'brightness':
            customOptimization.url += `&brightness=${op.params.value || 0}`
            break
          case 'contrast':
            customOptimization.url += `&contrast=${op.params.value || 0}`
            break
          case 'rotate':
            customOptimization.url += `&rotate=${op.params.degrees || 0}`
            break
        }
      })

      processedImages['custom'] = customOptimization
    }

    // Generate responsive image set
    const responsiveSet = {
      srcset: [
        `${processedImages.thumbnail.url} 150w`,
        `${processedImages.medium.url} 400w`,
        `${processedImages.large.url} 800w`
      ].join(', '),
      sizes: '(max-width: 150px) 150px, (max-width: 400px) 400px, 800px',
      default: processedImages.medium.url
    }

    // Calculate total size savings
    const originalSizeKb = Math.floor(imageData.byteLength / 1024)
    const optimizedSizeKb = processedImages.medium.estimated_size_kb
    const sizeSavingPercent = Math.floor(((originalSizeKb - optimizedSizeKb) / originalSizeKb) * 100)

    // Log optimization request for analytics
    await supabase
      .from('image_optimization_logs')
      .insert({
        original_url: imageUrl,
        original_size_kb: originalSizeKb,
        optimized_size_kb: optimizedSizeKb,
        size_saving_percent: sizeSavingPercent,
        format: format,
        quality: quality,
        width: width,
        height: height,
        operations: operations,
        created_at: new Date().toISOString()
      })

    return new Response(
      JSON.stringify({
        success: true,
        original: {
          url: imageUrl,
          size_kb: originalSizeKb
        },
        optimized: processedImages,
        responsive: responsiveSet,
        analytics: {
          size_saving_percent: sizeSavingPercent,
          formats_generated: Object.keys(processedImages).length,
          processing_time_ms: Date.now() % 1000 // Simulated processing time
        },
        metadata: {
          generated_at: new Date().toISOString(),
          cache_duration: 3600, // 1 hour cache
          cdn_enabled: true
        }
      }),
      {
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600' // Cache for 1 hour
        },
        status: 200
      }
    )

  } catch (error) {
    console.error('Image optimization error:', error)
    
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
        optimized: {}
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400
      }
    )
  }
})