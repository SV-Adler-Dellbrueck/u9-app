/* v1003 · Charles 06.12.2026 (Bildschirmfoto Orga): „Hier ist eine Erinnerung auszulösen für einen Termin, der aber abgesagt wurde.
   Neue Regel: Erinnerungen nur an aktive Termine, nicht an ausgefallene.“
   a) Startseite/Orga: „… ohne Rückmeldung für …“ samt „Erinnern“ steht nie für einen abgesagten Termin – es zählt der nächste aktive
   b) push-send (art rsvp_offen) lehnt einen abgesagten Termin ab (409), bevor jemand benachrichtigt wird
   c) push-cron: Vortags-Erinnerung, Helfer-Push und die 48-Stunden-Erinnerungen nur für Termine, die nicht abgesagt sind */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1003 Erinnerungen nur an aktive Termine";
  const probleme = [], zeilen = [];
  const lies = f => fs.readFileSync(path.join(h.REPO, f), "utf8");
  const send = lies("supabase/functions/push-send/index.ts"), cron = lies("supabase/functions/push-cron/index.ts");
  // b)
  const rs = send.slice(send.indexOf('body.art === "rsvp_offen"'), send.indexOf('body.art === "grill_dienst"'));
  const iAbs = rs.indexOf('platz_status === "abgesagt"'), iSend = rs.indexOf("verteilen(");
  if (iAbs < 0 || iSend < 0 || iAbs > iSend || !/409/.test(rs.slice(iAbs, iAbs + 200))) probleme.push("b) push-send rsvp_offen prüft die Absage nicht vor dem Versand");
  else zeilen.push("b) push-send: abgesagter Termin → 409, bevor jemand benachrichtigt wird");
  // c)
  const cF = [];
  if (!/const aktiv = \(x: any\) => x && x\.platz_status !== "abgesagt"/.test(cron)) cF.push("Filter fehlt");
  if (!/find\(\(x: any\) => x\.typ !== "training"\)/.test(cron) || !/\(termineAktiv as any\[\]\)\.find\(\(x: any\) => x\.typ !== "training"\)/.test(cron)) cF.push("Vortags-Erinnerung");
  if (!/const tids = termineAktiv\.map/.test(cron)) cF.push("Helfer-Push");
  if (!/aktiv\(x\) && !logged\.has\(\(x as any\)\.id \+ "\|vor48"\)/.test(cron) || !/aktiv\(x\) && !logged\.has\(\(x as any\)\.id \+ "\|nach48"\)/.test(cron)) cF.push("48-Stunden-Erinnerungen");
  if ((cron.match(/platz_status/g) || []).length < 4) cF.push("platz_status wird nicht gelesen");
  if (cF.length) probleme.push("c) push-cron: " + cF.join(", "));
  else zeilen.push("c) push-cron: Vortag, Helfer und 48-Stunden nur für nicht abgesagte Termine");
  // a)
  const tg = d => h.tagePlus(d);
  const s = await h.starten({ supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), rueckmeldungen: [],
    termine: [{ id: 110, typ: "turnier", titel: "Hallenturnier", datum: tg(1), uhrzeit: "10:00:00", platz_status: "abgesagt" },
              { id: 111, typ: "turnier", titel: "Adventsturnier", datum: tg(8), uhrzeit: "10:00:00", platz_status: null }] }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof homeRsvpNudge !== "function"; i++) await w(100);
    let slot = document.getElementById("home-rsvp");
    if (!slot) { slot = document.createElement("div"); slot.id = "home-rsvp"; document.body.appendChild(slot); }
    await homeRsvpNudge(); await w(100);
    const t = (slot.textContent || "").replace(/\s+/g, " ").trim();
    return { text: t, knopf: !!document.getElementById("home-rsvp-push") };
  });
  const fe = s.fehler(); await s.schliessen();
  if (/Hallenturnier/.test(r.text) || !/Adventsturnier/.test(r.text) || !r.knopf) probleme.push("a) " + JSON.stringify(r));
  else zeilen.push(`a) Karte für den nächsten aktiven Termin: „${r.text.slice(0, 70)}…“ – der abgesagte erscheint nicht`);
  const f = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
