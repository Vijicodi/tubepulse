import { z } from "zod";
import type { WebContext } from "@/lib/firecrawl/enrich";
import type { ScoredVideo } from "./score";

/**
 * The prompt, the shape it must answer in, and nothing else.
 *
 * Split out of `generate.ts` so it can be TESTED. `generate.ts` is
 * `server-only`, which makes it unimportable from vitest — the same reason
 * `lib/auth/messages.ts` and `lib/apify/reachable.ts` sit in their own files.
 * The prompt is code: it decides what the product produces, so it gets a test
 * like any other logic.
 *
 * The contract that makes an idea storable instead of a wall of prose: the
 * model must return JSON matching `ideasResponseSchema`, and every idea must
 * cite the videoIds it was derived from. An idea without evidence is a guess,
 * and the product's whole claim is "here is why".
 *
 * We ask OpenAI for a JSON object and then validate with zod anyway. The
 * response_format only guarantees VALID JSON — not OUR shape. A model
 * returning {"suggestions": [...]} is valid JSON and useless.
 */

export const MAX_IDEAS = 8;
/**
 * The site promises "up to 8 ideas"; "up to" alone let the model stop at 2 or 3
 * (seen on production 2026-10-04). Asking for a floor keeps a run worth its price.
 */
export const MIN_IDEAS = 5;

/** Alternative titles per idea, on the tiers that get them. */
export const MAX_TITLE_VARIANTS = 4;

/** Thumbnail concepts per idea, on the tiers that get them. */
export const MAX_THUMBNAIL_CONCEPTS = 3;

export const ideaSchema = z.object({
  title: z.string().min(4).max(120),
  angle: z.string().min(10).max(400),
  reasoning: z.string().min(10).max(800),
  /**
   * The beat sheet. Bounded at both ends on purpose: under ~600 characters it
   * is a rehash of `angle` and buys nothing, and over ~3,000 the model is
   * writing the words rather than the structure — which is the part that ends
   * up sounding like a model wrote it.
   */
  script: z.string().min(600).max(3000),
  confidence: z.number().int().min(0).max(100),
  evidenceVideoIds: z.array(z.string().min(1)).min(1),

  /**
   * Alternative titles, and thumbnail concepts. Both are PAID-TIER features
   * advertised on the pricing page.
   *
   * OPTIONAL, and that is deliberate rather than lazy. Three things depend on
   * it: the free tier is asked for neither, so a required field would fail
   * validation on every Scout run; a model occasionally omits an array it was
   * asked for, and losing eight good ideas because one nicety is missing is a
   * bad trade; and every idea generated before today has neither.
   *
   * `MAX_TITLE_VARIANTS` and `MAX_THUMBNAIL_CONCEPTS` bound them so a model
   * cannot pad the response — a caption is a line, not a paragraph.
   */
  titleVariants: z.array(z.string().min(4).max(120)).max(MAX_TITLE_VARIANTS).optional(),
  thumbnailConcepts: z
    .array(
      z.object({
        /** The words ON the thumbnail. Short, because a thumbnail is glanced at. */
        text: z.string().min(1).max(40),
        /** What the image shows. A direction, not a prompt for an image model. */
        visual: z.string().min(10).max(240),
      }),
    )
    .max(MAX_THUMBNAIL_CONCEPTS)
    .optional(),
});

export const ideasResponseSchema = z.object({
  ideas: z.array(ideaSchema).min(1).max(MAX_IDEAS),
});

export type Idea = z.infer<typeof ideaSchema>;

export interface GenerateInput {
  channelTitle: string;
  outliers: ScoredVideo[];
  webContext: WebContext[];
  /**
   * Extras this plan is entitled to. Asked for only when included, because
   * generating them costs output tokens on every idea — a free tier paying for
   * a feature it does not have is the cost side of the same mistake as a paid
   * tier not getting one it does.
   */
  extras?: {
    titleVariants?: boolean;
    thumbnailConcepts?: boolean;
  };
  /**
   * REMAKE MODE. When set, the prompt is about this ONE video: why it beat its
   * channel's normal, and the creator's own versions of it. `outliers` is
   * then the rest of the channel's breakouts, for contrast, and `typical` is a
   * sample of ordinary videos — "why it worked" means nothing without the
   * baseline it beat.
   */
  remakeOf?: ScoredVideo;
  typical?: ScoredVideo[];
}

/** How many versions a remake asks for: distinct takes, not padding. */
export const REMAKE_IDEAS = 3;

export const SYSTEM_PROMPT = `You find video ideas for YouTube creators by reading what already outperformed on a competitor's channel.

You are precise and honest. You never inflate confidence, you never propose an idea you cannot tie to specific evidence, and you never suggest a near-duplicate of a video that already exists.`;

/**
 * How one post's numbers read to the model.
 *
 * A static Instagram post has no view count at all, so it is described in
 * LIKES — the metric it was actually scored on. Writing "0 views" would tell
 * the model the post failed, when the truth is that views are not a thing that
 * exists for it.
 */
export function metricLine(video: ScoredVideo): string {
  if (video.kind === "post") {
    const likes = video.likeCount ?? 0;
    return `${likes.toLocaleString()} likes, ${video.velocity.toLocaleString()} likes/day`;
  }

  const views = video.viewCount ?? 0;
  const noun = video.kind === "reel" ? "plays" : "views";
  return `${views.toLocaleString()} ${noun}, ${video.velocity.toLocaleString()} ${noun}/day`;
}

/** What this account's median means for a given kind, in words. */
export function kindLabel(video: ScoredVideo): string {
  if (video.kind === "reel") return "this account's median reel";
  if (video.kind === "post") return "this account's median post";
  return "this channel's median";
}

function minutes(seconds: number | null | undefined): string {
  if (!seconds) return "length unknown";
  const m = Math.floor(seconds / 60);
  return `${m}:${String(Math.round(seconds % 60)).padStart(2, "0")} long`;
}

function videoLine(video: ScoredVideo): string {
  const published = video.publishedAt ? new Date(video.publishedAt) : null;
  const day = published
    ? published.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })
    : "day unknown";
  return (
    `- [${video.videoId}] "${video.title}" — ${metricLine(video)}, ` +
    `${video.outlierScore.toFixed(1)}x ${kindLabel(video)}, ${minutes(video.durationSeconds)}, ` +
    `posted on a ${day}, ${Math.round(video.ageDays)} days old`
  );
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const words = (title: string) => title.trim().split(/\s+/).filter(Boolean).length;

/**
 * The differences between one breakout and its channel's typical videos,
 * COMPUTED here rather than left for the model to notice. Left to itself the
 * model wrote "much higher engagement than typical" with no figure in it — the
 * one sentence a customer pays for, and it said nothing. Each line is a fact
 * the "why" must stand on. Pure, so it is tested directly.
 */
export function measuredDifferences(target: ScoredVideo, typical: ScoredVideo[]): string[] {
  const lines: string[] = [];
  const views = target.viewCount ?? 0;
  const typicalViews = median(typical.map((video) => video.viewCount ?? 0));
  if (typicalViews) {
    lines.push(
      `Reach: ${views.toLocaleString("en-US")} against a typical ${Math.round(typicalViews).toLocaleString("en-US")} (${target.outlierScore.toFixed(1)}x the channel's median).`,
    );
  }

  const typicalLength = median(
    typical.map((video) => video.durationSeconds ?? 0).filter((seconds) => seconds > 0),
  );
  if (target.durationSeconds && typicalLength) {
    const ratio = target.durationSeconds / typicalLength;
    const verdict = ratio > 1.25 ? "longer than usual" : ratio < 0.8 ? "shorter than usual" : "about the usual length";
    lines.push(`Length: ${minutes(target.durationSeconds)} against a typical ${minutes(typicalLength)}, ${verdict}.`);
  }

  const typicalWords = median(typical.map((video) => words(video.title)));
  if (typicalWords) {
    lines.push(`Title: ${words(target.title)} words against a typical ${Math.round(typicalWords)}.`);
  }

  const share = (test: (title: string) => boolean) =>
    typical.length ? Math.round((typical.filter((video) => test(video.title)).length / typical.length) * 100) : 0;
  const traits: [string, (title: string) => boolean][] = [
    ["a number", (title) => /\d/.test(title)],
    ["a question", (title) => title.includes("?")],
    ["a colon or dash split", (title) => /[:|]| - | — /.test(title)],
    ["an all-caps word", (title) => /\b[A-Z]{3,}\b/.test(title)],
    ["an exclamation mark", (title) => title.includes("!")],
  ];
  // No baseline, no comparison: "0% of the typical titles" would be invented.
  for (const [label, test] of typical.length ? traits : []) {
    const has = test(target.title);
    const pct = share(test);
    // Only the traits where this title departs from the channel's habit.
    if (has && pct < 50) lines.push(`Its title has ${label}; only ${pct}% of the typical titles do.`);
    if (!has && pct >= 60) lines.push(`Its title has no ${label}, though ${pct}% of the typical titles do.`);
  }

  if (target.publishedAt) {
    const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
    const own = day(target.publishedAt);
    const sameDay = typical.filter((video) => video.publishedAt && day(video.publishedAt) === own).length;
    if (typical.length) lines.push(`Posted on a ${own}; ${sameDay} of ${typical.length} typical videos were.`);
  }
  return lines;
}

/**
 * "Why did this video blow up, and write my version." The pitch since YouTube
 * Studio's free Research tab (13 Nov 2026) started ranking outliers itself:
 * finding the breakout is free now; explaining it and adapting it is not.
 */
export function buildRemakePrompt({
  channelTitle,
  outliers,
  typical = [],
  webContext,
  extras,
  remakeOf,
}: GenerateInput & { remakeOf: ScoredVideo }): string {
  const wantsTitles = extras?.titleVariants ?? false;
  const wantsThumbnails = extras?.thumbnailConcepts ?? false;
  const others = outliers.filter((video) => video.videoId !== remakeOf.videoId).slice(0, 8);
  const contextLines =
    webContext.length > 0
      ? webContext.map((entry) => `- ${entry.title} (${entry.url})\n  ${entry.excerpt}`).join("\n")
      : "(none gathered — work from the video data alone)";
  const NL = "\n";

  return `One video on the channel "${channelTitle}" beat that channel's own normal by ${remakeOf.outlierScore.toFixed(1)}x. Work out WHY, then write the versions a different creator could make.

THE VIDEO:
${videoLine(remakeOf)}

MEASURED DIFFERENCES (computed from the data; treat these as facts):
${measuredDifferences(remakeOf, typical).map((line) => `- ${line}`).join(NL) || "(too little data to measure)"}

THE CHANNEL'S TYPICAL VIDEOS (the baseline it beat):
${typical.length > 0 ? typical.map(videoLine).join(NL) : "(not available)"}

THE CHANNEL'S OTHER BREAKOUTS (for contrast — what they share with THE VIDEO, and what they do not):
${others.length > 0 ? others.map(videoLine).join(NL) : "(none)"}

WEB CONTEXT:
${contextLines}

Produce exactly ${REMAKE_IDEAS} ideas. Each is a DIFFERENT way for another creator to make their own version of THE VIDEO — a different angle, audience or format, never a copy of its title or premise.

Rules:
- Every idea's evidenceVideoIds starts with "${remakeOf.videoId}". Add other ids from the lists only when they genuinely support the idea.
- NEVER write a video id inside "title", "angle", "reasoning" or "script". Refer to videos by TITLE in prose.
- "reasoning" is WHY THE VIDEO WORKED. Start from the MEASURED DIFFERENCES and quote at least two of them with their numbers, then add what the topic itself explains (timeliness, a named product or person, a conflict) when the titles show it. Never write a vague line like "higher engagement than usual" — say the number. Say plainly when the data cannot tell you something. End with one sentence on why this version should carry that over.
- "angle" is how THIS version differs from the original.
- "confidence" is 0-100 and honest: one breakout is thinner evidence than five that share a pattern.

"script" is a BEAT SHEET the creator can film from — structure, not narration. 250-350 words in this plain-text layout:

HOOK (0:00-0:15)
One or two lines.

BEAT 1 — <name the beat> (0:15-1:10)
...

(five to seven beats, with timings that suit the original's length)

CLOSE (m:ss-m:ss)
How it lands, and ONE ask.

Write beats as directions to a film-maker, never as sentences to read aloud.
${extrasInstructions(wantsTitles, wantsThumbnails)}
Return a JSON object of exactly this shape:
{"ideas":[{"title":"...","angle":"...","reasoning":"...","script":"...","confidence":0,"evidenceVideoIds":["${remakeOf.videoId}"]${extrasShape(wantsTitles, wantsThumbnails)}}]}`;
}

export function buildPrompt(input: GenerateInput): string {
  if (input.remakeOf) return buildRemakePrompt({ ...input, remakeOf: input.remakeOf });
  const { channelTitle, outliers, webContext, extras } = input;
  const wantsTitles = extras?.titleVariants ?? false;
  const wantsThumbnails = extras?.thumbnailConcepts ?? false;
  const videoLines = outliers
    .map(
      (video) =>
        `- [${video.videoId}] "${video.title}" — ${metricLine(video)}, ` +
        `${video.outlierScore.toFixed(1)}x ${kindLabel(video)}, ${Math.round(video.ageDays)} days old`,
    )
    .join("\n");

  const contextLines =
    webContext.length > 0
      ? webContext
          .map((entry) => `- ${entry.title} (${entry.url})\n  ${entry.excerpt}`)
          .join("\n")
      : "(none gathered — work from the video data alone)";

  return `Analyse the channel "${channelTitle}" and find video ideas likely to outperform.

BREAKOUT VIDEOS (these beat the channel's own median by 1.5x or more):
${videoLines}

WEB CONTEXT (what the wider internet is discussing around this niche):
${contextLines}

Produce between ${MIN_IDEAS} and ${MAX_IDEAS} video ideas. Go below ${MIN_IDEAS} only if the breakout videos genuinely cannot support that many distinct ideas.

Rules:
- Every idea must cite at least one videoId from the list above in evidenceVideoIds. Use the exact ids shown in square brackets.
- NEVER write a video id inside "title", "angle", "reasoning" or "script". Those are read by a person, and an id like [dQw4w9WgXcQ] is meaningless to them. Refer to a video by its TITLE in prose. Ids belong only in evidenceVideoIds.
- "angle" is the specific take, not the topic. "Why X failed" beats "a video about X".
- "reasoning" explains what in the data supports this. Reference the actual numbers.
- "confidence" is 0-100 and should reflect how strong the evidence is. Be honest; a 40 is more useful than an inflated 90.
- Do not propose a near-duplicate of a video that already exists in the list. Find the adjacent, unmade idea.

"script" is a BEAT SHEET the creator can film from — structure, not a word-for-word narration. Aim for 250-350 words in this exact plain-text layout:

HOOK (0:00-0:15)
One or two lines. What is on screen and the opening line's job. Do not explain the premise yet.

BEAT 1 — <name the beat> (0:15-1:10)
Two or three lines on what this section establishes and why it earns the next one.

BEAT 2 — <name the beat> (1:10-2:40)
...

(five to seven beats total, with rough timings that add up to a sensible length for this kind of video)

CLOSE (m:ss-m:ss)
How it lands, and ONE ask, not three.

Write the beats as directions to a film-maker — "open on the thumbnail moment, do not explain it yet" — never as sentences to read aloud. Use real specifics from the evidence, including the actual numbers, rather than placeholders.

${extrasInstructions(wantsTitles, wantsThumbnails)}
Return a JSON object of exactly this shape:
{"ideas":[{"title":"...","angle":"...","reasoning":"...","script":"...","confidence":0,"evidenceVideoIds":["..."]${extrasShape(wantsTitles, wantsThumbnails)}}]}`;
}


/**
 * The extra instructions, or nothing at all.
 *
 * Returns an empty string when a tier gets neither, so a Scout prompt is
 * byte-for-byte what it was before these features existed — no wasted input
 * tokens, and no chance of a model volunteering a field the plan does not
 * include.
 */
function extrasInstructions(wantsTitles: boolean, wantsThumbnails: boolean): string {
  if (!wantsTitles && !wantsThumbnails) return "";

  const parts: string[] = [""];

  if (wantsTitles) {
    parts.push(
      `"titleVariants" is ${MAX_TITLE_VARIANTS} ALTERNATIVE titles for the same idea — not rewordings of "title", but genuinely different framings of it: a question, a number, a contradiction, a plain statement. Each must stand on its own without the others. Never repeat "title" itself.`,
    );
  }

  if (wantsThumbnails) {
    parts.push(
      `"thumbnailConcepts" is ${MAX_THUMBNAIL_CONCEPTS} thumbnail ideas. Each has "text" — at most four or five words that go ON the image, because a thumbnail is glanced at, not read — and "visual", one sentence describing what the picture shows, written as a direction to whoever makes it. Draw on what actually worked in the evidence rather than inventing a house style.`,
    );
  }

  return parts.join("\n\n") + "\n";
}

/** The extra keys in the shape line, matching what was actually asked for. */
function extrasShape(wantsTitles: boolean, wantsThumbnails: boolean): string {
  let shape = "";
  if (wantsTitles) shape += ',"titleVariants":["..."]';
  if (wantsThumbnails) {
    shape += ',"thumbnailConcepts":[{"text":"...","visual":"..."}]';
  }
  return shape;
}
