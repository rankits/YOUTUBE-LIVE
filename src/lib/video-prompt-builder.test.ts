import { describe, expect, it } from "vitest";
import { buildVideoPrompt, VIDEO_STYLES } from "./video-prompt-builder";

describe("video-prompt-builder", () => {
  it("includes topic, duration and style cues", () => {
    const p = buildVideoPrompt({ topic: "  new   AI notes app ", style: "saas", seconds: 10 });
    expect(p).toContain("10-second");
    expect(p).toContain("new AI notes app");
    expect(p).toContain("Shot 1 (0-2s)");
    expect(p).toContain("Shot 3 (8-10s)");
    expect(p).toContain("dolly");
  });

  it("clamps duration to Omni's 3-15 second range", () => {
    expect(buildVideoPrompt({ topic: "x", style: "viral", seconds: 60 })).toContain("15-second");
    expect(buildVideoPrompt({ topic: "x", style: "viral", seconds: 1 })).toContain("3-second");
  });

  it("falls back to a default topic when empty", () => {
    expect(buildVideoPrompt({ topic: "   ", style: "viral", seconds: 5 })).toContain("a product or idea");
  });

  it("has unique style ids", () => {
    const ids = VIDEO_STYLES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
