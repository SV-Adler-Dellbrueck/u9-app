/* v1054 · Charles 22.12.2026 (Entwurf „Ja, so bauen“, zweiter Schritt nach der Kabine): die Eltern-Startseite.
   a) Kopf: Szene mit „Morgen“ und „Training“ groß, Uhrzeit und Ort; der farbige Kartenkopf wiederholt das nicht mehr.
   b) Karte: Trikot mit Nummer, „gilt als zugesagt“, „Absagen“ öffnet die vier Antworten; drei Dinge zum Mitnehmen nach Wetter und Platz.
   c) „Für euch“ als Liste: zwei Karten offen, der Rest auf einen Tipp; steht unter der Terminkarte.
   d) Leiste unten: fünf Knöpfe ≥ 44 px, Termine und Fotos rufen ihre Fenster, „Mehr“ springt zu den Kacheln.
   e) Hallenturnier, zwei Kinder, 320 px: Hallen-Szene, Hallenschuhe statt Wetter, Antworten offen, nichts ragt hinaus.
   g) Desktop 1600 px: Hinter der Schrift liegt Himmel, nicht Boden (die gestreckte Szene legte Schnee unter weiße Schrift).
   f) „Bewegung reduzieren“: Adler ruhig, kein Schneefall. */
"use strict";
module.exports = async function (h) {
  const titel = "v1054 Eltern-Startseite: Szene, Kind-Zeile, Was muss mit, Liste, Leiste";
  const probleme = [], zeilen = [], pruef = (b, ok, nein) => b ? zeilen.push(ok) : probleme.push(nein);
  const T = (id, tp, typ, t, x) => Object.assign({ id, datum: h.tagePlus(tp), typ, titel: t, gegner: t, uhrzeit: "16:45:00", uhrzeit_ende: "18:15:00", heim: true, ort: "Testweg 1, 51069 Köln", platz: "Kunstrasen", trainer_status: {} }, x || {});
  const tr = T(1, 1, "training", ""), tur = T(2, 4, "turnier", "Hallenturnier", { heim: false, treffzeit: "13:00:00", uhrzeit: "13:45:00", platz: "", untergrund: "halle" }), sp = T(4, 11, "spiel", "Testgegner");
  const KINDER = [{ spieler_id: 1, label: "", kader: { id: 1, name: "Kind A", nr: 6 } }, { spieler_id: 2, label: "", kader: { id: 2, name: "Kind B", nr: 11 } }];
  const TOKEN = "x." + Buffer.from(JSON.stringify({ sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600, email: "eltern@example.org" })).toString("base64url") + ".y";
  const lauf = async (breite, kinder, termine) => {
    const s = await h.starten({ start: "/eltern/index.html?portal", angemeldet: false, warten: 500, breite, hoehe: breite < 350 ? 568 : 844,
      supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), profiles: [{ role: "parent" }], dsgvo_consent: [{ version: "x" }], eltern_kinder: KINDER.slice(0, kinder),
        termine: u => /typ=eq\.turnier/.test(decodeURIComponent(u.search)) ? termine.filter(t => t.typ === "turnier") : termine, rpc: { xp_award_event: 10, xp_events_for: [] } }) });
    await s.page.emulateMedia({ reducedMotion: "reduce" });
    await s.page.evaluate(t => { localStorage.setItem("adler_sb_auth_eltern", JSON.stringify({ access_token: t, refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 })); localStorage.setItem("adler_kabine_bekannt", "1"); localStorage.setItem("adler_eltern_tour", "1"); }, TOKEN);
    await s.page.reload({ waitUntil: "networkidle" });
    const r = await s.page.evaluate(async () => {
      const w = m => new Promise(x => setTimeout(x, m)), q = x => document.querySelector(x), o = {};
      for (let i = 0; i < 80 && !q("#termin-card"); i++) await w(100);
      if (typeof esKopfHtml !== "function") return { alt: true };
      for (let i = 0; i < 40 && !(window.fuerEuchKarten && fuerEuchKarten().length > 1); i++) await w(100); await w(500);
      const hoch = e => Math.round(e.getBoundingClientRect().height), oben = e => e.getBoundingClientRect().top;
      o.gross = [...document.querySelectorAll("#ep-gruss2 span")].map(x => x.textContent); o.unter = q("#es-unter").textContent; o.szene = q(".es-szene").dataset.szene;
      o.tore = [...document.querySelectorAll(".es-tor")].map(g => { const b = g.getBoundingClientRect(), s = q(".es-szene").getBoundingClientRect(); return (b.left + b.width / 2 - s.left) / s.width; });   // Tore auf den kurzen Seiten
      { const F = q(".es-szene").getBoundingClientRect(), feld = [...document.querySelectorAll(".es-szene path")].find(p => p.getAttribute("fill") === "#2f8f5b" || p.getAttribute("fill") === "#c98d4e"); o.himmel = feld ? Math.round(feld.getBoundingClientRect().top - q("#es-unter").getBoundingClientRect().bottom) : -999; }
      o.band = hoch(q("#termin-card .tk-band")); o.kopfVorKarte = oben(q("#termin-card")) > oben(q("#es-unter")) + hoch(q("#es-unter")) - 1;
      o.trikots = [...document.querySelectorAll("#termin-card .es-kind text")].map(x => x.textContent); o.stand = [...document.querySelectorAll("#termin-card .es-stand")].map(x => x.textContent.trim());
      const k = q("#termin-card .es-aendern"), a = [...document.querySelectorAll("#termin-card .es-antwort")]; o.zu = a.map(hoch);
      if (k) { o.knopf = k.textContent; k.click(); await w(50); o.auf = hoch(a[0]); o.exp = k.getAttribute("aria-expanded"); o.antw = a[0].querySelectorAll("button").length; }
      esWetter({ hour: true, temp: 2, rain: 10 }); o.packen = [...document.querySelectorAll(".es-packen>div")].map(x => x.textContent.replace(/\u00ad/g, ""));
      const fe = fuerEuchKarten(); o.karten = fe.length; o.offen = fe.filter(x => x.offsetHeight > 0).length; o.titel = q("#fuer-euch .fe-titel").textContent; o.unterKarte = oben(q("#fuer-euch")) > oben(q("#termin-card"));
      const m = q("#fe-mehr"); o.mehr = m ? m.textContent : ""; if (m) { m.click(); await w(200); o.nachTipp = fuerEuchKarten().filter(x => x.offsetHeight > 0).length; o.mehrWeg = !q("#fe-mehr"); }
      const l = [...document.querySelectorAll("#es-leiste button")]; o.leiste = l.map(x => x.textContent); o.leisteH = Math.min(...l.map(hoch));
      const ruf = []; window.elternTermineOpen = () => ruf.push("t"); window.spieltagGalerieOpen = () => ruf.push("f"); window.elternKabineStart = () => ruf.push("k"); [1, 2, 3].forEach(i => l[i].click()); o.ruf = ruf.join("");
      l[4].click(); await w(900); o.ziel = Math.round(oben(q("#es-mehr-ab")));
      o.quer = document.documentElement.scrollWidth - window.innerWidth; o.adler = getComputedStyle(q("#es-adler")).animationName; const fl = q(".es-flocke"); o.schnee = fl ? getComputedStyle(fl).display : "none";
      return o;
    }).catch(x => ({ fehler: String(x) }));
    const f = s.fehler(); await s.schliessen(); return { r, f };
  };
  const [n, k, g] = await Promise.all([lauf(390, 1, [tr, tur, sp]), lauf(320, 2, [tur, tr, sp]), lauf(1600, 1, [tr, tur, sp])]), a = n.r, b = k.r;
  if (a.alt) return h.ergebnis(titel, false, ["alte Startseite (Stand vor v1054)"]);
  if (a.fehler || b.fehler) return h.ergebnis(titel, false, [a.fehler || b.fehler]);
  pruef(a.gross.join("|") === "Morgen|Training" && /16:45 bis 18:15 Uhr/.test(a.unter) && /Testweg 1, Kunstrasen/.test(a.unter) && a.szene !== "halle" && a.tore.length === 2 && a.tore[0] < .25 && a.tore[1] > .75 && a.band === 0 && a.kopfVorKarte, `a) „${a.gross.join(" ")}“, ${a.unter}, Szene ${a.szene}`, "a) " + JSON.stringify(a));
  pruef(a.trikots.join() === "6" && /gilt als zugesagt/.test(a.stand[0]) && a.knopf === "Absagen" && a.zu[0] === 0 && a.auf >= 44 && a.exp === "true" && a.antw === 4 && a.packen.join("|") === "Mütze, es wird 2°|Schuhe für Kunstrasen|Trinkflasche",
    "b) Trikot 6, „Absagen“ öffnet vier Antworten, " + a.packen.join(" · "), "b) " + JSON.stringify([a.trikots, a.stand, a.knopf, a.zu, a.auf, a.antw, a.packen]));
  pruef(a.karten > 2 && a.offen === 2 && a.nachTipp === a.karten && a.mehrWeg && /brauch(t|en) euch|Neu für euch/.test(a.titel) && a.unterKarte, `c) „${a.titel}“, 2 von ${a.karten} offen, „${a.mehr}“`, "c) " + JSON.stringify([a.karten, a.offen, a.nachTipp, a.titel, a.mehr, a.unterKarte]));
  pruef(a.leiste.join() === "Heute,Termine,Fotos,Kabine,Mehr" && a.leisteH >= 44 && a.ruf === "tfk" && a.ziel < 500, `d) Leiste ${a.leisteH} px, Wege stimmen`, "d) " + JSON.stringify([a.leiste, a.leisteH, a.ruf, a.ziel]));
  pruef(b.szene === "halle" && b.trikots.join() === "6,11" && b.zu.every(x => x >= 44) && !b.knopf && b.packen.slice(0, 2).join("|") === "Jacke für die Pausen|Hallenschuhe, helle Sohle" && b.quer <= 0 && a.quer <= 0,
    "e) Hallenturnier, zwei Kinder, 320 px: Antworten offen, Hallenschuhe, kein Querscrollen", "e) " + JSON.stringify(b));
  pruef(!g.r.fehler && [a, b, g.r].every(x => x.himmel >= 0) && g.r.quer <= 0, `g) Feld beginnt ${a.himmel}/${b.himmel}/${g.r.himmel} px unter der Schrift (390/320/1600 px)`, "g) " + JSON.stringify([a.himmel, b.himmel, g.r.himmel, g.r.quer, g.r.fehler]));
  pruef(a.adler === "none" && a.schnee === "none", "f) Bewegung reduziert: ruhig", "f) " + JSON.stringify([a.adler, a.schnee]));
  const f = n.f.concat(k.f, g.f); pruef(!f.length, "keine Konsolenfehler", "Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme.concat(zeilen) : zeilen);
};
