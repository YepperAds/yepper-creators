// dapY: deals a creator negotiated with a client themselves.
// Yepper keeps 3% of the agreed total (taken out of it, not added on top).

export const DAPY_FEE_RATE = 0.03;

export const DAPY_PACKAGES = [
  { code: 'brand_visit_video', name: 'Brand Visit Video' },
  { code: 'creator_location_video', name: 'Creator-Location Video' },
  { code: 'creator_captured_photo', name: 'Creator-Captured Photo' },
  { code: 'advertiser_image_post', name: 'Advertiser-Provided Image Post' },
  { code: 'story', name: 'Story' },
] as const;

export type DapyPackageCode = (typeof DAPY_PACKAGES)[number]['code'];

export interface DapyItem { code: DapyPackageCode; name: string; price: number }

export interface DapyDeal {
  id: string;
  code: string;
  name: string;
  items: DapyItem[];
  total: number;
  feeRate: number;
  yepperFee: number;
  creatorAmount: number;
  status: 'open' | 'paid' | 'cancelled';
  paidAt: string | null;
  createdAt: string;
}

export const DAPY_CREATED_EVENT = 'yepper:dapy-created';

/** Price inputs accept digits only: anything else ("=", "e", "-", ".") is dropped. */
export function digitsOnly(value: string) {
  return value.replace(/\D/g, '').slice(0, 9);
}

/** "25000" → "25,000" for display inside an input. */
export function formatDigits(value: string) {
  const digits = digitsOnly(value);
  return digits ? Number(digits).toLocaleString('en-US') : '';
}

export function formatRwf(value: number) {
  return `RWF ${Math.round(value).toLocaleString('en-US')}`;
}

export function dapyLink(code: string) {
  const origin = typeof window !== 'undefined' ? window.location.origin : (process.env.NEXT_PUBLIC_APP_URL || 'https://yepper.cc');
  return `${origin}/d/${code}`;
}

export function dapyWhatsAppLink(deal: Pick<DapyDeal, 'name' | 'total' | 'code'>) {
  const text = `Here's our deal "${deal.name}" on Yepper: ${formatRwf(deal.total)}. You can review and pay securely here: ${dapyLink(deal.code)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/proxy/api/social/dapy${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json?.success) throw new Error(json?.message || 'Something went wrong');
  return json.data as T;
}

export const dapyApi = {
  list: () => call<DapyDeal[]>(''),
  create: (body: { name: string; items: Array<{ code: DapyPackageCode; price: number }> }) =>
    call<DapyDeal>('', { method: 'POST', body: JSON.stringify(body) }),
  cancel: (id: string) => call<DapyDeal>(`/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
