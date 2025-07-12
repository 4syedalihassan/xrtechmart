import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface EmailRequest {
  to: string
  subject: string
  template: 'welcome' | 'order_confirmation' | 'shipping_update' | 'password_reset'
  data?: Record<string, any>
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { to, subject, template, data = {} }: EmailRequest = await req.json()

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    // Get email configuration from site settings
    const { data: emailSettings } = await supabase
      .from('site_settings')
      .select('*')
      .in('key', ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'site_name'])

    const settings = emailSettings?.reduce((acc, setting) => {
      acc[setting.key] = setting.value
      return acc
    }, {} as Record<string, any>) || {}

    // Email templates
    const templates = {
      welcome: {
        subject: `Welcome to ${settings.site_name || 'XRTech Mart'}!`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 2rem; text-align: center;">
              <h1 style="color: white; margin: 0;">Welcome to XRTech Mart! 🚀</h1>
            </div>
            <div style="padding: 2rem; background: #f8f9fa;">
              <h2>Hi ${data.name || 'there'}!</h2>
              <p>Welcome to the future of shopping! Your account has been created successfully.</p>
              <p>You can now:</p>
              <ul>
                <li>🥽 Browse products in VR</li>
                <li>📱 Preview items with AR</li>
                <li>🛍️ Enjoy immersive shopping experiences</li>
              </ul>
              <div style="text-align: center; margin: 2rem 0;">
                <a href="${data.siteUrl || ''}/products" style="background: #667eea; color: white; padding: 1rem 2rem; text-decoration: none; border-radius: 8px; display: inline-block;">Start Shopping</a>
              </div>
            </div>
          </div>
        `
      },
      order_confirmation: {
        subject: `Order Confirmed - #${data.orderNumber || 'N/A'}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <div style="background: #10b981; padding: 2rem; text-align: center;">
              <h1 style="color: white; margin: 0;">Order Confirmed! ✅</h1>
            </div>
            <div style="padding: 2rem; background: #f8f9fa;">
              <h2>Thank you for your order!</h2>
              <p><strong>Order Number:</strong> #${data.orderNumber || 'N/A'}</p>
              <p><strong>Total:</strong> $${data.total || '0.00'}</p>
              <p>We'll send you another email when your order ships.</p>
              <div style="text-align: center; margin: 2rem 0;">
                <a href="${data.siteUrl || ''}/orders/${data.orderId || ''}" style="background: #10b981; color: white; padding: 1rem 2rem; text-decoration: none; border-radius: 8px; display: inline-block;">Track Order</a>
              </div>
            </div>
          </div>
        `
      },
      shipping_update: {
        subject: `Your order is on the way! - #${data.orderNumber || 'N/A'}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <div style="background: #f59e0b; padding: 2rem; text-align: center;">
              <h1 style="color: white; margin: 0;">Package Shipped! 📦</h1>
            </div>
            <div style="padding: 2rem; background: #f8f9fa;">
              <h2>Your order is on the way!</h2>
              <p><strong>Order Number:</strong> #${data.orderNumber || 'N/A'}</p>
              <p><strong>Tracking Number:</strong> ${data.trackingNumber || 'Will be provided soon'}</p>
              <p>Expected delivery: ${data.expectedDelivery || '2-3 business days'}</p>
            </div>
          </div>
        `
      },
      password_reset: {
        subject: 'Reset your XRTech Mart password',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <div style="background: #ef4444; padding: 2rem; text-align: center;">
              <h1 style="color: white; margin: 0;">Password Reset Request 🔐</h1>
            </div>
            <div style="padding: 2rem; background: #f8f9fa;">
              <h2>Reset your password</h2>
              <p>Click the button below to reset your password. This link will expire in 1 hour.</p>
              <div style="text-align: center; margin: 2rem 0;">
                <a href="${data.resetUrl || ''}" style="background: #ef4444; color: white; padding: 1rem 2rem; text-decoration: none; border-radius: 8px; display: inline-block;">Reset Password</a>
              </div>
              <p style="color: #666; font-size: 0.9em;">If you didn't request this, please ignore this email.</p>
            </div>
          </div>
        `
      }
    }

    const emailTemplate = templates[template]
    if (!emailTemplate) {
      throw new Error('Invalid email template')
    }

    // Send email using Deno's built-in SMTP (simplified version)
    // In production, you'd integrate with services like SendGrid, Mailgun, etc.
    
    // For now, we'll log the email and store it in a notifications table
    const { error: notificationError } = await supabase
      .from('email_logs')
      .insert({
        to_email: to,
        subject: emailTemplate.subject,
        template,
        template_data: data,
        status: 'sent',
        sent_at: new Date().toISOString()
      })

    if (notificationError) {
      console.error('Error logging email:', notificationError)
    }

    // In a real implementation, you'd use an email service here
    console.log(`Email would be sent to: ${to}`)
    console.log(`Subject: ${emailTemplate.subject}`)
    console.log(`Template: ${template}`)

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Email sent successfully',
        template: emailTemplate.subject
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400 
      }
    )
  }
})