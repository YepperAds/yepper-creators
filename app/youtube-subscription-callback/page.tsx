'use client';

import StatusScreen from '@/app/_components/shared/StatusScreen';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

function SubscriptionCallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [state, setState] = useState<'verifying' | 'success' | 'failed'>('verifying');
  const [message, setMessage] = useState('Verifying your subscription payment…');

  useEffect(() => {
    const txRef = searchParams.get('tx_ref');
    const transactionId = searchParams.get('transaction_id');
    if (searchParams.get('status') === 'cancelled') {
      setState('failed');
      setMessage('Checkout was cancelled. Video processing remains on the free manual workflow.');
      return;
    }
    if (!txRef) {
      setState('failed');
      setMessage('No payment reference was returned. Please check your subscription status.');
      return;
    }

    const token = getToken();
    fetch(`${BACKEND_URL}/api/social/youtube/subscription/verify`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ tx_ref: txRef, transaction_id: transactionId }),
    })
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json.success || !json.active) throw new Error(json.message || 'Payment verification failed');
        setState('success');
        setMessage('Subscription active. Automatic YouTube ad processing is now available.');
      })
      .catch((err: Error) => {
        setState('failed');
        setMessage(err.message || 'Could not verify your payment.');
      });
  }, [searchParams]);

  return (
    <StatusScreen
      kind={state === 'verifying' ? 'loading' : state === 'success' ? 'success' : 'error'}
      eyebrow="YouTube subscription"
      title={state === 'verifying' ? 'Checking your subscription…' : state === 'success' ? 'Subscription active.' : 'Subscription not active.'}
      body={message}
    >
      {state !== 'verifying' && (
        <button type="button" onClick={() => router.push('/')} className="mkt-btn mkt-btn-coral mkt-btn-md">
          Back to dashboard
        </button>
      )}
    </StatusScreen>
  );
}

export default function YoutubeSubscriptionCallback() {
  return (
    <Suspense fallback={<StatusScreen kind="loading" eyebrow="YouTube subscription" title="Checking your subscription…" />}>
      <SubscriptionCallbackContent />
    </Suspense>
  );
}