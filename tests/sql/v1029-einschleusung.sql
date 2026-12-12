-- v1029 · Einschleusung: ticker_post, kind_training_ok, termin_media.foto_path und kabine_config (Kabinen-Code)
-- (nach Attrappe, v1029-einschleusung-vorher, v751 und der v1029-Migration einspielen; siehe README)
-- Gegenprobe ohne die v1029-Migration: die mit ALT markierten Zeilen sind dann „t“ bzw. „INSERT 0 1“ statt „f“ bzw. Fehler.
\set ON_ERROR_STOP 0
\pset footer off
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent');
insert into kader(id,name,nr,aktiv) values (1,'Kind A',6,true);
insert into kind_konto values ('00000000-0000-0000-0000-0000000000d1',1,true);

\echo '=== 1) kind_training_ok – gültige Skizzen (alle t)'
select public.kind_training_ok('[{"art":"abschluss","brett":{"form":"leer","toks":[{"t":"wir","x":45,"y":100,"n":"Kind","sid":1}],"striche":[]},"minuten":15}]') leer_mit_name,
       public.kind_training_ok('[{"art":"uebung","brett":{"form":"4+1","toks":[{"t":"tw","x":90,"y":250.5,"k":"TW"},{"t":"gegner","x":90,"y":29.5,"k":""},{"t":"ball","x":90,"y":140,"k":""}],"striche":[{"c":"y","pts":[[10.25,20.5],[11,21]]}]},"minuten":10}]') grundstellung,
       public.kind_training_ok('[{"art":"aufwaermen","uebung":"Warm up Adler","minuten":10}]') uebung_name,
       public.kind_training_ok('[{"art":"uebung","brett":{"form":"leer","toks":[{"t":"wir","x":-15,"y":296}],"striche":[{"c":"w","pts":[[180,280],[180.5,280.5]]}]},"minuten":5}]') rand_gezogen;

\echo '=== 2) kind_training_ok – bösartige Skizzen (alle f; ALT: t)'
select public.kind_training_ok('[{"art":"abschluss","brett":{"form":"leer","toks":[{"t":"wir","x":"0\" onmouseover=\"x","y":1}]},"minuten":5}]') x_als_text,
       public.kind_training_ok('[{"art":"abschluss","brett":{"form":"leer","toks":[{"t":"wir","x":1,"y":1,"k":"<image href=x onerror=alert(1)>"}]},"minuten":5}]') k_markup,
       public.kind_training_ok('[{"art":"abschluss","brett":{"form":"leer","toks":[{"t":"wir","x":999,"y":1}]},"minuten":5}]') x_ausserhalb,
       public.kind_training_ok('[{"art":"abschluss","brett":{"form":"leer","toks":[{"t":"skript","x":1,"y":1}]},"minuten":5}]') art_fremd,
       public.kind_training_ok('[{"art":"abschluss","brett":{"form":"<b>","toks":[]},"minuten":5}]') form_fremd,
       public.kind_training_ok('[{"art":"abschluss","brett":{"form":"leer","toks":[],"striche":[{"c":"y","pts":[["1\"/><x","2"]]}]},"minuten":5}]') punkt_text,
       public.kind_training_ok('[{"art":"uebung","uebung":"x","minuten":5},{"brett":{"form":"leer","toks":[{"t":"wir","x":"<x>","y":1}]},"minuten":5}]') ohne_art_umgehung,
       public.kind_training_ok('[{"art":"abschluss","brett":{"form":"leer","toks":{"0":{"t":"wir"}},"striche":"x"},"minuten":5}]') toks_kein_array;

\echo '=== 3) Kindergerät schreibt gültig (INSERT 0 1), bösartig scheitert (Fehler gewollt; ALT: INSERT 0 1)'
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000d1","is_anonymous":true}';
insert into kind_training(spieler_id,teile) values (1,'[{"art":"uebung","brett":{"form":"leer","toks":[{"t":"wir","x":45,"y":100}],"striche":[]},"minuten":10}]');
insert into kind_training(spieler_id,teile) values (1,'[{"art":"uebung","brett":{"form":"leer","toks":[{"t":"wir","x":1,"y":1,"k":"<svg onload=alert(1)>"}]},"minuten":10}]');
select count(*) zeilen_kind from kind_training;
reset role;

\echo '=== 4) ticker_post – Helfer-Link (anon)'
insert into matchday values ('2026-12-12','11111111-1111-1111-1111-111111111111',true),('2026-12-13','22222222-2222-2222-2222-222222222222',false);
set role anon;
\echo '--- gültig: t (Tor, Gegentor mit Apostroph, Minute „-1.“ bei nachgehender Uhr), danach je 2,1 s Pause'
select public.ticker_post('11111111-1111-1111-1111-111111111111','TOOOR für die Adler durch Kind A!','tor','3.') tor;
select pg_sleep(2.1);
select public.ticker_post('11111111-1111-1111-1111-111111111111','Kopf hoch, Team – weiter geht''s!','gegentor','12.+') gegentor_mit_apostroph;
select pg_sleep(2.1);
select public.ticker_post('11111111-1111-1111-1111-111111111111','Starke Szene von Kind A!','aktion','-1.') minute_negativ;
select pg_sleep(2.1);
\echo '--- abgelehnt (alle f; ALT: t, jeweils nach 2,1 s Pause)'
select public.ticker_post('11111111-1111-1111-1111-111111111111','&#39;);window.__xss=1//','aktion','3.') entity;
select pg_sleep(2.1);
select public.ticker_post('11111111-1111-1111-1111-111111111111','<img src=x onerror=alert(1)>','aktion','3.') markup;
select pg_sleep(2.1);
select public.ticker_post('11111111-1111-1111-1111-111111111111','Starke Szene von Kind A!','eigentor','3.') typ_fremd;
select pg_sleep(2.1);
select public.ticker_post('11111111-1111-1111-1111-111111111111','Starke Szene von Kind A!','aktion','<b>3</b>') minute_fremd;
select pg_sleep(2.1);
\echo '--- Ticker geschlossen: f (auch ALT)'
select public.ticker_post('22222222-2222-2222-2222-222222222222','Starke Szene von Kind A!','aktion','3.') geschlossen;
reset role;
\echo '--- erwartet 3 Zeilen, 0 gefährlich, 0 fremde Minute (ALT: 7, 2, 1)'
select count(*) ticker_zeilen, count(*) filter (where text ~ '[<>&]') gefaehrlich,
       count(*) filter (where minute !~ '^(-?[0-9]{1,3}\.\+?|–|Halbzeit|Abgepfiffen)$') minute_fremd from ticker_events;

\echo '=== 5) Galerie: Pfad in termin_media (Mitgliedskonto; zwei gültig, zwei Fehler gewollt; ALT: alle INSERT 0 1)'
-- Elternteil mit Kind und E-Mail im Ausweis: so gilt der Abschnitt auch mit der Speicher-Migration (termin_media_insert
-- verlangt dort sitzung_gueltig() und kein anonymes Konto) – sonst scheiterten alle vier an RLS statt an der Pfadregel.
insert into eltern_kinder values ('eltern-a@example.org',1);
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
insert into termin_media(id,termin_id,foto_path) values (501,7,'7/0f9e8d7c-1111-2222-3333-444455556666.jpg');
insert into termin_media(id,termin_id,foto_path) values (502,7,'7/1765530000000-0.jpg');
insert into termin_media(id,termin_id,foto_path) values (503,7,'7/x'');window.__xss=22;//.jpg');
insert into termin_media(id,termin_id,foto_path) values (504,7,'8/0f9e8d7c-1111-2222-3333-444455556666.jpg');
reset role;
\echo '--- erwartet 2 Zeilen, 0 gefährlich, 0 fremder Ordner (ALT: 4, 1, 1)'
select count(*) galerie_zeilen, count(*) filter (where foto_path !~ '^[0-9]+/[0-9A-Za-z-]+\.jpg$') gefaehrlich,
       count(*) filter (where split_part(foto_path,'/',1) <> termin_id::text) fremder_ordner from termin_media;

\echo '=== 6) Kabinen-Code: Trainer 1, Eltern 1, Kindergerät 0 (ALT: 1), anonymes Konto ohne Kopplung 0, anon 0'
insert into kabine_config values (1,'pruefwert');
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select count(*) kc_trainer from kabine_config;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select count(*) kc_eltern from kabine_config;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000d1","is_anonymous":true}';
select count(*) kc_kindergeraet from kabine_config;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000ee","is_anonymous":true}';
select count(*) kc_anonym_ohne_kopplung from kabine_config;
reset role;
set role anon;
set request.jwt.claims='{}';
select count(*) kc_anon from kabine_config;
reset role;
