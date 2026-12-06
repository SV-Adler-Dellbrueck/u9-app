#!/usr/bin/env node
/* Weihnachtsfeier-Sonderkarte 2026 (Auftrag doku/auftrag-weihnachtskarte/auftrag.md, Fassung 2, Charles 06.12.2026)
   Erzeugt je Kind eine PNG 1080 × 1512 px: karte-a.png … karte-o.png (ohne G).

   Datenschutz – das Repo ist öffentlich:
   - Vornamen kommen nur zur Laufzeit aus der Datenbank und stehen nie in einer Datei. Dateinamen tragen nur den
     Buchstaben aus kader.alias. Die Seite wird im Speicher gebaut (Playwright route), nichts landet als HTML auf der Platte.
   - Ausgabe in einen per .gitignore ausgeschlossenen Ordner (Vorgabe: export-weihnachtskarten/).
   - Ein Foto wird nur verwendet, wenn foto_consent.intern UND foto_consent.video gesetzt sind. Sonst – und wenn kein
     Foto vorliegt – die Maskottchen-Pose mit Weihnachtsmütze. Ein „Foto fehlt“-Hinweis steht nie auf der Karte.
   - Keine Bewertungswerte, keine Zahlen außer der Trikotnummer, keine Seltenheitsstufen: alle Karten sind gleich.
     Die drei Stärken (Kabinen-Muster) stehen auf keiner Karte – sie waren nur bei zwei Kindern hinterlegt (Charles 06.12.).

   Aufruf:
     node tools/weihnachtskarten.mjs [--fotos <ordner>] [--aus <ordner>] [--nur A,B]
   --fotos: Ordner mit Fotos je Buchstabe (a.jpg, b.png …), z. B. aus dem Storage geladen. Liegt außerhalb des Repos
            oder in einem ignorierten Ordner. Ohne --fotos entstehen alle Karten mit Maskottchen.
   Datenbank: Supabase-Management-API (SQL). In der Cloud-Sitzung setzt der Proxy die Anmeldung; sonst
              SUPABASE_ACCESS_TOKEN in der Umgebung. */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const REF = "wgbcibqcqidudoksfkcv";
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const AUS = arg("--aus", join(REPO, "export-weihnachtskarten"));
const FOTOS = arg("--fotos", null);
const NUR = (arg("--nur", "") || "").split(",").map(s => s.trim().toUpperCase()).filter(Boolean);
const BREITE = 1080, HOEHE = 1512;

/* curl statt fetch: in der Cloud-Sitzung setzt nur der Proxy für curl die Anmeldung */
async function sql(query) {
  const kopf = ["-H", "Content-Type: application/json"];
  if (process.env.SUPABASE_ACCESS_TOKEN) kopf.push("-H", "Authorization: Bearer " + process.env.SUPABASE_ACCESS_TOKEN);
  const out = execFileSync("curl", ["-sS", "-X", "POST", `https://api.supabase.com/v1/projects/${REF}/database/query`, ...kopf, "-d", "@-"],
    { input: JSON.stringify({ query }), maxBuffer: 1 << 24 }).toString();
  return JSON.parse(out);
}

const ROLLE = { aufpasser: "🛡️ Aufpasser", jaeger: "🎯 Jäger", flitzer_links: "⚡ Flitzer links", flitzer_rechts: "⚡ Flitzer rechts",
  flitzer: "⚡ Flitzer", torwart: "🧤 Torwart", alle: "🦅 Überall dabei", alle_ausser_tw: "🦅 Überall im Feld" };
function rolle(k) {
  const fp = String(k.fp || "").trim().toLowerCase();
  if (ROLLE[fp]) return ROLLE[fp];
  return k.tw ? "🧤 Torwart" : "🦅 Adler U9";
}
const datei = p => "data:" + ({ ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" }[extname(p).toLowerCase()] || "application/octet-stream")
  + ";base64," + readFileSync(p).toString("base64");
function fotoFuer(buchstabe) {
  if (!FOTOS) return null;
  for (const e of [".jpg", ".jpeg", ".png", ".webp"]) { const p = join(FOTOS, buchstabe.toLowerCase() + e); if (existsSync(p)) return p; }
  return null;
}
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* Eine Schneeflocke als SVG (ruhig, sechs Arme) */
const flocke = (x, y, s, o) => `<svg class="fl" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;opacity:${o}" viewBox="-50 -50 100 100">
  <g stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none">${[0, 60, 120].map(a => `<g transform="rotate(${a})"><line x1="0" y1="-44" x2="0" y2="44"/>
  <path d="M-12 -32 L0 -20 L12 -32 M-12 32 L0 20 L12 32"/></g>`).join("")}</g></svg>`;

function kartenHtml(k, bilder) {
  const motiv = k.foto
    ? `<div class="foto" style="background-image:url('${k.foto}')"></div>`
    : `<div class="winter"></div>
       <img class="maskottchen" src="${bilder.pose}" alt="">`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<link rel="stylesheet" href="/vendor/inter.css"><link rel="stylesheet" href="/vendor/barlow.css">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:${BREITE}px;height:${HOEHE}px;background:transparent}
.karte{position:relative;width:${BREITE}px;height:${HOEHE}px;border-radius:56px;overflow:hidden;
  background:linear-gradient(160deg,#0f5132 0%,#14532d 55%,#0b3d22 100%);font-family:'Inter',system-ui,sans-serif}
.gold{position:absolute;inset:26px;border:6px solid #d4af37;border-radius:38px;pointer-events:none;z-index:5;box-shadow:inset 0 0 0 3px rgba(255,236,170,.35)}
.bild{position:absolute;left:46px;right:46px;top:200px;height:850px;border-radius:24px;overflow:hidden;background:#0b3d22}
.foto{position:absolute;inset:0;background-size:cover;background-position:center 22%}
.winter{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 35%,#e0f2fe 0%,#bae6fd 40%,#7dd3fc 75%,#38bdf8 100%)}
.maskottchen{position:absolute;left:50%;top:30px;height:790px;transform:translateX(-50%);filter:drop-shadow(0 18px 28px rgba(0,0,0,.25))}
.fl{position:absolute;z-index:6}
.band{position:absolute;left:46px;right:46px;top:46px;height:136px;display:flex;align-items:center;gap:22px;padding:0 28px;
  background:linear-gradient(90deg,#062c18,#0b3d22 50%,#062c18);border-radius:24px;border:4px solid #d4af37;z-index:4}
.wappen{width:100px;height:100px;object-fit:contain;flex:0 0 auto}
.bandtext{flex:1;font-family:'Barlow Condensed','Inter',sans-serif;font-weight:800;font-size:84px;line-height:1;color:#fde68a;letter-spacing:1px;
  text-shadow:0 3px 0 rgba(0,0,0,.35);white-space:nowrap;text-align:center}
.unten{position:absolute;left:46px;right:46px;bottom:46px;top:1066px;padding:22px 236px 30px 40px;display:flex;flex-direction:column;justify-content:center;z-index:3}
.namezeile{display:flex;align-items:flex-end;gap:24px}
.name{flex:1;font-family:'Barlow Condensed','Inter',sans-serif;font-weight:800;font-size:150px;line-height:.95;color:#fff;
  text-shadow:0 4px 0 rgba(0,0,0,.35);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nr{flex:0 0 auto;min-width:150px;height:150px;padding:0 18px;border-radius:75px;background:#d4af37;color:#14532d;display:flex;align-items:center;justify-content:center;
  font-family:'Barlow Condensed','Inter',sans-serif;font-weight:800;font-size:104px;line-height:1;border:5px solid #fff}
.rolle{margin-top:22px;font-weight:700;font-size:78px;line-height:1.05;color:#fde68a}
.emblem{position:absolute;right:30px;bottom:30px;width:190px;height:190px;border-radius:50%;background:#14532d;border:6px solid #d4af37;z-index:7;
  display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.emblem img{height:176px;margin-bottom:-6px}
</style></head><body><div class="karte">
  <div class="bild">${motiv}</div>
  <div class="band"><img class="wappen" src="${bilder.wappen}" alt=""><div class="bandtext">Weihnachtsfeier 2026</div></div>
  <div class="unten">
    <div class="namezeile"><div class="name">${esc(k.name)}</div><div class="nr">${esc(k.nr ?? "")}</div></div>
    <div class="rolle">${esc(rolle(k))}</div>
  </div>
  ${flocke(62, 214, 58, .85)}${flocke(960, 214, 58, .85)}
  <div class="emblem"><img src="${bilder.emblem}" alt=""></div>
  <div class="gold"></div>
</div></body></html>`;
}

const kinder = await sql(`select k.alias, k.name, k.nr, k.tw, f.lieblingsposition fp,
  coalesce(c.intern,false) intern, coalesce(c.video,false) video
  from public.kader k left join public.kind_fanfacts f on f.spieler_id=k.id left join public.foto_consent c on c.spieler_id=k.id
  where k.aktiv and k.alias ~ '^[A-O]$' and k.alias<>'G' order by k.alias`);
if (!Array.isArray(kinder)) throw new Error("Keine Daten");
const M = join(REPO, "Maskottchen/varianten");
const bilder = {
  pose: datei(join(M, "adler_jubelt-ball_weihnachtsmuetze/adler_jubelt-ball_weihnachtsmuetze_gross.png")),
  emblem: datei(join(M, "adler_winkt_weihnachtsmuetze/adler_winkt_weihnachtsmuetze_mittel.png")),
  wappen: datei(join(REPO, "logo.png"))
};
mkdirSync(AUS, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: BREITE, height: HOEHE }, deviceScaleFactor: 1 });
let aktuell = "";
await page.route("http://karte.local/**", async (route) => {
  const u = new URL(route.request().url());
  if (u.pathname === "/") return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: aktuell });
  const p = join(REPO, decodeURIComponent(u.pathname));
  if (!p.startsWith(REPO) || !existsSync(p)) return route.fulfill({ status: 404, body: "" });
  return route.fulfill({ status: 200, body: readFileSync(p), contentType: p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : undefined });
});
const bericht = [];
for (const k of kinder) {
  if (NUR.length && !NUR.includes(k.alias)) continue;
  const fp = fotoFuer(k.alias), frei = k.intern && k.video;
  k.foto = (fp && frei) ? datei(fp) : null;
  aktuell = kartenHtml(k, bilder);
  await page.goto("http://karte.local/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  /* Der Name darf nicht abgeschnitten werden: bei langen Namen die Schrift verkleinern, nie unter 5 % der Höhe */
  await page.evaluate(() => { const n = document.querySelector(".name"); let s = 150; while (n.scrollWidth > n.clientWidth && s > 80) { s -= 4; n.style.fontSize = s + "px"; } });
  const ziel = join(AUS, `karte-${k.alias.toLowerCase()}.png`);
  await page.screenshot({ path: ziel, omitBackground: true });
  bericht.push({ buchstabe: k.alias, motiv: k.foto ? "Foto" : "Maskottchen", foto_vorhanden: !!fp, freigabe: frei });
}
await browser.close();
writeFileSync(join(AUS, "bericht.json"), JSON.stringify(bericht, null, 2));   // nur Buchstaben, keine Namen
console.table(bericht);
