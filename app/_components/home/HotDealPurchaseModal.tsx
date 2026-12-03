'use client';

import { useRef, useState } from 'react';
import { GlobeAltIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { HotDeal } from '@/app/_lib/public-home';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

const labelClass = 'mb-1.5 block text-sm font-semibold text-white';
const inputClass =
  'h-12 w-full rounded-lg border border-[var(--yp-divider)] bg-background px-4 text-base text-white outline-none transition-colors duration-150 placeholder:text-subtle hover:bg-surface-2 focus:border-[var(--yp-accent)] focus:ring-2 focus:ring-[var(--yp-accent)] md:text-sm';
const primaryButtonClass =
  'h-12 w-full rounded-lg bg-[var(--yp-accent)] px-6 text-base font-semibold text-white transition-colors duration-150 hover:bg-[#C73820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--yp-surface)] disabled:cursor-not-allowed disabled:opacity-45';

function PlatformLogo({ platform }: { platform: HotDeal['items'][number]['itemType'] }) {
  if (platform === 'youtube') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 18" className="h-5 w-6 shrink-0">
        <rect x="1" y="1" width="22" height="16" rx="5" fill="#ff0000" />
        <path d="M10 5.2 16 9l-6 3.8z" fill="#fff" />
      </svg>
    );
  }
  if (platform === 'tiktok') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
        <path d="M14 2h3.2c.2 2.2 1.4 4.1 3.8 4.8v3.4a9.3 9.3 0 0 1-3.8-1.3v6.2a6.1 6.1 0 1 1-6.1-6.1c.5 0 1 0 1.4.2v3.6a2.7 2.7 0 1 0 1.5 2.4z" fill="#111" />
        <path d="M13.2 3.5h2.1c.4 2.4 1.6 4.1 3.8 5v1.7a9.3 9.3 0 0 1-3.8-1.3v6.2a6.1 6.1 0 0 1-6.1 6.1 5.8 5.8 0 0 1-2.8-.7 6.2 6.2 0 0 0 8.3-5.8V8.5a8.6 8.6 0 0 0 3.7 1.4V8.2c-2.8-.8-4.6-2.7-5.2-5.6z" fill="#25f4ee" opacity=".8" />
      </svg>
    );
  }
  return <GlobeAltIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-subtle" />;
}

function getPlatformName(platform: HotDeal['items'][number]['itemType']): string {
  if (platform === 'youtube') return 'YouTube';
  if (platform === 'tiktok') return 'TikTok';
  return 'Website';
}

export default function HotDealPurchaseModal({
  deal,
  open,
  onClose,
}: {
  deal: HotDeal | null;
  open: boolean;
  onClose: () => void;
}) {
  const [businessName, setBusinessName] = useState('');
  const [businessLink, setBusinessLink] = useState('');
  const [businessLocation, setBusinessLocation] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open || !deal) return null;

  const canSubmit = !!businessName.trim();

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    setNeedsLogin(false);

    try {
      const formData = new FormData();
      if (pendingFile) formData.append('image', pendingFile);
      formData.append('businessName', businessName.trim());
      formData.append('businessLink', businessLink.trim());
      formData.append('businessLocation', businessLocation.trim());

      const token = getToken();
      const res = await fetch(`${BACKEND_URL}/api/hot-deals/${deal.id}/purchase`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const json = await res.json().catch(() => ({}));

      if (res.status === 401) {
        setNeedsLogin(true);
      } else if (!json.success) {
        setError("We couldn't complete this purchase. Check your details and try again.");
      } else if (json.allPaid) {
        setDone(true);
      } else if (json.paymentUrl) {
        window.location.href = json.paymentUrl;
      } else {
        setError('Payment could not be started.');
      }
    } catch {
      setError("We couldn't complete this purchase. Check your details and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center md:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="hot-deal-modal-title"
        className="relative flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-lg bg-surface-2 shadow-2xl md:grid md:h-[min(760px,92dvh)] md:max-w-5xl md:grid-cols-2 md:grid-rows-[minmax(0,1fr)] md:rounded-lg"
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            event.target.value = '';
            setPendingFile(file);
          }}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close hot deal"
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-surface-3 text-white transition-colors duration-150 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>

        <div
          className={`relative shrink-0 overflow-hidden bg-surface-3 md:h-auto md:min-h-0 ${deal.coverImageUrl ? 'h-[30dvh]' : 'h-28'}`}
        >
          {deal.coverImageUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={deal.coverImageUrl}
                alt={`${deal.title} flyer`}
                className="absolute inset-0 h-full w-full object-contain p-2 md:p-6"
              />
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center px-5 text-center">
              <p className="max-w-xs text-center font-(--font-display) text-xl font-semibold text-white">{deal.title}</p>
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-6 sm:px-8 md:pt-8">
            <h2
              id="hot-deal-modal-title"
              className="break-words pr-12 font-(--font-display) text-2xl font-bold leading-tight tracking-tight text-white md:text-3xl"
            >
              {deal.title}
            </h2>

            <ul aria-label="Included in this deal" className="mt-5 divide-y divide-[var(--yp-divider)] border-y border-[var(--yp-divider)]">
              {deal.items.map((item) => {
                const label = item.itemType === 'website'
                  ? item.websiteDomain || 'Website'
                  : item.creatorName || `${item.itemType === 'youtube' ? 'YouTube' : 'TikTok'} creator`;
                return (
                  <li key={item.id} className="flex items-center gap-3 py-3">
                    <span className="flex w-7 shrink-0 justify-center">
                      <PlatformLogo platform={item.itemType} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{label}</span>
                    <span className="shrink-0 text-sm text-muted">{getPlatformName(item.itemType)}</span>
                  </li>
                );
              })}
            </ul>

            {!done && (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className={labelClass}>Business name</span>
                  <input
                    value={businessName}
                    onChange={(event) => setBusinessName(event.target.value)}
                    placeholder="Your business name"
                    required
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>
                    Link <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input
                    value={businessLink}
                    onChange={(event) => setBusinessLink(event.target.value)}
                    placeholder="yourbusiness.com"
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>
                    Location <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input
                    value={businessLocation}
                    onChange={(event) => setBusinessLocation(event.target.value)}
                    placeholder="Kigali, Rwanda"
                    className={inputClass}
                  />
                </label>

                <div className="sm:col-span-2">
                  <span className={labelClass}>
                    Advert image <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="group flex w-full items-center justify-between gap-3 rounded-lg border border-dashed border-[var(--yp-divider)] bg-background py-2 pl-4 pr-2 text-left transition-colors duration-150 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
                  >
                    <span className={`min-w-0 truncate text-sm ${pendingFile ? 'font-medium text-white' : 'text-muted'}`}>
                      {pendingFile?.name || 'No image chosen'}
                    </span>
                    <span className="shrink-0 rounded-lg bg-surface-3 px-3 py-2 text-sm font-semibold text-white transition-colors duration-150 group-hover:bg-hover">
                      {pendingFile ? 'Change' : 'Choose image'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {done && (
              <div role="status" className="mt-8">
                <p className="text-xl font-bold text-success">Deal claimed!</p>
                <p className="mt-1 text-sm text-muted">Every bundled placement is now active.</p>
              </div>
            )}
          </div>

          {/* Pinned footer: price and action stay visible while the form scrolls */}
          <div className="shrink-0 border-t border-[var(--yp-divider)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-8 md:pb-6 md:pt-5">
            {done ? (
              <button type="button" onClick={onClose} className={primaryButtonClass}>
                Close
              </button>
            ) : (
              <>
                {needsLogin && (
                  <p role="alert" className="mb-3 rounded-lg bg-surface-3 px-4 py-3 text-sm text-warning">
                    Log in to buy this deal:{' '}
                    <a href={`/login?from=${encodeURIComponent(`/?dealId=${deal.id}`)}`} className="font-semibold text-white underline underline-offset-2">
                      go to login
                    </a>.
                  </p>
                )}
                {error && (
                  <p role="alert" className="mb-3 rounded-lg bg-surface-3 px-4 py-3 text-sm text-error">
                    {error}
                  </p>
                )}
                <div className="flex items-center justify-between gap-4">
                  <div className="shrink-0">
                    <p className="text-sm text-muted">Total</p>
                    <p className="whitespace-nowrap text-2xl font-bold tabular-nums tracking-tight text-white">
                      RWF {deal.totalPrice.toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!canSubmit || submitting}
                    className={`${primaryButtonClass} min-w-0 max-w-[14rem]`}
                  >
                    {submitting ? 'Processing…' : error ? 'Try again' : 'Continue to payment'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}