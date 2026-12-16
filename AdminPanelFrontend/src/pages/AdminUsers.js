// admin/pages/AdminUsers.js
import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminFetch } from '../utils/adminApi';
import GrantModal from '../components/GrantModal';
import AdminCreatorProfileModal from '../components/AdminCreatorProfileModal';
import AdminMockCreatorModal from '../components/AdminMockCreatorModal';
import AdminLinkMockAccountModal from '../components/AdminLinkMockAccountModal';
import AdminDeleteAccountModal from '../components/AdminDeleteAccountModal';
import AdminYoutubers from './AdminYoutubers';
import AdminTiktoks from './AdminTiktoks';
import AdminInstagrams from './AdminInstagrams';

const BADGE = {
  pending:   { bg: '#fffbeb', color: '#92400e', label: 'Grant pending' },
  completed: { bg: '#f0fff4', color: '#276749', label: 'Grant used' },
};

export default function AdminUsers() {
  const { adminHeaders } = useAdminAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'users';
  const [users,   setUsers]   = useState([]);
  const [total,   setTotal]   = useState(0);
  const [loading, setLoading] = useState(true);
  const [search,  setSearch]  = useState('');
  const [page,    setPage]    = useState(1);
  const [grantTarget, setGrantTarget] = useState(null); // {user, website}
  const [profileTarget, setProfileTarget] = useState(null);
  const [linkTarget, setLinkTarget] = useState(null);
  const [createMockOpen, setCreateMockOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');
  const [paymentModeBusy, setPaymentModeBusy] = useState({});
  const [paymentModeError, setPaymentModeError] = useState('');
  const [paymentModeNotice, setPaymentModeNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await adminFetch(`/users?search=${encodeURIComponent(search)}&page=${page}&limit=20`, {}, adminHeaders);
      setUsers(d.users);
      setTotal(d.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [search, page, adminHeaders]);

  useEffect(() => { load(); }, [load]);

  // Debounce search
  const [searchInput, setSearchInput] = useState('');
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const pages = Math.ceil(total / 20);
  const copyLink = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus(`${label} copied`);
    } catch (error) {
      console.error(`Could not copy ${label.toLowerCase()}:`, error);
      setCopyStatus(`Could not copy ${label.toLowerCase()}. Check browser clipboard permissions.`);
    }
  };

  const togglePaymentMode = async (user) => {
    const acceptsPayments = !user.acceptsPayments;
    setPaymentModeBusy((current) => ({ ...current, [user._id]: true }));
    setPaymentModeError('');
    setPaymentModeNotice('');
    try {
      const result = await adminFetch(`/mock-accounts/${encodeURIComponent(user._id)}/payment-mode`, {
        method: 'PUT',
        body: JSON.stringify({ acceptsPayments }),
      }, adminHeaders);
      setUsers((current) => current.map((item) => (
        item._id === user._id ? { ...item, acceptsPayments: result.data.acceptsPayments } : item
      )));
      setPaymentModeNotice(`${user.name} now ${result.data.acceptsPayments ? 'accepts paid bookings' : 'receives booking requests only'}.`);
    } catch (error) {
      setPaymentModeError(error.message || 'Could not update payment mode.');
    } finally {
      setPaymentModeBusy((current) => ({ ...current, [user._id]: false }));
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: '0 0 4px 0', fontSize: 24, fontWeight: 700 }}>Users</h2>
          <p style={{ margin: 0, color: 'var(--admin-text-secondary)', fontSize: 14 }}>
            {activeTab === 'users' ? `${total} total users` : 'Manage connected and mock creator accounts'}
          </p>
        </div>
        {activeTab === 'users' && (
          <button type="button" onClick={() => setCreateMockOpen(true)} style={primaryButton}>
            + Add mock creator
          </button>
        )}
      </div>

      <div role="tablist" aria-label="User accounts" style={tabList}>
        {[
          ['users', 'Users'],
          ['youtube', 'YouTube'],
          ['tiktok', 'TikTok'],
          ['instagram', 'Instagram'],
        ].map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => setSearchParams(tab === 'users' ? {} : { tab })}
            style={{ ...tabButton, ...(activeTab === tab ? activeTabButton : {}) }}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab !== 'users' ? (
        activeTab === 'youtube' ? <AdminYoutubers hideMockCreation />
          : activeTab === 'tiktok' ? <AdminTiktoks hideMockCreation />
            : activeTab === 'instagram' ? <AdminInstagrams hideMockCreation />
              : <p role="alert">Unknown user panel.</p>
      ) : (
      <>
      {paymentModeError && <p role="alert" style={errorNotice}>{paymentModeError}</p>}
      {paymentModeNotice && <p role="status" style={successNotice}>{paymentModeNotice}</p>}

      {/* Search */}
      <div style={{ marginBottom: 20 }}>
        <input
          style={{ ...inputStyle, maxWidth: 340 }}
          placeholder="Search by name or email…"
          value={searchInput}
          onChange={e => setSearchInput(e.target.value)}
        />
      </div>
      {copyStatus && (
        <p role="status" style={{ margin: '-8px 0 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
          {copyStatus}
        </p>
      )}

      {/* Table */}
      <div style={{ background: 'var(--admin-surface)', border: '1px solid var(--admin-border)', borderRadius: 12, overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 1360, borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: 'var(--yp-surface)' }}>
            <tr>
              {['Name','Email','Platforms','Websites','Status','Payment mode','Verified','Joined','Profile','Invite link','Requests','Actions'].map(h => (
                <th key={h} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--admin-text-secondary)', fontWeight: 600, fontSize: 12, borderBottom: '1px solid var(--admin-border)', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>Loading…</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: 40, color: 'var(--admin-text-secondary)' }}>No users found</td></tr>
            ) : users.map(u => {
              const badge = u.grantStatus ? BADGE[u.grantStatus] : null;
              return (
                <tr key={u._id} style={{ borderBottom: '1px solid var(--admin-border)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 500 }}>
                    <Link to={`/users/${u._id}`} style={{ color: 'var(--admin-text-primary)', textDecoration: 'none' }}>
                      {u.name} {u.is_mock && <span style={mockBadge}>Mock</span>}
                    </Link>
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)' }}>{u.email}</td>
                  <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', whiteSpace: 'nowrap' }}>
                    {(u.profilePlatforms || []).map((platform) => (
                      <span key={platform} style={platformBadge}>{platform}</span>
                    ))}
                    {!u.profilePlatforms?.length && '—'}
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)' }}>{u.websiteCount}</td>
                  <td style={{ padding: '12px 16px' }}>
                    {badge
                      ? <span style={{ background: 'var(--yp-raised)', color: 'var(--admin-text-primary)', padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600 }}>{badge.label}</span>
                      : <span style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>—</span>
                    }
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    {u.is_mock ? (
                      <div>
                        <span style={{ display: 'block', marginBottom: 7, color: u.acceptsPayments ? '#7b581b' : '#21633c', fontSize: 12, fontWeight: 700 }}>
                          {u.acceptsPayments ? 'Paid bookings' : 'Requests only'}
                        </span>
                        <button
                          type="button"
                          disabled={Boolean(paymentModeBusy[u._id])}
                          onClick={() => togglePaymentMode(u)}
                          style={{
                            ...smallButton,
                            color: u.acceptsPayments ? '#7b581b' : '#21633c',
                            background: u.acceptsPayments ? '#fff6e8' : '#e8f6ee',
                            borderColor: u.acceptsPayments ? '#ead6b2' : '#b7dec6',
                            opacity: paymentModeBusy[u._id] ? 0.6 : 1,
                          }}
                        >
                          {paymentModeBusy[u._id] ? 'Saving…' : u.acceptsPayments ? 'Switch to requests' : 'Accept payments'}
                        </button>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>Creator-managed</span>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ color: u.isVerified ? '#4ade80' : '#f87171', fontSize: 12, fontWeight: 500 }}>
                      {u.isVerified ? '✓ Yes' : '✗ No'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {u.profileUrl ? (
                        <>
                          <a href={u.profileUrl} target="_blank" rel="noreferrer" style={smallLink}>
                            {u.profileTransferred ? 'Open claimed profile' : 'View page'}
                          </a>
                          <button type="button" onClick={() => copyLink(u.profileUrl, u.profileTransferred ? 'Claimed profile link' : 'Profile link')} style={smallButton}>Copy link</button>
                        </>
                      ) : (
                        <span style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>No profile yet</span>
                      )}
                      {u.profileTransferred ? (
                        <span style={usedBadge}>Claimed by {u.profileTransferredTo}</span>
                      ) : (
                        <button type="button" onClick={() => setProfileTarget(u)} style={smallButton}>
                          {u.profileExists ? 'Edit profile' : 'Create profile'}
                        </button>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    {!u.profileInviteRequired ? (
                      <span style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>—</span>
                    ) : u.profileInviteUrl ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <a href={u.profileInviteUrl} target="_blank" rel="noreferrer" title={u.profileInviteUrl} style={smallUrl}>Invite link</a>
                        <button type="button" onClick={() => copyLink(u.profileInviteUrl, 'Invite link')} style={smallButton}>Copy</button>
                        {(u.profileInviteAcceptedAt || u.profileInviteUsedAt) && (
                          <span style={usedBadge}>Used</span>
                        )}
                      </div>
                    ) : (
                      <span style={(u.profileInviteAcceptedAt || u.profileInviteUsedAt) ? usedBadge : { color: 'var(--admin-text-secondary)', fontSize: 12 }}>
                        {u.profileInviteAcceptedAt || u.profileInviteUsedAt ? 'Used' : 'Unavailable'}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    {u.pendingRequestCount > 0 ? (
                      <span style={{ background: '#fffbeb', color: '#92400e', padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600 }}>
                        {u.pendingRequestCount} pending
                      </span>
                    ) : (
                      <span style={{ color: 'var(--admin-text-secondary)', fontSize: 12 }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Link to={`/users/${u._id}`}
                        style={smallLink}>
                        Details
                      </Link>
                      <Link to={`/users/${u._id}/content`}
                        style={smallLink}>
                        Content
                      </Link>
                      <button
                        onClick={() => setGrantTarget({ user: u })}
                        style={{ ...smallButton, color: '#fff', background: 'var(--admin-accent)', borderColor: 'var(--admin-accent)' }}>
                        Grant
                      </button>
                      {u.is_mock && !u.profileTransferred && (
                        <button type="button" onClick={() => setLinkTarget(u)} style={smallButton}>
                          Link to user
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        style={{ ...smallButton, color: '#DC2626', borderColor: '#DC262655' }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Pagination */}
        {pages > 1 && (
          <div style={{ display: 'flex', gap: 8, padding: '16px', justifyContent: 'center', borderTop: '1px solid #f0f0f0' }}>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} style={pageBtn}>← Prev</button>
            <span style={{ padding: '6px 12px', fontSize: 13, color: '#666' }}>{page} / {pages}</span>
            <button onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages} style={pageBtn}>Next →</button>
          </div>
        )}
      </div>

      {/* Grant modal */}
      {grantTarget && (
        <GrantModal
          user={grantTarget.user}
          onClose={() => setGrantTarget(null)}
          onSuccess={() => { setGrantTarget(null); load(); }}
        />
      )}
      {profileTarget && (
        <AdminCreatorProfileModal
          user={profileTarget}
          onClose={() => setProfileTarget(null)}
          onSaved={() => { setProfileTarget(null); load(); }}
        />
      )}
      {linkTarget && (
        <AdminLinkMockAccountModal
          user={linkTarget}
          adminHeaders={adminHeaders}
          onClose={() => setLinkTarget(null)}
          onSuccess={() => { setLinkTarget(null); load(); }}
        />
      )}
      {deleteTarget && (
        <AdminDeleteAccountModal
          user={deleteTarget}
          adminHeaders={adminHeaders}
          onClose={() => setDeleteTarget(null)}
          onDeleted={(message) => { setDeleteTarget(null); setPaymentModeNotice(message); load(); }}
        />
      )}
      {createMockOpen && (
        <AdminMockCreatorModal
          onClose={() => setCreateMockOpen(false)}
          onSaved={() => { setCreateMockOpen(false); load(); }}
        />
      )}
      </>
      )}
    </div>
  );
}

const inputStyle = { display: 'block', border: '1px solid var(--admin-border)', borderRadius: 8, padding: '9px 14px', fontSize: 14, fontFamily: 'inherit', outline: 'none', width: '100%', boxSizing: 'border-box', color: 'var(--admin-text-primary)', background: 'var(--yp-raised)' };
const pageBtn = { background: 'var(--yp-raised)', color: 'var(--admin-text-primary)', border: '1px solid var(--admin-border)', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontSize: 13 };
const smallLink = { fontSize: 12, color: 'var(--admin-text-primary)', border: '1px solid var(--admin-border)', padding: '5px 9px', borderRadius: 6, textDecoration: 'none', whiteSpace: 'nowrap', background: 'var(--yp-raised)' };
const smallButton = { fontSize: 12, color: 'var(--admin-text-primary)', border: '1px solid var(--admin-border)', padding: '5px 9px', borderRadius: 6, cursor: 'pointer', whiteSpace: 'nowrap', background: 'var(--yp-raised)' };
const smallUrl = { display: 'inline-block', maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12, color: 'var(--admin-text-secondary)', whiteSpace: 'nowrap' };
const usedBadge = { color: '#276749', background: '#f0fff4', padding: '3px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700 };
const tabList = { display: 'flex', gap: 6, marginBottom: 20, padding: 5, width: 'fit-content', borderRadius: 10, background: 'var(--yp-surface)' };
const tabButton = { border: 0, borderRadius: 7, padding: '8px 14px', color: 'var(--admin-text-secondary)', background: 'transparent', cursor: 'pointer', fontWeight: 600, fontSize: 13 };
const activeTabButton = { color: 'var(--admin-text-primary)', background: 'var(--admin-surface)', boxShadow: '0 1px 3px rgba(0,0,0,0.12)' };
const primaryButton = { border: '1px solid var(--admin-accent)', borderRadius: 8, padding: '9px 14px', color: '#fff', background: 'var(--admin-accent)', cursor: 'pointer', fontSize: 13, fontWeight: 700 };
const errorNotice = { margin: '14px 0', padding: '10px 14px', color: '#c53030', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 8, fontSize: 13 };
const successNotice = { margin: '14px 0', padding: '10px 14px', color: '#276749', background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 8, fontSize: 13 };
const mockBadge = { marginLeft: 6, padding: '2px 6px', borderRadius: 10, color: '#7c2d12', background: '#ffedd5', fontSize: 10, fontWeight: 700 };
const platformBadge = { display: 'inline-block', margin: '2px 4px 2px 0', padding: '3px 7px', borderRadius: 10, color: 'var(--admin-text-primary)', background: 'var(--yp-raised)', fontSize: 10, textTransform: 'capitalize' };
