/* v1049 · Clips vom Spieltag (Charles 20.12.2026, Entwurf freigegeben): Eltern laden bei Spiel und Turnier kurze Clips hoch.
   a) Termin-Fenster eines Turniers ab dem Spieltag: „🎬 Clips vom Turnier“ mit Kacheln (▶, Länge, „EUER“ beim eigenen),
      Knopf „🎥 Clip hochladen (bis 30 s)“ (≥ 44 px) und „noch 2 von 3 Clips frei“; vor dem Termin und beim Training kein Bereich.
   b) Zu langer Clip (75 s): rote Meldung „1:15 lang … höchstens 30 Sekunden“, kein Hochladen.
   c) Passender Clip (12 s, MP4): Upload nach videos/clips/<termin>/<konto>/…mp4, danach clip_anmelden mit Dauer und Größe.
   d) Abspielen: Vollbild ohne Download-Knopf; beim eigenen Clip „🗑 Löschen“ → clip_entfernen.
   e) Migration: Tabelle mit RLS (60 Tage), RPCs ohne anon, Grenze 3 je Familie, 7 Tage, Speicherregel nur eigener Pfad,
      QuickTime erlaubt; Tabelle in der Sicherung; Trainer-App räumt Abgelaufenes über die Speicher-Schnittstelle auf. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1049 Clips vom Spieltag: Eltern laden bis 30 s hoch, 3 je Familie, 60 Tage";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const UID = "11111111-1111-1111-1111-111111111111";
  const tok = "x." + Buffer.from(JSON.stringify({ sub: UID })).toString("base64") + ".y";
  const rpcs = [], uploads = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
    termin_clip: [{ id: 7, pfad: "clips/301/" + UID + "/a.mp4", dauer_s: 12, uploader: UID, created_at: "2026-12-20T10:00:00Z" }, { id: 8, pfad: "clips/301/x/b.mp4", dauer_s: 24, uploader: "andere", created_at: "2026-12-20T11:00:00Z" }],
    rpc: { clip_darf: { darf: true, frei: 2, grund: null }, clip_anmelden: (u, q) => { rpcs.push(["an", JSON.parse(q.postData() || "{}")]); return 9; }, clip_entfernen: (u, q) => { rpcs.push(["weg", JSON.parse(q.postData() || "{}")]); return "clips/301/" + UID + "/a.mp4"; } } }) });
  await s.page.route("**/storage/v1/object/**", (route, req) => {
    const u = req.url();
    if (/\/object\/sign\//.test(u)) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedURL: "/object/sign/videos/x?token=t" }) });
    if (req.method() === "POST") { uploads.push(u.replace(/^.*\/object\//, "")); return route.fulfill({ status: 200, contentType: "application/json", body: "{}" }); }
    return route.fulfill({ status: 200, body: "" });
  });
  const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const r = await s.page.evaluate(async ([tok, heute, morgen]) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && typeof tcEltern !== "function"; i++) await w(100);
    if (typeof tcEltern !== "function") return { fehlt: "tcEltern fehlt (Stand vor v1049)" };
    window.sbToken = () => tok; window.frageJaNein = async () => true; window.authRole = async () => "eltern";
    const T = { id: 301, typ: "turnier", titel: "Turnier", datum: heute }, V = { id: 302, typ: "turnier", datum: morgen }, TR = { id: 303, typ: "training", datum: heute };
    ELTERN_TERMINE = [T, V, TR];
    const o = {};
    o.slot = [tcSlotHtml(T) !== "", tcSlotHtml(TR) === ""];
    const box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:10003;background:#fff;width:390px;overflow:auto"; document.body.appendChild(box);
    box.innerHTML = tcSlotHtml(V); await tcEltern(V); o.vorher = txt(document.getElementById("td-clips"));
    box.innerHTML = tcSlotHtml(T); await tcEltern(T);
    const b = document.getElementById("td-clips"), hoch = b.querySelector(".tc-hoch");
    o.a = { text: txt(b), kacheln: b.querySelectorAll(".tc-clip").length, euer: [...b.querySelectorAll(".tc-clip")].map(k => /EUER/.test(k.textContent)), h: hoch ? Math.round(hoch.getBoundingClientRect().height) : 0 };
    // b/c: Dauer vortäuschen
    const datei = (sek, typ) => { const f = new File([new Uint8Array(2048)], "clip." + (typ === "video/quicktime" ? "mov" : "mp4"), { type: typ }); f._sek = sek; return f; };
    window._tcDauerLesen = async f => f._sek;
    const input = { files: [datei(75, "video/mp4")], value: "" };
    await tcHochladen(301, input); o.b = txt(document.getElementById("tc-status"));
    await tcHochladen(301, { files: [datei(12, "video/mp4")], value: "" }); await w(200);
    // d) Abspielen und Löschen
    await tcEltern(T); await tcAbspielen(301, 7); await w(100);
    const m = document.getElementById("tv-modal"); const v = m && m.querySelector("video");
    o.d = { dialog: !!m && m.getAttribute("role") === "dialog", nodl: v ? /nodownload/.test(v.getAttribute("controlsList") || "") : false, weg: !!(m && m.querySelector(".tc-weg")) };
    if (m && m.querySelector(".tc-weg")) { await tcEntfernen(301, 7); await w(100); }
    m && m.remove();
    await tcAbspielen(301, 8); await w(100); const m2 = document.getElementById("tv-modal"); o.d.fremdWeg = !!(m2 && m2.querySelector(".tc-weg")); m2 && m2.remove();
    return o;
  }, [tok, tag(0), tag(1)]).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  pruef(r.slot[0] && r.slot[1] && r.vorher === "" && /Clips vom Turnier/.test(r.a.text) && r.a.kacheln === 2 && r.a.euer.join() === "true,false" && r.a.h >= 44 && /noch 2 von 3 Clips frei/.test(r.a.text),
    "a) Bereich mit 2 Kacheln (eigener mit „EUER“), Knopf " + r.a.h + " px, „noch 2 von 3“; vorher und beim Training nichts", "a) " + JSON.stringify([r.slot, r.vorher, r.a]));
  pruef(/1:15 lang/.test(r.b) && /höchstens 30 Sekunden/.test(r.b), "b) zu langer Clip abgewiesen", "b) " + r.b);
  const an = rpcs.find(x => x[0] === "an");
  pruef(uploads.length === 1 && new RegExp("^videos/clips/301/" + UID + "/[A-Za-z0-9_-]+\\.mp4$").test(uploads[0]) && an && an[1].p_dauer === 12 && an[1].p_termin === 301 && an[1].p_groesse === 2048,
    "c) Upload in den eigenen Pfad, clip_anmelden mit 12 s", "c) " + JSON.stringify({ uploads, an }));
  pruef(r.d.dialog && r.d.nodl && r.d.weg && !r.d.fremdWeg && rpcs.some(x => x[0] === "weg" && x[1].p_id === 7),
    "d) Abspielen ohne Download, eigener Clip löschbar, fremder nicht", "d) " + JSON.stringify([r.d, rpcs]));
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261220_v1049_termin_clips.sql"), "utf8");
  const vw = fs.readFileSync(path.join(h.REPO, "views.js"), "utf8"), ta = fs.readFileSync(path.join(h.REPO, "md-termin-anhang.js"), "utf8");
  pruef(/enable row level security/.test(m) && /interval '60 days'/.test(m) && /v_n < 3/.test(m) && /v_tag \+ 7/.test(m) && !/to anon/.test(m) && /from public, anon/.test(m)
      && /auth\.uid\(\)::text \|\| '\/%'/.test(m) && /video\/quicktime/.test(m) && /"termin_clip"/.test(vw) && /clips_abgelaufen/.test(ta) && /storage\/v1\/object\/videos/.test(ta),
    "e) Migration, Sicherung und Aufräumen", "e) Migration/Sicherung/Aufräumen unvollständig");
  pruef(!fe.length, "keine Konsolenfehler", "Konsolenfehler: " + fe.join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
