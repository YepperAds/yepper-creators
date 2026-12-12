'use client';

import StatusScreen from '@/app/_components/shared/StatusScreen';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

function HotDealPaymentCallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<'verifying' | 'success' | 'failed'>('verifying');
  const [message, setMessage] = useState('Verifying your payment...');

  useEffect(() => {
    const verify = async () => {
      const transaction_id = searchParams.get('transaction_id');
      const tx_ref = searchParams.get('tx_ref');
      const flwStatus = searchParams.get('status');

      if (flwStatus === 'cancelled') {
        setStatus('failed');
        setMessage('Payment was cancelled.');
        return;
      }

      const identifier = transaction_id || tx_ref;
      if (!identifier) {
        setStatus('failed');
        setMessage('No payment reference found. Please contact support.');
        return;
      }

      try {
        const token = getToken();
        const res = await fetch(`${BACKEND_URL}/api/hot-deals/verify-callback`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ transaction_id, tx_ref }),
        });
        const json = await res.json().catch(() => ({}));

        if (json.success) {
          setStatus('success');
          setMessage(json.message || 'Payment successful. Hot Deal claimed!');
          setTimeout(() => router.push('/'), 3000);
        } else {
          setStatus('failed');
          setMessage(json.message || 'Payment verification failed.');
        }
      } catch {
        setStatus('failed');
        setMessage('Network error while verifying payment. Please check your dashboard.');
      }
    };

    const timer = setTimeout(verify, 500);
    return () => clearTimeout(timer);
  }, [searchParams, router]);

  return (
    <StatusScreen
      kind={status === 'verifying' ? 'loading' : status === 'success' ? 'success' : 'error'}
      eyebrow={status === 'verifying' ? 'Payment' : status === 'success' ? 'Payment received' : 'Payment not confirmed'}
      title={status === 'verifying' ? 'Confirming your payment…' : status === 'success' ? 'You’re booked.' : 'That payment didn’t go through.'}
      body={message}
      note={status === 'success' ? 'Taking you to your dashboard…' : undefined}
    >
      {status !== 'verifying' && (
        <button type="button" onClick={() => router.push('/')} className="mkt-btn mkt-btn-coral mkt-btn-md">
          Back to dashboard
        </button>
      )}
    </StatusScreen>
  );
}

export default function HotDealPaymentCallback() {
  return (
    <Suspense fallback={<StatusScreen kind="loading" eyebrow="Payment" title="Confirming your payment…" />}>
      <HotDealPaymentCallbackContent />
    </Suspense>
  );
}
