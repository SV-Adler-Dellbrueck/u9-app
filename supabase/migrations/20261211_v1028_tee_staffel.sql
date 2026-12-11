-- v1028 · Tee-Staffel (Charles 11.12.2026, nach Bild freigegeben)
-- Zwei Kannen vom Verein, je Kanne ein Satz Becher. Ablauf wie seit v981 (mitnehmen am Termin ab Beginn, wenn ein eigenes Kind
-- dabei ist; beim nächsten zugesagten Termin „Ja, wir bringen Tee mit“; mit Beginn dieses Termins ist die Kanne wieder am Platz).
-- Neu:
--   ① Die Kanne gehört der Familie, nicht einem Konto: „mein“ gilt für jedes Elternkonto des Kindes (kind_id).
--   ② Trainer können eine Kanne einer Familie zuweisen (tee_kanne_zuweisen) – etwa, um den Stand vor dem Start einzutragen.
--   ③ Jedes mitgebrachte Mal wird gezählt (tee_staffel_log), sobald der Termin begonnen hat und nicht ausfiel; die Zahl steht
--      in „Grillhütte & Helfen“ (helfer_uebersicht, Spalte tee) und beim Trainer in der Anwesenheit.
--   ④ Alle sehen „kommt mit Tee“ (tee_termin_id ist kein Personenbezug); Namen weiter nur für Trainer.
--   ⑤ Die alte Helfer-Aufgabe „🫖 Tee mitbringen“ entfällt: „Ja, wir bringen Tee mit“ schreibt nicht mehr nach event_helfer.
--      Alte Einträge bleiben stehen und zählen weiter.

alter table public.tee_kanne add column if not exists kind_id bigint;

create table if not exists public.tee_staffel_log (
  id bigserial primary key,
  nr smallint not null check (nr between 1 and 2),
  termin_id bigint not null references public.termine(id) on delete cascade,
  user_id uuid,
  kind_id bigint,
  created_at timestamptz not null default now(),
  unique (nr, termin_id)
);
alter table public.tee_staffel_log enable row level security;
revoke all on public.tee_staffel_log from anon, authenticated;
grant select on public.tee_staffel_log to authenticated;
drop policy if exists tee_staffel_log_trainer_lesen on public.tee_staffel_log;
create policy tee_staffel_log_trainer_lesen on public.tee_staffel_log for select to authenticated using (public.is_trainer());

-- Frei: niemand hat sie (weder Konto noch Familie), oder der Termin, zu dem sie mit Tee kam, hat begonnen.
create or replace function public.tee_kanne_ist_frei(k public.tee_kanne)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select (k.user_id is null and k.kind_id is null) or (k.tee_termin_id is not null and exists (
    select 1 from public.termine t where t.id = k.tee_termin_id
       and coalesce(t.platz_status, '') <> 'abgesagt' and public.tee_termin_beginn(t.id) <= now()))
$$;

-- Gehört die Kanne der Familie des angemeldeten Kontos?
create or replace function public.tee_kanne_meine(k public.tee_kanne)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and (k.user_id = auth.uid() or coalesce(public.is_parent_of(k.kind_id), false))
$$;

create or replace function public.tee_kanne_stand()
returns table(nr smallint, frei boolean, mein boolean, seit timestamptz, name text, tee_termin_id bigint)
language sql stable security definer set search_path to 'public' as $$
  select k.nr,
         public.tee_kanne_ist_frei(k),
         (not public.tee_kanne_ist_frei(k)) and public.tee_kanne_meine(k),
         case when public.tee_kanne_ist_frei(k) then null when public.is_trainer() or public.tee_kanne_meine(k) then k.seit end,
         case when public.tee_kanne_ist_frei(k) then null when public.is_trainer() then k.name end,
         case when public.tee_kanne_ist_frei(k) then null else k.tee_termin_id end   -- v1028: für alle („kommt mit Tee“)
    from public.tee_kanne k
   where auth.uid() is not null
   order by k.nr
$$;

create or replace function public.tee_kanne_nehmen(p_nr integer, p_termin_id bigint, p_name text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare k public.tee_kanne; t public.termine; v_kind bigint;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into t from public.termine where id = p_termin_id;
  if t.id is null or t.typ not in ('training', 'spiel', 'turnier') or coalesce(t.platz_status, '') = 'abgesagt' then raise exception 'kein Tee-Termin'; end if;
  if not public.is_trainer() then
    if t.datum <> to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD') or public.tee_termin_beginn(t.id) > now() then raise exception 'erst am Termin'; end if;
    if not public.tee_kind_kommt(t.id) then raise exception 'Kind hat nicht zugesagt'; end if;
  end if;
  if exists (select 1 from public.tee_kanne x where public.tee_kanne_meine(x) and not public.tee_kanne_ist_frei(x)) then raise exception 'ihr habt schon eine Kanne'; end if;
  -- Familie = das Kind dieses Kontos, das zum Termin kommt (sonst das erste Kind des Kontos)
  select ek.spieler_id into v_kind from public.eltern_kinder ek
    left join public.rueckmeldungen r on r.termin_id = t.id and r.spieler_id = ek.spieler_id
   where lower(ek.email) = lower(coalesce(auth.jwt()->>'email', ''))
   order by (r.status = 'zugesagt' or (t.typ = 'training' and r.status is null)) desc nulls last, ek.spieler_id
   limit 1;
  select * into k from public.tee_kanne where nr = p_nr for update;
  if k.nr is null then raise exception 'unbekannte Kanne'; end if;
  if not public.tee_kanne_ist_frei(k) then return false; end if;
  update public.tee_kanne set user_id = auth.uid(), kind_id = v_kind, name = left(coalesce(nullif(trim(p_name), ''), 'Eine Familie'), 60),
         seit = now(), von_termin_id = t.id, tee_termin_id = null, updated_at = now() where nr = p_nr;
  return true;
end $$;

create or replace function public.tee_kanne_bringen(p_nr integer, p_termin_id bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare k public.tee_kanne; t public.termine;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into k from public.tee_kanne where nr = p_nr for update;
  if k.nr is null or not public.tee_kanne_meine(k) or public.tee_kanne_ist_frei(k) then raise exception 'nicht eure Kanne'; end if;
  select * into t from public.termine where id = p_termin_id;
  if t.id is null or t.typ not in ('training', 'spiel', 'turnier') or coalesce(t.platz_status, '') = 'abgesagt' then raise exception 'kein Tee-Termin'; end if;
  if public.tee_termin_beginn(t.id) <= now() then raise exception 'Termin hat schon begonnen'; end if;
  if not public.tee_kind_kommt(t.id) then raise exception 'Kind hat nicht zugesagt'; end if;
  if k.tee_termin_id is not null and k.tee_termin_id <> t.id then
    delete from public.tee_staffel_log where nr = p_nr and termin_id = k.tee_termin_id;
  end if;
  update public.tee_kanne set tee_termin_id = t.id, updated_at = now() where nr = p_nr;
  insert into public.tee_staffel_log(nr, termin_id, user_id, kind_id) values (p_nr, t.id, auth.uid(), k.kind_id)
    on conflict (nr, termin_id) do update set user_id = excluded.user_id, kind_id = excluded.kind_id, created_at = now();
  return true;
end $$;

create or replace function public.tee_kanne_nicht_bringen(p_nr integer)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare k public.tee_kanne;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into k from public.tee_kanne where nr = p_nr for update;
  if k.nr is null or not public.tee_kanne_meine(k) or public.tee_kanne_ist_frei(k) or k.tee_termin_id is null then return false; end if;
  delete from public.tee_staffel_log where nr = p_nr and termin_id = k.tee_termin_id;
  -- Einträge aus der Zeit vor v1028 („🫖 Tee mitbringen“ in event_helfer) mit austragen
  delete from public.event_helfer h where h.termin_id = k.tee_termin_id and h.user_id = auth.uid() and h.aufgabe = '🫖 Tee mitbringen';
  update public.tee_kanne set tee_termin_id = null, updated_at = now() where nr = p_nr;
  return true;
end $$;

create or replace function public.tee_kanne_zurueck(p_nr integer)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_trainer() then raise exception 'nur Trainer'; end if;
  update public.tee_kanne set user_id = null, kind_id = null, name = null, seit = null, von_termin_id = null, tee_termin_id = null, updated_at = now() where nr = p_nr;
  return found;
end $$;

-- v1028: Trainer tragen ein, bei welcher Familie eine Kanne gerade ist. Konto = das älteste Elternkonto des Kindes (für die
-- Erinnerung am Vortag); „mein“ gilt ohnehin für jedes Elternkonto des Kindes.
create or replace function public.tee_kanne_zuweisen(p_nr integer, p_kind_id bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid; v_name text;
begin
  if not public.is_trainer() then raise exception 'nur Trainer'; end if;
  select k.name into v_name from public.kader k where k.id = p_kind_id;
  if v_name is null then raise exception 'unbekanntes Kind'; end if;
  select u.id into v_uid from public.eltern_kinder ek join auth.users u on lower(u.email) = lower(ek.email)
   where ek.spieler_id = p_kind_id order by u.created_at limit 1;
  update public.tee_kanne set user_id = v_uid, kind_id = p_kind_id, name = left(v_name || ' Familie', 60),
         seit = now(), von_termin_id = null, tee_termin_id = null, updated_at = now() where nr = p_nr;
  return found;
end $$;

revoke all on function public.tee_kanne_meine(public.tee_kanne) from public, anon;
revoke all on function public.tee_kanne_zuweisen(integer, bigint) from public, anon;
grant execute on function public.tee_kanne_zuweisen(integer, bigint) to authenticated;

-- helfer_uebersicht: „🫖 Tee“ zählt alte Helfer-Einträge und jedes Mal Tee-Staffel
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
    'familien', coalesce((select json_agg(json_build_object('familie', z.name, 'eigene', z.eigene, 'grill', z.grill, 'tee', z.tee, 'aufbau', z.aufbau, 'abbau', z.abbau, 'betreuung', z.betreuung) order by z.name) from zaehl z), '[]'::json)
  ) into v_erg;
  return v_erg;
end $function$;
