-- v1015 · Name für den Adler (Charles 07.12.2026, Entwurf freigegeben): Die Kinder schlagen in der Kabine je zwei Namen vor –
-- gern zusammen mit den Eltern –, der Trainer wählt sechs Finalisten und startet daraus die Kabinen-Wahl (bestehend, I-A).
-- Vorschläge sieht nur die eigene Familie und das Trainerteam; Schreiben nur bis zum Stichtag und nur, solange die
-- Abstimmung noch nicht läuft.

create table if not exists public.namenssuche (
  id         bigint generated always as identity primary key,
  frage      text   not null check (char_length(btrim(frage)) between 3 and 80),
  bis        date   not null,
  wahl_id    bigint references public.kabinen_wahl(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.namensvorschlag (
  id         bigint generated always as identity primary key,
  suche_id   bigint not null references public.namenssuche(id) on delete cascade,
  spieler_id bigint not null references public.kader(id) on delete cascade,
  nr         smallint not null check (nr in (1,2)),
  name       text   not null check (char_length(btrim(name)) between 1 and 20),
  von        uuid   default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (suche_id, spieler_id, nr)
);
create index if not exists namensvorschlag_suche on public.namensvorschlag (suche_id);

alter table public.namenssuche enable row level security;
alter table public.namensvorschlag enable row level security;
revoke all on public.namenssuche, public.namensvorschlag from anon, public;
grant select, insert, update, delete on public.namenssuche, public.namensvorschlag to authenticated;

drop policy if exists ns_lesen on public.namenssuche;
drop policy if exists ns_trainer on public.namenssuche;
create policy ns_lesen on public.namenssuche for select to authenticated using (public.sitzung_gueltig());
create policy ns_trainer on public.namenssuche for all to authenticated using (public.is_trainer()) with check (public.is_trainer());

create or replace function public.namenssuche_offen(p_suche bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.namenssuche s where s.id = p_suche and s.wahl_id is null
                   and s.bis >= (now() at time zone 'Europe/Berlin')::date);
$$;
revoke all on function public.namenssuche_offen(bigint) from public, anon;
grant execute on function public.namenssuche_offen(bigint) to authenticated;

drop policy if exists nv_lesen on public.namensvorschlag;
drop policy if exists nv_schreiben on public.namensvorschlag;
drop policy if exists nv_aendern on public.namensvorschlag;
drop policy if exists nv_loeschen on public.namensvorschlag;
create policy nv_lesen on public.namensvorschlag for select to authenticated
  using (public.is_trainer() or public.is_parent_of(spieler_id) or public.is_kind_selbst(spieler_id));
create policy nv_schreiben on public.namensvorschlag for insert to authenticated
  with check ((public.is_trainer() or public.is_parent_of(spieler_id) or (public.is_kind_selbst(spieler_id) and public.kind_zeit_uebrig()))
              and public.namenssuche_offen(suche_id));
create policy nv_aendern on public.namensvorschlag for update to authenticated
  using (public.is_trainer() or public.is_parent_of(spieler_id) or public.is_kind_selbst(spieler_id))
  with check ((public.is_trainer() or public.is_parent_of(spieler_id) or (public.is_kind_selbst(spieler_id) and public.kind_zeit_uebrig()))
              and public.namenssuche_offen(suche_id));
create policy nv_loeschen on public.namensvorschlag for delete to authenticated
  using ((public.is_trainer() or public.is_parent_of(spieler_id) or public.is_kind_selbst(spieler_id)) and public.namenssuche_offen(suche_id));

-- Die erste Runde: Name für den Adler, Vorschläge bis So 14.12.2026
insert into public.namenssuche (frage, bis)
select 'Wie soll unser Adler heißen?', date '2026-12-14'
 where not exists (select 1 from public.namenssuche where frage = 'Wie soll unser Adler heißen?');
