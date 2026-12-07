/**
 * Prompt builder for AI video (Gemini Omni). Free and offline: turns a topic + style
 * into a shot-by-shot prompt with camera, lighting and sound, based on the skill styles.
 */

export const VIDEO_STYLES = [
  { id: "viral", label: "Viral hook", camera: "fast push-in, whip pan on the hook", light: "high-contrast neon accents", sound: "bass hit on the first frame, rising tension" },
  { id: "saas", label: "SaaS / product launch", camera: "smooth dolly across a clean UI, slow orbit on the product", light: "soft studio key light, dark minimal background", sound: "clean synth pad, click sounds synced to UI" },
  { id: "faceless", label: "Faceless explainer", camera: "steady overhead shots of hands and objects, slow zoom", light: "warm practical light, shallow depth of field", sound: "calm narration-friendly ambience, soft music bed" },
  { id: "luxury", label: "Luxury / premium", camera: "slow macro dolly, rack focus between details", light: "golden hour side light, soft rim highlights", sound: "minimal piano, silence before each reveal" },
  { id: "beforeafter", label: "Before / after", camera: "locked-off wide shot, hard cut to the transformed state", light: "cold grey before, warm saturated after", sound: "whoosh and impact on the transition" },
  { id: "testimonial", label: "Testimonial / story", camera: "medium close-up, slow push-in on the speaker", light: "natural window light, warm skin tones", sound: "clear voice, subtle room tone" },
  { id: "course", label: "Course promo", camera: "montage of quick cuts, dolly through a classroom or desk", light: "bright, energetic key light", sound: "upbeat track, text pops on each beat" },
  { id: "avatar", label: "AI presenter", camera: "static medium shot, gentle handheld drift", light: "soft three-point studio light", sound: "clean presenter voice, light background music" },
] as const;

export type VideoStyleId = (typeof VIDEO_STYLES)[number]["id"];

export function buildVideoPrompt(opts: { topic: string; style: VideoStyleId; seconds: number }): string {
  const style = VIDEO_STYLES.find((s) => s.id === opts.style) ?? VIDEO_STYLES[0];
  const topic = opts.topic.replace(/\s+/g, " ").trim().slice(0, 300) || "a product or idea";
  const total = Math.min(15, Math.max(3, Math.round(opts.seconds)));
  const hookEnd = Math.min(2, total);
  const midEnd = Math.max(hookEnd, total - 2);
  return [
    `${total}-second ${style.label.toLowerCase()} video about: ${topic}.`,
    `Shot 1 (0-${hookEnd}s): opening hook that grabs attention immediately. Camera: ${style.camera}. Lighting: ${style.light}.`,
    `Shot 2 (${hookEnd}-${midEnd}s): the core message shown clearly with one key visual.`,
    `Shot 3 (${midEnd}-${total}s): clean closing frame with a short on-screen takeaway.`,
    `Sound: ${style.sound}.`,
    "Photorealistic, sharp focus, no text errors, no logos, no watermark.",
  ].join("\n");
}
