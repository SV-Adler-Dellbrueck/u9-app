/* v1009 · Charles 06.12.2026 zum ersten Entwurf des Weihnachtsvideos:
   „Wir brauchen keine Pause.“ · „Wir nehmen die Positionen bzw. Rolle aus den Karten und dem Video.“ ·
   „Der Adler wackelt, es soll sich nur der Schnabel bewegen beim Sprechen.“ · „Kann die Karte sich im Video auch etwas bewegen und
   funkeln und man das Cracked Ice erkennen?“
   a) Szenenliste ohne Pause: auf die letzte Kinderkarte folgen direkt Ausblick und Schluss
   b) Kinderkarte im Video ohne Rolle und ohne Formation; die Weihnachtskarte (weihnachtskarten.mjs) ohne Rolle/Position
   c) Adler: Körper ohne Bewegung bei lauter Stimme (keine Verschiebung, keine Drehung), nur der Unterschnabel klappt;
      bei Stille bleibt der Schnabel zu
   d) Bewegte Karte: weihnachtskarten.mjs --alpha schreibt karte-<b>.mov mit durchsichtigem Hintergrund, render.mjs legt sie als
      Schleife über die Szene; die Vorlage lässt den Platz frei */
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
module.exports = async function (h) {
  const titel = "v1009 Weihnachtsvideo: ohne Pause, ohne Rolle, nur der Schnabel spricht, Karte bewegt sich";
  const probleme = [], zeilen = [];
  const dir = path.join(h.REPO, "tools", "weihnachtsvideo");
  const render = fs.readFileSync(path.join(dir, "render.mjs"), "utf8"), karten = fs.readFileSync(path.join(h.REPO, "tools", "weihnachtskarten.mjs"), "utf8");
  // a) Prüflauf mit drei Kindern
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wv-"));
  fs.mkdirSync(path.join(tmp, "audio")); fs.mkdirSync(path.join(tmp, "karten"));
  const kinder = ["A", "B", "C"].map((k, i) => ({ kuerzel: k, anzeige_name: "Kind " + k, rolle: "Flitzer", formation: "Raute", text: "wort ".repeat(95).trim(), reihenfolge: i + 1, einverstanden: true }));
  fs.writeFileSync(path.join(tmp, "kinder.json"), JSON.stringify({ kinder }));
  let out = "";
  try { out = execFileSync("node", [path.join(dir, "render.mjs"), "--pruefen", "--ordner", tmp, "--karten", "ohne"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { out = String(e.stdout || "") + String(e.stderr || ""); }
  fs.rmSync(tmp, { recursive: true, force: true });
  const liste = (out.match(/Teil 1: ([^\n]+)/) || [])[0] || "";
  if (/pause/.test(liste) || !/kind_C, ausblick, namen/.test(liste)) probleme.push("a) " + liste);
  else zeilen.push("a) ohne Pause: … kind_C, ausblick, namen");
  // b)
  const b = { video: /rolle: "", formation: ""/.test(render), karte: !/class="rolle"|rolle\(k\)|lieblingsposition/.test(karten) };
  // c) + d) Vorlage im Browser
  const browser = await require("playwright").chromium.launch();
  const M = p => `../../Maskottchen/varianten/adler_${p}_weihnachtsmuetze/adler_${p}_weihnachtsmuetze_mittel.png`;
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.addInitScript(x => { window.SZENE = x; }, { art: "kind", name: "Kind A", rolle: "", formation: "", sonderkarte: M("winkt"), sonderclip: true, ersatz: M("winkt"), adler: M("praesentiert"), amp: [0, 0, 1, 1], fps: 1, sek: 4 });
  await p.goto("file://" + path.join(dir, "vorlage.html")); await p.evaluate(() => einrichten());
  if (!(await p.evaluate(() => !!document.getElementById("adler-kiefer")))) { await browser.close(); return h.ergebnis(titel, false, ["Unterschnabel fehlt (Stand vor v1009)"]); }
  const zu = await p.evaluate(() => { zeigeZeit(0); return { a: document.getElementById("adler").style.transform, k: document.getElementById("adler-kiefer").style.transform, m: document.getElementById("adler-mund").style.opacity }; });
  const auf = await p.evaluate(() => { zeigeZeit(3); return { a: document.getElementById("adler").style.transform, k: document.getElementById("adler-kiefer").style.transform, m: document.getElementById("adler-mund").style.opacity,
    rolle: getComputedStyle(document.getElementById("z-rolle")).display, form: getComputedStyle(document.getElementById("z-form")).display,
    clip: document.getElementById("foto").classList.contains("clip"), bild: getComputedStyle(document.getElementById("foto-img")).visibility,
    schnitt: getComputedStyle(document.getElementById("adler-kiefer")).clipPath }; });
  await browser.close();
  if (!b.video || !b.karte || auf.rolle !== "none" || auf.form !== "none") probleme.push("b) " + JSON.stringify({ ...b, rolle: auf.rolle, form: auf.form }));
  else zeilen.push("b) Video ohne Rolle/Formation, Weihnachtskarte ohne Rolle und ohne Position");
  const still = s => /^translate\(0(\.0)?px, 0(\.0)?px\)$/.test(s.replace(/\s+/g, " ").replace(/,(\S)/, ", $1"));
  const winkel = s => Number((String(s).match(/rotate\((-?[\d.]+)deg\)/) || [])[1] || 0);
  if (!still(zu.a) || !still(auf.a) || Math.abs(winkel(zu.k)) > 0.01 || Math.abs(winkel(auf.k)) < 8 || !/polygon/.test(auf.schnitt) || auf.m !== "1" || zu.m !== "0")
    probleme.push("c) " + JSON.stringify({ zu, auf: { a: auf.a, k: auf.k, m: auf.m, schnitt: auf.schnitt.slice(0, 30) } }));
  else zeilen.push(`c) Körper steht (${auf.a}), Unterschnabel ${winkel(auf.k)}° bei lauter Stimme, 0° bei Stille`);
  const d = { alpha: /--alpha/.test(karten) && /omitBackground: true/.test(karten) && /karte-\$\{b\}\.mov/.test(karten),
    overlay: /-stream_loop", "-1"/.test(render) && /overlay=190:50/.test(render) && /karte-\$\{k\.kuerzel\.toLowerCase\(\)\}\.mov/.test(render), frei: auf.clip && auf.bild === "hidden" };
  if (Object.values(d).some(x => !x)) probleme.push("d) " + JSON.stringify(d));
  else zeilen.push("d) Karten-Clip mit Alpha, als Schleife über die Szene gelegt, Platz in der Vorlage frei");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
