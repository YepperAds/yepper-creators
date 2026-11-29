'use client';

import { useRef, useState } from 'react';
import { GlobeAltIcon, PhotoIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { HotDeal } from '@/app/_lib/public-home';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
const FALLBACK_ACCENT = [127, 23, 35];
const DEFAULT_FLYER_THEME = { background: 'rgb(255 246 247)', accent: 'rgb(61 11 17)' };

function getFlyerTheme(image: HTMLImageElement): { background: string; accent: string } {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 24;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const bins = new Map<string, { score: number; total: number; rgb: number[] }>();
    for (let i = 0; i < pixels.length; i += 4) {
      const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
      const max = Math.max(...rgb);
      const min = Math.min(...rgb);
      const saturation = max ? (max - min) / max : 0;
      if (saturation < 0.28 || max < 45 || max > 235) continue;

      const key = rgb.map((value) => Math.round(value / 32)).join(',');
      const bin = bins.get(key) || { score: 0, total: 0, rgb: [0, 0, 0] };
      bin.score += saturation;
      bin.total += 1;
      bin.rgb = bin.rgb.map((value, channel) => value + rgb[channel]);
      bins.set(key, bin);
    }

    const dominant = [...bins.values()].sort((a, b) => b.score - a.score)[0];
    const source = dominant
      ? dominant.rgb.map((value) => Math.round(value / dominant.total))
      : FALLBACK_ACCENT;
    const tint = source.map((value) => Math.round(value * 0.08 + 255 * 0.92));
    const button = source.map((value) => Math.round(value * 0.48));
    return {
      background: `rgb(${tint.join(' ')})`,
      accent: `rgb(${button.join(' ')})`,
    };
  } catch {
    return {
      background: 'rgb(255 246 247)',
      accent: 'rgb(61 11 17)',
    };
  }
}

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
  const [flyerTheme, setFlyerTheme] = useState(DEFAULT_FLYER_THEME);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-[1vh] backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="hot-deal-modal-title"
        className="relative grid h-[98dvh] w-[98vw] grid-rows-[minmax(0,0.28fr)_minmax(0,0.72fr)] overflow-hidden rounded-[28px] shadow-2xl md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] md:grid-rows-1 md:rounded-[36px]"
        style={{ backgroundColor: flyerTheme.background }}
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
          className="absolute right-3 top-3 z-20 rounded-full bg-white/90 p-2 text-black shadow-md transition hover:bg-white md:right-5 md:top-5"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>

        <div className="flex min-h-0 items-center justify-center overflow-hidden p-3 md:p-[2vh]">
          {deal.coverImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={deal.coverImageUrl}
              alt={`${deal.title} flyer`}
              crossOrigin="anonymous"
              onLoad={(event) => setFlyerTheme(getFlyerTheme(event.currentTarget))}
              className="h-full w-full rounded-[22px] object-contain md:rounded-[28px]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-[22px] border border-black/5 bg-white/35 px-5 text-center md:rounded-[28px]">
              <p className="text-sm font-semibold text-black/45">This deal has no flyer</p>
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-col justify-center gap-2 overflow-hidden px-4 pb-4 pt-1 sm:gap-3 sm:px-7 md:gap-[2.2vh] md:px-[4vw] md:py-[5vh]">
          <div className="grid shrink-0 grid-cols-3 gap-x-3 gap-y-1">
            {deal.items.map((item) => {
              const label = item.itemType === 'website'
                ? item.websiteDomain || 'Website'
                : item.creatorName || `${item.itemType === 'youtube' ? 'YouTube' : 'TikTok'} creator`;
              return (
                <div key={item.id} className="flex min-w-0 flex-col items-center justify-center rounded-2xl px-1 py-1 text-center">
                  <p className="max-w-full truncate text-xs font-extrabold text-black sm:text-sm md:text-base">{label}</p>
                  <span className="my-0.5 h-2 w-0.5 rounded-full" style={{ backgroundColor: flyerTheme.accent }} />
                  <div className="flex items-center gap-1.5">
                    <PlatformLogo platform={item.itemType} />
                    <span className="text-[10px] font-bold uppercase text-black/80 sm:text-xs">
                      {getPlatformName(item.itemType)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <h2 id="hot-deal-modal-title" className="sr-only">{deal.title}</h2>

          {done ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
              <p className="text-xl font-extrabold text-black">Deal claimed!</p>
              <p className="text-sm text-black/65">Every bundled placement is now active.</p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-8 py-3 font-bold text-white shadow-lg"
                style={{ backgroundColor: flyerTheme.accent }}
              >
                Close
              </button>
            </div>
          ) : (
            <>
              {needsLogin && (
                <p className="shrink-0 rounded-2xl border border-amber-500/30 bg-amber-100/80 px-3 py-2 text-xs text-amber-950">
                  Log in to buy this deal:{' '}
                  <a href={`/login?from=${encodeURIComponent(`/?dealId=${deal.id}`)}`} className="font-semibold underline">
                    go to login
                  </a>.
                </p>
              )}
              {error && (
                <p role="alert" className="shrink-0 rounded-2xl border border-red-500/20 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {error}
                </p>
              )}

              <div className="flex min-h-0 flex-1 flex-col justify-center gap-2 sm:gap-2.5 md:gap-[1.7vh]">
                <input
                  aria-label="Your Business Name"
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  placeholder="Your Business Name"
                  className="h-10 w-full shrink-0 rounded-full border border-white bg-white px-4 text-sm text-neutral-800 shadow-[0_8px_16px_rgba(0,0,0,0.16)] outline-none placeholder:text-neutral-600 focus:ring-2 focus:ring-black/10 sm:h-12 sm:px-5 md:h-[7vh] md:px-8 md:text-base"
                />
                <input
                  aria-label="Business Link (optional)"
                  value={businessLink}
                  onChange={(event) => setBusinessLink(event.target.value)}
                  placeholder="Business Link (optional)"
                  className="h-10 w-full shrink-0 rounded-full border border-white bg-white px-4 text-sm text-neutral-800 shadow-[0_8px_16px_rgba(0,0,0,0.16)] outline-none placeholder:text-neutral-600 focus:ring-2 focus:ring-black/10 sm:h-12 sm:px-5 md:h-[7vh] md:px-8 md:text-base"
                />
                <input
                  aria-label="Business Location (optional)"
                  value={businessLocation}
                  onChange={(event) => setBusinessLocation(event.target.value)}
                  placeholder="Business Location (optional)"
                  className="h-10 w-full shrink-0 rounded-full border border-white bg-white px-4 text-sm text-neutral-800 shadow-[0_8px_16px_rgba(0,0,0,0.16)] outline-none placeholder:text-neutral-600 focus:ring-2 focus:ring-black/10 sm:h-12 sm:px-5 md:h-[7vh] md:px-8 md:text-base"
                />

                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-10 w-full shrink-0 items-center gap-3 rounded-full border-2 border-dashed border-neutral-500 bg-neutral-800 px-4 text-left text-sm text-white shadow-[0_8px_16px_rgba(0,0,0,0.16)] transition hover:bg-neutral-700 sm:h-12 sm:px-5 md:h-[7vh] md:px-8 md:text-base"
                >
                  <PhotoIcon className="h-5 w-5 shrink-0 text-white/75" />
                  <span className="truncate">{pendingFile?.name || 'Choose your advert image (optional)'}</span>
                </button>

                <div className="flex shrink-0 items-center justify-between gap-3 px-1 text-sm font-bold text-black/75">
                  <span>Total</span>
                  <span>{deal.totalPrice.toLocaleString()} RWF</span>
                </div>

                <button
                  type="button"
                  onClick={submit}
                  disabled={!canSubmit || submitting}
                  className="h-12 w-full shrink-0 rounded-full px-6 text-lg font-extrabold text-white shadow-[0_12px_22px_rgba(0,0,0,0.28)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 md:h-[9vh] md:text-xl"
                  style={{ backgroundColor: flyerTheme.accent }}
                >
                  {submitting ? 'Processing…' : 'Claim all'}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
