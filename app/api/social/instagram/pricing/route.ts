import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export async function GET(request: NextRequest) {
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/social/instagram/pricing`, {
      headers: {
        Accept: 'application/json',
        ...backendAuthHeaders(request),
      },
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => ({ success: false, message: 'Unexpected backend response' }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return NextResponse.json({ success: false, message: 'Network error while loading Instagram prices' }, { status: 500 });
  }
}
