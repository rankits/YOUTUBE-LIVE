import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Download, Loader2, Sparkles, Upload, Video, Wand2 } from "lucide-react";
import { checkAiVideo, startAiVideo } from "@/backend/ai-video.functions";
import { buildVideoPrompt, VIDEO_STYLES, type VideoStyleId } from "@/lib/video-prompt-builder";
import { freshToken } from "@/lib/fresh-token";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Aspect = "9:16" | "16:9";
type Phase = "idle" | "starting" | "running" | "done" | "error";

const POLL_MS = 8_000;
const MAX_WAIT_MS = 12 * 60_000;
/** Approx Google list price for gemini-omni-1.2-flash at 720p (per second of output). */
const COST_PER_SEC_720 = 0.07;

export function AiVideoPanel({ connected }: { connected: boolean }) {
  const [topic, setTopic] = useState("");
  const [style, setStyle] = useState<VideoStyleId>("viral");
  const [seconds, setSeconds] = useState("10");
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const [resolution, setResolution] = useState<"720p" | "1080p">("720p");
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [err, setErr] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoPath, setVideoPath] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [ytUrl, setYtUrl] = useState<string | null>(null);
  const startFn = useServerFn(startAiVideo);
  const checkFn = useServerFn(checkAiVideo);
  const cancelRef = useRef(false);
  const startedAt = useRef(0);

  const secNum = Math.min(15, Math.max(3, Number(seconds) || 10));
  const cost = (secNum * COST_PER_SEC_720).toFixed(2);

  useEffect(() => () => { cancelRef.current = true; }, []);

  useEffect(() => {
    if (phase !== "running") return;
    const t = window.setInterval(() => setElapsed(Math.round((Date.now() - startedAt.current) / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [phase]);

  function buildPrompt() {
    if (!topic.trim()) { toast.error("Topic likho pehle."); return; }
    setPrompt(buildVideoPrompt({ topic, style, seconds: secNum }));
  }

  async function generate() {
    if (phase === "starting" || phase === "running") return;
    const text = prompt.trim();
    if (text.length < 10) { toast.error("Prompt bahut chhota hai. Pehle prompt likho ya builder se banao."); return; }
    setErr(null); setVideoUrl(null); setVideoPath(null); setYtUrl(null); setElapsed(0);
    cancelRef.current = false;
    setPhase("starting");
    try {
      const job = await startFn({ data: { prompt: text, aspect, seconds: secNum, resolution } });
      startedAt.current = Date.now();
      setPhase("running");
      while (!cancelRef.current) {
        if (Date.now() - startedAt.current > MAX_WAIT_MS) throw new Error("Video bahut der se ban raha hai. Thodi der baad 'Check again' dabao, ya chhota duration rakho.");
        await new Promise((r) => setTimeout(r, POLL_MS));
        const res = await checkFn({ data: { id: job.id } });
        if (res.status === "completed") {
          setVideoUrl(res.url);
          setVideoPath(res.path);
          if (!title.trim()) setTitle(text.split("\n")[0]!.slice(0, 90));
          setPhase("done");
          toast.success("Video ready. Preview dekho.");
          return;
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(msg);
      setPhase("error");
      toast.error(msg);
    }
  }

  async function uploadToYoutube() {
    if (!videoUrl) return;
    if (!connected) { toast.error("Pehle YouTube channel connect karo."); return; }
    setUploading(true);
    try {
      const blob = await (await fetch(videoUrl)).blob();
      const token = await freshToken();
      const { uploadShortVideo } = await import("@/lib/youtube-upload-client");
      const isLong = aspect === "16:9";
      const qs = new URLSearchParams({
        title: title.trim() || "AI video",
        description: prompt.trim().slice(0, 4500),
        privacy: "public",
        tags: "",
        synthetic: "1",
        ...(isLong ? { kind: "long" } : {}),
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

  const busy = phase === "starting" || phase === "running";

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
        <div className="flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">1. Prompt banao</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label>Topic / idea</Label>
            <Input value={topic} maxLength={300} disabled={busy} placeholder="e.g. A student solving math with an AI tutor on a tablet" onChange={(e) => setTopic(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Style</Label>
            <Select value={style} onValueChange={(v) => setStyle(v as VideoStyleId)} disabled={busy}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{VIDEO_STYLES.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Length (3–15 sec)</Label>
            <Input type="number" min={3} max={15} value={seconds} disabled={busy} onChange={(e) => setSeconds(e.target.value)} />
          </div>
        </div>
        <Button variant="outline" disabled={busy} onClick={buildPrompt}><Sparkles /> Prompt builder se banao</Button>

        <div className="space-y-1">
          <Label>Prompt (edit kar sakte ho)</Label>
          <Textarea rows={9} value={prompt} maxLength={1500} disabled={busy} placeholder="Yahan prompt likho ya upar builder se banao" onChange={(e) => setPrompt(e.target.value)} />
          <p className="text-xs text-muted-foreground">{prompt.length}/1500</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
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
          <div className="space-y-1">
            <Label>Quality</Label>
            <Select value={resolution} onValueChange={(v) => setResolution(v as "720p" | "1080p")} disabled={busy}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="720p">720p (cheaper)</SelectItem>
                <SelectItem value="1080p">1080p</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Approx cost: ~${cost} for {secNum}s at 720p (Gemini paid billing). Video 1–3 min mein ban jaata hai.
        </p>
        <Button variant="hero" size="lg" className="w-full" disabled={busy || prompt.trim().length < 10} onClick={generate}>
          {busy ? <Loader2 className="animate-spin" /> : <Video />} {busy ? "Video ban raha hai…" : "Video banao"}
        </Button>
        {busy && (
          <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-xs">
            <Progress value={phase === "starting" ? 5 : Math.min(95, (elapsed / 150) * 100)} />
            <p>{phase === "starting" ? "Job bhej raha hoon…" : `Gemini video bana raha hai · ${elapsed}s`} — tab khula rakho.</p>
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
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild><a href={videoUrl} download={`ai-video-${videoPath?.split("/").pop() ?? "clip.mp4"}`} target="_blank" rel="noreferrer"><Download /> Download</a></Button>
            </div>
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
            Video yahan preview mein dikhega. Pehle prompt banao aur "Video banao" dabao.
          </div>
        )}
      </div>
    </div>
  );
}
