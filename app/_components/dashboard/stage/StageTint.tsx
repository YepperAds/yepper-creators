'use client';

import { useSearchParams } from 'next/navigation';
import { useStage } from './StageProvider';
import { brandColor } from '@/app/_lib/brand-color';
import { creatorDisplayName } from './creator-meta';

// A soft glow in the top-right corner of the feed that takes the signature
// color of the creator you're hovering (or have selected) and cross-fades
// between them, so the page reacts to what you're looking at.
export default function StageTint() {
  const { tint, selected } = useStage();
  const searchParams = useSearchParams();
  const onHome = !searchParams.get('panel');
  const selectedColor = selected ? brandColor(creatorDisplayName(selected)).color : null;
  const active = tint ?? selectedColor;
  const color = active ?? (onHome ? 'var(--yp-accent)' : 'var(--yp-blue)');
  const strength = active ? 42 : 18;
  const mask = 'radial-gradient(70% 100% at 90% 0%, black, transparent 72%)';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[420px] transition-[background-color] duration-700 ease-out"
      style={{
        backgroundColor: `color-mix(in srgb, ${color} ${strength}%, transparent)`,
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    />
  );
}
