"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * "Why it worked, and write my version" for ONE breakout video.
 *
 * YouTube Studio's free Research tab (13 Nov 2026) already ranks outliers, so
 * finding the breakout is no longer what anyone pays for. Explaining it and
 * adapting it is. This is the product's pitch in one button: the run compares
 * the video with its channel's typical uploads, says what was different, and
 * writes three versions the creator could make — saved as ordinary ideas, so
 * save, calendar and the evidence links all work on them unchanged.
 *
 * It costs one run, so it always asks first. Nobody should spend money by
 * brushing a table row.
 */
export function RemakeButton({
  channelId,
  videoId,
  title,
}: {
  channelId: string;
  videoId: string;
  title: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "confirming" | "pending">("idle");

  async function remake() {
    setState("pending");
    try {
      const response = await fetch("/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId, videoId }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error(data.error ?? "Could not read this video. Nothing was charged.", {
          action:
            response.status === 402
              ? { label: "See plans", onClick: () => router.push("/billing") }
              : undefined,
        });
        return;
      }

      toast.success(`Why it worked, plus ${data.count} versions of it, are in your Idea lab.`, {
        action: { label: "Open", onClick: () => router.push("/idea-lab") },
        duration: 10000,
      });
      router.refresh();
    } catch {
      toast.error("Could not reach the server. Check your connection and try again.");
    } finally {
      setState("idle");
    }
  }

  if (state === "pending") {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs" role="status">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        Reading why it worked · about 40s
      </span>
    );
  }

  if (state === "confirming") {
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground">Uses 1 run.</span>
        <Button size="sm" onClick={remake} className="bg-brand-gradient h-7 px-2.5 text-xs text-white">
          Remake it
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setState("idle")}>
          Cancel
        </Button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setState("confirming")}
      aria-label={`Why "${title}" worked, and write my version`}
      className="remake-chip inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
    >
      <WandSparkles className="size-3.5" aria-hidden />
      Why it worked · remake
    </button>
  );
}
