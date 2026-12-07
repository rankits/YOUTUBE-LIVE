/**
 * Script draft builder for AI Video. Offline templates only (no AI model):
 * gives a style-matched opening hook and closing line around the topic.
 * The user adds the body lines in between; every line becomes one scene.
 */

export type VideoLanguage = "english" | "hinglish" | "hindi";

export const VIDEO_LANGUAGES: { id: VideoLanguage; label: string }[] = [
  { id: "english", label: "English" },
  { id: "hinglish", label: "Hinglish" },
  { id: "hindi", label: "Hindi" },
];

type Pair = { hook: string; cta: string };

export const VIDEO_STYLES: { id: string; label: string; lines: Record<VideoLanguage, Pair> }[] = [
  {
    id: "viral",
    label: "Viral hook",
    lines: {
      english: { hook: "Stop scrolling. This changes how you see {topic}.", cta: "Follow for more like this." },
      hinglish: { hook: "Ruko! {topic} ke baare mein ye baat sabko pata honi chahiye.", cta: "Aisi aur videos ke liye follow karo." },
      hindi: { hook: "रुकिए! {topic} के बारे में यह बात सबको पता होनी चाहिए।", cta: "ऐसे और वीडियो के लिए फॉलो करें।" },
    },
  },
  {
    id: "explainer",
    label: "Explainer",
    lines: {
      english: { hook: "Let's understand {topic} in simple words.", cta: "Like and subscribe if this helped." },
      hinglish: { hook: "Chaliye {topic} ko aasaan bhasha mein samajhte hain.", cta: "Pasand aaye to like aur subscribe karein." },
      hindi: { hook: "आइए {topic} को आसान भाषा में समझते हैं।", cta: "पसंद आए तो लाइक और सब्सक्राइब करें।" },
    },
  },
  {
    id: "news",
    label: "News update",
    lines: {
      english: { hook: "Here is the latest update on {topic}.", cta: "Follow for daily updates." },
      hinglish: { hook: "{topic} par ye hai taaza update.", cta: "Roz ki updates ke liye follow karein." },
      hindi: { hook: "{topic} पर यह है ताज़ा अपडेट।", cta: "रोज़ की अपडेट के लिए फॉलो करें।" },
    },
  },
  {
    id: "motivation",
    label: "Motivation",
    lines: {
      english: { hook: "If you ever feel stuck, remember this about {topic}.", cta: "Share this with someone who needs it." },
      hinglish: { hook: "Agar kabhi atak jao, to {topic} ke baare mein ye yaad rakhna.", cta: "Kisi zaroorat-mand ke saath share karo." },
      hindi: { hook: "अगर कभी अटक जाएं, तो {topic} के बारे में यह याद रखें।", cta: "जिसे ज़रूरत हो उसके साथ शेयर करें।" },
    },
  },
  {
    id: "product",
    label: "Product intro",
    lines: {
      english: { hook: "Meet {topic}. Built to save you time.", cta: "Link in the description." },
      hinglish: { hook: "Milo {topic} se. Aapka time bachane ke liye bana hai.", cta: "Link description mein hai." },
      hindi: { hook: "मिलिए {topic} से। आपका समय बचाने के लिए बना है।", cta: "लिंक डिस्क्रिप्शन में है।" },
    },
  },
];

export type VideoStyleId = string;

/** Opening hook + closing line around the topic. The user writes the lines in between. */
export function buildScriptDraft(opts: { topic: string; style: VideoStyleId; language: VideoLanguage }): string {
  const style = VIDEO_STYLES.find((s) => s.id === opts.style) ?? VIDEO_STYLES[0]!;
  const topic = opts.topic.replace(/\s+/g, " ").trim().slice(0, 120) || "this topic";
  const pair = style.lines[opts.language] ?? style.lines.english;
  return `${pair.hook.replace("{topic}", topic)}\n\n${pair.cta}`;
}
