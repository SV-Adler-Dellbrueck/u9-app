/* v1025 · Charles 11.12.2026 (C-Lizenz 6.0, Sommervorbereitung 2027 „Adler-Flugschule“): „Die Belastungsstufe jeder Einheit soll
   in den Terminen sichtbar sein: RT (leicht, grün), TT (mittel, gelb), FF (hoch, rot), Spiel (rot), Zusatz „+TW“ = 30 Min.
   Torwart-Einheit parallel.“ Kacheln: neues Feld, nur für Trainer; Platzhalter sichtbar, ohne Erinnerung, ohne Elterndienste.

   a) Trainer-Terminzeile: Chip mit Kürzel und Wort (Farbe nie allein), „+TW“, „⏳ noch offen“; ohne Angaben kein Chip.
   b) Termin-Editor: Belastung für Training/Spiel/Turnier/Event, „+TW“ nur beim Training, Platzhalter; Speichern schreibt
      belastung, tw_parallel, platzhalter.
   c) Eltern: Platzhalter fehlen in „Rückmeldung fehlt“ und in der Turnier-Kachel, kein Tee; die Belastung zeigt die Eltern-App nicht.
   d) Kein Push und keine Elterndienste für Platzhalter: push-cron zählt sie nicht als aktiv, die Grillhütten-Planung lässt sie aus,
      die Nominierungskarte ebenso. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1025 Belastungsstufe RT/TT/FF/Spiel, +TW und Platzhalter (Sommervorbereitung 2027)";
  const probleme = [];
  const TR = { id: 951, typ: "training", titel: "Training – Abflug W1 (Zeit vorläufig)", datum: h.tagePlus(5), uhrzeit: "16:45:00", belastung: "TT", tw_parallel: true, platzhalter: false };
  const PH = { id: 952, typ: "turnier", titel: "Testspiel oder Testturnier 4+1 (Gegner offen)", datum: h.tagePlus(6), belastung: "SPIEL", tw_parallel: false, platzhalter: true, heim: false };
  const gespeichert = [];
  const sb = h.supabaseAttrappe({ termine: (u, req) => { if (req.method() === "PATCH") { gespeichert.push(JSON.parse(req.postData() || "{}")); return { status: 204, body: "" }; } return [TR, PH]; } });
  const s = await h.starten({ warten: 1500, supabase: sb });
  const r = await s.page.evaluate(async ([tr, ph]) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && (typeof tmRow !== "function" || typeof tmEdit !== "function"); i++) await w(100);
    if (typeof belastungChips !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const o = {}, box = document.createElement("div"); document.body.appendChild(box);
    box.innerHTML = tmRow(tr) + tmRow(ph) + tmRow({ id: 953, typ: "training", datum: tr.datum });
    o.zeilen = [...box.querySelectorAll(".tm-zeile")].map(z => [...z.querySelectorAll(".bl-chip")].map(txt));
    o.punktAllein = [...box.querySelectorAll(".bl-chip")].every(c => c.textContent.trim().length > 1);
    box.remove();
    TM_TERMINE = [tr, ph];
    tmEdit(951); await w(100);
    o.editor = { bel: [...document.querySelectorAll("#te-belastung .seg-btn")].map(b => b.dataset.val + (b.classList.contains("active") ? "*" : "")), tw: !!document.getElementById("te-twpar"), ph: !!document.getElementById("te-platzhalter") };
    document.querySelector('#te-belastung [data-val="FF"]').click();
    document.getElementById("te-twpar").click(); document.getElementById("te-platzhalter").click();
    if (typeof tmEditSave === "function") { try { await tmEditSave(951); } catch (e) { o.saveFehler = String(e); } }
    await w(200);
    document.getElementById("tm-edit-modal")?.remove();
    tmEdit(952); await w(100); o.editorTurnierTw = !!document.getElementById("te-twpar"); document.getElementById("tm-edit-modal")?.remove();
    return o;
  }, [TR, PH]).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["belastungChips fehlt (Stand vor v1025)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (JSON.stringify(r.zeilen) !== JSON.stringify([["TT · mittel", "+TW"], ["Spiel · hoch", "⏳ noch offen"], []]) || !r.punktAllein) probleme.push("a) Chips: " + JSON.stringify(r.zeilen));
  if (r.editor.bel.join() !== "RT,TT*,FF,SPIEL" || !r.editor.tw || !r.editor.ph || r.editorTurnierTw) probleme.push("b) Editor: " + JSON.stringify(r.editor) + " TW beim Turnier: " + r.editorTurnierTw);
  const g = gespeichert[gespeichert.length - 1] || {};
  if (g.belastung !== "FF" || g.tw_parallel !== false || g.platzhalter !== true) probleme.push("b) Speichern: " + JSON.stringify({ belastung: g.belastung, tw: g.tw_parallel, ph: g.platzhalter }) + (r.saveFehler || ""));

  // c) Eltern
  const e = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 360, hoehe: 800 });
  const re = await e.page.evaluate(async ([tr, ph]) => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof elternOffeneRsvpHtml !== "function"; i++) await w(100);
    const ev = { ...ph, id: 954, typ: "event", titel: "Offenes Event", platzhalter: true }, ev2 = { ...ev, id: 955, titel: "Echtes Event", platzhalter: false };
    const kids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
    const html = elternOffeneRsvpHtml([ev, ev2], kids, {}, null);
    return { offen: html, tee: [teeTermin(ph), teeTermin({ ...ph, platzhalter: false })], belastungFn: typeof belastungChips };
  }, [TR, PH]);
  const fe2 = e.fehler(); await e.schliessen();
  if (/Offenes Event/.test(re.offen) || !/Echtes Event/.test(re.offen)) probleme.push("c) „Rückmeldung fehlt“ zeigt den Platzhalter oder das echte Event nicht");
  if (re.tee.join() !== "false,true") probleme.push("c) Tee bei Platzhalter: " + re.tee.join());
  const ep = fs.readFileSync(path.join(h.REPO, "md-eltern-portal.js"), "utf8");
  if (/belastungChips|\.belastung\b|tw_parallel/.test(ep + fs.readFileSync(path.join(h.REPO, "md-kasse.js"), "utf8"))) probleme.push("c) Eltern-Ansichten zeigen die Belastung");
  if (!/typ==="turnier"&&!t\.platzhalter&&!elternIstFestival\(t\)/.test(ep)) probleme.push("c) Turnier-Kachel der Eltern lässt Platzhalter nicht aus");
  // d)
  const pc = fs.readFileSync(path.join(h.REPO, "supabase/functions/push-cron/index.ts"), "utf8");
  if (!/const aktiv = \(x: any\) => x && x\.platz_status !== "abgesagt" && !x\.platzhalter/.test(pc) || (pc.match(/platz_status,platzhalter/g) || []).length !== 3) probleme.push("d) push-cron schließt Platzhalter nicht aus");
  if (!/heim=is\.true&platzhalter=is\.false&typ=in\.\(spiel,turnier\)/.test(fs.readFileSync(path.join(h.REPO, "md-kasse.js"), "utf8"))) probleme.push("d) Grillhütten-Planung nimmt Platzhalter mit");
  if (!/function nomRelevant\(t\)\{ return !!t&&t\.typ==="turnier"&&!t\.platzhalter/.test(fs.readFileSync(path.join(h.REPO, "md-gegner.js"), "utf8"))) probleme.push("d) Nominierungskarte nimmt Platzhalter mit");
  const mig = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261211_v1025_belastung_platzhalter.sql"), "utf8");
  if (!/belastung in \('RT','TT','FF','SPIEL'\)/.test(mig) || !/tw_parallel boolean not null default false/.test(mig) || !/platzhalter boolean not null default false/.test(mig)) probleme.push("Migration v1025 unvollständig");
  if (fe.length) probleme.push("Konsole Trainer: " + fe.slice(0, 2).join(" | "));
  if (fe2.length) probleme.push("Konsole Eltern: " + fe2.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : ["a) „TT · mittel“ + „+TW“, „Spiel · hoch“ + „⏳ noch offen“ · b) Editor speichert FF, ohne TW, Platzhalter; +TW nur beim Training · c) Eltern: kein Platzhalter in „Rückmeldung fehlt“, kein Tee, keine Belastung · d) push-cron, Grillhütte und Nominierung lassen Platzhalter aus"]);
};
