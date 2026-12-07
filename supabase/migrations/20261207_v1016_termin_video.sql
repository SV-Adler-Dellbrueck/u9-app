-- v1016 · Video zum Termin (Charles 07.12.2026: „Das Video der Weihnachtsfeier in der App hinterlegen“; Ort: Karte in
-- „Für euch“ + Termin; nur ansehen). Ein Video je Termin im geschützten Speicher „videos“: lesen nur angemeldete
-- Team-Konten (sitzung_gueltig), schreiben nur Trainer. Kinder und Eltern stehen darin mit Namen und Bild – deshalb
-- kein öffentlicher Speicher und kein fremder Dienst.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 104857600, array['video/mp4'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "videos lesen" on storage.objects;
drop policy if exists "videos trainer schreiben" on storage.objects;
drop policy if exists "videos trainer aendern" on storage.objects;
drop policy if exists "videos trainer loeschen" on storage.objects;
create policy "videos lesen" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and public.sitzung_gueltig());
create policy "videos trainer schreiben" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.is_trainer());
create policy "videos trainer aendern" on storage.objects for update to authenticated
  using (bucket_id = 'videos' and public.is_trainer()) with check (bucket_id = 'videos' and public.is_trainer());
create policy "videos trainer loeschen" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and public.is_trainer());

create table if not exists public.termin_video (
  termin_id  bigint primary key references public.termine(id) on delete cascade,
  pfad       text   not null check (pfad ~ '^[0-9]+/[A-Za-z0-9_-]{1,64}\.mp4$'),
  titel      text   check (titel is null or char_length(btrim(titel)) between 1 and 60),
  von        uuid   default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.termin_video enable row level security;
revoke all on public.termin_video from anon, public;
grant select, insert, update, delete on public.termin_video to authenticated;
drop policy if exists tv_lesen on public.termin_video;
drop policy if exists tv_trainer on public.termin_video;
create policy tv_lesen on public.termin_video for select to authenticated using (public.sitzung_gueltig());
create policy tv_trainer on public.termin_video for all to authenticated using (public.is_trainer()) with check (public.is_trainer());
