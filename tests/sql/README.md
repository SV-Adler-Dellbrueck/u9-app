# Rechte-Prüfung gegen ein echtes Postgres

Die Prüfungen in `tests/checks/` ersetzen Supabase durch eine Attrappe – Row-Level-Security lässt sich dort
nicht prüfen. Für Migrationen mit neuen Regeln liegt hier ein Lauf gegen ein lokales Postgres 16:

- `supabase-attrappe.sql` baut das Nötigste nach: Rollen `anon`/`authenticated`, `auth.uid()`/`auth.jwt()` aus
  `request.jwt.claims`, `storage.objects` mit RLS und die Tabellen und Hilfsfunktionen, auf die sich die
  Migration stützt (`is_trainer`, `ist_mitglied`, `sitzung_gueltig`).
- `v733-heft-ausgabe.sql` spielt Trainer, Eltern, Kinder-Konto, fremdes Konto und `anon` durch.

```bash
createdb t && psql -d t -f tests/sql/supabase-attrappe.sql \
  && psql -d t -f supabase/migrations/20261003_v733_adler_nest_ausgaben.sql \
  && psql -d t -f tests/sql/v733-heft-ausgabe.sql
```

Erwartet (Stand v733): Trainer legt zwei Ausgaben an; doppelte Nummer, 7 Fotos, 3 Privatfotos, Privatfoto ohne
Einverständnis und eine Schlagzeile über 40 Zeichen scheitern; Eltern lesen die Tabelle nicht direkt (0 Zeilen),
sehen über `heft_ausgaben_liste` nur Ausgabe 1, `heft_medien(2)` (Entwurf) liefert nichts, im Speicher nur die
Dateien der veröffentlichten Ausgabe; `tag_quellen`, `nummer_grund`, Spitzname und Geburtsdatum fehlen in
`heft_ausgabe_lesen`; das als verletzt gemeldete Kind fehlt in der Teamliste; Schreiben scheitert für Eltern;
das Kinder-Konto liest wie Eltern; fremdes Konto und `anon` bekommen nichts.

## v734 · Porträt-Ablauf

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f supabase/migrations/20261003_v733_adler_nest_ausgaben.sql \
  && psql -d t -f supabase/migrations/20261004_v734_portraet_ablauf.sql && psql -d t -f tests/sql/v734-portraet-ablauf.sql
```

Erwartet: Fristen für einen Spieltag am Samstag 10.10. auf Mi 07.10. und Fr 09.10., je 20:00; zweites offenes Porträt
desselben Kindes scheitert; Beteiligung „bei jedem Training dabei“ für 6/6 (auch mit Vornamen-Schlüssel), nichts für
5/6 bei 90 %, „fast jedem“ bei 80 %; Benachrichtigungen Montag 10 Uhr: Eltern-Anfrage und zwei Trainer-Hinweise, ein
zweiter Lauf nichts; Mittwoch 20:05 genau eine Eltern-Erinnerung; Freitag 8:30 genau eine Trainer-Erinnerung (nur an
den Trainer ohne Stichpunkte); nach Freitag 20 Uhr nichts. Eltern sehen nur die Einreichung ihres Kindes, keine
Trainerstimmen, können nicht direkt schreiben, laden nur unter `einreichung/<eigene id>/`; drei Fotos und fremde Pfade
scheitern; fremde Eltern bekommen nichts; ein Privatfoto ohne Einreichung lässt sich nicht in eine Ausgabe setzen;
Rückzug liefert beide Pfade und leert Einreichung und Ausgabe; Veröffentlichen setzt die Einreichung auf „übernommen“
(danach für Eltern unsichtbar); ein Trainer ändert keine fremde Stimme; `anon` bekommt nichts. Zehn Fehlermeldungen
im Lauf sind gewollt.

## v734 · Spielerkarten mit Zahlen

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f supabase/migrations/20261004_v734b_karten_zahlen.sql \
  && psql -d t -f tests/sql/v734-karten-zahlen.sql
```

Erwartet: Kind A 2 Trainings und 1 Spiel (Spieltag, Vorsaison, abgesagtes und künftiges Training zählen nicht,
Spiele nur aus `__nom`), Kind B 1 Training über den Vornamen-Schlüssel und 0 Spiele; Eltern von Kind A sehen auf
beiden Karten der Galerie Zahlen, Stärken nur auf der eigenen; `my_child_card` liefert dieselbe Zählung und bleibt für
fremde Kinder gesperrt; die Trainer-Galerie zählt gleich; `anon` bekommt eine leere Galerie, und die Zählfunktionen
scheitern (eine Fehlermeldung ist gewollt).

## v739 · Spielerkarten Stufe 1 und Adler Wrapped

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f supabase/migrations/20261004_v734b_karten_zahlen.sql \
  && psql -d t -f supabase/migrations/20261004_v739_karten_stufe1.sql && psql -d t -f tests/sql/v739-karten-stufe1.sql
```

(Für `get_child_wrapped` braucht die Attrappe `kind_fanfacts.starker_fuss`, `punkte_log` und `federn_zaehlt` – siehe
`$SP/pg/lauf739.sh` bzw. die drei Zeilen vor der Migration.) Erwartet: `kind_fuss` nimmt den Trainerwert vor dem der Eltern
und versteht beide Schreibweisen; Spielminuten der Saison 150 (90 + 60 ohne Endzeit), 90 und 60 (Vornamen-Schlüssel),
Vorsaison und Zukunft zählen nicht; Eltern sehen in der Galerie bei allen Karten Stärken, Fuß und Position; die eigene
Karte trägt den Fuß der Eltern, wenn der Trainer keinen eingetragen hat; Wrapped 2 Spiele und 150 Minuten; fremdes Kind
im Wrapped verweigert; `anon` leer bzw. verweigert (eine Fehlermeldung gewollt).
## v740 · Adler-Rufe „Gesehen von …“

```bash
bash lauf740.sh   # Attrappe (+ profiles.anzeigename, eltern_angaben), v670, v673 bis vor den Cron-Teil, v674, v740 zweimal, dann:
psql -d r -f tests/sql/v740-rufe-gesehen.sql
```

Erwartet: Trainer sieht Ruf 1 „1 von 3“ (Elternteil A hat den Raum danach geöffnet, B vorher, B2 nie – der Absender
zählt nicht) und den Privatruf an Familie B „1 von 2“ (nur diese Familie); die Namensliste nennt Kind C als „ohne
Zugang“, im Privatraum nicht. Eltern bekommen aus beiden Funktionen nichts und lesen in `rufe_gelesen` nur die eigene
Zeile; `_rufe_empfaenger` und `anon` scheitern (zwei Fehlermeldungen sind gewollt).

## v743 · Fotoalbum je Kind

```bash
bash lauf743.sh   # Attrappe (+ Fan-Fakten-Fuß, punkte_log), v734b, v739, v743 zweimal, dann:
psql -d k -f tests/sql/v743-kind-fotoalbum.sql
```

Erwartet: Eltern von Kind A legen sechs Fotos an, das siebte scheitert; ein fremdes Kind, ein fremder Pfad, eine
fehlende Datei und das direkte Setzen des Kartenfotos scheitern; über `kind_foto_als_karte` wird ein Kartenfoto
gesetzt und der Zweck geändert. Eltern von Kind B sehen von Kind A nur das Kartenfoto, die Galerie zeigt es, Kind B
ohne Freigabe ohne Foto; ein Album-Foto ist für sie im Speicher nicht sichtbar, und sie dürfen kein Kartenfoto für
Kind A setzen. Die eigene Karte von Kind A zeigt das Kartenfoto; der Trainer sieht alle Fotos, löst das Kartenfoto,
dann zeigt die Galerie wieder das alte Profilfoto. `anon` scheitert. Sieben Fehlermeldungen sind gewollt.

## v744 · Sonderkarten

```bash
bash lauf744.sh   # wie lauf743, dazu v744 zweimal, dann:
psql -d k -f tests/sql/v744-sonderkarten.sql
```

Erwartet für Kind A: Momentkarte 03.10., Kapitän 03.10. (Adler 1, 2. Mal), Spieltag 03.10. (Adler 1, Spielform aus dem
Termin), Kapitän 26.09. (Adler 2, 1. Mal), Spieltag 26.09. (Adler 2, Spielform „funino“ aus `_form`, mit Trainer-Satz);
der Spieltag in der Zukunft fehlt. Fotos nach Zweck (Aktion, Porträt), die Momentkarte fällt mangels Jubelfoto auf das
Profilfoto zurück. Eltern sehen fremde Karten nicht und schreiben keine; das Kindergerät sieht nur die eigenen; Eltern
von Kind B sehen die Tabellenzeilen von Kind A nicht. `anon` scheitert. Zwei Fehlermeldungen sind gewollt.

## v745 · Sonderkarten für alle

```bash
bash lauf745.sh   # wie lauf744, dazu v745, dann:
psql -d k -f tests/sql/v745-sonderkarten-alle.sql
```

Erwartet: wie v744 für das eigene Kind (Fotos nach Zweck aus dem Album). Eltern von Kind A sehen jetzt auch die Karten
von Kind B (Spieltag 26.09., Kapitän 03.10.), ohne Foto, weil Kind B keine Freigabe hat; das Kindergerät von Kind A
sieht 5 eigene und 2 fremde Karten. Eltern von Kind B sehen die Tabelle `sonderkarte` weiter nicht, bekommen aber die
Karten von Kind A samt Trainer-Satz – mit dem Profilfoto statt der Album-Fotos (Kind A hat Freigabe). `anon` scheitert.
Zwei Fehlermeldungen sind gewollt.

## v736 · Adler-Ruf: 5.000 Zeichen und Anhänge

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f supabase/migrations/20260929_v670_adler_rufe.sql \
  && psql -d t -f supabase/migrations/20260929_v674_rufe_privat_umfrage.sql \
  && psql -d t -f supabase/migrations/20261004_v736_rufe_anhaenge.sql && psql -d t -f tests/sql/v736-rufe-anhaenge.sql
```

Erwartet: Ruf mit 5.000 Zeichen geht, 5.001 nicht (Senden und Bearbeiten); Hochladen in offenen und eigenen privaten
Raum geht; fremder privater Raum, `abc/x.pdf`, Raum 999999, `.docm`/`.exe`/`.svg` und fremder Besitzer scheitern; Ruf nur
mit Anhang trägt „📎 Anhang“; zwei Anhänge gleichen Namens kollidieren nicht; eine nie hochgeladene Datei, fünf
Anhänge, Makro-Mime und 11 MB scheitern ohne halben Ruf; Eltern ändern und löschen keine Anhänge, räumen aber die
eigene verwaiste Datei weg (die vergebene nicht); eine andere Familie sieht weder Zeile noch Datei des privaten Raums;
`anon` bekommt nichts; nach dem Archivieren sieht der Trainer den Anhang, Eltern nicht; Eltern können Anhänge nicht
endgültig löschen, der Trainer schon (Ruf bleibt mit `anhang_entfernt_am`), und er löscht die Dateien; wird ein Kind
gelöscht, fallen privater Raum und Anhangzeilen per CASCADE (die Dateien räumt `kind-loeschen` ab). 15 Fehlermeldungen
im Lauf sind gewollt.

## v751 · Mein Training (kind_training)

```bash
bash lauf751.sh   # Attrappe (+ kind_zeit_uebrig), v751 zweimal, dann:
psql -d k -f tests/sql/v751-kind-training.sql
```

Erwartet: Das Kindergerät von Kind A schickt ein Training (Übung und eigene Skizze); für Kind B, mit Freitext
statt Übung, mit 31 Minuten und ohne Appzeit scheitert es. Das Kind sieht sein eines Training und kann es nicht als
gesehen markieren. Eltern B sehen nichts von Kind A und schicken für das eigene Kind. Der Trainer sieht beide,
markiert gesehen und Danke, kann die Teile aber nicht ändern. Eltern A sehen das Danke und löschen. Das 21.
ungelesene Training eines Kindes scheitert; `anon` bekommt nichts. Sieben Fehlermeldungen sind gewollt.

## v755 · Sprachlob gehört (kabine_lob.gehoert_am)

```bash
bash lauf755.sh   # Attrappe (+ kabine_lob mit Rechten wie v660), v755 zweimal, dann:
psql -d k -f tests/sql/v755-lob-gehoert.sql
```

Erwartet: Das Kindergerät von Kind A markiert ein eigenes Lob als gehört (1 Zeile), das von Kind B nicht (0 Zeilen);
den Pfad ändern scheitert, löschen findet nichts. Eltern B sehen nur Kind B und markieren dort. Der Trainer sieht alle
drei und kann den Pfad nicht ändern. `anon` sieht und ändert nichts. Drei Fehlermeldungen sind gewollt.

## v757 · Stärken manuell und tw_prio (kader.staerken_manuell)

```bash
bash lauf757.sh   # Attrappe (+ tw_prio, Nachbildung von team_gallery_kind und my_child_card), v757 zweimal, dann:
psql -d k -f tests/sql/v757-staerken-torwart.sql
```

Erwartet: Eine Auswahl geht bei `staerken_von` vor, eine leere Auswahl fällt auf die Berechnung zurück; vier Schlüssel, ein Freitext und ein Nicht-Array scheitern an der Prüfung (drei Fehlermeldungen gewollt). Die umgeschriebenen Karten-Funktionen liefern `tw_prio` (Rang 2, 1, 0 wie gesetzt); ein zweiter Lauf der Migration ändert nichts.

## v760 · Sprachlob-Push (lob_push_faellig, lob_push_log)

```bash
bash lauf760.sh   # Attrappe (+ kabine_lob wie v755), v760 zweimal, dann:
psql -d k -f tests/sql/v760-lob-push.sql
```

Erwartet: Von zwei Lobs (vor 5 Tagen, gestern) wird nur das von gestern an beide Elternkonten von Kind A gemeldet (2 Zeilen, nur der Vorname im Text); ein zweiter Lauf liefert nichts. Ein neues Lob für Kind B bleibt offen, solange dessen Eltern keine Benachrichtigungen haben, und geht beim Einschalten genau einmal raus. Ruht ein Konto (Ruhezeit), bekommen es die anderen sofort und das ruhende nachträglich. Drei Tage später verfällt Offenes. Das Protokoll hat 5 Zeilen. `authenticated` und `anon` dürfen weder Funktion noch Protokoll (vier Fehlermeldungen gewollt).

## v766 · Nachbereitung ablehnen

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v766-nachbereitung-verzicht.sql
```

(Der Lauf spielt die Migration `20261013_v766_nachbereitung_verzicht.sql` selbst ein, nachdem er die Tabellen anlegt, auf die
`wiewars_push_faellig` zugreift.) Erwartet: ohne Ablehnen bekommen Anna und Ben je zwei Erinnerungen (4 Zeilen); legt Anna das Spiel
und das Training ab, bekommt nur noch Ben welche (2 Zeilen). Ein zweites Ablegen desselben Termins durch denselben Trainer, ein
Schlüssel wie `x7`, ein unbekannter Grund, eine unbekannte Art und eine Anmerkung über 500 Zeichen scheitern (fünf Fehlermeldungen sind
gewollt). Ein Trainer liest, schreibt und löscht; Eltern sehen 0 Zeilen und können nicht schreiben; `anon` bekommt keinen Zugriff.

## v767 · Absagen mit Vorlauf (rueckmelde_absagen)

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v767-rueckmelde-absagen.sql
```

(Der Lauf legt `rueckmeldungen`, `rueckmeldung_log` und `saison_beginn` als Attrappe an und spielt die Migration `20261030_v767_rueckmelde_absagen.sql` selbst ein.)
Erwartet: Der Trainer sieht drei Absagen – Kind A zu Termin 11 mit 20 Std. Vorlauf (aus dem Protokoll, `genau = t`), Kind B zu Termin 12 („krank“,
Protokoll), Kind A zu Termin 13 mit 72 Std. (nur erste Antwort, `genau = f`). Es fehlen: die vom Trainer eingetragene Absage, die zurückgenommene
Absage (aktueller Stand „zugesagt“) und das inaktive Kind. Eltern sehen 0 Zeilen; `anon` bekommt keinen Zugriff (eine Fehlermeldung ist gewollt).

## v769 · Rückmeldungen je Termin (rueckmelde_termin)

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v769-rueckmelde-termin.sql
```

(Der Lauf legt `rueckmeldungen` und `rueckmeldung_log` als Attrappe an und spielt die Migration `20261031_v769_rueckmelde_termin.sql` selbst ein.)
Erwartet: Der Trainer sieht die vier aktiven Kinder – A zugesagt, B abgesagt mit zwei Verlaufseinträgen, C krank vom Trainer eingetragen, D ohne Antwort
(`status` leer, `genau = f`); das inaktive Kind E fehlt; ein unbekannter Termin liefert 0 Zeilen. Eltern sehen 0 Zeilen; `anon` bekommt keinen Zugriff
(eine Fehlermeldung ist gewollt).

## v779 · Absage-Grund in rueckmelde_absagen und rueckmelde_termin

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v779-rueckmelde-grund.sql
```

(Der Lauf legt `rueckmeldungen` mit Spalte `kommentar`, `rueckmeldung_log` und `saison_beginn` als Attrappe an und spielt die Migrationen v767, v769 und `20261104_v779_rueckmelde_grund.sql` nacheinander ein.)
Erwartet: Beide Funktionen liefern die Spalte `grund` – Kind A „Schule“, Kind B leer (ein Kommentar aus Leerzeichen zählt als kein Grund), Kind C „Fieber“ ohne umgebende Leerzeichen. Eltern sehen 0 Zeilen; `anon` bekommt keinen Zugriff (eine Fehlermeldung ist gewollt).


## v962 · „Ich hab's geschafft!“ (abzeichen_meldung)

```bash
createdb k && psql -d k -f tests/sql/supabase-attrappe.sql \
  && psql -d k -c "create or replace function public.kind_zeit_uebrig() returns boolean language sql stable security definer set search_path to 'public' as \$\$ select coalesce((select aktiv from public.kind_konto where uid=auth.uid() limit 1),false) and coalesce(current_setting('test.zeit',true),'ja')='ja' \$\$;" \
  && psql -d k -f supabase/migrations/20261124_v962_abzeichen_meldung.sql \
  && psql -d k -f supabase/migrations/20261124_v962_abzeichen_meldung.sql \
  && psql -d k -f tests/sql/v962-abzeichen-meldung.sql
```

Erwartet: Das Kindergerät meldet Bronze und Silber für sich; doppelt, für ein fremdes Kind, mit falscher Quelle und mit
fremder Kennung scheitert es (vier Fehler), löschen kann es nicht (0 Zeilen), ohne Appzeit kein Melden (ein Fehler).
Andere Eltern sehen nichts, löschen nichts und melden nicht für fremde Kinder. Die eigenen Eltern sehen zwei Meldungen
und erledigen eine. `anon`: permission denied.

## v978 · Unbekannte Namen im Zusammenhang

```bash
createdb t && for f in tests/sql/supabase-attrappe.sql tests/sql/v804-export-vorher.sql supabase/migrations/20261111_v804_export_lese.sql \
  supabase/migrations/20261112_v807_export_execute.sql supabase/migrations/20261113_v808_namen_aehnlich.sql \
  supabase/migrations/20261114_v812_elternnamen.sql supabase/migrations/20261126_v978_namen_kontext.sql tests/sql/v978-namen-kontext.sql; do psql -d t -f $f; done
```

Erwartet: „Eltern von X“, „Xs Mama“, „X’ Papa“ mit unbekanntem X ergeben 3; bekanntes Kind wird ersetzt und nicht gemeldet (0);
„Eltern von Kindern“, „von Anfang“, „Mutter von Charles“ bleiben stumm (0); ohne Zusammenhang kein Verdacht (0); `namen_verdacht`
meldet den Eintrag mit 1; nach einer Schreibweise ohne Buchstaben steht „ein Kind“ und der Verdacht ist weg; die Leserolle liest,
`anon` nicht. v808 und v812 liefern mit v978 zeichengleich dasselbe wie ohne.

## v981 · Tee-Kannen

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v981-vorher.sql \
  && psql -d t -f supabase/migrations/20261127_v981_tee_kannen.sql && psql -d t -f tests/sql/v981-tee-kannen.sql
```

Erwartet: `anon` bekommt keinen Stand; Eltern lesen die Tabelle nicht direkt (0 Zeilen). Eltern A nehmen am laufenden Training
Kanne 1 (Training ohne Rückmeldung zählt als zugesagt), eine zweite Kanne und das Mitnehmen an einem späteren Termin scheitern.
Eltern B (Kind abgesagt) dürfen nicht mitnehmen, sehen Kanne 1 „unterwegs“ ohne Name und Datum und können sie weder bringen noch
austragen. Eltern C bekommen Kanne 1 nicht (false), aber Kanne 2; zum Spiel mit „unsicher“ und zum ausfallenden Training dürfen sie
sie nicht bringen. Eltern A bringen Kanne 1 zum Training übermorgen (doppelt = ein Tee-Eintrag), tragen aus (Eintrag weg), tragen
fürs Spiel ein; direktes Schreiben scheitert. Der Trainer sieht Namen und Termine, setzt Kanne 2 zurück; Eltern dürfen das nicht.
Hat das Spiel begonnen, ist Kanne 1 wieder frei. Neun Fehlermeldungen im Lauf sind gewollt.

## v1010 · Mitspieler-Namen ändern

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f supabase/migrations/20261117_v825_kinder_eltern_turnier.sql \
  && psql -d t -f supabase/migrations/20261207_v1010_mitspieler_name.sql && psql -d t -f tests/sql/v1010-mitspieler-name.sql
```

Erwartet: Eltern, `anon` und direktes UPDATE scheitern; leerer Name, 41 Zeichen und ein fehlender Eintrag scheitern
(sechs Fehler gewollt). Trainer setzt „Vorname K.“ – beide Selbst-Einträge desselben Elternteils ziehen mit, die Angaben
tragen Vorname / K; ein Gast-Eintrag ändert die Angaben nicht; „Anders B.“ ersetzt den Vornamen, der volle Nachname bleibt.

## v1013 · Fotoalbum 10 statt 6

```bash
createdb a && psql -d a -f tests/sql/supabase-attrappe.sql && psql -d a -f tests/sql/v1013-album-10.sql
```

Erwartet: zehn Fotos gehen hinein, das elfte scheitert mit „höchstens 10 Fotos“; ein fremder Pfad und eine fehlende
Datei scheitern weiter (drei Fehlermeldungen gewollt).
## v1015 · Name für den Adler

```bash
createdb n && psql -d n -f tests/sql/supabase-attrappe.sql && psql -d n -f tests/sql/v1015-adlername.sql
```

Erwartet: Eltern A legen zwei Vorschläge an; ein dritter, 21 Zeichen, ein fremdes Kind und eine abgelaufene Suche scheitern;
Ändern geht; das Kinder-Konto sieht und ändert die eigenen; Eltern B sehen die fremden nicht (0); der Trainer sieht alle drei.
Nach dem Start der Wahl scheitert Ändern, Löschen trifft nichts; Eltern legen keine Suche an; `anon` sieht nichts
(sechs Fehlermeldungen gewollt).
## v1016 · Video zum Termin

```bash
createdb v && psql -d v -f tests/sql/supabase-attrappe.sql && psql -d v -f tests/sql/v1016-termin-video.sql
```

Erwartet: Speicher „videos“ privat, 100 MB, nur MP4. Eltern legen kein Termin-Video an und laden keine Datei hoch;
ein falscher Pfad scheitert (drei Fehlermeldungen gewollt). Eltern sehen Termin-Video und Dateien, ein fremdes Konto
ohne Team und `anon` nichts.

## v1017 · Turnierraum im Chat

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v1017-turnier-raum.sql
```

(Die Probe baut die Rufe-Tabellen minimal nach und spielt die Migration selbst ein.) Erwartet: Räume für das Turnier in
5 Tagen und das „Alle“-Turnier in 3 Tagen entstehen (🏆, Klammerzusatz weg), Festival und Turnier in 20 Tagen nicht; der
leere Raum „Turnier 20.12.“ und der Raum des Turniers von vor 10 Tagen sind archiviert; ein zweiter Lauf legt nichts an.
Eltern A sehen den Turnierraum erst nach dem Senden; `rufe_turnier_mitglied` direkt und ein eigener Turnierraum scheitern;
Eltern B (Kind „nicht“) sehen ihn nicht und können nicht hineinschreiben; Eltern C sehen das „Alle“-Turnier wegen der
Zusage; das Trainerteam sieht beide; Mitglieder des Raums sind Trainer und Eltern A; den Push bekommt nur Eltern A;
nach Verschieben auf in 9 Tagen ist der Raum für Eltern A wieder zu.


## v1028 · Tee-Staffel

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v981-vorher.sql \
  && psql -d t -f supabase/migrations/20261127_v981_tee_kannen.sql && psql -d t -f tests/sql/v1028-vorher.sql \
  && psql -d t -f supabase/migrations/20261211_v1028_tee_staffel.sql && psql -d t -f tests/sql/v1028-tee-staffel.sql
```

Erwartet: Eltern A nehmen Kanne 1; das zweite Elternkonto derselben Familie sieht sie als „mein“, bekommt keine zweite Kanne und
bringt Kanne 1 zum Training übermorgen – dabei entsteht kein Helfer-Eintrag mehr, aber ein Staffel-Eintrag. Eltern C sehen
„kommt mit Tee“ (Termin-ID) ohne Namen und lesen das Log nicht. Umtragen aufs Spiel lässt genau einen Eintrag (Termin 12),
Austragen löscht ihn. Eltern dürfen nicht zuweisen; der Trainer weist Kanne 2 der Familie von Kind B zu (Eltern B sehen „mein“),
auch einem Kind ohne Elternkonto (Kanne bleibt belegt); ein unbekanntes Kind scheitert; „ist zurück“ macht sie frei. Hat das
Training begonnen, ist Kanne 1 frei und `helfer_uebersicht` zählt Kind A 1× Tee; fällt der Termin aus, 0. Drei Fehlermeldungen
im Lauf sind gewollt.

## v1029 · Einschleusung (Helfer-Ticker, Kinder-Skizzen, Galerie-Pfad, Kabinen-Code)

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v1029-einschleusung-vorher.sql \
  && psql -d t -f supabase/migrations/20261004_v751_kind_training.sql \
  && psql -d t -f supabase/migrations/20261212_v1029_einschleusung.sql \
  && psql -d t -f supabase/migrations/20261212_v1029_einschleusung.sql && psql -d t -f tests/sql/v1029-einschleusung.sql
```

(Die Migration läuft absichtlich zweimal – sie muss wiederholbar sein. `v1029-einschleusung-vorher.sql` legt `matchday`,
`ticker_events`, `kind_zeit_uebrig`, die alte `ticker_post`, die in keiner früheren Migration steht, und `kabine_config` mit den
Regeln vom 12.12.2026 an. Laufzeit etwa
15 s wegen der Pausen gegen die 2-Sekunden-Sperre.) Erwartet: vier gültige Kinder-Skizzen `t`, acht bösartige `f` (Text statt
Zahl, Markup im Kürzel, außerhalb des Bretts, fremde Steinart, fremde Form, Text im Strich, ein Teil ohne „art“, `toks` kein
Array); das Kindergerät schreibt die gültige Zeile, die bösartige scheitert an `kind_training_teile_ok` (`zeilen_kind` 1). Über
den Helfer-Link (`anon`) gehen Tor, Gegentor mit Apostroph und Minute „-1.“ (`t`); Entität, Markup, fremde Art und Markup in
der Minute werden abgelehnt (`f`), der geschlossene Ticker auch; am Ende 3 Zeilen, 0 gefährlich, 0 fremde Minute. In der
Galerie gehen zwei Pfade in der Form der App hinein, ein Pfad mit `');…` und einer im fremden Ordner scheitern an
`termin_media_pfad_ok` (2 Zeilen, 0, 0). Die Galerie schreibt ein Elternteil mit Kind und E-Mail im Ausweis – so gilt Abschnitt 5
auch im gemeinsamen Lauf mit der Speicher-Migration, deren `termin_media_insert` ein Mitglied verlangt. Den Kabinen-Code
(`kabine_config`) lesen Trainer 1 und Eltern 1, das gekoppelte Kindergerät, ein anonymes Konto ohne Kopplung und `anon` je 0.
Drei Fehlermeldungen im Lauf sind gewollt.

Gegenprobe ohne die v1029-Migration (die beiden Zeilen mit `20261212_v1029_einschleusung.sql` weglassen): alle acht bösartigen
Skizzen `t`, `zeilen_kind` 2, die vier Ablehnungen am Ticker `t` (7 Zeilen, 2 gefährlich, 1 fremde Minute), die Galerie nimmt
alle vier Pfade (4 Zeilen, 1 gefährlich, 1 fremder Ordner), das Kindergerät liest den Kabinen-Code (`kc_kindergeraet` 1); keine
Fehlermeldung. Die Migration steht in einer Transaktion: Verletzt eine Bestandszeile `termin_media_pfad_ok`, bleibt auch
`ticker_post` unverändert.

## v1029 · Rollen (Push-Rolle, Rufe-Moderation, termine nur für Mitglieder)

```bash
psql -d t -f tests/sql/supabase-attrappe.sql && psql -d t -f tests/sql/v1029-rollen-vorher.sql \
  && psql -d t -f supabase/migrations/20261212_v1029_rollen.sql && psql -d t -f supabase/migrations/20261212_v1029_rollen.sql \
  && psql -d t -f supabase/migrations/20261212_v1029_termine_angemeldet.sql \
  && psql -d t -f supabase/migrations/20261212_v1029_termine_angemeldet.sql && psql -d t -f tests/sql/v1029-rollen.sql
```

Reihenfolge wie in Produktion: zuerst `20261212_v1029_rollen.sql` (M10, M9 – sofort einspielbar), dann
`20261212_v1029_termine_angemeldet.sql` (M8 – live erst nach Merge und Auslieferung des Clients v1029). Beide laufen absichtlich
zweimal, jede steht in einer eigenen Transaktion. `v1029-rollen-vorher.sql` baut push_subscriptions, Rufe-Räume/-Stumm und termine
mit den Regeln nach, die am 12.12.2026 live standen (zugleich der Rückweg). Die Prüfdatei entscheidet selbst und bricht mit Exit 3
ab, sobald eine Zeile „FEHLER“ trägt.

Erwartet: 39 Zeilen „ok“ und „v1029: alle 39 Prüfungen grün“ (Exit 0). M10: Eltern und Trainer legen Abos an, die Rolle kommt aus
dem Profil (auch beim Upsert, beim Ändern und ohne user_id im Körper), Kindergerät, Konto ohne Kind und anon legen keins an, ein
Rollenwechsel zieht nach. M9: Moderator legt Räume an (auch mit Rückgabe), löscht und archiviert keine, schaltet keinen Trainer stumm
und höchstens 7 Tage; der Trainer ändert, legt an und löscht allgemeine Räume, Familienräume nicht, und schaltet länger stumm, nur
keine Trainerin. M8: anon liest 0 Termine ohne Fehler und hat keine Schreibrechte; Eltern und Kindergerät lesen 2, der Trainer 3;
ein anonymes Konto ohne Kopplung und ein Konto ohne Kind lesen 0 (termine_read prüft `sitzung_gueltig()`).

Gegenprobe ohne beide Migrationen: 19 rot (M10 8, M9 6, M8 5). Nur mit `20261212_v1029_rollen.sql`: genau die fünf M8-Zeilen rot.
Mit der Regel ohne `sitzung_gueltig()` (nur „to authenticated“): die beiden letzten M8-Zeilen rot, beide lesen 2.

## v1029 · Speicher-Regeln (S1, M11)

```bash
createdb s && psql -d s -f tests/sql/supabase-attrappe.sql && psql -d s -f tests/sql/v1029-speicher-vorher.sql \
  && psql -d s -f supabase/migrations/20261212_v1029_speicher.sql && psql -d s -f supabase/migrations/20261212_v1029_speicher.sql \
  && psql -d s -f tests/sql/v1029-speicher.sql
```

(Die Migration läuft absichtlich zweimal. `v1029-speicher-vorher.sql` schreibt die Regeln für termin_media, fundbuero und wappen
ab, die bis v1028 nur live standen, dazu die RPCs von Fundbüro, Börse und Galerie samt `*_roh`, und spielt v789 und v1016 ein.)
Erwartet: 128 Fälle, 0 FEHLER, keine Fehlermeldung im Lauf. Der Trainer sieht 3 Fotos, 2 Fundstücke, 2 Anhänge (samt
Trainermeeting), 2 Wappen und 1 Video und schreibt Wappen. Eltern A sehen dasselbe ohne den Anhang des Trainermeetings, laden in
Galerie und Fundbüro hoch und schreiben keine Wappen. Über die RPC-Wege sehen beide 1 Fundstück, 2 Galeriepfade und 1 Börse-Stück,
klären das Fundstück und reservieren das Börse-Stück – für Eltern unverändert gegenüber vorher. Das gekoppelte Kindergerät sieht
nur das Foto aus der veröffentlichten Nest-Ausgabe und das Video, kein Fundbüro, keine Börse, keinen Anhang, bekommt aus den RPCs
nichts und schreibt nichts. Ein entkoppeltes Kindergerät, ein anonymes Konto ohne Kopplung, ein fremdes Konto ohne Kind und `anon`
sehen nur die 2 Wappen und schreiben nichts. Der Bucket wappen nimmt kein SVG an und bleibt öffentlich.

Gegenprobe ohne die Migration (die beiden Zeilen mit `20261212_v1029_speicher.sql` weglassen): 57 FEHLER, davon 5 beim gekoppelten
Kindergerät auf den RPC-Wegen (Fundbüro-Liste 1, Galerie-Liste 2, Börse 1, klärt 1, reserviert 1). Mit
`20261212_v1029_termine_angemeldet.sql` (M8) davor oder danach eingespielt: ebenfalls 128 Fälle, 0 FEHLER – `ta_lesen` erbt
`termine_read` über die Unterabfrage, und M8 verlangt dort dieselbe Sitzung (`sitzung_gueltig()`), die `ta_lesen` selbst prüft.

## v1029 · Gemeinsamer Lauf (alle vier Migrationen in einer Datenbank)

```bash
createdb g && for f in tests/sql/supabase-attrappe.sql tests/sql/v1029-einschleusung-vorher.sql \
    supabase/migrations/20261004_v751_kind_training.sql tests/sql/v1029-rollen-vorher.sql tests/sql/v1029-speicher-vorher.sql \
    supabase/migrations/20261212_v1029_{einschleusung,einschleusung,rollen,rollen,speicher,speicher,termine_angemeldet,termine_angemeldet}.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d g -f $f || break; done
psql -X -d g -v ON_ERROR_ROLLBACK=on -c begin -f tests/sql/v1029-rollen.sql -c rollback
psql -X -d g -v ON_ERROR_ROLLBACK=on -c begin -f tests/sql/v1029-speicher.sql -c rollback
psql -X -d g -f tests/sql/v1029-einschleusung.sql
```

Reihenfolge der Migrationen wie live (Einschleusung, Rollen, Speicher, M8 – jede zweimal); die beiden `-vorher`-Dateien von
Rollen und Speicher dürfen in beliebiger Reihenfolge laufen. Rollen und Speicher laufen in einer Transaktion, die zurückgerollt
wird, weil sie dieselben Prüfkonten anlegen; die Einschleusung zuletzt ohne Transaktion (die 2-Sekunden-Sperre am Ticker braucht
eine laufende Uhr, `now()` steht in einer Transaktion still). Erwartet: alle Migrationen ohne Fehler; „alle 39 Prüfungen grün“;
128 Fälle, 0 FEHLER; Einschleusung wie oben (drei gewollte Fehlermeldungen, Galerie 2/0/0, Kabinen-Code 1/1/0/0/0).

## v1032 · „Wie war's?“ mit Ziel, eigene Tee-Kanne zusätzlich

```bash
createdb t && for f in tests/sql/supabase-attrappe.sql tests/sql/v981-vorher.sql supabase/migrations/20261127_v981_tee_kannen.sql \
    tests/sql/v1028-vorher.sql supabase/migrations/20261211_v1028_tee_staffel.sql tests/sql/v1032-vorher.sql \
    supabase/migrations/20261213_v1032_wiewars_tee.sql supabase/migrations/20261213_v1032_wiewars_tee.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d t -f $f || break; done
psql -X -d t -f tests/sql/v1032-wiewars-tee.sql
```

Erwartet: Der Rückblick behält `themen` (5) und liefert `uebungen` in Planfolge ohne Doppelte, höchstens vier
(„Übung Lang | Übung Kurz | Übung Fremd | Übung Vier“); Ziel „Schnell umschalten lernen.“ (erster Satz unter ZIEL), sonst die
Kurzfassung, ohne Eintrag `null`. `_uebung_ziel` ist für Eltern nicht aufrufbar. Eigene Kanne: Eltern A tragen ein (1, mein),
doppelt bleibt 1; Eltern B sehen 1, tragen ein (2) und wieder aus (1); die Tabelle liest nur der Trainer (0). Abgesagter Termin,
fremdes Konto ohne Kind: Fehler; anonym: Stand `null`. `helfer_uebersicht` zählt die eigene Kanne zum gelaufenen Training
(Kind A 1, Kind B 0). Vier Fehlermeldungen im Lauf sind gewollt. Gegenprobe ohne Migration: `uebungen` leer, Funktionen fehlen.

## v1033 · Tee-Kanne bei Absage austragen

```bash
createdb t && for f in tests/sql/supabase-attrappe.sql tests/sql/v981-vorher.sql supabase/migrations/20261127_v981_tee_kannen.sql \
    tests/sql/v1028-vorher.sql supabase/migrations/20261211_v1028_tee_staffel.sql \
    supabase/migrations/20261213_v1033_tee_absage.sql supabase/migrations/20261213_v1033_tee_absage.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d t -f $f || break; done
psql -X -d t -f tests/sql/v1033-tee-absage.sql
```

Erwartet: Absage von Kind A trägt Kanne 1 aus (Termin leer, Staffel-Eintrag weg), Kanne 2 bleibt; „unsicher“ ändert nichts,
„krank“ trägt Kanne 2 aus; nach Beginn des Termins ändert eine Absage nichts. Gegenprobe ohne Migration: beide Kannen bleiben
eingetragen.

## v1034 · Tee-Kanne vormerken

```bash
createdb t && for f in tests/sql/supabase-attrappe.sql tests/sql/v981-vorher.sql supabase/migrations/20261127_v981_tee_kannen.sql \
    tests/sql/v1028-vorher.sql supabase/migrations/20261211_v1028_tee_staffel.sql supabase/migrations/20261213_v1033_tee_absage.sql \
    tests/sql/v1034-vorher.sql supabase/migrations/20261214_v1034_tee_vormerken.sql supabase/migrations/20261214_v1034_tee_vormerken.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d t -f $f || break; done
psql -X -d t -f tests/sql/v1034-tee-vormerken.sql
```

Erwartet: Familie A merkt vor (1, mein, Kanne 1), doppelt bleibt 1; Familie C mit Kanne darf nicht; Familie B merkt vor (2, ohne
Kanne); Familie D: voll; die Tabelle liest nur der Trainer (0). Absage von Kind B löscht die Vormerkung (1). Vor Beginn keine
Zuteilung (0); mit Beginn bekommt Familie A Kanne 1 (Stand „zugeteilt“, Kanne 1), Familie D nimmt Kanne 2 am Platz. Die
Cron-Funktion läuft ohne Fehler. Drei Fehlermeldungen sind gewollt. Gegenprobe ohne Migration: Funktionen fehlen.

## v1035 · Links am Termin

```bash
createdb t && for f in tests/sql/supabase-attrappe.sql supabase/migrations/20261214_v1035_termin_link.sql \
    supabase/migrations/20261214_v1035_termin_link.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d t -f $f || break; done
psql -X -d t -f tests/sql/v1035-termin-link.sql
```

Erwartet: Der Trainer legt zwei Links an (Titel ohne Leerzeichen am Rand); `http://`, `javascript:` und eine Adresse mit
Leerzeichen scheitern; der dritte Link geht, der vierte scheitert („hoechstens drei links“); der Trainer sieht 3. Eltern
sehen 3 (Titel „Spielplan online“), dürfen nicht anlegen (RLS), nicht ändern (kein Recht) und löschen nichts (0 Zeilen).
Anonymes und fremdes Konto sehen 0, `anon` hat kein Recht. Mit dem Termin verschwinden die Links (0). Sieben
Fehlermeldungen sind gewollt. Gegenprobe ohne Migration: die Tabelle fehlt.
