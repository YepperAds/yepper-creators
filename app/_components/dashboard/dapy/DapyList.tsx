'use client';

import { useCallback, useEffect, useState } from 'react';
import { PlusIcon } from '@/app/_components/shared/flaticon-icons';
import { DAPY_CREATED_EVENT, dapyApi, dapyLink, formatRwf, type DapyDeal } from '@/app/_lib/dapy';
import DapyShareActions from './DapyShareActions';
import { DapyWordmark } from './DapyModal';

const STATUS_STYLE: Record<DapyDeal['status'], string> = {
  open: 'bg-coral/15 text-coral-text',
  paid: 'bg-success/15 text-success',
  cancelled: 'bg-glass-strong text-subtle',
};
const STATUS_LABEL: Record<DapyDeal['status'], string> = { open: 'Waiting for payment', paid: 'Paid', cancelled: 'Cancelled' };

/** The creator's dapYs: listed in the Socials panel's dapY tab. */
export default function DapyList({ onCreate }: { onCreate: () => void }) {
  const [deals, setDeals] = useState<DapyDeal[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    dapyApi.list()
      .then((data) => { setDeals(data); setError(''); })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Could not load your dapYs'));
  }, []);

  useEffect(() => {
    load();
    const onCreated = () => load();
    window.addEventListener(DAPY_CREATED_EVENT, onCreated);
    return () => window.removeEventListener(DAPY_CREATED_EVENT, onCreated);
  }, [load]);

  const cancel = async (deal: DapyDeal) => {
    setBusyId(deal.id);
    try {
      const updated = await dapyApi.cancel(deal.id);
      setDeals((current) => current?.map((item) => (item.id === deal.id ? updated : item)) ?? null);
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : 'Could not cancel this dapY');
    } finally {
      setBusyId(null);
    }
  };

  const earned = (deals ?? []).filter((deal) => deal.status === 'paid').reduce((sum, deal) => sum + deal.creatorAmount, 0);
  const open = (deals ?? []).filter((deal) => deal.status === 'open').length;

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-3xl bg-glass p-5 ring-1 ring-hairline sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-coral/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <DapyWordmark className="text-3xl" />
            <p className="mt-1 max-w-lg text-sm text-subtle">Deals you agreed with clients yourself. Share the link, your client pays on Yepper, and you receive 97%.</p>
          </div>
          <button type="button" onClick={onCreate} className="flex h-11 items-center gap-2 rounded-full bg-coral px-5 text-sm font-bold text-on-inverse shadow-[0_8px_24px_rgba(232,71,43,0.35)] transition-transform hover:scale-[1.03]">
            <PlusIcon className="h-4 w-4" strokeWidth={2.5} /> New dapY
          </button>
        </div>
        {deals && deals.length > 0 && (
          <div className="relative mt-5 grid grid-cols-3 gap-2">
            <Stat label="dapYs" value={String(deals.length)} />
            <Stat label="Waiting for payment" value={String(open)} />
            <Stat label="You earned" value={formatRwf(earned)} />
          </div>
        )}
      </section>

      {error && <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm text-error">{error}</p>}

      {deals === null && !error && (
        <div className="space-y-2" aria-hidden="true">{[0, 1, 2].map((index) => <div key={index} className="h-24 animate-pulse rounded-2xl bg-glass" />)}</div>
      )}

      {deals && deals.length === 0 && (
        <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-hairline px-6 py-12 text-center">
          <p className="font-(--font-display) text-xl font-bold text-main">No dapYs yet</p>
          <p className="mt-1 max-w-sm text-sm text-subtle">Agreed a deal on the phone or in DMs? Turn it into a payment link in seconds.</p>
          <button type="button" onClick={onCreate} className="mt-5 h-11 rounded-full bg-main px-5 text-sm font-bold text-background">Create your first dapY</button>
        </div>
      )}

      {deals && deals.length > 0 && (
        <ul className="space-y-2">
          {deals.map((deal) => (
            <li key={deal.id} className="rounded-2xl bg-glass p-4 ring-1 ring-hairline sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-bold text-main">{deal.name}</h3>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[deal.status]}`}>{STATUS_LABEL[deal.status]}</span>
                  </div>
                  <p className="mt-1 text-sm text-subtle">{deal.items.map((item) => item.name).join(' · ')}</p>
                  <p className="mt-0.5 text-xs text-subtle">Created {new Date(deal.createdAt).toLocaleDateString()}{deal.paidAt ? ` · paid ${new Date(deal.paidAt).toLocaleDateString()}` : ''}</p>
                </div>
                <div className="text-right">
                  <p className="font-(--font-display) text-xl font-bold tabular-nums text-main">{formatRwf(deal.total)}</p>
                  <p className="text-xs text-subtle">you receive <span className="font-semibold text-success">{formatRwf(deal.creatorAmount)}</span></p>
                </div>
              </div>
              {deal.status === 'open' && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
                  <a href={dapyLink(deal.code)} target="_blank" rel="noopener noreferrer" className="truncate text-sm text-subtle underline-offset-4 hover:text-main hover:underline">
                    {dapyLink(deal.code).replace(/^https?:\/\//, '')}
                  </a>
                  <div className="flex items-center gap-2">
                    <DapyShareActions deal={deal} />
                    <button type="button" disabled={busyId === deal.id} onClick={() => void cancel(deal)} className="h-10 rounded-full px-3 text-sm font-semibold text-subtle hover:bg-glass-strong hover:text-main disabled:opacity-50">
                      {busyId === deal.id ? 'Cancelling…' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-panel-solid/60 px-3 py-2.5 ring-1 ring-hairline">
      <p className="text-xs text-subtle">{label}</p>
      <p className="mt-0.5 truncate font-(--font-display) text-lg font-bold tabular-nums text-main">{value}</p>
    </div>
  );
}
