'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import StatusScreen from "@/app/_components/shared/StatusScreen";

function OAuthCallbackInner() {
  const router       = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const success = searchParams.get('success');
    const error   = searchParams.get('error');

    if (typeof window !== 'undefined' && window.opener && window.opener !== window) {
      try {
        window.opener.postMessage(
          { type: 'oauth_callback', success: !!success, provider: success ?? null, error: error ?? null },
          window.location.origin,
        );
      } catch {}
      window.close();
    } else {
      if (success) {
        router.replace('/connect-accounts');
      } else {
        router.replace(`/connect-accounts?error=${error ?? 'unknown'}`);
      }
    }
  }, [searchParams, router]);

  return null;
}

export default function OAuthCallbackPage() {
  return (
    <>
      <StatusScreen kind="loading" eyebrow="Connecting account" title="Finishing the connection…" body="This window closes on its own in a moment." />
      <Suspense>
        <OAuthCallbackInner />
      </Suspense>
    </>
  );
}
