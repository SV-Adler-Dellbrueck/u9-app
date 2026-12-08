/* v1018 · Charles 08.12.2026: Torhüter im Umlauf bei der Turnier-Einteilung. „Wir haben drei Torhüter … die dann aber auch
   nur bei dem einen Turnier mitspielen als Torwart. Wenn wir drei Turniere haben, werden die drei dort erstmal eingeteilt.“

   a) Drei Turniere (8, 8, 9 Plätze), 14 Kinder mit Zusage, davon 3 Torhüter: jedes Turnier genau ein Torwart, jeder Torwart
      genau einmal; die 11 Feldspieler je 2 Einsätze (22 Feldplätze).
   b) Vier Turniere, drei Torhüter: nach einer vollen Runde beginnt die nächste – der vierte Torwart ist einer der drei.
   c) Zu wenige Feldspieler (nur 5 Feldspieler sagen zu, 8 Plätze): die übrigen Torhüter füllen auf, statt Plätze leer zu lassen.
   d) Ein gesendetes Turnier mit Torwart X zählt: X ist in den übrigen Turnieren nicht noch einmal Torwart. */
"use strict";
module.exports = async function (h) {
  const titel = "v1018 Turnier-Einteilung: Torhüter reihum – je Turnier einer, jeder zuerst genau einmal";
  const probleme = [], zeilen = [];
  const s = await h.starten({ warten: 1500 });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && (typeof teVorschlag !== "function" || typeof kaderGroesse !== "function"); i++) await w(100);
    if (typeof teVorschlag !== "function") return { alt: true };
    const kinder = Array.from({ length: 14 }, (_, i) => ({ id: i + 1, tw: i < 3 }));
    const tw = kinder.filter(k => k.tw).map(k => k.id), feld = kinder.filter(k => !k.tw).map(k => k.id);
    const zaehl = (tu, v) => { const tws = tu.map(t => tw.filter(id => v[t.id][id])); const f = {}; feld.forEach(id => f[id] = tu.filter(t => v[t.id][id]).length); return { tws, feld: f, plaetze: tu.map(t => Object.values(v[t.id]).filter(Boolean).length) }; };
    const o = {};
    const tu3 = [{ id: 201, spielform: "4+1", wechsler: 3 }, { id: 202, spielform: "4+1", wechsler: 3 }, { id: 203, spielform: "5+1", wechsler: 3 }];
    const alle = {}; tu3.forEach(t => alle[t.id] = kinder.map(k => k.id));
    o.a = zaehl(tu3, teVorschlag(tu3, kinder, alle, {}, null));
    const tu4 = tu3.concat([{ id: 204, spielform: "4+1", wechsler: 3 }]); const alle4 = { ...alle, 204: kinder.map(k => k.id) };
    o.b = zaehl(tu4, teVorschlag(tu4, kinder, alle4, {}, null));
    const wenig = { 201: tw.concat(feld.slice(0, 5)) };
    o.c = zaehl([tu3[0]], teVorschlag([tu3[0]], kinder, wenig, {}, null));
    const fest = { 201: {} }; kinder.forEach(k => fest[201][k.id] = k.id === 2 || (!k.tw && k.id < 11));
    o.d = zaehl(tu3, teVorschlag(tu3, kinder, alle, {}, fest));
    return o;
  });
  const f = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["kein teVorschlag (Stand vor v1007)"]);
  const a = r.a, jeTw = id => a.tws.filter(x => x.includes(id)).length;
  if (a.plaetze.join() !== "8,8,9") probleme.push("a) Plätze " + a.plaetze.join());
  if (!a.tws.every(x => x.length === 1)) probleme.push("a) Torhüter je Turnier: " + JSON.stringify(a.tws));
  if (![1, 2, 3].every(id => jeTw(id) === 1)) probleme.push("a) jeder Torwart genau einmal: " + JSON.stringify(a.tws));
  const fz = Object.values(a.feld); if (Math.min(...fz) !== 2 || Math.max(...fz) !== 2) probleme.push("a) Feldspieler-Einsätze " + fz.join());
  if (!r.b.tws.every(x => x.length === 1) || new Set(r.b.tws.slice(0, 3).map(x => x[0])).size !== 3) probleme.push("b) vier Turniere: " + JSON.stringify(r.b.tws));
  if (r.c.plaetze[0] !== 8 || r.c.tws[0].length !== 3) probleme.push("c) Auffüllen mit Torhütern: " + JSON.stringify(r.c));
  if (r.d.tws[0].join() !== "2" || r.d.tws.slice(1).some(x => x.includes(2)) || !r.d.tws.slice(1).every(x => x.length === 1)) probleme.push("d) gesendetes Turnier: " + JSON.stringify(r.d.tws));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  zeilen.push(`a) Torhüter je Turnier ${a.tws.map(x => x.join("+")).join(" | ")}, Feldspieler je 2 · b) ${r.b.tws.map(x => x.join()).join(" | ")} · c) aufgefüllt · d) gesendetes Turnier zählt`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
