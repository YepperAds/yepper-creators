'use client';

import { useEffect, useState } from 'react';
import { ArrowRightIcon } from "@/app/_components/shared/flaticon-icons";
import type { HotDeal, PublicWebsite, PublicCreator } from '@/app/_lib/public-home';
import { getBusinessCategory } from '@/app/_lib/business-categories';
import HotDealPurchaseModal from './HotDealPurchaseModal';
import HotDealPlatformCard from './HotDealPlatformCard';

function redirectToLoginForDeal(dealId: string) {
  window.location.href = `/login?from=${encodeURIComponent(`/?dealId=${dealId}`)}`;
}

export default function HotDealsSection({
  deals,
  initialDealId,
  requireLogin,
  websites = [],
  creators = [],
  variant = 'dark',
  horizontal = false,
}: {
  deals: HotDeal[];
  initialDealId?: string;
  requireLogin?: boolean;
  websites?: PublicWebsite[];
  creators?: PublicCreator[];
  variant?: 'dark' | 'light';
  horizontal?: boolean;
}) {
  const [active, setActive] = useState<HotDeal | null>(
    () => (initialDealId ? deals.find((deal) => deal.id === initialDealId) ?? null : null),
  );
  const isLight = variant === 'light';

  useEffect(() => {
    if (!initialDealId) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('dealId');
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!deals.length) return null;

  const pickDeal = (deal: HotDeal) => {
    const quoteItem = deal.items.find((item) => item.itemType === 'custom_quote' || item.isLegacyCustomQuote);
    if (quoteItem) {
      const slug = quoteItem.creatorUsername || quoteItem.creatorId;
      if (slug) {
        window.location.href = `/creator/${encodeURIComponent(String(slug))}?quotePlatform=tiktok&quoteServiceType=brand_visit`;
        return;
      }
    }
    if (requireLogin) {
      redirectToLoginForDeal(deal.id);
      return;
    }
    setActive(deal);
  };

  return (
    <section className="mb-8" aria-labelledby="hot-deals-title">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          id="hot-deals-title"
          className={`font-(--font-display) text-[22px] font-bold leading-tight ${
            isLight ? 'text-[color:var(--mkt-ink)]' : 'text-main'
          }`}
        >
          Hot Deals
        </h2>
        <span className={`text-sm ${isLight ? 'text-[#5A5A60]' : 'text-muted'}`}>
          Curated media bundles
        </span>
      </div>

      <div
        className={
          horizontal
            ? 'flex gap-4 overflow-x-auto yp-scroll-row pb-2 -mx-4 px-4 sm:mx-0 sm:px-0'
            : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'
        }
      >
        {deals.map((deal) => {
          const category = getBusinessCategory(deal.businessCategory);
          const savings = deal.items.reduce((sum, item) => sum + (item.systemPrice || 0) - (item.dealPrice || 0), 0);
          const quoteOnly = deal.items.some((item) => item.itemType === 'custom_quote' || item.isLegacyCustomQuote);
          const cardTone = isLight ? 'bg-white text-[#0E0E0F]' : 'bg-surface-2 text-main';
          const detailTone = isLight ? 'text-[#5A5A60]' : 'text-muted';

          return (
            <article
              key={deal.id}
              className={`overflow-hidden rounded-lg ${cardTone} ${
                horizontal ? 'w-[min(360px,calc(100vw-48px))] shrink-0' : ''
              }`}
            >
              {deal.coverImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={deal.coverImageUrl}
                  alt={`${deal.title} package`}
                  className="block h-36 w-full object-cover"
                />
              ) : (
                <div
                  className={`flex h-28 items-end justify-between gap-4 px-4 py-3 ${
                    isLight ? 'bg-[#F1F1EF]' : 'bg-surface-2'
                  }`}
                >
                  <div className="min-w-0">
                    <p className={`mb-1 text-sm font-medium ${detailTone}`}>{category.label}</p>
                    <h3 className="line-clamp-2 font-(--font-display) text-lg font-bold leading-tight">
                      {deal.title}
                    </h3>
                  </div>
                  <span className={`shrink-0 text-sm font-semibold tabular-nums ${detailTone}`}>
                    {deal.items.length} {deal.items.length === 1 ? 'placement' : 'placements'}
                  </span>
                </div>
              )}

              <div className="space-y-4 p-4">
                {deal.coverImageUrl && (
                  <div>
                    <p className={`mb-1 text-sm font-medium ${detailTone}`}>{category.label}</p>
                    <h3 className="line-clamp-2 font-(--font-display) text-lg font-bold leading-tight">
                      {deal.title}
                    </h3>
                  </div>
                )}

                <HotDealPlatformCard
                  items={deal.items}
                  creators={creators}
                  websites={websites}
                  variant={variant}
                />

                <div className={`flex items-end justify-between gap-3 border-t pt-3 ${
                  isLight ? 'border-black/10' : 'border-[var(--yp-divider)]'
                }`}>
                  <div>
                    <p className={`text-sm ${detailTone}`}>{quoteOnly ? 'Pricing' : 'Package price'}</p>
                    <p className="text-lg font-bold tabular-nums">
                      {quoteOnly ? 'Includes custom quote' : `RWF ${deal.totalPrice.toLocaleString()}`}
                    </p>
                    {!quoteOnly && savings > 0 && (
                      <p className={`mt-1 text-sm ${detailTone}`}>
                        Save RWF {savings.toLocaleString()}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => pickDeal(deal)}
                    className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-[var(--yp-accent)] px-4 text-sm font-semibold text-main transition-colors duration-150 hover:bg-[#C73820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--yp-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--yp-surface)]"
                  >
                    {quoteOnly ? 'Request a quote' : 'View package'} <ArrowRightIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <HotDealPurchaseModal
        key={active?.id ?? 'closed'}
        deal={active}
        open={!!active}
        onClose={() => setActive(null)}
      />
    </section>
  );
}
