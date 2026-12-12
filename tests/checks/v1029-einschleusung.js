/* v1029 · Einschleusung über Texte und Skizzen (Tiefenprüfung v1028, S5 und S6)
   Jede Teilprüfung legt präparierte Daten in die Attrappe und schaut, ob ein Skript läuft (window.__xss bleibt
   undefined) und ob die Knöpfe mit einem Apostroph im Text weiter tun, was sie sollen.
   a) Adler-Rufe: Elternname „X');window.__xss=1;//<img …>“ – „Stummschalten …“ läuft nicht als Skript, der Titel
      zeigt den Namen als Text; ein Name mit Apostroph schaltet stumm (POST rufe_stumm mit dem Konto des Autors).
      a2) @-Erwähnen (Gegenprüfung): Raummitglied „X&#39;);window.__xss=21;// (Kind A)“ – die Auswahl trägt nur eine
      Nummer im onclick, nichts läuft, der Kurzname steht wörtlich im Feld und das Konto zählt als erwähnt.
   b) Ticker: Eintrag über den Helfer-Link mit „&#39;);window.__xss=2;//“ – ✕ fragt mit dem Text als Text;
      „… weiter geht's!“ wird nach „Löschen“ gelöscht (DELETE ticker_events?id=eq.…).
   c) jsq: Werte mit Entität, Apostroph, Anführungszeichen, Backslash, Zeilenumbruch und Markup kommen im onclick
      unverändert an, nichts läuft.
   d) Trainingsideen der Kinder: Skizze mit Text statt Koordinate und Markup im Kürzel – kein on…-Attribut, kein
      <image>, kein Skript; der gültige Stein ist gezeichnet.
   e) Eigene Übung aus der Datenbank: Text statt Koordinate in trainingsformen.skizze – das Bild trägt kein
      on…-Attribut; skzSpecSaeubern verliert an keiner mitgelieferten Skizze etwas (Bild vorher = Bild nachher).
   f) Galerie (Gegenprüfung S5d): foto_path „7/x');window.__xss=22;//.jpg“ – 🗑 beim Trainer trägt keinen Pfad im
      onclick, nichts läuft; nach „Löschen“ gehen DELETE termin_media?id=eq.3 und das Löschen genau dieser Datei. */
"use strict";
module.exports = async function (h) {
  const titel = "v1029 Einschleusung: Elternname, @-Erwähnen, Ticker, jsq, Kinder-Skizze, Übungsskizze, Galerie";
  const probleme = [], zeilen = [];
  const bis = async (f, n) => { for (let i = 0; i < (n || 100) && !(await f()); i++) await new Promise(x => setTimeout(x, 50)); return f(); };
  const iso = m => new Date(Date.now() - m * 60000).toISOString();
  const token = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  /* Ein Apostroph wurde von esc() zu &#39;, das der Browser im Attribut zurückwandelt – so brach der Name aus dem onclick aus.
     Das <img> prüft den zweiten Weg: der Titel stand ungeschützt im innerHTML von _rfBlatt. */
  const BOESE_NAME = "X');window.__xss=1;//<img src=x onerror=window.__xss=11>";
  const BOESE_MITGLIED = "X&#39;);window.__xss=21;// (Kind A)", BOESE_PFAD = "7/x');window.__xss=22;//.jpg";
  const ruf = (id, autor, name) => ({ id, raum_id: 5, autor, autor_name: name, autor_zusatz: "Eltern von Kind A", autor_rolle: "eltern",
    text: "Hallo", antwort_auf: null, an_alle: false, bearbeitet_am: null, archiviert_am: null, created_at: iso(id) });
  const ideen = [{ id: 9, spieler_id: 1, created_at: "2026-12-10T09:00:00Z", gesehen_am: null, danke_am: null, teile: [
    { art: "abschluss", minuten: 15, brett: { form: "leer", striche: [{ c: "y", pts: [["1\"/><image href=x onerror=window.__xss=5>", 2], [3, 4]] }],
      toks: [{ t: "wir", x: "0\" onmouseover=\"window.__xss=6", y: 10 }, { t: "wir", x: 40, y: 40, k: "<image href=x onerror=window.__xss=7>" },
             { t: "gegner", x: 90, y: 140, k: "" }] } }] }];
  const uebung = { id: 77, name: "Präparierte Übung", kat: "technik", kurz: "x", tags: "", skizze: {
    s: [["10\" onmouseover=\"window.__xss=8", "20", "g"], [40, 40, "b", "A", "b"]], tor: [[10, 10, "h", "1\"/><image href=x onerror=window.__xss=9>"]] } };
  const attrappe = () => h.supabaseAttrappe({
    kader: h.kaderZeilen(),
    rufe_raum: [{ id: 5, name: "Allgemein", emoji: "📣", sort: 0, familie_kind: null }],
    rufe_nachricht: (u, req) => req.method() === "POST" ? { status: 201, body: "[]" } : [ruf(2, "u-boese", BOESE_NAME), ruf(1, "u-apo", "Elternteil D'A")],
    rufe_stumm: (u, req) => req.method() === "POST" ? { status: 201, body: "" } : [],
    rufe_reaktion: [], rufe_fixiert: [], rufe_gelesen: [], rufe_push_aus: [], rufe_umfrage: [], eltern_kinder: [],
    ticker_events: (u, req) => req.method() === "DELETE" ? { status: 204, body: "" } : [
      { id: 11, text: "&#39;);window.__xss=2;//", typ: "aktion", minute: "3.", source: "delegate", runde: null, created_at: iso(2) },
      { id: 12, text: "Kopf hoch, Team – weiter geht's!", typ: "gegentor", minute: "5.", source: "delegate", runde: null, created_at: iso(1) }],
    kind_training: (u, req) => req.method() === "PATCH" ? { status: 204, body: "" } : ideen,
    termin_media: (u, req) => req.method() === "DELETE" ? { status: 204, body: "" } : [],
    trainingsformen: [uebung],
    rpc: { is_rufe_mod: true, rufe_ungelesen: [], rufe_umfrage_stand: [], rufe_gesehen_zahlen: [],
      rufe_mitglieder: [{ user_id: "u-b", name: BOESE_MITGLIED, trainer: false }],
      termin_gallery: [{ id: 3, foto_path: BOESE_PFAD, created_at: iso(5) }] }
  });
  const s = await h.starten({ warten: 2000, hoehe: 900, bibliothek: true, supabase: attrappe() });
  const r = await s.page.evaluate(async ({ tok, BOESE_NAME }) => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    const bis = async (f, n) => { for (let i = 0; i < (n || 100) && !f(); i++) await w(50); return f(); };
    const out = {};
    window.sbToken = () => tok;
    document.getElementById("pin-gate")?.remove();
    const knopf = (wurzel, re) => [...(wurzel || document).querySelectorAll("button")].find(b => re.test(b.textContent));
    // a) Adler-Rufe
    try {
      await rufeOpen(); await bis(() => document.querySelectorAll("#rufe-modal .rf-msg").length >= 2);
      rufeMenue(2); await bis(() => document.getElementById("rufe-menue"));
      knopf(document.getElementById("rufe-menue"), /Stummschalten/)?.click();
      await bis(() => /stummschalten\?/.test(document.getElementById("rufe-menue")?.textContent || ""), 20);
      const m = document.getElementById("rufe-menue");
      out.a = { xss: window.__xss, titelText: m ? m.firstElementChild.firstElementChild.textContent : null, aria: m && m.getAttribute("aria-label") };
      m?.remove();
      rufeMenue(1); await bis(() => document.getElementById("rufe-menue"));
      knopf(document.getElementById("rufe-menue"), /Stummschalten/)?.click();
      await bis(() => /Elternteil D'A stummschalten\?/.test(document.getElementById("rufe-menue")?.textContent || ""), 20);
      out.a.apoMenue = /Elternteil D'A stummschalten\?/.test(document.getElementById("rufe-menue")?.textContent || "");
      knopf(document.getElementById("rufe-menue"), /7 Tage/)?.click();
    } catch (e) { out.a = { fehler: String(e) }; }
    // a2) @-Erwähnen
    try {
      await bis(() => document.getElementById("rufe-text"), 60);
      const f = document.getElementById("rufe-text"); f.value = "@X"; f.setSelectionRange(2, 2);
      await rufeErwPruefen(f);
      const b = document.querySelector("#rufe-erw-liste button");
      out.a2 = { knopf: !!b, on: b ? b.getAttribute("onclick") : null };
      b?.click(); await w(200);
      out.a2.xss = window.__xss; out.a2.text = f.value; out.a2.erw = (_rf && _rf.erw) ? _rf.erw["u-b"] : null;
      if (typeof rufeClose === "function") rufeClose();
    } catch (e) { out.a2 = { fehler: String(e) }; }
    // b) Ticker
    try {
      let feed = document.getElementById("ticker-feed");
      if (!feed) { feed = document.createElement("div"); feed.id = "ticker-feed"; document.body.appendChild(feed); }
      await tickerRenderFeed();
      const x = id => [...feed.querySelectorAll("button")].find(b => new RegExp("tickerDelete\\(" + id + "\\b").test(b.getAttribute("onclick") || ""));
      x(11)?.click(); await bis(() => document.getElementById("frage-modal"), 40);
      out.b = { xss: window.__xss, frage11: document.getElementById("frage-modal")?.textContent.replace(/\s+/g, " ") || null };
      document.getElementById("frage-nein")?.click(); await bis(() => !document.getElementById("frage-modal"), 40);
      x(12)?.click(); await bis(() => document.getElementById("frage-modal"), 40);
      out.b.frage12 = document.getElementById("frage-modal")?.textContent.replace(/\s+/g, " ") || null;
      document.getElementById("frage-ja")?.click();
    } catch (e) { out.b = { fehler: String(e) }; }
    // c) jsq
    try {
      const werte = ["&#39;);window.__xss=3;//", "a'b\"c\\d", "zwei\nZeilen\r!", "</button><img src=x onerror=window.__xss=4>", "&amp;&quot;&lt;"];
      out.c = werte.map(v => {
        const d = document.createElement("div");
        d.innerHTML = `<button type="button" onclick="window.__jsq=('${jsq(v)}')">x</button>`;
        document.body.appendChild(d); window.__jsq = undefined;
        d.querySelector("button")?.click(); const ok = window.__jsq === v && !d.querySelector("img"); d.remove(); return ok;
      });
      await w(100); out.c_xss = window.__xss;
    } catch (e) { out.c = { fehler: String(e) }; }
    // d) Trainingsideen der Kinder
    try {
      await kindTrainingListe(); await bis(() => document.getElementById("kt-liste"));
      const l = document.getElementById("kt-liste");
      const svg = l ? [...l.querySelectorAll("svg")] : [];
      const alle = svg.flatMap(x => [...x.querySelectorAll("*")]);
      await w(300);
      out.d = { svgs: svg.length, on: alle.filter(e => [...e.attributes].some(a => /^on/i.test(a.name))).length,
        image: alle.filter(e => e.tagName.toLowerCase() === "image").length, kreise: alle.filter(e => e.tagName.toLowerCase() === "circle").length, xss: window.__xss };
      kindTrainingListeZu();
    } catch (e) { out.d = { fehler: String(e) }; }
    // e) Übungsskizze aus der Datenbank + Säubern verlustfrei
    try {
      if (typeof loadCustomForms === "function") await loadCustomForms();
      const f = (typeof CUSTOM_FORMS !== "undefined" ? CUSTOM_FORMS : []).find(x => x && x.id === 77);
      const html = (f && f.svg || "") + _skz(f ? f.skizze : {});
      const d = document.createElement("div"); d.innerHTML = html; document.body.appendChild(d); await w(300);
      const el = [...d.querySelectorAll("*")];
      out.e = { gefunden: !!f, on: el.filter(e => [...e.attributes].some(a => /^on/i.test(a.name))).length, image: d.querySelectorAll("image").length,
        ballAmFuss: (f && f.svg || "").split("<circle").length - 1, xss: window.__xss };
      d.remove();
      const quellen = Object.values(typeof TF_SKIZZEN !== "undefined" ? TF_SKIZZEN : {});
      out.e.verlust = quellen.filter(sk => _skz(skzSpecSaeubern(JSON.parse(JSON.stringify(sk))) || {}) !== _skz(sk)).length;
      out.e.n = quellen.length;
    } catch (e) { out.e = { fehler: String(e) }; }
    // f) Galerie (Trainer)
    try {
      window.authRole = async () => "trainer";
      await galerieOpen(7, "Test");
      await bis(() => document.querySelector("#gal-body button[title='Löschen']"), 60);
      const b = document.querySelector("#gal-body button[title='Löschen']");
      out.f = { knopf: !!b, on: b ? b.getAttribute("onclick") : null };
      b?.click(); await bis(() => document.getElementById("frage-modal"), 40);
      out.f.frage = !!document.getElementById("frage-modal"); out.f.xss = window.__xss;
      document.getElementById("frage-ja")?.click(); await w(300);
      document.getElementById("gal-modal")?.remove();
    } catch (e) { out.f = { fehler: String(e) }; }
    return out;
  }, { tok: token("u-trainer"), BOESE_NAME }).catch(e => ({ fehler: String(e) }));
  await bis(() => s.gesendet.some(x => /rufe_stumm/.test(x.pfad)) && s.gesendet.some(x => /ticker_events/.test(x.pfad) && x.methode === "DELETE"), 60);
  const stumm = s.gesendet.filter(x => /rufe_stumm/.test(x.pfad));
  const del = s.gesendet.filter(x => /ticker_events/.test(x.pfad) && x.methode === "DELETE");
  await bis(() => s.gesendet.some(x => /termin_media/.test(x.pfad) && x.methode === "DELETE"), 40);
  const galDel = s.gesendet.filter(x => /\/rest\/v1\/termin_media$/.test(x.pfad) && x.methode === "DELETE");
  const galDatei = s.gesendet.filter(x => /\/storage\/v1\/object\/termin_media\//.test(x.pfad) && x.methode === "DELETE")
    .map(x => { try { return decodeURIComponent(x.pfad.replace(/^.*\/storage\/v1\/object\/termin_media\//, "")); } catch (e) { return x.pfad; } });
  const f = s.fehler(); await s.schliessen();
  if (r.fehler) return h.ergebnis(titel, false, [r.fehler]);

  const a = r.a || {};
  const bisH = stumm[0] && stumm[0].body && (new Date(stumm[0].body.bis) - Date.now()) / 3600e3;
  if (a.fehler || a.xss !== undefined || a.titelText !== BOESE_NAME + " stummschalten?" || a.aria !== BOESE_NAME + " stummschalten?" || !a.apoMenue
      || stumm.length !== 1 || stumm[0].body.user_id !== "u-apo" || !(bisH > 167 && bisH < 169))
    probleme.push(`a) Rufe: ${JSON.stringify(a)} · rufe_stumm ${JSON.stringify(stumm.map(x => x.body))}`);
  zeilen.push("a) Rufe: präparierter Elternname bleibt Text (Titel und aria-label), „Elternteil D'A“ wird 7 Tage stummgeschaltet");

  const a2 = r.a2 || {}, kurz = "X&#39;);window.__xss=21;//";
  if (a2.fehler || !a2.knopf || a2.xss !== undefined || /__xss|&#39;|'/.test(a2.on || "") || !(a2.text || "").endsWith("@" + kurz + " ") || a2.erw !== kurz)
    probleme.push(`a2) @-Erwähnen: ${JSON.stringify(a2)}`);
  zeilen.push(`a2) @-Erwähnen: Auswahl mit „${a2.on}“, Kurzname wörtlich im Feld, kein Skript`);

  const b = r.b || {};
  if (b.fehler || b.xss !== undefined || !(b.frage11 || "").includes("„&#39;);window.__xss=2;//“") || !(b.frage12 || "").includes("weiter geht's!")
      || del.length !== 1 || !/id=eq\.12$/.test(del[0].suche))
    probleme.push(`b) Ticker: ${JSON.stringify(b)} · DELETE ${JSON.stringify(del.map(x => x.suche))}`);
  zeilen.push("b) Ticker: ✕ fragt mit dem Text als Text, „… weiter geht's!“ wird gelöscht (id=eq.12)");

  if (!Array.isArray(r.c) || r.c.some(x => !x) || r.c_xss !== undefined) probleme.push(`c) jsq: ${JSON.stringify(r.c)} · __xss=${r.c_xss}`);
  zeilen.push("c) jsq: Entität, Apostroph, Anführungszeichen, Backslash, Zeilenumbruch, Markup kommen unverändert an");

  const d = r.d || {};
  if (d.fehler || !d.svgs || d.on || d.image || d.xss !== undefined || d.kreise < 2) probleme.push(`d) Kinder-Skizze: ${JSON.stringify(d)}`);
  zeilen.push(`d) Kinder-Skizze: ${d.svgs} Bild(er), kein on…-Attribut, kein <image>, ${d.kreise} Kreise (gültige Steine)`);

  const e = r.e || {};
  if (e.fehler || !e.gefunden || e.on || e.image || e.xss !== undefined || e.ballAmFuss < 2 || e.verlust) probleme.push(`e) Übungsskizze: ${JSON.stringify(e)}`);
  zeilen.push(`e) Übungsskizze aus der DB ohne on…-Attribut; skzSpecSaeubern verlustfrei an ${e.n} mitgelieferten Skizzen`);

  const gf = r.f || {};
  if (gf.fehler || !gf.knopf || /jpg|__xss|'/.test(gf.on || "") || !gf.frage || gf.xss !== undefined
      || galDel.length !== 1 || !/id=eq\.3$/.test(galDel[0].suche) || galDatei.length !== 1 || galDatei[0] !== BOESE_PFAD)
    probleme.push(`f) Galerie: ${JSON.stringify(gf)} · DELETE ${JSON.stringify(galDel.map(x => x.suche))} · Datei ${JSON.stringify(galDatei)}`);
  zeilen.push(`f) Galerie: 🗑 mit „${gf.on}“, kein Skript; gelöscht werden Zeile 3 und genau ihre Datei`);

  if (f.length) probleme.push("Konsole: " + f.slice(0, 3).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
