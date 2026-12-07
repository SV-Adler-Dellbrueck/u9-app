-- v1010 · Mitspieler-Namen ändern (nach Attrappe, v825 und v1010 einspielen; siehe README)
\set ON_ERROR_STOP 0
alter table eltern_angaben add column if not exists updated_at timestamptz;
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent'),('00000000-0000-0000-0000-00000000000c','parent');
insert into eltern_kinder values ('eltern-a@example.org',1),('eltern-b@example.org',2);
insert into termine(id,typ,datum) values (70,'event','2026-12-12'),(71,'event','2027-03-06');
insert into eltern_angaben(user_id,vorname,nachname) values ('00000000-0000-0000-0000-00000000000c','Erwachsener','Bnachname');
insert into event_mitspieler(termin_id,name,selbst,created_by) values
 (70,'Elternteil von Kind A',true,'00000000-0000-0000-0000-00000000000b'),   -- id 1: ohne Angaben
 (71,'Elternteil von Kind A',true,'00000000-0000-0000-0000-00000000000b'),   -- id 2: derselbe beim nächsten Turnier
 (70,'Oma',false,'00000000-0000-0000-0000-00000000000b'),                    -- id 3: Gast
 (70,'Erwachsener B.',true,'00000000-0000-0000-0000-00000000000c');          -- id 4: hat vollen Nachnamen
set role authenticated;

\echo '=== Eltern A: ändern scheitert (ein Fehler gewollt), direktes UPDATE scheitert (ein Fehler gewollt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select mitspieler_name_setzen(1,'Neu');
update event_mitspieler set name='x' where id=1;
\echo '=== anon scheitert (ein Fehler gewollt)'
set request.jwt.claims='{}';
select mitspieler_name_setzen(1,'Neu');

\echo '=== Trainer: leerer Name und 41 Zeichen scheitern (zwei Fehler gewollt), fehlender Eintrag scheitert (ein Fehler gewollt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select mitspieler_name_setzen(1,'   ');
select mitspieler_name_setzen(1,repeat('x',41));
select mitspieler_name_setzen(99,'Neu');
\echo '=== Trainer: Selbst-Eintrag 1 → „Vorname K.“ (Leerzeichen zusammengezogen); Eintrag 2 zieht mit; Angaben: Vorname / K'
select mitspieler_name_setzen(1,'  Vorname   K. ');
select id, name from event_mitspieler where id in (1,2) order by id;
reset role;
select vorname, nachname from eltern_angaben where user_id='00000000-0000-0000-0000-00000000000b';
set role authenticated;
\echo '=== Trainer: Gast 3 → „Opa“, Angaben von Eltern A unverändert'
select mitspieler_name_setzen(3,'Opa');
reset role;
select (select name from event_mitspieler where id=3) gast, vorname, nachname from eltern_angaben where user_id='00000000-0000-0000-0000-00000000000b';
set role authenticated;
\echo '=== Trainer: Eintrag 4 → „Anders B.“: Vorname neu, voller Nachname bleibt (Bnachname)'
select mitspieler_name_setzen(4,'Anders B.');
reset role;
select vorname, nachname from eltern_angaben where user_id='00000000-0000-0000-0000-00000000000c';
