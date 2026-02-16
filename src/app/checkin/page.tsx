'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { QrCode, CheckCircle, XCircle, Loader2, ArrowLeft, Zap } from 'lucide-react';
import Link from 'next/link';

function CheckinContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading: authLoading, authenticated } = useAuth();
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [result, setResult] = useState<{ xpEarned?: number; message?: string; missionTitle?: string } | null>(null);

  const missionId = searchParams.get('mission_id');
  const nonce = searchParams.get('nonce');

  useEffect(() => {
    if (!authenticated && !authLoading) {
      router.push('/');
      return;
    }

    if (missionId && nonce && user && status === 'idle') {
      processCheckin();
    }
  }, [missionId, nonce, user, authenticated, authLoading, status]);

  async function processCheckin() {
    if (!missionId || !nonce || !user) return;

    setStatus('processing');

    try {
      const response = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          missionId,
          nonce,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setStatus('success');
        setResult({
          xpEarned: data.xpEarned,
          missionTitle: data.mission?.title,
        });
      } else {
        setStatus('error');
        setResult({ message: data.message || 'Check-in failed' });
      }
    } catch (error) {
      setStatus('error');
      setResult({ message: 'Network error. Please try again.' });
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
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
          className="max-w-md mx-auto"
        >
          {/* No QR Code Scanned */}
          {!missionId && status === 'idle' && (
            <Card>
              <CardHeader className="text-center">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                  <QrCode className="w-8 h-8 text-primary" />
                </div>
                <CardTitle>Check In</CardTitle>
                <CardDescription>
                  Scan a DANZ QR code to check in to a mission and earn XP
                </CardDescription>
              </CardHeader>
              <CardContent className="text-center">
                <p className="text-sm text-muted-foreground mb-4">
                  QR codes are available at DANZ events and partner locations
                </p>
                <Button variant="outline" asChild>
                  <Link href="/missions">View Available Missions</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Processing */}
          {status === 'processing' && (
            <Card>
              <CardContent className="py-12 text-center">
                <Loader2 className="w-12 h-12 animate-spin text-primary mx-auto mb-4" />
                <p className="text-lg font-medium">Processing check-in...</p>
                <p className="text-sm text-muted-foreground">Please wait</p>
              </CardContent>
            </Card>
          )}

          {/* Success */}
          {status === 'success' && result && (
            <Card className="border-green-500/50">
              <CardContent className="py-12 text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', duration: 0.5 }}
                >
                  <div className="w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-green-500" />
                  </div>
                </motion.div>
                <h2 className="text-2xl font-bold mb-2">Check-in Successful!</h2>
                {result.missionTitle && (
                  <p className="text-muted-foreground mb-4">{result.missionTitle}</p>
                )}
                <Badge variant="xp" className="text-lg px-4 py-2">
                  <Zap className="w-4 h-4 mr-2" />
                  +{result.xpEarned} XP
                </Badge>
                <div className="mt-6">
                  <Button asChild>
                    <Link href="/">Back to Dashboard</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Error */}
          {status === 'error' && result && (
            <Card className="border-destructive/50">
              <CardContent className="py-12 text-center">
                <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
                  <XCircle className="w-8 h-8 text-destructive" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Check-in Failed</h2>
                <p className="text-muted-foreground mb-6">{result.message}</p>
                <div className="flex gap-4 justify-center">
                  <Button variant="outline" onClick={() => setStatus('idle')}>
                    Try Again
                  </Button>
                  <Button asChild>
                    <Link href="/">Go Home</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export default function CheckinPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    }>
      <CheckinContent />
    </Suspense>
  );
}
