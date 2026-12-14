-- v1035 · Charles 14.12.2026 (Entwurf freigegeben): „Wir brauchen eine Möglichkeit eine url einzustellen in die Termine. Für die
-- Eltern zum nachsehen. Vielleicht ist die auch direkt über eine Kachel anzuklicken.“
-- Links am Termin, neben den Anhängen (v789). Eigene Tabelle statt einer Spalte in termin_anhang: dort hängen Pfad-Pflicht,
-- Pfadprüfung und Speicherregeln an jeder Zeile. Lesen wie die Anhänge (wer den Termin sieht, angemeldet, kein anonymes
-- Konto), schreiben und löschen nur Trainer, höchstens drei je Termin, nur https-Adressen. Kein UPDATE (neu anlegen, alten löschen).
-- Die App öffnet den Link in einem neuen Tab, nichts wird eingebettet.
-- Idempotent: mehrfach einspielbar, alles in einer Transaktion.

begin;

create table if not exists public.termin_link (
  id bigint generated always as identity primary key,
  termin_id bigint not null references public.termine(id) on delete cascade,
  titel text not null check (length(btrim(titel)) between 1 and 80),
  url text not null check (length(url) <= 500 and url ~ '^https://[^\s<>"''`]+$'),
  created_at timestamptz not null default now()
);
comment on table public.termin_link is 'v1035: Links zu Terminen (z. B. Spielplan online). Lesen wer den Termin sieht, schreiben und löschen nur Trainer. Nur https.';
create index if not exists termin_link_termin on public.termin_link(termin_id);
alter table public.termin_link enable row level security;

create or replace function public.termin_link_vor_insert() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if (select count(*) from termin_link l where l.termin_id = new.termin_id) >= 3 then raise exception 'hoechstens drei links'; end if;
  new.titel := btrim(new.titel);
  new.created_at := now();
  return new;
end $$;
revoke all on function public.termin_link_vor_insert() from public, anon, authenticated;
drop trigger if exists termin_link_vor on public.termin_link;
create trigger termin_link_vor before insert on public.termin_link for each row execute function public.termin_link_vor_insert();

drop policy if exists tl_lesen on public.termin_link;
create policy tl_lesen on public.termin_link for select to authenticated using (
  (select public.sitzung_gueltig()) and not (select public.ist_anonym())
  and exists (select 1 from public.termine t where t.id = termin_id));   -- termine_read gilt mit: Trainermeetings nur fürs Trainerteam
drop policy if exists tl_schreiben on public.termin_link;
create policy tl_schreiben on public.termin_link for insert to authenticated with check (public.is_trainer());
drop policy if exists tl_loeschen on public.termin_link;
create policy tl_loeschen on public.termin_link for delete to authenticated using (public.is_trainer());

revoke all on public.termin_link from anon, authenticated;
grant select, insert, delete on public.termin_link to authenticated;

commit;
