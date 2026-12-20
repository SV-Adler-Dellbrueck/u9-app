-- v1047 · Charles 20.12.2026: Hallenturnier auf Kunstrasen. Dritter Wert für termine.untergrund:
-- 'kunstrasen_halle' = Halle mit Kunstrasen (kein Wetter wie in der Halle, aber Kunstrasenschuhe statt Hallenschuhen).
alter table public.termine drop constraint if exists termine_untergrund_check;
alter table public.termine add constraint termine_untergrund_check
  check (untergrund is null or untergrund in ('halle','kunstrasen_halle','platz'));
comment on column public.termine.untergrund is 'v1022/v1047: halle | kunstrasen_halle | platz (Eltern: Schuh-Hinweis statt Wetter in der Halle).';
