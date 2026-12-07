/* v1010 · Elternnamen in der Mitspieler-Liste ändern (Charles 07.12.2026: „Elternteil von <Kind>“ hat einen Namen –
   „in der App grundsätzlich hinterlegen und ändern“; gewählt: Stift in der Mitspieler-Liste).
   a) Jede Zeile im Trainer-Fenster „Kinder-Eltern-Turnier“ hat einen Stift (mind. 44 px), mit Namen im aria-label.
   b) Der Stift macht die Zeile zum Eingabefeld: bei „Elternteil von …“ leer (Ersatzname als Platzhalter), sonst mit dem Namen;
      der Hinweis sagt bei Selbst-Einträgen, dass der Name überall gilt.
   c) ✓ ruft mitspieler_name_setzen mit Eintrag und bereinigtem Namen auf und zeigt danach die Liste neu; ✕ bricht ab, ohne
      zu speichern; ein leerer Name wird nicht gesendet.
   d) Der Stift steht in md-adler-rufe.js, nicht in md-turnierplan.js (Budget der schlanken Turnierseite, v899). */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1010 Kinder-Eltern-Turnier: Trainer ändern Namen in der Mitspieler-Liste";
  const probleme = [], zeilen = [];
  const datum = h.tagePlus(5);
  const termin = { id: 70, datum, uhrzeit: "17:00", uhrzeit_ende: "18:30", typ: "event", titel: "Feier", ort: "Vereinsheim", mitbringen: false, eltern_turnier: true, trainer_status: {} };
  const db = [{ id: 1, name: "Elternteil von Kind A", selbst: true, created_by: "u1", termin_id: 70 }, { id: 2, name: "Oma", selbst: false, created_by: "u1", termin_id: 70 }];
  const aufrufe = [];
  const s = await h.starten({ breite: 390, hoehe: 844, warten: 2000,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termine: [termin], nominierungen: [], anwesenheit: [], periodisierung: [], trainingsbloecke: [],
      event_mitspieler: () => db,
      rpc: { mitspieler_name_setzen: (u, req) => { const b = JSON.parse(req.postData() || "{}"); aufrufe.push(b); const z = db.find(x => x.id === b.p_id); if (z) z.name = b.p_name; return b.p_name; } } }) });
  await h.sichtbarMachen(s.page, "#main-app");
  const t = await s.page.evaluate(async (datum) => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && (typeof elternTurnierOpen !== "function" || typeof etNameKnopf !== "function"); i++) await w(100);
    const out = {};
    await elternTurnierOpen(70, datum); await w(600);
    const stifte = [...document.querySelectorAll("#et-modal .et-zeile button[aria-label^='Namen von']")];
    out.stifte = stifte.length; out.hoehe = Math.min(...stifte.map(b => b.getBoundingClientRect().height));
    out.label = stifte[0] ? stifte[0].getAttribute("aria-label") : "";
    stifte[0].click(); await w(100);
    const inp = document.querySelector("#et-modal .et-zeile input");
    out.leer = inp ? inp.value : "fehlt"; out.platzhalter = inp ? inp.placeholder : "";
    out.hinweis = (document.querySelector("#et-modal .et-zeile label") || {}).textContent || "";
    out.fokus = document.activeElement === inp;
    // leerer Name: nichts senden
    inp.value = "  "; document.querySelector("#et-modal .et-zeile button[aria-label='Namen speichern']").click(); await w(300);
    out.nachLeer = document.querySelectorAll("#et-modal .et-zeile input").length;
    // speichern
    inp.value = "  Vorname   K. "; document.querySelector("#et-modal .et-zeile button[aria-label='Namen speichern']").click(); await w(800);
    out.liste = [...document.querySelectorAll("#et-modal .et-zeile b")].map(b => b.textContent);
    out.offen = document.querySelectorAll("#et-modal .et-zeile input").length;
    // Gast: Feld mit Namen, ✕ bricht ab
    const s2 = [...document.querySelectorAll("#et-modal .et-zeile button[aria-label^='Namen von']")][1]; s2.click(); await w(100);
    const inp2 = document.querySelector("#et-modal .et-zeile input"); out.gastWert = inp2 ? inp2.value : "fehlt";
    out.gastHinweis = (document.querySelector("#et-modal .et-zeile label") || {}).textContent || "";
    inp2.value = "Anders"; document.querySelector("#et-modal .et-zeile button[aria-label='Abbrechen']").click(); await w(600);
    out.nachAbbruch = [...document.querySelectorAll("#et-modal .et-zeile b")].map(b => b.textContent);
    return out;
  }, datum);
  const f = s.fehler(); await s.schliessen();
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  if (t.stifte !== 2 || t.hoehe < 44 || !/Elternteil von Kind A/.test(t.label)) probleme.push("a) " + JSON.stringify({ stifte: t.stifte, hoehe: t.hoehe, label: t.label }));
  else zeilen.push(`a) Stift in ${t.stifte} Zeilen, ≥ 44 px, mit Namen im Label`);
  if (t.leer !== "" || t.platzhalter !== "Elternteil von Kind A" || !/überall/.test(t.hinweis) || !t.fokus || t.gastWert !== "Oma" || /überall/.test(t.gastHinweis))
    probleme.push("b) " + JSON.stringify({ leer: t.leer, ph: t.platzhalter, hinweis: t.hinweis, fokus: t.fokus, gast: t.gastWert, gastHinweis: t.gastHinweis }));
  else zeilen.push("b) Ersatzname → leeres Feld mit Platzhalter, Hinweis „gilt überall“ nur beim Selbst-Eintrag, Fokus im Feld");
  if (aufrufe.length !== 1 || aufrufe[0].p_id !== 1 || aufrufe[0].p_name !== "Vorname K." || t.nachLeer !== 1 || t.offen !== 0 || t.liste[0] !== "Vorname K." || t.nachAbbruch[1] !== "Oma")
    probleme.push("c) " + JSON.stringify({ aufrufe, nachLeer: t.nachLeer, liste: t.liste, offen: t.offen, abbruch: t.nachAbbruch }));
  else zeilen.push("c) leer → nichts gesendet; ✓ → mitspieler_name_setzen(1, „Vorname K.“), Liste neu; ✕ → unverändert");
  const tp = fs.readFileSync(path.join(h.REPO, "md-turnierplan.js"), "utf8");
  if (/mitspieler_name_setzen|function elternTurnierNameEdit/.test(tp)) probleme.push("d) Stift-Code in md-turnierplan.js");
  else zeilen.push("d) Stift-Code in md-adler-rufe.js, md-turnierplan.js ruft nur geschützt auf");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
