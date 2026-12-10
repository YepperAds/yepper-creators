import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const CREATOR_API = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export async function GET(req: NextRequest) {
  try {
    const upstream = await fetch(`${CREATOR_API}/api/social/creator-page/overview`, {
      headers: { Accept: 'application/json', ...backendAuthHeaders(req) },
      cache: 'no-store',
    });
    const text = await upstream.text();
    const contentType = upstream.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return NextResponse.json(JSON.parse(text), { status: upstream.status });
    }
    return NextResponse.json(
      { success: false, message: text || 'Could not load your overview' },
      { status: upstream.status },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: 'Could not reach the overview service. Please retry.' },
      { status: 503 },
    );
  }
}
