'use client';

import { useEffect, useState } from 'react';
import { WifiHighIcon, WifiSlashIcon } from '@phosphor-icons/react';

// A small bubble toast when the network drops, and a short "back online"
// note when it returns. Pages keep working on whatever is already loaded.
export default function ConnectionStatus() {
  const [state, setState] = useState<'online' | 'offline' | 'back'>('online');

  useEffect(() => {
    let timer: number | undefined;
    const goOffline = () => { window.clearTimeout(timer); setState('offline'); };
    const goOnline = () => {
      setState((prev) => (prev === 'offline' ? 'back' : 'online'));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setState('online'), 3000);
    };
    if (!navigator.onLine) goOffline();
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (state === 'online') return null;
  const offline = state === 'offline';

  return (
    <div
      role="status"
      aria-live="polite"
      className="yp-conn-toast fixed bottom-24 left-1/2 z-[300] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-[14px_14px_14px_4px] bg-[#F4F4F4] py-2.5 pl-2.5 pr-4 text-[#111111] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.7)] md:bottom-6"
      style={{ transform: 'translateX(-50%)' }}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px_10px_10px_3px] text-[#fff] ${offline ? 'bg-[#111111]' : 'bg-[#16A34A]'}`}>
        {offline ? <WifiSlashIcon size={16} weight="bold" /> : <WifiHighIcon size={16} weight="bold" />}
      </span>
      <span className="text-[13px] leading-tight">
        <span className="block font-bold">{offline ? 'You’re offline' : 'Back online'}</span>
        <span className="text-[#555555]">{offline ? 'We’ll reconnect as soon as your network is back.' : 'Everything is up to date again.'}</span>
      </span>
    </div>
  );
}
