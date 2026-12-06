# Weihnachtsvideo U9 I

Rendert den Hinrunden-Rückblick für die Weihnachtsfeier (07.12.2026) aus einer HTML-Vorlage: Anflug, Elternteil (Dank,
Zahlen, Wünsche, Übergang), eine Karte je Kind (ohne Pause, seit 06.12.2026), Ausblick und Schluss „Wie soll der Adler heißen?“ (seit 06.12.2026; danach übernimmt das Portal am Beamer). Auftrag: `doku/auftrag-weihnachtsvideo/auftrag.md`, Rahmentexte: `doku/auftrag-weihnachtsvideo/rahmen.md`.

**Datenschutz:** Namen, Fotos, Aufnahmen und fertige Videos liegen nur im Ordner `weihnachtsvideo/` im Wurzelverzeichnis.
Dieser Ordner steht in der `.gitignore` und kommt nie ins öffentliche Repo. Meldungen des Skripts nennen nur Kürzel (A–O).

## Was gebraucht wird

Ffmpeg und Playwright mit Chromium. In der Cloud-Sitzung von Claude Code ist beides vorhanden.

```
weihnachtsvideo/
  kinder.json            Vorlage: tools/weihnachtsvideo/beispiel/kinder.beispiel.json
  elternvideo-fotos/     das ausgepackte ZIP aus der App (eltern/, profil/, liste.json)
  zahlen.json            aus tools/weihnachtsvideo/zahlen.mjs
  audio/                 audio_intro.mp3, eltern-dank.mp3, eltern-zahlen.mp3, eltern-wuensche.mp3, uebergang.mp3,
                         audio_A.mp3 … audio_O.mp3 (ohne G), audio_ausblick.mp3, namen.mp3 (Schluss)
  karten/                karte-a.png … karte-o.png aus tools/weihnachtskarten.mjs (Modus „sonderkarte“)
```

Je Kind in `kinder.json`: `kuerzel` (A–O, derselbe Buchstabe wie in der App), `anzeige_name` (Vorname wie im Video),
`rolle`, `formation`, `text` (85–105 Wörter, genau der eingesprochene Text – Charles 06.12.2026, nicht kürzen), `reihenfolge`, `einverstanden`, freiwillig
`pose` und `buchstabe` für Karten ohne Foto. Das Foto kommt nur aus dem ZIP (`profil/Kind-<kuerzel>.jpg`). Ohne `"einverstanden": true` wird ein
Kind nicht gerendert, auch nicht anonym.

## Schritt für Schritt

0. Fotos: in der App Galerie-Fotos mit „🎬 Elternvideo“ markieren (6–8), dann in der Spieltagsgalerie „🎬 Fotos fürs
   Elternvideo laden“ und das ZIP nach `weihnachtsvideo/elternvideo-fotos/` auspacken. Zahlen:
   `node tools/weihnachtsvideo/zahlen.mjs`, mit Charles abgleichen, dann `zahlen.mjs --abgeglichen`.
1. `node tools/weihnachtsvideo/render.mjs --pruefen` – prüft Eingabe und Aufnahmen, rendert nichts. Meldet Texte außerhalb
   von 85–105 Wörtern, fehlende Fotos und fehlende Aufnahmen.
2. `node tools/weihnachtsvideo/render.mjs` – rendert alles. Etwa doppelt so lange wie das Video selbst (für 15 Kinder rund
   20 Minuten).
3. Ergebnis in `weihnachtsvideo/ausgabe/`: `teil1.mp4`, `teil2.mp4`, `gesamt.mp4`, `elternteil.mp4`,
   `einzelclips/Kind-<Kürzel>.mp4` und `bericht.txt` mit allen Hinweisen
   (zum Beispiel eine Karte außerhalb von 25–50 Sekunden).
4. Eine Karte neu: `--nur C`. Elternteil neu: `--nur eltern`. Kartenmodus festlegen: `--karten sonderkarte`, `--karten ohne` oder `--karten mit`
   (Standard: Weihnachtskarten, wenn für jedes Kind `karten/karte-<kürzel>.png` vorliegt, sonst ohne Foto – nie gemischt; „mit“ nur ausdrücklich). Ein Teil neu: `--teil 2`. Die anderen Szenen bleiben, wie sie sind; Teile und Gesamtvideo
   werden danach neu zusammengesetzt.
5. Die fertigen Dateien legt Charles selbst in Google Drive ab (SV Adler Dellbrück / U9 I).

Probelauf ohne echte Daten: `node tools/weihnachtsvideo/render.mjs --probe` (Kind A–C, Testton statt Stimme, Platzhalter-Fotos
und -Zahlen, Ausgabe in `weihnachtsvideo/probe-ausgabe/`). Mit `--alle-fotos` hat jedes Platzhalterkind ein Foto,
mit `--karten sonderkarte` bekommt jedes eine Platzhalter-Weihnachtskarte.

## Aufbau

- **Elternteil:** Dank und Wünsche mit den markierten Fotos (Überblendung, langsamer Zoom), Zahlen zählen hoch (Quelle und
  Zeitraum stehen klein darunter), Übergang mit Collage aller Kinder und Zoom auf die erste Kachel – dann Schnitt auf die
  erste Karte. Zusammen 2,5–3 Minuten; Abweichungen stehen im Bericht.
- **Szenen:** Anflug (Adler „fliegt“), Elternteil, Kinderkarten (Teil 1 und Teil 2 ohne Pause dazwischen), Ausblick (Adler „staunt“),
  Schluss „Wie soll der Adler heißen?“ (Adler „präsentiert“, namen.mp3, kein QR-Code, kein Kinderbild – das Video endet dort). Teil 1 endet nach der Hälfte der Kinder, Teil 2 beginnt mit der ersten Karte der zweiten Hälfte.
- **Kinderkarte:** Weihnachtskarte (Modus „sonderkarte“; liegt `karte-<kürzel>.mov` aus `tools/weihnachtskarten.mjs --alpha` im Kartenordner, bewegt sich die Karte mit Cracked Ice, Glitzer und Lichtstreif) oder Foto, dazu der Name – keine Rolle, keine Position (Charles 06.12.2026). Der Adler „präsentiert“ unten rechts und steht still; nur der Unterschnabel klappt mit der Lautstärke der Stimme.
  Ohne Foto (Modus „ohne“) zeigt jede Karte eine Adler-Pose mit großem Buchstaben – nie gemischt. Dauer = Aufnahme + 1,5 s davor und danach.
- **Optik:** Vereinsblau wie im Adler Nest, Goldakzent `#D4A64A`, Lichterkette oben, höchstens 40 Schneeflocken.
  Schrift mindestens 44 px. Das Vereinswappen (`logo.png`) bleibt unverändert.
- **Technik:** Jedes Bild wird mit Playwright aufgenommen (30 Bilder je Sekunde, alles zeitgesteuert, also bei jedem Lauf
  gleich). Ffmpeg kodiert H.264 (`veryfast`) und gleicht die Lautheit an (−16 LUFS).
- **Nicht automatisch geprüft:** ob Text und Aufnahme Wort für Wort übereinstimmen. Das gehört zum Probelauf am Beamer.

## Sprechender Adler (HeyGen, seit 06.12.2026)

Statt des ausgeschnittenen Schnabels kann jede Szene einen sprechenden Adler bekommen: `weihnachtsvideo/adler/<szenen-id>.mp4`
(z. B. `intro.mp4`, `kind_A.mp4`). Erzeugt in ElevenLabs mit HeyGen Avatar 6 Turbo aus der Aufnahme der Szene und ihrer Pose auf
reinem Grün (`#00FF00`; Bild 16 % breiter und 8 % höher gepolstert, Adler mittig). Posen: intro und uebergang „fliegt“, eltern_dank
„winkt“, eltern_zahlen und ausblick „staunt“, sonst „praesentiert“. `render.mjs` stanzt das Grün aus (Chromakey), legt den Adler genau
auf seinen Platz und hält vor und nach der Stimme das erste bzw. letzte Bild. Ohne Clip bleibt der Schnabel der Vorlage.

Zahlen: Ein Eintrag in `zahlen.json` darf `vor` tragen (`"vor": "über"` → „über 25“). Kartenschleifen unter 5,9 s gelten als
abgebrochen – die Karte steht dann still, und der Lauf warnt.
