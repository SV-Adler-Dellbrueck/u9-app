/* v1000 · Charles 04.12.2026 (Bildschirmfoto Eltern-App, Karussellkarte eines Auswärtsturniers aufgeklappt):
   „zweimal die Adresse in der Kachel und zweimal Route öffnen – das brauchen wir nur einmal. Und ich habe den Anhang mit dem
   Spielplan für die Eltern hochgeladen. Den sehe ich in der Eltern-App aber nirgendwo.“
   a) Karussellkarte (auswärts, mit Anfahrt) aufgeklappt: die Adresse steht genau einmal, genau ein Routen-Knopf, keine Zeile „Adresse“
   b) Heimtermin ohne Anfahrt aufgeklappt: Adresse einmal, „Route öffnen“ einmal (aus den Details)
   c) Termin-Fenster (tdDetailOben ohne Karussell) bleibt vollständig: Zeile „Adresse“ und Routen-Knopf
   d) Spielplan aus dem Spieltag (turnierplan_datei): „📄 Spielplan ansehen“ (≥ 44 px) auf der Karussellkarte, Tipp öffnet die Datei;
      aufgeklappt nicht noch einmal; im Termin-Fenster ebenfalls; turnierplan_url als „🔗 Turnierplan online“; ohne Plan kein Knopf */
"use strict";
module.exports = async function (h) {
  const titel = "v1000 Eltern-Termin: Adresse und Route nur einmal, Spielplan aus dem Spieltag sichtbar";
  const probleme = [], zeilen = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && (typeof elternTerminKarteKlein !== "function" || typeof tkDetailsZeigen !== "function"); i++) await w(100);
    if (typeof tdAushangHtml !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
    const AUS = { id: 177, typ: "turnier", titel: "Kinderfestival", datum: tag(5), uhrzeit: "09:00:00", treffzeit: "08:30:00", heim: false, ort: "Teststraße 1 Köln",
      anfahrt_km: 31, anfahrt_min: 34, anfahrt_ort: "Teststraße 1 Köln", spielform: "funino", turnierplan_datei: "plan/177-1.jpg" };
    const HEIM = { id: 178, typ: "training", titel: "", datum: tag(6), uhrzeit: "17:00:00", heim: true, ort: "Platzweg 9 Köln" };
    const URL_T = { id: 179, typ: "turnier", titel: "Hallenturnier", datum: tag(7), uhrzeit: "10:00:00", heim: false, ort: "Hallenweg 2 Köln", turnierplan_url: "https://example.org/plan" };
    ELTERN_TERMINE = [AUS, HEIM, URL_T];
    window._elternKids = [];
    const box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:10003;background:#fff;width:390px;overflow:auto";
    document.body.appendChild(box);
    box.innerHTML = [AUS, HEIM, URL_T].map(t => elternTerminKarteKlein(t, [], {})).join("");
    const karte = id => box.querySelector(`.tk-karte-klein[data-termin="${id}"]`);
    const zaehl = (el, ort) => ({ ort: (el.textContent.match(new RegExp(ort.replace(/ /g, "\\s*"), "g")) || []).length,
      route: [...el.querySelectorAll("a")].filter(a => /Route/.test(a.textContent)).length, adresseZeile: /Adresse/.test(el.textContent) });
    const o = {};
    // d) vor dem Aufklappen
    const sp = [...karte(177).querySelectorAll("button")].find(b => /Spielplan ansehen/.test(b.textContent));
    o.spKnopf = sp ? Math.round(sp.getBoundingClientRect().height) : 0;
    const auf = []; window.elternAushangOeffnen = p => auf.push(p);
    sp && sp.click(); o.geoeffnet = auf.slice();
    o.urlKnopf = !!karte(179).querySelector('a[href="https://example.org/plan"]') && /Turnierplan online/.test(txt(karte(179)));
    o.heimOhnePlan = !/Spielplan/.test(txt(karte(178)));
    // a)
    tkDetailsZeigen(177); await w(200);
    o.aus = zaehl(karte(177), AUS.ort);
    o.spAufgeklappt = [...karte(177).querySelectorAll("button")].filter(b => /Spielplan ansehen/.test(b.textContent)).length;
    // b)
    tkDetailsZeigen(178); await w(200);
    o.heim = zaehl(karte(178), HEIM.ort);
    // c)
    const f = document.createElement("div"); f.innerHTML = tdDetailOben(AUS);
    o.fenster = { adresse: /Adresse/.test(f.textContent), route: [...f.querySelectorAll("a")].filter(a => /Route/.test(a.textContent)).length, plan: /Spielplan ansehen/.test(f.textContent) };
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["tdAushangHtml fehlt (Stand vor v1000)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (r.aus.ort !== 1 || r.aus.route !== 1 || r.aus.adresseZeile) probleme.push("a) " + JSON.stringify(r.aus));
  else zeilen.push("a) auswärts aufgeklappt: Adresse 1×, Route 1×, keine Zeile „Adresse“");
  if (r.heim.ort !== 1 || r.heim.route !== 1) probleme.push("b) " + JSON.stringify(r.heim));
  else zeilen.push("b) Heimtermin aufgeklappt: Adresse 1×, „Route öffnen“ 1×");
  if (!r.fenster.adresse || r.fenster.route !== 1 || !r.fenster.plan) probleme.push("c) " + JSON.stringify(r.fenster));
  else zeilen.push("c) Termin-Fenster: Zeile „Adresse“, ein Routen-Knopf, Spielplan-Knopf");
  if (r.spKnopf < 44 || r.geoeffnet.join() !== "plan/177-1.jpg" || r.spAufgeklappt !== 1 || !r.urlKnopf || !r.heimOhnePlan)
    probleme.push("d) " + JSON.stringify({ h: r.spKnopf, auf: r.geoeffnet, aufgeklappt: r.spAufgeklappt, url: r.urlKnopf, heim: r.heimOhnePlan }));
  else zeilen.push(`d) „📄 Spielplan ansehen“ ${r.spKnopf} px auf der Karte, öffnet plan/177-1.jpg, aufgeklappt nicht doppelt; Link „🔗 Turnierplan online“; ohne Plan kein Knopf`);
  const f = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
