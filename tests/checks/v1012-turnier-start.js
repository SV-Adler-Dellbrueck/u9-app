/* v1012 · Trainingsturnier von heute auf der Trainer-Startseite (Charles 07.12.2026: „Wo finde ich genau den fertigen
   Turnierplan? Direkt in der Startkachel, dass ich das direkt aufrufen kann“).
   a) Liegt für heute ein Turnier mit Spielplan vor, ist „🏆 Turnier heute“ die ERSTE Karte in „Für dich“, mit Teams,
      Spielen, Runden und Feldern; der Knopf (≥ 44 px) öffnet das Trainingsturnier.
   b) Ohne Spielplan (nur Teams) oder ohne Turnier gibt es keine Karte. */
"use strict";
module.exports = async function (h) {
  const titel = "v1012 Trainer-Start: „Turnier heute“ als erste Karte in „Für dich“";
  const probleme = [], zeilen = [];
  const datum = h.heute();
  const teams = [{ name: "Eltern 1", eltern: true, spieler: ["👤 Erwachsener A"] }, { name: "Eltern 2", eltern: true, spieler: ["👤 Erwachsener B"] },
    { name: "Adler 1", spieler: [1, 2, 3] }, { name: "Adler 2", spieler: [4, 5, 6] }];
  const plan = [{ a: 0, b: 2, slot: 0, feld: 1, phase: "runde", ta: null, tb: null }, { a: 1, b: 3, slot: 0, feld: 2, phase: "runde", ta: null, tb: null },
    { a: 1, b: 2, slot: 1, feld: 1, phase: "runde", ta: null, tb: null }, { a: 0, b: 3, slot: 1, feld: 2, phase: "runde", ta: null, tb: null }];
  const lauf = async (zeilenDb) => {
    const s = await h.starten({ breite: 390, hoehe: 844, warten: 2500,
      supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termine: [], nominierungen: [], anwesenheit: [], periodisierung: [], trainingsbloecke: [], trainingsturnier: zeilenDb }) });
    await h.sichtbarMachen(s.page, "#main-app");
    const r = await s.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      await loadKader(); go("home"); await w(1500);
      for (let i = 0; i < 30 && !document.querySelector("#home-turnier .card"); i++) await w(100);
      const karten = typeof fuerDichKarten === "function" ? fuerDichKarten() : [];
      const k = document.querySelector("#home-turnier .card");
      const out = { slot: !!document.getElementById("home-turnier"), karte: !!k, erste: !!k && karten[0] === k, text: k ? k.innerText : "" };
      const b = k && k.querySelector("button");
      out.hoehe = b ? b.getBoundingClientRect().height : 0;
      if (b) { for (let i = 0; i < 60 && typeof blitzOpen !== "function"; i++) await w(100); b.click(); await w(800); out.offen = !!document.getElementById("blitz-modal"); }
      return out;
    });
    const f = s.fehler(); await s.schliessen();
    return { r, f };
  };
  const mit = await lauf([{ data: { datum, plan, teams, runde: 9, spielmodus: "duell", phase: "setup", felder: 2 } }]);
  if (mit.f.length) probleme.push("Konsole: " + mit.f.slice(0, 2).join(" | "));
  const t = mit.r;
  if (!t.karte || !t.erste || !/Turnier heute/.test(t.text) || !/4 Teams · 4 Spiele in 2 Runden · 2 Felder · 9 Min/.test(t.text) || !/Eltern 1 · Eltern 2 · Adler 1 · Adler 2/.test(t.text) || t.hoehe < 44 || !t.offen)
    probleme.push("a) " + JSON.stringify(t));
  else zeilen.push("a) erste Karte in „Für dich“: 4 Teams · 4 Spiele in 2 Runden · 2 Felder · 9 Min., Knopf öffnet das Turnier");
  const ohnePlan = await lauf([{ data: { datum, plan: [], teams } }]);
  const ohne = await lauf([]);
  if (ohnePlan.r.karte || ohne.r.karte || !ohne.r.slot) probleme.push("b) " + JSON.stringify({ ohnePlan: ohnePlan.r.karte, ohne: ohne.r.karte, slot: ohne.r.slot }));
  else zeilen.push("b) ohne Spielplan oder ohne Turnier keine Karte");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
