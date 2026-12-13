'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import { XMarkIcon } from '@/app/_components/shared/flaticon-icons';
import CountryPhoneField from '@/app/_components/shared/CountryPhoneField';
import { getToken } from '@/app/(adsense)/utils/token';
import { getCreatorVisitorId } from '@/app/_lib/creator-visitor';
import type { PublicCreator } from '@/app/_lib/public-home';
import type { PublicCreatorPageData, PublicCreatorPlatform } from '@/app/_lib/creator-public-page';
import { brandColor } from '@/app/_lib/brand-color';

const QUOTE_DRAFT_STORAGE_KEY = 'yepper-public-creator-quote-draft';
const SELECTION_STORAGE_KEY = 'yepper-public-creator-selection';

type InstagramPlatform = PublicCreatorPlatform & { platform: 'instagram' };

export default function InstagramPackagePicker({
  creator,
  onClose,
}: {
  creator: PublicCreator | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<PublicCreatorPageData | null>(null);
  const [instagram, setInstagram] = useState<InstagramPlatform | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [packageCode, setPackageCode] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [location, setLocation] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('RW');
  const [contactPhone, setContactPhone] = useState('');
  const [preferredDates, setPreferredDates] = useState('');
  const [brief, setBrief] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!creator?.profileUsername) return;
    const controller = new AbortController();
    fetch(`/api/proxy/api/creators/public/${encodeURIComponent(creator.profileUsername)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.message || 'Could not load Instagram packages.');
        }
        const data = result.data as PublicCreatorPageData;
        const platform = data.platforms.find(
          (account): account is InstagramPlatform => account.platform === 'instagram',
        );
        if (!platform) throw new Error('This creator no longer has a public Instagram listing.');
        setProfile(data);
        setInstagram(platform);
        setPackageCode(platform.packages[0]?.code ?? '');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load Instagram packages.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [creator]);

  useEffect(() => {
    if (!creator) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [creator, onClose]);

  if (!creator) return null;

  const name = profile?.name || creator.name || creator.username;
  const { color, ink } = brandColor(name);
  const selectedPackage = instagram?.packages.find((item) => item.code === packageCode) ?? null;
  const parsedPhone = parsePhoneNumberFromString(contactPhone, phoneCountry);
  const canRequest = profile?.canRequest === true && profile.creatorPreferences?.pauseBookings !== true;
  const acceptsPayments = profile?.acceptsPayments === true;
  const packageRequired = Boolean(instagram?.packages.length);
  const disabled = loading || !profile || !canRequest || submitting
    || (packageRequired && !selectedPackage)
    || !location.trim()
    || !parsedPhone?.isValid()
    || (destinationUrl.trim() !== '' && !/^https?:\/\//i.test(destinationUrl.trim()));

  const submitQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile || !instagram || disabled) return;
    const phone = parsePhoneNumberFromString(contactPhone, phoneCountry);
    if (!phone?.isValid()) {
      setMessage('Enter a valid phone number for the selected country.');
      return;
    }
    setSubmitting(true);
    setMessage('');
    setSubmitted(false);
    const packageBrief = selectedPackage ? `Instagram package: ${selectedPackage.name}. ` : '';
    const fullBrief = `${packageBrief}${brief.trim()}`.trim();
    let bookingCreated = false;

    try {
      const token = getToken();
      if (!token) {
        try {
          sessionStorage.setItem(`${QUOTE_DRAFT_STORAGE_KEY}:${profile.slug}`, JSON.stringify({
            businessName,
            location,
            phoneCountry,
            contactPhone,
            googleMapsLink: '',
            preferredDates,
            brief: fullBrief,
            destinationUrl,
          }));
          if (acceptsPayments && selectedPackage) {
            sessionStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify([{
              platform: 'instagram',
              code: selectedPackage.code,
              name: selectedPackage.name,
              price: selectedPackage.monthlyPrice,
            }]));
          }
        } catch (error) {
          console.error('[instagram-booking] Could not preserve the quote request before login:', error);
        }
        onClose();
        const returnUrl = new URLSearchParams({ quotePlatform: 'instagram' });
        if (acceptsPayments && selectedPackage) {
          returnUrl.set('bookPlatform', 'instagram');
          returnUrl.set('bookCode', selectedPackage.code);
          returnUrl.set('continueBooking', '1');
        }
        router.push(`/login?from=${encodeURIComponent(`/creator/${encodeURIComponent(profile.slug)}?${returnUrl.toString()}`)}`);
        return;
      }

      if (acceptsPayments && selectedPackage) {
        const bookingResponse = await fetch('/api/proxy/api/social/instagram/package-bookings', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            creator_id: profile.id,
            package_code: selectedPackage.code,
            business_name: businessName || null,
            business_location: location,
            contact_phone: phone.number,
            preferred_dates: preferredDates,
            brief: fullBrief,
            destination_url: destinationUrl || null,
            campaign_source: 'direct',
          }),
        });
        const booking = await bookingResponse.json().catch(() => ({}));
        if (!bookingResponse.ok || !booking.success || !booking.data?.id) {
          throw new Error(booking.message || 'Could not create this Instagram package booking.');
        }
        bookingCreated = true;
        const paymentResponse = await fetch(
          `/api/proxy/api/social/custom-quotes/${encodeURIComponent(booking.data.id)}/pay`,
          {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
          },
        );
        const payment = await paymentResponse.json().catch(() => ({}));
        if (!paymentResponse.ok || !payment.success || !payment.data?.paymentUrl) {
          throw new Error(payment.message || 'Checkout could not be started.');
        }
        window.location.assign(payment.data.paymentUrl);
        return;
      }

      const response = await fetch('/api/proxy/api/social/custom-quotes', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          creator_id: profile.id,
          platform: 'instagram',
          service_type: 'custom_campaign',
          business_name: businessName || null,
          business_location: location,
          contact_phone: phone.number,
          preferred_dates: preferredDates,
          brief: fullBrief,
          destination_url: destinationUrl || null,
          campaign_source: 'direct',
          visitor_id: getCreatorVisitorId(),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Could not send this quote request.');
      }
      setSubmitted(true);
      setMessage('Quote request sent. The creator will reply with a price before you pay.');
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Could not continue.';
      setMessage(bookingCreated
        ? `Your package booking was created, but checkout could not start: ${detail}`
        : detail);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-label={`Book an Instagram campaign with ${name}`}>
      <button type="button" aria-label="Close booking" onClick={onClose} className="yp-fade-in absolute inset-0 cursor-default bg-black/60 backdrop-blur-sm" />
      <section className="yp-drawer-in relative mt-auto flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-lg border-l border-hairline bg-panel-solid text-main shadow-[0_0_60px_rgba(0,0,0,0.5)] sm:mt-0 sm:h-full sm:max-w-[520px] sm:rounded-l-lg">
        <header className="shrink-0 px-5 pb-5 pt-5 sm:px-7 sm:pt-6" style={{ backgroundColor: color, color: ink }}>
          <span aria-hidden="true" className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-black/20 sm:hidden" />
          <div className="flex items-start gap-3">
            <span className="yp-avatar h-14 w-14 shrink-0 overflow-hidden rounded-full bg-black/20 ring-2 ring-black/15">
              {creator.avatar && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={creator.avatar} alt="" className="h-full w-full object-cover" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.14em] opacity-75">Book an Instagram campaign</p>
              <h2 className="mt-1 truncate font-(--font-display) text-2xl font-bold">{name}</h2>
              <p className="mt-0.5 text-sm opacity-80">{(instagram?.audienceCount ?? creator.followers ?? 0).toLocaleString('en-US')} followers</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/20 text-xl transition-colors hover:bg-black/35">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        </header>

        <form onSubmit={submitQuote} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-5 sm:px-7">
            {loading && <p className="text-sm text-subtle">Loading Instagram packages…</p>}
            {!creator.profileUsername && <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm text-error ring-1 ring-error/30">This creator’s booking page is unavailable.</p>}
            {loadError && <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm text-error ring-1 ring-error/30">{loadError}</p>}
            {!loading && instagram && (
              <>
                <section>
                  <h3 className="font-(--font-display) text-xl font-bold">Choose a package</h3>
                  <p className="mt-1 text-sm text-subtle">
                    {acceptsPayments
                      ? 'Choose a package and continue to secure checkout.'
                      : 'The creator will confirm the final price before you pay.'}
                  </p>
                  <div className="mt-3 space-y-2" role="radiogroup" aria-label="Instagram package">
                    {instagram.packages.map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        role="radio"
                        aria-checked={packageCode === item.code}
                        onClick={() => setPackageCode(item.code)}
                        className={`w-full rounded-2xl p-4 text-left transition-colors ${packageCode === item.code ? 'bg-coral/10 ring-2 ring-coral' : 'bg-glass ring-1 ring-hairline hover:bg-glass-strong'}`}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block text-[15px] font-bold">{item.name}</span>
                            {item.description && <span className="mt-1 block text-sm text-subtle">{item.description}</span>}
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block text-[15px] font-bold tabular-nums">RWF {item.monthlyPrice.toLocaleString('en-US')}</span>
                            <span className="block text-xs text-subtle">estimate</span>
                          </span>
                        </span>
                      </button>
                    ))}
                    {instagram.packages.length === 0 && (
                      <p className="rounded-2xl bg-glass p-4 text-sm text-subtle ring-1 ring-hairline">
                        No Instagram packages are listed yet. Send a custom campaign brief to request a quote.
                      </p>
                    )}
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="font-(--font-display) text-xl font-bold">Campaign details</h3>
                  <label className="block text-sm font-semibold">
                    Business name <span className="font-normal text-subtle">(optional)</span>
                    <input value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={160} className="mt-1.5 min-h-11 w-full rounded-md bg-surface-3 px-3 py-2.5 text-[15px] font-normal text-main outline-none ring-main/70 placeholder:text-subtle focus:ring-2" />
                  </label>
                  <label className="block text-sm font-semibold">
                    Business location
                    <input value={location} onChange={(event) => setLocation(event.target.value)} required maxLength={500} placeholder="Area and nearby landmark" className="mt-1.5 min-h-11 w-full rounded-md bg-surface-3 px-3 py-2.5 text-[15px] font-normal text-main outline-none ring-main/70 placeholder:text-subtle focus:ring-2" />
                  </label>
                  <div className="block text-sm font-semibold">
                    <span id="instagram-quote-phone-label">Phone number</span>
                    <CountryPhoneField
                      country={phoneCountry}
                      phoneNumber={contactPhone}
                      onCountryChange={setPhoneCountry}
                      onPhoneNumberChange={setContactPhone}
                    />
                  </div>
                  <label className="block text-sm font-semibold">
                    Preferred dates <span className="font-normal text-subtle">(optional)</span>
                    <input value={preferredDates} onChange={(event) => setPreferredDates(event.target.value)} maxLength={300} placeholder="Flexible" className="mt-1.5 min-h-11 w-full rounded-md bg-surface-3 px-3 py-2.5 text-[15px] font-normal text-main outline-none ring-main/70 placeholder:text-subtle focus:ring-2" />
                  </label>
                  <label className="block text-sm font-semibold">
                    Campaign brief <span className="font-normal text-subtle">(optional)</span>
                    <textarea value={brief} onChange={(event) => setBrief(event.target.value)} maxLength={2000} rows={3} placeholder="Tell the creator about your campaign" className="mt-1.5 w-full resize-y rounded-md bg-surface-3 px-3 py-2.5 text-[15px] font-normal text-main outline-none ring-main/70 placeholder:text-subtle focus:ring-2" />
                  </label>
                  <label className="block text-sm font-semibold">
                    Destination link <span className="font-normal text-subtle">(optional)</span>
                    <input type="url" value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)} placeholder="https://brand.example" className="mt-1.5 min-h-11 w-full rounded-md bg-surface-3 px-3 py-2.5 text-[15px] font-normal text-main outline-none ring-main/70 placeholder:text-subtle focus:ring-2" />
                  </label>
                </section>
              </>
            )}

            {profile?.creatorPreferences?.pauseBookings && (
              <p role="status" className="rounded-2xl bg-glass px-4 py-3 text-sm text-subtle ring-1 ring-hairline">This creator has paused new bookings.</p>
            )}
            {profile && !profile.canRequest && (
              <p role="status" className="rounded-2xl bg-glass px-4 py-3 text-sm text-subtle ring-1 ring-hairline">This creator is finishing their Yepper setup. Booking will be available once they accept their invite.</p>
            )}
            {message && (
              <p role={submitted ? 'status' : 'alert'} className={`rounded-2xl px-4 py-3 text-sm ring-1 ${submitted ? 'bg-success/10 font-medium text-success ring-success/30' : 'bg-error/10 text-error ring-error/30'}`}>
                {message}
              </p>
            )}
          </div>

          <footer className="shrink-0 border-t border-hairline bg-panel-solid px-5 py-4 sm:px-7" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">Estimated package</p>
                <p className="truncate font-(--font-display) text-xl font-bold tabular-nums">
                  {selectedPackage ? `RWF ${selectedPackage.monthlyPrice.toLocaleString('en-US')}` : 'Custom quote'}
                </p>
              </div>
              <button
                type="submit"
                disabled={disabled || submitted}
                className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-coral px-5 text-[15px] font-bold text-on-inverse transition-transform hover:scale-[1.02] hover:bg-coral-dark disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
              >
                {submitting ? (acceptsPayments ? 'Starting checkout…' : 'Sending…')
                  : submitted ? 'Request sent' : acceptsPayments ? 'Pay and book' : 'Request a quote'}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
