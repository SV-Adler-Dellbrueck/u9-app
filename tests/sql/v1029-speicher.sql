-- v1029 · Speicher-Regeln (nach Attrappe, v1029-speicher-vorher und der Migration einspielen; siehe README)
-- Gegenprobe: dieselbe Datei ohne die Migration (nur Attrappe + v1029-speicher-vorher) zeigt FEHLER-Zeilen.
-- Jede Schreibprobe wird sofort zurückgerollt, damit die Zählungen danach nicht von ihr abhängen.
\set ON_ERROR_STOP 0
insert into profiles values ('00000000-0000-0000-0000-00000000000a','trainer'),('00000000-0000-0000-0000-00000000000b','parent') on conflict do nothing;
insert into kader(id,name,nr,aktiv) values (1,'Kind A',1,true) on conflict do nothing;
insert into eltern_kinder values ('eltern-a@example.org',1);
-- c: gekoppeltes Kindergerät von Kind A · f: Kindergerät, dessen Kopplung aufgehoben ist (anonym, inaktiv)
insert into kind_konto values ('00000000-0000-0000-0000-00000000000c',1,true),('00000000-0000-0000-0000-00000000000f',1,false);
insert into termine(id,typ,datum,titel) values (72,'spiel','2026-12-05','Spieltag'),(73,'trainermeeting','2026-12-06','Trainerrunde') on conflict do nothing;
insert into storage.objects(bucket_id,name,owner) values
  ('termin_media','72/im-heft.jpg','00000000-0000-0000-0000-00000000000b'),
  ('termin_media','72/nicht-im-heft.jpg','00000000-0000-0000-0000-00000000000b'),
  ('termin_media','plan/72-1.pdf','00000000-0000-0000-0000-00000000000a'),
  ('fundbuero','11111111-1111-4111-8111-111111111111.jpg','00000000-0000-0000-0000-00000000000b'),
  ('fundbuero','boerse/22222222-2222-4222-8222-222222222222.jpg','00000000-0000-0000-0000-00000000000b'),
  ('termin-anhang','72/33333333-3333-4333-8333-333333333333.pdf','00000000-0000-0000-0000-00000000000a'),
  ('termin-anhang','73/44444444-4444-4444-8444-444444444444.pdf','00000000-0000-0000-0000-00000000000a'),
  ('wappen','verein-a.png',null),('wappen','verein-b.png',null),
  ('videos','72/abc.mp4','00000000-0000-0000-0000-00000000000a');
insert into termin_media(id,termin_id,foto_path,uploader_uid) values
  (1,72,'72/im-heft.jpg','00000000-0000-0000-0000-00000000000b'),(2,72,'72/nicht-im-heft.jpg','00000000-0000-0000-0000-00000000000b');
insert into heft_ausgabe(id,status,foto_ids) values (1,'veroeffentlicht','{1}'),(2,'entwurf','{2}');
insert into termin_anhang(termin_id,pfad,titel,name,mime,groesse) values
  (72,'72/33333333-3333-4333-8333-333333333333.pdf','Spielplan','spielplan.pdf','application/pdf',1000),
  (73,'73/44444444-4444-4444-8444-444444444444.pdf','Protokoll','protokoll.pdf','application/pdf',1000);
-- je ein Fundstück und ein Börse-Stück von Eltern A für die RPC-Wege (5b)
insert into fundbuero(id,titel,foto_path,gefunden_am,uploader_uid) values
  (500,'Mütze','11111111-1111-4111-8111-111111111111.jpg','2026-12-05','00000000-0000-0000-0000-00000000000b');
insert into boerse_listings(id,titel,foto_path,created_by) values
  (500,'Schienbeinschoner','boerse/22222222-2222-4222-8222-222222222222.jpg','00000000-0000-0000-0000-00000000000b');

create table public.v1029_pruef(nr serial primary key, fall text, erwartet bigint, ist bigint);
grant select, insert on public.v1029_pruef to anon, authenticated;
grant usage on sequence public.v1029_pruef_nr_seq to anon, authenticated;

-- Wie viele Dateien sieht die aktuelle Sitzung je Bucket? Reihenfolge: termin_media, fundbuero, termin-anhang, wappen, videos
create function public.t_sehen(p_wer text, p_erwartet int[]) returns void language plpgsql as $$
declare b text[] := array['termin_media','fundbuero','termin-anhang','wappen','videos'];
begin
  for i in 1..5 loop
    insert into public.v1029_pruef(fall, erwartet, ist)
    values (p_wer || ': sieht ' || b[i], p_erwartet[i], (select count(*) from storage.objects o where o.bucket_id = b[i]));
  end loop;
  insert into public.v1029_pruef(fall, erwartet, ist) values (p_wer || ': liest Anhang-Zeilen', p_erwartet[6], (select count(*) from public.termin_anhang));
end $$;
-- Schreibprobe: führt p_sql aus, zählt betroffene Zeilen (0 bei RLS-Verbot) und rollt zurück
create function public.t_schreiben(p_fall text, p_erwartet int, p_sql text) returns void language plpgsql as $$
declare n int := 0;
begin
  begin
    execute p_sql;
    get diagnostics n = row_count;
    raise exception using errcode = 'P0001', message = 'zurueckrollen';
  exception
    when raise_exception then null;
    when insufficient_privilege then n := 0;
  end;
  insert into public.v1029_pruef(fall, erwartet, ist) values (p_fall, p_erwartet, n);
end $$;
-- Alle Schreibproben für eine Person: [termin_media hoch, fundbuero hoch, wappen hoch, wappen ändern, wappen löschen,
--                                       Galerie-Zeile, Fundbüro-Zeile, Börse-Zeile]
create function public.t_alles_schreiben(p_wer text, p_erwartet int[]) returns void language plpgsql as $$
begin
  perform public.t_schreiben(p_wer || ': lädt hoch in termin_media', p_erwartet[1],
    format('insert into storage.objects(bucket_id,name,owner) values (%L,%L,%L)', 'termin_media', '72/neu.jpg', auth.uid()));
  perform public.t_schreiben(p_wer || ': lädt hoch in fundbuero', p_erwartet[2],
    format('insert into storage.objects(bucket_id,name,owner) values (%L,%L,%L)', 'fundbuero', 'neu.jpg', auth.uid()));
  perform public.t_schreiben(p_wer || ': lädt hoch in wappen', p_erwartet[3],
    format('insert into storage.objects(bucket_id,name,owner) values (%L,%L,%L)', 'wappen', 'fremd.png', auth.uid()));
  perform public.t_schreiben(p_wer || ': ändert wappen', p_erwartet[4],
    $s$update storage.objects set metadata = '{"x":1}' where bucket_id = 'wappen'$s$);
  perform public.t_schreiben(p_wer || ': löscht wappen', p_erwartet[5],
    $s$delete from storage.objects where bucket_id = 'wappen'$s$);
  perform public.t_schreiben(p_wer || ': legt Galerie-Zeile an', p_erwartet[6],
    $s$insert into public.termin_media(id, termin_id, foto_path) values (99, 72, '72/neu.jpg')$s$);
  perform public.t_schreiben(p_wer || ': legt Fundbüro-Zeile an', p_erwartet[7],
    $s$insert into public.fundbuero(titel) values ('Mütze')$s$);
  perform public.t_schreiben(p_wer || ': legt Börse-Zeile an', p_erwartet[8],
    $s$insert into public.boerse_listings(titel) values ('Schienbeinschoner')$s$);
end $$;
-- Lesen über RPC oder Tabelle: zählt die Zeilen, 0 ohne Recht
create function public.t_zaehle(p_fall text, p_erwartet int, p_sql text) returns void language plpgsql as $$
declare n bigint := 0;
begin
  begin
    execute 'select count(*) from (' || p_sql || ') x' into n;
  exception when insufficient_privilege then n := 0;
  end;
  insert into public.v1029_pruef(fall, erwartet, ist) values (p_fall, p_erwartet, n);
end $$;
-- Wirkung einer RPC, ohne RLS gezählt: geklärte Fundstücke bzw. reservierte Börse-Stücke
create function public.t_wirkung(p_was text) returns int language sql security definer set search_path to 'public' as $$
  select case p_was when 'geklaert' then (select count(*) from public.fundbuero where status = 'geklaert')::int
                    when 'reserviert' then (select count(*) from public.boerse_listings where reserviert_von is not null)::int end $$;
-- Schreibprobe über RPC: ruft p_sql auf, zählt die Wirkung und rollt zurück
create function public.t_rpc_schreiben(p_fall text, p_erwartet int, p_sql text, p_was text) returns void language plpgsql as $$
declare n int := 0;
begin
  begin
    execute p_sql;
    n := public.t_wirkung(p_was);
    raise exception using errcode = 'P0001', message = 'zurueckrollen';
  exception
    when raise_exception then null;
    when insufficient_privilege then n := 0;
  end;
  insert into public.v1029_pruef(fall, erwartet, ist) values (p_fall, p_erwartet, n);
end $$;
-- RPC-Wege (5b) für eine Person: [fundbuero_board, termin_gallery(72), Börse-Zeilen, fundbuero_claim, boerse_reservieren]
create function public.t_rpc(p_wer text, p_erwartet int[]) returns void language plpgsql as $$
begin
  perform public.t_zaehle(p_wer || ': Fundbüro-Liste (fundbuero_board)', p_erwartet[1], 'select * from public.fundbuero_board()');
  perform public.t_zaehle(p_wer || ': Galerie-Liste (termin_gallery)', p_erwartet[2], 'select * from public.termin_gallery(72)');
  perform public.t_zaehle(p_wer || ': liest Börse-Zeilen', p_erwartet[3], 'select * from public.boerse_listings');
  perform public.t_rpc_schreiben(p_wer || ': klärt Fundstück (fundbuero_claim)', p_erwartet[4],
    $s$select public.fundbuero_claim(500, 'meins')$s$, 'geklaert');
  perform public.t_rpc_schreiben(p_wer || ': reserviert Börse-Stück (boerse_reservieren)', p_erwartet[5],
    $s$select public.boerse_reservieren(500)$s$, 'reserviert');
end $$;
grant execute on function public.t_sehen(text,int[]), public.t_schreiben(text,int,text), public.t_alles_schreiben(text,int[]),
  public.t_zaehle(text,int,text), public.t_wirkung(text), public.t_rpc_schreiben(text,int,text,text), public.t_rpc(text,int[])
  to anon, authenticated;

set role authenticated;
\echo '=== Trainer: sieht alles (3 Fotos, 2 Fundstücke, 2 Anhänge samt Trainermeeting, 2 Wappen, 1 Video), schreibt Wappen'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org","role":"authenticated"}';
select public.t_sehen('Trainer', array[3,2,2,2,1,2]);
select public.t_alles_schreiben('Trainer', array[1,1,1,2,2,1,1,1]);
select public.t_rpc('Trainer', array[1,2,1,1,1]);

\echo '=== Eltern A: sehen alle Fotos und Fundstücke, den Anhang des Spiels (nicht das Trainermeeting); Wappen nur lesen'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org","role":"authenticated"}';
select public.t_sehen('Eltern A', array[3,2,1,2,1,1]);
select public.t_alles_schreiben('Eltern A', array[1,1,0,0,0,1,1,1]);
select public.t_rpc('Eltern A', array[1,2,1,1,1]);

\echo '=== Kindergerät (anonym, gekoppelt): nur das Foto aus der veröffentlichten Nest-Ausgabe, kein Fundbüro, keine Börse, kein Anhang; schreibt nichts'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated","is_anonymous":true}';
select public.t_sehen('Kindergerät', array[1,0,0,2,1,0]);
select public.t_alles_schreiben('Kindergerät', array[0,0,0,0,0,0,0,0]);
select public.t_rpc('Kindergerät', array[0,0,0,0,0]);

\echo '=== Kindergerät mit aufgehobener Kopplung: nichts außer den öffentlichen Wappen'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000f","role":"authenticated","is_anonymous":true}';
select public.t_sehen('Kindergerät entkoppelt', array[0,0,0,2,0,0]);
select public.t_alles_schreiben('Kindergerät entkoppelt', array[0,0,0,0,0,0,0,0]);
select public.t_rpc('Kindergerät entkoppelt', array[0,0,0,0,0]);

\echo '=== Anonymes Konto ohne Kopplung (jeder mit dem öffentlichen Schlüssel): nichts außer den öffentlichen Wappen'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated","is_anonymous":true}';
select public.t_sehen('Anonym', array[0,0,0,2,0,0]);
select public.t_alles_schreiben('Anonym', array[0,0,0,0,0,0,0,0]);
select public.t_rpc('Anonym', array[0,0,0,0,0]);

\echo '=== Fremdes Konto mit E-Mail, aber ohne Kind im Team: nichts außer den öffentlichen Wappen'
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-00000000000e","email":"fremd@example.org","role":"authenticated"}';
select public.t_sehen('Fremd', array[0,0,0,2,0,0]);
select public.t_alles_schreiben('Fremd', array[0,0,0,0,0,0,0,0]);
select public.t_rpc('Fremd', array[0,0,0,0,0]);

\echo '=== Ohne Anmeldung (Rolle anon, z. B. Turnierseite): nur die Wappen'
set role anon;
set request.jwt.claims='{}';
insert into public.v1029_pruef(fall, erwartet, ist) select 'Ohne Anmeldung: sieht ' || b, case when b = 'wappen' then 2 else 0 end,
  (select count(*) from storage.objects o where o.bucket_id = b) from unnest(array['termin_media','fundbuero','termin-anhang','wappen','videos']) b;
select public.t_schreiben('Ohne Anmeldung: lädt hoch in wappen', 0, $s$insert into storage.objects(bucket_id,name) values ('wappen','x.png')$s$);
select public.t_schreiben('Ohne Anmeldung: löscht wappen', 0, $s$delete from storage.objects where bucket_id = 'wappen'$s$);
select public.t_rpc('Ohne Anmeldung', array[0,0,0,0,0]);

reset role;
insert into public.v1029_pruef(fall, erwartet, ist)
  select 'Bucket wappen nimmt SVG an', 0, ('image/svg+xml' = any(allowed_mime_types))::int from storage.buckets where id = 'wappen';
insert into public.v1029_pruef(fall, erwartet, ist)
  select 'Bucket wappen bleibt öffentlich', 1, public::int from storage.buckets where id = 'wappen';

\echo '=== Ergebnis: 128 Fälle, 0 FEHLER (ohne die Migration 57 FEHLER)'
select nr, fall, erwartet, ist, case when erwartet = ist then 'OK' else 'FEHLER' end as befund from public.v1029_pruef order by nr;
select count(*) as faelle, count(*) filter (where erwartet is distinct from ist) as fehler from public.v1029_pruef;
