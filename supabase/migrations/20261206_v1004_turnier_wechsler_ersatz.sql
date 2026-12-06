-- v1004 · Charles 06.12.2026 (Bild freigegeben): Turniere planen.
-- 1) termine.wechsler: wie viele Auswechselspieler mitfahren (2, 3, 4, 5); leer = „Alle“ (alle Zugesagten fahren mit, keine
--    Einteilung, zählt nicht für die Verteilung – so auch bei Kinderfestivals). Kader = größte Spielform (Feld + Torwart) + wechsler.
-- 2) termine.ersatz_termin_id: ein abgesagter Termin verweist auf seinen Ersatztermin; Eltern sehen dort den Weg zur Zusage.
-- Schreiben wie bisher nur das Trainerteam (bestehende RLS auf termine), lesen alle Angemeldeten.
alter table public.termine add column if not exists wechsler smallint;
alter table public.termine drop constraint if exists termine_wechsler_check;
alter table public.termine add constraint termine_wechsler_check check (wechsler is null or wechsler between 0 and 9);
alter table public.termine add column if not exists ersatz_termin_id bigint references public.termine(id) on delete set null;
alter table public.termine drop constraint if exists termine_ersatz_nicht_selbst;
alter table public.termine add constraint termine_ersatz_nicht_selbst check (ersatz_termin_id is null or ersatz_termin_id <> id);
