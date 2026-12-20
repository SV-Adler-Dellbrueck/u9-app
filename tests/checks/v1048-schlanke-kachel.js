/* v1048 · Charles 20.12.2026 (Entwurf freigegeben): Die Termin-Kachel der Eltern war zu groß.
   a) Karussellkarte: Rückmeldung steht vor Ort und Mitfahrt; Treffen und Anstoß stehen im Kopfband; Ort und Fahrzeit als eine
      Zeile („los spätestens 13:05 Uhr“), „Route starten“ als Knopf (≥ 44 px); keine Quellenzeile und kein Kalender-Knopf mehr in der Karte.
   b) Mitfahrt: Stand und „Ich fahre“ / „Suchen“ in einer Zeile (Knöpfe ≥ 44 px, auf gleicher Höhe wie der Text).
   c) „Ich fahre“: Platzwahl 1–5 ohne Vorbelegung; „anbieten“ erst nach einer Zahl; gewählte Zahl mit Haken; gespeichert wird die Zahl.
   d) „Plätze ändern“: Formular mit den bisherigen Werten; weniger Plätze als schon vergeben ist gesperrt.
   e) Erste Karte (Quelltext): Kalender und Quellenangabe unter „Mehr“, der Satz „Deine Rückmeldung ist ein Hinweis …“ ist weg. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1048 Schlanke Termin-Kachel: Rückmeldung zuerst, Mitfahrt in einer Zeile, Platzwahl beim Fahrangebot";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const patches = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
    rueckmeldungen: (u, req) => { if (req.method() === "PATCH" || req.method() === "POST") { patches.push(req.postData()); return { status: 200, body: "[]" }; } return []; },
    rpc: { mitfahrt_liste: { anfragen: [], stand: [{ termin_id: 301, autos: 1, frei: 4, sucht: 0 }] }, carpool_board: [] } }) });
  const T = { id: 301, typ: "turnier", titel: "Hallenturnier", datum: tag(1), uhrzeit: "14:30:00", treffzeit: "13:45:00", uhrzeit_ende: "20:00:00", heim: false,
    ort: "Hallenweg 3 Köln", anfahrt_km: 32, anfahrt_min: 31, anfahrt_ort: "Hallenweg 3 Köln" };
  const r = await s.page.evaluate(async T => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && (typeof elternTerminKarteKlein !== "function" || typeof mfFuellen !== "function" || typeof elternCarpoolDriverForm !== "function"); i++) await w(100);
    if (typeof elternBandZeit !== "function") return { fehlt: "elternBandZeit fehlt (Stand vor v1048)" };
    ELTERN_TERMINE = [T]; window._elternKids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A" } }];
    const box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:10003;background:#fff;width:390px;overflow:auto";
    box.innerHTML = `<div id="mitfahrt-slot"></div>` + elternTerminKarteKlein(T, window._elternKids, {});
    document.body.appendChild(box); await mfFuellen(); await w(200);
    const k = box.querySelector(".tk-karte-klein"), o = {};
    const html = k.innerHTML, pos = sel => { const e = k.querySelector(sel); return e ? html.indexOf(e.outerHTML.slice(0, 40)) : -1; };
    o.band = txt(k.querySelector(".tk-band"));
    o.reihe = [pos(".el-antwort, [onclick^='elternRsvp']"), pos(".el-ort"), pos(".mf-zeile")];
    o.ort = txt(k.querySelector(".el-ort"));
    const rt = k.querySelector(".el-route"); o.route = rt ? Math.round(rt.getBoundingClientRect().height) : 0;
    o.quelle = /OpenStreetMap/.test(txt(k)); o.kal = !!k.querySelector(".el-kal-knopf");
    const tx = k.querySelector(".mf-box > div > div"), fk = k.querySelector(".mf-fahre-knopf"), sk = k.querySelector(".mf-suchen-knopf");
    o.mf = fk && sk && tx ? { h: [fk, sk].map(b => Math.round(b.getBoundingClientRect().height)), zeile: Math.abs(fk.getBoundingClientRect().top - sk.getBoundingClientRect().top) < 4 && fk.getBoundingClientRect().top < tx.getBoundingClientRect().bottom, text: txt(tx) } : null;
    // c) Platzwahl
    const m = document.createElement("div"); m.innerHTML = `<div id="carpool-body"></div>`; document.body.appendChild(m);
    elternCarpoolDriverForm(1, 301);
    const ch = [...document.querySelectorAll(".cp-platz")], an = document.getElementById("cp-anbieten");
    o.c = { n: ch.map(b => b.dataset.n).join(""), vor: ch.some(b => b.getAttribute("aria-pressed") === "true"), aus: an.disabled, h: Math.round(ch[0].getBoundingClientRect().height) };
    ch[2].click(); o.c.nach = [ch[2].getAttribute("aria-pressed"), txt(ch[2]), an.disabled, txt(an)];
    an.click(); await w(300);
    // d) Plätze ändern
    window._cpVor = { seats: 3, area: "Nord", note: "", belegt: 2 };
    elternCarpoolDriverForm(1, 301, true);
    const ch2 = [...document.querySelectorAll(".cp-platz")];
    o.d = { gewaehlt: ch2.filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.dataset.n), gesperrt: ch2.filter(b => b.disabled).map(b => b.dataset.n), area: document.getElementById("cp-area").value, knopf: txt(document.getElementById("cp-anbieten")) };
    return o;
  }, T).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  pruef(/Treffen 13:45 · Anstoß 14:30/.test(r.band) && r.reihe[0] >= 0 && r.reihe[0] < r.reihe[1] && r.reihe[1] < r.reihe[2],
    "a) Kopfband mit Treffen/Anstoß, Rückmeldung vor Ort und Mitfahrt", "a) Reihenfolge/Kopf: " + JSON.stringify([r.band, r.reihe]));
  pruef(/Hallenweg 3 Köln/.test(r.ort) && /bis ca\. 20:00 Uhr/.test(r.ort) && /31 Min\. · los spätestens 13:05 Uhr/.test(r.ort) && r.route >= 44 && !r.quelle && !r.kal,
    "a) Ort, Ende und Fahrzeit in einer Zeile, Route-Knopf " + r.route + " px, ohne Quellenzeile und Kalender", "a) Ortzeile/Route: " + JSON.stringify([r.ort, r.route, r.quelle, r.kal]));
  pruef(r.mf && r.mf.h.every(x => x >= 44) && r.mf.zeile && /4 Plätze frei/.test(r.mf.text),
    "b) Mitfahrt: Stand und Knöpfe in einer Zeile", "b) Mitfahrt: " + JSON.stringify(r.mf));
  const gespeichert = patches.some(p => /"carpool_seats":3/.test(p) && /"carpool_status":"driver"/.test(p));
  pruef(r.c.n === "12345" && !r.c.vor && r.c.aus && r.c.h >= 44 && r.c.nach[0] === "true" && /✓ 3/.test(r.c.nach[1]) && !r.c.nach[2] && /3 Plätze anbieten/.test(r.c.nach[3]) && gespeichert,
    "c) Platzwahl 1–5 ohne Vorbelegung, „3 Plätze anbieten“ speichert 3", "c) Platzwahl: " + JSON.stringify(r.c) + " · gespeichert " + gespeichert);
  pruef(r.d.gewaehlt.join() === "3" && r.d.gesperrt.join() === "1" && r.d.area === "Nord" && /3 Plätze speichern/.test(r.d.knopf),
    "d) Plätze ändern: bisherige Werte, weniger als vergeben gesperrt", "d) Plätze ändern: " + JSON.stringify(r.d));
  const ep = fs.readFileSync(path.join(h.REPO, "md-eltern-portal.js"), "utf8");
  pruef(!/Deine Rückmeldung ist ein Hinweis/.test(ep) && /\$\{elternMehrHtml\(termin\)\}/.test(ep) && /class="el-mehr"/.test(ep),
    "e) erste Karte: Kalender und Quelle unter „Mehr“, Hinweissatz entfernt", "e) erste Karte: „Mehr“ fehlt oder Hinweissatz noch da");
  pruef(!fe.length, "keine Konsolenfehler", "Konsolenfehler: " + fe.join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
