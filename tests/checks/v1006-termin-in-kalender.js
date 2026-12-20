/* v1006 · Charles 06.12.2026 (Bildschirmfoto „Alle Termine“): „bei jeder einzelnen Terminkachel einen Button ‚in meinen Kalender
   eintragen‘, sodass ich als Elternteil wählen kann, ob ich nur einen einzelnen Termin eintragen lasse oder unter dem Reiter der ganzen
   Termine dort direkt alle Termine übernehme.“ Kachel: den Einmal-Export entfernen, nur Abo.
   a) Karussellkarte: „📅 In meinen Kalender“ (≥ 44 px); nicht bei ausgefallenen Terminen
   b) Termin-Fenster (tdDetailOben ohne Karussell) trägt den Knopf ebenfalls
   c) Datei für einen Termin: ein VEVENT mit Titel, Ort, „Treffen …“ und Erinnerung 30 Min vor dem Treffen
   d) Android: Teilen-Menü (navigator.share mit Datei) – iPhone: Datei wird geöffnet (Download), kein Teilen-Menü
   e) „Alle Termine“: kein „Alle in meinen Kalender (einmalig)“ mehr, das Abo bleibt */
"use strict";
module.exports = async function (h) {
  const titel = "v1006 Eltern: „📅 In meinen Kalender“ auf jeder Terminkarte, Einmal-Export aller Termine entfernt";
  const probleme = [], zeilen = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 80 && (typeof elternTerminKarteKlein !== "function" || typeof icsLocalStart !== "function"); i++) await w(100);
    if (typeof elternTerminInKalender !== "function") return { alt: true };
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
    const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
    const A = { id: 801, typ: "spiel", titel: "Testspiel", gegner: "Gegner X", datum: tag(4), uhrzeit: "13:15:00", treffzeit: "12:30:00", heim: false, ort: "Teststraße 1, 50000 Köln" };
    const B = { id: 802, typ: "training", titel: "", datum: tag(5), uhrzeit: "17:00:00", heim: true, ort: "Platzweg 9", platz_status: "abgesagt" };
    ELTERN_TERMINE = [A, B]; window._elternKids = [];
    const box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:10003;background:#fff;width:390px;overflow:auto";
    box.innerHTML = elternTerminKarteKlein(A, [], {}) + elternTerminKarteKlein(B, [], {}); document.body.appendChild(box);
    /* v1048: Der Kalender-Knopf steht in der Karussellkarte unter „Alle Details“ */
    tkDetailsZeigen(801); tkDetailsZeigen(802);
    const k = id => box.querySelector(`.tk-karte-klein[data-termin="${id}"] .el-kal-knopf`);
    const o = { a: k(801) ? Math.round(k(801).getBoundingClientRect().height) : 0, aText: txt(k(801)), b: !!k(802) };
    const f = document.createElement("div"); f.innerHTML = tdDetailOben(A); o.fenster = !!f.querySelector(".el-kal-knopf");
    o.ics = elternIcsText([A]);
    // d) Android
    const geteilt = []; navigator.canShare = () => true; navigator.share = async x => { geteilt.push(x.files[0].name + "|" + x.files[0].type); };
    window.elternIstApple = () => false; await elternTerminInKalender(801); o.android = geteilt.slice();
    // iPhone
    const klick = HTMLAnchorElement.prototype.click; const geladen = []; HTMLAnchorElement.prototype.click = function () { geladen.push(this.download); };
    window.elternIstApple = () => true; geteilt.length = 0; await elternTerminInKalender(801); HTMLAnchorElement.prototype.click = klick;
    o.apple = { geladen, geteilt: geteilt.length };
    // e)
    elternTermineOpen(); await w(300);
    const m = document.getElementById("et-modal"); o.liste = { einmalig: /einmalig/.test(txt(m)), abo: /abonnieren/i.test(txt(m)) }; if (m) m.remove();
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["elternTerminInKalender fehlt (Stand vor v1006)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (r.a < 44 || !/In meinen Kalender/.test(r.aText) || r.b) probleme.push("a) " + JSON.stringify({ h: r.a, t: r.aText, ausfall: r.b }));
  else zeilen.push(`a) Karussellkarte: „${r.aText}“ ${r.a} px, beim ausgefallenen Termin keiner`);
  if (!r.fenster) probleme.push("b) Termin-Fenster ohne Knopf"); else zeilen.push("b) Termin-Fenster mit Knopf");
  const ics = r.ics || "", n = (ics.match(/BEGIN:VEVENT/g) || []).length;
  if (n !== 1 || !/SUMMARY:Spiel: Testspiel/.test(ics) || !/LOCATION:Teststraße 1\\, 50000 Köln/.test(ics) || !/DESCRIPTION:Treffen 12:30 Uhr/.test(ics) || !/TRIGGER:-PT75M/.test(ics))
    probleme.push("c) " + ics.replace(/\r\n/g, " | ").slice(0, 400));
  else zeilen.push("c) ein VEVENT mit Titel, Ort, „Treffen 12:30 Uhr“, Erinnerung 75 Min vor Anstoß (= 30 Min vor dem Treffen)");
  if (r.android.length !== 1 || !/\.ics\|text\/calendar$/.test(r.android[0]) || r.apple.geteilt || r.apple.geladen.length !== 1)
    probleme.push("d) " + JSON.stringify({ android: r.android, apple: r.apple }));
  else zeilen.push(`d) Android: Teilen-Menü mit ${r.android[0].split("|")[0]} · iPhone: Datei geöffnet, kein Teilen-Menü`);
  if (r.liste.einmalig || !r.liste.abo) probleme.push("e) " + JSON.stringify(r.liste));
  else zeilen.push("e) „Alle Termine“: Einmal-Export weg, Abo bleibt");
  const fx = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (fx.length) probleme.push("Konsole: " + fx.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
