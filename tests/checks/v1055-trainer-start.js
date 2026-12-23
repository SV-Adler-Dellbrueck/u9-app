/* v1055 · Charles 22.12.2026 (Entwurf „Ja, so bauen“, dritter Schritt; Unterseiten nach Bild): Trainer-App.
   a) Startseite: nächster Termin groß, Trikots nach Stand (Absage/krank = fehlt, unsicher = offen, sonst dabei), Zahlen passen, nur Fehlendes mit Knopf;
      derselbe Termin steht nicht noch einmal in „Danach“.
   b) „Ich bin da“ schreibt trainer_status und die Zeile nennt danach den Namen.
   c) Turnier mit Einteilung: dabei = Einteilung; „n zugesagt, noch nicht eingeteilt“ (v796) bleibt sichtbar. Ausfall: Grund steht da, kein Feld.
   d) Leiste: fünf Plätze, „Mehr“ öffnet Taktik, Eltern, Orga (≥ 44 px), Escape schließt; am Desktop stehen alle sieben offen.
   e) Jede Unterseite hat Kopf mit Motiv in der Bereichsfarbe, weiße Schrift ≥ 4,5:1 hell und dunkel, 320 px ohne Querscrollen; die Startseite nicht. */
"use strict";
module.exports = async function (h) {
  const titel = "v1055 Trainer-Startseite und Bereichsköpfe", probleme = [], zeilen = [], pruef = (b, ok, nein) => b ? zeilen.push(ok) : probleme.push(nein);
  const T = (id, tp, typ, t, x) => Object.assign({ id, datum: h.tagePlus(tp), typ, titel: t, gegner: t, uhrzeit: "16:45:00", heim: true, ort: "Testweg 1, 51069 Köln", platz: "vorne links", trainer_status: {} }, x || {});
  const R = (t, l) => l.map(([s, st]) => ({ termin_id: t, spieler_id: s, status: st }));
  const lauf = async (breite, scheme, daten, fn, arg) => {
    const s = await h.starten({ breite, hoehe: breite > 1000 ? 1000 : 844, scheme, warten: 800, supabase: h.supabaseAttrappe(Object.assign({ kader: h.kaderZeilen(), nominierungen: [], rueckmeldungen: [], trainingsplan: [], anwesenheit: [], periodisierung: [], trainingsbloecke: [] }, daten)) });
    await h.sichtbarMachen(s.page, "#main-app"); await s.page.evaluate(h.kontrastHelfer);
    const r = await s.page.evaluate(async ([fn, arg]) => { const w = m => new Promise(x => setTimeout(x, m)); window.trainerMe = async () => "Trainer 1";
      for (let i = 0; i < 80 && typeof modulWache !== "function" && typeof trainerStartModulDa !== "function"; i++) await w(100);
      if (typeof thHeldHtml !== "function") return { alt: true };
      await loadKader(); go("home"); for (let i = 0; i < 60 && !document.getElementById("home-held"); i++) await w(100); await w(300);
      return await (0, eval)("(" + fn + ")")(w, arg); }, [String(fn), arg]).catch(x => ({ fehler: String(x) }));
    const g = s.gesendet.slice(), f = s.fehler(); await s.schliessen(); return { r, f, g };
  };
  const lies = () => { const q = x => document.querySelector(x), k = q("#home-held"); return { gross: q(".th-gross").innerText.replace(/\s+/g, " "), zahlen: [...document.querySelectorAll(".th-zahlen b")].map(x => +x.textContent), feld: k.querySelectorAll('.th-feld path[fill="#1a56db"]').length,
    zeilen: [...k.querySelectorAll("[data-zeile]")].map(z => z.dataset.zeile + ":" + z.querySelector("span").textContent.trim()), text: k.innerText.replace(/\s+/g, " ") }; };
  const L = String(lies), tr = T(1, 1, "training", ""), tur = T(2, 4, "turnier", "Hallenturnier", { heim: false }), sp = T(4, 11, "spiel", "Testgegner");
  const abs = R(1, [[3, "krank"], [9, "abgesagt"], [12, "unsicher"]]);
  const a = await lauf(390, "light", { termine: [tr, tur, sp], rueckmeldungen: abs }, `async (w) => { const lies = ${L}; const q = x => document.querySelector(x), o = { vor: lies() };
    o.danach = q("#home-woche").innerText.replace(/\\s+/g, " "); o.listeErste = [...document.querySelectorAll("#home-woche .woche-zeile")].length; o.reihe = q("#home-held").getBoundingClientRect().top < q("#home-woche").getBoundingClientRect().top;
    o.knopf = Math.min(...[...document.querySelectorAll("#home-held button")].map(b => Math.round(b.getBoundingClientRect().height)));
    q('[data-zeile="trainer"] button').click(); await w(900); o.nach = lies();
    const nb = () => [...document.querySelectorAll("#main-nav .nb")].filter(b => b.offsetHeight > 0); o.leiste = nb().map(b => b.innerText.trim());
    q("#nb-mehr").click(); await w(100); o.mehr = nb().map(b => b.innerText.trim()).slice(5); o.mehrH = Math.min(...[...document.querySelectorAll("#nav-mehr .nb")].map(b => Math.round(b.getBoundingClientRect().height)));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); o.zu = q("#nav-mehr").hidden; return o; }`);
  if (a.r.alt) return h.ergebnis(titel, false, ["alte Startseite (Stand vor v1055)"]);
  const NAMEN = h.kaderZeilen().map(k => k.name), nom = { datum: tur.datum + "__nom", data: Object.fromEntries(NAMEN.slice(0, 9).map(n => [n, "dabei"])) };
  const [b, c, d] = await Promise.all([
    lauf(390, "light", { termine: [tur, sp], nominierungen: [nom], rueckmeldungen: R(2, Array.from({ length: 12 }, (_, i) => [i + 1, "zugesagt"])) }, L.replace("()", "(w)")),
    lauf(390, "light", { termine: [Object.assign({}, tr, { platz_status: "abgesagt", platz_status_note: "Platz gesperrt" }), sp] }, `async () => { const k = document.getElementById("home-held"); return { text: k.innerText.replace(/\\s+/g, " "), feld: !!k.querySelector(".th-feld") }; }`),
    lauf(1600, "light", { termine: [tr, tur, sp] }, `async () => ({ leiste: [...document.querySelectorAll("#main-nav .nb")].filter(b => b.offsetHeight > 0).map(b => b.innerText.trim()), feldB: Math.round(document.querySelector(".th-feld").getBoundingClientRect().width) })`)]);
  const seiten = ["ue-training", "planung", "formen", "ue-spieltag", "ue-team", "kader", "ue-elki", "ue-orga", "termine", "taktik"];
  const kopf = `async (w, seiten) => { const o = []; for (const k of seiten) { go(k); await w(450); const b = [...document.querySelectorAll(".th-band")].filter(x => x.offsetHeight > 0), t = b[0] && b[0].querySelector(".seiten-titel,.bereich-titel"), z = b[0] && b[0].querySelector(".zurueck-kopf");
      o.push({ k, n: b.length, motiv: !!(b[0] && b[0].querySelector(".th-motiv")), kontrast: t ? window.__kontrastVon(t) : 0, zurueck: z ? window.__kontrastVon(z) : 99, quer: document.documentElement.scrollWidth - innerWidth }); }
    go("home"); await w(400); return { o, start: document.getElementById("main-app").hasAttribute("data-th-seite") }; }`;
  const [e1, e2] = await Promise.all([lauf(320, "light", { termine: [tr, tur, sp] }, kopf, seiten), lauf(390, "dark", { termine: [tr, tur, sp] }, kopf, seiten)]);
  for (const x of [a, b, c, d, e1, e2]) { if (x.r.fehler) return h.ergebnis(titel, false, [x.r.fehler]); if (x.f.length) probleme.push("Konsole: " + x.f.slice(0, 2).join(" | ")); }
  const v = a.r.vor;
  pruef(/^Morgen, 16:45 Training$/.test(v.gross) && v.zahlen.join() === "12,1,2" && v.feld === 12 && v.zeilen.join("|") === "trainer:Noch kein Trainer|plan:Noch kein Plan" && a.r.reihe && a.r.knopf >= 44 && /Danach/.test(a.r.danach) && a.r.listeErste === 1,
    `a) „${v.gross}“, ${v.zahlen.join("/")}, 12 Trikots, ${v.zeilen.join(" · ")}`, "a) " + JSON.stringify(a.r));
  const patch = a.g.find(x => x.methode === "PATCH" && /termine/.test(x.pfad) && x.body && x.body.trainer_status);
  pruef(patch && patch.body.trainer_status["Trainer 1"] === "ja", "b) „Ich bin da“ schreibt trainer_status", "b) " + JSON.stringify(patch || a.g.map(x => x.methode + x.pfad)));
  pruef(b.r.zahlen[0] === 9 && b.r.feld === 9 && b.r.zeilen.some(z => /^spaet:3 zugesagt, noch nicht eingeteilt$/.test(z)) && !b.r.zeilen.some(z => /^teams/.test(z)) && /Platz gesperrt/.test(c.r.text) && !c.r.feld,
    "c) Einteilung 9, 3 Zusagen ohne Platz genannt · Ausfall mit Grund, ohne Feld", "c) " + JSON.stringify([b.r, c.r]));
  pruef(a.r.leiste.join() === "Heute,Training,Spieltag,Team,Mehr" && a.r.mehr.join() === "Taktik,Eltern,Orga" && a.r.mehrH >= 44 && a.r.zu && d.r.leiste.join() === "Heute,Training,Spieltag,Team,Taktik,Eltern,Orga" && d.r.feldB <= 620,
    "d) fünf Plätze, drei unter „Mehr“, Desktop alle sieben", "d) " + JSON.stringify([a.r.leiste, a.r.mehr, a.r.mehrH, a.r.zu, d.r]));
  const schlecht = e1.r.o.concat(e2.r.o).filter(x => x.n !== 1 || !x.motiv || x.kontrast < 4.5 || x.zurueck < 4.5 || x.quer > 0);
  pruef(!schlecht.length && !e1.r.start && !e2.r.start, `e) ${seiten.length} Unterseiten mit Kopf und Motiv, Kontrast ab ${Math.min(...e1.r.o.concat(e2.r.o).map(x => x.kontrast)).toFixed(1)}:1`, "e) " + JSON.stringify([schlecht, e1.r.start, e2.r.start]));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme.concat(zeilen) : zeilen);
};
