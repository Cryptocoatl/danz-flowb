import { supabase } from '@/lib/supabase';
import {
  createFlowBMessage,
  generateSuggestions,
  getActivitySummary,
  startOnboarding,
  sendDailyReminder,
  recommendTriadMembers,
} from '@/agents/flowb';
import { sendNotification } from './notifications';
import type { User, Mission, FlowBSuggestion } from '@/types';

// ============================================
// FLOWB SERVICE - SERVER-SIDE ORCHESTRATION
// ============================================

export interface FlowBResponse {
  success: boolean;
  message?: string;
  data?: unknown;
}

// ============================================
// USER LIFECYCLE EVENTS
// ============================================

export async function onUserCreated(userId: string, email?: string): Promise<FlowBResponse> {
  try {
    // Start onboarding flow
    await startOnboarding(userId);

    // Send welcome notification
    if (email) {
      await sendNotification(userId, 'email', {
        title: 'Welcome to DANZ!',
        body: 'Your journey begins now. Complete missions, form triads, and earn rewards.',
      });
    }

    return { success: true, message: 'Onboarding started' };
  } catch (error) {
    console.error('Error in onUserCreated:', error);
    return { success: false, message: 'Failed to start onboarding' };
  }
}

export async function onUserLogin(userId: string): Promise<FlowBResponse> {
  try {
    const activitySummary = await getActivitySummary(userId);
    const suggestions = await generateSuggestions(userId);

    // Create personalized welcome back message
    let welcomeMessage = 'Welcome back! ';

    if (activitySummary.streakDays > 0) {
      welcomeMessage += `You're on a ${activitySummary.streakDays} day streak! `;
    }

    if (suggestions.length > 0) {
      welcomeMessage += `Here's what you can do: ${suggestions[0].title}`;
    }

    await createFlowBMessage(userId, 'notification', welcomeMessage);

    return {
      success: true,
      data: { activitySummary, suggestions },
    };
  } catch (error) {
    console.error('Error in onUserLogin:', error);
    return { success: false, message: 'Failed to process login' };
  }
}

// ============================================
// MISSION EVENTS
// ============================================

export async function onMissionStarted(
  userId: string,
  missionId: string
): Promise<FlowBResponse> {
  try {
    const { data: mission } = await supabase
      .from('missions')
      .select('*')
      .eq('id', missionId)
      .single();

    if (!mission) {
      return { success: false, message: 'Mission not found' };
    }

    await createFlowBMessage(
      userId,
      'notification',
      `Mission started: ${mission.title}. You can earn ${mission.xp_reward} XP!`,
      'mission_started',
      { missionId }
    );

    return { success: true };
  } catch (error) {
    console.error('Error in onMissionStarted:', error);
    return { success: false, message: 'Failed to process mission start' };
  }
}

export async function onMissionCompleted(
  userId: string,
  missionId: string,
  xpEarned: number
): Promise<FlowBResponse> {
  try {
    const { data: mission } = await supabase
      .from('missions')
      .select('*')
      .eq('id', missionId)
      .single();

    // Create FlowB message
    await createFlowBMessage(
      userId,
      'notification',
      `Congratulations! You completed "${mission?.title}" and earned ${xpEarned} XP!`,
      'mission_completed',
      { missionId, xpEarned }
    );

    // Send multi-channel notification
    await sendNotification(userId, 'telegram', {
      title: 'Mission Completed!',
      body: `You earned ${xpEarned} XP for completing "${mission?.title}"`,
    });

    // Suggest next actions
    const suggestions = await generateSuggestions(userId);
    if (suggestions.length > 0) {
      await createFlowBMessage(
        userId,
        'suggestion',
        `Next up: ${suggestions[0].title}`,
        'next_mission',
        { suggestion: suggestions[0] }
      );
    }

    return { success: true };
  } catch (error) {
    console.error('Error in onMissionCompleted:', error);
    return { success: false, message: 'Failed to process mission completion' };
  }
}

// ============================================
// TRIAD EVENTS
// ============================================

export async function onTriadFormed(
  triadId: string,
  memberIds: string[]
): Promise<FlowBResponse> {
  try {
    const { data: triad } = await supabase
      .from('triads')
      .select('*')
      .eq('id', triadId)
      .single();

    for (const memberId of memberIds) {
      await createFlowBMessage(
        memberId,
        'notification',
        `Your triad "${triad?.name}" is now active! Work together to earn bonus XP.`,
        'triad_formed',
        { triadId }
      );

      await sendNotification(memberId, 'telegram', {
        title: 'Triad Formed!',
        body: `Your triad is ready. Start completing missions together!`,
      });
    }

    return { success: true };
  } catch (error) {
    console.error('Error in onTriadFormed:', error);
    return { success: false, message: 'Failed to process triad formation' };
  }
}

export async function suggestTriadMembers(userId: string): Promise<FlowBResponse> {
  try {
    const recommendations = await recommendTriadMembers(userId);

    if (recommendations.length < 2) {
      await createFlowBMessage(
        userId,
        'suggestion',
        'Not enough users available for triad formation. Invite friends to join DANZ!',
        'invite_friends'
      );
      return { success: true, data: { recommendations: [] } };
    }

    const topRecommendations = recommendations.slice(0, 5);

    await createFlowBMessage(
      userId,
      'suggestion',
      `Found ${topRecommendations.length} potential triad members. Check them out!`,
      'triad_recommendations',
      { recommendations: topRecommendations.map(u => ({ id: u.id, username: u.username })) }
    );

    return { success: true, data: { recommendations: topRecommendations } };
  } catch (error) {
    console.error('Error in suggestTriadMembers:', error);
    return { success: false, message: 'Failed to get triad suggestions' };
  }
}

// ============================================
// REWARD EVENTS
// ============================================

export async function onRewardUnlocked(
  userId: string,
  rewardId: string
): Promise<FlowBResponse> {
  try {
    const { data: reward } = await supabase
      .from('rewards')
      .select('*')
      .eq('id', rewardId)
      .single();

    if (!reward) {
      return { success: false, message: 'Reward not found' };
    }

    await createFlowBMessage(
      userId,
      'notification',
      `New reward unlocked! You can now redeem "${reward.title}" for ${reward.xp_cost} XP.`,
      'reward_unlocked',
      { rewardId }
    );

    await sendNotification(userId, 'email', {
      title: 'New Reward Unlocked!',
      body: `You've earned enough XP to redeem "${reward.title}". Check it out in the app!`,
    });

    return { success: true };
  } catch (error) {
    console.error('Error in onRewardUnlocked:', error);
    return { success: false, message: 'Failed to process reward unlock' };
  }
}

export async function onRewardRedeemed(
  userId: string,
  rewardId: string,
  redemptionCode: string
): Promise<FlowBResponse> {
  try {
    const { data: reward } = await supabase
      .from('rewards')
      .select('*')
      .eq('id', rewardId)
      .single();

    await createFlowBMessage(
      userId,
      'notification',
      `You redeemed "${reward?.title}"! Your code is: ${redemptionCode}`,
      'reward_redeemed',
      { rewardId, redemptionCode }
    );

    await sendNotification(userId, 'email', {
      title: 'Reward Redeemed!',
      body: `Your redemption code for "${reward?.title}" is: ${redemptionCode}`,
    });

    return { success: true };
  } catch (error) {
    console.error('Error in onRewardRedeemed:', error);
    return { success: false, message: 'Failed to process reward redemption' };
  }
}

// ============================================
// SCHEDULED TASKS
// ============================================

export async function runDailyDigest(): Promise<void> {
  const { data: users } = await supabase
    .from('users')
    .select('id, email');

  for (const user of users || []) {
    await sendDailyReminder(user.id);
  }
}

export async function checkInactiveUsers(): Promise<void> {
  const threeDaysAgo = new Date();
  threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

  // Find users with no recent activity
  const { data: inactiveUsers } = await supabase
    .from('users')
    .select('id, email, username')
    .lt('updated_at', threeDaysAgo.toISOString());

  for (const user of inactiveUsers || []) {
    await createFlowBMessage(
      user.id,
      'reminder',
      `Hey ${user.username || 'there'}! We miss you. Come back and continue your DANZ journey!`,
      'reengagement'
    );

    await sendNotification(user.id, 'email', {
      title: 'We miss you at DANZ!',
      body: 'New missions and rewards are waiting for you. Come back and earn XP!',
    });
  }
}

// ============================================
// SOCIAL TRACKING INTEGRATION
// ============================================

export async function processTwitterMention(
  userId: string,
  tweetId: string,
  content: string,
  hashtags: string[]
): Promise<FlowBResponse> {
  try {
    // Track the social activity
    const { trackSocialActivity } = await import('@/agents/flowb');
    await trackSocialActivity(userId, {
      platform: 'twitter',
      postId: tweetId,
      content,
      hashtags,
      mentions: [],
      timestamp: new Date(),
    });

    // Check for mission completion
    const { data: socialMissions } = await supabase
      .from('missions')
      .select('*')
      .eq('mission_type', 'social')
      .eq('is_active', true);

    for (const mission of socialMissions || []) {
      const requirements = mission.requirements as { hashtags?: string[] };
      if (requirements.hashtags) {
        const hasAllHashtags = requirements.hashtags.every(tag =>
          hashtags.includes(tag.toLowerCase())
        );

        if (hasAllHashtags) {
          await createFlowBMessage(
            userId,
            'notification',
            `Great post! You're making progress on "${mission.title}"`,
            'social_progress',
            { missionId: mission.id }
          );
        }
      }
    }

    return { success: true };
  } catch (error) {
    console.error('Error processing Twitter mention:', error);
    return { success: false, message: 'Failed to process Twitter mention' };
  }
}

// ============================================
// WALLET TRACKING INTEGRATION
// ============================================

export async function processWalletTransaction(
  userId: string,
  walletId: string,
  chain: 'evm' | 'solana' | 'ton',
  txHash: string,
  type: 'transfer' | 'swap' | 'mint' | 'interaction'
): Promise<FlowBResponse> {
  try {
    const { trackWalletActivity } = await import('@/agents/flowb');
    await trackWalletActivity(userId, walletId, {
      chain,
      type,
      txHash,
      timestamp: new Date(),
    });

    // Check for wallet-related mission progress
    const { data: walletMissions } = await supabase
      .from('missions')
      .select('*')
      .eq('mission_type', 'wallet')
      .eq('is_active', true);

    for (const mission of walletMissions || []) {
      const requirements = mission.requirements as { chain?: string };
      if (requirements.chain === chain) {
        await createFlowBMessage(
          userId,
          'notification',
          `Wallet activity detected! You're making progress on "${mission.title}"`,
          'wallet_progress',
          { missionId: mission.id }
        );
      }
    }

    return { success: true };
  } catch (error) {
    console.error('Error processing wallet transaction:', error);
    return { success: false, message: 'Failed to process wallet transaction' };
  }
}
