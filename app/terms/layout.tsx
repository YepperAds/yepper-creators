import LightChrome from '@/app/_components/shared/LightChrome';

// Marketing page: light design on a dark-only app, so light browser chrome.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <LightChrome>{children}</LightChrome>;
}
