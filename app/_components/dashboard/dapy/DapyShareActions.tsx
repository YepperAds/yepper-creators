'use client';

import { useState } from 'react';
import { CheckIcon, LinkIcon } from '@/app/_components/shared/flaticon-icons';
import { dapyLink, dapyWhatsAppLink, type DapyDeal } from '@/app/_lib/dapy';

function WhatsAppIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.95L2 22l5.2-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.06a8.1 8.1 0 0 1-4.15-1.14l-.3-.18-3.08.9.91-3-.2-.31a8.13 8.13 0 1 1 6.82 3.73Zm4.46-6.07c-.24-.12-1.45-.72-1.68-.8-.22-.08-.39-.12-.55.12-.16.25-.63.8-.77.97-.14.16-.28.18-.53.06a6.66 6.66 0 0 1-3.32-2.9c-.25-.43.25-.4.72-1.33.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.86 2.04 4.77 4.77 0 0 0 1 2.53 10.9 10.9 0 0 0 4.18 3.69c1.56.67 2.17.73 2.95.62.48-.07 1.45-.6 1.66-1.17.2-.58.2-1.07.14-1.17-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}

/** Copy-link and continue-on-WhatsApp buttons for a dapY. */
export default function DapyShareActions({ deal, size = 'sm' }: { deal: Pick<DapyDeal, 'code' | 'name' | 'total'>; size?: 'sm' | 'lg' }) {
  const [copied, setCopied] = useState(false);
  const link = dapyLink(deal.code);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this dapY link', link);
    }
  };

  if (size === 'lg') {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 rounded-xl bg-glass px-3 py-2.5 ring-1 ring-hairline">
          <LinkIcon className="h-4 w-4 shrink-0 text-subtle" />
          <span className="min-w-0 flex-1 truncate text-sm">{link.replace(/^https?:\/\//, '')}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => void copy()} className="flex h-12 items-center justify-center gap-2 rounded-full bg-main text-sm font-bold text-background transition-transform hover:scale-[1.02]">
            {copied ? <CheckIcon className="h-4 w-4" /> : <LinkIcon className="h-4 w-4" />}
            {copied ? 'Link copied' : 'Copy link'}
          </button>
          <a href={dapyWhatsAppLink(deal)} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#25D366] text-sm font-bold text-[#06210f] transition-transform hover:scale-[1.02]">
            <WhatsAppIcon /> WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`Copy link for ${deal.name}`}
        title={copied ? 'Link copied' : 'Copy link'}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-glass-strong text-main transition-colors hover:bg-main hover:text-background"
      >
        {copied ? <CheckIcon className="h-4 w-4" /> : <LinkIcon className="h-4 w-4" />}
      </button>
      <a
        href={dapyWhatsAppLink(deal)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Continue ${deal.name} on WhatsApp`}
        title="Continue on WhatsApp"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-[#25D366]/15 text-[#25D366] transition-colors hover:bg-[#25D366] hover:text-[#06210f]"
      >
        <WhatsAppIcon className="h-4 w-4" />
      </a>
    </div>
  );
}
