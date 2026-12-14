/* v1038 · Charles 14.12.2026 (Bild der Einteilung, Entwurf freigegeben „So bauen“): „Ein Spieler hat für den 20.12. abgesagt. Jetzt
   können wir nachnominieren. Immer der, der als Erster zugesagt hat.“ Bis v1037 war die Spalte nach dem Senden gesperrt.
   Aufbau: Turnier 3+1 mit 2 Wechslern (6 Plätze), gesendet. Nominiert: Kind A–E und Kind H; Kind H hat abgesagt → 5 von 6.
   Pause mit Zusage: Kind F (zugesagt 10:30) und Kind G (zugesagt 10:00).
   a) rein: teFrei = 1, teNachruecker = [Kind G, Kind F]
   b) Einteilung: Kopf „5 von 6“, Knopf „➕ Nachrücken: Kind G“ (≥ 44 px), Pause-Zellen antippbar, Liste „Nachrücker“ mit G vor F
   c) Nachrücken: Rückfrage nennt „nur die Familie“; Nominierung schreibt G „dabei“ und H „nicht“; push-send nur:[7]; danach 6 von 6, kein Knopf
   d) Startseite: Karte „🏆 Platz frei“ mit „➕ Kind G rückt nach“ (≥ 44 px)
   e) push-send: Feld `nur` – Pause-Nachrichten entfallen, Text „Nachgerückt“ */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1038 Nachrücken nach dem Senden: wer zuerst zugesagt hat, Nachricht nur an diese Familie";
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
    for (let i = 0; i < 80 && (typeof turnierEinteilungOpen !== "function" || typeof kaderGroesse !== "function" || !(typeof KADER !== "undefined" && KADER.length)); i++) await w(100);
    if (typeof teNachruecker !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const o = {};
    const zus = { 5: [1, 2, 3, 4, 5, 6, 7] }, wahl = { 1: true, 2: true, 3: true, 4: true, 5: true, 6: false, 7: false };
    o.a = { frei: teFrei({ id: 5, spielform: "3+1", wechsler: 2 }, zus, wahl), reihe: teNachruecker(5, zus, wahl, { 5: { 6: "2026-12-11T14:56", 7: "2026-12-11T14:34" } }).join() };
    await turnierEinteilungOpen(911); await w(400);
    const m = document.getElementById("te-modal");
    const kn = m.querySelector(".te-nachruecken");
    o.b = { zahl: txt(m.querySelector(".te-zahl")), knopf: kn ? [txt(kn), Math.round(kn.getBoundingClientRect().height)] : null,
      offen: [...m.querySelectorAll(".te-zelle")].filter(z => !z.disabled && z.getAttribute("aria-pressed") === "false").map(z => Number(z.dataset.kid)).join(),
      liste: txt(m.querySelector(".te-nachruecker")) };
    let frage = "";
    window.frageJaNein = async x => { frage = (x.titel || "") + " | " + (x.text || ""); return true; };
    kn && kn.click(); await w(500);
    o.c = { frage, zahl: txt(document.querySelector("#te-modal .te-zahl")), knopf: !!document.querySelector("#te-modal .te-nachruecken") };
    document.getElementById("te-modal")?.remove();
    const slot = document.getElementById("home-nominierung") || (() => { const d = document.createElement("div"); d.id = "home-nominierung"; document.body.appendChild(d); return d; })();
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const gesendet = s.gesendet.slice();
  // d) Startseite – mit dem Stand vor dem Nachrücken
  nom = { "1": "dabei", "2": "dabei", "3": "dabei", "4": "dabei", "5": "dabei", "8": "dabei", "6": "nicht", "7": "nicht", _ovr: [1, 2, 3, 4, 5, 6, 7, 8] };
  const d = r.alt || r.fehler ? null : await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    await homeNominierung(); await w(200);
    const k = document.querySelector("#home-nominierung .nom-frei"), b = k && k.querySelector(".nom-nachruecken");
    return { karte: txt(k), knopf: b ? [txt(b), Math.round(b.getBoundingClientRect().height) || parseFloat(getComputedStyle(b).minHeight)] : null };
  }).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["teNachruecker fehlt (Stand vor v1038)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (r.a.frei !== 1 || r.a.reihe !== "7,6") probleme.push("a) " + JSON.stringify(r.a)); else zeilen.push("a) ein Platz frei, Reihenfolge nach Zusage-Zeit (G vor F)");
  if (r.b.zahl !== "5 von 6" || !r.b.knopf || !/Nachrücken: Kind G/.test(r.b.knopf[0]) || r.b.knopf[1] < 44 || r.b.offen !== "6,7" || !/1\. Kind G.*2\. Kind F/.test(r.b.liste))
    probleme.push("b) " + JSON.stringify(r.b));
  else zeilen.push(`b) „5 von 6“, „${r.b.knopf[0]}“ ${r.b.knopf[1]} px, Pause-Zellen antippbar, Nachrücker G vor F`);
  const nomPost = gesendet.filter(g => /nominierungen/.test(g.pfad)).map(g => g.body).pop() || {};
  const push = gesendet.filter(g => /push-send/.test(g.pfad)).map(g => g.body);
  if (!/Kind G rückt nach/.test(r.c.frage) || !/Nur die Familie von Kind G/.test(r.c.frage) || !nomPost.data || nomPost.data["7"] !== "dabei" || nomPost.data["8"] !== "nicht" || nomPost.data["6"] !== "nicht"
      || push.length !== 1 || !push[0] || push[0].art !== "nominierung" || JSON.stringify(push[0].nur) !== "[7]" || r.c.zahl !== "6 von 6" || r.c.knopf)
    probleme.push("c) " + JSON.stringify({ c: r.c, nom: nomPost.data, push }));
  else zeilen.push("c) Rückfrage „nur die Familie“, G „dabei“, abgesagtes H „nicht“, push-send nur:[7], danach 6 von 6 ohne Knopf");
  if (!d || d.fehler || !/Platz frei: Hallenturnier Nord/.test(d.karte) || !d.knopf || !/Kind G rückt nach/.test(d.knopf[0]) || d.knopf[1] < 44) probleme.push("d) " + JSON.stringify(d));
  else zeilen.push(`d) Startseite: „🏆 Platz frei“ mit „${d.knopf[0]}“`);
  const ps = fs.readFileSync(path.join(h.REPO, "supabase/functions/push-send/index.ts"), "utf8");
  if (!/const nur = Array\.isArray\(body\.nur\)/.test(ps) || !/if \(nur\) pause = \[\];/.test(ps) || !/Nachgerückt: /.test(ps)) probleme.push("e) push-send ohne `nur`");
  else zeilen.push("e) push-send: `nur` – keine Pause-Nachrichten, Text „Nachgerückt“");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
