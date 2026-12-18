-- v1044 · Cruyff-Drehung gefeiert (Charles 18.12.2026: „Alle Kinder haben am heutigen Tag die Prüfung vom Skill des Monats bestanden …
-- Das soll in der App gefeiert werden … jedes Kind in der Kabine ein Stempelbuch oder Badges … eine spezielle Spieler-Sammelkarte als
-- Cruyff-Karte … Im gleichen Zuge brauchen wir einen neuen Skill des Monats.“ Entwurf freigegeben 18.12.).
-- 1. sonderkarten_kind: neue Art „skill“ – je abgenommenem Skill des Monats eine Karte (aus punkte_log, keine neue Tabelle).
-- 2. skill_feier(): der jüngste Skill, den ALLE aktiven Kinder haben, mit der letzten Abnahme in den letzten 7 Tagen – für die
--    Feier-Kachel der Eltern und die Kabine. Nur Zahl und Titel, keine Namen.
-- 3. Skill des Monats Januar: „Übersteiger“ (Abzeichen ab2_uebersteiger), die Cruyff-Drehung wird inaktiv.
-- Idempotent: mehrfach einspielbar, eine Transaktion.
-- Vorab gesichert: sonderkarten_kind (Funktion) und skill_woche (Zeilen) unter /root/adler-sicherung/.

begin;

CREATE OR REPLACE FUNCTION public.sonderkarten_kind(p_spieler bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_name text; v_nr int; v_res jsonb; v_eigen boolean;
begin
  v_eigen := public.is_trainer() or public.is_parent_of(p_spieler) or public.is_kind_selbst(p_spieler);
  if not v_eigen and not public.sitzung_gueltig() then return '[]'::jsonb; end if;
  select name, nr into v_name, v_nr from public.kader where id=p_spieler and (v_eigen or aktiv);
  if v_name is null then return '[]'::jsonb; end if;
  with tage as (
    select left(n.datum,10) d
      from public.nominierungen n
     where n.datum like '%\_\_nom' and left(n.datum,10) ~ '^\d{4}-\d{2}-\d{2}$'
       and left(n.datum,10)::date between public.saison_beginn() and (now() at time zone 'Europe/Berlin')::date
       and coalesce(n.data::jsonb ->> (p_spieler::text), n.data::jsonb ->> v_name) = 'dabei'
  ), spieltag as (
    select jsonb_build_object(
      'art','spieltag', 'datum', t.d,
      'titel', coalesce(nullif(trim(tm.titel),''), nullif(trim(tm.gegner),''), case when tm.typ='turnier' then 'Turnier' else 'Spieltag' end),
      'ort', nullif(trim(coalesce(tm.ort,'')),''), 'heim', tm.heim,
      'team', (select (tt.data::jsonb ->> (p_spieler::text))::int from public.nominierungen tt where tt.datum = t.d || '__teams'
                 and jsonb_typeof(tt.data::jsonb -> (p_spieler::text)) = 'number'),
      'spielform', coalesce(
         (select tt.data::jsonb -> '_form' ->> (tt.data::jsonb ->> (p_spieler::text)) from public.nominierungen tt where tt.datum = t.d || '__teams'
            and jsonb_typeof(tt.data::jsonb -> (p_spieler::text)) = 'number'),
         tm.spielform),
      'satz', (select s.satz from public.sonderkarte s where s.spieler_id=p_spieler and s.art='spieltag' and s.datum=t.d::date),
      'foto_path', public.sk_foto(p_spieler,'aktion',v_eigen)) k
    from tage t
    left join lateral (select * from public.termine x where x.datum=t.d and x.typ in ('spiel','turnier') order by x.uhrzeit nulls last limit 1) tm on true
  ), kapitaen as (
    select jsonb_build_object(
      'art','kapitaen', 'datum', left(m.datum,10),
      'team', case when m.datum ~ '__t\d+$' then substring(m.datum from '__t(\d+)$')::int else 1 end,
      'mal', row_number() over (order by left(m.datum,10), m.datum),
      'foto_path', public.sk_foto(p_spieler,'portraet',v_eigen)) k
    from public.match_actions m
    where m.aktion='kapitaen' and m.spieler=v_name and left(m.datum,10) ~ '^\d{4}-\d{2}-\d{2}$'
      and left(m.datum,10)::date between public.saison_beginn() and (now() at time zone 'Europe/Berlin')::date
  ), moment as (
    select jsonb_build_object('art','moment','id',s.id,'datum',s.datum::text,'titel',s.titel,'satz',s.satz,
      'foto_path', public.sk_foto(p_spieler,'jubel',v_eigen)) k
    from public.sonderkarte s where s.spieler_id=p_spieler and s.art='moment'
  ), weihnacht as (
    -- v1005: Geschenk-Sticker „Weihnachtsfeier 2026“ – erst ab dem Feiertag sichtbar (datum <= heute, Berlin)
    select jsonb_build_object('art','weihnachtsfeier','id',s.id,'datum',s.datum::text,'titel',s.titel,
      'foto_path', public.sk_foto(p_spieler,'portraet',v_eigen)) k
    from public.sonderkarte s where s.spieler_id=p_spieler and s.art='weihnachtsfeier'
      and s.datum <= (now() at time zone 'Europe/Berlin')::date
  ), skill as (
    -- v1044: Skill-Karte je abgenommenem Skill des Monats (punkte_log quelle skillwoche) – entsteht mit der Abnahme
    select jsonb_build_object('art','skill','id',sw.id,'datum',(min(p.created_at) at time zone 'Europe/Berlin')::date::text,
      'titel',sw.titel,'abzeichen',sw.abzeichen,'foto_path', public.sk_foto(p_spieler,'aktion',v_eigen)) k
    from public.punkte_log p join public.skill_woche sw on sw.id::text = p.quelle_id
    where p.spieler_id=p_spieler and p.quelle='skillwoche'
    group by sw.id, sw.titel, sw.abzeichen
  )
  select coalesce(jsonb_agg(x.k || jsonb_build_object('nr',v_nr,'name',v_name) order by x.k->>'datum' desc, x.k->>'art'), '[]'::jsonb)
    into v_res
    from (select k from spieltag union all select k from kapitaen union all select k from moment union all select k from weihnacht union all select k from skill) x;
  return v_res;
end $function$;

create or replace function public.skill_feier()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with aktiv as (select id from public.kader where aktiv),
  je as (
    select sw.id, sw.titel, sw.abzeichen, count(distinct p.spieler_id) n,
           max(p.created_at) zuletzt
      from public.skill_woche sw
      join public.punkte_log p on p.quelle='skillwoche' and p.quelle_id = sw.id::text and p.spieler_id in (select id from aktiv)
     group by sw.id, sw.titel, sw.abzeichen
  )
  select case when auth.uid() is null or not public.sitzung_gueltig() then null else
    (select jsonb_build_object('id',je.id,'titel',je.titel,'abzeichen',je.abzeichen,'n',je.n,
            'datum',(je.zuletzt at time zone 'Europe/Berlin')::date::text)
       from je
      where je.n >= (select count(*) from aktiv) and (select count(*) from aktiv) > 0
        and je.zuletzt > now() - interval '7 days'
      order by je.zuletzt desc limit 1) end
$$;
revoke all on function public.skill_feier() from public, anon;
grant execute on function public.skill_feier() to authenticated;

-- Skill des Monats Januar
update public.skill_woche set aktiv = false where abzeichen = 'ab2_cruyff' and aktiv;
insert into public.skill_woche(titel, beschreibung, video_url, aktiv, abzeichen)
select 'Übersteiger', 'Steig mit einem Fuß über den Ball und nimm ihn mit dem anderen Fuß zur anderen Seite mit.', null, true, 'ab2_uebersteiger'
 where not exists (select 1 from public.skill_woche where abzeichen = 'ab2_uebersteiger');

commit;
