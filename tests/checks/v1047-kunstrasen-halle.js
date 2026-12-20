/* v1047 · Charles 20.12.2026 (Hallenturnier Wesseling auf Kunstrasen; Bilder aus Eltern- und Trainer-App):
   a) Termin-Editor beim Turnier: „Wo wird gespielt?“ mit Halle · Halle mit Kunstrasen · Platz; der Wert wird gespeichert.
   b) Belastung (RT/TT/FF/Spiel) nur noch beim Training wählbar, Platzhalter bleibt bei Spiel und Turnier.
   c) Eltern: Halle mit Kunstrasen → kein Wetter (wie Halle), Hinweis „Kunstrasenschuhe (Multinocken), keine Hallenschuhe“,
      „Was muss mit?“ nennt Kunstrasenschuhe statt Hallenschuhen; normale Halle bleibt bei Hallenschuhen.
   d) Migration erlaubt 'kunstrasen_halle'. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1047 Halle mit Kunstrasen, Belastung nur beim Training";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const s = await h.starten({ start: "/trainer/index.html", warten: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && typeof tmEditTurnierFelder !== "function"; i++) await w(100);
    if (typeof tmEditTurnierFelder !== "function") return { fehlt: "tmEditTurnierFelder fehlt" };
    const d = document.createElement("div"); d.innerHTML = tmEditTurnierFelder({ typ: "turnier", untergrund: "kunstrasen_halle", titel: "Hallenturnier" });
    const segs = [...d.querySelectorAll("#te-untergrund .te-ug-k")].map(b => [b.dataset.val, b.textContent.trim(), b.classList.contains("active")]);
    const bl = t => { const x = document.createElement("div"); x.innerHTML = tmEditBelastungFelder(t); return { bel: !!x.querySelector("#te-belastung"), ph: !!x.querySelector("#te-platzhalter") }; };
    return { label: d.textContent.includes("Wo wird gespielt?"), segs, training: bl({ typ: "training" }), spiel: bl({ typ: "spiel" }), turnier: bl({ typ: "turnier" }), event: bl({ typ: "event" }) };
  }).catch(x => ({ fehler: String(x) }));
  const fe1 = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  pruef(r.label && r.segs.length === 3 && r.segs[1][0] === "kunstrasen_halle" && /Halle mit Kunstrasen/.test(r.segs[1][1]) && r.segs[1][2],
    "a) drei Untergründe, „Halle mit Kunstrasen“ vorgewählt", "a) Untergrund-Auswahl: " + JSON.stringify(r.segs));
  pruef(r.training.bel && !r.spiel.bel && !r.turnier.bel && !r.event.bel && r.spiel.ph && r.turnier.ph,
    "b) Belastung nur beim Training, Platzhalter bleibt", "b) Belastung/Platzhalter: " + JSON.stringify([r.training, r.spiel, r.turnier, r.event]));
  const e = await h.starten({ start: "/eltern/index.html", warten: 900, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const q = await e.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && typeof tdWasMussMit !== "function"; i++) await w(100);
    if (typeof tdWasMussMit !== "function") return { fehlt: "tdWasMussMit fehlt" };
    const kh = { typ: "turnier", untergrund: "kunstrasen_halle", titel: "Advents-Hallenturnier", datum: "2026-12-20" };
    const ha = { typ: "turnier", untergrund: "halle", titel: "Hallenturnier", datum: "2026-12-20" };
    const el = document.createElement("div"); el.id = "v1047-h"; document.body.appendChild(el);
    elternHalleHinweis("v1047-h", kh); const hk = el.textContent; elternHalleHinweis("v1047-h", ha); const hh = el.textContent;
    const txt = t => { const d = document.createElement("div"); d.innerHTML = tdWasMussMit(t); return d.textContent; };
    return { halle: elternHalle(kh), hk, hh, mk: txt(kh), mh: txt(ha) };
  }).catch(x => ({ fehler: String(x) }));
  const fe2 = e.fehler(); await e.schliessen();
  if (q.fehlt || q.fehler) return h.ergebnis(titel, false, [q.fehlt || q.fehler]);
  pruef(q.halle && /Kunstrasenschuhe \(Multinocken\), keine Hallenschuhe/.test(q.hk) && /Hallenschuhe mit heller Sohle/.test(q.hh),
    "c) Hinweis: Kunstrasenschuhe statt Wetter; normale Halle bleibt", "c) Hinweis: " + JSON.stringify([q.halle, q.hk, q.hh]));
  pruef(/Kunstrasen \(Multinocken\)/.test(q.mk) && !/Hallenschuhe/.test(q.mk) && /Hallenschuhe/.test(q.mh),
    "c) „Was muss mit?“ nennt Kunstrasenschuhe", "c) Was muss mit: " + q.mk.slice(0, 200));
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261220_v1047_kunstrasen_halle.sql"), "utf8");
  pruef(/'halle','kunstrasen_halle','platz'/.test(m), "d) Migration erlaubt kunstrasen_halle", "d) Migration fehlt");
  const fe = fe1.concat(fe2);
  pruef(!fe.length, "keine Konsolenfehler", "Konsolenfehler: " + fe.join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
