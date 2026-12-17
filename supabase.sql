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

-- Graveteam: private rom med felles, serverstyrt klokke. Alt går via funksjonene under; tabellene er lukket.
-- Andres svar på et åpent spørsmål sendes aldri ut før serverens sluttid er passert. Rom slettes etter 24 timer.
create table if not exists public.rooms(
  code text primary key,
  host uuid not null references auth.users on delete cascade,
  theme text not null, lvl text not null, label text not null default '',
  qids jsonb not null,
  state text not null default 'lobby' check (state in ('lobby','q','done','closed')),
  idx int not null default -1,
  round int not null default 1,
  deadline timestamptz,
  open boolean not null default false,
  host_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table if not exists public.room_players(
  code text not null references public.rooms on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  kicked boolean not null default false,
  seen timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key(code, user_id)
);
create table if not exists public.room_answers(
  code text not null references public.rooms on delete cascade,
  round int not null, idx int not null,
  user_id uuid not null references auth.users on delete cascade,
  answer text not null check (char_length(answer) <= 80),
  at timestamptz not null default now(),
  primary key(code, round, idx, user_id)
);
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.room_answers enable row level security;
revoke all on public.rooms, public.room_players, public.room_answers from anon, authenticated;

create or replace function public.gt_create(p_theme text, p_lvl text, p_label text, p_qids jsonb, p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare c text; a text := 'ACDEFHJKLMNPRTUVWXY34679'; i int;
begin
  if auth.uid() is null then raise exception 'ikke innlogget'; end if;
  if jsonb_array_length(p_qids) not between 1 and 15 then raise exception 'ugyldig antall spørsmål'; end if;
  delete from public.rooms where created_at < now() - interval '24 hours';
  loop
    c := ''; for i in 1..5 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists(select 1 from public.rooms where code = c);
  end loop;
  insert into public.rooms(code, host, theme, lvl, label, qids) values (c, auth.uid(), p_theme, p_lvl, left(p_label, 80), p_qids);
  insert into public.room_players(code, user_id, name) values (c, auth.uid(), left(trim(p_name), 20));
  return c;
end $$;

create or replace function public.gt_join(p_code text, p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.rooms; p public.room_players;
begin
  if auth.uid() is null then raise exception 'ikke innlogget'; end if;
  select * into r from public.rooms where code = upper(trim(p_code));
  if r is null or r.state = 'closed' then raise exception 'rommet finnes ikke'; end if;
  select * into p from public.room_players where code = r.code and user_id = auth.uid();
  if p.kicked then raise exception 'fjernet fra rommet'; end if;
  if p.user_id is not null then
    update public.room_players set seen = now(), name = case when r.state = 'lobby' then left(trim(p_name), 20) else name end
    where code = r.code and user_id = auth.uid();
    return r.code;
  end if;
  if r.state <> 'lobby' and not r.open then raise exception 'rommet er låst'; end if;
  if (select count(*) from public.room_players where code = r.code and not kicked) >= 60 then raise exception 'rommet er fullt'; end if;
  insert into public.room_players(code, user_id, name) values (r.code, auth.uid(), left(trim(p_name), 20));
  return r.code;
end $$;

-- Hele rommets tilstand for én spiller. Svar på det åpne spørsmålet: bare ens eget, og bare antallet for de andre.
create or replace function public.gt_state(p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare r public.rooms; p public.room_players; shut boolean;
begin
  select * into r from public.rooms where code = p_code;
  if r is null then return json_build_object('gone', true); end if;
  select * into p from public.room_players where code = p_code and user_id = auth.uid();
  if p.user_id is null then return json_build_object('notin', true, 'state', r.state); end if;
  if p.kicked then return json_build_object('kicked', true); end if;
  update public.room_players set seen = now() where code = p_code and user_id = auth.uid();
  if r.host = auth.uid() then update public.rooms set host_seen = now() where code = p_code; end if;
  shut := r.state <> 'q' or now() > r.deadline + interval '1 second';  -- først når innsendingen er stengt
  return json_build_object(
    'code', r.code, 'state', r.state, 'idx', r.idx, 'round', r.round, 'theme', r.theme, 'lvl', r.lvl, 'label', r.label,
    'qids', r.qids, 'deadline', r.deadline, 'shut', shut, 'open', r.open, 'now', now(), 'me', auth.uid(), 'host', r.host,
    'host_away', r.host_seen < now() - interval '20 seconds',
    'players', (select coalesce(json_agg(json_build_object('id', x.user_id, 'name', x.name,
        'answered', exists(select 1 from public.room_answers a where a.code = x.code and a.round = r.round and a.idx = r.idx and a.user_id = x.user_id),
        'away', x.seen < now() - interval '20 seconds') order by x.joined_at), '[]')
      from public.room_players x where x.code = p_code and not x.kicked),
    'answers', (select coalesce(json_agg(json_build_object('u', a.user_id, 'i', a.idx, 'a', a.answer)), '[]')
      from public.room_answers a where a.code = p_code and a.round = r.round
        and (a.idx < r.idx or shut or a.user_id = auth.uid())));
end $$;

create or replace function public.gt_answer(p_code text, p_answer text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms where code = p_code;
  if r is null or r.state <> 'q' then raise exception 'ingen åpne spørsmål'; end if;
  if now() > r.deadline + interval '1 second' then raise exception 'tiden er ute'; end if;
  if not exists(select 1 from public.room_players where code = p_code and user_id = auth.uid() and not kicked) then raise exception 'ikke med i rommet'; end if;
  insert into public.room_answers(code, round, idx, user_id, answer) values (p_code, r.round, r.idx, auth.uid(), left(trim(p_answer), 80))
  on conflict do nothing;  -- svaret låses ved første innsending
  return true;
end $$;

-- Vertens kontroller. 'claim' kan brukes av alle i rommet når verten har vært borte i 20 sekunder.
create or replace function public.gt_ctl(p_code text, p_action text, p_user uuid default null, p_theme text default null, p_lvl text default null, p_label text default null, p_qids jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms where code = p_code for update;
  if r is null then raise exception 'rommet finnes ikke'; end if;
  if p_action = 'claim' then
    if r.host_seen >= now() - interval '20 seconds' then raise exception 'verten er fortsatt til stede'; end if;
    if not exists(select 1 from public.room_players where code = p_code and user_id = auth.uid() and not kicked) then raise exception 'ikke med i rommet'; end if;
    update public.rooms set host = auth.uid(), host_seen = now() where code = p_code; return;
  end if;
  if r.host <> auth.uid() then raise exception 'bare verten kan gjøre dette'; end if;
  if p_action = 'settings' and r.state = 'lobby' then
    if jsonb_array_length(p_qids) not between 1 and 15 then raise exception 'ugyldig antall spørsmål'; end if;
    update public.rooms set theme = p_theme, lvl = p_lvl, label = left(p_label, 80), qids = p_qids where code = p_code;
  elsif p_action = 'start' and r.state = 'lobby' then
    update public.rooms set state = 'q', idx = 0, open = false, deadline = now() + interval '30.5 seconds' where code = p_code;
  elsif p_action = 'next' and r.state = 'q' and now() > r.deadline + interval '1 second' then
    if r.idx + 1 >= jsonb_array_length(r.qids) then update public.rooms set state = 'done' where code = p_code;
    else update public.rooms set idx = r.idx + 1, deadline = now() + interval '30.5 seconds' where code = p_code; end if;
  elsif p_action = 'kick' and r.state = 'lobby' and p_user <> r.host then
    update public.room_players set kicked = true where code = p_code and user_id = p_user;
  elsif p_action in ('open', 'lock') then
    update public.rooms set open = (p_action = 'open') where code = p_code;
  elsif p_action = 'again' and r.state = 'done' then
    update public.rooms set state = 'lobby', idx = -1, round = r.round + 1, deadline = null where code = p_code;
  elsif p_action = 'end' then
    update public.rooms set state = 'closed' where code = p_code;
  else raise exception 'ugyldig handling nå'; end if;
end $$;

revoke execute on function public.gt_create, public.gt_join, public.gt_state, public.gt_answer, public.gt_ctl from public, anon;
grant execute on function public.gt_create, public.gt_join, public.gt_state, public.gt_answer, public.gt_ctl to authenticated;
-- Graveteam v2: verten er programleder og svarer ikke. Svarene avsløres så snart alle aktive spillere har svart, eller når tiden er ute.
-- Et spørsmål er stengt når tiden (+1 s) er ute, eller når alle aktive deltakere (ikke verten, ikke borte i 20 s) har svart.
create or replace function public.gt_shut(r public.rooms)
returns boolean language sql stable security definer set search_path = '' as $$
  select r.state <> 'q' or now() > r.deadline + interval '1 second'
    or (exists(select 1 from public.room_answers a where a.code = r.code and a.round = r.round and a.idx = r.idx)
        and not exists(select 1 from public.room_players x
          where x.code = r.code and not x.kicked and x.user_id <> r.host and x.seen >= now() - interval '20 seconds'
            and not exists(select 1 from public.room_answers a where a.code = r.code and a.round = r.round and a.idx = r.idx and a.user_id = x.user_id)));
$$;
revoke execute on function public.gt_shut(public.rooms) from public, anon, authenticated;

create or replace function public.gt_state(p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare r public.rooms; p public.room_players; shut boolean;
begin
  select * into r from public.rooms where code = p_code;
  if r is null then return json_build_object('gone', true); end if;
  select * into p from public.room_players where code = p_code and user_id = auth.uid();
  if p.user_id is null then return json_build_object('notin', true, 'state', r.state); end if;
  if p.kicked then return json_build_object('kicked', true); end if;
  update public.room_players set seen = now() where code = p_code and user_id = auth.uid();
  if r.host = auth.uid() then update public.rooms set host_seen = now() where code = p_code; end if;
  shut := public.gt_shut(r);
  return json_build_object(
    'code', r.code, 'state', r.state, 'idx', r.idx, 'round', r.round, 'theme', r.theme, 'lvl', r.lvl, 'label', r.label,
    'qids', r.qids, 'deadline', r.deadline, 'shut', shut, 'open', r.open, 'now', now(), 'me', auth.uid(), 'host', r.host,
    'host_name', (select name from public.room_players where code = p_code and user_id = r.host),
    'host_away', r.host_seen < now() - interval '20 seconds',
    'players', (select coalesce(json_agg(json_build_object('id', x.user_id, 'name', x.name,
        'answered', exists(select 1 from public.room_answers a where a.code = x.code and a.round = r.round and a.idx = r.idx and a.user_id = x.user_id),
        'away', x.seen < now() - interval '20 seconds') order by x.joined_at), '[]')
      from public.room_players x where x.code = p_code and not x.kicked and x.user_id <> r.host),
    'answers', (select coalesce(json_agg(json_build_object('u', a.user_id, 'i', a.idx, 'a', a.answer)), '[]')
      from public.room_answers a where a.code = p_code and a.round = r.round
        and (a.idx < r.idx or shut or a.user_id = auth.uid())));
end $$;

create or replace function public.gt_answer(p_code text, p_answer text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms where code = p_code;
  if r is null or r.state <> 'q' then raise exception 'ingen åpne spørsmål'; end if;
  if r.host = auth.uid() then raise exception 'verten svarer ikke'; end if;
  if public.gt_shut(r) then raise exception 'tiden er ute'; end if;
  if not exists(select 1 from public.room_players where code = p_code and user_id = auth.uid() and not kicked) then raise exception 'ikke med i rommet'; end if;
  insert into public.room_answers(code, round, idx, user_id, answer) values (p_code, r.round, r.idx, auth.uid(), left(trim(p_answer), 80))
  on conflict do nothing;
  return true;
end $$;

create or replace function public.gt_ctl(p_code text, p_action text, p_user uuid default null, p_theme text default null, p_lvl text default null, p_label text default null, p_qids jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms where code = p_code for update;
  if r is null then raise exception 'rommet finnes ikke'; end if;
  if p_action = 'claim' then
    if r.host_seen >= now() - interval '20 seconds' then raise exception 'verten er fortsatt til stede'; end if;
    if not exists(select 1 from public.room_players where code = p_code and user_id = auth.uid() and not kicked) then raise exception 'ikke med i rommet'; end if;
    update public.rooms set host = auth.uid(), host_seen = now() where code = p_code; return;
  end if;
  if r.host <> auth.uid() then raise exception 'bare verten kan gjøre dette'; end if;
  if p_action = 'settings' and r.state = 'lobby' then
    if jsonb_array_length(p_qids) not between 1 and 15 then raise exception 'ugyldig antall spørsmål'; end if;
    update public.rooms set theme = p_theme, lvl = p_lvl, label = left(p_label, 80), qids = p_qids where code = p_code;
  elsif p_action = 'start' and r.state = 'lobby' then
    if not exists(select 1 from public.room_players where code = p_code and not kicked and user_id <> r.host) then raise exception 'ingen gravere i rommet'; end if;
    update public.rooms set state = 'q', idx = 0, open = false, deadline = now() + interval '30.5 seconds' where code = p_code;
  elsif p_action = 'next' and r.state = 'q' and public.gt_shut(r) then
    if r.idx + 1 >= jsonb_array_length(r.qids) then update public.rooms set state = 'done' where code = p_code;
    else update public.rooms set idx = r.idx + 1, deadline = now() + interval '30.5 seconds' where code = p_code; end if;
  elsif p_action = 'kick' and r.state = 'lobby' and p_user <> r.host then
    update public.room_players set kicked = true where code = p_code and user_id = p_user;
  elsif p_action in ('open', 'lock') then
    update public.rooms set open = (p_action = 'open') where code = p_code;
  elsif p_action = 'again' and r.state = 'done' then
    update public.rooms set state = 'lobby', idx = -1, round = r.round + 1, deadline = null where code = p_code;
  elsif p_action = 'end' then
    update public.rooms set state = 'closed' where code = p_code;
  else raise exception 'ugyldig handling nå'; end if;
end $$;
