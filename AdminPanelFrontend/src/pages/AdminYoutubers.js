// admin/pages/AdminYoutubers.js
import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminFetch } from '../utils/adminApi';

const MIN_PRICE = 500;
const MAX_PRICE = 50000000;
const rwf = (value) => `RWF ${Number(value || 0).toLocaleString()}`;

// Monthly price for a YouTube channel. Creators set their own; admins can
// change it on mock channels. Brands see it + Yepper's 5%.
function YoutubePriceCell({ creator, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pricing = creator.pricing || {};
  const editable = creator.isMock;

  const save = async (event) => {
    event.preventDefault();
    const raw = String(draft).replace(/[,\s]/g, '');
    const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isInteger(value) || value < MIN_PRICE || value > MAX_PRICE) {
      setError(`Whole number, ${MIN_PRICE.toLocaleString()}–${MAX_PRICE.toLocaleString()}`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave(creator, value);
      setEditing(false);
    } catch (saveError) {
      setError(saveError.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={save} style={{ display: 'grid', gap: 3 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <input
            autoFocus
            inputMode="numeric"
            value={draft}
            onChange={event => setDraft(event.target.value.replace(/\D/g, ''))}
            onKeyDown={event => { if (event.key === 'Escape') setEditing(false); }}
            aria-label="Monthly price (RWF)"
            style={{ width: 96, padding: '3px 6px', border: '1px solid #111', borderRadius: 5, fontSize: 12, textAlign: 'right' }}
          />
          <button type="submit" disabled={busy} style={{ padding: '3px 7px', border: '1px solid #111', borderRadius: 5, background: '#111', color: '#fff', fontSize: 11, fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}>{busy ? '…' : 'Save'}</button>
          <button type="button" onClick={() => setEditing(false)} style={{ padding: '3px 6px', border: '1px solid #d5d9e0', borderRadius: 5, background: '#fff', fontSize: 11, cursor: 'pointer' }}>✕</button>
        </div>
        {draft && /^\d+$/.test(draft) && <span style={{ fontSize: 11, color: '#667' }}>Brands see {rwf(Math.round(Number(draft) * 1.05))}</span>}
        {error && <span style={{ fontSize: 11, color: '#b42318' }}>{error}</span>}
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={() => { if (!editable) return; setDraft(String(pricing.monthlyPrice ?? '')); setError(''); setEditing(true); }}
      disabled={!editable}
      title={editable ? 'Click to change this price' : 'Set by the creator'}
      style={{ display: 'grid', gap: 1, padding: '2px 6px', margin: '0 -6px', border: 'none', borderRadius: 5, background: 'transparent', cursor: editable ? 'pointer' : 'default', textAlign: 'left' }}
      onMouseEnter={event => { if (editable) event.currentTarget.style.background = '#f2f4f7'; }}
      onMouseLeave={event => { event.currentTarget.style.background = 'transparent'; }}
    >
      <span style={{ fontSize: 13, fontWeight: 600, color: '#111' }}>{pricing.monthlyPrice ? rwf(pricing.monthlyPrice) : '—'}</span>
      <span style={{ fontSize: 11, color: '#778' }}>
        {pricing.advertiserMonthlyPrice ? `Brands see ${rwf(pricing.advertiserMonthlyPrice)}` : ''}
        {pricing.customized === false ? ' · tier default' : ''}
      </span>
    </button>
  );
}

export default function AdminYoutubers() {
  const { adminHeaders } = useAdminAuth();
  const [youtubers, setYoutubers] = useState([]);
  const [total,   setTotal]   = useState(0);
  const [loading, setLoading] = useState(true);
  const [partnerRequests, setPartnerRequests] = useState([]);
  const [partnerRequestsLoading, setPartnerRequestsLoading] = useState(true);
  const [partnerRequestsError, setPartnerRequestsError] = useState('');
  const [search,  setSearch]  = useState('');
  const [page,    setPage]    = useState(1);
  const [verificationBusy, setVerificationBusy] = useState({});
  const [mockDeleting, setMockDeleting] = useState({});
  const [paymentModeBusy, setPaymentModeBusy] = useState({});
  const [selectedCreators, setSelectedCreators] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mockFormOpen, setMockFormOpen] = useState(false);
  const [mockSaving, setMockSaving] = useState(false);
  const [mockForm, setMockForm] = useState({
    channelName: '',
    channelUrl: '',
    subscribers: '0',
    totalViews: '0',
    totalPosts: '0',
    avatarUrl: '',
    featuredVideoUrl: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const d = await adminFetch(`/youtubers?search=${encodeURIComponent(search)}&page=${page}&limit=20`, {}, adminHeaders);
      setYoutubers(d.youtubers);
      setTotal(d.total);
    } catch (e) {
      setError(e.message || 'Could not load connected YouTube channels.');
    } finally {
      setLoading(false);
    }
  }, [search, page, adminHeaders]);

  useEffect(() => { load(); }, [load]);

  const loadPartnerRequests = useCallback(async () => {
    setPartnerRequestsLoading(true);
    setPartnerRequestsError('');
    try {
      const response = await adminFetch('/youtube-channel-requests', {}, adminHeaders);
      setPartnerRequests(response.data || []);
    } catch (e) {
      setPartnerRequestsError(e.message || 'Could not load partner YouTube channel requests.');
    } finally {
      setPartnerRequestsLoading(false);
    }
  }, [adminHeaders]);

  useEffect(() => { loadPartnerRequests(); }, [loadPartnerRequests]);

  const addMockYoutuber = async (event) => {
    event.preventDefault();
    setMockSaving(true);
    setError('');
    setNotice('');
    try {
      await adminFetch('/youtubers/mocks', {
        method: 'POST',
        body: JSON.stringify(mockForm),
      }, adminHeaders);
      setMockForm({
        channelName: '',
        channelUrl: '',
        subscribers: '0',
        totalViews: '0',
        totalPosts: '0',
        avatarUrl: '',
        featuredVideoUrl: '',
      });
      setMockFormOpen(false);
      setNotice('Mock YouTube channel added. It is now available in the Hot Deal builder.');
      await load();
    } catch (e) {
      setError(e.message || 'Could not add mock YouTube channel.');
    } finally {
      setMockSaving(false);
    }
  };

  const deleteMockYoutuber = async (creator) => {
    const name = creator.channelName || creator.name || 'this mock channel';
    if (!window.confirm(`Permanently remove "${name}"? It will disappear from mock inventory and Hot Deals.`)) return;
    setMockDeleting(current => ({ ...current, [creator._id]: true }));
    setError('');
    setNotice('');
    try {
      await adminFetch(`/youtubers/mocks/${encodeURIComponent(creator._id)}`, {
        method: 'DELETE',
      }, adminHeaders);
      setYoutubers(current => current.filter(item => item._id !== creator._id));
      setTotal(current => Math.max(0, current - 1));
      setSelectedCreators(current => current.filter(id => id !== String(creator._id)));
      setNotice(`Mock YouTube channel "${name}" permanently removed.`);
      await loadPartnerRequests();
      if (youtubers.length === 1 && page > 1) setPage(current => Math.max(1, current - 1));
    } catch (e) {
      setError(e.message || `Could not permanently remove "${name}".`);
    } finally {
      setMockDeleting(current => ({ ...current, [creator._id]: false }));
    }
  };

  const saveMockPrice = async (creator, monthlyPrice) => {
    const response = await adminFetch(`/youtubers/mocks/${encodeURIComponent(creator._id)}/price`, {
      method: 'PUT',
      body: JSON.stringify({ monthlyPrice }),
    }, adminHeaders);
    setYoutubers(current => current.map(item => (
      item._id === creator._id ? { ...item, pricing: response.data } : item
    )));
    setNotice(`Price updated for ${creator.channelName || creator.name || 'this channel'}.`);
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
      setYoutubers(current => current.map(item => (
        item._id === creator._id ? { ...item, acceptsPayments } : item
      )));
      setNotice(`${creator.channelName || creator.name || 'Channel'} now ${acceptsPayments ? 'accepts paid bookings' : 'receives booking requests only'}.`);
    } catch (e) {
      setError(e.message || 'Could not update payment mode.');
    } finally {
      setPaymentModeBusy(current => ({ ...current, [creator._id]: false }));
    }
  };

  // Debounce search
  const [searchInput, setSearchInput] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
      setSelectedCreators([]);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const pages = Math.ceil(total / 20);
  const visibleCreatorIds = youtubers.filter(creator => !creator.isMock).map(creator => String(creator._id));
  const visibleSelectedCount = visibleCreatorIds.filter(id => selectedCreators.includes(id)).length;
  const allVisibleSelected = visibleCreatorIds.length > 0
    && visibleCreatorIds.every(id => selectedCreators.includes(id));

  const setCreatorVerification = async (creator, nextStatus) => {
    setVerificationBusy(current => ({ ...current, [creator._id]: true }));
    setError('');
    try {
      await adminFetch(`/video-processing/creators/${creator._id}/verification`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      }, adminHeaders);
      setYoutubers(current => current.map(item => (
        item._id === creator._id
          ? { ...item, videoVerificationStatus: nextStatus }
          : item
      )));
      return true;
    } catch (e) {
      throw new Error(e.message || `Could not update ${creator.channelName || creator.name || 'channel'}.`);
    } finally {
      setVerificationBusy(current => ({ ...current, [creator._id]: false }));
    }
  };

  const toggleSelection = (creatorId) => {
    const id = String(creatorId);
    setSelectedCreators(current => current.includes(id)
      ? current.filter(selected => selected !== id)
      : [...current, id]);
  };

  const toggleVisibleSelection = () => {
    setSelectedCreators(current => allVisibleSelected
      ? current.filter(id => !visibleCreatorIds.includes(id))
      : [...new Set([...current, ...visibleCreatorIds])]);
  };

  const applyBulkVerification = async (nextStatus) => {
    const targets = youtubers.filter(creator => selectedCreators.includes(String(creator._id)));
    if (!targets.length || bulkBusy) return;
    setBulkBusy(true);
    setError('');
    setNotice('');
    const failures = [];
    for (const creator of targets) {
      try {
        await setCreatorVerification(creator, nextStatus);
      } catch (e) {
        failures.push(e.message);
      }
    }
    setSelectedCreators(current => current.filter(id => !targets.some(target => String(target._id) === id)));
    setBulkBusy(false);
    if (failures.length) {
      setError(`${targets.length - failures.length} of ${targets.length} channels updated. ${failures.join(' ')}`);
      return;
    }
    setNotice(`${targets.length} channel${targets.length === 1 ? '' : 's'} ${nextStatus === 'verified' ? 'verified' : 'unverified'} for long-video processing.`);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: '0 0 4px 0', fontSize: 24, fontWeight: 700 }}>Youtubers</h2>
          <p style={{ margin: 0, color: 'var(--admin-text-secondary)', fontSize: 14 }}>{total} YouTube channels, including mock profiles. Verification confirms eligibility for real creators; each long video still needs separate admin approval.</p>
        </div>
        <button
          type="button"
          onClick={() => setMockFormOpen(open => !open)}
          style={{ ...pageBtn, background: '#111', borderColor: '#111', color: 'var(--admin-text-on-inverse)', fontWeight: 700 }}
        >
          {mockFormOpen ? 'Cancel' : '+ Add mock channel'}
        </button>
      </div>

      {error && (
        <div role="alert" style={{ background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, padding: '10px 14px', color: '#c53030', marginBottom: 14, fontSize: 13 }}>
          {error}
        </div>
      )}
      {notice && (
        <div role="status" style={{ background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 8, padding: '10px 14px', color: '#276749', marginBottom: 14, fontSize: 13 }}>
          {notice}
        </div>
      )}

      {mockFormOpen && (
        <form onSubmit={addMockYoutuber} style={{ background: 'var(--admin-surface)', border: '1px solid #e6eaf0', borderRadius: 10, padding: 18, marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>Add a mock YouTube channel</h3>
          <p style={{ margin: '0 0 14px', color: 'var(--admin-text-secondary)', fontSize: 12 }}>
            Mock channels are labeled in admin and can be selected as YouTube items when building Hot Deals.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <label style={fieldLabel}>Channel name
              <input required maxLength={255} value={mockForm.channelName} onChange={e => setMockForm(current => ({ ...current, channelName: e.target.value }))} style={inputStyle} placeholder="Channel name" />
            </label>
            <label style={fieldLabel}>Subscribers
              <input type="number" min="0" step="1" value={mockForm.subscribers} onChange={e => setMockForm(current => ({ ...current, subscribers: e.target.value }))} style={inputStyle} />
            </label>
            <label style={fieldLabel}>Total views
              <input type="number" min="0" step="1" value={mockForm.totalViews} onChange={e => setMockForm(current => ({ ...current, totalViews: e.target.value }))} style={inputStyle} />
            </label>
            <label style={fieldLabel}>Total videos
              <input type="number" min="0" step="1" value={mockForm.totalPosts} onChange={e => setMockForm(current => ({ ...current, totalPosts: e.target.value }))} style={inputStyle} />
            </label>
            <label style={fieldLabel}>YouTube channel URL
              <input type="url" value={mockForm.channelUrl} onChange={e => setMockForm(current => ({ ...current, channelUrl: e.target.value }))} style={inputStyle} placeholder="https://youtube.com/@channel" />
            </label>
            <label style={fieldLabel}>Avatar image URL
              <input type="url" value={mockForm.avatarUrl} onChange={e => setMockForm(current => ({ ...current, avatarUrl: e.target.value }))} style={inputStyle} placeholder="https://…" />
            </label>
            <label style={{ ...fieldLabel, gridColumn: '1 / -1' }}>Featured YouTube video URL (optional)
              <input type="url" value={mockForm.featuredVideoUrl} onChange={e => setMockForm(current => ({ ...current, featuredVideoUrl: e.target.value }))} style={inputStyle} placeholder="https://www.youtube.com/watch?v=…" />
            </label>
          </div>
          <button type="submit" disabled={mockSaving} style={{ ...pageBtn, marginTop: 14, background: '#111', borderColor: '#111', color: 'var(--admin-text-on-inverse)', fontWeight: 700, opacity: mockSaving ? 0.6 : 1 }}>
            {mockSaving ? 'Adding…' : 'Add mock channel'}
          </button>
        </form>
      )}

      <section
        aria-label="Bulk channel verification"
        style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16, padding: '12px 14px', background: 'var(--admin-surface)', border: '1px solid #e6eaf0', borderRadius: 10 }}
      >
        <strong style={{ color: '#333', fontSize: 13 }}>{visibleSelectedCount} selected on this page</strong>
        <button
          type="button"
          onClick={() => applyBulkVerification('verified')}
          disabled={visibleSelectedCount === 0 || bulkBusy}
          style={{ ...pageBtn, background: '#e8f6ee', borderColor: '#b7dec6', color: '#21633c', fontWeight: 700, opacity: visibleSelectedCount === 0 || bulkBusy ? 0.55 : 1 }}
        >
          {bulkBusy ? 'Updating…' : 'Verify selected'}
        </button>
        <button
          type="button"
          onClick={() => applyBulkVerification('unverified')}
          disabled={visibleSelectedCount === 0 || bulkBusy}
          style={{ ...pageBtn, background: '#fff6e8', borderColor: '#ead6b2', color: '#7b581b', fontWeight: 700, opacity: visibleSelectedCount === 0 || bulkBusy ? 0.55 : 1 }}
        >
          Unverify selected
        </button>
        {visibleSelectedCount > 0 && (
          <button
            type="button"
            onClick={() => setSelectedCreators([])}
            disabled={bulkBusy}
            style={{ ...pageBtn, background: 'var(--admin-surface)', color: '#666' }}
          >
            Clear selection
          </button>
        )}
      </section>

      {/* Search */}
      <div style={{ marginBottom: 20 }}>
        <input
          style={{ ...inputStyle, maxWidth: 340 }}
          placeholder="Search by name, email, or channel…"
          value={searchInput}
          onChange={e => setSearchInput(e.target.value)}
        />
      </div>

      {/* Table */}
      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>
              <th style={{ width: 42, textAlign: 'left', padding: '12px 12px', borderBottom: '1px solid #f0f0f0' }}>
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleVisibleSelection}
                  disabled={visibleCreatorIds.length === 0}
                  aria-label="Select all visible YouTube channels"
                />
              </th>
              {['Name','Email','Channel','Subscribers','Monthly price','Total Views','Connected','Long-video verification','Actions'].map(h => (
                <th key={h} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>Loading…</td></tr>
            ) : youtubers.length === 0 ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>No youtubers found</td></tr>
            ) : youtubers.map(u => (
              <tr key={u._id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px' }}>
                  <input
                    type="checkbox"
                    checked={selectedCreators.includes(String(u._id))}
                    onChange={() => toggleSelection(u._id)}
                    disabled={u.isMock}
                    aria-label={`Select ${u.channelName || u.name || 'YouTube channel'}`}
                  />
                </td>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>
                  <Link to={`/users/${u._id}`} style={{ color: '#111', textDecoration: 'none' }}>{u.name}</Link>
                </td>
                <td style={{ padding: '12px 16px', color: '#666' }}>{u.isMock ? '— (mock profile)' : u.email}</td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)' }}>
                  {u.channelUrl
                    ? <a href={u.channelUrl} target="_blank" rel="noreferrer" style={{ color: '#555' }}>{u.channelName || u.channelUrl}</a>
                    : (u.channelName || '—')}
                  {u.isMock && <span style={{ marginLeft: 7, padding: '2px 6px', borderRadius: 999, background: '#fff4d6', color: '#8a5a00', fontSize: 10, fontWeight: 700 }}>MOCK</span>}
                </td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)' }}>{u.subscribers ?? 0}</td>
                <td style={{ padding: '12px 16px' }}><YoutubePriceCell creator={u} onSave={saveMockPrice} /></td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)' }}>{u.totalViews ?? 0}</td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
                  {u.connectedAt ? new Date(u.connectedAt).toLocaleDateString() : '—'}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  {u.isMock ? (
                    <div>
                      <span style={{ display: 'block', color: '#8a5a00', fontSize: 12, fontWeight: 700, marginBottom: 7 }}>Mock inventory only</span>
                      <button
                        type="button"
                        disabled={Boolean(paymentModeBusy[u._id])}
                        onClick={() => togglePaymentMode(u)}
                        style={{
                          ...pageBtn,
                          padding: '5px 9px',
                          background: u.acceptsPayments ? '#fff6e8' : '#e8f6ee',
                          borderColor: u.acceptsPayments ? '#ead6b2' : '#b7dec6',
                          color: u.acceptsPayments ? '#7b581b' : '#21633c',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {paymentModeBusy[u._id] ? 'Saving…' : u.acceptsPayments ? 'Switch to requests' : 'Accept payments'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <span style={{ display: 'block', marginBottom: 7, color: u.videoVerificationStatus === 'verified' ? '#21633c' : '#777', fontSize: 12, fontWeight: 700 }}>
                        {u.videoVerificationStatus === 'verified' ? 'Channel verified' : u.videoVerificationStatus === 'pending' ? 'Pending review' : u.videoVerificationStatus === 'rejected' ? 'Rejected' : 'Channel not verified'}
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(verificationBusy[u._id]) || bulkBusy}
                        onClick={() => {
                          const status = u.videoVerificationStatus === 'verified' ? 'unverified' : 'verified';
                          setCreatorVerification(u, status)
                            .then(() => setNotice(`${u.channelName || u.name || 'YouTube channel'} ${status === 'verified' ? 'verified' : 'unverified'} for creator eligibility. Video approval remains separate.`))
                            .catch(e => setError(e.message));
                        }}
                        style={{
                          ...pageBtn,
                          padding: '5px 9px',
                          background: u.videoVerificationStatus === 'verified' ? '#fff6e8' : '#e8f6ee',
                          borderColor: u.videoVerificationStatus === 'verified' ? '#ead6b2' : '#b7dec6',
                          color: u.videoVerificationStatus === 'verified' ? '#7b581b' : '#21633c',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {verificationBusy[u._id] ? 'Saving…' : u.videoVerificationStatus === 'verified' ? 'Unverify channel' : 'Verify channel'}
                      </button>
                    </>
                  )}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Link to={`/users/${u._id}`}
                      style={{ fontSize: 12, color: '#555', border: '1px solid #e2e8f0', padding: '4px 10px', borderRadius: 6, textDecoration: 'none' }}>
                      Details
                    </Link>
                    <Link to={`/users/${u._id}/content`}
                      style={{ fontSize: 12, color: '#555', border: '1px solid #e2e8f0', padding: '4px 10px', borderRadius: 6, textDecoration: 'none' }}>
                      📦 Content
                    </Link>
                    {u.isMock && (
                      <button
                        type="button"
                        onClick={() => deleteMockYoutuber(u)}
                        disabled={Boolean(mockDeleting[u._id])}
                        style={{
                          fontSize: 12,
                          color: '#b42318',
                          border: '1px solid #f3c7c4',
                          background: 'var(--admin-surface)',
                          padding: '4px 10px',
                          borderRadius: 6,
                          cursor: mockDeleting[u._id] ? 'wait' : 'pointer',
                          opacity: mockDeleting[u._id] ? 0.6 : 1,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {mockDeleting[u._id] ? 'Removing…' : 'Remove permanently'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Pagination */}
        {pages > 1 && (
          <div style={{ display: 'flex', gap: 8, padding: '16px', justifyContent: 'center', borderTop: '1px solid #f0f0f0' }}>
            <button onClick={() => { setSelectedCreators([]); setPage(p => Math.max(1, p - 1)); }} disabled={page === 1} style={pageBtn}>← Prev</button>
            <span style={{ padding: '6px 12px', fontSize: 13, color: '#666' }}>{page} / {pages}</span>
            <button onClick={() => { setSelectedCreators([]); setPage(p => Math.min(pages, p + 1)); }} disabled={page === pages} style={pageBtn}>Next →</button>
          </div>
        )}
      </div>

      <h3 style={{ fontSize: 18, fontWeight: 700, margin: '32px 0 12px 0' }}>
        Manually Added Channel Requests ({partnerRequests.length})
      </h3>
      {partnerRequestsError && (
        <div role="alert" style={{ background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, padding: '10px 14px', color: '#c53030', marginBottom: 14, fontSize: 13 }}>
          {partnerRequestsError}
        </div>
      )}
      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>
              {['YouTube Channel', 'Advertiser', 'Package', 'Price', 'Status', 'Requested'].map((heading) => (
                <th key={heading} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {partnerRequestsLoading ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--admin-text-secondary)' }}>Loading requests…</td></tr>
            ) : partnerRequests.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--admin-text-secondary)' }}>No manually added channel requests yet</td></tr>
            ) : partnerRequests.map((request) => (
              <tr key={request.id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>{request.channel_names}</td>
                <td style={{ padding: '12px 16px' }}>
                  {request.full_name || request.email || '—'}
                  {request.full_name && request.email && <div style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>{request.email}</div>}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  {{
                    month_1: 'Squeezeback · 1 month',
                    month_3: 'Squeezeback · 3 months',
                    month_6: 'Squeezeback · 6 months',
                    corner_ad: 'Squeezeback · legacy 1-month plan',
                    daily_30_days: 'Squeezeback · legacy 30-day plan',
                    five_monthly: 'Squeezeback · legacy 5-insertion plan',
                    social_video: 'One video + social media promotion',
                    weekly: 'Weekly promotion (5 videos/month)',
                    thirty_days: '30-day promotion',
                  }[request.package_code] || request.package_code}
                </td>
                <td style={{ padding: '12px 16px', fontWeight: 600 }}>RWF {Number(request.package_price_rwf || 0).toLocaleString('en-US')}</td>
                <td style={{ padding: '12px 16px' }}>{request.status === 'paid' ? 'Paid' : request.status === 'payment_pending' ? 'Payment pending' : request.status === 'cancelled' ? 'Cancelled' : 'Request sent'}</td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>{new Date(request.updated_at || request.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const inputStyle = { display: 'block', border: '1.5px solid #e2e8f0', borderRadius: 8, padding: '9px 14px', fontSize: 14, fontFamily: 'inherit', outline: 'none', width: '100%', boxSizing: 'border-box' };
const pageBtn = { background: '#f4f5f7', border: '1px solid #e2e8f0', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontSize: 13 };
const fieldLabel = { display: 'block', color: 'var(--admin-text-secondary)', fontSize: 12, fontWeight: 600 };
