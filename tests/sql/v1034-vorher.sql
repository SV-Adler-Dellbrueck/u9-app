-- v1034 · Ausgangslage für den Probelauf: pg_cron gibt es lokal nicht – eine Attrappe für cron.schedule.
create schema if not exists cron;
create or replace function cron.schedule(p_name text, p_zeit text, p_befehl text) returns bigint language sql as $$ select 1::bigint $$;
