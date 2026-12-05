'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowPathIcon, ArrowUpTrayIcon } from "@/app/_components/shared/flaticon-icons";
import { BanknotesIcon } from "@/app/_components/shared/flaticon-icons";
import WithdrawModal from '../_components/WithdrawModal';
import PanelHeader from '@/app/_components/dashboard/PanelHeader';

interface WalletData {
  balance:          number;
  currency:         string;
  canWithdraw?:     boolean;
  nextWithdrawalAt?: string | null;
}

function formatRemainingTime(ms: number) {
  const totalMinutes = Math.ceil(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

interface Transaction {
  id:         string;
  amount:     number;
  direction:  'in' | 'out';
  created_at: string;
  note?:      string;
}

interface WithdrawalRequestData {
  id:        string;
  amount:    number;
  status:    string;
  createdAt: string;
}

function fmt(n: number) {
  return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs  < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function WalletPage() {
  const [wallet, setWallet]           = useState<WalletData | null>(null);
  const [txns, setTxns]               = useState<Transaction[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState('');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawCountdown, setWithdrawCountdown] = useState('');
  const [pendingWithdrawal, setPendingWithdrawal] = useState<WithdrawalRequestData | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchWallet = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [wRes, tRes, drRes] = await Promise.all([
        fetch('/api/proxy/api/wallet',                     { credentials: 'include', cache: 'no-store' }),
        fetch('/api/proxy/api/wallet/transactions',        { credentials: 'include', cache: 'no-store' }),
        fetch('/api/proxy/api/wallet/withdrawal-requests', { credentials: 'include', cache: 'no-store' }),
      ]);

      if (wRes.ok) {
        const json = await wRes.json().catch(() => ({}));
        setWallet(json.data ?? json);
      }
      if (tRes.ok) {
        const json = await tRes.json().catch(() => ({}));
        setTxns(Array.isArray(json.data) ? json.data : []);
      }
      if (drRes.ok) {
        const json = await drRes.json().catch(() => ({}));
        const list: WithdrawalRequestData[] = Array.isArray(json.data) ? json.data : [];
        setPendingWithdrawal(list.find((w) => w.status === 'pending') ?? null);
      }
    } catch {
      setError('Could not load wallet data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const cancelPendingWithdrawal = async () => {
    if (!pendingWithdrawal) return;
    setCancelling(true);
    try {
      await fetch(`/api/proxy/api/wallet/withdrawal-request/${pendingWithdrawal.id}/cancel`, {
        method: 'PATCH',
        credentials: 'include',
      });
      await fetchWallet();
    } catch {
      setError("We couldn't cancel the withdrawal. Try again or refresh the wallet.");
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => { fetchWallet(); }, [fetchWallet]);

  useEffect(() => {
    if (!wallet?.nextWithdrawalAt) {
      setWithdrawCountdown('');
      return;
    }

    const update = () => {
      const remainingMs = new Date(wallet.nextWithdrawalAt as string).getTime() - Date.now();
      setWithdrawCountdown(remainingMs > 0 ? formatRemainingTime(remainingMs) : '');
    };

    update();
    const interval = setInterval(update, 60000);
    return () => clearInterval(interval);
  }, [wallet]);

  const currency = wallet?.currency ?? 'RWF';
  const balance  = wallet?.balance  ?? 0;
  const canWithdraw = Boolean(wallet?.canWithdraw) && balance > 0 && !pendingWithdrawal;
  const retryCancellation = error.startsWith("We couldn't cancel");

  return (
    <div>

      <PanelHeader
        title="Yepper Wallet"
        subtitle="Your centralized earnings and balance."
        align="left"
        action={
          <button
            onClick={retryCancellation ? cancelPendingWithdrawal : fetchWallet}
            disabled={loading}
            className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-[var(--yp-divider)] bg-surface-2 px-4 py-2 text-sm font-medium text-on-inverse transition-colors duration-150 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)] disabled:opacity-50"
          >
            <ArrowPathIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {retryCancellation ? 'Try again' : 'Refresh'}
          </button>
        }
      />

      {error && (
        <div role="alert" className="mb-6 flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3 text-sm text-error">
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchWallet}
            className="shrink-0 font-semibold text-on-inverse underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)]"
          >
            Refresh
          </button>
        </div>
      )}

      {pendingWithdrawal && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
          <p className="text-sm text-warning">
            Withdrawal of <span className="font-semibold">{fmt(pendingWithdrawal.amount)} {currency}</span> pending since{' '}
            {new Date(pendingWithdrawal.createdAt).toLocaleString()}, awaiting admin review.
          </p>
          <button
            onClick={cancelPendingWithdrawal}
            disabled={cancelling}
            className="ml-4 shrink-0 text-sm font-semibold text-warning underline underline-offset-2 transition-opacity duration-150 hover:opacity-80 disabled:opacity-50"
          >
            {cancelling ? 'Cancelling…' : 'Cancel'}
          </button>
        </div>
      )}

      {/* Balance card */}
      <div className="mb-6 rounded-lg bg-surface-2 p-5 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface-3">
            <BanknotesIcon className="h-6 w-6 text-muted" />
          </div>
          <div>
            <p className="text-sm font-medium text-muted">Available balance</p>
            {loading ? (
              <div className="mt-2 h-8 w-36 animate-pulse rounded-lg bg-surface-3" aria-label="Loading balance" />
            ) : (
              <p className="mt-1 text-3xl font-bold tabular-nums text-on-inverse">
                {fmt(balance)} <span className="text-lg font-medium text-muted">{currency}</span>
              </p>
            )}
          </div>
        </div>

        <button
          onClick={() => setWithdrawOpen(true)}
          disabled={!canWithdraw}
          className="flex min-h-11 items-center gap-2 rounded-lg bg-[var(--yp-accent)] px-5 py-2.5 text-sm font-semibold text-on-inverse transition-colors duration-150 hover:bg-[#C73820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--yp-surface)] disabled:cursor-not-allowed disabled:opacity-40"
          title={
            pendingWithdrawal
              ? 'You already have a pending withdrawal request'
              : withdrawCountdown
              ? `Next withdrawal available in ${withdrawCountdown}`
              : undefined
          }
        >
          <ArrowUpTrayIcon className="w-4 h-4" />
          Withdraw
          {withdrawCountdown && (
            <span className="ml-1 rounded-full bg-inverse px-2 py-1 text-xs font-semibold">{withdrawCountdown}</span>
          )}
        </button>
      </div>

      {/* Transactions */}
      <div className="overflow-hidden rounded-lg bg-surface-2">
        <div className="border-b border-[var(--yp-divider)] px-4 py-4 sm:px-6">
          <h2 className="text-lg font-bold text-on-inverse">Recent transactions</h2>
        </div>

        {loading ? (
          <div className="divide-y divide-[var(--yp-divider)]">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-4 sm:px-6">
                <div className="h-4 w-32 animate-pulse rounded bg-surface-3" />
                <div className="h-4 w-20 animate-pulse rounded bg-surface-3" />
              </div>
            ))}
          </div>
        ) : txns.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <BanknotesIcon className="mx-auto mb-3 h-10 w-10 text-muted" />
            <p className="text-sm text-muted">No transactions yet.</p>
            <p className="mt-1 text-sm text-muted">Earnings from ads and campaigns will appear here.</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--yp-divider)]">
            {txns.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
                <div>
                  <p className="text-sm font-medium text-on-inverse">
                    {tx.note ?? (tx.direction === 'in' ? 'Earnings' : 'Withdrawal')}
                  </p>
                  <p className="mt-1 text-sm text-muted">{relativeTime(tx.created_at)}</p>
                </div>
                <span className={`shrink-0 text-sm font-bold tabular-nums ${tx.direction === 'in' ? 'text-success' : 'text-on-inverse'}`}>
                  {tx.direction === 'in' ? '+' : '-'}{fmt(tx.amount)} {currency}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <WithdrawModal
        open={withdrawOpen}
        balance={balance}
        currency={currency}
        onClose={() => setWithdrawOpen(false)}
        onSuccess={fetchWallet}
      />

    </div>
  );
}
