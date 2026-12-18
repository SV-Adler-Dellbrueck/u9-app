/* v551 – Die dreizehn fehlenden Einheiten.

   Das Ausbildungskonzept Fassung 3 plant unter §1 zwanzig Einheiten, verteilt auf sechs
   Leitfragen: 4 · 4 · 3 · 4 · 3 · 2. In `uebungen/vorlagen.json` standen sieben. Der Rest
   war nie geschrieben – „Vorlage übernehmen“ zeigte damit gut ein Drittel des Plans.

   Warum das eine Prüfung wert ist: eine Vorlage nennt Übungen beim Namen. Ein Tippfehler
   oder eine Übung in der falschen Kategorie fällt nicht beim Schreiben auf, sondern erst
   am Platz, wenn das Übernehmen mit „die Übung gibt es nicht“ abbricht. Und die
   Netto-Zahl aus §2 ist von Hand gerechnet: liegt sie neben der Summe der Spielform-
   Blöcke, meldet die App beim Import einen Hinweis, den niemand mehr liest.

   Fälle:
   a) Zwanzig Einheiten, je Leitfrage so viele wie das Konzept vorsieht, folge_nr
      lückenlos ab 1 – seit v882 über alle Einheiten der Leitfrage in der beschlossenen Folge.
   b) Die sechs Leitfragen stehen wörtlich im Konzept – nicht sinngemäß.
   c) Die echte Datei läuft ohne Fehler durch `_evPruefung`: jede genannte Übung gibt es,
      und ihre Kategorie passt zur Phase (kein Aufwärm-, Torwart- oder Einzeltraining im
      Hauptteil).
   d) Keine der zwanzig löst einen Netto-Hinweis aus.
   e) Jede trägt die Skalierungszeile für 8 / 12 / 16 (§9) und eine Beobachtungsfrage mit
      Rollenbezug (§10).
   f) Der Abgleich legt die dreizehn neuen an und rührt die sieben bestehenden nicht an. */
const SOLL = {
  "Wie behalte ich den Ball, wenn einer kommt?": 4,
  "Wie komme ich an einem vorbei?": 4,
  "Wie mache ich ein Tor?": 3,
  "Wie kriege ich den Ball zu einem, der frei ist?": 4,
  "Wo stehe ich, wenn wir den Ball haben – und wo, wenn nicht?": 3,   // v700: Wortlaut vom 13.09. (Beschluss 30.09.)
  "Wie hole ich mir den Ball zurück?": 2
};
/* Die sieben, die vor v551 schon in der Datenbank standen. Der Abgleich darf sie nicht
   anfassen – er legt nur an, was er dort nicht findet. */
const BESTAND = ["L1-1", "L2-1", "L3-1", "L4-1", "L4-2", "L5-1", "L6-1"];
/* v554: Die Einheit der Lehrgangsabgabe 2.2 (18.09.2026) steht als L4-5 in der Datei.
   Das Konzept plant für Leitfrage 4 vier Einheiten, und die Folgen 1 bis 4 waren schon
   vergeben – das Paket nannte „Folge 2 (von 4)“, die Stelle war aber besetzt. Statt eine
   bestehende Einheit umzunummerieren, hängt sie als Folge 5 an. Die Prüfung der zwanzig
   bleibt, wie sie ist; die Zusatz-Einheit wird hier benannt statt still mitgezählt.
   v568: Dazu die acht Einheiten für 3+1, FUNiño und die Kombination (L4-6, L5-4, L6-3,
   L4-7, L5-5, L6-4, L5-6, L6-5). Die Prüfung der zwanzig bleibt; die Fälle c) und e) gelten
   auch für die Zusatz-Einheiten. */
/* v667: Saisonformat (Entwurf abgenommen 29.09.): je eine Einheit 3+1 und FUNiño für L1 bis L3. */
const ZUSATZ = ["L4-5", "L4-6", "L5-4", "L6-3", "L4-7", "L5-5", "L6-4", "L5-6", "L6-5", "L4-8", "L1-5", "L1-6", "L2-5", "L2-6", "L3-4", "L3-5", "L5-7", "L5-8", "L5-9", "L6-6", "L5-10"];   // v1041: L5-10 ganze Einheit 4+1 gegen 4+1, ohne Folgenummer · v1002: L6-6 Zurückholen, drei Stationen (Auftrag 04.12.)   // v902: L5-9 Anbieten und Verlagern (Auftrag 20.11.) · v700: L5-7 Endzone und Fähnchen · v790: L5-8 Anbieten (Käfig, zwei Stationen)
/* v569: Der Kader hat höchstens 14 Kinder. Die neun Einheiten für 3+1 und FUNiño skalieren
   deshalb über 8/10/12/14; die zwanzig des Konzepts und L4-5 bleiben bei 8/12/16 (§9). */
/* v882: die beschlossene Folge je Leitfrage (Charles 19.11.) – Ein-Feld-Formen nach Gegnerdruck, Stationen
   (1 gegen 1 → FUNiño → 3+1), Kombinationen, Übungsform-Einheiten, Lehrgänge. */
const FOLGE_V883 = {
  L1: ["L1-3", "L1-1", "L1-2", "L1-6", "L1-5", "L1-4"],
  L2: ["L2-1", "L2-2", "L2-4", "L2-6", "L2-5", "L2-3"],
  L3: ["L3-3", "L3-2", "L3-5", "L3-4", "L3-1"],
  L4: ["L4-1", "L4-3", "L4-7", "L4-6", "L4-8", "L4-4", "L4-2", "L4-5"],
  L5: ["L5-3", "L5-1", "L5-2", "L5-7", "L5-8", "L5-9", "L5-5", "L5-4", "L5-6"],   // v902: L5-9 hinter L5-8 (Stationen, 1 gegen 1)
  L6: ["L6-1", "L6-2", "L6-6", "L6-4", "L6-3", "L6-5"]   // v1002: L6-6 (Stationen 1 gegen 1/2 gegen 2) vor FUNiño
};
const SKAL_ALT = ["8", "12", "16"], SKAL_NEU = ["8", "10", "12", "14"];
/* v790: L5-8 läuft im Käfig mit zwei Stationen und führt deshalb nur 8/10/12 (kein 14er-Schlüssel: der Kader hat höchstens 14, der Käfig trägt zwei Stationen) */
const SKAL_L58 = ["8", "10", "12"];
/* v902: L5-9 führt 6/8/10/12/14/16 (Auftrag 20.11.). */
const SKAL_L59 = ["6", "8", "10", "12", "14", "16"];
const skalSoll = v => String(v.name).startsWith("L5-9 ") ? SKAL_L59 : String(v.name).startsWith("L5-8 ") ? SKAL_L58 : String(v.name).startsWith("L4-5 ") || !ZUSATZ.some(p => String(v.name).startsWith(p + " ")) ? SKAL_ALT : SKAL_NEU;

module.exports = async function (h) {
  const probleme = [], zeilen = [];
  const fs = require("fs"), path = require("path");

  const vor = JSON.parse(fs.readFileSync(path.join(h.REPO, "uebungen/vorlagen.json"), "utf8"));
  /* v833: Sondereinheiten ohne Leitfragen-Folge (folge_nr fehlt oder null, z. B. „Sonder – Technik-Parcours“) gehören nicht zum Konzept. */
  const alle = (vor.vorlagen || []).filter(v => !ZUSATZ.some(p => String(v.name).startsWith(p)) && Number(v.folge_nr) > 0);
  const zusatz = (vor.vorlagen || []).filter(v => ZUSATZ.some(p => String(v.name).startsWith(p)));
  if (zusatz.length !== ZUSATZ.length) probleme.push("Zusatz-Einheit fehlt oder ist mehrfach da: " + ZUSATZ.join(", "));

  // a) Verteilung und Reihenfolge
  const je = {};
  alle.forEach(v => (je[v.leitfrage] = je[v.leitfrage] || []).push(v));
  const summe = Object.values(SOLL).reduce((a, b) => a + b, 0);
  if (alle.length !== summe) probleme.push(`${alle.length} Einheiten in der Datei, das Konzept plant ${summe}`);
  Object.keys(SOLL).forEach(f => {
    const g = je[f] || [];
    if (g.length !== SOLL[f]) { probleme.push(`„${f}“: ${g.length} Einheiten statt ${SOLL[f]}`); return; }
    /* v882 (Charles 19.11.): folge_nr ist die Progression ALLER Einheiten der Leitfrage – erst Ein-Feld-Formen,
       dann Stationen, dann Kombinationen, Übungsform-Einheiten und Lehrgänge am Ende (Regel in v882 c). Die
       zwanzig stehen seitdem zwischen den Zusatz-Einheiten; erwartet wird die beschlossene Folge, lückenlos ab 1. */
    const ganz = (vor.vorlagen || []).filter(v => v.leitfrage === f && Number(v.folge_nr) > 0).sort((a, b) => a.folge_nr - b.folge_nr);
    const nrn = ganz.map(v => Number(v.folge_nr));
    const soll = ganz.map((_, i) => i + 1);
    if (String(nrn) !== String(soll)) probleme.push(`„${f}“: folge_nr ${nrn.join(",")} statt ${soll.join(",")}`);
    const ist = ganz.map(v => String(v.name).split(" ")[0]), sollFolge = FOLGE_V883[String(g[0].name).slice(0, 2)] || [];
    if (String(ist) !== String(sollFolge)) probleme.push(`„${f}“: Folge ${ist.join(" → ")} statt ${sollFolge.join(" → ")} (Beschluss 19.11.)`);
  });
  const fremd = Object.keys(je).filter(f => !SOLL[f]);
  if (fremd.length) probleme.push("Leitfrage, die das Konzept nicht kennt: " + fremd.join(" · "));

  // b) Wortlaut gegen das Konzept
  const konz = fs.readFileSync(path.join(h.REPO, "doku/ausbildungskonzept-u9-v3.md"), "utf8");
  /* v700: Leitfrage 5 gilt im Wortlaut vom 13.09.2026 (Beschluss 30.09., entscheidungen.md) –
     jünger als Fassung 3 (10.09.). Das Konzept bleibt, wie es ist (Fassung 4); geprüft wird
     dort der alte Wortlaut, in den Vorlagen der neue. */
  const NEU_SEIT_1309 = { "Wo stehe ich, wenn wir den Ball haben – und wo, wenn nicht?": "Wo stelle ich mich hin, damit ich den Ball kriege?" };
  const nichtImKonzept = Object.keys(SOLL).filter(f => !konz.includes(NEU_SEIT_1309[f] || f));
  if (nichtImKonzept.length) probleme.push("Nicht wörtlich im Konzept: " + nichtImKonzept.join(" · "));

  // e) Skalierung und Beobachtung – aus der Datei, ohne Browser; seit v568 auch für die Zusatz-Einheiten
  const ohneSkal = alle.concat(zusatz).filter(v => !skalSoll(v).every(k => String((v.skalierung || {})[k] || "").trim())).map(v => v.name);
  if (ohneSkal.length) probleme.push("Ohne vollständige Skalierung (8/12/16, 8/10/12/14 bzw. bei L5-8 8/10/12): " + ohneSkal.join(", "));
  const ohneRolle = alle.concat(zusatz).filter(v => !/Aufpasser|Flitzer|Jäger/.test(String(v.beobachtung || ""))).map(v => v.name);
  if (ohneRolle.length) probleme.push("Beobachtungsfrage ohne Rollenbezug: " + ohneRolle.join(", "));

  /* f) Der Abgleich. Die Attrappe kennt die sieben aus dem Bestand; alles, was danach
     per POST hereinkommt, ist neu angelegt. */
  /* Der Abgleich erkennt eine Vorlage am NAMEN. Die Attrappe muss die sieben deshalb mit
     genau dem Namen führen, den die Datei nennt – sonst hält er alle zwanzig für neu. */
  const bestandNamen = BESTAND.map(pfx => (alle.find(v => String(v.name).startsWith(pfx)) || {}).name).filter(Boolean);
  if (bestandNamen.length !== BESTAND.length) probleme.push("Eine Vorlage des Bestands steht nicht mehr in der Datei: " + BESTAND.join(", "));
  const angelegt = [], vorhanden = bestandNamen.map((n, i) => ({ id: 900 + i, name: n, leitfrage: "x", bloecke: [] }));
  const custom = [];
  const s = await h.starten({
    bibliothek: true, hoehe: 1400,
    supabase: h.supabaseAttrappe({
      kader: h.kaderZeilen(), termine: [],
      trainingsformen: (u, req) => {
        if (req.method() === "POST") { custom.push(JSON.parse(req.postData() || "{}")); return { status: 201, body: "[]" }; }
        return custom;
      },
      trainingsvorlagen: (u, req) => {
        if (req.method() === "POST") { angelegt.push(JSON.parse(req.postData() || "{}")); return { status: 201, body: "[]" }; }
        return vorhanden.concat(angelegt.map((z, i) => ({ ...z, id: 1000 + i })));
      }
    })
  });

  const r = await s.page.evaluate(async ({ datei }) => {
    const warte = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80; i++) { if (!_bibLaeuft && VORLAGEN.length) break; await warte(100); }
    while (_bibLaeuft) await warte(50);
    // c) + d) Die echte Datei durch Prüfung und Netto-Rechnung
    const pr = _evPruefung(JSON.stringify(datei));
    const hinweise = (datei.vorlagen || []).map(v => ({ name: v.name, text: _evNettoHinweis(v) })).filter(x => x.text);
    return { fehler: pr.fehler, hinweise, geladen: VORLAGEN.length };
  }, { datei: vor });

  if (r.fehler.length) probleme.push("Die Datei kommt nicht durch die Prüfung: " + r.fehler.slice(0, 3).join(" | "));
  else zeilen.push(`Prüfung: alle ${alle.length + zusatz.length} Einheiten sauber – jede Übung existiert, jede Kategorie passt zur Phase`);

  if (r.hinweise.length) probleme.push("Netto-Hinweis: " + r.hinweise.map(x => `${x.name} – ${x.text}`).join(" | "));

  const neueNamen = angelegt.map(z => z.name);
  /* v833: angelegt wird jede Vorlage der Datei, auch eine Sondereinheit ohne Folge – deshalb aus der ganzen Datei. */
  const erwartet = (vor.vorlagen || []).filter(v => !BESTAND.some(p => String(v.name).startsWith(p + " "))).map(v => v.name);
  if (neueNamen.length !== erwartet.length)
    probleme.push(`Der Abgleich hat ${neueNamen.length} Einheiten angelegt, erwartet ${erwartet.length}`);
  else {
    const fehlt = erwartet.filter(n => !neueNamen.includes(n));
    if (fehlt.length) probleme.push("Nicht angelegt: " + fehlt.join(", "));
    const zuviel = neueNamen.filter(n => BESTAND.some(p => n.startsWith(p + " ")));
    if (zuviel.length) probleme.push("Eine bestehende Vorlage wurde noch einmal angelegt: " + zuviel.join(", "));
  }
  /* Was mitgeht, muss auch ankommen: ohne ordnung und skalierung wäre die Einheit in der
     Datenbank ärmer als in der Datei, ohne dass es auffiele. */
  const ohneFeld = angelegt.filter(z => !z.ordnung || !z.leitfrage || !z.beobachtung).map(z => z.name);
  if (ohneFeld.length) probleme.push("Beim Anlegen unvollständig (ordnung/leitfrage/beobachtung): " + ohneFeld.join(", "));

  if (!probleme.length) {
    zeilen.push(`Verteilung: ${Object.keys(SOLL).map(f => je[f].length).join(" · ")} = ${alle.length} Einheiten über sechs Leitfragen, dazu ${zusatz.length} Zusatz (${ZUSATZ.join(", ")})`);
    zeilen.push(`Abgleich: ${neueNamen.length} neu angelegt, die ${BESTAND.length} bestehenden unberührt`);
    const ordn = {}; alle.forEach(v => ordn[v.ordnung] = (ordn[v.ordnung] || 0) + 1);
    zeilen.push("Ordnungen: " + Object.keys(ordn).map(k => `${k} ${ordn[k]}×`).join(" · "));
  }

  const f = s.fehler();
  if (f.length) probleme.push("Konsole: " + f[0]);
  await s.schliessen();

  return h.ergebnis("Trainingsvorlagen: die zwanzig Einheiten des Konzepts vollständig", !probleme.length, zeilen.concat(probleme));
};
