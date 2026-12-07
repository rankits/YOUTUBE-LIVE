import { describe, expect, it } from "vitest";
import {
  CHARACTER_LOOKS,
  armInner,
  blinkAt,
  bodyInner,
  characterPreviewSvg,
  envelopePeak,
  eyesInner,
  findLook,
  headInner,
  mouthInner,
  mouthLevelAt,
  shouldWave,
  wrapCharacterSvg,
  type MouthLevel,
} from "./character-svg";

const look = CHARACTER_LOOKS[0]!;

function sine(seconds: number, sr: number, amp: number) {
  const s = new Float32Array(Math.floor(seconds * sr));
  for (let i = 0; i < s.length; i++) s[i] = Math.sin(i / 10) * amp;
  return s;
}

describe("character-svg", () => {
  it("wraps parts in a sized SVG using the look colours", () => {
    const svg = wrapCharacterSvg(bodyInner(look) + headInner(look) + armInner(look));
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('width="800"');
    expect(svg).toContain('viewBox="0 0 400 500"');
    expect(svg).toContain(look.shirt);
    expect(svg).toContain(look.skin);
    expect(svg).toContain(look.hair);
  });

  it("long hair adds extra shapes compared with short hair", () => {
    const short = headInner({ ...look, hairStyle: "short" });
    const long = headInner({ ...look, hairStyle: "long" });
    expect(long.length).toBeGreaterThan(short.length);
  });

  it("long hair also hangs behind the body", () => {
    expect(bodyInner({ ...look, hairStyle: "long" }).length).toBeGreaterThan(bodyInner({ ...look, hairStyle: "short" }).length);
  });

  it("has distinct eye and mouth states", () => {
    expect(eyesInner(true)).not.toBe(eyesInner(false));
    const levels: MouthLevel[] = [0, 1, 2, 3];
    expect(new Set(levels.map(mouthInner)).size).toBe(4);
  });

  it("builds a preview and finds looks by id", () => {
    expect(characterPreviewSvg(look)).toContain("<svg");
    expect(findLook("priya")?.hairStyle).toBe("long");
    expect(findLook("nope")).toBeNull();
    expect(new Set(CHARACTER_LOOKS.map((l) => l.id)).size).toBe(CHARACTER_LOOKS.length);
  });

  it("blinks briefly and periodically", () => {
    expect(blinkAt(0)).toBe(false);
    expect(blinkAt(3.3)).toBe(true);
    expect(blinkAt(3.4 + 1)).toBe(false);
  });

  it("waves at the start and at the end only", () => {
    expect(shouldWave(0.5, 10)).toBe(true);
    expect(shouldWave(5, 10)).toBe(false);
    expect(shouldWave(9, 10)).toBe(true);
    expect(shouldWave(-1, 10)).toBe(false);
  });

  it("opens the mouth with loud audio and closes it in silence", () => {
    const sr = 8000;
    const loud = sine(1, sr, 0.8);
    const peak = envelopePeak(loud, sr);
    expect(peak).toBeGreaterThan(0.4);
    expect(mouthLevelAt(loud, sr, 0.5, peak)).toBe(3);
    const silent = new Float32Array(sr);
    expect(mouthLevelAt(silent, sr, 0.5, peak)).toBe(0);
    expect(mouthLevelAt(loud, sr, 5, peak)).toBe(0);
    expect(mouthLevelAt(loud, sr, 0.5, 0)).toBe(0);
  });
});
