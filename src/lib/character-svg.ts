/**
 * Cartoon presenter drawn as SVG parts (body, arm, head, eyes, mouth) that the video renderer
 * moves frame by frame: bobbing, head tilt, blinking, waving, and lip-sync from the voice.
 * Pure strings and math: no network, no model.
 */

export type CharacterLook = {
  id: string;
  label: string;
  skin: string;
  hair: string;
  shirt: string;
  hairStyle: "short" | "long";
};

export const CHARACTER_LOOKS: CharacterLook[] = [
  { id: "arjun", label: "Arjun — teacher", skin: "#e8b48a", hair: "#2b1d16", shirt: "#2f6fed", hairStyle: "short" },
  { id: "priya", label: "Priya — presenter", skin: "#d99e74", hair: "#1c1410", shirt: "#e0457b", hairStyle: "long" },
  { id: "sam", label: "Sam — friendly", skin: "#f1c9a5", hair: "#7a4a21", shirt: "#18a572", hairStyle: "short" },
  { id: "zoya", label: "Zoya — anchor", skin: "#c68863", hair: "#3b2416", shirt: "#7c4dff", hairStyle: "long" },
];

export const CHARACTER_VIEW = { w: 400, h: 500 } as const;
/** Pivot points used by the renderer (in the 400x500 view). */
export const HEAD_PIVOT = { x: 200, y: 330 } as const;
export const ARM_PIVOT = { x: 318, y: 430 } as const;

export function findLook(id: string | null | undefined): CharacterLook | null {
  return CHARACTER_LOOKS.find((l) => l.id === id) ?? null;
}

/** Rasterised at `scale` x the view size so it stays sharp when drawn big. */
export function wrapCharacterSvg(inner: string, scale = 2): string {
  const w = CHARACTER_VIEW.w * scale;
  const h = CHARACTER_VIEW.h * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${CHARACTER_VIEW.w} ${CHARACTER_VIEW.h}">${inner}</svg>`;
}

const MOUTH = "#7a1f2b";

export function bodyInner(look: CharacterLook): string {
  // Long hair hangs behind the neck and shoulders (so it never reads as a beard).
  const backHair =
    look.hairStyle === "long"
      ? `<path d="M92 200 C74 330 96 392 200 392 C304 392 326 330 308 200 Z" fill="${look.hair}"/>`
      : "";
  return [
    backHair,
    `<rect x="172" y="300" width="56" height="86" rx="22" fill="${look.skin}"/>`,
    `<path d="M50 500 C50 410 110 372 200 372 C290 372 350 410 350 500 Z" fill="${look.shirt}"/>`,
    `<path d="M160 374 Q200 432 240 374 Z" fill="${look.skin}"/>`,
  ].join("");
}

/** Raised arm + hand, pointing straight up from the shoulder pivot. The renderer rotates it to wave. */
export function armInner(look: CharacterLook): string {
  return [
    `<rect x="300" y="262" width="36" height="172" rx="18" fill="${look.shirt}"/>`,
    `<circle cx="318" cy="246" r="25" fill="${look.skin}"/>`,
  ].join("");
}

export function headInner(look: CharacterLook): string {
  const sideLocks =
    look.hairStyle === "long"
      ? `<path d="M104 196 C96 252 102 304 120 336 C112 276 116 226 126 186 Z" fill="${look.hair}"/><path d="M296 196 C304 252 298 304 280 336 C288 276 284 226 274 186 Z" fill="${look.hair}"/>`
      : "";
  return [
    `<circle cx="106" cy="216" r="17" fill="${look.skin}"/><circle cx="294" cy="216" r="17" fill="${look.skin}"/>`,
    `<ellipse cx="200" cy="214" rx="94" ry="104" fill="${look.skin}"/>`,
    `<path d="M102 206 C90 50 310 50 298 206 C288 158 262 146 200 146 C138 146 112 158 102 206 Z" fill="${look.hair}"/>`,
    sideLocks,
    `<path d="M138 184 Q160 170 182 184" stroke="${look.hair}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    `<path d="M218 184 Q240 170 262 184" stroke="${look.hair}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    `<circle cx="136" cy="250" r="16" fill="#ff7a8a" fill-opacity="0.25"/><circle cx="264" cy="250" r="16" fill="#ff7a8a" fill-opacity="0.25"/>`,
    `<path d="M200 224 Q192 246 204 250" stroke="#000" stroke-opacity="0.18" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  ].join("");
}

export function eyesInner(open: boolean): string {
  if (!open) {
    return [
      `<path d="M144 218 Q160 232 176 218" stroke="#1f1a17" stroke-width="6" fill="none" stroke-linecap="round"/>`,
      `<path d="M224 218 Q240 232 256 218" stroke="#1f1a17" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    ].join("");
  }
  const eye = (cx: number) =>
    `<ellipse cx="${cx}" cy="216" rx="15" ry="17" fill="#ffffff"/><circle cx="${cx + 2}" cy="218" r="8.5" fill="#1f1a17"/><circle cx="${cx + 5}" cy="213" r="3" fill="#ffffff"/>`;
  return eye(160) + eye(240);
}

export type MouthLevel = 0 | 1 | 2 | 3;

export function mouthInner(level: MouthLevel): string {
  switch (level) {
    case 0:
      return `<path d="M172 276 Q200 296 228 276" stroke="${MOUTH}" stroke-width="7" fill="none" stroke-linecap="round"/>`;
    case 1:
      return `<ellipse cx="200" cy="282" rx="14" ry="8" fill="${MOUTH}"/>`;
    case 2:
      return `<ellipse cx="200" cy="284" rx="20" ry="14" fill="${MOUTH}"/><ellipse cx="200" cy="294" rx="11" ry="5" fill="#e0707f"/>`;
    default:
      return [
        `<path d="M170 272 Q200 266 230 272 Q228 314 200 316 Q172 314 170 272 Z" fill="${MOUTH}"/>`,
        `<rect x="182" y="272" width="36" height="8" rx="3" fill="#ffffff"/>`,
        `<ellipse cx="200" cy="304" rx="14" ry="7" fill="#e0707f"/>`,
      ].join("");
  }
}

/** One still image of the whole character (used as the picker preview). */
export function characterPreviewSvg(look: CharacterLook): string {
  return wrapCharacterSvg(bodyInner(look) + headInner(look) + eyesInner(true) + mouthInner(1), 1);
}

// ---- Animation maths (all pure) ----

/** True for ~0.14 s every ~3.4 s. */
export function blinkAt(t: number, seed = 0): boolean {
  const period = 3.4;
  const p = (((t + seed * 0.7) % period) + period) % period;
  return p > period - 0.14;
}

/** Breathing / bobbing, -1..1. */
export function bobAt(t: number): number {
  return Math.sin(t * Math.PI * 1.8);
}

/** Gentle head tilt in radians. */
export function tiltAt(t: number): number {
  return Math.sin(t * 1.3) * 0.035;
}

/** Wave the hand during the greeting and the closing line. */
export function shouldWave(t: number, duration: number): boolean {
  return t >= 0 && (t < 1.8 || (duration > 4 && t > duration - 2));
}

/** Arm rotation (radians, 0 = straight up). */
export function waveAngle(t: number): number {
  return 0.2 + Math.sin(t * 9) * 0.3;
}

/** Loudest 50 ms RMS in the clip: used to scale mouth opening. */
export function envelopePeak(samples: Float32Array, sampleRate: number): number {
  const win = Math.max(1, Math.floor(sampleRate * 0.05));
  const step = Math.max(1, Math.floor(win / 2));
  let peak = 0;
  for (let i = 0; i + win <= samples.length; i += step) {
    let sum = 0;
    for (let j = i; j < i + win; j++) sum += samples[j]! * samples[j]!;
    const rms = Math.sqrt(sum / win);
    if (rms > peak) peak = rms;
  }
  return peak;
}

/** Mouth opening (0 closed .. 3 wide) from the loudness around time t. */
export function mouthLevelAt(samples: Float32Array, sampleRate: number, t: number, peak: number): MouthLevel {
  if (peak <= 0 || t < 0) return 0;
  const start = Math.max(0, Math.floor((t - 0.03) * sampleRate));
  const end = Math.min(samples.length, Math.floor((t + 0.03) * sampleRate));
  if (end <= start) return 0;
  let sum = 0;
  for (let i = start; i < end; i++) sum += samples[i]! * samples[i]!;
  const r = Math.sqrt(sum / (end - start)) / peak;
  if (r < 0.1) return 0;
  if (r < 0.3) return 1;
  if (r < 0.55) return 2;
  return 3;
}
