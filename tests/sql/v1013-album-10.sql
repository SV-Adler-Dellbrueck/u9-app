-- v1013 · Fotoalbum 10 statt 6 (nach Attrappe; Tabelle und Trigger hier minimal nachgebaut, dann v1013 einspielen)
\set ON_ERROR_STOP 0
create table if not exists public.kind_foto(id bigint generated always as identity primary key, spieler_id bigint, pfad text, zweck text default 'frei', karte boolean default false, von uuid, created_at timestamptz default now());
\i supabase/migrations/20261207_v1013_album_10.sql
drop trigger if exists kind_foto_vor_insert on public.kind_foto;
create trigger kind_foto_vor_insert before insert on public.kind_foto for each row execute function public.kind_foto_vor_insert();
insert into storage.objects(bucket_id,name) select 'spielerfotos', '1/album/f'||g||'.jpg' from generate_series(1,11) g;
\echo '=== zehn Fotos gehen hinein'
insert into kind_foto(spieler_id,pfad) select 1,'1/album/f'||g||'.jpg' from generate_series(1,10) g;
select count(*) zehn from kind_foto where spieler_id=1;
\echo '=== das elfte scheitert mit „höchstens 10 Fotos“ (ein Fehler gewollt)'
insert into kind_foto(spieler_id,pfad) values (1,'1/album/f11.jpg');
select count(*) noch_zehn from kind_foto where spieler_id=1;
\echo '=== fremder Pfad und fehlende Datei scheitern weiter (zwei Fehler gewollt)'
delete from kind_foto where pfad='1/album/f10.jpg';
insert into kind_foto(spieler_id,pfad) values (1,'2/album/f11.jpg');
insert into kind_foto(spieler_id,pfad) values (1,'1/album/fehlt.jpg');
