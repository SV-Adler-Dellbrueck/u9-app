# SV Adler Dellbrück U9 — Team-App

Progressive Web App für eine Fußball-Jugendmannschaft. **Vanilla JavaScript, kein Build-Schritt, kein Modulsystem** — alle Dateien werden als klassische `<script src>` geladen und teilen sich den globalen Scope. Backend: Supabase (Postgres 17, Region eu-central-1). Gehostet über GitHub Pages.

> Dieses Repo ist **öffentlich**. Niemals Zugangsdaten, private E-Mail-Adressen, Kindernamen oder Schlüssel hier ablegen — auch nicht in Kommentaren oder Beispieldaten.

Ergänzend gibt es ein **privates Repo mit dem Projektgedächtnis** (`adler-u9-wissen`): Vorgeschichte einzelner Entscheidungen, verworfene Ansätze, Kontaktwege. Es enthält personenbezogene Daten und bleibt deshalb getrennt. In einer Cloud-Sitzung lässt es sich dazuholen:

```bash
git clone https://github.com/SV-Adler-Dellbrueck/adler-u9-wissen.git .wissen
```

`.wissen/` steht in der `.gitignore` — Inhalte von dort niemals in dieses Repo übernehmen. Widersprechen sich beide, gilt diese Datei hier.

## Drei Zugänge, ein Codebestand

| Wer | Einstieg | Anmeldung |
|---|---|---|
| **Trainer** | `trainer/` | PIN-Gate, danach Supabase-Passwort-Login |
| **Eltern** | `eltern/` | E-Mail und Passwort; Zugang per Einladungskarte (QR je Kind, Edge Function `eltern-einladung`, kein Mailversand). Einmal-Code per E-Mail bleibt für „Passwort vergessen“ |
| **Kinder** | „Kabine" im Eltern-Bereich | Eigener Ausgangs-Code, 60-Minuten-Limit |

`index.html` im Wurzelverzeichnis ist nur eine Weiche: alles in `elternRouten` geht nach `eltern/`, der Rest nach `trainer/`. **Neue Sonderrouten dort eintragen**, sonst landen sie im Trainer-Ordner und finden ihre Render-Funktion nicht.

## Leitgedanken des Produkts

Fairness vor Ergebnis, kindgerecht, Datenschutz von Anfang an. Kinder sehen nie Bewertungszahlen. In öffentlichen Ansichten (Liveticker, Turnierseiten) und im Adler Nest (seit v733 nur hinter dem Login, `heft_ausgabe`) stehen Kinder nur mit Vornamen; ein Nachname wird auf den Anfangsbuchstaben gekürzt (Beschluss 01.10.2026 – der Kader führt ohnehin nur Vornamen). Bewertungen, Fotos ohne Einwilligung und Kontaktdaten erscheinen dort nie.

**Trainertagebuch (seit v638):** In der App stehen die Vornamen der Kinder – das Tagebuch sehen nur Trainer. Alles, was es verlässt (Kopieren, Teilen, Monatsexport, Lehrgang, Verband), läuft durch `tbPseudonym` und trägt oben `TB_HINWEIS`: jeder Name wird zum Buchstaben („Kind C“; seit v679 fest in `kader.alias`, einmal vergeben und nie wieder vergeben – `kader_alias_vergeben`). **Dieselbe Regel gilt, wenn das claude.ai-Projekt Tagebuchdaten aus der App zieht**, um etwa den DFB-Basis-Coach-Nachweis zu schreiben: dort nur Buchstaben und derselbe Hinweis, nie Vornamen. An KI-Dienste gehen Namen weiterhin gar nicht (Client maskiert als „Kind n“). Seit v808 gilt das auch für Schreibvarianten der Spracherkennung: eine Regel für App (`namenNachbessern` in `core.js`) und Export (`export.ohne_namen`) – gepflegte Varianten nur in ihrer Schreibweise, automatisch nur bei gleichem Kölner Code und höchstens einem Buchstaben Abstand; die lockerere Regel (bis drei Buchstaben) hätte am Bestand 81 Alltagswörter ersetzt und fragt deshalb nur nach. Seit v812 gilt das auch für Erwachsene: hinterlegte Elternnamen werden zu „ein Elternteil“ (`export.ohne_erwachsene`, App ebenfalls in `namenNachbessern`), vor der KI zu „Elternteil n“.

Bewusste Entscheidungen des Auftraggebers — **nicht erneut vorschlagen**:

- Kein Geld in der App (keine Zahlungen, keine Kontodaten)
- Keine LLM-generierten SQL-Abfragen, kein AR, kein Scraping fremder Seiten per Iframe
  – **gemeint ist die Laufzeit:** die App führt keine von einem Sprachmodell erzeugten
  Datenbankbefehle aus. Fertige Inhalte in einem geprüften Schema sind davon nicht
  berührt: `uebungen/bibliothek.json` wird wie eine Eingabe des Trainers geprüft und über
  dieselben Wege geschrieben.
- Kein Trainings-Opt-out für Eltern („gilt als zugesagt")
- Keine A/B-Niveau-Labels bei Kindern — fachlich widerlegt, Tagesgruppen sind der richtige Ort
- Mehrsprachigkeit ist zurückgestellt

## Ladearchitektur: zwei Wellen

Beide Einstiege laden in zwei Wellen, damit der erste Bildschirm schnell steht:

- **Welle 1** — `data.js`, `core.js`, `engine.js`, `views.js`, `boot.js`
- **Welle 2** — `quiz.js` und alle `md-*.js` (Feature-Module)

`eltern/index.html` teilt nur im Dashboard-Fall; Sonderrouten (`?quiz`, `?ticker`, `?heft`, `?handover`, `?kind`, `?delegate`, `?match`) laden alles in einer Welle. Ausnahme seit v899: `?turnier=…` lädt schlank nur `core.js`, `engine.js` und `md-turnierplan.js` (`turnierStart()` im Loader, kein `shell.html`, kein Service Worker) – Code für die öffentliche Turnierseite darf deshalb keine anderen Module voraussetzen.

**Die wichtigste Regel:** Welle-1-Code darf eine Welle-2-Funktion niemals ungeprüft aufrufen.

```js
if (typeof gegnerContactInto === "function") gegnerContactInto(...)
```

Ohne diesen Schutz reißt ein fehlendes Modul den umgebenden `try`-Block mit — das Symptom taucht dann an völlig anderer Stelle auf. Für Render-Funktionen von Sonderrouten gibt es `routeRender(name, arg)` in `boot.js`, das kurz auf die Funktion wartet, statt weiß zu bleiben.

Ein globaler Name darf **nicht** in Welle 1 *und* Welle 2 definiert werden.

## Fallen, die schon Schaden angerichtet haben

**Ein SyntaxError löst `script.onerror` nicht aus.** Der Loader meldet „fertig", während die Datei nie ausgeführt wurde. So blieb ein Modul zehn Versionen lang tot, ohne dass etwas Rotes erschien. Deshalb:

- Nach **jedem** Patch alle Dateien parsen, nicht nur die geänderte:
  ```bash
  for f in *.js; do node --check "$f" || echo "FEHLER: $f"; done
  ```
- Die `MODUL_WACHE` in beiden `index.html` prüft nach dem Laden je Modul einen Namen, der **ganz unten** in der Datei steht (stirbt sie mittendrin, fehlt genau der). **Neue Module dort eintragen**, sonst sind sie ungeprüft.

**Gerade Anführungszeichen in doppelt gequoteten JS-Strings** brechen die Datei. In deutschen Texten immer typografische Zeichen verwenden: `„…"` statt `"…"`.

**Der Service Worker cached mit `ignoreSearch`.** Ein `?cb=…` an der URL hilft beim Testen *nicht*. Vor jeder Prüfung im Browser:

```js
navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
caches.keys().then(ks => ks.forEach(k => caches.delete(k)));
```

**Die Icon-Schrift ist ein Zuschnitt (seit v818).** In `vendor/` liegen nur die Tabler-Icons, die im Code vorkommen; die Vollfassung steht unter `tools/quelle/`. Ein neues Icon im Code ohne neuen Zuschnitt ist ein leeres Kästchen – ohne Fehlermeldung. Deshalb nach jedem neuen `ti-…`:

```bash
node tools/icons-zuschneiden.js --schreiben   # braucht Python mit fonttools und brotli
```

Wird ein Icon-Name zusammengesetzt (`"ti-" + …`), müssen alle möglichen Namen als Zeichenketten in derselben Zeile stehen, sonst findet das Werkzeug sie nicht.

**Feste Dateien haben einen eigenen Cache (seit v818).** Alles unter `vendor/` und die PNG-Bilder liegen in `FEST_CACHE` (`sw.js`) und werden bei einem Versionssprung nicht neu geladen. Der Name trägt die Prüfsumme dieser Dateien. Wer eine davon ändert (Logo, Schrift, Bibliothek), ruft `node tools/fest-cache.js --schreiben` auf – sonst behalten alle Geräte die alte Datei. Der Icon-Zuschnitt erledigt das selbst. Dateien, die sich oft ändern, gehören nicht nach `vendor/`.

**`const` auf oberster Ebene hat eine temporale Todeszone.** Bricht eine Datei vorher ab, sind die Konstanten unbenutzbar — auch für Code, der später läuft.

## Pflichten bei jeder Änderung

1. **`sw.js` hochzählen** — `const CACHE="u9i-adler-vNNN"`. Ohne Bump sehen Nutzer die alte Version.
2. **Neue Dateien** in `PRECACHE` (`sw.js`) *und* in beide Loader eintragen. Ausnahme:
   Dateien, die immer frisch sein müssen, gehören **nicht** in den Precache, sondern in die
   Ausnahmeliste ganz oben im `fetch`-Handler — so wie `uebungen/bibliothek.json`, die
   Quelle für den Übungs-Abgleich beim Öffnen. Aus dem Cache gelesen stünde sie für immer
   auf dem Stand der Installation, und `ignoreSearch` macht jedes `?cb=…` wirkungslos.
3. **Neue Tabellen** in die Backup-Funktion aufnehmen, sonst fehlen sie in der Sicherung.
4. **Offline-Fallbacks synchron halten.** Inhaltslisten (Vereinbarung, Fairplay-Regeln) leben in der Datenbank *und* als JS-Array. Supabase-URLs sind vom SW-Cache ausgenommen — offline greift immer der Fallback. Eine Änderung ohne die andere führt dazu, dass Eltern ohne Netz eine veraltete Liste sehen.
5. **Hilfe und Rundgang mitziehen**, wenn Funktionen umziehen oder neu dazukommen.
6. **Funktionsübersicht mitziehen.** `doku/Uebersicht_Funktionen-Adler-App_v1.md` trägt oben
   `**Stand:** App-Version vNNN`. Die Zahl muss zu `sw.js` passen — der Prüflauf vergleicht sie
   und wird sonst rot. Bei einer reinen Fehlerbehebung genügt ein Halbsatz; bei einer neuen
   Funktion gehört eine Zeile in die passende Tabelle. Sie stand einmal acht Versionen zurück,
   ohne dass es jemand merkte, und ein Dokument, dem man nicht glauben kann, ist schlechter als
   keines. Das Dokument im Google Drive ist seit dem 20.11.2026 **kein Auszug mehr**, sondern ein
   Hinweis auf diese Datei und auf die nächtliche Kopie `export/app-stand.md` im privaten Repo
   (der frühere Auszug war unbemerkt auf v655 stehen geblieben). Es wird nicht nachgezogen.
7. **Zweitschrift im privaten Repo nachziehen.** Nach jedem PR `Projektgedaechtnis/stand.md`
   in `adler-u9-wissen` aktualisieren; `entscheidungen.md` wird **nur angehängt**, nie
   umgeschrieben. Ohne das weiß die Projektseite auf claude.ai nicht, was hier entschieden
   wurde — und beide Seiten treffen dauerhafte Entscheidungen.
8. **`node tests/run.js` vor dem Bump.** Ein Lauf parst alle Dateien, prüft die Ladearchitektur (MODUL_WACHE, Loader, PRECACHE, Wellen) und spielt die bekannten Fallen am echten DOM durch. Erst wenn er grün ist, wird `sw.js` hochgezählt. Ein neuer Fehler bekommt eine neue Datei in `tests/checks/` — mit der Versionsnummer, aus der er stammt.
9. **Eltern-Neuerung → eine Zeile in `adlerschmiede`** (seit v717). Jede Version, die Eltern etwas
   Neues zeigt, trägt eine Zeile ein: Datum, Version, Emoji, Text in der Form „Kurztitel: Erklärung“
   in Elternsprache. Keine Fehlerbehebungen, keine Trainer-Funktionen. Daraus entsteht sonntags um
   18 Uhr der Push „Aus der Adlerschmiede“ (Edge Function `adlerschmiede-push`, nur wenn es in der
   Woche etwas gibt) – der Push zeigt nur den Kurztitel.
   **Seit 04.10.2026 erst nach Freigabe:** Emoji und Text vorher Charles im Chat zeigen und fragen, ob die
   Neuerung den Eltern angezeigt werden soll; eingetragen wird erst nach seinem Wort.

## Datenbank

Supabase mit durchgängiger Row-Level-Security. Muster für trainer-pflegbare Inhalte: Tabelle + JS-Fallback + Overlay-Ansicht + Editor, der die komplette Liste ersetzt (löschen und neu einfügen).

**Vorsicht bei diesem Muster:** Der Editor muss *alle* Spalten lesen und zurückschreiben. Fehlt eine im `INSERT`, ist sie nach dem Speichern für alle Zeilen leer — ohne Fehlermeldung.

### Lesender Datenweg für den Claude-Projekt-Chat (seit v804)

Der Projekt-Chat auf claude.ai liest Tagebuch, Einheiten, Bewertungen, Übungen und (seit v925) die Steckbriefe der Kinder **nur lesend** und mit Aliassen statt Klarnamen – über einen
nächtlichen Export in das **private** Repo `adler-u9-wissen` (Ordner `export/`, dazu `export/stand.json` mit Zeitstempel, Zeilenzahlen und App-Version). Derselbe Lauf legt `export/app-stand.md` (Kopie von `doku/Uebersicht_Funktionen-Adler-App_v1.md`) und `export/aenderungen.md` (Titel der gemergten PRs) ab – deshalb bleibt Pflicht 6 die einzige Stelle, an der der App-Stand gepflegt wird, und PR-Titel tragen keine Namen. Zugang:
Postgres-Rolle `adler_export_lese` (nur SELECT auf die Views im Schema `export`, kein RLS-Bypass, kein Schreibrecht), Verbindungsadresse nur als
GitHub Secret `EXPORT_DB_URL` im privaten Repo. Skript `tools/export-tagebuch.mjs` hier im Repo (ohne Daten), Action im privaten Repo. Der Supabase-Konnektor
im Projekt ist dafür **nicht** geeignet (sein Lesemodus umgeht RLS). Die Whitelist steht in der Migration und im Skript; neue Spalten gehen nicht
ungeprüft hinaus. Rückweg: Entwürfe des Projekts kommen als Datei nach `eingang/tagebuch/` im privaten Repo, `tools/tagebuch-eingang.mjs` prüft sie,
eingelesen wird nur auf ausdrücklichen Auftrag von Charles, als Entwurf. Einzelheiten: `doku/auftrag-projekt-datenweg/README.md`.

### Schreiben von außerhalb der App

Direkter Schreibzugriff auf Supabase ist erlaubt — seit dem 13.09.2026, vorher war er
ausgeschlossen.

Schlüssel und Geheimnisse (VAPID-Schlüssel, Cron-Token) liegen seit v643 im Supabase Vault – nie im Repo, nie als Konstante im Code einer Funktion. Edge Functions lesen sie über die RPC `adler_geheimnis` (nur service_role), die Cron-Jobs direkt aus `vault.decrypted_secrets`. Wer einen Schlüssel erneuert, erzeugt ihn dort, wo er gebraucht wird, und liest ihn nie aus. Die Push-Cron-Funktion nie manuell mit echtem Token aufrufen — das verdoppelt Benachrichtigungen an Eltern. Dasselbe gilt für `rufe-push` und `adlerschmiede-push`; letztere kennt `{"probe":true}`, das nur zurückgibt, was gesendet würde.

## Oberfläche

- Aktions-Buttons mindestens 44 px hoch (globale CSS-Regel; runde Icon-Buttons und transparente Inline-Links ausgenommen)
- Sichtbarkeit für Kinder und Eltern nie über `nth-child` auf geteilte Container steuern — es gibt eine Positivliste, die bei neuen Elementen automatisch dicht bleibt
- Dialoge tragen `role="dialog" aria-modal="true"`; ein zentraler Fokus-Trap in `core.js` hält den Fokus darin und setzt ihn beim Öffnen hinein
- Systemdialoge (`prompt`, `confirm`) im Eltern- und Kinderbereich vermeiden — eigene Overlays nutzen
- Farbe darf nie der einzige Bedeutungsträger sein
- Kontrast: Text mindestens 4.5:1, Bedienelemente 3:1 — auch im Aus-Zustand und im dunklen Modus

## Übungsformen: ein Schema (Beschluss 22.11.2026)

Jede Übungsform wird **(a) visualisiert** (Skizze im Feld `skizze`), **(b) immer im gleichen Schema** aufgebaut (`name`, `kat`, `kurz`, `spieler`, `feld`, `dauer`, `diff`, `ablauf`, `coaching`, `varianten`, `ablauf_lang`, `skizze`) und bekommt **(c) eine lange Beschreibung** zum Nachlesen für Trainer, die die Form nicht kennen.

- **Kurzfassung** (`ablauf`, dazu `kurz` mit höchstens 80 Zeichen) ist überall sichtbar.
- **Lange Beschreibung** steht in `ablauf_lang` – in der App aufklappbar als „📖 Ganze Beschreibung“, im lesenden Export als `export.trainingsformen.ablauf_lang`. Sie trägt immer diese Überschriften in dieser Reihenfolge (je eine Zeile in Großbuchstaben, darunter der Text): **Ziel · Kurzbeschreibung · Aufbau · Ablauf · Regeln · Coaching-Aspekte** (höchstens drei Kernpunkte, dazu Korrekturen) **· Eskalationsstufen** (leichter, schwerer) **· Zusatzregeln · Vorteile · Nachteile · Typische Fehlerbilder · Worauf achten** (Erfahrungswerte).
- In der Oberfläche heißt es „Zusatzregel“, nicht „Provokationsregel“.
- **Erfahrungswerte:** Sterne und Einsätze kommen automatisch aus den Einheiten-Bewertungen und werden nicht in den Text geschrieben. Besondere Hinweise aus dem Einsatz formuliert Charles im Projekt-Chat; sie kommen als Nachtrag in `uebungen/bibliothek.json` unter „Worauf achten“ (der Abgleich beim Öffnen zieht unbearbeitete Import-Übungen nach, v585).
- Neue Übungen vor dem Schreiben mit `_euPruefung` und `_eiSkizzeFehler` (`md-einheit-import.js`) prüfen und den Namen gegen Bibliothek, `data.js` und die Datenbank abgleichen – vorhandene nie überschreiben.

## Aufbau der Dateien

```
index.html          Weiche zwischen trainer/ und eltern/
trainer/, eltern/   Je ein Loader mit Wellen-Logik und MODUL_WACHE
shell.html          Statisches Grundgerüst der Trainer-Oberfläche
core.js             Anmeldung, Supabase-Hilfen, Meldungen, Fokus-Trap
data.js             Übungsdatenbank und Formationen
engine.js           Bewertungslogik, Entwicklungstempo
views.js            Ansichten, Navigation, Hilfe
boot.js             Start, Routing der Sonderrouten
md-*.js             Feature-Module (Welle 2)
sw.js               Service Worker samt Precache-Liste
supabase/functions/ Edge Functions (weitere sind nur deployed)
Maskottchen/        Der Comic-Adler (Master, Varianten, Regeln) – vor jeder Verwendung README.md lesen
```

## Testen ohne Anmeldedaten

PIN und Passwörter niemals selbst ausfüllen. Prüfbar ist trotzdem viel: Dateien parsen, im Browser die Konsole lesen, per JavaScript prüfen ob erwartete Funktionen existieren, anonym lesbare Ansichten aufrufen (`?turnier=…`, `?heft`, `?quiz`).

Das Prüfwerkzeug in `tests/` macht genau das reproduzierbar: es lädt die echten `trainer/index.html` und `eltern/index.html` in einem Playwright-Chromium, ersetzt Supabase durch eine Attrappe je Prüfung und misst am gerenderten DOM. Kindernamen kennt es nicht — nur „Kind A" bis „Kind O". `npm install` einmalig, dann `node tests/run.js` (Filter als Argument: `node tests/run.js turnier`). Gegenprobe gegen eine alte Fassung: `REPO=/pfad/zur/alten/fassung node tests/run.js`. Näheres in `tests/README.md`.

## Projektgedächtnis und Notion
Vorhaben im Notion-Projektregister: Adler-App
Projektgedächtnis: github.com/SV-Adler-Dellbrueck/adler-u9-wissen/Projektgedaechtnis/
(stand.md und entscheidungen.md)

Zu Beginn jeder Sitzung den Skill projektgedaechtnis mit dem Verb
"lesen" aufrufen. Er nennt den Stand, die offenen Eingänge
(Datenbank "Eingang") und die offenen oder wartenden Aufgaben
(Datenbank "Aufgaben") dieses Vorhabens.
Fällt in der Sitzung eine Entscheidung, die das Claude-Projekt betrifft,
mit dem Verb "entscheiden" nachtragen, mit "Weil" und "Folgt daraus".
Am Ende einer Arbeitsrunde mit "schreiben" den Stand nachführen.
Neue Aufgaben über den Skill aufgabe anlegen, mit diesem Vorhaben als
Vorgabe. Ist eine Aufgabe oder ein Eingang erledigt, die Zeile in Notion
auf "erledigt" setzen.
