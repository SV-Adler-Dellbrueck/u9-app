-- v1017 · Charles 08.12.2026: Ein eigener Chat-Raum je Turnier.
-- Der Raum öffnet 7 Tage vor dem Turnier und wird 7 Tage danach archiviert. Mitglieder sind das Trainerteam und die Eltern
-- der Kinder, die für das Turnier nominiert sind („dabei“ in <datum>__nom). Nur echte Turniere – keine Kinderfestivals.
-- Bei Turnieren mit Einteilung (Wechsler festgelegt) sehen Eltern den Raum erst, wenn die Nominierung gesendet ist
-- (termine.nominierung_gesendet_at, v1007) – sonst verriete der Raum die Einteilung vorher. Bei „Alle“ zählt die Zusage.
-- Die Mitgliedschaft wird bei jedem Zugriff neu bestimmt: Nachnominierung oder Streichung wirkt sofort, auch für Push.

alter table public.rufe_raum add column if not exists termin_id bigint references public.termine(id) on delete cascade;
create unique index if not exists rufe_raum_termin_einmal on public.rufe_raum(termin_id) where termin_id is not null;
comment on column public.rufe_raum.termin_id is 'v1017: Turnierraum – Mitglieder sind Trainer und Eltern der nominierten Kinder (rufe_turnier_mitglied).';

-- Liegt das Turnier im Fenster (7 Tage vorher bis 7 Tage danach, Berliner Datum), ist es echt und nicht abgesagt?
create or replace function public.rufe_turnier_offen(p_termin bigint) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists(select 1 from public.termine t
    where t.id = p_termin and t.typ = 'turnier' and coalesce(t.titel,'') !~* 'festival'
      and coalesce(t.platz_status,'') <> 'abgesagt'
      and (case when t.datum ~ '^\d{4}-\d{2}-\d{2}$' then t.datum::date end)
          between (now() at time zone 'Europe/Berlin')::date - 7 and (now() at time zone 'Europe/Berlin')::date + 7);
$$;

-- Ist das Konto mit dieser E-Mail Elternteil eines für das Turnier nominierten Kindes? Nur intern (nimmt eine fremde Mail an).
create or replace function public.rufe_turnier_mitglied(p_termin bigint, p_mail text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.rufe_turnier_offen(p_termin) and exists(
    select 1 from public.termine t
      join public.eltern_kinder e on lower(e.email) = lower(coalesce(p_mail,''))
      join public.kader k on k.id = e.spieler_id
      left join public.nominierungen n on n.datum = t.datum || '__nom'
     where t.id = p_termin
       and (t.wechsler is null or t.nominierung_gesendet_at is not null)
       and (coalesce(n.data->>(k.id::text), n.data->>k.name) = 'dabei'
            or (t.wechsler is null
                and coalesce(n.data->>(k.id::text), n.data->>k.name, '') not in ('nicht','verletzt')
                and exists(select 1 from public.rueckmeldungen r where r.termin_id = t.id and r.spieler_id = k.id and r.status = 'zugesagt'))));
$$;
revoke all on function public.rufe_turnier_offen(bigint) from public, anon;
revoke all on function public.rufe_turnier_mitglied(bigint, text) from public, anon, authenticated;
grant execute on function public.rufe_turnier_offen(bigint) to authenticated;

-- Sichtbarkeit eines Raums: Turnierraum vor den übrigen Regeln (er hat keine familie_kind und wäre sonst offen für alle)
CREATE OR REPLACE FUNCTION public.rufe_raum_sichtbar(p_raum bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.darf_rufen() and exists(
    select 1 from rufe_raum r where r.id = p_raum
      and case when r.termin_id is not null
                 then public.is_trainer() or public.rufe_turnier_mitglied(r.termin_id, (select auth.jwt())->>'email')
               when r.nur_eltern then not public.rufe_trainerperson()
               else (r.familie_kind is null or public.is_trainer()
                     or (public.is_parent_of(r.familie_kind)
                         and (r.eltern_email is null or r.eltern_email = lower(coalesce((select auth.jwt())->>'email',''))))) end);
$function$;

-- Die Raumliste liest dieselbe Regel (vorher stand sie hier ein zweites Mal ausgeschrieben)
drop policy if exists rr_lesen on public.rufe_raum;
create policy rr_lesen on public.rufe_raum for select to authenticated using (public.rufe_raum_sichtbar(id));
-- Moderation (Raum anlegen, umbenennen) bleibt bei offenen Räumen; Turnierräume legt nur turnier_raeume_pflegen an
drop policy if exists rr_mod on public.rufe_raum;
create policy rr_mod on public.rufe_raum for all to authenticated
  using (public.is_rufe_mod() and familie_kind is null and termin_id is null and ((not nur_eltern) or (not public.rufe_trainerperson())))
  with check (public.is_rufe_mod() and familie_kind is null and termin_id is null and ((not nur_eltern) or (not public.rufe_trainerperson())));


CREATE OR REPLACE FUNCTION public.rufe_push_faellig(p_jetzt timestamp with time zone DEFAULT now())
 RETURNS TABLE(user_id uuid, trainer boolean, anzahl integer, titel text, text text, url text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  return query
  with empf as (
    select distinct s.user_id, coalesce(p.role='trainer',false) trainer, lower(u.email) mail,
           exists(select 1 from rufe_push_erwaehnung x where x.user_id=s.user_id) nur_erw
      from push_subscriptions s
      join auth.users u on u.id=s.user_id
      left join profiles p on p.id=s.user_id
     where (p.role='trainer' or exists(select 1 from eltern_kinder e where lower(e.email)=lower(u.email)))
       and not public.push_ruht(s.user_id, p_jetzt)
       and not exists(select 1 from rufe_push_aus a where a.user_id=s.user_id)
  ), neu as (
    select e.user_id, e.trainer, n.id, n.raum_id, n.autor_name, n.autor_rolle, n.an_alle, n.text, n.created_at,
           r.familie_kind is not null privat,
           (e.user_id = any(n.erwaehnt) or exists(select 1 from rufe_nachricht m where m.id=n.antwort_auf and m.autor=e.user_id)) fuer_mich
      from empf e
      join rufe_nachricht n on n.archiviert_am is null and n.autor<>e.user_id and n.created_at <= p_jetzt and not n.still
      join rufe_raum r on r.id=n.raum_id and not r.archiviert
      left join rufe_gelesen g on g.user_id=e.user_id and g.raum_id=n.raum_id
      left join rufe_push_stand st on st.user_id=e.user_id
     where n.created_at > greatest(coalesce(g.zuletzt,'-infinity'::timestamptz), coalesce(st.bis,'-infinity'::timestamptz), p_jetzt - interval '2 days')
       and not (r.nur_eltern and (e.trainer or exists(select 1 from rufe_eltern_ausschluss x where x.user_id=e.user_id)))
       and (r.termin_id is null or e.trainer or public.rufe_turnier_mitglied(r.termin_id, e.mail))   -- v1017: Turnierraum
       and (r.familie_kind is null or e.trainer
            or (exists(select 1 from eltern_kinder ek where lower(ek.email)=e.mail and ek.spieler_id=r.familie_kind)
                and (r.eltern_email is null or e.mail=r.eltern_email)))
  ), gefiltert as (
    select nu.* from neu nu join empf e on e.user_id=nu.user_id
     where not e.nur_erw or nu.fuer_mich or nu.an_alle
  ), je as (
    select nu.user_id, bool_or(nu.trainer) trainer, count(*)::int anzahl, max(nu.created_at) bis,
           bool_or(nu.autor_rolle='trainer' or nu.an_alle or nu.fuer_mich) sofort,
           (array_agg(case when nu.fuer_mich then '💬 ' when nu.privat then '🔒 ' else '' end||nu.autor_name||': '||left(nu.text,110)
                      order by nu.fuer_mich desc, (nu.autor_rolle='trainer' or nu.an_alle) desc, nu.created_at desc))[1] kopf,
           (array_agg(nu.raum_id order by nu.fuer_mich desc, (nu.autor_rolle='trainer' or nu.an_alle) desc, nu.created_at desc))[1] raum
      from gefiltert nu group by nu.user_id
  ), faellig as (
    select j.* from je j left join rufe_push_stand st on st.user_id=j.user_id
     where j.sofort or st.zuletzt_gepusht is null or st.zuletzt_gepusht < p_jetzt - interval '30 minutes'
  ), gemerkt as (
    insert into rufe_push_stand(user_id, bis, zuletzt_gepusht)
    select f.user_id, f.bis, p_jetzt from faellig f
    on conflict (user_id) do update set bis=excluded.bis, zuletzt_gepusht=excluded.zuletzt_gepusht
    returning rufe_push_stand.user_id
  )
  select f.user_id, f.trainer, f.anzahl, '📣 Adler-Rufe'::text,
         case when f.anzahl=1 then f.kopf
              when f.sofort then f.kopf||' · +'||(f.anzahl-1)||' weitere'
              else f.anzahl||' neue Adler-Rufe' end,
         case when f.trainer then './trainer/?rufe=' else './eltern/?rufe=' end || f.raum
    from faellig f where f.user_id in (select g.user_id from gemerkt g);
end $function$;
CREATE OR REPLACE FUNCTION public._rufe_empfaenger(p_nachricht bigint)
 RETURNS TABLE(user_id uuid, name text, trainer boolean, zuletzt timestamp with time zone, gesehen boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with n as (
    select n.id, n.raum_id, n.autor, n.created_at, r.familie_kind, r.eltern_email, r.termin_id
      from rufe_nachricht n join rufe_raum r on r.id=n.raum_id where n.id=p_nachricht
  ), konten as (
    select u.id, lower(u.email) mail, coalesce(p.role='trainer',false) trainer
      from auth.users u left join profiles p on p.id=u.id, n
     where u.id<>n.autor
       and (p.role='trainer'
            or (exists(select 1 from eltern_kinder e where lower(e.email)=lower(u.email)
                        and (n.familie_kind is null or public.rufe_familie(e.spieler_id)=n.familie_kind))
                and (n.eltern_email is null or lower(u.email)=n.eltern_email)
                and (n.termin_id is null or public.rufe_turnier_mitglied(n.termin_id, u.email))))   -- v1017
  )
  select k.id,
         case when k.trainer then coalesce((select nullif(trim(p.anzeigename),'') from profiles p where p.id=k.id),'Trainer')
              else coalesce((select nullif(trim(a.vorname),'') from eltern_angaben a where a.user_id=k.id),
                            (select nullif(trim(p.anzeigename),'') from profiles p where p.id=k.id),'Elternteil')
                   || coalesce(' ('||(select string_agg(kd.name, ', ' order by kd.name) from eltern_kinder e join kader kd on kd.id=e.spieler_id
                                      where lower(e.email)=k.mail)||')','') end,
         k.trainer, g.zuletzt, coalesce(g.zuletzt >= n.created_at, false)
    from konten k cross join n
    left join rufe_gelesen g on g.user_id=k.id and g.raum_id=n.raum_id;
$function$;

CREATE OR REPLACE FUNCTION public._rufe_raum_konten(p_raum bigint)
 RETURNS TABLE(user_id uuid, name text, trainer boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with r as (select id, familie_kind, eltern_email, nur_eltern, termin_id from rufe_raum where id = p_raum and not archiviert),
  konten as (
    select u.id, lower(u.email) mail, coalesce(p.role='trainer',false) trainer
      from auth.users u left join profiles p on p.id=u.id, r
     where (p.role='trainer' and not r.nur_eltern)
        or (coalesce(p.role,'')<>'trainer'
            and exists(select 1 from eltern_kinder e where lower(e.email)=lower(u.email)
                        and (r.familie_kind is null or public.rufe_familie(e.spieler_id)=r.familie_kind))
            and (r.eltern_email is null or lower(u.email)=r.eltern_email)
            and (r.termin_id is null or public.rufe_turnier_mitglied(r.termin_id, u.email))   -- v1017
            and not (r.nur_eltern and exists(select 1 from rufe_eltern_ausschluss x where x.user_id=u.id)))
  )
  select k.id,
         case when k.trainer then coalesce((select nullif(trim(p.anzeigename),'') from profiles p where p.id=k.id),'Trainer')
              else coalesce((select nullif(trim(a.vorname),'') from eltern_angaben a where a.user_id=k.id),
                            (select nullif(trim(p.anzeigename),'') from profiles p where p.id=k.id),'Elternteil')
                   || coalesce(' ('||(select string_agg(kd.name, ', ' order by kd.name) from eltern_kinder e join kader kd on kd.id=e.spieler_id
                                      where lower(e.email)=k.mail)||')','') end,
         k.trainer
    from konten k;
$function$;
CREATE OR REPLACE FUNCTION public.rufe_gesehen(p_nachricht bigint)
 RETURNS TABLE(name text, trainer boolean, gesehen boolean, zuletzt timestamp with time zone, ohne_zugang boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select e.name, e.trainer, e.gesehen, case when e.gesehen then e.zuletzt end, false
    from public._rufe_empfaenger(p_nachricht) e where public.is_trainer() and not public.rufe_nachricht_nur_eltern(p_nachricht)
  union all
  select k.name, false, false, null, true
    from kader k
   where public.is_trainer() and not public.rufe_nachricht_nur_eltern(p_nachricht) and k.aktiv
     and exists(select 1 from rufe_nachricht n join rufe_raum r on r.id=n.raum_id where n.id=p_nachricht and r.familie_kind is null and r.termin_id is null)   -- v1017: Turnierraum ohne „kein Zugang“-Liste
     and not exists(select 1 from eltern_kinder e join auth.users u on lower(u.email)=lower(e.email) where e.spieler_id=k.id);
$function$;

-- Räume anlegen (7 Tage vorher) und archivieren (7 Tage danach oder bei Absage). Läuft täglich und beim Öffnen der Rufe.
create or replace function public.turnier_raeume_pflegen() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_heute date := (now() at time zone 'Europe/Berlin')::date; v_neu integer := 0;
begin
  if auth.uid() is not null and not public.darf_rufen() then return 0; end if;
  insert into rufe_raum(name, emoji, sort, termin_id)
  select left(btrim(regexp_replace(coalesce(nullif(btrim(t.titel),''),'Turnier'), '\s*\([^)]*\)', '', 'g')), 32)
           || ' · ' || to_char(t.datum::date, 'DD.MM.'), '🏆', 20, t.id
    from termine t
   where t.typ = 'turnier' and coalesce(t.titel,'') !~* 'festival' and coalesce(t.platz_status,'') <> 'abgesagt'
     and (case when t.datum ~ '^\d{4}-\d{2}-\d{2}$' then t.datum::date end) between v_heute and v_heute + 7
     and not exists(select 1 from rufe_raum r where r.termin_id = t.id)
  on conflict do nothing;
  get diagnostics v_neu = row_count;
  update rufe_raum r set archiviert = true
    from termine t
   where r.termin_id = t.id and not r.archiviert
     and ((case when t.datum ~ '^\d{4}-\d{2}-\d{2}$' then t.datum::date end) < v_heute - 7
          or coalesce(t.platz_status,'') = 'abgesagt');
  return v_neu;
end $$;
revoke all on function public.turnier_raeume_pflegen() from public, anon;
grant execute on function public.turnier_raeume_pflegen() to authenticated;

-- Täglich 04:05 UTC (05:05/06:05 Berlin) – vor dem ersten Blick am Morgen
do $$ begin
  if exists(select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule('adler-turnier-raeume') where exists(select 1 from cron.job where jobname = 'adler-turnier-raeume');
    perform cron.schedule('adler-turnier-raeume', '5 4 * * *', 'select public.turnier_raeume_pflegen()');
  end if;
end $$;

-- Der von Hand angelegte, leere Raum „Turnier 20.12.“ wird durch den Turnierraum ersetzt (Charles 08.12.)
update public.rufe_raum set archiviert = true
 where termin_id is null and familie_kind is null and name = 'Turnier 20.12.'
   and not exists(select 1 from public.rufe_nachricht n where n.raum_id = rufe_raum.id);

select public.turnier_raeume_pflegen();
