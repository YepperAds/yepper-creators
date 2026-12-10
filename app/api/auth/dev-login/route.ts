import { NextRequest, NextResponse } from 'next/server';

// DEV-ONLY login bypass: lets a developer get an authenticated session on
// localhost without going through real Google OAuth (which needs a registered
// redirect URI you usually don't have configured for localhost).
//
// Reuses the exact same backend endpoint the real flow uses
// (/api/auth/google-exchange, see app/api/auth/google/callback/route.ts),
// just with a fixed fake Google identity instead of a real one. Same Creator
// row, same JWT, same cookies, same redirect logic as a real login.
//
// Returns 404 in production. This route (and the button that links to it in
// LoginForm.tsx) should be deleted once you no longer need local testing.

const ADSENSE_API = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ success: false, message: 'Not available in production' }, { status: 404 });
  }

  const origin = req.nextUrl.origin;

  let exchangeRes: Response;
  try {
    exchangeRes = await fetch(`${ADSENSE_API}/api/auth/google-exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        googleId: 'dev-local-000001',
        email:    'dev@localhost.test',
        name:     'Local Dev',
        avatar:   '',
      }),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.redirect(new URL('/login?error=dev_login_unreachable', origin));
  }

  if (!exchangeRes.ok) {
    return NextResponse.redirect(new URL('/login?error=dev_login_failed', origin));
  }

  const data = (await exchangeRes.json().catch(() => ({}))) as { success?: boolean; token?: string; needsProfile?: boolean };
  if (!data.success || !data.token) {
    return NextResponse.redirect(new URL('/login?error=dev_login_failed', origin));
  }

  // Give the dev account test social accounts so creator features (prices,
  // bookings, public page) work without real OAuth. Never blocks the login.
  await ensureDevSocialAccounts(data.token).catch((error) => {
    console.error('[dev-login] Could not attach test social accounts:', error);
  });

  // No role-selection step: everyone lands on the dashboard regardless of profile state.
  const redirectPath = '/';
  const res = NextResponse.redirect(new URL(redirectPath, origin));

  const cookieOpts = {
    path:     '/',
    sameSite: 'lax' as const,
    secure:   process.env.NODE_ENV === 'production',
    maxAge:   60 * 60 * 24 * 7,
  };
  res.cookies.set('yepper_session', data.token, { ...cookieOpts, httpOnly: true });
  res.cookies.set('yepper_token',   data.token, { ...cookieOpts, httpOnly: false });

  return res;
}

// Test accounts attached to the local dev user. Only missing ones are added,
// so anything you change on them (TikTok prices, capacity) survives re-logins.
const DEV_SOCIAL_ACCOUNTS = [
  { provider: 'youtube', username: 'LocalDevChannel', followers: 12_500 },
  { provider: 'tiktok', username: 'localdev', followers: 8_200 },
] as const;

function userIdFromToken(token: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    const id = payload.userId ?? payload.id ?? payload._id;
    return id == null ? null : String(id);
  } catch {
    return null;
  }
}

async function ensureDevSocialAccounts(token: string) {
  const userId = userIdFromToken(token);
  if (!userId) return;
  const auth = { Authorization: `Bearer ${token}`, cookie: `yepper_session=${token}` };

  const statsRes = await fetch(`${ADSENSE_API}/api/social/stats?user_uuid=${encodeURIComponent(userId)}`, {
    headers: auth,
    cache: 'no-store',
  });
  const stats = await statsRes.json().catch(() => ({}));
  const connected = new Set<string>(
    Array.isArray(stats?.data) ? stats.data.map((row: { provider?: string }) => String(row.provider)) : [],
  );

  for (const account of DEV_SOCIAL_ACCOUNTS) {
    if (connected.has(account.provider)) continue;
    const connectRes = await fetch(`${ADSENSE_API}/api/social/manual-connect/${account.provider}`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: account.username, followers: account.followers }),
      cache: 'no-store',
    });
    if (!connectRes.ok) throw new Error(`manual-connect ${account.provider} failed (${connectRes.status})`);

    if (account.provider === 'tiktok') {
      // Posting schedule + capacity, so the account can actually be booked.
      await fetch(`${ADSENSE_API}/api/social/tiktok/profile`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postsPerWeek: 3,
          sponsoredPostsPerMonth: 10,
          enabledPackages: ['brand_visit_video', 'creator_location_video', 'creator_captured_photo', 'advertiser_image_post', 'story'],
        }),
        cache: 'no-store',
      });
    }
  }
}
