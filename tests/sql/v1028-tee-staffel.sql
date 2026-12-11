-- v1028 · Tee-Staffel (nach Attrappe, v981-vorher, v981, v1028-vorher und v1028 einspielen; siehe README)
\set ON_ERROR_STOP 0
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent'),
  ('00000000-0000-0000-0000-00000000000c','parent'),('00000000-0000-0000-0000-00000000000d','parent'),('00000000-0000-0000-0000-00000000000e','parent');
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','trainer@example.org'),('00000000-0000-0000-0000-00000000000b','eltern-a@example.org'),
  ('00000000-0000-0000-0000-00000000000c','eltern-b@example.org'),('00000000-0000-0000-0000-00000000000d','eltern-a2@example.org'),
  ('00000000-0000-0000-0000-00000000000e','eltern-c@example.org') on conflict do nothing;
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true),(2,'Kind B',2,true),(3,'Kind C',3,true) on conflict do nothing;
-- Kind A hat zwei Elternkonten (a und a2)
insert into eltern_kinder values ('eltern-a@example.org',1),('eltern-a2@example.org',1),('eltern-b@example.org',2),('eltern-c@example.org',3);
-- 10: Training heute, läuft seit einer Stunde · 11: Training übermorgen · 12: Spiel in 4 Tagen
insert into termine(id,typ,datum,uhrzeit,platz_status) values
 (10,'training',to_char(now() at time zone 'Europe/Berlin','YYYY-MM-DD'),((now() at time zone 'Europe/Berlin') - interval '1 hour')::time,null),
 (11,'training',to_char((now() at time zone 'Europe/Berlin') + interval '2 days','YYYY-MM-DD'),'17:00',null),
 (12,'spiel',to_char((now() at time zone 'Europe/Berlin') + interval '4 days','YYYY-MM-DD'),'10:00',null);
insert into rueckmeldungen(termin_id,spieler_id,status) values (12,1,'zugesagt');
set role authenticated;

\echo '=== Eltern A nehmen Kanne 1 (true); das zweite Konto derselben Familie sieht sie als „mein“'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select tee_kanne_nehmen(1, 10, 'Kind As Familie');
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000d","email":"eltern-a2@example.org"}';
select nr, frei, mein from tee_kanne_stand();
\echo '=== Zweites Konto: Kanne 2 nehmen scheitert (Familie hat schon eine; ein Fehler gewollt); bringt Kanne 1 zum Training übermorgen (true)'
select tee_kanne_nehmen(2, 10, 'x');
select tee_kanne_bringen(1, 11);
\echo '=== Kein Helfer-Eintrag mehr (0), ein Staffel-Eintrag (1)'
reset role;
select count(*) helfer_tee from event_helfer where aufgabe ilike '%Tee%';
select count(*) staffel from tee_staffel_log;
set role authenticated;
\echo '=== Eltern C sehen „kommt mit Tee“ (tee_termin_id 11), aber keinen Namen'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000e","email":"eltern-c@example.org"}';
select nr, frei, mein, name is null ohne_name, tee_termin_id from tee_kanne_stand();
select count(*) log_direkt from tee_staffel_log;
\echo '=== Eltern A: umtragen aufs Spiel (true) – weiter genau ein Staffel-Eintrag, jetzt Termin 12; austragen (true) → 0'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select tee_kanne_bringen(1, 12);
reset role; select termin_id from tee_staffel_log; set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select tee_kanne_nicht_bringen(1);
reset role; select count(*) staffel_nach_austragen from tee_staffel_log; set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select tee_kanne_bringen(1, 11);

\echo '=== Eltern: zuweisen scheitert (ein Fehler gewollt)'
select tee_kanne_zuweisen(2, 2);
\echo '=== Trainer: Kanne 2 Familie von Kind B zuweisen (true), Stand mit Namen; Eltern B sehen „mein“'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a"}';
select tee_kanne_zuweisen(2, 2);
select nr, frei, name, tee_termin_id from tee_kanne_stand();
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000c","email":"eltern-b@example.org"}';
select nr, mein from tee_kanne_stand();
\echo '=== Trainer: Kind ohne Elternkonto zuweisen geht trotzdem (Kanne ist dann nicht frei); unbekanntes Kind scheitert (ein Fehler gewollt)'
reset role; insert into kader(id,name,nr,aktiv) values (4,'Kind D',4,true); set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a"}';
select tee_kanne_zuweisen(2, 4);
select nr, frei, name from tee_kanne_stand() where nr=2;
select tee_kanne_zuweisen(2, 999);
select tee_kanne_zurueck(2);
select nr, frei from tee_kanne_stand() where nr=2;

\echo '=== Training übermorgen hat begonnen: Kanne 1 frei; helfer_uebersicht zählt Kind A 1× Tee'
reset role;
update termine set datum=to_char(now() at time zone 'Europe/Berlin','YYYY-MM-DD'), uhrzeit=((now() at time zone 'Europe/Berlin') - interval '5 minutes')::time where id=11;
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a"}';
select nr, frei from tee_kanne_stand() where nr=1;
select f->>'familie' familie, f->>'tee' tee from json_array_elements(helfer_uebersicht()->'familien') f;
\echo '=== Ausgefallener Termin zählt nicht'
reset role; update termine set platz_status='abgesagt' where id=11; set role authenticated;
select f->>'familie' familie, f->>'tee' tee from json_array_elements(helfer_uebersicht()->'familien') f where f->>'familie'='Kind A';
