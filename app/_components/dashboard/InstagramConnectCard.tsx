'use client';

// ⏸ PAUSED: not rendered anywhere (its render in connect-accounts/page.tsx is
// commented out). Kept intact so Instagram connect can be restored later.

import { useCallback, useEffect, useState } from 'react';
import { ArrowPathIcon, CheckBadgeIcon, ExclamationTriangleIcon, ExternalLink, PlusIcon } from '@/app/_components/shared/flaticon-icons';

// Instagram connect card (local testing; shown only when
// NEXT_PUBLIC_INSTAGRAM_CONNECT_ENABLED=true). Talks to
// backend/creators/controllers/instagramConnectController.js.

interface InstagramStatus {
  connected: boolean;
  needsReconnect?: boolean;
  username?: string;
  profileUrl?: string;
  avatar?: string | null;
  followers?: number;
  mediaCount?: number;
  tier?: string;
  connectedAt?: string;
  refreshedAt?: string | null;
  media?: Array<{ caption: string; likes: number; publishedAt: string | null; thumbnail: string | null; permalink: string | null }>;
}

// Friendly copy for every error the connect flow can return. No raw errors.
const ERROR_COPY: Record<string, string> = {
  instagram_cancelled: 'Instagram connection was cancelled. Nothing was changed.',
  instagram_denied: 'Instagram access wasn’t granted. Please allow access to connect.',
  instagram_not_professional: 'We couldn’t find an Instagram Business or Creator account. Personal accounts can’t connect. Switch to a professional account in the Instagram app, link it to your Facebook Page, then try again.',
  instagram_session_expired: 'That connection attempt expired. Please try again.',
  instagram_token_error: 'Instagram didn’t accept the login. Please try again.',
  instagram_disabled: 'Instagram connect isn’t available yet.',
  instagram_failed: 'Something went wrong while connecting Instagram. Please try again.',
};

const compact = (value = 0) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

async function call(path: string, init?: RequestInit) {
  const response = await fetch(`/api/proxy/api/social/instagram${path}`, { credentials: 'include', cache: 'no-store', ...init });
  const json = await response.json().catch(() => ({}));
  return { ok: response.ok && json?.success, status: response.status, json };
}

function InstagramGlyph({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function InstagramConnectCard({ creatorId }: { creatorId: string | null }) {
  const [status, setStatus] = useState<InstagramStatus | null>(null);
  const [busy, setBusy] = useState<'connect' | 'refresh' | 'disconnect' | null>(null);
  const [message, setMessage] = useState('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const load = useCallback(async () => {
    const result = await call('/status');
    if (result.ok) setStatus(result.json.data);
    else setMessage('We couldn’t load your Instagram connection. Please refresh the page.');
  }, []);

  useEffect(() => {
    let cancelled = false;
    call('/status').then((result) => {
      if (cancelled) return;
      if (result.ok) setStatus(result.json.data);
      else setMessage('We couldn’t load your Instagram connection. Please refresh the page.');
    });
    return () => { cancelled = true; };
  }, []);

  const connect = async () => {
    setMessage('');
    if (!creatorId) { setMessage('Your session expired. Refresh the page and try again.'); return; }
    setBusy('connect');
    try {
      const response = await fetch(`/api/proxy/connect/instagram?user_uuid=${encodeURIComponent(creatorId)}`, { credentials: 'include', cache: 'no-store' });
      const json = await response.json().catch(() => ({}));
      if (!json?.success || !json.url) {
        setMessage(json?.message || 'Instagram connect isn’t configured yet.');
        setBusy(null);
        return;
      }
      const popup = window.open(json.url, 'instagram-connect', 'width=600,height=760');
      if (!popup) { window.location.href = json.url; return; }

      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin || event.data?.type !== 'oauth_callback') return;
        window.removeEventListener('message', onMessage);
        window.clearInterval(watcher);
        setBusy(null);
        if (event.data.success) { setMessage(''); void load(); }
        else setMessage(ERROR_COPY[event.data.error] || ERROR_COPY.instagram_failed);
      };
      window.addEventListener('message', onMessage);
      const watcher = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(watcher);
          window.removeEventListener('message', onMessage);
          setBusy(null);
          void load();
        }
      }, 700);
    } catch {
      setMessage(ERROR_COPY.instagram_failed);
      setBusy(null);
    }
  };

  const refresh = async () => {
    setBusy('refresh');
    setMessage('');
    const result = await call('/refresh', { method: 'POST' });
    if (result.ok) setStatus(result.json.data);
    else if (result.json?.reconnect) await load();
    else setMessage(result.json?.message || 'Instagram didn’t respond. Try again in a moment.');
    setBusy(null);
  };

  const disconnect = async () => {
    setBusy('disconnect');
    const result = await call('/disconnect', { method: 'POST' });
    if (result.ok) { setStatus({ connected: false }); setConfirmDisconnect(false); }
    else setMessage('Could not disconnect Instagram. Please try again.');
    setBusy(null);
  };

  const gradient = 'linear-gradient(135deg, #F58529 0%, #DD2A7B 45%, #8134AF 75%, #515BD4 100%)';

  return (
    <section className="overflow-hidden rounded-3xl bg-glass ring-1 ring-hairline">
      <div className="h-1.5" style={{ backgroundImage: gradient }} />
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl text-[#fff]" style={{ backgroundImage: gradient }}>
              <InstagramGlyph />
            </span>
            <div>
              <h2 className="text-lg font-bold text-main">Instagram</h2>
              <p className="text-sm text-subtle">Business or Creator accounts</p>
            </div>
          </div>
          <span className="rounded-full bg-warning/15 px-2.5 py-1 text-[11px] font-bold text-warning">Testing</span>
        </div>

        {status === null && !message && <div className="mt-5 h-24 animate-pulse rounded-2xl bg-glass" aria-hidden="true" />}

        {status && !status.connected && (
          <div className="mt-5 flex flex-col items-start gap-4 rounded-2xl border-2 border-dashed border-hairline p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-subtle">Connect your Instagram professional account to show your audience and recent posts to brands.</p>
            <button type="button" disabled={busy === 'connect'} onClick={() => void connect()} className="flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-sm font-bold text-[#fff] transition-transform hover:scale-[1.03] disabled:opacity-60" style={{ backgroundImage: gradient }}>
              <PlusIcon className="h-4 w-4" strokeWidth={2.5} /> {busy === 'connect' ? 'Waiting for Instagram…' : 'Connect Instagram'}
            </button>
          </div>
        )}

        {status?.connected && (
          <div className="mt-5 space-y-4">
            {status.needsReconnect && (
              <div className="flex flex-col gap-3 rounded-2xl bg-warning/10 p-4 ring-1 ring-warning/30 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-sm text-main"><ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> Instagram access expired. Reconnect to keep your stats up to date.</p>
                <button type="button" disabled={busy === 'connect'} onClick={() => void connect()} className="h-10 shrink-0 rounded-full bg-main px-4 text-sm font-bold text-background disabled:opacity-60">
                  {busy === 'connect' ? 'Waiting…' : 'Reconnect'}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <span className="rounded-full p-[3px]" style={{ backgroundImage: gradient }}>
                <span className="block h-16 w-16 overflow-hidden rounded-full bg-panel-solid ring-2 ring-panel-solid">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {status.avatar ? <img src={status.avatar} alt="" className="h-full w-full object-cover" /> : null}
                </span>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <a href={status.profileUrl} target="_blank" rel="noopener noreferrer" className="truncate text-lg font-bold text-main hover:underline">@{status.username}</a>
                  {!status.needsReconnect && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue/15 px-2 py-0.5 text-[11px] font-bold text-blue"><CheckBadgeIcon className="h-3.5 w-3.5" /> Verified</span>
                  )}
                  {status.tier && <span className="rounded-full bg-glass-strong px-2 py-0.5 text-[11px] font-bold text-subtle">{status.tier} tier</span>}
                </div>
                <p className="mt-1 text-sm text-subtle">
                  <strong className="text-main">{compact(status.followers)}</strong> followers · <strong className="text-main">{compact(status.mediaCount)}</strong> posts
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" disabled={busy !== null || status.needsReconnect} onClick={() => void refresh()} className="flex h-10 items-center gap-1.5 rounded-full bg-glass-strong px-4 text-sm font-semibold text-main hover:bg-hover disabled:opacity-50">
                  <ArrowPathIcon className={`h-4 w-4 ${busy === 'refresh' ? 'animate-spin' : ''}`} /> Refresh
                </button>
                <button type="button" disabled={busy !== null} onClick={() => setConfirmDisconnect(true)} className="h-10 rounded-full px-4 text-sm font-semibold text-error hover:bg-error/10 disabled:opacity-50">
                  Disconnect
                </button>
              </div>
            </div>

            {status.media && status.media.length > 0 ? (
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-9">
                {status.media.map((item, index) => (
                  <a key={`${item.permalink}-${index}`} href={item.permalink || status.profileUrl} target="_blank" rel="noopener noreferrer" title={item.caption || 'Instagram post'} className="group relative aspect-square overflow-hidden rounded-xl bg-glass ring-1 ring-hairline">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {item.thumbnail && <img src={item.thumbnail} alt={item.caption ? item.caption.slice(0, 80) : 'Instagram post'} className="h-full w-full object-cover transition-transform group-hover:scale-105" />}
                    <ExternalLink className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#fff] opacity-0 drop-shadow transition-opacity group-hover:opacity-100" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-sm text-subtle">No recent posts to show yet.</p>
            )}

            {confirmDisconnect && (
              <div className="flex flex-col gap-3 rounded-2xl bg-error/10 p-4 ring-1 ring-error/30 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-main">Disconnect @{status.username}? We&apos;ll delete the access token and every cached Instagram stat.</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConfirmDisconnect(false)} className="h-10 rounded-full bg-glass-strong px-4 text-sm font-semibold text-main">Keep</button>
                  <button type="button" disabled={busy === 'disconnect'} onClick={() => void disconnect()} className="h-10 rounded-full bg-error px-4 text-sm font-bold text-[#fff] disabled:opacity-60">{busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect'}</button>
                </div>
              </div>
            )}
          </div>
        )}

        {message && (
          <div role="alert" className="mt-4 flex flex-col gap-3 rounded-2xl bg-glass-strong p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-main">{message}</p>
            <button type="button" onClick={() => { setMessage(''); if (status && !status.connected) void connect(); else void load(); }} className="h-10 shrink-0 rounded-full bg-main px-4 text-sm font-bold text-background">
              Retry
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
