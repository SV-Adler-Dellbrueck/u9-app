-- v1051 · Clips (Charles 21.12.2026): bis 100 MB je Clip (die Grenze eines Cloudflare-Workers im kostenlosen Tarif) und
-- 5 Clips je Kind und Termin statt 3 je Familie. Beide Elternteile eines Kindes teilen sich die 5; eine Familie mit zwei
-- Kindern hat 10. Trainer ohne Grenze. Familie wie bisher über _clip_familie() (kleinste Kind-ID des Kontos).
-- Vorab gesichert: Live-Definition von clip_darf unter /root/adler-sicherung/.

alter table public.termin_clip drop constraint if exists termin_clip_groesse_check;
alter table public.termin_clip add constraint termin_clip_groesse_check check (groesse between 1 and 100000000);

create or replace function public._clip_kinder() returns integer
language sql stable security definer set search_path to 'public' as $$
  select count(distinct e.spieler_id)::int from public.eltern_kinder e
   where lower(e.email) = lower(coalesce((select auth.jwt()) ->> 'email', ''));
$$;
revoke all on function public._clip_kinder() from public, anon;

create or replace function public.clip_darf(p_termin bigint) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare t record; v_fam bigint; v_n int; v_max int; v_heute date := (now() at time zone 'Europe/Berlin')::date; v_tag date;
begin
  if not public.ist_eltern_oder_trainer() then return jsonb_build_object('darf',false,'frei',0,'grund','anmeldung'); end if;
  select id, typ, datum into t from public.termine where id = p_termin;
  if t.id is null or t.typ not in ('training','spiel','turnier') or t.datum !~ '^\d{4}-\d{2}-\d{2}' then
    return jsonb_build_object('darf',false,'frei',0,'grund','termin'); end if;
  v_tag := left(t.datum,10)::date;
  if not public.is_trainer() and v_heute < v_tag then
    return jsonb_build_object('darf',false,'frei',0,'grund','zeit'); end if;
  if public.is_trainer() then return jsonb_build_object('darf',true,'frei',99,'max',99,'grund',null); end if;
  v_fam := public._clip_familie();
  v_max := 5 * greatest(1, public._clip_kinder());   -- v1051: 5 je Kind
  select count(*) into v_n from public.termin_clip c
   where c.termin_id = p_termin and (c.uploader = auth.uid() or (v_fam is not null and c.familie = v_fam));
  return jsonb_build_object('darf', v_n < v_max, 'frei', greatest(0, v_max - v_n), 'max', v_max, 'grund', case when v_n >= v_max then 'voll' end);
end $$;
revoke all on function public.clip_darf(bigint) from public, anon;
grant execute on function public.clip_darf(bigint) to authenticated;
