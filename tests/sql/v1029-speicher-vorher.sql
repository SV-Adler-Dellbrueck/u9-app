-- v1029 · Speicher: Stand vor der Migration (Live-Katalog 12.12.2026), nur was die Speicher-Prüfung braucht.
-- Nach tests/sql/supabase-attrappe.sql einspielen, vor supabase/migrations/20261212_v1029_speicher.sql.
-- Die Speicher-Regeln für termin_media, fundbuero und wappen standen bis v1028 nur live (S18) – hier wörtlich abgeschrieben,
-- ebenso die RPCs von Fundbüro, Börse und Galerie (Hülle mit sitzung_gueltig, *_roh nur für service_role).
\set ON_ERROR_STOP 1
create or replace function auth.role() returns text language sql stable as $$ select coalesce(auth.jwt()->>'role','') $$;
grant execute on function auth.role() to anon, authenticated;

-- Termine wie live: alle lesen außer Trainermeetings, schreiben nur Trainer
alter table public.termine enable row level security;
drop policy if exists termine_read on public.termine;
create policy termine_read on public.termine for select using (typ <> 'trainermeeting' or public.is_trainer());
drop policy if exists "termine auth" on public.termine;
create policy "termine auth" on public.termine for all to authenticated using (public.is_trainer()) with check (public.is_trainer());

-- Adler Nest: nur die Spalten, die termin_media_im_heft liest
create table if not exists public.heft_ausgabe(id bigint primary key, status text not null default 'entwurf', foto_ids bigint[] not null default '{}');

-- Galerie (Tabelle) wie live
alter table public.termin_media add column if not exists uploader_uid uuid default auth.uid();
alter table public.termin_media enable row level security;
drop policy if exists termin_media_select on public.termin_media;
create policy termin_media_select on public.termin_media for select to authenticated using (public.is_trainer() or uploader_uid = (select auth.uid()));
drop policy if exists termin_media_insert on public.termin_media;
create policy termin_media_insert on public.termin_media for insert to authenticated with check (uploader_uid = (select auth.uid()));

-- Fundbüro und Börse (Tabellen) wie live
create table if not exists public.fundbuero(id bigserial primary key, titel text, beschreibung text, foto_path text, status text default 'offen',
  gefunden_am date, uploader_uid uuid default auth.uid(), claimed_by_uid uuid, claimed_label text, created_at timestamptz default now());
alter table public.fundbuero enable row level security;
drop policy if exists fundbuero_select on public.fundbuero;
create policy fundbuero_select on public.fundbuero for select to authenticated using (public.is_trainer() or uploader_uid = (select auth.uid()));
drop policy if exists fundbuero_insert on public.fundbuero;
create policy fundbuero_insert on public.fundbuero for insert to authenticated with check (uploader_uid = (select auth.uid()));
create table if not exists public.boerse_listings(id bigserial primary key, titel text, groesse text, preis text, foto_path text,
  created_by uuid default auth.uid(), reserviert_von uuid, created_at timestamptz default now());
alter table public.boerse_listings enable row level security;
drop policy if exists "boerse read" on public.boerse_listings;
create policy "boerse read" on public.boerse_listings for select to authenticated using (public.sitzung_gueltig());
drop policy if exists "boerse insert" on public.boerse_listings;
create policy "boerse insert" on public.boerse_listings for insert to authenticated with check (created_by = (select auth.uid()));
grant select, insert, delete on public.fundbuero, public.boerse_listings, public.termin_media to authenticated;
grant usage on all sequences in schema public to authenticated;

-- RPCs wie live (pg_get_functiondef 12.12.2026): die *_roh tun die Arbeit, die Hülle prüft nur sitzung_gueltig()
create or replace function public.fundbuero_board_roh()
 returns table(id bigint, titel text, beschreibung text, foto_path text, status text, gefunden_am date, claimed_label text)
 language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  return query
    select f.id,f.titel,f.beschreibung,f.foto_path,f.status,f.gefunden_am,f.claimed_label
    from public.fundbuero f
    order by (f.status='offen') desc, f.gefunden_am desc nulls last, f.id desc;
end $$;
create or replace function public.fundbuero_claim_roh(p_id bigint, p_label text default null)
 returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  update public.fundbuero
    set status='geklaert', claimed_by_uid=auth.uid(), claimed_label=coalesce(p_label,'')
    where id=p_id;
end $$;
create or replace function public.boerse_reservieren_roh(p_id bigint, p_frei boolean default false)
 returns json language plpgsql security definer set search_path to 'public' as $$
declare v_row record;
begin
  if auth.uid() is null then return json_build_object('ok',false); end if;
  select * into v_row from boerse_listings where id=p_id;
  if v_row is null then return json_build_object('ok',false); end if;
  if p_frei then
    if v_row.reserviert_von = auth.uid() or v_row.created_by = auth.uid() then
      update boerse_listings set reserviert_von=null where id=p_id;
    end if;
  else
    if v_row.reserviert_von is null then
      update boerse_listings set reserviert_von=auth.uid() where id=p_id;
    end if;
  end if;
  select * into v_row from boerse_listings where id=p_id;
  return json_build_object('ok',true,'reserviert',(v_row.reserviert_von is not null),'von_mir',(v_row.reserviert_von=auth.uid()));
end $$;
create or replace function public.termin_gallery_roh(p_termin bigint)
 returns table(id bigint, foto_path text, created_at timestamptz)
 language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  return query
    select m.id, m.foto_path, m.created_at
    from public.termin_media m
    where m.termin_id = p_termin
    order by m.created_at desc;
end $$;
create or replace function public.fundbuero_board()
 returns table(id bigint, titel text, beschreibung text, foto_path text, status text, gefunden_am date, claimed_label text)
 language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() then return; end if; return query select * from public.fundbuero_board_roh(); end $$;
create or replace function public.fundbuero_claim(p_id bigint, p_label text default null)
 returns void language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() then return; end if; perform public.fundbuero_claim_roh(p_id, p_label); end $$;
create or replace function public.boerse_reservieren(p_id bigint, p_frei boolean default false)
 returns json language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() then return null; end if; return public.boerse_reservieren_roh(p_id, p_frei); end $$;
create or replace function public.termin_gallery(p_termin bigint)
 returns table(id bigint, foto_path text, created_at timestamptz)
 language plpgsql security definer set search_path to 'public' as $$
begin if not public.sitzung_gueltig() then return; end if; return query select * from public.termin_gallery_roh(p_termin); end $$;
revoke all on function public.fundbuero_board_roh(), public.fundbuero_claim_roh(bigint, text), public.boerse_reservieren_roh(bigint, boolean),
  public.termin_gallery_roh(bigint) from public, anon, authenticated;
revoke all on function public.fundbuero_board(), public.fundbuero_claim(bigint, text), public.boerse_reservieren(bigint, boolean),
  public.termin_gallery(bigint) from public, anon;
grant execute on function public.fundbuero_board(), public.fundbuero_claim(bigint, text), public.boerse_reservieren(bigint, boolean),
  public.termin_gallery(bigint) to authenticated;

-- Buckets wie live
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
  ('termin_media', 'termin_media', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('fundbuero', 'fundbuero', false, 5242880, array['image/jpeg','image/png','image/webp']),
  ('wappen', 'wappen', true, 524288, array['image/png','image/jpeg','image/webp','image/svg+xml','image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Speicher-Regeln wie live
drop policy if exists termin_media_read on storage.objects;
create policy termin_media_read on storage.objects for select to authenticated using (bucket_id = 'termin_media');
drop policy if exists termin_media_upload on storage.objects;
create policy termin_media_upload on storage.objects for insert to authenticated with check (bucket_id = 'termin_media' and owner = auth.uid());
drop policy if exists termin_media_del on storage.objects;
create policy termin_media_del on storage.objects for delete to authenticated using (bucket_id = 'termin_media' and (owner = auth.uid() or public.is_trainer()));
drop policy if exists fundbuero_read on storage.objects;
create policy fundbuero_read on storage.objects for select to authenticated using (bucket_id = 'fundbuero');
drop policy if exists fundbuero_upload on storage.objects;
create policy fundbuero_upload on storage.objects for insert to authenticated with check (bucket_id = 'fundbuero' and owner = auth.uid());
drop policy if exists fundbuero_del on storage.objects;
create policy fundbuero_del on storage.objects for delete to authenticated using (bucket_id = 'fundbuero' and (owner = auth.uid() or public.is_trainer()));
drop policy if exists "wappen oeffentlich lesbar" on storage.objects;
create policy "wappen oeffentlich lesbar" on storage.objects for select using (bucket_id = 'wappen');
drop policy if exists "wappen schreiben nur Trainer" on storage.objects;
create policy "wappen schreiben nur Trainer" on storage.objects for insert to authenticated with check (bucket_id = 'wappen' and auth.role() = 'authenticated');
drop policy if exists "wappen aendern nur Trainer" on storage.objects;
create policy "wappen aendern nur Trainer" on storage.objects for update to authenticated using (bucket_id = 'wappen') with check (bucket_id = 'wappen');
drop policy if exists "wappen loeschen nur Trainer" on storage.objects;
create policy "wappen loeschen nur Trainer" on storage.objects for delete to authenticated using (bucket_id = 'wappen');

-- termin-anhang (v789) und videos (v1016, das Vorbild) stehen im Repo und sind live unverändert
\i supabase/migrations/20261105_v789_termin_anhang.sql
\i supabase/migrations/20261207_v1016_termin_video.sql
