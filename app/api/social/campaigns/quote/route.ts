import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const authHeaders = backendAuthHeaders(request);
    const authorization = request.headers.get('authorization') ?? authHeaders.authorization;
    const upstream = await fetch(`${BACKEND_URL}/api/social/campaigns/quote`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        cookie: authHeaders.cookie,
        ...(authorization ? { authorization } : {}),
      },
      body,
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => ({
      success: false,
      message: 'Unexpected backend response',
    }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch (error) {
    console.error('[campaign-quote] Could not reach backend:', error);
    return NextResponse.json(
      { success: false, message: 'Could not reach the pricing service. Please retry.' },
      { status: 503 },
    );
  }
}
