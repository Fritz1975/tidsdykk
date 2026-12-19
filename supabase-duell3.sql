-- Graveduell 2.0: tre runder med hvert sitt spørsmål (qids), 15 sekunder per tur, poengene følger med alle rundene.
-- Rettferdig rundeslutt: går den som startet runden tom for tid, får motstanderen én siste tur. Går den andre tom, er runden over.
-- Runde 1: tilfeldig start. Runde 2: den andre starter. Runde 3: tilfeldig. 3 sekunders lesetid før første tur i hver runde.
-- Uavgjort etter tre runder: winner er null og reason 'lik' – ingen vinner trekkes tilfeldig. Kan kjøres flere ganger, etter supabase.sql.
alter table public.duels add column if not exists qids text[] not null default '{}';
alter table public.duels add column if not exists rq int not null default 1;
alter table public.duels add column if not exists starter uuid;
alter table public.duels add column if not exists s1 uuid;
alter table public.duels add column if not exists last_turn boolean not null default false;
alter table public.duels add column if not exists next_at timestamptz;
alter table public.duels drop constraint if exists duels_state_check;
alter table public.duels add constraint duels_state_check check (state in ('lobby','play','pause','done','closed'));
alter table public.duel_answers add column if not exists rq int not null default 1;
alter table public.duel_answers drop constraint if exists duel_answers_code_round_key_key;
alter table public.duel_answers drop constraint if exists duel_answers_code_round_rq_key_key;
alter table public.duel_answers add constraint duel_answers_code_round_rq_key_key unique (code, round, rq, key);

-- Gyldige spørsmålslister: tre ulike id-er, korte.
create or replace function public.du_okq(p text[]) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(array_length(p, 1), 0) = 3 and (select count(distinct x) from unnest(p) x) = 3 and not exists (select 1 from unnest(p) x where char_length(x) > 40) $$;

-- Runden er over: pause før neste runde, eller slutt med vinner etter samlede poeng.
create or replace function public.du_endround(p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare d public.duels; pa int; pb int;
begin
  select * into d from public.duels where code = p_code;
  if d.rq < 3 then update public.duels set state = 'pause', next_at = now() + interval '6 seconds', turn = null where code = p_code; return; end if;
  select coalesce(sum(pts) filter (where user_id = d.a), 0), coalesce(sum(pts) filter (where user_id = d.b), 0) into pa, pb
    from public.duel_answers where code = p_code and round = d.round;
  update public.duels set state = 'done', next_at = null, turn = null,
    winner = case when pa > pb then d.a when pb > pa then d.b else null end, reason = case when pa = pb then 'lik' else 'poeng' end
  where code = p_code;
end $$;

-- Tid ute og rundebytter. Kalles fra state og answer, så begge enheter får samme utfall.
create or replace function public.du_settle(p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.duels; st uuid;
begin
  select * into d from public.duels where code = p_code for update;
  if d is null then return; end if;
  if d.state = 'play' and now() > d.deadline + interval '300 milliseconds' then
    if d.turn = d.starter and not d.last_turn then
      update public.duels set turn = case when d.turn = d.a then d.b else d.a end, last_turn = true, deadline = now() + interval '15.4 seconds' where code = p_code;
    else perform public.du_endround(p_code); end if;
  elsif d.state = 'pause' and now() > d.next_at then
    st := case when d.rq + 1 = 2 then (case when d.s1 = d.a then d.b else d.a end) when random() < .5 then d.a else d.b end;
    update public.duels set rq = d.rq + 1, starter = st, turn = st, last_turn = false, state = 'play', next_at = null,
      deadline = now() + interval '18.4 seconds' where code = p_code;   -- 3 sekunders lesetid
  end if;
end $$;

drop function if exists public.du_create(text, text, text);
create or replace function public.du_create(p_cat text, p_label text, p_name text, p_qids text[] default null)
returns text language plpgsql security definer set search_path = '' as $$
declare c text; al text := 'ACDEFHJKLMNPRTUVWXY34679'; i int;
begin
  if auth.uid() is null then raise exception 'ikke innlogget'; end if;
  if p_qids is not null and not public.du_okq(p_qids) then raise exception 'ugyldige spørsmål'; end if;
  delete from public.duels where created_at < now() - interval '24 hours';
  loop
    c := ''; for i in 1..5 loop c := c || substr(al, 1 + floor(random() * length(al))::int, 1); end loop;
    exit when not exists(select 1 from public.duels where code = c) and not exists(select 1 from public.rooms where code = c);
  end loop;
  insert into public.duels(code, a, a_name, cat, cat_label, qids) values (c, auth.uid(), left(trim(p_name), 20), left(p_cat, 30), left(p_label, 80), coalesce(p_qids, '{}'));
  return c;
end $$;

create or replace function public.du_state(p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare d public.duels; me uuid := auth.uid();
begin
  perform public.du_settle(p_code);
  select * into d from public.duels where code = p_code;
  if d is null then return json_build_object('gone', true); end if;
  if me is distinct from d.a and me is distinct from d.b then return json_build_object('notin', true, 'state', d.state, 'full', d.b is not null); end if;
  if me = d.a then update public.duels set a_seen = now() where code = p_code; else update public.duels set b_seen = now() where code = p_code; end if;
  return json_build_object('code', d.code, 'state', d.state, 'round', d.round, 'cat', d.cat, 'label', d.cat_label,
    'qids', d.qids, 'rq', d.rq, 'starter', d.starter, 'last_turn', d.last_turn, 'next_at', d.next_at,
    'me', me, 'a', d.a, 'b', d.b, 'a_name', d.a_name, 'b_name', d.b_name, 'ready_a', d.ready_a, 'ready_b', d.ready_b,
    'turn', d.turn, 'deadline', d.deadline, 'now', now(), 'winner', d.winner, 'reason', d.reason,
    'a_away', d.a_seen < now() - interval '15 seconds', 'b_away', d.b is not null and d.b_seen < now() - interval '15 seconds',
    'answers', (select coalesce(json_agg(json_build_object('n', x.n, 'r', x.rq, 'u', x.user_id, 'k', x.key, 't', x.answer, 'p', x.pts) order by x.n), '[]')
      from public.duel_answers x where x.code = p_code and x.round = d.round));
end $$;

-- Ett godkjent svar. p_n er antall svar klienten har sett: et dobbeltklikk eller gjentatt sending har feil p_n og avvises uten å telle.
create or replace function public.du_answer(p_code text, p_n int, p_key text, p_answer text, p_pts int)
returns json language plpgsql security definer set search_path = '' as $$
declare d public.duels; c int;
begin
  perform public.du_settle(p_code);
  select * into d from public.duels where code = p_code for update;
  if d is null or d.state <> 'play' then return json_build_object('err', 'over'); end if;
  if d.turn is distinct from auth.uid() then return json_build_object('err', 'ikke din tur'); end if;
  if now() < d.deadline - interval '15.4 seconds' then return json_build_object('err', 'ikke startet'); end if;
  select count(*) into c from public.duel_answers where code = p_code and round = d.round;
  if p_n <> c then return json_build_object('err', 'dobbel'); end if;
  if exists(select 1 from public.duel_answers where code = p_code and round = d.round and rq = d.rq and key = lower(trim(p_key))) then
    return json_build_object('err', 'brukt'); end if;
  if p_pts not in (50,150,300,500) then raise exception 'ugyldige poeng'; end if;
  insert into public.duel_answers(code, round, rq, n, user_id, key, answer, pts) values (p_code, d.round, d.rq, c, auth.uid(), lower(trim(p_key)), left(trim(p_answer), 80), p_pts);
  if d.last_turn then perform public.du_endround(p_code);
  else update public.duels set turn = case when d.turn = d.a then d.b else d.a end, deadline = now() + interval '15.4 seconds' where code = p_code; end if;
  return json_build_object('ok', true, 'n', c);
end $$;

-- ready: jeg godtar spørsmålene og er klar (begge klare = start). cat: bytt kategori og spørsmål i lobbyen (nullstiller klar).
-- again: tilbake til lobbyen etter en duell, med nye spørsmål. leave: forlat (motstanderen vinner på walkover).
drop function if exists public.du_ctl(text, text, text, text);
create or replace function public.du_ctl(p_code text, p_action text, p_cat text default null, p_label text default null, p_qids text[] default null)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.duels; me uuid := auth.uid(); s uuid;
begin
  select * into d from public.duels where code = p_code for update;
  if d is null then raise exception 'duellen finnes ikke'; end if;
  if me is distinct from d.a and me is distinct from d.b then raise exception 'ikke med i duellen'; end if;
  if p_qids is not null and not public.du_okq(p_qids) then raise exception 'ugyldige spørsmål'; end if;
  if p_action = 'cat' and d.state = 'lobby' then
    update public.duels set cat = coalesce(left(p_cat, 30), cat), cat_label = coalesce(left(p_label, 80), cat_label), qids = coalesce(p_qids, qids), ready_a = false, ready_b = false where code = p_code;
  elsif p_action = 'ready' and d.state = 'lobby' then
    if not public.du_okq(d.qids) then raise exception 'velg spørsmål først'; end if;
    if me = d.a then update public.duels set ready_a = true where code = p_code returning * into d;
    else update public.duels set ready_b = true where code = p_code returning * into d; end if;
    if d.ready_a and d.ready_b and d.b is not null then
      delete from public.duel_answers where code = p_code and round = d.round;
      s := case when random() < .5 then d.a else d.b end;
      update public.duels set state = 'play', winner = null, reason = null, rq = 1, s1 = s, starter = s, turn = s, last_turn = false, next_at = null,
        deadline = now() + interval '18.4 seconds'   -- 3 sekunders lesetid før første tur
      where code = p_code;
    end if;
  elsif p_action = 'again' and d.state = 'done' then
    update public.duels set state = 'lobby', round = d.round + 1, rq = 1, ready_a = false, ready_b = false, turn = null, deadline = null, last_turn = false,
      qids = coalesce(p_qids, qids), cat = coalesce(left(p_cat, 30), cat), cat_label = coalesce(left(p_label, 80), cat_label) where code = p_code;
  elsif p_action = 'leave' then
    if d.state in ('play', 'pause') then
      update public.duels set state = 'done', winner = case when me = d.a then d.b else d.a end, reason = 'forlot', turn = null where code = p_code;
    elsif me = d.a then update public.duels set state = 'closed' where code = p_code;
    elsif d.state = 'lobby' then update public.duels set b = null, b_name = null, ready_a = false, ready_b = false where code = p_code;
    end if;
  else raise exception 'ugyldig handling nå'; end if;
end $$;

revoke execute on function public.du_endround(text), public.du_okq(text[]), public.du_settle(text) from public, anon, authenticated;
revoke execute on function public.du_create(text, text, text, text[]), public.du_state(text), public.du_answer(text, int, text, text, int), public.du_ctl(text, text, text, text, text[]) from public, anon;
grant execute on function public.du_create(text, text, text, text[]), public.du_join(text, text), public.du_state(text), public.du_answer(text, int, text, text, int), public.du_ctl(text, text, text, text, text[]) to authenticated;
