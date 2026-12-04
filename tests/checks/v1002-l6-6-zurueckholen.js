/* v1002 · Vorlage L6-6 „Zurückholen – schnell hin, langsam davor“ (Charles 04.12.2026, Auftrag adler-u9-wissen/eingang/uebungen/
   2026-12-04-l6-6-abwehr.md; Grundlage DFB-Trainingsdialog 10 „Abwehrverhalten“, auf U9 und den Käfig umgebaut).
   Ein fertiges Trainingspaket: drei Stationen, drei Durchgänge (frei, eng, offen), Skalierung 8/10/12/14.
   a) Bibliothek: die drei Übungen wie im Auftrag (Inhalt wörtlich; ablauf_lang mit den zwölf Überschriften je auf eigener Zeile;
      Skizzen-Koordinaten nach dem Export nachgeschoben), Stand mindestens 2026-12-04-1, kat pressing
   b) _euPruefung und _eiSkizzeFehler ohne Befund; Spieler ≥ 24 auseinander; nichts liegt auf der Bildunterschrift; Station C hat
      im Feld Teller, kein Hütchen (Material: 4 Markierungsteller)
   c) Vorlage: _evPruefung ohne Befund, Netto-Hinweis leer (38 von 52 = 73 %), Labels eindeutig, Skalierung 8/10/12/14, drei Stationen
      je Hauptteil, Abschluss freies Spiel mit der Übung im Label, Ordnung 2 gegen 2, Tag halle; Leitfrage 6 in der Folge
      L6-1 → L6-2 → L6-6 → L6-4 → L6-3 → L6-5 (Beschluss 19.11.: Stationen 1 gegen 1 vor FUNiño vor 3+1 vor Kombination)
   d) „Vorlage übernehmen“: L6-6 steht unter Leitfrage 6; die Vorschau zeigt 8, 10, 12 und 14 Kinder
   e) Übernehmen mit drei Feldtrainern: drei Hauptteile mit je drei Feldern A, B, C */
"use strict";
const fs = require("fs"), path = require("path");
const KOEPFE = ["ZIEL", "KURZBESCHREIBUNG", "AUFBAU", "ABLAUF", "REGELN", "COACHING-ASPEKTE", "ESKALATIONSSTUFEN", "ZUSATZREGELN", "VORTEILE", "NACHTEILE", "TYPISCHE FEHLERBILDER", "WORAUF ACHTEN"];
const NAMEN = ["Duelle auf vier Minitore – frontal und seitlich", "2 gegen 2 – die Verteidiger starten mit dem Pass", "1 gegen 1 – Ball erobert, über die Linie"];
const VNAME = "L6-6 Zurückholen – schnell hin, langsam davor";
module.exports = async function (h) {
  const titel = "v1002 L6-6 Zurückholen: drei Stationen, drei Durchgänge, Skalierung 8/10/12/14";
  const probleme = [], zeilen = [];
  const lies = f => JSON.parse(fs.readFileSync(path.join(h.REPO, f), "utf8"));
  const bib = lies("uebungen/bibliothek.json"), vor = lies("uebungen/vorlagen.json");
  const U = NAMEN.map(n => bib.uebungen.find(u => u.name === n));
  const v = vor.vorlagen.find(x => x.name === VNAME);
  if (U.some(u => !u) || !v) return h.ergebnis(titel, false, ["Übungen oder Vorlage fehlen (Stand vor v1002)"]);
  // a)
  const aF = [];
  if (String(bib.stand) < "2026-12-04-1" || String(vor.stand) < "2026-12-04-1") aF.push(`Stand ${bib.stand} / ${vor.stand}`);
  U.forEach(u => {
    const zl = String(u.ablauf_lang).split("\n"), pos = KOEPFE.map(k => zl.indexOf(k));
    if (pos.some(p => p < 0) || pos.some((p, i) => i && p < pos[i - 1])) aF.push(`${u.name}: Überschriften`);
    if (u.kat !== "pressing" || u.kurz.length > 80 || u.ablauf.length > 1000) aF.push(`${u.name}: kat/kurz/ablauf`);
    if (/Finn|Bruce/.test(JSON.stringify(u))) aF.push(`${u.name}: Name im Text`);
  });
  if (aF.length) probleme.push("a) " + aF.join(" · "));
  else zeilen.push(`a) drei Übungen, zwölf Überschriften je Zeile, Stand ${bib.stand}`);
  // b) Skizzen statisch
  const bF = [];
  U.forEach((u, i) => {
    const sk = u.skizze, s = sk.s || [];
    s.forEach((a, x) => s.forEach((b, y) => { if (y > x && Math.hypot(a[0] - b[0], a[1] - b[1]) < 24) bF.push(`${"ABC"[i]}: ${a[3]}/${b[3]} zu eng`); }));
    const objekte = [...(sk.s || []), ...(sk.h || []), ...(sk.ger || [])];
    objekte.forEach(o => { if (o[1] > 162 && Math.abs(o[0] - 140) < 95) bF.push(`${"ABC"[i]}: ${o[3] || o[2]} bei y ${o[1]} auf der Bildunterschrift`); });
  });
  const c = U[2].skizze, z = c.z[0], imFeld = p => p[0] > z[0] && p[0] < z[0] + z[2] && p[1] > z[1] && p[1] < z[1] + z[3];
  if ((c.h || []).some(imFeld) || (c.ger || []).filter(g => g[2] === "teller").length !== 4) bF.push("C: Hütchen im Feld oder nicht vier Teller");
  // Browser
  const custom = bib.uebungen.map((u, i) => ({ ...u, id: 7000 + i, custom: true }));
  const rows = vor.vorlagen.map((x, i) => ({ ...x, id: 600 + i }));
  const vid = 600 + vor.vorlagen.indexOf(v);
  const datum = h.tagePlusOhneMontag ? h.tagePlusOhneMontag(5) : h.tagePlus(5);
  let gespeichert = null;
  const s = await h.starten({ hoehe: 2400, warten: 500, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), trainingsformen: custom, trainingsvorlagen: rows,
    termine: [{ id: 91, datum, typ: "training", trainer_status: { Charles: "ja", Peter: "ja", Kenneth: "ja" } }],
    trainingsplan: (u, req) => {
      if (req.method() === "POST") { try { gespeichert = JSON.parse(req.postData() || "null"); } catch (e) {} return { status: 201, body: "[]" }; }
      if (!gespeichert) return [];
      if (/select=slots/.test(u.search)) return [{ slots: gespeichert.slots || [] }];
      if (/select=plan/.test(u.search)) return [{ plan: gespeichert.plan || [] }];
      return [gespeichert];
    } }) });
  await h.sichtbarMachen(s.page, "#tp-timeline");
  const r = await s.page.evaluate(async ({ datum, uebRoh, vorRoh, namen, vid, vname }) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && (typeof _euPruefung !== "function" || typeof vorlageUebernehmenOpen !== "function"); i++) await w(100);
    if (typeof loadCustomForms === "function") await loadCustomForms();
    for (let i = 0; i < 40 && !(typeof _eiFormIndex === "function" && namen.every(n => _eiFormIndex(n) >= 0) && _eiFormIndex("Warm up Adler") >= 0); i++) await w(150);
    const o = {};
    o.eu = _euPruefung(uebRoh).fehler;
    o.sk = JSON.parse(uebRoh).uebungen.flatMap(u => _eiSkizzeFehler(u.skizze));
    o.matC = skzMaterial(JSON.parse(uebRoh).uebungen[2].skizze).map(x => `${x.anzahl} ${x.was}`);
    o.ev = _evPruefung(vorRoh).fehler;
    const v = JSON.parse(vorRoh).vorlagen[0];
    o.netto = _evNettoHinweis(v); o.brutto = _evSpielformSumme(v.bloecke);
    // d) Fenster
    await loadKader();
    if (typeof vorlagenLaden === "function") await vorlagenLaden();
    const feld = document.getElementById("tp-date");
    if (feld && ![...feld.options].some(x => x.value === datum)) feld.add(new Option(datum, datum));
    if (feld) feld.value = datum;
    await vorlageUebernehmenOpen(); await w(200);
    vuSucheSetzen("L6-6"); await w(100);
    const box = document.getElementById("vu-inhalt");
    o.fenster = txt(box);
    const karte = [...box.querySelectorAll("button")].find(b => /vuWaehlen/.test(b.getAttribute("onclick") || "") && /L6-6/.test(b.textContent));
    o.karte = !!karte;
    if (karte) { karte.click(); await w(200); }
    o.vorschau = txt(document.getElementById("vu-inhalt"));
    vorlageUebernehmenClose();
    // e) Übernehmen bei drei Feldtrainern
    _vuAuswahl = vid;
    await tpTrainerRsvpLaden(datum);
    o.trainer = tpGetCheckedTrainers().length;
    await vorlageUebernehmenSetzen(); await w(500);
    o.slots = tpSlots.map((x, i) => ({ label: x.label, typ: x.typ, felder: [...document.querySelectorAll(`.tp-form-sel[id^="tp-form-${i}-"]`)].map(e => e.value) }));
    return o;
  }, { datum, uebRoh: JSON.stringify({ schema: "adler-uebungen/1", uebungen: U }), vorRoh: JSON.stringify({ schema: "adler-vorlagen/1", vorlagen: [v] }), namen: NAMEN, vid, vname: VNAME });
  const fe = s.fehler(); await s.schliessen();
  if (r.eu.length || r.sk.length) bF.push("Prüfung: " + r.eu.concat(r.sk).join(" | "));
  if (!r.matC.includes("4 Markierungsteller")) bF.push("C Material: " + r.matC.join(", "));
  if (bF.length) probleme.push("b) " + bF.join(" · "));
  else zeilen.push(`b) _euPruefung und _eiSkizzeFehler ohne Befund, Spieler ≥ 24, Unterschrift frei; C: ${r.matC.join(", ")}`);
  // c)
  const cF = [];
  if (r.ev.length) cF.push(r.ev.join(" | "));
  if (r.netto || r.brutto !== 52 || v.netto_spielform_min !== 38) cF.push(`Netto „${r.netto}“, brutto ${r.brutto}`);
  const labels = v.bloecke.map(b => b.label);
  if (new Set(labels).size !== labels.length) cF.push("Labels doppelt");
  if (Object.keys(v.skalierung).sort((a, b) => a - b).join("/") !== "8/10/12/14") cF.push("Skalierung " + Object.keys(v.skalierung));
  const haupt = v.bloecke.filter(b => b.typ === "spielform");
  if (haupt.length !== 3 || haupt.some(b => (b.stationen || []).map(x => x.uebung_name).join("|") !== NAMEN.join("|"))) cF.push("Stationen je Hauptteil");
  const ab = v.bloecke.find(b => b.typ === "abschluss");
  if (!ab || ab.uebung_name || !/3 gegen 3 auf vier Minitore/.test(ab.label)) cF.push("Abschluss");
  if (v.ordnung !== "2 gegen 2" || String(v.tags) !== "halle" || v.folge_nr !== 3) cF.push(`Ordnung/Tag/Folge ${v.ordnung}/${v.tags}/${v.folge_nr}`);
  const folge = vor.vorlagen.filter(x => x.leitfrage === v.leitfrage).sort((a, b) => a.folge_nr - b.folge_nr).map(x => x.name.split(" ")[0]).join("→");
  if (folge !== "L6-1→L6-2→L6-6→L6-4→L6-3→L6-5") cF.push("Folge " + folge);
  if (cF.length) probleme.push("c) " + cF.join(" · "));
  else zeilen.push(`c) Vorlage ohne Befund, netto 38/52 = 73 %, Skalierung 8/10/12/14, Leitfrage 6: ${folge}`);
  // d)
  const vs = r.vorschau || "";
  if (!r.karte || !/Wie hole ich mir den Ball zurück/.test(r.fenster) || ![8, 10, 12, 14].every(n => new RegExp("\\b" + n + "\\b").test(vs)) || !/Duelle auf vier Minitore/.test(vs))
    probleme.push("d) " + JSON.stringify({ karte: r.karte, fenster: r.fenster.slice(0, 160), vorschau: vs.slice(0, 300) }));
  else zeilen.push("d) „Vorlage übernehmen“: L6-6 unter Leitfrage 6, Vorschau mit 8/10/12/14 Kindern und den Stationen");
  // e)
  const hs = r.slots.filter(x => /Hauptteil/.test(x.label));
  const fe3 = hs.map(x => x.felder);
  if (r.trainer !== 3 || hs.length !== 3 || fe3.some(f => f.length !== 3 || f.some(x => !x) || new Set(f).size !== 3))
    probleme.push("e) " + JSON.stringify({ trainer: r.trainer, slots: r.slots.map(x => [x.label.slice(0, 30), x.felder.length]) }));
  else zeilen.push(`e) Übernommen mit drei Feldtrainern: ${hs.length} Hauptteile mit je drei Feldern (A, B, C)`);
  const f = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
