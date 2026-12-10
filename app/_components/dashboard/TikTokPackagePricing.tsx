'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CameraIcon,
  CheckIcon,
  LockClosedIcon,
  MapPinIcon,
  PencilIcon,
  PhotoIcon,
  Sparkles,
  TikTok,
  VideoCameraIcon,
  XMarkIcon,
} from '@/app/_components/shared/flaticon-icons';
import { digitsOnly, formatDigits } from '@/app/_lib/dapy';

// TikTok creators set their own prices for every package except the
// Advertiser-Provided Image Post, which Yepper prices. New accounts start
// with the defaults for their follower tier (backend/creators/utils/
// tiktokPackagePrices.js); click a price to change it.

type IconType = React.ComponentType<{ className?: string }>;

export const TIKTOK_PRICE_PACKAGES = [
  { code: 'brand_visit_video', name: 'Brand Visit Video', description: 'You visit the brand and film a video there.', icon: MapPinIcon, accent: '#E8472B' },
  { code: 'creator_location_video', name: 'Creator-Location Video', description: 'You promote the product from your usual filming spot.', icon: VideoCameraIcon, accent: '#8E6BE8' },
  { code: 'creator_captured_photo', name: 'Creator-Captured Photo', description: 'You take an original photo for the brand.', icon: CameraIcon, accent: '#1A8FA3' },
  { code: 'story', name: 'Story', description: 'A TikTok story placement for 24 hours.', icon: Sparkles, accent: '#E8B33C' },
] as const satisfies ReadonlyArray<{ code: string; name: string; description: string; icon: IconType; accent: string }>;

export type TikTokPriceCode = (typeof TIKTOK_PRICE_PACKAGES)[number]['code'];
export type TikTokPrices = Record<TikTokPriceCode, number>;

export const MIN_TIKTOK_PRICE = 500;
export const MAX_TIKTOK_PRICE = 50_000_000;

export interface TikTokPricingSummary {
  /** What the creator earns (what they typed). */
  packagePrices: TikTokPrices;
  /** What brands see and pay: + Yepper's fee. */
  advertiserPackagePrices?: TikTokPrices;
  yepperFeeRate?: number;
  defaultPackagePrices: TikTokPrices;
  customizedPackages: TikTokPriceCode[];
  priceTier: string;
  followers: number;
}

const formatRwf = (value: number) => `RWF ${Math.round(value).toLocaleString('en-US')}`;
const DEFAULT_FEE_RATE = 0.05;
const withFee = (value: number, rate: number) => Math.round(value * (1 + rate));

/**
 * The signed-in creator's TikTok prices. Shows a connect prompt when TikTok
 * isn't linked yet (so the feature is discoverable, not invisible).
 */
export default function TikTokPackagePricing({ onConnect }: { onConnect?: () => void }) {
  const [summary, setSummary] = useState<TikTokPricingSummary | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'none' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/social/tiktok/profile', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 404) { if (!cancelled) setState('none'); return; }
        const json = await response.json();
        if (!response.ok || !json?.success || !json.data?.packagePrices) throw new Error(json?.message || 'Could not load your TikTok prices');
        if (!cancelled) { setSummary(json.data); setState('ready'); }
      })
      .catch((error) => {
        console.error('[tiktok-pricing] load failed:', error);
        if (!cancelled) setState('error');
      });
    return () => { cancelled = true; };
  }, []);

  const save = async (prices: TikTokPrices) => {
    const response = await fetch('/api/social/tiktok/package-prices', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packagePrices: prices }),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not save your price');
    setSummary(json.data);
  };

  return (
    <section className="relative overflow-hidden rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-coral/20 blur-3xl" />

      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#000] text-[#fff] ring-1 ring-hairline">
            <TikTok className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-(--font-display) text-xl font-bold text-main sm:text-2xl">Your TikTok prices</h2>
            <p className="mt-1 max-w-xl text-sm text-subtle">
              Set what you want to earn per month for each package. Brands see your price plus Yepper&apos;s 5% fee. 3- and 6-month bookings get 5% and 10% off automatically.
            </p>
          </div>
        </div>
        {summary && (
          <span className="rounded-full bg-glass-strong px-3 py-1.5 text-xs font-semibold text-subtle ring-1 ring-hairline">
            {summary.priceTier} tier · {summary.followers.toLocaleString('en-US')} followers
          </span>
        )}
      </div>

      <div className="relative mt-6">
        {state === 'loading' && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((index) => <div key={index} className="h-40 animate-pulse rounded-2xl bg-glass" />)}
          </div>
        )}

        {state === 'none' && (
          <div className="flex flex-col items-start gap-4 rounded-2xl border-2 border-dashed border-hairline p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[15px] font-bold text-main">Connect TikTok to start selling packages</p>
              <p className="mt-1 text-sm text-subtle">You&apos;ll get suggested prices for your follower size, and you can change any of them.</p>
            </div>
            {onConnect && (
              <button type="button" onClick={onConnect} className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-coral px-5 text-sm font-bold text-on-inverse transition-transform hover:scale-[1.03]">
                <TikTok className="h-4 w-4" /> Connect TikTok
              </button>
            )}
          </div>
        )}

        {state === 'error' && <p role="alert" className="text-sm text-error">We couldn&apos;t load your TikTok prices. Refresh to try again.</p>}

        {state === 'ready' && summary && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {TIKTOK_PRICE_PACKAGES.map((item) => (
              <PriceTile
                key={item.code}
                name={item.name}
                description={item.description}
                icon={item.icon}
                accent={item.accent}
                price={summary.packagePrices[item.code]}
                feeRate={summary.yepperFeeRate ?? DEFAULT_FEE_RATE}
                defaultPrice={summary.defaultPackagePrices[item.code]}
                customized={summary.customizedPackages.includes(item.code) && summary.packagePrices[item.code] !== summary.defaultPackagePrices[item.code]}
                onSave={(value) => save({ ...summary.packagePrices, [item.code]: value })}
              />
            ))}
            <article className="flex flex-col rounded-2xl bg-glass p-4 ring-1 ring-hairline">
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-glass-strong text-subtle"><PhotoIcon className="h-4 w-4" /></span>
                <span className="inline-flex items-center gap-1 rounded-full bg-glass-strong px-2.5 py-1 text-[11px] font-bold text-subtle"><LockClosedIcon className="h-3 w-3" /> Set by Yepper</span>
              </div>
              <h3 className="mt-3 text-[15px] font-bold text-main">Advertiser-Provided Image Post</h3>
              <p className="mt-0.5 flex-1 text-sm text-subtle">You post an image the brand gives you. Priced by Yepper for your tier.</p>
            </article>
          </div>
        )}
      </div>
    </section>
  );
}

function PriceTile({ name, description, icon: Icon, accent, price, feeRate, defaultPrice, customized, onSave }: {
  name: string;
  description: string;
  icon: IconType;
  accent: string;
  price: number;
  feeRate: number;
  defaultPrice: number;
  customized: boolean;
  onSave: (value: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(price));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const startEditing = () => {
    setDraft(formatDigits(String(price)));
    setError('');
    setEditing(true);
    requestAnimationFrame(() => inputRef.current?.select());
  };

  const commit = async (value: number) => {
    if (!Number.isInteger(value) || value < MIN_TIKTOK_PRICE || value > MAX_TIKTOK_PRICE) {
      setError(`Enter ${formatRwf(MIN_TIKTOK_PRICE)} – ${formatRwf(MAX_TIKTOK_PRICE)}`);
      return;
    }
    if (value === price) { setEditing(false); return; }
    setBusy(true);
    setError('');
    try {
      await onSave(value);
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your price');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-2xl p-4 transition-all ${editing ? 'bg-glass-strong ring-2 ring-coral' : 'bg-glass ring-1 ring-hairline hover:-translate-y-0.5 hover:bg-glass-strong'}`}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: accent }} />
      <div className="flex items-start justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `color-mix(in srgb, ${accent} 22%, transparent)`, color: accent }}>
          <Icon className="h-4 w-4" />
        </span>
        {saved ? (
          <span className="rounded-full bg-success/15 px-2.5 py-1 text-[11px] font-bold text-success">Saved ✓</span>
        ) : customized ? (
          <span className="rounded-full bg-coral/15 px-2.5 py-1 text-[11px] font-bold text-coral-text">Your price</span>
        ) : (
          <span className="rounded-full bg-glass-strong px-2.5 py-1 text-[11px] font-bold text-subtle">Suggested</span>
        )}
      </div>
      <h3 className="mt-3 text-[15px] font-bold text-main">{name}</h3>
      <p className="mt-0.5 flex-1 text-sm text-subtle">{description}</p>

      {editing ? (
        <form className="mt-4" onSubmit={(event) => { event.preventDefault(); void commit(Number(digitsOnly(draft))); }}>
          <label className="flex h-12 items-center gap-2 rounded-xl bg-panel-solid px-3 ring-1 ring-hairline focus-within:ring-2 focus-within:ring-coral">
            <span className="text-sm font-semibold text-subtle">RWF</span>
            <input
              ref={inputRef}
              inputMode="numeric"
              pattern="[0-9,]*"
              autoComplete="off"
              value={draft}
              onChange={(event) => setDraft(formatDigits(event.target.value))}
              onKeyDown={(event) => { if (event.key === 'Escape') setEditing(false); }}
              aria-label={`${name} price per month`}
              className="min-w-0 flex-1 bg-transparent text-right text-lg font-bold tabular-nums text-main outline-none"
            />
            <span className="text-xs text-subtle">/mo</span>
          </label>
          <p className="mt-2 rounded-lg bg-coral/10 px-3 py-2 text-xs text-main" aria-live="polite">
            {Number(digitsOnly(draft)) > 0
              ? <>Brands will see <strong className="tabular-nums">{formatRwf(withFee(Number(digitsOnly(draft)), feeRate))}</strong> · you earn <strong className="tabular-nums">{formatRwf(Number(digitsOnly(draft)))}</strong></>
              : 'Enter the amount you want to earn'}
          </p>
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={busy} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-coral text-sm font-bold text-on-inverse transition-transform hover:scale-[1.02] disabled:opacity-50">
              <CheckIcon className="h-4 w-4" /> {busy ? 'Saving…' : 'Save'}
            </button>
            <button type="button" onClick={() => setEditing(false)} aria-label="Cancel" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-glass-strong text-subtle hover:text-main">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-subtle">Suggested: {formatRwf(defaultPrice)}</span>
            {price !== defaultPrice && (
              <button type="button" disabled={busy} onClick={() => void commit(defaultPrice)} className="font-semibold text-coral-text hover:underline">
                Use suggested
              </button>
            )}
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={startEditing}
          aria-label={`Change ${name} price, currently ${formatRwf(price)} per month`}
          className="group mt-4 flex items-end justify-between gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
        >
          <span>
            <span className="block text-xs font-semibold text-subtle">Brands see</span>
            <span className="block font-(--font-display) text-2xl font-bold tabular-nums text-main">{formatRwf(withFee(price, feeRate))}</span>
            <span className="block text-xs text-subtle">You earn {formatRwf(price)} / month</span>
          </span>
          <span className="flex h-9 items-center gap-1.5 rounded-full bg-glass-strong px-3 text-xs font-bold text-main transition-colors group-hover:bg-coral group-hover:text-on-inverse">
            <PencilIcon className="h-3.5 w-3.5" /> Edit
          </span>
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-xs font-medium text-error">{error}</p>}
    </article>
  );
}
