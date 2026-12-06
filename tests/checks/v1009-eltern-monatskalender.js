/* v1009 · Charles 06.12.2026 (Bild „Mein Kalender“ freigegeben, „Wie im Bild“): „in der Eltern-App eine Monatsansicht wie von einem Kalender,
   dort in grün, orange oder rot meine zugesagten oder abgesagten Termine … mit einem Klick auf den jeweiligen Tag in die Terminkachel,
   um dort zu- oder abzusagen und Details anzuschauen.“ Ort: „In alle Termine, dann für die ganze Saison.“
   a) „Alle Termine“ zeigt über der Liste eine Monatsansicht mit Wochentagen Mo–So; Blättern ‹ › je 44 px, vor dem laufenden Monat gesperrt
   b) je Termin ein Schild mit Zeichen: ✓ Zusage, ✓ gestrichelt „gilt als zugesagt“ (Training ohne Antwort), ? unsicher, × Absage/krank,
      ! Antwort fehlt, – fällt aus; Legende mit allen sechs; Zahl der offenen Rückmeldungen über dem Raster
   c) ein Tipp auf einen Tag mit Termin (Zelle ≥ 44 px) springt zur Terminkarte dieses Tages in der Liste und setzt den Fokus hinein
   d) zwei Kinder: ein Streifen je Kind */
"use strict";
module.exports = async function (h) {
  const titel = "v1009 Eltern: Monatsansicht in „Alle Termine“ mit Zusage-Farben und Sprung zur Terminkarte";
  const probleme = [], zeilen = [];
  const jetzt = new Date(), nm = new Date(jetzt.getFullYear(), jetzt.getMonth() + 1, 1);
  const ym = nm.getFullYear() + "-" + String(nm.getMonth() + 1).padStart(2, "0"), d = n => ym + "-" + String(n).padStart(2, "0");
  const T = [
    { id: 901, typ: "training", titel: "", datum: d(3), uhrzeit: "17:00:00" },
    { id: 902, typ: "training", titel: "", datum: d(4), uhrzeit: "17:00:00" },
    { id: 903, typ: "spiel", gegner: "Gegner X", datum: d(5), uhrzeit: "11:00:00" },
    { id: 904, typ: "turnier", titel: "Hallenturnier", datum: d(6), uhrzeit: "10:00:00" },
    { id: 905, typ: "training", titel: "", datum: d(7), uhrzeit: "17:00:00" },
    { id: 906, typ: "training", titel: "", datum: d(8), uhrzeit: "17:00:00", platz_status: "abgesagt" }
  ];
  const RM = [{ termin_id: 902, spieler_id: 1, status: "zugesagt" }, { termin_id: 903, spieler_id: 1, status: "unsicher" }, { termin_id: 905, spieler_id: 1, status: "krank" }];
  const sb = h.supabaseAttrappe({ kader: h.kaderZeilen(), termine: T, rueckmeldungen: RM });
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: sb });
  const r = await s.page.evaluate(async (ym) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && typeof elternTermineOpen !== "function"; i++) await w(100);
    if (typeof elternMonatHtml !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(x => x.remove());
    window._elternKids = [{ spieler_id: 1, kader: { name: "Kind A" } }]; ELTERN_TERMINE = [];
    await elternTermineOpen(); await w(200);
    const m = document.getElementById("et-modal"), o = {};
    const knopf = l => m.querySelector(`.et-kalender button[aria-label="${l}"]`);
    o.zurueckGesperrt = !!knopf("Vorheriger Monat") && knopf("Vorheriger Monat").disabled;
    o.navH = Math.round(knopf("Nächster Monat").getBoundingClientRect().height);
    o.vorListe = !!m.querySelector("#et-monat + #et-liste, #et-monat ~ #et-liste");
    elternMonatBlaettern(1); await w(50);
    o.monat = txt(m.querySelector(".et-kalender h3"));
    o.wtage = txt(m.querySelector(".et-kalender [aria-hidden=true]"));
    const tag = n => m.querySelector(`.et-mon-tag[data-datum="${ym}-${String(n).padStart(2, "0")}"]`);
    o.stufen = [3, 4, 5, 6, 7, 8].map(n => { const z = tag(n); const st = z && z.querySelector(".et-mon-st"); return st ? st.dataset.stufe + ":" + txt(st) : "-"; });
    o.offen = txt(m.querySelector(".et-mon-offen"));
    o.legende = (txt(m.querySelector(".et-kalender > div:last-child")).match(/Zusage|gilt als zugesagt|unsicher|Absage\/krank|Antwort fehlt|fällt aus/g) || []).length;
    const z6 = tag(6); o.zelleH = z6 ? Math.round(z6.getBoundingClientRect().height) : 0; o.zelleBtn = z6 && z6.tagName;
    z6 && z6.click(); await w(400);
    const ziel = m.querySelector(`.et-termin[data-datum="${ym}-06"]`);
    o.sprung = { umrandet: !!ziel && /solid/.test(ziel.style.outline), fokus: !!ziel && ziel.contains(document.activeElement) };
    // d) zwei Kinder
    window._elternKids = [{ spieler_id: 1, kader: { name: "Kind A" } }, { spieler_id: 2, kader: { name: "Kind B" } }];
    _etRsvp[904] = { 1: "zugesagt", 2: "abgesagt" };
    const f = document.createElement("div"); f.innerHTML = elternMonatSchild({ id: 904, typ: "turnier", datum: ym + "-06" });
    o.zwei = [...f.querySelectorAll(".et-mon-st")].map(x => x.dataset.stufe).join();
    m.remove();
    return o;
  }, ym).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["elternMonatHtml fehlt (Stand vor v1009)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (!r.zurueckGesperrt || r.navH < 44 || !r.vorListe || !/^MoDiMiDoFrSaSo$/.test(r.wtage) || !r.monat)
    probleme.push("a) " + JSON.stringify({ g: r.zurueckGesperrt, h: r.navH, v: r.vorListe, wt: r.wtage, m: r.monat }));
  else zeilen.push(`a) Monatsansicht über der Liste, „${r.monat}“, Mo–So, Blättern ${r.navH} px, vor dem laufenden Monat gesperrt`);
  const soll = ["gilt:✓Tr", "ja:✓Tr", "vl:?⚽", "offen:!🏆", "nein:×Tr", "aus:Tr"];
  if (r.stufen.join() !== soll.join() || !/1 Rückmeldung offen/.test(r.offen) || r.legende !== 6) probleme.push("b) " + JSON.stringify({ st: r.stufen, offen: r.offen, leg: r.legende }));
  else zeilen.push(`b) Schilder ${r.stufen.join(" · ")}; „${r.offen}“; Legende mit 6 Einträgen`);
  if (r.zelleBtn !== "BUTTON" || r.zelleH < 44 || !r.sprung.umrandet || !r.sprung.fokus) probleme.push("c) " + JSON.stringify({ b: r.zelleBtn, h: r.zelleH, s: r.sprung }));
  else zeilen.push(`c) Tag mit Termin ist ein Knopf (${r.zelleH} px), Tipp springt zur Terminkarte und setzt den Fokus hinein`);
  if (r.zwei !== "ja,nein") probleme.push("d) " + r.zwei); else zeilen.push("d) zwei Kinder: Streifen Zusage | Absage");
  const fx = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (fx.length) probleme.push("Konsole: " + fx.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
