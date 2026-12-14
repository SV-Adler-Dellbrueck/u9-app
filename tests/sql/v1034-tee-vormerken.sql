-- v1034 · Kanne vormerken (nach Attrappe, v981-vorher, v981, v1028-vorher, v1028, v1033, v1034-vorher, v1034 – siehe README)
\set ON_ERROR_STOP 0
insert into profiles values ('00000000-0000-0000-0000-00000000000b','parent'),('00000000-0000-0000-0000-00000000000c','parent'),
  ('00000000-0000-0000-0000-00000000000d','parent'),('00000000-0000-0000-0000-00000000000e','parent') on conflict do nothing;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000b','eltern-a@example.org'),('00000000-0000-0000-0000-00000000000c','eltern-b@example.org'),
  ('00000000-0000-0000-0000-00000000000d','eltern-c@example.org'),('00000000-0000-0000-0000-00000000000e','eltern-d@example.org') on conflict do nothing;
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true),(2,'Kind B',2,true),(3,'Kind C',3,true),(4,'Kind D',4,true) on conflict do nothing;
insert into eltern_kinder values ('eltern-a@example.org',1),('eltern-b@example.org',2),('eltern-c@example.org',3),('eltern-d@example.org',4) on conflict do nothing;
-- 41: Training morgen
insert into termine(id,typ,datum,uhrzeit,platz_status) values (41,'training',to_char((now() at time zone 'Europe/Berlin') + interval '1 day','YYYY-MM-DD'),'17:00',null);
-- Kanne 1 bei Familie C, kommt morgen mit Tee; Kanne 2 am Platz
update tee_kanne set user_id='00000000-0000-0000-0000-00000000000d', kind_id=3, tee_termin_id=41, name='C' where nr=1;
update tee_kanne set user_id=null, kind_id=null, tee_termin_id=null, name=null where nr=2;
set role authenticated;
\echo '=== 1 Familie A merkt vor (anzahl 1, mein, kanne 1); doppelt bleibt 1'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select tee_vormerken(41, true);
select tee_vormerken(41, true);
\echo '=== 2 Familie C (hat Kanne) darf nicht (Fehler gewollt); Familie B merkt vor (2, kanne null – nur eine Kanne kommt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000d","email":"eltern-c@example.org"}';
select tee_vormerken(41, true);
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000c","email":"eltern-b@example.org"}';
select tee_vormerken(41, true);
\echo '=== 3 Familie D: voll (Fehler gewollt); Tabelle direkt: 0 (nur Trainer)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000e","email":"eltern-d@example.org"}';
select tee_vormerken(41, true);
select count(*) direkt from tee_vormerkung;
\echo '=== 4 Familie B sagt ab → Vormerkung weg (anzahl 1)'
reset role;
insert into rueckmeldungen(termin_id,spieler_id,status) values (41,2,'abgesagt');
select count(*) vormerkungen from tee_vormerkung;
\echo '=== 5 Vor Beginn: keine Zuteilung (0); Training beginnt (Uhrzeit vorverlegt): A bekommt Kanne 1, D nimmt Kanne 2 am Platz'
select tee_vormerk_zuteilen(41) vorher;
update termine set datum=to_char(now() at time zone 'Europe/Berlin','YYYY-MM-DD'), uhrzeit=((now() at time zone 'Europe/Berlin') - interval '10 minutes')::time where id=41;
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select tee_vormerk_stand(41);
reset role;
select nr, kind_id, tee_termin_id, von_termin_id from tee_kanne order by nr;
select zugeteilt_nr from tee_vormerkung where kind_id=1;
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000e","email":"eltern-d@example.org"}';
select tee_kanne_nehmen(2, 41, 'D');
reset role;
select nr, kind_id from tee_kanne order by nr;
\echo '=== 6 Cron-Funktion läuft ohne Fehler (0 offen)'
select tee_vormerk_zuteilen_alle() cron;
