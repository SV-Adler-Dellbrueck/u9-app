/* Weihnachtsvideo · Charles 06.12.2026: Kindertexte 85–102 Wörter (so entschieden), Karten bis 50 s, Modus „sonderkarte“ mit den
   Weihnachtskarten, Schluss „Wie soll der Adler heißen?“ (namen.mp3) statt Schlussdank – kein QR-Code, kein Kinderbild.
   a) Schwellen 85–105 Wörter und 25–50 s; ein Text mit 95 Wörtern wird nicht gemeldet, einer mit 70 schon
   b) auto: liegen alle karten/karte-<kürzel>.png vor → „alle als Weihnachtskarte“; fehlt eine → „alle ohne Foto“ (nie gemischt)
   c) Szenenfolge endet mit „ausblick, namen“; kein „dank“, kein audio_dank.mp3, namen.mp3 wird verlangt
   d) Vorlage: Kinderkarte zeigt die Weihnachtskarte ohne äußeren Goldrahmen; Collage mit Kartenkacheln; Schluss mit Titel, Adler
      „präsentiert“, ohne QR und ohne Foto; Wappen unverändert, höchstens 40 Flocken */
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
module.exports = async function (h) {
  const titel = "Weihnachtsvideo: Sonderkarte, Schluss „Wie soll der Adler heißen?“, Schwellen 85–105 Wörter / bis 50 s";
  const probleme = [], zeilen = [];
  const dir = path.join(h.REPO, "tools", "weihnachtsvideo"), render = fs.readFileSync(path.join(dir, "render.mjs"), "utf8");
  if (!/sonderkarte/.test(render)) return h.ergebnis(titel, false, ["render.mjs kennt den Modus „sonderkarte“ nicht (Stand vor 06.12.)"]);
  const lauf = (mitKarten, alleKarten) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wv-"));
    const kinder = ["A", "B", "C"].map((k, i) => ({ kuerzel: k, anzeige_name: "Kind " + k, rolle: "Flitzer", formation: "", text: "wort ".repeat(i === 2 ? 70 : 95).trim(), reihenfolge: i + 1, einverstanden: true }));
    fs.writeFileSync(path.join(tmp, "kinder.json"), JSON.stringify({ kinder }));
    if (mitKarten) { fs.mkdirSync(path.join(tmp, "karten")); (alleKarten ? ["a", "b", "c"] : ["a", "b"]).forEach(b => fs.writeFileSync(path.join(tmp, "karten", `karte-${b}.png`), Buffer.from([0x89, 0x50, 0x4e, 0x47]))); }
    const r = cp.spawnSync("node", [path.join(dir, "render.mjs"), "--pruefen", "--ordner", tmp], { encoding: "utf8" });
    fs.rmSync(tmp, { recursive: true, force: true });
    return (r.stdout || "") + (r.stderr || "");
  };
  const alle = lauf(true, true), eine = lauf(true, false);
  const okA = /const WOERTER = \[85, 105\], KARTE_SEK = \[25, 50\]/.test(render) && !/Kind A: Text hat/.test(alle) && /Kind C: Text hat 70 Wörter \(vorgesehen 85–105\)/.test(alle);
  if (!okA) probleme.push("a) " + alle.split("\n").filter(z => /Text hat/.test(z)).join(" | "));
  else zeilen.push("a) Schwellen 85–105 Wörter und 25–50 s; 95 Wörter still, 70 Wörter gemeldet");
  if (!/alle als Weihnachtskarte – 3 von 3/.test(alle) || !/alle ohne Foto \(Adler-Pose, Rolle, Buchstabe\)/.test(eine)) probleme.push("b) " + [alle, eine].map(o => (o.match(/Kinderkarten: [^\n]*/) || [""])[0]).join(" | "));
  else zeilen.push("b) alle Karten da → „alle als Weihnachtskarte“, eine fehlt → „alle ohne Foto“");
  const teil2 = (alle.match(/Teil 2: ([^\n]+)/) || [])[1] || "";
  if (!/ausblick, namen$/.test(teil2.trim()) || /\bdank\b/.test(teil2) || /audio_dank/.test(alle) || !/namen\.mp3/.test(alle)) probleme.push("c) " + teil2);
  else zeilen.push("c) Teil 2 endet mit „ausblick, namen“, kein Schlussdank, namen.mp3 verlangt");
  const browser = await require("playwright").chromium.launch();
  const M = p => `../../Maskottchen/varianten/adler_${p}_weihnachtsmuetze/adler_${p}_weihnachtsmuetze_mittel.png`;
  const szene = async s => { const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); await p.addInitScript(x => { window.SZENE = x; }, s);
    await p.goto("file://" + path.join(dir, "vorlage.html")); await p.evaluate(() => einrichten()); await p.evaluate(() => zeigeZeit(6));
    const o = await p.evaluate(() => { const f = document.getElementById("foto"), cs = getComputedStyle(f);
      return { sonder: f.classList.contains("sonder"), rand: cs.borderTopWidth, karten: document.querySelectorAll("#collage .kachel.karte").length,
        titel: document.getElementById("titel").textContent, adler: document.getElementById("adler").getAttribute("src"), qr: !!document.querySelector("canvas,svg.qr,[class*=qr]"),
        fotos: document.querySelectorAll("#fotoband img, #foto-img[src]:not([src=''])").length, flocken: document.querySelectorAll(".flocke").length,
        wappen: document.getElementById("wappen").getAttribute("src"), wappenStil: document.getElementById("wappen").getAttribute("style") }; });
    await p.close(); return o; };
  const karte = "data:image/png;base64," + fs.readFileSync(path.join(h.REPO, "logo.png")).toString("base64");
  const k = await szene({ art: "kind", name: "Kind A", rolle: "Flitzer", formation: "", sonderkarte: karte, ersatz: M("winkt"), adler: M("praesentiert"), amp: [], fps: 30, sek: 10 });
  const u = await szene({ art: "uebergang", ueber: "Und jetzt", titel: "Unsere Adler!", adler: M("fliegt"), kacheln: [{ karte }, { karte }, { karte }], amp: [], fps: 30, sek: 10 });
  const n = await szene({ art: "namen", ueber: "Zum Schluss", titel: "Wie soll der Adler heißen?", unter: "", adler: M("praesentiert"), amp: [], fps: 30, sek: 10 });
  await browser.close();
  if (!k.sonder || k.rand !== "0px" || u.karten !== 3 || n.titel !== "Wie soll der Adler heißen?" || !/praesentiert/.test(n.adler) || n.qr || n.fotos || n.flocken > 40 || n.wappen !== "../../logo.png" || n.wappenStil)
    probleme.push("d) " + JSON.stringify({ k, u: u.karten, n }));
  else zeilen.push(`d) Kinderkarte als Weihnachtskarte ohne äußeren Rahmen, Collage ${u.karten} Kartenkacheln, Schluss „${n.titel}“ mit präsentierendem Adler, kein QR, kein Foto, ${n.flocken} Flocken, Wappen unverändert`);
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
