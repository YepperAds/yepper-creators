import React, { useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminFetch } from '../utils/adminApi';

const TIKTOK_PRICES = [
  ['brand_visit_video', 'Brand visit video'],
  ['creator_location_video', 'Creator-location video'],
  ['creator_captured_photo', 'Creator-captured photo'],
  ['story', 'Story'],
];
const INSTAGRAM_PRICES = [
  ['brand_visit_video', 'Brand visit video'],
  ['creator_location_video', 'Creator-location video'],
  ['creator_captured_photo', 'Creator-captured photo'],
  ['advertiser_image_post', 'Advertiser-provided image post'],
  ['story', 'Story'],
];

const EMPTY_PLATFORM = { username: '', profileUrl: '', avatarUrl: '', followers: '', totalViews: '' };
const FIELD_STYLE = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid var(--admin-border)',
  borderRadius: 8,
  padding: '10px 12px',
  color: 'var(--admin-text-primary)',
  background: 'var(--yp-raised)',
  outline: 'none',
};
const LABEL_STYLE = {
  display: 'block',
  marginBottom: 6,
  color: 'var(--admin-text-secondary)',
  fontSize: 12,
  fontWeight: 600,
};

function platformValues(profile, provider) {
  return { ...EMPTY_PLATFORM, ...(profile?.platforms?.[provider] || {}) };
}

export default function AdminCreatorProfileModal({ user, onClose, onSaved }) {
  const { adminHeaders } = useAdminAuth();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    adminFetch(`/users/${user._id}/profile`, {}, adminHeaders)
      .then(({ profile }) => {
        if (!active) return;
        const tiktok = platformValues(profile, 'tiktok');
        setForm({
          name: profile.name || user.name || '',
          username: profile.username || user.username || '',
          avatarUrl: profile.avatarUrl || user.avatar || '',
          bio: profile.bio || '',
          whatTheyDo: profile.whatTheyDo || '',
          city: profile.city || '',
          categories: (profile.categories || []).join(', '),
          platforms: {
            tiktok: {
              ...tiktok,
              packagePrices: tiktok.packagePrices || Object.fromEntries(
                TIKTOK_PRICES
                  .filter(([code]) => tiktok.adminPackagePrices?.[code] != null)
                  .map(([code]) => [code, tiktok.adminPackagePrices[code]]),
              ),
            },
            youtube: platformValues(profile, 'youtube'),
            instagram: {
              ...platformValues(profile, 'instagram'),
              packagePrices: profile.platforms?.instagram?.adminPackagePrices || {},
            },
          },
        });
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || 'Could not load this profile');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [adminHeaders, user._id, user.name, user.username]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updatePlatform = (provider, key, value) => setForm((current) => ({
    ...current,
    platforms: {
      ...current.platforms,
      [provider]: { ...current.platforms[provider], [key]: value },
    },
  }));
  const updateTikTokPrice = (code, value) => setForm((current) => ({
    ...current,
    platforms: {
      ...current.platforms,
      tiktok: {
        ...current.platforms.tiktok,
        packagePrices: { ...current.platforms.tiktok.packagePrices, [code]: value },
      },
    },
  }));
  const updateInstagramPrice = (code, value) => setForm((current) => ({
    ...current,
    platforms: {
      ...current.platforms,
      instagram: {
        ...current.platforms.instagram,
        packagePrices: { ...current.platforms.instagram.packagePrices, [code]: value },
      },
    },
  }));

  const save = async (event) => {
    event.preventDefault();
    if (!form || saving) return;
    setError('');
    setSaving(true);
    try {
      const tiktokPrices = form.platforms.tiktok.packagePrices || {};
      const hasAnyTikTokPrice = TIKTOK_PRICES.some(([code]) => String(tiktokPrices[code] ?? '').trim());
      const hasAllTikTokPrices = TIKTOK_PRICES.every(([code]) => String(tiktokPrices[code] ?? '').trim());
      if (hasAnyTikTokPrice && !hasAllTikTokPrices) {
        throw new Error('Enter all four TikTok package prices, or leave them all blank to use the default prices.');
      }
      const instagramPrices = form.platforms.instagram.packagePrices || {};
      const hasAnyInstagramPrice = INSTAGRAM_PRICES.some(([code]) => String(instagramPrices[code] ?? '').trim());
      const hasAllInstagramPrices = INSTAGRAM_PRICES.every(([code]) => String(instagramPrices[code] ?? '').trim());
      if (hasAnyInstagramPrice && !hasAllInstagramPrices) {
        throw new Error('Enter all five Instagram package prices, or leave them all blank to use the default prices.');
      }

      const payload = {
        name: form.name,
        username: form.username,
        avatarUrl: form.avatarUrl,
        bio: form.bio,
        whatTheyDo: form.whatTheyDo,
        city: form.city,
        categories: form.categories.split(',').map((category) => category.trim()).filter(Boolean),
        platforms: {
          ...form.platforms,
          tiktok: {
            ...form.platforms.tiktok,
            ...(hasAllTikTokPrices ? { packagePrices: tiktokPrices } : { packagePrices: undefined }),
          },
          instagram: {
            ...form.platforms.instagram,
            ...(hasAllInstagramPrices ? { packagePrices: instagramPrices } : { packagePrices: undefined }),
          },
        },
      };
      const result = await adminFetch(`/users/${user._id}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, adminHeaders);
      onSaved(result.profile);
    } catch (saveError) {
      setError(saveError.message || 'Could not save this profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={overlay} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="creator-profile-title" style={modal}>
        <header style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', marginBottom: 22 }}>
          <div>
            <h2 id="creator-profile-title" style={{ margin: 0, fontSize: 21, fontWeight: 700 }}>
              {user.profileExists ? 'Edit creator profile' : 'Create creator profile'}
            </h2>
            <p style={{ margin: '6px 0 0', color: 'var(--admin-text-secondary)', fontSize: 13 }}>{user.name} · {user.email}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={closeButton}>×</button>
        </header>

        {loading ? (
          <p style={{ color: 'var(--admin-text-secondary)', padding: '20px 0' }}>Loading profile…</p>
        ) : !form ? (
          <p role="alert" style={errorStyle}>{error || 'Could not load this profile'}</p>
        ) : form && (
          <form onSubmit={save}>
            <div style={section}>
              <h3 style={sectionTitle}>Public profile</h3>
              <div style={grid}>
                <Field label="Display name">
                  <input required maxLength={255} style={FIELD_STYLE} value={form.name} onChange={(event) => update('name', event.target.value)} />
                </Field>
                <Field label="Public profile URL name">
                  <input required maxLength={50} style={FIELD_STYLE} value={form.username} onChange={(event) => update('username', event.target.value)} />
                </Field>
              </div>
              <Field label="Creator profile image URL">
                <input required type="url" maxLength={2048} style={FIELD_STYLE} value={form.avatarUrl} onChange={(event) => update('avatarUrl', event.target.value)} placeholder="https://…" />
              </Field>
              <Field label="What they create">
                <input maxLength={100} style={FIELD_STYLE} value={form.whatTheyDo} onChange={(event) => update('whatTheyDo', event.target.value)} placeholder="e.g. Food, travel and lifestyle videos" />
              </Field>
              <Field label="Public bio">
                <textarea maxLength={160} rows={3} style={{ ...FIELD_STYLE, resize: 'vertical' }} value={form.bio} onChange={(event) => update('bio', event.target.value)} />
              </Field>
              <div style={grid}>
                <Field label="City">
                  <input maxLength={100} style={FIELD_STYLE} value={form.city} onChange={(event) => update('city', event.target.value)} placeholder="Kigali" />
                </Field>
                <Field label="Categories (comma-separated, up to 10)">
                  <input maxLength={420} style={FIELD_STYLE} value={form.categories} onChange={(event) => update('categories', event.target.value)} placeholder="Food, Travel, Lifestyle" />
                </Field>
              </div>
            </div>

            {['tiktok', 'youtube', 'instagram'].map((provider) => {
              const platform = form.platforms[provider] || EMPTY_PLATFORM;
              const label = provider === 'youtube' ? 'YouTube' : provider === 'tiktok' ? 'TikTok (optional)' : 'Instagram (optional)';
              const linked = Boolean(platform.oauthConnected);
              return (
                <div key={provider} style={section}>
                  <h3 style={sectionTitle}>{label}</h3>
                  {linked && <p style={helper}>Connected account details are managed by the creator’s linked account.</p>}
                  <div style={grid}>
                    <Field label={provider === 'youtube' ? 'Channel name' : 'Username / handle'}>
                      <input maxLength={255} style={FIELD_STYLE} value={platform.username || ''} disabled={linked} onChange={(event) => updatePlatform(provider, 'username', event.target.value)} placeholder={provider === 'youtube' ? 'Channel name' : '@creator'} />
                    </Field>
                    <Field label={provider === 'youtube' ? 'Subscribers' : 'Followers'}>
                      <input type="number" min="0" max="2000000000" style={FIELD_STYLE} value={platform.followers ?? ''} disabled={linked} onChange={(event) => updatePlatform(provider, 'followers', event.target.value)} />
                    </Field>
                  </div>
                  <Field label="Profile URL (optional)">
                    <input type="url" maxLength={2048} style={FIELD_STYLE} value={platform.profileUrl || ''} disabled={linked} onChange={(event) => updatePlatform(provider, 'profileUrl', event.target.value)} placeholder={`https://${provider}.com/...`} />
                  </Field>
                  <div style={grid}>
                    <Field label="Platform profile image URL">
                      <input required={Boolean(platform.username)} type="url" maxLength={2048} style={FIELD_STYLE} value={platform.avatarUrl || ''} onChange={(event) => updatePlatform(provider, 'avatarUrl', event.target.value)} placeholder="https://…" />
                    </Field>
                    {provider === 'youtube' && (
                      <Field label="Total views">
                        <input type="number" min="0" max="9007199254740991" style={FIELD_STYLE} value={platform.totalViews ?? ''} disabled={linked} onChange={(event) => updatePlatform(provider, 'totalViews', event.target.value)} />
                      </Field>
                    )}
                  </div>
                  {provider === 'tiktok' && (
                    <div style={{ marginTop: 16 }}>
                      <p style={{ ...LABEL_STYLE, marginBottom: 10 }}>TikTok package prices (RWF, creator earnings)</p>
                      <div style={grid}>
                        {TIKTOK_PRICES.map(([code, title]) => (
                          <Field key={code} label={title}>
                            <input
                              type="number"
                              min="500"
                              max="50000000"
                              step="1"
                              style={FIELD_STYLE}
                              value={platform.packagePrices?.[code] ?? ''}
                              onChange={(event) => updateTikTokPrice(code, event.target.value)}
                              placeholder="Default for follower tier"
                            />
                          </Field>
                        ))}
                      </div>
                      <p style={helper}>Leave all five blank to use the existing follower-tier prices.</p>
                    </div>
                  )}
                  {provider === 'youtube' && (
                    <Field label="YouTube channel package price (RWF/month)">
                      <input type="number" min="500" max="50000000" step="1" style={FIELD_STYLE} value={platform.monthlyPrice ?? ''} onChange={(event) => updatePlatform(provider, 'monthlyPrice', event.target.value)} />
                    </Field>
                  )}
                  {provider === 'instagram' && (
                    <div style={{ marginTop: 16 }}>
                      <p style={{ ...LABEL_STYLE, marginBottom: 10 }}>Instagram package prices (RWF)</p>
                      <div style={grid}>
                        {INSTAGRAM_PRICES.map(([code, title]) => (
                          <Field key={code} label={title}>
                            <input
                              type="number"
                              min="500"
                              max="50000000"
                              step="1"
                              style={FIELD_STYLE}
                              value={platform.packagePrices?.[code] ?? ''}
                              onChange={(event) => updateInstagramPrice(code, event.target.value)}
                              placeholder="Default for follower tier"
                            />
                          </Field>
                        ))}
                      </div>
                      <p style={helper}>Leave all four blank to use the existing follower-tier prices.</p>
                    </div>
                  )}
                </div>
              );
            })}

            {error && <p role="alert" style={errorStyle}>{error}</p>}
            <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
              <button type="button" onClick={onClose} style={secondaryButton}>Cancel</button>
              <button type="submit" disabled={saving} style={{ ...primaryButton, opacity: saving ? 0.65 : 1 }}>
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'block', marginBottom: 14, color: 'var(--admin-text-primary)', fontSize: 13, fontWeight: 600 }}>
      <span style={LABEL_STYLE}>{label}</span>
      {children}
    </label>
  );
}

const overlay = {
  position: 'fixed',
  inset: 0,
  zIndex: 1100,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  background: 'rgba(0,0,0,.72)',
};
const modal = {
  width: 'min(760px, 100%)',
  maxHeight: 'calc(100dvh - 32px)',
  overflowY: 'auto',
  border: '1px solid var(--admin-border)',
  borderRadius: 14,
  padding: 'clamp(18px, 4vw, 30px)',
  background: 'var(--admin-surface)',
  color: 'var(--admin-text-primary)',
  boxShadow: '0 24px 80px rgba(0,0,0,.45)',
};
const closeButton = {
  border: 0,
  borderRadius: 8,
  width: 36,
  height: 36,
  color: 'var(--admin-text-secondary)',
  background: 'var(--yp-raised)',
  fontSize: 24,
  cursor: 'pointer',
};
const section = {
  padding: '18px 0 4px',
  borderTop: '1px solid var(--admin-border)',
};
const sectionTitle = {
  margin: '0 0 14px',
  color: 'var(--admin-text-primary)',
  fontSize: 15,
  fontWeight: 700,
};
const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
  gap: '0 14px',
};
const helper = {
  margin: '-6px 0 12px',
  color: 'var(--admin-text-secondary)',
  fontSize: 12,
  lineHeight: 1.5,
};
const errorStyle = {
  color: '#ff9380',
  background: 'rgba(232,71,43,.12)',
  border: '1px solid rgba(232,71,43,.3)',
  borderRadius: 8,
  padding: 12,
  fontSize: 13,
};
const primaryButton = {
  background: 'var(--admin-accent)',
  color: '#fff',
  border: 0,
  borderRadius: 8,
  padding: '10px 16px',
  fontWeight: 700,
  cursor: 'pointer',
};
const secondaryButton = {
  background: 'var(--yp-raised)',
  color: 'var(--admin-text-primary)',
  border: '1px solid var(--admin-border)',
  borderRadius: 8,
  padding: '10px 16px',
  fontWeight: 600,
  cursor: 'pointer',
};
