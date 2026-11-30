'use client';

import { useRef, useState } from 'react';
import { GlobeAltIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { HotDeal } from '@/app/_lib/public-home';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

const labelClass = 'mb-1.5 block text-sm font-semibold text-neutral-800';
const inputClass =
  'h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-base text-neutral-950 outline-none transition placeholder:text-neutral-400 hover:border-neutral-400 focus:border-neutral-950 focus:ring-4 focus:ring-neutral-950/10 md:text-sm';
const primaryButtonClass =
  'h-12 w-full rounded-xl px-6 text-base font-semibold text-white transition hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 disabled:cursor-not-allowed disabled:opacity-35';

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
  return <GlobeAltIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-sky-700" />;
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
        setError(json.message || 'Failed to buy this deal');
      } else if (json.allPaid) {
        setDone(true);
      } else if (json.paymentUrl) {
        window.location.href = json.paymentUrl;
      } else {
        setError('Payment could not be started.');
      }
    } catch {
      setError('Failed to buy this deal');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm md:items-center md:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="hot-deal-modal-title"
        className="relative flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl shadow-2xl md:grid md:h-[min(760px,92dvh)] md:max-w-5xl md:grid-cols-2 md:grid-rows-[minmax(0,1fr)] md:rounded-3xl"
        style={{ backgroundColor: '#fff' }}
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
          className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full text-neutral-900 ring-1 ring-black/10 transition hover:ring-black/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
          style={{ backgroundColor: '#fff' }}
        >
          <XMarkIcon className="h-5 w-5" />
        </button>

        {/* Flyer: a blurred copy fills the space around it, so any aspect ratio looks intentional */}
        <div
          className={`relative shrink-0 overflow-hidden md:h-auto md:min-h-0 ${deal.coverImageUrl ? 'h-[30dvh]' : 'h-28'}`}
          style={{ backgroundColor: '#171717' }}
        >
          {deal.coverImageUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={deal.coverImageUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-3xl"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={deal.coverImageUrl}
                alt={`${deal.title} flyer`}
                className="absolute inset-0 h-full w-full object-contain p-2 drop-shadow-2xl md:p-6"
              />
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center px-5 text-center">
              <p className="text-sm font-medium text-white/60">This deal has no flyer</p>
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-6 sm:px-8 md:pt-8">
            <h2
              id="hot-deal-modal-title"
              className="break-words pr-12 text-2xl font-bold leading-tight tracking-tight text-neutral-950 md:text-3xl"
            >
              {deal.title}
            </h2>

            <ul aria-label="Included in this deal" className="mt-5 divide-y divide-neutral-200 border-y border-neutral-200">
              {deal.items.map((item) => {
                const label = item.itemType === 'website'
                  ? item.websiteDomain || 'Website'
                  : item.creatorName || `${item.itemType === 'youtube' ? 'YouTube' : 'TikTok'} creator`;
                return (
                  <li key={item.id} className="flex items-center gap-3 py-3">
                    <span className="flex w-7 shrink-0 justify-center">
                      <PlatformLogo platform={item.itemType} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-950">{label}</span>
                    <span className="shrink-0 text-sm text-neutral-500">{getPlatformName(item.itemType)}</span>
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
                    Link <span className="font-normal text-neutral-500">(optional)</span>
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
                    Location <span className="font-normal text-neutral-500">(optional)</span>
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
                    Advert image <span className="font-normal text-neutral-500">(optional)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-neutral-300 py-2 pl-4 pr-2 text-left transition hover:border-neutral-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
                    style={{ backgroundColor: '#fafafa' }}
                  >
                    <span className={`min-w-0 truncate text-sm ${pendingFile ? 'font-medium text-neutral-950' : 'text-neutral-500'}`}>
                      {pendingFile?.name || 'No image chosen'}
                    </span>
                    <span className="shrink-0 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold text-neutral-950 transition group-hover:border-neutral-400">
                      {pendingFile ? 'Change' : 'Choose image'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {done && (
              <div role="status" className="mt-8">
                <p className="text-xl font-bold text-neutral-950">Deal claimed!</p>
                <p className="mt-1 text-sm text-neutral-600">Every bundled placement is now active.</p>
              </div>
            )}
          </div>

          {/* Pinned footer: price and action stay visible while the form scrolls */}
          <div className="shrink-0 border-t border-neutral-200 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-8 md:pb-6 md:pt-5">
            {done ? (
              <button type="button" onClick={onClose} className={primaryButtonClass} style={{ backgroundColor: '#000' }}>
                Close
              </button>
            ) : (
              <>
                {needsLogin && (
                  <p role="alert" className="mb-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
                    Log in to buy this deal:{' '}
                    <a href={`/login?from=${encodeURIComponent(`/?dealId=${deal.id}`)}`} className="font-semibold underline underline-offset-2">
                      go to login
                    </a>.
                  </p>
                )}
                {error && (
                  <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
                    {error}
                  </p>
                )}
                <div className="flex items-center justify-between gap-4">
                  <div className="shrink-0">
                    <p className="text-sm text-neutral-500">Total</p>
                    <p className="whitespace-nowrap text-2xl font-bold tabular-nums tracking-tight text-neutral-950">
                      {deal.totalPrice.toLocaleString()} <span className="text-sm font-semibold">RWF</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!canSubmit || submitting}
                    className={`${primaryButtonClass} min-w-0 max-w-[14rem]`}
                    style={{ backgroundColor: '#000' }}
                  >
                    {submitting ? 'Processing…' : 'Claim all'}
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