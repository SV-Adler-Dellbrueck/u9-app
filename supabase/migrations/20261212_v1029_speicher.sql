-- v1029 · Speicher-Regeln (Tiefenprüfung v1028: S1 und M11)
-- Einspielen erst nach Charles’ ausdrücklichem Ja und vor dem Merge; Reihenfolge live: Einschleusung, Rollen, Speicher.
-- Lokal gegen ein Postgres 16 mit tests/sql/supabase-attrappe.sql und tests/sql/v1029-speicher-vorher.sql geprüft
-- (tests/sql/v1029-speicher.sql). Zweimal hintereinander einspielbar.
-- Die Regeln für termin_media, fundbuero und wappen stehen damit erstmals im Repo; termin-anhang (v789), videos (v1016),
-- heft_media (v733), rufe-anhang (v736) und das spielerfotos-Album (v743) standen schon drin.
--
-- Ausgangslage (Live-Katalog 12.12.2026): termin_media_read, fundbuero_read, termin_media_upload, fundbuero_upload und
-- „termin-anhang lesen“ prüfen nur den Bucket (bzw. ob der Anhang an einem Termin hängt, der kein Trainermeeting ist).
-- Jede Sitzung mit der Rolle authenticated erfüllt das – auch ein anonymes Konto, das sich jeder mit dem öffentlichen
-- Schlüssel über /auth/v1/signup holen kann. Die Wappen-Regeln tragen „nur Trainer“ im Namen, prüfen es aber nicht, und
-- der öffentliche Bucket nimmt SVG an.
--
-- Danach:
--   termin_media  lesen: Trainer und Eltern alles; das gekoppelte Kindergerät nur Fotos aus einer veröffentlichten
--                 Adler-Nest-Ausgabe (genau die liefert ihm heft_medien). Hochladen: Trainer und Eltern, als Besitzer.
--   fundbuero     lesen und hochladen: Trainer und Eltern. Das Kindergerät lädt md-fundbuero.js und md-kasse.js nicht.
--   termin-anhang lesen: Trainer; Eltern für Termine, die sie sehen. Das Kindergerät lädt md-termin-anhang.js nicht.
--   wappen        schreiben, ändern, löschen nur Trainer; kein SVG mehr. Lesen bleibt öffentlich (Turnierseiten ohne
--                 Anmeldung laden die Wappen über die öffentliche Adresse). Vorhandene Dateien bleiben unberührt.
--   Tabellenzeilen derselben Wege (Galerie-, Fundbüro- und Börse-Eintrag anlegen, Termin-Anhänge lesen): dieselbe Grenze.
--   Ebenso die RPCs dieser Wege (fundbuero_board, fundbuero_claim, boerse_reservieren, termin_gallery) und „boerse read“:
--   bisher nur sitzung_gueltig(), das gekoppelte Kindergerät las Fundbüro- und Börse-Texte, klärte Fundstücke,
--   reservierte Börse-Stücke und listete alle Galeriepfade. Jetzt Trainer und Eltern, kein anonymes Konto.
--   ta_lesen erbt termine_read über die Unterabfrage. 20261212_v1029_termine_angemeldet.sql (M8) stellt termine_read
--   auf authenticated mit sitzung_gueltig() um – dieselbe Grenze, die ta_lesen selbst prüft; die Reihenfolge ist egal.
-- Unverändert, weil dort schon eine Rollen- oder Sitzungsprüfung greift: backups, belege (Haushalts-App), heft_media,
-- kabine-lob, kasse-belege, rufe-anhang, spielerfotos, videos. Löschregeln von termin_media und fundbuero bleiben
-- („eigene Datei oder Trainer“) – ein anonymes Konto besitzt danach keine Datei mehr.
-- Edge Functions arbeiten mit service_role (umgeht RLS) und sind nicht betroffen.

begin;

-- ── 0. Hilfsfunktion: Steht dieses Galeriefoto in einer veröffentlichten Ausgabe des Adler Nest? ────────────────
create or replace function public.termin_media_im_heft(p_name text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.heft_ausgabe a
                   join public.termin_media m on m.id = any(a.foto_ids)
                  where a.status = 'veroeffentlicht' and m.foto_path = p_name);
$$;
comment on function public.termin_media_im_heft(text) is
  'v1029: true, wenn das Foto (Pfad im Bucket termin_media) in einer veröffentlichten heft_ausgabe steht. Grenze für das Kindergerät.';
revoke all on function public.termin_media_im_heft(text) from public, anon;
grant execute on function public.termin_media_im_heft(text) to authenticated;

-- ── 1. termin_media (Spieltagsfotos, Turnierpläne) ────────────────────────────────────────────────────────────
drop policy if exists termin_media_read on storage.objects;
create policy termin_media_read on storage.objects for select to authenticated using (
  bucket_id = 'termin_media'
  and (select public.sitzung_gueltig())
  and (not (select public.ist_anonym()) or public.termin_media_im_heft(name)));

drop policy if exists termin_media_upload on storage.objects;
create policy termin_media_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'termin_media'
  and owner = (select auth.uid())
  and (select public.sitzung_gueltig())
  and not (select public.ist_anonym()));

-- ── 2. fundbuero (Fundbüro und Börse) ───────────────────────────────────────────────────────────────────────────
drop policy if exists fundbuero_read on storage.objects;
create policy fundbuero_read on storage.objects for select to authenticated using (
  bucket_id = 'fundbuero'
  and (select public.sitzung_gueltig())
  and not (select public.ist_anonym()));

drop policy if exists fundbuero_upload on storage.objects;
create policy fundbuero_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'fundbuero'
  and owner = (select auth.uid())
  and (select public.sitzung_gueltig())
  and not (select public.ist_anonym()));

-- ── 3. termin-anhang (Spielpläne der Gastgeber, v789) ────────────────────────────────────────────────────────────
drop policy if exists "termin-anhang lesen" on storage.objects;
create policy "termin-anhang lesen" on storage.objects for select to authenticated using (
  bucket_id = 'termin-anhang'
  and ((select public.is_trainer())
       or ((select public.sitzung_gueltig()) and not (select public.ist_anonym()) and public.termin_anhang_lesbar(name))));

-- ── 4. wappen (M11): nur Trainer schreiben, kein SVG ───────────────────────────────────────────────────────────
drop policy if exists "wappen schreiben nur Trainer" on storage.objects;
create policy "wappen schreiben nur Trainer" on storage.objects for insert to authenticated
  with check (bucket_id = 'wappen' and (select public.is_trainer()));
drop policy if exists "wappen aendern nur Trainer" on storage.objects;
create policy "wappen aendern nur Trainer" on storage.objects for update to authenticated
  using (bucket_id = 'wappen' and (select public.is_trainer()))
  with check (bucket_id = 'wappen' and (select public.is_trainer()));
drop policy if exists "wappen loeschen nur Trainer" on storage.objects;
create policy "wappen loeschen nur Trainer" on storage.objects for delete to authenticated
  using (bucket_id = 'wappen' and (select public.is_trainer()));
-- „wappen oeffentlich lesbar“ bleibt unverändert.
update storage.buckets
   set allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif']
 where id = 'wappen';

-- ── 5. Tabellenzeilen derselben Wege ─────────────────────────────────────────────────────────────────────────────
drop policy if exists termin_media_insert on public.termin_media;
create policy termin_media_insert on public.termin_media for insert to authenticated with check (
  uploader_uid = (select auth.uid()) and (select public.sitzung_gueltig()) and not (select public.ist_anonym()));

drop policy if exists fundbuero_insert on public.fundbuero;
create policy fundbuero_insert on public.fundbuero for insert to authenticated with check (
  uploader_uid = (select auth.uid()) and (select public.sitzung_gueltig()) and not (select public.ist_anonym()));

drop policy if exists "boerse insert" on public.boerse_listings;
create policy "boerse insert" on public.boerse_listings for insert to authenticated with check (
  created_by = (select auth.uid()) and (select public.sitzung_gueltig()) and not (select public.ist_anonym()));

drop policy if exists ta_lesen on public.termin_anhang;
create policy ta_lesen on public.termin_anhang for select to authenticated using (
  (select public.sitzung_gueltig()) and not (select public.ist_anonym())
  and exists (select 1 from public.termine t where t.id = termin_id));   -- termine_read gilt mit: Trainermeetings nur fürs Trainerteam

-- ── 5b. RPC-Wege derselben Funktionen: kein anonymes Konto (das Kindergerät lädt Galerie, Fundbüro und Börse nicht) ──
-- Signaturen, Defaults und Rückgabe wie live. Rechte wie live: nur authenticated (die *_roh nur service_role).
create or replace function public.fundbuero_board()
returns table(id bigint, titel text, beschreibung text, foto_path text, status text, gefunden_am date, claimed_label text)
language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() or public.ist_anonym() then return; end if; return query select * from public.fundbuero_board_roh(); end $$;

create or replace function public.fundbuero_claim(p_id bigint, p_label text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() or public.ist_anonym() then return; end if; perform public.fundbuero_claim_roh(p_id, p_label); end $$;

create or replace function public.boerse_reservieren(p_id bigint, p_frei boolean default false)
returns json language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() or public.ist_anonym() then return null; end if; return public.boerse_reservieren_roh(p_id, p_frei); end $$;

create or replace function public.termin_gallery(p_termin bigint)
returns table(id bigint, foto_path text, created_at timestamptz)
language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() or public.ist_anonym() then return; end if; return query select * from public.termin_gallery_roh(p_termin); end $$;

drop policy if exists "boerse read" on public.boerse_listings;
create policy "boerse read" on public.boerse_listings for select to authenticated
  using ((select public.sitzung_gueltig()) and not (select public.ist_anonym()));
revoke all on function public.fundbuero_board(), public.fundbuero_claim(bigint, text), public.boerse_reservieren(bigint, boolean),
  public.termin_gallery(bigint) from public, anon;
grant execute on function public.fundbuero_board(), public.fundbuero_claim(bigint, text), public.boerse_reservieren(bigint, boolean),
  public.termin_gallery(bigint) to authenticated;

-- ── 6. Selbstkontrolle: bricht ab (und rollt alles zurück), wenn eine Regel die Sitzung nicht prüft ──────────────
do $$
begin
  if exists (select 1 from storage.buckets where id = 'wappen' and 'image/svg+xml' = any(allowed_mime_types)) then
    raise exception 'v1029: Bucket wappen nimmt noch SVG an';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
              and policyname in ('termin_media_read','termin_media_upload','fundbuero_read','fundbuero_upload','termin-anhang lesen')
              and coalesce(qual, with_check) !~ 'sitzung_gueltig') then
    raise exception 'v1029: Speicher-Regel ohne sitzung_gueltig()';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
              and policyname like 'wappen % nur Trainer' and coalesce(qual, with_check) !~ 'is_trainer') then
    raise exception 'v1029: Wappen-Regel ohne is_trainer()';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public'
              and (tablename, policyname) in (('termin_media','termin_media_insert'), ('fundbuero','fundbuero_insert'),
                   ('boerse_listings','boerse insert'), ('boerse_listings','boerse read'), ('termin_anhang','ta_lesen'))
              and coalesce(qual, with_check) !~ 'ist_anonym') then
    raise exception 'v1029: Tabellen-Regel ohne ist_anonym()';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
              and p.proname in ('fundbuero_board','fundbuero_claim','boerse_reservieren','termin_gallery') and p.prosrc !~ 'ist_anonym') then
    raise exception 'v1029: RPC ohne ist_anonym()';
  end if;
end $$;

commit;
