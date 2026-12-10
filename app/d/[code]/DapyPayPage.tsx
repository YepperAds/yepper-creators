'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircleIcon, LockClosedIcon, ShieldCheckIcon } from '@/app/_components/shared/flaticon-icons';
import { getToken } from '@/app/(adsense)/utils/token';
import { formatRwf } from '@/app/_lib/dapy';

export interface PublicDapy {
  code: string;
  name: string;
  items: Array<{ code: string; name: string; price: number }>;
  total: number;
  status: 'open' | 'paid' | 'cancelled';
  createdAt: string;
  creator: { name: string; username: string | null; avatar: string | null };
}

export default function DapyPayPage({ deal }: { deal: PublicDapy }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pay = async () => {
    if (!getToken()) {
      router.push(`/login?from=${encodeURIComponent(`/d/${deal.code}`)}`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/proxy/api/social/dapy/public/${encodeURIComponent(deal.code)}/pay`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const json = await response.json().catch(() => ({}));
      if (response.status === 401) {
        router.push(`/login?from=${encodeURIComponent(`/d/${deal.code}`)}`);
        return;
      }
      if (!response.ok || !json?.success || !json.data?.paymentUrl) throw new Error(json?.message || 'Could not start payment');
      window.location.href = json.data.paymentUrl;
    } catch (payError) {
      setError(payError instanceof Error ? payError.message : 'Could not start payment');
      setBusy(false);
    }
  };

  const initial = deal.creator.name.trim().charAt(0).toUpperCase() || 'Y';

  return (
    <main className="yp-aurora flex min-h-dvh items-center justify-center px-4 py-10 text-main">
      <div className="w-full max-w-md">
        <Link href="/" className="mx-auto mb-6 flex w-fit items-center" aria-label="Yepper">
          <Image src="/logos/yepper-logo.png" alt="Yepper" width={40} height={40} className="h-10 w-10 object-contain" priority />
        </Link>

        <section className="overflow-hidden rounded-3xl bg-panel-solid shadow-2xl ring-1 ring-hairline">
          <header className="px-6 pb-5 pt-6 text-center" style={{ backgroundImage: 'linear-gradient(160deg, color-mix(in srgb, var(--yp-accent) 35%, transparent), transparent 85%)' }}>
            <span className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-glass-strong text-2xl font-bold ring-4 ring-panel-solid">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {deal.creator.avatar ? <img src={deal.creator.avatar} alt="" className="h-full w-full object-cover" /> : initial}
            </span>
            <p className="mt-3 text-sm text-subtle">
              Your deal with <span className="font-semibold text-main">{deal.creator.name}</span>
            </p>
            <h1 className="mt-1 font-(--font-display) text-2xl font-bold">{deal.name}</h1>
            <p className="mt-1 text-xs font-semibold tracking-wide text-subtle">
              <span className="font-(--font-display) font-extrabold">dap<span className="text-coral-text">Y</span></span> · agreed directly with the creator
            </p>
          </header>

          <div className="px-6 pb-6">
            <ul className="divide-y divide-hairline rounded-2xl bg-glass px-4 ring-1 ring-hairline">
              {deal.items.map((item) => (
                <li key={item.code} className="flex items-center justify-between gap-3 py-3 text-[15px]">
                  <span>{item.name}</span>
                  <span className="font-semibold tabular-nums">{formatRwf(item.price)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex items-end justify-between">
              <span className="text-sm font-semibold text-subtle">Total</span>
              <span className="font-(--font-display) text-3xl font-bold tabular-nums">{formatRwf(deal.total)}</span>
            </div>

            {deal.status === 'paid' ? (
              <p className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-success/10 px-4 py-4 text-sm font-semibold text-success">
                <CheckCircleIcon className="h-5 w-5" /> This dapY has been paid. Thank you!
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void pay()}
                  disabled={busy}
                  className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-coral text-base font-bold text-on-inverse shadow-[0_12px_32px_rgba(232,71,43,0.4)] transition-transform hover:scale-[1.01] disabled:opacity-60"
                >
                  <LockClosedIcon className="h-4 w-4" />
                  {busy ? 'Opening secure checkout…' : `Pay ${formatRwf(deal.total)}`}
                </button>
                {error && <p role="alert" className="mt-3 text-center text-sm text-error">{error}</p>}
              </>
            )}

            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-subtle">
              <ShieldCheckIcon className="h-4 w-4" /> Secure payment through Yepper · Mobile Money & cards
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
