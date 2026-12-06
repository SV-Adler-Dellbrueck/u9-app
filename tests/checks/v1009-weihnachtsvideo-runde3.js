/* v1009 · Charles 06.12.2026, zweite Rückmeldung zum Weihnachtsvideo:
   „Die Zahlen bei den Trainings: über 25 reinschreiben, nicht 24.“ · „Auf der Folie Ausblick die beiden Turniere rausnehmen.“ ·
   „Bei Kind C dreht und bewegt sich die Spielerkarte nicht sauber, stottert immer wieder und fängt neu an.“ (Ursache: abgebrochene,
   zu kurze Kartenschleife) · „Der Schnabel sieht schlimm aus … HeyGen oder ElevenLabs, vielleicht kann der Adler sich dann mehr bewegen.“
   a) Zahlenkachel mit „vor“: „über 25“, ohne „vor“ nur die Zahl
   b) Ausblick ohne Turniernamen
   c) Kartenschleife unter 5,9 s: Standbild und Warnung statt Ruckeln
   d) HeyGen-Adler: liegt adler/<szene>.mp4 vor, ist der Vorlagen-Adler unsichtbar, hat keinen Anflug, und ffmpeg stanzt das Video per
      Chromakey aus und legt es auf den Platz des Adlers */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1009 Weihnachtsvideo: „über 25“, Ausblick ohne Turniere, kurze Kartenschleife abgefangen, HeyGen-Adler";
  const probleme = [], zeilen = [];
  const dir = path.join(h.REPO, "tools", "weihnachtsvideo");
  const render = fs.readFileSync(path.join(dir, "render.mjs"), "utf8");
  const browser = await require("playwright").chromium.launch();
  const M = p => `../../Maskottchen/varianten/adler_${p}_weihnachtsmuetze/adler_${p}_weihnachtsmuetze_mittel.png`;
  const seite = async s => { const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); await p.addInitScript(x => { window.SZENE = x; }, s);
    await p.goto("file://" + path.join(dir, "vorlage.html")); await p.evaluate(() => einrichten()); return p; };
  const z = await seite({ art: "zahlen", adler: M("staunt"), ueber: "Unsere Hinrunde", titel: "In Zahlen", stand: "", amp: [], fps: 30, sek: 12,
    zahlen: [{ wert: 25, vor: "über", label: "Trainings" }, { wert: 9, label: "Turniere und Festivals" }, { wert: 72, label: "Trainingsformen" }, { wert: 41, label: "Trainingsvorlagen" }] });
  const zahlen = await z.evaluate(() => { zeigeZeit(11); const b = [...document.querySelectorAll("#zahlen .zahl b")]; const ein = b.every(x => x.getBoundingClientRect().height < parseFloat(getComputedStyle(x).fontSize) * 1.5); return b.map(x => x.textContent).concat(ein ? [] : ["umgebrochen"]); });
  await z.close();
  const v = await seite({ art: "intro", ueber: "x", titel: "y", unter: "", adler: M("fliegt"), adlervideo: true, amp: [0, 1], fps: 1, sek: 2 });
  const vid = await v.evaluate(() => { zeigeZeit(0.5); return { sicht: document.getElementById("adler").style.visibility, tr: document.getElementById("adler").style.transform }; });
  await v.close(); await browser.close();
  if (zahlen.join("|") !== "über 25|9|72|41") probleme.push("a) " + zahlen.join("|")); else zeilen.push("a) vier Zahlenkacheln, „über 25“ klein vorangestellt und einzeilig");
  if (!/ausblick: \{[^}]*unter: ""/.test(render) || /Wesseling|Bachem/.test(render)) probleme.push("b) Ausblick trägt noch Turniere");
  else zeilen.push("b) Ausblick ohne Turniernamen");
  if (!/d >= 5\.9/.test(render) || !/Kartenschleife nur/.test(render)) probleme.push("c) keine Prüfung der Schleifenlänge"); else zeilen.push("c) zu kurze Kartenschleife → Standbild mit Warnung");
  const d = { unsichtbar: vid.sicht === "hidden", ohneAnflug: /translate\(0(\.0)?px, ?0(\.0)?px\)/.test(vid.tr), filter: /chromakey=0x00FF00/.test(render) && /adler\/|"adler", id \+ "\.mp4"/.test(render) };
  if (Object.values(d).some(x => !x)) probleme.push("d) " + JSON.stringify({ ...d, tr: vid.tr })); else zeilen.push("d) HeyGen-Adler: Vorlage unsichtbar, kein Anflug, Chromakey-Overlay");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
