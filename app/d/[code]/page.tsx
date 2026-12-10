import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DapyPayPage, { type PublicDapy } from './DapyPayPage';

const BACKEND_URL = process.env.ADSENSE_BACKEND_URL ?? 'http://localhost:5000';

async function getDeal(code: string): Promise<PublicDapy | null> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/social/dapy/public/${encodeURIComponent(code)}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const json = await response.json();
    return json?.success ? json.data : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const deal = await getDeal(code);
  if (!deal) return { title: 'dapY not found' };
  return {
    title: `${deal.name} · dapY with ${deal.creator.name}`,
    description: `Review and pay your deal with ${deal.creator.name} securely on Yepper.`,
    robots: { index: false },
  };
}

// The link a creator shares with a client for a deal they agreed themselves.
export default async function DapyPublicPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const deal = await getDeal(code);
  if (!deal) notFound();
  return <DapyPayPage deal={deal} />;
}
