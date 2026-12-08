-- v1017 · Turnierraum im Chat (nach Attrappe; Rufe-Vortabellen hier minimal nachgebaut, dann v1017 einspielen; siehe README)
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
insert into rufe_raum(name,emoji,termin_id) overriding system value select 'Vorbei · alt','🏆',5;
select public.turnier_raeume_pflegen() zweiter_lauf_neu;

\echo '=== Räume: T1 und T2 neu (🏆, Klammer weg), Festival/später nicht; „Turnier 20.12.“ (leer) archiviert; Raum zu T5 archiviert'
select name, emoji, termin_id, archiviert from rufe_raum order by id;

set role authenticated;
\echo '=== Eltern A vor dem Senden: nur Allgemein (1)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select string_agg(name, ' | ' order by id) eltern_a_vorher from rufe_raum where not archiviert;
reset role;
update termine set nominierung_gesendet_at = now() where id=1;
set role authenticated;
\echo '=== Eltern A nach dem Senden: Allgemein + Turnier T1'
select string_agg(name, ' | ' order by id) eltern_a_nachher from rufe_raum where not archiviert;
\echo '=== Eltern A: rufe_turnier_mitglied direkt aufrufen scheitert (ein Fehler gewollt)'
select public.rufe_turnier_mitglied(1,'eltern-b@example.org');
\echo '=== Eltern A: eigenen Turnierraum anlegen scheitert (ein Fehler gewollt)'
insert into rufe_raum(name,termin_id) values ('Eigener',4);
\echo '=== Eltern B (Kind B „nicht“ / bei T2 abgesagt): nur Allgemein; Schreiben in T1 scheitert (ein Fehler gewollt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000c","email":"eltern-b@example.org"}';
select string_agg(name, ' | ' order by id) eltern_b from rufe_raum where not archiviert;
insert into rufe_nachricht(raum_id,text) values (3,'Hallo');   -- Raum 3 = T1, für B unsichtbar
\echo '=== Eltern C (Zusage bei „Alle“-Turnier T2): Allgemein + T2'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000e","email":"eltern-c@example.org"}';
select string_agg(name, ' | ' order by id) eltern_c from rufe_raum where not archiviert;
\echo '=== Trainer: Allgemein + T1 + T2; schreibt in T1'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select string_agg(name, ' | ' order by id) trainer from rufe_raum where not archiviert;
insert into rufe_nachricht(raum_id,text,autor_rolle,created_at) select id,'Treffpunkt 9 Uhr','trainer',now()-interval '1 minute' from rufe_raum where termin_id=1;
\echo '=== Mitglieder T1 (Trainer sieht): Trainer + Eltern A'
select name, trainer from public._rufe_raum_konten((select id from rufe_raum where termin_id=1)) order by trainer desc;
reset role;
\echo '=== Push: nur Eltern A bekommt den Ruf aus T1 (1 Zeile, nicht B, nicht C)'
select u.email, f.text from public.rufe_push_faellig() f join auth.users u on u.id=f.user_id order by 1;
\echo '=== Fenster: nach Verschieben von T1 auf in 9 Tagen sieht Eltern A den Raum nicht mehr (Fenster 7 Tage)'
update termine set datum = to_char((now() at time zone 'Europe/Berlin')::date+9,'YYYY-MM-DD') where id=1;
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select count(*) filter (where termin_id is not null) eltern_a_turnierraeume from rufe_raum where not archiviert;
