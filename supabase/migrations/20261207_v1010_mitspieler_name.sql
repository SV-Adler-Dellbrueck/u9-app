-- v1010 · Elternnamen in der Mitspieler-Liste ändern (Charles 07.12.2026: „Elternteil von <Kind>“ hat einen Namen –
-- „in der App grundsätzlich hinterlegen und ändern“; gewählt: Stift in der Mitspieler-Liste).
-- Trainer setzen den Namen eines Eintrags im Kinder-Eltern-Turnier. Hat sich der Elternteil selbst eingetragen (selbst),
-- landet der Name auch in seinen Angaben (eltern_angaben: Vorname, dazu Nachname bzw. Anfangsbuchstabe) und in allen
-- seinen Selbst-Einträgen – so steht er überall in der App gleich, auch beim nächsten Turnier.
-- Kein direktes UPDATE-Recht auf die Tabellen: nur diese Funktion, nur für Trainer mit gültiger Sitzung.

create or replace function public.mitspieler_name_setzen(p_id bigint, p_name text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  z public.event_mitspieler;
  vor text; nach text;
begin
  if not public.is_trainer() or not public.sitzung_gueltig() then raise exception 'nur Trainer'; end if;
  if char_length(n) < 1 or char_length(n) > 40 then raise exception 'Name 1 bis 40 Zeichen'; end if;
  select * into z from public.event_mitspieler where id = p_id;
  if not found then raise exception 'Eintrag fehlt'; end if;
  update public.event_mitspieler set name = n where id = p_id;
  if z.selbst and z.created_by is not null then
    vor  := split_part(n, ' ', 1);
    nach := nullif(btrim(rtrim(substr(n, char_length(vor) + 1), '.')), '');
    insert into public.eltern_angaben (user_id, vorname, nachname, updated_at)
      values (z.created_by, vor, nach, now())
      on conflict (user_id) do update set vorname = excluded.vorname,
        nachname = case when excluded.nachname is null then eltern_angaben.nachname
                        when char_length(excluded.nachname) = 1 and left(coalesce(eltern_angaben.nachname, ''), 1) = excluded.nachname
                          then eltern_angaben.nachname          -- „Vorname K.“ überschreibt den vollen Nachnamen nicht
                        else excluded.nachname end,
        updated_at = now();
    update public.event_mitspieler set name = n where selbst and created_by = z.created_by and id <> p_id;
  end if;
  return n;
end $$;

revoke all on function public.mitspieler_name_setzen(bigint, text) from public, anon;
grant execute on function public.mitspieler_name_setzen(bigint, text) to authenticated;
