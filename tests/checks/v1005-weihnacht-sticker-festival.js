/* v1005 · Charles 06.12.2026
   1) „freigeben“: Die Weihnachtsfeier-Sonderkarte liegt als Geschenk-Sticker im Album aller Kinder, sichtbar ab 07.12.
   2) Bildschirmfoto „Für euch“: „Die neue Kachel soll nur für Turniere der ganzen Saison sein und nicht für Kinderfestivals –
      da nur die nächsten 14 Tage.“
   a) Turnier-Karte: Kinderfestivals fehlen, echte Turniere bleiben
   b) „Rückmeldung fehlt“: ein Kinderfestival in den nächsten 14 Tagen steht wieder dort, ein Turnier nicht
   c) Sticker „sk_wf_…“: eigener Rahmen „🎄 WEIHNACHTSFEIER“, keine Seltenheit („SONDER“) auf dem Sticker, keine Zahl außer der Album-Nummer
   d) Große Karte (Canvas) zeichnet die Art „weihnachtsfeier“ ohne Fehler; Name für Vorleseprogramme „Weihnachtskarte“
   e) Album: eigener Abschnitt „🎄 Weihnachtsfeier 2026“, alle Weihnachtskarten werden geschenkt
   f) Migration: Art erlaubt, eine Zeile je aktivem Kind am 07.12., Server liefert sie erst ab datum <= heute (Berlin)
   g) Charles 06.12. (Bildschirmfoto): „Bei ausgefallenen Terminen brauchen wir die ganzen Termindetails nicht mehr anzeigen.“
      Erste Terminkarte (Dashboard) bei Ausfall: Kopf, Ausfall-Hinweis, Ersatztermin – keine Adresse, keine Anfahrt, kein Wetter,
      keine Helfer, kein Liveticker, keine Fotos; kleine Karte im Karussell ohne Anfahrt und ohne „Alle Details“ */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1005 Weihnachts-Sticker als Geschenk (ab 07.12.), Turnier-Karte ohne Kinderfestivals";
  const probleme = [], zeilen = [];
  const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const T = [
    { id: 601, typ: "turnier", titel: "Hallenturnier Nord", datum: tag(20), uhrzeit: "10:00:00" },
    { id: 602, typ: "turnier", titel: "Kinderfestival · Auswärts", datum: tag(5), uhrzeit: "10:00:00" },
    { id: 603, typ: "turnier", titel: "Kinderfestival · Heim", datum: tag(90) }
  ];
  const sb = h.supabaseAttrappe({ kader: h.kaderZeilen(), termine: u => /typ=eq\.turnier/.test(decodeURIComponent(u.search)) ? T : [] });
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: sb });
  const r = await s.page.evaluate(async (T) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && (typeof elternTurniereObenLoad !== "function" || typeof _albumStickerHtml !== "function" || typeof sonderkarteDraw !== "function"); i++) await w(100);
    if (typeof elternIstFestival !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const o = {}, kids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
    const box = document.createElement("div"); box.innerHTML = '<div id="turniere-slot"></div>'; document.body.appendChild(box);
    ELTERN_TERMINE = [];
    await elternTurniereObenLoad(kids); await w(50);
    o.turniere = [...box.querySelectorAll(".tu-oben-zeile")].map(z => Number(z.dataset.termin));
    const f = document.createElement("div"); f.innerHTML = elternOffeneRsvpHtml(T, kids, {}, null);
    o.offen = { festival: /Kinderfestival/.test(txt(f)), turnier: /Hallenturnier/.test(txt(f)) };
    // c)
    const st = document.createElement("div"); st.style.width = "160px";
    st.innerHTML = _albumStickerHtml({ key: "sk_wf_1_2026-12-07", rar: "sonder", label: "Kind A", sub: "Weihnachtsfeier 2026", num: 77, emo: "🎄" }, 1, true);
    document.body.appendChild(st);
    o.sticker = { wf: /WEIHNACHTSFEIER/.test(txt(st)), sonder: /SONDER/.test(txt(st)), zahlen: (txt(st).match(/\d+/g) || []).filter(z => z !== "77" && z !== "2026") };
    // d)
    try { const cv = document.createElement("canvas"); cv.width = 520; cv.height = 800;
      sonderkarteDraw(cv.getContext("2d"), 520, 800, { art: "weihnachtsfeier", datum: "2026-12-07", name: "Kind A", nr: 5 }, null); o.draw = true;
      const c2 = _skCanvas({ art: "weihnachtsfeier", datum: "2026-12-07", name: "Kind A", nr: 5 }, 120); o.aria = c2.getAttribute("aria-label");
    } catch (e) { o.draw = String(e); }
    // e)
    o.pool = /sk_wf_\$\{c\.spieler_id\}_\$\{c\.datum\}/.test(String(_albumPool));
    return o;
  }, T).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["elternIstFestival fehlt (Stand vor v1005)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (r.turniere.join() !== "601") probleme.push("a) " + JSON.stringify(r.turniere));
  else zeilen.push("a) Turnier-Karte nur mit dem Hallenturnier, beide Kinderfestivals fehlen");
  if (!r.offen.festival || r.offen.turnier) probleme.push("b) " + JSON.stringify(r.offen));
  else zeilen.push("b) „Rückmeldung fehlt“: Kinderfestival in 5 Tagen ja, Turnier nein");
  if (!r.sticker.wf || r.sticker.sonder || r.sticker.zahlen.length) probleme.push("c) " + JSON.stringify(r.sticker));
  else zeilen.push("c) Sticker mit Rahmen „🎄 WEIHNACHTSFEIER“, ohne Seltenheit, keine Zahl außer der Album-Nummer");
  if (r.draw !== true || !/Weihnachtskarte/.test(r.aria || "")) probleme.push("d) " + JSON.stringify({ draw: r.draw, aria: r.aria }));
  else zeilen.push(`d) große Karte gezeichnet, Vorlesename „${r.aria}“`);
  /* kabineAlbumFor ist zur Laufzeit umhüllt (kabSubMark) – deshalb den Quelltext aus der Datei lesen */
  const kab = fs.readFileSync(path.join(h.REPO, "md-kabine.js"), "utf8");
  r.album = { abschnitt: /Weihnachtsfeier 2026 – ein Geschenk vom Team/.test(kab), geschenk: /startsWith\("sk_wf_"\)&&!\(col\[g\.key\]\|\|0\)/.test(kab) };
  if (!r.album.abschnitt || !r.album.geschenk || !r.pool) probleme.push("e) " + JSON.stringify({ ...r.album, pool: r.pool }));
  else zeilen.push("e) Album: eigener Abschnitt, alle Weihnachtskarten geschenkt, Schlüssel sk_wf_<Kind>_<Datum>");
  const mig = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261206_v1005_weihnachtsfeier_sticker.sql"), "utf8");
  const okM = /'weihnachtsfeier'\]\)\)/.test(mig) && /date '2026-12-07'/.test(mig) && /where k\.aktiv/.test(mig) && /s\.datum <= \(now\(\) at time zone 'Europe\/Berlin'\)::date/.test(mig);
  if (!okM) probleme.push("f) Migration unvollständig"); else zeilen.push("f) Migration: Art erlaubt, je aktivem Kind eine Karte am 07.12., sichtbar erst ab dem Tag");
  // g) Dashboard mit ausgefallenem nächsten Termin
  const AUS = { id: 701, typ: "turnier", titel: "Hallenturnier Süd", datum: h.tagePlus(1), uhrzeit: "13:00:00", treffzeit: "12:30:00", heim: false,
    ort: "Hallenweg 1, 50000 Köln", anfahrt_km: 30, anfahrt_min: 33, anfahrt_ort: "Hallenweg 1, 50000 Köln", platz_status: "abgesagt", platz_status_note: "Halle gesperrt", ersatz_termin_id: 702, trainer_status: {} };
  const ERS = { id: 702, typ: "turnier", titel: "Ersatzturnier", datum: h.tagePlus(40), uhrzeit: "09:00:00", heim: false, trainer_status: {} };
  const ZWEI = { ...AUS, id: 703, datum: h.tagePlus(3), ersatz_termin_id: null };
  const TOKEN = "x." + Buffer.from(JSON.stringify({ sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600, email: "eltern@example.org" })).toString("base64url") + ".y";
  const e = await h.starten({ start: "/eltern/index.html?portal", angemeldet: false, warten: 1500, breite: 390, hoehe: 844,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), profiles: [{ role: "parent" }], dsgvo_consent: [{ version: "x" }],
      eltern_kinder: [{ spieler_id: 1, label: "", kader: { id: 1, name: "Kind A", nr: 6 } }],
      termine: u => { const q = decodeURIComponent(u.search); if (/id=in\.\(702\)/.test(q)) return [ERS]; if (/typ=eq\.turnier/.test(q)) return []; return [AUS, ZWEI]; } }) });
  await e.page.evaluate(t => { localStorage.setItem("adler_sb_auth_eltern", JSON.stringify({ access_token: t, refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 })); }, TOKEN);
  await e.page.reload({ waitUntil: "networkidle" }); await e.page.waitForTimeout(2500);
  const g = await e.page.evaluate(() => {
    const k = document.getElementById("termin-card"), t = k ? k.textContent.replace(/\s+/g, " ") : "";
    const klein = document.querySelector('.tk-karte-klein[data-termin="703"]');
    return { da: !!k, ausfall: /Halle gesperrt/.test(t), ersatz: /Ersatztermin/.test(t), adresse: /Hallenweg/.test(t), anfahrt: /km/.test(t), wetter: !!document.getElementById("wetter-eltern"),
      helfer: !!k && !!k.querySelector("#helfer-card"), fotos: /Fotos/.test(t), hinweis: /Aufstellung entscheidet/.test(t),
      klein: klein ? { anfahrt: /km/.test(klein.textContent), details: !!klein.querySelector(".tk-details-knopf"), ausfall: /Halle gesperrt|fällt aus/i.test(klein.textContent) } : null };
  }).catch(x => ({ fehler: String(x) }));
  await e.schliessen();
  if (g.fehler || !g.da || !g.ausfall || !g.ersatz || g.adresse || g.anfahrt || g.wetter || g.helfer || g.fotos || g.hinweis || !g.klein || g.klein.anfahrt || g.klein.details)
    probleme.push("g) " + JSON.stringify(g));
  else zeilen.push("g) Ausfall: Karte nur mit Kopf, Hinweis „Halle gesperrt“ und Ersatztermin; keine Adresse, Anfahrt, Wetter, Helfer, Fotos; kleine Karte ohne Anfahrt und „Alle Details“");
  const fx = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (fx.length) probleme.push("Konsole: " + fx.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
