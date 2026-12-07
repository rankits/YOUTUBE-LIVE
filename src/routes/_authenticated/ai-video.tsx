import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { youtubeConnectionQuery } from "@/lib/queries";
import { Page, PageHeader } from "@/components/app/AppShell";
import { AiVideoPanel } from "@/components/app/AiVideoPanel";

export const Route = createFileRoute("/_authenticated/ai-video")({
  head: () => ({
    meta: [
      { title: "AI Video — Shorts Studio" },
      { name: "description", content: "Write a script, add Gemini voice, build the video in the app, preview it, and upload to YouTube." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(youtubeConnectionQuery()),
  component: AiVideoPage,
});

function AiVideoPage() {
  const { data: conn } = useSuspenseQuery(youtubeConnectionQuery());
  return (
    <>
      <PageHeader
        title="AI Video"
        description="Script likho, Gemini voice lagao, video app mein banao, preview dekho, phir YouTube par upload karo."
      />
      <Page>
        <AiVideoPanel connected={conn?.status === "connected"} />
      </Page>
    </>
  );
}
