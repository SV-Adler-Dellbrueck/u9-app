-- v1022 · Turnier: Untergrund und Teamzahl (nach Attrappe; siehe README)
\set ON_ERROR_STOP 0
\i supabase/migrations/20261211_v1022_turnier_teams_halle.sql
insert into termine(id,typ,datum,titel) values (1,'turnier','2026-12-20','Hallenturnier');
\echo '=== erlaubte Werte (2 Zeilen)'
update termine set untergrund='halle', teams=2 where id=1;
select untergrund, teams from termine where id=1;
update termine set untergrund=null, teams=null where id=1;
\echo '=== verbotene Werte scheitern (zwei Fehler gewollt)'
update termine set untergrund='rasen' where id=1;
update termine set teams=5 where id=1;
\echo '=== zweiter Lauf der Migration ohne Fehler'
\i supabase/migrations/20261211_v1022_turnier_teams_halle.sql
