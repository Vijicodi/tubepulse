// Health check for every outside service TubePulse depends on.
// Run: npm run providers:check
// Reads .env.local, makes the cheapest possible call to each provider and
// prints a one-line verdict. NEVER prints a key or any response secrets.
import { readFileSync } from "node:fs";

const env = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}

const short = (s) => String(s).replace(/\s+/g, " ").slice(0, 160);

async function probe(name, key, fn) {
  if (!key) return console.log(`${name.padEnd(12)} MISSING   no key in .env.local`);
  try {
    const { ok, verdict } = await fn(key);
    console.log(`${name.padEnd(12)} ${ok ? "OK       " : "PROBLEM  "} ${verdict}`);
  } catch (e) {
    // "fetch failed" alone names nothing; the cause says DNS vs refused vs TLS.
    const cause = e.cause?.code || e.cause?.message || "";
    const hint = cause === "ENOTFOUND"
      ? " (host does not resolve: project paused, deleted, or URL wrong)"
      : "";
    console.log(`${name.padEnd(12)} ERROR     ${short(e.message)} ${cause}${hint}`);
  }
}

async function req(url, init = {}) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
  let body = await r.text();
  try { body = JSON.parse(body); } catch { /* keep text */ }
  return { status: r.status, body };
}

await probe("OpenAI", env.OPENAI_API_KEY, async (k) => {
  const { status, body } = await req("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "user", content: "ok" }], max_tokens: 1 }),
  });
  const code = body?.error?.code || body?.error?.type || "";
  return { ok: status === 200, verdict: status === 200 ? "answers" : `HTTP ${status} ${code} ${short(body?.error?.message || "")}` };
});

await probe("Apify", env.APIFY_TOKEN || env.APIFY_API_TOKEN, async (k) => {
  const { status, body } = await req("https://api.apify.com/v2/users/me/limits", { headers: { Authorization: `Bearer ${k}` } });
  if (status !== 200) return { ok: false, verdict: `HTTP ${status} ${short(body?.error?.message || "")}` };
  const used = body.data?.current?.monthlyUsageUsd ?? 0;
  const max = body.data?.limits?.maxMonthlyUsageUsd ?? 0;
  return { ok: !max || used < max * 0.95, verdict: `used $${used.toFixed(2)} of $${max} this cycle (ends ${body.data?.monthlyUsageCycle?.endAt?.slice(0, 10)})` };
});

await probe("Firecrawl", env.FIRECRAWL_API_KEY, async (k) => {
  const { status, body } = await req("https://api.firecrawl.dev/v1/team/credit-usage", { headers: { Authorization: `Bearer ${k}` } });
  if (status !== 200) return { ok: false, verdict: `HTTP ${status} ${short(body?.error || "")}` };
  const left = body.data?.remaining_credits;
  return { ok: left > 50, verdict: `${left} credits left` };
});

await probe("YouTube", env.YOUTUBE_API_KEY, async (k) => {
  const { status, body } = await req(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=@YouTube&key=${k}`);
  return { ok: status === 200, verdict: status === 200 ? "answers" : `HTTP ${status} ${short(body?.error?.message || "")}` };
});

await probe("Supabase", env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY, async () => {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)) {
    return { ok: false, verdict: "NEXT_PUBLIC_SUPABASE_URL is not a https://<ref>.supabase.co url (placeholder?)" };
  }
  const { status, body } = await req(`${url.replace(/\/$/, "")}/auth/v1/health`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY } });
  const paused = status === 540 || /paused/i.test(JSON.stringify(body));
  return { ok: status === 200, verdict: `auth health HTTP ${status}${paused ? " -- PROJECT PAUSED, restore it in the Supabase dashboard" : ""}` };
});
