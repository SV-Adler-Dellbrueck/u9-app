/* v998 · C-Lizenz Abschlussleistung 7.1 (Charles 03.12.2026, Auftragspaket doku/auftrag-lehrgang-c-7-1/, Stand fb9552e):
   „Zwei-Seiten-Spiel 3+1 – Torwart öffnet die freie Seite“ – 3+1 gegen 3+1 im U9-Format, 4-m-Korridor, Seitenwechsel nur per
   Pass oder über den Torwart, sechs Provokationsregeln, Shot Clock 15 s (schwerer 10 s), zwei Bilder. Drehtag 04.12.2026.
   a) Bibliothek trägt die Übung wörtlich wie nachtrag.json; Stand mindestens 2026-12-03-1; kat passspiel; kein „Lehrgang“ im Namen
   b) kurz ≤ 80 (76), ablauf ≤ 1.000 (972); zwölf Überschriften in ablauf_lang je auf eigener Zeile, in Reihenfolge
   c) Shot Clock überall 15 Sekunden; 10 Sekunden nur als schwerere Stufe; Ruf „Seite!“, „Wechsel!“ nur als „Nicht …“
   d) _euPruefung und _eiSkizzeFehler ohne Befund; zwei Bilder; Material 2 Jugendtore · 4 Hütchen · 10 Markierungsteller · 1 Ball
   e) beide Bilder: kein Spielerkreis näher als 24; in Bild 2 dieselben acht Spieler in gleicher Reihenfolge, Farbe, Kürzel
   f) großes Fenster: „Abspielen“ läuft von Bild 1 bis Bild 2 und hält dort an */
"use strict";
const fs = require("fs"), path = require("path");
const KOEPFE = ["ZIEL", "KURZBESCHREIBUNG", "AUFBAU", "ABLAUF", "REGELN", "COACHING-ASPEKTE", "ESKALATIONSSTUFEN", "ZUSATZREGELN", "VORTEILE", "NACHTEILE", "TYPISCHE FEHLERBILDER", "WORAUF ACHTEN"];
const NAME = "Zwei-Seiten-Spiel 3+1 – Torwart öffnet die freie Seite";
module.exports = async function (h) {
  const titel = "v998 C-7.1: Zwei-Seiten-Spiel 3+1 – Korridor, Torwart, Shot Clock 15 s, zwei Bilder";
  const probleme = [], zeilen = [];
  const roh = fs.readFileSync(path.join(h.REPO, "doku/auftrag-lehrgang-c-7-1/nachtrag.json"), "utf8");
  const nt = JSON.parse(roh).uebungen[0];
  const bib = JSON.parse(fs.readFileSync(path.join(h.REPO, "uebungen/bibliothek.json"), "utf8"));
  const u = bib.uebungen.find(x => x.name === NAME);
  if (!u) return h.ergebnis(titel, false, ["Übung fehlt in der Bibliothek (Stand vor v998)"]);
  // a)
  const norm = x => JSON.stringify(x, Object.keys(x).sort());
  const vorA = probleme.length;
  if (norm(u) !== norm(nt) || JSON.stringify(u.skizze) !== JSON.stringify(nt.skizze)) probleme.push("a) Bibliothek weicht von nachtrag.json ab");
  if (String(bib.stand) < "2026-12-03-1") probleme.push(`a) Stand „${bib.stand}“ nicht hochgesetzt`);
  if (u.kat !== "passspiel" || /Lehrgang/.test(u.name)) probleme.push(`a) kat ${u.kat} / Name „${u.name}“`);
  if (probleme.length === vorA) zeilen.push(`a) wörtlich wie nachtrag.json, Stand ${bib.stand}, Passspiel`);
  // b)
  const zl = String(u.ablauf_lang || "").split("\n"), pos = KOEPFE.map(k => zl.indexOf(k));
  if (u.kurz.length > 80 || u.ablauf.length > 1000) probleme.push(`b) kurz ${u.kurz.length}, ablauf ${u.ablauf.length}`);
  if (pos.some(p => p < 0) || pos.some((p, i) => i && p < pos[i - 1])) probleme.push("b) Überschriften fehlen oder stehen nicht in Reihenfolge: " + KOEPFE.filter((k, i) => pos[i] < 0).join(", "));
  else zeilen.push(`b) kurz ${u.kurz.length}, ablauf ${u.ablauf.length}, zwölf Überschriften je auf eigener Zeile`);
  // c)
  const text = ["kurz", "ablauf", "ablauf_lang", "varianten", "coaching"].map(k => String(u[k] || "")).join("\n");
  const fuenfzehn = (text.match(/15 Sekunden/g) || []).length;
  const zehn = [...text.matchAll(/10 Sekunden/g)].map(m => text.slice(Math.max(0, m.index - 60), m.index));
  const zehnFalsch = zehn.filter(v => !/schwerer/i.test(v));
  const andereZeit = text.match(/Shot Clock[^.\n]{0,40}?\b(?!15 |10 )\d+ Sekunden/g) || [];
  const wechsel = [...text.matchAll(/„Wechsel!“/g)].map(m => text.slice(Math.max(0, m.index - 6), m.index));
  if (!fuenfzehn || zehnFalsch.length || andereZeit.length || !/„Seite!“/.test(text) || wechsel.some(v => !/Nicht\s*$/.test(v)))
    probleme.push("c) " + JSON.stringify({ fuenfzehn, zehnFalsch, andereZeit, wechsel }));
  else zeilen.push(`c) Shot Clock ${fuenfzehn}× 15 s, 10 s nur „schwerer“ (${zehn.length}×), Ruf „Seite!“`);
  // e) Abstände und gleiche Spieler
  const sk = u.skizze, b2 = Object.assign({}, sk, (sk.schritte || [])[0] || {});
  const eng = s => { let m = 1e9; s.forEach((a, i) => s.forEach((b, j) => { if (j > i) m = Math.min(m, Math.hypot(a[0] - b[0], a[1] - b[1])); })); return m; };
  const gleich = (sk.s || []).length === 8 && (b2.s || []).length === 8 && sk.s.every((a, i) => b2.s[i][2] === a[2] && b2.s[i][3] === a[3]);
  if (eng(sk.s) < 24 || eng(b2.s) < 24 || !gleich) probleme.push(`e) engster Abstand ${eng(sk.s).toFixed(1)} / ${eng(b2.s).toFixed(1)}, gleiche Spieler ${gleich}`);
  else zeilen.push(`e) engster Abstand ${eng(sk.s).toFixed(1)} / ${eng(b2.s).toFixed(1)}, dieselben acht Spieler`);
  // d) und f) im Browser
  const s = await h.starten({ breite: 900, hoehe: 900, warten: 400, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async ({ roh, spec, name }) => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && (typeof _euPruefung !== "function" || typeof skzGrossZeigen !== "function"); i++) await w(100);
    for (let i = 0; i < 40 && !(typeof _eiFormIndex === "function" && _eiFormIndex("Warm up Adler") >= 0); i++) await w(150);
    const o = { eu: _euPruefung(roh).fehler, sk: _eiSkizzeFehler(spec), sk2: _eiSkizzeFehler(Object.assign({}, spec, spec.schritte[0], { schritte: undefined })),
      bilder: skzBildZahl(spec), mat: skzMaterial(spec).map(x => `${x.anzahl} ${x.was}`) };
    skzGrossZeigen(spec, "", name); await w(200);
    o.offen = !!_skzGr; o.start = _skzGr && _skzGr.bild;
    skzGrossAbspielen(); o.lauft = _skzGr && _skzGr.lauft;
    for (let i = 0; i < 100 && _skzGr && _skzGr.lauft; i++) await w(100);
    o.ende = _skzGr && _skzGr.bild; o.lauftNoch = _skzGr && _skzGr.lauft;
    return o;
  }, { roh, spec: u.skizze, name: u.name });
  const f = s.fehler(); await s.schliessen();
  const dFehler = r.eu.concat(r.sk, r.sk2);
  if (dFehler.length) probleme.push("d) " + dFehler.join(" · "));
  if (r.bilder !== 2 || r.mat.join(" · ") !== "2 Jugendtore · 4 Hütchen · 10 Markierungsteller · 1 Ball") probleme.push(`d) ${r.bilder} Bilder, Material ${r.mat.join(" · ")}`);
  else if (!dFehler.length) zeilen.push(`d) ohne Befund, 2 Bilder, Material ${r.mat.join(" · ")}`);
  if (!r.offen || r.start !== 0 || !r.lauft || r.ende !== 1 || r.lauftNoch) probleme.push("f) " + JSON.stringify(r));
  else zeilen.push("f) großes Fenster: Abspielen läuft von Bild 1 bis Bild 2 und hält an");
  const fk = f.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (fk.length) probleme.push("Konsole: " + fk.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
