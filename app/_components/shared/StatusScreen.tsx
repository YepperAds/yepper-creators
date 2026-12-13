import Image from 'next/image';
import Link from 'next/link';
import {
  CheckIcon,
  LinkBreakIcon,
  WarningIcon,
  WifiSlashIcon,
  XIcon,
} from '@phosphor-icons/react/ssr';

// Full-screen status page (404, errors, offline, "signing you in…",
// payment results). Same speech-bubble language as the rest of Yepper:
// a big bubble "art" piece, a short title and medium bubble buttons.

export type StatusKind = 'loading' | 'success' | 'error' | 'notfound' | 'offline';

const ART: Record<StatusKind, { bg: string; fg: string }> = {
  loading: { bg: '#F4F4F4', fg: '#E8472B' },
  success: { bg: '#16A34A', fg: '#fff' },
  error: { bg: '#E8472B', fg: '#fff' },
  notfound: { bg: '#E8472B', fg: '#fff' },
  offline: { bg: '#1090C8', fg: '#fff' },
};

function Art({ kind, code }: { kind: StatusKind; code?: string }) {
  const { bg, fg } = ART[kind];
  return (
    <div aria-hidden="true" className="relative mb-8 inline-flex">
      <div
        className="yp-status-art flex h-[104px] min-w-[132px] items-center justify-center rounded-[30px_30px_30px_8px] px-6"
        style={{ backgroundColor: bg, color: fg }}
      >
        {kind === 'loading' && (
          <span className="flex items-center gap-2">
            {[0, 1, 2].map((d) => (
              <span key={d} className="h-3 w-3 rounded-full bg-[#E8472B]" style={{ animation: `mkt-type 1.2s ${d * 0.18}s infinite` }} />
            ))}
          </span>
        )}
        {kind === 'success' && <CheckIcon size={44} weight="bold" />}
        {kind === 'error' && (code
          ? <span className="font-(--font-display) text-[52px] font-bold leading-none tracking-[-0.05em]">{code}</span>
          : <WarningIcon size={44} weight="bold" />)}
        {kind === 'notfound' && <span className="font-(--font-display) text-[56px] font-bold leading-none tracking-[-0.05em]">{code ?? '404'}</span>}
        {kind === 'offline' && <WifiSlashIcon size={46} weight="bold" />}
      </div>
      {/* A small reply bubble, like a chat answering the big one. */}
      <span className="absolute -bottom-4 -right-7 flex h-10 w-10 items-center justify-center rounded-[14px_14px_4px_14px] bg-[#1F1F1F] text-[#fff] ring-4 ring-[#111111]">
        {kind === 'notfound' && <LinkBreakIcon size={18} weight="bold" />}
        {kind === 'offline' && <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />}
        {kind === 'error' && <XIcon size={16} weight="bold" />}
        {kind === 'success' && <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />}
        {kind === 'loading' && <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E8472B]" />}
      </span>
    </div>
  );
}

export default function StatusScreen({
  kind,
  code,
  eyebrow,
  title,
  body,
  children,
  note,
}: {
  kind: StatusKind;
  code?: string;
  eyebrow?: string;
  title: string;
  body?: React.ReactNode;
  children?: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <div className="mkt-dots-dark relative flex min-h-dvh flex-col !bg-[#111111] text-[#fff]">
      <Link href="/" aria-label="Yepper home" className="absolute left-6 top-6 sm:left-10 sm:top-8">
        <Image src="/logos/yepper-logo.png" alt="" width={32} height={32} priority className="h-8 w-8 object-contain" />
      </Link>

      <main className="flex flex-1 items-center justify-center px-6 py-24">
        <div className="w-full max-w-md text-center" role={kind === 'loading' ? 'status' : undefined} aria-live="polite">
          <Art kind={kind} code={code} />
          {eyebrow && <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-[#999999]">{eyebrow}</p>}
          <h1 className="font-(--font-display) text-[clamp(2rem,6vw,2.75rem)] font-bold leading-[1.02] tracking-[-0.04em]">{title}</h1>
          {body && <p className="mx-auto mt-4 max-w-sm text-[15px] leading-6 text-[#999999]">{body}</p>}
          {children && <div className="mt-8 flex flex-col items-center justify-center gap-2.5 sm:flex-row">{children}</div>}
          {note && <p className="mt-6 text-[12px] text-[#777777]">{note}</p>}
        </div>
      </main>
    </div>
  );
}
