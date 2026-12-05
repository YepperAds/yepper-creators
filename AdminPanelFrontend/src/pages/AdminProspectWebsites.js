// admin/pages/AdminProspectWebsites.js
//
// Lets the admin manually add a website that isn't onboarded yet (no Yepper
// script installed) so it shows up in the normal advertiser Explore/Advertise
// feed. Advertisers can pick ad spaces on it and "express interest" — no
// payment, no live booking — which lands in the Interests table below so the
// admin knows exactly who wants what before going to sign the site owner.
// YouTube channel package requests are also listed here.
import React, { useEffect, useState, useCallback } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminFetch } from '../utils/adminApi';

const ALLOWED_ICON_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/svg+xml', 'image/webp'];
const YOUTUBE_PACKAGE_NAMES = {
  month_1: 'Squeezeback · 1 month',
  month_3: 'Squeezeback · 3 months',
  month_6: 'Squeezeback · 6 months',
  corner_ad: 'Squeezeback · legacy 1-month plan',
  daily_30_days: 'Squeezeback · legacy 30-day plan',
  five_monthly: 'Squeezeback · legacy 5-insertion plan',
  social_video: 'One video + social media promotion',
  weekly: 'Weekly promotion (5 videos/month)',
  thirty_days: '30-day promotion',
};

const fmt = (n) => Number(n || 0).toLocaleString('en-US');

export default function AdminProspectWebsites() {
  const { adminHeaders } = useAdminAuth();
  const [spaceTypes, setSpaceTypes] = useState([]);
  const [websites, setWebsites] = useState([]);
  const [interests, setInterests] = useState([]);
  const [youtubeRequests, setYoutubeRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentModeBusy, setPaymentModeBusy] = useState({});

  const [websiteName, setWebsiteName] = useState('');
  const [websiteLink, setWebsiteLink] = useState('');
  const [selectedSpaces, setSelectedSpaces] = useState([]);
  const [iconPreview, setIconPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Send-invite modal — opened from a specific Advertiser Interests row, since
  // that's the proof ("someone actually wants to advertise here") worth
  // emailing the real site owner about.
  const [inviteModal, setInviteModal] = useState(null); // { websiteId, websiteName }
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteSending, setInviteSending] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSent, setInviteSent] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [meta, sites, ints, channelRequests] = await Promise.all([
        adminFetch('/prospect-websites/meta', {}, adminHeaders),
        adminFetch('/prospect-websites', {}, adminHeaders),
        adminFetch('/prospect-interests', {}, adminHeaders),
        adminFetch('/youtube-channel-requests', {}, adminHeaders),
      ]);
      setSpaceTypes(meta.data?.spaceTypes || []);
      setWebsites(sites.data || []);
      setInterests(ints.data || []);
      setYoutubeRequests(channelRequests.data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [adminHeaders]);

  useEffect(() => { load(); }, [load]);

  const toggleSpace = (type) => {
    setSelectedSpaces((prev) => (prev.includes(type) ? prev.filter((s) => s !== type) : [...prev, type]));
  };

  const handleIconChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_ICON_TYPES.includes(file.type)) return setFormError('Only JPEG, PNG, GIF, SVG, or WebP images are allowed.');
    if (file.size > 5 * 1024 * 1024) return setFormError('Image must be smaller than 5MB.');
    setFormError('');
    const reader = new FileReader();
    reader.onloadend = () => setIconPreview(reader.result);
    reader.readAsDataURL(file);
  };

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!websiteName.trim() || !websiteLink.trim()) return setFormError('Website name and URL are required.');
    if (selectedSpaces.length === 0) return setFormError('Select at least one ad space.');

    setSaving(true);
    try {
      await adminFetch('/prospect-websites', {
        method: 'POST',
        body: JSON.stringify({
          websiteName: websiteName.trim(),
          websiteLink: websiteLink.trim(),
          imageUrl: iconPreview || '',
          spaceTypes: selectedSpaces,
        }),
      }, adminHeaders);
      setWebsiteName('');
      setWebsiteLink('');
      setSelectedSpaces([]);
      setIconPreview('');
      load();
    } catch (e2) {
      setFormError(e2.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (site) => {
    if (!window.confirm(`Delete "${site.website_name}"? This can't be undone.`)) return;
    try {
      await adminFetch(`/prospect-websites/${site.id}`, { method: 'DELETE' }, adminHeaders);
      load();
    } catch (e) {
      window.alert(e.message);
    }
  };

  const toggleWebsitePaymentMode = async (site) => {
    const acceptsPayments = !site.accepts_payments;
    setPaymentModeBusy(current => ({ ...current, [site.id]: true }));
    try {
      await adminFetch(`/prospect-websites/${site.id}/payment-mode`, {
        method: 'PUT',
        body: JSON.stringify({ acceptsPayments }),
      }, adminHeaders);
      setWebsites(current => current.map(item => (
        item.id === site.id ? { ...item, accepts_payments: acceptsPayments } : item
      )));
    } catch (e) {
      setError(e.message || 'Could not update website payment mode.');
    } finally {
      setPaymentModeBusy(current => ({ ...current, [site.id]: false }));
    }
  };

  const openInvite = (websiteId, websiteName) => {
    setInviteModal({ websiteId, websiteName });
    setInviteEmail('');
    setInviteError('');
    setInviteSent(false);
  };
  const closeInvite = () => setInviteModal(null);

  const sendInvite = async () => {
    if (!inviteEmail.trim()) return setInviteError('Enter a recipient email.');
    setInviteSending(true);
    setInviteError('');
    try {
      await adminFetch(`/prospect-websites/${inviteModal.websiteId}/send-invite`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail.trim() }),
      }, adminHeaders);
      setInviteSent(true);
    } catch (e) {
      setInviteError(e.message);
    } finally {
      setInviteSending(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ margin: '0 0 4px 0', fontSize: 24, fontWeight: 700 }}>Prospect Websites</h2>
        <p style={{ margin: 0, color: 'var(--admin-text-secondary)', fontSize: 14 }}>
          Add a website you're pitching but haven't onboarded yet. Choose whether each listing can take paid bookings or should collect requests only; requests are shown below.
        </p>
      </div>

      {error && <div style={{ color: '#b91c1c', marginBottom: 16, fontSize: 13 }}>Error: {error}</div>}

      <form onSubmit={submit} style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', padding: 24, marginBottom: 32 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div>
            <label style={label}>Website name</label>
            <input value={websiteName} onChange={(e) => setWebsiteName(e.target.value)} placeholder="Palanomic" style={input} />
          </div>
          <div>
            <label style={label}>Website URL</label>
            <input value={websiteLink} onChange={(e) => setWebsiteLink(e.target.value)} placeholder="https://palanomic.com" style={input} />
          </div>
        </div>

        <label style={label}>Website logo (optional)</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          {iconPreview && (
            <img src={iconPreview} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'contain', border: '1px solid #e2e8f0', background: 'var(--admin-surface)' }} />
          )}
          <input type="file" accept="image/jpeg,image/png,image/gif,image/svg+xml,image/webp" onChange={handleIconChange} style={{ fontSize: 13 }} />
        </div>

        <label style={label}>Ad spaces</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {spaceTypes.map((type) => {
            const selected = selectedSpaces.includes(type);
            return (
              <button
                type="button"
                key={type}
                onClick={() => toggleSpace(type)}
                style={{
                  padding: '6px 14px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  border: selected ? '1.5px solid #111' : '1.5px solid #e2e8f0',
                  background: selected ? 'var(--admin-inverse-surface)' : 'var(--admin-surface)',
                  color: selected ? 'var(--admin-text-on-inverse)' : 'var(--admin-text-primary)',
                }}
              >
                {type}
              </button>
            );
          })}
        </div>

        {formError && <div style={{ color: '#b91c1c', marginBottom: 12, fontSize: 13 }}>{formError}</div>}
        <button type="submit" disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.6 : 1 }}>
          {saving ? 'Adding…' : '+ Add Prospect Website'}
        </button>
      </form>

      <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 12px 0' }}>Prospect Websites ({websites.length})</h3>
      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflow: 'hidden', marginBottom: 32 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>
              {['Website', 'URL', 'Ad Spaces', 'Interests', 'Payment mode', 'Added', ''].map((h) => (
                <th key={h} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>Loading…</td></tr>
            ) : websites.length === 0 ? (
              <tr><td colSpan={7} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>No prospect websites yet</td></tr>
            ) : websites.map((w) => (
              <tr key={w.id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>{w.website_name}</td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)' }}>
                  <a href={w.website_link} target="_blank" rel="noreferrer" style={{ color: '#1d4ed8' }}>{w.website_link}</a>
                </td>
                <td style={{ padding: '12px 16px', color: '#555' }}>{(w.spaces || []).map((s) => s.spaceType).join(', ')}</td>
                <td style={{ padding: '12px 16px', fontWeight: 600, color: w.interest_count > 0 ? '#166534' : '#aaa' }}>{w.interest_count}</td>
                <td style={{ padding: '12px 16px' }}>
                  <button type="button" onClick={() => toggleWebsitePaymentMode(w)} disabled={Boolean(paymentModeBusy[w.id])} style={{ padding: '5px 9px', border: '1px solid #d5d9e0', borderRadius: 6, background: w.accepts_payments ? '#fff6e8' : '#e8f6ee', color: w.accepts_payments ? '#7b581b' : '#21633c', fontWeight: 700, cursor: paymentModeBusy[w.id] ? 'wait' : 'pointer', whiteSpace: 'nowrap' }}>
                    {paymentModeBusy[w.id] ? 'Saving…' : w.accepts_payments ? 'Switch to requests' : 'Accept payments'}
                  </button>
                </td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>{new Date(w.created_at).toLocaleDateString()}</td>
                <td style={{ padding: '12px 16px' }}>
                  <button onClick={() => remove(w)} style={{ fontSize: 12, color: '#b91c1c', border: '1px solid #fecaca', background: 'var(--admin-surface)', padding: '4px 10px', borderRadius: 6, cursor: 'pointer' }}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 12px 0' }}>Advertiser Interests ({interests.length})</h3>
      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>
              {['Advertiser', 'Website', 'Ad Space', 'Requested', ''].map((h) => (
                <th key={h} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>Loading…</td></tr>
            ) : interests.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>No interest yet</td></tr>
            ) : interests.map((i) => (
              <tr key={i.id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>
                  {i.full_name || i.username || '—'}
                  {i.email && <div style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>{i.email}</div>}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <a href={i.website_link} target="_blank" rel="noreferrer" style={{ color: '#1d4ed8' }}>{i.website_name}</a>
                </td>
                <td style={{ padding: '12px 16px', color: '#555' }}>{i.space_type || i.category_name || '—'}</td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>{new Date(i.created_at).toLocaleString()}</td>
                <td style={{ padding: '12px 16px' }}>
                  <button
                    onClick={() => openInvite(i.website_id, i.website_name)}
                    style={{ fontSize: 12, color: '#1d4ed8', border: '1px solid #bfdbfe', background: 'var(--admin-surface)', padding: '4px 10px', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
                  >
                    Send Invite
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ fontSize: 16, fontWeight: 700, margin: '32px 0 12px 0' }}>YouTube Channel Requests ({youtubeRequests.length})</h3>
      <div style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: '#fafafa' }}>
            <tr>
              {['YouTube Channel', 'Advertiser', 'Package', 'Price', 'Status', 'Requested'].map((h) => (
                <th key={h} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 500, fontSize: 12, borderBottom: '1px solid #f0f0f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>Loading…</td></tr>
            ) : youtubeRequests.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>No YouTube channel requests yet</td></tr>
            ) : youtubeRequests.map((request) => (
              <tr key={request.id} style={{ borderBottom: '1px solid #f7f7f7' }}>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>{request.channel_names}</td>
                <td style={{ padding: '12px 16px', fontWeight: 500 }}>
                  {request.full_name || request.email || '—'}
                  {request.full_name && request.email && <div style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>{request.email}</div>}
                </td>
                <td style={{ padding: '12px 16px' }}>{YOUTUBE_PACKAGE_NAMES[request.package_code] || request.package_code}</td>
                <td style={{ padding: '12px 16px', fontWeight: 600 }}>RWF {Number(request.package_price_rwf || 0).toLocaleString('en-US')}</td>
                <td style={{ padding: '12px 16px' }}>{request.status === 'paid' ? 'Paid' : request.status === 'payment_pending' ? 'Payment pending' : request.status === 'cancelled' ? 'Cancelled' : 'Request sent'}</td>
                <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>{new Date(request.updated_at || request.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {inviteModal && (
        <div
          onClick={closeInvite}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--admin-surface)', borderRadius: 12, boxShadow: '0 10px 40px rgba(0,0,0,0.15)', padding: 24, width: 380, maxWidth: '90vw' }}
          >
            {inviteSent ? (
              <>
                <h3 style={{ margin: '0 0 8px 0', fontSize: 17, fontWeight: 700 }}>Invite sent</h3>
                <p style={{ margin: '0 0 20px 0', color: '#666', fontSize: 14 }}>
                  {inviteModal.websiteName} — the claim link was emailed to {inviteEmail}.
                </p>
                <button type="button" onClick={closeInvite} style={{ ...btnPrimary, width: '100%' }}>Done</button>
              </>
            ) : (
              <>
                <h3 style={{ margin: '0 0 4px 0', fontSize: 17, fontWeight: 700 }}>Send claim invite</h3>
                <p style={{ margin: '0 0 16px 0', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
                  Emails the real owner of <strong>{inviteModal.websiteName}</strong> a link to claim this listing — the ad spaces and advertiser interest already recorded come along with it.
                </p>
                <label style={label}>Recipient email</label>
                <input
                  type="email"
                  autoFocus
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="owner@realsite.com"
                  style={{ ...input, marginBottom: 12 }}
                  onKeyDown={(e) => { if (e.key === 'Enter') sendInvite(); }}
                />
                {inviteError && <div style={{ color: '#b91c1c', fontSize: 13, marginBottom: 12 }}>{inviteError}</div>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={closeInvite}
                    style={{ flex: 1, border: '1.5px solid #e2e8f0', background: 'var(--admin-surface)', color: '#333', padding: '10px 0', borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={sendInvite}
                    disabled={inviteSending}
                    style={{ ...btnPrimary, flex: 1, opacity: inviteSending ? 0.6 : 1 }}
                  >
                    {inviteSending ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const btnPrimary = { background: '#111', color: 'var(--admin-text-on-inverse)', border: 'none', padding: '10px 18px', borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer', display: 'inline-block' };
const label = { display: 'block', fontSize: 12, color: 'var(--admin-text-secondary)', fontWeight: 600, margin: '0 0 6px 0' };
const input = { display: 'block', width: '100%', border: '1.5px solid #e2e8f0', borderRadius: 8, padding: '9px 12px', fontSize: 14, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' };
