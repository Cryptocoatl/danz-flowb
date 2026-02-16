import { supabase } from '@/lib/supabase';
import { validateNonce, parseCheckinURL } from '@/lib/qr';
import { saveAttestation } from '@/lib/privacy';
import { onMissionCompleted } from './flowbService';
import { processTriadCheckin, getUserTriadMembership } from './triads';
import type { Mission, UserMission, User } from '@/types';

// ============================================
// CHECK-IN SERVICE
// ============================================

export interface CheckinResult {
  success: boolean;
  xpEarned?: number;
  newTotal?: number;
  mission?: Mission;
  message?: string;
}

// ============================================
// QR CHECK-IN PROCESSING
// ============================================

export async function processCheckin(
  userId: string,
  missionId: string,
  nonce: string
): Promise<CheckinResult> {
  // Validate nonce format
  if (!validateNonce(nonce)) {
    return { success: false, message: 'Invalid QR code' };
  }

  // Get mission
  const { data: mission, error: missionError } = await supabase
    .from('missions')
    .select('*')
    .eq('id', missionId)
    .single();

  if (missionError || !mission) {
    return { success: false, message: 'Mission not found' };
  }

  // Check if mission is active
  if (!mission.is_active) {
    return { success: false, message: 'This mission is no longer active' };
  }

  // Check date constraints
  const now = new Date();
  if (mission.start_date && new Date(mission.start_date) > now) {
    return { success: false, message: 'This mission has not started yet' };
  }
  if (mission.end_date && new Date(mission.end_date) < now) {
    return { success: false, message: 'This mission has ended' };
  }

  // Check if user has already completed this mission
  const { data: existingMission } = await supabase
    .from('user_missions')
    .select('*')
    .eq('user_id', userId)
    .eq('mission_id', missionId)
    .eq('status', 'completed')
    .single();

  if (existingMission && mission.max_completions === 1) {
    return { success: false, message: 'You have already completed this mission' };
  }

  // Count user's completions
  if (mission.max_completions) {
    const { count } = await supabase
      .from('user_missions')
      .select('id', { count: 'exact' })
      .eq('user_id', userId)
      .eq('mission_id', missionId)
      .eq('status', 'completed');

    if ((count || 0) >= mission.max_completions) {
      return { success: false, message: 'You have reached the maximum completions for this mission' };
    }
  }

  // Verify nonce hasn't been used (optional: implement nonce tracking)
  // For production, you'd want to store used nonces in the database

  // Create or update user mission
  const { data: userMission, error: umError } = await supabase
    .from('user_missions')
    .upsert({
      user_id: userId,
      mission_id: missionId,
      status: 'completed',
      progress: 100,
      completed_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id,mission_id',
    })
    .select()
    .single();

  if (umError) {
    console.error('Error creating user mission:', umError);
    return { success: false, message: 'Failed to record check-in' };
  }

  // Get user and update XP
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (userError || !user) {
    return { success: false, message: 'User not found' };
  }

  const newPoints = user.points + mission.xp_reward;

  await supabase
    .from('users')
    .update({ points: newPoints })
    .eq('id', userId);

  // Create attestation
  await saveAttestation(userId, missionId, 'mission_complete', {
    mission_title: mission.title,
    xp_earned: mission.xp_reward,
    nonce,
  });

  // Check if user is in a triad and process triad bonus
  const triadMembership = await getUserTriadMembership(userId);
  if (triadMembership) {
    await processTriadCheckin(
      triadMembership.triad_id,
      userId,
      missionId,
      mission.xp_reward
    );
  }

  // Notify FlowB
  await onMissionCompleted(userId, missionId, mission.xp_reward);

  return {
    success: true,
    xpEarned: mission.xp_reward,
    newTotal: newPoints,
    mission,
  };
}

// ============================================
// MISSION QUERIES
// ============================================

export async function getActiveMissions(): Promise<Mission[]> {
  const now = new Date().toISOString();

  const { data } = await supabase
    .from('missions')
    .select('*')
    .eq('is_active', true)
    .or(`start_date.is.null,start_date.lte.${now}`)
    .or(`end_date.is.null,end_date.gte.${now}`)
    .order('xp_reward', { ascending: false });

  return data || [];
}

export async function getMissionById(missionId: string): Promise<Mission | null> {
  const { data } = await supabase
    .from('missions')
    .select('*')
    .eq('id', missionId)
    .single();

  return data;
}

export async function getUserMissionProgress(userId: string): Promise<{
  completed: number;
  inProgress: number;
  available: number;
}> {
  const { data: userMissions } = await supabase
    .from('user_missions')
    .select('status')
    .eq('user_id', userId);

  const { count: totalMissions } = await supabase
    .from('missions')
    .select('id', { count: 'exact' })
    .eq('is_active', true);

  const missions = userMissions || [];
  const completed = missions.filter(m => m.status === 'completed').length;
  const inProgress = missions.filter(m => m.status === 'in_progress').length;
  const available = (totalMissions || 0) - completed;

  return { completed, inProgress, available };
}

export async function getUserMissions(userId: string): Promise<(UserMission & { missions: Mission })[]> {
  const { data } = await supabase
    .from('user_missions')
    .select('*, missions(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  return (data as (UserMission & { missions: Mission })[]) || [];
}

// ============================================
// MISSION ADMIN FUNCTIONS
// ============================================

export async function createMission(mission: Omit<Mission, 'id' | 'created_at'>): Promise<Mission | null> {
  const { data, error } = await supabase
    .from('missions')
    .insert(mission)
    .select()
    .single();

  if (error) {
    console.error('Error creating mission:', error);
    return null;
  }

  return data;
}

export async function updateMission(
  missionId: string,
  updates: Partial<Mission>
): Promise<Mission | null> {
  const { data, error } = await supabase
    .from('missions')
    .update(updates)
    .eq('id', missionId)
    .select()
    .single();

  if (error) {
    console.error('Error updating mission:', error);
    return null;
  }

  return data;
}

export async function deactivateMission(missionId: string): Promise<boolean> {
  const { error } = await supabase
    .from('missions')
    .update({ is_active: false })
    .eq('id', missionId);

  return !error;
}

// ============================================
// MISSION ANALYTICS
// ============================================

export async function getMissionStats(missionId: string): Promise<{
  totalCompletions: number;
  uniqueUsers: number;
  totalXpDistributed: number;
}> {
  const { data } = await supabase
    .from('user_missions')
    .select('user_id')
    .eq('mission_id', missionId)
    .eq('status', 'completed');

  const { data: mission } = await supabase
    .from('missions')
    .select('xp_reward')
    .eq('id', missionId)
    .single();

  const completions = data || [];
  const uniqueUsers = new Set(completions.map(c => c.user_id)).size;

  return {
    totalCompletions: completions.length,
    uniqueUsers,
    totalXpDistributed: completions.length * (mission?.xp_reward || 0),
  };
}

export async function getTopMissions(limit: number = 5): Promise<{ mission: Mission; completions: number }[]> {
  const { data: completions } = await supabase
    .from('user_missions')
    .select('mission_id')
    .eq('status', 'completed');

  if (!completions) return [];

  // Count completions per mission
  const counts = completions.reduce((acc, c) => {
    acc[c.mission_id] = (acc[c.mission_id] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Get top mission IDs
  const topMissionIds = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);

  // Fetch mission details
  const { data: missions } = await supabase
    .from('missions')
    .select('*')
    .in('id', topMissionIds);

  return (missions || []).map(mission => ({
    mission,
    completions: counts[mission.id] || 0,
  })).sort((a, b) => b.completions - a.completions);
}

// ============================================
// LEADERBOARD
// ============================================

export async function getXPLeaderboard(limit: number = 10): Promise<User[]> {
  const { data } = await supabase
    .from('users')
    .select('*')
    .order('points', { ascending: false })
    .limit(limit);

  return data || [];
}

export async function getUserRank(userId: string): Promise<number> {
  const { data: user } = await supabase
    .from('users')
    .select('points')
    .eq('id', userId)
    .single();

  if (!user) return -1;

  const { count } = await supabase
    .from('users')
    .select('id', { count: 'exact' })
    .gt('points', user.points);

  return (count || 0) + 1;
}
