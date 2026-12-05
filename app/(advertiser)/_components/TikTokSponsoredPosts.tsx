'use client';

import { useEffect, useState } from 'react';
import { getToken } from '@/app/(adsense)/utils/token';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';

interface TikTokSponsorship {
  id: number;
  brandName: string;
  campaignBrief: string | null;
  creativeImageUrl: string | null;
  destinationUrl: string | null;
  trackingUrl: string | null;
  amount: number;
  commitmentMonths: number;
  status: 'pending_post' | 'submitted';
  videoUrl: string | null;
  views: number;
  likes: number;
  comments: number;
  clicks: number;
}

export default function TikTokSponsoredPosts({ onClose }: { onClose: () => void }) {
  const [posts, setPosts] = useState<TikTokSponsorship[]>([]);
  const [videoLinks, setVideoLinks] = useState<Record<number, string>>({});
  const [linkAdded, setLinkAdded] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const authedFetch = (url: string, init: RequestInit = {}) => {
    const token = getToken();
    return fetch(url, {
      ...init,
      credentials: 'include',
      headers: { ...(init.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  };

  const loadPosts = async () => {
    try {
      const response = await authedFetch(`${BACKEND_URL}/api/social/tiktok/sponsorships/pending`);
      const json = await response.json();
      if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not load sponsored posts');
      setPosts(json.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sponsored posts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const token = getToken();
        const response = await fetch(`${BACKEND_URL}/api/social/tiktok/sponsorships/pending`, {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        const json = await response.json();
        if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not load sponsored posts');
        if (!cancelled) setPosts(json.data || []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load sponsored posts');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, []);

  const submitPost = async (post: TikTokSponsorship) => {
    setSubmitting(post.id);
    setError('');
    setNotice('');
    try {
      const response = await authedFetch(`${BACKEND_URL}/api/social/tiktok/sponsorships/${post.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoUrl: videoLinks[post.id], linkAdded: linkAdded[post.id] === true }),
      });
      const json = await response.json();
      if (!response.ok || !json?.success) throw new Error(json?.message || 'Could not verify the TikTok post');
      setNotice(`${post.brandName} post submitted. Video views will refresh from TikTok.`);
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the TikTok post');
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-inverse md:items-center md:p-4">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-lg bg-(--color-surface-1) p-4 sm:p-6 md:rounded-lg">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-(--color-white)">TikTok sponsored posts</h2>
            <p className="mt-1 text-sm text-(--color-muted)">Add the campaign link to your TikTok bio when one was provided, then submit your published video.</p>
          </div>
          <button onClick={onClose} className="rounded-lg px-3 py-2 text-sm font-semibold text-(--color-muted) hover:bg-(--color-surface-2) hover:text-(--color-white)">Close</button>
        </div>

        {error && <p role="alert" className="mb-4 rounded-lg bg-(--color-surface-2) px-3 py-2 text-sm text-red-300">We couldn’t complete that action. Check the details and try again.</p>}
        {notice && <p role="status" className="mb-4 rounded-lg bg-(--color-surface-2) px-3 py-2 text-sm text-emerald-300">{notice}</p>}

        {loading ? (
          <div className="space-y-3" aria-label="Loading sponsored posts">
            {[0, 1].map((item) => <div key={item} className="h-28 animate-pulse rounded-lg bg-(--color-surface-2)" />)}
          </div>
        ) : posts.length === 0 ? (
          <p className="py-8 text-center text-sm text-(--color-muted)">No sponsored posts yet. Approved campaigns will appear here.</p>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <article key={post.id} className="rounded-lg bg-(--color-surface-2) p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-(--color-white)">{post.brandName}</h3>
                    {post.campaignBrief && <p className="mt-1 text-xs leading-relaxed text-(--color-muted)">{post.campaignBrief}</p>}
                    <p className="mt-1 text-xs text-(--color-muted)">{post.commitmentMonths} month{post.commitmentMonths === 1 ? '' : 's'} · {post.amount.toLocaleString()} RWF total</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${post.status === 'submitted' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-200'}`}>
                    {post.status === 'submitted' ? 'Submitted' : 'Awaiting post'}
                  </span>
                </div>
                {post.creativeImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={post.creativeImageUrl} alt={`${post.brandName} ad creative`} className="mt-3 max-h-56 w-full rounded-lg bg-(--color-surface-1) object-contain" />
                )}
                {post.destinationUrl && (
                  <a href={post.destinationUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block break-all text-sm font-semibold text-on-inverse underline underline-offset-2">
                    Campaign destination: {new URL(post.destinationUrl).hostname}
                  </a>
                )}

                {post.trackingUrl && (
                  <div className="mt-4">
                  <p className="mb-1.5 text-xs font-semibold text-(--color-muted)">Campaign link for your TikTok bio</p>
                  <div className="flex gap-2">
                    <input readOnly value={post.trackingUrl} className="min-w-0 flex-1 rounded-lg border border-(--color-border) bg-(--color-surface-1) px-3 py-2 text-sm text-(--color-white)" />
                    <button type="button" onClick={() => post.trackingUrl && navigator.clipboard?.writeText(post.trackingUrl)} className="rounded-lg border border-(--color-border) px-3 text-sm font-semibold text-(--color-white)">Copy</button>
                  </div>
                  <p className="mt-1 text-xs text-(--color-muted)">Clicks are tracked when people open this URL. Keep it in your bio while this campaign is active.</p>
                  </div>
                )}

                {post.status === 'pending_post' ? (
                  <div className="mt-4 space-y-3 border-t border-(--color-border) pt-4">
                    {post.destinationUrl && (
                      <label className="flex items-start gap-2 text-sm text-(--color-white)">
                        <input type="checkbox" checked={linkAdded[post.id] === true} onChange={(event) => setLinkAdded((current) => ({ ...current, [post.id]: event.target.checked }))} className="mt-0.5 accent-[#E8472B]" />
                        I added this campaign link to my TikTok bio.
                      </label>
                    )}
                    <label className="block text-xs font-semibold text-(--color-white)">
                      Published TikTok video link
                      <input value={videoLinks[post.id] || ''} onChange={(event) => setVideoLinks((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="https://www.tiktok.com/@you/video/..." className="mt-1.5 w-full rounded-lg border border-(--color-border) bg-(--color-surface-1) px-3 py-2.5 text-sm font-normal text-(--color-white) placeholder:text-(--color-muted)" />
                    </label>
                    <button type="button" onClick={() => submitPost(post)} disabled={submitting === post.id || (Boolean(post.destinationUrl) && !linkAdded[post.id]) || !videoLinks[post.id]?.trim()} className="rounded-lg bg-coral px-4 py-2.5 text-sm font-bold text-on-inverse transition-colors hover:bg-coral-dark focus-visible:ring-2 focus-visible:ring-coral disabled:cursor-not-allowed disabled:opacity-40">
                      {submitting === post.id ? 'Verifying…' : 'Submit published post'}
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-(--color-border) pt-3 text-xs">
                    <a href={post.videoUrl || undefined} target="_blank" rel="noopener noreferrer" className="font-semibold text-on-inverse underline underline-offset-2">View post</a>
                    <span className="text-sm text-(--color-muted)">{post.views.toLocaleString()} video views</span>
                    <span className="text-sm text-(--color-muted)">{post.clicks.toLocaleString()} link clicks</span>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}