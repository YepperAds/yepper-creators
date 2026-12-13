'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon, Google } from '@/app/_components/shared/flaticon-icons';

export default function LoginForm() {
  const [googleLoading, setGoogleLoading] = useState(false);

  function handleGoogleLogin() {
    setGoogleLoading(true);
    const from = new URLSearchParams(window.location.search).get('from');
    window.location.href = from
      ? `/api/auth/google?from=${encodeURIComponent(from)}`
      : '/api/auth/google';
  }

  return (
    <div className="flex flex-col gap-5" style={{ fontFamily: 'var(--font-poppins)' }}>
      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={googleLoading}
        style={{ fontFamily: 'var(--font-poppins)' }}
        className="mkt-btn mkt-btn-paper w-full disabled:opacity-60"
      >
        <span className="flex h-5 w-5 items-center justify-center">
          {googleLoading
            ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0B0B0C33] border-t-[#E8472B]" />
            : <Google className="h-[18px] w-[18px] shrink-0" />}
        </span>
        <span className="flex-1 text-left">Continue with Google</span>
        <ArrowRightIcon className="h-4 w-4" />
      </button>

      {/* DEV-ONLY: local testing bypass, delete this block + app/api/auth/dev-login before shipping */}
      {process.env.NODE_ENV !== 'production' && (
        <a
          href="/api/auth/dev-login"
          style={{ fontFamily: 'var(--font-poppins)' }}
          className="mkt-btn mkt-btn-line-dark w-full !h-11 !text-[13px] !font-medium"
        >
          Continue as Local Dev (testing only)
        </a>
      )}

      <p className="text-center text-xs text-muted">
        By continuing you agree to Yepper&apos;s{' '}
        <Link href="/terms" className="text-subtle hover:text-main underline underline-offset-2">Terms</Link>
        {' '}and{' '}
        <Link href="/privacy" className="text-subtle hover:text-main underline underline-offset-2">Privacy Policy</Link>
      </p>
    </div>
  );
}
