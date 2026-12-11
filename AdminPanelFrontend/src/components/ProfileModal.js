import React, { useState } from 'react';

const PACKAGE_DEFINITIONS = {
  youtube: [{ code: 'youtube_video', name: 'YouTube creator campaign' }],
  tiktok: [
    { code: 'brand_visit_video', name: 'Brand Visit Video' },
    { code: 'creator_location_video', name: 'Creator-Location Video' },
    { code: 'creator_captured_photo', name: 'Creator-Captured Photo' },
    { code: 'advertiser_image_post', name: 'Advertiser-Provided Image Post' },
    { code: 'story', name: 'Story' },
  ],
  instagram: [
    { code: 'creator_location_video', name: 'Creator-Location Video' },
    { code: 'creator_captured_photo', name: 'Creator-Captured Photo' },
    { code: 'advertiser_image_post', name: 'Advertiser-Provided Image Post' },
    { code: 'story', name: 'Story' },
  ],
};

const DEFAULT_PRICES = {
  youtube_video: 61_830,
  brand_visit_video: 30_000,
  creator_location_video: 25_000,
  creator_captured_photo: 15_000,
  advertiser_image_post: 8_000,
  story: 5_000,
};

function initialPackages(profile) {
  const saved = new Map((profile?.packages || []).map((item) => [`${item.platform}:${item.code}`, item]));
  return Object.entries(PACKAGE_DEFINITIONS).flatMap(([platform, items]) => items.map((item) => {
    const current = saved.get(`${platform}:${item.code}`);
    return {
      platform,
      code: item.code,
      name: item.name,
      creatorPrice: current?.creatorPrice ?? DEFAULT_PRICES[item.code],
      enabled: current?.enabled !== false,
      editable: item.code !== 'advertiser_image_post',
    };
  }));
}

function platformState(profile, provider) {
  const value = profile?.platforms?.[provider] || {};
  return {
    username: value.username || '',
    profileUrl: value.profileUrl || '',
    followersCount: value.followersCount ?? '',
    avatar: value.avatar || '',
  };
}

export default function ProfileModal({ user, onClose, onSaved }) {
  const profile = user.profile || {};
  const [name, setName] = useState(profile.name || user.name || '');
  const [username, setUsername] = useState(profile.username || user.username || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [whatTheyDo, setWhatTheyDo] = useState(profile.whatTheyDo || '');
  const [avatar, setAvatar] = useState(profile.avatar || user.avatar || '');
  const [platforms, setPlatforms] = useState({
    youtube: platformState(profile, 'youtube'),
    tiktok: platformState(profile, 'tiktok'),
    instagram: platformState(profile, 'instagram'),
  });
  const [packages, setPackages] = useState(() => initialPackages(profile));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const updatePlatform = (provider, field, value) => {
    setPlatforms((current) => ({
      ...current,
      [provider]: { ...current[provider], [field]: value },
    }));
  };

  const updatePackage = (index, field, value) => {
    setPackages((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value } : item
    )));
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSaved({
        name,
        username,
        bio,
        whatTheyDo,
        avatar,
        manual: profile.source === 'manual' || !profile.enabled,
        platforms: Object.fromEntries(Object.entries(platforms).map(([provider, value]) => [
          provider,
          { ...value, followersCount: Number(value.followersCount || 0) },
        ])),
        packages: packages.map((item) => ({
          platform: item.platform,
          packageCode: item.code,
          creatorPrice: Number(item.creatorPrice),
          enabled: item.enabled,
        })),
      });
      onClose();
    } catch (saveError) {
      setError(saveError.message || 'Could not save this profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-modal-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
        <div className="admin-modal-header">
          <div>
            <p className="admin-eyebrow">{profile.enabled ? 'Edit public profile' : 'Create public profile'}</p>
            <h3 id="profile-modal-title">{name || user.name}</h3>
            <p>{user.email}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="admin-icon-button">×</button>
        </div>

        <form onSubmit={submit} className="admin-profile-form">
          <section className="admin-modal-section">
            <h4>Profile details</h4>
            <div className="admin-form-grid">
              <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
              <label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} required placeholder="creator_handle" /></label>
              <label>Role / what they do<input value={whatTheyDo} onChange={(event) => setWhatTheyDo(event.target.value)} placeholder="Content Creator" /></label>
              <label>Avatar URL<input value={avatar} onChange={(event) => setAvatar(event.target.value)} placeholder="https://…" /></label>
              <label className="admin-form-wide">Public bio<textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={3} maxLength={160} /></label>
            </div>
          </section>

          <section className="admin-modal-section">
            <h4>Social accounts</h4>
            <p>Instagram is optional. Enter account details even if the creator has not connected it yet.</p>
            {Object.entries(platforms).map(([provider, value]) => (
              <div key={provider} className="admin-platform-fields">
                <strong>{provider === 'youtube' ? 'YouTube' : provider === 'tiktok' ? 'TikTok' : 'Instagram'}{provider === 'instagram' ? ' (optional)' : ''}</strong>
                <div className="admin-form-grid">
                  <label>Username<input value={value.username} onChange={(event) => updatePlatform(provider, 'username', event.target.value)} placeholder="@handle" /></label>
                  <label>Profile URL<input value={value.profileUrl} onChange={(event) => updatePlatform(provider, 'profileUrl', event.target.value)} placeholder="https://…" /></label>
                  <label>{provider === 'youtube' ? 'Subscribers' : 'Followers'}<input type="number" min="0" value={value.followersCount} onChange={(event) => updatePlatform(provider, 'followersCount', event.target.value)} /></label>
                  <label>Avatar URL<input value={value.avatar} onChange={(event) => updatePlatform(provider, 'avatar', event.target.value)} placeholder="https://…" /></label>
                </div>
              </div>
            ))}
          </section>

          <section className="admin-modal-section">
            <h4>Packages and prices</h4>
            <p>Prices are what the creator earns per month. Buyers pay 5% more.</p>
            <div className="admin-package-grid">
              {packages.map((item, index) => (
                <label key={`${item.platform}:${item.code}`} className="admin-package-field">
                  <span>
                    <strong>{item.name}</strong>
                    <small>{item.platform}</small>
                  </span>
                  <span className="admin-package-price">
                    <input
                      type="number"
                      min="500"
                      max="50000000"
                      value={item.creatorPrice}
                      disabled={!item.editable}
                      onChange={(event) => updatePackage(index, 'creatorPrice', event.target.value)}
                    />
                    <small>{item.editable ? 'RWF / mo' : 'Set by Yepper'}</small>
                  </span>
                  <span className="admin-package-toggle">
                    <input type="checkbox" checked={item.enabled} onChange={(event) => updatePackage(index, 'enabled', event.target.checked)} />
                    Visible
                  </span>
                </label>
              ))}
            </div>
          </section>

          {error && <p role="alert" className="admin-error-message">{error}</p>}
          <div className="admin-modal-actions">
            <button type="button" onClick={onClose} disabled={saving} className="admin-button-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="admin-button-primary">{saving ? 'Saving…' : profile.enabled ? 'Save profile' : 'Create profile & invite'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
