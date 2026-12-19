-- v1046 · Skill-Karte mit Porträt statt Aktionsfoto (Charles 19.12.2026: „immer Bilder nehmen, wo das Kind drauf zu erkennen ist“).
-- Nur die Art „skill“ in sonderkarten_kind ändert sich; ohne Porträt greift wie bisher das Kartenfoto.
-- Vorab gesichert: Live-Definition von sonderkarten_kind unter /root/adler-sicherung/.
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
    -- v1046: Porträt statt Aktionsfoto – das Kind soll auf der Karte zu erkennen sein (Charles 19.12.)
    -- v1044: Skill-Karte je abgenommenem Skill des Monats (punkte_log quelle skillwoche) – entsteht mit der Abnahme
    select jsonb_build_object('art','skill','id',sw.id,'datum',(min(p.created_at) at time zone 'Europe/Berlin')::date::text,
      'titel',sw.titel,'abzeichen',sw.abzeichen,'foto_path', public.sk_foto(p_spieler,'portraet',v_eigen)) k
    from public.punkte_log p join public.skill_woche sw on sw.id::text = p.quelle_id
    where p.spieler_id=p_spieler and p.quelle='skillwoche'
    group by sw.id, sw.titel, sw.abzeichen
  )
  select coalesce(jsonb_agg(x.k || jsonb_build_object('nr',v_nr,'name',v_name) order by x.k->>'datum' desc, x.k->>'art'), '[]'::jsonb)
    into v_res
    from (select k from spieltag union all select k from kapitaen union all select k from moment union all select k from weihnacht union all select k from skill) x;
  return v_res;
end $function$;
