-- v1049 · Clips vom Spieltag (Charles 20.12.2026, Entwurf freigegeben)
-- Eltern laden bei Spiel und Turnier kurze Clips hoch: bis 30 Sekunden, höchstens 3 je Familie und Termin, ab dem Spieltag
-- bis 7 Tage danach. Sichtbar sofort für angemeldete Adler-Familien und Trainer (alle aktiven Kinder haben die
-- Video-Einwilligung), nie öffentlich. Nach 60 Tagen ausgeblendet; die Trainer-App löscht abgelaufene Dateien über die
-- Speicher-Schnittstelle (direktes Löschen in storage.objects ist gesperrt). Speicher: geschützter Bucket „videos“,
-- Pfad clips/<termin>/<konto>/<name>.

create table if not exists public.termin_clip (
  id         bigserial primary key,
  termin_id  bigint not null references public.termine(id) on delete cascade,
  pfad       text not null unique check (pfad ~ '^clips/[0-9]+/[0-9a-f-]{36}/[A-Za-z0-9_-]+\.(mp4|mov)$'),
  dauer_s    integer not null check (dauer_s between 1 and 31),
  groesse    bigint  not null check (groesse between 1 and 52428800),
  uploader   uuid not null,
  familie    bigint,
  created_at timestamptz not null default now()
);
create index if not exists termin_clip_termin on public.termin_clip(termin_id, created_at);
alter table public.termin_clip enable row level security;
revoke all on public.termin_clip from anon, public;
grant select on public.termin_clip to authenticated;
grant usage, select on sequence public.termin_clip_id_seq to authenticated;
drop policy if exists tc_lesen on public.termin_clip;
create policy tc_lesen on public.termin_clip for select to authenticated
  using (public.sitzung_gueltig() and created_at > now() - interval '60 days');
comment on table public.termin_clip is 'v1049: Clips der Eltern zu Spiel und Turnier (bis 30 s, 3 je Familie, 60 Tage).';

-- Familie = kleinste Kind-ID des angemeldeten Kontos (Eltern mit mehreren Kindern zählen einmal)
create or replace function public._clip_familie() returns bigint
language sql stable security definer set search_path to 'public' as $$
  select min(e.spieler_id)::bigint from public.eltern_kinder e
   where lower(e.email) = lower(coalesce((select auth.jwt()) ->> 'email', ''));
$$;
revoke all on function public._clip_familie() from public, anon;

-- Darf das Konto hier noch einen Clip hochladen? {darf, frei, grund}
create or replace function public.clip_darf(p_termin bigint) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare t record; v_fam bigint; v_n int; v_heute date := (now() at time zone 'Europe/Berlin')::date; v_tag date;
begin
  if not public.ist_eltern_oder_trainer() then return jsonb_build_object('darf',false,'frei',0,'grund','anmeldung'); end if;
  select id, typ, datum into t from public.termine where id = p_termin;
  if t.id is null or t.typ not in ('spiel','turnier') or t.datum !~ '^\d{4}-\d{2}-\d{2}' then
    return jsonb_build_object('darf',false,'frei',0,'grund','termin'); end if;
  v_tag := left(t.datum,10)::date;
  if not public.is_trainer() and (v_heute < v_tag or v_heute > v_tag + 7) then
    return jsonb_build_object('darf',false,'frei',0,'grund','zeit'); end if;
  if public.is_trainer() then return jsonb_build_object('darf',true,'frei',99,'grund',null); end if;
  v_fam := public._clip_familie();
  select count(*) into v_n from public.termin_clip c
   where c.termin_id = p_termin and (c.uploader = auth.uid() or (v_fam is not null and c.familie = v_fam));
  return jsonb_build_object('darf', v_n < 3, 'frei', greatest(0, 3 - v_n), 'grund', case when v_n >= 3 then 'voll' end);
end $$;
revoke all on function public.clip_darf(bigint) from public, anon;
grant execute on function public.clip_darf(bigint) to authenticated;

-- Nach dem Hochladen anmelden; prüft dieselben Regeln noch einmal
create or replace function public.clip_anmelden(p_termin bigint, p_pfad text, p_dauer integer, p_groesse bigint) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare d jsonb; v_id bigint;
begin
  d := public.clip_darf(p_termin);
  if not coalesce((d->>'darf')::boolean,false) then raise exception 'clip_nicht_erlaubt:%', coalesce(d->>'grund','?'); end if;
  if p_pfad not like 'clips/' || p_termin::text || '/' || auth.uid()::text || '/%' then raise exception 'clip_pfad'; end if;
  insert into public.termin_clip(termin_id, pfad, dauer_s, groesse, uploader, familie)
  values (p_termin, p_pfad, p_dauer, p_groesse, auth.uid(), public._clip_familie())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.clip_anmelden(bigint,text,integer,bigint) from public, anon;
grant execute on function public.clip_anmelden(bigint,text,integer,bigint) to authenticated;

-- Entfernen: wer hochgeladen hat, oder Trainer (die Datei darf nur dieses Konto bzw. ein Trainer löschen); gibt den Pfad zurück, die App löscht danach die Datei
create or replace function public.clip_entfernen(p_id bigint) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_pfad text;
begin
  delete from public.termin_clip c
   where c.id = p_id
     and (public.is_trainer() or c.uploader = auth.uid())
  returning c.pfad into v_pfad;
  if v_pfad is null then raise exception 'clip_nicht_gefunden'; end if;
  return v_pfad;
end $$;
revoke all on function public.clip_entfernen(bigint) from public, anon;
grant execute on function public.clip_entfernen(bigint) to authenticated;

-- Abgelaufene Clips (älter als 60 Tage) für die Trainer-App, die die Dateien löscht
create or replace function public.clips_abgelaufen() returns table(id bigint, pfad text)
language sql stable security definer set search_path to 'public' as $$
  select c.id, c.pfad from public.termin_clip c
   where public.is_trainer() and c.created_at <= now() - interval '60 days'
   order by c.created_at limit 50;
$$;
revoke all on function public.clips_abgelaufen() from public, anon;
grant execute on function public.clips_abgelaufen() to authenticated;

-- Speicher: Eltern schreiben und löschen nur unter clips/<termin>/<eigenes Konto>/; Videos vom iPhone kommen als QuickTime
update storage.buckets set allowed_mime_types = array['video/mp4','video/quicktime'] where id = 'videos';
drop policy if exists "videos clips eltern schreiben" on storage.objects;
create policy "videos clips eltern schreiben" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and name like 'clips/%/' || auth.uid()::text || '/%' and public.ist_eltern_oder_trainer());
drop policy if exists "videos clips eltern loeschen" on storage.objects;
create policy "videos clips eltern loeschen" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and name like 'clips/%/' || auth.uid()::text || '/%' and public.ist_eltern_oder_trainer());
