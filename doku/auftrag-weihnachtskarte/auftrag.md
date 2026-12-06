# Auftrag: Weihnachtsfeier-Sonderkarte (Stand 06.12.2026, Fassung 2)

Ziel: Für die Präsentation der Weihnachtsfeier am 07.12.2026 wird je Kind die Sammelkarte aus der Kabine als Sonderkarte „Weihnachtsfeier 2026“ gestaltet und als Bild exportiert. Sie ersetzt das einfache Foto in der Kinderkarte des Weihnachtsvideos.

## Aufgaben in fester Reihenfolge

1. **Fotosuche in allen Quellen (nur lesen).** Je Kind (Buchstabe aus kader.alias, A bis O ohne G) prüfen, wo Bilder liegen könnten, und das beste verwendbare wählen. Quellen in dieser Reihenfolge, jeweils mit Freigabe: (a) Profilfoto im Kader/Spielerprofil, (b) Profil- oder Kind-Foto im Eltern-Bereich, (c) Fotos der Galerie und Spieltagsgalerie, in denen das Kind erkennbar das einzige oder Hauptmotiv ist (`termin_media`, mit Anlass „Elternvideo“ zuerst), (d) Fotos der Kabine („Meine Karte“, Sammelalbum, Sticker), (e) Foto-Uploads in Adler Nest und Kabinen-Reporter, (f) alle Storage-Buckets und Tabellen mit Bild- oder Foto-Spalten, auch alte oder nicht verknüpfte Dateien. Dabei Datenbank und Storage durchsuchen, nicht nur die Oberfläche. Ausgabe nur als Tabelle im Chat und nie committen: Buchstabe, gefundene Quelle(n), Anzahl, Foto-Freigabe, Video-Freigabe, beste Wahl.
   Hintergrund: Der Export vom 05.12. zeigte Fotos nur bei B, E, F, M, N, O; bei A, D, K, L ist der Stand unbekannt, bei C, H, I, J stand „keine“.
2. **Sonder-Sticker-Art „Weihnachtsfeier“** neben den bestehenden Sonder-Stickern (Spieltag, Kapitän, Moment; v752/v758). Eigener Rahmen: Tannengrün mit goldener Linie, ruhige Schneeflocken in den Ecken (wenige), Band „Weihnachtsfeier 2026“, unten kleines Maskottchen-Emblem mit Mütze aus Maskottchen/. Wappen unverändert, kein „Bruce“.
3. **Karteninhalt.** Foto als Vollbild (bestes Foto aus Aufgabe 1), Vorname im Namensband (zur Laufzeit aus der Datenbank, nie in Dateien), Trikotnummer, Rolle oder Lieblingsposition (Aufpasser, Flitzer, Jäger), die drei stärksten Merkmale als Schlüssel nach dem Muster der Kabine. **Keine Bewertungswerte, keine Zahlen, keine Seltenheitsstufen:** alle Karten sind gleich, damit nichts verglichen werden kann.
4. **Freigaben und Rest.** Fotos nur mit Foto-Freigabe, für den Export zusätzlich mit Video-Freigabe. Findet sich auch nach Aufgabe 1 kein freigegebenes Foto, Maskottchen-Pose mit Mütze statt Foto; der Hinweis „Hier fehlt noch ein Foto“ darf nicht auf der Karte stehen. Ein Foto ohne Freigabe wird nie verwendet, aber im Bericht mit Buchstabe genannt, damit Charles die Freigabe einholen kann.
5. **Export.** Lokales Skript (tools/), das je Kind eine PNG erzeugt: 1080 × 1512 px, Dateiname nur Buchstabe (karte-a.png … karte-o.png), Ausgabe in einen lokalen, per .gitignore ausgeschlossenen Ordner. Namen nur zur Laufzeit im Speicher.
6. **Kabine (nur auf Charles' Wort „freigeben“).** Die Sonderkarte als Geschenk-Sticker ins Sammelalbum aller Kinder legen, sichtbar ab 07.12.2026 nach der Feier. Bis dahin nicht in der Kabine sichtbar.
7. **Zweitschrift.** Im Repo adler-u9-wissen unter Projektgedaechtnis: stand.md (Weihnachtskarte, Fotostand) und entscheidungen.md (Beschluss 06.12.: Sonderkarte statt Foto, alle Karten gleich, Fotosuche in allen Quellen). Hinweis, dass Drive nachzuziehen ist.

## Frist
Export der Karten bis So 06.12. 20:00 Uhr, damit das Video in der Nacht rendern kann. Aufgabe 6 hat keine Eile.

## Abnahmekriterien
- 14 PNG (A bis F, H bis O), alle gleich gestaltet, bei Kindern ohne freigegebenes Foto mit Maskottchen-Pose.
- Bericht je Kind, welche Quelle das Foto lieferte.
- Kein Kindername in Repo, Diff, Dateinamen oder Commit.
- Lesbar auf dem Beamer (Schrift mindestens 5 % der Kartenhöhe, Kontrast bestanden).
- Bestehende Sticker, Album und Kabine unverändert (Aufgabe 6 ausgenommen).
- cockpit-ui: Bedienelemente mindestens 48 px, falls ein Knopf hinzukommt.

## Testfälle
1. Kind mit Foto und beiden Freigaben: Karte mit Foto.
2. Kind mit Foto nur in der Galerie (nicht im Profil): Foto wird gefunden und genutzt.
3. Kind mit Foto ohne Video-Freigabe: Karte mit Maskottchen-Pose, Hinweis an Charles im Bericht.
4. Kind ohne irgendein Foto: Karte mit Maskottchen-Pose, ohne „Foto fehlt“-Text.
5. Suche im Diff nach Vornamen und „Bruce“: kein Treffer.
6. Darstellung bei 4:3 und 16:9 auf dem Beamer geprüft (Screenshot).
