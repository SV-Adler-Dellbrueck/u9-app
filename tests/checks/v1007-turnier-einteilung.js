/* v1007 · Charles 06.12.2026 (Entwurf freigegeben „Ja, so bauen“): Turnier-Einteilung.
   „Kader = Spielform (Feld + TW) + Wechsler. Gleichmäßig über die Turniere verteilen, Kinderfestivals zählen nicht. Eltern werden
   erst informiert, wenn wir als Trainer die Nominierung aus dem Termin aktiv rausschicken.“
   a) Vorschlag (rein): drei Turniere à 6 Plätze, 10 Zusagen – jeder Feldspieler 1 oder 2 Einsätze, ein Torwart ist jedes Mal im Kader,
      zwei Torhüter wechseln sich ab;
      ein gesendetes Turnier bleibt, wie es ist
   b) Fenster: nur kommende Turniere mit Wechslern (kein Festival, nicht „Alle“); Kinder mit Einsätzen aus vergangenen Turnieren pausieren zuerst;
      Zellen ≥ 44 px; Umschalten zählt mit („7 von 6“)
   c) Speichern schreibt „<datum>__nom“: dabei/nicht je zugesagtem Kind, „nicht“ ohne Zusage, alle aktiven Kinder in _ovr
   d) Senden: Rückfrage, termine.nominierung_gesendet_at, push-send art „nominierung“; danach ist das Turnier gesperrt (TE.fest) und
      – seit v1026 (Charles 11.12.: „das Fenster nach Senden schließt sich nicht“) – die Einteilung geschlossen
   e) Orga-Kachel „Turnier-Einteilung“, Termin-Menü „Nominierung“, alle Kinder in _ovr (kein Auto-„dabei“ nach einer späteren Zusage),
      Migration sperrt die Eltern-Sicht bis zum Senden, push-send kennt „nominierung“ ohne Namen */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1007 Turnier-Einteilung: fair verteilt, speichern, Nominierung senden";
  const probleme = [], zeilen = [];
  const T1 = { id: 901, typ: "turnier", titel: "Hallenturnier Ost", datum: h.tagePlus(10), uhrzeit: "10:00:00", spielform: "3+1", wechsler: 2 };
  const FEST = { id: 902, typ: "turnier", titel: "Kinderfestival · Heim", datum: h.tagePlus(12), spielform: "3+1", wechsler: 2 };
  const ALLE = { id: 903, typ: "turnier", titel: "Hallenturnier West", datum: h.tagePlus(14), spielform: "4+1", wechsler: null };
  const ALT = { id: 904, typ: "turnier", titel: "Herbstturnier", datum: h.tagePlus(-20), spielform: "3+1", wechsler: 2 };
  const nomAlt = { "2": "dabei", "3": "dabei", "4": "dabei" };
  const sb = h.supabaseAttrappe({
    kader: h.kaderZeilen(),
    termine: (u, req) => req.method() === "PATCH" ? { status: 204, body: "" } : (/typ=eq\.turnier/.test(decodeURIComponent(u.search)) ? [ALT, T1, FEST, ALLE] : []),
    rueckmeldungen: u => /termin_id=in\./.test(decodeURIComponent(u.search)) ? [1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ termin_id: 901, spieler_id: id, status: "zugesagt" })) : [],
    nominierungen: (u, req) => req.method() !== "GET" ? { status: 201, body: "[]" } : (decodeURIComponent(u.search).includes(ALT.datum + "__nom") ? [{ datum: ALT.datum + "__nom", data: nomAlt }] : []),
    funktionen: { "push-send": { ok: true, familien: 8, dabei: 6, pause: 2, sent: 0 } }
  });
  const s = await h.starten({ warten: 1500, supabase: sb });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && (typeof turnierEinteilungOpen !== "function" || typeof kaderGroesse !== "function" || !(typeof KADER !== "undefined" && KADER.length)); i++) await w(100);
    if (typeof teVorschlag !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const o = {};
    // a)
    const tu = [1, 2, 3].map(i => ({ id: 100 + i, spielform: "3+1", wechsler: 2 }));
    const kinder = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, tw: i === 0 }));
    const zus = {}; tu.forEach(t => zus[t.id] = kinder.map(k => k.id));
    const v = teVorschlag(tu, kinder, zus, {}, null);
    const anz = {}; kinder.forEach(k => anz[k.id] = tu.filter(t => v[t.id][k.id]).length);
    const feld = kinder.filter(k => !k.tw).map(k => anz[k.id]);
    o.a = { proTurnier: tu.map(t => Object.values(v[t.id]).filter(Boolean).length), min: Math.min(...feld), max: Math.max(...feld), tw: tu.every(t => v[t.id][1]) };
    // zwei Torhüter wechseln sich ab
    const k2 = kinder.map(k => ({ ...k, tw: k.id === 1 || k.id === 2 }));
    const v2 = teVorschlag(tu, k2, zus, {}, null);
    o.a.twWechsel = [1, 2].map(id => tu.filter(t => v2[t.id][id]).length).sort().join();
    const festV = teVorschlag(tu, kinder, zus, {}, { 101: { 1: false, 2: true } });
    o.a.fest = festV[101][1] === false && festV[101][2] === true;
    // b)
    await turnierEinteilungOpen(); await w(400);
    const m = document.getElementById("te-modal");
    o.spalten = [...m.querySelectorAll(".te-kopf")].map(th => Number(th.dataset.tid));
    o.zahl = txt(m.querySelector(".te-kopf .te-zahl"));
    const zellen = [...m.querySelectorAll(".te-zelle")];
    o.zellen = zellen.length; o.hoehe = zellen.length ? Math.round(zellen[0].getBoundingClientRect().height) : 0;
    o.pause = zellen.filter(z => z.getAttribute("aria-pressed") === "false").map(z => Number(z.dataset.kid));
    const ein = zellen.find(z => z.getAttribute("aria-pressed") === "false"); ein && ein.click(); await w(50);
    o.zahlNach = txt(document.querySelector("#te-modal .te-kopf .te-zahl"));
    teNeuVorschlagen(); await w(50);
    // c)
    await teSpeichern(); await w(100);
    // d)
    window.frageJaNein = async () => true;
    await teSenden(901); await w(300);
    o.gesendet = (typeof TE !== "undefined" && TE.fest && TE.fest[901]) ? "gesendet" : "";
    o.schaltbar = document.getElementById("te-modal") ? -1 : 0;   // v1026: nach dem Senden geschlossen
    document.getElementById("te-modal")?.remove();
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const gesendet = s.gesendet.slice(); const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["teVorschlag fehlt (Stand vor v1007)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (r.a.proTurnier.join() !== "6,6,6" || r.a.min !== 1 || r.a.max !== 2 || !r.a.tw || !r.a.fest || !["1,2", "2,2", "1,3"].includes(r.a.twWechsel) || r.a.twWechsel === "1,3") probleme.push("a) " + JSON.stringify(r.a));
  else zeilen.push(`a) Vorschlag: je Turnier 6 von 10, Feldspieler 1–2 Einsätze, ein Torwart immer im Kader, zwei Torhüter im Wechsel (${r.a.twWechsel}), gesendetes Turnier bleibt`);
  if (r.spalten.join() !== "901" || r.zahl !== "6 von 6" || r.zellen !== 8 || r.hoehe < 44 || r.pause.length !== 2 || r.pause.some(id => ![2, 3, 4].includes(id)) || r.zahlNach !== "7 von 6")
    probleme.push("b) " + JSON.stringify({ sp: r.spalten, z: r.zahl, n: r.zellen, h: r.hoehe, p: r.pause, nach: r.zahlNach }));
  else zeilen.push(`b) nur das Turnier mit Wechslern (Festival und „Alle“ fehlen), „6 von 6“, Pause für Kinder mit Einsätzen (${r.pause.length}), Zellen ${r.hoehe} px, Umschalten → „7 von 6“`);
  const nom = gesendet.find(g => /nominierungen/.test(g.pfad) && g.body && g.body.datum === T1.datum + "__nom");
  const d = nom && nom.body.data, ovr = d && Array.isArray(d._ovr) ? d._ovr : [];
  const werte = d ? [1, 2, 3, 4, 5, 6, 7, 8].map(id => d[String(id)]) : [];
  const ohneZusage = d ? [9, 10, 11].map(id => d[String(id)]) : [];
  if (!nom || ovr.length < 11 || werte.filter(x => x === "dabei").length !== 6 || werte.filter(x => x === "nicht").length !== 2 || ohneZusage.some(x => x !== "nicht")) probleme.push("c) " + JSON.stringify(nom && nom.body));
  else zeilen.push(`c) gespeichert: „__nom“ mit 6 × dabei, 2 × nicht, Kinder ohne Zusage „nicht“, alle ${ovr.length} aktiven Kinder in _ovr`);
  const patch = gesendet.find(g => /\/termine$/.test(g.pfad) && g.methode === "PATCH" && /id=eq\.901/.test(decodeURIComponent(g.suche)) && g.body && g.body.nominierung_gesendet_at);
  const push = gesendet.find(g => /push-send/.test(g.pfad) && g.body && g.body.art === "nominierung" && g.body.termin_id === 901);
  if (!patch || !push || !/gesendet/.test(r.gesendet || "") || r.schaltbar !== 0) probleme.push("d) " + JSON.stringify({ patch: !!patch, push: !!push, g: r.gesendet, s: r.schaltbar }));
  else zeilen.push("d) Senden: nominierung_gesendet_at gesetzt, push-send „nominierung“, Turnier gesperrt, Einteilung geschlossen");
  const views = fs.readFileSync(path.join(h.REPO, "views.js"), "utf8"), geg = fs.readFileSync(path.join(h.REPO, "md-gegner.js"), "utf8"),
    tp = fs.readFileSync(path.join(h.REPO, "md-turnierplan.js"), "utf8"), mig = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261206_v1007_turnier_einteilung.sql"), "utf8"),
    ps = fs.readFileSync(path.join(h.REPO, "supabase/functions/push-send/index.ts"), "utf8");
  const e = { kachel: /label:"Turnier-Einteilung",fn:"turnierEinteilungOpen"/.test(views), menue: /l:"Nominierung"/.test(geg) && /turnierEinteilungOpen\(\$\{Number\(t\.id\)\}\)/.test(geg),
    auto: /TE\.kinder\.forEach\(k=>\{ delete alt\[k\.name\]; alt\[String\(k\.id\)\]=zu\.has\(k\.id\)&&w\[k\.id\]\?"dabei":"nicht"; ovr\.add\(k\.id\); \}\)/.test(geg),
    mig: /nominierung_gesendet_at timestamptz/.test(mig) && /nominierung_gesendet_at is null/.test(mig) && /v_eingeteilt := false/.test(mig),
    push: /body\.art === "nominierung"/.test(ps) && !/k\.name\s*\+|\$\{k\.name\}/.test(ps.split('body.art === "nominierung"')[1].split("body.art ===")[0]) };
  if (Object.values(e).some(x => !x)) probleme.push("e) " + JSON.stringify(e));
  else zeilen.push("e) Orga-Kachel, Termin-Menü „Nominierung“, kein Auto-„dabei“ bei begrenztem Turnier, Eltern-Sicht erst nach dem Senden, Push ohne Namen");
  const fx = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (fx.length) probleme.push("Konsole: " + fx.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
