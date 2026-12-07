import { describe, expect, it } from "vitest";
import { buildShortSvgCard, escapeSvgText, svgCardDataUrl, SVG_CARD_H, SVG_CARD_W } from "./short-svg-card";

describe("short-svg-card", () => {
  it("escapes XML special characters", () => {
    expect(escapeSvgText(`<a> & "b" 'c'`)).toBe("&lt;a&gt; &amp; &quot;b&quot; &apos;c&apos;");
  });

  it("builds a sized SVG with the question number and label", () => {
    const svg = buildShortSvgCard({ number: 7, label: "SSC <CGL> 2024" });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain(`width="${SVG_CARD_W}"`);
    expect(svg).toContain(`height="${SVG_CARD_H}"`);
    expect(svg).toContain(">Q7<");
    expect(svg).toContain("SSC &lt;CGL&gt; 2024");
    expect(svg).not.toContain("<CGL>");
  });

  it("encodes as a data URL image/svg+xml", () => {
    const url = svgCardDataUrl(buildShortSvgCard({ number: 1, label: "x" }));
    expect(url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
  });
});
