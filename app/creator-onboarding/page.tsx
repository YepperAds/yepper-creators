'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import CreatorPackagePricing from '@/app/_components/dashboard/CreatorPackagePricing';
import { CheckCircleIcon, XMarkIcon } from '@/app/_components/shared/flaticon-icons';
import { AUTH_ENDPOINTS, api } from '@/app/_lib/api';
import type { AuthResponse } from '@/app/_types/auth';

type Provider = 'youtube' | 'tiktok' | 'instagram';

function CreatorOnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const invite = searchParams.get('invite') || '';
  const [loading, setLoading] = useState(true);
  const [inviteReady, setInviteReady] = useState(false);
  const [error, setError] = useState('');
  const [userId, setUserId] = useState('');
  const [connected, setConnected] = useState<string[]>([]);
  const [instagramHandle, setInstagramHandle] = useState('');
  const [instagramFollowers, setInstagramFollowers] = useState('');
  const [connecting, setConnecting] = useState<Provider | null>(null);

  useEffect(() => {
    let active = true;
    async function initialize() {
      if (!invite) {
        setError('This onboarding link is incomplete.');
        setLoading(false);
        return;
      }
      const session = await api.get<AuthResponse>(AUTH_ENDPOINTS.checkSession);
      if (!session.ok || !session.data.success || !session.data.data?.user) {
        const target = `/creator-onboarding?invite=${encodeURIComponent(invite)}`;
        router.replace(`/login?from=${encodeURIComponent(target)}`);
        return;
      }
      const id = String(session.data.data.user.id || session.data.data.user.user_uuid || '');
      if (!id) {
        setError('Your account could not be identified.');
        setLoading(false);
        return;
      }
      setUserId(id);
      const claimed = await fetch('/api/proxy/api/social/creator-invites/claim', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invite }),
      }).then(async (response) => ({ response, json: await response.json().catch(() => ({})) }));
      if (!active) return;
      if (!claimed.response.ok || !claimed.json?.success) {
        setError(claimed.json?.message || 'This invite link is not available.');
        setLoading(false);
        return;
      }
      setInviteReady(true);
      const stats = await fetch(`/api/proxy/api/social/stats?user_uuid=${encodeURIComponent(id)}`, {
        credentials: 'include',
        cache: 'no-store',
      }).then((response) => response.json()).catch(() => ({ success: false }));
      if (active && stats?.success) {
        setConnected((stats.data || []).map((item: { provider: string }) => item.provider));
      }
      setLoading(false);
    }
    void initialize();
    return () => { active = false; };
  }, [invite, router]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'oauth_callback') return;
      if (event.data?.success) {
        setConnected((current) => current.includes(event.data.provider) ? current : [...current, event.data.provider]);
      } else {
        setError(event.data?.error ? `Could not connect this account: ${event.data.error}` : 'Could not connect this account.');
      }
      setConnecting(null);
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const connect = (provider: Exclude<Provider, 'instagram'>) => {
    setError('');
    setConnecting(provider);
    const popup = window.open(
      `/api/proxy/api/connect/${provider}?user_uuid=${encodeURIComponent(userId)}`,
      `${provider}-connect`,
      'width=720,height=760',
    );
    if (!popup) {
      setError('Allow pop-ups to connect your social account.');
      setConnecting(null);
    }
  };

  const saveInstagram = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const handle = instagramHandle.trim().replace(/^@+/, '');
    if (!handle) {
      setError('Enter your Instagram username.');
      return;
    }
    setConnecting('instagram');
    setError('');
    const response = await fetch('/api/proxy/api/social/manual-connect/instagram', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: handle, followers: Number(instagramFollowers || 0) }),
    });
    const json = await response.json().catch(() => ({}));
    setConnecting(null);
    if (!response.ok || !json?.success) {
      setError(json?.message || 'Could not save your Instagram profile.');
      return;
    }
    setConnected((current) => current.includes('instagram') ? current : [...current, 'instagram']);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-inverse">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-border border-t-coral" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-inverse px-4 py-8 text-main sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-4 rounded-3xl bg-glass p-4 ring-1 ring-hairline sm:p-6">
          <div className="flex items-center gap-3">
            <Image src="/logos/yepper-logo.png" alt="" width={40} height={40} className="h-10 w-10 object-contain" priority />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-coral-text">Profile invite accepted</p>
              <h1 className="font-(--font-display) text-xl font-bold sm:text-2xl">Finish your creator setup</h1>
            </div>
          </div>
          <button type="button" onClick={() => router.push('/')} className="min-h-11 rounded-full bg-glass-strong px-5 text-sm font-bold text-main hover:bg-glass">Go to dashboard</button>
        </header>

        {error && (
          <div role="alert" className="mt-5 flex items-start gap-3 rounded-2xl border border-error/30 bg-error/10 p-4 text-sm text-error">
            <XMarkIcon className="h-5 w-5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <section className="mt-6 rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-7">
          <h2 className="font-(--font-display) text-xl font-bold sm:text-2xl">Connect your accounts</h2>
          <p className="mt-1 text-sm text-subtle">Connect any or all of them. You can still receive paid bookings without connecting an account.</p>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <ConnectCard label="YouTube" connected={connected.includes('youtube')} busy={connecting === 'youtube'} onConnect={() => connect('youtube')} />
            <ConnectCard label="TikTok" connected={connected.includes('tiktok')} busy={connecting === 'tiktok'} onConnect={() => connect('tiktok')} />
            <form onSubmit={saveInstagram} className="rounded-2xl bg-glass-strong p-4 ring-1 ring-hairline">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-main">Instagram <span className="text-xs font-medium text-subtle">(optional)</span></h3>
                {connected.includes('instagram') && <CheckCircleIcon className="h-5 w-5 text-success" />}
              </div>
              <input value={instagramHandle} onChange={(event) => setInstagramHandle(event.target.value)} placeholder="@username" aria-label="Instagram username" className="mt-3 h-11 w-full rounded-xl bg-panel-solid px-3 text-sm text-main ring-1 ring-hairline outline-none focus:ring-2 focus:ring-coral" />
              <input value={instagramFollowers} onChange={(event) => setInstagramFollowers(event.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="Followers" aria-label="Instagram followers" className="mt-2 h-11 w-full rounded-xl bg-panel-solid px-3 text-sm text-main ring-1 ring-hairline outline-none focus:ring-2 focus:ring-coral" />
              <button type="submit" disabled={connecting === 'instagram'} className="mt-3 h-10 w-full rounded-full bg-coral text-sm font-bold text-on-inverse disabled:opacity-50">
                {connected.includes('instagram') ? 'Update Instagram' : 'Add Instagram'}
              </button>
            </form>
          </div>
        </section>

        {inviteReady && (
          <div className="mt-6">
            <CreatorPackagePricing compact />
          </div>
        )}
      </div>
    </main>
  );
}

function ConnectCard({ label, connected, busy, onConnect }: { label: string; connected: boolean; busy: boolean; onConnect: () => void }) {
  return (
    <div className="flex min-h-40 flex-col justify-between rounded-2xl bg-glass-strong p-4 ring-1 ring-hairline">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-main">{label}</h3>
          {connected && <CheckCircleIcon className="h-5 w-5 text-success" />}
        </div>
        <p className="mt-2 text-sm text-subtle">{connected ? 'Connected and ready to show on your profile.' : `Connect ${label} to add live audience details.`}</p>
      </div>
      <button type="button" onClick={onConnect} disabled={busy} className="mt-4 h-10 rounded-full bg-coral text-sm font-bold text-on-inverse disabled:opacity-50">
        {busy ? 'Connecting…' : connected ? `Reconnect ${label}` : `Connect ${label}`}
      </button>
    </div>
  );
}

export default function CreatorOnboardingPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-inverse" />}>
      <CreatorOnboardingContent />
    </Suspense>
  );
}
