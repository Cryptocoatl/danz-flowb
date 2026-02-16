import crypto from 'crypto';
import { supabase } from './supabase';
import type { Attestation } from '@/types';

// ============================================
// ENCRYPTION UTILITIES
// ============================================

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const SALT_LENGTH = 16;

function getEncryptionKey(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET || 'default-secret-key-change-in-production';
  return crypto.scryptSync(secret, 'danz-salt', 32);
}

export function encryptData(data: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv);

  let encrypted = cipher.update(data, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const tag = cipher.getAuthTag();

  // Combine iv + tag + encrypted data
  return iv.toString('hex') + tag.toString('hex') + encrypted;
}

export function decryptData(encryptedData: string): string {
  const key = getEncryptionKey();

  const iv = Buffer.from(encryptedData.slice(0, IV_LENGTH * 2), 'hex');
  const tag = Buffer.from(encryptedData.slice(IV_LENGTH * 2, (IV_LENGTH + TAG_LENGTH) * 2), 'hex');
  const encrypted = encryptedData.slice((IV_LENGTH + TAG_LENGTH) * 2);

  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

// ============================================
// HASHING UTILITIES
// ============================================

export function hashUserIdentifier(userId: string, salt?: string): string {
  const hashSalt = salt || process.env.USER_HASH_SALT || 'danz-user-salt';
  return crypto
    .createHmac('sha256', hashSalt)
    .update(userId)
    .digest('hex');
}

export function hashData(data: unknown): string {
  const jsonString = typeof data === 'string' ? data : JSON.stringify(data);
  return crypto
    .createHash('sha256')
    .update(jsonString)
    .digest('hex');
}

export function generateRandomSalt(): string {
  return crypto.randomBytes(SALT_LENGTH).toString('hex');
}

// ============================================
// ZK-READY ATTESTATION CREATION
// ============================================

export interface AttestationData {
  missionId: string;
  userId: string;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

export interface ZKAttestation {
  userHash: string;
  dataHash: string;
  timestamp: number;
  signature?: string;
}

export function createZKAttestation(data: AttestationData): ZKAttestation {
  const userHash = hashUserIdentifier(data.userId);
  const dataHash = hashData({
    mission_id: data.missionId,
    user_hash: userHash,
    timestamp: data.timestamp,
    metadata: data.metadata,
  });

  return {
    userHash,
    dataHash,
    timestamp: data.timestamp,
  };
}

export async function saveAttestation(
  userId: string,
  missionId: string,
  attestationType: 'mission_complete' | 'triad_formed' | 'reward_claimed',
  metadata?: Record<string, unknown>
): Promise<Attestation | null> {
  const timestamp = Date.now();
  const zkAttestation = createZKAttestation({
    missionId,
    userId,
    timestamp,
    metadata,
  });

  const { data, error } = await supabase
    .from('attestations')
    .insert({
      user_id: userId,
      mission_id: missionId,
      user_hash: zkAttestation.userHash,
      attestation_type: attestationType,
      data_hash: zkAttestation.dataHash,
    })
    .select()
    .single();

  if (error) {
    console.error('Error saving attestation:', error);
    return null;
  }

  return data;
}

// ============================================
// EAS-COMPATIBLE ATTESTATION FORMAT
// ============================================

export interface EASAttestation {
  schema: string;
  recipient: string;
  expirationTime: number;
  revocable: boolean;
  refUID: string;
  data: string;
}

export function createEASCompatibleAttestation(
  userHash: string,
  missionId: string,
  timestamp: number
): EASAttestation {
  // EAS schema for DANZ mission completion
  const schemaUID = '0x' + hashData('DANZ_MISSION_COMPLETE').slice(0, 64);

  const attestationData = {
    missionId,
    userHash,
    completedAt: timestamp,
    platform: 'DANZ',
  };

  return {
    schema: schemaUID,
    recipient: '0x0000000000000000000000000000000000000000', // Anonymous recipient
    expirationTime: 0, // No expiration
    revocable: false,
    refUID: '0x0000000000000000000000000000000000000000000000000000000000000000',
    data: hashData(attestationData),
  };
}

// ============================================
// zkVERIFY-COMPATIBLE PROOF STRUCTURE
// ============================================

export interface ZKProofInput {
  publicInputs: string[];
  privateInputs: string[];
}

export function prepareZKProofInputs(
  userId: string,
  missionId: string,
  requiredPoints: number,
  userPoints: number
): ZKProofInput {
  // Public inputs - visible to verifier
  const publicInputs = [
    hashUserIdentifier(userId), // Hashed user identity
    missionId,
    requiredPoints.toString(),
  ];

  // Private inputs - only known to prover
  const privateInputs = [
    userId,
    userPoints.toString(),
  ];

  return {
    publicInputs,
    privateInputs,
  };
}

// ============================================
// USER DATA ENCRYPTION FOR STORAGE
// ============================================

export interface EncryptedUserData {
  email?: string;
  phone?: string;
  socialProfiles?: Record<string, string>;
  preferences?: Record<string, unknown>;
}

export function encryptUserData(data: EncryptedUserData): string {
  return encryptData(JSON.stringify(data));
}

export function decryptUserData(encryptedData: string): EncryptedUserData {
  const decrypted = decryptData(encryptedData);
  return JSON.parse(decrypted);
}

// ============================================
// PRIVACY-PRESERVING ANALYTICS
// ============================================

export function anonymizeEvent(event: Record<string, unknown>): Record<string, unknown> {
  const anonymized = { ...event };

  // Remove or hash sensitive fields
  if (anonymized.user_id) {
    anonymized.user_hash = hashUserIdentifier(anonymized.user_id as string);
    delete anonymized.user_id;
  }

  if (anonymized.email) {
    delete anonymized.email;
  }

  if (anonymized.wallet_address) {
    // Truncate wallet address for privacy
    const address = anonymized.wallet_address as string;
    anonymized.wallet_prefix = address.slice(0, 6);
    delete anonymized.wallet_address;
  }

  return anonymized;
}

// ============================================
// GDPR-COMPLIANT DATA EXPORT
// ============================================

export async function exportUserData(userId: string): Promise<Record<string, unknown>> {
  const [userResult, walletsResult, missionsResult, attestationsResult] = await Promise.all([
    supabase.from('users').select('*').eq('id', userId).single(),
    supabase.from('wallets').select('*').eq('user_id', userId),
    supabase.from('user_missions').select('*, missions(*)').eq('user_id', userId),
    supabase.from('attestations').select('*').eq('user_id', userId),
  ]);

  return {
    user: userResult.data,
    wallets: walletsResult.data,
    missions: missionsResult.data,
    attestations: attestationsResult.data,
    exportedAt: new Date().toISOString(),
  };
}

export async function deleteUserData(userId: string): Promise<boolean> {
  // Delete user data in order (due to foreign key constraints)
  const tables = [
    'attestations',
    'redemptions',
    'triad_members',
    'user_missions',
    'wallet_events',
    'social_events',
    'flowb_messages',
    'notifications',
    'wallets',
    'users',
  ];

  for (const table of tables) {
    const { error } = await supabase
      .from(table)
      .delete()
      .eq(table === 'users' ? 'id' : 'user_id', userId);

    if (error) {
      console.error(`Error deleting from ${table}:`, error);
      return false;
    }
  }

  return true;
}
