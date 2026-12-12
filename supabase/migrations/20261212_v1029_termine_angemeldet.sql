-- v1029 · Rollen, Teil 2 (Tiefenprüfung v1028, Paket „Rollen“: M8) – termine nur noch für Angemeldete.
--
-- ACHTUNG: ERST EINSPIELEN, WENN v1029 GEMERGT UND AUSGELIEFERT IST (GitHub Pages, sw.js v1029) – NICHT VORHER.
-- Ab hier liefert termine ohne Anmeldung keine Zeile mehr. Der Client v1029 ist darauf vorbereitet:
--   · terminIdForDatum, trainingstageLaden und _tbTrainings holen vor dem Merken einen frischen Token (sbTokenFrisch,
--     core.js) – sonst merkten sie sich bei abgelaufenem Token „kein Termin“ bzw. eine leere Liste für die ganze Sitzung,
--     und Anwesenheit, match_actions und match_substitutions verlören ihre termin_id;
--   · der Vorbericht im Termin (tdVorberichtLoad, md-eltern-portal.js) liest mit der Anmeldung statt mit dem
--     anonymen Schlüssel – sonst verschwände die Karte „Vorbericht: n. Duell“ für alle.
-- Geräte mit altem Stand laden beim nächsten Verstecken der App neu; deshalb mit etwas Abstand zur Auslieferung.
--
-- Keine öffentliche Seite liest termine (Turnier: heimturnier, Ticker/Spieltag: matchday, Kind-Link: kind_termine als
-- SECURITY DEFINER, Kalender: season-ics mit service_role) – festgehalten in tests/checks/v1029-oeffentlich-ohne-termine.js.
-- SELECT bleibt für anon erteilt: ohne passende Regel liefert PostgREST [] statt 401 – ein Aufruf mit abgelaufenem
-- Token (sbAuthHeaders fällt dann auf den anon-Schlüssel zurück) löst so kein sbCheck401/„Sitzung erneuert“ aus.
-- Schreibrechte für anon fallen weg. „authenticated“ allein ist keine Hürde: ein anonymes Konto holt sich jeder mit dem
-- öffentlichen Schlüssel über /auth/v1/signup. Deshalb zusätzlich sitzung_gueltig() wie beim Speicher: Es lesen Trainer,
-- Eltern mit Kind in eltern_kinder und das aktiv gekoppelte Kindergerät; ein Konto ohne Kind oder Kopplung liest nichts.
-- Offen bis v1030: Angemeldete Eltern lesen weiter trainer_status, notiz, belastung (Spaltenfrage).
-- Idempotent: mehrfach einspielbar, alles in einer Transaktion.
--
-- Vorab (nur lesen, als Rückweg sichern): select * from pg_policies where tablename = 'termine';
-- Danach (nur lesen): termine_read mit roles {authenticated} und sitzung_gueltig(); has_table_privilege('anon','public.termine','INSERT') = false;
--   anon-Aufrufe auf termine in pg_stat_statements (Grundwert 12.12.: 3.034) nach einer Woche vergleichen.

begin;

drop policy if exists "termine_read" on public.termine;
create policy "termine_read" on public.termine for select to authenticated
  using ((select public.sitzung_gueltig()) and ((typ <> 'trainermeeting') or public.is_trainer()));
revoke insert, update, delete, truncate, references, trigger on public.termine from anon;

commit;
