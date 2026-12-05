'use client';

import { Fragment } from 'react';
import { useRef, useState } from 'react';
import { FlaticonIcon, GlobeAltIcon, XMarkIcon } from "@/app/_components/shared/flaticon-icons";
import type { HotDeal } from '@/app/_lib/public-home';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

const labelClass = 'mb-1.5 block text-sm font-semibold text-on-inverse';
const inputClass =
  'h-12 w-full rounded-lg border border-[var(--yp-divider)] bg-background px-4 text-base text-on-inverse outline-none transition-colors duration-150 placeholder:text-subtle hover:bg-surface-2 focus:border-[var(--yp-accent)] focus:ring-2 focus:ring-[var(--yp-accent)] md:text-sm';
const primaryButtonClass =
  'h-12 w-full rounded-lg bg-[var(--yp-accent)] px-6 text-base font-semibold text-on-inverse transition-colors duration-150 hover:bg-[#C73820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--yp-surface)] disabled:cursor-not-allowed disabled:opacity-45';

function PlatformLogo({ platform }: { platform: HotDeal['items'][number]['itemType'] }) {
  if (platform === 'youtube') return <FlaticonIcon name="YouTube" aria-hidden="true" className="h-5 w-6 shrink-0" />;
  if (platform === 'website') return <GlobeAltIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-subtle" />;
  return <FlaticonIcon name="TikTok" aria-hidden="true" className="h-5 w-5 shrink-0" />;
}

function getPlatformName(platform: HotDeal['items'][number]['itemType']): string {
  if (platform === 'youtube') return 'YouTube';
  if (platform === 'website') return 'Website';
  return 'TikTok';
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

  const quoteItem = deal.items.find((item) => item.itemType === 'custom_quote' || item.isLegacyCustomQuote);
  const quoteSlug = quoteItem?.creatorUsername || quoteItem?.creatorId;
  const quoteUrl = quoteSlug
    ? `/creator/${encodeURIComponent(String(quoteSlug))}?quotePlatform=tiktok&quoteServiceType=brand_visit`
    : null;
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-inverse md:items-center md:p-6">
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
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-surface-3 text-on-inverse transition-colors duration-150 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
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
              <p className="max-w-xs text-center font-(--font-display) text-xl font-semibold text-on-inverse">{deal.title}</p>
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-6 sm:px-8 md:pt-8">
            <h2
              id="hot-deal-modal-title"
              className="break-words pr-12 font-(--font-display) text-2xl font-bold leading-tight tracking-tight text-on-inverse md:text-3xl"
            >
              {deal.title}
            </h2>

            <ul aria-label="Included in this deal" className="mt-5 divide-y divide-[var(--yp-divider)] border-y border-[var(--yp-divider)]">
              {deal.items.map((item) => {
                const label = item.itemType === 'website'
                  ? item.websiteDomain || 'Website'
                  : item.creatorName || `${item.itemType === 'youtube' ? 'YouTube' : 'TikTok'} creator`;
                return (
                  <Fragment key={item.id}>
                    <li className="flex items-center gap-3 py-3">
                      <span className="flex w-7 shrink-0 justify-center">
                        <PlatformLogo platform={item.itemType} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-on-inverse">{label}</span>
                      <span className="shrink-0 text-sm text-muted">{getPlatformName(item.itemType)}</span>
                    </li>
                    {item.itemType === 'custom_quote' || item.isLegacyCustomQuote
                      ? <li className="pb-3 pl-10 text-sm font-semibold text-muted">
                          {item.isLegacyCustomQuote ? 'Custom quote (legacy)' : 'Custom quote (visit)'} · No fixed price
                        </li>
                      : null}
                  </Fragment>
                );
              })}
            </ul>

            {!done && !quoteItem && (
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
                    <span className={`min-w-0 truncate text-sm ${pendingFile ? 'font-medium text-on-inverse' : 'text-muted'}`}>
                      {pendingFile?.name || 'No image chosen'}
                    </span>
                    <span className="shrink-0 rounded-lg bg-surface-3 px-3 py-2 text-sm font-semibold text-on-inverse transition-colors duration-150 group-hover:bg-hover">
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
            ) : quoteItem ? (
              quoteUrl ? (
                <a href={quoteUrl} className={primaryButtonClass + ' flex items-center justify-center'}>
                  Request a custom quote
                </a>
              ) : (
                <p className="text-sm text-warning">This quote-only creator page is unavailable.</p>
              )
            ) : (
              <>
                {needsLogin && (
                  <p role="alert" className="mb-3 rounded-lg bg-surface-3 px-4 py-3 text-sm text-warning">
                    Log in to buy this deal:{' '}
                    <a href={`/login?from=${encodeURIComponent(`/?dealId=${deal.id}`)}`} className="font-semibold text-on-inverse underline underline-offset-2">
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
                    <p className="whitespace-nowrap text-2xl font-bold tabular-nums tracking-tight text-on-inverse">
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