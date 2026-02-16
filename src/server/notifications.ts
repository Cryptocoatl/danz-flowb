import { supabase } from '@/lib/supabase';
import axios from 'axios';
import type { Notification } from '@/types';

// ============================================
// NOTIFICATION SERVICE
// ============================================

type NotificationChannel = 'telegram' | 'email' | 'whatsapp' | 'push';

interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

interface NotificationResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// ============================================
// MAIN NOTIFICATION FUNCTION
// ============================================

export async function sendNotification(
  userId: string,
  channel: NotificationChannel,
  payload: NotificationPayload
): Promise<NotificationResult> {
  // Store notification in database
  const { data: notification, error: dbError } = await supabase
    .from('notifications')
    .insert({
      user_id: userId,
      channel,
      title: payload.title,
      body: payload.body,
      data: payload.data || {},
      status: 'pending',
    })
    .select()
    .single();

  if (dbError) {
    console.error('Error storing notification:', dbError);
    return { success: false, error: 'Failed to store notification' };
  }

  // Send via appropriate channel
  let result: NotificationResult;

  switch (channel) {
    case 'telegram':
      result = await sendTelegramNotification(userId, payload);
      break;
    case 'email':
      result = await sendEmailNotification(userId, payload);
      break;
    case 'whatsapp':
      result = await sendWhatsAppNotification(userId, payload);
      break;
    case 'push':
      result = await sendPushNotification(userId, payload);
      break;
    default:
      result = { success: false, error: 'Unknown notification channel' };
  }

  // Update notification status
  await supabase
    .from('notifications')
    .update({
      status: result.success ? 'sent' : 'failed',
      sent_at: result.success ? new Date().toISOString() : null,
    })
    .eq('id', notification.id);

  return result;
}

// ============================================
// TELEGRAM BOT NOTIFICATIONS
// ============================================

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_API_URL = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;

interface TelegramUserConfig {
  chat_id: string;
}

async function getTelegramChatId(userId: string): Promise<string | null> {
  // Get user's Telegram config from their settings
  const { data: user } = await supabase
    .from('users')
    .select('encrypted_data')
    .eq('id', userId)
    .single();

  if (!user?.encrypted_data) return null;

  try {
    // Decrypt and parse user data
    const { decryptUserData } = await import('@/lib/privacy');
    const userData = decryptUserData(user.encrypted_data);
    return (userData.socialProfiles?.telegram as string) || null;
  } catch {
    return null;
  }
}

async function sendTelegramNotification(
  userId: string,
  payload: NotificationPayload
): Promise<NotificationResult> {
  if (!TELEGRAM_BOT_TOKEN) {
    console.warn('Telegram bot token not configured');
    return { success: false, error: 'Telegram not configured' };
  }

  const chatId = await getTelegramChatId(userId);
  if (!chatId) {
    return { success: false, error: 'User has no Telegram chat ID' };
  }

  try {
    const message = `*${payload.title}*\n\n${payload.body}`;

    const response = await axios.post(`${TELEGRAM_API_URL}/sendMessage`, {
      chat_id: chatId,
      text: message,
      parse_mode: 'Markdown',
    });

    return {
      success: true,
      messageId: response.data.result.message_id.toString(),
    };
  } catch (error) {
    console.error('Telegram notification error:', error);
    return { success: false, error: 'Failed to send Telegram message' };
  }
}

// Telegram bot command handlers
export async function handleTelegramCommand(
  chatId: string,
  command: string,
  args: string[]
): Promise<string> {
  switch (command) {
    case '/start':
      return 'Welcome to DANZ Bot! Link your account in the app to receive notifications.';

    case '/status':
      return 'Checking your status...';

    case '/missions':
      return 'View your missions at https://danz.now/missions';

    case '/help':
      return `
Available commands:
/start - Start the bot
/status - Check your status
/missions - View available missions
/rewards - View available rewards
/help - Show this help message
      `.trim();

    default:
      return 'Unknown command. Use /help for available commands.';
  }
}

// ============================================
// EMAIL NOTIFICATIONS (RESEND)
// ============================================

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@danz.now';

async function getUserEmail(userId: string): Promise<string | null> {
  const { data: user } = await supabase
    .from('users')
    .select('email')
    .eq('id', userId)
    .single();

  return user?.email || null;
}

async function sendEmailNotification(
  userId: string,
  payload: NotificationPayload
): Promise<NotificationResult> {
  if (!RESEND_API_KEY) {
    console.warn('Resend API key not configured');
    return { success: false, error: 'Email not configured' };
  }

  const email = await getUserEmail(userId);
  if (!email) {
    return { success: false, error: 'User has no email address' };
  }

  try {
    const response = await axios.post(
      'https://api.resend.com/emails',
      {
        from: FROM_EMAIL,
        to: email,
        subject: payload.title,
        html: generateEmailHTML(payload),
      },
      {
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
      }
    );

    return {
      success: true,
      messageId: response.data.id,
    };
  } catch (error) {
    console.error('Email notification error:', error);
    return { success: false, error: 'Failed to send email' };
  }
}

function generateEmailHTML(payload: NotificationPayload): string {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${payload.title}</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
        }
        .header {
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          color: white;
          padding: 30px;
          border-radius: 10px 10px 0 0;
          text-align: center;
        }
        .content {
          background: #f9fafb;
          padding: 30px;
          border-radius: 0 0 10px 10px;
        }
        .button {
          display: inline-block;
          background: #6366f1;
          color: white;
          padding: 12px 24px;
          text-decoration: none;
          border-radius: 6px;
          margin-top: 20px;
        }
        .footer {
          text-align: center;
          margin-top: 20px;
          color: #666;
          font-size: 12px;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>DANZ</h1>
      </div>
      <div class="content">
        <h2>${payload.title}</h2>
        <p>${payload.body}</p>
        <a href="https://danz.now" class="button">Open DANZ</a>
      </div>
      <div class="footer">
        <p>You're receiving this because you're a DANZ member.</p>
        <p>© ${new Date().getFullYear()} DANZ. All rights reserved.</p>
      </div>
    </body>
    </html>
  `;
}

// ============================================
// WHATSAPP NOTIFICATIONS (PLACEHOLDER)
// ============================================

async function sendWhatsAppNotification(
  userId: string,
  payload: NotificationPayload
): Promise<NotificationResult> {
  // WhatsApp Business API integration placeholder
  console.log('WhatsApp notification (placeholder):', { userId, payload });

  return {
    success: false,
    error: 'WhatsApp notifications not yet implemented',
  };
}

// ============================================
// PUSH NOTIFICATIONS (PLACEHOLDER)
// ============================================

async function sendPushNotification(
  userId: string,
  payload: NotificationPayload
): Promise<NotificationResult> {
  // Web Push / Firebase Cloud Messaging placeholder
  console.log('Push notification (placeholder):', { userId, payload });

  return {
    success: false,
    error: 'Push notifications not yet implemented',
  };
}

// ============================================
// NOTIFICATION TRIGGERS
// ============================================

export async function notifyMissionComplete(
  userId: string,
  missionTitle: string,
  xpEarned: number
): Promise<void> {
  const payload: NotificationPayload = {
    title: 'Mission Completed!',
    body: `You completed "${missionTitle}" and earned ${xpEarned} XP!`,
    data: { type: 'mission_complete', xpEarned },
  };

  // Send to all configured channels
  await Promise.allSettled([
    sendNotification(userId, 'telegram', payload),
    sendNotification(userId, 'email', payload),
  ]);
}

export async function notifyTriadFormed(
  userId: string,
  triadName: string
): Promise<void> {
  const payload: NotificationPayload = {
    title: 'Triad Formed!',
    body: `Your triad "${triadName}" is now active! Work together to earn bonus XP.`,
    data: { type: 'triad_formed' },
  };

  await Promise.allSettled([
    sendNotification(userId, 'telegram', payload),
    sendNotification(userId, 'email', payload),
  ]);
}

export async function notifyRewardUnlocked(
  userId: string,
  rewardTitle: string,
  xpCost: number
): Promise<void> {
  const payload: NotificationPayload = {
    title: 'New Reward Unlocked!',
    body: `You can now redeem "${rewardTitle}" for ${xpCost} XP!`,
    data: { type: 'reward_unlocked' },
  };

  await sendNotification(userId, 'email', payload);
}

export async function notifyDailyReminder(
  userId: string,
  message: string
): Promise<void> {
  const payload: NotificationPayload = {
    title: 'Daily DANZ Reminder',
    body: message,
    data: { type: 'daily_reminder' },
  };

  await sendNotification(userId, 'telegram', payload);
}

// ============================================
// NOTIFICATION HISTORY
// ============================================

export async function getUserNotifications(
  userId: string,
  limit: number = 20
): Promise<Notification[]> {
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return data || [];
}

export async function getUnsentNotifications(): Promise<Notification[]> {
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  return data || [];
}

export async function retryFailedNotifications(): Promise<void> {
  const { data: failed } = await supabase
    .from('notifications')
    .select('*')
    .eq('status', 'failed')
    .limit(100);

  for (const notification of failed || []) {
    await sendNotification(notification.user_id, notification.channel, {
      title: notification.title,
      body: notification.body,
      data: notification.data,
    });
  }
}
