'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Users,
  Target,
  Gift,
  Zap,
  TrendingUp,
  QrCode,
  Plus,
  Settings,
  BarChart3,
  Loader2
} from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { generateCheckinQRCode, QR_PRESETS } from '@/lib/qr';
import { formatNumber } from '@/lib/utils';

interface AdminStats {
  totalUsers: number;
  activeMissions: number;
  totalCheckins: number;
  totalXPDistributed: number;
  activeTriads: number;
  totalRedemptions: number;
}

export default function AdminPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMission, setSelectedMission] = useState<string>('');
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [missions, setMissions] = useState<{ id: string; title: string }[]>([]);

  useEffect(() => {
    fetchStats();
    fetchMissions();
  }, []);

  async function fetchStats() {
    try {
      const [usersCount, missionsCount, checkinsCount, triadsCount, redemptionsCount] = await Promise.all([
        supabase.from('users').select('id', { count: 'exact' }),
        supabase.from('missions').select('id', { count: 'exact' }).eq('is_active', true),
        supabase.from('user_missions').select('id', { count: 'exact' }).eq('status', 'completed'),
        supabase.from('triads').select('id', { count: 'exact' }).eq('status', 'active'),
        supabase.from('redemptions').select('id', { count: 'exact' }),
      ]);

      // Calculate total XP distributed
      const { data: users } = await supabase.from('users').select('points');
      const totalXP = users?.reduce((sum, u) => sum + (u.points || 0), 0) || 0;

      setStats({
        totalUsers: usersCount.count || 0,
        activeMissions: missionsCount.count || 0,
        totalCheckins: checkinsCount.count || 0,
        totalXPDistributed: totalXP,
        activeTriads: triadsCount.count || 0,
        totalRedemptions: redemptionsCount.count || 0,
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchMissions() {
    const { data } = await supabase
      .from('missions')
      .select('id, title')
      .eq('is_active', true);
    setMissions(data || []);
  }

  async function generateQR() {
    if (!selectedMission) return;
    try {
      const { dataUrl } = await generateCheckinQRCode(selectedMission, QR_PRESETS.admin);
      setQrCode(dataUrl);
    } catch (error) {
      console.error('Error generating QR:', error);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <div className="container mx-auto px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold mb-2">Admin Dashboard</h1>
              <p className="text-muted-foreground">Manage DANZ Missions Platform</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link href="/">
                  <Settings className="w-4 h-4 mr-2" />
                  Settings
                </Link>
              </Button>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
            <StatCard
              icon={<Users className="w-5 h-5" />}
              label="Total Users"
              value={formatNumber(stats?.totalUsers || 0)}
              color="text-blue-500"
            />
            <StatCard
              icon={<Target className="w-5 h-5" />}
              label="Active Missions"
              value={stats?.activeMissions || 0}
              color="text-green-500"
            />
            <StatCard
              icon={<QrCode className="w-5 h-5" />}
              label="Total Check-ins"
              value={formatNumber(stats?.totalCheckins || 0)}
              color="text-purple-500"
            />
            <StatCard
              icon={<Zap className="w-5 h-5" />}
              label="XP Distributed"
              value={formatNumber(stats?.totalXPDistributed || 0)}
              color="text-yellow-500"
            />
            <StatCard
              icon={<Users className="w-5 h-5" />}
              label="Active Triads"
              value={stats?.activeTriads || 0}
              color="text-indigo-500"
            />
            <StatCard
              icon={<Gift className="w-5 h-5" />}
              label="Redemptions"
              value={formatNumber(stats?.totalRedemptions || 0)}
              color="text-pink-500"
            />
          </div>

          {/* Quick Actions */}
          <div className="grid md:grid-cols-2 gap-6 mb-8">
            {/* QR Generator */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <QrCode className="w-5 h-5" />
                  QR Code Generator
                </CardTitle>
                <CardDescription>Generate check-in QR codes for missions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <select
                    className="w-full p-2 rounded-md border bg-background"
                    value={selectedMission}
                    onChange={(e) => setSelectedMission(e.target.value)}
                  >
                    <option value="">Select a mission...</option>
                    {missions.map((m) => (
                      <option key={m.id} value={m.id}>{m.title}</option>
                    ))}
                  </select>
                  <Button onClick={generateQR} disabled={!selectedMission}>
                    Generate QR Code
                  </Button>
                  {qrCode && (
                    <div className="mt-4 p-4 bg-white rounded-lg inline-block">
                      <img src={qrCode} alt="Mission QR Code" className="w-48 h-48" />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Quick Links */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="w-5 h-5" />
                  Management
                </CardTitle>
                <CardDescription>Quick access to management tools</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <AdminLink
                    href="/admin/missions"
                    icon={<Target className="w-5 h-5" />}
                    label="Missions"
                  />
                  <AdminLink
                    href="/admin/rewards"
                    icon={<Gift className="w-5 h-5" />}
                    label="Rewards"
                  />
                  <AdminLink
                    href="/admin/users"
                    icon={<Users className="w-5 h-5" />}
                    label="Users"
                  />
                  <AdminLink
                    href="/admin/analytics"
                    icon={<BarChart3 className="w-5 h-5" />}
                    label="Analytics"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Activity */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5" />
                Recent Activity
              </CardTitle>
              <CardDescription>Latest platform activity</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <ActivityItem
                  type="checkin"
                  message="User completed 'Welcome Check-in' mission"
                  time="2 minutes ago"
                />
                <ActivityItem
                  type="triad"
                  message="New triad 'Alpha Squad' formed"
                  time="15 minutes ago"
                />
                <ActivityItem
                  type="reward"
                  message="User redeemed 'DANZ T-Shirt'"
                  time="1 hour ago"
                />
                <ActivityItem
                  type="user"
                  message="New user registered"
                  time="2 hours ago"
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color: string }) {
  return (
    <Card>
      <CardContent className="py-4">
        <div className="flex items-center gap-3">
          <div className={color}>{icon}</div>
          <div>
            <p className="text-xl font-bold">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function AdminLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href}>
      <Card className="hover:border-primary/50 transition-colors cursor-pointer">
        <CardContent className="py-4 flex items-center gap-3">
          <div className="text-primary">{icon}</div>
          <span className="font-medium">{label}</span>
        </CardContent>
      </Card>
    </Link>
  );
}

function ActivityItem({ type, message, time }: { type: string; message: string; time: string }) {
  const getIcon = () => {
    switch (type) {
      case 'checkin': return <QrCode className="w-4 h-4 text-green-500" />;
      case 'triad': return <Users className="w-4 h-4 text-purple-500" />;
      case 'reward': return <Gift className="w-4 h-4 text-yellow-500" />;
      case 'user': return <Users className="w-4 h-4 text-blue-500" />;
      default: return <Zap className="w-4 h-4" />;
    }
  };

  return (
    <div className="flex items-center gap-3 py-2 border-b last:border-0">
      {getIcon()}
      <div className="flex-1">
        <p className="text-sm">{message}</p>
        <p className="text-xs text-muted-foreground">{time}</p>
      </div>
    </div>
  );
}
