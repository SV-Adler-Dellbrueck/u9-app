-- v1013 · Fotoalbum je Kind: 10 statt 6 Fotos (Charles 07.12.2026, nach der Rückmeldung eines Vaters: das Album war mit
-- älteren Fotos voll, die in keiner Steckbrief-Kachel stehen). Sonst unverändert gegenüber der laufenden Fassung.
create or replace function public.kind_foto_vor_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.pfad !~ ('^' || new.spieler_id || '/album/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$') then raise exception 'pfad'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='spielerfotos' and o.name=new.pfad) then raise exception 'datei fehlt'; end if;
  if (select count(*) from public.kind_foto k where k.spieler_id=new.spieler_id) >= 10 then raise exception 'höchstens 10 Fotos'; end if;
  new.von := coalesce(auth.uid(), new.von);
  new.karte := false;
  return new;
end $function$;
