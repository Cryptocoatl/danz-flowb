import { supabase } from '@/lib/supabase';
import type { User, Mission, FlowBSuggestion, FlowBMessage } from '@/types';

// ============================================
// FLOWB AI ACTIVITY TRACKING AGENT
// ============================================

export interface FlowBContext {
  user: User;
  recentActivity: ActivitySummary;
  availableMissions: Mission[];
  suggestedActions: FlowBSuggestion[];
}

export interface ActivitySummary {
  totalCheckins: number;
  weeklyCheckins: number;
  socialPosts: number;
  walletTransactions: number;
  triadStatus: 'none' | 'forming' | 'active';
  streakDays: number;
}

export interface SocialActivity {
  platform: 'twitter' | 'instagram' | 'tiktok';
  postId: string;
  content: string;
  hashtags: string[];
  mentions: string[];
  timestamp: Date;
}

export interface WalletActivity {
  chain: 'evm' | 'solana' | 'ton';
  type: 'transfer' | 'swap' | 'mint' | 'interaction';
  txHash: string;
  amount?: string;
  tokenAddress?: string;
  timestamp: Date;
}

// ============================================
// ACTIVITY TRACKING
// ============================================

export async function trackSocialActivity(
  userId: string,
  activity: SocialActivity
): Promise<void> {
  const contentHash = await hashContent(activity.content);

  const { error } = await supabase
    .from('social_events')
    .insert({
      user_id: userId,
      platform: activity.platform,
      event_type: 'post',
      external_id: activity.postId,
      content_hash: contentHash,
      metadata: {
        hashtags: activity.hashtags,
        mentions: activity.mentions,
      },
    });

  if (error) {
    console.error('Error tracking social activity:', error);
  }

  // Check if activity completes any missions
  await checkMissionProgress(userId, 'social', activity);
}

export async function trackWalletActivity(
  userId: string,
  walletId: string,
  activity: WalletActivity
): Promise<void> {
  const { error } = await supabase
    .from('wallet_events')
    .insert({
      user_id: userId,
      wallet_id: walletId,
      chain: activity.chain,
      event_type: activity.type,
      tx_hash: activity.txHash,
      from_address: '',
      to_address: '',
      amount: activity.amount,
      token_address: activity.tokenAddress,
      metadata: {},
    });

  if (error) {
    console.error('Error tracking wallet activity:', error);
  }

  // Check if activity completes any missions
  await checkMissionProgress(userId, 'wallet', activity);
}

// ============================================
// MISSION PROGRESS CHECKING
// ============================================

async function checkMissionProgress(
  userId: string,
  activityType: 'social' | 'wallet' | 'checkin',
  activity: SocialActivity | WalletActivity | Record<string, unknown>
): Promise<void> {
  // Get user's active missions
  const { data: userMissions } = await supabase
    .from('user_missions')
    .select('*, missions(*)')
    .eq('user_id', userId)
    .eq('status', 'in_progress');

  if (!userMissions) return;

  for (const userMission of userMissions) {
    const mission = userMission.missions as unknown as Mission;
    if (!mission) continue;

    let shouldComplete = false;

    // Check mission requirements based on type
    if (mission.mission_type === activityType) {
      switch (activityType) {
        case 'social': {
          const socialActivity = activity as SocialActivity;
          const requirements = mission.requirements;
          if (requirements.hashtags) {
            const hasRequiredHashtags = requirements.hashtags.every(
              (tag: string) => socialActivity.hashtags.includes(tag)
            );
            if (hasRequiredHashtags) {
              shouldComplete = true;
            }
          }
          break;
        }
        case 'wallet': {
          const walletActivity = activity as WalletActivity;
          const requirements = mission.requirements;
          if (requirements.chain === walletActivity.chain) {
            if (requirements.token_address === walletActivity.tokenAddress) {
              shouldComplete = true;
            }
          }
          break;
        }
      }
    }

    if (shouldComplete) {
      await completeMission(userId, userMission.id, mission.xp_reward);
    }
  }
}

async function completeMission(
  userId: string,
  userMissionId: string,
  xpReward: number
): Promise<void> {
  // Update mission status
  await supabase
    .from('user_missions')
    .update({
      status: 'completed',
      progress: 100,
      completed_at: new Date().toISOString(),
    })
    .eq('id', userMissionId);

  // Add XP to user
  const { data: user } = await supabase
    .from('users')
    .select('points')
    .eq('id', userId)
    .single();

  if (user) {
    await supabase
      .from('users')
      .update({ points: user.points + xpReward })
      .eq('id', userId);
  }

  // Create FlowB notification
  await createFlowBMessage(userId, 'notification', `Mission completed! You earned ${xpReward} XP.`);
}

// ============================================
// FLOWB MESSAGING
// ============================================

export async function createFlowBMessage(
  userId: string,
  messageType: 'onboarding' | 'reminder' | 'suggestion' | 'notification',
  content: string,
  actionType?: string,
  actionData?: Record<string, unknown>
): Promise<FlowBMessage | null> {
  const { data, error } = await supabase
    .from('flowb_messages')
    .insert({
      user_id: userId,
      message_type: messageType,
      content,
      action_type: actionType,
      action_data: actionData,
      is_read: false,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating FlowB message:', error);
    return null;
  }

  return data;
}

export async function getUnreadMessages(userId: string): Promise<FlowBMessage[]> {
  const { data, error } = await supabase
    .from('flowb_messages')
    .select('*')
    .eq('user_id', userId)
    .eq('is_read', false)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching FlowB messages:', error);
    return [];
  }

  return data || [];
}

export async function markMessageRead(messageId: string): Promise<void> {
  await supabase
    .from('flowb_messages')
    .update({ is_read: true })
    .eq('id', messageId);
}

// ============================================
// FLOWB SUGGESTIONS
// ============================================

export async function generateSuggestions(userId: string): Promise<FlowBSuggestion[]> {
  const suggestions: FlowBSuggestion[] = [];

  // Get user data
  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (!user) return suggestions;

  // Get user's completed missions
  const { data: completedMissions } = await supabase
    .from('user_missions')
    .select('mission_id')
    .eq('user_id', userId)
    .eq('status', 'completed');

  const completedMissionIds = completedMissions?.map(m => m.mission_id) || [];

  // Get available missions
  const { data: availableMissions } = await supabase
    .from('missions')
    .select('*')
    .eq('is_active', true);

  // Suggest uncompleted missions
  const uncompletedMissions = availableMissions?.filter(
    m => !completedMissionIds.includes(m.id)
  ) || [];

  for (const mission of uncompletedMissions.slice(0, 3)) {
    suggestions.push({
      type: 'mission',
      title: mission.title,
      description: `Earn ${mission.xp_reward} XP`,
      action_url: `/missions/${mission.id}`,
      priority: mission.xp_reward,
    });
  }

  // Check if user is in a triad
  const { data: triadMembership } = await supabase
    .from('triad_members')
    .select('*, triads(*)')
    .eq('user_id', userId)
    .single();

  if (!triadMembership) {
    suggestions.push({
      type: 'triad',
      title: 'Join a Triad',
      description: 'Team up with 2 others for bonus XP',
      action_url: '/triads',
      priority: 100,
    });
  }

  // Suggest rewards if user has enough XP
  const { data: rewards } = await supabase
    .from('rewards')
    .select('*')
    .eq('is_active', true)
    .lte('xp_cost', user.points);

  for (const reward of rewards?.slice(0, 2) || []) {
    suggestions.push({
      type: 'reward',
      title: reward.title,
      description: `Redeem for ${reward.xp_cost} XP`,
      action_url: `/rewards/${reward.id}`,
      priority: 50,
    });
  }

  // Sort by priority
  return suggestions.sort((a, b) => b.priority - a.priority);
}

// ============================================
// ONBOARDING FLOW
// ============================================

export async function startOnboarding(userId: string): Promise<void> {
  const messages = [
    {
      content: 'Welcome to DANZ! I\'m FlowB, your AI guide. Let\'s get you set up.',
      actionType: 'welcome',
    },
    {
      content: 'First, connect your wallets to start earning XP.',
      actionType: 'connect_wallet',
      actionData: { step: 1 },
    },
    {
      content: 'Great! Now let\'s complete your first mission.',
      actionType: 'first_mission',
      actionData: { step: 2 },
    },
  ];

  for (const msg of messages) {
    await createFlowBMessage(
      userId,
      'onboarding',
      msg.content,
      msg.actionType,
      msg.actionData
    );
  }
}

// ============================================
// DAILY REMINDERS
// ============================================

export async function sendDailyReminder(userId: string): Promise<void> {
  const suggestions = await generateSuggestions(userId);

  if (suggestions.length > 0) {
    const topSuggestion = suggestions[0];
    await createFlowBMessage(
      userId,
      'reminder',
      `Don't forget: ${topSuggestion.title} - ${topSuggestion.description}`,
      'daily_reminder',
      { suggestion: topSuggestion }
    );
  }
}

// ============================================
// TRIAD RECOMMENDATIONS
// ============================================

export async function recommendTriadMembers(userId: string): Promise<User[]> {
  // Get users with similar activity patterns
  const { data: similarUsers } = await supabase
    .from('users')
    .select('*')
    .neq('id', userId)
    .order('points', { ascending: false })
    .limit(10);

  // Filter out users already in triads
  const { data: triadMembers } = await supabase
    .from('triad_members')
    .select('user_id');

  const triadMemberIds = triadMembers?.map(m => m.user_id) || [];

  return similarUsers?.filter(u => !triadMemberIds.includes(u.id)) || [];
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

async function hashContent(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// ============================================
// ACTIVITY SUMMARY
// ============================================

export async function getActivitySummary(userId: string): Promise<ActivitySummary> {
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  const [checkinsResult, socialResult, walletResult, triadResult] = await Promise.all([
    supabase
      .from('user_missions')
      .select('id', { count: 'exact' })
      .eq('user_id', userId)
      .eq('status', 'completed'),
    supabase
      .from('social_events')
      .select('id', { count: 'exact' })
      .eq('user_id', userId),
    supabase
      .from('wallet_events')
      .select('id', { count: 'exact' })
      .eq('user_id', userId),
    supabase
      .from('triad_members')
      .select('*, triads(*)')
      .eq('user_id', userId)
      .single(),
  ]);

  // Calculate weekly checkins
  const { count: weeklyCount } = await supabase
    .from('user_missions')
    .select('id', { count: 'exact' })
    .eq('user_id', userId)
    .eq('status', 'completed')
    .gte('completed_at', oneWeekAgo.toISOString());

  return {
    totalCheckins: checkinsResult.count || 0,
    weeklyCheckins: weeklyCount || 0,
    socialPosts: socialResult.count || 0,
    walletTransactions: walletResult.count || 0,
    triadStatus: triadResult.data
      ? ((triadResult.data.triads as unknown as { status: string })?.status as 'none' | 'forming' | 'active') || 'none'
      : 'none',
    streakDays: 0, // TODO: Calculate streak
  };
}
