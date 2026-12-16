import React, { useState } from 'react';
import { adminFetch } from '../utils/adminApi';

// Permanently deletes a creator account (real or mock). The admin has to type
// the username to confirm; the backend refuses while the account still holds
// money (wallet balance, open withdrawal, unpaid advertiser payments).
export default function AdminDeleteAccountModal({ user, adminHeaders, onClose, onDeleted }) {
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const expected = user.username || String(user._id);
  const matches = confirm.trim().replace(/^@+/, '').toLowerCase() === String(expected).toLowerCase();

  const submit = async (event) => {
    event.preventDefault();
    if (!matches || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await adminFetch(`/users/${encodeURIComponent(user._id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: confirm.trim() }),
      }, adminHeaders);
      onDeleted(result.message || 'Account deleted.');
    } catch (deleteError) {
      setError(deleteError.message || 'Could not delete this account.');
      setBusy(false);
    }
  };

  return (
    <div style={overlay} onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="delete-account-title" style={modal}>
        <h2 id="delete-account-title" style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
          Delete {user.is_mock ? 'mock account' : 'account'}?
        </h2>
        <p style={{ margin: '8px 0 0', color: 'var(--admin-text-secondary)', fontSize: 14, lineHeight: 1.5 }}>
          <strong style={{ color: 'var(--admin-text-primary)' }}>{user.name}</strong>
          {user.email ? ` (${user.email})` : ''} will be removed for good: their public profile, connected
          socials, packages{user.websiteCount ? `, and ${user.websiteCount} website${user.websiteCount === 1 ? '' : 's'} with their ad spaces` : ''}.
          Payment history is kept. This can’t be undone.
        </p>

        <form onSubmit={submit} style={{ marginTop: 18 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
            Type <code style={code}>{expected}</code> to confirm
          </label>
          <input
            autoFocus
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            style={input}
            autoComplete="off"
            spellCheck={false}
          />
          {error && <p role="alert" style={errorStyle}>{error}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            <button type="button" onClick={onClose} disabled={busy} style={secondaryButton}>Cancel</button>
            <button type="submit" disabled={!matches || busy} style={{ ...dangerButton, opacity: !matches || busy ? 0.5 : 1 }}>
              {busy ? 'Deleting…' : 'Delete account'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

const overlay = { position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.65)' };
const modal = { width: 'min(480px, 100%)', padding: 24, borderRadius: 16, background: 'var(--admin-surface)', border: '1px solid var(--admin-border)', color: 'var(--admin-text-primary)', boxShadow: '0 24px 80px rgba(0,0,0,0.4)' };
const input = { display: 'block', width: '100%', boxSizing: 'border-box', border: '1px solid var(--admin-border)', borderRadius: 8, padding: '9px 11px', color: 'var(--admin-text-primary)', background: 'var(--yp-raised)', outline: 'none', fontSize: 14 };
const code = { padding: '1px 6px', borderRadius: 4, background: 'var(--yp-raised)', fontFamily: 'monospace' };
const errorStyle = { margin: '12px 0 0', color: '#b91c1c', background: '#fef2f2', padding: '10px 12px', borderRadius: 8, fontSize: 13 };
const secondaryButton = { border: '1px solid var(--admin-border)', background: 'var(--yp-raised)', color: 'var(--admin-text-primary)', borderRadius: 8, padding: '9px 16px', cursor: 'pointer', fontWeight: 600 };
const dangerButton = { border: '1px solid #DC2626', background: '#DC2626', color: '#fff', borderRadius: 8, padding: '9px 16px', cursor: 'pointer', fontWeight: 600 };
