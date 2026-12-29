-- Samme poeng som Dypdykk (100/200/400/1000, maks 5000) fra og med 30.12.2026, og svarforslag til administratoren.
-- Ingen gamle rader endres: runder til og med 29.12 beholder poengene og maksgrensen (2500) de ble spilt med.
-- Kjøres før index.html med de nye poengene legges ut. Alt skjer i én transaksjon og kan kjøres på nytt.
begin;
set local lock_timeout = '4s';

-- Maks poengsum for en dag. Samme dato som NYSKALA i index.html
create or replace function public.td_max(p_day date) returns int language sql immutable set search_path = '' as $$
  select case when p_day >= date '2026-12-30' then 5000 else 2500 end $$;
revoke all on function public.td_max(date) from public, anon, authenticated;

alter table public.results drop constraint results_total_check, add constraint results_total_check check (total between 0 and 5000);
alter table public.theme_results drop constraint theme_results_total_check, add constraint theme_results_total_check check (total between 0 and 5000);
alter table public.duel_answers drop constraint duel_answers_pts_check, add constraint duel_answers_pts_check check (pts in (50,100,150,200,300,400,500,1000));

-- Bytter bare grensene i funksjonene som ligger i databasen; eiere, rettigheter og resten beholdes
do $m$
declare x record; f text; ny text;
begin
  for x in select * from (values
    ('submit_result', '2500', 'public.td_max(p_day)'),
    ('board', '2500', 'public.td_max(r.day)'),
    ('review_queue', '2500', 'public.td_max(r.day)'),
    ('review', '2500', 'public.td_max(day)'),
    ('submit_theme', '2500', 'public.td_max((now() at time zone ''Europe/Oslo'')::date)'),
    ('theme_board', '2500', 'public.td_max(r.day)'),
    ('du_answer', '(50,150,300,500)', '(50,100,150,200,300,400,500,1000)')) v(navn, fra, til)
  loop
    select pg_get_functiondef(oid) into strict f from pg_proc where pronamespace = 'public'::regnamespace and proname = x.navn;
    ny := replace(f, x.fra, x.til);
    if position(x.til in ny) = 0 then raise exception 'Ukjent innhold i %', x.navn; end if;
    if ny <> f then execute ny; end if;
  end loop;
end $m$;

-- Svarforslag fra spillerne. Tabellen er lukket; spillere kan bare legge til, og bare administratoren kan lese
create table if not exists public.suggestions(
  id bigint generated always as identity primary key,
  user_id uuid references auth.users on delete set null,
  qid text not null check (char_length(qid) between 1 and 40),
  question text not null check (char_length(question) <= 200),
  answer text not null check (char_length(answer) between 1 and 200),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique(user_id, qid, answer)
);
alter table public.suggestions enable row level security;
revoke all on public.suggestions from public, anon, authenticated;

create or replace function public.suggest(p_qid text, p_question text, p_answer text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'ikke innlogget'; end if;
  if coalesce(btrim(p_answer), '') = '' then return false; end if;
  if (select count(*) from public.suggestions where user_id = auth.uid() and created_at > now() - interval '1 day') >= 60 then return false; end if;
  insert into public.suggestions(user_id, qid, question, answer) values (auth.uid(), left(p_qid, 40), left(p_question, 200), left(btrim(p_answer), 200))
  on conflict do nothing;
  return true;
end $$;

create or replace function public.suggestion_list()
returns table(qid text, question text, answer text, players bigint, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.qid, max(s.question), min(s.answer), count(*), max(s.created_at) from public.suggestions s
  where public.is_admin() and not s.done group by s.qid, lower(s.answer) order by 4 desc, 5 desc limit 500 $$;

create or replace function public.suggestion_done(p_qid text, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() is not true then raise exception 'bare administrator'; end if;
  update public.suggestions set done = true where qid = p_qid and lower(answer) = lower(p_answer);
end $$;
revoke all on function public.suggest(text, text, text), public.suggestion_list(), public.suggestion_done(text, text) from public, anon;
grant execute on function public.suggest(text, text, text), public.suggestion_list(), public.suggestion_done(text, text) to authenticated;
notify pgrst, 'reload schema';
commit;
-- Kontroll: skal vise 2500, 5000, 7 og 0
select public.td_max('2026-12-29') as gammel, public.td_max('2026-12-30') as ny,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('submit_result','board','review_queue','review','submit_theme','theme_board','du_answer')
     and (prosrc like '%td_max%' or prosrc like '%400,500,1000%')) as endret,
  (select count(*) from public.suggestions) as forslag;
