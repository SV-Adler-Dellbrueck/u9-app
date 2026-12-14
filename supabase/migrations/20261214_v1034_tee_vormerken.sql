-- v1034 · Charles 13.12.2026 (Entwurf freigegeben 14.12.): „Ich muss doch auch schon heute, wenn ich plane, morgen eine Teekanne
-- mitzunehmen, das anklicken können. … Das wird dann wahrscheinlich erst ein Match, wenn einer sich bereit erklärt mitzunehmen und
-- einer, der eine hat, beim Training dabei ist.“
-- Vormerkung: Eine Familie ohne Kanne, deren Kind zum Termin kommt, sagt im Voraus „Wir nehmen nach diesem Termin eine Kanne mit“
-- (höchstens zwei Familien je Termin). Mit Beginn des Termins bekommt die erste Vormerkung die erste freie Kanne (die mitgebrachte
-- oder eine am Platz), die zweite die zweite. Zugeteilt wird beim ersten Blick auf die Box nach Beginn (tee_vormerk_stand), beim
-- Antippen „Ich nehme … mit“ (Vormerkungen gehen vor) und alle fünf Minuten über pg_cron. Absage oder Krankmeldung löscht die
-- Vormerkung (wie die Kanne in v1033).
-- Idempotent: mehrfach einspielbar, alles in einer Transaktion (der Cron-Job steht danach, außerhalb).
-- Vorab gesichert: tee_kanne_nehmen (Funktion) und tee_kanne (Zeilen) unter /root/adler-sicherung/.

begin;

create table if not exists public.tee_vormerkung (
  id bigint generated always as identity primary key,
  termin_id bigint not null references public.termine(id) on delete cascade,
  kind_id bigint not null references public.kader(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  zugeteilt_nr smallint,
  unique (termin_id, kind_id)
);
alter table public.tee_vormerkung enable row level security;
drop policy if exists tee_vormerkung_trainer_lesen on public.tee_vormerkung;
create policy tee_vormerkung_trainer_lesen on public.tee_vormerkung for select to authenticated using (public.is_trainer());
revoke all on public.tee_vormerkung from anon;

-- Zuteilung: nach Beginn des Termins bekommt jede offene Vormerkung (in Reihenfolge) eine freie Kanne (nach Nummer).
create or replace function public.tee_vormerk_zuteilen(p_termin_id bigint)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v record; k record; n int := 0; t record;
begin
  select id, platz_status into t from public.termine where id = p_termin_id;
  if t.id is null or coalesce(t.platz_status, '') = 'abgesagt' or public.tee_termin_beginn(t.id) > now() then return 0; end if;
  for v in select * from public.tee_vormerkung where termin_id = p_termin_id and zugeteilt_nr is null order by created_at, id loop
    -- hat die Familie inzwischen schon eine Kanne, bleibt es dabei
    if exists (select 1 from public.tee_kanne x where x.kind_id is not null and public.rufe_familie(x.kind_id) = public.rufe_familie(v.kind_id)
                 and not public.tee_kanne_ist_frei(x)) then continue; end if;
    select * into k from public.tee_kanne x where public.tee_kanne_ist_frei(x) order by x.nr limit 1 for update;
    exit when k.nr is null;
    update public.tee_kanne set user_id = v.user_id, kind_id = v.kind_id, name = 'Vormerkung', seit = now(), von_termin_id = p_termin_id,
           tee_termin_id = null, updated_at = now() where nr = k.nr;
    update public.tee_vormerkung set zugeteilt_nr = k.nr where id = v.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.tee_vormerk_zuteilen(bigint) from public, anon, authenticated;

-- Für die Cron-Aufgabe: alle Termine, die in den letzten 24 Stunden begonnen haben
create or replace function public.tee_vormerk_zuteilen_alle()
returns int language sql security definer set search_path to 'public' as $$
  select coalesce(sum(public.tee_vormerk_zuteilen(t.id)), 0)::int from public.termine t
   where exists (select 1 from public.tee_vormerkung v where v.termin_id = t.id and v.zugeteilt_nr is null)
     and public.tee_termin_beginn(t.id) <= now() and public.tee_termin_beginn(t.id) > now() - interval '1 day'
$$;
revoke all on function public.tee_vormerk_zuteilen_alle() from public, anon, authenticated;

-- Stand für die Box: Zahl der Vormerkungen, ob die eigene Familie vorgemerkt ist und welche Kanne sie voraussichtlich bekommt.
create or replace function public.tee_vormerk_stand(p_termin_id bigint)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_fam bigint; v_pos int; v_anzahl int; v_kannen int[]; v_zu smallint;
begin
  if not public.sitzung_gueltig() or public.ist_anonym() then return null; end if;
  perform public.tee_vormerk_zuteilen(p_termin_id);
  select public.rufe_familie(min(ek.spieler_id)) into v_fam from public.eltern_kinder ek
   where lower(ek.email) = lower(coalesce(auth.jwt()->>'email', ''));
  select count(*) into v_anzahl from public.tee_vormerkung where termin_id = p_termin_id;
  select pos, zu into v_pos, v_zu from (select public.rufe_familie(kind_id) f, zugeteilt_nr zu, row_number() over (order by created_at, id) pos
                                from public.tee_vormerkung where termin_id = p_termin_id) x where x.f = v_fam limit 1;
  select array_agg(nr order by nr) into v_kannen from public.tee_kanne k where k.tee_termin_id = p_termin_id;
  return json_build_object('anzahl', v_anzahl, 'mein', v_pos is not null, 'zugeteilt', v_zu is not null,
    'kanne', case when v_zu is not null then v_zu when v_pos is not null and v_kannen is not null and v_pos <= array_length(v_kannen, 1) then v_kannen[v_pos] end);
end $$;
revoke all on function public.tee_vormerk_stand(bigint) from public, anon;
grant execute on function public.tee_vormerk_stand(bigint) to authenticated;

-- Vormerken und zurücknehmen
create or replace function public.tee_vormerken(p_termin_id bigint, p_an boolean)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_kind bigint; t record;
begin
  if not public.sitzung_gueltig() or public.ist_anonym() then raise exception 'nicht_erlaubt'; end if;
  select ek.spieler_id into v_kind from public.eltern_kinder ek
   where lower(ek.email) = lower(coalesce(auth.jwt()->>'email', '')) order by ek.spieler_id limit 1;
  if v_kind is null then raise exception 'keine_familie'; end if;
  if p_an then
    select id, typ, platz_status into t from public.termine where id = p_termin_id for update;
    if t.id is null or t.typ not in ('training', 'spiel', 'turnier') or coalesce(t.platz_status, '') = 'abgesagt' then raise exception 'kein_termin'; end if;
    if public.tee_termin_beginn(t.id) <= now() then raise exception 'begonnen'; end if;
    if not public.tee_kind_kommt(t.id) then raise exception 'kind_kommt_nicht'; end if;
    if exists (select 1 from public.tee_kanne x where public.tee_kanne_meine(x) and not public.tee_kanne_ist_frei(x)) then raise exception 'ihr_habt_eine'; end if;
    if not exists (select 1 from public.tee_vormerkung v where v.termin_id = p_termin_id and public.rufe_familie(v.kind_id) = public.rufe_familie(v_kind)) then
      if (select count(*) from public.tee_vormerkung where termin_id = p_termin_id) >= 2 then raise exception 'voll'; end if;
      insert into public.tee_vormerkung (termin_id, kind_id, user_id) values (p_termin_id, v_kind, auth.uid());
    end if;
  else
    delete from public.tee_vormerkung v where v.termin_id = p_termin_id and v.zugeteilt_nr is null
       and public.rufe_familie(v.kind_id) = public.rufe_familie(v_kind);
  end if;
  return public.tee_vormerk_stand(p_termin_id);
end $$;
revoke all on function public.tee_vormerken(bigint, boolean) from public, anon;
grant execute on function public.tee_vormerken(bigint, boolean) to authenticated;

-- „Ich nehme … mit“ am Platz: Vormerkungen werden vorher zugeteilt
CREATE OR REPLACE FUNCTION public.tee_kanne_nehmen(p_nr integer, p_termin_id bigint, p_name text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  perform public.tee_vormerk_zuteilen(t.id);   -- v1034: Vormerkungen gehen vor
  select * into k from public.tee_kanne where nr = p_nr for update;
  if k.nr is null then raise exception 'unbekannte Kanne'; end if;
  if not public.tee_kanne_ist_frei(k) then return false; end if;
  update public.tee_kanne set user_id = auth.uid(), kind_id = v_kind, name = left(coalesce(nullif(trim(p_name), ''), 'Eine Familie'), 60),
         seit = now(), von_termin_id = t.id, tee_termin_id = null, updated_at = now() where nr = p_nr;
  return true;
end $function$;

-- Absage oder Krankmeldung löscht auch die Vormerkung (zusätzlich zur Kanne aus v1033)
create or replace function public._tee_vormerk_absage()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status in ('abgesagt', 'krank') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    delete from public.tee_vormerkung v where v.termin_id = new.termin_id and v.zugeteilt_nr is null
       and public.rufe_familie(v.kind_id) = public.rufe_familie(new.spieler_id)
       and not exists (select 1 from public.kader c join public.termine t on t.id = new.termin_id
                         left join public.rueckmeldungen r on r.termin_id = t.id and r.spieler_id = c.id
                        where c.id <> new.spieler_id and coalesce(c.aktiv, true)
                          and public.rufe_familie(c.id) = public.rufe_familie(new.spieler_id)
                          and exists (select 1 from public.eltern_kinder e where e.spieler_id = c.id)
                          and (r.status = 'zugesagt' or (t.typ = 'training' and r.status is null)));
  end if;
  return new;
end $$;
revoke all on function public._tee_vormerk_absage() from public, anon, authenticated;
drop trigger if exists rueckmeldung_tee_vormerk_absage on public.rueckmeldungen;
create trigger rueckmeldung_tee_vormerk_absage after insert or update of status on public.rueckmeldungen
  for each row execute function public._tee_vormerk_absage();

commit;

-- Sicherheitsnetz: alle fünf Minuten zuteilen (auch wenn niemand die App öffnet). cron.schedule ersetzt einen gleichnamigen Job.
select cron.schedule('adler-tee-vormerkung', '*/5 * * * *', $$select public.tee_vormerk_zuteilen_alle()$$);
