# Auftragspaket: Übung und Skizze zur C-Lizenz-Abschlussleistung 7.1 (Spielform mit Video)

Repo `SV-Adler-Dellbrueck/u9-app`, Stand 03.12.2026. Gilt zusammen mit `CLAUDE.md` und
`Projektgedaechtnis/skizzen-format.md` im privaten Repo.

> **Status: erledigt (03.12.2026, v998).** Übung in `uebungen/bibliothek.json` (Stand 2026-12-03-1), Prüffall `v998-c-7-1-zwei-seiten-3plus1.js`, Bilder und GIF mit `export-skizzen.js` in diesem Ordner nach `Projektgedaechtnis/skizzen/aufgabe-c-7-1/` im privaten Repo; Nachtrag B14 und Entscheidung dort. Gedreht wird am Freitag, 04.12.2026, im Training.

## Ausgangslage

Aufgabe 7.1 der C-Lizenz (Profil Jugend), Abschlussleistung: eine Spielform mit der eigenen Mannschaft planen
und durchführen, Planung als Dokument nach der FVM-Vorlage, dazu ein Video (Erklärung höchstens 2 Minuten,
danach 4–5 Minuten ungeschnitten ab dem ersten rollenden Ball, gesamt höchstens 8 Minuten) und drei
Videokommentare. Vorgabe: mindestens 2, höchstens 4 Feldspieler je Team plus 2 Torhüter.

## Beschlossen (Charles, 03.12.2026)

- Spielform im Spielformat der U9: **3+1 gegen 3+1 auf zwei Jugendtore** (Kreis Köln, F-Jugend: ca. 25 × 20 m,
  Tore auf 1,65 m begrenzt, Treffer nur aus der gegnerischen Hälfte). Liegt innerhalb der Aufgabe.
- Thema aus 3.1 weitergeführt: Platz sehen, breit bleiben, Seite wechseln. Neu: Der Torwart ist Teil des
  Seitenwechsels (Rückpass, flache Eröffnung auf die freie Seite).
- Stufe 2: Tor nach Seitenwechsel per Pass **+1 Punkt** (also 2), Tor ohne Seitenwechsel 1 (Spielfluss für Achtjährige).
- Statt einer Längslinie ein **4 m breiter Korridor** (Charles, 03.12.2026): Ein ganz kurzer Pass über eine Linie
  soll nicht als Seitenwechsel reichen. Gültig: Pass von außerhalb nach außerhalb oder über den Torwart. Im Korridor
  darf jeder spielen, er ist keine Sperrzone.
- **Dribbling durch den Korridor zählt nicht als Seitenwechsel** (Charles, 03.12.2026): Die Kinder sollen den
  Pass lernen, nicht das Alleingehen. Pfeil 3 der Skizze ist ein Dribbling auf derselben Seite nach der Eröffnung.
- **Vollständiges Setting wie bei allen Übungen (Grundsatz 22.11.2026)** mit Provokationsregeln (Charles, 03.12.2026):
  Doppelpass direkt vor dem Abschluss +1, Shot Clock 15 s nach dem Seitenwechsel (schwerer 10 s), Torwart-Prämie, Alle am Ball +1,
  Direktpass rüber +1, Ballgewinn im Korridor 1 Punkt für die Verteidiger – immer nur eine zur Grundform.
  Wertung additiv: Tor 1, Seitenwechsel per Pass +1.
- Ruf des Trainers bei gültigem Wechsel: „Seite!“ – nicht „Wechsel!“, das gehört am Spieltag der Rotation.
- Die Form taugt für die U9, deshalb **kein** „Lehrgang“ im Namen.
- Drehtag Freitag, 04.12.2026, erwartet 9–12 Kinder. Markus filmt, Peter übernimmt die zweite Gruppe.
- Gefilmt wird Stufe 2 (eng): Erklärung am aufgebauten Feld, dann 5 Minuten ungeschnitten.

## Die Übung

`nachtrag.json` in diesem Ordner, Schema `adler-uebungen/1`, eine Übung:
**„Zwei-Seiten-Spiel 3+1 – Torwart öffnet die freie Seite“** (`passspiel`, 8–10 Spieler, 17 Min., diff 2 wie die
Schwesterübung „Zwei-Seiten-Spiel – Platz suchen, Seite wechseln“).

### Absicht der Skizze (quer, zwei Bilder)

Bild 1 – Seitenwechsel über den Torwart:

- Ganzes Feld `[30,20,220,140]`, Jugendtore links und rechts mittig, Mittellinie quer.
- Korridor von Tor zu Tor: zwei Linien aus je vier Markierungstellern auf y = 76 und y = 104 (rund 4 m bei 20 m
  Feldbreite); zwei Teller an den Enden der Mittellinie. Der Torwart steht vor seinem Tor im Korridor.
  Hütchen nur an den Ecken (Regel 27.11.).
- Grün greift nach rechts an: TW links, Flitzer oben mit Ball, Flitzer unten frei, Jäger vorn.
  Rot: drei Feldspieler, zwei davon auf der oberen Seite (Ballseite überladen), TW rechts.
- 1 Rückpass zum TW · 2 TW eröffnet flach auf die freie untere Seite · 3 Flitzer dribbelt in den freien Raum.
- Trainer unter der Mittellinie außen (Wechselzone wie am Spieltag).

Bild 2 (`schritte`) – Provokationsregel Doppelpass vor dem Abschluss, auf der freien unteren Seite:
- Flitzer unten mit Ball vor einem roten Verteidiger, Jäger am Korridorrand als Wand.
- 1 Pass zum Jäger · 2 Laufweg des Flitzers am Verteidiger vorbei · 3 Rückpass in den Lauf · 4 Abschluss.
- Dieselben acht Spieler in gleicher Reihenfolge, Farbe und Kürzel wie Bild 1; engster Abstand 27,2.

Beide Bilder:
- Vorab im Projekt-Chat mit `doku/auftrag-lehrgangsskizzen/export-skizzen.js` gerendert: keine Konsolenfehler,
  engster Spielerabstand 27,9, Nummernkreise frei.

## Aufgaben in dieser Reihenfolge

1. `nachtrag.json` mit `_euPruefung` und die Skizze mit `_eiSkizzeFehler` prüfen; Beanstandungen melden, bevor
   etwas geschrieben wird.
2. Übung wörtlich in `uebungen/bibliothek.json` aufnehmen (Stand hochzählen). `kurz` hat 76 Zeichen, `ablauf` 972, die zwölf
   Überschriften in `ablauf_lang` stehen je auf eigener Zeile – nichts umformulieren.
3. Prüffall in `tests/checks/` nach der neuen Version; `node tests/run.js` grün; `sw.js` hochzählen;
   Funktionsübersicht und Hilfe nur, wenn betroffen.
4. Bilder mit dem Exportskript nach `.wissen/Projektgedaechtnis/skizzen/aufgabe-c-7-1/` – `zwei-seiten-spiel-3plus1-bild-1.png`
   und `-bild-2.png` (`bildEins: true`), dazu das animierte GIF (`exportAnimation`); eigenes kleines Skript in diesem Ordner.
5. Im privaten Repo: Nachtrag in `Projektgedaechtnis/stand.md` (neuer Abschnitt B14 „C-Lizenz Aufgabe 7.1“) und
   Eintrag in `entscheidungen.md` mit den Beschlüssen oben.

## Abnahme

- Die Übung steht nach dem Merge beim nächsten Öffnen der Trainer-App unter Passspiel, Skizze wie im Bild.
- Die Übung zeigt zwei Bilder (Torwart-Wechsel, Doppelpass) und spielt sie im großen Fenster ab.
- Materialliste: 2 Jugendtore · 4 Hütchen · 10 Markierungsteller · 1 Ball (Trainer zählt nicht).
- Kein Kindername in Repo, Skizze oder Commit.
