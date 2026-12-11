-- v1028: was die Attrappe für Tee-Staffel und helfer_uebersicht zusätzlich braucht (wie in Supabase, stark vereinfacht)
alter table auth.users add column if not exists created_at timestamptz default now();
alter table public.team_config add column if not exists dienst_plaetze smallint default 2;
alter table public.termine add column if not exists grill_plaetze smallint, add column if not exists heim boolean;
create table if not exists public.betreuung(termin_id bigint, spieler_id bigint, will_stay boolean);
create table if not exists public.dienst_einteilung(id bigserial primary key, termin_id bigint, dienst text, kind_id bigint, status text,
  uebernommen_kind bigint, uebernommen_von uuid, geteilt_kind bigint, platz smallint);
create or replace function public.saison_beginn() returns date language sql stable as $$ select (current_date - 60) $$;
create or replace function public.rufe_familie(p_kind bigint) returns bigint language sql stable as $$ select p_kind $$;
create or replace function public.ist_heimtermin(t public.termine) returns boolean language sql stable as $$ select coalesce(t.heim,false) $$;
