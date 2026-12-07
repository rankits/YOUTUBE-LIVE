import { describe, expect, it } from "vitest";
import { sceneIndexAt, sceneStarts, splitScriptIntoScenes } from "./text-video-rules";

describe("text-video-rules", () => {
  it("makes each line at least one scene and merges short sentences", () => {
    const s = splitScriptIntoScenes("Hello there. How are you?\n\nSecond line here.");
    expect(s).toEqual(["Hello there. How are you?", "Second line here."]);
  });

  it("splits long text into several scenes", () => {
    const long = Array.from({ length: 12 }, (_, i) => `This is sentence number ${i + 1} of the script.`).join(" ");
    const s = splitScriptIntoScenes(long, 100);
    expect(s.length).toBeGreaterThan(3);
    expect(s.every((x) => x.length <= 150)).toBe(true);
  });

  it("splits Hindi sentences on the danda", () => {
    const s = splitScriptIntoScenes("यह पहला वाक्य है। यह दूसरा वाक्य है।", 20);
    expect(s).toHaveLength(2);
  });

  it("times scenes across the voice length, weighted by text", () => {
    const starts = sceneStarts(["aaaaaaaaaa", "bbbbbbbbbbbbbbbbbbbb"], 30);
    expect(starts[0]).toBe(0);
    expect(starts[1]).toBeCloseTo(10, 5);
  });

  it("finds the scene at a time and clamps", () => {
    const starts = [0, 5, 12];
    expect(sceneIndexAt(starts, 0)).toBe(0);
    expect(sceneIndexAt(starts, 5)).toBe(1);
    expect(sceneIndexAt(starts, 99)).toBe(2);
    expect(sceneIndexAt([], 3)).toBe(0);
  });
});
