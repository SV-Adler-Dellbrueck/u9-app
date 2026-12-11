-- v1024 · Senden scheiterte am Raumnamen (41 > 40 Zeichen); Begrüßung im neuen Raum (Vorbau wie v1017/v1023, dann v1024; siehe README)
\set ON_ERROR_STOP 0
alter table public.termine add column wechsler smallint, add column nominierung_gesendet_at timestamptz;
create table public.rueckmeldungen(termin_id bigint, spieler_id bigint, status text);
create table public.rufe_raum(id bigint generated always as identity primary key, name text, emoji text default '💬', sort int default 0,
  archiviert boolean default false, created_at timestamptz default now(), familie_kind bigint, nur_eltern boolean default false, eltern_email text);
create table public.rufe_nachricht(id bigint generated always as identity primary key, raum_id bigint, autor uuid default auth.uid(), autor_name text default 'X',
  autor_rolle text default 'eltern', an_alle boolean default false, text text, created_at timestamptz default now(), archiviert_am timestamptz,
  still boolean default false, erwaehnt uuid[] default '{}', antwort_auf bigint);
create table public.rufe_gelesen(user_id uuid, raum_id bigint, zuletzt timestamptz);
create table public.rufe_push_stand(user_id uuid primary key, bis timestamptz, zuletzt_gepusht timestamptz);
create table public.rufe_push_aus(user_id uuid); create table public.rufe_push_erwaehnung(user_id uuid); create table public.rufe_eltern_ausschluss(user_id uuid);
create function public.darf_rufen() returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.is_trainer() or ((select auth.uid()) is not null and exists(select 1 from public.eltern_kinder e where lower(e.email)=lower(coalesce((select auth.jwt())->>'email','')))) $$;
create function public.rufe_trainerperson() returns boolean language sql stable security definer set search_path to 'public' as $$ select public.is_trainer() $$;
create function public.is_rufe_mod() returns boolean language sql stable security definer set search_path to 'public' as $$ select public.is_trainer() $$;
create function public.rufe_familie(p bigint) returns bigint language sql stable as $$ select p $$;
create function public.rufe_nachricht_nur_eltern(p bigint) returns boolean language sql stable as $$ select false $$;
create function public.rufe_raum_sichtbar(p_raum bigint) returns boolean language sql stable as $$ select true $$;
alter table public.rufe_raum enable row level security; alter table public.rufe_nachricht enable row level security;
create policy rr_lesen on public.rufe_raum for select to authenticated using (true);
create policy rr_mod on public.rufe_raum for all to authenticated using (public.is_rufe_mod());
create policy rn_lesen on public.rufe_nachricht for select to authenticated using (public.rufe_raum_sichtbar(raum_id));
create policy rn_schreiben on public.rufe_nachricht for insert to authenticated with check (public.rufe_raum_sichtbar(raum_id) and autor = auth.uid());

insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent'),
  ('00000000-0000-0000-0000-00000000000c','parent'),('00000000-0000-0000-0000-00000000000e','parent');
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','trainer@example.org'),('00000000-0000-0000-0000-00000000000b','eltern-a@example.org'),
  ('00000000-0000-0000-0000-00000000000c','eltern-b@example.org'),('00000000-0000-0000-0000-00000000000e','eltern-c@example.org');
insert into push_subscriptions values ('https://push.example/a','00000000-0000-0000-0000-00000000000b'),('https://push.example/b','00000000-0000-0000-0000-00000000000c'),
  ('https://push.example/c','00000000-0000-0000-0000-00000000000e');
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true),(2,'Kind B',2,true),(3,'Kind C',3,true);
insert into eltern_kinder values ('eltern-a@example.org',1),('eltern-b@example.org',2),('eltern-c@example.org',3);
-- T1 Turnier mit Einteilung in 5 Tagen · T2 „Alle“ in 3 Tagen · T3 Festival · T4 in 20 Tagen · T5 vor 10 Tagen (Raum alt)
insert into termine(id,typ,datum,titel,wechsler) values
  (1,'turnier',to_char((now() at time zone 'Europe/Berlin')::date+5,'YYYY-MM-DD'),'Hallenturnier Musterstadt (Uhrzeit offen)',3),
  (2,'turnier',to_char((now() at time zone 'Europe/Berlin')::date+3,'YYYY-MM-DD'),'Pokal am See',null),
  (3,'turnier',to_char((now() at time zone 'Europe/Berlin')::date+2,'YYYY-MM-DD'),'Kinderfestival · Heim',null),
  (4,'turnier',to_char((now() at time zone 'Europe/Berlin')::date+20,'YYYY-MM-DD'),'Später',3),
  (5,'turnier',to_char((now() at time zone 'Europe/Berlin')::date-10,'YYYY-MM-DD'),'Vorbei',3);
insert into nominierungen values ((select datum from termine where id=1)||'__nom','{"1":"dabei","2":"nicht"}');
insert into rueckmeldungen values (2,3,'zugesagt'),(2,2,'abgesagt');
insert into rufe_raum(name) values ('Allgemein'),('Turnier 20.12.');
\i supabase/migrations/20261208_v1017_turnier_raum.sql
\i supabase/migrations/20261211_v1023_turnierraum_beim_senden.sql
\i supabase/migrations/20261211_v1024_turnierraum_begruessung.sql
alter table public.rufe_raum add constraint rufe_raum_name_check check (length(btrim(name)) between 1 and 40);
alter table public.rufe_nachricht add column termin_id bigint;   -- in der Datenbank seit v994
delete from rufe_raum where termin_id is not null;
insert into termine(id,typ,datum,titel,wechsler) values
  (7,'turnier',to_char((now() at time zone 'Europe/Berlin')::date+9,'YYYY-MM-DD'),'Advents-Hallenturnier Wesseling🎅',3),
  (8,'turnier',to_char((now() at time zone 'Europe/Berlin')::date+30,'YYYY-MM-DD'),'Hallenturnier Borussia Lindenthal (Uhrzeit noch nicht bekannt)',3);
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
\echo '=== Trainer sendet T7 (langer Titel): Senden geht durch, Raumname ≤ 40, Begrüßung still mit Termin-Karte'
update termine set nominierung_gesendet_at = now() where id=7;
reset role;
select nominierung_gesendet_at is not null gesendet from termine where id=7;
select name, length(name) laenge from rufe_raum where termin_id=7;
select text, termin_id, still, autor from rufe_nachricht where raum_id=(select id from rufe_raum where termin_id=7);
\echo '=== Titel mit Klammer: Klammer weg in Name und Begrüßung'
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
update termine set nominierung_gesendet_at = now() where id=8;
reset role;
select name, length(name) laenge from rufe_raum where termin_id=8;
select left(text,90) from rufe_nachricht where raum_id=(select id from rufe_raum where termin_id=8);
\echo '=== Raum lässt sich nicht anlegen (Regel künstlich verschärft): Senden geht trotzdem durch, kein Raum'
alter table public.rufe_raum drop constraint rufe_raum_name_check;
alter table public.rufe_raum add constraint rufe_raum_name_check check (length(btrim(name)) between 1 and 5) not valid;
update termine set nominierung_gesendet_at = now() where id=2;
select nominierung_gesendet_at is not null gesendet, (select count(*) from rufe_raum where termin_id=2) raeume from termine where id=2;
\echo '=== Nächtliche Pflege (ohne Absender): Raum ohne Begrüßung'
select set_config('request.jwt.claims','',false);
alter table public.rufe_raum drop constraint rufe_raum_name_check;
select public.turnier_raeume_pflegen();
select (select count(*) from rufe_raum where termin_id=2) raeume, (select count(*) from rufe_nachricht n join rufe_raum r on r.id=n.raum_id where r.termin_id=2) nachrichten;
