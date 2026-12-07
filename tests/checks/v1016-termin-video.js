/* v1016 · Video zum Termin (Charles 07.12.2026: Weihnachtsvideo in der App; Karte in „Für euch“ + Termin; nur ansehen).
   a) Eltern: liegt ein Video zum Termin, zeigt der Termin „🎬 <Titel>“ (≥ 44 px); Tippen holt eine zeitlich begrenzte
      Adresse (sign, 7200 s) und spielt im Vollbild ohne Download-Knopf (controlsList nodownload).
   b) „Für euch“: ein Video der letzten 14 Tage steht als Karte mit „Ansehen“; ohne Video keine Karte.
   c) Trainer: im Termin „Video zum Termin“ – Hochladen nach videos/<termin>/<id>.mp4 und Eintrag in termin_video.
   d) Charles 07.12.: Die offene Namenssuche steht als erste Karte in „Für euch“ („Unser Adler braucht einen Namen!“, „Zur
      Kabine“), solange ein eigenes Kind noch keine zwei Namen hat; mit zwei Namen keine Karte. */
"use strict";
module.exports = async function (h) {
  const titel = "v1016 Video zum Termin: Eltern sehen es im Termin und in „Für euch“, Trainer lädt hoch";
  const probleme = [], zeilen = [];
  const video = [{ termin_id: 112, pfad: "112/abc.mp4", titel: "Unser Weihnachtsvideo", created_at: new Date().toISOString() }];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 844,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termin_video: video }) });
  let sign = null;
  await s.page.route(/\/storage\/v1\/object\/sign\/videos\//, r => { if (r.request().method() !== "POST") return r.fulfill({ status: 200, contentType: "video/mp4", body: "" }); sign = { pfad: r.request().url(), body: r.request().postData() }; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedURL: "/object/sign/videos/112/abc.mp4?token=x" }) }); });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), o = {};
    for (let i = 0; i < 80 && typeof tvEltern !== "function"; i++) await w(100);
    if (typeof tvEltern !== "function") return { fehlt: true };
    const a = document.createElement("div"); a.id = "td-video"; document.body.appendChild(a);
    const b = document.createElement("div"); b.id = "video-slot"; document.body.appendChild(b);
    await tvEltern(112); await tvFuerEuch(); await w(100);
    const k = a.querySelector("button"); o.termin = k ? k.textContent.trim() + ":" + Math.round(k.getBoundingClientRect().height) : "";
    o.karte = b.innerText; o.karteKnopf = !!b.querySelector("button");
    k.click(); await w(500);
    const v = document.querySelector("#tv-modal video");
    o.video = v ? { src: v.getAttribute("src"), cl: v.getAttribute("controlslist"), dialog: document.getElementById("tv-modal").getAttribute("role") } : null;
    return o;
  });
  const fe = s.fehler().filter(x => !/Failed to load resource|net::ERR|MEDIA_ERR|NotSupportedError|play\(\)/.test(x)); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["Video-Funktionen fehlen"]);
  if (!/Unser Weihnachtsvideo:(4[4-9]|[5-9]\d)/.test(r.termin) || !r.video || !/\/storage\/v1\/object\/sign\/videos\/112\/abc\.mp4\?token=x$/.test(r.video.src) || !/nodownload/.test(r.video.cl || "") || r.video.dialog !== "dialog" || !sign || !/videos\/112\/abc\.mp4$/.test(sign.pfad) || !/7200/.test(sign.body || ""))
    probleme.push("a) " + JSON.stringify({ r, sign }));
  else zeilen.push("a) Termin „🎬 Unser Weihnachtsvideo“ ≥ 44 px → begrenzte Adresse (7200 s), Vollbild ohne Download-Knopf");
  if (!/Unser Weihnachtsvideo/.test(r.karte) || !/nicht weitergeben/.test(r.karte) || !r.karteKnopf) probleme.push("b) " + JSON.stringify(r.karte));
  else zeilen.push("b) „Für euch“-Karte mit Titel, Hinweis und „Ansehen“");
  const leer = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 844, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termin_video: [] }) });
  const lr = await leer.page.evaluate(async () => { const w = ms => new Promise(x => setTimeout(x, ms)); for (let i = 0; i < 80 && typeof tvFuerEuch !== "function"; i++) await w(100);
    const b = document.createElement("div"); b.id = "video-slot"; document.body.appendChild(b); await tvFuerEuch(); return b.innerHTML; });
  await leer.schliessen();
  if (lr !== "") probleme.push("b) ohne Video: " + lr.slice(0, 80)); else zeilen.push("b) ohne Video keine Karte");
  // ── Trainer ──
  const t = await h.starten({ breite: 390, hoehe: 844, warten: 2000, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termin_video: (u, req) => req.method() === "GET" ? [] : { status: 201, body: "" } }) });
  let up = null;
  await t.page.route(/\/storage\/v1\/object\/videos\//, x => { if (x.request().method() === "POST") up = x.request().url(); return x.fulfill({ status: 200, contentType: "application/json", body: "{}" }); });
  await h.sichtbarMachen(t.page, "#main-app");
  const tr = await t.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && typeof tvTrainerOpen !== "function"; i++) await w(100);
    await tvTrainerOpen(112); await w(200);
    const knopf = [...document.querySelectorAll("#tv-trainer label")].find(l => /Video wählen/.test(l.textContent));
    const hoehe = knopf ? knopf.getBoundingClientRect().height : 0;
    const datei = new File([new Uint8Array(1024)], "video.mp4", { type: "video/mp4" });
    await tvHochladen(112, { files: [datei], disabled: false }); await w(400);
    return { knopf: !!knopf, hoehe };
  });
  up = up && /storage\/v1\/object\/videos\/112\/[A-Za-z0-9_-]+\.mp4$/.test(up);
  const row = t.gesendet.find(g => g.methode === "POST" && /rest\/v1\/termin_video$/.test(g.pfad));
  await t.schliessen();
  const rowOk = row && row.body && row.body.termin_id === 112 && /^112\/[A-Za-z0-9_-]+\.mp4$/.test(row.body.pfad || "");
  if (!tr.knopf || tr.hoehe < 44 || !up || !rowOk) probleme.push("c) " + JSON.stringify({ tr, up: !!up, row }));
  else zeilen.push("c) Trainer: Hochladen nach videos/112/<id>.mp4, Eintrag in termin_video");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  const karte = async (eigene) => {
    const e = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 844,
      supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), namenssuche: [{ id: 5, frage: "Wie soll unser Adler heißen?", bis: h.tagePlus(7) }], namensvorschlag: eigene }) });
    const x = await e.page.evaluate(async () => { const w = ms => new Promise(z => setTimeout(z, ms)); for (let i = 0; i < 80 && typeof adlernameElternKarte !== "function"; i++) await w(100);
      const d = document.createElement("div"); d.id = "adlername-slot"; document.body.appendChild(d); window._elternKids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
      await adlernameElternKarte(); const b = d.querySelector("button"); return { text: d.innerText, knopf: b ? Math.round(b.getBoundingClientRect().height) : 0 }; });
    await e.schliessen(); return x;
  };
  const mitKarte = await karte([{ spieler_id: 1 }]), ohneKarte = await karte([{ spieler_id: 1 }, { spieler_id: 1 }]);
  if (!/Unser Adler braucht einen Namen/.test(mitKarte.text) || !/Zur Kabine/.test(mitKarte.text) || mitKarte.knopf < 44 || ohneKarte.text.trim() !== "")
    probleme.push("d) " + JSON.stringify({ mitKarte, ohneKarte }));
  else zeilen.push("d) Namenssuche als Karte in „Für euch“ mit „Zur Kabine“ (≥ 44 px), mit zwei Namen keine Karte");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
