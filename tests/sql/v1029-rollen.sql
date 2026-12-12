-- v1029 · Rollen: Push-Rolle (M10), Rufe-Moderation (M9), termine nur für Mitglieder (M8)
-- Lauf: Attrappe → v1029-rollen-vorher.sql → 20261212_v1029_rollen.sql (M10, M9) → 20261212_v1029_termine_angemeldet.sql (M8)
-- → diese Datei. Ohne die Migrationen (Gegenprobe) endet der Lauf rot; nur mit Teil 1 sind genau die fünf M8-Zeilen rot.
-- Jede Prüfung schreibt eine Zeile in _pruef; am Ende bricht der Lauf ab, wenn eine davon rot ist.
\set ON_ERROR_STOP 1
create table public._pruef(nr serial primary key, punkt text, name text, ok boolean, ist text);
create function public._soll(p_punkt text, p_name text, p_ok boolean, p_ist text default null) returns void
  language sql as $$ insert into public._pruef(punkt, name, ok, ist) values (p_punkt, p_name, coalesce(p_ok, false), p_ist) $$;
-- Zeilen, die ein Befehl trifft; -1 heißt: er scheitert (z. B. an einer Regel)
create function public._zeilen(p_sql text) returns int language plpgsql as $$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; exception when others then return -1; end $$;

-- Konten: Trainer T, Trainerin T2, Eltern A (Moderator, Kind 1), Eltern B (Kind 2), fremdes Konto X, Kindergerät K (anonym, Kind 1)
insert into public.profiles(id, role) values
  ('00000000-0000-0000-0000-00000000000a','trainer'), ('00000000-0000-0000-0000-00000000000f','trainer'),
  ('00000000-0000-0000-0000-00000000000b','parent'),  ('00000000-0000-0000-0000-00000000000c','parent'),
  ('00000000-0000-0000-0000-00000000000d','parent'),  ('00000000-0000-0000-0000-00000000000e','parent');
insert into public.kader(id, name, nr, aktiv) values (1,'Kind A',1,true), (2,'Kind B',2,true);
insert into public.eltern_kinder values ('eltern-a@example.org',1), ('eltern-b@example.org',2);
insert into public.kind_konto values ('00000000-0000-0000-0000-00000000000e', 1, true);
insert into public.rufe_moderator(email) values ('eltern-a@example.org');
insert into public.rufe_raum(name) values ('Allgemein'), ('Fahrgemeinschaft');
insert into public.rufe_raum(name, familie_kind) values ('Familie A', 1);
insert into public.rufe_nachricht(raum_id, text, archiviert_am) values (1,'Ruf 1',null), (1,'Ruf 2 (Archiv)',now());
insert into public.termine(id, typ, datum, titel, trainer_status, notiz, belastung) values
  (11,'training','2026-12-15','Training','{"Trainer A":"zu"}','Notiz nur für Trainer','hoch'),
  (12,'spiel','2026-12-19','Spiel',null,null,null),
  (13,'trainermeeting','2026-12-16','Meeting',null,'Tagesordnung',null);

-- ═══ M10 · Push-Rolle ═══
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select public._zeilen($$insert into public.push_subscriptions(user_id,endpoint,p256dh,auth,rolle) values ('00000000-0000-0000-0000-00000000000b','https://push.example/a','p','a','trainer')$$) as a_ins \gset
select public._soll('M10','Eltern A dürfen ein Abo anlegen', :a_ins = 1, :'a_ins');
-- wie PostgREST bei Prefer: resolution=merge-duplicates
select public._zeilen($$insert into public.push_subscriptions(user_id,endpoint,p256dh,auth,rolle) values ('00000000-0000-0000-0000-00000000000b','https://push.example/a','p2','a2','trainer')
  on conflict (endpoint,user_id) do update set p256dh=excluded.p256dh, auth=excluded.auth, rolle=excluded.rolle$$) as a_upsert \gset
select public._zeilen($$update public.push_subscriptions set rolle='trainer' where endpoint='https://push.example/a'$$) as a_upd \gset
reset role;
select public._soll('M10','Elternkonto bleibt „parent“, auch wenn der Browser „trainer“ schickt (Anlegen, Upsert, Ändern)',
  (select rolle from public.push_subscriptions where endpoint='https://push.example/a') = 'parent',
  (select rolle from public.push_subscriptions where endpoint='https://push.example/a'));

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select public._zeilen($$insert into public.push_subscriptions(user_id,endpoint,p256dh,auth,rolle) values ('00000000-0000-0000-0000-00000000000a','https://push.example/t','p','a','parent')$$) as t_ins \gset
reset role;
select public._soll('M10','Trainerkonto wird „trainer“, auch aus der Eltern-App (rolle=parent)',
  (select rolle from public.push_subscriptions where endpoint='https://push.example/t') = 'trainer',
  (select rolle from public.push_subscriptions where endpoint='https://push.example/t'));

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000e","is_anonymous":true}';
select public._zeilen($$insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000e','https://push.example/k','p','a')$$) as k_ins \gset
select public._soll('M10','Kindergerät (anonyme Sitzung) legt kein Abo an', :k_ins = -1, :'k_ins');
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000d","email":"fremd@example.org"}';
select public._zeilen($$insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000d','https://push.example/x','p','a')$$) as x_ins \gset
select public._soll('M10','Konto ohne Kind und ohne Trainerrolle legt kein Abo an', :x_ins = -1, :'x_ins');
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","email":"eltern-b@example.org"}';
select public._zeilen($$insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000c','https://push.example/b','p','a')$$) as b_ins \gset
select public._soll('M10','Eltern B dürfen ein Abo anlegen', :b_ins = 1, :'b_ins');
-- ältere App-Stände schicken user_id nicht mit (live 16 Aufrufe): der Vorgabewert auth.uid() greift vor dem Trigger
select public._zeilen($$insert into public.push_subscriptions(endpoint,p256dh,auth,rolle) values ('https://push.example/c','p','a','trainer')$$) as b_ohne_uid \gset
select public._soll('M10','Eltern B ohne user_id im Körper (alter Stand): Abo als „parent“',
  :b_ohne_uid = 1 and (select rolle from public.push_subscriptions where endpoint='https://push.example/c') = 'parent',
  :'b_ohne_uid' || ' / ' || coalesce((select rolle from public.push_subscriptions where endpoint='https://push.example/c'),'–'));
select public._soll('M10','Eltern B sehen nur die eigenen Abos', (select count(*) from public.push_subscriptions) = 2,
  (select count(*) from public.push_subscriptions)::text);
reset role;
set role anon;
set request.jwt.claims = '{}';
select public._zeilen($$insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000b','https://push.example/anon','p','a')$$) as anon_ins \gset
select public._soll('M10','anon legt kein Abo an', :anon_ins = -1, :'anon_ins');
reset role;
update public.profiles set role = 'trainer' where id = '00000000-0000-0000-0000-00000000000c';
select public._soll('M10','Wird Eltern B Trainer, zieht das Abo mit („trainer“)',
  (select rolle from public.push_subscriptions where endpoint='https://push.example/b') = 'trainer',
  (select rolle from public.push_subscriptions where endpoint='https://push.example/b'));
update public.profiles set role = 'parent' where id = '00000000-0000-0000-0000-00000000000c';
select public._soll('M10','Nur „parent“ und „trainer“ sind zugelassen',
  exists(select 1 from pg_constraint where conname = 'push_subscriptions_rolle_check'));
select public._soll('M10','Abo-Rolle stimmt in jeder Zeile mit dem Profil überein',
  not exists(select 1 from public.push_subscriptions s join public.profiles p on p.id = s.user_id where s.rolle <> p.role));

-- ═══ M9 · Räume und Stummschalten ═══
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select public._zeilen($$insert into public.rufe_raum(name) values ('Neu von A')$$) as mod_neu \gset
select public._soll('M9','Moderator legt einen Raum an', :mod_neu = 1, :'mod_neu');
select public._zeilen($$insert into public.rufe_raum(name) values ('Neu mit Rückgabe') returning id$$) as mod_neu_ret \gset
select public._soll('M9','Moderator legt einen Raum an, auch mit Rückgabe (return=representation)', :mod_neu_ret = 1, :'mod_neu_ret');
select public._zeilen($$delete from public.rufe_raum where id = 1$$) as mod_del \gset
select public._soll('M9','Moderator löscht den Hauptraum nicht', :mod_del = 0, :'mod_del');
select public._zeilen($$update public.rufe_raum set archiviert = true where id = 2$$) as mod_upd \gset
select public._soll('M9','Moderator archiviert keinen Raum', :mod_upd = 0, :'mod_upd');
select public._zeilen($$insert into public.rufe_stumm(user_id, bis) values ('00000000-0000-0000-0000-00000000000a', now() + interval '24 hours')$$) as mod_stumm_t \gset
select public._soll('M9','Moderator schaltet keinen Trainer stumm', :mod_stumm_t = -1, :'mod_stumm_t');
select public._zeilen($$insert into public.rufe_stumm(user_id, bis) values ('00000000-0000-0000-0000-00000000000c', now() + interval '30 days')$$) as mod_stumm_30 \gset
reset role;
select public._soll('M9','Moderator: Stummschaltung höchstens 7 Tage',
  (select bis from public.rufe_stumm where user_id = '00000000-0000-0000-0000-00000000000c') <= now() + interval '7 days 1 minute',
  (select (bis - now())::text from public.rufe_stumm where user_id = '00000000-0000-0000-0000-00000000000c'));
set role authenticated;
select public._zeilen($$insert into public.rufe_stumm(user_id, bis) values ('00000000-0000-0000-0000-00000000000c', now() + interval '24 hours')
  on conflict (user_id) do update set bis = excluded.bis$$) as mod_stumm_24 \gset
select public._soll('M9','Moderator schaltet Eltern B 24 Stunden stumm (Upsert wie in der App)', :mod_stumm_24 = 1, :'mod_stumm_24');
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","email":"eltern-b@example.org"}';
select public._soll('M9','Eltern B sehen die eigene Stummschaltung', (select count(*) from public.rufe_stumm) = 1);
select public._zeilen($$delete from public.rufe_raum where id = 2$$) as b_del \gset
select public._soll('M9','Eltern ohne Moderation löschen keinen Raum', :b_del = 0, :'b_del');
select public._zeilen($$insert into public.rufe_stumm(user_id, bis) values ('00000000-0000-0000-0000-00000000000b', now() + interval '1 hour')$$) as b_stumm \gset
select public._soll('M9','Eltern ohne Moderation schalten niemanden stumm', :b_stumm = -1, :'b_stumm');
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select public._zeilen($$update public.rufe_raum set name = 'Fahrten' where id = 2$$) as t_upd \gset
select public._soll('M9','Trainer benennt einen Raum um', :t_upd = 1, :'t_upd');
select public._zeilen($$insert into public.rufe_raum(name) values ('Trainerraum') returning id$$) as t_neu_ret \gset
select public._soll('M9','Trainer legt einen Raum an, auch mit Rückgabe', :t_neu_ret = 1, :'t_neu_ret');
select public._zeilen($$delete from public.rufe_raum where name = 'Neu von A'$$) as t_del \gset
select public._soll('M9','Trainer löscht einen Raum', :t_del = 1, :'t_del');
select public._zeilen($$delete from public.rufe_raum where id = 3$$) as t_del_fam \gset
select public._soll('M9','Familienraum lässt sich auch vom Trainer nicht per REST löschen', :t_del_fam = 0, :'t_del_fam');
select public._zeilen($$insert into public.rufe_stumm(user_id, bis) values ('00000000-0000-0000-0000-00000000000f', now() + interval '1 hour')$$) as t_stumm_t2 \gset
select public._soll('M9','Trainer schaltet keine Trainerin stumm', :t_stumm_t2 = -1, :'t_stumm_t2');
select public._zeilen($$insert into public.rufe_stumm(user_id, bis) values ('00000000-0000-0000-0000-00000000000d', now() + interval '30 days')$$) as t_stumm_30 \gset
reset role;
select public._soll('M9','Trainer darf länger als 7 Tage stummschalten',
  (select bis from public.rufe_stumm where user_id = '00000000-0000-0000-0000-00000000000d') > now() + interval '29 days', :'t_stumm_30');
select public._soll('M9','Hauptraum und sein Archiv stehen noch',
  (select count(*) from public.rufe_nachricht where raum_id = 1) = 2 and exists(select 1 from public.rufe_raum where id = 1 and not archiviert));
set role anon;
set request.jwt.claims = '{}';
select public._zeilen($$delete from public.rufe_raum$$) as anon_del \gset
select public._soll('M9','anon löscht keinen Raum', :anon_del <= 0, :'anon_del');
reset role;

-- ═══ M8 · termine nur für Mitglieder (anon, anonymes Konto ohne Kopplung, Konto ohne Kind: nichts) ═══
set role anon;
set request.jwt.claims = '{}';
select public._soll('M8','anon liest keine Termine (0 Zeilen)', (select count(*) from public.termine) = 0, (select count(*) from public.termine)::text);
select public._zeilen($$select * from public.termine$$) as anon_stern \gset
select public._soll('M8','select=* ohne Anmeldung scheitert nicht, liefert nur nichts', :anon_stern = 0, :'anon_stern');
select public._zeilen($$insert into public.termine(id, typ, datum) values (99,'spiel','2027-01-01')$$) as anon_ins_t \gset
select public._soll('M8','anon legt keinen Termin an', :anon_ins_t = -1, :'anon_ins_t');
reset role;
select public._soll('M8','anon hat keine Schreibrechte mehr auf termine',
  not has_table_privilege('anon','public.termine','INSERT') and not has_table_privilege('anon','public.termine','UPDATE')
  and not has_table_privilege('anon','public.termine','DELETE') and not has_table_privilege('anon','public.termine','TRUNCATE'));
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","email":"eltern-a@example.org"}';
select public._soll('M8','Eltern lesen Training und Spiel, kein Meeting', (select count(*) from public.termine) = 2, (select count(*) from public.termine)::text);
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000e","is_anonymous":true}';
select public._soll('M8','Kindergerät liest Training und Spiel', (select count(*) from public.termine) = 2, (select count(*) from public.termine)::text);
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","email":"trainer@example.org"}';
select public._soll('M8','Trainer liest alle drei', (select count(*) from public.termine) = 3, (select count(*) from public.termine)::text);
-- „authenticated“ allein genügt nicht: ein anonymes Konto holt sich jeder mit dem öffentlichen Schlüssel (/auth/v1/signup)
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ee","is_anonymous":true}';
select public._soll('M8','anonymes Konto ohne Kopplung liest 0', (select count(*) from public.termine) = 0, (select count(*) from public.termine)::text);
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000d","email":"fremd@example.org"}';
select public._soll('M8','Konto ohne Kind liest 0', (select count(*) from public.termine) = 0, (select count(*) from public.termine)::text);
reset role;

\echo '=== v1029 · Ergebnis'
select nr, punkt, case when ok then 'ok' else 'FEHLER' end as stand, name, ist from public._pruef order by nr;
do $$ declare n int := (select count(*) from public._pruef where not ok); m int := (select count(*) from public._pruef);
begin if n > 0 then raise exception 'v1029: % von % Prüfungen rot', n, m; end if; raise notice 'v1029: alle % Prüfungen grün', m; end $$;
