import { supabase } from '@/lib/supabase';
import { generateRedemptionCode, generateRedemptionQRCode } from '@/lib/qr';
import { saveAttestation } from '@/lib/privacy';
import { onRewardRedeemed } from './flowbService';
import type { Reward, Redemption, User } from '@/types';

// ============================================
// REWARDS SERVICE
// ============================================

export interface RedeemResult {
  success: boolean;
  redemption?: Redemption;
  qrCode?: string;
  message?: string;
}

// ============================================
// REWARD QUERIES
// ============================================

export async function getAvailableRewards(): Promise<Reward[]> {
  const { data } = await supabase
    .from('rewards')
    .select('*')
    .eq('is_active', true)
    .or('quantity_available.is.null,quantity_available.gt.0')
    .order('xp_cost', { ascending: true });

  return data || [];
}

export async function getRewardById(rewardId: string): Promise<Reward | null> {
  const { data } = await supabase
    .from('rewards')
    .select('*')
    .eq('id', rewardId)
    .single();

  return data;
}

export async function getUserRedeemableRewards(userId: string): Promise<Reward[]> {
  // Get user's points
  const { data: user } = await supabase
    .from('users')
    .select('points')
    .eq('id', userId)
    .single();

  if (!user) return [];

  // Get rewards the user can afford
  const { data } = await supabase
    .from('rewards')
    .select('*')
    .eq('is_active', true)
    .lte('xp_cost', user.points)
    .or('quantity_available.is.null,quantity_available.gt.0')
    .order('xp_cost', { ascending: false });

  return data || [];
}

// ============================================
// REWARD REDEMPTION
// ============================================

export async function redeemReward(
  userId: string,
  rewardId: string
): Promise<RedeemResult> {
  // Get user and verify points
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (userError || !user) {
    return { success: false, message: 'User not found' };
  }

  // Get reward and verify availability
  const { data: reward, error: rewardError } = await supabase
    .from('rewards')
    .select('*')
    .eq('id', rewardId)
    .single();

  if (rewardError || !reward) {
    return { success: false, message: 'Reward not found' };
  }

  if (!reward.is_active) {
    return { success: false, message: 'Reward is no longer available' };
  }

  if (reward.quantity_available !== null && reward.quantity_available <= 0) {
    return { success: false, message: 'Reward is out of stock' };
  }

  if (user.points < reward.xp_cost) {
    return {
      success: false,
      message: `Not enough XP. You need ${reward.xp_cost - user.points} more XP.`,
    };
  }

  // Generate redemption code
  const redemptionCode = generateRedemptionCode();

  // Create redemption record
  const { data: redemption, error: redemptionError } = await supabase
    .from('redemptions')
    .insert({
      user_id: userId,
      reward_id: rewardId,
      xp_spent: reward.xp_cost,
      redemption_code: redemptionCode,
      status: 'pending',
    })
    .select()
    .single();

  if (redemptionError) {
    console.error('Error creating redemption:', redemptionError);
    return { success: false, message: 'Failed to create redemption' };
  }

  // Deduct XP from user
  const { error: updateError } = await supabase
    .from('users')
    .update({ points: user.points - reward.xp_cost })
    .eq('id', userId);

  if (updateError) {
    // Rollback redemption
    await supabase.from('redemptions').delete().eq('id', redemption.id);
    return { success: false, message: 'Failed to deduct XP' };
  }

  // Generate QR code for redemption
  const qrCode = await generateRedemptionQRCode(redemptionCode);

  // Create attestation
  await saveAttestation(userId, rewardId, 'reward_claimed', {
    reward_title: reward.title,
    xp_spent: reward.xp_cost,
  });

  // Notify FlowB
  await onRewardRedeemed(userId, rewardId, redemptionCode);

  return {
    success: true,
    redemption,
    qrCode,
  };
}

// ============================================
// REDEMPTION VERIFICATION
// ============================================

export async function verifyRedemption(
  redemptionCode: string
): Promise<{
  valid: boolean;
  redemption?: Redemption;
  reward?: Reward;
  user?: User;
  message?: string;
}> {
  const { data: redemption } = await supabase
    .from('redemptions')
    .select('*, rewards(*), users(*)')
    .eq('redemption_code', redemptionCode)
    .single();

  if (!redemption) {
    return { valid: false, message: 'Invalid redemption code' };
  }

  if (redemption.status === 'claimed') {
    return { valid: false, message: 'This code has already been claimed' };
  }

  if (redemption.status === 'expired') {
    return { valid: false, message: 'This code has expired' };
  }

  return {
    valid: true,
    redemption,
    reward: redemption.rewards as unknown as Reward,
    user: redemption.users as unknown as User,
  };
}

export async function claimRedemption(redemptionCode: string): Promise<boolean> {
  const { error } = await supabase
    .from('redemptions')
    .update({
      status: 'claimed',
      redeemed_at: new Date().toISOString(),
    })
    .eq('redemption_code', redemptionCode)
    .eq('status', 'pending');

  return !error;
}

// ============================================
// USER REDEMPTION HISTORY
// ============================================

export async function getUserRedemptions(userId: string): Promise<Redemption[]> {
  const { data } = await supabase
    .from('redemptions')
    .select('*, rewards(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  return data || [];
}

export async function getPendingRedemptions(userId: string): Promise<Redemption[]> {
  const { data } = await supabase
    .from('redemptions')
    .select('*, rewards(*)')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  return data || [];
}

// ============================================
// REWARD ADMIN FUNCTIONS
// ============================================

export async function createReward(reward: Omit<Reward, 'id' | 'created_at'>): Promise<Reward | null> {
  const { data, error } = await supabase
    .from('rewards')
    .insert(reward)
    .select()
    .single();

  if (error) {
    console.error('Error creating reward:', error);
    return null;
  }

  return data;
}

export async function updateReward(
  rewardId: string,
  updates: Partial<Reward>
): Promise<Reward | null> {
  const { data, error } = await supabase
    .from('rewards')
    .update(updates)
    .eq('id', rewardId)
    .select()
    .single();

  if (error) {
    console.error('Error updating reward:', error);
    return null;
  }

  return data;
}

export async function deactivateReward(rewardId: string): Promise<boolean> {
  const { error } = await supabase
    .from('rewards')
    .update({ is_active: false })
    .eq('id', rewardId);

  return !error;
}

// ============================================
// REWARD ANALYTICS
// ============================================

export async function getRewardStats(rewardId: string): Promise<{
  totalRedemptions: number;
  pendingRedemptions: number;
  claimedRedemptions: number;
}> {
  const { data } = await supabase
    .from('redemptions')
    .select('status')
    .eq('reward_id', rewardId);

  const redemptions = data || [];

  return {
    totalRedemptions: redemptions.length,
    pendingRedemptions: redemptions.filter(r => r.status === 'pending').length,
    claimedRedemptions: redemptions.filter(r => r.status === 'claimed').length,
  };
}

export async function getTopRewards(limit: number = 5): Promise<{ reward: Reward; count: number }[]> {
  const { data: redemptions } = await supabase
    .from('redemptions')
    .select('reward_id');

  if (!redemptions) return [];

  // Count redemptions per reward
  const counts = redemptions.reduce((acc, r) => {
    acc[r.reward_id] = (acc[r.reward_id] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Get top reward IDs
  const topRewardIds = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);

  // Fetch reward details
  const { data: rewards } = await supabase
    .from('rewards')
    .select('*')
    .in('id', topRewardIds);

  return (rewards || []).map(reward => ({
    reward,
    count: counts[reward.id] || 0,
  })).sort((a, b) => b.count - a.count);
}
