# Auftrag: Weihnachtsfeier-Sonderkarte (Stand 06.12.2026)

Ziel: Für die Präsentation der Weihnachtsfeier am 07.12.2026 wird je Kind die Sammelkarte aus der Kabine als Sonderkarte „Weihnachtsfeier 2026“ gestaltet und als Bild exportiert. Sie ersetzt das einfache Foto in der Kinderkarte des Weihnachtsvideos.

## Aufgaben in fester Reihenfolge

1. **Fotostand prüfen (nur lesen).** Je Kind (Buchstabe aus kader.alias, A bis O ohne G): Profilfoto vorhanden ja/nein, Foto-Freigabe ja/nein, Video-Freigabe ja/nein. Ausgabe nur als Tabelle im Chat, nicht committen. Hintergrund: Der Export vom 05.12. zeigte Fotos nur bei B, E, F, M, N, O; bei A, D, K, L ist der Stand unbekannt.
2. **Sonder-Sticker-Art „Weihnachtsfeier“** neben den bestehenden Sonder-Stickern (Spieltag, Kapitän, Moment; v752/v758). Eigener Rahmen: Tannengrün mit goldener Linie, ruhige Schneeflocken in den Ecken (wenige), Band „Weihnachtsfeier 2026“, unten kleines Maskottchen-Emblem mit Mütze aus Maskottchen/. Wappen unverändert, kein „Bruce“.
3. **Karteninhalt.** Foto als Vollbild (Profilfoto), Vorname im Namensband (zur Laufzeit aus der Datenbank, nie in Dateien), Trikotnummer, Rolle oder Lieblingsposition (Aufpasser, Flitzer, Jäger), die drei stärksten Merkmale als Schlüssel nach dem Muster der Kabine. **Keine Bewertungswerte, keine Zahlen, keine Seltenheitsstufen:** alle Karten sind gleich, damit nichts verglichen werden kann.
4. **Ohne Foto.** Maskottchen-Pose mit Mütze statt Foto; der Hinweis „Hier fehlt noch ein Foto“ darf nicht auf der Karte stehen. Fotos nur mit Foto-Freigabe, für den Export zusätzlich mit Video-Freigabe.
5. **Export.** Lokales Skript (tools/), das je Kind eine PNG erzeugt: 1080 × 1512 px, Dateiname nur Buchstabe (karte-a.png … karte-o.png), Ausgabe in einen lokalen, per .gitignore ausgeschlossenen Ordner. Namen nur zur Laufzeit im Speicher.
6. **Kabine (nur auf Charles' Wort „freigeben“).** Die Sonderkarte als Geschenk-Sticker ins Sammelalbum aller Kinder legen, sichtbar ab 07.12.2026 nach der Feier. Bis dahin nicht in der Kabine sichtbar.
7. **Zweitschrift.** Im Repo adler-u9-wissen unter Projektgedaechtnis: stand.md (Weihnachtskarte, Fotostand) und entscheidungen.md (Beschluss 06.12.: Sonderkarte statt Foto, alle Karten gleich). Hinweis, dass Drive nachzuziehen ist.

## Frist
Export der Karten bis So 06.12. 20:00 Uhr, damit das Video in der Nacht rendern kann. Aufgabe 6 hat keine Eile.

## Abnahmekriterien
- 14 PNG (A bis F, H bis O), alle gleich gestaltet, bei Kindern ohne Foto mit Maskottchen-Pose.
- Kein Kindername in Repo, Diff, Dateinamen oder Commit.
- Lesbar auf dem Beamer (Schrift mindestens 5 % der Kartenhöhe, Kontrast bestanden).
- Bestehende Sticker, Album und Kabine unverändert (Aufgabe 6 ausgenommen).
- cockpit-ui: Bedienelemente mindestens 48 px, falls ein Knopf hinzukommt.

## Testfälle
1. Kind mit Foto und beiden Freigaben: Karte mit Foto.
2. Kind mit Foto ohne Video-Freigabe: Karte mit Maskottchen-Pose, Hinweis an Charles im Bericht.
3. Kind ohne Foto: Karte mit Maskottchen-Pose, ohne „Foto fehlt“-Text.
4. Suche im Diff nach Vornamen und „Bruce“: kein Treffer.
5. Darstellung bei 4:3 und 16:9 auf dem Beamer geprüft (Screenshot).
