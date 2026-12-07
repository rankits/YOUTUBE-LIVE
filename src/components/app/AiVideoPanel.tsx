import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Download, Loader2, Sparkles, Upload, Video, Wand2 } from "lucide-react";
import { speakVideoScript } from "@/backend/ai-video.functions";
import { buildScriptDraft, VIDEO_LANGUAGES, VIDEO_STYLES, type VideoLanguage } from "@/lib/video-prompt-builder";
import { MAX_SCRIPT_CHARS, splitScriptIntoScenes } from "@/lib/text-video-rules";
import { LOVABLE_VOICES } from "@/lib/constants";
import { CHARACTER_LOOKS, characterPreviewSvg, findLook } from "@/lib/character-svg";
import { svgCardDataUrl } from "@/lib/short-svg-card";
import { freshToken } from "@/lib/fresh-token";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Aspect = "9:16" | "16:9";
type Phase = "idle" | "voice" | "render" | "done" | "error";

export function AiVideoPanel({ connected }: { connected: boolean }) {
  const [topic, setTopic] = useState("");
  const [style, setStyle] = useState(VIDEO_STYLES[0]!.id);
  const [language, setLanguage] = useState<VideoLanguage>("hinglish");
  const [script, setScript] = useState("");
  const [voice, setVoice] = useState("Kore");
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const [character, setCharacter] = useState<string>(CHARACTER_LOOKS[0]!.id);
  const [brand, setBrand] = useState("");
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [sub, setSub] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [ytUrl, setYtUrl] = useState<string | null>(null);
  const speakFn = useServerFn(speakVideoScript);
  const urlRef = useRef<string | null>(null);

  const scenes = splitScriptIntoScenes(script);
  const busy = phase === "voice" || phase === "render";

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);
  useEffect(() => { const b = localStorage.getItem("shorts-brand"); if (b) setBrand(b); }, []);

  function makeDraft() {
    if (!topic.trim()) { toast.error("Pehle topic likho."); return; }
    setScript(buildScriptDraft({ topic, style, language }));
    toast.success("Draft ban gaya. Beech mein apni baatein add karo (har line = ek scene).");
  }

  async function generate() {
    if (busy) return;
    if (!scenes.length || script.trim().length < 10) { toast.error("Script bahut chhota hai."); return; }
    try {
      const { assertCanRecordShort } = await import("@/lib/media-record");
      assertCanRecordShort();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Is device par video record nahi ho sakta.");
      return;
    }
    setErr(null); setBlob(null); setYtUrl(null); setSub(0);
    if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null; }
    setVideoUrl(null);
    try {
      setPhase("voice");
      const voiceRes = await speakFn({ data: { text: script.trim(), language, voice } });
      setPhase("render");
      const { renderTextVideo } = await import("@/lib/text-video-render");
      const out = await renderTextVideo({ script, audioUrl: voiceRes.url, aspect, brand: brand.trim(), character: findLook(character) ? character : null, onProgress: setSub });
      const url = URL.createObjectURL(out);
      urlRef.current = url;
      setBlob(out);
      setVideoUrl(url);
      if (!title.trim()) setTitle(scenes[0]!.slice(0, 90));
      setPhase("done");
      toast.success("Video ready. Preview dekho.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(msg);
      setPhase("error");
      toast.error(msg);
    }
  }

  async function uploadToYoutube() {
    if (!blob) return;
    if (!connected) { toast.error("Pehle YouTube channel connect karo."); return; }
    setUploading(true);
    try {
      const token = await freshToken();
      const { uploadShortVideo } = await import("@/lib/youtube-upload-client");
      const qs = new URLSearchParams({
        title: title.trim() || "Video",
        description: scenes.join("\n").slice(0, 4500),
        privacy: "public",
        tags: "",
        synthetic: "1",
        ...(aspect === "16:9" ? { kind: "long" } : {}),
      });
      const j = await uploadShortVideo({ token, blob, searchParams: qs, signal: AbortSignal.timeout(300_000) });
      setYtUrl(j.url);
      toast.success("YouTube par upload ho gaya.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  }

  const ext = blob?.type.includes("mp4") ? "mp4" : "webm";

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
        <div className="flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">1. Script likho</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label>Topic</Label>
            <Input value={topic} maxLength={120} disabled={busy} placeholder="e.g. SSC CGL preparation tips" onChange={(e) => setTopic(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Style</Label>
            <Select value={style} onValueChange={setStyle} disabled={busy}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{VIDEO_STYLES.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Language</Label>
            <Select value={language} onValueChange={(v) => setLanguage(v as VideoLanguage)} disabled={busy}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{VIDEO_LANGUAGES.map((l) => <SelectItem key={l.id} value={l.id}>{l.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <Button variant="outline" disabled={busy} onClick={makeDraft}><Sparkles /> Script draft banao</Button>

        <div className="space-y-1">
          <Label>Script (har line ek scene banegi)</Label>
          <Textarea rows={10} value={script} maxLength={MAX_SCRIPT_CHARS} disabled={busy} placeholder="Yahan script likho. Pehli line hook, beech mein points, aakhri line follow/subscribe." onChange={(e) => setScript(e.target.value)} />
          <p className="text-xs text-muted-foreground">{script.length}/{MAX_SCRIPT_CHARS} · {scenes.length} scenes</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>Gemini voice</Label>
            <Select value={voice} onValueChange={setVoice} disabled={busy}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{LOVABLE_VOICES.map((v) => <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Format</Label>
            <Select value={aspect} onValueChange={(v) => setAspect(v as Aspect)} disabled={busy}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="9:16">9:16 — YouTube Shorts</SelectItem>
                <SelectItem value="16:9">16:9 — Normal YouTube video</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Character (SVG, bolta hai aur hilta hai)</Label>
            <div className="flex items-center gap-3">
              {findLook(character) ? (
                <img alt="" className="h-20 w-16 shrink-0 rounded-lg bg-muted object-contain" src={svgCardDataUrl(characterPreviewSvg(findLook(character)!))} />
              ) : (
                <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">None</div>
              )}
              <Select value={character} onValueChange={setCharacter} disabled={busy}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CHARACTER_LOOKS.map((l) => <SelectItem key={l.id} value={l.id}>{l.label}</SelectItem>)}
                  <SelectItem value="none">No character (sirf captions)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Channel name (video par, optional)</Label>
            <Input value={brand} maxLength={40} disabled={busy} onChange={(e) => setBrand(e.target.value)} />
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Video app ke andar hi banta hai (SVG background + captions + SVG character, voice ke saath muh hilta hai). Gemini sirf voice deta hai. Video real time mein record hota hai, to jitni voice utna time lagega. Tab khula rakho.
        </p>
        <Button variant="hero" size="lg" className="w-full" disabled={busy || scenes.length === 0} onClick={generate}>
          {busy ? <Loader2 className="animate-spin" /> : <Video />} {phase === "voice" ? "Voice ban rahi hai…" : phase === "render" ? "Video record ho raha hai…" : "Video banao"}
        </Button>
        {busy && (
          <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-xs">
            <Progress value={phase === "voice" ? 8 : 10 + sub * 90} />
            <p>{phase === "voice" ? "[1/2] Gemini voice" : `[2/2] Video record · ${Math.round(sub * 100)}%`}</p>
          </div>
        )}
        {err && <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{err}</p>}
      </div>

      <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">2. Preview & YouTube</h2>
        </div>
        {videoUrl ? (
          <>
            <div className={aspect === "9:16" ? "mx-auto aspect-[9/16] max-h-[520px] overflow-hidden rounded-xl bg-black" : "aspect-video w-full overflow-hidden rounded-xl bg-black"}>
              <video src={videoUrl} controls playsInline className="h-full w-full object-contain" />
            </div>
            <Button variant="outline" asChild><a href={videoUrl} download={`ai-video.${ext}`}><Download /> Download</a></Button>
            <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div className="space-y-1">
                <Label>YouTube title</Label>
                <Input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <Button variant="hero" disabled={uploading || !connected} onClick={uploadToYoutube} className="w-full">
                {uploading ? <Loader2 className="animate-spin" /> : <Upload />} {uploading ? "Upload ho raha hai…" : "YouTube par upload karo"}
              </Button>
              {!connected && <p className="text-xs text-muted-foreground">YouTube channel connect karo (YouTube page par).</p>}
              {ytUrl && (
                <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4" /> <a className="underline" href={ytUrl} target="_blank" rel="noreferrer">{ytUrl}</a></p>
              )}
            </div>
          </>
        ) : (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            <Video className="h-8 w-8" />
            Video yahan preview mein dikhega. Pehle script likho aur "Video banao" dabao.
          </div>
        )}
      </div>
    </div>
  );
}
