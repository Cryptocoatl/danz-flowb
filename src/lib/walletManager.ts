import { ethers } from 'ethers';
import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import type { WalletChain, Wallet } from '@/types';
import { supabase } from './supabase';

// RPC URLs for different chains
const RPC_URLS = {
  evm: {
    base: process.env.NEXT_PUBLIC_BASE_RPC_URL || 'https://mainnet.base.org',
    baseSepolia: 'https://sepolia.base.org',
  },
  solana: process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com',
  ton: process.env.NEXT_PUBLIC_TON_API_URL || 'https://toncenter.com/api/v2',
};

// Wallet Providers
export type EVMProvider = 'metamask' | 'coinbase' | 'walletconnect';
export type SolanaProvider = 'phantom' | 'backpack' | 'solflare';
export type TONProvider = 'tonconnect';

export interface WalletConnection {
  chain: WalletChain;
  address: string;
  provider: string;
  balance?: string;
}

export interface WalletBalance {
  chain: WalletChain;
  address: string;
  balance: string;
  symbol: string;
}

// ============================================
// EVM WALLET FUNCTIONS
// ============================================

export async function connectEVMWallet(provider: EVMProvider): Promise<WalletConnection | null> {
  try {
    let ethereum: typeof window.ethereum;

    switch (provider) {
      case 'metamask':
        ethereum = window.ethereum;
        if (!ethereum?.isMetaMask) {
          throw new Error('MetaMask not installed');
        }
        break;
      case 'coinbase':
        ethereum = (window as unknown as { coinbaseWalletExtension?: typeof window.ethereum }).coinbaseWalletExtension || window.ethereum;
        break;
      default:
        ethereum = window.ethereum;
    }

    if (!ethereum) {
      throw new Error('No EVM wallet found');
    }

    const accounts = await ethereum.request({ method: 'eth_requestAccounts' }) as string[];
    const address = accounts[0];

    // Switch to Base network
    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0x2105' }], // Base chainId
      });
    } catch (switchError: unknown) {
      // If chain doesn't exist, add it
      if ((switchError as { code?: number }).code === 4902) {
        await ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: '0x2105',
            chainName: 'Base',
            nativeCurrency: { name: 'Ethereum', symbol: 'ETH', decimals: 18 },
            rpcUrls: ['https://mainnet.base.org'],
            blockExplorerUrls: ['https://basescan.org'],
          }],
        });
      }
    }

    return {
      chain: 'evm',
      address,
      provider,
    };
  } catch (error) {
    console.error('EVM wallet connection error:', error);
    return null;
  }
}

export async function getEVMBalance(address: string): Promise<WalletBalance> {
  const provider = new ethers.JsonRpcProvider(RPC_URLS.evm.base);
  const balance = await provider.getBalance(address);

  return {
    chain: 'evm',
    address,
    balance: ethers.formatEther(balance),
    symbol: 'ETH',
  };
}

export async function getEVMTokenBalance(
  walletAddress: string,
  tokenAddress: string
): Promise<string> {
  const provider = new ethers.JsonRpcProvider(RPC_URLS.evm.base);
  const abi = ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)'];
  const contract = new ethers.Contract(tokenAddress, abi, provider);

  const [balance, decimals] = await Promise.all([
    contract.balanceOf(walletAddress),
    contract.decimals(),
  ]);

  return ethers.formatUnits(balance, decimals);
}

// ============================================
// SOLANA WALLET FUNCTIONS
// ============================================

export async function connectSolanaWallet(provider: SolanaProvider): Promise<WalletConnection | null> {
  try {
    let solana: { connect: () => Promise<{ publicKey: PublicKey }> } | undefined;

    switch (provider) {
      case 'phantom':
        solana = (window as unknown as { solana?: typeof solana }).solana;
        break;
      case 'backpack':
        solana = (window as unknown as { backpack?: typeof solana }).backpack;
        break;
      default:
        solana = (window as unknown as { solana?: typeof solana }).solana;
    }

    if (!solana) {
      throw new Error(`${provider} wallet not installed`);
    }

    const response = await solana.connect();
    const address = response.publicKey.toString();

    return {
      chain: 'solana',
      address,
      provider,
    };
  } catch (error) {
    console.error('Solana wallet connection error:', error);
    return null;
  }
}

export async function getSolanaBalance(address: string): Promise<WalletBalance> {
  const connection = new Connection(RPC_URLS.solana);
  const publicKey = new PublicKey(address);
  const balance = await connection.getBalance(publicKey);

  return {
    chain: 'solana',
    address,
    balance: (balance / LAMPORTS_PER_SOL).toString(),
    symbol: 'SOL',
  };
}

// ============================================
// TON WALLET FUNCTIONS
// ============================================

export async function getTONBalance(address: string): Promise<WalletBalance> {
  try {
    const response = await fetch(`${RPC_URLS.ton}/getAddressBalance?address=${address}`);
    const data = await response.json() as { result: string };
    const balanceNano = BigInt(data.result);
    const balance = Number(balanceNano) / 1e9;

    return {
      chain: 'ton',
      address,
      balance: balance.toString(),
      symbol: 'TON',
    };
  } catch (error) {
    console.error('TON balance error:', error);
    return {
      chain: 'ton',
      address,
      balance: '0',
      symbol: 'TON',
    };
  }
}

// ============================================
// DATABASE OPERATIONS
// ============================================

export async function saveWallet(
  userId: string,
  wallet: WalletConnection,
  isPrimary: boolean = false
): Promise<Wallet | null> {
  const { data, error } = await supabase
    .from('wallets')
    .upsert({
      user_id: userId,
      chain: wallet.chain,
      address: wallet.address,
      provider: wallet.provider,
      is_primary: isPrimary,
    }, {
      onConflict: 'user_id,chain,address',
    })
    .select()
    .single();

  if (error) {
    console.error('Error saving wallet:', error);
    return null;
  }

  return data;
}

export async function getUserWallets(userId: string): Promise<Wallet[]> {
  const { data, error } = await supabase
    .from('wallets')
    .select('*')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false });

  if (error) {
    console.error('Error fetching wallets:', error);
    return [];
  }

  return data || [];
}

export async function removeWallet(walletId: string): Promise<boolean> {
  const { error } = await supabase
    .from('wallets')
    .delete()
    .eq('id', walletId);

  return !error;
}

// ============================================
// WALLET ACTIVITY TRACKING
// ============================================

export async function trackWalletEvent(
  userId: string,
  walletId: string,
  chain: WalletChain,
  eventType: 'transfer' | 'swap' | 'mint' | 'interaction',
  txHash: string,
  fromAddress: string,
  toAddress: string,
  amount?: string,
  tokenAddress?: string,
  metadata?: Record<string, unknown>
) {
  const { error } = await supabase
    .from('wallet_events')
    .insert({
      user_id: userId,
      wallet_id: walletId,
      chain,
      event_type: eventType,
      tx_hash: txHash,
      from_address: fromAddress,
      to_address: toAddress,
      amount,
      token_address: tokenAddress,
      metadata: metadata || {},
    });

  if (error) {
    console.error('Error tracking wallet event:', error);
  }
}

// ============================================
// MULTI-CHAIN BALANCE AGGREGATOR
// ============================================

export async function getAllBalances(wallets: Wallet[]): Promise<WalletBalance[]> {
  const balancePromises = wallets.map(async (wallet) => {
    switch (wallet.chain) {
      case 'evm':
        return getEVMBalance(wallet.address);
      case 'solana':
        return getSolanaBalance(wallet.address);
      case 'ton':
        return getTONBalance(wallet.address);
      default:
        return {
          chain: wallet.chain,
          address: wallet.address,
          balance: '0',
          symbol: 'UNKNOWN',
        };
    }
  });

  return Promise.all(balancePromises);
}

// Type declarations for wallet extensions
declare global {
  interface Window {
    ethereum?: {
      isMetaMask?: boolean;
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}
