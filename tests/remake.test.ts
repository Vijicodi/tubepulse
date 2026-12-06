import { describe, expect, it } from "vitest";
import { buildPrompt, measuredDifferences, REMAKE_IDEAS } from "@/lib/ideas/prompt";
import type { ScoredVideo } from "@/lib/ideas/score";

const video = (videoId: string, title: string, over: Partial<ScoredVideo> = {}): ScoredVideo => ({
  videoId,
  title,
  url: `https://youtube.com/watch?v=${videoId}`,
  thumbnailUrl: null,
  durationSeconds: 600,
  viewCount: 100_000,
  likeCount: 1_000,
  commentCount: 100,
  publishedAt: "2026-06-01T00:00:00.000Z", // a Monday
  outlierScore: 1,
  velocity: 1_000,
  ageDays: 60,
  ...over,
});

const typical = [
  video("t1", "My honest thoughts on the new phone"),
  video("t2", "This laptop surprised me a lot"),
  video("t3", "The camera everyone is talking about"),
  video("t4", "A week with the smallest tablet", { publishedAt: "2026-06-03T00:00:00.000Z" }),
];

const breakout = video("BIG01", "I Tested 7 Phones: Which One WON?", {
  viewCount: 990_000,
  outlierScore: 9.9,
  durationSeconds: 1_500,
  publishedAt: "2026-06-05T00:00:00.000Z", // a Friday
});

describe("measuredDifferences", () => {
  const lines = measuredDifferences(breakout, typical);

  it("states reach against the typical video with the score", () => {
    expect(lines[0]).toBe("Reach: 990,000 against a typical 100,000 (9.9x the channel's median).");
  });

  it("compares length and says which way it differs", () => {
    expect(lines).toContain("Length: 25:00 long against a typical 10:00 long, longer than usual.");
  });

  it("names only the title traits that depart from the channel's habit", () => {
    expect(lines).toContain("Its title has a number; only 0% of the typical titles do.");
    expect(lines).toContain("Its title has a question; only 0% of the typical titles do.");
    expect(lines).toContain("Its title has an all-caps word; only 0% of the typical titles do.");
    expect(lines.some((line) => line.includes("exclamation"))).toBe(false);
  });

  it("reports the posting day against the baseline", () => {
    expect(lines).toContain("Posted on a Friday; 0 of 4 typical videos were.");
  });

  it("says nothing it cannot measure", () => {
    expect(measuredDifferences(breakout, [])).toEqual([]);
  });
});

describe("buildPrompt in remake mode", () => {
  const prompt = buildPrompt({
    channelTitle: "Marques Brownlee",
    outliers: [breakout, video("OTHER", "The cheap one won", { outlierScore: 3.1 })],
    typical,
    webContext: [],
    remakeOf: breakout,
  });

  it("is about the one video, with the computed facts in it", () => {
    expect(prompt).toContain("beat that channel's own normal by 9.9x");
    expect(prompt).toContain("MEASURED DIFFERENCES");
    expect(prompt).toContain("Reach: 990,000 against a typical 100,000");
  });

  it("asks for a fixed number of versions that all cite the original", () => {
    expect(prompt).toContain(`Produce exactly ${REMAKE_IDEAS} ideas`);
    expect(prompt).toContain('evidenceVideoIds starts with "BIG01"');
  });

  it("lists the other breakouts for contrast but not the target twice", () => {
    expect(prompt.match(/\[BIG01\]/g)).toHaveLength(1);
    expect(prompt).toContain("[OTHER]");
  });

  it("leaves the normal prompt untouched when no video is given", () => {
    const normal = buildPrompt({ channelTitle: "X", outliers: [breakout], webContext: [] });
    expect(normal).not.toContain("MEASURED DIFFERENCES");
    expect(normal).toContain("find video ideas likely to outperform");
  });
});
