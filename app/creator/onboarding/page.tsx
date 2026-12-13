'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, AUTH_ENDPOINTS } from '@/app/_lib/api';
import type { AuthResponse } from '@/app/_types/auth';
import ConnectAccountsPage from '@/app/(advertiser)/connect-accounts/page';
import CreatorPricing from '@/app/_components/dashboard/CreatorPricing';

interface InviteResponse {
  success: boolean;
  data?: { creatorName: string; alreadyClaimed: boolean };
  message?: string;
}

function InviteOnboarding() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('invite') || '';
  const [loading, setLoading] = useState(true);
  const [creatorName, setCreatorName] = useState('your creator profile');
  const [error, setError] = useState('');
  const accountsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    async function activate() {
      if (!token) {
        setError('This page can only be opened from a creator invite link.');
        setLoading(false);
        return;
      }

      const session = await api.get<AuthResponse>(AUTH_ENDPOINTS.checkSession);
      if (!active) return;
      if (!session.ok || !session.data.success || !session.data.data?.user) {
        const from = `${window.location.pathname}${window.location.search}`;
        router.replace(`/login?from=${encodeURIComponent(from)}`);
        return;
      }

      const encodedToken = encodeURIComponent(token);
      const invitation = await api.get<InviteResponse>(`/api/proxy/api/creators/public/invites/${encodedToken}`);
      if (!invitation.ok || !invitation.data.success || !invitation.data.data) {
        if (active) {
          setError(invitation.ok
            ? invitation.data.message || 'This creator invite link is invalid.'
            : invitation.error.message || 'This creator invite link is no longer available.');
          setLoading(false);
        }
        return;
      }

      const claim = await api.post<{ success: boolean; message?: string }>(
        `/api/proxy/api/creators/public/invites/${encodedToken}/claim`,
        {},
      );
      if (!active) return;
      if (!claim.ok || !claim.data.success) {
        setError(claim.ok ? claim.data.message || 'Could not activate this creator profile.' : claim.error.message || 'Could not activate this creator profile.');
        setLoading(false);
        return;
      }

      setCreatorName(invitation.data.data.creatorName);
      setLoading(false);
    }

    void activate().catch((activationError) => {
      console.error('[creator-onboarding] Could not activate invite:', activationError);
      if (active) {
        setError('Could not activate this creator profile. Please try again.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [router, token]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-frame px-5">
        <p className="text-sm text-subtle">Checking your creator invite…</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-frame px-5 py-12">
        <section className="w-full max-w-lg rounded-3xl bg-glass p-7 ring-1 ring-hairline sm:p-9">
          <h1 className="font-(--font-display) text-2xl font-bold">Creator invite unavailable</h1>
          <p role="alert" className="mt-3 text-sm leading-6 text-subtle">{error}</p>
          <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-coral px-5 text-sm font-bold text-on-inverse">
            Go to Yepper
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-frame px-4 py-8 text-main sm:px-7 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 rounded-3xl bg-glass p-6 ring-1 ring-hairline sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-coral-text">Creator onboarding</p>
          <h1 className="mt-2 font-(--font-display) text-3xl font-bold tracking-tight sm:text-4xl">Your Yepper profile is ready</h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-6 text-subtle">
            You’re signed in and your account is linked to {creatorName}. Connect any social accounts you want to use, then review and save your packages and prices.
          </p>
        </header>

        <section ref={accountsRef} id="connect-accounts" className="mb-6 rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-7">
          <div className="mb-4">
            <h2 className="font-(--font-display) text-xl font-bold">Connect your accounts</h2>
            <p className="mt-1 text-sm text-subtle">You can continue without connecting an account; your public profile is already set up.</p>
          </div>
          <ConnectAccountsPage />
        </section>

        <CreatorPricing onConnect={() => accountsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-subtle">You can keep editing these prices from the Socials panel in your dashboard.</p>
          <Link href="/" className="inline-flex min-h-11 items-center rounded-full bg-coral px-5 text-sm font-bold text-on-inverse">
            Go to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function CreatorInviteOnboardingPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-frame text-sm text-subtle">Loading creator invite…</main>}>
      <InviteOnboarding />
    </Suspense>
  );
}
