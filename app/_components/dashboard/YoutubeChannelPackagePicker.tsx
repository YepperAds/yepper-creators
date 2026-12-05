'use client';

import { useEffect, useState } from 'react';
import { youtubeChannelAPI } from '@/app/_lib/adsense-api';
import type { PublicCreator } from '@/app/_lib/public-home';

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
    <div className="relative aspect-video overflow-hidden rounded-lg bg-inverse">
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
  const [step, setStep] = useState<'channel' | 'package'>('channel');
  const [packageCode, setPackageCode] = useState<(typeof CHANNEL_PACKAGES)[number]['code'] | null>(null);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
      style={{ backgroundColor: 'transparent' }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="h-[92dvh] w-full overflow-y-auto rounded-t-lg bg-surface-1 p-5 text-on-inverse sm:h-full sm:max-w-[560px] sm:rounded-none sm:p-7" role="dialog" aria-modal="true" aria-label={`${channel.channelName} advertising packages`}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-subtle">YouTube channel</p>
            <h4 className="mt-1 text-xl font-bold">{channel.channelName}</h4>
          </div>
          <button type="button" onClick={onClose} aria-label="Close channel packages" className="rounded-full px-3 py-1 text-xl text-on-inverse hover:bg-white/10 hover:text-on-inverse">×</button>
        </div>
        {step === 'channel' ? (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {channel.avatar && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={channel.avatar} alt={`${channel.channelName} channel`} className="h-20 w-20 rounded-full border border-border object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-on-inverse">{channel.channelName}</p>
              <p className="mt-1 text-xs text-on-inverse">{channel.subscribers.toLocaleString('en-US')} subscribers</p>
            </div>
            <button type="button" onClick={() => setStep('package')} className="rounded-lg bg-coral px-5 py-2.5 text-sm font-bold text-on-inverse">
              Continue to prices
            </button>
          </div>
        ) : (
          <>
            <h5 className="mb-3 text-sm font-bold">Select one package</h5>
            <div className="grid gap-4">
              <div className="grid gap-2">
                {CHANNEL_PACKAGES.map((option) => {
                  const plan = pricing?.plans.find((item) => item.commitmentMonths === option.months);
                  const oneMonthPrice = pricing?.plans.find((item) => item.commitmentMonths === 1)?.monthlyPrice;
                  return (
                    <label
                      key={option.code}
                      className={`block cursor-pointer rounded-lg border p-3 transition-colors ${
                        packageCode === option.code ? 'border-coral bg-coral/10' : 'border-border hover:border-border'
                      }`}
                    >
                      <span className="flex min-w-0 items-start gap-2">
                        <input
                          type="radio"
                          name={`youtube-package-${channel.id}`}
                          value={option.code}
                          checked={packageCode === option.code}
                          onChange={() => {
                            setPackageCode(option.code);
                            setError('');
                          }}
                          className="mt-0.5 shrink-0 accent-[#e8472b]"
                        />
                        <span className="min-w-0 text-sm font-bold text-on-inverse">Squeezeback · {option.name}</span>
                      </span>
                      <span className="mt-2 block pl-6 text-sm font-semibold text-on-inverse tabular-nums">
                        {oneMonthPrice !== undefined ? `${formatRwf(oneMonthPrice)} / month` : 'Loading price…'}
                      </span>
                      <span className="mt-1 block pl-6 text-sm text-subtle">
                        {plan
                          ? option.months === 1
                            ? '1 month · no discount'
                            : `${option.months} months: ${formatRwf(plan.monthlyPrice)} / month, you save ${Math.round((1 - plan.monthlyPrice / (oneMonthPrice || plan.monthlyPrice)) * 100)}%`
                          : 'Price unavailable'}
                      </span>
                    </label>
                  );
                })}
              </div>
              <p className="text-xs text-subtle">
                Commitment discounts apply only when you commit and pay upfront.
              </p>
              <div className="rounded-lg bg-surface-2 p-3 text-sm">
                <p className="font-semibold">What you get</p>
                <p className="mt-1 text-subtle">{pricing?.deliverable_description || 'Deliverable to be defined by Yepper'}</p>
              </div>
              <div className="w-full max-w-sm">
                <SqueezebackPreview />
              </div>
            </div>
            {error && <p role="alert" className="mt-3 text-xs text-coral-text">{error}</p>}
            {pricingError && <p role="alert" className="mt-3 text-xs text-coral-text">{pricingError}</p>}
            {submitted && <p role="status" className="mt-3 text-xs text-emerald-400">Request Sent. The Yepper team will follow up.</p>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => setStep('channel')} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-on-inverse hover:bg-white/5">
                Back
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={submitRequest}
                  disabled={!packageCode || submitting || submitted}
                  className="rounded-lg bg-coral px-4 py-2 text-sm font-bold text-on-inverse transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (channel.acceptsPayments ? 'Starting checkout…' : 'Sending…') : submitted ? 'Request Sent' : channel.acceptsPayments ? 'Pay for package' : 'Send booking request'}
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
