-- v1001 · Charles 04.12.2026 (Bild freigegeben): „Mitfahrt gesucht“ für Auswärtstermine.
-- Wer nicht fahren kann, sucht eine Mitfahrt für sein Kind. Alle Familien mit Zusage sehen die Anfrage oben unter „Für euch“
-- und bekommen eine Push-Nachricht; „Ja, ich nehme mit“ trägt das Kind beim Fahrer ein, „Nein“ blendet nur beim eigenen Konto aus.
-- Abholadresse: freiwillig einmal im Elternprofil (eltern_angaben.abholadresse), bei der Anfrage vorbelegt und änderbar.
-- Die Adresse sieht nur die suchende Familie, die Familie, die „Ja“ sagt, und das Trainerteam – alle anderen nur PLZ und Ort.
--
-- 1) rueckmeldungen.carpool_status kennt zusätzlich 'sucht'
-- 2) eltern_angaben.abholadresse (eigene Zeile, Trainer lesen wie bisher)
-- 3) mitfahrt_anfrage: je Termin und Kind eine Anfrage mit Adresse. Kein direkter Zugriff für Eltern – nur über die RPCs unten.
--    mitfahrt_nein: wer „Nein“ getippt hat (nur das eigene Konto)
-- 4) RPCs: mitfahrt_suchen, mitfahrt_liste, mitfahrt_annehmen, mitfahrt_abgeben (Fahrer: „Doch nicht“), mitfahrt_zurueckziehen
-- 5) Push über push_warteschlange (rufe-push holt sie alle 5 Minuten ab, die Ruhezeit gilt). Der Text nennt Kind und Termin,
--    nie die Adresse.
-- 6) Aufräumen: Anfragen samt Adresse werden am Tag nach dem Termin gelöscht (pg_cron).

-- 1)
alter table public.rueckmeldungen drop constraint if exists rueckmeldungen_carpool_status_check;
alter table public.rueckmeldungen add constraint rueckmeldungen_carpool_status_check
  check (carpool_status = any (array['none','driver','passenger','sucht']));

-- 2)
alter table public.eltern_angaben add column if not exists abholadresse text;
alter table public.eltern_angaben drop constraint if exists eltern_angaben_abholadresse_check;
alter table public.eltern_angaben add constraint eltern_angaben_abholadresse_check check (abholadresse is null or length(abholadresse) <= 160);

-- 3)
create table if not exists public.mitfahrt_anfrage (
  id                bigint generated always as identity primary key,
  termin_id         bigint not null references public.termine(id) on delete cascade,
  spieler_id        bigint not null references public.kader(id) on delete cascade,
  erstellt_von      uuid not null default auth.uid(),
  adresse           text not null check (length(adresse) between 3 and 160),
  hinweis           text check (hinweis is null or length(hinweis) <= 120),
  fahrer_user       uuid,
  fahrer_spieler_id bigint references public.kader(id) on delete set null,
  angenommen_am     timestamptz,
  created_at        timestamptz not null default now(),
  unique (termin_id, spieler_id)
);
comment on table public.mitfahrt_anfrage is 'v1001: Mitfahrt gesucht je Termin und Kind. Adresse nur über mitfahrt_liste für Familie, Fahrer und Trainer. Löschung am Tag nach dem Termin.';
alter table public.mitfahrt_anfrage enable row level security;
revoke all on public.mitfahrt_anfrage from anon, authenticated;
grant select on public.mitfahrt_anfrage to authenticated;
drop policy if exists mfa_trainer_lesen on public.mitfahrt_anfrage;
create policy mfa_trainer_lesen on public.mitfahrt_anfrage for select using (public.is_trainer() and public.sitzung_gueltig());

create table if not exists public.mitfahrt_nein (
  anfrage_id bigint not null references public.mitfahrt_anfrage(id) on delete cascade,
  user_id    uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (anfrage_id, user_id)
);
alter table public.mitfahrt_nein enable row level security;
revoke all on public.mitfahrt_nein from anon, authenticated;
grant select, insert, delete on public.mitfahrt_nein to authenticated;
drop policy if exists mfn_selbst on public.mitfahrt_nein;
create policy mfn_selbst on public.mitfahrt_nein for all
  using (user_id = (select auth.uid()) and public.sitzung_gueltig())
  with check (user_id = (select auth.uid()) and public.sitzung_gueltig());

-- Hilfen (nur intern)
create or replace function public._mf_familie(p_spieler bigint) returns setof uuid
language sql stable security definer set search_path to 'public' as $$
  select distinct u.id from auth.users u join public.eltern_kinder e on lower(e.email) = lower(u.email) where e.spieler_id = p_spieler;
$$;
create or replace function public._mf_push(p_uids uuid[], p_tag text, p_title text, p_body text) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.push_warteschlange(user_id, tag, payload)
  select distinct u, p_tag, jsonb_build_object('title', p_title, 'body', p_body, 'url', './eltern/', 'tag', p_tag)
    from unnest(p_uids) u
   where u is not null and exists(select 1 from public.push_subscriptions s where s.user_id = u)
  on conflict (user_id, tag) do update set payload = excluded.payload, erstellt_am = now();
$$;
create or replace function public._mf_termin_text(p_termin bigint) returns text
language sql stable security definer set search_path to 'public' as $$
  select '„' || coalesce(nullif(btrim(t.titel), ''), nullif(btrim(t.gegner), ''), 'Auswärtsspiel') || '“ am '
         || to_char(t.datum::date, 'DD.MM.') from public.termine t where t.id = p_termin;
$$;
revoke all on function public._mf_familie(bigint) from public, anon, authenticated;
revoke all on function public._mf_push(uuid[], text, text, text) from public, anon, authenticated;
revoke all on function public._mf_termin_text(bigint) from public, anon, authenticated;

-- 4a) Mitfahrt suchen
create or replace function public.mitfahrt_suchen(p_termin bigint, p_spieler bigint, p_adresse text, p_hinweis text default null)
returns bigint language plpgsql security definer set search_path to 'public' as $$
declare
  t public.termine; v_id bigint; v_st text; v_cp text; v_kind text;
  v_adr text := nullif(btrim(coalesce(p_adresse, '')), '');
  v_hw  text := nullif(btrim(coalesce(p_hinweis, '')), '');
begin
  if not public.sitzung_gueltig() or not (public.is_parent_of(p_spieler) or public.is_trainer()) then raise exception 'nicht_erlaubt'; end if;
  select * into t from public.termine where id = p_termin;
  if t.id is null or t.typ not in ('spiel', 'turnier') or t.heim is distinct from false then raise exception 'kein_auswaertstermin'; end if;
  if t.datum < to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD') then raise exception 'vorbei'; end if;
  if coalesce(t.platz_status, '') = 'abgesagt' then raise exception 'abgesagt'; end if;
  if v_adr is null or length(v_adr) < 3 or length(v_adr) > 160 then raise exception 'adresse'; end if;
  if v_hw is not null and length(v_hw) > 120 then raise exception 'hinweis'; end if;
  select status, carpool_status into v_st, v_cp from public.rueckmeldungen where termin_id = p_termin and spieler_id = p_spieler;
  if v_st in ('abgesagt', 'krank') then raise exception 'nicht_zugesagt'; end if;
  if v_cp = 'driver' then raise exception 'faehrt_selbst'; end if;
  insert into public.rueckmeldungen(termin_id, spieler_id, status, carpool_status)
       values (p_termin, p_spieler, 'zugesagt', 'sucht')
  on conflict (termin_id, spieler_id) do update
       set carpool_status = 'sucht', carpool_driver_spieler_id = null, carpool_seats = null, carpool_area = null, carpool_note = null;
  insert into public.mitfahrt_anfrage(termin_id, spieler_id, erstellt_von, adresse, hinweis)
       values (p_termin, p_spieler, auth.uid(), v_adr, v_hw)
  on conflict (termin_id, spieler_id) do update
       set adresse = excluded.adresse, hinweis = excluded.hinweis, erstellt_von = excluded.erstellt_von,
           fahrer_user = null, fahrer_spieler_id = null, angenommen_am = null, created_at = now()
  returning id into v_id;
  delete from public.mitfahrt_nein where anfrage_id = v_id;
  select name into v_kind from public.kader where id = p_spieler;
  perform public._mf_push(array(
      select f from public.rueckmeldungen r, lateral public._mf_familie(r.spieler_id) f
       where r.termin_id = p_termin and r.status = 'zugesagt' and r.spieler_id <> p_spieler
         and f not in (select public._mf_familie(p_spieler)) and f <> auth.uid()),
    'mitfahrt-' || v_id, '🚗 Mitfahrt gesucht',
    coalesce(v_kind, 'Ein Kind') || ' sucht eine Mitfahrt zu ' || public._mf_termin_text(p_termin) || ' – kannst du mitnehmen?');
  return v_id;
end $$;

-- 4b) Liste für die Karten: Anfragen und Stand je Termin. Adresse nur für Familie, Fahrer, Trainer.
create or replace function public.mitfahrt_liste(p_termine bigint[])
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_ich text := lower(coalesce(auth.jwt() ->> 'email', '')); v_tr boolean := public.is_trainer();
begin
  if not public.sitzung_gueltig() or not public.darf_rufen() then return null; end if;
  return jsonb_build_object(
    'anfragen', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'termin_id', a.termin_id, 'spieler_id', a.spieler_id, 'kind', k.name,
        'ort_kurz', (regexp_match(a.adresse, '(\d{5}\s+[^,;]+)'))[1],
        'hinweis', a.hinweis, 'offen', a.fahrer_user is null, 'fahrer_kind', fk.name,
        'eigene', x.eigene, 'ich_fahrer', a.fahrer_user = auth.uid(),
        'nein', exists(select 1 from public.mitfahrt_nein n where n.anfrage_id = a.id and n.user_id = auth.uid()),
        'kann', a.fahrer_user is null and not x.eigene and exists(
                  select 1 from public.rueckmeldungen r join public.eltern_kinder e on e.spieler_id = r.spieler_id
                   where r.termin_id = a.termin_id and r.status = 'zugesagt' and r.carpool_status <> 'sucht' and lower(e.email) = v_ich),
        'adresse', case when x.eigene or a.fahrer_user = auth.uid() or v_tr then a.adresse end
      ) order by a.created_at)
      from public.mitfahrt_anfrage a
      join public.kader k on k.id = a.spieler_id
      left join public.kader fk on fk.id = a.fahrer_spieler_id
      cross join lateral (select exists(select 1 from public.eltern_kinder e where e.spieler_id = a.spieler_id and lower(e.email) = v_ich) as eigene) x
      where a.termin_id = any(p_termine)), '[]'::jsonb),
    'stand', coalesce((
      select jsonb_agg(jsonb_build_object('termin_id', t.id,
        'autos', (select count(*) from public.rueckmeldungen r where r.termin_id = t.id and r.carpool_status = 'driver'),
        'frei', greatest(0, coalesce((select sum(r.carpool_seats) from public.rueckmeldungen r where r.termin_id = t.id and r.carpool_status = 'driver'), 0)
                           - (select count(*) from public.rueckmeldungen r where r.termin_id = t.id and r.carpool_status = 'passenger')),
        'sucht', (select count(*) from public.mitfahrt_anfrage a where a.termin_id = t.id and a.fahrer_user is null)))
      from public.termine t where t.id = any(p_termine)), '[]'::jsonb));
end $$;

-- 4c) „Ja, ich nehme mit“
create or replace function public.mitfahrt_annehmen(p_id bigint)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a public.mitfahrt_anfrage; v_ich text := lower(coalesce(auth.jwt() ->> 'email', '')); v_kid bigint; v_cp text; v_bel int; v_kind text; v_fk text;
begin
  if not public.sitzung_gueltig() then raise exception 'nicht_erlaubt'; end if;
  select * into a from public.mitfahrt_anfrage where id = p_id for update;
  if a.id is null then raise exception 'weg'; end if;
  if a.fahrer_user is not null then raise exception 'schon_vergeben'; end if;
  if exists(select 1 from public.eltern_kinder e where e.spieler_id = a.spieler_id and lower(e.email) = v_ich) then raise exception 'eigene'; end if;
  select r.spieler_id, r.carpool_status into v_kid, v_cp
    from public.rueckmeldungen r join public.eltern_kinder e on e.spieler_id = r.spieler_id and lower(e.email) = v_ich
   where r.termin_id = a.termin_id and r.status = 'zugesagt' and r.carpool_status <> 'sucht'
   order by (r.carpool_status = 'driver') desc, r.spieler_id limit 1;
  if v_kid is null then raise exception 'keine_zusage'; end if;
  select count(*) into v_bel from public.rueckmeldungen where termin_id = a.termin_id and carpool_status = 'passenger' and carpool_driver_spieler_id = v_kid;
  update public.rueckmeldungen
     set carpool_status = 'driver', carpool_driver_spieler_id = null,
         carpool_seats = greatest(case when v_cp = 'driver' then coalesce(carpool_seats, 0) else 0 end, v_bel + 1)
   where termin_id = a.termin_id and spieler_id = v_kid;
  update public.rueckmeldungen set carpool_status = 'passenger', carpool_driver_spieler_id = v_kid
   where termin_id = a.termin_id and spieler_id = a.spieler_id;
  update public.mitfahrt_anfrage set fahrer_user = auth.uid(), fahrer_spieler_id = v_kid, angenommen_am = now() where id = p_id;
  select name into v_kind from public.kader where id = a.spieler_id;
  select name into v_fk from public.kader where id = v_kid;
  perform public._mf_push(array(select public._mf_familie(a.spieler_id)), 'mitfahrt-ja-' || p_id, '🚗 Mitfahrt gefunden',
    coalesce(v_kind, 'Euer Kind') || ' fährt mit der Familie von ' || coalesce(v_fk, '?') || ' zu ' || public._mf_termin_text(a.termin_id) || '.');
  return jsonb_build_object('adresse', a.adresse, 'hinweis', a.hinweis);
end $$;

-- 4d) Fahrer: „Doch nicht“ – die Anfrage ist wieder offen
create or replace function public.mitfahrt_abgeben(p_id bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare a public.mitfahrt_anfrage; v_kind text; v_fk text;
begin
  if not public.sitzung_gueltig() then raise exception 'nicht_erlaubt'; end if;
  select * into a from public.mitfahrt_anfrage where id = p_id for update;
  if a.id is null then return false; end if;
  if a.fahrer_user is distinct from auth.uid() and not public.is_trainer() then raise exception 'nicht_erlaubt'; end if;
  select name into v_kind from public.kader where id = a.spieler_id;
  select name into v_fk from public.kader where id = a.fahrer_spieler_id;
  update public.rueckmeldungen set carpool_status = 'sucht', carpool_driver_spieler_id = null
   where termin_id = a.termin_id and spieler_id = a.spieler_id;
  update public.mitfahrt_anfrage set fahrer_user = null, fahrer_spieler_id = null, angenommen_am = null where id = p_id;
  perform public._mf_push(array(select public._mf_familie(a.spieler_id)), 'mitfahrt-ja-' || p_id, '🚗 Mitfahrt wieder offen',
    'Die Familie von ' || coalesce(v_fk, '?') || ' kann ' || coalesce(v_kind, 'euer Kind') || ' doch nicht mitnehmen. Die Anfrage zu '
    || public._mf_termin_text(a.termin_id) || ' ist wieder offen.');
  return true;
end $$;

-- 4e) Suchende Familie: Anfrage zurückziehen
create or replace function public.mitfahrt_zurueckziehen(p_id bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare a public.mitfahrt_anfrage; v_kind text;
begin
  if not public.sitzung_gueltig() then raise exception 'nicht_erlaubt'; end if;
  select * into a from public.mitfahrt_anfrage where id = p_id for update;
  if a.id is null then return false; end if;
  if not (public.is_parent_of(a.spieler_id) or public.is_trainer()) then raise exception 'nicht_erlaubt'; end if;
  update public.rueckmeldungen set carpool_status = 'none', carpool_driver_spieler_id = null
   where termin_id = a.termin_id and spieler_id = a.spieler_id and carpool_status in ('sucht', 'passenger');
  if a.fahrer_user is not null then
    select name into v_kind from public.kader where id = a.spieler_id;
    perform public._mf_push(array[a.fahrer_user], 'mitfahrt-weg-' || p_id, '🚗 Mitfahrt entfällt',
      coalesce(v_kind, 'Das Kind') || ' fährt doch nicht mit zu ' || public._mf_termin_text(a.termin_id) || '.');
  end if;
  delete from public.mitfahrt_anfrage where id = p_id;
  return true;
end $$;

revoke all on function public.mitfahrt_suchen(bigint, bigint, text, text) from public, anon;
revoke all on function public.mitfahrt_liste(bigint[]) from public, anon;
revoke all on function public.mitfahrt_annehmen(bigint) from public, anon;
revoke all on function public.mitfahrt_abgeben(bigint) from public, anon;
revoke all on function public.mitfahrt_zurueckziehen(bigint) from public, anon;
grant execute on function public.mitfahrt_suchen(bigint, bigint, text, text) to authenticated;
grant execute on function public.mitfahrt_liste(bigint[]) to authenticated;
grant execute on function public.mitfahrt_annehmen(bigint) to authenticated;
grant execute on function public.mitfahrt_abgeben(bigint) to authenticated;
grant execute on function public.mitfahrt_zurueckziehen(bigint) to authenticated;

-- 6) Aufräumen: Anfragen (mit Adresse) am Tag nach dem Termin löschen
create or replace function public.mitfahrt_aufraeumen() returns integer
language sql security definer set search_path to 'public' as $$
  with d as (delete from public.mitfahrt_anfrage a using public.termine t
              where t.id = a.termin_id and t.datum < to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD') returning 1)
  select count(*)::int from d;
$$;
revoke all on function public.mitfahrt_aufraeumen() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'adler-mitfahrt-aufraeumen';
select cron.schedule('adler-mitfahrt-aufraeumen', '40 3 * * *', $$select public.mitfahrt_aufraeumen()$$);
