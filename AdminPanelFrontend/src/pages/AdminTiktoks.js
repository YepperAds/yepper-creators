import React, { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../utils/adminApi';
import { useAdminAuth } from '../context/AdminAuthContext';

const EMPTY_FORM = {
  channelName: '',
  username: '',
  followers: '0',
  avatarUrl: '',
  featuredVideoUrl: '',
  videoThumbnailUrl: '',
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

// TikTok package prices (see backend/creators/utils/tiktokPackagePrices.js).
// Creators set their own; admins set them for manually added (mock) accounts.
// The Advertiser-Provided Image Post is priced by Yepper's pricing config.
const PRICE_PACKAGES = [
  { code: 'brand_visit_video', label: 'Brand visit' },
  { code: 'creator_location_video', label: 'Location video' },
  { code: 'creator_captured_photo', label: 'Photo' },
  { code: 'story', label: 'Story' },
];
const MIN_PRICE = 500;
const MAX_PRICE = 50000000;

function PriceCell({ creator, onSave }) {
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const prices = creator.packagePrices || {};
  const editable = creator.isManuallyAdded;

  const start = (code) => {
    if (!editable) return;
    setEditing(code);
    setDraft(String(prices[code] ?? ''));
    setError('');
  };

  const save = async (event) => {
    event.preventDefault();
    const value = Number(String(draft).replace(/[,\s]/g, ''));
    if (!Number.isInteger(value) || value < MIN_PRICE || value > MAX_PRICE) {
      setError(`Whole number, ${MIN_PRICE.toLocaleString()}–${MAX_PRICE.toLocaleString()}`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave(creator, { ...prices, [editing]: value });
      setEditing(null);
    } catch (saveError) {
      setError(saveError.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 3, minWidth: 210 }}>
      {PRICE_PACKAGES.map(({ code, label }) => (
        editing === code ? (
          <form key={code} onSubmit={save} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 12, color: '#555', width: 92 }}>{label}</span>
            <input
              autoFocus
              inputMode="numeric"
              value={draft}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => { if (event.key === 'Escape') setEditing(null); }}
              aria-label={`${label} price per month (RWF)`}
              style={{ width: 86, padding: '3px 6px', border: '1px solid #111', borderRadius: 5, fontSize: 12, textAlign: 'right' }}
            />
            <button type="submit" disabled={busy} style={{ padding: '3px 7px', border: '1px solid #111', borderRadius: 5, background: '#111', color: '#fff', fontSize: 11, fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}>{busy ? '…' : 'Save'}</button>
            <button type="button" onClick={() => setEditing(null)} style={{ padding: '3px 6px', border: '1px solid #d5d9e0', borderRadius: 5, background: '#fff', fontSize: 11, cursor: 'pointer' }}>✕</button>
          </form>
        ) : (
          <button
            key={code}
            type="button"
            onClick={() => start(code)}
            disabled={!editable}
            title={editable ? 'Click to change this price' : 'Set by the creator'}
            style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '2px 6px', margin: '0 -6px', border: 'none', borderRadius: 5, background: 'transparent', cursor: editable ? 'pointer' : 'default', fontSize: 12, textAlign: 'left' }}
            onMouseEnter={event => { if (editable) event.currentTarget.style.background = '#f2f4f7'; }}
            onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ color: '#555' }}>{label}</span>
            <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {prices[code] != null ? Number(prices[code]).toLocaleString() : '—'}
              {editable && <span style={{ marginLeft: 5, color: '#98a2b3' }}>✎</span>}
            </span>
          </button>
        )
      ))}
      <span style={{ fontSize: 11, color: '#98a2b3' }}>Image post: set by Yepper{creator.priceTier ? ` · ${creator.priceTier} tier` : ''}</span>
      {error && <span role="alert" style={{ fontSize: 11, color: '#c53030' }}>{error}</span>}
    </div>
  );
}

export default function AdminTiktoks() {
  const { adminHeaders } = useAdminAuth();
  const [tiktoks, setTiktoks] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState({});
  const [paymentModeBusy, setPaymentModeBusy] = useState({});
  const [requests, setRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (searchTerm = search, pageNumber = page) => {
    setLoading(true);
    setRequestsLoading(true);
    setError('');
    setRequestsError('');
    const requestLoad = adminFetch('/tiktok-requests', {}, adminHeaders)
      .then(response => setRequests(response.data || []))
      .catch(loadError => {
        setRequestsError(loadError.message || 'Could not load TikTok booking requests.');
      })
      .finally(() => setRequestsLoading(false));
    try {
      const response = await adminFetch(
        `/tiktoks?search=${encodeURIComponent(searchTerm)}&page=${pageNumber}&limit=20`,
        {},
        adminHeaders,
      );
      setTiktoks(response.tiktokers || []);
      setTotal(response.total || 0);
      await requestLoad;
    } catch (loadError) {
      setError(loadError.message || 'Could not load TikTok profiles.');
      await requestLoad;
    } finally {
      setLoading(false);
    }
  }, [adminHeaders, page, search]);

  useEffect(() => { load(); }, [load]);

  const addManualTiktoker = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await adminFetch('/tiktoks/manual', {
        method: 'POST',
        body: JSON.stringify(form),
      }, adminHeaders);
      setForm(EMPTY_FORM);
      setFormOpen(false);
      setNotice('TikTok creator added. The profile now appears alongside connected creators in the marketplace.');
      setPage(1);
      setSearch('');
      await load('', 1);
    } catch (saveError) {
      setError(saveError.message || 'Could not add the TikTok creator.');
    } finally {
      setSaving(false);
    }
  };

  const removeManualTiktoker = async (creator) => {
    const name = creator.channelName || creator.name || 'this manually added profile';
    if (!window.confirm(`Remove "${name}" from the TikTok marketplace?`)) return;
    setDeleting(current => ({ ...current, [creator._id]: true }));
    setError('');
    setNotice('');
    try {
      await adminFetch(`/tiktoks/manual/${encodeURIComponent(creator._id)}`, {
        method: 'DELETE',
      }, adminHeaders);
      setNotice(`TikTok profile "${name}" has been removed from the marketplace.`);
      await load();
    } catch (deleteError) {
      setError(deleteError.message || `Could not remove "${name}".`);
    } finally {
      setDeleting(current => ({ ...current, [creator._id]: false }));
    }
  };

  const togglePaymentMode = async (creator) => {
    const acceptsPayments = !creator.acceptsPayments;
    setPaymentModeBusy(current => ({ ...current, [creator._id]: true }));
    setError('');
    setNotice('');
    try {
      await adminFetch(`/mock-accounts/${encodeURIComponent(creator._id)}/payment-mode`, {
        method: 'PUT',
        body: JSON.stringify({ acceptsPayments }),
      }, adminHeaders);
      setTiktoks(current => current.map(item => (
        item._id === creator._id ? { ...item, acceptsPayments } : item
      )));
      setNotice(`${creator.channelName || creator.name || 'TikTok profile'} now ${acceptsPayments ? 'accepts paid bookings' : 'receives booking requests only'}.`);
    } catch (saveError) {
      setError(saveError.message || 'Could not update payment mode.');
    } finally {
      setPaymentModeBusy(current => ({ ...current, [creator._id]: false }));
    }
  };

  const savePrices = async (creator, packagePrices) => {
    const response = await adminFetch(`/tiktoks/manual/${encodeURIComponent(creator._id)}/package-prices`, {
      method: 'PUT',
      body: JSON.stringify({ packagePrices }),
    }, adminHeaders);
    setTiktoks(current => current.map(item => (
      item._id === creator._id ? { ...item, ...response.data } : item
    )));
    setNotice(`Prices updated for ${creator.channelName || creator.name || 'this TikTok profile'}.`);
  };

  const pages = Math.ceil(total / 20);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 700 }}>TikTok creators</h2>
          <p style={{ margin: 0, color: 'var(--admin-text-secondary)', fontSize: 14 }}>
            {total} TikTok profiles in the marketplace. Add creators who have not connected their accounts to Yepper yet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen(open => !open)}
          style={{ padding: '9px 14px', border: '1px solid #111', borderRadius: 6, background: '#111', color: 'var(--admin-text-on-inverse)', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
        >
          {formOpen ? 'Cancel' : '+ Add TikTok creator'}
        </button>
      </div>

      {error && <div role="alert" style={{ background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, padding: '10px 14px', color: '#c53030', marginBottom: 14, fontSize: 13 }}>{error}</div>}
      {notice && <div role="status" style={{ background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 8, padding: '10px 14px', color: '#276749', marginBottom: 14, fontSize: 13 }}>{notice}</div>}

      {formOpen && (
        <form onSubmit={addManualTiktoker} style={{ background: 'var(--admin-surface)', border: '1px solid #e6eaf0', borderRadius: 10, padding: 18, marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 5px', fontSize: 16 }}>Manually add a TikTok creator</h3>
          <p style={{ margin: '0 0 14px', color: 'var(--admin-text-secondary)', fontSize: 12 }}>
            Add the creator’s real TikTok details. Their listing appears to advertisers like any other TikTok creator, even before they connect an account.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <label style={labelStyle}>Display name
              <input required maxLength={255} value={form.channelName} onChange={event => setForm(current => ({ ...current, channelName: event.target.value }))} style={inputStyle} placeholder="Creator display name" />
            </label>
            <label style={labelStyle}>TikTok username
              <input required maxLength={25} value={form.username} onChange={event => setForm(current => ({ ...current, username: event.target.value }))} style={inputStyle} placeholder="@creator" />
            </label>
            <label style={labelStyle}>Followers
              <input type="number" min="0" max="2147483647" step="1" value={form.followers} onChange={event => setForm(current => ({ ...current, followers: event.target.value }))} style={inputStyle} />
            </label>
            <label style={labelStyle}>Profile image URL (optional)
              <input type="url" value={form.avatarUrl} onChange={event => setForm(current => ({ ...current, avatarUrl: event.target.value }))} style={inputStyle} placeholder="https://…" />
            </label>
            <label style={labelStyle}>Recent TikTok video URL (optional)
              <input type="url" value={form.featuredVideoUrl} onChange={event => setForm(current => ({ ...current, featuredVideoUrl: event.target.value }))} style={inputStyle} placeholder="https://www.tiktok.com/@creator/video/…" />
            </label>
            <label style={labelStyle}>Video thumbnail URL (optional)
              <input type="url" value={form.videoThumbnailUrl} onChange={event => setForm(current => ({ ...current, videoThumbnailUrl: event.target.value }))} style={inputStyle} placeholder="https://…" />
            </label>
          </div>
          <button type="submit" disabled={saving} style={{ marginTop: 14, padding: '9px 14px', border: '1px solid #111', borderRadius: 6, background: '#111', color: 'var(--admin-text-on-inverse)', fontWeight: 700, cursor: saving ? 'wait' : 'pointer', opacity: saving ? 0.6 : 1 }}>
            {saving ? 'Adding…' : 'Add TikTok creator'}
          </button>
        </form>
      )}

      <div style={{ marginBottom: 16 }}>
        <input
          style={{ ...inputStyle, maxWidth: 340, marginTop: 0 }}
          placeholder="Search by name, email, or TikTok username…"
          value={search}
          onChange={event => { setSearch(event.target.value); setPage(1); }}
        />
      </div>

      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>
              {['Name', 'TikTok profile', 'Followers', 'Prices / month (RWF)', 'Listing', 'Payment mode', 'Connected / added', 'Actions'].map(heading => (
                <th key={heading} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>Loading…</td></tr>
            ) : tiktoks.length === 0 ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>No TikTok profiles found</td></tr>
            ) : tiktoks.map(creator => (
              <tr key={creator._id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>{creator.name}</td>
                <td style={{ padding: '12px 16px' }}>
                  {creator.channelUrl
                    ? <a href={creator.channelUrl} target="_blank" rel="noreferrer" style={{ color: '#555' }}>@{creator.channelName}</a>
                    : `@${creator.channelName || '—'}`}
                </td>
                <td style={{ padding: '12px 16px', color: '#666' }}>{Number(creator.followers || 0).toLocaleString()}</td>
                <td style={{ padding: '10px 16px', verticalAlign: 'top' }}>
                  <PriceCell creator={creator} onSave={savePrices} />
                </td>
                <td style={{ padding: '12px 16px' }}>
                  {creator.isManuallyAdded
                    ? <span style={{ padding: '2px 6px', borderRadius: 999, background: '#edf2ff', color: '#3c5285', fontSize: 10, fontWeight: 700 }}>MANUAL</span>
                    : <span style={{ color: 'var(--admin-text-secondary)' }}>Connected</span>}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  {creator.isManuallyAdded
                    ? <button type="button" onClick={() => togglePaymentMode(creator)} disabled={Boolean(paymentModeBusy[creator._id])} style={{ padding: '5px 9px', border: '1px solid #d5d9e0', borderRadius: 6, background: creator.acceptsPayments ? '#fff6e8' : '#e8f6ee', color: creator.acceptsPayments ? '#7b581b' : '#21633c', fontWeight: 700, cursor: paymentModeBusy[creator._id] ? 'wait' : 'pointer', whiteSpace: 'nowrap' }}>
                      {paymentModeBusy[creator._id] ? 'Saving…' : creator.acceptsPayments ? 'Switch to requests' : 'Accept payments'}
                    </button>
                    : <span style={{ color: 'var(--admin-text-secondary)' }}>Creator payments</span>}
                </td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
                  {creator.connectedAt ? new Date(creator.connectedAt).toLocaleDateString() : '—'}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  {creator.isManuallyAdded
                    ? <button type="button" onClick={() => removeManualTiktoker(creator)} disabled={Boolean(deleting[creator._id])} style={{ padding: '5px 9px', border: '1px solid #f3c7c4', borderRadius: 6, background: 'var(--admin-surface)', color: '#b42318', cursor: deleting[creator._id] ? 'wait' : 'pointer' }}>
                      {deleting[creator._id] ? 'Removing…' : 'Remove listing'}
                    </button>
                    : <span style={{ color: 'var(--admin-text-secondary)' }}>—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pages > 1 && (
          <div style={{ display: 'flex', gap: 8, padding: 16, justifyContent: 'center', borderTop: '1px solid #f0f0f0' }}>
            <button type="button" onClick={() => setPage(current => Math.max(1, current - 1))} disabled={page === 1}>← Prev</button>
            <span style={{ padding: '6px 12px', fontSize: 13, color: '#666' }}>{page} / {pages}</span>
            <button type="button" onClick={() => setPage(current => Math.min(pages, current + 1))} disabled={page === pages}>Next →</button>
          </div>
        )}
      </div>

      <h3 style={{ fontSize: 18, fontWeight: 700, margin: '32px 0 12px' }}>
        TikTok booking requests ({requests.length})
      </h3>
      {requestsError && <div role="alert" style={{ background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, padding: '10px 14px', color: '#c53030', marginBottom: 14, fontSize: 13 }}>{requestsError}</div>}
      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>{['TikTok account', 'Advertiser', 'Brand', 'Package', 'Price', 'Creator payout', 'Yepper share', 'Destination', 'Requested'].map(heading => (
              <th key={heading} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{heading}</th>
            ))}</tr>
          </thead>
          <tbody>
            {requestsLoading ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--admin-text-secondary)' }}>Loading requests…</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--admin-text-secondary)' }}>No TikTok booking requests yet</td></tr>
            ) : requests.map(request => (
              <tr key={request.id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>{request.creator_name || `@${request.creator_username || '—'}`}</td>
                <td style={{ padding: '12px 16px' }}>
                  {request.advertiser_name || request.advertiser_email || request.advertiser_username || '—'}
                  {request.advertiser_email && <div style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>{request.advertiser_email}</div>}
                </td>
                <td style={{ padding: '12px 16px' }}>{request.brand_name}</td>
                <td style={{ padding: '12px 16px' }}>{request.package_code.replace(/_/g, ' ')} · {request.commitment_months} mo.</td>
                <td style={{ padding: '12px 16px', fontWeight: 600 }}>RWF {Number(request.amount || 0).toLocaleString('en-US')}</td>
                <td style={{ padding: '12px 16px', color: '#166534', fontWeight: 600 }}>
                  RWF {Number((typeof request.pricing_breakdown === 'string' ? JSON.parse(request.pricing_breakdown || '{}') : request.pricing_breakdown)?.creatorEarnings || 0).toLocaleString('en-US')}
                </td>
                <td style={{ padding: '12px 16px', color: '#1d4ed8', fontWeight: 600 }}>
                  RWF {Number((typeof request.pricing_breakdown === 'string' ? JSON.parse(request.pricing_breakdown || '{}') : request.pricing_breakdown)?.yepperRevenue || 0).toLocaleString('en-US')}
                </td>
                <td style={{ padding: '12px 16px' }}>{request.destination_url ? <a href={request.destination_url} target="_blank" rel="noreferrer" style={{ color: '#1d4ed8' }}>Open link</a> : '—'}</td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>{new Date(request.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
