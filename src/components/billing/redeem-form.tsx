"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PLANS, toPaidPlanKey } from "@/lib/billing/plans";
import { redeemCode, type RedeemResult } from "@/lib/billing/redeem";

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
}

export function RedeemForm({ initialCode }: { initialCode: string }) {
  const [result, action] = useActionState<RedeemResult, FormData>(redeemCode, null);

  if (result?.ok) {
    const plan = PLANS[toPaidPlanKey(result.tier) ?? "studio"];
    return (
      <div className="flex flex-col gap-6">
        <span className="bg-brand-gradient grid size-12 place-items-center rounded-2xl text-white">
          <Check className="size-6" aria-hidden />
        </span>
        <div className="space-y-2">
          <h1 className="font-display text-4xl leading-tight">You&rsquo;re in.</h1>
          <p className="text-muted-foreground">
            {plan.name} is unlocked until <span className="text-foreground">{when(result.endsAt)}</span>.
            Free: no card, nothing renews. {plan.runs} runs a month, up to {plan.dailyCap} a day.
          </p>
        </div>
        <div className="surface-raised rounded-xl p-4 text-sm">
          <p className="mb-2 font-medium">Try this first</p>
          <ol className="text-muted-foreground list-decimal space-y-1 pl-5">
            <li>Make a project, then paste a channel you watch, like @mkbhd.</li>
            <li>Open Outliers and press <span className="text-foreground">Why it worked · remake</span> on the top video.</li>
            <li>Tell Vishruth what confused you. That is the whole test.</li>
          </ol>
        </div>
        <Button asChild className="bg-brand-gradient h-11 text-white">
          <Link href="/projects/new">
            Start my first project <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="space-y-2">
        <p className="label-mono">Tester access</p>
        <h1 className="font-display text-4xl leading-tight">Unlock TubePulse, free.</h1>
        <p className="text-muted-foreground">
          Your code switches on a paid plan for a couple of weeks. No card and no autopay; when it
          ends you are back on the free plan and everything you made stays.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="code">Code</Label>
        <Input
          id="code"
          name="code"
          defaultValue={initialCode}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="h-11 font-mono tracking-[0.2em] uppercase"
          required
        />
        {result && !result.ok && (
          <p role="alert" className="text-destructive text-sm">
            {result.reason}
          </p>
        )}
      </div>
      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="bg-brand-gradient h-11 text-white">
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {pending ? "Unlocking" : "Unlock my access"}
    </Button>
  );
}
