-- v1029 · Rollen, Teil 1 (Tiefenprüfung v1028, Paket „Rollen“: M10 und M9) – sofort einspielbar.
-- Teil 2 (M8, termine nur für Angemeldete) steht in 20261212_v1029_termine_angemeldet.sql und kommt ERST nach der
-- Auslieferung des Clients v1029. Diese Datei hängt nicht davon ab: M10 ändert am Client nur einen Kommentar, der neue
-- Hinweis beim Stummschalten (md-adler-rufe.js) greift nur bei 403.
-- Idempotent: mehrfach einspielbar (drop … if exists; create or replace), alles in einer Transaktion.
--
-- M10  Die Rolle eines Push-Abos setzt die Datenbank, nicht der Browser. Ein BEFORE-Trigger übernimmt profiles.role,
--      ein Rollenwechsel im Profil zieht vorhandene Abos nach. Eintragen nur für Mitglieder mit eigenem Konto
--      (Trainer oder Elternteil mit Zuordnung) – nie anonym (Kindergerät) und nie ein fremdes Konto ohne Kind.
--      Damit gilt rolle = profiles.role für jede Zeile; push-send, push-cron und adlerschmiede-push bleiben unverändert.
--      Ein Trainer, der zugleich Elternteil ist, bleibt „trainer“ und bekommt weiter keine Eltern-Rundrufe (wie bisher).
-- M9   Räume ändern und löschen nur Trainer (Anlegen bleibt bei Moderatoren; Familien-, Turnier- und „nur Eltern“-Räume
--      sind wie bisher ausgenommen). Lesen bleibt für Moderatoren wie unter rr_mod (rr_mod_lesen) – ohne diese Regel
--      scheiterte INSERT … RETURNING (Prefer: return=representation), weil rufe_raum_sichtbar(id) die neue Zeile im
--      selben Befehl nicht sieht. Stummschalten: nie ein Trainer; Moderatoren aus der Elternschaft höchstens 7 Tage
--      (der Trigger kappt Uhrabweichungen des Handys, die Regel prüft). Aufheben dürfen Moderatoren jede Stummschaltung.
--
-- Vorab (nur lesen, als Rückweg sichern): select * from pg_policies where tablename in ('push_subscriptions','rufe_raum','rufe_stumm');
-- Danach (nur lesen): pg_policies zeigt ps_*, rr_anlegen, rr_aendern, rr_loeschen, rr_mod_lesen und rs_mod_*;
--   select rolle, count(*) from public.push_subscriptions group by 1;  -- ohne Abweichung zu profiles.role

begin;

-- ═══ M10 · Push-Rolle ═══
create or replace function public._push_abo_rolle()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  new.rolle := coalesce((select p.role from public.profiles p where p.id = new.user_id), 'parent');
  return new;
end $$;
revoke all on function public._push_abo_rolle() from public, anon, authenticated;

drop trigger if exists push_abo_rolle on public.push_subscriptions;
create trigger push_abo_rolle before insert or update on public.push_subscriptions
  for each row execute function public._push_abo_rolle();

create or replace function public._profil_rolle_push()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  update public.push_subscriptions s set rolle = new.role
   where s.user_id = new.id and s.rolle is distinct from new.role;
  return null;
end $$;
revoke all on function public._profil_rolle_push() from public, anon, authenticated;

drop trigger if exists profil_rolle_push on public.profiles;
create trigger profil_rolle_push after update of role on public.profiles
  for each row when (old.role is distinct from new.role) execute function public._profil_rolle_push();

-- Bestand angleichen (Stand 12.12.: 17 Abos, alle passend – 0 Zeilen) und Abos von Kindergeräten entfernen (0 Zeilen)
update public.push_subscriptions s set rolle = p.role
  from public.profiles p where p.id = s.user_id and s.rolle is distinct from p.role;
delete from public.push_subscriptions s where exists (select 1 from public.kind_konto k where k.uid = s.user_id);

alter table public.push_subscriptions drop constraint if exists push_subscriptions_rolle_check;
alter table public.push_subscriptions add constraint push_subscriptions_rolle_check check (rolle in ('parent','trainer'));

drop policy if exists ps_ins on public.push_subscriptions;
create policy ps_ins on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and not (select public.ist_anonym()) and (select public.ist_mitglied()));
drop policy if exists ps_upd on public.push_subscriptions;
create policy ps_upd on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and not (select public.ist_anonym()) and (select public.ist_mitglied()));
drop policy if exists ps_sel on public.push_subscriptions;
create policy ps_sel on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists ps_del on public.push_subscriptions;
create policy ps_del on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subscriptions from anon;

-- ═══ M9 · Rufe-Moderation ═══
-- Ist ein anderes Konto Trainer? (profiles ist für Eltern nur in der eigenen Zeile lesbar – deshalb SECURITY DEFINER)
create or replace function public.konto_ist_trainer(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists(select 1 from public.profiles where id = p_user and role = 'trainer');
$$;
revoke all on function public.konto_ist_trainer(uuid) from public, anon;
grant execute on function public.konto_ist_trainer(uuid) to authenticated, service_role;

drop policy if exists rr_mod on public.rufe_raum;
drop policy if exists rr_anlegen on public.rufe_raum;
create policy rr_anlegen on public.rufe_raum for insert to authenticated
  with check (public.is_rufe_mod() and familie_kind is null and termin_id is null
              and ((not nur_eltern) or (not public.rufe_trainerperson())));
drop policy if exists rr_aendern on public.rufe_raum;
create policy rr_aendern on public.rufe_raum for update to authenticated
  using (public.is_trainer() and familie_kind is null and termin_id is null and not nur_eltern)
  with check (public.is_trainer() and familie_kind is null and termin_id is null and not nur_eltern);
drop policy if exists rr_loeschen on public.rufe_raum;
create policy rr_loeschen on public.rufe_raum for delete to authenticated
  using (public.is_trainer() and familie_kind is null and termin_id is null and not nur_eltern);
-- Lesen bleibt wie unter rr_mod (dessen SELECT-Teil), sonst scheitert INSERT … RETURNING für Trainer und Moderatoren.
drop policy if exists rr_mod_lesen on public.rufe_raum;
create policy rr_mod_lesen on public.rufe_raum for select to authenticated
  using (public.is_rufe_mod() and familie_kind is null and termin_id is null
         and ((not nur_eltern) or (not public.rufe_trainerperson())));

create or replace function public._rufe_stumm_vor()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if (select auth.uid()) is not null and not public.is_trainer() then
    new.bis := least(new.bis, now() + interval '7 days');   -- Handy-Uhr geht vor: kappen statt scheitern
  end if;
  return new;
end $$;
revoke all on function public._rufe_stumm_vor() from public, anon, authenticated;

drop trigger if exists rufe_stumm_vor on public.rufe_stumm;
create trigger rufe_stumm_vor before insert or update on public.rufe_stumm
  for each row execute function public._rufe_stumm_vor();

drop policy if exists rs_mod on public.rufe_stumm;
drop policy if exists rs_mod_lesen on public.rufe_stumm;
create policy rs_mod_lesen on public.rufe_stumm for select to authenticated using (public.is_rufe_mod());
drop policy if exists rs_mod_setzen on public.rufe_stumm;
create policy rs_mod_setzen on public.rufe_stumm for insert to authenticated
  with check (public.is_rufe_mod() and not public.konto_ist_trainer(user_id)
              and (public.is_trainer() or bis <= now() + interval '7 days'));
drop policy if exists rs_mod_aendern on public.rufe_stumm;
create policy rs_mod_aendern on public.rufe_stumm for update to authenticated
  using (public.is_rufe_mod())
  with check (public.is_rufe_mod() and not public.konto_ist_trainer(user_id)
              and (public.is_trainer() or bis <= now() + interval '7 days'));
drop policy if exists rs_mod_aufheben on public.rufe_stumm;
create policy rs_mod_aufheben on public.rufe_stumm for delete to authenticated using (public.is_rufe_mod());
-- rs_selbst (jeder sieht die eigene Stummschaltung) bleibt unverändert.

delete from public.rufe_stumm s where public.konto_ist_trainer(s.user_id);   -- Stand 12.12.: 0 Zeilen

commit;
