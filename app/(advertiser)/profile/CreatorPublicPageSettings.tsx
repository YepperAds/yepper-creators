'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { CreatorMonthlyPlan, CreatorPublicPageSettings } from '@/app/_lib/creator-public-page';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

const PACKAGE_OPTIONS = [
  ['brand_visit_video', 'Brand visit video'],
  ['story', 'Story'],
  ['advertiser_image_post', 'Advertiser-provided image post'],
  ['creator_captured_photo', 'Creator-captured photo'],
  ['creator_location_video', 'Creator-location video'],
  ['youtube_video', 'YouTube placement'],
] as const;

type PackageCode = (typeof PACKAGE_OPTIONS)[number][0];
type PackageSetting = { visible: boolean; leadTimeDays: number };
type AddOnSettings = CreatorPublicPageSettings['addOns'];
type AddOnKey = keyof AddOnSettings;
type SettingsForm = CreatorPublicPageSettings & { bio: string };

const DEFAULT_SETTINGS: SettingsForm = {
  bio: '',
  coverImage: null,
  categories: [],
  city: '',
  packageSettings: Object.fromEntries(PACKAGE_OPTIONS.map(([code]) => [
    code,
    { visible: true, leadTimeDays: 7 },
  ])),
  monthlyPlans: [],
  addOns: {
    promoCode: { enabled: false, customerDiscountPercent: null, creatorCommissionPercent: null, description: '' },
    popupAppearance: { enabled: false, hoursPerEvent: null, eventsPerMonth: null, description: '', price: null },
    inStoreAppearance: { enabled: false, hours: null, description: '', price: null },
    storyAddOn: { enabled: false, description: '', price: null },
  },
  audienceDetails: {
    ageRange: '',
    genderSplit: '',
    topCountries: [],
    rwandanAudiencePercent: null,
    monthlyReach: null,
  },
};

function parseNumber(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function csvValues(value: string) {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

export default function CreatorPublicPageSettings() {
  const [settings, setSettings] = useState<SettingsForm>(DEFAULT_SETTINGS);
  const [creatorSlug, setCreatorSlug] = useState('');
  const [pageStats, setPageStats] = useState<{ profile_views: number; booking_intents: number; quote_requests: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const token = getToken();
    fetch(`${BACKEND_URL}/api/social/creator-page/settings`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Could not load page settings');
        setSettings({ ...DEFAULT_SETTINGS, ...result.data });
        const slug = typeof result.data.slug === 'string' ? result.data.slug : '';
        setCreatorSlug(slug);
        if (slug) {
          const statsResponse = await fetch(`${BACKEND_URL}/api/creators/public/${encodeURIComponent(slug)}`, { cache: 'no-store' });
          const statsResult = await statsResponse.json();
          if (!statsResponse.ok || !statsResult.success) throw new Error(statsResult.message || 'Could not load page stats');
          setPageStats(statsResult.data.campaignSummary);
        }
      })
      .catch((error: unknown) => {
        setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Could not load page settings' });
      })
      .finally(() => setLoading(false));
  }, []);

  const updatePackage = (code: PackageCode, key: keyof PackageSetting, value: boolean | number) => {
    setSettings((current) => ({
      ...current,
      packageSettings: {
        ...current.packageSettings,
        [code]: { ...current.packageSettings[code], [key]: value },
      },
    }));
  };

  const updateAddOn = <Key extends AddOnKey>(key: Key, changes: Partial<AddOnSettings[Key]>) => {
    setSettings((current) => ({
      ...current,
      addOns: { ...current.addOns, [key]: { ...current.addOns[key], ...changes } },
    }));
  };

  const updatePlan = (index: number, plan: CreatorMonthlyPlan) => {
    setSettings((current) => ({
      ...current,
      monthlyPlans: current.monthlyPlans.map((item, itemIndex) => itemIndex === index ? plan : item),
    }));
  };

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const token = getToken();
      const response = await fetch(`${BACKEND_URL}/api/social/creator-page/settings`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          bio: settings.bio,
          settings: {
            coverImage: settings.coverImage,
            categories: settings.categories,
            city: settings.city,
            packageSettings: settings.packageSettings,
            monthlyPlans: settings.monthlyPlans,
            addOns: settings.addOns,
            audienceDetails: settings.audienceDetails,
          },
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not save page settings');
      setSettings({ ...DEFAULT_SETTINGS, ...result.data });
      setNotice({ type: 'success', text: 'Public page settings saved.' });
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Could not save page settings' });
    } finally {
      setSaving(false);
    }
  };

  const uploadCover = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'error', text: 'Choose an image file.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'Cover images must be 5 MB or smaller.' });
      return;
    }
    setUploadingCover(true);
    setNotice(null);
    try {
      const token = getToken();
      const formData = new FormData();
      formData.append('image', file);
      const response = await fetch(`${BACKEND_URL}/api/social/creator-page/cover`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not upload cover image');
      setSettings((current) => ({ ...current, coverImage: result.data.coverImage }));
      setNotice({ type: 'success', text: 'Cover image uploaded. Save your page settings to finish.' });
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Could not upload cover image' });
    } finally {
      setUploadingCover(false);
    }
  };

  if (loading) {
    return <section className="mt-10 rounded-2xl bg-(--color-surface-1) p-6 text-sm text-(--color-muted)">Loading public page settings…</section>;
  }

  return (
    <>
    <section id="your-page-stats" className="mt-10 rounded-2xl bg-(--color-surface-1) p-5 sm:p-7">
      <div>
        <h2 className="text-xl font-bold text-(--color-white)">Your page stats</h2>
        <p className="mt-1 text-sm text-(--color-muted)">See how businesses interact with your public creator page.</p>
      </div>
      {pageStats ? (
        <div className="mt-4 grid grid-cols-3 gap-3">
          <DashboardStat label="Page visits" value={pageStats.profile_views} />
          <DashboardStat label="Booking interests" value={pageStats.booking_intents} />
          <DashboardStat label="Quote requests" value={pageStats.quote_requests} />
        </div>
      ) : (
        <p className="mt-4 text-sm text-(--color-muted)">{creatorSlug ? 'Stats are not available right now.' : 'Your page stats will appear after your page is set up.'}</p>
      )}
    </section>

    <section className="mt-6 space-y-6 rounded-2xl bg-(--color-surface-1) p-5 sm:p-7">
      <div>
        <h2 className="text-xl font-bold text-(--color-white)">Your public creator page</h2>
        <p className="mt-1 text-sm text-(--color-muted)">Choose what businesses see when they visit your Yepper page.</p>
      </div>

      <article className="overflow-hidden rounded-xl border border-(--color-border) bg-(--color-surface-2)">
        {settings.coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={settings.coverImage} alt="" className="h-28 w-full object-cover sm:h-36" />
        ) : (
          <div className="h-28 bg-(--color-surface-3) sm:h-36" />
        )}
        <div className="p-4">
          <p className="font-bold text-(--color-white)">{settings.bio || 'Your creator bio appears here.'}</p>
          {settings.city && <p className="mt-1 text-xs text-(--color-muted)">{settings.city}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {PACKAGE_OPTIONS.filter(([code]) => settings.packageSettings[code]?.visible).map(([, label]) => (
              <span key={label} className="rounded-full border border-(--color-border) px-2.5 py-1 text-xs text-(--color-muted)">
                {label}
              </span>
            ))}
          </div>
          {settings.monthlyPlans.length > 0 && (
            <p className="mt-3 text-xs text-(--color-muted)">
              {settings.monthlyPlans.length} monthly plan{settings.monthlyPlans.length === 1 ? '' : 's'}
            </p>
          )}
        </div>
      </article>

      <div className="grid gap-5 md:grid-cols-2">
        <label className="text-sm font-semibold text-(--color-white)">
          Bio <span className="font-normal text-(--color-muted)">{settings.bio.length}/160</span>
          <textarea
            value={settings.bio}
            maxLength={160}
            rows={3}
            onChange={(event) => setSettings((current) => ({ ...current, bio: event.target.value }))}
            className="mt-1.5 w-full rounded-xl bg-(--color-surface-2) px-3 py-2.5 font-normal"
          />
        </label>
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-(--color-white)">Cover image
            <input
              type="file"
              accept="image/*"
              disabled={uploadingCover}
              onChange={(event) => {
                void uploadCover(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
              className="mt-1.5 block min-h-11 w-full text-sm font-normal text-(--color-muted)"
            />
          </label>
          {settings.coverImage && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={settings.coverImage} alt="Current creator page cover" className="h-16 w-28 rounded-xl object-cover" />
              <button type="button" onClick={() => setSettings((current) => ({ ...current, coverImage: null }))} className="min-h-11 text-sm font-semibold text-(--color-muted)">Remove cover</button>
            </div>
          )}
          {uploadingCover && <p className="text-xs text-(--color-muted)">Uploading cover…</p>}
        </div>
        <TextField label="City" value={settings.city} onChange={(city) => setSettings((current) => ({ ...current, city }))} placeholder="Kigali" />
        <TextField
          label="Categories (comma-separated)"
          value={settings.categories.join(', ')}
          onChange={(value) => setSettings((current) => ({ ...current, categories: csvValues(value) }))}
          placeholder="Food, Beauty, Music"
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-bold text-(--color-white)">Visible packages and delivery time</h3>
        {PACKAGE_OPTIONS.map(([code, label]) => {
          const item = settings.packageSettings[code];
          return (
            <div key={code} className="grid gap-3 rounded-xl bg-(--color-surface-2) p-3 sm:grid-cols-[1fr_auto_150px] sm:items-center">
              <span className="text-sm font-medium text-(--color-white)">{label}</span>
              <label className="flex min-h-11 items-center gap-2 text-sm text-(--color-white)">
                <input type="checkbox" checked={item?.visible ?? true} onChange={(event) => updatePackage(code, 'visible', event.target.checked)} />
                Show on page
              </label>
              <label className="text-xs text-(--color-muted)">Posted within
                <input type="number" min={0} max={365} value={item?.leadTimeDays ?? 7} onChange={(event) => updatePackage(code, 'leadTimeDays', Number(event.target.value))} className="mt-1 w-full rounded-lg bg-(--color-surface-1) px-3 py-2 text-sm text-(--color-white)" />
              </label>
            </div>
          );
        })}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-(--color-white)">Monthly plans</h3>
            <p className="text-xs text-(--color-muted)">Set a monthly price and list what each plan includes.</p>
          </div>
          <button type="button" disabled={settings.monthlyPlans.length >= 10} onClick={() => setSettings((current) => ({
            ...current,
            monthlyPlans: [...current.monthlyPlans, { id: crypto.randomUUID(), name: '', includedItems: [], monthlyPrice: 0 }],
          }))} className="min-h-11 rounded-xl bg-(--color-surface-2) px-4 text-sm font-semibold text-(--color-white) disabled:opacity-50">Add plan</button>
        </div>
        {settings.monthlyPlans.map((plan, index) => (
          <div key={plan.id} className="grid gap-3 rounded-xl bg-(--color-surface-2) p-4 md:grid-cols-3">
            <TextField label="Plan name" value={plan.name} onChange={(name) => updatePlan(index, { ...plan, name })} placeholder="Monthly creator plan" />
            <TextField label="Monthly price (RWF)" type="number" value={String(plan.monthlyPrice || '')} onChange={(value) => updatePlan(index, { ...plan, monthlyPrice: parseNumber(value) ?? 0 })} />
            <label className="text-sm font-semibold text-(--color-white)">Included items (one per line)
              <textarea rows={2} value={plan.includedItems.join('\n')} onChange={(event) => updatePlan(index, { ...plan, includedItems: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} className="mt-1.5 w-full rounded-xl bg-(--color-surface-1) px-3 py-2.5 font-normal" />
            </label>
            <button type="button" onClick={() => setSettings((current) => ({ ...current, monthlyPlans: current.monthlyPlans.filter((_, planIndex) => planIndex !== index) }))} className="min-h-11 justify-self-start text-sm font-semibold text-(--color-muted)">Remove plan</button>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-bold text-(--color-white)">Optional add-ons</h3>
        <AddOnCard title="Promo code campaign" enabled={settings.addOns.promoCode.enabled} onToggle={(enabled) => updateAddOn('promoCode', { enabled })}>
          <NumberField label="Customer discount (%)" value={settings.addOns.promoCode.customerDiscountPercent} onChange={(value) => updateAddOn('promoCode', { customerDiscountPercent: value })} max={100} />
          <NumberField label="Creator commission (%)" value={settings.addOns.promoCode.creatorCommissionPercent} onChange={(value) => updateAddOn('promoCode', { creatorCommissionPercent: value })} max={100} />
          <TextField label="Description" value={settings.addOns.promoCode.description} onChange={(description) => updateAddOn('promoCode', { description })} />
        </AddOnCard>
        <AddOnCard title="Pop-up appearance" enabled={settings.addOns.popupAppearance.enabled} onToggle={(enabled) => updateAddOn('popupAppearance', { enabled })}>
          <NumberField label="Hours per event" value={settings.addOns.popupAppearance.hoursPerEvent} onChange={(value) => updateAddOn('popupAppearance', { hoursPerEvent: value })} max={24} />
          <NumberField label="Events per month" value={settings.addOns.popupAppearance.eventsPerMonth} onChange={(value) => updateAddOn('popupAppearance', { eventsPerMonth: value })} max={1000} />
          <NumberField label="Price (RWF, optional)" value={settings.addOns.popupAppearance.price} onChange={(value) => updateAddOn('popupAppearance', { price: value })} max={100000000} />
          <TextField label="Description" value={settings.addOns.popupAppearance.description} onChange={(description) => updateAddOn('popupAppearance', { description })} />
        </AddOnCard>
        <AddOnCard title="In-store appearance" enabled={settings.addOns.inStoreAppearance.enabled} onToggle={(enabled) => updateAddOn('inStoreAppearance', { enabled })}>
          <NumberField label="Hours" value={settings.addOns.inStoreAppearance.hours} onChange={(value) => updateAddOn('inStoreAppearance', { hours: value })} max={24} />
          <NumberField label="Price (RWF, optional)" value={settings.addOns.inStoreAppearance.price} onChange={(value) => updateAddOn('inStoreAppearance', { price: value })} max={100000000} />
          <TextField label="Description" value={settings.addOns.inStoreAppearance.description} onChange={(description) => updateAddOn('inStoreAppearance', { description })} />
        </AddOnCard>
        <AddOnCard title="Story add-on" enabled={settings.addOns.storyAddOn.enabled} onToggle={(enabled) => updateAddOn('storyAddOn', { enabled })}>
          <NumberField label="Price (RWF, optional)" value={settings.addOns.storyAddOn.price} onChange={(value) => updateAddOn('storyAddOn', { price: value })} max={100000000} />
          <TextField label="Description" value={settings.addOns.storyAddOn.description} onChange={(description) => updateAddOn('storyAddOn', { description })} />
        </AddOnCard>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-base font-bold text-(--color-white)">Audience details</h3>
          <p className="text-xs text-(--color-muted)">These details are shown as self-reported.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Age range" value={settings.audienceDetails.ageRange} onChange={(ageRange) => setSettings((current) => ({ ...current, audienceDetails: { ...current.audienceDetails, ageRange } }))} placeholder="18–24" />
          <TextField label="Gender split" value={settings.audienceDetails.genderSplit} onChange={(genderSplit) => setSettings((current) => ({ ...current, audienceDetails: { ...current.audienceDetails, genderSplit } }))} placeholder="60% women, 40% men" />
          <TextField label="Top countries (up to 3, comma-separated)" value={settings.audienceDetails.topCountries.join(', ')} onChange={(value) => setSettings((current) => ({ ...current, audienceDetails: { ...current.audienceDetails, topCountries: csvValues(value).slice(0, 3) } }))} />
          <NumberField label="Rwandan audience (%)" value={settings.audienceDetails.rwandanAudiencePercent} onChange={(rwandanAudiencePercent) => setSettings((current) => ({ ...current, audienceDetails: { ...current.audienceDetails, rwandanAudiencePercent } }))} max={100} />
          <NumberField label="Monthly reach" value={settings.audienceDetails.monthlyReach} onChange={(monthlyReach) => setSettings((current) => ({ ...current, audienceDetails: { ...current.audienceDetails, monthlyReach } }))} max={1000000000} />
        </div>
      </div>

      {notice && <p role="status" className="text-sm text-(--color-muted)">{notice.text}</p>}
      <button type="button" disabled={saving || uploadingCover} onClick={() => void save()} className="min-h-12 w-full rounded-xl bg-coral px-5 py-3 text-sm font-bold text-main disabled:opacity-50 sm:w-auto">
        {saving ? 'Saving…' : 'Save public page'}
      </button>
    </section>
    </>
  );
}

function TextField({ label, value, onChange, placeholder, type = 'text' }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="block text-sm font-semibold text-(--color-white)">{label}
      <input type={type} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl bg-(--color-surface-2) px-3 py-2.5 font-normal" />
    </label>
  );
}

function NumberField({ label, value, onChange, max }: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  max: number;
}) {
  return (
    <label className="block text-sm font-semibold text-(--color-white)">{label}
      <input type="number" min={0} max={max} value={value ?? ''} onChange={(event) => onChange(parseNumber(event.target.value))} className="mt-1.5 min-h-11 w-full rounded-xl bg-(--color-surface-1) px-3 py-2.5 font-normal" />
    </label>
  );
}

function AddOnCard({ title, enabled, onToggle, children }: {
  title: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  children: ReactNode;
}) {
  return (
    <fieldset className="rounded-xl bg-(--color-surface-2) p-4">
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-(--color-white)">
        <input type="checkbox" checked={enabled} onChange={(event) => onToggle(event.target.checked)} />
        {title}
      </label>
      {enabled && <div className="mt-3 grid gap-3 sm:grid-cols-2">{children}</div>}
    </fieldset>
  );
}

function DashboardStat({ label, value }: { label: string; value: number }) {
  return (
    <article className="rounded-xl bg-(--color-surface-2) p-3 text-center">
      <p className="text-xl font-bold text-(--color-white)">{new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)}</p>
      <p className="mt-1 text-xs text-(--color-muted)">{label}</p>
    </article>
  );
}
