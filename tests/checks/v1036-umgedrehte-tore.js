/* v1036 · Charles 14.12.2026: „Spielform auf einem FUNiño-Feld, wo die Tore in die andere Richtung zeigen … gezwungen, ums Tor herum
   zu dribbeln und den freien Mann zu suchen … 3 gegen 3, geht aber auch 4 gegen 4 oder 3 gegen 2 … Shot Clock, maximale
   Ballberührungen, Tore nach Doppelpass zählen doppelt … Eskalationsregeln.“
   a) genau ein Eintrag in uebungen/bibliothek.json im festen Schema (alle Felder, kurz ≤ 80, ablauf_lang mit allen zwölf
      Überschriften in Reihenfolge), Kategorie gültig
   b) Inhalt: Tore zeigen zur Grundlinie, Treffer nur von hinten; 3 gegen 3, 4 gegen 4, 3 gegen 2; Shot Clock, drei Ballkontakte,
      Doppelpass doppelt; „Zusatzregel“ statt „Provokationsregel“
   c) _euPruefung der ganzen Datei und _eiSkizzeFehler ohne Befund; die Skizze zeichnet vier Tore; Name nicht in data.js */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1036 Spielform „FUNiño mit umgedrehten Toren“ – Schema, Eskalation, Skizze";
  const NAME = "FUNiño mit umgedrehten Toren – ums Tor herum";
  const probleme = [], zeilen = [];
  const roh = fs.readFileSync(path.join(h.REPO, "uebungen/bibliothek.json"), "utf8");
  const bib = JSON.parse(roh);
  const u = (bib.uebungen || []).filter(x => x.name === NAME);
  if (u.length !== 1) return h.ergebnis(titel, false, [`„${NAME}“ ${u.length}× in der Bibliothek (Stand vor v1036?)`]);
  const e = u[0];
  const KOEPFE = ["ZIEL", "KURZBESCHREIBUNG", "AUFBAU", "ABLAUF", "REGELN", "COACHING-ASPEKTE", "ESKALATIONSSTUFEN", "ZUSATZREGELN", "VORTEILE", "NACHTEILE", "TYPISCHE FEHLERBILDER", "WORAUF ACHTEN"];
  const FELDER = ["name", "kat", "kurz", "spieler", "feld", "dauer", "diff", "ablauf", "coaching", "varianten", "ablauf_lang", "skizze"];
  const fehlt = FELDER.filter(f => e[f] == null || e[f] === "");
  const pos = KOEPFE.map(k => String(e.ablauf_lang).search(new RegExp("^" + k + "$", "m")));
  if (fehlt.length || String(e.kurz).length > 80 || pos.some(p => p < 0) || pos.some((p, i) => i && p < pos[i - 1]))
    probleme.push("a) " + JSON.stringify({ fehlt, kurz: String(e.kurz).length, pos }));
  else zeilen.push(`a) Schema vollständig, kurz ${String(e.kurz).length} Zeichen, zwölf Überschriften in Reihenfolge`);
  const text = [e.ablauf, e.varianten, e.ablauf_lang].join("\n");
  const muss = [/Öffnung zeigt zur (eigenen )?Grundlinie/, /nur von hinte?r? dem Tor|Tor nur von hinten/, /3 gegen 3/, /4 gegen 4/, /3 gegen 2/, /Shot Clock/, /drei Ballkontakte/, /Doppelpass zählt doppelt/];
  const fehlen = muss.filter(re => !re.test(text)).map(String);
  if (fehlen.length || /Provokationsregel/.test(text)) probleme.push("b) fehlt: " + fehlen.join(" "));
  else zeilen.push("b) Tore nach außen, Treffer nur von hinten, 3:3/4:4/3:2, Shot Clock, drei Kontakte, Doppelpass doppelt");
  const s = await h.starten({ warten: 1500, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async ([t, name]) => {
    for (let i = 0; i < 60 && (typeof _euPruefung !== "function" || typeof _skz !== "function"); i++) await new Promise(x => setTimeout(x, 100));
    const x = JSON.parse(t).uebungen.find(y => y.name === name);
    const svg = _skz(x.skizze);
    return { fehler: _euPruefung(t).fehler, skizze: _eiSkizzeFehler(x.skizze), tore: (svg.match(/<rect /g) || []).length - 3,
      inData: (typeof TRAININGSFORMEN !== "undefined" ? TRAININGSFORMEN : []).some(f => f && String(f.name).toLowerCase() === name.toLowerCase()) };
  }, [roh, NAME]);
  const f = s.fehler(); await s.schliessen();
  if (r.fehler.length || r.skizze.length || r.tore !== 4 || r.inData || f.length) probleme.push("c) " + JSON.stringify({ r, konsole: f.slice(0, 2) }));
  else zeilen.push("c) _euPruefung und _eiSkizzeFehler ohne Befund, vier Tore gezeichnet, Name nicht in data.js");
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
