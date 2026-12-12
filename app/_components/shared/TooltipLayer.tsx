'use client';

import { useEffect, useRef, useState } from 'react';

// One global tooltip for the app. It shows for:
//   • anything with data-tip="…" (explicit),
//   • anything with a title="…" (the native tooltip is suppressed),
//   • icon-only buttons/links that only have an aria-label.
// Elements whose visible text already says the same thing are skipped.
// Optional data-tip-side="top|bottom|left|right" forces a side.

type Side = 'top' | 'bottom' | 'left' | 'right';
interface Tip { text: string; x: number; y: number; side: Side; end: boolean }

const SELECTOR = '[data-tip], [title], button[aria-label], a[aria-label], [role="button"][aria-label]';
const GAP = 8;

function labelFor(el: HTMLElement): string | null {
  // Native titles are moved to data-tip so the browser tooltip never shows.
  const title = el.getAttribute('title');
  if (title) {
    el.setAttribute('data-tip', title);
    el.removeAttribute('title');
  }
  const tip = el.getAttribute('data-tip');
  if (tip) return tip;
  const aria = el.getAttribute('aria-label');
  if (!aria) return null;
  const visible = (el.innerText || '').trim();
  if (visible && (visible.length > 2 || aria.toLowerCase().includes(visible.toLowerCase()))) return null;
  return aria;
}

function place(el: HTMLElement, forced: string | null): Omit<Tip, 'text'> {
  const r = el.getBoundingClientRect();
  // Near the right edge the bubble grows leftwards instead.
  const end = r.left + r.width / 2 > window.innerWidth - 260;
  let side: Side = (forced as Side) || 'top';
  if (!forced) {
    if (r.left < 110 && r.width < 110) side = 'right';
    else if (r.top < 48) side = 'bottom';
  }
  if (side === 'right') return { side, end: false, x: r.right + GAP, y: r.top + r.height / 2 };
  if (side === 'left') return { side, end: false, x: r.left - GAP, y: r.top + r.height / 2 };
  if (side === 'bottom') return { side, end, x: r.left + r.width / 2, y: r.bottom + GAP };
  return { side, end, x: r.left + r.width / 2, y: r.top - GAP };
}

export default function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<number | null>(null);
  const current = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const hide = () => {
      if (timer.current) window.clearTimeout(timer.current);
      current.current = null;
      setTip(null);
    };
    const show = (target: EventTarget | null, delay: number) => {
      const el = (target as HTMLElement | null)?.closest?.(SELECTOR) as HTMLElement | null;
      if (el === current.current) return;
      hide();
      if (!el || el.hasAttribute('data-no-tip')) return;
      const text = labelFor(el);
      if (!text) return;
      current.current = el;
      timer.current = window.setTimeout(() => {
        if (current.current !== el || !el.isConnected) return;
        setTip({ text, ...place(el, el.getAttribute('data-tip-side')) });
      }, delay);
    };
    const onOver = (e: PointerEvent) => { if (e.pointerType === 'mouse') show(e.target, 350); };
    const onFocus = (e: FocusEvent) => {
      if ((e.target as HTMLElement)?.matches?.(':focus-visible')) show(e.target, 0);
    };
    const onOut = (e: PointerEvent) => {
      const to = e.relatedTarget as Node | null;
      if (current.current && to && current.current.contains(to)) return;
      if (current.current && current.current.contains(e.target as Node)) hide();
    };
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerout', onOut);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    window.addEventListener('scroll', hide, true);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!tip) return null;
  // The sharp tail corner sits right over the element's centre.
  const tx = tip.end ? 'calc(-100% + 12px)' : '-12px';
  const transform = {
    top: `translate(${tx}, -100%)`,
    bottom: `translate(${tx}, 0)`,
    left: 'translate(-100%, -50%)',
    right: 'translate(0, -50%)',
  }[tip.side];

  return (
    <div
      role="tooltip"
      className="yp-tip pointer-events-none fixed z-[200]"
      data-side={tip.side}
      data-end={tip.end ? '' : undefined}
      style={{ left: tip.x, top: tip.y, transform }}
    >
      {tip.text}
    </div>
  );
}
