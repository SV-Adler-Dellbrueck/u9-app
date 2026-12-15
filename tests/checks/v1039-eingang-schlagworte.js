/* Tagebuch-Eingang (tools/tagebuch-eingang.mjs) · 15.12.2026: Ein Entwurf vom Projekt-Chat schrieb die Schlagworte als YAML-Liste
   „schlagworte: [Abwehrverhalten, …, Klatsch-Steil]“. Das Werkzeug trennte nur an Kommas – in der App standen „[Abwehrverhalten“
   und „Klatsch-Steil]“. Jetzt fallen die Klammern weg; die Form ohne Klammern bleibt gleich. */
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
module.exports = async function (h) {
  const titel = "Tagebuch-Eingang: Schlagworte als Liste mit Klammern";
  const ei = await import(pathToFileURL(path.join(h.REPO, "tools/tagebuch-eingang.mjs")).href);
  const md = s => `---\ndatum: 2026-12-03\nautor: Charles\nbaustein: spiel_spieler\nanlass: lehrgang\nschlagworte: ${s}\n---\n## Beobachtung\nText.\n`;
  const sql = s => { const r = ei.pruefe(md(s)); return r.fehler.length ? "FEHLER " + r.fehler.join() : ei.baueSql(r); };
  const a = sql("[Abwehrverhalten, 3 gegen 2, Klatsch-Steil]"), b = sql("Ruhe, Regeln");
  const ok = /array\['Abwehrverhalten', '3 gegen 2', 'Klatsch-Steil'\]/.test(a) && !/\[Abwehr|Steil\]'/.test(a) && /array\['Ruhe', 'Regeln'\]/.test(b);
  return h.ergebnis(titel, ok, ok ? ["Liste mit Klammern → drei saubere Schlagworte; Form ohne Klammern unverändert"] : [a.slice(-200), b.slice(-120)]);
};
