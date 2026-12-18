/* v1041 · Charles 18.12.2026: „Baue mir daraus einen komplett fertigen Trainingsplan … 1. Ankommen und Straßenfußballfenster,
   2. Aufwärmen 15 Minuten in zwei Slots, vorbelegt, aber änderbar, 3. der Rest 4+1 gegen 4+1, 4. bei mehr als 10 Kindern
   automatisch Individualtrainingsblöcke daneben, 5. rollierend je 1 oder 2 Kinder raus und wieder tauschen.“
   a) Vorlage in uebungen/vorlagen.json: _evPruefung ohne Befund; Blöcke Straßenfußball → Aufwärmen 1 (Adler 1) + Aufwärmen 2 (Adler 2),
      zusammen 15 Min. → vier Spielform-Blöcke mit der Spielform-Übung → Abschluss; Individual-Block ab 11 Kindern, rollierend 10 Min.
   b) vuPlanAusVorlage mit 10 Kindern: kein Individual-Block; mit 12 Kindern: Individual-Block parallel zu Block 1, rolliert {n:2, takt:10};
      mit 11 Kindern n:1; ohne bekannte Zahl bleibt er (n:2)
   c) Prüfung meldet falsche ab_anzahl/rolliert; ein_feld verhindert „Training füllen“ und das Abspalten von Gruppen (Quelltext) */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1041 Vorlage „L5-10 Ein Spiel, viele Regeln“: Aufwärm-Slots, Spielform, Individual ab 11 Kindern rollierend";
  const NAME = "L5-10 Ein Spiel, viele Regeln – 4+1 gegen 4+1 als ganze Einheit";
  const probleme = [], zeilen = [];
  const roh = fs.readFileSync(path.join(h.REPO, "uebungen/vorlagen.json"), "utf8");
  const v = (JSON.parse(roh).vorlagen || []).find(x => x.name === NAME);
  if (!v) return h.ergebnis(titel, false, ["Vorlage fehlt (Stand vor v1041)"]);
  const bibRoh = fs.readFileSync(path.join(h.REPO, "uebungen/bibliothek.json"), "utf8");
  const s = await h.starten({ warten: 1500, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async ([text, name, bib]) => {
    for (let i = 0; i < 80 && (typeof _evPruefung !== "function" || typeof vuPlanAusVorlage !== "function" || typeof tpAllForms !== "function"); i++) await new Promise(x => setTimeout(x, 100));
    // Bibliotheks-Übungen, die die Vorlage nennt, in die Formenliste (wie nach dem Abgleich)
    const B = JSON.parse(bib).uebungen; const alle = tpAllForms();
    for (const u of B) if (!alle.some(f => f && f.name === u.name) && typeof CUSTOM_FORMS !== "undefined") CUSTOM_FORMS.push({ ...u, custom: true, id: "t" + CUSTOM_FORMS.length });
    const d = JSON.parse(text); d.vorlagen = d.vorlagen.filter(x => x.name === name);
    const p = _evPruefung(JSON.stringify(d)), v = d.vorlagen[0];
    const plan = k => { const e = vuPlanAusVorlage(v, k == null ? undefined : { kinder: k }); const ind = e.slots.find(x => x.typ === "individual");
      return { fehlend: e.fehlend, n: e.slots.length, ind: ind ? { rolliert: ind.rolliert, parallel: ind.parallelZu, partner: ind.parallelZu != null ? e.slots[ind.parallelZu].label : null } : null, abschluss: e.slots.filter(x => x.typ === "abschluss").length }; };
    const kaputt = JSON.parse(JSON.stringify(d)); kaputt.vorlagen[0].bloecke.find(b => b.typ === "individual").ab_anzahl = 1; kaputt.vorlagen[0].bloecke.find(b => b.typ === "individual").rolliert = { takt: 9 };
    const k2 = JSON.parse(JSON.stringify(d)); k2.vorlagen[0].bloecke[0].ab_anzahl = 11;
    return { fehler: p.fehler, k10: plan(10), k11: plan(11), k12: plan(12), kNull: plan(null), kaputt: _evPruefung(JSON.stringify(kaputt)).fehler.length, falscherTyp: _evPruefung(JSON.stringify(k2)).fehler.length };
  }, [roh, NAME, bibRoh]);
  const fe = s.fehler(); await s.schliessen();
  /* v1043 (Charles 18.12.: „schlanker“): Straßenfußball, EINE Aufwärm-Kachel mit Adler 1 und 2 (15 Min.), EIN Spielform-Block, kein
     Abschluss, Individual parallel – die Einzelheiten prüft v1043-l5-10-schlank.js. Hier bleibt: Straßenfußball zuerst, 15 Min.
     Aufwärmen mit Adler 1 und 2, die Spielform-Übung, Individual ab 11 Kindern und parallel zur Spielform. */
  const bl = v.bloecke, warm = bl.filter(b => b.typ === "warmup");
  const aufw = warm.find(b => Array.isArray(b.stationen));
  if (!/Straßenfußball/.test(warm[0].label) || warm[0].uebung_name || !aufw || aufw.dauer !== 15 || aufw.stationen.map(x => x.uebung_name).join(" | ") !== "Adler 1 – Aktivierung | Adler 2 – Dribbelstaffel"
      || !bl.some(b => b.typ === "spielform" && b.uebung_name === "Spielform-Training 4+1 gegen 4+1 – ein Spiel, viele Regeln") || r.fehler.length)
    probleme.push("a) " + JSON.stringify({ fehler: r.fehler, warm }));
  else zeilen.push("a) Straßenfußball, Aufwärmen 15 Min. (Adler 1 und 2), Spielform 4+1 gegen 4+1; Prüfung ohne Befund");
  if (r.k10.ind || !r.k12.ind || !r.k11.ind || r.k12.ind.rolliert.n !== 2 || r.k11.ind.rolliert.n !== 1 || !/4\+1 gegen 4\+1/.test(r.k12.ind.partner || "")
      || !r.kNull.ind || r.k12.fehlend)
    probleme.push("b) " + JSON.stringify(r));
  else zeilen.push("b) 10 Kinder: kein Individual-Block · 11: einer · 12: zwei, parallel zur Spielform");
  const src = fs.readFileSync(path.join(h.REPO, "md-einheit-import.js"), "utf8");
  if (r.kaputt < 2 || r.falscherTyp < 1 || !/if\(!einFeld&&typeof tpGenerate/.test(src) || !/bedarf>jetzt&&!\(Array\.isArray\(v\.bloecke\)&&v\.bloecke\.some\(b=>b&&b\.ein_feld===true\)\)/.test(src))
    probleme.push("c) " + JSON.stringify({ kaputt: r.kaputt, falscherTyp: r.falscherTyp }));
  else zeilen.push("c) falsche ab_anzahl/rolliert gemeldet; ein_feld: kein zweites Feld, keine abgespaltene Gruppe");
  /* d) ganze Einheit (80 Min.) ohne Folgenummer: nicht im Stufenraster der Leitfrage 5, nicht in der Blockplanung */
  const blk = fs.readFileSync(path.join(h.REPO, "md-block.js"), "utf8");
  if (v.folge_nr !== null || !/===leitfrage&&Number\(v\.folge_nr\)>0\)/.test(blk)) probleme.push(`d) folge_nr ${v.folge_nr}, Blockfolge ohne Filter`);
  else zeilen.push("d) ohne Folgenummer: nicht in der Blockplanung, im Vorlagen-Fenster am Ende der Leitfrage 5");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
