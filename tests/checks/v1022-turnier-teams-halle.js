/* v1022 · Charles 11.12.2026: „Bei Turnieren brauchen wir noch die Auswahl Halle oder Platz. Und wie viele Teams wir
   nominieren können. Davon hängt dann die Spieltags-Planung ab. Wenn wir nur 1 Team stellen, dann brauche ich nicht
   zwei Teams aufstellen.“ Kacheln: Kader „Je Team gleich“; Halle: „Hinweis Hallenschuhe für Eltern“ + „Wetter ausblenden“.

   a) Termin-Editor: die Felder „Halle oder Platz?“ und „Wie viele Teams melden wir?“ gibt es nur beim Turnier;
      ohne Eintrag ist „Halle“ im Titel vorgewählt und ein Team; Untergrund lässt sich abwählen, Teams nicht.
   b) Kader je Team gleich: kaderGroesse("4+1",3,2) = 16; der Hinweis im Editor rechnet nach dem Klick auf „2 Teams“ mit.
   c) Zwei Teams = zwei Torhüter im Tor (_tws), dazu 16 Plätze; ein Team wie bisher genau einer.
   d) Spieltag: steht am Tag ein Turnier mit teams=1, schlägt die Teamzahl 1 vor – auch bei vielen Zusagen.
   e) Eltern: in der Halle statt Wetter der Hinweis „Hallenschuhe“, die Packliste nennt Hallenschuhe und keine Wetterkleidung;
      auf dem Platz bleibt alles wie bisher. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1022 Turnier: Halle oder Platz und gemeldete Teamzahl (Kader, Torhüter, Spieltag, Eltern)";
  const probleme = [], zeilen = [];
  const s = await h.starten({ warten: 1500 });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && (typeof tmEditTurnierFelder !== "function" || typeof teamAnzahlVorschlag !== "function"); i++) await w(100);
    if (typeof tmEditTurnierFelder !== "function") return { alt: true };
    const o = {};
    // a) Felder
    document.body.insertAdjacentHTML("beforeend", `<div id="v1022"><div id="te-sf"><button class="te-sf-k active" data-val="4+1"></button></div>
      <div id="te-wechsler"><button class="te-we-k active" data-val="3"></button></div><div id="te-kader-hinweis"></div>${tmEditTurnierFelder({ typ: "turnier", titel: "Hallenturnier X" })}</div>`);
    const akt = sel => [...document.querySelectorAll(sel + " .seg-btn.active")].map(b => b.dataset.val);
    o.vorUg = akt("#te-untergrund"); o.vorTz = akt("#te-teams");
    document.querySelector('#te-teams [data-val="2"]').click(); o.hinweis = document.getElementById("te-kader-hinweis").textContent; o.tz2 = akt("#te-teams");
    document.querySelector('#te-teams [data-val="2"]').click(); o.tzNochmal = akt("#te-teams");
    document.querySelector('#te-untergrund [data-val="halle"]').click(); o.ugAb = akt("#te-untergrund");
    document.querySelector('#te-untergrund [data-val="platz"]').click(); o.ugPlatz = akt("#te-untergrund");
    o.platzVor = (() => { const d = document.createElement("div"); d.innerHTML = tmEditTurnierFelder({ typ: "turnier", titel: "Turnier Y", untergrund: "platz", teams: 3 });
      return [[...d.querySelectorAll("#te-untergrund .active")].map(b => b.dataset.val), [...d.querySelectorAll("#te-teams .active")].map(b => b.dataset.val)]; })();
    document.getElementById("v1022").remove();
    // b) Kader
    o.kader = [kaderGroesse("4+1", 3, 2), kaderGroesse("4+1", 3, 1), kaderGroesse("4+1", 3, null), kaderGroesse("5+1", 3, 3)];
    // c) Torhüter je Team
    const kinder = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, tw: i < 3 }));
    const alle = ids => ids.map(k => k.id);
    const t2 = [{ id: 401, spielform: "4+1", wechsler: 3, teams: 2 }], v2 = teVorschlag(t2, kinder, { 401: alle(kinder) }, {}, null);
    o.c2 = { tws: v2[401]._tws || [v2[401]._tw], plaetze: Object.values(v2[401]).filter(Boolean).length };
    const t1 = [{ id: 402, spielform: "4+1", wechsler: 3 }], v1 = teVorschlag(t1, kinder, { 402: alle(kinder) }, {}, null);
    o.c1 = { tws: v1[402]._tws || [v1[402]._tw], plaetze: Object.values(v1[402]).filter(Boolean).length };
    // d) Spieltag
    const d = spieltagRawDate(); const altT = TM_TERMINE;
    TM_TERMINE = [{ id: 1, typ: "turnier", datum: d, teams: 1 }];
    const altZ = window.teamZusagen; window.teamZusagen = () => Array.from({ length: 18 }, (_, i) => i + 1);
    o.d1 = teamAnzahlVorschlag();
    TM_TERMINE = [{ id: 1, typ: "turnier", datum: d, teams: 2 }]; o.d2 = teamAnzahlVorschlag();
    TM_TERMINE = [{ id: 1, typ: "turnier", datum: d }]; o.dOhne = teamAnzahlVorschlag();
    TM_TERMINE = altT; window.teamZusagen = altZ;
    return o;
  });
  const f = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["kein tmEditTurnierFelder (Stand vor v1022)"]);
  if (r.vorUg.join() !== "halle" || r.vorTz.join() !== "1") probleme.push("a) Vorwahl " + JSON.stringify([r.vorUg, r.vorTz]));
  if (r.tz2.join() !== "2" || r.tzNochmal.join() !== "2") probleme.push("a) Teams genau einer: " + JSON.stringify([r.tz2, r.tzNochmal]));
  if (r.ugAb.length || r.ugPlatz.join() !== "platz") probleme.push("a) Untergrund abwählbar/umschaltbar: " + JSON.stringify([r.ugAb, r.ugPlatz]));
  if (JSON.stringify(r.platzVor) !== JSON.stringify([["platz"], ["3"]])) probleme.push("a) gespeicherte Werte vorgewählt: " + JSON.stringify(r.platzVor));
  if (!/= 16 Kinder \(2 Teams/.test(r.hinweis)) probleme.push("b) Hinweis nach „2 Teams“: " + r.hinweis);
  if (r.kader.join() !== "16,8,8,27") probleme.push("b) kaderGroesse " + r.kader.join());
  if (r.c2.tws.length !== 2 || r.c2.plaetze !== 16) probleme.push("c) zwei Teams: " + JSON.stringify(r.c2));
  if (r.c1.tws.length !== 1 || r.c1.plaetze !== 8) probleme.push("c) ein Team: " + JSON.stringify(r.c1));
  if (r.d1 !== 1 || r.d2 !== 2 || !(r.dOhne >= 2)) probleme.push("d) Spieltag-Teamzahl " + JSON.stringify([r.d1, r.d2, r.dOhne]));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));

  // a) nur beim Turnier: Aufrufstelle im Editor
  const g = fs.readFileSync(path.join(h.REPO, "md-gegner.js"), "utf8");
  if (!/\$\{t\.typ==="turnier"\?tmEditTurnierFelder\(t\):''\}/.test(g)) probleme.push("a) Editor ruft die Turnierfelder nicht nur beim Turnier");
  if (!/body\.untergrund=/.test(g) || !/body\.teams=/.test(g)) probleme.push("a) Speichern schreibt untergrund/teams nicht");

  // e) Eltern
  const e = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 360, hoehe: 800 });
  const re = await e.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof elternHalle !== "function"; i++) await w(100);
    if (typeof elternHalle !== "function") return { alt: true };
    const halle = { typ: "turnier", titel: "Turnier", untergrund: "halle", datum: "2026-12-20" };
    const titelHalle = { typ: "turnier", titel: "Hallenturnier", datum: "2026-12-20" };
    const platz = { typ: "turnier", titel: "Hallenturnier", untergrund: "platz", datum: "2026-12-20" };
    const spiel = { typ: "spiel", titel: "Halle", datum: "2026-12-20" };
    document.body.insertAdjacentHTML("beforeend", '<div id="v1022-w"></div>'); elternHalleHinweis("v1022-w");
    const txt = t => { const d = document.createElement("div"); d.innerHTML = tdWasMussMit(t); return d.textContent; };
    return { erk: [elternHalle(halle), elternHalle(titelHalle), elternHalle(platz), elternHalle(spiel)], chip: document.getElementById("v1022-w").textContent,
      packHalle: txt(halle), packPlatz: txt(platz) };
  });
  const fe = e.fehler(); await e.schliessen();
  if (re.alt) probleme.push("e) kein elternHalle");
  else {
    if (re.erk.join() !== "true,true,false,false") probleme.push("e) Halle erkannt: " + re.erk.join());
    if (!/Hallenschuhe/.test(re.chip)) probleme.push("e) Hinweis: " + re.chip);
    if (!/Hallenschuhe/.test(re.packHalle) || /Wetterfeste/.test(re.packHalle)) probleme.push("e) Packliste Halle: " + re.packHalle);
    if (!/Wetterfeste/.test(re.packPlatz) || /Hallenschuhe/.test(re.packPlatz)) probleme.push("e) Packliste Platz: " + re.packPlatz);
  }
  const ep = fs.readFileSync(path.join(h.REPO, "md-eltern-portal.js"), "utf8");
  if ((ep.match(/if\(elternHalle\([a-z]+\)\)elternHalleHinweis\(/g) || []).length !== 2) probleme.push("e) beide Wetter-Stellen der Eltern fragen nicht nach der Halle");
  if (fe.length) probleme.push("e) Konsole: " + fe.slice(0, 2).join(" | "));
  zeilen.push(`a) Felder nur beim Turnier, Vorwahl Halle/1 Team · b) Kader 4+1/3 Wechsler: 1 Team ${r.kader[1]}, 2 Teams ${r.kader[0]} · c) zwei Teams ${r.c2.tws.length} Torhüter · d) Spieltag ${r.d1}/${r.d2} Teams · e) Halle: Hallenschuhe statt Wetter`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
