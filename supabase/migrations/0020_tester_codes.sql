-- 0020 Tester codes: free, time-boxed access to a paid tier.
--
-- Dec 2026: TubePulse goes to the owner's AI community for testing. Asking
-- testers to set up UPI autopay to try a product is the wrong first impression,
-- and the existing promo codes only DISCOUNT a subscription, so they cannot do
-- this. A tester code grants a tier for N days with no payment at all, capped
-- at a number of redemptions.
--
-- Redemption is ONE security-definer function, so:
--   * the cap and "once per person" are checked and written in a single
--     statement under a row lock — two people cannot both take the last slot;
--   * the app never needs the service role for it (AGENTS.md: the service role
--     is for the two webhooks only);
--   * `access_codes` has RLS on and NO policies: nobody can list the codes.
--
-- Safe to re-run: every statement is a no-op the second time.

create table if not exists public.access_codes (
  code             text primary key check (code = upper(code) and length(code) between 3 and 40),
  tier             text not null check (tier in ('creator', 'studio', 'agency')),
  days             integer not null check (days between 1 and 90),
  max_redemptions  integer not null check (max_redemptions > 0),
  redeem_by        timestamptz,
  active           boolean not null default true,
  note             text,
  created_at       timestamptz not null default now()
);

alter table public.access_codes enable row level security;

create table if not exists public.access_grants (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  code        text not null references public.access_codes (code),
  tier        text not null check (tier in ('creator', 'studio', 'agency')),
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz not null,
  created_at  timestamptz not null default now(),
  unique (owner_id, code)
);

alter table public.access_grants enable row level security;

do $$ begin
  create policy "own access grants" on public.access_grants
    for select using (owner_id = auth.uid());
exception when duplicate_object then null; end $$;

create index if not exists access_grants_owner on public.access_grants (owner_id);

-- Redeem a code for the signed-in user. Returns a JSON verdict the page shows
-- as-is: {"ok":true,"tier":..,"ends_at":..} or {"ok":false,"reason":..}.
create or replace function public.redeem_access_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_code  public.access_codes%rowtype;
  v_used  integer;
  v_ends  timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'Sign in first, then use the code.');
  end if;

  -- Lock the code row: concurrent redemptions queue here, so the count below
  -- is exact and the last slot goes to exactly one person.
  select * into v_code from public.access_codes
    where code = upper(btrim(p_code)) for update;

  if not found or not v_code.active then
    return jsonb_build_object('ok', false, 'reason', 'That code does not exist or has been switched off.');
  end if;
  if v_code.redeem_by is not null and v_code.redeem_by < now() then
    return jsonb_build_object('ok', false, 'reason', 'That code has expired.');
  end if;
  if exists (select 1 from public.access_grants where owner_id = v_uid and code = v_code.code) then
    return jsonb_build_object('ok', false, 'reason', 'You have already used this code.');
  end if;

  select count(*) into v_used from public.access_grants where code = v_code.code;
  if v_used >= v_code.max_redemptions then
    return jsonb_build_object('ok', false, 'reason', 'All the tester spots for this code are taken.');
  end if;

  v_ends := now() + make_interval(days => v_code.days);
  insert into public.access_grants (owner_id, code, tier, ends_at)
    values (v_uid, v_code.code, v_code.tier, v_ends);

  return jsonb_build_object('ok', true, 'tier', v_code.tier, 'ends_at', v_ends,
                            'left', v_code.max_redemptions - v_used - 1);
end;
$$;

revoke all on function public.redeem_access_code(text) from public;
grant execute on function public.redeem_access_code(text) to authenticated;

-- The community tester code: Studio for 14 days, 25 people, redeemable
-- until the end of January 2027.
insert into public.access_codes (code, tier, days, max_redemptions, redeem_by, note)
values ('AICREW', 'studio', 14, 25, '2027-01-31T18:29:59Z', 'AI community WhatsApp test, Dec 2026')
on conflict (code) do nothing;
