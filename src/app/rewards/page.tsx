'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Gift,
  Zap,
  ArrowLeft,
  Loader2,
  Check,
  Package,
  Sparkles,
  Ticket
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { supabase } from '@/lib/supabase';
import type { Reward, Redemption } from '@/types';
import { formatNumber } from '@/lib/utils';

export default function RewardsPage() {
  const { user, loading: authLoading, authenticated } = useAuth();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState<string | null>(null);

  useEffect(() => {
    if (authenticated && user) {
      fetchData();
    }
  }, [authenticated, user]);

  async function fetchData() {
    setLoading(true);
    try {
      const [rewardsResult, redemptionsResult] = await Promise.all([
        supabase.from('rewards').select('*').eq('is_active', true).order('xp_cost', { ascending: true }),
        user ? supabase.from('redemptions').select('*').eq('user_id', user.id) : Promise.resolve({ data: [] }),
      ]);

      setRewards(rewardsResult.data || []);
      setRedemptions(redemptionsResult.data || []);
    } catch (error) {
      console.error('Error fetching rewards:', error);
    } finally {
      setLoading(false);
    }
  }

  async function redeemReward(rewardId: string) {
    if (!user) return;

    setRedeeming(rewardId);
    try {
      const response = await fetch('/api/rewards/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          rewardId,
        }),
      });

      const data = await response.json();
      if (data.success) {
        await fetchData();
        // Show success message or QR code
        alert(`Reward redeemed! Code: ${data.redemption.redemption_code}`);
      } else {
        alert(data.message || 'Failed to redeem reward');
      }
    } catch (error) {
      console.error('Error redeeming reward:', error);
    } finally {
      setRedeeming(null);
    }
  }

  const canAfford = (cost: number) => (user?.points || 0) >= cost;

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="py-8 text-center">
            <p className="mb-4">Please log in to view rewards</p>
            <Button asChild>
              <Link href="/">Go to Login</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <div className="container mx-auto px-4 py-8">
        <Link href="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold mb-2">Rewards</h1>
              <p className="text-muted-foreground">Redeem your XP for exclusive rewards</p>
            </div>
            <Badge variant="xp" className="text-lg px-4 py-2">
              <Zap className="w-4 h-4 mr-2" />
              {formatNumber(user?.points || 0)} XP Available
            </Badge>
          </div>

          {/* My Redemptions */}
          {redemptions.length > 0 && (
            <div className="mb-8">
              <h2 className="text-xl font-semibold mb-4">My Redemptions</h2>
              <div className="grid md:grid-cols-3 gap-4">
                {redemptions.slice(0, 3).map((redemption) => (
                  <Card key={redemption.id} className="border-green-500/50">
                    <CardContent className="py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                          <Ticket className="w-5 h-5 text-green-500" />
                        </div>
                        <div>
                          <p className="font-medium text-sm">Code: {redemption.redemption_code}</p>
                          <Badge variant={redemption.status === 'pending' ? 'secondary' : 'success'} className="mt-1">
                            {redemption.status}
                          </Badge>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Available Rewards */}
          <h2 className="text-xl font-semibold mb-4">Available Rewards</h2>

          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rewards.map((reward) => (
                <RewardCard
                  key={reward.id}
                  reward={reward}
                  canAfford={canAfford(reward.xp_cost)}
                  onRedeem={() => redeemReward(reward.id)}
                  redeeming={redeeming === reward.id}
                />
              ))}
            </div>
          )}

          {rewards.length === 0 && !loading && (
            <Card>
              <CardContent className="py-12 text-center">
                <Gift className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No rewards available at the moment</p>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </div>
    </div>
  );
}

function RewardCard({
  reward,
  canAfford,
  onRedeem,
  redeeming
}: {
  reward: Reward;
  canAfford: boolean;
  onRedeem: () => void;
  redeeming: boolean;
}) {
  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'digital': return <Sparkles className="w-5 h-5" />;
      case 'physical': return <Package className="w-5 h-5" />;
      case 'experience': return <Gift className="w-5 h-5" />;
      default: return <Gift className="w-5 h-5" />;
    }
  };

  return (
    <Card className={`transition-all ${canAfford ? 'hover:border-primary/50' : 'opacity-60'}`}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${canAfford ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
              {getTypeIcon(reward.reward_type)}
            </div>
            <div>
              <CardTitle className="text-lg">{reward.title}</CardTitle>
              <Badge variant="secondary" className="mt-1">
                {reward.reward_type}
              </Badge>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">{reward.description}</p>

        <div className="flex items-center justify-between">
          <Badge variant={canAfford ? 'xp' : 'secondary'}>
            <Zap className="w-3 h-3 mr-1" />
            {reward.xp_cost} XP
          </Badge>

          {reward.quantity_available !== null && (
            <span className="text-xs text-muted-foreground">
              {reward.quantity_available} left
            </span>
          )}
        </div>

        <Button
          className="w-full mt-4"
          disabled={!canAfford || redeeming}
          onClick={onRedeem}
        >
          {redeeming ? (
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
          ) : canAfford ? (
            <Check className="w-4 h-4 mr-2" />
          ) : (
            <Zap className="w-4 h-4 mr-2" />
          )}
          {canAfford ? 'Redeem' : `Need ${reward.xp_cost - (0)} more XP`}
        </Button>
      </CardContent>
    </Card>
  );
}
