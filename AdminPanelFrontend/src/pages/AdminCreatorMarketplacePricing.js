import React, { useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminFetch } from '../utils/adminApi';

const SHORT_FORM_PACKAGES = [
  ['creator_location_video', 'Creator-location video'],
  ['creator_captured_photo', 'Creator-captured photo'],
  ['advertiser_image_post', 'Advertiser-provided image post'],
  ['story', 'Story'],
];
const PERFORMANCE_LEVELS = ['Low', 'Developing', 'Standard', 'Strong', 'Very Strong', 'Exceptional'];
const PERFORMANCE_PLATFORMS = ['youtube', 'tiktok', 'instagram'];
const PERFORMANCE_RANGES = {
  Low: '<5%',
  Developing: '5–10%',
  Standard: '10–20%',
  Strong: '20–40%',
  'Very Strong': '40–80%',
  Exceptional: '80%+',
};

export default function AdminCreatorMarketplacePricing() {
  const { adminHeaders } = useAdminAuth();
  const [config, setConfig] = useState(null);
  const [version, setVersion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    adminFetch('/creator-pricing', {}, adminHeaders)
      .then((response) => {
        if (!active) return;
        setConfig(response.data.config);
        setVersion(response.data.version);
      })
      .catch((error) => {
        if (active) setNotice(`Could not load creator pricing: ${error.message}`);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [adminHeaders]);

  const updateTopLevel = (key, value) => {
    setConfig((current) => ({ ...current, [key]: value }));
  };

  const updateRate = (platform, tierIndex, key, value) => {
    setConfig((current) => {
      const tiers = current[platform].tiers.map((tier, index) => {
        if (index !== tierIndex) return tier;
        if (platform === 'youtube') return { ...tier, monthlyPrice: value };
        return { ...tier, packagePrices: { ...tier.packagePrices, [key]: value } };
      });
      return { ...current, [platform]: { ...current[platform], tiers } };
    });
  };

  const updatePerformanceMultiplier = (platform, level, value) => {
    setConfig((current) => ({
      ...current,
      performanceMultipliers: {
        ...current.performanceMultipliers,
        [platform]: { ...current.performanceMultipliers[platform], [level]: value },
      },
    }));
  };

  const save = async () => {
    setSaving(true);
    setNotice('');
    try {
      const response = await adminFetch('/creator-pricing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      }, adminHeaders);
      setVersion(response.version);
      setNotice(`Saved version ${response.version}. New bookings will use these prices.`);
    } catch (error) {
      setNotice(`Could not save creator pricing: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const numeric = (value, onChange, label) => (
    <input
      aria-label={label}
      type="number"
      min="0"
      step="1"
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      style={S.input}
    />
  );

  if (loading) return <section style={S.card}>Loading creator marketplace pricing…</section>;
  if (!config) return <section style={S.card}>{notice || 'Creator pricing configuration is unavailable.'}</section>;

  return (
    <section style={S.card}>
      <header style={S.header}>
        <div>
          <h3 style={S.title}>Creator marketplace pricing</h3>
          <p style={S.muted}>Version {version} · applies to new creator package quotes and bookings.</p>
        </div>
        <button type="button" onClick={save} disabled={saving} style={S.button}>
          {saving ? 'Saving…' : 'Save new version'}
        </button>
      </header>

      {notice && <p role="status" style={S.notice}>{notice}</p>}

      <div style={S.settings}>
        <label style={S.setting}>
          Creator share (%)
          {numeric(config.creatorShare * 100, (value) => updateTopLevel('creatorShare', value / 100), 'Creator share percentage')}
        </label>
        <label style={S.setting}>
          Creator own-link share (%)
          {numeric(config.ownLinkCreatorShare * 100, (value) => updateTopLevel('ownLinkCreatorShare', value / 100), 'Own-link creator share percentage')}
        </label>
        <label style={S.setting}>
          3-month commitment discount (%)
          {numeric(config.commitmentDiscounts[3] * 100, (value) => updateTopLevel('commitmentDiscounts', { ...config.commitmentDiscounts, 3: value / 100 }), 'Three-month discount percentage')}
        </label>
        <label style={S.setting}>
          6-month commitment discount (%)
          {numeric(config.commitmentDiscounts[6] * 100, (value) => updateTopLevel('commitmentDiscounts', { ...config.commitmentDiscounts, 6: value / 100 }), 'Six-month discount percentage')}
        </label>
        <label style={S.setting}>
          Cross-platform discount (%)
          {numeric(config.crossPlatformDiscount * 100, (value) => updateTopLevel('crossPlatformDiscount', value / 100), 'Cross-platform discount percentage')}
        </label>
      </div>
      <p style={S.muted}>Commitment discounts apply only when advertisers commit and pay upfront. Cross-platform discounts apply to package prices, not separate production costs.</p>

      <div style={S.performanceWrap}>
        <h4 style={S.tableTitle}>Performance-based rate adjustments</h4>
        <p style={S.muted}>The marketplace uses median views per audience member across up to 12 recent videos (last 90 days). At least 8 videos are needed; otherwise the Standard multiplier applies. Adjust each platform independently (0.50×–2.00×).</p>
        <div style={S.performanceGrid}>
          {PERFORMANCE_PLATFORMS.map((platform) => (
            <div key={platform} style={S.performanceCard}>
              <strong style={{ gridColumn: '1 / -1', textTransform: 'capitalize' }}>{platform}</strong>
              {PERFORMANCE_LEVELS.map((level) => (
                <label key={level} style={S.performanceSetting}>
                  <span>{level}<small style={S.range}>{PERFORMANCE_RANGES[level]} median views / audience</small></span>
                  <input
                    aria-label={`${platform} ${level} performance multiplier`}
                    type="number"
                    min="0.5"
                    max="2"
                    step="0.05"
                    value={config.performanceMultipliers[platform][level]}
                    onChange={(event) => updatePerformanceMultiplier(platform, level, Number(event.target.value))}
                    style={S.input}
                  />
                </label>
              ))}
            </div>
          ))}
        </div>
      </div>

      <label style={{ ...S.setting, marginTop: 16 }}>
        YouTube package “What you get” description
        <input
          required
          value={config.youtube.deliverable_description}
          onChange={(event) => setConfig((current) => ({
            ...current,
            youtube: { ...current.youtube, deliverable_description: event.target.value },
          }))}
          placeholder="Deliverable to be defined by Yepper"
          style={{ ...S.input, width: '100%' }}
        />
      </label>

      <PricingTable title="YouTube starting rates (RWF / month)" tiers={config.youtube.tiers}>
        {(tier, index) => (
          <td key={tier.name} style={S.cell}>
            {tier.name === 'Test'
              ? <span>{tier.monthlyPrice.toLocaleString('en-US')} (fixed)</span>
              : numeric(tier.monthlyPrice, (value) => updateRate('youtube', index, null, value), `${tier.name} YouTube monthly rate`)}
          </td>
        )}
      </PricingTable>

      {['tiktok', 'instagram'].map((platform) => (
        <PricingTable
          key={platform}
          title={platform === 'tiktok'
            ? 'TikTok rates (RWF / month): only the Advertiser-provided image post is used. TikTok creators set their other prices themselves'
            : 'Instagram starting rates (RWF / month)'}
          tiers={config[platform].tiers}
          packages={SHORT_FORM_PACKAGES}
        >
          {(tier, index, packageCode) => (
            <td key={`${tier.name}-${packageCode}`} style={S.cell}>
              {numeric(tier.packagePrices[packageCode], (value) => updateRate(platform, index, packageCode, value), `${tier.name} ${platform} ${packageCode} rate`)}
            </td>
          )}
        </PricingTable>
      ))}
      <p style={S.muted}>The Test YouTube tier remains fixed at RWF 61,830. These are starting rates, not verified market averages; creator adjustments and custom quotes are managed separately.</p>
    </section>
  );
}

function PricingTable({ title, tiers, packages = null, children }) {
  return (
    <div style={S.tableWrap}>
      <h4 style={S.tableTitle}>{title}</h4>
      <div style={{ overflowX: 'auto' }}>
        <table style={S.table}>
          <thead>
            <tr>
              <th style={S.th}>Tier</th>
              {(packages || [['monthlyPrice', 'Monthly price']]).map(([code, label]) => <th key={code} style={S.th}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {tiers.map((tier, index) => (
              <tr key={tier.name}>
                <td style={S.tierCell}>{tier.name}<small style={S.range}>{tier.min.toLocaleString()}–{tier.max == null ? 'above' : tier.max.toLocaleString()} followers</small></td>
                {packages ? packages.map(([packageCode]) => children(tier, index, packageCode)) : children(tier, index)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const S = {
  card: { background: 'var(--admin-surface)', border: '1px solid #e5e7eb', borderRadius: 12, padding: 20, marginBottom: 22, color: '#17171a' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  title: { margin: 0, fontSize: 18, fontWeight: 700 },
  muted: { color: '#5b5b66', fontSize: 13, lineHeight: 1.5 },
  notice: { color: '#24543a', background: '#e4f5ec', padding: '8px 12px', borderRadius: 8, fontSize: 13 },
  button: { background: 'var(--admin-accent)', color: 'var(--admin-text-on-inverse)', border: 0, borderRadius: 8, padding: '10px 16px', fontWeight: 700, cursor: 'pointer' },
  settings: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginTop: 18 },
  setting: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: '#17171a' },
  input: { width: 120, padding: '7px 9px', border: '1px solid #d5d5dc', borderRadius: 6, color: '#17171a', background: 'var(--admin-surface)' },
  tableWrap: { marginTop: 22 },
  performanceWrap: { marginTop: 22, padding: 14, border: '1px solid #e5e7eb', borderRadius: 10, background: '#fafafa' },
  performanceGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginTop: 12 },
  performanceCard: { display: 'grid', gridTemplateColumns: '1fr 86px', alignItems: 'center', gap: 8, padding: 10, border: '1px solid #e5e7eb', borderRadius: 8, background: 'var(--admin-surface)' },
  performanceSetting: { display: 'contents', fontSize: 12, color: '#5b5b66' },
  tableTitle: { margin: '0 0 8px', fontSize: 15 },
  table: { width: '100%', borderCollapse: 'collapse', minWidth: 700 },
  th: { textAlign: 'left', padding: 8, borderBottom: '1px solid #e5e7eb', color: '#5b5b66', fontSize: 12 },
  cell: { padding: 6, borderBottom: '1px solid #f0f0f2' },
  tierCell: { padding: 8, borderBottom: '1px solid #f0f0f2', fontWeight: 600, whiteSpace: 'nowrap' },
  range: { display: 'block', color: '#5b5b66', fontSize: 11, fontWeight: 400 },
};
