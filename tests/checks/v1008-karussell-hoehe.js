/* v1008 · Charles 06.12.2026 (Bildschirmfoto „Nächste Termine“): „Hier ist jetzt leerer Raum zwischen den Kacheln oben und unten.
   Optimiere das.“ Ein Karussell war so hoch wie seine höchste Karte.
   a) „Nächste Termine“: Höhe der Bahn = sichtbare Karte (+ Innenabstand); nach dem Wischen zur kürzeren Karte schrumpft sie
   b) Aufklappen von „Alle Details“ vergrößert die Bahn mit (ResizeObserver)
   c) „Für euch“: dieselbe Regel – keine Lücke unter einer kurzen Karte */
"use strict";
module.exports = async function (h) {
  const titel = "v1008 Karussells „Nächste Termine“ und „Für euch“ so hoch wie die sichtbare Karte";
  const probleme = [], zeilen = [];
  const T = (id, tp, typ, titel, uhr, extra) => ({ id, datum: h.tagePlus(tp), typ, titel, gegner: titel, uhrzeit: uhr, uhrzeit_ende: null, heim: true, ort: "Thurner Kamp 97, 51069 Köln", trainer_status: {}, ...(extra || {}) });
  const termine = [T(1, 1, "training", "Training", "16:45:00"), T(2, 3, "event", "Kinder-Eltern-Turnier", "17:15:00"), T(3, 5, "training", "Training", "16:45:00")];
  const TOKEN = "x." + Buffer.from(JSON.stringify({ sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600, email: "eltern@example.org" })).toString("base64url") + ".y";
  const e = await h.starten({ start: "/eltern/index.html?portal", angemeldet: false, warten: 1500, breite: 390, hoehe: 844,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), profiles: [{ role: "parent" }], dsgvo_consent: [{ version: "x" }],
      eltern_kinder: [{ spieler_id: 1, label: "", kader: { id: 1, name: "Kind A", nr: 6 } }], termine: u => /typ=eq\.turnier/.test(decodeURIComponent(u.search)) ? [] : termine,
      rpc: { xp_award_event: 10, xp_events_for: [] } }) });
  await e.page.evaluate(t => { localStorage.setItem("adler_sb_auth_eltern", JSON.stringify({ access_token: t, refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 })); }, TOKEN);
  await e.page.reload({ waitUntil: "networkidle" }); await e.page.waitForTimeout(2500);
  const r = await e.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    if (typeof elternBahnHoehe !== "function") return { alt: true };
    const b = document.getElementById("tk-bahn"); if (!b) return { fehler: "kein tk-bahn" };
    const karten = [...b.children];
    const luecke = k => Math.round(b.getBoundingClientRect().bottom - k.getBoundingClientRect().bottom);
    const o = { n: karten.length, h0: karten.map(k => Math.round(k.offsetHeight)) };
    o.l0 = luecke(karten[0]);
    b.scrollTo({ left: karten[1].offsetLeft - karten[0].offsetLeft }); await w(600);
    o.l1 = luecke(karten[1]); o.bahn1 = Math.round(b.getBoundingClientRect().height);
    // b) aufklappen
    const knopf = karten[1].querySelector(".tk-details-knopf");
    const vor = Math.round(b.getBoundingClientRect().height);
    if (knopf) { knopf.click(); await w(900); }
    o.auf = { vor, nach: Math.round(b.getBoundingClientRect().height), luecke: luecke(karten[1]) };
    // c) Für euch
    const fb = document.getElementById("fe-bahn"), fk = typeof fuerEuchKarten === "function" ? fuerEuchKarten() : [];
    o.fe = fk.length ? { luecke: Math.round(fb.getBoundingClientRect().bottom - fk.filter(x => x.offsetHeight > 0).pop().getBoundingClientRect().bottom), n: fk.length } : null;
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const fe = e.fehler(); await e.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["elternBahnHoehe fehlt (Stand vor v1008)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  const ok = l => l >= 0 && l <= 26;   // Innenabstand unten 22 px (Platz für den Schatten)
  if (!ok(r.l0) || !ok(r.l1)) probleme.push("a) " + JSON.stringify(r));
  else zeilen.push(`a) ${r.n} Karten (${r.h0.join("/")} px): Abstand unter der sichtbaren Karte ${r.l0} bzw. ${r.l1} px, Bahn ${r.bahn1} px`);
  if (!(r.auf.nach > r.auf.vor) || !ok(r.auf.luecke)) probleme.push("b) " + JSON.stringify(r.auf));
  else zeilen.push(`b) „Alle Details“ aufgeklappt: Bahn ${r.auf.vor} → ${r.auf.nach} px, Abstand ${r.auf.luecke} px`);
  if (r.fe && !ok(r.fe.luecke)) probleme.push("c) " + JSON.stringify(r.fe));
  else zeilen.push(r.fe ? `c) „Für euch“: ${r.fe.n} Karten, Abstand unter der sichtbaren ${r.fe.luecke} px` : "c) „Für euch“ ohne Karten in diesem Aufbau");
  const fx = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (fx.length) probleme.push("Konsole: " + fx.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
