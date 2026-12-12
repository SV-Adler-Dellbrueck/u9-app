-- v1029: was die Attrappe für ticker_post und kind_training zusätzlich braucht (wie in Supabase, stark vereinfacht).
-- Vor v751 einspielen (kt_schreiben braucht kind_zeit_uebrig). ticker_post steht in keiner Migration im Repo; hier die Fassung
-- aus der Datenbank vom 12.12.2026 (vor v1029) – für die Gegenprobe ohne die v1029-Migration.
create or replace function public.kind_zeit_uebrig() returns boolean language sql stable security definer set search_path to 'public' as $$ select true $$;
create table if not exists public.matchday(datum text primary key, delegate_token uuid, ticker_open boolean);
create table if not exists public.ticker_events(id bigserial primary key, datum text, text text, typ text default 'aktion', minute text, source text default 'trainer', created_at timestamptz default now(), runde smallint);
CREATE OR REPLACE FUNCTION public.ticker_post(p_token uuid, p_text text, p_typ text DEFAULT 'aktion'::text, p_minute text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_datum text;
  v_last timestamptz;
begin
  select datum into v_datum from matchday where delegate_token = p_token and ticker_open = true;
  if v_datum is null then
    return false;
  end if;
  if p_text is null or length(trim(p_text)) = 0 or length(p_text) > 200 then
    return false;
  end if;
  select max(created_at) into v_last from ticker_events where datum = v_datum and source = 'delegate';
  if v_last is not null and v_last > now() - interval '2 seconds' then
    return false;
  end if;
  insert into ticker_events (datum, text, typ, minute, source)
  values (v_datum, p_text, coalesce(p_typ, 'aktion'), p_minute, 'delegate');
  return true;
end;
$function$
;
-- kabine_config mit den Regeln vom 12.12.2026 (vor v1029): kc_sel gilt für public mit sitzung_gueltig(), kc_write nur Trainer
create table if not exists public.kabine_config(id integer primary key, code_hash text);
alter table public.kabine_config enable row level security;
drop policy if exists kc_sel on public.kabine_config;
create policy kc_sel on public.kabine_config for select using (public.sitzung_gueltig());
drop policy if exists kc_write on public.kabine_config;
create policy kc_write on public.kabine_config for all to authenticated using (public.is_trainer()) with check (public.is_trainer());
