import { Gift } from "lucide-react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { SetupNotice } from "@/components/auth/setup-notice";
import { isSupabaseConfigured } from "@/lib/public-env";

export const metadata = { title: "Log in — TubePulse" };

/**
 * The tester code carried in `next` (/redeem?code=X), if any. Someone who
 * tapped a community link lands HERE first, on a page that otherwise never
 * mentions their code; on a phone the form is below the fold too. One line
 * saying the code is kept stops them wondering whether the free access was
 * lost on the way.
 */
function carriedCode(next: string | undefined): string | null {
  if (!next?.startsWith("/redeem")) return null;
  try {
    const code = new URL(next, "https://tube-pulse.invalid").searchParams.get("code") ?? "";
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 40);
    return clean || null;
  } catch {
    return null;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; mode?: string }>;
}) {
  const { next, error, mode } = await searchParams;

  if (!isSupabaseConfigured) return <SetupNotice />;

  const code = carriedCode(next);

  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      {code && (
        <p className="surface-raised flex items-start gap-3 rounded-xl px-4 py-3 text-sm">
          <Gift className="mt-0.5 size-4 shrink-0 text-[var(--brand-2)]" aria-hidden />
          <span>
            Your tester code <span className="font-mono font-medium tracking-wider">{code}</span> is saved.
            Sign up (or log in) and it unlocks on the next screen. No card needed.
          </span>
        </p>
      )}
      <AuthPanel
        next={next ?? "/projects"}
        initialError={error}
        initialMode={mode === "signup" ? "signup" : "login"}
      />
    </div>
  );
}
