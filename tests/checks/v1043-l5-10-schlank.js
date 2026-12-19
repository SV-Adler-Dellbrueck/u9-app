/* v1043 · Charles 18.12.2026: „Es muss schlanker werden. Das Straßenfenster passt. Die beiden Aufwärmübungen können in eine
   Aufwärmkachel … Und dann gibt es nur noch einen Block, auch kein Abschlussspiel mehr, in dem 4+1 gegen 4+1 gespielt wird. Und dazu
   gibt es parallel ein Feld für Individualtraining … dass alle Kinder auch gleich lange das Individualtraining bekommen.“
   Dazu der Fehler aus seinem Bild: Die Übernahme verteilte den 4+1-Block bei zwei Trainern auf zwei Felder (zweites Feld mit einer
   anderen Übung).
   a) Vorlage: Straßenfußball 10 · Aufwärmen 15 (Stationen Adler 1, Adler 2) · Spielform 55 (ein_feld) · Individual 55 (ab 11, versetzt,
      im_spiel 10) – nichts weiter, kein Abschluss; dauer_min 80; _evPruefung ohne Befund.
   b) vuVersetztTakt: 11 Kinder → 5 Min. (je 5), 12 → 4 (je 8), 13 → 3 (je 9), 14 → 3 (je 12); (Kinder+n−1)×T ≤ 55.
   c) Übernahme im Trainingsplan (zwei Trainer, 15 Kinder): Blöcke 10/15/55 und Individual 55 parallel zur Spielform; Aufwärm-Kachel mit
      zwei Feldern (Adler 1, Adler 2); Spielform genau ein Feld mit der 4+1-Übung; Individual „versetzt“, n 4, Takt 3; Hinweis
      „Versetzt wechseln … jedes Kind 12 Min.“; gespeichert mit versetzt.
   d) Übungsbeschreibung: Phasen mit den Zusatzregeln, Feldveränderungen, Individualfeld. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1043 L5-10 schlank: Straßenfußball, eine Aufwärm-Kachel, ein Feld 4+1 gegen 4+1, Individual versetzt";
  const NAME = "L5-10 Ein Spiel, viele Regeln – 4+1 gegen 4+1 als ganze Einheit", UE = "Spielform-Training 4+1 gegen 4+1 – ein Spiel, viele Regeln";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const vorRoh = fs.readFileSync(path.join(h.REPO, "uebungen/vorlagen.json"), "utf8"), bibRoh = fs.readFileSync(path.join(h.REPO, "uebungen/bibliothek.json"), "utf8");
  const v = (JSON.parse(vorRoh).vorlagen || []).find(x => x.name === NAME);
  const u = (JSON.parse(bibRoh).uebungen || []).find(x => x.name === UE);
  if (!v || !u) return h.ergebnis(titel, false, ["Vorlage oder Übung fehlt"]);

  // a)
  const sig = v.bloecke.map(b => `${b.typ}:${b.dauer}`).join(" ");
  const aufw = v.bloecke[1] || {}, ind = v.bloecke[3] || {};
  pruef(sig === "warmup:10 warmup:15 spielform:55 individual:55" && v.dauer_min === 80 && !v.bloecke[0].uebung_name
      && (aufw.stationen || []).map(x => x.uebung_name).join(" | ") === "Adler 1 – Aktivierung | Adler 2 – Dribbelstaffel"
      && v.bloecke[2].uebung_name === UE && v.bloecke[2].ein_feld === true
      && ind.ab_anzahl === 11 && ind.rolliert && ind.rolliert.versetzt === true && ind.rolliert.im_spiel === 10 && ind.rolliert.takt == null,
    `a) Vorlage: ${sig} (80 Min.), Aufwärmen mit Adler 1 und 2, Spielform ein Feld, Individual ab 11 versetzt`, "a) " + JSON.stringify(v.bloecke));

  // c) Übernahme im echten Trainingsplan
  const lokal = x => { const z = new Date(x.getTime() - x.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
  const d0 = new Date(); d0.setDate(d0.getDate() + 2); const datum = lokal(d0);
  const zeileV = { ...v, id: 901, bloecke: v.bloecke };
  let gespeichert = null;
  const s = await h.starten({ hoehe: 2400, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(),
    termine: [{ id: 88, datum, typ: "training", uhrzeit: "17:00:00", trainer_status: { Charles: "ja", Peter: "ja" } }],
    trainingsvorlagen: [zeileV],
    trainingsplan: (url, req) => {
      if (req.method() === "POST") { try { gespeichert = JSON.parse(req.postData() || "null"); } catch (e) {} return { status: 201, body: "[]" }; }
      if (!gespeichert) return [];
      if (/select=slots/.test(url.search)) return [{ slots: gespeichert.slots || [] }];
      if (/select=plan/.test(url.search)) return [{ plan: gespeichert.plan || [] }];
      return [gespeichert];
    }
  }) });
  await h.sichtbarMachen(s.page, "#tp-timeline");
  const r = await s.page.evaluate(async ({ datum, NAME, bib, vorRoh }) => {
    const warte = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && (typeof vuPlanAusVorlage !== "function" || typeof vuVersetztTakt !== "function"); i++) await warte(100);
    if (typeof vuVersetztTakt !== "function") return { fehlt: "vuVersetztTakt fehlt (Stand vor v1043)" };
    await loadKader();
    if (typeof loadCustomForms === "function") await loadCustomForms();
    const B = JSON.parse(bib).uebungen; const alle = tpAllForms();
    for (const x of B) if (!alle.some(f => f && f.name === x.name) && typeof CUSTOM_FORMS !== "undefined") CUSTOM_FORMS.push({ ...x, custom: true, id: "t" + CUSTOM_FORMS.length });
    const d = JSON.parse(vorRoh); d.vorlagen = d.vorlagen.filter(x => x.name === NAME);
    const pr = _evPruefung(JSON.stringify(d)).fehler;
    const takt = [11, 12, 13, 14].map(k => [k, vuVersetztTakt(k, k - 10, 55)]);
    if (typeof vorlagenLaden === "function") await vorlagenLaden();
    for (let i = 0; i < 40 && !(typeof VORLAGEN !== "undefined" && VORLAGEN.some(x => x.name === NAME)); i++) await warte(100);
    const vz = (typeof VORLAGEN !== "undefined" ? VORLAGEN : []).find(x => x.name === NAME);
    if (!vz) return { fehlt: "Vorlage nicht geladen", pr, takt };
    _vuAuswahl = vz.id;
    const feld = document.getElementById("tp-date");
    if (feld && ![...feld.options].some(o => o.value === datum)) feld.add(new Option(datum, datum));
    if (feld) feld.value = datum;
    await tpTrainerRsvpLaden(datum);
    await vorlageUebernehmenSetzen(); await warte(700);
    const werte = si => [...document.querySelectorAll(`.tp-form-sel[id^="tp-form-${si}-"]`)].map(x => x.options[x.selectedIndex] ? x.options[x.selectedIndex].text : x.value);
    const iSp = tpSlots.findIndex(x => x.typ === "spielform"), iInd = tpSlots.findIndex(x => x.typ === "individual"), iAw = tpSlots.findIndex(x => x.typ === "warmup" && Number(x.folge) === 2);
    const hin = document.querySelector(`.tp-ind-wer[data-slot="${iInd}"] .tp-ind-roll-hinweis`);
    return { pr, takt, slots: tpSlots.map(x => ({ typ: x.typ, dauer: x.dauer, folge: x.folge, einFeld: x.einFeld, parallelZu: x.parallelZu })),
      iSp, iInd, aufw: iAw >= 0 ? werte(iAw) : [], spiel: iSp >= 0 ? werte(iSp) : [], roll: iInd >= 0 ? tpRollVon(iInd) : null,
      hinweis: hin ? hin.textContent : "", kinder: (typeof _tgPool === "function") ? _tgPool().namen.length : null };
  }, { datum, NAME, bib: bibRoh, vorRoh });
  // Speichern auslösen und gespeicherte Slots lesen
  const gesp = await s.page.evaluate(async () => { try { if (typeof tpSave === "function") await tpSave(); } catch (e) {} await new Promise(x => setTimeout(x, 600)); return true; }).catch(() => false);
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt) probleme.push("c) " + r.fehlt);
  else {
    pruef(!r.pr.length, "a) _evPruefung ohne Befund", "a) Prüfung: " + r.pr.slice(0, 3).join(" | "));
    pruef(JSON.stringify(r.takt) === "[[11,5],[12,4],[13,3],[14,3]]", "b) Takt versetzt: 11 → 5 Min., 12 → 4, 13 → 3, 14 → 3", "b) " + JSON.stringify(r.takt));
    const sl = r.slots.filter(x => x.typ !== "tw").map(x => `${x.typ}:${x.dauer}`).join(" ");   // v1045: montags kommt der Torwart-Block dazu (v959) – das Datum liegt zwei Tage voraus
    const ok = sl === "warmup:10 warmup:15 spielform:55 individual:55" && r.slots[3].parallelZu === 2 && r.slots[2].einFeld === true
      && r.aufw.length === 2 && /Adler 1/.test(r.aufw[0]) && /Adler 2/.test(r.aufw[1])
      && r.spiel.length === 1 && r.spiel[0].includes("Spielform-Training 4+1")
      && r.roll && r.roll.versetzt === true && r.roll.n === Math.min(4, r.kinder - 10) && r.roll.takt === 3
      && /Versetzt wechseln/.test(r.hinweis) && new RegExp("jedes Kind " + (r.roll.n * 3) + " Min\\.").test(r.hinweis);
    pruef(ok, `c) Übernahme (zwei Trainer, ${r.kinder} Kinder): ${sl}, Aufwärmen ${r.aufw.length} Felder, Spielform ${r.spiel.length} Feld, Individual parallel versetzt n ${r.roll && r.roll.n} · Takt ${r.roll && r.roll.takt}`,
      "c) " + JSON.stringify(r));
    const gs = gespeichert && Array.isArray(gespeichert.slots) ? gespeichert.slots.find(x => x.typ === "individual") : null;
    pruef(!gesp || (gs && gs.rolliert && gs.rolliert.versetzt === true && gespeichert.slots.find(x => x.typ === "spielform").einFeld === true),
      "c) gespeichert: rolliert mit versetzt, Spielform mit einFeld", "c) gespeichert: " + JSON.stringify(gespeichert && gespeichert.slots));
  }
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));

  // d)
  const t = [u.ablauf, u.ablauf_lang].join("\n");
  const muss = [/Phase 1/, /Phase 5/, /Flitzer-Bahn/, /Seitenwechsel zählt doppelt/, /Shot Clock/, /Feldveränderungen/, /30 × 20 m/, /Minitore/, /Individualfeld/, /versetzt/];
  const fehlt = muss.filter(re => !re.test(t)).map(String);
  pruef(!fehlt.length && u.dauer === 55 && u.ablauf.length <= 1000 && u.kurz.length <= 80 && !/Provokationsregel/.test(t),
    "d) Beschreibung: fünf Phasen mit Zusatzregeln, Feldveränderungen, Individualfeld versetzt; 55 Min.", "d) fehlt " + fehlt.join(", ") + ` · dauer ${u.dauer} · ablauf ${u.ablauf.length}`);
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme.concat(zeilen) : zeilen);
};
