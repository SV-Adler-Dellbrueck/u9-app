-- v1049 · Clips vom Spieltag (Charles 20.12.2026, Entwurf freigegeben; Ablage auf seinen Wunsch kostenlos und dauerhaft)
-- Eltern laden bei Training, Spiel und Turnier kurze Clips hoch: bis 30 Sekunden, höchstens 3 je Familie und Termin, ab dem
-- Termin, auch bei vergangenen Terminen (Charles 20.12.: „Eltern sollen auch vergangene Termine sehen … Fotos und Videos hochladen“). Sichtbar sofort für angemeldete Adler-Familien und Trainer (alle aktiven Kinder haben die
-- Video-Einwilligung), nie öffentlich. Gelöscht wird nichts automatisch („R2, nichts löschen“).
-- Die Dateien liegen NICHT im Supabase-Speicher, sondern in Cloudflare R2 (Worker tools/clips-worker/worker.mjs,
-- EU-Rechtsraum): 10 GB frei und Ansehen ohne Datenverkehrs-Grenze. Hier stehen nur Liste, Regeln und Rechte; der Worker
-- fragt mit dem Anmelde-Token der Eltern clip_darf, termin_clip (RLS) und clip_rolle ab.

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
  using (public.sitzung_gueltig());
comment on table public.termin_clip is 'v1049: Clips der Eltern zu Training, Spiel und Turnier (bis 30 s, 3 je Familie); Dateien in Cloudflare R2.';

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
  if t.id is null or t.typ not in ('training','spiel','turnier') or t.datum !~ '^\d{4}-\d{2}-\d{2}' then
    return jsonb_build_object('darf',false,'frei',0,'grund','termin'); end if;
  v_tag := left(t.datum,10)::date;
  if not public.is_trainer() and v_heute < v_tag then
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

-- Rolle für den Worker (Trainer dürfen fremde Dateien löschen) und Speicherstand für die Trainer-Anzeige
create or replace function public.clip_rolle() returns text
language sql stable security definer set search_path to 'public' as $$
  select case when public.is_trainer() then 'trainer' when public.ist_eltern_oder_trainer() then 'eltern' end;
$$;
revoke all on function public.clip_rolle() from public, anon;
grant execute on function public.clip_rolle() to authenticated;

create or replace function public.clip_speicher() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select case when public.is_trainer()
    then jsonb_build_object('bytes', coalesce(sum(groesse),0), 'anzahl', count(*)) end
  from public.termin_clip;
$$;
revoke all on function public.clip_speicher() from public, anon;
grant execute on function public.clip_speicher() to authenticated;
