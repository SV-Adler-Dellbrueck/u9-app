/* v1021 · Charles 10.12.2026 (C-Lizenz 6.0, vierte Fassung): zwei neue Zusatzregeln für die Raute im 4+1, angelegt
   „Daten vor Code“ – als Übungen in uebungen/bibliothek.json (Abgleich beim Öffnen), der Code kennt nur ihre Namen.
   - „Anti-Magnet“: Ein Tor zählt doppelt, wenn beim Abschluss ein Mitspieler auf der anderen Feldseite steht.
     Leitfrage 5, Spielauffassung 1, Herkunft Benjamín-Prinzip „Anti-Imán“ (Spanien).
   - „Torwart-Start“: Fängt der Torwart den Ball oder geht der Ball ins Toraus, eröffnet der Torwart kurz zu einem
     Spieler der Raute. Leitfrage 5, Spielauffassung 3.
   a) beide Einträge im festen Schema (alle Felder, kurz ≤ 80 Zeichen, ablauf_lang mit allen Überschriften in der
      Reihenfolge), Regeltext wörtlich, Bezüge und Herkunft im Erklärtext; _euPruefung und _eiSkizzeFehler ohne Befund
   b) die App erkennt beide als Zusatzregel (tpIstZusatzregel), nie als Station; Art „spiel“, Betreuung „allein“
   c) die bisherigen zehn Zusatzregeln stehen unverändert und in derselben Reihenfolge vorn */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1021 Zusatzregeln „Anti-Magnet“ und „Torwart-Start“ – Daten in der Bibliothek, Erklärtext, bestehende unverändert";
  const probleme = [], zeilen = [];
  const roh = fs.readFileSync(path.join(h.REPO, "uebungen/bibliothek.json"), "utf8");
  const bib = JSON.parse(roh);
  const KOEPFE = ["ZIEL", "KURZBESCHREIBUNG", "AUFBAU", "ABLAUF", "REGELN", "COACHING-ASPEKTE", "ESKALATIONSSTUFEN", "ZUSATZREGELN", "VORTEILE", "NACHTEILE", "TYPISCHE FEHLERBILDER", "WORAUF ACHTEN"];
  const FELDER = ["name", "kat", "kurz", "spieler", "feld", "dauer", "diff", "ablauf", "coaching", "varianten", "ablauf_lang", "skizze"];
  const SOLL = {
    "Anti-Magnet": { regel: "Ein Tor zählt doppelt, wenn beim Abschluss ein Mitspieler auf der anderen Feldseite steht.", muss: [/Leitfrage 5/, /Spielauffassung 1/, /Mit Ball machen wir das Feld groß/, /Anti-Imán/, /Benjamín/] },
    "Torwart-Start": { regel: "Fängt der Torwart den Ball oder geht der Ball ins Toraus, eröffnet der Torwart kurz zu einem Spieler der Raute.", muss: [/Leitfrage 5/, /Spielauffassung 3/, /Wir schauen hoch und spielen zum freien Mitspieler/] }
  };
  for (const [name, soll] of Object.entries(SOLL)) {
    const u = (bib.uebungen || []).filter(x => x.name === name);
    if (u.length !== 1) { probleme.push(`a) „${name}“ ${u.length}× in der Bibliothek`); continue; }
    const e = u[0];
    const fehlt = FELDER.filter(f => e[f] == null || e[f] === ""); if (fehlt.length) probleme.push(`a) „${name}“: Felder fehlen ${fehlt.join(", ")}`);
    if (String(e.kurz).length > 80) probleme.push(`a) „${name}“: kurz ${String(e.kurz).length} Zeichen`);
    const pos = KOEPFE.map(k => String(e.ablauf_lang).search(new RegExp("^" + k + "$", "m")));
    if (pos.some(p => p < 0) || pos.some((p, i) => i && p < pos[i - 1])) probleme.push(`a) „${name}“: Überschriften der langen Beschreibung fehlen oder falsch geordnet`);
    const text = e.ablauf + "\n" + e.ablauf_lang;
    if (!text.includes(soll.regel)) probleme.push(`a) „${name}“: Regeltext nicht wörtlich`);
    for (const re of soll.muss) if (!re.test(text)) probleme.push(`a) „${name}“: im Erklärtext fehlt ${re}`);
  }
  const s = await h.starten({ warten: 1500, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async t => {
    for (let i = 0; i < 60 && (typeof _euPruefung !== "function" || typeof tpIstZusatzregel !== "function"); i++) await new Promise(x => setTimeout(x, 100));
    const p = _euPruefung(t), u = JSON.parse(t).uebungen.filter(x => x.name === "Anti-Magnet" || x.name === "Torwart-Start");
    return { fehler: p.fehler, skizze: u.map(x => _eiSkizzeFehler(x.skizze).length), regel: ["Anti-Magnet", "Torwart-Start"].map(n => tpIstZusatzregel({ name: n })),
      station: ["Anti-Magnet", "Torwart-Start"].map(n => tpStationTauglich({ name: n })), art: ["Anti-Magnet", "Torwart-Start"].map(n => UEBUNG_ART_VORSCHLAG[n]),
      betreuung: ["Anti-Magnet", "Torwart-Start"].map(n => UEBUNG_BETREUUNG_VORSCHLAG[n]), liste: ZUSATZREGELN.slice() };
  }, roh);
  const f = s.fehler(); await s.schliessen();
  if (r.fehler.length) probleme.push("a) _euPruefung: " + r.fehler.slice(0, 2).join(" | "));
  if (r.skizze.some(n => n)) probleme.push("a) Skizze mit Befund: " + r.skizze.join());
  if (!r.regel.every(Boolean) || r.station.some(Boolean)) probleme.push(`b) Zusatzregel ${r.regel} · als Station tauglich ${r.station}`);
  if (r.art.join() !== "spiel,spiel" || r.betreuung.join() !== "allein,allein") probleme.push(`b) Art ${r.art} · Betreuung ${r.betreuung}`);
  const ALT = ["Lobpflicht nach Tor", "Ansage-Passspiel", "Blick-vor-Ball", "Gegenpressing-Pfeife", "Torhüter-Tag", "Schwacher-Fuß-Tag", "Balleroberung Bonus", "5-Sekunden-Hoch", "Umschalt-Sprintpresse", "Rauten-Umschalten"];
  if (r.liste.slice(0, 10).join("|") !== ALT.join("|")) probleme.push("c) bisherige Zusatzregeln verändert: " + r.liste.slice(0, 10).join(", "));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  zeilen.push(`a) beide im Schema, Regeltext wörtlich, Bezüge und Herkunft im Erklärtext · b) als Zusatzregel erkannt, Art spiel, allein · c) ${ALT.length} bisherige unverändert`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
