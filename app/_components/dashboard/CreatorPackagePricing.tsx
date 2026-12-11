'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, PencilIcon, XMarkIcon } from '@/app/_components/shared/flaticon-icons';
import { digitsOnly, formatDigits } from '@/app/_lib/dapy';

interface CreatorPackage {
  platform: 'youtube' | 'tiktok' | 'instagram';
  platformName: string;
  code: string;
  name: string;
  description: string;
  creatorPrice: number;
  monthlyPrice: number;
  enabled: boolean;
  editable: boolean;
}

interface PackageResponse {
  packages: CreatorPackage[];
  connectedPlatforms: string[];
}

const PLATFORM_LABEL: Record<CreatorPackage['platform'], string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
};

const formatRwf = (value: number) => `RWF ${Math.round(value).toLocaleString('en-US')}`;

export default function CreatorPackagePricing({ compact = false }: { compact?: boolean }) {
  const [data, setData] = useState<PackageResponse>({ packages: [], connectedPlatforms: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/proxy/api/social/creator-packages', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not load packages');
        if (active) setData({
          packages: json.data?.packages || [],
          connectedPlatforms: json.data?.connectedPlatforms || [],
        });
      })
      .catch((loadError) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load packages');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const grouped = useMemo(() => (
    ['youtube', 'tiktok', 'instagram'].map((platform) => ({
      platform,
      items: data.packages.filter((item) => item.platform === platform),
    }))
  ), [data.packages]);

  const updatePrice = (platform: string, code: string, value: number) => {
    setData((current) => ({
      ...current,
      packages: current.packages.map((item) => (
        item.platform === platform && item.code === code
          ? { ...item, creatorPrice: value, monthlyPrice: Math.round(value * 1.05) }
          : item
      )),
    }));
  };

  const save = async () => {
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const response = await fetch('/api/proxy/api/social/creator-packages', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packages: data.packages }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not save packages');
      setData((current) => ({ ...current, packages: json.data?.packages || [] }));
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save packages');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-7">
        <div className="h-7 w-48 animate-pulse rounded bg-glass-strong" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => <div key={item} className="h-44 animate-pulse rounded-2xl bg-glass-strong" />)}
        </div>
      </section>
    );
  }

  return (
    <section className={`relative overflow-hidden rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-7 ${compact ? '' : 'shadow-[0_18px_50px_rgba(0,0,0,0.16)]'}`}>
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-coral/20 blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-(--font-display) text-xl font-bold text-main sm:text-2xl">Your packages and prices</h2>
          <p className="mt-1 max-w-2xl text-sm text-subtle">Set what you earn. Buyers see the same prices plus Yepper&apos;s 5% fee.</p>
        </div>
        <button type="button" onClick={() => void save()} disabled={saving} className="flex h-11 items-center gap-2 rounded-full bg-coral px-5 text-sm font-bold text-on-inverse shadow-[0_8px_24px_rgba(232,71,43,0.3)] disabled:opacity-50">
          <CheckIcon className="h-4 w-4" /> {saving ? 'Saving…' : 'Save packages'}
        </button>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-error/10 px-4 py-3 text-sm text-error">{error}</p>}
      {saved && <p role="status" className="mt-4 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Packages saved. Your public profile and dashboard are up to date.</p>}

      <div className="relative mt-6 space-y-6">
        {grouped.map((group) => (
          <div key={group.platform}>
            <div className="mb-3 flex items-center gap-2">
              <span className="text-sm font-bold text-main">{PLATFORM_LABEL[group.platform as CreatorPackage['platform']]}</span>
              {data.connectedPlatforms.includes(group.platform) ? (
                <span className="rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-bold text-success">Connected</span>
              ) : (
                <span className="rounded-full bg-glass-strong px-2 py-0.5 text-[11px] font-bold text-subtle">Manual profile</span>
              )}
              <span className="h-px flex-1 bg-hairline" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {group.items.map((item) => (
                <PackageCard key={`${item.platform}:${item.code}`} item={item} onChange={(value) => updatePrice(item.platform, item.code, value)} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function PackageCard({ item, onChange }: { item: CreatorPackage; onChange: (value: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(formatDigits(String(item.creatorPrice)));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editing) setDraft(formatDigits(String(item.creatorPrice)));
  }, [item.creatorPrice, editing]);

  const commit = () => {
    const value = Number(digitsOnly(draft));
    if (!Number.isInteger(value) || value < 500 || value > 50_000_000) {
      setError('Enter a whole amount from RWF 500 to RWF 50,000,000');
      return;
    }
    onChange(value);
    setError('');
    setEditing(false);
  };

  return (
    <article className={`relative flex flex-col rounded-2xl p-4 ring-1 transition-all ${editing ? 'bg-glass-strong ring-2 ring-coral' : 'bg-glass ring-hairline hover:-translate-y-0.5 hover:bg-glass-strong'}`}>
      <h3 className="text-[15px] font-bold text-main">{item.name}</h3>
      <p className="mt-1 flex-1 text-sm leading-5 text-subtle">{item.description}</p>
      {!item.editable ? (
        <div className="mt-4 rounded-xl bg-glass-strong px-3 py-3">
          <span className="block text-xs font-semibold text-subtle">Priced by Yepper</span>
          <span className="block text-lg font-bold tabular-nums text-main">{formatRwf(item.monthlyPrice)}</span>
        </div>
      ) : editing ? (
        <div className="mt-4">
          <label className="flex h-12 items-center gap-2 rounded-xl bg-panel-solid px-3 ring-1 ring-hairline focus-within:ring-2 focus-within:ring-coral">
            <span className="text-sm font-semibold text-subtle">RWF</span>
            <input
              inputMode="numeric"
              value={draft}
              onChange={(event) => setDraft(formatDigits(event.target.value))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit();
                if (event.key === 'Escape') setEditing(false);
              }}
              aria-label={`${item.name} creator price`}
              className="min-w-0 flex-1 bg-transparent text-right text-base font-bold tabular-nums text-main outline-none"
            />
            <span className="text-xs text-subtle">/mo</span>
          </label>
          {error && <p role="alert" className="mt-2 text-xs text-error">{error}</p>}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={commit} className="flex h-10 flex-1 items-center justify-center gap-1 rounded-full bg-coral text-sm font-bold text-on-inverse"><CheckIcon className="h-4 w-4" /> Apply</button>
            <button type="button" onClick={() => setEditing(false)} aria-label="Cancel" className="flex h-10 w-10 items-center justify-center rounded-full bg-glass-strong text-subtle"><XMarkIcon className="h-4 w-4" /></button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="mt-4 flex items-end justify-between gap-3 rounded-xl text-left">
          <span>
            <span className="block text-xs font-semibold text-subtle">You earn</span>
            <span className="block text-xl font-bold tabular-nums text-main">{formatRwf(item.creatorPrice)}</span>
            <span className="block text-xs text-subtle">Buyer pays {formatRwf(item.monthlyPrice)}</span>
          </span>
          <span className="flex h-9 items-center gap-1.5 rounded-full bg-glass-strong px-3 text-xs font-bold text-main"><PencilIcon className="h-3.5 w-3.5" /> Edit</span>
        </button>
      )}
    </article>
  );
}
