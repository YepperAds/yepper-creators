'use client';

import StatusScreen from '@/app/_components/shared/StatusScreen';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

function YoutubePaymentCallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<'verifying' | 'success' | 'failed'>('verifying');
  const [message, setMessage] = useState('Verifying your payment...');

  useEffect(() => {
    const verify = async () => {
      const transaction_id = searchParams.get('transaction_id');
      const tx_ref = searchParams.get('tx_ref');
      const flwStatus = searchParams.get('status');
      const isTikTok = searchParams.get('kind') === 'tiktok';
      const isYoutubePackage = searchParams.get('kind') === 'youtube-package';
      const isCreatorQuote = searchParams.get('kind') === 'creator-quote';
      const isDapy = searchParams.get('kind') === 'dapy';

      if (flwStatus === 'cancelled') {
        if ((isTikTok || isYoutubePackage || isCreatorQuote || isDapy) && tx_ref) {
          const token = getToken();
          const cancelUrl = isTikTok
            ? `${BACKEND_URL}/api/social/tiktok/sponsorships/cancel-payment`
            : isYoutubePackage
              ? `${BACKEND_URL}/api/social/youtube/channel-requests/cancel-payment`
              : isDapy
                ? `${BACKEND_URL}/api/social/dapy/cancel-payment`
                : `${BACKEND_URL}/api/social/custom-quotes/cancel-payment`;
          await fetch(cancelUrl, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ tx_ref }),
          }).catch(() => {});
        }
        setStatus('failed');
        setMessage(isCreatorQuote || isDapy
          ? 'Payment was cancelled. No charge was completed.'
          : isYoutubePackage
            ? 'Payment was cancelled. No charge was completed.'
            : 'Payment was cancelled. The slot has been released.');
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
        const verifyUrl = isTikTok
          ? `${BACKEND_URL}/api/social/tiktok/sponsorships/verify-payment`
          : isYoutubePackage
            ? `${BACKEND_URL}/api/social/youtube/channel-requests/verify-payment`
            : isCreatorQuote
              ? `${BACKEND_URL}/api/social/custom-quotes/verify-payment`
              : isDapy
                ? `${BACKEND_URL}/api/social/dapy/verify-payment`
                : `${BACKEND_URL}/api/social/youtube/ad-spaces/claim/verify`;
        const res = await fetch(verifyUrl, {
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
          setMessage(json.message || (isTikTok ? 'TikTok sponsorship booked successfully!' : isYoutubePackage ? 'YouTube package booked successfully!' : isCreatorQuote ? 'Custom quote payment verified!' : isDapy ? 'dapY paid. The creator has been notified.' : 'Payment successful: ad slot claimed!'));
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

export default function YoutubePaymentCallback() {
  return (
    <Suspense fallback={<StatusScreen kind="loading" eyebrow="Payment" title="Confirming your payment…" />}>
      <YoutubePaymentCallbackContent />
    </Suspense>
  );
}
