import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRightIcon } from '@/app/_components/shared/flaticon-icons';
import StatusScreen from '@/app/_components/shared/StatusScreen';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <StatusScreen
      kind="notfound"
      eyebrow="Error 404"
      title="This page took a different route."
      body="The link may be old, or the page was moved. The creators, channels and websites are all still here."
    >
      <Link href="/" className="mkt-btn mkt-btn-coral mkt-btn-md">
        Back to Yepper <ArrowRightIcon className="h-4 w-4" />
      </Link>
      <Link href="/?panel=advertise" className="mkt-btn mkt-btn-line-dark mkt-btn-md">
        Browse channels
      </Link>
    </StatusScreen>
  );
}
