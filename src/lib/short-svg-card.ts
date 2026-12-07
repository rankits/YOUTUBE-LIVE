/**
 * Client-side SVG picture card for MCQ Shorts.
 * No network call: always renders instantly, so the video never waits on AI image APIs.
 */

export const SVG_CARD_W = 720;
export const SVG_CARD_H = 380;

const HUES = [210, 18, 160, 280, 40] as const;

export function escapeSvgText(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&apos;";
    }
  });
}

export function buildShortSvgCard(opts: { number: number; label: string }): string {
  const hue = HUES[Math.abs(Math.floor(opts.number)) % HUES.length]!;
  const big = `Q${Math.max(1, Math.floor(opts.number))}`;
  const label = escapeSvgText(opts.label.replace(/\s+/g, " ").trim().slice(0, 40));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_CARD_W}" height="${SVG_CARD_H}" viewBox="0 0 ${SVG_CARD_W} ${SVG_CARD_H}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="hsl(${hue} 60% 30%)"/><stop offset="100%" stop-color="hsl(${(hue + 45) % 360} 55% 14%)"/>
  </linearGradient></defs>
  <rect width="${SVG_CARD_W}" height="${SVG_CARD_H}" fill="url(#g)"/>
  <text x="${SVG_CARD_W / 2}" y="200" text-anchor="middle" dominant-baseline="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="120" font-weight="700">${escapeSvgText(big)}</text>
  <text x="${SVG_CARD_W / 2}" y="310" text-anchor="middle" fill="#ffd400" font-family="Arial,sans-serif" font-size="30" font-weight="700">${label}</text>
</svg>`;
}

export function svgCardDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
