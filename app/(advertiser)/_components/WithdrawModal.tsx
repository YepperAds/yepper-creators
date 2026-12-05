'use client';

import { useState } from 'react';
import { BanknotesIcon, ExclamationTriangleIcon, XMarkIcon, CheckCircleIcon } from "@/app/_components/shared/flaticon-icons";

const fieldLabelClass = 'mb-2 block text-sm font-medium text-on-inverse';
const inputClass =
  'mb-4 w-full rounded-lg border border-[var(--yp-divider)] bg-background px-4 py-3 text-sm text-on-inverse outline-none transition-colors duration-150 placeholder:text-muted focus:border-[var(--yp-accent)] focus:ring-2 focus:ring-[var(--yp-accent)]';

interface WithdrawModalProps {
  open: boolean;
  balance: number;
  currency: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function WithdrawModal({ open, balance, currency, onClose, onSuccess }: WithdrawModalProps) {
  const [amount, setAmount]               = useState('');
  const [bankName, setBankName]           = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName]     = useState('');
  const [country, setCountry]             = useState('');
  const [routingNumber, setRoutingNumber] = useState('');
  const [swiftCode, setSwiftCode]         = useState('');
  const [submitting, setSubmitting]       = useState(false);
  const [error, setError]                 = useState('');
  const [done, setDone]                   = useState(false);

  if (!open) return null;

  const reset = () => {
    setAmount(''); setBankName(''); setAccountNumber(''); setAccountName('');
    setCountry(''); setRoutingNumber(''); setSwiftCode('');
    setError(''); setDone(false);
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async () => {
    const amountNum = parseFloat(amount);
    if (!amountNum || amountNum <= 0) { setError('Enter a valid amount.'); return; }
    if (amountNum > balance) { setError('Amount exceeds available balance.'); return; }
    if (!bankName.trim() || !accountNumber.trim() || !accountName.trim() || !country.trim()) {
      setError('Bank name, account number, account name and country are required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/proxy/api/wallet/withdrawal-request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountNum,
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
          country: country.trim(),
          routingNumber: routingNumber.trim(),
          swiftCode: swiftCode.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to submit withdrawal request');
      setDone(true);
      onSuccess();
    } catch {
      setError("We couldn't submit this withdrawal. Check the details and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inverse p-4">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-lg bg-surface-2">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--yp-divider)] px-5 py-4">
          <div className="flex items-center gap-2">
            <BanknotesIcon className="h-5 w-5 text-muted" />
            <p className="text-lg font-bold text-on-inverse">Withdraw funds</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close withdrawal"
            className="rounded-full p-2 text-muted transition-colors duration-150 hover:bg-surface-3 hover:text-on-inverse focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {done ? (
            <>
              <div className="flex items-start gap-3 mb-6">
                <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                <p className="text-sm text-on-inverse">
                  Withdrawal request submitted. It'll show as Pending until an admin reviews and processes the transfer.
                </p>
              </div>
              <button type="button" onClick={close} className="h-11 w-full rounded-lg bg-surface-3 font-medium text-on-inverse transition-colors duration-150 hover:bg-hover">
                Done
              </button>
            </>
          ) : (
            <>
              <p className="mb-5 text-sm text-muted">
                Available balance: <span className="font-semibold text-on-inverse">{balance.toLocaleString()} {currency}</span>
              </p>

              {error && (
                <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg bg-surface-3 p-3 text-error">
                  <ExclamationTriangleIcon className="h-4 w-4 shrink-0" />
                  <p className="text-sm">{error}</p>
                </div>
              )}

              <label className={fieldLabelClass}>Amount</label>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                type="number"
                min="0"
                max={balance}
                step="0.01"
                placeholder="0.00"
                className={inputClass}
              />

              <label className={fieldLabelClass}>Bank name</label>
              <input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Bank of Kigali"
                className={inputClass}
              />

              <label className={fieldLabelClass}>Account number</label>
              <input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="0000000000"
                className={inputClass}
              />

              <label className={fieldLabelClass}>Account name</label>
              <input
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Account holder name"
                className={inputClass}
              />

              <label className={fieldLabelClass}>Country</label>
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Rwanda"
                className={inputClass}
              />

              <div className="grid grid-cols-2 gap-3 mb-6">
                <div>
                  <label className={fieldLabelClass}>Routing number (optional)</label>
                  <input
                    value={routingNumber}
                    onChange={(e) => setRoutingNumber(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={fieldLabelClass}>SWIFT code (optional)</label>
                  <input
                    value={swiftCode}
                    onChange={(e) => setSwiftCode(e.target.value)}
                    className={`${inputClass} mb-0`}
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button type="button" onClick={close} disabled={submitting} className="h-11 flex-1 rounded-lg bg-surface-3 font-medium text-on-inverse transition-colors duration-150 hover:bg-hover disabled:opacity-60">
                  Cancel
                </button>
                <button type="button" onClick={submit} disabled={submitting} className="h-11 flex-1 rounded-lg bg-[var(--yp-accent)] font-semibold text-on-inverse transition-colors duration-150 hover:bg-[#C73820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)] disabled:opacity-60">
                  {submitting ? 'Submitting…' : error ? 'Try again' : 'Submit request'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
