/* v1016 · Charles 07.12.2026: „Die Mitbringliste für die Feier heute kann ausgeblendet werden.“
   Am Feiertag verschwindet die Karte „Weihnachtsfeier“ oben in „Für euch“, sobald die Feier begonnen hat (Uhrzeit des
   Termins erreicht); vorher steht sie wie bisher. Die Mitbringliste bleibt im Termin. */
"use strict";
module.exports = async function (h) {
  const titel = "v1016 Feier-Karte in „Für euch“ verschwindet ab Beginn der Feier";
  const heute = h.heute();
  const TOKEN = "x." + Buffer.from(JSON.stringify({ sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600, email: "eltern@example.org" })).toString("base64url") + ".y";
  const st = { uhrzeit: "23:59" };
  const feier = () => ({ id: 112, datum: heute, uhrzeit: st.uhrzeit, uhrzeit_ende: "23:59", typ: "event", titel: "Weihnachtsfeier", ort: "Vereinsheim", mitbringen: false, eltern_turnier: false, trainer_status: {}, platz_status: null });
  const e = await h.starten({ start: "/eltern/index.html?portal", angemeldet: false, warten: 1000, breite: 390, hoehe: 844,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), profiles: [{ role: "parent" }], dsgvo_consent: [{ version: "x" }],
      eltern_kinder: [{ spieler_id: 1, label: "", kader: { id: 1, name: "Kind A", nr: 7 } }],
      termine: () => [feier()], rueckmeldungen: () => [], feier_eintraege: () => [] }) });
  await e.page.exposeFunction("__uhrzeit", u => { st.uhrzeit = u; });
  await e.page.evaluate(t => { localStorage.setItem("adler_sb_auth_eltern", JSON.stringify({ access_token: t, refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 })); }, TOKEN);
  await e.page.reload({ waitUntil: "networkidle" }); await e.page.waitForTimeout(3000);
  const r = await e.page.evaluate(async (heute) => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof feierObenLoad !== "function"; i++) await w(100);
    FEIER_KONFIG[0].datum = heute;
    const karte = () => !!document.querySelector("#feier-slot .feier-karte");
    await window.__uhrzeit("23:59"); await feierObenLoad(window._elternKids); await w(300); const vorher = karte();
    await window.__uhrzeit("00:00"); await feierObenLoad(window._elternKids); await w(300); const nachher = karte();
    return { vorher, nachher };
  }, heute);
  await e.schliessen();
  const ok = r.vorher === true && r.nachher === false;
  return h.ergebnis(titel, ok, [ok ? "heute vor Beginn: Karte da · nach Beginn: keine Karte" : JSON.stringify(r)]);
};
