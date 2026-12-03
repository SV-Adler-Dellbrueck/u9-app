/* Export der Bilder für die C-Lizenz-Abschlussleistung 7.1 („Zwei-Seiten-Spiel 3+1 – Torwart öffnet die freie Seite“):
   zwei gleichwertige Bilder als SVG und PNG mit Legende (bildEins: true → -bild-1 und -bild-2) und die ganze Übung als
   animiertes GIF – dieselbe Animation wie „Abspielen“ im großen Fenster der App. Das Skript aus dem Paket
   Lehrgangsskizzen wird benutzt, nicht kopiert.

   Die Bilder gehören ins PRIVATE Repo (`Projektgedaechtnis/skizzen/aufgabe-c-7-1/`), weil die Abgabe personenbezogen
   ist; im öffentlichen Repo bleibt nur die Beschreibung, aus der sie jederzeit neu entstehen.

   Voraussetzung: das private Repo ist nach `.wissen/` geklont (siehe CLAUDE.md).
   Aufruf aus dem Projektordner:
     node doku/auftrag-lehrgang-c-7-1/export-skizzen.js */
const fs = require("fs"), path = require("path");
const exportSkizzen = require("../auftrag-lehrgangsskizzen/export-skizzen.js");
const { exportAnimation } = exportSkizzen;

const AUS = path.join(process.cwd(), ".wissen/Projektgedaechtnis/skizzen/aufgabe-c-7-1");
const MUSTER = /^Zwei-Seiten-Spiel 3\+1 – Torwart öffnet die freie Seite$/;
const SLUG = "zwei-seiten-spiel-3plus1";

if (!fs.existsSync(path.join(process.cwd(), ".wissen/Projektgedaechtnis"))) {
  console.error("Das private Repo ist nicht geklont. Aus dem Projektordner:\n"
    + "  git clone https://github.com/SV-Adler-Dellbrueck/adler-u9-wissen.git .wissen");
  process.exit(1);
}
fs.mkdirSync(AUS, { recursive: true });

(async () => {
  await exportSkizzen({ aus: AUS, auswahl: [{ muster: MUSTER, slug: SLUG }], bildEins: true });
  await exportAnimation({ aus: AUS, muster: MUSTER, slug: SLUG });
})();
