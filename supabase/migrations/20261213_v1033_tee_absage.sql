-- v1033 · Charles 13.12.2026: „Ist auch sichergestellt, dass die anderen, die die Kanne haben, … zum Training kommen und wieder den
-- Tee mitbringen? Kann ja sein, dass sie gar nicht da sind oder das Kind krank ist.“
-- „Ja, wir bringen Tee mit“ (tee_kanne_bringen) prüft schon, dass das Kind zugesagt hat. Neu: Sagt es danach ab oder meldet sich krank
-- (und kommt kein anderes Kind derselben Familie), trägt die Datenbank die Kanne für diesen Termin aus – solange er nicht begonnen
-- hat. Die Kanne bleibt bei der Familie („unterwegs“), der Staffel-Eintrag entfällt, und die Box fragt beim nächsten Termin wieder.
-- Idempotent: mehrfach einspielbar, alles in einer Transaktion.
-- Danach (nur lesen): select tgname from pg_trigger where tgname = 'rueckmeldung_tee_absage';

begin;

create or replace function public._tee_absage()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare k record;
begin
  if new.status not in ('abgesagt', 'krank') then return new; end if;
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then return new; end if;
  for k in
    select kk.nr, kk.kind_id from public.tee_kanne kk
     where kk.tee_termin_id = new.termin_id and kk.kind_id is not null
       and public.rufe_familie(kk.kind_id) = public.rufe_familie(new.spieler_id)
       and public.tee_termin_beginn(new.termin_id) > now()
  loop
    -- kommt ein anderes Kind derselben Familie, bleibt die Kanne eingetragen
    if exists (
      select 1 from public.kader c
        join public.termine t on t.id = new.termin_id
        left join public.rueckmeldungen r on r.termin_id = t.id and r.spieler_id = c.id
       where c.id <> new.spieler_id and coalesce(c.aktiv, true)
         and public.rufe_familie(c.id) = public.rufe_familie(new.spieler_id)
         and exists (select 1 from public.eltern_kinder e where e.spieler_id = c.id)
         and (r.status = 'zugesagt' or (t.typ = 'training' and r.status is null))) then
      continue;
    end if;
    update public.tee_kanne set tee_termin_id = null, updated_at = now() where nr = k.nr;
    delete from public.tee_staffel_log where nr = k.nr and termin_id = new.termin_id;
  end loop;
  return new;
end $$;
revoke all on function public._tee_absage() from public, anon, authenticated;

drop trigger if exists rueckmeldung_tee_absage on public.rueckmeldungen;
create trigger rueckmeldung_tee_absage after insert or update of status on public.rueckmeldungen
  for each row execute function public._tee_absage();

commit;
