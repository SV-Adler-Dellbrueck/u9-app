-- v1022 · Charles 11.12.2026: Bei Turnieren „Halle oder Platz?“ und „Wie viele Teams melden wir?“.
-- untergrund: 'halle' | 'platz' | leer (offen; die App nimmt dann „Halle“ im Titel als Halle).
-- teams: gemeldete Teamzahl (1–4); leer = 1. Kader = Teams × (größte Spielform + Wechsler), je Team ein Torwart,
-- und der Spieltag legt genau so viele Teams an. Eltern lesen termine wie bisher (select=*), neue Spalten ohne eigene Rechte.
alter table public.termine add column if not exists untergrund text;
alter table public.termine drop constraint if exists termine_untergrund_check;
alter table public.termine add constraint termine_untergrund_check check (untergrund is null or untergrund in ('halle','platz'));
alter table public.termine add column if not exists teams smallint;
alter table public.termine drop constraint if exists termine_teams_check;
alter table public.termine add constraint termine_teams_check check (teams is null or teams between 1 and 4);
comment on column public.termine.untergrund is 'v1022: Turnier in der Halle oder auf dem Platz (Eltern: Hallenschuh-Hinweis statt Wetter).';
comment on column public.termine.teams is 'v1022: gemeldete Teamzahl eines Turniers; Kader je Team gleich, ein Torwart je Team.';
