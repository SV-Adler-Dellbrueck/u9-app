/* v1030 · Charles 12.12.2026 (Bildschirmfoto „Spiel nachbereiten“ zu einem abgesagten Spiel): „Wenn ein Spiel oder Turnier
   oder Training ausgefallen ist, dann das im Tagebuch hinterlegen mit Grund und nicht mehr nachfragen auf der Startseite.“
   a) fazitOffene (To-do „Spiel nachbereiten“ unter „Für dich“) liefert ein abgesagtes Spiel nicht mehr – ein gelaufenes schon
   b) Tagebuch: unter „Nicht nachbereitet“ stehen abgesagtes Spiel und abgesagtes Training mit „❌ Ausgefallen – <Grund>“;
      ein „Nichts eintragen“ zum selben Termin steht nicht doppelt da, ein anderes schon; die Zahl im Kopf stimmt */
"use strict";
module.exports = async function (h) {
  const titel = "v1030 Ausgefallene Termine: keine Nachfrage mehr, mit Grund im Tagebuch";
  const probleme = [], zeilen = [];
  const gestern = h.tagePlus(-1), vorgestern = h.tagePlus(-2), vor3 = h.tagePlus(-3);
  const termine = [
    { id: 51, datum: gestern, uhrzeit: "10:00", uhrzeit_ende: "11:00", typ: "spiel", gegner: "Gegner Aus", platz_status: "abgesagt", platz_status_note: "Zu wenige Kinder", trainer_status: { Charles: "ja" } },
    { id: 52, datum: vorgestern, uhrzeit: "10:00", uhrzeit_ende: "11:00", typ: "spiel", gegner: "Gegner Lief", platz_status: "normal", trainer_status: { Charles: "ja" } },
    { id: 54, datum: vor3, uhrzeit: "10:00", uhrzeit_ende: "11:00", typ: "spiel", gegner: "Gegner Offen", platz_status: null, trainer_status: { Charles: "ja" } },
    { id: 53, datum: vor3, uhrzeit: "17:00", uhrzeit_ende: "18:15", typ: "training", platz_status: "abgesagt", platz_status_note: "Platz gesperrt", trainer_status: { Charles: "ja" } }];
  const verz = [
    { id: 1, autor: "Charles", schluessel: "t51", datum: gestern, art: "spiel", grund: "keine_zeit", notiz: null },
    { id: 2, autor: "Charles", schluessel: "t52", datum: vorgestern, art: "spiel", grund: "nicht_dabei", notiz: null }];
  const s = await h.starten({ hoehe: 1600, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), profiles: [{ name: "Charles", rolle: "trainer" }], termine,
    einheit_bewertung: [], event_bewertung: [], tagebuch_eintrag: [], tagebuch_punkt: [], tagebuch_kind: [],
    nachbereitung_verzicht: verz }) });
  const r = await s.page.evaluate(async () => {
    const warte = ms => new Promise(x => setTimeout(x, ms));
    const bis = async (f, n) => { for (let i = 0; i < (n || 60) && !f(); i++) await warte(50); return f(); };
    window.trainerMe = async () => "Charles";
    if (typeof sbToken !== "function" || !sbToken()) window.sbToken = () => "t";
    if (typeof fazitOffene !== "function" || typeof tagebuchListe !== "function") return { fehlt: true };
    const out = {};
    out.a = ((await fazitOffene(14)) || []).map(t => Number(t.id));
    document.getElementById("tb-liste")?.remove();
    const box = document.createElement("div"); box.id = "tb-liste"; document.body.appendChild(box);
    await tagebuchListe(); await bis(() => box.querySelector("details.tb-verzicht"), 60);
    const det = box.querySelector("details.tb-verzicht");
    out.b = { kopf: det ? det.querySelector("summary").textContent.trim() : null,
      ausfall: [...box.querySelectorAll(".tb-ausfall-zeile")].map(z => z.textContent.replace(/\s+/g, " ").trim()),
      verzicht: [...box.querySelectorAll(".tb-verzicht-zeile")].map(z => z.getAttribute("data-schluessel")) };
    return out;
  }).catch(x => ({ fehler: String(x) }));
  await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["fazitOffene oder tagebuchListe fehlt"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (r.a.includes(51) || r.a.includes(53) || !r.a.includes(54)) probleme.push("a) fazitOffene: " + JSON.stringify(r.a));
  else zeilen.push("a) „Spiel nachbereiten“: abgesagtes Spiel fehlt, gelaufenes steht da");
  const b = r.b, aus = b.ausfall.join(" | ");
  if (b.ausfall.length !== 2 || !/Spiel „Gegner Aus“.*❌ Ausgefallen – Zu wenige Kinder/.test(aus) || !/Training.*❌ Ausgefallen – Platz gesperrt/.test(aus)
      || b.verzicht.includes("t51") || !b.verzicht.includes("t52") || !/Nicht nachbereitet · 3/.test(b.kopf || ""))
    probleme.push("b) Tagebuch: " + JSON.stringify(b));
  else zeilen.push(`b) Tagebuch „${b.kopf}“: ${aus}; „Nichts eintragen“ zum selben Spiel nicht doppelt`);
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
