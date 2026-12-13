import React, { useCallback, useEffect, useState } from 'react';
import { Instagram } from 'lucide-react';
import { adminFetch } from '../utils/adminApi';
import { useAdminAuth } from '../context/AdminAuthContext';

const EMPTY_FORM = {
  channelName: '',
  username: '',
  followers: '0',
  avatarUrl: '',
};

const inputStyle = {
  width: '100%',
  padding: '9px 11px',
  border: '1px solid #d5d9e0',
  borderRadius: 6,
  fontSize: 13,
  marginTop: 5,
  boxSizing: 'border-box',
};

const labelStyle = { display: 'block', color: '#555', fontSize: 12, fontWeight: 600 };

export default function AdminInstagrams({ hideMockCreation = false }) {
  const { adminHeaders } = useAdminAuth();
  const [accounts, setAccounts] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (searchTerm = search, pageNumber = page) => {
    setLoading(true);
    setError('');
    try {
      const response = await adminFetch(
        `/instagrams?search=${encodeURIComponent(searchTerm)}&page=${pageNumber}&limit=20`,
        {},
        adminHeaders,
      );
      setAccounts(response.instagramers || []);
      setTotal(response.total || 0);
    } catch (loadError) {
      setError(loadError.message || 'Could not load Instagram profiles.');
    } finally {
      setLoading(false);
    }
  }, [adminHeaders, page, search]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(timeout);
  }, [searchInput]);

  const addMockInstagram = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await adminFetch('/instagrams/manual', {
        method: 'POST',
        body: JSON.stringify(form),
      }, adminHeaders);
      setForm(EMPTY_FORM);
      setFormOpen(false);
      setSearch('');
      setSearchInput('');
      setPage(1);
      setNotice('Mock Instagram account added. It is also available in Users for profile setup and invitations.');
      if (!search && page === 1) await load('', 1);
    } catch (saveError) {
      setError(saveError.message || 'Could not add the Instagram account.');
    } finally {
      setSaving(false);
    }
  };

  const pages = Math.ceil(total / 20);

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Instagram</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--admin-text-secondary)', fontSize: 14 }}>
            Instagram accounts and manually added mock profiles.
          </p>
        </div>
        {!hideMockCreation && (
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            style={{ padding: '9px 14px', border: '1px solid #111', borderRadius: 7, background: '#111', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
          >
            {formOpen ? 'Cancel' : 'Add mock Instagram'}
          </button>
        )}
      </div>

      {error && <div role="alert" style={{ background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, padding: '10px 14px', color: '#c53030', marginBottom: 14, fontSize: 13 }}>{error}</div>}
      {notice && <div role="status" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 14px', color: '#166534', marginBottom: 14, fontSize: 13 }}>{notice}</div>}

      {formOpen && !hideMockCreation && (
        <form onSubmit={addMockInstagram} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, alignItems: 'end', padding: 18, marginBottom: 20, background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
          <label style={labelStyle}>
            Display name
            <input required maxLength={255} value={form.channelName} onChange={(event) => setForm((current) => ({ ...current, channelName: event.target.value }))} style={inputStyle} />
          </label>
          <label style={labelStyle}>
            Instagram username
            <input required maxLength={30} value={form.username} onChange={(event) => setForm((current) => ({ ...current, username: event.target.value.replace(/^@+/, '') }))} placeholder="username" style={inputStyle} />
          </label>
          <label style={labelStyle}>
            Followers
            <input inputMode="numeric" min="0" step="1" value={form.followers} onChange={(event) => setForm((current) => ({ ...current, followers: event.target.value.replace(/\D/g, '') }))} style={inputStyle} />
          </label>
          <label style={labelStyle}>
            Avatar URL (optional)
            <input type="url" value={form.avatarUrl} onChange={(event) => setForm((current) => ({ ...current, avatarUrl: event.target.value }))} placeholder="https://…" style={inputStyle} />
          </label>
          <button type="submit" disabled={saving} style={{ padding: '10px 14px', border: '1px solid #111', borderRadius: 6, background: '#111', color: '#fff', fontWeight: 600, cursor: saving ? 'wait' : 'pointer' }}>
            {saving ? 'Adding…' : 'Add account'}
          </button>
        </form>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <input
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search name or Instagram username…"
          aria-label="Search Instagram profiles"
          style={{ ...inputStyle, maxWidth: 360, marginTop: 0 }}
        />
        <span style={{ color: 'var(--admin-text-secondary)', fontSize: 13 }}>{total} account{total === 1 ? '' : 's'}</span>
      </div>

      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>
              {['Name', 'Instagram profile', 'Followers', 'Packages / prices (RWF)', 'Type', 'Added / connected'].map((heading) => (
                <th key={heading} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>Loading…</td></tr>
            ) : accounts.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>
                <Instagram size={18} style={{ verticalAlign: 'middle', marginRight: 7 }} />
                No Instagram accounts found
              </td></tr>
            ) : accounts.map((account) => (
              <tr key={account._id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>{account.name || '—'}</td>
                <td style={{ padding: '12px 16px' }}>
                  {account.profileUrl
                    ? <a href={account.profileUrl} target="_blank" rel="noreferrer" style={{ color: '#555' }}>@{account.instagramUsername}</a>
                    : `@${account.instagramUsername || '—'}`}
                </td>
                <td style={{ padding: '12px 16px', color: '#666' }}>{Number(account.followers || 0).toLocaleString()}</td>
                <td style={{ padding: '10px 16px', verticalAlign: 'top', fontSize: 12 }}>
                  <div style={{ display: 'grid', gap: 3, minWidth: 220 }}>
                    {(account.packages || []).map((item) => (
                      <div key={item.code} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span style={{ color: '#666' }}>{item.name}</span>
                        <strong>{Number(item.monthlyPrice || 0).toLocaleString()}</strong>
                      </div>
                    ))}
                    <span style={{ color: 'var(--admin-text-secondary)', fontSize: 11 }}>{account.priceTier || 'Tier'} tier</span>
                  </div>
                </td>
                <td style={{ padding: '12px 16px' }}>
                  {account.isManuallyAdded
                    ? <span style={{ padding: '2px 6px', borderRadius: 999, background: '#edf2ff', color: '#3c5285', fontSize: 10, fontWeight: 700 }}>MOCK</span>
                    : <span style={{ color: 'var(--admin-text-secondary)' }}>Connected</span>}
                </td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
                  {account.connectedAt ? new Date(account.connectedAt).toLocaleDateString() : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pages > 1 && (
          <div style={{ display: 'flex', gap: 8, padding: 16, justifyContent: 'center', borderTop: '1px solid #f0f0f0' }}>
            <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>← Prev</button>
            <span style={{ padding: '6px 12px', fontSize: 13, color: '#666' }}>{page} / {pages}</span>
            <button type="button" onClick={() => setPage((current) => Math.min(pages, current + 1))} disabled={page === pages}>Next →</button>
          </div>
        )}
      </div>
    </div>
  );
}
