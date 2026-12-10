'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, XMarkIcon } from '@/app/_components/shared/flaticon-icons';
import {
  DAPY_CREATED_EVENT,
  DAPY_FEE_RATE,
  DAPY_PACKAGES,
  dapyApi,
  digitsOnly,
  formatDigits,
  formatRwf,
  type DapyDeal,
  type DapyPackageCode,
} from '@/app/_lib/dapy';
import DapyShareActions from './DapyShareActions';

type Row = { selected: boolean; price: string };

const emptyRows = () => Object.fromEntries(DAPY_PACKAGES.map((item) => [item.code, { selected: true, price: '' }])) as Record<DapyPackageCode, Row>;

export function DapyWordmark({ className = '' }: { className?: string }) {
  return <span className={`font-(--font-display) font-extrabold tracking-tight ${className}`}>dap<span className="text-coral-text">Y</span></span>;
}

/**
 * Create a dapY: a deal the creator agreed with a client themselves. Name it,
 * untick packages you didn't discuss, fill in the agreed prices, then share
 * the payment link. Yepper keeps 3% of the total.
 */
export default function DapyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [rows, setRows] = useState<Record<DapyPackageCode, Row>>(emptyRows);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<DapyDeal | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selected = DAPY_PACKAGES.filter((item) => rows[item.code].selected);
  const total = selected.reduce((sum, item) => sum + (Number(digitsOnly(rows[item.code].price)) || 0), 0);
  const fee = Math.round(total * DAPY_FEE_RATE);
  const missingPrice = selected.some((item) => !(Number(digitsOnly(rows[item.code].price)) > 0));
  const canSubmit = name.trim().length > 0 && selected.length > 0 && !missingPrice && !busy;

  const reset = () => { setName(''); setRows(emptyRows()); setError(''); setCreated(null); };
  const close = () => { reset(); onClose(); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const deal = await dapyApi.create({
        name: name.trim(),
        items: selected.map((item) => ({ code: item.code, price: Number(digitsOnly(rows[item.code].price)) })),
      });
      setCreated(deal);
      window.dispatchEvent(new CustomEvent(DAPY_CREATED_EVENT, { detail: deal }));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not create this dapY');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Create a dapY">
      <button type="button" aria-label="Close" onClick={close} className="yp-fade-in absolute inset-0 cursor-default bg-black/65 backdrop-blur-sm" />
      <section className="yp-drawer-in relative flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-panel-solid text-main shadow-2xl ring-1 ring-hairline sm:rounded-3xl">
        <header className="shrink-0 px-6 pb-4 pt-6" style={{ backgroundImage: 'linear-gradient(160deg, color-mix(in srgb, var(--yp-accent) 35%, transparent), transparent 80%)' }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <DapyWordmark className="text-3xl" />
              <p className="mt-1 text-sm text-subtle">
                {created ? 'Your deal is ready. Send it to your client.' : 'A deal you agreed with a client yourself. Yepper only keeps 3% of the total.'}
              </p>
            </div>
            <button type="button" onClick={close} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/25 text-[#fff] hover:bg-black/40">
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        </header>

        {created ? (
          <div className="space-y-5 overflow-y-auto px-6 pb-6">
            <div className="rounded-2xl bg-glass p-4 ring-1 ring-hairline">
              <p className="text-[15px] font-bold">{created.name}</p>
              <ul className="mt-2 space-y-1 text-sm text-subtle">
                {created.items.map((item) => (
                  <li key={item.code} className="flex justify-between gap-3"><span>{item.name}</span><span className="tabular-nums text-main">{formatRwf(item.price)}</span></li>
                ))}
              </ul>
              <div className="mt-3 flex justify-between border-t border-hairline pt-3 text-sm">
                <span className="font-semibold">Client pays</span>
                <span className="font-bold tabular-nums">{formatRwf(created.total)}</span>
              </div>
              <div className="mt-1 flex justify-between text-sm text-subtle">
                <span>You receive (after Yepper&apos;s 3%)</span>
                <span className="font-semibold tabular-nums text-success">{formatRwf(created.creatorAmount)}</span>
              </div>
            </div>
            <DapyShareActions deal={created} size="lg" />
            <button type="button" onClick={reset} className="h-11 w-full rounded-full bg-glass text-sm font-bold ring-1 ring-hairline hover:bg-glass-strong">
              Create another dapY
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 pb-4">
              <label className="block text-sm font-semibold">
                Name this dapY
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Kigali Coffee launch week"
                  className="mt-1.5 h-12 w-full rounded-xl bg-glass px-4 text-[15px] font-normal outline-none ring-1 ring-hairline placeholder:text-subtle focus:ring-2 focus:ring-coral"
                />
              </label>

              <fieldset>
                <legend className="text-sm font-semibold">Packages you agreed on</legend>
                <p className="mt-0.5 text-xs text-subtle">Untick what you didn&apos;t discuss, then enter the agreed price for each.</p>
                <div className="mt-3 space-y-2">
                  {DAPY_PACKAGES.map((item) => {
                    const row = rows[item.code];
                    return (
                      <div key={item.code} className={`flex items-center gap-3 rounded-2xl p-3 transition-colors ${row.selected ? 'bg-glass ring-1 ring-hairline' : 'opacity-55'}`}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={row.selected}
                          aria-label={`Include ${item.name}`}
                          onClick={() => setRows((current) => ({ ...current, [item.code]: { ...current[item.code], selected: !current[item.code].selected } }))}
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${row.selected ? 'border-coral bg-coral text-on-inverse' : 'border-subtle'}`}
                        >
                          {row.selected && <CheckIcon className="h-4 w-4" strokeWidth={3} />}
                        </button>
                        <span className="min-w-0 flex-1 text-sm font-semibold">{item.name}</span>
                        <label className={`flex h-11 w-40 shrink-0 items-center gap-1.5 rounded-xl bg-panel-solid px-3 ring-1 ring-hairline focus-within:ring-2 focus-within:ring-coral ${row.selected ? '' : 'pointer-events-none'}`}>
                          <span className="text-xs font-semibold text-subtle">RWF</span>
                          <input
                            inputMode="numeric"
                            pattern="[0-9,]*"
                            autoComplete="off"
                            disabled={!row.selected}
                            value={row.price}
                            onChange={(event) => setRows((current) => ({ ...current, [item.code]: { ...current[item.code], price: formatDigits(event.target.value) } }))}
                            placeholder="0"
                            aria-label={`${item.name} agreed price`}
                            className="min-w-0 flex-1 bg-transparent text-right text-[15px] font-bold tabular-nums outline-none placeholder:text-subtle/60"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
              {error && <p role="alert" className="rounded-xl bg-error/10 px-3 py-2 text-sm text-error">{error}</p>}
            </div>

            <footer className="shrink-0 border-t border-hairline px-6 py-4" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
              <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-glass px-2 py-2"><p className="text-subtle">Client pays</p><p className="mt-0.5 text-sm font-bold tabular-nums">{formatRwf(total)}</p></div>
                <div className="rounded-xl bg-glass px-2 py-2"><p className="text-subtle">Yepper 3%</p><p className="mt-0.5 text-sm font-bold tabular-nums">{formatRwf(fee)}</p></div>
                <div className="rounded-xl bg-success/10 px-2 py-2"><p className="text-subtle">You receive</p><p className="mt-0.5 text-sm font-bold tabular-nums text-success">{formatRwf(total - fee)}</p></div>
              </div>
              <button type="submit" disabled={!canSubmit} className="h-12 w-full rounded-full bg-coral text-[15px] font-bold text-on-inverse shadow-[0_10px_28px_rgba(232,71,43,0.35)] transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none">
                {busy ? 'Creating…' : !name.trim() ? 'Name your dapY' : selected.length === 0 ? 'Pick at least one package' : missingPrice ? 'Enter a price for each package' : 'Create dapY & get link'}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}
