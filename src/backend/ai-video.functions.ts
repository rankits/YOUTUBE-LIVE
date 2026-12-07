import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { LOVABLE_VOICES } from "@/lib/constants";
import { MAX_SCRIPT_CHARS } from "@/lib/text-video-rules";

const VOICE_IDS: string[] = LOVABLE_VOICES.map((v) => v.id);

const input = z.object({
  text: z.string().trim().min(10).max(MAX_SCRIPT_CHARS),
  language: z.enum(["hindi", "hinglish", "english"]),
  voice: z.string().refine((v) => VOICE_IDS.includes(v), "Unknown voice"),
});

/**
 * Speaks a video script with Gemini voice only (no video model).
 * The browser draws the video itself and records it with this audio.
 */
export const speakVideoScript = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) => input.parse(raw))
  .handler(async ({ data, context }) => {
    const { speakGoogle, wavDurationMs, friendlyAiError } = await import("./ai.server");
    const { loadUserKeys } = await import("./keys.server");
    const keys = await loadUserKeys(context.userId);

    const style =
      data.language === "hindi"
        ? "Read this clearly in Hindi like a professional video narrator:"
        : data.language === "hinglish"
          ? "Read this clearly in Hinglish (Hindi and English mix) like a professional video narrator:"
          : "Read this clearly like a professional video narrator:";

    let audio: Awaited<ReturnType<typeof speakGoogle>>;
    try {
      audio = await speakGoogle(`${style}\n${data.text}`, data.voice, keys.own.gemini);
    } catch (e) {
      throw new Error(`Gemini voice failed: ${friendlyAiError(e)}`);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `${context.userId}/ai-video/${crypto.randomUUID()}.wav`;
    const up = await supabaseAdmin.storage.from("interview-audio").upload(path, audio.bytes, { contentType: audio.contentType, upsert: true });
    if (up.error) throw new Error("Could not save the voice clip.");
    const signed = await supabaseAdmin.storage.from("interview-audio").createSignedUrl(path, 1800);
    if (!signed.data?.signedUrl) throw new Error("Voice clip link missing.");
    return { url: signed.data.signedUrl, durationMs: wavDurationMs(audio.bytes) ?? 0 };
  });
