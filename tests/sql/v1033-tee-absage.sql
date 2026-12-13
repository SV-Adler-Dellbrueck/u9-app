-- v1033 · Kanne bei Absage austragen (nach Attrappe, v981-vorher, v981, v1028-vorher, v1028 und v1033; siehe README)
\set ON_ERROR_STOP 0
insert into profiles values ('00000000-0000-0000-0000-00000000000b','parent'),('00000000-0000-0000-0000-00000000000c','parent') on conflict do nothing;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000b','eltern-a@example.org'),('00000000-0000-0000-0000-00000000000c','eltern-b@example.org') on conflict do nothing;
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true),(2,'Kind B',2,true) on conflict do nothing;
insert into eltern_kinder values ('eltern-a@example.org',1),('eltern-b@example.org',2) on conflict do nothing;
-- 31: Training übermorgen · 32: Training gestern (schon begonnen)
insert into termine(id,typ,datum,uhrzeit,platz_status) values
 (31,'training',to_char((now() at time zone 'Europe/Berlin') + interval '2 days','YYYY-MM-DD'),'17:00',null),
 (32,'training',to_char((now() at time zone 'Europe/Berlin') - interval '1 day','YYYY-MM-DD'),'17:00',null);
-- Kanne 1 bei Familie A für Termin 31, Kanne 2 bei Familie B für Termin 31
update tee_kanne set user_id='00000000-0000-0000-0000-00000000000b', kind_id=1, tee_termin_id=31 where nr=1;
update tee_kanne set user_id='00000000-0000-0000-0000-00000000000c', kind_id=2, tee_termin_id=31 where nr=2;
insert into tee_staffel_log(nr,termin_id,user_id,kind_id) values (1,31,'00000000-0000-0000-0000-00000000000b',1),(2,31,'00000000-0000-0000-0000-00000000000c',2);
\echo '=== 1 Kind A sagt ab → Kanne 1 ausgetragen (null), Log ohne Kanne 1; Kanne 2 bleibt bei 31'
insert into rueckmeldungen(termin_id,spieler_id,status) values (31,1,'abgesagt');
select nr, tee_termin_id from tee_kanne order by nr;
select nr from tee_staffel_log where termin_id=31 order by nr;
\echo '=== 2 Kind B: „unsicher“ ändert nichts (2 bleibt bei 31); „krank“ trägt aus (null)'
insert into rueckmeldungen(termin_id,spieler_id,status) values (31,2,'unsicher');
select tee_termin_id from tee_kanne where nr=2;
update rueckmeldungen set status='krank' where termin_id=31 and spieler_id=2;
select tee_termin_id from tee_kanne where nr=2;
\echo '=== 3 Termin hat schon begonnen: Absage ändert nichts (Kanne 1 bleibt bei 32)'
update tee_kanne set tee_termin_id=32 where nr=1;
insert into rueckmeldungen(termin_id,spieler_id,status) values (32,1,'krank');
select tee_termin_id from tee_kanne where nr=1;
