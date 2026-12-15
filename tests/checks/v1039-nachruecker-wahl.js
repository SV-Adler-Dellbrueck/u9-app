/* v1039 · Charles 15.12.2026 (Bild der Karte „Platz frei“, Entwurf freigegeben „So bauen“): „Bei den Nachrückern brauchen wir eine
   Empfehlung, aber auch die Möglichkeit, einen anderen Spieler zu wählen, der zugesagt hat.“
   Aufbau wie v1038: 5 von 6, Pause mit Zusage Kind G (10:00, Empfehlung) und Kind F (10:30).
   a) Karte: „⭐ Empfehlung – hat zuerst zugesagt“, Hauptknopf „➕ Kind G rückt nach“, darunter „Oder ein anderes Kind mit Zusage:“
      und „➕ Kind F“ mit Zusage-Zeit (≥ 44 px)
   b) Wahl Kind F auf der Karte: Rückfrage nennt Kind F; Nominierung F „dabei“, G bleibt „nicht“; push-send nur:[6]
   c) Einteilung: Nachrücker-Liste als Knöpfe – „⭐ 1. Kind G rückt nach“ (Hauptknopf), „2. Kind F rückt nach“ */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1039 Nachrücken: Empfehlung plus Wahl unter allen Zugesagten (Karte und Einteilung)";
  const probleme = [], zeilen = [];
  const T = { id: 911, typ: "turnier", titel: "Hallenturnier Nord", datum: h.tagePlus(6), uhrzeit: "10:00:00", spielform: "3+1", wechsler: 2, teams: 1, nominierung_gesendet_at: new Date(Date.now() - 3 * 864e5).toISOString() };
  const zeit = m => new Date(Date.now() - 2 * 864e5 + m * 6e4).toISOString();
  const RM = [1, 2, 3, 4, 5].map(id => ({ termin_id: 911, spieler_id: id, status: "zugesagt", updated_at: zeit(id) }))
    .concat([{ termin_id: 911, spieler_id: 6, status: "zugesagt", updated_at: zeit(30) }, { termin_id: 911, spieler_id: 7, status: "zugesagt", updated_at: zeit(10) }]);
  let nom = { "1": "dabei", "2": "dabei", "3": "dabei", "4": "dabei", "5": "dabei", "8": "dabei", "6": "nicht", "7": "nicht", _ovr: [1, 2, 3, 4, 5, 6, 7, 8] };
  const sb = h.supabaseAttrappe({
    kader: h.kaderZeilen(),
    termine: (u, req) => req.method() !== "GET" ? { status: 204, body: "" } : [T],
    rueckmeldungen: u => /911/.test(decodeURIComponent(u.search)) ? RM.filter(x => !/status=eq\.zugesagt/.test(u.search) || x.status === "zugesagt") : [],
    nominierungen: (u, req) => { if (req.method() !== "GET") { try { nom = JSON.parse(req.postData()).data; } catch (e) { } return { status: 201, body: "[]" }; } return [{ datum: T.datum + "__nom", data: nom }]; },
    funktionen: { "push-send": { ok: true, familien: 1, dabei: 1, pause: 0, sent: 1 } }
  });
  const s = await h.starten({ warten: 1500, supabase: sb });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && (typeof homeNominierung !== "function" || typeof kaderGroesse !== "function" || !(typeof KADER !== "undefined" && KADER.length)); i++) await w(100);
    if (typeof nomFreiePlaetze !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    if (!document.getElementById("home-nominierung")) { const d = document.createElement("div"); d.id = "home-nominierung"; document.body.appendChild(d); }
    await homeNominierung(); await w(200);
    const k = document.querySelector("#home-nominierung .nom-frei");
    const alt = k ? [...k.querySelectorAll(".nom-alternative")] : [];
    const hoehe = b => Math.round(b.getBoundingClientRect().height) || parseFloat(getComputedStyle(b).minHeight);
    const o = { a: { empf: txt(k && k.querySelector(".nom-empfehlung")), haupt: txt(k && k.querySelector(".nom-nachruecken")), text: txt(k), alt: alt.map(b => [txt(b), hoehe(b)]) } };
    await turnierEinteilungOpen(911); await w(400);
    o.c = [...document.querySelectorAll("#te-modal .te-nachruecker-wahl")].map(b => [txt(b), b.classList.contains("btn-p")]);
    document.getElementById("te-modal")?.remove();
    let frage = "";
    window.frageJaNein = async x => { frage = x.titel || ""; return true; };
    alt[0] && alt[0].click(); await w(600);
    o.b = { frage };
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const gesendet = s.gesendet.slice(), fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["nomFreiePlaetze fehlt (Stand vor v1038)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (!/Empfehlung – hat zuerst zugesagt/.test(r.a.empf) || !/Kind G rückt nach/.test(r.a.haupt) || !/Oder ein anderes Kind mit Zusage/.test(r.a.text)
      || r.a.alt.length !== 1 || !/Kind F/.test(r.a.alt[0][0]) || !/zugesagt/.test(r.a.alt[0][0]) || r.a.alt[0][1] < 44)
    probleme.push("a) " + JSON.stringify(r.a));
  else zeilen.push(`a) Karte: Empfehlung Kind G, darunter „${r.a.alt[0][0]}“`);
  const nomPost = gesendet.filter(g => /nominierungen/.test(g.pfad)).map(g => g.body).pop() || {};
  const push = gesendet.filter(g => /push-send/.test(g.pfad)).map(g => g.body);
  if (!/Kind F rückt nach/.test(r.b.frage) || !nomPost.data || nomPost.data["6"] !== "dabei" || nomPost.data["7"] !== "nicht" || push.length !== 1 || JSON.stringify(push[0].nur) !== "[6]")
    probleme.push("b) " + JSON.stringify({ b: r.b, nom: nomPost.data, push }));
  else zeilen.push("b) Wahl Kind F: Rückfrage, F „dabei“, G bleibt „nicht“, push-send nur:[6]");
  if (r.c.length !== 2 || !/⭐ 1\. Kind G rückt nach/.test(r.c[0][0]) || !r.c[0][1] || !/2\. Kind F rückt nach/.test(r.c[1][0]) || r.c[1][1]) probleme.push("c) " + JSON.stringify(r.c));
  else zeilen.push("c) Einteilung: Nachrücker als Knöpfe, Empfehlung als Hauptknopf");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
