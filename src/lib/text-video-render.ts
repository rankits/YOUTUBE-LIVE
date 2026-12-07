// Browser-only: draws a script as scenes (SVG background + big captions) and records it with the voice.
// No AI video model: just the canvas + MediaRecorder pipeline the Shorts already use.
import { buildSceneBackgroundSvg, svgCardDataUrl } from "./short-svg-card";
import { sceneIndexAt, sceneStarts, splitScriptIntoScenes } from "./text-video-rules";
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

function drawFrame(
  ctx: CanvasRenderingContext2D,
  o: { W: number; H: number; bg: HTMLImageElement | null; text: string; index: number; count: number; tIn: number; progress: number; brand: string; hue: number },
) {
  const { W, H } = o;
  if (o.bg) ctx.drawImage(o.bg, 0, 0, W, H);
  else {
    ctx.fillStyle = `hsl(${o.hue} 55% 16%)`;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Caption: shrink until it fits in ~60% of the height.
  const maxW = W * 0.82;
  let size = W > H ? 84 : 88;
  let lines: string[] = [];
  for (; size >= 36; size -= 4) {
    ctx.font = `800 ${size}px ${FONT}`;
    lines = wrap(ctx, o.text, maxW);
    if (lines.length * size * 1.3 <= H * 0.6) break;
  }
  const lh = size * 1.3;
  const a = Math.min(1, Math.max(0, o.tIn / 0.35));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  const y0 = H / 2 - ((lines.length - 1) * lh) / 2 + (1 - a) * 30;
  lines.forEach((ln, i) => ctx.fillText(ln, W / 2, y0 + i * lh));
  ctx.restore();

  // Scene counter + brand + progress bar.
  ctx.font = `700 ${W > H ? 34 : 38}px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText(`${o.index + 1} / ${o.count}`, W / 2, H * 0.09);
  if (o.brand) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(o.brand.slice(0, 40), W / 2, H - H * 0.07);
  }
  ctx.fillStyle = "#ffd400";
  ctx.fillRect(0, H - 12, W * Math.min(1, Math.max(0, o.progress)), 12);
}

export async function renderTextVideo(o: {
  script: string;
  audioUrl: string;
  aspect: VideoAspect;
  brand: string;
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

    const bgs = await Promise.all(HUES.map((hue) => loadSvgImage(buildSceneBackgroundSvg({ width: W, height: H, hue }))));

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
        });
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
