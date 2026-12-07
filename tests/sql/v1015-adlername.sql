-- v1015 · Name für den Adler (nach Attrappe; Vortabellen hier minimal, dann v1015 einspielen; siehe README)
\set ON_ERROR_STOP 0
create table if not exists public.kabinen_wahl(id bigint generated always as identity primary key, frage text, optionen jsonb, aktiv boolean default true, created_at timestamptz default now());
create or replace function public.kind_zeit_uebrig() returns boolean language sql stable as $$ select true $$;
\i supabase/migrations/20261207_v1015_adlername.sql
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent'),('00000000-0000-0000-0000-00000000000c','parent');
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true),(2,'Kind B',2,true);
insert into eltern_kinder values ('eltern-a@example.org',1),('eltern-b@example.org',2);
insert into kind_konto values ('00000000-0000-0000-0000-0000000000d1',1,true);
-- Stichtag für die Probe auf heute bzw. gestern setzen
update namenssuche set bis = (now() at time zone 'Europe/Berlin')::date;
insert into namenssuche(frage,bis) values ('Abgelaufene Suche', (now() at time zone 'Europe/Berlin')::date - 1);
set role authenticated;

\echo '=== Eltern A: zwei Vorschläge für Kind A (2 Zeilen), dritter (nr 3) und 21 Zeichen scheitern (zwei Fehler gewollt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
insert into namensvorschlag(suche_id,spieler_id,nr,name) values (1,1,1,'Flitzi'),(1,1,2,'Kralle');
insert into namensvorschlag(suche_id,spieler_id,nr,name) values (1,1,3,'Drei');
insert into namensvorschlag(suche_id,spieler_id,nr,name) values (1,1,1,repeat('x',21)) on conflict (suche_id,spieler_id,nr) do update set name=excluded.name;
select count(*) eigene from namensvorschlag;
\echo '=== Eltern A: für Kind B schreiben scheitert (ein Fehler gewollt); abgelaufene Suche scheitert (ein Fehler gewollt)'
insert into namensvorschlag(suche_id,spieler_id,nr,name) values (1,2,1,'Fremd');
insert into namensvorschlag(suche_id,spieler_id,nr,name) values (2,1,1,'Zu spät');
\echo '=== Eltern A: ändern geht (Kralle → Federico)'
update namensvorschlag set name='Federico' where spieler_id=1 and nr=2;
select name from namensvorschlag where spieler_id=1 order by nr;

\echo '=== Kind A (eigenes Konto): sieht die eigenen zwei, ändert Nr. 1'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000d1"}';
update namensvorschlag set name='Blitz' where spieler_id=1 and nr=1;
select string_agg(name,',' order by nr) kind_sieht from namensvorschlag;

\echo '=== Eltern B: sieht die Vorschläge von Kind A nicht (0), schlägt einen eigenen vor'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000c","email":"eltern-b@example.org"}';
select count(*) fremde from namensvorschlag where spieler_id=1;
insert into namensvorschlag(suche_id,spieler_id,nr,name) values (1,2,1,'Blitz');

\echo '=== Trainer: sieht alle drei; startet die Wahl → Suche geschlossen'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select count(*) alle from namensvorschlag where suche_id=1;
reset role;
insert into kabinen_wahl(frage,optionen) values ('Wie soll unser Adler heißen?','["Blitz","Federico"]');
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
update namenssuche set wahl_id=1 where id=1;
\echo '=== Eltern A: nach dem Start kein Ändern mehr (0 Zeilen) und kein Löschen (0 Zeilen)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
update namensvorschlag set name='Spät' where spieler_id=1 and nr=1;
delete from namensvorschlag where spieler_id=1;
select string_agg(name,',' order by nr) unveraendert from namensvorschlag;
\echo '=== Eltern A: Suche anlegen scheitert (ein Fehler gewollt); anon sieht nichts'
insert into namenssuche(frage,bis) values ('Eigene Suche', current_date);
set request.jwt.claims='{}';
select count(*) anon from namensvorschlag;
