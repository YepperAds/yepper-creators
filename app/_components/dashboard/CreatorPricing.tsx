'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  LockClosedIcon,
  Instagram,
  PencilIcon,
  TikTok,
  XMarkIcon,
  YouTube,
} from '@/app/_components/shared/flaticon-icons';
import { digitsOnly, formatDigits } from '@/app/_lib/dapy';

// "Your prices" on the creator dashboard. Each connected platform is a row;
// click one to open its prices and change them. Creators set their own
// prices (TikTok: every package except the Advertiser-Provided Image Post;
// YouTube: the monthly channel campaign). Brands see the price + Yepper's 5%;
// the creator earns exactly what they set. Defaults come from the follower /
// subscriber tier (backend: tiktokPackagePrices.js, youtubeCreatorPrice.js).

export const TIKTOK_PRICE_PACKAGES = [
  { code: 'brand_visit_video', name: 'Brand visit video', description: 'You visit the brand and film a video there.' },
  { code: 'creator_location_video', name: 'Creator-location video', description: 'You promote the product from your usual filming spot.' },
  { code: 'creator_captured_photo', name: 'Creator-captured photo', description: 'You take an original photo for the brand.' },
  { code: 'story', name: 'Story', description: 'A TikTok story placement for 24 hours.' },
] as const;

export type TikTokPriceCode = (typeof TIKTOK_PRICE_PACKAGES)[number]['code'];
export type TikTokPrices = Record<TikTokPriceCode, number>;

const MIN_PRICE = 500;
const MAX_PRICE = 50_000_000;
const DEFAULT_FEE_RATE = 0.05;

interface TikTokSummary {
  packagePrices: TikTokPrices;
  yepperFeeRate?: number;
  defaultPackagePrices: TikTokPrices;
  priceTier: string;
  followers: number;
}

interface YoutubeSummary {
  monthlyPrice: number;
  advertiserMonthlyPrice: number;
  defaultMonthlyPrice: number;
  customized: boolean;
  yepperFeeRate?: number;
  commitmentDiscounts?: Record<string, number> | null;
  priceTier: string | null;
  subscribers: number;
}

interface InstagramSummary {
  followers: number;
  priceTier: string | null;
  packages: Array<{ code: string; name: string; description: string; price: number; tier: string }>;
}

type Load<T> = { state: 'loading' } | { state: 'none' } | { state: 'error' } | { state: 'ready'; data: T };
type Platform = 'tiktok' | 'youtube' | 'instagram';

const formatRwf = (value: number) => `RWF ${Math.round(value).toLocaleString('en-US')}`;
const withFee = (value: number, rate: number) => Math.round(value * (1 + rate));

async function loadJson<T>(url: string): Promise<Load<T>> {
  try {
    const response = await fetch(url, { credentials: 'include', cache: 'no-store' });
    if (response.status === 404) return { state: 'none' };
    const json = await response.json();
    if (!response.ok || !json?.success || !json.data) return { state: 'error' };
    return { state: 'ready', data: json.data as T };
  } catch {
    return { state: 'error' };
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not save your price');
  return json.data as T;
}

export default function CreatorPricing({ onConnect }: { onConnect?: () => void }) {
  const [tiktok, setTiktok] = useState<Load<TikTokSummary>>({ state: 'loading' });
  const [youtube, setYoutube] = useState<Load<YoutubeSummary>>({ state: 'loading' });
  const [instagram, setInstagram] = useState<Load<InstagramSummary>>({ state: 'loading' });
  const [open, setOpen] = useState<Platform | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadJson<TikTokSummary>('/api/social/tiktok/profile').then((result) => {
      if (!cancelled) setTiktok(result.state === 'ready' && !result.data.packagePrices ? { state: 'error' } : result);
    });
    void loadJson<YoutubeSummary>('/api/social/youtube/pricing').then((result) => {
      if (!cancelled) setYoutube(result);
    });
    void loadJson<InstagramSummary>('/api/social/instagram/pricing').then((result) => {
      if (!cancelled) setInstagram(result);
    });
    return () => { cancelled = true; };
  }, []);

  const toggle = (platform: Platform) => setOpen((current) => (current === platform ? null : platform));

  const tiktokFee = tiktok.state === 'ready' ? tiktok.data.yepperFeeRate ?? DEFAULT_FEE_RATE : DEFAULT_FEE_RATE;
  const youtubeFee = youtube.state === 'ready' ? youtube.data.yepperFeeRate ?? DEFAULT_FEE_RATE : DEFAULT_FEE_RATE;

  return (
    <section className="rounded-lg bg-glass ring-1 ring-hairline">
      <header className="px-5 pb-3 pt-5 sm:px-6">
        <h2 className="font-(--font-display) text-lg font-bold text-main">Your prices</h2>
        <p className="mt-1 max-w-2xl text-sm text-subtle">
          Pick a platform to see or change what you charge. Instagram package prices are set by Yepper; editable platform prices include Yepper&apos;s 5% fee.
        </p>
      </header>

      <ul className="border-t border-hairline">
        <PlatformRow
          platform="tiktok"
          label="TikTok"
          icon={<TikTok className="h-5 w-5 text-main" />}
          load={tiktok}
          open={open === 'tiktok'}
          onToggle={() => toggle('tiktok')}
          onConnect={onConnect}
          summary={tiktok.state === 'ready'
            ? `${TIKTOK_PRICE_PACKAGES.length} packages · from ${formatRwf(Math.min(...Object.values(tiktok.data.packagePrices).map((value) => withFee(value, tiktokFee))))}`
            : ''}
          meta={tiktok.state === 'ready' ? `${tiktok.data.followers.toLocaleString('en-US')} followers · ${tiktok.data.priceTier} tier` : ''}
        >
          {tiktok.state === 'ready' && (
            <ul className="divide-y divide-hairline">
              {TIKTOK_PRICE_PACKAGES.map((item) => (
                <PriceRow
                  key={item.code}
                  name={item.name}
                  description={item.description}
                  price={tiktok.data.packagePrices[item.code]}
                  defaultPrice={tiktok.data.defaultPackagePrices[item.code]}
                  feeRate={tiktokFee}
                  onSave={async (value) => {
                    const data = await postJson<TikTokSummary>('/api/social/tiktok/package-prices', {
                      packagePrices: { ...tiktok.data.packagePrices, [item.code]: value },
                    });
                    setTiktok({ state: 'ready', data });
                  }}
                />
              ))}
              <li className="flex items-center justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-main">Advertiser-provided image post</p>
                  <p className="mt-0.5 text-[13px] text-subtle">You post an image the brand gives you.</p>
                </div>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-subtle">
                  <LockClosedIcon className="h-3.5 w-3.5" /> Priced by Yepper
                </span>
              </li>
            </ul>
          )}
        </PlatformRow>

        <PlatformRow
          platform="instagram"
          label="Instagram"
          icon={<Instagram className="h-5 w-5 text-[#DD2A7B]" />}
          load={instagram}
          open={open === 'instagram'}
          onToggle={() => toggle('instagram')}
          onConnect={onConnect}
          summary={instagram.state === 'ready' && instagram.data.packages.length > 0
            ? `${instagram.data.packages.length} packages · from ${formatRwf(Math.min(...instagram.data.packages.map((item) => item.price)))}`
            : ''}
          meta={instagram.state === 'ready' ? `${instagram.data.followers.toLocaleString('en-US')} followers${instagram.data.priceTier ? ` · ${instagram.data.priceTier} tier` : ''}` : ''}
        >
          {instagram.state === 'ready' && (
            <ul className="divide-y divide-hairline">
              {instagram.data.packages.map((item) => (
                <li key={item.code} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-main">{item.name}</p>
                    <p className="mt-0.5 text-[13px] text-subtle">{item.description}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-subtle">
                    <LockClosedIcon className="h-3.5 w-3.5" /> {formatRwf(item.price)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PlatformRow>

        <PlatformRow
          platform="youtube"
          label="YouTube"
          icon={<YouTube className="h-5 w-5 text-[#FF0033]" />}
          load={youtube}
          open={open === 'youtube'}
          onToggle={() => toggle('youtube')}
          onConnect={onConnect}
          summary={youtube.state === 'ready' ? `${formatRwf(youtube.data.advertiserMonthlyPrice)} / month` : ''}
          meta={youtube.state === 'ready' ? `${youtube.data.subscribers.toLocaleString('en-US')} subscribers${youtube.data.priceTier ? ` · ${youtube.data.priceTier} tier` : ''}` : ''}
        >
          {youtube.state === 'ready' && (
            <ul className="divide-y divide-hairline">
              <PriceRow
                name="Channel campaign"
                description="Your channel's ad placements for one month."
                price={youtube.data.monthlyPrice}
                defaultPrice={youtube.data.defaultMonthlyPrice}
                feeRate={youtubeFee}
                footnote={(brandPrice) => {
                  const three = youtube.data.commitmentDiscounts?.['3'] ?? 0.05;
                  const six = youtube.data.commitmentDiscounts?.['6'] ?? 0.1;
                  return `3 months: ${formatRwf(brandPrice * (1 - three))}/mo · 6 months: ${formatRwf(brandPrice * (1 - six))}/mo`;
                }}
                onSave={async (value) => {
                  const data = await postJson<YoutubeSummary>('/api/social/youtube/pricing', { monthlyPrice: value });
                  setYoutube({ state: 'ready', data });
                }}
              />
            </ul>
          )}
        </PlatformRow>
      </ul>
    </section>
  );
}

function PlatformRow<T>({ platform, label, icon, load, open, onToggle, onConnect, summary, meta, children }: {
  platform: Platform;
  label: string;
  icon: React.ReactNode;
  load: Load<T>;
  open: boolean;
  onToggle: () => void;
  onConnect?: () => void;
  summary: string;
  meta: string;
  children: React.ReactNode;
}) {
  const panelId = useId();
  const ready = load.state === 'ready';

  return (
    <li className="border-b border-hairline last:border-b-0" data-platform={platform}>
      <div className="flex items-center gap-3 px-5 sm:px-6">
        {ready ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={panelId}
            className="group flex min-w-0 flex-1 items-center gap-4 py-4 text-left focus-visible:outline-none"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-glass-strong">{icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-main group-hover:underline group-focus-visible:underline">{label}</span>
              <span className="block truncate text-[13px] text-subtle">{meta}</span>
            </span>
            <span className="hidden text-sm font-semibold tabular-nums text-main sm:block">{summary}</span>
            <ChevronDownIcon className={`h-4 w-4 shrink-0 text-subtle transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-4 py-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-glass-strong">{icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-main">{label}</span>
              <span className="block text-[13px] text-subtle">
                {load.state === 'loading' && 'Loading…'}
                {load.state === 'none' && 'Not connected'}
                {load.state === 'error' && 'Couldn’t load your prices. Refresh to try again.'}
              </span>
            </span>
            {load.state === 'none' && onConnect && (
              <button
                type="button"
                onClick={onConnect}
                className="h-9 shrink-0 rounded-full px-4 text-sm font-semibold text-main ring-1 ring-hairline transition-colors hover:bg-glass-strong"
              >
                Connect
              </button>
            )}
          </div>
        )}
      </div>
      {ready && open && (
        <div id={panelId} className="px-5 pb-2 sm:pl-[4.75rem] sm:pr-6">
          {summary && <p className="pb-1 text-sm font-semibold tabular-nums text-main sm:hidden">{summary}</p>}
          {children}
        </div>
      )}
    </li>
  );
}

function PriceRow({ name, description, price, defaultPrice, feeRate, footnote, onSave }: {
  name: string;
  description: string;
  price: number;
  defaultPrice: number;
  feeRate: number;
  footnote?: (brandPrice: number) => string;
  onSave: (value: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const draftValue = Number(digitsOnly(draft));

  const start = () => {
    setDraft(formatDigits(String(price)));
    setError('');
    setEditing(true);
    requestAnimationFrame(() => inputRef.current?.select());
  };

  const commit = async (value: number) => {
    if (!Number.isInteger(value) || value < MIN_PRICE || value > MAX_PRICE) {
      setError(`Enter ${formatRwf(MIN_PRICE)} – ${formatRwf(MAX_PRICE)}`);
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

  if (editing) {
    return (
      <li className="py-4">
        <p className="text-sm font-semibold text-main">{name}</p>
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(event) => { event.preventDefault(); void commit(draftValue); }}
        >
          <label className="flex h-10 min-w-0 flex-1 basis-28 items-center gap-2 rounded-md bg-panel-solid px-3 ring-1 ring-hairline focus-within:ring-2 focus-within:ring-coral">
            <span className="text-xs font-semibold text-subtle">RWF</span>
            <input
              ref={inputRef}
              inputMode="numeric"
              pattern="[0-9,]*"
              autoComplete="off"
              value={draft}
              onChange={(event) => setDraft(formatDigits(event.target.value))}
              onKeyDown={(event) => { if (event.key === 'Escape') setEditing(false); }}
              aria-label={`${name}: what you earn per month`}
              className="min-w-0 flex-1 bg-transparent text-right text-[15px] font-semibold tabular-nums text-main outline-none"
            />
            <span className="text-xs text-subtle">/ month</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="flex h-10 items-center gap-1.5 rounded-full bg-coral px-4 text-sm font-bold text-on-inverse transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <CheckIcon className="h-4 w-4" weight="bold" /> {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            aria-label="Cancel"
            className="flex h-10 w-10 items-center justify-center rounded-full text-subtle transition-colors hover:bg-glass-strong hover:text-main"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </form>
        <p className="mt-2 text-[13px] text-subtle" aria-live="polite">
          {draftValue > 0
            ? <>Brands see <span className="font-semibold tabular-nums text-main">{formatRwf(withFee(draftValue, feeRate))}</span> · you earn <span className="font-semibold tabular-nums text-main">{formatRwf(draftValue)}</span></>
            : 'Enter what you want to earn per month.'}
        </p>
        <p className="mt-1 text-[13px] text-subtle">
          Suggested for your size: {formatRwf(defaultPrice)}
          {price !== defaultPrice && (
            <>
              {' · '}
              <button type="button" disabled={busy} onClick={() => void commit(defaultPrice)} className="font-semibold text-main underline-offset-2 hover:underline">
                Use it
              </button>
            </>
          )}
        </p>
        {error && <p role="alert" className="mt-2 text-[13px] font-medium text-error">{error}</p>}
      </li>
    );
  }

  const brandPrice = withFee(price, feeRate);
  return (
    <li>
      <button
        type="button"
        onClick={start}
        aria-label={`Change ${name} price, currently ${formatRwf(price)} per month`}
        className="group -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-md px-3 py-3.5 text-left transition-colors hover:bg-glass-strong focus-visible:bg-glass-strong focus-visible:outline-none"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-main">{name}</span>
          <span className="mt-0.5 block text-[13px] text-subtle">{description}</span>
          {footnote && <span className="mt-1 block text-xs text-subtle">{footnote(brandPrice)}</span>}
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-sm font-semibold tabular-nums text-main">{formatRwf(brandPrice)}</span>
          <span className="block text-xs tabular-nums text-subtle">
            {saved ? 'Saved' : `You earn ${formatRwf(price)}`}
          </span>
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-subtle transition-colors group-hover:bg-panel-solid group-hover:text-main">
          <PencilIcon className="h-4 w-4" />
        </span>
      </button>
    </li>
  );
}
