-- v1025 · Charles 11.12.2026 (C-Lizenz 6.0, Sommervorbereitung 2027 „Adler-Flugschule“): Die Belastungsstufe jeder Einheit soll
-- in den Terminen sichtbar sein – RT (leicht, grün), TT (mittel, gelb), FF (hoch, rot), Spiel (rot), Zusatz „+TW“ = 30 Min.
-- Torwart-Einheit parallel. Kacheln: neues Feld (nicht Kürzel im Titel), nur für Trainer sichtbar; Platzhalter-Termine
-- (Gegner/Tag offen) für Eltern sichtbar, aber ohne Rückmelde-Erinnerung und ohne Elterndienste.
-- RLS unverändert: die Spalten gehören zu termine (Eltern lesen termine wie bisher; die App zeigt die Belastung nur Trainern).
-- Sicherung: backup-cron sichert termine als ganze Tabelle – neue Spalten gehen automatisch mit.
alter table public.termine add column if not exists belastung text;
alter table public.termine drop constraint if exists termine_belastung_check;
alter table public.termine add constraint termine_belastung_check check (belastung is null or belastung in ('RT','TT','FF','SPIEL'));
alter table public.termine add column if not exists tw_parallel boolean not null default false;
alter table public.termine add column if not exists platzhalter boolean not null default false;
comment on column public.termine.belastung is 'v1025: Belastungsstufe der Einheit – RT leicht, TT mittel, FF hoch, SPIEL (nur Trainer-Ansicht).';
comment on column public.termine.tw_parallel is 'v1025: „+TW“ – 30 Min. Torwart-Einheit parallel zum Training.';
comment on column public.termine.platzhalter is 'v1025: Termin noch offen (Gegner/Tag/Ort) – keine Rückmelde-Erinnerung, keine Elterndienste.';
