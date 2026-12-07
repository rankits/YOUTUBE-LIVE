import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MODEL = "gemini-omni-1.2-flash";
const API = "https://generativelanguage.googleapis.com/v1beta";

const startInput = z.object({
  prompt: z.string().trim().min(10).max(1500),
  aspect: z.enum(["9:16", "16:9"]),
  seconds: z.number().int().min(3).max(15),
  resolution: z.enum(["720p", "1080p"]),
});

const checkInput = z.object({
  id: z.string().regex(/^[A-Za-z0-9_.\-]{4,200}$/),
});

/** Gemini keys from env, in order. Free quota rotates on 429 (same idea as voice keys). */
function geminiKeys(): string[] {
  return [process.env["GEMINI_API_KEY"], process.env["GEMINI_API_KEY_2"], process.env["GEMINI_API_KEY_3"]]
    .map((k) => k?.trim())
    .filter((k, i, a): k is string => !!k && a.indexOf(k) === i);
}

async function omniFetch(path: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<Response> {
  const keys = geminiKeys();
  if (!keys.length) throw new Error("GEMINI_API_KEY is not set in the server environment.");
  let last: Response | null = null;
  for (const key of keys) {
    const res = await fetch(`${API}${path}`, {
      method: init.method,
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(25_000),
    });
    if (res.status !== 429) return res;
    last = res;
  }
  return last!;
}

async function omniError(res: Response): Promise<string> {
  const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  return j.error?.message ?? `Gemini returned ${res.status}`;
}

/** Starts one Omni video job in the background and returns its id. The browser polls `checkAiVideo`. */
export const startAiVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => startInput.parse(input))
  .handler(async ({ data }) => {
    const res = await omniFetch("/interactions", {
      method: "POST",
      body: {
        model: MODEL,
        input: data.prompt,
        background: true,
        store: true,
        response_format: {
          type: "video",
          aspect_ratio: data.aspect,
          duration: `${data.seconds}s`,
          resolution: data.resolution,
        },
      },
    });
    if (!res.ok) throw new Error(`Video start failed: ${await omniError(res)}`);
    const j = (await res.json()) as { id?: string; status?: string };
    if (!j.id) throw new Error("Video start failed: no job id returned.");
    return { id: j.id, status: j.status ?? "queued" };
  });

type OmniStep = { type?: string; content?: { type?: string; mime_type?: string; data?: string; uri?: string }[] };

/** Polls one job. When it finishes, saves the MP4 to storage and returns a 1-hour signed URL. */
export const checkAiVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => checkInput.parse(input))
  .handler(async ({ data, context }) => {
    const res = await omniFetch(`/interactions/${encodeURIComponent(data.id)}`, { method: "GET" });
    if (!res.ok) throw new Error(`Video check failed: ${await omniError(res)}`);
    const j = (await res.json()) as { status?: string; steps?: OmniStep[] };
    const status = (j.status ?? "").toLowerCase();

    if (status === "failed" || status === "cancelled") throw new Error("Video generation failed. The prompt may have been blocked by safety filters, try rewording it.");
    if (status !== "completed") return { status: "running" as const };

    const part = (j.steps ?? []).flatMap((s) => s.content ?? []).find((c) => c.type === "video");
    if (!part) throw new Error("Video finished but no video was returned.");

    let bytes: Uint8Array;
    if (part.data) {
      bytes = Uint8Array.from(Buffer.from(part.data, "base64"));
    } else if (part.uri) {
      const key = geminiKeys()[0];
      const dl = await fetch(part.uri, { headers: { "x-goog-api-key": key ?? "" }, signal: AbortSignal.timeout(60_000) });
      if (!dl.ok) throw new Error(`Could not download the video [${dl.status}].`);
      bytes = new Uint8Array(await dl.arrayBuffer());
    } else {
      throw new Error("Video finished but the file is missing.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `${context.userId}/ai-video/${data.id}.mp4`;
    const up = await supabaseAdmin.storage.from("recordings").upload(path, bytes, { contentType: "video/mp4", upsert: true });
    if (up.error) throw new Error(`Could not save the video: ${up.error.message}`);
    const signed = await supabaseAdmin.storage.from("recordings").createSignedUrl(path, 3600);
    if (signed.error || !signed.data?.signedUrl) throw new Error("Could not create a preview link for the video.");
    return { status: "completed" as const, url: signed.data.signedUrl, path, bytes: bytes.byteLength };
  });
