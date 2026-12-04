# Weihnachtsvideo U9 I

Rendert den Hinrunden-Rückblick für die Weihnachtsfeier (07.12.2026) aus einer HTML-Vorlage: Anflug, Elternteil (Dank,
Zahlen, Wünsche, Übergang), eine Karte je Kind, Pause, Ausblick und – falls eingesprochen – Schlussdank. Auftrag: `doku/auftrag-weihnachtsvideo/auftrag.md`, Rahmentexte: `doku/auftrag-weihnachtsvideo/rahmen.md`.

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
                         audio_A.mp3 … audio_O.mp3, audio_ausblick.mp3, audio_dank.mp3 (Schlussdank, freiwillig)
```

Je Kind in `kinder.json`: `kuerzel` (A–O, derselbe Buchstabe wie in der App), `anzeige_name` (Vorname wie im Video),
`rolle`, `formation`, `text` (60–75 Wörter, genau der eingesprochene Text), `reihenfolge`, `einverstanden`, freiwillig
`pose` und `buchstabe` für Karten ohne Foto. Das Foto kommt nur aus dem ZIP (`profil/Kind-<kuerzel>.jpg`). Ohne `"einverstanden": true` wird ein
Kind nicht gerendert, auch nicht anonym.

## Schritt für Schritt

0. Fotos: in der App Galerie-Fotos mit „🎬 Elternvideo“ markieren (6–8), dann in der Spieltagsgalerie „🎬 Fotos fürs
   Elternvideo laden“ und das ZIP nach `weihnachtsvideo/elternvideo-fotos/` auspacken. Zahlen:
   `node tools/weihnachtsvideo/zahlen.mjs`, mit Charles abgleichen, dann `zahlen.mjs --abgeglichen`.
1. `node tools/weihnachtsvideo/render.mjs --pruefen` – prüft Eingabe und Aufnahmen, rendert nichts. Meldet Texte außerhalb
   von 60–75 Wörtern, fehlende Fotos und fehlende Aufnahmen.
2. `node tools/weihnachtsvideo/render.mjs` – rendert alles. Etwa doppelt so lange wie das Video selbst (für 15 Kinder rund
   20 Minuten).
3. Ergebnis in `weihnachtsvideo/ausgabe/`: `teil1.mp4`, `teil2.mp4`, `gesamt.mp4`, `elternteil.mp4`,
   `einzelclips/Kind-<Kürzel>.mp4` und `bericht.txt` mit allen Hinweisen
   (zum Beispiel eine Karte außerhalb von 25–30 Sekunden).
4. Eine Karte neu: `--nur C`. Elternteil neu: `--nur eltern`. Kartenmodus festlegen: `--karten mit` oder `--karten ohne`
   (Standard: mit Foto nur, wenn jedes Kind ein freigegebenes Foto hat). Ein Teil neu: `--teil 2`. Die anderen Szenen bleiben, wie sie sind; Teile und Gesamtvideo
   werden danach neu zusammengesetzt.
5. Die fertigen Dateien legt Charles selbst in Google Drive ab (SV Adler Dellbrück / U9 I).

Probelauf ohne echte Daten: `node tools/weihnachtsvideo/render.mjs --probe` (Kind A–C, Testton statt Stimme, Platzhalter-Fotos
und -Zahlen, Ausgabe in `weihnachtsvideo/probe-ausgabe/`). Mit `--alle-fotos` hat jedes Platzhalterkind ein Foto
(Karten „mit Foto“), ohne nur Kind A (Karten „ohne Foto“).

## Aufbau

- **Elternteil:** Dank und Wünsche mit den markierten Fotos (Überblendung, langsamer Zoom), Zahlen zählen hoch (Quelle und
  Zeitraum stehen klein darunter), Übergang mit Collage aller Kinder und Zoom auf die erste Kachel – dann Schnitt auf die
  erste Karte. Zusammen 2,5–3 Minuten; Abweichungen stehen im Bericht.
- **Szenen:** Anflug (Adler „fliegt“), Elternteil, Kinderkarten Teil 1, Pause (10 s), Kinderkarten Teil 2, Ausblick (Adler „staunt“),
  Dank (Adler „jubelt-ball“). Teil 1 endet mit der Pause, Teil 2 beginnt mit der ersten Karte der zweiten Hälfte.
- **Kinderkarte:** Foto, Name, Rolle, Formation; der Adler „präsentiert“ unten rechts und wippt mit der Lautstärke der Stimme.
  Ohne Foto (Modus „ohne“) zeigt jede Karte eine Adler-Pose mit großem Buchstaben – nie gemischt. Dauer = Aufnahme + 1,5 s davor und danach.
- **Optik:** Vereinsblau wie im Adler Nest, Goldakzent `#D4A64A`, Lichterkette oben, höchstens 40 Schneeflocken.
  Schrift mindestens 44 px. Das Vereinswappen (`logo.png`) bleibt unverändert.
- **Technik:** Jedes Bild wird mit Playwright aufgenommen (30 Bilder je Sekunde, alles zeitgesteuert, also bei jedem Lauf
  gleich). Ffmpeg kodiert H.264 (`veryfast`) und gleicht die Lautheit an (−16 LUFS).
- **Nicht automatisch geprüft:** ob Text und Aufnahme Wort für Wort übereinstimmen. Das gehört zum Probelauf am Beamer.
