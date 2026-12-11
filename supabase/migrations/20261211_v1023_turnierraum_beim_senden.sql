-- v1023 · Charles 11.12.2026: „Der Chat wird automatisch geöffnet, sobald die Nominierung festgelegt wird, nicht automatisch
-- 7 Tage vorher.“ Der Turnierraum entsteht jetzt beim Senden der Nominierung (termine.nominierung_gesendet_at) – auch bei
-- Turnieren mit „Alle“, die seit v1023 ebenfalls gesendet werden (Kachel „Auch dort Senden“). Archiviert wird wie bisher
-- 7 Tage nach dem Turnier oder bei Absage. Mitglieder unverändert (rufe_turnier_mitglied aus v1017).

-- Offen ist der Raum ab dem Senden bis 7 Tage nach dem Turnier (vorher: 7 Tage vorher bis 7 Tage danach)
create or replace function public.rufe_turnier_offen(p_termin bigint) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists(select 1 from public.termine t
    where t.id = p_termin and t.typ = 'turnier' and coalesce(t.titel,'') !~* 'festival'
      and coalesce(t.platz_status,'') <> 'abgesagt'
      and t.nominierung_gesendet_at is not null
      and (case when t.datum ~ '^\d{4}-\d{2}-\d{2}$' then t.datum::date end) >= (now() at time zone 'Europe/Berlin')::date - 7);
$$;

-- Einen Turnierraum anlegen, wenn die Nominierung gesendet ist (einmal je Termin). Nur intern.
create or replace function public._turnier_raum_anlegen(p_termin bigint) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_neu integer := 0;
begin
  insert into rufe_raum(name, emoji, sort, termin_id)
  select left(btrim(regexp_replace(coalesce(nullif(btrim(t.titel),''),'Turnier'), '\s*\([^)]*\)', '', 'g')), 32)
           || ' · ' || to_char(t.datum::date, 'DD.MM.'), '🏆', 20, t.id
    from termine t
   where (p_termin is null or t.id = p_termin)
     and t.typ = 'turnier' and coalesce(t.titel,'') !~* 'festival' and coalesce(t.platz_status,'') <> 'abgesagt'
     and t.nominierung_gesendet_at is not null
     and (case when t.datum ~ '^\d{4}-\d{2}-\d{2}$' then t.datum::date end) >= (now() at time zone 'Europe/Berlin')::date
     and not exists(select 1 from rufe_raum r where r.termin_id = t.id)
  on conflict do nothing;
  get diagnostics v_neu = row_count;
  return v_neu;
end $$;
revoke all on function public._turnier_raum_anlegen(bigint) from public, anon, authenticated;

-- Pflege (täglich und beim Öffnen der Rufe): fehlende Räume gesendeter Turniere nachziehen, alte archivieren
create or replace function public.turnier_raeume_pflegen() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_heute date := (now() at time zone 'Europe/Berlin')::date; v_neu integer := 0;
begin
  if auth.uid() is not null and not public.darf_rufen() then return 0; end if;
  v_neu := public._turnier_raum_anlegen(null);
  update rufe_raum r set archiviert = true
    from termine t
   where r.termin_id = t.id and not r.archiviert
     and ((case when t.datum ~ '^\d{4}-\d{2}-\d{2}$' then t.datum::date end) < v_heute - 7
          or coalesce(t.platz_status,'') = 'abgesagt');
  return v_neu;
end $$;

-- Beim Senden sofort: der Raum steht, bevor die Familien den Push öffnen
create or replace function public._termin_nominierung_gesendet() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.nominierung_gesendet_at is not null and old.nominierung_gesendet_at is distinct from new.nominierung_gesendet_at then
    perform public._turnier_raum_anlegen(new.id);
  end if;
  return new;
end $$;
revoke all on function public._termin_nominierung_gesendet() from public, anon, authenticated;
drop trigger if exists termin_nominierung_gesendet on public.termine;
create trigger termin_nominierung_gesendet after update of nominierung_gesendet_at on public.termine
  for each row execute function public._termin_nominierung_gesendet();
