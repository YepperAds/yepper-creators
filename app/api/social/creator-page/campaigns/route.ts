import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const CREATOR_API = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export async function GET(req: NextRequest) {
  try {
    const upstream = await fetch(`${CREATOR_API}/api/social/creator-page/campaigns`, {
      headers: { Accept: 'application/json', ...backendAuthHeaders(req) },
      cache: 'no-store',
    });
    const text = await upstream.text();
    const contentType = upstream.headers.get('content-type') || '';
    return contentType.includes('application/json')
      ? NextResponse.json(JSON.parse(text), { status: upstream.status })
      : NextResponse.json({ success: false, message: text || 'Could not load campaigns' }, { status: upstream.status });
  } catch {
    return NextResponse.json({ success: false, message: 'Could not reach campaign data. Please retry.' }, { status: 503 });
  }
}
