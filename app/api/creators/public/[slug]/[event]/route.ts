import { NextRequest, NextResponse } from 'next/server';

const CREATOR_API = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';
const ALLOWED_EVENTS = new Set(['views', 'package-open', 'booking-intent']);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string; event: string }> },
) {
  const { slug, event } = await context.params;
  if (!ALLOWED_EVENTS.has(event)) {
    return NextResponse.json({ success: false, message: 'Unsupported creator event' }, { status: 404 });
  }

  const upstreamPath = event === 'views' ? 'views' : event === 'package-open' ? 'package-open' : 'booking-intent';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  for (const name of [
    'user-agent',
    'cf-ipcountry',
    'x-vercel-ip-country',
    'x-vercel-ip-city',
    'x-country-code',
    'x-city',
  ]) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }

  try {
    const upstream = await fetch(
      `${CREATOR_API}/api/creators/public/${encodeURIComponent(slug)}/${upstreamPath}`,
      {
        method: 'POST',
        headers,
        body: await req.text(),
        cache: 'no-store',
      },
    );
    const text = await upstream.text();
    const contentType = upstream.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return NextResponse.json(JSON.parse(text), { status: upstream.status });
    }
    return NextResponse.json(
      { success: false, message: text || 'Could not record this visit' },
      { status: upstream.status },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: 'Could not record this visit' },
      { status: 503 },
    );
  }
}
