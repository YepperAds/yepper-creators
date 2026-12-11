import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

// The signed-in creator's own YouTube monthly price (GET to read, POST { monthlyPrice } to set).
async function forward(request: NextRequest, method: 'GET' | 'POST') {
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/social/youtube/pricing`, {
      method,
      headers: {
        Accept: 'application/json',
        ...backendAuthHeaders(request),
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: await request.text() } : {}),
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => ({ success: false, message: 'Unexpected backend response' }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return NextResponse.json({ success: false, message: 'Network error while accessing your YouTube price' }, { status: 500 });
  }
}

export function GET(request: NextRequest) {
  return forward(request, 'GET');
}

export function POST(request: NextRequest) {
  return forward(request, 'POST');
}
