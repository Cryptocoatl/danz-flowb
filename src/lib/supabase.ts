import { createClient } from '@supabase/supabase-js';
import type { User, Wallet, Mission, UserMission, Triad, TriadMember, Reward, Redemption, Attestation, SocialEvent, WalletEvent } from '@/types';

// Database types for Supabase
export interface Database {
  public: {
    Tables: {
      users: {
        Row: User;
        Insert: Omit<User, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<User, 'id' | 'created_at'>>;
      };
      wallets: {
        Row: Wallet;
        Insert: Omit<Wallet, 'id' | 'created_at'>;
        Update: Partial<Omit<Wallet, 'id' | 'created_at'>>;
      };
      missions: {
        Row: Mission;
        Insert: Omit<Mission, 'id' | 'created_at'>;
        Update: Partial<Omit<Mission, 'id' | 'created_at'>>;
      };
      user_missions: {
        Row: UserMission;
        Insert: Omit<UserMission, 'id' | 'created_at'>;
        Update: Partial<Omit<UserMission, 'id' | 'created_at'>>;
      };
      triads: {
        Row: Triad;
        Insert: Omit<Triad, 'id' | 'created_at'>;
        Update: Partial<Omit<Triad, 'id' | 'created_at'>>;
      };
      triad_members: {
        Row: TriadMember;
        Insert: Omit<TriadMember, 'id' | 'joined_at'>;
        Update: Partial<Omit<TriadMember, 'id' | 'joined_at'>>;
      };
      rewards: {
        Row: Reward;
        Insert: Omit<Reward, 'id' | 'created_at'>;
        Update: Partial<Omit<Reward, 'id' | 'created_at'>>;
      };
      redemptions: {
        Row: Redemption;
        Insert: Omit<Redemption, 'id' | 'created_at'>;
        Update: Partial<Omit<Redemption, 'id' | 'created_at'>>;
      };
      attestations: {
        Row: Attestation;
        Insert: Omit<Attestation, 'id' | 'created_at'>;
        Update: Partial<Omit<Attestation, 'id' | 'created_at'>>;
      };
      social_events: {
        Row: SocialEvent;
        Insert: Omit<SocialEvent, 'id' | 'created_at'>;
        Update: Partial<Omit<SocialEvent, 'id' | 'created_at'>>;
      };
      wallet_events: {
        Row: WalletEvent;
        Insert: Omit<WalletEvent, 'id' | 'created_at'>;
        Update: Partial<Omit<WalletEvent, 'id' | 'created_at'>>;
      };
    };
  };
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase credentials not configured. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY');
}

export const supabase = createClient<Database>(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);

// Helper functions for common database operations
export async function getUser(privyUserId: string) {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('privy_user_id', privyUserId)
    .single();

  if (error) throw error;
  return data;
}

export async function createUser(userData: Database['public']['Tables']['users']['Insert']) {
  const { data, error } = await supabase
    .from('users')
    .insert(userData)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateUserPoints(userId: string, points: number) {
  const { data, error } = await supabase
    .from('users')
    .update({ points })
    .eq('id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getUserWallets(userId: string) {
  const { data, error } = await supabase
    .from('wallets')
    .select('*')
    .eq('user_id', userId);

  if (error) throw error;
  return data;
}

export async function getActiveMissions() {
  const { data, error } = await supabase
    .from('missions')
    .select('*')
    .eq('is_active', true);

  if (error) throw error;
  return data;
}

export async function getUserMissions(userId: string) {
  const { data, error } = await supabase
    .from('user_missions')
    .select('*, missions(*)')
    .eq('user_id', userId);

  if (error) throw error;
  return data;
}

export async function getAvailableRewards() {
  const { data, error } = await supabase
    .from('rewards')
    .select('*')
    .eq('is_active', true);

  if (error) throw error;
  return data;
}
