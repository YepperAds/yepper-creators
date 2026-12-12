'use client';

import StatusScreen from '@/app/_components/shared/StatusScreen';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { api, AUTH_ENDPOINTS } from '@/app/_lib/api';
import type { AuthResponse } from '@/app/_types/auth';

// ─────────────────────────────────────────────────────────────
// Google OAuth callback page
// ─────────────────────────────────────────────────────────────
// The backend redirects here after Google auth:
//   /auth/callback?token=ONE_TIME_TOKEN
//
// We exchange the token for a session cookie via fetch
// (this avoids third-party cookie blocking issues).
// ─────────────────────────────────────────────────────────────

function CallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState('');

  useEffect(() => {
    const token = searchParams.get('token');
    const errorParam = searchParams.get('error');

    if (errorParam) {
      setTimeout(() => setError('Google authentication failed. Please try again.'), 0);
      setTimeout(() => router.replace('/login'), 3000);
      return;
    }

    if (!token) {
      setTimeout(() => setError('Invalid callback: no token provided.'), 0);
      setTimeout(() => router.replace('/login'), 3000);
      return;
    }

    async function exchangeToken() {
      const result = await api.post<AuthResponse>(AUTH_ENDPOINTS.exchangeToken, {
        token,
      });

      if (!result.ok) {
        setError(result.error.message ?? 'Authentication failed. Please try again.');
        setTimeout(() => router.replace('/login'), 3000);
        return;
      }

      // Session cookie is now set via fetch; browser won't block it
      router.replace('/');
    }

    exchangeToken();
  }, [searchParams, router]);

  return error ? (
    <StatusScreen kind="error" eyebrow="Sign in" title="We couldn’t sign you in." body={error} note="Taking you back to sign in…" />
  ) : (
    <StatusScreen kind="loading" eyebrow="Sign in" title="Signing you in…" body="Setting up your Yepper session." />
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<StatusScreen kind="loading" eyebrow="Sign in" title="Signing you in…" />}>
      <CallbackContent />
    </Suspense>
  );
}
