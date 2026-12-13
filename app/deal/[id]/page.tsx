import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';
const SITE_URL = 'https://www.yepper.cc';

interface SharedHotDeal {
  id: string;
  title: string;
  description: string | null;
  coverImageUrl: string | null;
  totalPrice: number;
  status: string;
}

const getDeal = cache(async (id: string): Promise<SharedHotDeal | null> => {
  try {
    const response = await fetch(`${BACKEND_URL}/api/hot-deals/${encodeURIComponent(id)}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    return payload?.success && payload.data?.status === 'active' ? payload.data : null;
  } catch {
    return null;
  }
});

function getSocialImageUrl(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  try {
    const url = new URL(imageUrl);
    if (url.protocol !== 'https:') return null;
    if (url.hostname === 'res.cloudinary.com' && url.pathname.includes('/image/upload/')) {
      url.pathname = url.pathname.replace(
        '/image/upload/',
        '/image/upload/w_1200,h_630,c_pad,b_auto,f_jpg,q_auto/',
      );
    }
    return url.toString();
  } catch {
    return null;
  }
}

function getDealDescription(deal: SharedHotDeal): string {
  const price = `${Number(deal.totalPrice).toLocaleString('en-US')} RWF`;
  return `${deal.description ? `${deal.description.trim()} ` : ''}${price}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const deal = await getDeal(id);
  if (!deal) {
    return {
      title: 'A direct advertising marketplace',
      description: 'Discover website and creator ad placements with Yepper.',
    };
  }

  const title = deal.title;
  const socialTitle = `${deal.title} | Yepper`;
  const description = getDealDescription(deal);
  const url = `${SITE_URL}/deal/${encodeURIComponent(deal.id)}`;
  const image = getSocialImageUrl(deal.coverImageUrl);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: socialTitle,
      description,
      type: 'website',
      url,
      ...(image ? {
        images: [{
          url: image,
          width: 1200,
          height: 630,
          alt: `${deal.title} flyer`,
        }],
      } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function SharedHotDealPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const deal = await getDeal(id);
  if (!deal) notFound();

  return (
    <main className="yp-app mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-5 p-5 text-center">
      {deal.coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={deal.coverImageUrl}
          alt={`${deal.title} flyer`}
          className="max-h-[75vh] max-w-full rounded-xl object-contain shadow-xl"
        />
      ) : null}
      <h1 className="text-2xl font-bold">{deal.title}</h1>
      <p>{getDealDescription(deal)}</p>
      <a
        href={`/?dealId=${encodeURIComponent(deal.id)}`}
        className="rounded-full bg-inverse px-6 py-3 font-semibold text-on-inverse"
      >
        View this deal on Yepper
      </a>
    </main>
  );
}
