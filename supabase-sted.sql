-- Omtrentlig sted for besøk. IP-adressen slås opp her i databasen og lagres aldri; bare en teller per sted og dag blir igjen.
-- Stedene kommer fra IP to City Lite av DB-IP (https://db-ip.com, CC BY 4.0), bare Norge. geo_places og geo_net fylles egne steder.
create table if not exists public.geo_places (id int primary key, name text not null unique, lat real not null, lon real not null);
create table if not exists public.geo_net (lo inet primary key, hi inet not null, place int not null references public.geo_places);
create table if not exists public.visit_places (
  site text not null check (site in ('tidsdykk', 'dypdykk')),
  day date not null,
  place text not null,          -- stedsnavn, '#SE' (land), '#NO' (Norge, ukjent sted) eller '#?' (ukjent)
  n int not null default 0,
  primary key (site, day, place)
);
alter table public.geo_places enable row level security;
alter table public.geo_net enable row level security;
alter table public.visit_places enable row level security;
revoke all on public.geo_places, public.geo_net, public.visit_places from anon, authenticated;

create or replace function public.geo_place(p_ip inet, p_country text default null)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    -- Fornebu er Telenors hovedkontor, ikke der kundene bor
    (select case when p.name = 'Fornebu' then '#NO' else p.name end
       from (select * from public.geo_net where lo <= p_ip order by lo desc limit 1) g
       join public.geo_places p on p.id = g.place where g.hi >= p_ip),
    case when p_country ~ '^[A-Z]{2}$' and p_country not in ('XX', 'T1') then '#' || p_country else '#?' end)
$$;
revoke execute on function public.geo_place(inet, text) from public, anon, authenticated;

create or replace function public.visit(p_site text, p_last date default null)
returns date language plpgsql security definer set search_path = '' as $$
declare t date := (now() at time zone 'Europe/Oslo')::date; h json; s text;
begin
  insert into public.visits as v (site, period, start, n)
    select p_site, p, date_trunc(p, t::timestamp)::date, 1 from unnest(array['day', 'week', 'month']) p
    where p_last is null or p_last < date_trunc(p, t::timestamp)::date
  on conflict (site, period, start) do update set n = v.n + 1;
  if p_last is null or p_last < t then
    begin
      h := current_setting('request.headers', true)::json;
      s := public.geo_place(coalesce(h->>'cf-connecting-ip', trim(split_part(h->>'x-forwarded-for', ',', 1)))::inet, h->>'cf-ipcountry');
    exception when others then s := '#?'; end;   -- stedet skal aldri stoppe tellingen
    insert into public.visit_places as v (site, day, place, n) values (p_site, t, coalesce(s, '#?'), 1)
      on conflict (site, day, place) do update set n = v.n + 1;
  end if;
  return t;
end $$;

-- Siste 30 dager. Steder med under 5 besøk slås sammen, så ingen enkeltperson kan kjennes igjen
create or replace function public.visit_map()
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Ingen tilgang' using errcode = '42501'; end if;
  return (with s as (select site, place, sum(n) n from public.visit_places
                      where day > (now() at time zone 'Europe/Oslo')::date - 30 group by 1, 2),
    k as (select site, case when n < 5 then '#annet' else place end place, sum(n) n from s group by 1, 2)
    select coalesce(json_agg(json_build_object('site', k.site, 'place', k.place, 'n', k.n, 'lat', p.lat, 'lon', p.lon) order by k.n desc), '[]')
    from k left join public.geo_places p on p.name = k.place);
end $$;
revoke execute on function public.visit_map() from public, anon, authenticated;
grant execute on function public.visit_map() to authenticated;
