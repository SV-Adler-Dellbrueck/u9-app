#!/usr/bin/env node
/* Weihnachtsvideo U9 I – Zahlen für die Elternszene „Zahlen“ aus der App-Datenbank lesen (nicht hartkodieren).
 *
 * Schreibt weihnachtsvideo/zahlen.json (Ordner in .gitignore) mit Abrufdatum, Zeitraum und den vier Zahlen:
 *   Trainings und Turniere/Festivals, die stattgefunden haben (termine, platz_status ≠ „abgesagt“, im Zeitraum),
 *   Trainingsformen (trainingsformen) und Trainingsvorlagen (trainingsvorlagen) im Bestand.
 * Nur Anzahlen, keine Namen, keine Zeilen.
 *
 * Vor dem Render gleicht Charles die Zahlen ab. Erst wenn er zustimmt, wird die Datei mit
 *   node tools/weihnachtsvideo/zahlen.mjs --abgeglichen
 * markiert (setzt "abgeglichen" auf das heutige Datum, Zahlen bleiben unverändert). render.mjs rendert die Szene
 * „Zahlen“ ohne diese Marke nicht (außer im Probelauf).
 *
 * Aufruf:
 *   node tools/weihnachtsvideo/zahlen.mjs [--von 2026-08-31] [--bis JJJJ-MM-TT]   lesen und schreiben (bis: Standard heute)
 *   node tools/weihnachtsvideo/zahlen.mjs --sql                                    nur die Abfrage zeigen (zum Nachprüfen)
 *   node tools/weihnachtsvideo/zahlen.mjs --abgeglichen                            Abgleich mit Charles vermerken
 *
 * Datenbankzugang: über die Supabase-Verwaltungsschnittstelle mit curl (in der Cloud-Sitzung von Claude Code
 * eingerichtet; sonst SUPABASE_ACCESS_TOKEN setzen). Lesend, nur diese eine Abfrage.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HIER = path.dirname(fileURLToPath(import.meta.url));
const WURZEL = path.resolve(HIER, "..", "..");
const args = process.argv.slice(2);
const wert = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const ORDNER = path.resolve(wert("--ordner") || path.join(WURZEL, "weihnachtsvideo"));
const DATEI = path.join(ORDNER, "zahlen.json");
const PROJEKT = "wgbcibqcqidudoksfkcv";
const tag = d => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const VON = wert("--von") || "2026-08-31", BIS = wert("--bis") || tag(new Date());
if (![VON, BIS].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d))) { console.error("Datum bitte als JJJJ-MM-TT"); process.exit(2); }

if (args.includes("--abgeglichen")) {
  if (!fs.existsSync(DATEI)) { console.error("zahlen.json fehlt – erst ohne --abgeglichen aufrufen"); process.exit(2); }
  const z = JSON.parse(fs.readFileSync(DATEI, "utf8"));
  z.abgeglichen = tag(new Date());
  fs.writeFileSync(DATEI, JSON.stringify(z, null, 1) + "\n");
  console.log(`Abgleich vermerkt (${z.abgeglichen}): ` + z.zahlen.map(x => `${x.wert} ${x.label}`).join(" · "));
  process.exit(0);
}

/* termine.datum ist Text (JJJJ-MM-TT), deshalb Textvergleich. Werte sind oben auf das Datumsformat geprüft. */
const SQL = `select
  (select count(*) from public.termine where typ = 'training' and coalesce(platz_status,'') <> 'abgesagt' and datum between '${VON}' and '${BIS}') as trainings,
  (select count(*) from public.termine where typ = 'turnier'  and coalesce(platz_status,'') <> 'abgesagt' and datum between '${VON}' and '${BIS}') as turniere,
  (select count(*) from public.trainingsformen) as trainingsformen,
  (select count(*) from public.trainingsvorlagen) as trainingsvorlagen`;
if (args.includes("--sql")) { console.log(SQL); process.exit(0); }

const kopf = ["-H", "Content-Type: application/json"];
if (process.env.SUPABASE_ACCESS_TOKEN) kopf.push("-H", "Authorization: Bearer " + process.env.SUPABASE_ACCESS_TOKEN);
let antwort;
try {
  antwort = JSON.parse(execFileSync("curl", ["-sS", "-X", "POST", `https://api.supabase.com/v1/projects/${PROJEKT}/database/query`, ...kopf, "-d", JSON.stringify({ query: SQL })], { encoding: "utf8" }));
} catch (e) { console.error("Datenbank nicht erreichbar: " + e.message.split("\n")[0]); process.exit(3); }
if (!Array.isArray(antwort) || !antwort[0]) { console.error("Unerwartete Antwort: " + JSON.stringify(antwort).slice(0, 300)); process.exit(3); }
const r = antwort[0];
const z = {
  abgerufen: new Date().toISOString(),
  zeitraum: { von: VON, bis: BIS },
  quelle: "App-Datenbank: termine (stattgefunden = nicht abgesagt), trainingsformen, trainingsvorlagen",
  zahlen: [
    { schluessel: "trainings", wert: Number(r.trainings), label: "Trainings" },
    { schluessel: "turniere", wert: Number(r.turniere), label: "Turniere und Festivals" },
    { schluessel: "trainingsformen", wert: Number(r.trainingsformen), label: "Trainingsformen" },
    { schluessel: "trainingsvorlagen", wert: Number(r.trainingsvorlagen), label: "Trainingsvorlagen" }
  ],
  abgeglichen: null
};
fs.mkdirSync(ORDNER, { recursive: true });
/* Ein früherer Abgleich gilt nur, solange die Zahlen gleich bleiben. */
if (fs.existsSync(DATEI)) {
  const alt = JSON.parse(fs.readFileSync(DATEI, "utf8"));
  if (alt.abgeglichen && JSON.stringify(alt.zahlen) === JSON.stringify(z.zahlen) && JSON.stringify(alt.zeitraum) === JSON.stringify(z.zeitraum)) z.abgeglichen = alt.abgeglichen;
  else if (alt.abgeglichen) console.log("Hinweis: Zahlen oder Zeitraum haben sich geändert – der frühere Abgleich gilt nicht mehr.");
}
fs.writeFileSync(DATEI, JSON.stringify(z, null, 1) + "\n");
console.log(`zahlen.json (${VON} bis ${BIS}, abgerufen ${tag(new Date())}): ` + z.zahlen.map(x => `${x.wert} ${x.label}`).join(" · "));
console.log(z.abgeglichen ? `Abgeglichen am ${z.abgeglichen}.` : "Noch nicht abgeglichen – vor dem Render mit Charles abgleichen, dann --abgeglichen.");
