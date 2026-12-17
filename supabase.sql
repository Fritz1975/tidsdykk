-- Tidsdykk: leaderboard, aktivitet, profiler og kontrollkø.
-- Alle skriver via funksjoner; tabellene er lukket for direkte endring fra appen.

create table if not exists public.profiles(
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 24),
  hidden boolean not null default false,
  progress jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.starts(
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  primary key(user_id, day)
);
create table if not exists public.results(
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  total int not null check (total between 0 and 2500),
  secs int,
  ans jsonb,
  status text not null default 'gyldig' check (status in ('gyldig','kontroll','godkjent','avvist')),
  reason text,
  created_at timestamptz not null default now(),
  primary key(user_id, day)  -- ett forsøk per konto og dag; nytt navn gir ikke nytt forsøk
);
create table if not exists public.admins(user_id uuid primary key references auth.users on delete cascade);

alter table public.profiles enable row level security;
alter table public.starts enable row level security;
alter table public.results enable row level security;
alter table public.admins enable row level security;

revoke all on public.results, public.admins from anon, authenticated;
revoke all on public.starts from anon;
revoke all on public.profiles from anon;
grant select on public.results to authenticated;
grant select, insert on public.starts to authenticated;
grant select, insert, update on public.profiles to authenticated;

drop policy if exists "egen profil les" on public.profiles;
drop policy if exists "egen profil ny" on public.profiles;
drop policy if exists "egen profil endre" on public.profiles;
drop policy if exists "egen start" on public.starts;
drop policy if exists "egen start les" on public.starts;
drop policy if exists "egne resultater" on public.results;
create policy "egen profil les" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "egen profil ny" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "egen profil endre" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "egen start" on public.starts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "egen start les" on public.starts for select to authenticated using (user_id = (select auth.uid()));
create policy "egne resultater" on public.results for select to authenticated using (user_id = (select auth.uid()));

-- Lagre dagens resultat. Bare første forsøk teller. 2500 = maks på fem spørsmål: går til kontroll, aldri på lista.
create or replace function public.submit_result(p_day date, p_total int, p_secs int, p_ans jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare s text; d date := (now() at time zone 'Europe/Oslo')::date;
begin
  if auth.uid() is null then raise exception 'ikke innlogget'; end if;
  if p_day not between d - 1 and d then raise exception 'feil dag'; end if;
  insert into public.results(user_id, day, total, secs, ans, status)
  values (auth.uid(), p_day, least(greatest(p_total, 0), 2500), p_secs, p_ans,
          case when p_total >= 2500 then 'kontroll' else 'gyldig' end)
  on conflict (user_id, day) do nothing;
  select status into s from public.results where user_id = auth.uid() and day = p_day;
  return s;
end $$;

-- Leaderboard: bare gyldige resultater under 2500, ikke skjulte spillere. rank() gir delt plass (1, 1, 3).
create or replace function public.board(p_day date)
returns table(place bigint, name text, total int, me boolean)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.total desc), coalesce(p.name, 'Anonym graver'), r.total, r.user_id = auth.uid()
  from public.results r left join public.profiles p on p.id = r.user_id
  where r.day = p_day and r.status = 'gyldig' and r.total < 2500 and not coalesce(p.hidden, false)
  order by r.total desc limit 1000
$$;

-- Unike spillere: fullført og startet i dag
create or replace function public.activity(p_day date)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'done', (select count(*) from public.results where day = p_day),
    'started', (select count(*) from public.starts where day = p_day))
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.admins where user_id = auth.uid())
$$;

create or replace function public.review_queue()
returns table(user_id uuid, day date, total int, secs int, ans jsonb, status text, reason text, created_at timestamptz, name text)
language sql stable security definer set search_path = '' as $$
  select r.user_id, r.day, r.total, r.secs, r.ans, r.status, r.reason, r.created_at, p.name
  from public.results r left join public.profiles p on p.id = r.user_id
  where public.is_admin() and r.total >= 2500
  order by r.created_at desc limit 200
$$;

-- Godkjent betyr fortsatt ikke plass på lista (board krever status gyldig og under 2500)
create or replace function public.review(p_user uuid, p_day date, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'bare administrator'; end if;
  if p_status not in ('godkjent', 'avvist') then raise exception 'ugyldig status'; end if;
  if p_status = 'avvist' and coalesce(trim(p_reason), '') = '' then raise exception 'årsak mangler'; end if;
  update public.results set status = p_status, reason = nullif(trim(p_reason), '')
  where user_id = p_user and day = p_day and total >= 2500;
end $$;

revoke execute on function public.submit_result, public.board, public.activity, public.is_admin, public.review_queue, public.review from public, anon;
grant execute on function public.submit_result, public.board, public.activity, public.is_admin, public.review_queue, public.review to authenticated;

-- Hvor mange andre som har fått godkjent samme svar på samme spørsmål i dag (bare tall, ingen identiteter)
create or replace function public.answer_count(p_day date, p_idx int, p_answer text)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.results r
  where r.day = p_day and r.user_id <> auth.uid() and r.ans -> p_idx ->> 'godkjent' = p_answer
$$;

-- Dagens dybdefordeling: alle fullførte resultater unntatt avviste, uten navn
create or replace function public.depths(p_day date)
returns table(total int, me boolean) language sql stable security definer set search_path = '' as $$
  select r.total, r.user_id = auth.uid() from public.results r
  where r.day = p_day and r.status <> 'avvist' limit 5000
$$;

revoke execute on function public.answer_count, public.depths from public, anon;
grant execute on function public.answer_count, public.depths to authenticated;

-- Temarunder: samme spørsmål hver gang, så bare første forsøk per konto, tema og nivå teller.
-- Dagens og ukens liste viser første forsøk som ble levert den dagen / den uka (norsk tid, uka starter mandag).
create table if not exists public.theme_results(
  user_id uuid not null references auth.users on delete cascade,
  theme text not null check (theme ~ '^[a-z0-9]{1,30}$'),
  lvl text not null check (lvl in ('lett','middels','vanskelig')),
  day date not null,
  total int not null check (total between 0 and 2500),
  secs int,
  status text not null default 'gyldig' check (status in ('gyldig','kontroll','godkjent','avvist')),
  created_at timestamptz not null default now(),
  primary key(user_id, theme, lvl)
);
create index if not exists theme_results_board on public.theme_results(theme, lvl, day);
alter table public.theme_results enable row level security;
revoke all on public.theme_results from anon, authenticated;
grant select on public.theme_results to authenticated;
drop policy if exists "egne temaresultater" on public.theme_results;
create policy "egne temaresultater" on public.theme_results for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.submit_theme(p_theme text, p_lvl text, p_total int, p_secs int)
returns text language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if auth.uid() is null then raise exception 'ikke innlogget'; end if;
  insert into public.theme_results(user_id, theme, lvl, day, total, secs, status)
  values (auth.uid(), p_theme, p_lvl, (now() at time zone 'Europe/Oslo')::date, least(greatest(p_total, 0), 2500), p_secs,
          case when p_total >= 2500 then 'kontroll' else 'gyldig' end)
  on conflict (user_id, theme, lvl) do nothing;
  select status into s from public.theme_results where user_id = auth.uid() and theme = p_theme and lvl = p_lvl;
  return s;
end $$;

-- p_period: 'dag' = i dag, 'uke' = denne uka (mandag–søndag)
create or replace function public.theme_board(p_theme text, p_lvl text, p_period text)
returns table(place bigint, name text, total int, me boolean)
language sql stable security definer set search_path = '' as $$
  with d as (select (now() at time zone 'Europe/Oslo')::date as t)
  select rank() over (order by r.total desc), coalesce(p.name, 'Anonym graver'), r.total, r.user_id = auth.uid()
  from public.theme_results r left join public.profiles p on p.id = r.user_id, d
  where r.theme = p_theme and r.lvl = p_lvl and r.status = 'gyldig' and r.total < 2500 and not coalesce(p.hidden, false)
    and r.day >= case when p_period = 'uke' then date_trunc('week', d.t)::date else d.t end and r.day <= d.t
  order by r.total desc limit 1000
$$;

revoke execute on function public.submit_theme, public.theme_board from public, anon;
grant execute on function public.submit_theme, public.theme_board to authenticated;
