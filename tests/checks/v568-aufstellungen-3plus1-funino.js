/* v568 – Acht Einheiten für 3+1, FUNiño und die Kombination; v569: neun, mit L4-8 auf drei Feldern.

   Auftragspaket `doku/auftrag-aufstellungen-3plus1-funino/Auftragspaket.md` (16.09.2026),
   Beschlüsse vom selben Tag im privaten Repo: im 3+1 spielt die U9 I die Raute ohne
   Aufpasser (der Torwart spielt mit), beim FUNiño das Dreieck ohne Jäger (der Aufpasser als
   Mittelmann), die Rollen wandern mit der Rotation. Dazu dreizehn Übungen und acht Vorlagen,
   die nicht abgetippt, sondern per Skript aus den vier Nachträgen im selben Ordner angehängt
   wurden – und drei neue Ordnungen in EI_ORDNUNGEN.
   v569 (Paket vom 18.09.): der Kader hat höchstens 14 Kinder, die Spieltags-Einheiten
   skalieren über 8/10/12/14; dazu L4-8 mit drei Stationen in drei Hauptteilen (Ordnung
   „3+1 und FUNiño“, die vierte neue). Die acht aus v568 wurden durch die Fassung der
   Nachträge ersetzt, der Dateistand ist 2026-09-18-1 – ohne neuen Stand holte der Abgleich
   die Datei nie wieder.

   Warum das eine Prüfung wert ist: Die Vorlagen nennen ihre Übungen beim Namen, und
   Hauptteil 1 und 2 tragen dieselbe Stationsliste – der Tausch der Gruppen kommt aus
   tpVersatz, nicht aus der Vorlage. Läuft das auseinander, steht am Platz eine Gruppe
   zweimal an derselben Station. Und Paket A (Auftrag Stationen) hatte zugesagt, dass sich
   die Stationsliste bei mehr Feldern wiederholt – das tat der Code bis v567 nicht.

   Die neun Abnahmekriterien des Pakets:
   1) Die echten Dateien laufen ohne Fehler durch _euPruefung und _evPruefung.
   2) Der Abgleich legt 13 Übungen und 9 Vorlagen an und rührt den Bestand nicht an.
   3) L4-6 bei ZWEI Feldtrainern: zwei Felder; Hauptteil 1 Feld 1 „3+1 gegen 2 – Adler aus
      dem Tor“, Feld 2 „2 gegen 1 plus Torwart …“; Hauptteil 2 dieselben Übungen, die
      Gruppen getauscht (Versatz 1); Hauptteil 3 beide Felder „3+1 gegen 3+1 – Raute ohne
      Aufpasser“.
   4) Dieselbe Vorlage bei DREI Feldtrainern: drei Felder, Feld 3 bekommt seit v713 eine eigene
      Übung (vorher: Wiederholung von Station 1), kein Hinweis „Stationen entfallen“.
   5) Keine der neun löst einen Netto-Hinweis aus; alle tragen Skalierung 8/10/12/14 und eine
      Beobachtungsfrage mit Aufpasser, Flitzer oder Jäger (die Anzeige aller vier Werte prüft
      v569-skalierung-datengetrieben.js).
   6) Im Fenster „Vorlage übernehmen“ erscheinen die Kacheln „3+1“, „FUNiño“, „3+1 gegen
      FUNiño“ und „3+1 und FUNiño“, sie filtern – und die Reihe trägt am Handy (390 px) alle
      Werte mit 48 px Höhe ohne waagerechten Überlauf.
   7) Die dreizehn Skizzen rendern dunkel und hell; die Sperrklinke aus v549 wächst nicht.
   8) L5-6 bei zwei Feldtrainern: Hauptteil 1 und 2 mit „3+1 gegen 2 – Adler aus dem Tor“ und
      „FUNiño 3 gegen 1 – der Mittlere hat den Ball“, Hauptteil 3 „3+1 gegen FUNiño – großes
      Tor gegen zwei kleine“; L6-5 entsprechend mit „Igel gegen drei …“ und „FUNiño 2 gegen 2
      – einer drängt, einer schützt“.
   9) L4-8 bei DREI Feldtrainern: drei Felder mit drei verschiedenen Übungen, und über die drei
      Hauptteile rückt jede Gruppe einmal im Kreis weiter (Versatz 0, 1, 2). Bei ZWEI
      Feldtrainern sagt die Vorschau vor dem Übernehmen, dass die dritte Station entfällt.
   Dazu die Datei selbst: der Anhang ist byte-genau gleich den Nachträgen; bibliothek.json
   steht seit v589 auf 2026-09-20-3 (die Übung der Lehrgangsabgabe 3.1 kam in v583 dazu und
   bekam in v584 vier Bilder statt zwei),
   vorlagen.json unverändert auf 2026-09-18-1. Die Stände stehen hier als Sperrklinke: Wer
   eine Datei anfasst, ohne den Stand hochzusetzen, bekommt es hier gesagt — denn ohne neuen
   Stand holt der Abgleich die Datei gar nicht erst. */
const { bn } = require("../bibliothek-norm.js");
const ORDNER = "doku/auftrag-aufstellungen-3plus1-funino";
const NEUE_ORDNUNGEN = ["3+1", "FUNiño", "3+1 gegen FUNiño", "3+1 und FUNiño", "Endzone (4 gegen 4)", "1 gegen 1", "ohne Gegner", "2 gegen 2"];   // v1002: L6-6 trägt „2 gegen 2“   // v833: „Sonder – Technik-Parcours“ trägt „ohne Gegner“   // v700: L5-7 wird im selben Abgleich angelegt · v790: L5-8 trägt „1 gegen 1“
const EINHEITEN = ["L4-6", "L5-4", "L6-3", "L4-7", "L5-5", "L6-4", "L5-6", "L6-5", "L4-8"];
const STAND_UEB = "2026-09-20-3", STAND_VOR = "2026-09-18-1";
/* v601: Die Sperrklinke misst jetzt die RICHTUNG, nicht die Gleichheit. Gemeint war
   immer „wer die Datei anfasst, muss den Stand hochsetzen" — geprüft wurde aber
   „der Stand ist genau dieser". Damit wurde jede spätere, richtige Änderung rot
   gemeldet, und zwar an einer Stelle, die mit ihr nichts zu tun hat. Dieselbe Lehre
   wie bei der Skizzen-Sperrklinke in v598: Eine Zusicherung auf eine feste Zahl ist
   nur dann eine Sperrklinke, wenn sie die Zahl in eine Richtung freigibt. */
const standRang = s => String(s || "").split("-").map(t => parseInt(t, 10) || 0);
const standMindestens = (ist, soll) => {
  const a = standRang(ist), b = standRang(soll);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return true;
};
const SKAL = ["8", "10", "12", "14"];

module.exports = async function (h) {
  const probleme = [], zeilen = [];
  const fs = require("fs"), path = require("path");
  const lies = f => JSON.parse(fs.readFileSync(path.join(h.REPO, f), "utf8"));

  // ── Die Dateien: Anhang byte-genau gleich den Nachträgen ───────────────────
  const bib = lies("uebungen/bibliothek.json"), vor = lies("uebungen/vorlagen.json");
  const nachU = [lies(ORDNER + "/uebungen-nachtrag.json"), lies(ORDNER + "/uebungen-nachtrag-kombi.json")];
  const nachV = [lies(ORDNER + "/vorlagen-nachtrag.json"), lies(ORDNER + "/vorlagen-nachtrag-kombi.json")];
  const neueU = nachU.flatMap(d => d.uebungen || []), neueV = nachV.flatMap(d => d.vorlagen || []);
  if (neueU.length !== 13) probleme.push(`${neueU.length} Übungen in den Nachträgen, erwartet 13`);
  if (neueV.length !== 9) probleme.push(`${neueV.length} Vorlagen in den Nachträgen, erwartet 9`);
  const roh = o => JSON.stringify(o);
  /* v583: Die dreizehn Übungen waren bis dahin die LETZTEN der Datei – seit die Übung der
     Lehrgangsabgabe 3.1 dahinter steht, stimmt das nicht mehr. Gesucht wird deshalb ab der
     Stelle, an der die erste von ihnen steht: Geprüft bleibt, dass sie dort vollständig, in
     ihrer Reihenfolge und byte-genau wie im Nachtrag liegen. */
  const abU = (bib.uebungen || []).findIndex(u => u.name === neueU[0].name);
  const abV = (vor.vorlagen || []).findIndex(v => v.name === neueV[0].name);
  if (abU < 0) probleme.push("Die erste Übung des Nachtrags steht nicht in bibliothek.json");
  if (abV < 0) probleme.push("Die erste Vorlage des Nachtrags steht nicht in vorlagen.json");
  const anhangU = (bib.uebungen || []).slice(Math.max(0, abU), Math.max(0, abU) + neueU.length);
  const anhangV = (vor.vorlagen || []).slice(Math.max(0, abV), Math.max(0, abV) + neueV.length);
  const abwU = neueU.filter((u, i) => roh(bn(u)) !== roh(bn(anhangU[i]))).map(u => u.name);
  /* v656: ziel_kinder kam später dazu (PO-Abnahme 28.09.) – der Nachtrag selbst bleibt der Maßstab. */
  const ohneZiel = v => { if (!v) return v; const { ziel_kinder, ...rest } = v; return rest; };
  /* v700: Leitfrage 5 im Wortlaut vom 13.09. (Beschluss 30.09.) – der Nachtrag trägt noch den alten. */
  const lfNeu = v => (v && v.leitfrage === "Wo stelle ich mich hin, damit ich den Ball kriege?") ? { ...v, leitfrage: "Wo stehe ich, wenn wir den Ball haben – und wo, wenn nicht?" } : v;
  /* v882 (Charles 19.11.): folge_nr als Progression, Tag „halle“ nach der Regel 27 x 45 m (alle neun passen), und die
     offene Stufe ohne Zusatzregel: L6-5 Hauptteil 3 und Turnier ohne neue Regel, L5-6 Hauptteil 3 mit „keine Zusatzregel“,
     L4-8 Hauptteil 3 offen statt dritter Stationsdurchgang (dazu seine vier Skalierungszeilen). Die geänderten Blöcke
     prüft v882 a); hier wird der Rest weiter byte-genau gegen den Nachtrag gehalten. */
  const FOLGE_V883 = { "L4-6": 4, "L5-4": 8, "L6-3": 5, "L4-7": 3, "L5-5": 7, "L6-4": 4, "L5-6": 9, "L6-5": 6, "L4-8": 5 };   // v1002: L6-6 auf 3, L6-4/L6-3/L6-5 rücken auf 4/5/6   // v902: L5-9 auf 6, L5-5/L5-4/L5-6 rücken auf 7/8/9
  const seitV883 = (v, ist) => {
    if (!v || !ist) return v;
    const k = String(v.name).split(" ")[0], n = JSON.parse(JSON.stringify(v));
    if (FOLGE_V883[k]) n.folge_nr = FOLGE_V883[k];
    n.tags = (n.tags || []).concat(["halle"]);
    if (k === "L6-5") { n.bloecke[4] = ist.bloecke[4]; n.bloecke[5] = ist.bloecke[5]; }
    if (k === "L5-6") n.bloecke[4] = ist.bloecke[4];
    if (k === "L4-8") { n.bloecke[4] = ist.bloecke[4]; n.skalierung = ist.skalierung; }
    return n;
  };
  const abwV = neueV.filter((v, i) => roh(ohneZiel(seitV883(lfNeu(v), anhangV[i]))) !== roh(ohneZiel(anhangV[i]))).map(v => v.name);
  if (abwU.length) probleme.push("Übung in bibliothek.json weicht vom Nachtrag ab: " + abwU.join(", "));
  if (abwV.length) probleme.push("Vorlage in vorlagen.json weicht vom Nachtrag ab: " + abwV.join(", "));
  if (!standMindestens(bib.stand, STAND_UEB)) probleme.push(`bibliothek.json: Stand „${bib.stand}“ liegt vor „${STAND_UEB}“ – ohne neuen Stand holt _bibHolen die Datei nicht`);
  if (!standMindestens(vor.stand, STAND_VOR)) probleme.push(`vorlagen.json: Stand „${vor.stand}“ liegt vor „${STAND_VOR}“ – ohne neuen Stand holt _bibHolen die Datei nicht`);
  const bestandU = Math.max(0, abU), bestandV = Math.max(0, abV);
  if (bestandU !== 14) probleme.push(`${bestandU} Übungen vor dem Anhang, erwartet 14`);
  if (bestandV !== 21) probleme.push(`${bestandV} Vorlagen vor dem Anhang, erwartet 21`);
  const ohneEinheit = EINHEITEN.filter(p => !neueV.some(v => String(v.name).startsWith(p + " ")));
  if (ohneEinheit.length) probleme.push("Einheit fehlt im Nachtrag: " + ohneEinheit.join(", "));
  const fremdeOrdnung = neueV.filter(v => !NEUE_ORDNUNGEN.includes(v.ordnung)).map(v => v.name);
  if (fremdeOrdnung.length) probleme.push("Vorlage ohne eine der vier neuen Ordnungen: " + fremdeOrdnung.join(", "));

  // 5) Skalierung und Beobachtung – aus der Datei
  const ohneSkal = neueV.filter(v => String(Object.keys(v.skalierung || {}).sort((a, b) => a - b)) !== String(SKAL) || !SKAL.every(k => String(v.skalierung[k] || "").trim())).map(v => v.name);
  if (ohneSkal.length) probleme.push("Skalierung nicht genau 8/10/12/14 (Kader höchstens 14): " + ohneSkal.join(", "));
  const ohneRolle = neueV.filter(v => !/Aufpasser|Flitzer|Jäger/.test(String(v.beobachtung || ""))).map(v => v.name);
  if (ohneRolle.length) probleme.push("Beobachtungsfrage ohne Rollenbezug: " + ohneRolle.join(", "));

  /* 7) Sperrklinke aus v549 – der Wert steht in der Prüfdatei selbst.

     Bis v597 stand hier `!== "37"`, also Gleichheit. Das war zu eng gefasst: Die Klinke
     soll verhindern, dass der Altbestand WÄCHST – sinkt sie, weil wieder Skizzen gezogen
     wurden (v597: elf Rauten-Übungen, 37 → 26), ist genau das eingetreten, was sie
     bezweckt. Geprüft wird deshalb die Richtung, nicht die Zahl; die Zahl selbst hütet
     v549. */
  const v549 = fs.readFileSync(path.join(__dirname, "v549-vorlagen-skizzen.js"), "utf8");
  const klinke = Number((v549.match(/const REST_HOECHSTENS = (\d+);/) || [])[1]);
  if (!isFinite(klinke)) probleme.push("Die Sperrklinke aus v549 ist nicht lesbar");
  else if (klinke > 37) probleme.push(`Die Sperrklinke aus v549 ist von 37 auf ${klinke} gestiegen`);

  // ── Der Browser: Abgleich gegen den Bestand, Prüfung, Kacheln, Skizzen, Übernehmen ──
  /* v968: montags setzt die App seit v959 den Torwart-Block neben die Hauptteile – dann stimmt die Zählung der
     Hauptteile hier nicht. Die Testtage weichen deshalb einem Montag aus (rot war es, wenn heute + 4 ein Montag ist). */
  const keinMontag = n => new Date(h.tagePlus(n) + "T12:00:00Z").getUTCDay() === 1 ? h.tagePlus(n + 1) : h.tagePlus(n);
  const zwei = keinMontag(2), drei = keinMontag(4);
  const gruppen = [
    { name: "Blau", emo: "🔵", kinder: [h.KINDER[0], h.KINDER[1], h.KINDER[2]] },
    { name: "Grün", emo: "🟢", kinder: [h.KINDER[3], h.KINDER[4], h.KINDER[5]] }
  ];
  const gruppenDrei = gruppen.concat([{ name: "Rot", emo: "🔴", kinder: [h.KINDER[6], h.KINDER[7], h.KINDER[8]] }]);
  /* Die Attrappe kennt den Bestand VOR diesem Paket: die 14 Übungen und 21 Vorlagen der
     Datei. Alles, was per POST hereinkommt, ist neu angelegt. */
  const custom = (bib.uebungen || []).slice(0, bestandU).map((u, i) => ({ ...u, id: 6000 + i, custom: true }));
  const vorhanden = (vor.vorlagen || []).slice(0, bestandV).map((v, i) => ({ ...v, id: 900 + i }));
  const uebPosts = [], vorPosts = [], plaene = {};
  const s = await h.starten({
    bibliothek: true, hoehe: 2600,
    supabase: h.supabaseAttrappe({
      /* v570: Die Feldzahl folgt seither auch der KINDERZAHL. Die Zusagen dieses Pakets
         („zwei Feldtrainer → zwei Felder“) gelten deshalb nur, solange die Kinder nicht für
         ein drittes Feld reichen – neun aktive Kinder tragen zwei Gruppen zu vier bis fünf.
         Dass dreizehn Kinder drei Felder ergeben, prüft v570-felder-nach-kinderzahl.js. */
      kader: h.kaderZeilen({ inaktiv: h.KINDER.slice(9) }), nominierungen: [], anwesenheit: [],
      /* Die Attrappe filtert nicht von selbst – tpTrainerRsvpLaden fragt „datum=eq.…&limit=1“
         und nähme sonst immer den ersten Termin, also die zwei Trainer auch am Dreier-Tag. */
      termine: (u) => {
        const d = (u.searchParams.get("datum") || "").replace(/^eq\./, "");
        return [
          { id: 81, datum: zwei, typ: "training", trainer_status: { Charles: "ja", Finn: "ja" } },
          { id: 82, datum: drei, typ: "training", trainer_status: { Charles: "ja", Finn: "ja", Kenneth: "ja" } }
        ].filter(t => !d || t.datum === d);
      },
      trainingsgruppen: (u) => {
        const d = (u.searchParams.get("datum") || "").replace(/^eq\./, "");
        return [{ datum: zwei, gruppen, aus_anwesenheit: false }, { datum: drei, gruppen: gruppenDrei, aus_anwesenheit: false }].filter(t => !d || t.datum === d);
      },
      trainingsformen: (u, req) => {
        if (req.method() === "POST") { const b = JSON.parse(req.postData() || "{}"); uebPosts.push(b); custom.push({ ...b, id: 7000 + uebPosts.length, custom: true }); return { status: 201, body: "[]" }; }
        return custom;
      },
      trainingsvorlagen: (u, req) => {
        if (req.method() === "POST") { const b = JSON.parse(req.postData() || "{}"); vorPosts.push(b); return { status: 201, body: "[]" }; }
        return vorhanden.concat(vorPosts.map((z, i) => ({ ...z, id: 1000 + i })));
      },
      trainingsplan: (u, req) => {
        if (req.method() === "POST") { const b = JSON.parse(req.postData() || "{}"); plaene[b.datum] = b; return { status: 201, body: "[]" }; }
        const d = (u.searchParams.get("datum") || "").replace(/^eq\./, "");
        const p = plaene[d]; if (!p) return [];
        if (/select=slots/.test(u.search) && !/plan/.test(u.search)) return [{ datum: d, slots: p.slots || [] }];
        if (/select=plan/.test(u.search) && !/slots/.test(u.search)) return [{ datum: d, plan: p.plan || [] }];
        return [p];
      }
    })
  });
  await h.sichtbarMachen(s.page, "#train-sub-planung");
  await h.sichtbarMachen(s.page, "#tp-timeline");

  const r = await s.page.evaluate(async ({ nachU, nachV, neueV, neueU, zwei, drei, NEUE_ORDNUNGEN }) => {
    const warte = ms => new Promise(x => setTimeout(x, ms));
    const out = { fehlt: [] };
    for (const n of ["_euPruefung", "_evPruefung", "_evNettoHinweis", "_evStationenHinweis", "vorlageUebernehmenOpen", "vorlageUebernehmenSetzen", "tpVersatz", "tpTrainerRsvpLaden", "tgSync", "_skz"])
      if (typeof window[n] !== "function") out.fehlt.push(n);
    if (typeof EI_ORDNUNGEN === "undefined") out.fehlt.push("EI_ORDNUNGEN");
    if (out.fehlt.length) return out;
    for (let i = 0; i < 100; i++) { if (!_bibLaeuft && VORLAGEN.length >= 30) break; await warte(100); }
    while (_bibLaeuft) await warte(50);
    out.geladen = VORLAGEN.length;
    out.ordnungen = EI_ORDNUNGEN.slice();

    // 1) Die echten Dateien durch die Prüfung – nach dem Abgleich kennt tpAllForms() die Übungen
    out.fehlerU = nachU.flatMap(d => _euPruefung(JSON.stringify(d)).fehler);
    out.fehlerV = nachV.flatMap(d => _evPruefung(JSON.stringify(d)).fehler);
    out.netto = neueV.map(v => ({ name: v.name, text: _evNettoHinweis(v) })).filter(x => x.text);
    out.stationenZwei = neueV.map(v => ({ name: v.name, text: _evStationenHinweis(v, 2) })).filter(x => x.text);
    out.stationenDrei = neueV.map(v => ({ name: v.name, text: _evStationenHinweis(v, 3) })).filter(x => x.text);

    // 7) Skizzen dunkel und hell
    out.skizzen = neueU.map(u => {
      try {
        const d = _skz(u.skizze), l = _skz(u.skizze, { hell: true });
        return { name: u.name, dunkel: /<svg/.test(d), hell: /<svg/.test(l), verschieden: d !== l };
      } catch (e) { return { name: u.name, fehler: String(e && e.message || e) }; }
    });

    // 6) Das Fenster „Vorlage übernehmen“ – das echte, am Handy
    const feld = document.getElementById("tp-date");
    if (feld && ![...feld.options].some(o => o.value === zwei)) feld.add(new Option(zwei, zwei));
    if (feld && ![...feld.options].some(o => o.value === drei)) feld.add(new Option(drei, drei));
    if (feld) feld.value = zwei;
    await tpTrainerRsvpLaden(zwei);   // zwei Feldtrainer angehakt – die Vorschau rechnet damit
    await vorlageUebernehmenOpen();
    await warte(120);
    /* v576: Die Filterreihen sind eingeklappt – geprüft wird die Kachelreihe aufgeklappt,
       so wie der Trainer sie sieht, wenn er filtern will. */
    if (typeof vuFilterAuf === "function" && !_vuFilterOffen) { vuFilterAuf(); await warte(60); }
    const chips = () => [...document.querySelectorAll("#vu-inhalt button")].filter(b => /vuFilterSet\('ordnung'/.test(b.getAttribute("onclick") || ""));
    out.ordChips = chips().map(b => b.textContent.trim());
    out.chipHoehen = chips().map(b => Math.round(b.getBoundingClientRect().height));
    const reihe = chips()[0] && chips()[0].parentElement;
    out.reiheUeberlauf = reihe ? (reihe.scrollWidth - reihe.clientWidth) : null;
    out.reiheBreite = reihe ? reihe.clientWidth : null;
    out.chipsAbgeschnitten = chips().filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent.trim());
    const treffer = () => (document.getElementById("vu-inhalt").textContent.match(/(\d+)(?: von (\d+))? Vorlagen/) || [])[1];
    out.trefferAlle = treffer();
    out.filter = {};
    for (const o of NEUE_ORDNUNGEN) {
      vuFilterSet("ordnung", o); await warte(60);
      out.filter[o] = { treffer: treffer(), namen: [...document.querySelectorAll("#vu-inhalt button")].filter(b => /vuWaehlen/.test(b.getAttribute("onclick") || "")).map(b => b.querySelector("div") ? b.querySelector("div").textContent.trim() : "") };
      vuFilterSet("ordnung", o); await warte(30);
    }
    out.trefferDanach = treffer();
    // 9) Bei zwei Feldtrainern sagt die Vorschau von L4-8, dass die dritte Station entfällt
    const idL48 = String((VORLAGEN.find(v => String(v.name).startsWith("L4-8 ")) || {}).id);
    vuWaehlen(idL48); await warte(80);
    out.vorschauL48 = (document.getElementById("vu-inhalt") || {}).textContent || "";
    vorlageUebernehmenClose();

    // 3) + 8) Übernehmen bei zwei Feldtrainern
    const idVon = pfx => String((VORLAGEN.find(v => String(v.name).startsWith(pfx + " ")) || {}).id);
    const werte = si => [...document.querySelectorAll(`.tp-form-sel[id^="tp-form-${si}-"]`)].map(x => x.value ? (tpAllForms()[+x.value] || {}).name || "?" : "");
    const lesen = () => tpSlots.map((sl, si) => ({
      label: sl.label, typ: sl.typ, felder: werte(si), versatz: tpIstHauptteil(sl.typ) ? tpVersatz(si) : null,
      wer: (document.querySelectorAll(".tp-slot")[si] && (document.querySelectorAll(".tp-slot")[si].querySelector(".tp-ringtausch span") || {}).textContent) || ""
    }));
    const uebernehmen = async (datum, pfx) => {
      if (feld) feld.value = datum;
      await tpTrainerRsvpLaden(datum);
      _tgCache = { datum: null, tg: null, geladen: false };
      await tgSync(); await warte(150);
      _vuAuswahl = idVon(pfx);
      /* v890: Unter Last lief der Abgleich der Bibliothek noch, die Übungen der Vorlage fehlten – vorlageUebernehmenSetzen
         meldete „gibt es nicht mehr – nichts geändert“, und gelesen wurde der alte Plan. Erst weiter, wenn kein Abgleich läuft
         und alle Übungen der Vorlage da sind (Obergrenze 10 s; sonst bleibt der alte Plan stehen und die Prüfung wird rot). */
      for (let i = 0; i < 200; i++) {
        const v = VORLAGEN.find(x => String(x.id) === String(_vuAuswahl));
        if (!(typeof _bibLaeuft !== "undefined" && _bibLaeuft) && v && !(vuPlanAusVorlage(v) || {}).fehlend) break;
        await warte(50);
      }
      await vorlageUebernehmenSetzen();
      /* v890: mindestens 500 ms wie bisher, dann so lange, bis der gelesene Plan 300 ms lang unverändert ist (Obergrenze 8 s) –
         unter Last stand nach 500 ms noch der Plan der vorigen Vorlage da. */
      await warte(500);
      { let alt = JSON.stringify(lesen()), gleich = 0;
        for (let i = 0; i < 80 && gleich < 3; i++) { await warte(100); const neu = JSON.stringify(lesen()); gleich = neu === alt ? gleich + 1 : 0; alt = neu; } }
      return { trainer: tpGetCheckedTrainers().slice(), gruppen: (((tgFor() || {}).gruppen) || []).map(g => g.name), slots: lesen() };
    };
    out.l46zwei = await uebernehmen(zwei, "L4-6");
    out.l56zwei = await uebernehmen(zwei, "L5-6");
    out.l65zwei = await uebernehmen(zwei, "L6-5");
    // 4) Dieselbe Vorlage bei drei Feldtrainern
    out.l46drei = await uebernehmen(drei, "L4-6");
    out.l48drei = await uebernehmen(drei, "L4-8");
    out.hinweisSpur = [...document.querySelectorAll("#tp-timeline")].map(e => e.textContent).join(" ");
    return out;
  }, { nachU, nachV, neueV, neueU, zwei, drei, NEUE_ORDNUNGEN });

  const fehler = s.fehler();
  await s.schliessen();
  if (r.fehlt.length) { probleme.push(r.fehlt.join(", ") + " fehlt"); return h.ergebnis("Aufstellungen 3+1 und FUNiño: neun Einheiten, vier Ordnungen", false, zeilen.concat(probleme)); }

  // 1)
  if (r.fehlerU.length) probleme.push("Übungen kommen nicht durch _euPruefung: " + r.fehlerU.slice(0, 3).join(" | "));
  if (r.fehlerV.length) probleme.push("Vorlagen kommen nicht durch _evPruefung: " + r.fehlerV.slice(0, 3).join(" | "));
  const soll = ["1 gegen 1", "2 gegen 2", "Dreieck (3 gegen 3)", "Raute (4 gegen 4)", "3+1", "FUNiño", "3+1 gegen FUNiño", "3+1 und FUNiño", "Überzahl", "ohne Gegner", "Endzone (4 gegen 4)"];   // v700: L5-7
  if (String(r.ordnungen) !== String(soll)) probleme.push(`EI_ORDNUNGEN: ${r.ordnungen.join(" · ")} – erwartet ${soll.join(" · ")}`);
  if (!probleme.length) zeilen.push(`Prüfung: 13 Übungen und 9 Vorlagen ohne Fehler durch _euPruefung und _evPruefung · Ordnungen ${r.ordnungen.length}`);

  // 2)
  const neuU = uebPosts.map(p => p.name), neuV = vorPosts.map(p => p.name);
  /* v583: Gezählt wird nicht mehr die Gesamtzahl – die wächst mit jedem späteren Nachtrag
     (hier: die Übung der Lehrgangsabgabe 3.1). Geprüft wird, was diesem Paket gehört: seine
     dreizehn müssen dabei sein, und nichts Bekanntes darf doppelt angelegt werden. */
  const fehlenU = neueU.map(u => u.name).filter(n => !neuU.includes(n));
  if (fehlenU.length) probleme.push(`Der Abgleich hat diese Übungen des Pakets nicht angelegt: ${fehlenU.join(", ")}`);
  /* v667: Wie bei den Übungen seit v583 – das Saisonformat hängt sechs Einheiten an. Geprüft
     wird, dass die neun dieses Pakets dabei sind. */
  const fehlenV = neueV.map(v => v.name).filter(n => !neuV.includes(n));
  if (fehlenV.length) probleme.push(`Der Abgleich hat diese Vorlagen des Pakets nicht angelegt: ${fehlenV.join(", ")}`);
  const altU = neuU.filter(n => (bib.uebungen || []).slice(0, bestandU).some(u => u.name === n));
  const altV = neuV.filter(n => (vor.vorlagen || []).slice(0, bestandV).some(v => v.name === n));
  if (altU.length || altV.length) probleme.push("Der Abgleich hat Bestehendes noch einmal angelegt: " + altU.concat(altV).join(", "));
  const ohneOrdnung = vorPosts.filter(p => neueV.some(v => v.name === p.name) && !NEUE_ORDNUNGEN.includes(p.ordnung)).map(p => p.name);   // v1041: nur die Vorlagen dieses Pakets
  if (ohneOrdnung.length) probleme.push("Beim Anlegen ging die Ordnung verloren: " + ohneOrdnung.join(", "));
  const ohneSkizze = uebPosts.filter(p => !p.skizze || typeof p.skizze !== "object").map(p => p.name);
  if (ohneSkizze.length) probleme.push("Beim Anlegen ging die Skizze verloren: " + ohneSkizze.join(", "));
  if (!fehlenU.length && !fehlenV.length && !altU.length && !altV.length) zeilen.push(`Abgleich: 13 Übungen und 9 Vorlagen neu, die ${bestandU} und ${bestandV} bestehenden unberührt`);

  // 5)
  if (r.netto.length) probleme.push("Netto-Hinweis: " + r.netto.map(x => `${x.name} – ${x.text}`).join(" | "));
  /* Bei zwei Feldern darf genau L4-8 einen Hinweis tragen – drei Stationen, zwei Felder. */
  const zweiHinweis = r.stationenZwei.map(x => x.name.split(" ")[0]);
  if (String(zweiHinweis) !== "L4-8") probleme.push(`Stationen-Hinweis bei zwei Feldern: ${r.stationenZwei.map(x => x.name).join(", ") || "keiner"} – erwartet genau L4-8`);
  else if (!/3 Felder geplant, nur 2 verfügbar/.test(r.stationenZwei[0].text)) probleme.push(`L4-8 bei zwei Feldern: „${r.stationenZwei[0].text}“`);
  if (r.stationenDrei.length) probleme.push("Stationen-Hinweis bei drei Feldern: " + r.stationenDrei.map(x => x.name).join(", "));
  if (!r.netto.length && !ohneSkal.length && !ohneRolle.length) zeilen.push("Keine der neun mit Netto-Hinweis · Skalierung 8/10/12/14 und Beobachtungsfrage mit Rollenbezug überall");

  // 6)
  const fehlendeChips = NEUE_ORDNUNGEN.filter(o => !r.ordChips.includes(o));
  if (fehlendeChips.length) probleme.push(`Kacheln fehlen im Fenster „Vorlage übernehmen“: ${fehlendeChips.join(", ")} (da: ${r.ordChips.join(" · ")})`);
  // v667: je drei Einheiten 3+1 und FUNiño aus dem Saisonformat dazu (PO 29.09.: „Saisonformat ok, bau v667“)
  const erwartet = { "3+1": 6, "FUNiño": 6, "3+1 gegen FUNiño": 2, "3+1 und FUNiño": 1 };
  Object.keys(erwartet).forEach(o => {
    const f = (r.filter || {})[o] || {};
    if (String(f.treffer) !== String(erwartet[o])) probleme.push(`Filter „${o}“ lässt ${f.treffer} Vorlagen stehen, erwartet ${erwartet[o]}`);
  });
  if (String(r.trefferDanach) !== String(r.trefferAlle)) probleme.push(`Nach dem Aufheben ${r.trefferDanach} statt ${r.trefferAlle} Vorlagen`);
  const zuNiedrig = r.chipHoehen.filter(x => x < 48);
  if (zuNiedrig.length) probleme.push(`Kacheln unter 48 px: ${zuNiedrig.join(", ")}`);
  if (r.reiheUeberlauf > 0) probleme.push(`Die Kachelreihe läuft am Handy ${r.reiheUeberlauf} px über den Rand`);
  if (r.chipsAbgeschnitten.length) probleme.push("Kacheltext abgeschnitten: " + r.chipsAbgeschnitten.join(", "));
  if (!fehlendeChips.length && !zuNiedrig.length && !(r.reiheUeberlauf > 0)) zeilen.push(`Kacheln: ${r.ordChips.join(" · ")} · Filter 3+1 → ${r.filter["3+1"].treffer}, FUNiño → ${r.filter["FUNiño"].treffer}, gegen → ${r.filter["3+1 gegen FUNiño"].treffer}, und → ${r.filter["3+1 und FUNiño"].treffer} · ${r.ordChips.length} Kacheln zu ${Math.min(...r.chipHoehen)} px auf ${r.reiheBreite} px Breite`);
  if (!/3 Felder geplant, nur 2 verfügbar/.test(r.vorschauL48 || "")) probleme.push("Die Vorschau von L4-8 bei zwei Feldtrainern sagt nicht, dass die dritte Station entfällt");

  // 7)
  const skzFehler = r.skizzen.filter(x => x.fehler || !x.dunkel || !x.hell).map(x => `${x.name}${x.fehler ? " (" + x.fehler + ")" : ""}`);
  if (skzFehler.length) probleme.push("Skizze rendert nicht in beiden Fassungen: " + skzFehler.join(", "));
  const gleich = r.skizzen.filter(x => !x.fehler && !x.verschieden).map(x => x.name);
  if (gleich.length) probleme.push("Helle Fassung ist mit der dunklen identisch: " + gleich.join(", "));
  if (!skzFehler.length && !gleich.length) zeilen.push(`Skizzen: alle ${r.skizzen.length} rendern dunkel und hell · Sperrklinke v549 bei ${klinke}`);

  // 3) + 8) + 4)
  const A = "3+1 gegen 2 – Adler aus dem Tor", B = "2 gegen 1 plus Torwart – der Flitzer macht es breit", C = "3+1 gegen 3+1 – Raute ohne Aufpasser";
  const F1 = "FUNiño 3 gegen 1 – der Mittlere hat den Ball", K = "3+1 gegen FUNiño – großes Tor gegen zwei kleine";
  const I = "Igel gegen drei – Torwart und zwei Flitzer verteidigen", F2 = "FUNiño 2 gegen 2 – einer drängt, einer schützt";
  const haupt = e => (e.slots || []).filter(x => x.typ === "spielform" || x.typ === "main");
  const pruefeZwei = (e, name, s1, s2, s3) => {
    const hp = haupt(e);
    if ((e.trainer || []).length !== 2) { probleme.push(`${name}: ${(e.trainer || []).length} Feldtrainer angehakt statt 2`); return; }
    if (hp.length !== 3) { probleme.push(`${name}: ${hp.length} Hauptteile statt 3 (${(e.slots || []).map(x => x.typ).join(",")})`); return; }
    if (String(hp[0].felder) !== String([s1, s2])) probleme.push(`${name} Hauptteil 1: [${hp[0].felder.join(" | ")}]`);
    if (String(hp[1].felder) !== String([s1, s2])) probleme.push(`${name} Hauptteil 2: [${hp[1].felder.join(" | ")}]`);
    if (String(hp[2].felder) !== String([s3, s3])) probleme.push(`${name} Hauptteil 3: [${hp[2].felder.join(" | ")}]`);
    if (hp[0].versatz !== 0 || hp[1].versatz !== 1) probleme.push(`${name}: Versatz ${hp[0].versatz} / ${hp[1].versatz} statt 0 / 1`);
    if (!/Blau \(\d+\) → Feld 1.*Grün \(\d+\) → Feld 2/.test(hp[0].wer)) probleme.push(`${name} Hauptteil 1 zeigt „${hp[0].wer}“`);
    if (!/Grün \(\d+\) → Feld 1.*Blau \(\d+\) → Feld 2/.test(hp[1].wer)) probleme.push(`${name} Hauptteil 2: die Gruppen sind nicht getauscht – „${hp[1].wer}“`);
  };
  pruefeZwei(r.l46zwei, "L4-6", A, B, C);
  pruefeZwei(r.l56zwei, "L5-6", A, F1, K);
  pruefeZwei(r.l65zwei, "L6-5", I, F2, K);
  const d = r.l46drei, hd = haupt(d);
  if ((d.trainer || []).length !== 3) probleme.push(`L4-6 bei drei: ${(d.trainer || []).length} Feldtrainer angehakt statt 3`);
  else if (hd.length !== 3) probleme.push(`L4-6 bei drei: ${hd.length} Hauptteile`);
  else {
    /* v713 (PO 01.10.): Feld 3 wiederholt nicht mehr Station 1, sondern bekommt eine eigene
       Übung („Training füllen“) – in Hauptteil 1 und 2 dieselbe, weil die Gruppen rotieren. */
    const X = hd[0].felder[2];
    if (hd[0].felder[0] !== A || hd[0].felder[1] !== B || !X || X === A || X === B) probleme.push(`L4-6 bei drei, Hauptteil 1: [${hd[0].felder.join(" | ")}] – Feld 3 braucht eine eigene Übung`);
    if (String(hd[1].felder) !== String([A, B, X])) probleme.push(`L4-6 bei drei, Hauptteil 2: [${hd[1].felder.join(" | ")}]`);
    if (String(hd[2].felder) !== String([C, C, C])) probleme.push(`L4-6 bei drei, Hauptteil 3: [${hd[2].felder.join(" | ")}]`);
  }
  if (/Stationen? (geplant|entf)/.test(r.hinweisSpur || "")) probleme.push("Bei drei Feldern erscheint ein Hinweis „Stationen entfallen“");
  // 9) L4-8 bei drei Feldtrainern: drei verschiedene Übungen, die Gruppen rücken im Kreis (Versatz 0, 1, 2)
  const FW = "FUNiño 3 gegen 2 mit Wandspieler – links, Mitte, rechts";
  const e8 = r.l48drei, h8 = haupt(e8);
  if ((e8.trainer || []).length !== 3) probleme.push(`L4-8 bei drei: ${(e8.trainer || []).length} Feldtrainer angehakt statt 3`);
  else if (h8.length !== 3) probleme.push(`L4-8 bei drei: ${h8.length} Hauptteile statt 3`);
  else {
    /* v882 (Charles 19.11.): zwei Stationsdurchgänge, dann die offene Stufe – 3 gegen 3 auf vier Minitore auf jedem Feld. */
    const W = "3 gegen 3 auf vier Minitore mit Schusszone";
    h8.slice(0, 2).forEach((hp, i) => { if (String(hp.felder) !== String([B, F1, FW])) probleme.push(`L4-8 Hauptteil ${i + 1}: [${hp.felder.join(" | ")}]`); });
    if (String(h8[2].felder) !== String([W, W, W])) probleme.push(`L4-8 Hauptteil 3 (offen): [${h8[2].felder.join(" | ")}]`);
    if (String(h8.slice(0, 2).map(x => x.versatz)) !== "0,1") probleme.push(`L4-8: Versatz ${h8.map(x => x.versatz).join("/")} statt 0/1 in den Stationsdurchgängen`);
    const kreis = [/Blau \(\d+\) → Feld 1.*Grün \(\d+\) → Feld 2.*Rot \(\d+\) → Feld 3/, /Grün \(\d+\) → Feld 1.*Rot \(\d+\) → Feld 2.*Blau \(\d+\) → Feld 3/];
    kreis.forEach((re, i) => { if (!re.test(h8[i].wer)) probleme.push(`L4-8 Hauptteil ${i + 1}: die Gruppen rücken nicht im Kreis – „${h8[i].wer}“`); });
  }
  if (!probleme.some(p => /L4-6|L5-6|L6-5|L4-8/.test(p))) {
    zeilen.push("L4-6 bei zwei Feldtrainern: Hauptteil 1 [Adler aus dem Tor | Flitzer macht es breit], Hauptteil 2 dieselben Übungen mit getauschten Gruppen (Versatz 1), Hauptteil 3 beide Felder Raute ohne Aufpasser");
    zeilen.push("L5-6 und L6-5 bei zwei: Stationen wie im Paket, Hauptteil 3 beide Felder „großes Tor gegen zwei kleine“");
    zeilen.push("L4-6 bei drei Feldtrainern: drei Felder, Feld 3 mit eigener Übung (seit v713), Hauptteil 3 offen wie in der Vorlage, kein Hinweis");
    zeilen.push("L4-8 bei drei Feldtrainern: drei verschiedene Übungen, Versatz 0/1, die Gruppen rücken im Kreis, Hauptteil 3 offen (v882) · bei zwei sagt die Vorschau „3 Felder geplant, nur 2 verfügbar“");
  }

  if (fehler.length) probleme.push("Konsole: " + fehler[0]);
  return h.ergebnis("Aufstellungen 3+1 und FUNiño: neun Einheiten, vier Ordnungen", !probleme.length, zeilen.concat(probleme));
};
