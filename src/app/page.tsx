'use client';

import { motion } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Wallet,
  Target,
  Users,
  Gift,
  Zap,
  ChevronRight,
  Sparkles,
  Shield,
  Bot
} from 'lucide-react';
import Link from 'next/link';
import { formatNumber, getLevelProgress, getPointsToNextLevel } from '@/lib/utils';
import type { User } from '@/types';

export default function HomePage() {
  const { user, loading, authenticated, login, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!authenticated) {
    return <LandingPage onLogin={login} />;
  }

  return <Dashboard user={user} onLogout={logout} />;
}

function LandingPage({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      {/* Hero Section */}
      <div className="container mx-auto px-4 py-16">
        <motion.div
          className="text-center max-w-4xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <Badge variant="xp" className="mb-4">
            <Sparkles className="w-3 h-3 mr-1" />
            Powered by FlowB AI
          </Badge>

          <h1 className="text-5xl md:text-7xl font-bold mb-6">
            <span className="gradient-text">DANZ</span> Missions
          </h1>

          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            Complete missions, form triads, and earn rewards. Your activity is tracked securely with ZK privacy.
          </p>

          <div className="flex gap-4 justify-center">
            <Button size="lg" variant="gradient" onClick={onLogin}>
              Get Started
              <ChevronRight className="ml-2 w-4 h-4" />
            </Button>
            <Button size="lg" variant="outline">
              Learn More
            </Button>
          </div>
        </motion.div>

        {/* Features Grid */}
        <motion.div
          className="grid md:grid-cols-3 gap-6 mt-24"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3, duration: 0.6 }}
        >
          <FeatureCard
            icon={<Target className="w-8 h-8" />}
            title="Missions"
            description="Complete check-ins, social tasks, and wallet activities to earn XP"
          />
          <FeatureCard
            icon={<Users className="w-8 h-8" />}
            title="Triads"
            description="Form groups of 3 and earn bonus XP for collective achievements"
          />
          <FeatureCard
            icon={<Gift className="w-8 h-8" />}
            title="Rewards"
            description="Redeem your XP for exclusive digital and physical rewards"
          />
        </motion.div>

        {/* Tech Stack */}
        <motion.div
          className="mt-24 text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.6 }}
        >
          <h2 className="text-2xl font-semibold mb-8">Multi-Chain Support</h2>
          <div className="flex justify-center gap-8 flex-wrap">
            <ChainBadge chain="Base (EVM)" icon="B" />
            <ChainBadge chain="Solana" icon="S" />
            <ChainBadge chain="TON" icon="T" />
          </div>
        </motion.div>

        {/* Security */}
        <motion.div
          className="mt-24 max-w-2xl mx-auto text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9, duration: 0.6 }}
        >
          <div className="inline-flex items-center gap-2 text-sm text-muted-foreground mb-4">
            <Shield className="w-4 h-4" />
            Privacy-First Architecture
          </div>
          <p className="text-muted-foreground">
            Your data is encrypted and ZK-ready. We use attestations to verify your achievements without exposing personal information.
          </p>
        </motion.div>
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <Card className="bg-card/50 border-border/50 hover:border-primary/50 transition-colors">
      <CardHeader>
        <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-primary mb-4">
          {icon}
        </div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  );
}

function ChainBadge({ chain, icon }: { chain: string; icon: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-card border">
      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center font-bold text-primary">
        {icon}
      </div>
      <span className="font-medium">{chain}</span>
    </div>
  );
}

function Dashboard({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  const levelProgress = user ? getLevelProgress(user.points) : 0;
  const pointsToNext = user ? getPointsToNextLevel(user.points) : 1000;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      {/* Header */}
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="text-2xl font-bold gradient-text">
            DANZ
          </Link>

          <nav className="hidden md:flex items-center gap-6">
            <NavLink href="/missions">Missions</NavLink>
            <NavLink href="/triads">Triads</NavLink>
            <NavLink href="/rewards">Rewards</NavLink>
          </nav>

          <div className="flex items-center gap-4">
            <Badge variant="xp" className="hidden sm:flex">
              <Zap className="w-3 h-3 mr-1" />
              {formatNumber(user?.points || 0)} XP
            </Badge>
            <Button variant="ghost" size="sm" onClick={onLogout}>
              Logout
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {/* Welcome Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold mb-2">
            Welcome back, {user?.username || 'Explorer'}!
          </h1>
          <p className="text-muted-foreground">
            Continue your journey and earn more XP
          </p>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid md:grid-cols-4 gap-4 mb-8">
          <StatCard
            icon={<Zap className="w-5 h-5" />}
            label="Total XP"
            value={formatNumber(user?.points || 0)}
            color="text-yellow-500"
          />
          <StatCard
            icon={<Target className="w-5 h-5" />}
            label="Level"
            value={user?.level || 1}
            color="text-blue-500"
          />
          <StatCard
            icon={<Users className="w-5 h-5" />}
            label="Missions"
            value="12"
            color="text-green-500"
          />
          <StatCard
            icon={<Gift className="w-5 h-5" />}
            label="Rewards"
            value="3"
            color="text-purple-500"
          />
        </div>

        {/* Level Progress */}
        <Card className="mb-8">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Level Progress</CardTitle>
              <Badge variant="secondary">Level {user?.level || 1}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <Progress value={levelProgress} className="h-3 mb-2" />
            <p className="text-sm text-muted-foreground">
              {pointsToNext} XP to next level
            </p>
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <div className="grid md:grid-cols-3 gap-4 mb-8">
          <QuickActionCard
            href="/checkin"
            icon={<Target className="w-6 h-6" />}
            title="Check In"
            description="Scan a QR code to complete a mission"
          />
          <QuickActionCard
            href="/triads"
            icon={<Users className="w-6 h-6" />}
            title="Find a Triad"
            description="Team up with others for bonus XP"
          />
          <QuickActionCard
            href="/rewards"
            icon={<Gift className="w-6 h-6" />}
            title="Redeem Rewards"
            description="Exchange your XP for prizes"
          />
        </div>

        {/* FlowB Assistant */}
        <Card className="border-primary/50 bg-primary/5">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center">
                <Bot className="w-5 h-5 text-primary-foreground" />
              </div>
              <div>
                <CardTitle className="text-lg">FlowB Assistant</CardTitle>
                <CardDescription>Your AI guide to DANZ</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              &ldquo;Hey there! You&apos;re doing great. Consider joining a triad to earn 10% bonus XP on all your missions!&rdquo;
            </p>
            <Button variant="outline" size="sm">
              View Suggestions
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-foreground transition-colors"
    >
      {children}
    </Link>
  );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-3">
          <div className={`${color}`}>{icon}</div>
          <div>
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-sm text-muted-foreground">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function QuickActionCard({ href, icon, title, description }: { href: string; icon: React.ReactNode; title: string; description: string }) {
  return (
    <Link href={href}>
      <Card className="h-full hover:border-primary/50 transition-colors cursor-pointer">
        <CardContent className="pt-6">
          <div className="text-primary mb-3">{icon}</div>
          <h3 className="font-semibold mb-1">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </CardContent>
      </Card>
    </Link>
  );
}
