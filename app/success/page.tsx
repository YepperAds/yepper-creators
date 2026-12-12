'use client';

import StatusScreen from '@/app/_components/shared/StatusScreen';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

function SuccessContent() {
  const search = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = search.get('token');
    if (!token) {
      router.replace('/login');
      return;
    }

    async function exchange() {
      try {
        const res = await fetch('/api/auth/exchange-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          router.replace('/login');
          return;
        }

        router.replace('/');
      } catch {
        router.replace('/login');
      } finally {
        setLoading(false);
      }
    }

    exchange();
  }, [search, router]);

  if (loading) return <StatusScreen kind="loading" eyebrow="Sign in" title="Signing you in…" />;
  if (error) return <StatusScreen kind="error" eyebrow="Sign in" title="We couldn’t sign you in." body={error} />;
  return null;
}

export default function SuccessPage() {
  return (
    <Suspense fallback={<StatusScreen kind="loading" eyebrow="Sign in" title="Signing you in…" />}>
      <SuccessContent />
    </Suspense>
  );
}
