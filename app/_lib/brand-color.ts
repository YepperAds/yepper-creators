// Signature colors: every creator / website gets one stable, vivid color
// derived from its name. It tints its tile, the feed header while it's
// hovered, and its public page hero, the same "color comes from the content"
// trick that makes music apps feel alive, without needing to read pixels
// out of cross-origin thumbnails (which CORS usually blocks anyway).

const PALETTE = [
  '#E8472B', // Yepper coral
  '#F59B7A', // salmon
  '#C69CF4', // lilac
  '#509BF5', // sky
  '#1E9E74', // emerald
  '#E8B33C', // saffron
  '#E25D9A', // pink
  '#4C5FD5', // indigo
  '#1A8FA3', // teal
  '#8E6BE8', // violet
  '#D9653B', // terracotta
  '#2B7FD8', // Yepper blue
] as const;

function hash(input: string) {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export interface BrandColor {
  /** The vivid signature color itself. */
  color: string;
  /** Text color that reads on top of `color` (near-black or near-white). */
  ink: string;
}

export function brandColor(seed: string | null | undefined): BrandColor {
  const color = PALETTE[hash((seed || 'yepper').trim().toLowerCase()) % PALETTE.length];
  // Pick whichever ink has the better contrast against this color.
  const light = luminance(color);
  const contrastWithBlack = (light + 0.05) / 0.05;
  const contrastWithWhite = 1.05 / (light + 0.05);
  return { color, ink: contrastWithBlack >= contrastWithWhite ? '#0B0B0C' : '#FFFFFF' };
}

export function formatCompact(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatRwf(value: number) {
  return `RWF ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)}`;
}
