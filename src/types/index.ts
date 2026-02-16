// Core Types for DANZ Missions Platform

export type WalletChain = 'evm' | 'solana' | 'ton';

export interface User {
  id: string;
  privy_user_id: string;
  email?: string;
  username?: string;
  avatar_url?: string;
  points: number;
  level: number;
  created_at: string;
  updated_at: string;
  encrypted_data?: string;
}

export interface Wallet {
  id: string;
  user_id: string;
  chain: WalletChain;
  address: string;
  provider: string;
  is_primary: boolean;
  created_at: string;
}

export interface Mission {
  id: string;
  title: string;
  description: string;
  xp_reward: number;
  mission_type: 'checkin' | 'social' | 'wallet' | 'triad';
  requirements: MissionRequirements;
  start_date?: string;
  end_date?: string;
  max_completions?: number;
  is_active: boolean;
  created_at: string;
}

export interface MissionRequirements {
  type: string;
  min_amount?: number;
  hashtags?: string[];
  location_id?: string;
  token_address?: string;
  chain?: WalletChain;
}

export interface UserMission {
  id: string;
  user_id: string;
  mission_id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  progress: number;
  completed_at?: string;
  created_at: string;
}

export interface Triad {
  id: string;
  name: string;
  mission_id?: string;
  total_xp: number;
  status: 'forming' | 'active' | 'completed';
  created_at: string;
}

export interface TriadMember {
  id: string;
  triad_id: string;
  user_id: string;
  role: 'leader' | 'member';
  joined_at: string;
}

export interface Reward {
  id: string;
  title: string;
  description: string;
  xp_cost: number;
  reward_type: 'digital' | 'physical' | 'experience';
  quantity_available?: number;
  image_url?: string;
  is_active: boolean;
  created_at: string;
}

export interface Redemption {
  id: string;
  user_id: string;
  reward_id: string;
  xp_spent: number;
  redemption_code: string;
  status: 'pending' | 'claimed' | 'expired';
  redeemed_at?: string;
  created_at: string;
}

export interface Attestation {
  id: string;
  user_id: string;
  mission_id: string;
  user_hash: string;
  attestation_type: 'mission_complete' | 'triad_formed' | 'reward_claimed';
  data_hash: string;
  signature?: string;
  created_at: string;
}

export interface SocialEvent {
  id: string;
  user_id: string;
  platform: 'twitter' | 'instagram' | 'tiktok';
  event_type: 'post' | 'like' | 'share' | 'mention';
  external_id: string;
  content_hash: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface WalletEvent {
  id: string;
  user_id: string;
  wallet_id: string;
  chain: WalletChain;
  event_type: 'transfer' | 'swap' | 'mint' | 'interaction';
  tx_hash: string;
  from_address: string;
  to_address: string;
  amount?: string;
  token_address?: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

// FlowB Agent Types
export interface FlowBMessage {
  id: string;
  user_id: string;
  message_type: 'onboarding' | 'reminder' | 'suggestion' | 'notification';
  content: string;
  action_type?: string;
  action_data?: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface FlowBSuggestion {
  type: 'mission' | 'triad' | 'event' | 'reward';
  title: string;
  description: string;
  action_url: string;
  priority: number;
}

// Notification Types
export interface Notification {
  id: string;
  user_id: string;
  channel: 'telegram' | 'email' | 'whatsapp' | 'push';
  title: string;
  body: string;
  data?: Record<string, unknown>;
  status: 'pending' | 'sent' | 'failed';
  sent_at?: string;
  created_at: string;
}

// QR Types
export interface QRCheckin {
  mission_id: string;
  nonce: string;
  timestamp: number;
  signature?: string;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Admin Types
export interface AdminStats {
  total_users: number;
  active_missions: number;
  total_checkins: number;
  total_xp_distributed: number;
  active_triads: number;
}
