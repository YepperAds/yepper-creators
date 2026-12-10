import type { NextRequest } from 'next/server';

// Most backend routes authenticate with `Authorization: Bearer <jwt>` only
// (backend/middleware/authmiddleware.js). The login JWT lives in the
// yepper_session (httpOnly) / yepper_token cookies on the frontend's domain, so
// server-side proxy routes must turn it into that header, exactly like
// app/api/proxy/[...path]/route.ts does. The cookie is forwarded too, for the
// routes that read it directly.
export function backendAuthHeaders(req: NextRequest): Record<string, string> {
  const token = req.cookies.get('yepper_session')?.value ?? req.cookies.get('yepper_token')?.value;
  return {
    cookie: req.headers.get('cookie') ?? '',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}
