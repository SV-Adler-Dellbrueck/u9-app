-- v999 · Charles 04.12.2026: Trainer markieren Fotos der Spieltagsgalerie fürs Elternvideo der Weihnachtsfeier.
-- Eine Spalte, nur zwei Zustände (leer oder 'eltern'). Geschrieben wird ausschließlich über die RPC unten:
-- nur Trainer mit gültiger Sitzung, nur diese Spalte – keine allgemeine UPDATE-Regel auf termin_media.
-- Gelesen wird wie bisher über die bestehende SELECT-Regel (Trainer oder wer hochgeladen hat).

alter table public.termin_media add column if not exists anlass text;
alter table public.termin_media drop constraint if exists termin_media_anlass_check;
alter table public.termin_media add constraint termin_media_anlass_check check (anlass is null or anlass in ('eltern'));

create or replace function public.termin_media_anlass_setzen(p_id bigint, p_anlass text)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.sitzung_gueltig() or not public.is_trainer() then
    raise exception 'nur_trainer';
  end if;
  if p_anlass is not null and p_anlass not in ('eltern') then
    raise exception 'anlass_unbekannt';
  end if;
  update public.termin_media set anlass = p_anlass where id = p_id;
  return found;
end $$;

revoke all on function public.termin_media_anlass_setzen(bigint, text) from public, anon;
grant execute on function public.termin_media_anlass_setzen(bigint, text) to authenticated;
