-- v1029 · Einschleusung (Tiefenprüfung v1028, S5b, S5d und S6) – Datenbankseite
--
-- 1) ticker_post – der Helfer-Link (?delegate=…) schreibt nur noch, was die Helfer-Seite selbst sendet
--    (md-matchcard.js, dgSend → tickerPhrase): Art aus tor/aktion/parade/gegentor, Text ohne die Zeichen,
--    die in HTML oder JavaScript etwas bedeuten (< > & " ` \ und Steuerzeichen), höchstens 120 Zeichen,
--    Spielminute nur in der Form von mcMinuteLabel („3.“, „12.+“, „–“, „Halbzeit“, „Abgepfiffen“).
--    „-1.“ bleibt erlaubt: geht die Uhr des Helfer-Handys nach, entsteht zu Beginn der Halbzeit eine negative Minute.
--    Der Apostroph bleibt erlaubt: „Kopf hoch, Team – weiter geht's!“ ist ein fester Satzbaustein.
--    Vorher konnte der Link beliebigen Text schreiben, und eine fremde Art war ebenfalls frei. Tore und Gegentore
--    lassen sich über einen weitergegebenen Link weiterhin melden – das ist gewollt und hier nicht behoben.
--    Signatur, Vorgaben und Rechte bleiben gleich (create or replace behält die ACL: anon, authenticated).
--    Neue Satzbausteine oder Helfer-Arten (TICKER_PHRASES, md-liveticker.js) müssen hier mitgezogen werden.
--
-- 2) kind_training_ok prüft den INHALT einer eigenen Skizze (brett), nicht nur die Hülle. Neu:
--    kind_brett_ok(b): Form aus der Liste, höchstens 40 Steine, jeder Stein mit Art aus der Liste,
--    x −20…200 und y −20…300 als Zahl (Brett 180 × 280, Spielraum für gezogene Steine), Kürzel höchstens 3,
--    Name höchstens 12 Zeichen ohne < > & " \, Striche mit Farbe w/y/b und Punkten als Zahlenpaare auf dem Brett.
--    Dieselben Grenzen prüft der Client (_brSauber in md-brett.js; Arten BRETT_DINGE, Farben BRETT_STIFTE).
--    Außerdem: Ein Teil, dem „art“ fehlte, ergab bisher NULL und fiel aus bool_and heraus – damit ließ
--    sich die ganze Prüfung umgehen. Jetzt zählt NULL als „nicht in Ordnung“.
--    Vorab (nur lesen): select count(*) from public.kind_training;  -- am 12.12.2026: 0
--
-- 3) termin_media.foto_path – jedes Mitgliedskonto legt Galerie-Zeilen selbst an (termin_media_insert prüft nur
--    uploader_uid), auch die anonyme Sitzung des Kindergeräts. Der Pfad stand in der Trainer-Galerie im onclick des
--    Löschknopfs. Jetzt nur noch die Form, die die Galerie selbst schreibt (md-galerie.js, galerieUpload):
--    „<termin_id>/<uuid oder Zeitstempel-Nummer>.jpg“, Ordner gleich termin_id.
--    Vorab (nur lesen): select count(*) from public.termin_media
--      where not (foto_path ~ '^[0-9]{1,18}/[0-9A-Za-z-]{1,64}\.jpg$' and split_part(foto_path, '/', 1) = termin_id::text);
--    am 12.12.2026: 0 von 40 – die Regel wird deshalb sofort gegen den Bestand geprüft (kein NOT VALID).
--
-- 4) kabine_config – den Hash des Kabinen-Codes lesen nur Trainer und Eltern, kein anonymes Konto. So legte es
--    20260920_kinder_app_anonym_riegel.sql fest („not ist_anonym()“); 20260927_nur_mitglieder.sql stellte kc_sel auf
--    sitzung_gueltig() um und gab ihn damit dem gekoppelten Kindergerät zurück (vier Ziffern, in Millisekunden geraten).
--    Das Kindergerät braucht ihn nicht: Es hat keinen Erwachsenen-Ausgang, kabineOpen fragt den Code nur ohne Kindermodus.
--    Live 12.12.2026: kc_sel (public, sitzung_gueltig()) und kc_write (authenticated, is_trainer()) – kc_write bleibt.
--
-- Idempotent, alles in einer Transaktion: läuft mehrfach fehlerfrei durch (create or replace, drop … if exists).
-- Scheitert eine Regel am Bestand, bleibt nichts halb eingespielt.

begin;

-- ── 1) ticker_post ──────────────────────────────────────────────────────────────────────────────
create or replace function public.ticker_post(p_token uuid, p_text text, p_typ text default 'aktion', p_minute text default null)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_datum text;
  v_last timestamptz;
begin
  select datum into v_datum from matchday where delegate_token = p_token and ticker_open = true;
  if v_datum is null then
    return false;
  end if;
  if coalesce(p_typ, 'aktion') not in ('tor', 'aktion', 'parade', 'gegentor') then
    return false;
  end if;
  if p_text is null or length(trim(p_text)) = 0 or length(p_text) > 120 then
    return false;
  end if;
  if p_text ~ '[<>&"`\\[:cntrl:]]' then
    return false;
  end if;
  if p_minute is not null and p_minute !~ '^(-?[0-9]{1,3}\.\+?|–|Halbzeit|Abgepfiffen)$' then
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
$$;

-- ── 2) Skizzen der Kinder ───────────────────────────────────────────────────────────────────────
-- Typprüfung und Längenabfrage stehen in getrennten IFs: Postgres sagt für OR keine Reihenfolge zu, und
-- jsonb_array_length auf einem Nicht-Array wäre ein Fehler statt eines „false“.
create or replace function public.kind_brett_ok(b jsonb) returns boolean
language plpgsql immutable set search_path to 'public' as $$
declare k jsonb; s jsonb; q jsonb;
begin
  if jsonb_typeof(b) is distinct from 'object' then return false; end if;
  if b ? 'form' and coalesce(b->>'form', '') not in ('funino', '3+1', '4+1', '5+1', 'leer') then return false; end if;
  if jsonb_typeof(b->'toks') is distinct from 'array' then return false; end if;
  if jsonb_array_length(b->'toks') > 40 then return false; end if;
  for k in select value from jsonb_array_elements(b->'toks') loop
    if jsonb_typeof(k) is distinct from 'object' then return false; end if;
    if coalesce(k->>'t', '') not in ('wir', 'tw', 'gegner', 'ball', 'huetchen', 'stange', 'minitor')
       or jsonb_typeof(k->'x') is distinct from 'number'
       or jsonb_typeof(k->'y') is distinct from 'number' then
      return false;
    end if;
    -- Spielraum ±20: ein Stein wird mit Versatz gezogen (Trefferkreis r+6), ein Tipp-Strich bekommt +0,5
    if (k->>'x')::numeric not between -20 and 200 or (k->>'y')::numeric not between -20 and 300 then return false; end if;
    if k ? 'k' and jsonb_typeof(k->'k') <> 'null' then
      if jsonb_typeof(k->'k') <> 'string' then return false; end if;
      if length(k->>'k') > 3 or (k->>'k') ~ '[<>&"''`\\]' then return false; end if;
    end if;
    if k ? 'n' and jsonb_typeof(k->'n') <> 'null' then
      if jsonb_typeof(k->'n') <> 'string' then return false; end if;
      if length(k->>'n') > 12 or (k->>'n') ~ '[<>&"`\\]' then return false; end if;
    end if;
    if k ? 'sid' and jsonb_typeof(k->'sid') not in ('number', 'null') then return false; end if;
  end loop;
  if b ? 'striche' then
    if jsonb_typeof(b->'striche') is distinct from 'array' then return false; end if;
    if jsonb_array_length(b->'striche') > 200 then return false; end if;
    for s in select value from jsonb_array_elements(b->'striche') loop
      if jsonb_typeof(s) is distinct from 'object' then return false; end if;
      if coalesce(s->>'c', '') not in ('w', 'y', 'b') or jsonb_typeof(s->'pts') is distinct from 'array' then return false; end if;
      if jsonb_array_length(s->'pts') not between 1 and 2000 then return false; end if;
      for q in select value from jsonb_array_elements(s->'pts') loop
        if jsonb_typeof(q) is distinct from 'array' then return false; end if;
        if jsonb_array_length(q) <> 2 or jsonb_typeof(q->0) <> 'number' or jsonb_typeof(q->1) <> 'number' then return false; end if;
        if (q->>0)::numeric not between -20 and 200 or (q->>1)::numeric not between -20 and 300 then return false; end if;
      end loop;
    end loop;
  end if;
  return true;
end $$;
comment on function public.kind_brett_ok(jsonb) is 'v1029: Inhalt einer Kinder-Skizze (Taktikbrett) – Steinarten, Koordinaten, Kürzel, Name, Striche. Teil von kind_training_ok.';

create or replace function public.kind_training_ok(p jsonb) returns boolean
language sql immutable set search_path to 'public' as $$
  select coalesce(bool_and(coalesce(
           jsonb_typeof(t) = 'object'
       and (t->>'art') in ('aufwaermen', 'uebung', 'abschluss')
       and case when (t->>'minuten') ~ '^[0-9]{1,2}$' then (t->>'minuten')::int between 1 and 30 else false end
       and ((t ? 'uebung' and jsonb_typeof(t->'uebung') = 'string' and length(t->>'uebung') between 1 and 160 and not t ? 'brett')
         or (t ? 'brett' and not t ? 'uebung' and public.kind_brett_ok(t->'brett')))
         , false)), false)
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) t;
$$;

-- Regel neu anlegen: prüft dabei alle vorhandenen Zeilen (scheitert die Migration hier, liegt eine
-- Zeile vor, die die neue Regel verletzt – vorher mit der Zählung oben prüfen).
alter table public.kind_training drop constraint if exists kind_training_teile_ok;
alter table public.kind_training add constraint kind_training_teile_ok check (public.kind_training_ok(teile));

-- ── 3) Galerie: Form des Pfads ──────────────────────────────────────────────────────────────────
alter table public.termin_media drop constraint if exists termin_media_pfad_ok;
alter table public.termin_media add constraint termin_media_pfad_ok
  check (foto_path ~ '^[0-9]{1,18}/[0-9A-Za-z-]{1,64}\.jpg$' and split_part(foto_path, '/', 1) = termin_id::text);

-- ── 4) Kabinen-Code: kein anonymes Konto ────────────────────────────────────────────────────────
drop policy if exists kc_sel on public.kabine_config;
create policy kc_sel on public.kabine_config for select to authenticated
  using ((select public.sitzung_gueltig()) and not (select public.ist_anonym()));

commit;
