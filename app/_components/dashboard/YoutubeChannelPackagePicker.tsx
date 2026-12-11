'use client';

import { useEffect, useState } from 'react';
import { youtubeChannelAPI } from '@/app/_lib/adsense-api';
import type { PublicCreator } from '@/app/_lib/public-home';
import { brandColor } from '@/app/_lib/brand-color';

const CHANNEL_PACKAGES = [
  { code: 'month_1', name: '1 month', months: 1 },
  { code: 'month_3', name: '3 months', months: 3 },
  { code: 'month_6', name: '6 months', months: 6 },
] as const;

function formatRwf(amount: number): string {
  return `RWF ${amount.toLocaleString('en-US')}`;
}

interface PackagePricing {
  tier: string;
  plans: { commitmentMonths: 1 | 3 | 6; monthlyPrice: number; totalPrice: number }[];
  deliverable_description: string;
}

function SqueezebackPreview() {
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-inverse ring-1 ring-hairline">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/youtube-ad-preview/creator.png"
        alt="Video preview"
        className="absolute inset-0 h-full w-full object-contain"
      />
      <div className="absolute left-0 top-0 h-full w-[8%] overflow-hidden border-r border-border bg-white shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/youtube-ad-preview/ad.png" alt="Squeezeback placement preview" className="h-full w-full object-cover" />
      </div>
      <div className="absolute bottom-0 left-0 h-[14%] w-full overflow-hidden border-t border-border bg-white shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/youtube-ad-preview/ad.png" alt="" aria-hidden="true" className="h-full w-full object-cover" />
      </div>
    </div>
  );
}

export default function YoutubeChannelPackagePicker({
  channel,
  onClose,
}: {
  channel: PublicCreator | null;
  onClose: () => void;
}) {
  const [packageCode, setPackageCode] = useState<(typeof CHANNEL_PACKAGES)[number]['code'] | null>('month_1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [pricing, setPricing] = useState<PackagePricing | null>(null);
  const [pricingError, setPricingError] = useState('');
  useEffect(() => {
    if (!channel?.id) return;
    let active = true;
    fetch(`/api/social/youtube/ad-spaces/${encodeURIComponent(channel.id)}`, { cache: 'no-store' })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error(json.message || 'Could not load package pricing');
        if (active) setPricing(json.data.channelPackagePricing);
      })
      .catch((requestError) => {
        if (active) setPricingError(requestError instanceof Error ? requestError.message : 'Could not load package pricing');
      });
    return () => { active = false; };
  }, [channel?.id]);

  useEffect(() => {
    if (!channel) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [channel, onClose]);

  if (!channel) return null;

  const submitRequest = async () => {
    if (!packageCode || submitting || submitted) return;
    setSubmitting(true);
    setError('');
    try {
      const { data: response } = await youtubeChannelAPI.requestPackage(channel.id, packageCode);
      if (response.paymentUrl) {
        window.location.href = response.paymentUrl;
        return;
      }
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not submit your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const headerColor = brandColor(channel.channelName);
  const oneMonthPrice = pricing?.plans.find((item) => item.commitmentMonths === 1)?.monthlyPrice;
  const selectedOption = CHANNEL_PACKAGES.find((option) => option.code === packageCode) ?? null;
  const selectedPlan = selectedOption ? pricing?.plans.find((item) => item.commitmentMonths === selectedOption.months) ?? null : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Book ${channel.channelName}`}>
      <button type="button" aria-label="Close booking" onClick={onClose} className="yp-fade-in absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm" />
      <section className="yp-drawer-in relative mt-auto flex rounded-t-lg sm:rounded-none sm:rounded-l-lg h-[92dvh] w-full flex-col overflow-hidden border-l border-hairline bg-panel-solid text-main shadow-[0_0_60px_rgba(0,0,0,0.5)] sm:mt-0 sm:h-full sm:max-w-[520px]">
        <header className="shrink-0 px-5 pb-5 pt-5 sm:px-7 sm:pt-6" style={{ backgroundColor: headerColor.color, color: headerColor.ink }}>
          <span aria-hidden="true" className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-black/20 sm:hidden" />
          <div className="flex items-start gap-3">
            <span className="yp-avatar h-14 w-14 shrink-0 overflow-hidden rounded-full bg-black/20 ring-2 ring-black/15">
              {channel.avatar && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={channel.avatar} alt="" className="h-full w-full object-cover" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.14em] opacity-75">Book a YouTube placement</p>
              <h2 className="mt-1 truncate font-(--font-display) text-2xl font-bold">{channel.channelName}</h2>
              <p className="mt-0.5 text-sm opacity-80">{channel.subscribers.toLocaleString('en-US')} subscribers{pricing?.tier ? ` · ${pricing.tier} tier` : ''}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/20 text-xl transition-colors hover:bg-black/35">×</button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pb-8 pt-2 sm:px-7">
          <SqueezebackPreview />
          <div>
            <h3 className="font-(--font-display) text-xl font-bold">What you get</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-subtle">
              {pricing?.deliverable_description || 'Your banner as a squeezeback (along the left and bottom edges) in this channel\'s videos, for the whole period you choose.'}
            </p>
          </div>

          <section>
            <div className="mb-3 flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-main text-sm font-bold text-background">1</span>
              <div className="pt-0.5">
                <h3 className="text-base font-bold">Choose how long</h3>
                <p className="mt-0.5 text-sm text-subtle">Longer commitments are discounted and paid upfront.</p>
              </div>
            </div>
            <div className="space-y-2" role="radiogroup" aria-label="Package length">
              {CHANNEL_PACKAGES.map((option) => {
                const plan = pricing?.plans.find((item) => item.commitmentMonths === option.months);
                const active = packageCode === option.code;
                const saving = plan && oneMonthPrice ? Math.max(0, Math.round((1 - plan.monthlyPrice / oneMonthPrice) * 100)) : 0;
                return (
                  <button
                    key={option.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => { setPackageCode(option.code); setError(''); }}
                    className={`flex w-full items-center gap-3 rounded-2xl p-4 text-left transition-colors ${active ? 'bg-coral/10 ring-2 ring-coral' : 'bg-glass ring-1 ring-hairline hover:bg-glass-strong'}`}
                  >
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-coral bg-coral' : 'border-subtle'}`}>
                      {active && <span className="h-2 w-2 rounded-full bg-[#fff]" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[15px] font-bold">
                        {option.name}
                        {saving > 0 && <span className="rounded-full bg-success px-2 py-0.5 text-[11px] font-bold text-[#fff]">Save {saving}%</span>}
                      </span>
                      <span className="mt-0.5 block text-sm tabular-nums text-subtle">{plan ? `${formatRwf(plan.monthlyPrice)} / month` : pricingError ? 'Price unavailable' : 'Loading price…'}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[15px] font-bold tabular-nums">{plan ? formatRwf(plan.totalPrice) : '—'}</span>
                      <span className="block text-xs text-subtle">total</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {error && <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm font-medium text-error ring-1 ring-error/30">{error}</p>}
          {pricingError && <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm font-medium text-error ring-1 ring-error/30">{pricingError}</p>}
          {submitted && <p role="status" className="rounded-2xl bg-success/10 px-4 py-3 text-sm font-medium text-success ring-1 ring-success/30">Request sent. The Yepper team will follow up.</p>}
        </div>

        <footer className="shrink-0 border-t border-hairline bg-panel-solid px-5 py-4 sm:px-7" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">Total</p>
              <p className="font-(--font-display) text-2xl font-bold tabular-nums">{selectedPlan ? formatRwf(selectedPlan.totalPrice) : '—'}</p>
              <p className="truncate text-xs text-subtle">{selectedOption ? `Squeezeback · ${selectedOption.name}` : 'Choose a package'}</p>
            </div>
            <button
              type="button"
              onClick={submitRequest}
              disabled={!packageCode || submitting || submitted}
              className="h-12 shrink-0 rounded-full bg-coral px-6 text-[15px] font-bold text-on-inverse shadow-[0_10px_28px_rgba(232,71,43,0.35)] transition-transform hover:scale-[1.03] hover:bg-coral-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:scale-100"
            >
              {submitting ? (channel.acceptsPayments ? 'Starting checkout…' : 'Sending…') : submitted ? 'Request sent' : channel.acceptsPayments ? 'Book & pay' : 'Send request'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
