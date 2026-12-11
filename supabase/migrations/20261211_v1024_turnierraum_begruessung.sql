-- v1024 · Charles 11.12.2026: „Wollte die Einteilung senden, ist aber fehlgeschlagen.“ Ursache: v1023 legt beim Senden den
-- Turnierraum an; der Name (Titel bis 32 Zeichen + „ · TT.MM.“) kam auf 41 Zeichen, rufe_raum_name_check erlaubt 40 – der
-- Fehler im Auslöser brach das ganze Senden ab. Jetzt: Titel höchstens 31 Zeichen, und ein Fehler beim Raum bricht das
-- Senden nie mehr ab (Pflege holt ihn nachts nach).
-- Dazu (Charles, gleicher Tag): „Wenn der neue Chat eröffnet wird, direkt einen Text dort platzieren: dass wir uns freuen,
-- mit euren Kids zum Turnier zu fahren, und alle weiteren Infos über den Chat und die Termin-Kachel kommuniziert werden.“
-- Die Begrüßung schreibt der sendende Trainer (Name und Rolle setzt rufe_vor_insert), mit der Termin-Karte des Turniers,
-- still (kein zweiter Push – die Familien bekommen gerade den Nominierungs-Push).

create or replace function public._turnier_raum_anlegen(p_termin bigint) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_neu integer := 0; r record; v_raum bigint; v_titel text;
begin
  for r in
    select t.id, t.datum, coalesce(nullif(btrim(t.titel),''),'Turnier') titel
      from termine t
     where (p_termin is null or t.id = p_termin)
       and t.typ = 'turnier' and coalesce(t.titel,'') !~* 'festival' and coalesce(t.platz_status,'') <> 'abgesagt'
       and t.nominierung_gesendet_at is not null
       and (case when t.datum ~ '^\d{4}-\d{2}-\d{2}$' then t.datum::date end) >= (now() at time zone 'Europe/Berlin')::date
       and not exists(select 1 from rufe_raum x where x.termin_id = t.id)
  loop
    v_titel := btrim(regexp_replace(r.titel, '\s*\([^)]*\)', '', 'g'));   -- „(Uhrzeit noch nicht bekannt)“ fällt weg
    insert into rufe_raum(name, emoji, sort, termin_id)
    values (btrim(left(v_titel, 31)) || ' · ' || to_char(r.datum::date, 'DD.MM.'), '🏆', 20, r.id)
    on conflict do nothing
    returning id into v_raum;
    if v_raum is null then continue; end if;
    v_neu := v_neu + 1;
    -- Begrüßung nur, wenn ein Trainer sendet (die nächtliche Pflege hat keinen Absender)
    if auth.uid() is not null and public.is_trainer() then
      insert into rufe_nachricht(raum_id, text, termin_id, still)
      values (v_raum,
        'Willkommen im Turnier-Chat! 🏆 Wir freuen uns sehr, mit euren Kids zum ' || v_titel || ' am '
        || to_char(r.datum::date, 'DD.MM.') || ' zu fahren. Alle weiteren Infos – Treffpunkt, Fahrten, Ablauf – bekommt ihr hier im Chat und in der Termin-Kachel in der App.',
        r.id, true);
    end if;
    v_raum := null;
  end loop;
  return v_neu;
end $$;
revoke all on function public._turnier_raum_anlegen(bigint) from public, anon, authenticated;

create or replace function public._termin_nominierung_gesendet() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.nominierung_gesendet_at is not null and old.nominierung_gesendet_at is distinct from new.nominierung_gesendet_at then
    begin
      perform public._turnier_raum_anlegen(new.id);
    exception when others then
      raise warning 'Turnierraum für Termin % nicht angelegt: %', new.id, sqlerrm;   -- Senden geht trotzdem durch
    end;
  end if;
  return new;
end $$;
revoke all on function public._termin_nominierung_gesendet() from public, anon, authenticated;
