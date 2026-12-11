/* v1023 · Charles 11.12.2026: „Lass uns die Regel mit dem Eröffnen des Chats so ändern, dass der Chat automatisch geöffnet wird,
   sobald die Nominierung festgelegt wird, nicht automatisch 7 Tage vorher. … für den Trainer muss es schnell ersichtlich sein
   und was die Funktion dann auch auslöst.“ Bild freigegeben („Ja, so bauen“), Kachel „Auch dort Senden“ für „Alle“.

   a) „Für dich“: je echtem Turnier der nächsten 28 Tage eine Karte – offen (⏳, Zusagen, „Einteilen und senden“ bzw. bei „Alle“
      „Senden – alle Zugesagten dabei“), gesendet (✓, „Zum Turnier-Chat“); Festivals nicht.
   b) Terminzeile: Status-Chip „⏳ Nominierung offen“ / „✓ Nominierung gesendet“, nicht bei Festival oder Absage.
   c) Vor dem Senden nennt der Dialog die vier Folgen (Push, Einteilung, Turnier-Chat, Spieltag).
   d) „Alle“ senden: jede Zusage wird „dabei“ (ausdrücklich „nicht“ bleibt), Termin gesendet, push-send „nominierung“, Raum gepflegt,
      danach Bestätigung mit „Zum Turnier-Chat“ – öffnet den Raum des Turniers.
   e) Migration: Raum erst beim Senden (rufe_turnier_offen verlangt nominierung_gesendet_at, Auslöser auf termine). */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1023 Nominierung sichtbar: Karte „Für dich“, Status, Folgen vor dem Senden, Chat erst beim Senden";
  const probleme = [], zeilen = [];
  const OFFEN = { id: 911, typ: "turnier", titel: "Hallenturnier Ost", datum: h.tagePlus(9), spielform: "4+1", wechsler: 3, teams: 1, untergrund: "halle" };
  const ALLE = { id: 912, typ: "turnier", titel: "Pokal West", datum: h.tagePlus(12), spielform: "4+1", wechsler: null };
  const FEST = { id: 913, typ: "turnier", titel: "Kinderfestival · Heim", datum: h.tagePlus(5), wechsler: null };
  const GES = { id: 914, typ: "turnier", titel: "Wintercup", datum: h.tagePlus(3), spielform: "4+1", wechsler: 3, nominierung_gesendet_at: new Date().toISOString() };
  const sb = h.supabaseAttrappe({
    kader: h.kaderZeilen(),
    termine: (u, req) => req.method() === "PATCH" ? { status: 204, body: "" } : (/typ=eq\.turnier/.test(decodeURIComponent(u.search)) ? [GES, FEST, OFFEN, ALLE] : []),
    rueckmeldungen: u => { const q = decodeURIComponent(u.search);
      if (/termin_id=eq\.912/.test(q)) return [{ spieler_id: 3 }, { spieler_id: 5 }];
      return [{ termin_id: 911, status: "zugesagt" }, { termin_id: 911, status: "zugesagt" }, { termin_id: 911, status: "abgesagt" }]; },
    nominierungen: (u, req) => req.method() !== "GET" ? { status: 201, body: "[]" } : [{ data: { "5": "nicht", "7": "dabei", _ovr: ["5"] } }],
    rufe_raum: [{ id: 77 }],
    rpc: { turnier_raeume_pflegen: 0 },
    funktionen: { "push-send": { ok: true, familien: 1, dabei: 1, pause: 0, sent: 0 } }
  });
  const s = await h.starten({ warten: 1500, supabase: sb });
  const r = await s.page.evaluate(async ([alle, fest, ges, offen]) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && (typeof homeNominierung !== "function" || typeof nomAlleSenden !== "function"); i++) await w(100);
    if (typeof homeNominierung !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const o = {};
    if (!document.getElementById("home-nominierung")) document.body.insertAdjacentHTML("beforeend", '<div id="home-nominierung"></div>');
    await homeNominierung(); await w(100);
    const karten = [...document.querySelectorAll("#home-nominierung .nom-karte")];
    o.karten = karten.map(k => (k.classList.contains("nom-gesendet") ? "G:" : "O:") + txt(k));
    o.inFuerDich = !!document.querySelector("#fd-bahn #home-nominierung");
    o.chips = [ges, fest, offen, alle, { ...offen, platz_status: "abgesagt" }].map(t => txt(new DOMParser().parseFromString(nomChip(t), "text/html").body));
    o.folgen = nomFolgenText(8, 6, 1);
    TM_TERMINE = [alle];
    const fragen = []; window.frageJaNein = async x => { fragen.push(x); return true; };
    const offenRaum = []; window.rufeOpen = id => offenRaum.push(id);
    await nomAlleSenden(912); await w(200);
    o.fragen = fragen.map(f => [f.titel, f.unter || "", f.text, f.ja]);
    o.offenRaum = offenRaum;
    return o;
  }, [ALLE, FEST, GES, OFFEN]).catch(x => ({ fehler: String(x) }));
  const gesendet = s.gesendet.slice(); const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["homeNominierung fehlt (Stand vor v1023)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  // a)
  const k = r.karten || [];
  if (k.length !== 3 || k.some(x => /Kinderfestival/.test(x))) probleme.push("a) Karten: " + k.join(" || "));
  else {
    const g = k.find(x => x.startsWith("G:")), o1 = k.find(x => /Hallenturnier Ost/.test(x)), o2 = k.find(x => /Pokal West/.test(x));
    if (!g || !/Wintercup/.test(g) || !/✓ Nominierung gesendet/.test(g) || !/Zum Turnier-Chat/.test(g)) probleme.push("a) gesendete Karte: " + g);
    if (!o1 || !/Nominierung offen/.test(o1) || !/noch nicht gesendet/.test(o1) || !/2 Zusagen/.test(o1) || !/1 Team · 8 Plätze · 🏟️ Halle/.test(o1) || !/Einteilen und senden/.test(o1) || !/Turnier-Chat öffnet/.test(o1)) probleme.push("a) offene Karte: " + o1);
    if (!o2 || !/Senden – alle Zugesagten dabei/.test(o2)) probleme.push("a) „Alle“-Karte: " + o2);
  }
  if (!r.inFuerDich) probleme.push("a) #home-nominierung steht nicht im Karussell „Für dich“");
  // b)
  if (JSON.stringify(r.chips) !== JSON.stringify(["✓ Nominierung gesendet", "", "⏳ Nominierung offen", "⏳ Nominierung offen", ""])) probleme.push("b) Chips: " + JSON.stringify(r.chips));
  // c)
  if (!/Push/.test(r.folgen) || !/Einteilung im Termin/.test(r.folgen) || !/Turnier-Chat öffnet/.test(r.folgen) || !/Spieltag übernimmt die 8 Kinder in 1 Team/.test(r.folgen)) probleme.push("c) Folgen: " + r.folgen);
  const g = fs.readFileSync(path.join(h.REPO, "md-gegner.js"), "utf8");
  if (!/async function teSenden[\s\S]{0,700}nomFolgenText\(/.test(g)) probleme.push("c) teSenden nennt die Folgen nicht");
  // d)
  const nom = gesendet.find(x => /nominierungen/.test(x.pfad) && x.methode === "POST");
  const d = nom && nom.body && nom.body.data;
  if (!d || d["3"] !== "dabei" || d["5"] !== "nicht" || d["7"] !== "dabei" || JSON.stringify(d._ovr) !== '["5"]') probleme.push("d) Nominierung: " + JSON.stringify(d));
  if (!gesendet.some(x => /termine/.test(x.pfad) && x.methode === "PATCH" && x.body && x.body.nominierung_gesendet_at)) probleme.push("d) Termin nicht als gesendet markiert");
  if (!gesendet.some(x => /push-send/.test(x.pfad) && x.body && x.body.art === "nominierung" && x.body.termin_id === 912)) probleme.push("d) push-send fehlt");
  if (!gesendet.some(x => /rpc\/turnier_raeume_pflegen/.test(x.pfad))) probleme.push("d) Raum nicht gepflegt");
  const f = r.fragen || [];
  if (f.length !== 2 || !/alle 1 Zugesagten/.test(f[0][1]) || !/Turnier-Chat öffnet/.test(f[0][2]) || f[1][0] !== "Nominierung gesendet" || f[1][3] !== "Zum Turnier-Chat") probleme.push("d) Dialoge: " + JSON.stringify(f));
  if (JSON.stringify(r.offenRaum) !== "[77]") probleme.push("d) Turnier-Chat geöffnet: " + JSON.stringify(r.offenRaum));
  // e)
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261211_v1023_turnierraum_beim_senden.sql"), "utf8");
  if (!/rufe_turnier_offen[\s\S]*nominierung_gesendet_at is not null/.test(m) || !/create trigger termin_nominierung_gesendet after update of nominierung_gesendet_at/.test(m) || /\+ 7\)/.test(m)) probleme.push("e) Migration: Raum nicht an das Senden gebunden");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  zeilen.push(`a) „Für dich“: ${k.length} Karten (offen, „Alle“, gesendet; Festival fehlt) · b) Status-Chip an der Terminzeile · c) vier Folgen vor dem Senden · d) „Alle“: Zusagen „dabei“, „nicht“ bleibt, Push, Raum, „Zum Turnier-Chat“ · e) Raum erst beim Senden`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
