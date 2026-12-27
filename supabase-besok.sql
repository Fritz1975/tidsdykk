-- NB: visit() er senere utvidet i supabase-sted.sql. Kjør den filen etter denne.
-- Besøksstatistikk for Tidsdykk og Dypdykk. Bare antall lagres: ingen bruker-id, IP-adresse eller nettleserinfo.
-- Nettleseren husker datoen for forrige talte besøk og sender den med; serveren avgjør om det er et nytt besøk i dag, denne uken og denne måneden.
-- shortcut: hvem som helst kan kalle visit() og blåse opp tallene; bytt til en ekte statistikktjeneste hvis det skjer.
create table if not exists public.visits(
  site text not null check (site in ('tidsdykk', 'dypdykk')),
  period text not null check (period in ('day', 'week', 'month')),
  start date not null,
  n int not null default 0,
  primary key (site, period, start)
);
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;

create or replace function public.visit(p_site text, p_last date default null)
returns date language plpgsql security definer set search_path = '' as $$
declare t date := (now() at time zone 'Europe/Oslo')::date;
begin
  insert into public.visits as v (site, period, start, n)
    select p_site, p, date_trunc(p, t::timestamp)::date, 1 from unnest(array['day', 'week', 'month']) p
    where p_last is null or p_last < date_trunc(p, t::timestamp)::date
  on conflict (site, period, start) do update set n = v.n + 1;
  return t;
end $$;

create or replace function public.visit_stats()
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Ingen tilgang' using errcode = '42501'; end if;
  return (select coalesce(json_agg(json_build_object('site', site, 'period', period, 'start', start, 'n', n) order by start desc), '[]')
    from public.visits where start > current_date - case period when 'day' then 31 when 'week' then 84 else 366 end);
end $$;
revoke execute on function public.visit(text, date), public.visit_stats() from public, anon, authenticated;
grant execute on function public.visit(text, date) to anon, authenticated;
grant execute on function public.visit_stats() to authenticated;
