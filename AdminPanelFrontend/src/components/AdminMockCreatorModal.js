import React, { useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminFetch } from '../utils/adminApi';

const TIKTOK_PACKAGES = [
  ['brand_visit_video', 'Brand visit video'],
  ['creator_location_video', 'Creator-location video'],
  ['creator_captured_photo', 'Creator-captured photo'],
  ['advertiser_image_post', 'Advertiser-provided image post'],
  ['story', 'Story'],
];
const INSTAGRAM_PACKAGES = [
  ['brand_visit_video', 'Brand visit video'],
  ['creator_location_video', 'Creator-location video'],
  ['creator_captured_photo', 'Creator-captured photo'],
  ['advertiser_image_post', 'Advertiser-provided image post'],
  ['story', 'Story'],
];
const PROVIDERS = [
  ['youtube', 'YouTube'],
  ['tiktok', 'TikTok'],
  ['instagram', 'Instagram'],
];
const EMPTY_PLATFORM = {
  enabled: false,
  username: '',
  channelName: '',
  followers: '',
  subscribers: '',
  totalViews: '',
  profileUrl: '',
  avatarUrl: '',
  featuredContentUrl: '',
  featuredThumbnailUrl: '',
  packagePrices: {},
};
const INPUT = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid var(--admin-border)',
  borderRadius: 8,
  padding: '9px 11px',
  color: 'var(--admin-text-primary)',
  background: 'var(--yp-raised)',
  outline: 'none',
};
const LABEL = {
  display: 'block',
  marginBottom: 6,
  color: 'var(--admin-text-secondary)',
  fontSize: 12,
  fontWeight: 600,
};

function initialForm() {
  return {
    name: '',
    avatarUrl: '',
    whatTheyDo: '',
    platforms: {
      youtube: { ...EMPTY_PLATFORM },
      tiktok: { ...EMPTY_PLATFORM },
      instagram: { ...EMPTY_PLATFORM },
    },
  };
}

export default function AdminMockCreatorModal({ onClose, onSaved }) {
  const { adminHeaders } = useAdminAuth();
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updatePlatform = (provider, key, value) => setForm((current) => ({
    ...current,
    platforms: {
      ...current.platforms,
      [provider]: { ...current.platforms[provider], [key]: value },
    },
  }));
  const updatePackagePrice = (provider, code, value) => setForm((current) => ({
    ...current,
    platforms: {
      ...current.platforms,
      [provider]: {
        ...current.platforms[provider],
        packagePrices: { ...current.platforms[provider].packagePrices, [code]: value },
      },
    },
  }));

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    const enabled = PROVIDERS.filter(([provider]) => form.platforms[provider].enabled);
    if (!enabled.length) {
      setError('Select at least one social platform.');
      return;
    }
    setSaving(true);
    try {
      const result = await adminFetch('/users/mocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      }, adminHeaders);
      onSaved(result.creatorId);
    } catch (saveError) {
      setError(saveError.message || 'Could not create mock creator');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={overlay} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="mock-creator-title" style={modal}>
        <header style={header}>
          <div>
            <h2 id="mock-creator-title" style={{ margin: 0, fontSize: 21, fontWeight: 700 }}>Add mock creator</h2>
            <p style={{ margin: '6px 0 0', color: 'var(--admin-text-secondary)', fontSize: 13 }}>
              One creator profile can include any combination of YouTube, TikTok and Instagram.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={closeButton}>×</button>
        </header>

        <form onSubmit={save}>
          <section style={section}>
            <h3 style={sectionTitle}>Creator profile</h3>
            <div style={grid}>
              <Field label="Creator display name">
                <input required maxLength={255} style={INPUT} value={form.name} onChange={(event) => update('name', event.target.value)} />
              </Field>
              <Field label="Creator profile image URL">
                <input required type="url" maxLength={2048} style={INPUT} value={form.avatarUrl} onChange={(event) => update('avatarUrl', event.target.value)} placeholder="https://…" />
              </Field>
            </div>
            <Field label="What they create">
              <input maxLength={100} style={INPUT} value={form.whatTheyDo} onChange={(event) => update('whatTheyDo', event.target.value)} placeholder="Food, travel and lifestyle videos" />
            </Field>
          </section>

          <section style={section}>
            <h3 style={sectionTitle}>Social platforms</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginBottom: 18 }}>
              {PROVIDERS.map(([provider, label]) => (
                <label key={provider} style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--admin-text-primary)', fontSize: 14, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={form.platforms[provider].enabled}
                    onChange={(event) => updatePlatform(provider, 'enabled', event.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>
            {PROVIDERS.filter(([provider]) => form.platforms[provider].enabled).map(([provider, label]) => {
              const platform = form.platforms[provider];
              const packages = provider === 'tiktok' ? TIKTOK_PACKAGES : provider === 'instagram' ? INSTAGRAM_PACKAGES : [];
              return (
                <div key={provider} style={platformSection}>
                  <h4 style={{ margin: '0 0 14px', fontSize: 15 }}>{label}</h4>
                  <div style={grid}>
                    <Field label={provider === 'youtube' ? 'Channel name' : 'Username'}>
                      <input
                        required
                        maxLength={255}
                        style={INPUT}
                        value={provider === 'youtube' ? platform.channelName : platform.username}
                        onChange={(event) => updatePlatform(provider, provider === 'youtube' ? 'channelName' : 'username', event.target.value)}
                        placeholder={provider === 'youtube' ? 'Channel name' : '@creator'}
                      />
                    </Field>
                    <Field label={provider === 'youtube' ? 'Subscribers' : 'Followers'}>
                      <input
                        required
                        type="number"
                        min="0"
                        max="2147483647"
                        style={INPUT}
                        value={provider === 'youtube' ? platform.subscribers : platform.followers}
                        onChange={(event) => updatePlatform(provider, provider === 'youtube' ? 'subscribers' : 'followers', event.target.value)}
                      />
                    </Field>
                  </div>
                  {provider === 'youtube' && (
                    <Field label="Total views">
                      <input required type="number" min="0" style={INPUT} value={platform.totalViews} onChange={(event) => updatePlatform(provider, 'totalViews', event.target.value)} />
                    </Field>
                  )}
                  <div style={grid}>
                    <Field label="Platform profile image URL">
                      <input required type="url" maxLength={2048} style={INPUT} value={platform.avatarUrl} onChange={(event) => updatePlatform(provider, 'avatarUrl', event.target.value)} placeholder="https://…" />
                    </Field>
                    <Field label="Profile URL (optional)">
                      <input type="url" maxLength={2048} style={INPUT} value={platform.profileUrl} onChange={(event) => updatePlatform(provider, 'profileUrl', event.target.value)} placeholder={`https://${provider}.com/...`} />
                    </Field>
                  </div>
                  <div style={grid}>
                    <Field label="Featured video/post URL (optional)">
                      <input type="url" maxLength={2048} style={INPUT} value={platform.featuredContentUrl} onChange={(event) => updatePlatform(provider, 'featuredContentUrl', event.target.value)} placeholder="https://…" />
                    </Field>
                    <Field label="Featured thumbnail URL (optional)">
                      <input type="url" maxLength={2048} style={INPUT} value={platform.featuredThumbnailUrl} onChange={(event) => updatePlatform(provider, 'featuredThumbnailUrl', event.target.value)} placeholder="https://…" />
                    </Field>
                  </div>
                  {packages.length > 0 && (
                    <>
                      <p style={helper}>Set every package price in RWF.</p>
                      <div style={grid}>
                        {packages.map(([code, title]) => (
                          <Field key={code} label={title}>
                            <input
                              required
                              type="number"
                              min="500"
                              max="50000000"
                              step="1"
                              style={INPUT}
                              value={platform.packagePrices[code] || ''}
                              onChange={(event) => updatePackagePrice(provider, code, event.target.value)}
                            />
                          </Field>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </section>

          {error && <p role="alert" style={errorStyle}>{error}</p>}
          <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
            <button type="button" onClick={onClose} style={secondaryButton}>Cancel</button>
            <button type="submit" disabled={saving} style={{ ...primaryButton, opacity: saving ? 0.65 : 1 }}>
              {saving ? 'Creating…' : 'Create mock creator'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'block', marginBottom: 14, color: 'var(--admin-text-primary)', fontSize: 13, fontWeight: 600 }}>
      <span style={LABEL}>{label}</span>
      {children}
    </label>
  );
}

const overlay = { position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' };
const modal = { width: 'min(880px, 100%)', maxHeight: 'min(92vh, 980px)', overflowY: 'auto', padding: 24, borderRadius: 16, background: 'var(--admin-surface)', border: '1px solid var(--admin-border)', color: 'var(--admin-text-primary)', boxShadow: '0 24px 80px rgba(0,0,0,0.4)' };
const header = { display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', marginBottom: 20 };
const closeButton = { border: 0, background: 'transparent', color: 'var(--admin-text-secondary)', fontSize: 26, cursor: 'pointer', lineHeight: 1 };
const section = { marginBottom: 18, padding: 16, border: '1px solid var(--admin-border)', borderRadius: 12, background: 'var(--yp-surface)' };
const platformSection = { marginTop: 14, padding: 14, border: '1px solid var(--admin-border)', borderRadius: 10, background: 'var(--admin-surface)' };
const sectionTitle = { margin: '0 0 14px', fontSize: 14, fontWeight: 700 };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0 14px' };
const helper = { margin: '0 0 12px', color: 'var(--admin-text-secondary)', fontSize: 12 };
const errorStyle = { color: '#b91c1c', background: '#fef2f2', padding: '10px 12px', borderRadius: 8, fontSize: 13 };
const secondaryButton = { border: '1px solid var(--admin-border)', background: 'var(--yp-raised)', color: 'var(--admin-text-primary)', borderRadius: 8, padding: '9px 16px', cursor: 'pointer', fontWeight: 600 };
const primaryButton = { border: '1px solid var(--admin-accent)', background: 'var(--admin-accent)', color: '#fff', borderRadius: 8, padding: '9px 16px', cursor: 'pointer', fontWeight: 600 };
