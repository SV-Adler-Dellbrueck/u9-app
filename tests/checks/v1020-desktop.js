/* v1020 · Charles 08.12.2026 (Bildschirmfotos der installierten Desktop-App „alles ist verschoben“, Eltern-App ebenso;
   Wunsch „den Platz am Desktop optimal ausnutzen, hohe Usability“, Entwurf freigegeben): desktop.css ab 1280 px.
   a) Trainer 1920 px: Navigation links (≤ 240 px breit, volle Höhe), Inhalt rechts daneben; „Nächste Termine“ als Raster –
      alle Karten liegen vollständig in der Bahn (keine angeschnittene Nachbarkarte), mehrere nebeneinander;
      kein waagerechtes Scrollen; Zähler „1 von n“ ausgeblendet.
   b) Trainer 390 px: alles wie bisher – Navigation unten über die volle Breite, Bahn als Karussell (flex).
   c) Eltern 1920 px: „Für euch“ und „Nächste Termine“ als Raster, alle Karten vollständig sichtbar; die Termine links,
      die Kacheln („Für die Kinder“) rechts daneben.
   d) desktop.css steht in beiden Loadern mit media ≥ 1280 px und im PRECACHE; die Turnierseite lädt sie nicht. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1020 Desktop-Layout: Navigation links, Raster statt Karussell (Trainer und Eltern), Handy unverändert";
  const probleme = [], zeilen = [];
  const termine = [1, 3, 4, 6].map((d, i) => ({ id: 900 + i, datum: h.tagePlus(d), typ: i % 2 ? "spiel" : "training", titel: i % 2 ? "Spiel" : "Training", uhrzeit: "16:45", trainer_status: {} }));
  const trainer = async (breite) => {
    const s = await h.starten({ breite, hoehe: 1000, warten: 2000, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termine, nominierungen: [], anwesenheit: [], periodisierung: [], trainingsbloecke: [] }) });
    await h.sichtbarMachen(s.page, "#main-app");
    const r = await s.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      await loadKader(); go("home"); await w(1500);
      const nav = document.getElementById("main-nav").getBoundingClientRect(), app = document.getElementById("main-app").getBoundingClientRect();
      go("ue-orga"); await w(1500); const b = document.querySelector("#orga-termine-kacheln .tk-bahn");   /* v1055: auf der Startseite steht der nächste Termin groß; das Raster zeigt die Orga-Seite */ const bb = b ? b.getBoundingClientRect() : null;
      const karten = b ? [...b.children].map(k => k.getBoundingClientRect()) : [];
      const pos = document.querySelector("#orga-termine-kacheln .tk-pos");
      return { nav: { l: nav.left, w: nav.width, h: nav.height, t: nav.top }, appL: app.left, anzeige: b ? getComputedStyle(b).display : null,
        karten: karten.length, innen: bb ? karten.every(k => k.right <= bb.right + 1 && k.left >= bb.left - 1) : false,
        reihe1: karten.filter(k => Math.abs(k.top - (karten[0] || {}).top) < 2).length, pos: pos ? getComputedStyle(pos).display : "fehlt",
        scroll: document.documentElement.scrollWidth > innerWidth };
    });
    const f = s.fehler(); await s.schliessen(); return { r, f };
  };
  const d = await trainer(1920);
  if (!(d.r.nav.w <= 240 && d.r.nav.h >= 990 && d.r.nav.t <= 1)) probleme.push("a) Navigation nicht links: " + JSON.stringify(d.r.nav));
  if (d.r.appL < d.r.nav.w) probleme.push("a) Inhalt liegt unter der Navigation: " + d.r.appL);
  if (d.r.anzeige !== "grid" || !d.r.innen || d.r.reihe1 < 2) probleme.push(`a) Termine nicht als Raster: ${d.r.anzeige}, alle innen ${d.r.innen}, in Reihe 1 ${d.r.reihe1}`);
  if (d.r.pos !== "none") probleme.push("a) Zähler „1 von n“ noch sichtbar");
  if (d.r.scroll) probleme.push("a) waagerechtes Scrollen bei 1920 px");
  if (d.f.length) probleme.push("a) Konsole: " + d.f.slice(0, 2).join(" | "));
  const m = await trainer(390);
  if (!(m.r.nav.w >= 380 && m.r.nav.t > 800) || m.r.anzeige !== "flex") probleme.push("b) Handy verändert: " + JSON.stringify({ nav: m.r.nav, anzeige: m.r.anzeige }));

  // c) Eltern
  const TOKEN = "x." + Buffer.from(JSON.stringify({ sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600, email: "eltern@example.org" })).toString("base64url") + ".y";
  const T = (id, tp, typ, t) => ({ id, datum: h.tagePlus(tp), typ, titel: t, gegner: t, uhrzeit: "16:45:00", uhrzeit_ende: null, heim: true, ort: "Musterplatz 1", trainer_status: {} });
  const e = await h.starten({ start: "/eltern/index.html?portal", angemeldet: false, warten: 1500, breite: 1920, hoehe: 1080,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), profiles: [{ role: "parent" }], dsgvo_consent: [{ version: "x" }],
      eltern_kinder: [{ spieler_id: 1, label: "", kader: { id: 1, name: "Kind A", nr: 6 } }],
      termine: u => /typ=eq\.turnier/.test(decodeURIComponent(u.search)) ? [] : [T(1, 1, "training", "Training"), T(2, 3, "spiel", "Testgegner"), T(3, 5, "training", "Training")],
      rpc: { xp_award_event: 10, xp_events_for: [] } }) });
  await e.page.evaluate(t => { localStorage.setItem("adler_sb_auth_eltern", JSON.stringify({ access_token: t, refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 })); }, TOKEN);
  await e.page.reload({ waitUntil: "networkidle" }); await e.page.waitForTimeout(2500);
  const c = await e.page.evaluate(() => {
    const innen = sel => { const b = document.querySelector(sel); if (!b) return null; const bb = b.getBoundingClientRect();
      const k = (sel === "#fe-bahn" ? [...b.querySelectorAll(":scope>div>*")] : [...b.children]).filter(x => x.getBoundingClientRect().width > 0).map(x => x.getBoundingClientRect());
      return { anzeige: getComputedStyle(b).display, n: k.length, innen: k.every(x => x.right <= bb.right + 1 && x.left >= bb.left - 1) }; };
    const tk = document.getElementById("termine-karussell"), gitter = document.querySelector("#ep-dash-body .el-gitter");
    return { fe: innen("#fe-bahn"), tk: innen("#tk-bahn"), rechts: tk && gitter ? gitter.getBoundingClientRect().left >= tk.getBoundingClientRect().right - 1 : null,
      scroll: document.documentElement.scrollWidth > innerWidth };
  });
  const ef = e.fehler(); await e.schliessen();
  for (const [n, v] of [["Für euch", c.fe], ["Nächste Termine", c.tk]]) if (!v || v.anzeige !== "grid" || !v.innen || v.n < 2) probleme.push(`c) ${n}: ${JSON.stringify(v)}`);
  if (c.rechts !== true) probleme.push("c) Kacheln stehen nicht rechts neben den Terminen");
  if (c.scroll) probleme.push("c) waagerechtes Scrollen bei 1920 px");
  if (ef.length) probleme.push("c) Konsole: " + ef.slice(0, 2).join(" | "));

  // d) Einbindung
  const lies = p => fs.readFileSync(path.join(h.REPO, p), "utf8");
  for (const p of ["trainer/index.html", "eltern/index.html"]) if (!/<link rel="stylesheet" href="desktop\.css" media="\(min-width:1280px\)">/.test(lies(p))) probleme.push("d) desktop.css fehlt in " + p);
  if (!/turnier=[\s\S]{0,80}desktop\.css/.test(lies("eltern/index.html"))) probleme.push("d) Eltern-Loader lädt desktop.css auch auf der Turnierseite");
  if (!/"\.\/desktop\.css"/.test(lies("sw.js"))) probleme.push("d) desktop.css fehlt im PRECACHE");
  if (/desktop\.css/.test(lies("md-turnierplan.js")) || /desktop\.css/.test(lies("core.js"))) probleme.push("d) Turnierseite lädt desktop.css");
  zeilen.push(`a) Navigation ${Math.round(d.r.nav.w)} px links, ${d.r.karten} Termine als Raster (${d.r.reihe1} je Reihe) · b) Handy unverändert · c) Eltern: Für euch ${c.fe && c.fe.n}, Termine ${c.tk && c.tk.n} Karten, Kacheln rechts · d) eingebunden`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
