'use client';

import { useCallback, useEffect, useState } from 'react';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

interface QuoteSettings {
  base_production_fee: number;
  cameraman_included: boolean;
  transportation_included: boolean;
  editing_included: boolean;
  geographic_coverage: string[];
  out_of_coverage_fee: number;
}

interface CustomQuote {
  id: number;
  platform: string;
  service_type: string;
  business_name: string | null;
  business_location: string;
  contact_phone: string | null;
  location_latitude: number | null;
  location_longitude: number | null;
  preferred_dates: string;
  brief: string;
  destination_url: string | null;
  google_maps_link: string | null;
  cameraman_included: boolean | null;
  editing_included: boolean | null;
  creator_amount: number | null;
  transport_included: boolean | null;
  transport_amount: number;
  creator_share: number | null;
  advertiser_total: number | null;
  yepper_earnings: number | null;
  status: string;
  expires_at: string | null;
  creator_name: string | null;
  advertiser_name: string | null;
}

const emptySettings: QuoteSettings = {
  base_production_fee: 0,
  cameraman_included: false,
  transportation_included: false,
  editing_included: true,
  geographic_coverage: [],
  out_of_coverage_fee: 0,
};

function authHeaders(json = false): HeadersInit {
  const token = getToken();
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function postAction(path: string, body?: Record<string, unknown>) {
  const response = await fetch(`${BACKEND_URL}/api/social/custom-quotes/${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(true),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) throw new Error(result.message || 'Could not update custom quote');
  return result;
}

function amount(value: number | null | undefined) {
  return Number(value || 0).toLocaleString();
}

export default function CustomQuoteDashboard() {
  const [settings, setSettings] = useState<QuoteSettings>(emptySettings);
  const [coverageText, setCoverageText] = useState('');
  const [creatorQuotes, setCreatorQuotes] = useState<CustomQuote[]>([]);
  const [advertiserQuotes, setAdvertiserQuotes] = useState<CustomQuote[]>([]);
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [transportAmounts, setTransportAmounts] = useState<Record<number, string>>({});
  const [transportIncluded, setTransportIncluded] = useState<Record<number, boolean>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [settingsResponse, creatorResponse, advertiserResponse] = await Promise.all([
      fetch(`${BACKEND_URL}/api/social/custom-quotes/settings`, { credentials: 'include', headers: authHeaders(), cache: 'no-store' }),
      fetch(`${BACKEND_URL}/api/social/custom-quotes/creator`, { credentials: 'include', headers: authHeaders(), cache: 'no-store' }),
      fetch(`${BACKEND_URL}/api/social/custom-quotes/advertiser`, { credentials: 'include', headers: authHeaders(), cache: 'no-store' }),
    ]);
    const [settingsJson, creatorJson, advertiserJson] = await Promise.all([
      settingsResponse.json().catch(() => ({})),
      creatorResponse.json().catch(() => ({})),
      advertiserResponse.json().catch(() => ({})),
    ]);
    if (settingsResponse.ok && settingsJson.success) {
      setSettings({ ...emptySettings, ...settingsJson.data });
      setCoverageText((settingsJson.data.geographic_coverage || []).join(', '));
    }
    if (creatorResponse.ok && creatorJson.success) setCreatorQuotes(creatorJson.data || []);
    if (advertiserResponse.ok && advertiserJson.success) setAdvertiserQuotes(advertiserJson.data || []);
  }, []);

  useEffect(() => {
    load().catch((error) => setMessage(error instanceof Error ? error.message : 'Could not load custom quotes'));
  }, [load]);

  useEffect(() => {
    setAmounts((current) => {
      const next = { ...current };
      for (const quote of creatorQuotes) {
        if (quote.status !== 'requested' || next[quote.id] !== undefined) continue;
        const location = quote.business_location.toLowerCase();
        const outsideCoverage = settings.geographic_coverage.length > 0
          && !settings.geographic_coverage.some((area) => location.includes(area.toLowerCase()));
        next[quote.id] = String(
          Number(settings.base_production_fee)
          + (outsideCoverage ? Number(settings.out_of_coverage_fee) : 0)
        );
      }
      return next;
    });
    setTransportIncluded((current) => {
      const next = { ...current };
      for (const quote of creatorQuotes) {
        if (quote.status === 'requested' && next[quote.id] === undefined) {
          next[quote.id] = Boolean(settings.transportation_included);
        }
      }
      return next;
    });
  }, [creatorQuotes, settings]);

  const run = async (action: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
      await load();
      setMessage(successMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update custom quote');
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = () => run(async () => {
    const response = await fetch(`${BACKEND_URL}/api/social/custom-quotes/settings`, {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders(true),
      body: JSON.stringify({
        ...settings,
        geographic_coverage: coverageText.split(',').map((area) => area.trim()).filter(Boolean),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.message || 'Could not save your production preferences');
  }, 'Production preferences saved.');

  const submitCreatorQuote = (quote: CustomQuote) => run(
    () => postAction(`${quote.id}/quote`, {
      creator_amount: amounts[quote.id],
      transport_included: Boolean(transportIncluded[quote.id]),
      transport_amount: transportAmounts[quote.id] || 0,
    }),
    'Quote sent to advertiser.',
  );

  const updateStatus = (id: number, status: 'accept' | 'decline' | 'posted' | 'complete') => {
    const success = {
      accept: 'Quote accepted. Payment is now available.',
      decline: 'Quote declined.',
      posted: 'Quote marked as posted.',
      complete: 'Custom service marked as complete.',
    }[status];
    return run(() => postAction(`${id}/${status}`), success);
  };

  const pay = async (id: number) => {
    setBusy(true);
    setMessage('');
    try {
      const result = await postAction(`${id}/pay`);
      if (result.data?.paymentUrl) window.location.href = result.data.paymentUrl;
      else throw new Error('Payment provider did not return a checkout link');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not start payment');
      setBusy(false);
    }
  };

  return (
    <section className="mb-6 rounded-2xl border border-border bg-surface-1 p-4 sm:p-5">
      <h2 className="text-base font-bold text-main">Custom production quotes</h2>
      <p className="mt-1 text-sm text-muted">Agree on location-based filming, event coverage, and other services outside fixed packages.</p>
      {message && <p role="status" className="mt-3 text-sm text-coral-text">{message}</p>}

      <details className="mt-4 rounded-xl bg-background p-4">
        <summary className="cursor-pointer text-sm font-semibold text-main">Production preferences</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-muted">Suggested base production fee (RWF)
            <input type="number" min="0" value={settings.base_production_fee} onChange={(event) => setSettings({ ...settings, base_production_fee: Number(event.target.value) })} className="mt-1 block w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-main" />
          </label>
          <label className="text-xs font-medium text-muted">Out-of-area fee (RWF)
            <input type="number" min="0" value={settings.out_of_coverage_fee} onChange={(event) => setSettings({ ...settings, out_of_coverage_fee: Number(event.target.value) })} className="mt-1 block w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-main" />
          </label>
          <label className="text-xs font-medium text-muted sm:col-span-2">Geographic coverage (comma-separated)
            <input value={coverageText} onChange={(event) => setCoverageText(event.target.value)} placeholder="Kigali, Musanze, Huye" className="mt-1 block w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-main placeholder:text-muted" />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-sm text-main">
          {([
            ['cameraman_included', 'Cameraman included'],
            ['transportation_included', 'Transportation included'],
            ['editing_included', 'Editing included'],
          ] as const).map(([field, label]) => (
            <label key={field} className="inline-flex items-center gap-2">
              <input type="checkbox" checked={settings[field]} onChange={(event) => setSettings({ ...settings, [field]: event.target.checked })} />
              {label}
            </label>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={saveSettings} className="mt-4 rounded-lg bg-coral px-4 py-2 text-sm font-semibold text-main disabled:opacity-50">Save preferences</button>
      </details>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-main">Creator requests</h3>
          {creatorQuotes.length === 0 && <p className="text-sm text-muted">No custom quote requests yet.</p>}
          {creatorQuotes.map((quote) => (
            <article key={quote.id} className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-start justify-between gap-3">
                <h4 className="text-sm font-semibold text-main">{quote.business_name || quote.advertiser_name || 'Advertiser'} · {quote.service_type.replaceAll('_', ' ')}</h4>
                <span className="shrink-0 rounded-full bg-surface-2 px-2 py-1 text-xs capitalize text-muted">{quote.status}</span>
              </div>
              <p className="mt-2 text-xs text-muted">{quote.business_location} · {quote.preferred_dates}</p>
              {quote.contact_phone && <a className="mt-2 inline-block text-sm font-medium text-coral-text underline" href={`tel:${quote.contact_phone}`}>{quote.contact_phone}</a>}
              {quote.google_maps_link && <a className="mt-1 inline-block text-xs text-coral-text underline" href={quote.google_maps_link} target="_blank" rel="noreferrer">Open Google Maps location</a>}
              {quote.status !== 'requested' && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="rounded-full bg-surface-2 px-2 py-1 text-xs text-main">Cameraman: {quote.cameraman_included ? 'included' : 'not included'}</span>
                  <span className="rounded-full bg-surface-2 px-2 py-1 text-xs text-main">Transport: {quote.transport_included ? 'included' : 'not included'}</span>
                  <span className="rounded-full bg-surface-2 px-2 py-1 text-xs text-main">Editing: {quote.editing_included ? 'included' : 'not included'}</span>
                </div>
              )}
              {quote.location_latitude != null && quote.location_longitude != null && <a className="mt-1 inline-block text-xs text-coral-text underline" href={`https://www.google.com/maps?q=${quote.location_latitude},${quote.location_longitude}`} target="_blank" rel="noreferrer">Open location pin</a>}
              {quote.google_maps_link && <a className="mt-1 inline-block text-xs text-coral-text underline" href={quote.google_maps_link} target="_blank" rel="noreferrer">Open Google Maps location</a>}
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{quote.brief}</p>
              {quote.destination_url && <a className="mt-2 inline-block text-xs text-coral-text underline" href={quote.destination_url} target="_blank" rel="noreferrer">Destination link</a>}
              {quote.status === 'requested' && (
                <div className="mt-3 space-y-2">
                  <label className="block text-xs text-muted">Your fee (RWF, amount you receive)
                    <input type="number" min="1" value={amounts[quote.id] || ''} onChange={(event) => setAmounts({ ...amounts, [quote.id]: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-main" />
                  </label>
                  <p className="text-xs text-muted">
                    Pre-filled from: base production fee
                    {settings.geographic_coverage.length > 0
                      && !settings.geographic_coverage.some((area) => quote.business_location.toLowerCase().includes(area.toLowerCase()))
                      ? ` + out-of-area fee (RWF ${amount(settings.out_of_coverage_fee)})`
                      : ''}
                  </p>
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <input type="checkbox" checked={Boolean(transportIncluded[quote.id])} onChange={(event) => setTransportIncluded({ ...transportIncluded, [quote.id]: event.target.checked })} />
                    Transport included in my fee
                  </label>
                  <p className="text-xs text-muted">
                    {settings.transportation_included
                      ? 'No separate transport fee: transportation is included in your preferences.'
                      : 'Transport is not included in your preferences; add the transport amount if needed.'}
                  </p>
                  {!transportIncluded[quote.id] && <label className="block text-xs text-muted">Separate transport fee (RWF)
                    <input type="number" min="0" value={transportAmounts[quote.id] || ''} onChange={(event) => setTransportAmounts({ ...transportAmounts, [quote.id]: event.target.value })} className="mt-1 block w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-main" />
                  </label>}
                  <p className="text-xs text-muted">Advertiser total includes the Yepper share. Separate transport is added once to your receive amount.</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={busy || !amounts[quote.id]} onClick={() => submitCreatorQuote(quote)} className="rounded-lg bg-coral px-3 py-2 text-xs font-semibold text-main disabled:opacity-50">Send quote</button>
                    <button type="button" disabled={busy} onClick={() => updateStatus(quote.id, 'decline')} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-main disabled:opacity-50">Decline</button>
                  </div>
                </div>
              )}
              {['quoted', 'accepted', 'paid', 'posted', 'completed'].includes(quote.status) && (
                <div className="mt-3 space-y-1 text-xs text-muted">
                  <p>Creator receives: RWF {amount(Number(quote.creator_amount) + Number(quote.transport_amount))}</p>
                  <p>Advertiser pays: RWF {amount(quote.advertiser_total)}</p>
                  <p>Yepper earnings: RWF {amount(quote.yepper_earnings)}</p>
                </div>
              )}
              {quote.status === 'paid' && <button type="button" disabled={busy} onClick={() => updateStatus(quote.id, 'posted')} className="mt-3 rounded-lg bg-coral px-3 py-2 text-xs font-semibold text-main disabled:opacity-50">Mark as posted</button>}
            </article>
          ))}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-bold text-main">Your quote requests</h3>
          {advertiserQuotes.length === 0 && <p className="text-sm text-muted">Custom quote requests you send will show here.</p>}
          {advertiserQuotes.map((quote) => (
            <article key={quote.id} className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-start justify-between gap-3">
                <h4 className="text-sm font-semibold text-main">{quote.creator_name || 'Creator'} · {quote.service_type.replaceAll('_', ' ')}</h4>
                <span className="shrink-0 rounded-full bg-surface-2 px-2 py-1 text-xs capitalize text-muted">{quote.status}</span>
              </div>
              <p className="mt-2 text-xs text-muted">{quote.business_location} · {quote.preferred_dates}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{quote.brief}</p>
              {quote.status === 'quoted' && (
                <>
                  <div className="mt-3 space-y-1 text-xs text-muted">
                    <p>Creator receives: RWF {amount(Number(quote.creator_amount) + Number(quote.transport_amount))}</p>
                    <p>Yepper earnings: RWF {amount(quote.yepper_earnings)}</p>
                    <p className="font-semibold text-main">Total to pay: RWF {amount(quote.advertiser_total)}</p>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy} onClick={() => updateStatus(quote.id, 'accept')} className="rounded-lg bg-coral px-3 py-2 text-xs font-semibold text-main disabled:opacity-50">Accept quote</button>
                    <button type="button" disabled={busy} onClick={() => updateStatus(quote.id, 'decline')} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-main disabled:opacity-50">Decline</button>
                  </div>
                </>
              )}
              {quote.status === 'accepted' && <button type="button" disabled={busy} onClick={() => pay(quote.id)} className="mt-3 rounded-lg bg-coral px-3 py-2 text-xs font-semibold text-main disabled:opacity-50">Pay RWF {amount(quote.advertiser_total)}</button>}
              {quote.status === 'posted' && <button type="button" disabled={busy} onClick={() => updateStatus(quote.id, 'complete')} className="mt-3 rounded-lg bg-coral px-3 py-2 text-xs font-semibold text-main disabled:opacity-50">Confirm complete</button>}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
