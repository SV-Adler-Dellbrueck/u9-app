/* v1041 · Charles 18.12.2026: „Spielform, die ein ganzes Training trägt … 4+1 gegen 4+1 auf Jugendtore … Provokationsregeln, Einfrieren,
   viel Spielfluss … Flitzer in Bahnen links und rechts: anspielen ja, angreifen nein … optional Individualtraining, zwei Trainer.“
   a) genau ein Eintrag im festen Schema (alle Felder, kurz ≤ 80, zwölf Überschriften in Reihenfolge)
   b) Inhalt: Aufwärmen, Blöcke, 4+1 gegen 4+1, Jugendtore, Flitzer-Bahn, Einfrieren/Stopp, Individual-Station, zwei Trainer
   c) _euPruefung und _eiSkizzeFehler ohne Befund; zwei Jugendtore und zwei Bahnen gezeichnet; Vorschläge in data.js (spiel, fuehrt, Zusatzregeln) */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1041 Spielform-Training 4+1 gegen 4+1 – ganze Einheit mit Regelblöcken, Flitzer-Bahn, Individual-Station";
  const NAME = "Spielform-Training 4+1 gegen 4+1 – ein Spiel, viele Regeln";
  const probleme = [], zeilen = [];
  const roh = fs.readFileSync(path.join(h.REPO, "uebungen/bibliothek.json"), "utf8");
  const bib = JSON.parse(roh);
  const u = (bib.uebungen || []).filter(x => x.name === NAME);
  if (u.length !== 1) return h.ergebnis(titel, false, [`„${NAME}“ ${u.length}× in der Bibliothek (Stand vor v1041?)`]);
  const e = u[0];
  const KOEPFE = ["ZIEL", "KURZBESCHREIBUNG", "AUFBAU", "ABLAUF", "REGELN", "COACHING-ASPEKTE", "ESKALATIONSSTUFEN", "ZUSATZREGELN", "VORTEILE", "NACHTEILE", "TYPISCHE FEHLERBILDER", "WORAUF ACHTEN"];
  const FELDER = ["name", "kat", "kurz", "spieler", "feld", "dauer", "diff", "ablauf", "coaching", "varianten", "ablauf_lang", "skizze"];
  const fehlt = FELDER.filter(f => e[f] == null || e[f] === "");
  const pos = KOEPFE.map(k => String(e.ablauf_lang).search(new RegExp("^" + k + "$", "m")));
  if (fehlt.length || String(e.kurz).length > 80 || pos.some(p => p < 0) || pos.some((p, i) => i && p < pos[i - 1]))
    probleme.push("a) " + JSON.stringify({ fehlt, kurz: String(e.kurz).length, pos }));
  else zeilen.push(`a) Schema vollständig, kurz ${String(e.kurz).length} Zeichen, zwölf Überschriften in Reihenfolge`);
  const text = [e.ablauf, e.varianten, e.ablauf_lang].join("\n");
  const muss = [/Phase 5/, /4\+1 gegen 4\+1/, /Jugendtor/, /Flitzer-Bahn/, /angespielt, aber nicht angegriffen/, /„Stopp!“/, /Individualfeld/, /zwei Trainer/];   // v1043: ein Block mit Phasen statt fünf Blöcken, Individualfeld statt -Station
  const fehlen = muss.filter(re => !re.test(text)).map(String);
  if (fehlen.length || /Provokationsregel/.test(text)) probleme.push("b) fehlt: " + fehlen.join(" "));
  else zeilen.push("b) Aufwärmen, fünf Blöcke, 4+1 auf Jugendtore, Flitzer-Bahn geschützt, Stopp, Individual-Station mit zwei Trainern");
  const s = await h.starten({ warten: 1500, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async ([t, name]) => {
    for (let i = 0; i < 60 && (typeof _euPruefung !== "function" || typeof _skz !== "function"); i++) await new Promise(x => setTimeout(x, 100));
    const x = JSON.parse(t).uebungen.find(y => y.name === name);
    const svg = _skz(x.skizze);
    return { fehler: _euPruefung(t).fehler, skizze: _eiSkizzeFehler(x.skizze), tore: (x.skizze.tor || []).filter(t => t[4] === "j").length, bahnen: (x.skizze.z || []).length, svgOk: svg.length > 500,
      art: (typeof UEBUNG_ART_VORSCHLAG !== "undefined" ? UEBUNG_ART_VORSCHLAG : {})[name], betreuung: (typeof UEBUNG_BETREUUNG_VORSCHLAG !== "undefined" ? UEBUNG_BETREUUNG_VORSCHLAG : {})[name], provo: ((typeof PROVOKATIONEN !== "undefined" ? PROVOKATIONEN : {})[name] || []).length,
      inData: (typeof TRAININGSFORMEN !== "undefined" ? TRAININGSFORMEN : []).some(f => f && String(f.name).toLowerCase() === name.toLowerCase()) };
  }, [roh, NAME]);
  const f = s.fehler(); await s.schliessen();
  if (r.fehler.length || r.skizze.length || r.tore !== 2 || r.bahnen !== 2 || !r.svgOk || r.art !== "spiel" || r.betreuung !== "fuehrt" || r.provo < 2 || r.inData || f.length) probleme.push("c) " + JSON.stringify({ r, konsole: f.slice(0, 2) }));
  else zeilen.push("c) _euPruefung und _eiSkizzeFehler ohne Befund, zwei Jugendtore und zwei Bahnen, Art spiel, Betreuung fuehrt, Zusatzregeln vorgeschlagen");
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
