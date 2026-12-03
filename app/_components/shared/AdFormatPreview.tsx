'use client';

import Image from 'next/image';
import squeezebackPreview from '../../images to use/image3.png';

export default function AdFormatPreview() {
  return (
    <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-md border border-(--color-border) bg-(--color-surface-3)">
      <Image
        src={squeezebackPreview}
        alt="Squeezeback preview"
        className="h-full w-full object-cover"
        width={80}
        height={48}
        unoptimized
      />
    </div>
  );
}
