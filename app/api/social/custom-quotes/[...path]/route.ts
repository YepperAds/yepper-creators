import { backendAuthHeaders } from '@/app/_lib/backend-auth';
import { NextRequest, NextResponse } from 'next/server';

const CREATOR_API = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

async function forward(req: NextRequest, path: string[]) {
  const body = req.method === 'GET' ? undefined : await req.text();
  try {
    const upstream = await fetch(
      `${CREATOR_API}/api/social/custom-quotes/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`,
      {
        method: req.method,
        headers: {
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...backendAuthHeaders(req),
        },
        body,
        cache: 'no-store',
      },
    );
    const text = await upstream.text();
    const contentType = upstream.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return NextResponse.json(JSON.parse(text), { status: upstream.status });
    }
    return NextResponse.json(
      { success: false, message: text || 'Could not complete the request' },
      { status: upstream.status },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: 'Could not reach the request service. Please retry.' },
      { status: 503 },
    );
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return forward(req, (await context.params).path);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return forward(req, (await context.params).path);
}
