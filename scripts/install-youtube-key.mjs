// Copy the key the owner pasted into .env.youtube-key into .env.local as
// YOUTUBE_API_KEY (replacing any existing line). Never prints the key.
// Run: npm run youtube:install-key
import { readFileSync, writeFileSync, existsSync } from "node:fs";

// Accept the key however it was pasted: bare, as YOUTUBE_API_KEY=..., quoted,
// or with notes around it. Only the AIza... token itself is taken.
const raw = readFileSync(".env.youtube-key", "utf8");
const key = raw.match(/AIza[0-9A-Za-z_-]{30,}/)?.[0] ?? "";
if (!key) {
  const why = raw.trim() === ""
    ? "the file is empty on disk (pasted but not saved? press Ctrl+S)"
    : "no AIza... key found in it (copy the key from Google Cloud > APIs & Services > Credentials)";
  console.error(`FAIL .env.youtube-key: ${why}`);
  process.exit(1);
}
const path = ".env.local";
const lines = existsSync(path) ? readFileSync(path, "utf8").split(/\r?\n/) : [];
const kept = lines.filter((l) => !/^\s*YOUTUBE_API_KEY\s*=/.test(l));
while (kept.length && kept[kept.length - 1] === "") kept.pop();
kept.push(`YOUTUBE_API_KEY=${key}`, "");
writeFileSync(path, kept.join("\n"));
console.log(`OK YOUTUBE_API_KEY written to .env.local (${key.length} chars, ends ...${key.slice(-4)})`);
