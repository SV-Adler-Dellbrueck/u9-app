/* v576 – „Vorlage übernehmen“ aufgeräumt: suchen statt scrollen.

   PO am 18.09., mit Bildschirmfoto: „Hier müssen wir die Struktur und Optik verbessern.
   Aufgeräumter und vielleicht auch in der Kachel-Logik wie an den anderen Stellen. Und
   übersichtlicher.“ Das Fenster begann mit drei Filterreihen – sechs Leitfragen als volle
   Sätze untereinander, zehn Ordnungen, vier Rahmen-Kacheln –, zusammen höher als der
   Bildschirm. Erst danach kamen dreißig Karten, jede mit ihrer Leitfrage, also sechs Sätze
   fünfmal wiederholt. Und die Rahmen-Kacheln zeigten die Datenschlüssel: „wenig-platz“,
   „schlechtwetter“, „vor-spieltag“.

   Fälle:
   a) Oben ein Suchfeld: Es filtert über Name UND Leitfrage, „L4“ findet die vierte Gruppe.
   b) Die Filterreihen sind eingeklappt; der Knopf nennt die aktive Auswahl im Klartext.
   c) Die Liste ist nach Leitfrage gruppiert – Überschrift mit Kürzel („L1 Wie behalte ich
      den Ball …“), und die Leitfrage steht nicht mehr in jeder Karte.
   d) Rahmen stehen im Klartext, in der Kachel wie in der Karte; ein unbekannter Schlüssel
      wird trotzdem lesbar.
   e) Findet nichts, steht dort ein Weg zurück, nicht nur eine Absage. */
module.exports = async function (h) {
  const probleme = [], zeilen = [];
  const fs = require("fs"), path = require("path");
  const vor = JSON.parse(fs.readFileSync(path.join(h.REPO, "uebungen/vorlagen.json"), "utf8"));
  const rows = (vor.vorlagen || []).map((v, i) => ({ ...v, id: 500 + i }));
  const datum = h.tagePlus(3);

  const s = await h.starten({
    hoehe: 2400,
    supabase: h.supabaseAttrappe({
      kader: h.kaderZeilen(),
      termine: [{ id: 7, datum, typ: "training", trainer_status: { Charles: "ja", Finn: "ja" } }],
      trainingsvorlagen: rows
    })
  });
  await h.sichtbarMachen(s.page, "#tp-timeline");

  const r = await s.page.evaluate(async ({ datum }) => {
    const warte = ms => new Promise(x => setTimeout(x, ms));
    const out = { fehlt: [] };
    for (const n of ["vuTagLabel", "vuGruppenKopf", "vuSucheSetzen", "vuFilterAuf", "vuFilterLeeren"]) if (typeof window[n] !== "function") out.fehlt.push(n);
    if (out.fehlt.length) return out;
    await loadKader();
    const feld = document.getElementById("tp-date");
    if (feld && ![...feld.options].some(o => o.value === datum)) feld.add(new Option(datum, datum));
    if (feld) feld.value = datum;

    // d) die Übersetzung, unabhängig vom DOM
    out.label = ["wenig-platz", "halle", "schlechtwetter", "vor-spieltag", "neuer_schluessel"].map(vuTagLabel);
    out.kopf = vuGruppenKopf({ name: "L4-8 Drei Felder", leitfrage: "Wie kriege ich den Ball zu einem, der frei ist?" });
    out.kopfOhne = vuGruppenKopf({ name: "Eigene Einheit", leitfrage: "" });

    await vorlageUebernehmenOpen();
    await warte(200);
    const box = () => document.getElementById("vu-inhalt");
    const karten = () => [...box().querySelectorAll("button")].filter(b => /vuWaehlen/.test(b.getAttribute("onclick") || ""));
    const ordChips = () => [...box().querySelectorAll("button")].filter(b => /vuFilterSet\('ordnung'/.test(b.getAttribute("onclick") || ""));
    const tagChips = () => [...box().querySelectorAll("button")].filter(b => /vuFilterSet\('tag'/.test(b.getAttribute("onclick") || ""));

    // b) eingeklappt
    out.offenZuBeginn = _vuFilterOffen;
    out.chipsZuBeginn = ordChips().length + tagChips().length;
    out.suchfeldDa = !!document.getElementById("vu-suche");
    /* v656: Zu Beginn stehen Themen-Kacheln, keine Karten. Eine Kachel öffnet ihr Thema. */
    const themen = () => [...box().querySelectorAll(".vu-thema")];
    out.themenZuBeginn = themen().length;
    out.kartenZuBeginn = karten().length;
    out.themaText = (themen()[0] || {}).textContent ? themen()[0].textContent.replace(/\s+/g, " ").trim() : "";
    themen()[0]?.click(); await warte(80);
    out.kartenThema = karten().length;
    out.zurueckDa = [...box().querySelectorAll("button")].some(b => /Alle Themen/.test(b.textContent || ""));
    [...box().querySelectorAll("button")].find(b => /Alle Themen/.test(b.textContent || ""))?.click(); await warte(80);
    out.themenWieder = themen().length;
    vuSucheSetzen("L"); await warte(80);
    out.kartenAlle = karten().length;
    /* c) Gruppenköpfe: der Text vor der ersten Karte nennt Kürzel und Frage. */
    out.text = (box().textContent || "").replace(/\s+/g, " ");
    out.gruppenKoepfe = (out.text.match(/L\d+ Wie /g) || []).length;
    /* Die Leitfrage darf nicht mehr in jeder Karte stehen: dreißig Karten, sechs Fragen. */
    out.frageInKarte = karten().filter(b => /Wie behalte ich den Ball/.test(b.textContent || "")).length;

    vuSucheSetzen(""); await warte(80);
    // aufklappen
    vuFilterAuf(); await warte(80);
    out.offenNachTipp = _vuFilterOffen;
    out.tagKacheln = tagChips().map(b => b.textContent.trim());
    // b) der Knopf nennt die Auswahl
    vuFilterSet("ordnung", "FUNiño"); await warte(80);
    const knopf = [...box().querySelectorAll("button")].find(b => /vuFilterAuf/.test(b.getAttribute("onclick") || ""));
    out.knopfText = knopf ? knopf.textContent.replace(/\s+/g, " ").trim() : "";
    out.kartenGefiltert = karten().length;
    vuFilterLeeren(); await warte(80);
    out.nachLeeren = themen().length;

    // a) Suche
    vuSucheSetzen("L4"); await warte(80);
    out.sucheL4 = karten().map(b => (b.querySelector("div") || {}).textContent || "").filter(Boolean);
    vuSucheSetzen("Ball zum Freien"); await warte(80);
    out.sucheFrage = karten().length;
    // e) nichts gefunden
    vuSucheSetzen("zzz keine Einheit"); await warte(80);
    out.leerText = (box().textContent || "").replace(/\s+/g, " ");
    out.wegZurueck = [...box().querySelectorAll("button")].some(b => /Alle zeigen/.test(b.textContent || ""));
    vuSucheSetzen(""); await warte(80);
    out.wiederAlle = themen().length;
    vorlageUebernehmenClose();
    return out;
  }, { datum });

  const fehler = s.fehler();
  await s.schliessen();
  if (r.fehlt.length) return h.ergebnis("Vorlagen-Fenster: suchen statt scrollen", false, [r.fehlt.join(", ") + " fehlt"]);

  // d)
  const sollLabel = "wenig Platz,Halle,schlechtes Wetter,vor dem Spieltag,Neuer schluessel";
  if (String(r.label) !== sollLabel) probleme.push(`Rahmen-Klartext kommt als ${JSON.stringify(r.label)} statt ${JSON.stringify(sollLabel.split(","))}`);
  if (r.kopf !== "L4 · Wie kriege ich den Ball zu einem, der frei ist?") probleme.push(`Gruppenkopf: „${r.kopf}“`);
  if (r.kopfOhne !== "Ohne Leitfrage") probleme.push(`Gruppenkopf ohne Leitfrage: „${r.kopfOhne}“`);
  // b)
  if (r.offenZuBeginn) probleme.push("Die Filterreihen stehen beim Öffnen schon offen – das Fenster soll mit der Liste beginnen");
  if (r.chipsZuBeginn) probleme.push(`${r.chipsZuBeginn} Filterkacheln sind sichtbar, obwohl eingeklappt`);
  if (!r.suchfeldDa) probleme.push("Es gibt kein Suchfeld");
  if (!r.offenNachTipp) probleme.push("Der Filter-Knopf klappt die Reihen nicht auf");
  if (!/FUNiño/.test(r.knopfText)) probleme.push(`Der Filter-Knopf nennt die Auswahl nicht: „${r.knopfText}“`);
  if (r.tagKacheln.some(t => /-/.test(t))) probleme.push(`Rahmen-Kacheln zeigen noch Datenschlüssel: ${JSON.stringify(r.tagKacheln)}`);
  // c)
  // v667: sechs Einheiten des Saisonformats dazu (PO 29.09.: „Saisonformat ok, bau v667“) – 36 Karten, L1 mit 6
  // v700: dazu L5-7 „Endzone und Fähnchen“ – 37 Karten
  // v790: dazu L5-8 „Anbieten – Joker-Duell und Schau-Tore“ – 38 Karten
  // v1002: dazu L6-6 – 41 Karten · v902: dazu L5-9 – 40 Karten · v833: dazu „Sonder – Technik-Parcours mit Laufzettel“ – 39 Karten, im Fenster eine siebte Gruppe „Ohne Leitfrage – Sondereinheit Technik“
  // v1041: dazu L5-10 – 42 Karten
  if (r.kartenAlle !== 42) probleme.push(`${r.kartenAlle} Karten statt 42`);
  if (r.gruppenKoepfe < 5) probleme.push(`${r.gruppenKoepfe} Gruppenüberschriften – die Liste ist nicht nach Leitfrage gruppiert`);
  if (r.frageInKarte) probleme.push(`Die Leitfrage steht noch in ${r.frageInKarte} Karten, obwohl sie über der Gruppe steht`);
  // a)
  if (!r.sucheL4.length || !r.sucheL4.every(n => /^L4-/.test(n))) probleme.push(`Suche „L4“ findet ${JSON.stringify(r.sucheL4.slice(0, 3))}`);
  if (!r.sucheFrage) probleme.push("Die Suche greift nicht auf die Leitfrage zu");
  if (r.kartenGefiltert >= 37 || !r.kartenGefiltert) probleme.push(`Der Ordnungsfilter wirkt nicht: ${r.kartenGefiltert} Karten`);
  if (r.nachLeeren !== 7) probleme.push(`„Filter aufheben“ zeigt ${r.nachLeeren} statt 7 Themen`);
  // e)
  if (!/Keine Vorlage passt dazu/.test(r.leerText)) probleme.push("Der leere Zustand sagt nichts");
  if (!r.wegZurueck) probleme.push("Der leere Zustand bietet keinen Weg zurück");
  if (r.wiederAlle !== 7) probleme.push(`Nach dem Leeren der Suche ${r.wiederAlle} statt 7 Themen`);
  // v656 Themen-Kacheln
  if (r.themenZuBeginn !== 7) probleme.push(`${r.themenZuBeginn} Themen-Kacheln statt 7`);   // v833: siebte Kachel „Ohne Leitfrage – Sondereinheit Technik“ (nur im Vorlagen-Fenster, nicht in der Blockplanung)
  if (r.kartenZuBeginn) probleme.push(`Zu Beginn stehen schon ${r.kartenZuBeginn} Karten – erst das Thema`);
  if (!/^L1 6 Einheiten Wie behalte ich den Ball/.test(r.themaText)) probleme.push(`Themen-Kachel sagt nicht, worum es geht: „${r.themaText.slice(0, 80)}“`);
  if (/L1-1/.test(r.themaText)) probleme.push("Die Themen-Kachel zeigt Kürzel statt Kurztitel");
  if (r.kartenThema !== 6) probleme.push(`Das Thema öffnet ${r.kartenThema} statt 6 Einheiten`);
  if (!r.zurueckDa || r.themenWieder !== 7) probleme.push("Aus dem Thema führt kein Weg zurück zu allen Themen");
  if (fehler.length) probleme.push("Konsole: " + fehler[0]);

  if (!probleme.length) {
    zeilen.push(`Beginnt mit Suchfeld und eingeklapptem Filter · ${r.kartenAlle} Karten in ${r.gruppenKoepfe} Gruppen, Leitfrage nur noch in der Überschrift`);
    zeilen.push(`Rahmen im Klartext: ${r.tagKacheln.join(" · ")} · Filter-Knopf sagt „${r.knopfText.slice(0, 40)}“`);
    zeilen.push(`Suche „L4“ → ${r.sucheL4.length} Einheiten · nichts gefunden → Weg zurück · Filter aufheben → ${r.nachLeeren} Themen`);
    zeilen.push(`v656: ${r.themenZuBeginn} Themen-Kacheln zu Beginn, „${r.themaText.slice(0, 70)} …“ → ${r.kartenThema} Einheiten, zurück zu allen Themen`);
  }
  return h.ergebnis("Vorlagen-Fenster: suchen statt scrollen", !probleme.length, zeilen.concat(probleme));
};
