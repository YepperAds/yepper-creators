'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Google } from '@/app/_components/shared/flaticon-icons';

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
        className="w-full flex items-center justify-center gap-3 rounded-xl border border-border
          bg-surface-2 hover:bg-surface-3 text-white text-sm font-medium
          py-3 px-4 transition-colors disabled:opacity-60"
      >
        {googleLoading
          ? <span className="w-4 h-4 border-2 border-border border-t-coral rounded-full animate-spin" />
          : <Google className="h-4 w-4 shrink-0" />}
        Continue with Google
      </button>

      {/* DEV-ONLY: local testing bypass, delete this block + app/api/auth/dev-login before shipping */}
      {process.env.NODE_ENV !== 'production' && (
        <a
          href="/api/auth/dev-login"
          style={{ fontFamily: 'var(--font-poppins)' }}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-amber-500/40
            bg-amber-500/10 hover:bg-amber-500/15 text-amber-400 text-xs font-medium
            py-3 px-4 transition-colors"
        >
          Continue as Local Dev (testing only)
        </a>
      )}

      <p className="text-center text-xs text-muted">
        By continuing you agree to Yepper&apos;s{' '}
        <Link href="/terms" className="text-subtle hover:text-white underline underline-offset-2">Terms</Link>
        {' '}and{' '}
        <Link href="/privacy" className="text-subtle hover:text-white underline underline-offset-2">Privacy Policy</Link>
      </p>
    </div>
  );
}
