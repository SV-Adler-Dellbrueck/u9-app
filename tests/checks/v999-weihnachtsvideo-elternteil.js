/* v999 · Weihnachtsvideo U9 I – Elternteil (Auftrag doku/auftrag-weihnachtsvideo, Ergänzung Charles 04.12.2026).
   Gerendert wird lokal; hier wird geprüft, was im öffentlichen Repo liegt, und das Werkzeug im Prüfmodus mit Platzhaltern:
   a) Zahlen nicht hartkodiert: zahlen.mjs zählt stattgefundene Trainings/Turniere (nicht abgesagt) und den Bestand an
      Trainingsformen und -vorlagen; render.mjs ohne Abgleich meldet es und rendert die Szene „Zahlen“ nicht
   b) Fotos nur mit Freigabe: nur, was liste.json aus dem ZIP der App nennt; ein Kind ohne Foto → alle Karten ohne Foto
   c) 30 Bilder je Sekunde, Szenenfolge Anflug → Dank → Zahlen → Wünsche → Übergang → erste Kinderkarte
   d) Vorlage am echten DOM: Zahlen zählen bis zum Wert, Fotoband, Collage (Fotos bzw. Adler mit Buchstabe), Karte ohne Foto
      mit Pose und Buchstabe; höchstens 40 Flocken, Schrift ≥ 44 px, Wappen unverändert
   e) kein „Bruce“, keine Namen in Beispiel und Werkzeug */
"use strict";
module.exports = async function (h) {
  const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
  const titel = "v999 Weihnachtsvideo: Elternteil (Dank, Zahlen, Wünsche, Übergang), Zahlen aus der Datenbank, Fotos nur mit Freigabe";
  const probleme = [], zeilen = [];
  const dir = path.join(h.REPO, "tools", "weihnachtsvideo");
  if (!fs.existsSync(path.join(dir, "zahlen.mjs"))) return h.ergebnis(titel, false, ["zahlen.mjs fehlt (Stand vor dem Elternteil)"]);
  const render = fs.readFileSync(path.join(dir, "render.mjs"), "utf8");
  // a)
  const sql = cp.execFileSync("node", [path.join(dir, "zahlen.mjs"), "--sql", "--bis", "2026-11-30"], { encoding: "utf8" });
  const sqlOk = /typ = 'training'/.test(sql) && /typ = 'turnier'/.test(sql) && (sql.match(/platz_status,''\) <> 'abgesagt'/g) || []).length === 2
    && /from public\.trainingsformen/.test(sql) && /from public\.trainingsvorlagen/.test(sql) && /'2026-11-30'/.test(sql);
  const hart = /\b(23|69|40)\s*(Trainings|Trainingsformen|Trainingsvorlagen)/.test(render + fs.readFileSync(path.join(dir, "vorlage.html"), "utf8"));
  // b) + c) Prüfmodus mit Platzhaltern in einem leeren Ordner
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wv-"));
  const kinder = [1, 2, 3].map(i => ({ kuerzel: "ABC"[i - 1], anzeige_name: "Kind " + "ABC"[i - 1], rolle: "Flitzer", formation: "Raute", text: "wort ".repeat(65).trim(), reihenfolge: i, einverstanden: true }));
  fs.writeFileSync(path.join(tmp, "kinder.json"), JSON.stringify({ kinder }));
  fs.mkdirSync(path.join(tmp, "elternvideo-fotos", "eltern"), { recursive: true }); fs.mkdirSync(path.join(tmp, "elternvideo-fotos", "profil"), { recursive: true });
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  for (const n of ["eltern/1.jpg", "eltern/2.jpg", "eltern/3.jpg", "profil/Kind-A.jpg", "profil/Kind-B.jpg", "profil/Kind-C.jpg"]) fs.writeFileSync(path.join(tmp, "elternvideo-fotos", n), jpg);
  /* Kind C steht nicht in liste.json (keine Freigabe), Foto 3 auch nicht */
  fs.writeFileSync(path.join(tmp, "elternvideo-fotos", "liste.json"), JSON.stringify({ eltern: [{ id: 1 }, { id: 2 }], profil: ["Kind-A", "Kind-B"], ohne_video_freigabe: [], mannschaftsfotos: "dabei" }));
  fs.writeFileSync(path.join(tmp, "zahlen.json"), JSON.stringify({ abgerufen: "2026-12-04T10:00:00Z", zeitraum: { von: "2026-08-31", bis: "2026-11-30" }, abgeglichen: null,
    zahlen: [{ wert: 7, label: "Trainings" }] }));
  const lauf = cp.spawnSync("node", [path.join(dir, "render.mjs"), "--pruefen", "--ordner", tmp], { encoding: "utf8" });
  const out = (lauf.stdout || "") + (lauf.stderr || "");
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!sqlOk || hart || !/nicht mit Charles abgeglichen/.test(out) || !/Szene „Zahlen“ wird nicht gerendert/.test(render))
    probleme.push("a) " + JSON.stringify({ sqlOk, hart, abgleich: /nicht mit Charles abgeglichen/.test(out) }));
  else zeilen.push("a) Zahlen aus der Datenbank (stattgefunden = nicht abgesagt), ohne Abgleich keine Zahlenszene");
  if (!/Elternszenen: 2 freigegebene/.test(out) || !/2 Foto\(s\) im Ordner stehen nicht in liste\.json/.test(out) || !/alle ohne Foto \(Adler-Pose, Rolle, Buchstabe\) – 2 von 3/.test(out))
    probleme.push("b) " + out.split("\n").filter(z => /Foto|Karten|Eltern/.test(z)).join(" | ").slice(0, 400));
  else zeilen.push("b) nur Fotos aus liste.json (2 von 3), Kind ohne Freigabe → alle Karten ohne Foto");
  const folge = (out.match(/Teil 1: ([^·\n]+)/) || [])[1] || "";
  if (!/const FPS = 30\b/.test(render) || !/^intro, eltern_dank, eltern_zahlen, eltern_wuensche, uebergang, kind_A/.test(folge.trim()))
    probleme.push("c) " + JSON.stringify({ fps30: /const FPS = 30\b/.test(render), folge }));
  else zeilen.push("c) 30 Bilder/s · " + folge.trim());
  // d)
  const M = p => `../../Maskottchen/varianten/adler_${p}_weihnachtsmuetze/adler_${p}_weihnachtsmuetze_mittel.png`;
  const browser = await require("playwright").chromium.launch();
  const szene = async s => {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.addInitScript(x => { window.SZENE = x; }, s);
    await page.goto("file://" + path.join(dir, "vorlage.html"));
    const r = await page.evaluate(async sek => {
      await einrichten(); zeigeZeit(sek - 0.05);
      const sichtbar = [...document.querySelectorAll("#buehne *")].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && getComputedStyle(e).display !== "none" && !e.closest(".aus"));
      return { zahlen: [...document.querySelectorAll("#zahlen b")].map(b => b.textContent), band: document.querySelectorAll("#fotoband img").length,
        kacheln: document.querySelectorAll("#collage .kachel").length, kachelPose: document.querySelectorAll("#collage .kachel.pose .bst").length,
        bst: (document.querySelector("#foto .bst") || {}).textContent || "", pose: /adler_staunt/.test(document.getElementById("foto-img").getAttribute("src") || ""),
        flocken: document.querySelectorAll(".flocke").length, minSchrift: Math.min(...sichtbar.map(e => parseFloat(getComputedStyle(e).fontSize))),
        wappen: document.getElementById("wappen").getAttribute("src"), bilder: [...document.images].filter(i => i.getAttribute("src")).every(i => i.naturalWidth > 0) };
    }, s.sek);
    await page.close(); return r;
  };
  try {
    const basis = { amp: [], fps: 30, sek: 12 };
    const z = await szene({ ...basis, art: "zahlen", adler: M("staunt"), ueber: "Unsere Hinrunde", titel: "In Zahlen", zahlen: [{ wert: 21, label: "Trainings" }, { wert: 5, label: "Turniere und Festivals" }], stand: "Aus der App · 31.08.2026 bis 30.11.2026" });
    const e = await szene({ ...basis, art: "eltern", adler: M("winkt"), ueber: "Liebe Eltern", titel: "Danke!", unter: "Text", fotos: [M("fliegt"), M("staunt"), M("winkt")] });
    const u = await szene({ ...basis, art: "uebergang", adler: M("fliegt"), ueber: "Und jetzt", titel: "Unsere Adler!", kacheln: Array.from({ length: 14 }, (_, i) => ({ pose: M("winkt"), buchstabe: "ABCDEFGHIJKLMN"[i] })) });
    const k = await szene({ ...basis, art: "kind", name: "Kind A", rolle: "Jäger", formation: "", ersatz: M("winkt"), adler: M("praesentiert"), pose: M("staunt"), buchstabe: "K" });
    const alle = [z, e, u, k];
    if (z.zahlen.join() !== "21,5" || e.band !== 3 || u.kacheln !== 14 || u.kachelPose !== 14 || k.bst !== "K" || !k.pose
        || alle.some(r => r.flocken > 40 || r.minSchrift < 44 || r.wappen !== "../../logo.png" || !r.bilder))
      probleme.push("d) " + JSON.stringify(alle.map(r => ({ z: r.zahlen, band: r.band, k: r.kacheln, kp: r.kachelPose, bst: r.bst, pose: r.pose, fl: r.flocken, s: r.minSchrift, w: r.wappen, b: r.bilder }))));
    else zeilen.push(`d) Zahlen zählen bis ${z.zahlen.join("/")}, Fotoband ${e.band}, Collage ${u.kacheln} Kacheln mit Buchstaben, Karte ohne Foto mit Pose und „${k.bst}“; ≤ 40 Flocken, Schrift ≥ ${Math.min(...alle.map(r => r.minSchrift))} px`);
  } catch (x) { probleme.push("d) " + String(x).slice(0, 200)); }
  finally { await browser.close(); }
  // e)
  const texte = ["render.mjs", "zahlen.mjs", "vorlage.html", "README.md"].map(f => fs.readFileSync(path.join(dir, f), "utf8"));
  const bsp = JSON.parse(fs.readFileSync(path.join(dir, "beispiel", "kinder.beispiel.json"), "utf8")).kinder;
  if (texte.some(t => /bruce/i.test(t)) || bsp.some(x => !/^Kind [A-O]$/.test(x.anzeige_name))) probleme.push("e) „Bruce“ oder Name im Werkzeug/Beispiel");
  else zeilen.push("e) kein „Bruce“, Beispiel nur „Kind A“ …");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
