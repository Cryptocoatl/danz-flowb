import { supabase } from '@/lib/supabase';
import { saveAttestation } from '@/lib/privacy';
import { onTriadFormed } from './flowbService';
import type { Triad, TriadMember, User } from '@/types';

// ============================================
// TRIAD SYSTEM - SERVER-SIDE LOGIC
// ============================================

const MAX_TRIAD_SIZE = 3;

export interface TriadCreateInput {
  name: string;
  creatorId: string;
  missionId?: string;
}

export interface TriadJoinResult {
  success: boolean;
  triad?: Triad;
  message?: string;
}

// ============================================
// TRIAD CREATION
// ============================================

export async function createTriad(input: TriadCreateInput): Promise<TriadJoinResult> {
  try {
    // Check if user is already in a triad
    const existingMembership = await getUserTriadMembership(input.creatorId);
    if (existingMembership) {
      return {
        success: false,
        message: 'You are already a member of a triad',
      };
    }

    // Create the triad
    const { data: triad, error: triadError } = await supabase
      .from('triads')
      .insert({
        name: input.name,
        mission_id: input.missionId,
        total_xp: 0,
        status: 'forming',
      })
      .select()
      .single();

    if (triadError || !triad) {
      console.error('Error creating triad:', triadError);
      return { success: false, message: 'Failed to create triad' };
    }

    // Add creator as leader
    const { error: memberError } = await supabase
      .from('triad_members')
      .insert({
        triad_id: triad.id,
        user_id: input.creatorId,
        role: 'leader',
      });

    if (memberError) {
      console.error('Error adding leader to triad:', memberError);
      // Rollback triad creation
      await supabase.from('triads').delete().eq('id', triad.id);
      return { success: false, message: 'Failed to add leader to triad' };
    }

    return { success: true, triad };
  } catch (error) {
    console.error('Error in createTriad:', error);
    return { success: false, message: 'An unexpected error occurred' };
  }
}

// ============================================
// TRIAD JOINING
// ============================================

export async function joinTriad(
  triadId: string,
  userId: string
): Promise<TriadJoinResult> {
  try {
    // Check if user is already in a triad
    const existingMembership = await getUserTriadMembership(userId);
    if (existingMembership) {
      return {
        success: false,
        message: 'You are already a member of a triad',
      };
    }

    // Get triad and check status
    const { data: triad, error: triadError } = await supabase
      .from('triads')
      .select('*')
      .eq('id', triadId)
      .single();

    if (triadError || !triad) {
      return { success: false, message: 'Triad not found' };
    }

    if (triad.status !== 'forming') {
      return { success: false, message: 'This triad is no longer accepting members' };
    }

    // Count current members
    const { count } = await supabase
      .from('triad_members')
      .select('id', { count: 'exact' })
      .eq('triad_id', triadId);

    if ((count || 0) >= MAX_TRIAD_SIZE) {
      return { success: false, message: 'This triad is full' };
    }

    // Add member
    const { error: memberError } = await supabase
      .from('triad_members')
      .insert({
        triad_id: triadId,
        user_id: userId,
        role: 'member',
      });

    if (memberError) {
      console.error('Error adding member to triad:', memberError);
      return { success: false, message: 'Failed to join triad' };
    }

    // Check if triad is now complete (triggers will handle status update)
    const newCount = (count || 0) + 1;
    if (newCount >= MAX_TRIAD_SIZE) {
      // Triad is complete, activate it
      await activateTriad(triadId);
    }

    return { success: true, triad };
  } catch (error) {
    console.error('Error in joinTriad:', error);
    return { success: false, message: 'An unexpected error occurred' };
  }
}

// ============================================
// TRIAD ACTIVATION
// ============================================

async function activateTriad(triadId: string): Promise<void> {
  // Update triad status
  await supabase
    .from('triads')
    .update({ status: 'active' })
    .eq('id', triadId);

  // Get all member IDs
  const { data: members } = await supabase
    .from('triad_members')
    .select('user_id')
    .eq('triad_id', triadId);

  const memberIds = members?.map(m => m.user_id) || [];

  // Create attestations for each member
  for (const memberId of memberIds) {
    await saveAttestation(memberId, triadId, 'triad_formed');
  }

  // Notify FlowB
  await onTriadFormed(triadId, memberIds);
}

// ============================================
// TRIAD LEAVING
// ============================================

export async function leaveTriad(
  triadId: string,
  userId: string
): Promise<{ success: boolean; message?: string }> {
  try {
    // Get member info
    const { data: member } = await supabase
      .from('triad_members')
      .select('*')
      .eq('triad_id', triadId)
      .eq('user_id', userId)
      .single();

    if (!member) {
      return { success: false, message: 'You are not a member of this triad' };
    }

    // Check if user is the leader
    if (member.role === 'leader') {
      // Promote another member or dissolve triad
      const { data: otherMembers } = await supabase
        .from('triad_members')
        .select('*')
        .eq('triad_id', triadId)
        .neq('user_id', userId)
        .limit(1);

      if (otherMembers && otherMembers.length > 0) {
        // Promote the first other member to leader
        await supabase
          .from('triad_members')
          .update({ role: 'leader' })
          .eq('id', otherMembers[0].id);
      } else {
        // Dissolve the triad
        await dissolveTriad(triadId);
        return { success: true, message: 'Triad dissolved' };
      }
    }

    // Remove member
    await supabase
      .from('triad_members')
      .delete()
      .eq('triad_id', triadId)
      .eq('user_id', userId);

    // Update triad status to forming if it was active
    const { data: triad } = await supabase
      .from('triads')
      .select('status')
      .eq('id', triadId)
      .single();

    if (triad?.status === 'active') {
      await supabase
        .from('triads')
        .update({ status: 'forming' })
        .eq('id', triadId);
    }

    return { success: true };
  } catch (error) {
    console.error('Error in leaveTriad:', error);
    return { success: false, message: 'An unexpected error occurred' };
  }
}

// ============================================
// TRIAD DISSOLUTION
// ============================================

async function dissolveTriad(triadId: string): Promise<void> {
  // Delete all members first (due to foreign key constraint)
  await supabase
    .from('triad_members')
    .delete()
    .eq('triad_id', triadId);

  // Delete the triad
  await supabase
    .from('triads')
    .delete()
    .eq('id', triadId);
}

// ============================================
// TRIAD QUERIES
// ============================================

export async function getUserTriadMembership(userId: string): Promise<TriadMember | null> {
  const { data } = await supabase
    .from('triad_members')
    .select('*, triads(*)')
    .eq('user_id', userId)
    .single();

  return data;
}

export async function getTriadWithMembers(triadId: string): Promise<{
  triad: Triad;
  members: (TriadMember & { users: User })[];
} | null> {
  const { data: triad } = await supabase
    .from('triads')
    .select('*')
    .eq('id', triadId)
    .single();

  if (!triad) return null;

  const { data: members } = await supabase
    .from('triad_members')
    .select('*, users(*)')
    .eq('triad_id', triadId);

  return {
    triad,
    members: (members as (TriadMember & { users: User })[]) || [],
  };
}

export async function getOpenTriads(): Promise<Triad[]> {
  const { data } = await supabase
    .from('triads')
    .select('*')
    .eq('status', 'forming')
    .order('created_at', { ascending: false });

  return data || [];
}

export async function getActiveTriads(): Promise<Triad[]> {
  const { data } = await supabase
    .from('triads')
    .select('*')
    .eq('status', 'active')
    .order('total_xp', { ascending: false });

  return data || [];
}

// ============================================
// SHARED CHECK-IN LOGIC
// ============================================

export async function processTriadCheckin(
  triadId: string,
  userId: string,
  missionId: string,
  xpEarned: number
): Promise<void> {
  // Add XP to triad total
  const { data: triad } = await supabase
    .from('triads')
    .select('total_xp')
    .eq('id', triadId)
    .single();

  if (triad) {
    await supabase
      .from('triads')
      .update({ total_xp: triad.total_xp + xpEarned })
      .eq('id', triadId);
  }

  // Bonus XP for all triad members (10% bonus)
  const { data: members } = await supabase
    .from('triad_members')
    .select('user_id')
    .eq('triad_id', triadId);

  const bonusXP = Math.floor(xpEarned * 0.1);

  for (const member of members || []) {
    if (member.user_id !== userId) {
      const { data: user } = await supabase
        .from('users')
        .select('points')
        .eq('id', member.user_id)
        .single();

      if (user) {
        await supabase
          .from('users')
          .update({ points: user.points + bonusXP })
          .eq('id', member.user_id);
      }
    }
  }
}

// ============================================
// TRIAD LEADERBOARD
// ============================================

export async function getTriadLeaderboard(limit: number = 10): Promise<Triad[]> {
  const { data } = await supabase
    .from('triads')
    .select('*')
    .eq('status', 'active')
    .order('total_xp', { ascending: false })
    .limit(limit);

  return data || [];
}
