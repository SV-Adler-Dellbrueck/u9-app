-- v1025 · Belastung, +TW, Platzhalter (nach Attrappe; siehe README)
\set ON_ERROR_STOP 0
\i supabase/migrations/20261211_v1025_belastung_platzhalter.sql
insert into termine(id,typ,datum,titel) values (1,'training','2027-06-28','Training');
\echo '=== Standard: belastung leer, tw_parallel/platzhalter false'
select belastung, tw_parallel, platzhalter from termine where id=1;
\echo '=== erlaubt: TT +TW, Platzhalter'
update termine set belastung='TT', tw_parallel=true, platzhalter=true where id=1;
select belastung, tw_parallel, platzhalter from termine where id=1;
\echo '=== verboten: „hoch“ (ein Fehler gewollt)'
update termine set belastung='hoch' where id=1;
\echo '=== zweiter Lauf ohne Fehler'
\i supabase/migrations/20261211_v1025_belastung_platzhalter.sql
