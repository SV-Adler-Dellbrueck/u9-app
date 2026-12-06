-- v1007 · Charles 06.12.2026: Turnier-Einteilung. Die Nominierung eines Turniers mit festgelegten Wechslern erreicht die Eltern
-- erst, wenn das Trainerteam sie aus dem Termin sendet.
alter table public.termine add column if not exists nominierung_gesendet_at timestamptz;

CREATE OR REPLACE FUNCTION public.kind_nominierungsstatus(p_spieler bigint, p_datum text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_name text; v_status text; v_eingeteilt boolean; v_nominiert boolean; v_zugesagt boolean; v_grund text;
begin
  if not (is_trainer() or is_parent_of(p_spieler)) then
    return json_build_object('ok', false, 'error', 'nicht berechtigt');
  end if;
  select name into v_name from kader where id = p_spieler;
  if v_name is null then return json_build_object('ok', false); end if;
  select coalesce(n.data->>(p_spieler::text), n.data->>v_name) into v_status
    from nominierungen n
   where n.datum = p_datum || '__nom'
     and (n.data ? (p_spieler::text) or n.data ? v_name);
  if v_status is null then
    select coalesce(n.data->>(p_spieler::text), n.data->>v_name) into v_status
      from nominierungen n
     where n.datum like p_datum || '%' and n.datum not like '%\_\_teams' and n.datum not like '%\_\_t%'
       and (n.data ? (p_spieler::text) or n.data ? v_name)
     order by n.datum
     limit 1;
  end if;
  v_nominiert  := (v_status = 'dabei');
  v_eingeteilt := (v_status in ('dabei','nicht','verletzt'));
  -- v1007: Turnier mit festgelegten Wechslern (kein Kinderfestival): Eltern sehen die Einteilung erst, wenn das Trainerteam
  -- die Nominierung gesendet hat (termine.nominierung_gesendet_at). Vorher gilt sie als „noch nicht eingeteilt“.
  if exists (select 1 from termine t where t.datum = p_datum and t.typ = 'turnier' and t.wechsler is not null
               and coalesce(t.titel,'') !~* 'festival' and t.nominierung_gesendet_at is null
               and coalesce(t.platz_status,'') <> 'abgesagt') then
    v_nominiert := false; v_eingeteilt := false;
  end if;
  select exists(select 1 from rueckmeldungen r join termine t on t.id = r.termin_id
                where r.spieler_id = p_spieler and t.datum = p_datum and r.status = 'zugesagt') into v_zugesagt;
  select grund into v_grund from nominierung_hinweis where datum = p_datum and spieler_id = p_spieler;
  return json_build_object('ok', true, 'eingeteilt', v_eingeteilt, 'nominiert', v_nominiert,
                           'zugesagt', v_zugesagt, 'status', v_status, 'grund', v_grund);
end $function$;
