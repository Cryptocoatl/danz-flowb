'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Target,
  Zap,
  ArrowLeft,
  Clock,
  CheckCircle,
  QrCode,
  Share2,
  Wallet,
  Users,
  Loader2
} from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import type { Mission, UserMission } from '@/types';
import { formatDate } from '@/lib/utils';

export default function MissionsPage() {
  const { user, loading: authLoading, authenticated } = useAuth();
  const [missions, setMissions] = useState<Mission[]>([]);
  const [userMissions, setUserMissions] = useState<UserMission[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'available' | 'completed'>('all');

  useEffect(() => {
    if (authenticated && user) {
      fetchData();
    }
  }, [authenticated, user]);

  async function fetchData() {
    setLoading(true);
    try {
      const [missionsResult, userMissionsResult] = await Promise.all([
        supabase.from('missions').select('*').eq('is_active', true),
        user ? supabase.from('user_missions').select('*').eq('user_id', user.id) : Promise.resolve({ data: [] }),
      ]);

      setMissions(missionsResult.data || []);
      setUserMissions(userMissionsResult.data || []);
    } catch (error) {
      console.error('Error fetching missions:', error);
    } finally {
      setLoading(false);
    }
  }

  const completedMissionIds = userMissions
    .filter(um => um.status === 'completed')
    .map(um => um.mission_id);

  const filteredMissions = missions.filter(mission => {
    if (filter === 'available') return !completedMissionIds.includes(mission.id);
    if (filter === 'completed') return completedMissionIds.includes(mission.id);
    return true;
  });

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
            <p className="mb-4">Please log in to view missions</p>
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
              <h1 className="text-3xl font-bold mb-2">Missions</h1>
              <p className="text-muted-foreground">Complete missions to earn XP</p>
            </div>
            <div className="flex gap-2">
              {(['all', 'available', 'completed'] as const).map((f) => (
                <Button
                  key={f}
                  variant={filter === f ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setFilter(f)}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Button>
              ))}
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mb-8">
            <Card>
              <CardContent className="py-4 text-center">
                <p className="text-2xl font-bold">{missions.length}</p>
                <p className="text-sm text-muted-foreground">Total</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-4 text-center">
                <p className="text-2xl font-bold">{missions.length - completedMissionIds.length}</p>
                <p className="text-sm text-muted-foreground">Available</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="py-4 text-center">
                <p className="text-2xl font-bold text-green-500">{completedMissionIds.length}</p>
                <p className="text-sm text-muted-foreground">Completed</p>
              </CardContent>
            </Card>
          </div>

          {/* Mission List */}
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredMissions.map((mission) => (
                <MissionCard
                  key={mission.id}
                  mission={mission}
                  isCompleted={completedMissionIds.includes(mission.id)}
                />
              ))}
            </div>
          )}

          {filteredMissions.length === 0 && !loading && (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">No missions found</p>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </div>
    </div>
  );
}

function MissionCard({ mission, isCompleted }: { mission: Mission; isCompleted: boolean }) {
  const getMissionIcon = (type: string) => {
    switch (type) {
      case 'checkin': return <QrCode className="w-5 h-5" />;
      case 'social': return <Share2 className="w-5 h-5" />;
      case 'wallet': return <Wallet className="w-5 h-5" />;
      case 'triad': return <Users className="w-5 h-5" />;
      default: return <Target className="w-5 h-5" />;
    }
  };

  return (
    <Card className={`transition-all ${isCompleted ? 'border-green-500/50 bg-green-500/5' : 'hover:border-primary/50'}`}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isCompleted ? 'bg-green-500/10 text-green-500' : 'bg-primary/10 text-primary'}`}>
              {isCompleted ? <CheckCircle className="w-5 h-5" /> : getMissionIcon(mission.mission_type)}
            </div>
            <div>
              <CardTitle className="text-lg">{mission.title}</CardTitle>
              <Badge variant="secondary" className="mt-1">
                {mission.mission_type}
              </Badge>
            </div>
          </div>
          <Badge variant="xp">
            <Zap className="w-3 h-3 mr-1" />
            {mission.xp_reward} XP
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">{mission.description}</p>
        {mission.end_date && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="w-3 h-3" />
            Ends {formatDate(mission.end_date)}
          </div>
        )}
        {isCompleted && (
          <div className="mt-4 pt-4 border-t">
            <p className="text-sm text-green-500 font-medium">Completed</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
