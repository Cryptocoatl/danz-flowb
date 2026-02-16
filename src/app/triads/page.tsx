'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Users,
  Zap,
  ArrowLeft,
  Plus,
  UserPlus,
  Crown,
  Loader2,
  Search
} from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import type { Triad } from '@/types';
import { formatNumber } from '@/lib/utils';

export default function TriadsPage() {
  const { user, loading: authLoading, authenticated } = useAuth();
  const [triads, setTriads] = useState<Triad[]>([]);
  const [myTriad, setMyTriad] = useState<Triad | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newTriadName, setNewTriadName] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    if (authenticated && user) {
      fetchData();
    }
  }, [authenticated, user]);

  async function fetchData() {
    setLoading(true);
    try {
      // Get open triads
      const { data: openTriads } = await supabase
        .from('triads')
        .select('*')
        .eq('status', 'forming')
        .order('created_at', { ascending: false });

      setTriads(openTriads || []);

      // Check if user is in a triad
      if (user) {
        const { data: membership } = await supabase
          .from('triad_members')
          .select('*, triads(*)')
          .eq('user_id', user.id)
          .single();

        if (membership?.triads) {
          setMyTriad(membership.triads as unknown as Triad);
        }
      }
    } catch (error) {
      console.error('Error fetching triads:', error);
    } finally {
      setLoading(false);
    }
  }

  async function createTriad() {
    if (!newTriadName.trim() || !user) return;

    setCreating(true);
    try {
      const response = await fetch('/api/triads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newTriadName,
          creatorId: user.id,
        }),
      });

      const data = await response.json();
      if (data.success) {
        setMyTriad(data.triad);
        setShowCreateForm(false);
        setNewTriadName('');
      }
    } catch (error) {
      console.error('Error creating triad:', error);
    } finally {
      setCreating(false);
    }
  }

  async function joinTriad(triadId: string) {
    if (!user) return;

    try {
      const response = await fetch('/api/triads/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          triadId,
          userId: user.id,
        }),
      });

      const data = await response.json();
      if (data.success) {
        await fetchData();
      }
    } catch (error) {
      console.error('Error joining triad:', error);
    }
  }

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
            <p className="mb-4">Please log in to view triads</p>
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
              <h1 className="text-3xl font-bold mb-2">Triads</h1>
              <p className="text-muted-foreground">Team up with others for bonus XP</p>
            </div>
          </div>

          {/* Info Card */}
          <Card className="mb-8 bg-primary/5 border-primary/50">
            <CardContent className="py-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">What are Triads?</h3>
                  <p className="text-sm text-muted-foreground">
                    Triads are groups of 3 users who earn 10% bonus XP on all completed missions.
                    Form a triad or join an existing one to maximize your rewards!
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* My Triad */}
          {myTriad ? (
            <Card className="mb-8 border-green-500/50">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                      <Users className="w-5 h-5 text-green-500" />
                    </div>
                    <div>
                      <CardTitle>{myTriad.name}</CardTitle>
                      <CardDescription>Your Triad</CardDescription>
                    </div>
                  </div>
                  <Badge variant={myTriad.status === 'active' ? 'success' : 'secondary'}>
                    {myTriad.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-yellow-500" />
                    <span className="font-medium">{formatNumber(myTriad.total_xp)} Total XP</span>
                  </div>
                  <Button variant="outline" size="sm">
                    View Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            /* Create Triad */
            <Card className="mb-8">
              <CardHeader>
                <CardTitle>Create or Join a Triad</CardTitle>
                <CardDescription>Start earning bonus XP today</CardDescription>
              </CardHeader>
              <CardContent>
                {showCreateForm ? (
                  <div className="space-y-4">
                    <Input
                      placeholder="Triad name..."
                      value={newTriadName}
                      onChange={(e) => setNewTriadName(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button onClick={createTriad} disabled={creating || !newTriadName.trim()}>
                        {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                        Create Triad
                      </Button>
                      <Button variant="outline" onClick={() => setShowCreateForm(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button onClick={() => setShowCreateForm(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create New Triad
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {/* Open Triads */}
          <div className="mb-4">
            <h2 className="text-xl font-semibold">Open Triads</h2>
            <p className="text-sm text-muted-foreground">Join an existing triad looking for members</p>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : triads.length > 0 ? (
            <div className="grid md:grid-cols-2 gap-4">
              {triads.map((triad) => (
                <Card key={triad.id} className="hover:border-primary/50 transition-colors">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{triad.name}</CardTitle>
                      <Badge variant="secondary">Looking for members</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <div className="flex -space-x-2">
                        {[1, 2].map((i) => (
                          <Avatar key={i} className="w-8 h-8 border-2 border-background">
                            <AvatarFallback>U{i}</AvatarFallback>
                          </Avatar>
                        ))}
                        <div className="w-8 h-8 rounded-full border-2 border-dashed border-muted-foreground flex items-center justify-center">
                          <Plus className="w-4 h-4 text-muted-foreground" />
                        </div>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => joinTriad(triad.id)}
                        disabled={!!myTriad}
                      >
                        <UserPlus className="w-4 h-4 mr-2" />
                        Join
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="py-12 text-center">
                <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">No open triads available</p>
                <Button onClick={() => setShowCreateForm(true)}>
                  Create the First Triad
                </Button>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </div>
    </div>
  );
}
