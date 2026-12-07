-- v1016 · Video zum Termin (nach Attrappe, dann v1016 einspielen; siehe README)
\set ON_ERROR_STOP 0
\i supabase/migrations/20261207_v1016_termin_video.sql
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent');
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true);
insert into eltern_kinder values ('eltern-a@example.org',1);
insert into termine(id,typ,datum,titel) values (112,'event','2026-12-07','Weihnachtsfeier');
insert into storage.objects(bucket_id,name) values ('videos','112/abc.mp4');
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id='videos';
set role authenticated;
\echo '=== Eltern: Termin-Video anlegen scheitert (ein Fehler gewollt), Datei hochladen scheitert (ein Fehler gewollt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
insert into termin_video(termin_id,pfad,titel) values (112,'112/abc.mp4','x');
insert into storage.objects(bucket_id,name) values ('videos','112/eltern.mp4');
\echo '=== Trainer: legt das Video an; falscher Pfad scheitert (ein Fehler gewollt)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
insert into storage.objects(bucket_id,name) values ('videos','112/neu.mp4');
insert into termin_video(termin_id,pfad,titel) values (112,'112/abc.mp4','Unser Weihnachtsvideo');
insert into termin_video(termin_id,pfad,titel) values (112,'../x.mp4','x') on conflict (termin_id) do update set pfad=excluded.pfad;
\echo '=== Eltern: sehen Termin-Video (1) und Datei (2 Dateien im Bucket)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select titel from termin_video;
select count(*) dateien from storage.objects where bucket_id='videos';
\echo '=== fremdes Konto ohne Team (0) und anon (0)'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-0000000000ff","email":"fremd@example.org"}';
select count(*) fremd_zeilen from termin_video;
select count(*) fremd_dateien from storage.objects where bucket_id='videos';
set request.jwt.claims='{}';
select count(*) anon from termin_video;
