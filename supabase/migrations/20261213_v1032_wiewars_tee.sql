-- v1032 · Charles 13.12.2026 (Entwurf freigegeben): „Wie war's?“ fragt nach dem Eindruck des Kindes und zeigt, was geübt wurde
-- (mit Ziel, kurz – Gesprächsstoff statt „gut“); dazu eine zusätzliche eigene Tee-Kanne außerhalb der Tee-Staffel, gezählt in
-- „Grillhütte & Helfen“.
-- Idempotent: mehrfach einspielbar, alles in einer Transaktion.
-- Vorab (nur lesen, als Rückweg sichern): pg_get_functiondef von helfer_uebersicht und training_rueckblick_roh.
-- Danach (nur lesen): select public._uebung_ziel('Pylonen-Spiel – Läufer gegen Wächter'); tee_extra hat RLS, keine Regel für Eltern.

begin;

-- ═══ 1 · Ziel einer Übung: erster Satz unter „ZIEL“ in der langen Beschreibung, sonst die Kurzfassung ═══
create or replace function public._uebung_ziel(p_name text)
returns text language sql stable security definer set search_path to 'public' as $$
  select left(coalesce(
           nullif(trim(substring(substring(tf.ablauf_lang from 'ZIEL[ \t]*\n[ \t]*([^\n]+)') from '^(.+?[.!?])(\s|$)')), ''),
           nullif(trim(substring(tf.ablauf_lang from 'ZIEL[ \t]*\n[ \t]*([^\n]+)')), ''),
           nullif(trim(tf.kurz), '')), 160)
    from public.trainingsformen tf where tf.name = p_name order by tf.id limit 1
$$;
revoke all on function public._uebung_ziel(text) from public, anon, authenticated;

-- ═══ 2 · Trainings-Rückblick liefert je Einheit zusätzlich bis zu vier Übungen mit Ziel ═══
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
    select json_agg(json_build_object('datum', x.datum, 'themen', x.themen, 'uebungen', x.uebungen) order by x.datum desc)
    from (
      select tp.datum,
             (select json_agg(distinct e->>'formName')
                from jsonb_array_elements(tp.plan) e
               where coalesce(e->>'formName','') <> '') as themen,
             (select json_agg(json_build_object('name', u.name, 'ziel', public._uebung_ziel(u.name)) order by u.pos)
                from (select e->>'formName' as name, min(o) as pos
                        from jsonb_array_elements(tp.plan) with ordinality as a(e, o)
                       where coalesce(e->>'formName','') <> '' group by 1 order by 2 limit 4) u) as uebungen   -- v1032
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

-- ═══ 3 · Eigene Kanne zusätzlich (je Termin und Familie einmal; nur über die beiden Funktionen) ═══
create table if not exists public.tee_extra (
  id bigint generated always as identity primary key,
  termin_id bigint not null references public.termine(id) on delete cascade,
  kind_id bigint not null references public.kader(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (termin_id, kind_id)
);
alter table public.tee_extra enable row level security;
drop policy if exists tee_extra_trainer_lesen on public.tee_extra;
create policy tee_extra_trainer_lesen on public.tee_extra for select to authenticated using (public.is_trainer());
revoke all on public.tee_extra from anon;

-- Stand für die Box: Zahl der Familien mit eigener Kanne und ob die eigene Familie dabei ist.
create or replace function public.tee_extra_stand(p_termin_id bigint)
returns json language sql stable security definer set search_path to 'public' as $$
  select case when not public.sitzung_gueltig() or public.ist_anonym() then null else json_build_object(
    'anzahl', (select count(distinct public.rufe_familie(x.kind_id)) from public.tee_extra x where x.termin_id = p_termin_id),
    'mein', exists(select 1 from public.tee_extra x join public.eltern_kinder ek on ek.spieler_id = x.kind_id
                    where x.termin_id = p_termin_id and lower(ek.email) = lower(coalesce(auth.jwt()->>'email', ''))))
  end
$$;
revoke all on function public.tee_extra_stand(bigint) from public, anon;
grant execute on function public.tee_extra_stand(bigint) to authenticated;

-- Ein- und austragen: nur Eltern mit Kind, nur bis zum Ende des Termintags, nicht bei abgesagten Terminen.
create or replace function public.tee_extra_setzen(p_termin_id bigint, p_an boolean)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_kind bigint; v_t record;
begin
  if not public.sitzung_gueltig() or public.ist_anonym() then raise exception 'nicht_erlaubt'; end if;
  select ek.spieler_id into v_kind from public.eltern_kinder ek
   where lower(ek.email) = lower(coalesce(auth.jwt()->>'email', '')) order by ek.spieler_id limit 1;
  if v_kind is null then raise exception 'keine_familie'; end if;
  select id, datum, platz_status into v_t from public.termine where id = p_termin_id;
  if v_t.id is null or coalesce(v_t.platz_status, '') = 'abgesagt' then raise exception 'kein_termin'; end if;
  if v_t.datum < to_char((now() at time zone 'Europe/Berlin')::date, 'YYYY-MM-DD') then raise exception 'vorbei'; end if;
  if p_an then
    insert into public.tee_extra (termin_id, kind_id, user_id)
    select p_termin_id, v_kind, auth.uid()
     where not exists (select 1 from public.tee_extra x where x.termin_id = p_termin_id
                         and public.rufe_familie(x.kind_id) = public.rufe_familie(v_kind));
  else
    delete from public.tee_extra x where x.termin_id = p_termin_id
       and public.rufe_familie(x.kind_id) = public.rufe_familie(v_kind);
  end if;
  return public.tee_extra_stand(p_termin_id);
end $$;
revoke all on function public.tee_extra_setzen(bigint, boolean) from public, anon;
grant execute on function public.tee_extra_setzen(bigint, boolean) to authenticated;

-- ═══ 4 · „Grillhütte & Helfen“ zählt die eigene Kanne in einer eigenen Spalte (tee_extra) ═══
CREATE OR REPLACE FUNCTION public.helfer_uebersicht()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ab text := to_char(public.saison_beginn(), 'YYYY-MM-DD');
  v_heute text := to_char(current_date, 'YYYY-MM-DD');
  v_plaetze smallint;
  v_erg json;
begin
  if not public.sitzung_gueltig() or public.ist_anonym() then return null; end if;
  if not (public.is_trainer() or exists(select 1 from eltern_kinder e where lower(e.email)=lower(coalesce(auth.jwt()->>'email','')))) then return null; end if;
  select coalesce(max(dienst_plaetze),2) into v_plaetze from team_config;

  with fam as (   -- Familien mit Elternzugang, je Familie ein Name aus den Vornamen der aktiven Kinder
    select public.rufe_familie(k.id) as fid,
           string_agg(k.name, ' & ' order by k.id) as name,
           bool_or(public.is_parent_of(k.id)) as eigene
      from kader k
     where coalesce(k.aktiv, true) and exists(select 1 from eltern_kinder e where e.spieler_id=k.id)
     group by 1
  ),
  helfer as (     -- Helferlisten je Termin, über die Mail des Kontos der Familie zugeordnet
    select public.rufe_familie(ek.spieler_id) as fid, h.aufgabe, h.termin_id
      from event_helfer h
      join termine te on te.id=h.termin_id and te.datum >= v_ab and te.datum <= v_heute
      join auth.users u on u.id=h.user_id
      join eltern_kinder ek on lower(ek.email)=lower(u.email)
     group by 1, 2, 3
  ),
  betr as (       -- beim Training geblieben (Zusage „ich bleibe“), je Familie und Termin einmal
    select distinct public.rufe_familie(b.spieler_id) as fid, b.termin_id
      from betreuung b join termine te on te.id=b.termin_id
     where b.will_stay and te.datum >= v_ab and te.datum <= v_heute
  ),
  grill as (      -- v956: ein geteilter Dienst zählt für beide Familien je ½
    select fid, sum(w)::numeric n from (
      select public.rufe_familie(case when d.status='uebernommen' then d.uebernommen_kind else d.kind_id end) as fid,
             case when d.geteilt_kind is null then 1.0 else 0.5 end as w
        from dienst_einteilung d join termine te on te.id=d.termin_id
       where d.dienst='grillhuette' and te.datum >= v_ab and te.datum <= v_heute
         and (case when d.status='uebernommen' then d.uebernommen_kind else d.kind_id end) is not null
      union all
      select public.rufe_familie(d.geteilt_kind), 0.5
        from dienst_einteilung d join termine te on te.id=d.termin_id
       where d.dienst='grillhuette' and te.datum >= v_ab and te.datum <= v_heute and d.geteilt_kind is not null
    ) x group by fid
  ),
  zaehl as (
    select f.name, f.eigene,
           coalesce((select n from grill g where g.fid=f.fid),0) as grill,
           (select count(*)::int from helfer h where h.fid=f.fid and h.aufgabe ilike '%Tee%')
             + (select count(*)::int from public.tee_staffel_log l join termine te on te.id=l.termin_id
                 where public.rufe_familie(l.kind_id)=f.fid and te.datum >= v_ab and coalesce(te.platz_status,'') <> 'abgesagt'
                   and public.tee_termin_beginn(te.id) <= now()) as tee,   -- v1028: Tee-Staffel
           (select count(distinct x.termin_id)::int from public.tee_extra x join termine te on te.id=x.termin_id
             where public.rufe_familie(x.kind_id)=f.fid and te.datum >= v_ab and coalesce(te.platz_status,'') <> 'abgesagt'
               and public.tee_termin_beginn(te.id) <= now()) as tee_extra,   -- v1032: eigene Kanne zusätzlich
           (select count(*)::int from helfer h where h.fid=f.fid and (h.aufgabe ilike '%Tore%' or h.aufgabe ilike '%Aufbau%')) as aufbau,
           (select count(*)::int from helfer h where h.fid=f.fid and h.aufgabe ilike '%Abbau%') as abbau,
           (select count(*)::int from betr b where b.fid=f.fid)
             + (select count(*)::int from helfer h where h.fid=f.fid and h.aufgabe ilike '%Betreuung%') as betreuung
      from fam f
  ),
  heim as (
    select te.id, te.datum, te.uhrzeit, coalesce(te.gegner, te.titel) as gegner, coalesce(te.grill_plaetze, v_plaetze) as plaetze,
           (select coalesce(json_agg(json_build_object(
              'dienst_id', d.id, 'platz', coalesce(d.platz,1), 'status', d.status,
              'familie', (select f.name from fam f where f.fid=public.rufe_familie(case when d.status='uebernommen' then d.uebernommen_kind else d.kind_id end)),
              'eigene', coalesce(case when d.status='uebernommen' then d.uebernommen_von=auth.uid() or public.is_parent_of(d.uebernommen_kind)
                                      else public.is_parent_of(d.kind_id) end, false) or coalesce(public.is_parent_of(d.geteilt_kind), false),
              'geteilt_mit', (select f.name from fam f where f.fid=public.rufe_familie(d.geteilt_kind)),   -- v956
              'kann_uebernehmen', coalesce(d.status='freigegeben' and not public.is_parent_of(d.kind_id)
                  and not exists(select 1 from dienst_einteilung d2 where d2.termin_id=te.id and d2.dienst='grillhuette' and d2.id<>d.id
                                   and (public.is_parent_of(d2.kind_id) or d2.uebernommen_von=auth.uid())), false)
            ) order by coalesce(d.platz,1)), '[]'::json)
              from dienst_einteilung d where d.termin_id=te.id and d.dienst='grillhuette') as dienste
      from termine te
     where public.ist_heimtermin(te) and te.datum >= v_heute
       and te.datum <= to_char(current_date + 366, 'YYYY-MM-DD')
       and coalesce(te.platz_status,'') <> 'abgesagt'
     order by te.datum, te.uhrzeit nulls last
  )
  select json_build_object(
    'saison_ab', v_ab,
    'heimspiele', coalesce((select json_agg(json_build_object('termin_id', h.id, 'datum', h.datum, 'uhrzeit', h.uhrzeit, 'gegner', h.gegner, 'plaetze', h.plaetze, 'dienste', h.dienste) order by h.datum, h.uhrzeit) from heim h), '[]'::json),
    'familien', coalesce((select json_agg(json_build_object('familie', z.name, 'eigene', z.eigene, 'grill', z.grill, 'tee', z.tee, 'tee_extra', z.tee_extra, 'aufbau', z.aufbau, 'abbau', z.abbau, 'betreuung', z.betreuung) order by z.name) from zaehl z), '[]'::json)
  ) into v_erg;
  return v_erg;
end $function$;

commit;
