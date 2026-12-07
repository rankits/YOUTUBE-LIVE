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

/** Full-frame SVG background for text videos (any size). Pure string, no network. */
export function buildSceneBackgroundSvg(opts: { width: number; height: number; hue: number }): string {
  const w = Math.max(16, Math.round(opts.width));
  const h = Math.max(16, Math.round(opts.height));
  const hue = ((Math.floor(opts.hue) % 360) + 360) % 360;
  const r = Math.round(Math.min(w, h) * 0.45);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="hsl(${hue} 60% 26%)"/><stop offset="100%" stop-color="hsl(${(hue + 50) % 360} 55% 10%)"/>
  </linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <circle cx="${Math.round(w * 0.85)}" cy="${Math.round(h * 0.15)}" r="${r}" fill="hsl(${(hue + 25) % 360} 70% 55%)" fill-opacity="0.12"/>
  <circle cx="${Math.round(w * 0.1)}" cy="${Math.round(h * 0.9)}" r="${Math.round(r * 0.7)}" fill="hsl(${(hue + 300) % 360} 70% 55%)" fill-opacity="0.1"/>
</svg>`;
}

export function svgCardDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
