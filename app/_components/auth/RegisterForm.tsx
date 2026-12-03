'use client';

// ─────────────────────────────────────────────────────────────────────────────
// RegisterForm: converted from clientZip/src/pages/Register.js
// ─────────────────────────────────────────────────────────────────────────────
// CHANGES FROM ORIGINAL:
//   [1] react-router-dom → Next.js useRouter + Link
//   [2] useAuth/signup context → direct fetch to /api/auth/register (proxy)
//   [3] After success, shows a "check your email" screen (same UX as original)
//   [4] Google OAuth via /api/auth/google (Next.js route → adsense backend)
// ─────────────────────────────────────────────────────────────────────────────

import { useState, FormEvent } from 'react';
import Link from 'next/link';
import type { RegisterResponse } from '@/app/_types/auth';
import { Google } from '@/app/_components/shared/flaticon-icons';

export default function RegisterForm() {
  // Manual email registration removed: Google-only signup
  const [googleLoading, setGoogleLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState<{ maskedEmail: string } | null>(null);

  async function handleSubmit(_ev?: FormEvent) {
    // No-op; manual registration removed
    return;
  }

  if (success) {
    return (
      <div className="text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full bg-green-900/40 border border-green-800 flex items-center justify-center text-2xl">✉️</div>
        <h3 className="font-semibold text-white">Check your email</h3>
        <p className="text-sm text-zinc-400">
          We sent a verification link to <span className="text-white">{success.maskedEmail}</span>. Click it to activate your account.
        </p>
        <Link href="/login" className="text-xs text-zinc-400 hover:text-white underline underline-offset-2">Back to login</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => { setGoogleLoading(true); window.location.href = '/api/auth/google'; }}
          disabled={googleLoading}
          className="w-full flex items-center justify-center gap-3 rounded-lg border border-zinc-800
            bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium py-2.5 px-4 transition-colors disabled:opacity-60"
        >
          {googleLoading
            ? <span className="w-4 h-4 border-2 border-zinc-600 border-t-white rounded-full animate-spin" />
            : <Google className="h-4 w-4 shrink-0" />}
          Sign up with Google
        </button>
      </div>

      {/* Manual email sign-up removed, only Google signup is supported */}

      <p className="text-center text-xs text-zinc-500">Manual registration is disabled. Use Sign up with Google above.</p>
    </div>
  );
}
