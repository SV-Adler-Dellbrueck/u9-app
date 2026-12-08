/* v1018 · Charles 08.12.2026: Torhüter im Umlauf bei der Turnier-Einteilung. „Wir haben drei Torhüter … die dann aber auch
   nur bei dem einen Turnier mitspielen als Torwart. Wenn wir drei Turniere haben, werden die drei dort erstmal eingeteilt.“

   Ergänzt am selben Tag: „alle Kinder fair verteilen, damit alle gleich viele Einsätze haben“ – Torhüter je 2 Einsätze,
   1× im Tor und 1× im Feld (Kachel „Je 2: 1× Tor, 1× Feld“).

   a) Drei Turniere (8, 8, 9 Plätze), 14 Kinder mit Zusage, davon 3 Torhüter: jedes Turnier hat genau einen Torwart im Tor
      (_tw), jeder Torwart steht genau einmal im Tor; jeder Torwart hat 2 Einsätze (1× Tor, 1× Feld); alle Kinder 1–2.
   e) Die Tabelle zeigt beim Torwart des Turniers 🧤 statt ✓.
   f) Zwei Torhüter, drei Turniere à 6 Plätze, 10 Kinder: kein Kind über 2 Einsätze – ein Torwart, der zweimal im Tor steht,
      bekommt keinen zusätzlichen Feldplatz (Befund des Prüflaufs zu v1007 vor der Zwei-Schritt-Planung).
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
    const zaehl = (tu, v) => { const tws = tu.map(t => tw.filter(id => v[t.id][id])); const f = {}; kinder.forEach(k => f[k.id] = tu.filter(t => v[t.id][k.id]).length);
      return { tws, tor: tu.map(t => v[t.id]._tw ?? null), anz: f, plaetze: tu.map(t => Object.values(v[t.id]).filter(Boolean).length) }; };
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
    // f) zwei Torhüter, drei Turniere
    const k10 = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, tw: i < 2 }));
    const t6 = [1, 2, 3].map(i => ({ id: 300 + i, spielform: "3+1", wechsler: 2 })); const z6 = {}; t6.forEach(t => z6[t.id] = k10.map(k => k.id));
    const v6 = teVorschlag(t6, k10, z6, {}, null); o.f = k10.map(k => t6.filter(t => v6[t.id][k.id]).length);
    // e) Anzeige: ein Kind im Tor zeigt 🧤
    if (typeof turnierEinteilungOpen === "function" && typeof teZeichnen === "function") {
      document.body.insertAdjacentHTML("beforeend", '<div id="te-modal"><div id="te-inhalt"></div></div>');
      const v = teVorschlag(tu3, kinder, alle, {}, null);
      TE = { turniere: tu3.map((t, i) => ({ ...t, datum: "2027-01-0" + (i + 1), titel: "T" + i })), kinder: kinder.map(k => ({ ...k, name: "Kind " + k.id })), zusagen: alle, einsaetze: {}, wahl: v, fest: {}, ungespeichert: new Set() };
      try { teZeichnen(); } catch (e) { o.eFehler = String(e); }
      o.e = [...document.querySelectorAll("#te-inhalt .te-zelle")].filter(b => b.textContent.trim() === "🧤").map(b => b.getAttribute("aria-label"));
      document.getElementById("te-modal").remove();
    }
    return o;
  });
  const f = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["kein teVorschlag (Stand vor v1007)"]);
  const a = r.a, tw = [1, 2, 3];
  if (a.plaetze.join() !== "8,8,9") probleme.push("a) Plätze " + a.plaetze.join());
  if (a.tor.some(x => ![1, 2, 3].includes(x)) || new Set(a.tor).size !== 3) probleme.push("a) je Turnier ein anderer Torwart im Tor: " + JSON.stringify(a.tor));
  if (![1, 2, 3].every(id => a.anz[id] === 2)) probleme.push("a) Torhüter je 2 Einsätze (1× Tor, 1× Feld): " + [1, 2, 3].map(id => a.anz[id]).join());
  const alleZ = Object.values(a.anz); if (Math.min(...alleZ) < 1 || Math.max(...alleZ) > 2) probleme.push("a) Einsätze aller Kinder " + alleZ.join());
  if (new Set(r.b.tor.slice(0, 3)).size !== 3 || !tw.includes(r.b.tor[3])) probleme.push("b) vier Turniere: " + JSON.stringify(r.b.tor));
  if (r.c.plaetze[0] !== 8 || r.c.tws[0].length !== 3 || !tw.includes(r.c.tor[0])) probleme.push("c) Auffüllen mit Torhütern: " + JSON.stringify(r.c));
  if (r.d.tor.slice(1).includes(2) || r.d.tor.slice(1).some(x => !tw.includes(x))) probleme.push("d) gesendetes Turnier: " + JSON.stringify(r.d.tor));
  if (Math.max(...r.f) > 2 || Math.min(...r.f) < 1) probleme.push("f) zwei Torhüter, drei Turniere: Einsätze " + r.f.join());
  if (!r.e || r.e.length !== 3 || !r.e.every(l => /dabei im Tor/.test(l))) probleme.push("e) 🧤 in der Tabelle: " + JSON.stringify(r.e) + (r.eFehler || ""));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  zeilen.push(`a) im Tor ${a.tor.join(" | ")}, Torhüter je 2 Einsätze, alle Kinder ${Math.min(...alleZ)}–${Math.max(...alleZ)} · b) ${r.b.tor.join(" | ")} · c) aufgefüllt · d) gesendetes Turnier zählt · e) 🧤 dreimal · f) zwei Torhüter: alle ${Math.min(...r.f)}–${Math.max(...r.f)}`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
