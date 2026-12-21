/* v1051 · Charles 21.12.2026: Clips bis 100 MB (Grenze des Cloudflare-Workers im kostenlosen Tarif) und 5 je Kind und Termin
   statt 3 je Familie („auf der Ebene der Kinder, nicht auf Eltern-Einzelaccount“).
   a) App: 99 MB gehen in den Upload, 101 MB werden mit Meldung „Höchstens 100 MB“ abgewiesen; „noch 9 von 10 Clips frei“
      nimmt die Zahl aus clip_darf (max).
   b) Worker: 100 MB angenommen, mehr mit 413 abgewiesen.
   c) Migration: Größen-Grenze 100 000 000, clip_darf mit 5 je Kind (_clip_kinder), Trainer ohne Grenze, ohne anon. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1051 Clips bis 100 MB, 5 je Kind und Termin";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const UID = "11111111-1111-1111-1111-111111111111";
  const tok = "x." + Buffer.from(JSON.stringify({ sub: UID })).toString("base64") + ".y";
  const uploads = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
    termin_clip: [], rpc: { clip_darf: { darf: true, frei: 9, max: 10, grund: null }, clip_anmelden: 9 } }) });
  await s.page.route(/adler-clips\./, (route, req) => { if (req.method() === "PUT") uploads.push(req.url()); return route.fulfill({ status: 201, contentType: "application/json", body: "{}" }); });
  const r = await s.page.evaluate(async tok => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && typeof tcEltern !== "function"; i++) await w(100);
    if (typeof TC_MAX_MB === "undefined" || TC_MAX_MB !== 100) return { fehlt: "TC_MAX_MB ist nicht 100 (Stand vor v1051)" };
    window.sbToken = () => tok;
    const T = { id: 301, typ: "spiel", datum: "2026-12-19" }; ELTERN_TERMINE = [T];
    const box = document.createElement("div"); box.innerHTML = tcSlotHtml(T); document.body.appendChild(box); await tcEltern(T);
    const o = { frei: txt(box.querySelector(".tc-frei")) };
    window._tcDauerLesen = async () => 12;
    const datei = mb => { const f = new File([new Uint8Array(1)], "c.mp4", { type: "video/mp4" }); Object.defineProperty(f, "size", { value: mb * 1e6 }); return f; };
    await tcHochladen(301, { files: [datei(101)], value: "" }); o.zuGross = txt(document.getElementById("tc-status"));
    return o;
  }, tok).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  pruef(/noch 9 von 10 Clips frei/.test(r.frei), "a) „noch 9 von 10 Clips frei“ aus clip_darf", "a) Anzeige: " + r.frei);
  pruef(/101 MB/.test(r.zuGross) && /Höchstens 100 MB/.test(r.zuGross) && !uploads.length, "a) 101 MB abgewiesen, nichts hochgeladen", "a) 101 MB: " + r.zuGross + " · Uploads " + uploads.length);
  const w = fs.readFileSync(path.join(h.REPO, "tools/clips-worker/worker.mjs"), "utf8");
  pruef(/const MAX = 100000000;/.test(w), "b) Worker-Grenze 100 MB", "b) Worker-Grenze nicht 100 MB");
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261221_v1051_clips_100mb_je_kind.sql"), "utf8");
  pruef(/groesse between 1 and 100000000/.test(m) && /v_max := 5 \* greatest\(1, public\._clip_kinder\(\)\)/.test(m) && /'frei',99,'max',99/.test(m) && /from public, anon/.test(m) && !/to anon/.test(m),
    "c) Migration: 100 MB, 5 je Kind, Trainer ohne Grenze", "c) Migration unvollständig");
  pruef(!fe.length, "keine Konsolenfehler", "Konsolenfehler: " + fe.join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
