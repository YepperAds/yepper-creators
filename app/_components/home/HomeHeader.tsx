'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRightIcon, MenuIcon, XMarkIcon } from '@/app/_components/shared/flaticon-icons';
import PWAInstallButton from './PWAInstallButton';

const NAV_LINKS = [
  { label: 'For brands', href: '/advertisers' },
  { label: 'For creators', href: '/publishers' },
  { label: 'How it works', href: '/how-it-works' },
  { label: 'Pricing', href: '/#pricing' },
  { label: 'Explore', href: '/#explore' },
  { label: 'FAQ', href: '/faq' },
];

// Dark, slim bar that sits over the dark hero. It turns solid with a hairline
// once the page scrolls, so it stays readable over light sections too.
export default function HomeHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const isActive = (href: string) => !href.includes('#') && pathname === href;

  return (
    <header
      className={`sticky top-0 z-50 transition-colors duration-300 ${
        scrolled || mobileOpen ? 'border-b border-[#ffffff1a] bg-[#0B0B0C]' : 'border-b border-transparent bg-[#0B0B0C]'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
        <Link href="/" aria-label="Yepper home" className="flex shrink-0 items-center gap-2">
          <Image src="/logos/yepper-logo.png" alt="" width={28} height={34} className="h-8 w-auto object-contain" priority />
          <span className="font-(--font-display) text-xl font-bold tracking-tight text-[#fff]">yepper</span>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-full px-3.5 py-2 text-[14px] font-medium transition-colors ${
                isActive(link.href) ? 'bg-[#ffffff14] text-[#fff]' : 'text-[#ffffffb3] hover:text-[#fff]'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="hidden xl:block">
            <PWAInstallButton />
          </div>
          <Link href="/login" className="hidden text-[14px] font-semibold text-[#ffffffcc] transition hover:text-[#fff] sm:inline-flex">
            Log in
          </Link>
          <Link href="/login" className="mkt-btn mkt-btn-coral !h-10 !px-5 !text-[14px]">
            Get started
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#ffffff2e] text-[#fff] lg:hidden"
          >
            {mobileOpen ? <XMarkIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 top-16 z-50 overflow-y-auto bg-[#0B0B0C] px-5 pb-10 pt-4 lg:hidden"
        >
          {NAV_LINKS.map((link, i) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              style={{ animationDelay: `${i * 40}ms` }}
              className="mkt-pop flex items-center justify-between border-b border-[#ffffff14] py-4 font-(--font-display) text-2xl font-bold text-[#fff]"
            >
              {link.label}
              <ArrowRightIcon className="h-5 w-5 text-[#ffffff66]" />
            </Link>
          ))}
          <div className="mt-8 grid gap-3">
            <Link href="/login" onClick={() => setMobileOpen(false)} className="mkt-btn mkt-btn-coral w-full">
              Get started free
            </Link>
            <Link href="/login" onClick={() => setMobileOpen(false)} className="mkt-btn mkt-btn-line-dark w-full">
              Log in
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
