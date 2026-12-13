'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import StatusScreen from '@/app/_components/shared/StatusScreen';

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const offline = typeof navigator !== 'undefined' && !navigator.onLine;

  return (
    <StatusScreen
      kind={offline ? 'offline' : 'error'}
      eyebrow={offline ? 'No connection' : 'Something went wrong'}
      title={offline ? 'You’re offline.' : 'That didn’t load right.'}
      body={offline
        ? 'Check your Wi-Fi or mobile data, then try again. Nothing you booked is lost.'
        : 'A hiccup on our side stopped this page. Try again, and if it keeps happening, head back home.'}
      note={error.digest ? `Reference: ${error.digest}` : undefined}
    >
      <button type="button" onClick={reset} className="mkt-btn mkt-btn-coral mkt-btn-md">
        Try again <ArrowClockwiseIcon weight="bold" />
      </button>
      <Link href="/" className="mkt-btn mkt-btn-line-dark mkt-btn-md">
        Back to Yepper
      </Link>
    </StatusScreen>
  );
}
