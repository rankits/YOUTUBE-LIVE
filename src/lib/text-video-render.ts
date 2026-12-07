// Browser-only: draws a script as scenes (SVG background + big captions + an animated SVG character)
// and records it with the voice. No AI video model: just the canvas + MediaRecorder pipeline the Shorts already use.
import { buildSceneBackgroundSvg, svgCardDataUrl } from "./short-svg-card";
import { sceneIndexAt, sceneStarts, splitScriptIntoScenes } from "./text-video-rules";
import {
  ARM_PIVOT,
  CHARACTER_VIEW,
  HEAD_PIVOT,
  armInner,
  blinkAt,
  bobAt,
  bodyInner,
  envelopePeak,
  eyesInner,
  findLook,
  headInner,
  mouthInner,
  mouthLevelAt,
  shouldWave,
  tiltAt,
  waveAngle,
  wrapCharacterSvg,
  type CharacterLook,
  type MouthLevel,
} from "./character-svg";
import { createShortRecorder, shortRenderProfile, unlockAudioContext, withScreenWakeLock, type ShortRenderProfile } from "./media-record";

export type VideoAspect = "9:16" | "16:9";

const HUES = [210, 18, 160, 280, 40, 330];
const FONT = "Sora, Manrope, 'Noto Sans Devanagari', sans-serif";
const LEAD_IN = 0.2;
const TAIL = 0.8;

function logicalSize(aspect: VideoAspect) {
  return aspect === "16:9" ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 };
}

function videoProfile(aspect: VideoAspect): ShortRenderProfile {
  const base = shortRenderProfile();
  return aspect === "16:9" ? { ...base, width: 1280, height: 720 } : base;
}

function loadSvgImage(svg: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = svgCardDataUrl(svg);
  });
}

type CharacterParts = {
  body: HTMLImageElement;
  arm: HTMLImageElement;
  head: HTMLImageElement;
  eyesOpen: HTMLImageElement;
  eyesClosed: HTMLImageElement;
  mouths: HTMLImageElement[];
};

async function loadCharacter(look: CharacterLook): Promise<CharacterParts | null> {
  const levels: MouthLevel[] = [0, 1, 2, 3];
  const imgs = await Promise.all([
    loadSvgImage(wrapCharacterSvg(bodyInner(look))),
    loadSvgImage(wrapCharacterSvg(armInner(look))),
    loadSvgImage(wrapCharacterSvg(headInner(look))),
    loadSvgImage(wrapCharacterSvg(eyesInner(true))),
    loadSvgImage(wrapCharacterSvg(eyesInner(false))),
    ...levels.map((l) => loadSvgImage(wrapCharacterSvg(mouthInner(l)))),
  ]);
  if (imgs.some((i) => !i)) return null;
  const [body, arm, head, eyesOpen, eyesClosed, ...mouths] = imgs as HTMLImageElement[];
  return { body: body!, arm: arm!, head: head!, eyesOpen: eyesOpen!, eyesClosed: eyesClosed!, mouths };
}

type Box = { x: number; y: number; h: number };

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  p: CharacterParts,
  o: { box: Box; t: number; duration: number; mouth: MouthLevel; seed: number },
) {
  const { w: VW, h: VH } = CHARACTER_VIEW;
  const bob = bobAt(o.t) * 5;
  ctx.save();
  ctx.translate(o.box.x, o.box.y);
  const s = o.box.h / VH;
  ctx.scale(s, s);

  // Soft ground shadow so the character sits on the scene.
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath();
  ctx.ellipse(VW / 2, VH - 4, 150, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob * 0.5);
  ctx.drawImage(p.body, 0, 0, VW, VH);

  if (shouldWave(o.t, o.duration)) {
    ctx.save();
    ctx.translate(ARM_PIVOT.x, ARM_PIVOT.y);
    ctx.rotate(waveAngle(o.t));
    ctx.translate(-ARM_PIVOT.x, -ARM_PIVOT.y);
    ctx.drawImage(p.arm, 0, 0, VW, VH);
    ctx.restore();
  }

  ctx.translate(0, bob * 0.5);
  ctx.translate(HEAD_PIVOT.x, HEAD_PIVOT.y);
  ctx.rotate(tiltAt(o.t));
  ctx.translate(-HEAD_PIVOT.x, -HEAD_PIVOT.y);
  ctx.drawImage(p.head, 0, 0, VW, VH);
  ctx.drawImage(blinkAt(o.t, o.seed) ? p.eyesClosed : p.eyesOpen, 0, 0, VW, VH);
  ctx.drawImage(p.mouths[o.mouth] ?? p.mouths[0]!, 0, 0, VW, VH);
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

type CaptionBox = { cx: number; cy: number; maxW: number; maxH: number };

/** Where the caption and the character go, per format. Without a character the caption is centred. */
function layout(aspect: VideoAspect, hasCharacter: boolean): { caption: CaptionBox; character: Box } {
  const { w: W, h: H } = logicalSize(aspect);
  if (aspect === "16:9") {
    const ch = H * 0.82;
    const cw = ch * (CHARACTER_VIEW.w / CHARACTER_VIEW.h);
    return {
      caption: hasCharacter ? { cx: W * 0.31, cy: H / 2, maxW: W * 0.52, maxH: H * 0.6 } : { cx: W / 2, cy: H / 2, maxW: W * 0.82, maxH: H * 0.6 },
      character: { x: W - cw - W * 0.05, y: H - ch - H * 0.05, h: ch },
    };
  }
  const ch = H * 0.34;
  const cw = ch * (CHARACTER_VIEW.w / CHARACTER_VIEW.h);
  return {
    caption: hasCharacter ? { cx: W / 2, cy: H * 0.34, maxW: W * 0.82, maxH: H * 0.4 } : { cx: W / 2, cy: H / 2, maxW: W * 0.82, maxH: H * 0.6 },
    character: { x: (W - cw) / 2, y: H - ch - H * 0.09, h: ch },
  };
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  o: {
    W: number;
    H: number;
    bg: HTMLImageElement | null;
    text: string;
    index: number;
    count: number;
    tIn: number;
    progress: number;
    brand: string;
    hue: number;
    caption: CaptionBox;
  },
) {
  const { W, H } = o;
  if (o.bg) ctx.drawImage(o.bg, 0, 0, W, H);
  else {
    ctx.fillStyle = `hsl(${o.hue} 55% 16%)`;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Caption: shrink until it fits its box.
  let size = W > H ? 84 : 88;
  let lines: string[] = [];
  for (; size >= 36; size -= 4) {
    ctx.font = `800 ${size}px ${FONT}`;
    lines = wrap(ctx, o.text, o.caption.maxW);
    if (lines.length * size * 1.3 <= o.caption.maxH) break;
  }
  const lh = size * 1.3;
  const a = Math.min(1, Math.max(0, o.tIn / 0.35));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  const y0 = o.caption.cy - ((lines.length - 1) * lh) / 2 + (1 - a) * 30;
  lines.forEach((ln, i) => ctx.fillText(ln, o.caption.cx, y0 + i * lh));
  ctx.restore();

  // Scene counter + brand + progress bar.
  ctx.font = `700 ${W > H ? 34 : 38}px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText(`${o.index + 1} / ${o.count}`, W / 2, H * 0.06);
  if (o.brand) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(o.brand.slice(0, 40), W / 2, H - H * 0.035);
  }
  ctx.fillStyle = "#ffd400";
  ctx.fillRect(0, H - 12, W * Math.min(1, Math.max(0, o.progress)), 12);
}

export async function renderTextVideo(o: {
  script: string;
  audioUrl: string;
  aspect: VideoAspect;
  brand: string;
  /** Character look id (see CHARACTER_LOOKS), or null for captions only. */
  character?: string | null;
  onProgress?: (f: number) => void;
}): Promise<Blob> {
  const scenes = splitScriptIntoScenes(o.script);
  if (!scenes.length) throw new Error("Script is empty.");

  return withScreenWakeLock(async () => {
    const profile = videoProfile(o.aspect);
    const { w: W, h: H } = logicalSize(o.aspect);

    const ab = await (await fetch(o.audioUrl)).arrayBuffer();
    const actx = new AudioContext();
    await unlockAudioContext(actx);
    const buf = await actx.decodeAudioData(ab);
    await unlockAudioContext(actx);

    const starts = sceneStarts(scenes, buf.duration);
    const total = LEAD_IN + buf.duration + TAIL;
    const samples = buf.getChannelData(0);
    const peak = envelopePeak(samples, buf.sampleRate);

    const look = findLook(o.character);
    const [bgs, parts] = await Promise.all([
      Promise.all(HUES.map((hue) => loadSvgImage(buildSceneBackgroundSvg({ width: W, height: H, hue })))),
      look ? loadCharacter(look) : Promise.resolve(null),
    ]);
    const places = layout(o.aspect, !!parts);

    const canvas = document.createElement("canvas");
    canvas.width = profile.width;
    canvas.height = profile.height;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    document.body.appendChild(canvas);
    try {
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(profile.width / W, 0, 0, profile.height / H, 0, 0);
      const { loadShortFonts } = await import("./shorts-render");
      await loadShortFonts();
      const dest = actx.createMediaStreamDestination();
      const rec = createShortRecorder(canvas, dest, profile);

      const draw = (t: number) => {
        const vt = Math.max(0, t - LEAD_IN);
        const i = sceneIndexAt(starts, vt);
        const hue = HUES[i % HUES.length]!;
        drawFrame(ctx, {
          W,
          H,
          bg: bgs[i % HUES.length] ?? null,
          text: scenes[i]!,
          index: i,
          count: scenes.length,
          tIn: vt - starts[i]!,
          progress: vt / Math.max(0.1, buf.duration),
          brand: o.brand,
          hue,
          caption: places.caption,
        });
        if (parts) {
          const speaking = vt <= buf.duration;
          drawCharacter(ctx, parts, {
            box: places.character,
            t: vt,
            duration: buf.duration,
            mouth: speaking ? mouthLevelAt(samples, buf.sampleRate, vt, peak) : 0,
            seed: 1,
          });
        }
      };
      draw(0);
      rec.start();
      const t0 = actx.currentTime + 0.1;
      const src = actx.createBufferSource();
      src.buffer = buf;
      src.connect(dest);
      src.start(t0 + LEAD_IN);

      const wall0 = performance.now();
      const frameMs = 1000 / profile.fps;
      await new Promise<void>((resolve) => {
        const iv = setInterval(() => {
          // Wall clock fallback keeps the render finishing even if the audio clock stalls.
          const wall = (performance.now() - wall0) / 1000 - 0.1;
          const t = Math.max(0, actx.state === "running" ? actx.currentTime - t0 : wall, wall - 2);
          draw(t);
          o.onProgress?.(Math.min(1, t / total));
          if (t >= total) {
            clearInterval(iv);
            resolve();
          }
        }, frameMs);
      });
      const blob = await rec.stop();
      await actx.close();
      return blob;
    } finally {
      canvas.remove();
    }
  });
}
