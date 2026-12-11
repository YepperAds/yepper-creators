'use client';

import { useStage } from './StageProvider';
import { brandColor } from '@/app/_lib/brand-color';
import { creatorDisplayName } from './creator-meta';

// The feed reacts to the creator you're hovering (or have selected): the
// whole panel takes an even wash of their signature color and a solid bar of
// it runs along the top edge. Flat (no gradients), and it cross-fades as you
// move between cards.
export default function StageTint() {
  const { tint, selected } = useStage();
  const selectedColor = selected ? brandColor(creatorDisplayName(selected)).color : null;
  const active = tint ?? selectedColor;

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-[background-color] duration-500 ease-out"
        style={{ backgroundColor: active ? `color-mix(in srgb, ${active} 13%, transparent)` : 'transparent' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-1 transition-[background-color,opacity] duration-500 ease-out"
        style={{ backgroundColor: active ?? 'transparent', opacity: active ? 1 : 0 }}
      />
    </>
  );
}
