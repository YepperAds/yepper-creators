import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const CREATOR_API = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export async function GET(req: NextRequest) {
  const url = new URL(`${CREATOR_API}/api/social/creator-page/visitors`);
  req.nextUrl.searchParams.forEach((value, key) => url.searchParams.append(key, value));

  try {
    const upstream = await fetch(url.toString(), {
      headers: { Accept: 'application/json', ...backendAuthHeaders(req) },
      cache: 'no-store',
    });
    const text = await upstream.text();
    const contentType = upstream.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return NextResponse.json(JSON.parse(text), { status: upstream.status });
    }
    return NextResponse.json(
      { success: false, message: text || 'Could not load visitor analytics' },
      { status: upstream.status },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: 'Could not reach visitor analytics. Please retry.' },
      { status: 503 },
    );
  }
}
