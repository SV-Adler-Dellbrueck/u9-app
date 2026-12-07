/* v1011 · Trainingsturnier: Person namentlich ergänzen (Charles 07.12.2026, Kinder-Eltern-Turnier: „noch jemanden ergänzen
   pro Team namentlich“).
   a) Jede Teamkarte hat „Person ergänzen“ (mind. 44 px).
   b) Eltern-Team bekommt „👤 Name“, Kinder-Team „⭐ Name“; ein doppelter Name wird eindeutig („(2)“).
   c) Nach erneutem Öffnen (Aufräumen gegen den Kader) bleiben beide stehen.
   d) Ein Tipp auf „⭐ Name“ schiebt ins nächste KINDER-Team, „👤 Name“ ins nächste Eltern-Team.
   e) Der Code steht in md-adler-rufe.js, nicht in md-turnierplan.js (Budget v899). */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1011 Trainingsturnier: Person namentlich ins Team ergänzen";
  const probleme = [], zeilen = [];
  const datum = h.heute();
  const turnier = { plan: [], datum, modus: "duell", phase: "setup", runde: 9, anzahl: 2, budget: 30, felder: 2, quelle: "x", trainer: [], spielform: "funino", spielmodus: "duell", elternAnzahl: 2, eingestellt: true,
    teams: [{ name: "Eltern 1", eltern: true, fest: false, spieler: ["👤 Erwachsener A"] }, { name: "Eltern 2", eltern: true, fest: false, spieler: ["👤 Erwachsener B"] },
            { name: "Adler 1", fest: false, spieler: [1, 2, 3, 4, 5, 6, 7] }, { name: "Adler 2", fest: false, spieler: [8, 9, 10, 11, 12, 13, 14, 15] }] };
  const s = await h.starten({ breite: 390, hoehe: 844, warten: 2000,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termine: [], nominierungen: [], anwesenheit: [], periodisierung: [], trainingsbloecke: [], trainingsturnier: [{ data: turnier }] }) });
  await h.sichtbarMachen(s.page, "#main-app");
  const t = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    await loadKader();
    for (let i = 0; i < 80 && (typeof blitzOpen !== "function" || typeof blzPersonPlus !== "function"); i++) await w(100);
    localStorage.removeItem("adler_blitz");
    await blitzOpen(); await w(1200);
    const out = {};
    const knoepfe = [...document.querySelectorAll("#blitz-body button")].filter(b => /Person ergänzen/.test(b.textContent));
    out.knoepfe = knoepfe.length; out.hoehe = Math.min(...knoepfe.map(b => b.getBoundingClientRect().height));
    const eingeben = async (idx, name) => {
      const p = blzPersonPlus(idx); await w(200);
      const inp = document.querySelector("#frage-text-modal input, #frage-text-modal textarea"); inp.value = name; inp.dispatchEvent(new Event("input"));
      const ja = [...document.querySelectorAll("#frage-text-modal button")].find(b => /Ergänzen/.test(b.textContent)); ja.click(); await p; await w(200);
    };
    await eingeben(0, "  Gast   Erwachsener ");
    await eingeben(2, "Gast Kind");
    await eingeben(3, "Gast Kind");
    out.e1 = BLZ.teams[0].spieler.slice(); out.k1 = BLZ.teams[2].spieler.slice(); out.k2 = BLZ.teams[3].spieler.slice();
    // erneut öffnen: Aufräumen gegen den Kader
    document.getElementById("blitz-modal")?.remove(); await blitzOpen(); await w(800);
    out.nachOeffnen = BLZ.teams.flatMap(x => x.spieler).filter(n => typeof n === "string" && /^(👤|⭐) Gast/.test(n));
    blzCycle("⭐ Gast Kind"); out.sternNach = BLZ.teams.findIndex(x => x.spieler.indexOf("⭐ Gast Kind") >= 0);
    blzCycle("👤 Gast Erwachsener"); out.elternNach = BLZ.teams.findIndex(x => x.spieler.indexOf("👤 Gast Erwachsener") >= 0);
    return out;
  });
  const f = s.fehler(); await s.schliessen();
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  if (t.knoepfe !== 4 || t.hoehe < 44) probleme.push("a) " + JSON.stringify({ k: t.knoepfe, h: t.hoehe })); else zeilen.push("a) „Person ergänzen“ an allen 4 Teamkarten, ≥ 44 px");
  if (t.e1.indexOf("👤 Gast Erwachsener") < 0 || t.k1.indexOf("⭐ Gast Kind") < 0 || t.k2.indexOf("⭐ Gast Kind (2)") < 0) probleme.push("b) " + JSON.stringify({ e1: t.e1, k1: t.k1, k2: t.k2 }));
  else zeilen.push("b) Eltern-Team „👤 Gast Erwachsener“, Kinder-Team „⭐ Gast Kind“, doppelt → „(2)“");
  if (t.nachOeffnen.length !== 3) probleme.push("c) nach Öffnen: " + JSON.stringify(t.nachOeffnen)); else zeilen.push("c) bleiben nach erneutem Öffnen stehen");
  if (t.sternNach !== 3 || t.elternNach !== 1) probleme.push("d) " + JSON.stringify({ stern: t.sternNach, eltern: t.elternNach })); else zeilen.push("d) Tipp: ⭐ ins nächste Kinder-Team, 👤 ins nächste Eltern-Team");
  const tp = fs.readFileSync(path.join(h.REPO, "md-turnierplan.js"), "utf8");
  if (/function blzPersonPlus/.test(tp)) probleme.push("e) Code in md-turnierplan.js"); else zeilen.push("e) Code in md-adler-rufe.js, md-turnierplan.js ruft geschützt auf");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
