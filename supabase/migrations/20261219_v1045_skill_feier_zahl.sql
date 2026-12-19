-- v1045 · Charles 19.12.2026: „Nur die Kinder, die gestern beim Training waren, erhalten die Prüfung für den Skill des Monats.“
-- Die Abnahme der drei fehlenden Kinder ist zurückgenommen (punkte_log, vorher gesichert). Damit haben nicht mehr alle den Skill –
-- die Feier zeigt jetzt die Zahl („11 Adler können jetzt …“), sobald mindestens die Hälfte der aktiven Kinder ihn hat, und liefert
-- dazu „gesamt“. Sonst wie v1044 (letzte Abnahme höchstens 7 Tage her, nur angemeldet, keine Namen).
-- Idempotent, eine Transaktion. Vorab gesichert: skill_feier (Funktion) unter /root/adler-sicherung/.

begin;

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
            'gesamt',(select count(*) from aktiv),
            'datum',(je.zuletzt at time zone 'Europe/Berlin')::date::text)
       from je
      where je.n * 2 >= (select count(*) from aktiv) and (select count(*) from aktiv) > 0
        and je.zuletzt > now() - interval '7 days'
      order by je.zuletzt desc limit 1) end
$$;
revoke all on function public.skill_feier() from public, anon;
grant execute on function public.skill_feier() to authenticated;

commit;
