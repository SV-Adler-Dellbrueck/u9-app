# Auftrag: Name des Maskottchens aus einem Feld (nächste freie Version)

> **Hinweis 15.12.2026:** Die hier genannte Stimme „Lennart“ hat ihr Sprecher in der ElevenLabs-Bibliothek abgeschaltet. Neue feste Adler-Stimme ist „Adler – SV Adler Dellbrück“ (voice_id `flNMYHr1z2eCNAZx82CO`, eleven_v4). Bestehende Lennart-Aufnahmen bleiben gültig, neue Vertonungen nur mit der neuen Stimme. Dieses Auftragspaket bleibt als historischer Stand unverändert.

**Stand:** 06.12.2026 · **Freigabe:** Prüfung beauftragt von Charles (06.12.2026), Umsetzung erst auf sein Wort. Dieses Paket ist das Ergebnis einer reinen Prüfung; gebaut ist nichts.

## Ziel
Der Comic-Adler bekommt an der Weihnachtsfeier am 07.12.2026 seinen Namen (Abstimmung im Seminar-Portal). Die App übernimmt ihn **nach** der Feier. Charles trägt ihn **einmal** im Trainerbereich ein; Sprechblasen, Adler-Schule, Texte und die Gerätestimme lesen ihn von dort. Kein zweiter Ort, an dem der Name steht.

## Beschluss (Charles, 06.12.2026)
- Ein Feld, im Trainerbereich gesetzt, nicht an mehreren Stellen.
- Die Lennart-Aufnahmen bleiben neutral („der Adler“). Kein Name in Aufnahmen, keine Neuaufnahme.
- Kein „Bruce“ in einer Oberfläche.
- Falls eine Tabelle nötig wird: RLS ist Pflicht.

## Ergebnis der Prüfung (Stand `main` c1ba0b2)

**Ein Feld genügt.** Gebraucht wird keine neue Tabelle, sondern eine Spalte in `team_config`:

- `team_config` ist eine breite Tabelle mit genau einer Zeile (`id=1`), jede Einstellung eine Spalte, nachgetragen per `alter table … add column if not exists` (Muster: `supabase/migrations/20261124_v960_tagebuch_fuehrt.sql`).
- Lesen dürfen alle gültigen Sitzungen, auch Kinder- und Eltern-Konten: `tc_read … using (sitzung_gueltig())` (`supabase/migrations/20260920_kinder_app_anonym_riegel.sql:60`). Damit sehen Kabine, Adler-Schule und Eltern-Startseite das Feld ohne neue Policy.
- Schreiben: laut Kommentaren nur das Trainerteam (`tc_write`, erwähnt in `20260928_v663_eltern_team.sql:4` und `20260930_v698_kasse_spendenlink.sql:2`). **Die Policy `tc_write` steht in keiner Migration im Repo.** Vor der Umsetzung in der Datenbank prüfen (`select * from pg_policies where tablename='team_config'`) und, falls sie fehlt oder anders lautet, in der Migration ausdrücklich setzen. RLS bleibt Pflicht.
- Einen zentralen Lader für `team_config` gibt es nicht; jedes Modul holt seine Spalten selbst (z. B. `loadTeamConfig()` in `md-quests.js:24-37`, `arenaKabineLoad` in `md-kabine.js:1070`). Für den Namen braucht es **einen** Lader mit Zwischenspeicher, sonst entstehen mehrere Abfragen und abweichende Stände.

**Befund, der vor der Umsetzung zu entscheiden ist:** Das Maskottchen hat in der Kinder-App schon einen Namen, **„Horst“**:
- Sticker „Horst der Adler · Unser Maskottchen“ (`md-kabine.js:292`, Liste in `views.js:5675`),
- Geburtstagspost „… – dein Horst 🦅“ (`md-kabine.js:147`, `HORST_TEXTE` in `md-kabine.js:1547`, Absender „Horst dem Adler 🦅“ in `md-kabine.js:1599`),
- interner Post-Typ `typ='horst'` (`supabase/migrations/20260920_kinder_app_kind_konto.sql:135-137`).
**Beschlossen (Charles, 06.12.2026):** „Horst“ wird nach der Weihnachtsfeier durch den neuen Namen ersetzt — in Sticker und Geburtstagspost kommt der Name aus dem Feld. Der interne Schlüssel (`sp_horst`, `typ='horst'`) bleibt, er ist nirgends sichtbar.

## Wo der Name erscheinen soll (Fundstellen)
| Stelle | Datei | Heute |
|---|---|---|
| Lehrer-Texte der Adler-Schule und Akademie | `quiz.js:1599-1604` (zwischen `/*LEHRER-TEXTE-ANFANG*/` und Ende), Kommentar `quiz.js:1594` („Der Lehrer hat noch keinen Namen“) | „der Adler“ |
| Sprechblase und Vorlesen des Lehrers | `schuleLehrerHtml`, `quiz.js:1634-1649`; aria-label „Dein Lehrer, der Adler“ (1643), „Video: Der Adler begrüßt dich“ (1639); Aufrufer 1655, 1688, 1777; weitere Sätze 1617, 1702, 1778 | „der Adler“ |
| Moin-Sprechblase Eltern-Startseite | `md-eltern-portal.js:3812-3821`, `moinVorlesen` 3926-3928, aria-label „Den Adler sprechen hören“ | „der Adler“ |
| Kabine: Akademie-Karte | `md-kabine.js:1136-1140` | Bild |
| Kabine: Sticker und Geburtstagspost | siehe Befund „Horst“ | „Horst“ |

Nicht anfassen: das Wappentier „Der Adler · Unser Wappentier“ (`md-kabine.js:287`), Quizfragen zum Vereinstier (`quiz.js:976, 1077, 1190`), die Formation ADLER, „Adler-App“, „Adler-Coach“, der Vereinsname.

## Vorlesen: warum die Aufnahmen neutral bleiben müssen
Die Aufnahmen unter `audio/schule/` (182 Dateien) und `audio/quiz/` (120) sind nach einem Prüfwert des gesprochenen Texts benannt: `ttsHash(ttsSprechtext(text))` (`quiz.js:362-367`, `kfAudioUrl` 1835). Ändert sich der Sprechtext um ein Wort, findet die App die Datei nicht mehr und liest still mit der Gerätestimme (`kfVorlesen`, `quiz.js:1837-1862`). Darum:
- Der **Sprechtext** (erstes Argument von `kfVorlesen`, `stuecke`) bleibt der neutrale Text mit „der Adler“.
- Der Name kommt nur in den **Bildschirmtext** (Argument `fett` von `schuleLehrerHtml`) und in den **Text der Gerätestimme** (drittes Argument von `kfVorlesen`, `geraetText`). So hält es das Taktik-Quiz schon (`quiz.js:354-361`).
- Heute übergeben `schuleLehrerHtml` (1646) und `moinVorlesen` denselben Text an beide Argumente; das ist zu trennen.
- `tools/quiz-audio-namen.js` und die Prüfungen `tests/checks/v930-vertonung-lennart.js`, `v947` bleiben unverändert grün: Die Sprechtexte ändern sich nicht.

## Gewünschtes Verhalten
1. Neue Spalte `team_config.maskottchen_name text`, höchstens 20 Zeichen, nur Buchstaben, Leerzeichen und Bindestrich (Check-Constraint), `comment on column` mit Herkunft (Weihnachtsfeier 07.12.2026). Leer = kein Name.
2. Ein Eingabefeld „🦅 Name des Maskottchens“ im Trainerbereich, in der Team-Arena (`arenaEditOpen`/`arenaSave`, `md-kabine.js:1078-1107`), gespeichert wie die anderen Arena-Felder. Der Editor liest und schreibt alle Spalten, die er anzeigt (CLAUDE.md).
3. Ein Lader in Welle 1, z. B. `maskottchenName()` in `core.js`, holt die Spalte einmal je Sitzung und liefert sonst „der Adler“ (Rückfall offline und ohne Eintrag). Welle-2-Code ruft ihn mit `typeof … === "function"`-Prüfung.
4. Bildschirmtexte und Gerätestimme setzen den Namen ein („Hallo! Ich bin {Name}. Willkommen in der Adler-Akademie …“, Formulierung mit Charles abstimmen); Aufnahmen bleiben neutral.
5. aria-labels: „Dein Lehrer {Name}“ bzw. „{Name} sprechen hören“, sonst wie heute.
6. „Horst“ wird ersetzt (Beschluss 06.12.): Sticker-Text („{Name} der Adler · Unser Maskottchen“), `HORST_TEXTE` und der Absender der Geburtstagspost („{Name} dem Adler 🦅“) kommen aus dem Lader. Ohne Eintrag: „der Adler“ statt „Horst“. Danach steht „Horst“ in keiner Oberfläche mehr.

## Pflichten aus CLAUDE.md
- Migration `supabase/migrations/YYYYMMDD_vNNNN_maskottchen_name.sql` mit Kopfkommentar (Auftrag und Freigabe), vorher Sicherung, Probelauf, Ja von Charles.
- SQL-Rechtetest unter `tests/sql/` (Trainer darf schreiben, Eltern- und Kinderkonto nicht, alle dürfen lesen).
- Prüffall `tests/checks/vNNNN-maskottchen-name.js`.
- `sw.js` hochzählen, Stand-Zeile in `doku/Uebersicht_Funktionen-Adler-App_v1.md` nachziehen, `node --check` für alle `*.js`, `node tests/run.js` grün vor dem Bump.
- Hilfe und Tour um das Feld ergänzen; `stand.md` im Repo adler-u9-wissen nachziehen, `entscheidungen.md` nur anhängen.
- Adlerschmiede-Zeile nur nach Freigabe von Emoji und Text durch Charles.

## Abnahmekriterien
1. Der Name steht genau an einer Stelle (`team_config.maskottchen_name`) und wird nur im Trainerbereich gesetzt.
2. Adler-Schule, Akademie, Moin-Sprechblase, Kabinen-Sticker und Geburtstagspost zeigen den Namen; ohne Eintrag „der Adler“. „Horst“ steht in keiner Oberfläche mehr (interne Schlüssel ausgenommen).
3. Keine Aufnahme ändert sich; alle 302 Dateien unter `audio/` werden weiter gefunden (kein Rückfall auf die Gerätestimme bei gesetztem Namen).
4. Kein „Bruce“ in einer Oberfläche (heute nur in Doku und Prüffällen, `doku/auftrag-weihnachtsvideo/auftrag.md:32`, `tests/checks/v939…`, `v999…`, `v1002…`).
5. RLS: Lesen alle gültigen Sitzungen, Schreiben nur Trainer; im SQL-Rechtetest belegt.
6. Kein Kindername in Code, Migration, Commit oder Paket.
7. `node tests/run.js` grün, `sw.js` hochgezählt.

## Testfälle
1. Kein Name eingetragen: Adler-Schule zeigt „der Adler“, Vorlesen spielt die Lennart-Aufnahme.
2. Name „Adlerino“ eingetragen (Beispiel): Sprechblase zeigt ihn, 🔊 spielt weiter die neutrale Aufnahme, die Gerätestimme (Aufnahme fehlt, offline) liest den Namen.
3. Elternkonto versucht `PATCH team_config` mit `maskottchen_name` → abgewiesen.
4. Kinderkonto liest die Spalte → erlaubt; schreibt → abgewiesen.
5. Name mit 21 Zeichen oder Ziffern → von der Datenbank abgewiesen, der Editor meldet es verständlich.
6. Offline-Start: Rückfall „der Adler“, keine Fehlermeldung.
7. Suche nach „Bruce“ in allen ausgelieferten Dateien: kein Treffer.
8. Kabine mit gesetztem Namen: Sticker und Geburtstagspost zeigen ihn; Suche nach „Horst“ in sichtbaren Texten: kein Treffer.

## Nicht tun
- Keine Neuaufnahme, keine Änderung an `audio/` oder `doku/vertonung-lennart/sprechtexte.md`.
- Den Namen nicht in Texte schreiben, die als Aufnahme existieren (Sprechtext).
- Kein zweites Feld an anderer Stelle (z. B. lokal je Gerät).
- Nichts vor dem 07.12. bauen; der Name steht erst nach der Feier fest.
