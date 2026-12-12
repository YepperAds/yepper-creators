import Link from 'next/link';
import { ArrowRightIcon } from '@/app/_components/shared/flaticon-icons';

export default function MarketingPageHero({
  eyebrow,
  title,
  body,
  primaryLabel = 'Get started',
  primaryHref = '/login',
  secondaryLabel = 'Explore listings',
  secondaryHref = '/#explore',
  aside,
}: {
  eyebrow: string;
  title: React.ReactNode;
  body: string;
  primaryLabel?: string;
  primaryHref?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  /** Optional visual shown to the right on large screens. */
  aside?: React.ReactNode;
}) {
  return (
    <section className="mkt-dots-dark overflow-hidden rounded-b-[40px] text-[#fff] sm:rounded-b-[72px]">
      <div className={`mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:px-10 ${aside ? 'lg:grid-cols-[1.1fr_0.9fr]' : ''}`}>
        <div className={aside ? '' : 'mx-auto max-w-4xl text-center'}>
          <p className={`mkt-pop inline-flex items-center gap-3 text-[15px] font-semibold tracking-[-0.01em] text-[#ffffffcc] ${aside ? '' : 'justify-center'}`}>
            <span aria-hidden="true" className="mkt-tag-num">Y</span>
            {eyebrow}
            <span aria-hidden="true" className="mkt-tag-rule" />
          </p>
          <h1 className="mkt-pop mt-5 font-(--font-display) text-[clamp(2.6rem,6.4vw,5rem)] font-bold leading-[1] tracking-[-0.045em] [animation-delay:80ms]">
            {title}
          </h1>
          <p className={`mkt-pop mt-6 max-w-2xl text-[17px] leading-8 text-[#ffffffb3] [animation-delay:160ms] sm:text-lg ${aside ? '' : 'mx-auto'}`}>
            {body}
          </p>
          <div className={`mkt-pop mt-9 flex flex-col gap-3 [animation-delay:240ms] sm:flex-row ${aside ? '' : 'justify-center'}`}>
            <Link href={primaryHref} className="mkt-btn mkt-btn-coral">
              {primaryLabel} <ArrowRightIcon className="h-4 w-4" />
            </Link>
            {secondaryLabel && (
              <Link href={secondaryHref} className="mkt-btn mkt-btn-line-dark">
                {secondaryLabel}
              </Link>
            )}
          </div>
        </div>
        {aside && <div className="mkt-pop relative [animation-delay:200ms]">{aside}</div>}
      </div>
    </section>
  );
}
