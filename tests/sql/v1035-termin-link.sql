-- v1035 · Links am Termin (nach Attrappe und v1035 – siehe README)
\set ON_ERROR_STOP 0
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent') on conflict do nothing;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','trainer@example.org'),('00000000-0000-0000-0000-00000000000b','eltern-a@example.org') on conflict do nothing;
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true) on conflict do nothing;
insert into eltern_kinder values ('eltern-a@example.org',1) on conflict do nothing;
insert into termine(id,typ,datum) values (51,'turnier','2026-12-20'),(52,'training','2026-12-21') on conflict do nothing;
set role authenticated;
\echo '=== 1 Trainer legt zwei Links an (Titel wird getrimmt); http, javascript: und Leerzeichen scheitern (3 Fehler gewollt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
insert into termin_link(termin_id,titel,url) values (51,'  Spielplan online ','https://turnier.example.org/plan?x=1');
insert into termin_link(termin_id,titel,url) values (51,'Anfahrt','https://example.org/a');
insert into termin_link(termin_id,titel,url) values (51,'Alt','http://example.org/a');
insert into termin_link(termin_id,titel,url) values (51,'Böse','javascript:alert(1)');
insert into termin_link(termin_id,titel,url) values (51,'Leer','https://example.org/a b');
\echo '=== 2 dritter geht, vierter scheitert (1 Fehler gewollt); Trainer sieht 3'
insert into termin_link(termin_id,titel,url) values (51,'Drei','https://example.org/3');
insert into termin_link(termin_id,titel,url) values (51,'Vier','https://example.org/4');
select count(*) trainer_sieht from termin_link;
\echo '=== 3 Eltern lesen 3 (Titel „Spielplan online“), schreiben, ändern und löschen nicht (2 Fehler gewollt, Löschen 0 Zeilen)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select count(*) eltern_sehen, min(titel) filter (where url like '%plan%') titel from termin_link;
insert into termin_link(termin_id,titel,url) values (52,'Eltern','https://example.org/e');
update termin_link set url='https://boese.example.org' where termin_id=51;
delete from termin_link where termin_id=51;
\echo '=== 4 Anonymes Konto und fremdes Konto sehen 0'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org","is_anonymous":true}';
select count(*) anonym from termin_link;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000ff","email":"fremd@example.org"}';
select count(*) fremd from termin_link;
reset role;
\echo '=== 5 anon hat kein Recht (1 Fehler gewollt); Termin gelöscht → Links weg (0)'
set role anon;
select count(*) from termin_link;
reset role;
delete from termine where id=51;
select count(*) nach_loeschen from termin_link;
