import QRCode from 'qrcode';
import crypto from 'crypto';
import type { QRCheckin } from '@/types';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://danz.now';

// ============================================
// QR CODE GENERATION
// ============================================

export interface QRGenerationOptions {
  width?: number;
  margin?: number;
  color?: {
    dark?: string;
    light?: string;
  };
}

export function generateNonce(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function generateCheckinURL(missionId: string, nonce: string): string {
  return `${BASE_URL}/checkin?mission_id=${missionId}&nonce=${nonce}`;
}

export async function generateCheckinQRCode(
  missionId: string,
  options?: QRGenerationOptions
): Promise<{ dataUrl: string; url: string; nonce: string }> {
  const nonce = generateNonce();
  const url = generateCheckinURL(missionId, nonce);

  const qrOptions: QRCode.QRCodeToDataURLOptions = {
    width: options?.width || 300,
    margin: options?.margin || 2,
    color: {
      dark: options?.color?.dark || '#000000',
      light: options?.color?.light || '#ffffff',
    },
    errorCorrectionLevel: 'M',
  };

  const dataUrl = await QRCode.toDataURL(url, qrOptions);

  return { dataUrl, url, nonce };
}

export async function generateQRCodeSVG(
  missionId: string,
  options?: QRGenerationOptions
): Promise<{ svg: string; url: string; nonce: string }> {
  const nonce = generateNonce();
  const url = generateCheckinURL(missionId, nonce);

  const qrOptions: QRCode.QRCodeToStringOptions = {
    type: 'svg',
    width: options?.width || 300,
    margin: options?.margin || 2,
    color: {
      dark: options?.color?.dark || '#000000',
      light: options?.color?.light || '#ffffff',
    },
    errorCorrectionLevel: 'M',
  };

  const svg = await QRCode.toString(url, qrOptions);

  return { svg, url, nonce };
}

// ============================================
// QR CODE VALIDATION
// ============================================

export function parseCheckinURL(url: string): QRCheckin | null {
  try {
    const parsedUrl = new URL(url);
    const missionId = parsedUrl.searchParams.get('mission_id');
    const nonce = parsedUrl.searchParams.get('nonce');

    if (!missionId || !nonce) {
      return null;
    }

    return {
      mission_id: missionId,
      nonce,
      timestamp: Date.now(),
    };
  } catch {
    return null;
  }
}

export function validateNonce(nonce: string): boolean {
  // Nonce should be 32 characters (16 bytes in hex)
  if (nonce.length !== 32) return false;
  // Nonce should only contain hex characters
  return /^[0-9a-f]+$/.test(nonce);
}

// ============================================
// REDEMPTION QR CODES
// ============================================

export function generateRedemptionCode(): string {
  const prefix = 'DANZ';
  const random = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `${prefix}-${random.slice(0, 4)}-${random.slice(4, 8)}-${random.slice(8)}`;
}

export async function generateRedemptionQRCode(
  redemptionCode: string,
  options?: QRGenerationOptions
): Promise<string> {
  const url = `${BASE_URL}/redeem?code=${redemptionCode}`;

  const qrOptions: QRCode.QRCodeToDataURLOptions = {
    width: options?.width || 300,
    margin: options?.margin || 2,
    color: {
      dark: options?.color?.dark || '#6366f1',
      light: options?.color?.light || '#ffffff',
    },
    errorCorrectionLevel: 'H',
  };

  return QRCode.toDataURL(url, qrOptions);
}

// ============================================
// TRIAD INVITE QR CODES
// ============================================

export async function generateTriadInviteQRCode(
  triadId: string,
  options?: QRGenerationOptions
): Promise<{ dataUrl: string; url: string }> {
  const inviteCode = crypto.randomBytes(8).toString('hex');
  const url = `${BASE_URL}/triads/join?triad=${triadId}&invite=${inviteCode}`;

  const qrOptions: QRCode.QRCodeToDataURLOptions = {
    width: options?.width || 300,
    margin: options?.margin || 2,
    color: {
      dark: options?.color?.dark || '#10b981',
      light: options?.color?.light || '#ffffff',
    },
    errorCorrectionLevel: 'M',
  };

  const dataUrl = await QRCode.toDataURL(url, qrOptions);

  return { dataUrl, url };
}

// ============================================
// QR CODE STYLING PRESETS
// ============================================

export const QR_PRESETS = {
  mission: {
    color: { dark: '#6366f1', light: '#ffffff' },
    width: 300,
    margin: 2,
  },
  redemption: {
    color: { dark: '#f59e0b', light: '#ffffff' },
    width: 250,
    margin: 3,
  },
  triad: {
    color: { dark: '#10b981', light: '#ffffff' },
    width: 300,
    margin: 2,
  },
  admin: {
    color: { dark: '#000000', light: '#ffffff' },
    width: 400,
    margin: 4,
  },
};
