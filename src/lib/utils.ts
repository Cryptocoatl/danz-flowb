import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(date: string | Date): string {
  return new Date(date).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function truncateAddress(address: string, chars: number = 4): string {
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

export function getChainIcon(chain: 'evm' | 'solana' | 'ton'): string {
  const icons = {
    evm: '⟠',
    solana: '◎',
    ton: '💎',
  };
  return icons[chain] || '🔗';
}

export function getChainName(chain: 'evm' | 'solana' | 'ton'): string {
  const names = {
    evm: 'Base (EVM)',
    solana: 'Solana',
    ton: 'TON',
  };
  return names[chain] || chain;
}

export function calculateLevel(points: number): number {
  return Math.floor(points / 1000) + 1;
}

export function getPointsToNextLevel(points: number): number {
  const currentLevel = calculateLevel(points);
  const pointsForNextLevel = currentLevel * 1000;
  return pointsForNextLevel - points;
}

export function getLevelProgress(points: number): number {
  const currentLevel = calculateLevel(points);
  const pointsInCurrentLevel = points - (currentLevel - 1) * 1000;
  return (pointsInCurrentLevel / 1000) * 100;
}
