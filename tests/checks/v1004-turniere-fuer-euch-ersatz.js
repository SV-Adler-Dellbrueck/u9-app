/* v1004 · Charles 06.12.2026 (Bildschirmfoto Orga, abgesagter Termin mit Erinnerungen):
   „Alle bereits angelegten Turniere mit Zu-/Absage ganz oben in ‚Für euch‘“ und „vom Termin am 6.12. direkt weiterleiten
   auf die Zusage für den Termin im Januar“. Dazu im Termin-Editor: Wechsler 2–5 oder „Alle“, Kader = größte Spielform + Wechsler.
   a) „🏆 Turniere“ in „Für euch“: nur künftige, nicht abgesagte Turniere, für die ein eigenes Kind noch nicht geantwortet hat;
      je Kind Zusage und Absage (≥ 44 px); ein Tipp ruft elternRsvp(Turnier, Kind, Status); der Slot steht ganz vorn
   b) „Rückmeldung fehlt“ führt Turniere nicht mehr doppelt, ein Spiel weiterhin
   c) Abgesagter Termin mit ersatz_termin_id: Kasten „🔁 Ersatztermin“ mit Datum und Titel des Ersatzes (nachgeladen),
      der Knopf führt zum Ersatz (auch wenn er nicht unter den ersten 15 Terminen war); ohne Absage kein Kasten
   d) kaderGroesse: größte Spielform + Wechsler; „Alle“ (null) ergibt keinen Kader */
"use strict";
module.exports = async function (h) {
  const titel = "v1004 Turniere oben in „Für euch“, Ersatztermin, Kadergröße";
  const probleme = [], zeilen = [];
  const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const T = [
    { id: 301, typ: "turnier", titel: "Hallenturnier Nord", datum: tag(20), uhrzeit: "10:00:00", ort: "Halle 1" },
    { id: 302, typ: "turnier", titel: "Pfingstturnier", datum: tag(60), uhrzeit: "09:00:00", ort: "Platz 2" },
    { id: 303, typ: "turnier", titel: "Abgesagtes Turnier", datum: tag(30), platz_status: "abgesagt" }
  ];
  const ERSATZ = { id: 355, typ: "turnier", titel: "Ersatzturnier", datum: tag(42), uhrzeit: "11:00:00", ort: "Halle 3" };
  const sb = h.supabaseAttrappe({
    kader: h.kaderZeilen(),
    termine: (u) => {
      const q = decodeURIComponent(u.search);
      if (/typ=eq\.turnier/.test(q)) return T;
      if (/id=in\.\(355\)/.test(q)) return [ERSATZ];
      return [];
    },
    rueckmeldungen: (u) => /termin_id=in\.\(301,302/.test(decodeURIComponent(u.search)) ? [{ termin_id: 302, spieler_id: 1, status: "zugesagt" }] : []
  });
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: sb });
  const r = await s.page.evaluate(async () => {
    const tag42 = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && (typeof elternOffeneRsvpHtml !== "function" || typeof kaderGroesse !== "function"); i++) await w(100);
    if (typeof elternTurniereObenLoad !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const o = {};
    const kids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
    const box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:10003;background:#fff;width:390px;overflow:auto";
    box.innerHTML = '<div id="fe-bahn"><div id="turniere-slot"></div></div>'; document.body.appendChild(box);
    // Slot im echten Dashboard-Gerüst ganz vorn?
    /* v1016 (Charles 07.12.: „Die Info zur Namensfindung vom Maskottchen sollte ganz oben angezeigt werden“): vor den
       Turnieren stehen nur noch die zeitlich begrenzte Namenssuche und ein neues Video – danach sofort die Turniere. */
    o.slotVorn = typeof elternDashLoad === "function" && /fe-bahn" class="fe-bahn" tabindex="-1">(<div id="feier-slot"><\/div>)?(<div id="adlername-slot"><\/div>)?(<div id="video-slot"><\/div>)?<div id="turniere-slot">/.test(String(elternDashLoad));   // v1054: davor nur die Weihnachtsfeier
    ELTERN_TERMINE = [];
    await elternTurniereObenLoad(kids); await w(50);
    const karte = document.getElementById("turniere-oben");
    o.karte = !!karte;
    o.zeilen = karte ? [...karte.querySelectorAll(".tu-oben-zeile")].map(z => Number(z.dataset.termin)) : [];
    const knoepfe = karte ? [...karte.querySelectorAll(".tu-oben-zeile button[aria-pressed]")] : [];
    o.knoepfe = knoepfe.map(b => b.getAttribute("aria-label") + "@" + Math.round(b.getBoundingClientRect().height));
    const auf = []; window.elternRsvp = (a, b, c) => auf.push([a, b, c].join("/"));
    const ab = knoepfe.find(b => /Absage/.test(b.getAttribute("aria-label"))); ab && ab.click();
    o.rsvp = auf.slice();
    o.imCache = ELTERN_TERMINE.some(t => t.id === 301);
    // a2) viele Turniere: zwei offen, der Rest hinter „Alle … anzeigen“
    const viele = Array.from({ length: 5 }, (_, i) => ({ id: 500 + i, typ: "turnier", titel: "Turnier " + i, datum: tag42(10 + i) }));
    const g = document.createElement("div"); g.innerHTML = elternTurniereObenHtml(viele, kids, []); document.body.appendChild(g);
    const sicht = () => [...g.querySelectorAll(".tu-oben-zeile")].filter(z => !z.hidden).length;
    o.zu = sicht(); const alle = g.querySelector(".tu-oben-alle"); o.alleText = alle ? alle.textContent : "";
    alle && alle.click(); o.auf = sicht(); g.remove();
    // b)
    const rows = [{ id: 401, typ: "turnier", titel: "T", datum: tag42(3) }, { id: 402, typ: "spiel", gegner: "Gegner X", datum: tag42(4) }];
    const f = document.createElement("div"); f.innerHTML = elternOffeneRsvpHtml(rows, kids, {}, null);
    o.offen = { turnier: /\bT\b/.test(txt(f).replace(/Termine|Tage/g, "")), spiel: /Gegner X/.test(txt(f)) };
    // c)
    o.ohneAbsage = elternErsatzHtml({ id: 110, ersatz_termin_id: 355 }) === "";
    box.innerHTML = elternErsatzHtml({ id: 110, platz_status: "abgesagt", ersatz_termin_id: 355 });
    ELTERN_TERMINE = [];
    await elternErsatzFuellen(); await w(50);
    o.ersatzText = txt(box.querySelector(".el-ersatz"));
    const sprung = []; window.elternTkZeigen = id => sprung.push(id);
    const k = box.querySelector(".el-ersatz button"); o.ersatzKnopf = k ? Math.round(k.getBoundingClientRect().height) : 0;
    k && k.click(); await w(50);
    o.sprung = sprung.slice(); o.ersatzCache = ELTERN_TERMINE.some(t => t.id === 355);
    // d)
    o.kader = [kaderGroesse("funino,3+1,4+1", 3), kaderGroesse("5+1", "2"), kaderGroesse("4+1", null), kaderGroesse("", 3)];
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["elternTurniereObenLoad fehlt (Stand vor v1004)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  const kn = r.knoepfe || [];
  if (!r.karte || r.zeilen.join() !== "301" || kn.length !== 2 || kn.some(x => Number(x.split("@")[1]) < 44) || r.rsvp.join() !== "301/1/abgesagt" || !r.imCache || !r.slotVorn)
    probleme.push("a) " + JSON.stringify({ karte: r.karte, zeilen: r.zeilen, kn, rsvp: r.rsvp, cache: r.imCache, vorn: r.slotVorn }));
  else zeilen.push(`a) „🏆 Turniere“ ganz vorn: nur das offene Turnier (beantwortetes und abgesagtes fehlen), ${kn.join(", ")}, Absage → elternRsvp(301/1/abgesagt)`);
  if (r.zu !== 2 || r.auf !== 5 || !/Alle 5 Turniere/.test(r.alleText)) probleme.push("a2) " + JSON.stringify({ zu: r.zu, auf: r.auf, t: r.alleText }));
  else zeilen.push(`a2) 5 offene Turniere: 2 sichtbar, „${r.alleText}“ zeigt alle 5`);
  if (r.offen.turnier || !r.offen.spiel) probleme.push("b) " + JSON.stringify(r.offen));
  else zeilen.push("b) „Rückmeldung fehlt“ ohne Turnier, Spiel bleibt");
  if (!r.ohneAbsage || !/Ersatztermin/.test(r.ersatzText) || !/Ersatzturnier/.test(r.ersatzText) || !/11:00/.test(r.ersatzText) || r.ersatzKnopf < 44 || r.sprung.join() !== "355" || !r.ersatzCache)
    probleme.push("c) " + JSON.stringify({ ohne: r.ohneAbsage, text: r.ersatzText, h: r.ersatzKnopf, sprung: r.sprung, cache: r.ersatzCache }));
  else zeilen.push(`c) Ersatztermin-Kasten: „${r.ersatzText.slice(0, 70)}…“, Knopf ${r.ersatzKnopf} px führt zu 355; ohne Absage kein Kasten`);
  if (JSON.stringify(r.kader) !== "[8,8,null,null]") probleme.push("d) " + JSON.stringify(r.kader));
  else zeilen.push("d) Kader: 4+1 mit 3 Wechslern = 8, 5+1 mit 2 = 8, „Alle“ und ohne Spielform = kein Kader");
  const f = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
