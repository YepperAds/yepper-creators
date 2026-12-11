'use client';

import { useMemo, useState } from 'react';
import QRCode from 'qrcode';

// A Yepper-branded QR code, drawn as SVG in the browser (no third-party image
// service):
//   • top-left finder pattern: its outer frame is kept (phones need all three
//     finder patterns to locate the code) and its inner square becomes the
//     Yepper logo on a dark tile, so it still reads as "dark" to a scanner;
//   • centre: the creator's / media's picture (or their initial).
// Error correction is "H" (~30% recoverable), and the centre badge covers
// well under that, so the code keeps scanning.

interface BrandedQrCodeProps {
  value: string;
  /** Creator or media picture for the centre badge. */
  centerImage?: string | null;
  /** Shown in the centre when there's no picture. */
  centerLabel?: string;
  size?: number;
  className?: string;
  title?: string;
}

const QUIET_ZONE = 2; // modules of white border
const DARK = '#0B0B0C';

export default function BrandedQrCode({ value, centerImage, centerLabel = 'Y', size = 220, className = '', title = 'QR code' }: BrandedQrCodeProps) {
  const [imageBroken, setImageBroken] = useState(false);

  const qr = useMemo(() => {
    const code = QRCode.create(value, { errorCorrectionLevel: 'H' });
    const count = code.modules.size;
    const dark = (row: number, col: number) => Boolean(code.modules.get(row, col));
    // Centre badge: an odd number of modules, about 22% of the width.
    let badge = Math.round(count * 0.22);
    if (badge % 2 === 0) badge += 1;
    const badgeStart = (count - badge) / 2;
    return { count, dark, badge, badgeStart };
  }, [value]);

  const { count, dark, badge, badgeStart } = qr;
  const total = count + QUIET_ZONE * 2;
  const inFinder = (row: number, col: number) =>
    (row < 7 && col < 7) || (row < 7 && col >= count - 7) || (row >= count - 7 && col < 7);
  const inBadge = (row: number, col: number) =>
    row >= badgeStart && row < badgeStart + badge && col >= badgeStart && col < badgeStart + badge;

  // Data modules as one path (fast to render, crisp at any size).
  let path = '';
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!dark(row, col) || inFinder(row, col) || inBadge(row, col)) continue;
      path += `M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
    }
  }

  const finder = (row: number, col: number, logo = false) => {
    const x = col + QUIET_ZONE;
    const y = row + QUIET_ZONE;
    return (
      <g key={`${row}-${col}`}>
        <rect x={x} y={y} width={7} height={7} rx={1.6} fill={DARK} />
        <rect x={x + 1} y={y + 1} width={5} height={5} rx={1.1} fill="#fff" />
        <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill={DARK} />
        {logo && (
          <image href="/logos/yepper-logo.png" x={x + 2.1} y={y + 2.05} width={2.8} height={2.9} preserveAspectRatio="xMidYMid meet" />
        )}
      </g>
    );
  };

  const badgeX = badgeStart + QUIET_ZONE;
  const center = total / 2;
  const avatarRadius = badge / 2 - 0.55;
  const clipId = `qr-avatar-${badge}-${count}`;

  return (
    <svg viewBox={`0 0 ${total} ${total}`} width={size} height={size} className={className} role="img" aria-label={title} shapeRendering="crispEdges">
      <title>{title}</title>
      <rect width={total} height={total} fill="#fff" />
      <path d={path} fill={DARK} />
      {finder(0, 0, true)}
      {finder(0, count - 7)}
      {finder(count - 7, 0)}

      {/* Centre badge: white tile + round creator picture */}
      <g shapeRendering="geometricPrecision">
        <rect x={badgeX - 0.2} y={badgeX - 0.2} width={badge + 0.4} height={badge + 0.4} rx={1.4} fill="#fff" />
        <defs>
          <clipPath id={clipId}><circle cx={center} cy={center} r={avatarRadius} /></clipPath>
        </defs>
        <circle cx={center} cy={center} r={avatarRadius + 0.35} fill={DARK} />
        {centerImage && !imageBroken ? (
          <image
            href={centerImage}
            x={center - avatarRadius}
            y={center - avatarRadius}
            width={avatarRadius * 2}
            height={avatarRadius * 2}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clipId})`}
            onError={() => setImageBroken(true)}
          />
        ) : (
          <text x={center} y={center} dominantBaseline="central" textAnchor="middle" fill="#fff" fontSize={avatarRadius * 1.1} fontWeight={800} fontFamily="var(--font-display), system-ui, sans-serif">
            {centerLabel.replace(/^@+/, '').charAt(0).toUpperCase() || 'Y'}
          </text>
        )}
      </g>
    </svg>
  );
}
