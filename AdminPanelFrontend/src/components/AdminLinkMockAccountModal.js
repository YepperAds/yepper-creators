import React, { useEffect, useState } from 'react';
import { adminFetch } from '../utils/adminApi';

export default function AdminLinkMockAccountModal({ user, adminHeaders, onClose, onSuccess }) {
  const [search, setSearch] = useState('');
  const [targets, setTargets] = useState([]);
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) {
      setTargets([]);
      setLoading(false);
      setError('');
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError('');
    const timeout = setTimeout(async () => {
      try {
        const result = await adminFetch(
          `/users/mock-link-targets?search=${encodeURIComponent(term)}`,
          {},
          adminHeaders,
        );
        if (active) setTargets(result.data || []);
      } catch (requestError) {
        if (active) setError(requestError.message || 'Could not search user accounts.');
      } finally {
        if (active) setLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [search, adminHeaders]);

  const linkAccount = async () => {
    if (!selectedTarget) return;
    setSaving(true);
    setError('');
    let linked = false;
    try {
      await adminFetch(`/mock-accounts/${encodeURIComponent(user._id)}/link`, {
        method: 'POST',
        body: JSON.stringify({ targetCreatorId: selectedTarget.id }),
      }, adminHeaders);
      linked = true;
    } catch (requestError) {
      setError(requestError.message || 'Could not link this mock creator.');
    } finally {
      setSaving(false);
    }
    if (linked) onSuccess();
  };

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
      style={backdrop}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="link-mock-title" style={dialog}>
        <div style={header}>
          <div>
            <h2 id="link-mock-title" style={{ margin: 0, fontSize: 20 }}>Link mock creator</h2>
            <p style={{ margin: '6px 0 0', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
              Connect <strong>{user.name}</strong> to an existing signed-up user.
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close" style={closeButton}>×</button>
        </div>

        <div style={{ padding: 20 }}>
          <label htmlFor="mock-link-search" style={label}>Find user by name, username, or email</label>
          <input
            id="mock-link-search"
            autoFocus
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelectedTarget(null);
            }}
            placeholder="Type at least 2 characters"
            style={input}
          />

          <div aria-live="polite" style={results}>
            {loading ? <p style={helper}>Searching…</p>
              : search.trim().length < 2 ? <p style={helper}>Search for the account that has already signed in.</p>
                : targets.length === 0 && !error ? <p style={helper}>No signed-up users found.</p>
                  : targets.map((target) => (
                    <button
                      type="button"
                      key={target.id}
                      onClick={() => setSelectedTarget(target)}
                      style={{
                        ...targetButton,
                        ...(selectedTarget?.id === target.id ? selectedTargetButton : {}),
                      }}
                    >
                      <span style={{ display: 'block', fontWeight: 700 }}>{target.name}</span>
                      <span style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>
                        {[target.email, target.username && `@${target.username}`].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  ))}
          </div>

          {selectedTarget && (
            <p style={notice}>
              The mock profile and its social listings will move to <strong>{selectedTarget.name}</strong>.
              Existing connected social accounts and their login tokens will be kept.
            </p>
          )}
          {error && <p role="alert" style={errorNotice}>{error}</p>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" onClick={onClose} disabled={saving} style={button}>Cancel</button>
            <button type="button" onClick={linkAccount} disabled={!selectedTarget || saving} style={primaryButton}>
              {saving ? 'Linking…' : 'Link account'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

const backdrop = { position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.55)' };
const dialog = { width: '100%', maxWidth: 520, maxHeight: '85vh', overflow: 'auto', border: '1px solid var(--admin-border)', borderRadius: 12, background: 'var(--admin-surface)', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' };
const header = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, padding: 20, borderBottom: '1px solid var(--admin-border)' };
const closeButton = { border: 0, background: 'transparent', color: 'var(--admin-text-secondary)', fontSize: 24, cursor: 'pointer' };
const label = { display: 'block', marginBottom: 7, fontSize: 13, fontWeight: 700 };
const input = { display: 'block', width: '100%', boxSizing: 'border-box', border: '1px solid var(--admin-border)', borderRadius: 8, padding: '10px 12px', color: 'var(--admin-text-primary)', background: 'var(--yp-raised)', font: 'inherit' };
const results = { display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto', marginTop: 10 };
const helper = { margin: 0, padding: 12, color: 'var(--admin-text-secondary)', fontSize: 13 };
const targetButton = { padding: 11, border: '1px solid var(--admin-border)', borderRadius: 8, color: 'var(--admin-text-primary)', textAlign: 'left', background: 'var(--yp-raised)', cursor: 'pointer' };
const selectedTargetButton = { borderColor: 'var(--admin-accent)', boxShadow: '0 0 0 1px var(--admin-accent)' };
const notice = { margin: '14px 0 0', padding: 11, borderRadius: 8, color: 'var(--admin-text-secondary)', background: 'var(--yp-raised)', fontSize: 13, lineHeight: 1.5 };
const errorNotice = { margin: '12px 0 0', color: '#c53030', fontSize: 13 };
const button = { padding: '8px 13px', border: '1px solid var(--admin-border)', borderRadius: 7, color: 'var(--admin-text-primary)', background: 'var(--yp-raised)', cursor: 'pointer' };
const primaryButton = { ...button, borderColor: 'var(--admin-accent)', color: '#fff', background: 'var(--admin-accent)', fontWeight: 700 };
