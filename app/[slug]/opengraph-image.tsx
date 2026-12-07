import { ImageResponse } from 'next/og';
import { notFound } from 'next/navigation';
import { getPublicCreatorPage } from '@/app/_lib/creator-public-page';

export const runtime = 'nodejs';
export const alt = 'Yepper creator profile';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.FRONTEND_URL || 'https://yepper.cc';

function absoluteHttpsUrl(source: string | null) {
  if (!source) return null;
  try {
    const url = new URL(source, SITE_URL);
    url.protocol = 'https:';
    return url.toString();
  } catch (error) {
    console.error('[creator-page] Could not build the preview image URL:', error);
    return null;
  }
}

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const creator = await getPublicCreatorPage(slug);
  if (!creator) notFound();

  const cover = absoluteHttpsUrl(creator.coverImage || creator.avatar);
  const avatar = absoluteHttpsUrl(creator.avatar);

  return new ImageResponse(
    (
      <div style={{ display: 'flex', position: 'relative', width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#17171A', color: '#FFFFFF' }}>
        {cover && <img src={cover} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
        <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, background: 'linear-gradient(90deg, rgba(11,11,12,0.92), rgba(11,11,12,0.34))' }} />
        <div style={{ display: 'flex', position: 'relative', alignItems: 'center', gap: 30, width: '100%', padding: 64 }}>
          {avatar
            ? <img src={avatar} style={{ width: 132, height: 132, borderRadius: 9999, border: '6px solid #FFFFFF', objectFit: 'cover' }} />
            : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 132, height: 132, borderRadius: 9999, border: '6px solid #FFFFFF', backgroundColor: '#2B7FD8', fontSize: 64, fontWeight: 700 }}>{creator.name.charAt(0).toUpperCase()}</div>}
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 850 }}>
            <p style={{ margin: 0, color: '#D4E8F5', fontSize: 24, fontWeight: 600 }}>Yepper creator</p>
            <h1 style={{ margin: '14px 0 8px', fontSize: 58, lineHeight: 1.05, fontWeight: 700 }}>{creator.name}</h1>
            {creator.username && <p style={{ margin: '0 0 12px', color: '#F4F4F5', fontSize: 28 }}>@{creator.username}</p>}
            <p style={{ margin: 0, color: '#F4F4F5', fontSize: 23, lineHeight: 1.35 }}>{creator.bio || `Advertise with ${creator.name} on Yepper`}</p>
          </div>
        </div>
        <div style={{ display: 'flex', position: 'absolute', right: 52, bottom: 38, fontSize: 25, fontWeight: 700 }}>yepper.cc</div>
      </div>
    ),
    { ...size },
  );
}
