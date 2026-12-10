import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

// Saves the signed-in creator's own TikTok package prices.
export async function POST(request: NextRequest) {
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/social/tiktok/package-prices`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...backendAuthHeaders(request),
      },
      body: await request.text(),
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => ({ success: false, message: 'Unexpected backend response' }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return NextResponse.json({ success: false, message: 'Network error while saving TikTok prices' }, { status: 500 });
  }
}
