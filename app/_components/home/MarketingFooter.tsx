import Image from 'next/image';
import Link from 'next/link';
import { EnvelopeIcon, Instagram, TikTok, YouTube } from '@/app/_components/shared/flaticon-icons';

const FOOTER_LINKS = [
  {
    heading: 'Product',
    links: [
      { label: 'Explore listings', href: '/#explore' },
      { label: 'Pricing', href: '/#pricing' },
      { label: 'How it works', href: '/how-it-works' },
    ],
  },
  {
    heading: 'Solutions',
    links: [
      { label: 'For brands', href: '/advertisers' },
      { label: 'For creators', href: '/publishers' },
      { label: 'For website owners', href: '/publishers#websites' },
    ],
  },
  {
    heading: 'Support',
    links: [
      { label: 'FAQ', href: '/faq' },
      { label: 'Contact us', href: 'mailto:support@yepper.cc' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
    ],
  },
];

export default function MarketingFooter() {
  return (
    <footer className="overflow-hidden bg-[#0B0B0C] text-[#fff]">
      <div className="mx-auto max-w-7xl px-5 pt-16 sm:px-8 sm:pt-20 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <Link href="/" aria-label="Yepper home" className="inline-flex items-center gap-2">
              <Image src="/logos/yepper-logo.png" alt="" width={28} height={34} className="h-8 w-auto object-contain" />
              <span className="font-(--font-display) text-xl font-bold tracking-tight">yepper</span>
            </Link>
            <p className="mt-5 text-[15px] leading-7 text-[#ffffff99]">
              The direct advertising marketplace for websites, YouTube channels, TikTok creators and Instagram profiles. Real audiences, package prices up front, no agency in the middle.
            </p>
            <div className="mt-6 flex items-center gap-2">
              {[
                { label: 'YouTube', icon: YouTube },
                { label: 'TikTok', icon: TikTok },
                { label: 'Instagram', icon: Instagram },
              ].map(({ label, icon: Icon }) => (
                <span key={label} title={`${label} creators on Yepper`} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#ffffff1f] text-[#ffffffb3]">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
              ))}
              <a
                href="mailto:support@yepper.cc"
                aria-label="Email Yepper support"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#ffffff1f] text-[#ffffffb3] transition hover:border-[#fff] hover:text-[#fff]"
              >
                <EnvelopeIcon className="h-[18px] w-[18px]" />
              </a>
            </div>
          </div>

          {FOOTER_LINKS.map((col) => (
            <div key={col.heading}>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#ffffff66]">{col.heading}</p>
              <ul className="mt-5 space-y-3.5">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-[15px] font-medium text-[#ffffffcc] transition hover:text-[#fff]">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-[#ffffff1a] py-6 text-[13px] text-[#ffffff80] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Yepper. All rights reserved.</p>
          <a href="mailto:support@yepper.cc" className="hover:text-[#fff]">support@yepper.cc</a>
        </div>
      </div>

      {/* Oversized wordmark, cropped by the page edge. */}
      <div aria-hidden="true" className="pointer-events-none select-none px-3 leading-none">
        <p className="-mb-[0.22em] text-center font-(--font-display) text-[25vw] font-bold leading-[0.8] tracking-[-0.06em] text-[#16161A]">
          yepper
        </p>
      </div>
    </footer>
  );
}
