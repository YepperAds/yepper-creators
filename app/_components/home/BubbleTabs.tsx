'use client';

import { useLayoutEffect, useRef, useState } from 'react';

// Segmented tabs with a bubble-shaped indicator that slides (with a little
// overshoot) to the selected tab. Used across the marketing pages.
export default function BubbleTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  tone = 'light',
  size = 'md',
}: {
  tabs: { id: T; label: React.ReactNode; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  tone?: 'light' | 'dark';
  size?: 'sm' | 'md';
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = wrap.current?.querySelector<HTMLButtonElement>(`[data-tab="${value}"]`);
      if (el) setBox({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [value, tabs.length]);

  const dark = tone === 'dark';
  return (
    <div
      ref={wrap}
      role="tablist"
      aria-label={label}
      className={`relative inline-flex w-fit max-w-full self-start overflow-x-auto p-1 [scrollbar-width:none] ${dark ? 'bg-[#1C1C20]' : 'bg-[#fff] shadow-[inset_0_0_0_1px_#E4E2DC]'}`}
      style={{ borderRadius: '16px 16px 16px 4px' }}
    >
      {box && (
        <span
          aria-hidden="true"
          className={`mkt-tab-indicator ${dark ? 'bg-[#fff]' : 'bg-[#0B0B0C]'}`}
          style={{ left: box.left, width: box.width }}
        />
      )}
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            data-tab={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 inline-flex shrink-0 items-center gap-2 font-bold transition-colors duration-300 ${
              size === 'sm' ? 'px-4 py-1.5 text-[13px]' : 'px-5 py-2.5 text-[14px]'
            } ${
              active
                ? dark ? 'text-[#0B0B0C]' : 'text-[#fff]'
                : dark ? 'text-[#ffffffb3] hover:text-[#fff]' : 'text-[#5A5A60] hover:text-[#0B0B0C]'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className={`rounded-[6px_6px_6px_2px] px-1.5 text-[11px] tabular-nums ${active ? (dark ? 'bg-[#0B0B0C14]' : 'bg-[#ffffff26]') : 'bg-[#F0EDE8] text-[#7A7A80]'}`}>
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
