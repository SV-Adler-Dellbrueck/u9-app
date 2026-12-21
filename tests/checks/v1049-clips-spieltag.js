/* v1049 · Clips vom Spieltag (Charles 20.12.2026, Entwurf freigegeben): Eltern laden bei Spiel und Turnier kurze Clips hoch.
   a) Termin-Fenster eines Turniers ab dem Spieltag: „🎬 Clips vom Turnier“ mit Kacheln (▶, Länge, „EUER“ beim eigenen),
      Knopf „🎥 Clip hochladen (bis 30 s)“ (≥ 44 px) und „noch 2 von 3 Clips frei“; vor dem Termin und beim Training kein Bereich.
   b) Zu langer Clip (75 s): rote Meldung „1:15 lang … höchstens 30 Sekunden“, kein Hochladen.
   c) Passender Clip (12 s, MP4): PUT an den Worker /u/clips/<termin>/<konto>/…mp4, danach clip_anmelden mit Dauer und Größe.
   d) Abspielen über die signierte Adresse des Workers, Vollbild ohne Download-Knopf; eigener Clip „🗑 Löschen“ →
      clip_entfernen, danach DELETE am Worker; fremder Clip ohne Löschen.
   e) Migration: Tabelle mit RLS ohne Ablauf (Charles: „nichts löschen“), RPCs ohne anon, Grenze 3 je Familie, 7 Tage,
      clip_rolle und clip_speicher; kein Supabase-Speicher; Tabelle in der Sicherung; Service Worker cacht den Worker nicht.
   g) „Alle Termine“ → Reiter „Vergangene“: Saison rückwärts mit Monatskopf, Zahl der Fotos und Clips, „📸 Fotos“ und
      „🎬 Clips“ (≥ 44 px), abgesagter Termin ohne Knöpfe; Reiter mit aria-pressed und ✓.
   f) Worker (tools/clips-worker/worker.mjs) mit nachgebautem R2 und Supabase: ohne Anmeldung 401, fremder Pfad 403,
      falsches Format 415, zu groß 413, „voll“ 403, Hochladen 201; Signieren nur für angemeldete Clips; Range 206;
      falsche oder abgelaufene Signatur 403; Löschen erst ohne Zeile, fremd nur als Trainer; ein einziger Schlüssel. */
"use strict";
const fs = require("fs"), path = require("path"), url = require("url");
/* Worker mit nachgebautem R2 und Supabase durchspielen (Node hat Request/Response/crypto.subtle) */
async function wProbe(datei) {
  try {
    const W = (await import(url.pathToFileURL(datei).href)).default;
    const store = new Map();
    const R2 = {
      async get(k, o) { const v = store.get(k); if (!v) return null; let b = v.b, range;
        if (o && o.range) { const r = o.range; const off = r.suffix != null ? v.b.length - r.suffix : r.offset; const len = r.length != null ? r.length : v.b.length - off; b = v.b.slice(off, off + len); range = r; }
        return { body: b, size: v.b.length, range, httpMetadata: v.m, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; },
      async head(k) { return store.has(k) ? {} : null; },
      async put(k, body, o) { if (o && o.onlyIf && store.has(k)) return null; const b = body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer()); store.set(k, { b, m: o && o.httpMetadata }); return {}; },
      async delete(k) { store.delete(k); }
    };
    const UID = "11111111-1111-1111-1111-111111111111", FREMD = "22222222-1111-1111-1111-111111111111";
    const zeilen = new Set(); let darf = { darf: true }, rolle = "eltern";
    const altFetch = globalThis.fetch;
    globalThis.fetch = async (u, init) => { u = String(u); const auth = (init.headers || {}).Authorization || "";
      if (u.endsWith("/auth/v1/user")) return auth === "Bearer gut" ? new Response(JSON.stringify({ id: UID })) : new Response("{}", { status: 401 });
      if (u.includes("/rpc/clip_darf")) return new Response(JSON.stringify(darf));
      if (u.includes("/rpc/clip_rolle")) return new Response(JSON.stringify(rolle));
      if (u.includes("/termin_clip?")) { const p = decodeURIComponent(u.split("pfad=eq.")[1]); return new Response(JSON.stringify(zeilen.has(p) ? [{ id: 1 }] : [])); }
      return new Response("?", { status: 500 }); };
    try {
      const env = { CLIPS: R2, SB_URL: "https://sb", SB_KEY: "k", ERLAUBT: "https://sv-adler-dellbrueck.github.io" };
      const req = (method, p, o = {}) => new Request("https://w" + p, { method, headers: { Origin: "https://sv-adler-dellbrueck.github.io", ...(o.h || {}) }, body: o.body, duplex: "half" });
      const P = `clips/301/${UID}/abc.mp4`, daten = new Uint8Array(1000).map((_, i) => i % 256);
      const hoch = (pfad, h) => W.fetch(req("PUT", "/u/" + pfad, { h: { Authorization: "Bearer gut", "Content-Type": "video/mp4", "Content-Length": "1000", ...h }, body: daten }), env);
      const e = {};
      e.ohneAnmeldung = (await hoch(P, { Authorization: "" })).status;
      e.fremderPfad = (await hoch(`clips/301/${FREMD}/x.mp4`)).status;
      e.falschesFormat = (await hoch(P, { "Content-Type": "video/webm" })).status;
      e.zuGross = (await hoch(P, { "Content-Length": "120000000" })).status;   // v1051: Grenze 100 MB
      darf = { darf: false, grund: "voll" }; e.voll = (await hoch(P)).status; darf = { darf: true };
      e.hoch = (await hoch(P)).status;
      const sign = () => W.fetch(req("POST", "/sign", { h: { Authorization: "Bearer gut" }, body: JSON.stringify({ pfad: P }) }), env);
      e.signOhneZeile = (await sign()).status;
      zeilen.add(P);
      const s = await (await sign()).json();
      e.signUrl = /^\/v\/clips\/.+\?exp=\d+&sig=[0-9a-f]{64}$/.test(s.url);
      e.ganz = (await W.fetch(req("GET", s.url), env)).status;
      const r = await W.fetch(req("GET", s.url, { h: { Range: "bytes=100-199" } }), env); const rb = new Uint8Array(await r.arrayBuffer());
      e.range = `${r.status} ${r.headers.get("Content-Range")} ${rb[0]}`;
      e.falscheSig = (await W.fetch(req("GET", s.url.replace(/sig=../, "sig=00")), env)).status;
      e.abgelaufen = (await W.fetch(req("GET", s.url.replace(/exp=\d+/, "exp=1000")), env)).status;
      const weg = p => W.fetch(req("DELETE", "/u/" + p, { h: { Authorization: "Bearer gut" } }), env);
      e.loeschenMitZeile = (await weg(P)).status;
      zeilen.delete(P);
      store.set(`clips/301/${FREMD}/f.mp4`, { b: daten, m: {} });
      e.fremdLoeschenEltern = (await weg(`clips/301/${FREMD}/f.mp4`)).status;
      rolle = "trainer";
      e.fremdLoeschenTrainer = `${(await weg(`clips/301/${FREMD}/f.mp4`)).status} ${store.has(`clips/301/${FREMD}/f.mp4`)}`;
      e.eigenLoeschen = `${(await weg(P)).status} ${store.has(P)}`;
      e.schluesselEiner = [...store.keys()].filter(k => k.startsWith("_intern")).length;
      return e;
    } finally { globalThis.fetch = altFetch; }
  } catch (x) { return { fehler: String(x) }; }
}
module.exports = async function (h) {
  const titel = "v1049 Clips vom Spieltag: Eltern laden bis 30 s hoch, 3 je Familie, vergangene Termine, Ablage in R2";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const UID = "11111111-1111-1111-1111-111111111111";
  const tok = "x." + Buffer.from(JSON.stringify({ sub: UID })).toString("base64") + ".y";
  const rpcs = [], uploads = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
    termine: (u) => /datum=lte/.test(u.search) ? [
      { id: 501, typ: "turnier", titel: "Hallenturnier", datum: "2026-12-19", ort: "Hallenweg 3, 50389 Wesseling" },
      { id: 502, typ: "training", titel: "", datum: "2026-12-18", platz: "Käfig" },
      { id: 503, typ: "training", titel: "", datum: "2026-12-14", platz_status: "abgesagt" }] : [],
    termin_media: (u) => /termin_id=in/.test(u.search) ? [{ termin_id: 501 }, { termin_id: 501 }] : [],
    termin_clip: (u) => /termin_id=in/.test(u.search) ? [{ termin_id: 501 }] : [{ id: 7, pfad: "clips/301/" + UID + "/a.mp4", dauer_s: 12, uploader: UID, created_at: "2026-12-20T10:00:00Z" }, { id: 8, pfad: "clips/301/x/b.mp4", dauer_s: 24, uploader: "andere", created_at: "2026-12-20T11:00:00Z" }],
    rpc: { clip_darf: { darf: true, frei: 2, max: 3, grund: null }, clip_anmelden: (u, q) => { rpcs.push(["an", JSON.parse(q.postData() || "{}")]); return 9; }, clip_entfernen: (u, q) => { rpcs.push(["weg", JSON.parse(q.postData() || "{}")]); return "clips/301/" + UID + "/a.mp4"; } } }) });
  const loeschungen = [];
  await s.page.route(/adler-clips\./, (route, req) => {
    const u = req.url();
    if (/\/sign$/.test(u)) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: "/v/x?exp=1&sig=ab" }) });
    if (req.method() === "PUT") { uploads.push([u.replace(/^.*\/u\//, ""), req.headers()["authorization"] || ""]); return route.fulfill({ status: 201, contentType: "application/json", body: "{}" }); }
    if (req.method() === "DELETE") { loeschungen.push(u.replace(/^.*\/u\//, "")); return route.fulfill({ status: 204, body: "" }); }
    return route.fulfill({ status: 200, body: "" });
  });
  const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const r = await s.page.evaluate(async ([tok, heute, morgen]) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && typeof tcEltern !== "function"; i++) await w(100);
    if (typeof tcEltern !== "function") return { fehlt: "tcEltern fehlt (Stand vor v1049)" };
    if (typeof TC_WORKER !== "undefined") TC_WORKER = "https://adler-clips.WORKER.workers.dev";   // Platzhalter selbst setzen (seit v1050 steht die echte Adresse)
    const ohneWorker = typeof tcAktiv === "function" && !tcAktiv() && tcSlotHtml({ id: 1, typ: "spiel", datum: heute }) === "";
    TC_WORKER = "https://adler-clips.test.workers.dev";   // wie nach dem Anlegen des Workers
    window.sbToken = () => tok; window.frageJaNein = async () => true; window.authRole = async () => "eltern";
    const T = { id: 301, typ: "turnier", titel: "Turnier", datum: heute }, V = { id: 302, typ: "turnier", datum: morgen }, TR = { id: 303, typ: "training", datum: heute };
    ELTERN_TERMINE = [T, V, TR];
    const o = { ohneWorker };
    o.slot = [tcSlotHtml(T) !== "", tcSlotHtml(TR) !== "", tcSlotHtml({ id: 9, typ: "event" }) === ""];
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
    o.d = { dialog: !!m && m.getAttribute("role") === "dialog", nodl: v ? /nodownload/.test(v.getAttribute("controlsList") || "") : false, weg: !!(m && m.querySelector(".tc-weg")), src: v ? v.getAttribute("src") : "" };
    if (m && m.querySelector(".tc-weg")) { await tcEntfernen(301, 7); await w(100); }
    m && m.remove();
    await tcAbspielen(301, 8); await w(100); const m2 = document.getElementById("tv-modal"); o.d.fremdWeg = !!(m2 && m2.querySelector(".tc-weg")); m2 && m2.remove();
    return o;
  }, [tok, tag(0), tag(1)]).catch(x => ({ fehler: String(x) }));
  // g) vergangene Termine
  const g = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    if (typeof elternTermineOpen !== "function") return { fehlt: true };
    TC_WORKER = "https://adler-clips.test.workers.dev";
    await elternTermineOpen(); await w(200);
    const vk = document.querySelector('.et-reiter [data-r="v"]'); if (!vk) return { reiter: false };
    vk.click(); for (let i = 0; i < 30 && !document.querySelector(".et-v-karte"); i++) await w(100);
    const kk = [...document.querySelectorAll(".et-v-karte")];
    const o = { reiter: vk.getAttribute("aria-pressed") === "true" && /✓/.test(vk.textContent), kommendVersteckt: document.getElementById("et-kommend").hidden,
      monate: [...document.querySelectorAll(".et-v-monat")].map(txt), karten: kk.map(k => [k.dataset.termin, txt(k.querySelector(".et-v-zahl")), !!k.querySelector(".et-v-fotos"), !!k.querySelector(".et-v-clips")]),
      h: kk[0] && kk[0].querySelector(".et-v-fotos") ? Math.round(kk[0].querySelector(".et-v-fotos").getBoundingClientRect().height) : 0 };
    document.getElementById("et-modal")?.remove();
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  pruef(r.ohneWorker, "a) ohne Worker-Adresse bleibt der Clip-Bereich unsichtbar", "a) Clip-Bereich trotz Platzhalter sichtbar");
  pruef(r.slot[0] && r.slot[1] && r.vorher === "" && /Clips vom Turnier/.test(r.a.text) && r.a.kacheln === 2 && r.a.euer.join() === "true,false" && r.a.h >= 44 && /noch 2 von 3 Clips frei/.test(r.a.text),
    "a) Bereich mit 2 Kacheln (eigener mit „EUER“), Knopf " + r.a.h + " px, „noch 2 von 3“; vor dem Termin nichts, Training hat den Bereich (v1049: Clips auch beim Training)", "a) " + JSON.stringify([r.slot, r.vorher, r.a]));
  pruef(/1:15 lang/.test(r.b) && /höchstens 30 Sekunden/.test(r.b), "b) zu langer Clip abgewiesen", "b) " + r.b);
  const an = rpcs.find(x => x[0] === "an");
  pruef(uploads.length === 1 && new RegExp("^clips/301/" + UID + "/[A-Za-z0-9_-]+\\.mp4$").test(uploads[0][0]) && /^Bearer x\./.test(uploads[0][1]) && an && an[1].p_dauer === 12 && an[1].p_termin === 301 && an[1].p_groesse === 2048,
    "c) PUT an den Worker in den eigenen Pfad mit Anmeldung, clip_anmelden mit 12 s", "c) " + JSON.stringify({ uploads, an }));
  pruef(r.d.dialog && r.d.nodl && r.d.weg && !r.d.fremdWeg && /adler-clips\..*\/v\/x\?exp=1&sig=ab$/.test(r.d.src) && rpcs.some(x => x[0] === "weg" && x[1].p_id === 7) && loeschungen.some(x => /a\.mp4$/.test(x)),
    "d) Abspielen über die signierte Worker-Adresse ohne Download, eigener Clip löschbar (Zeile, dann Datei), fremder nicht", "d) " + JSON.stringify([r.d, rpcs, loeschungen]));
  const gk = (g.karten || []);
  pruef(g.reiter && g.kommendVersteckt && gk.length === 3 && gk[0][0] === "501" && /📸 2 Fotos · 🎬 1 Clip/.test(gk[0][1]) && gk[0][2] && gk[0][3] && /noch keine Fotos/.test(gk[1][1]) && !gk[2][2] && /fällt aus/.test(gk[2][1]) && g.h >= 44 && (g.monate || []).length >= 1,
    "g) „Vergangene“: 3 Termine rückwärts mit Zahlen, Fotos/Clips-Knöpfe " + g.h + " px, abgesagter ohne Knöpfe", "g) " + JSON.stringify(g));
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261220_v1049_termin_clips.sql"), "utf8");
  const vw = fs.readFileSync(path.join(h.REPO, "views.js"), "utf8"), ta = fs.readFileSync(path.join(h.REPO, "md-termin-anhang.js"), "utf8");
  const sw = fs.readFileSync(path.join(h.REPO, "sw.js"), "utf8");
  pruef(/enable row level security/.test(m) && !/interval '60 days'/.test(m) && /using \(public\.sitzung_gueltig\(\)\)/.test(m) && /v_n < 3/.test(m) && /v_heute < v_tag then/.test(m) && !/v_tag \+ 7/.test(m) && /'training','spiel','turnier'/.test(m) && !/to anon/.test(m) && /from public, anon/.test(m)
      && /function public\.clip_rolle/.test(m) && /function public\.clip_speicher/.test(m) && !/storage\.(objects|buckets)/.test(m) && /"termin_clip"/.test(vw)
      && !/clips_abgelaufen/.test(ta) && /url\.includes\("adler-clips\."\)\)return/.test(sw),
    "e) Migration ohne Ablauf und ohne Supabase-Speicher, Sicherung, Service Worker lässt den Worker durch", "e) Migration/Sicherung/Service Worker unvollständig");
  // f) Worker
  const w = await wProbe(path.join(h.REPO, "tools/clips-worker/worker.mjs"));
  const soll = { ohneAnmeldung: 401, fremderPfad: 403, falschesFormat: 415, zuGross: 413, voll: 403, hoch: 201, signOhneZeile: 404, signUrl: true, ganz: 200, range: "206 bytes 100-199/1000 100", falscheSig: 403, abgelaufen: 403, loeschenMitZeile: 409, fremdLoeschenEltern: 403, fremdLoeschenTrainer: "204 false", eigenLoeschen: "204 false", schluesselEiner: 1 };
  const ab = Object.keys(soll).filter(k => String(w[k]) !== String(soll[k]));
  pruef(!w.fehler && !ab.length, "f) Worker: " + Object.keys(soll).length + " Fälle wie erwartet", "f) Worker: " + (w.fehler || ab.map(k => k + "=" + w[k] + " (soll " + soll[k] + ")").join(", ")));
  pruef(!fe.length, "keine Konsolenfehler", "Konsolenfehler: " + fe.join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
