-- v1032 · Ausgangslage für den Probelauf (nach Attrappe, v981-vorher, v981, v1028-vorher, v1028): Trainingsplan,
-- Übungen und der Trainings-Rückblick in der Live-Fassung vom 13.12.2026 (vor v1032).
create table if not exists public.trainingsplan(datum date primary key, plan jsonb, kopf jsonb);
create table if not exists public.trainingsformen(id bigserial primary key, name text, kurz text, ablauf_lang text);
CREATE OR REPLACE FUNCTION public.training_rueckblick_roh()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with jetzt as (
    select (now() at time zone 'Europe/Berlin')::date as heute,
           (now() at time zone 'Europe/Berlin')::time as uhr
  )
  select case when (select auth.uid()) is null then '[]'::json else coalesce((
    select json_agg(json_build_object('datum', x.datum, 'themen', x.themen) order by x.datum desc)
    from (
      select tp.datum,
             (select json_agg(distinct e->>'formName')
                from jsonb_array_elements(tp.plan) e
               where coalesce(e->>'formName','') <> '') as themen
        from trainingsplan tp, jetzt j
       where tp.datum >= (now() - interval '7 days')::date
         and (tp.datum < j.heute
              or (tp.datum = j.heute and j.uhr >= coalesce(
                    (select max(coalesce(t.uhrzeit_ende, (t.uhrzeit + interval '90 minutes')::time))
                       from termine t where t.datum = tp.datum::text and t.typ = 'training'),
                    time '23:59:59')))
       order by tp.datum desc limit 3
    ) x where x.themen is not null), '[]'::json) end;
$function$;
create or replace function public.training_rueckblick() returns json language plpgsql security definer set search_path to 'public'
as $$ begin if not public.sitzung_gueltig() then return null; end if; return public.training_rueckblick_roh(); end $$;
