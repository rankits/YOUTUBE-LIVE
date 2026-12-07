import { describe, expect, it } from "vitest";
import { buildScriptDraft, VIDEO_LANGUAGES, VIDEO_STYLES } from "./video-prompt-builder";

describe("video-prompt-builder", () => {
  it("puts the topic into the hook and adds a closing line", () => {
    const d = buildScriptDraft({ topic: "  AI   tutors ", style: "explainer", language: "english" });
    const [hook, , cta] = d.split("\n");
    expect(hook).toBe("Let's understand AI tutors in simple words.");
    expect(cta).toBe("Like and subscribe if this helped.");
  });

  it("supports every style in every language", () => {
    for (const s of VIDEO_STYLES) {
      for (const l of VIDEO_LANGUAGES) {
        const d = buildScriptDraft({ topic: "SSC CGL", style: s.id, language: l.id });
        expect(d).toContain("SSC CGL");
        expect(d).not.toContain("{topic}");
      }
    }
  });

  it("falls back to a default topic and style", () => {
    const d = buildScriptDraft({ topic: "   ", style: "nope", language: "english" });
    expect(d).toContain("this topic");
  });

  it("has unique style ids", () => {
    const ids = VIDEO_STYLES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
