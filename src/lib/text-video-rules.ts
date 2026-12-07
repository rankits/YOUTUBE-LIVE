/** Pure helpers for script-to-video: split a script into scenes and time them against the voice. */

export const MAX_SCRIPT_CHARS = 3000;

function chunkWords(text: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur = `${cur} ${w}`;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** One line of the script = at least one scene. Short sentences on a line merge up to `maxChars`. */
export function splitScriptIntoScenes(script: string, maxChars = 140): string[] {
  const out: string[] = [];
  for (const block of script.split(/\r?\n+/)) {
    const line = block.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const sentences = line.split(/(?<=[.!?।॥])\s+/).map((s) => s.trim()).filter(Boolean);
    let cur = "";
    for (const s of sentences) {
      if (!cur) cur = s;
      else if ((cur + " " + s).length <= maxChars) cur = `${cur} ${s}`;
      else {
        out.push(cur);
        cur = s;
      }
    }
    if (cur) out.push(cur);
  }
  return out.flatMap((s) => (s.length > maxChars * 1.5 ? chunkWords(s, maxChars) : [s]));
}

/** Scene start times (seconds) spread over the voice length, weighted by text length. */
export function sceneStarts(scenes: string[], totalSec: number): number[] {
  if (!scenes.length) return [];
  const weights = scenes.map((s) => Math.max(8, s.length));
  const sum = weights.reduce((a, b) => a + b, 0);
  const starts: number[] = [];
  let acc = 0;
  for (const w of weights) {
    starts.push((acc / sum) * Math.max(0, totalSec));
    acc += w;
  }
  return starts;
}

/** Index of the scene showing at time t (clamped to the last scene). */
export function sceneIndexAt(starts: number[], t: number): number {
  let idx = 0;
  for (let i = 0; i < starts.length; i++) {
    if (t >= starts[i]!) idx = i;
    else break;
  }
  return idx;
}
