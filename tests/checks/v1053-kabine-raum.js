/* v1053 · Charles 22.12.2026 („Optimiere die komplette Optik“, Entwurf „Ja, so bauen“, Start mit der Kabine): Die Kabine ist ein
   gezeichneter Raum, die Gegenstände sind die Türen.
   a) 390 px: Fenster mit vier Monden und „Noch 4× schlafen“, Level-Flug mit Adler an der Stelle des Fortschritts, Spind mit der
      Rückennummer, Tafel mit beiden Wegen, Wimpel, Bank; alle Knöpfe ≥ 44 px, nichts überlappt oder ragt hinaus.
   b) 320 px und zwei Geschwister: zwei Trikots, kein Querscrollen, keine Beschriftung abgeschnitten.
   c) Regal zeigt die echten Abzeichen (7 von 9 Bronze gefüllt); Silber zählt nach der Liste, nicht fest 10.
   d) Tipp auf den Adler: Sprechblase; der Spruch wechselt. „Bewegung reduzieren“: keine Animation.
   e) Türseiten im selben Raum, Text auf den Kacheln ≥ 4,5:1. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1053 Kabine als gezeichneter Raum: Fenster, Spind, Tafel, Wimpel, Bank";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const lauf = async (breite, kinder) => {
    const s = await h.starten({ start: "/eltern/index.html", angemeldet: false, warten: 500, breite, hoehe: breite < 350 ? 568 : 844, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
      termine: [{ id: 1, datum: h.tagePlus(4), typ: "spiel", titel: "Testgegner", gegner: "Testgegner", uhrzeit: "10:00:00", heim: true, ort: "Platz" }],
      rpc: { xp_award_event: 10, xp_events_for: [], team_federn_total: 1240 } }) });
    await s.page.emulateMedia({ reducedMotion: "reduce" });
    const r = await s.page.evaluate(async kinder => {
      const w = m => new Promise(x => setTimeout(x, m));
      for (let i = 0; i < 80 && (typeof kabineOpen !== "function" || typeof kfBasis !== "function"); i++) await w(100);
      if (typeof krAdlerTipp !== "function") return { alt: true };
      localStorage.setItem(KABINE_HASH_KEY, "attrappe"); window._kabTourGeprueft = true;
      window._elternKids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A", nr: 6 } }, { spieler_id: 2, kader: { id: 2, name: "Kind B", nr: 11 } }].slice(0, kinder);
      window.abzeichenStandLaden = async () => ({ silber: new Set(["a"]) }); window.abzeichenBronzeZahl = () => 7;
      await kabineOpen(); for (let i = 0; i < 40 && !(document.querySelector(".kr-fenster") && document.querySelector(".kr-flug")); i++) await w(100); await w(300);
      const q = x => document.querySelector(x), box = x => { const e = typeof x === "string" ? q(x) : x; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
      const raum = q(".kr-raum"), kn = [...raum.querySelectorAll("button"), ...document.querySelectorAll(".kr-raus button")];
      const schnitt = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
      const T = ["#kab-tuer-ich", "#kab-akademie", "#kab-tuer-team", "#kab-tuer-machen"].map(box), o = {};
      o.monde = document.querySelectorAll(".kr-monde svg").length; o.fenster = q(".kr-fenster").textContent.replace(/\s+/g, " ").trim();
      o.trikots = [...document.querySelectorAll("#kab-tuer-ich text")].map(t => t.textContent);
      o.klein = kn.filter(b => b.getBoundingClientRect().height < 44).map(b => b.textContent.trim());
      o.ueberlappt = T.some((a, i) => T.some((b, j) => i < j && schnitt(a, b)));
      o.quer = raum.scrollWidth - raum.clientWidth; o.scroll = raum.scrollHeight - raum.clientHeight;
      o.ab = [...raum.querySelectorAll(".kr-gross,small,.kr-kreide,#kab-ak-stand")].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(e => e.textContent);
      o.adler = parseFloat((q(".kr-flug img") || { style: {} }).style.left); o.pct = parseFloat(q(".kr-flug i").style.width);
      const voll = [...document.querySelectorAll("#kr-regal svg:first-child circle")].filter(c => c.getAttribute("fill") !== "none").length;
      o.regal = voll; o.stand = q("#kab-ak-stand").textContent; o.schrift = getComputedStyle(q(".kr-gross")).fontFamily;
      o.bewegt = getComputedStyle(q(".kr-flug img")).animationName;
      if (q("#kr-adler")) { q("#kr-adler").click(); const a = q("#kr-sagt").textContent; q("#kr-adler").click(); o.sagt = [a, q("#kr-sagt").textContent]; }
      const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      o.kontrast = {}; for (const t of ["ich", "team", "machen"]) { kabineTuer(t); const k = q(".kr-kachel"), cs = getComputedStyle(k), a = lum(cs.color), b = lum(cs.backgroundColor); o.kontrast[t] = Math.round((Math.max(a, b) + .05) / (Math.min(a, b) + .05) * 10) / 10; }
      return o;
    }, kinder).catch(x => ({ fehler: String(x) }));
    const f = s.fehler(); await s.schliessen(); return { r, f };
  };
  const [n, k] = await Promise.all([lauf(390, 1), lauf(320, 2)]);
  if (n.r.alt) return h.ergebnis(titel, false, ["kein gezeichneter Raum (Stand vor v1053)"]);
  if (n.r.fehler || k.r.fehler) return h.ergebnis(titel, false, [n.r.fehler || k.r.fehler]);
  const a = n.r, b = k.r, sauber = x => !x.klein.length && !x.ueberlappt && x.quer <= 0 && !x.ab.length;
  pruef(a.monde === 4 && /Noch 4× schlafen/.test(a.fenster) && a.trikots.join() === "6" && sauber(a) && Math.abs(a.adler - Math.max(7, a.pct)) < 1 && /Barlow/.test(a.schrift),
    `a) 4 Monde, Nummer 6, Adler bei ${a.pct} %, Raum ${a.scroll > 0 ? a.scroll + " px zu scrollen" : "ohne Scrollen"}`, "a) " + JSON.stringify(a));
  pruef(b.trikots.join() === "6,11" && sauber(b), "b) 320 px, zwei Geschwister: Trikots 6 und 11, nichts abgeschnitten", "b) " + JSON.stringify(b));
  pruef(a.regal === 7 && /7\/9 Bronze · 🥈 1\/11 Silber/.test(a.stand), "c) Regal mit 7 Abzeichen, „" + a.stand + "“", "c) " + JSON.stringify([a.regal, a.stand]));
  pruef(a.sagt && a.sagt[0] && a.sagt[0] !== a.sagt[1] && a.bewegt === "none", "d) Adler spricht, bei „Bewegung reduzieren“ ruhig", "d) " + JSON.stringify([a.sagt, a.bewegt]));
  pruef(Object.values(a.kontrast).every(x => x >= 4.5), "e) Kontrast der Türseiten " + JSON.stringify(a.kontrast), "e) " + JSON.stringify(a.kontrast));
  const f = n.f.concat(k.f); pruef(!f.length, "keine Konsolenfehler", "Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme.concat(zeilen) : zeilen);
};
