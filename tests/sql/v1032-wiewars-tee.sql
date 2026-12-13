-- v1032 · „Wie war's?“ mit Übungen und Ziel, eigene Tee-Kanne zusätzlich (Lauf siehe README; zwei Fehlermeldungen sind gewollt)
\set ON_ERROR_STOP 0
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent'),
  ('00000000-0000-0000-0000-00000000000c','parent'),('00000000-0000-0000-0000-00000000000e','parent') on conflict do nothing;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','trainer@example.org'),('00000000-0000-0000-0000-00000000000b','eltern-a@example.org'),
  ('00000000-0000-0000-0000-00000000000c','eltern-b@example.org'),('00000000-0000-0000-0000-00000000000e','fremd@example.org') on conflict do nothing;
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true),(2,'Kind B',2,true) on conflict do nothing;
insert into eltern_kinder values ('eltern-a@example.org',1),('eltern-b@example.org',2) on conflict do nothing;
-- 20: Training gestern (gelaufen) · 21: Training übermorgen · 22: Training morgen, abgesagt
insert into termine(id,typ,datum,uhrzeit,platz_status) values
 (20,'training',to_char((now() at time zone 'Europe/Berlin') - interval '1 day','YYYY-MM-DD'),'17:00',null),
 (21,'training',to_char((now() at time zone 'Europe/Berlin') + interval '2 days','YYYY-MM-DD'),'17:00',null),
 (22,'training',to_char((now() at time zone 'Europe/Berlin') + interval '1 day','YYYY-MM-DD'),'17:00','abgesagt');
insert into trainingsformen(name,kurz,ablauf_lang) values
 ('Übung Lang','Kurz eins','ZIEL
Schnell umschalten lernen. Und noch ein zweiter Satz.

KURZBESCHREIBUNG
Text'),
 ('Übung Kurz','Nur die Kurzfassung',null);
insert into trainingsplan values (((now() at time zone 'Europe/Berlin') - interval '1 day')::date,
 '[{"formName":"Übung Lang"},{"formName":"Übung Kurz"},{"formName":"Übung Lang"},{"formName":"Übung Fremd"},{"formName":"Übung Vier"},{"formName":"Übung Fünf"}]', null);

\echo '=== 1 Rückblick: themen bleiben, uebungen in Planfolge, ohne Doppelte, höchstens 4; Ziel = erster Satz, sonst Kurzfassung, sonst null'
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select json_array_length((training_rueckblick()->0)->'themen') themen,
       (select string_agg(u->>'name', ' | ') from json_array_elements((training_rueckblick()->0)->'uebungen') u) namen,
       (training_rueckblick()->0)->'uebungen'->0->>'ziel' ziel_lang,
       (training_rueckblick()->0)->'uebungen'->1->>'ziel' ziel_kurz,
       (training_rueckblick()->0)->'uebungen'->2->>'ziel' is null ziel_fremd_null;
\echo '=== 2 _uebung_ziel ist für Eltern nicht direkt aufrufbar (Fehler gewollt)'
select _uebung_ziel('Übung Lang');

\echo '=== 3 Eltern A tragen eine eigene Kanne für Termin 21 ein: anzahl 1, mein t; doppelt eintragen bleibt 1'
select tee_extra_setzen(21, true);
select tee_extra_setzen(21, true);
\echo '=== 4 Eltern B sehen anzahl 1, mein f; tragen sich ebenfalls ein → 2'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000c","email":"eltern-b@example.org"}';
select tee_extra_stand(21);
select tee_extra_setzen(21, true);
\echo '=== 5 Eltern B nehmen zurück → anzahl 1; Tabelle direkt lesen: 0 Zeilen (nur Trainer)'
select tee_extra_setzen(21, false);
select count(*) direkt from tee_extra;
\echo '=== 6 Abgesagter Termin 22 scheitert (Fehler gewollt); fremdes Konto ohne Kind scheitert (Fehler gewollt)'
select tee_extra_setzen(22, true);
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000e","email":"fremd@example.org"}';
select tee_extra_setzen(21, true);
\echo '=== 7 Anonym: Stand null'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000ee","is_anonymous":true}';
select tee_extra_stand(21) is null anonym_null;

\echo '=== 8 Helfer-Übersicht: eigene Kanne zum gelaufenen Training 20 zählt 1 für Kind A (Termin 21 liegt in der Zukunft, zählt nicht)'
reset role;
insert into tee_extra(termin_id,kind_id,user_id) values (20,1,'00000000-0000-0000-0000-00000000000b');
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select f->>'familie' familie, f->>'tee_extra' tee_extra, f->>'tee' tee from json_array_elements(helfer_uebersicht()->'familien') f order by 1;
reset role;
