#!/usr/bin/env node
/* Weihnachtsfeier-Sonderkarte 2026 (Auftrag doku/auftrag-weihnachtskarte/auftrag.md, Fassung 2, Charles 06.12.2026)
   Erzeugt je Kind ein Standbild und einen Clip (1080 × 1512 px): karte-a.png/.mp4 … karte-o.png/.mp4 (ohne G).
   Effekte (Charles 06.12.): Cracked Ice, Glitzer, Lichtstreif, rieselnder Schnee, sanfte 3D-Drehung; 6 s, nahtlose Schleife.

   Datenschutz – das Repo ist öffentlich:
   - Vornamen kommen nur zur Laufzeit aus der Datenbank und stehen nie in einer Datei. Dateinamen tragen nur den
     Buchstaben aus kader.alias. Die Seite wird im Speicher gebaut (Playwright route), nichts landet als HTML auf der Platte.
   - Ausgabe in einen per .gitignore ausgeschlossenen Ordner (Vorgabe: export-weihnachtskarten/).
   - Ein Foto wird nur verwendet, wenn foto_consent.intern UND foto_consent.video gesetzt sind. Sonst – und wenn kein
     Foto vorliegt – die Maskottchen-Pose mit Weihnachtsmütze. Ein „Foto fehlt“-Hinweis steht nie auf der Karte.
   - Keine Bewertungswerte, keine Zahlen außer der Trikotnummer, keine Seltenheitsstufen: alle Karten sind gleich.
     Die drei Stärken (Kabinen-Muster) stehen auf keiner Karte – sie waren nur bei zwei Kindern hinterlegt (Charles 06.12.).

   Aufruf:
     node tools/weihnachtskarten.mjs [--fotos <ordner>] [--aus <ordner>] [--nur A,B] [--sekunden 6] [--fps 30] [--ohne-video] [--alpha]
   --fotos: Ordner mit Fotos je Buchstabe (a.jpg, b.png …), z. B. aus dem Storage geladen. Liegt außerhalb des Repos
            oder in einem ignorierten Ordner. Ohne --fotos entstehen alle Karten mit Maskottchen.
   Datenbank: Supabase-Management-API (SQL). In der Cloud-Sitzung setzt der Proxy die Anmeldung; sonst
              SUPABASE_ACCESS_TOKEN in der Umgebung. */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync, spawn } from "node:child_process";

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

/* Keine Position und keine Rolle auf der Karte (Charles 06.12.2026: „Wir nehmen die Positionen bzw. Rolle aus den Karten
   und dem Video.“) – nur Name und Trikotnummer. */
const datei = p => "data:" + ({ ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" }[extname(p).toLowerCase()] || "application/octet-stream")
  + ";base64," + readFileSync(p).toString("base64");
function fotoFuer(buchstabe) {
  if (!FOTOS) return null;
  for (const e of [".jpg", ".jpeg", ".png", ".webp"]) { const p = join(FOTOS, buchstabe.toLowerCase() + e); if (existsSync(p)) return p; }
  return null;
}
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ═══ Animierte Fassung (Charles 06.12.: „super speziell, Schnee rieselt, etwas glitzert, Cracked Ice, die Karte dreht sich“) ═══
   Alles hängt an EINER Zeitvariablen t (Sekunden) und ist periodisch mit DAUER – der Clip läuft nahtlos in Schleife.
   setT(t) zeichnet ein Bild; das Skript macht daraus Bild für Bild ein MP4 (ffmpeg). Kein Zufall zur Laufzeit:
   ein fester Startwert je Buchstabe, damit jeder Lauf dieselbe Karte liefert. */
const DAUER = Number(arg("--sekunden", 6)), FPS = Number(arg("--fps", 30));
const MIT_VIDEO = !process.argv.includes("--ohne-video");
/* --alpha: zusätzlich karte-<b>.mov mit durchsichtigem Hintergrund (nur Karte, Glitzer, Lichtstreif; ohne Nachthimmel und
   Schnee), damit das Weihnachtsvideo die bewegte Karte über seinen eigenen Hintergrund legen kann. */
const MIT_ALPHA = process.argv.includes("--alpha");

function kartenHtml(k, bilder) {
  const motiv = k.foto
    ? `<div class="foto" style="background-image:url('${k.foto}')"></div>`
    : `<div class="winter"></div><img class="maskottchen" src="${bilder.pose}" alt="">`;
  const saat = k.alias.charCodeAt(0) * 7919;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<link rel="stylesheet" href="/vendor/inter.css"><link rel="stylesheet" href="/vendor/barlow.css">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:${BREITE}px;height:${HOEHE}px;overflow:hidden;background:#050b1a;font-family:'Inter',system-ui,sans-serif}
#buehne{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#16305e 0%,#0a1630 55%,#040814 100%)}
#bokeh,#schnee{position:absolute;inset:0;width:${BREITE}px;height:${HOEHE}px}
#schnee{z-index:20;pointer-events:none}
#halter{position:absolute;left:50%;top:50%;width:920px;height:1288px;margin:-644px 0 0 -460px;perspective:2200px;z-index:10}
#karte{position:absolute;inset:0;border-radius:48px;overflow:hidden;transform-style:preserve-3d;
  box-shadow:0 40px 90px rgba(0,0,0,.45),0 0 0 2px rgba(255,230,150,.6),inset 0 0 60px rgba(200,240,255,.18);backdrop-filter:blur(1.5px)}
#eis{position:absolute;inset:0;width:920px;height:1288px}
.gold{position:absolute;inset:18px;border:5px solid #e8c25a;border-radius:32px;z-index:6;box-shadow:inset 0 0 0 2px rgba(255,240,190,.55),0 0 18px rgba(255,215,120,.45)}
.bild{position:absolute;left:60px;right:60px;top:190px;height:690px;border-radius:20px;overflow:hidden;background:#0b3d22;z-index:2;
  box-shadow:0 0 0 4px rgba(232,194,90,.9),0 10px 30px rgba(0,0,0,.45)}
.foto{position:absolute;inset:0;background-size:cover;background-position:center 22%}
.winter{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 35%,#e0f2fe 0%,#bae6fd 40%,#7dd3fc 75%,#38bdf8 100%)}
.maskottchen{position:absolute;left:50%;top:26px;height:670px;transform:translateX(-50%)}
.band{position:absolute;left:60px;right:60px;top:56px;height:112px;display:flex;align-items:center;gap:18px;padding:0 24px;z-index:4;
  background:linear-gradient(90deg,rgba(4,40,22,.66),rgba(10,61,34,.5) 50%,rgba(4,40,22,.66));border-radius:20px;border:4px solid #e8c25a;backdrop-filter:blur(2px)}
.wappen{width:86px;height:86px;object-fit:contain}
.bandtext{flex:1;text-align:center;font-family:'Barlow Condensed','Inter',sans-serif;font-weight:800;font-size:72px;line-height:1;white-space:nowrap;
  background:linear-gradient(180deg,#fff7d1 0%,#f5d77a 45%,#c9972b 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 3px 0 rgba(0,0,0,.45))}
.unten{position:absolute;left:60px;right:60px;top:902px;bottom:60px;padding:18px 200px 18px 34px;display:flex;flex-direction:column;justify-content:center;z-index:4;
  background:linear-gradient(180deg,rgba(4,40,22,.62),rgba(6,48,27,.74));border-radius:20px;border:4px solid #e8c25a;backdrop-filter:blur(3px)}
.namezeile{display:flex;align-items:center;gap:20px}
.name{flex:1;font-family:'Barlow Condensed','Inter',sans-serif;font-weight:800;font-size:132px;line-height:.95;color:#fff;white-space:nowrap;overflow:hidden;
  text-shadow:0 4px 0 rgba(0,0,0,.4),0 0 24px rgba(180,230,255,.35)}
.nr{flex:0 0 auto;min-width:128px;height:128px;padding:0 14px;border-radius:64px;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 35% 30%,#fff3c4,#e8c25a 45%,#a8761c);color:#0b3d22;border:4px solid #fff;
  font-family:'Barlow Condensed','Inter',sans-serif;font-weight:800;font-size:90px;line-height:1}
.emblem{position:absolute;right:22px;bottom:22px;width:168px;height:168px;border-radius:50%;z-index:7;overflow:hidden;
  background:radial-gradient(circle at 40% 30%,#1f7a4a,#0b3d22);border:5px solid #e8c25a;display:flex;align-items:flex-end;justify-content:center}
.emblem img{height:156px;margin-bottom:-6px}
#glanz{position:absolute;inset:0;width:920px;height:1288px;z-index:8;pointer-events:none;mix-blend-mode:screen}
</style></head><body>
<div id="buehne"><canvas id="bokeh" width="${BREITE}" height="${HOEHE}"></canvas><canvas id="schneehinten" width="${BREITE}" height="${HOEHE}" style="position:absolute;inset:0"></canvas></div>
<div id="halter"><div id="karte">
  <canvas id="eis" width="920" height="1288"></canvas>
  <div class="bild">${motiv}</div>
  <div class="band"><img class="wappen" src="${bilder.wappen}" alt=""><div class="bandtext">Weihnachtsfeier 2026</div></div>
  <div class="unten"><div class="namezeile"><div class="name">${esc(k.name)}</div><div class="nr">${esc(k.nr ?? "")}</div></div>
  </div>
  <div class="emblem"><img src="${bilder.emblem}" alt=""></div>
  <div class="gold"></div>
  <canvas id="glanz" width="920" height="1288"></canvas>
</div></div>
<canvas id="schnee" width="${BREITE}" height="${HOEHE}"></canvas>
<script>
const D=${DAUER}, TAU=Math.PI*2;
let s=${saat}; const zuf=()=>{ s=(s*16807)%2147483647; return (s-1)/2147483646; };
/* Cracked Ice: Rechteck rekursiv an schrägen Linien teilen – das gibt splittrige Scherben wie bei Refractor-Karten */
function teilen(poly,tiefe,out){
  if(tiefe===0||poly.length<3){ out.push(poly); return; }
  let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9; poly.forEach(([x,y])=>{minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y);});
  const cx=minx+(maxx-minx)*(0.3+zuf()*0.4), cy=miny+(maxy-miny)*(0.3+zuf()*0.4), w=zuf()*Math.PI, nx=Math.cos(w), ny=Math.sin(w);
  const a=[],b=[]; for(let i=0;i<poly.length;i++){ const p=poly[i],q=poly[(i+1)%poly.length], dp=(p[0]-cx)*nx+(p[1]-cy)*ny, dq=(q[0]-cx)*nx+(q[1]-cy)*ny;
    (dp>=0?a:b).push(p); if(dp*dq<0){ const r=dp/(dp-dq), m=[p[0]+(q[0]-p[0])*r,p[1]+(q[1]-p[1])*r]; a.push(m); b.push(m); } }
  teilen(a,tiefe-1,out); teilen(b,tiefe-1,out);
}
let scherben=[]; teilen([[0,0],[920,0],[920,1288],[0,1288]],8,scherben); scherben=scherben.filter(p=>p.length>=3);
scherben.forEach(p=>{ p.ph=zuf()*TAU; p.ton=zuf(); p.cx=p.reduce((a,q)=>a+q[0],0)/p.length; p.cy=p.reduce((a,q)=>a+q[1],0)/p.length; });
const funken=Array.from({length:110},()=>({x:zuf()*920,y:zuf()*1288,ph:zuf()*TAU,f:1+Math.floor(zuf()*3),g:4+zuf()*10}));
const flocken=Array.from({length:220},()=>({x:zuf()*${BREITE},y:zuf()*${HOEHE},r:2.5+zuf()*zuf()*11,v:1+Math.floor(zuf()*2),ph:zuf()*TAU,amp:6+zuf()*22}));
const flockenHinten=Array.from({length:160},()=>({x:zuf()*${BREITE},y:zuf()*${HOEHE},r:1.5+zuf()*4,v:1,ph:zuf()*TAU,amp:4+zuf()*12}));
const lichter=Array.from({length:34},()=>({x:zuf()*${BREITE},y:zuf()*${HOEHE},r:30+zuf()*90,ph:zuf()*TAU,h:[45,200,140,0][Math.floor(zuf()*4)]}));
function stern(c,x,y,g,o){ c.save(); c.globalAlpha=o; c.translate(x,y); const gr=c.createRadialGradient(0,0,0,0,0,g*1.6);
  gr.addColorStop(0,"rgba(255,255,255,1)"); gr.addColorStop(.25,"rgba(255,240,200,.8)"); gr.addColorStop(1,"rgba(255,220,150,0)");
  c.fillStyle=gr; c.beginPath(); c.arc(0,0,g*1.6,0,TAU); c.fill();
  c.fillStyle="#fff"; c.beginPath(); c.moveTo(0,-g*2.2); c.lineTo(g*.22,0); c.lineTo(0,g*2.2); c.lineTo(-g*.22,0); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-g*2.2,0); c.lineTo(0,g*.22); c.lineTo(g*2.2,0); c.lineTo(0,-g*.22); c.closePath(); c.fill(); c.restore(); }
function setT(t){
  const u=t/D*TAU;                         // eine volle Periode je Clip
  // Drehung: sanft hin und her, dazu ein leichtes Kippen
  const ry=Math.sin(u)*14, rx=Math.sin(u*2+0.6)*4, rz=Math.sin(u)*1.2;
  document.getElementById("karte").style.transform="rotateY("+ry.toFixed(3)+"deg) rotateX("+rx.toFixed(3)+"deg) rotateZ("+rz.toFixed(3)+"deg)";
  // Hintergrund-Lichter
  const b=document.getElementById("bokeh").getContext("2d"); b.clearRect(0,0,${BREITE},${HOEHE});
  lichter.forEach(l=>{ const o=.16+.10*Math.sin(u*2+l.ph); const g=b.createRadialGradient(l.x,l.y,0,l.x,l.y,l.r);
    g.addColorStop(0,"hsla("+l.h+",90%,70%,"+o+")"); g.addColorStop(1,"hsla("+l.h+",90%,70%,0)"); b.fillStyle=g; b.beginPath(); b.arc(l.x,l.y,l.r,0,TAU); b.fill(); });
  const sh=document.getElementById("schneehinten").getContext("2d"); sh.clearRect(0,0,${BREITE},${HOEHE}); sh.fillStyle="rgba(255,255,255,.7)";
  flockenHinten.forEach(f=>{ const y=(f.y+(t/D)*${HOEHE})%${HOEHE}, x=f.x+Math.sin(u+f.ph)*f.amp; sh.beginPath(); sh.arc(x,y,f.r,0,TAU); sh.fill(); });
  // Cracked Ice: jede Scherbe schimmert in Eis-, Grün- und Goldtönen, der Schimmer wandert mit der Drehung
  const e=document.getElementById("eis").getContext("2d"); e.clearRect(0,0,920,1288);
  const bg=e.createLinearGradient(0,0,920,1288); bg.addColorStop(0,"rgba(13,74,44,.45)"); bg.addColorStop(.5,"rgba(18,107,62,.35)"); bg.addColorStop(1,"rgba(10,58,34,.45)"); e.fillStyle=bg; e.fillRect(0,0,920,1288);
  const lx=460+Math.sin(u)*520, ly=640+Math.cos(u)*260;
  scherben.forEach(p=>{
    const d=Math.hypot(p.cx-lx,p.cy-ly), nah=Math.max(0,1-d/700);
    const welle=.5+.5*Math.sin(u*2+p.ph+(p.cx+p.cy)/240);
    const h=p.ton<.6?135+welle*35:(p.ton<.88?175+welle*25:44+welle*8);   // Tannengrün → Eisblau, wenige goldene Scherben
    const l=30+welle*22+nah*40, a=.42+nah*.33;   // leicht transparent (Charles 06.12.)
    e.beginPath(); p.forEach(([x,y],i)=>i?e.lineTo(x,y):e.moveTo(x,y)); e.closePath();
    const g=e.createLinearGradient(p[0][0],p[0][1],p.cx,p.cy);
    g.addColorStop(0,"hsla("+h+",70%,"+Math.min(92,l+18)+"%,"+a+")"); g.addColorStop(1,"hsla("+Math.min(205,h+18)+",65%,"+l+"%,"+a+")");
    e.fillStyle=g; e.fill();
    e.strokeStyle="rgba(235,250,255,"+(.25+nah*.55)+")"; e.lineWidth=1.2+nah*1.6; e.stroke();
  });
  // Glanz: Lichtstreif über die Karte und funkelnder Glitzer
  const c=document.getElementById("glanz").getContext("2d"); c.clearRect(0,0,920,1288);
  const sx=-700+((t/D)%1)*2600;            // Streif läuft einmal je Clip über die Karte
  const sg=c.createLinearGradient(sx-260,0,sx+260,520);
  sg.addColorStop(0,"rgba(255,255,255,0)"); sg.addColorStop(.45,"rgba(255,255,255,.10)"); sg.addColorStop(.5,"rgba(255,250,230,.32)"); sg.addColorStop(.55,"rgba(255,255,255,.10)"); sg.addColorStop(1,"rgba(255,255,255,0)");
  c.save(); c.translate(0,0); c.fillStyle=sg; c.fillRect(0,0,920,1288); c.restore();
  funken.forEach(f=>{ const o=Math.pow(Math.max(0,Math.sin(u*f.f+f.ph)),8); if(o>.02) stern(c,f.x,f.y,f.g,o); });
  // Schnee vor der Karte: fällt und pendelt, nach einem Clip wieder an derselben Stelle
  const n=document.getElementById("schnee").getContext("2d"); n.clearRect(0,0,${BREITE},${HOEHE});
  flocken.forEach(f=>{ const y=(f.y+(t/D)*f.v*${HOEHE})%${HOEHE}, x=f.x+Math.sin(u*f.v+f.ph)*f.amp;
    const g=n.createRadialGradient(x,y,0,x,y,f.r); g.addColorStop(0,"rgba(255,255,255,.95)"); g.addColorStop(1,"rgba(255,255,255,0)");
    n.fillStyle=g; n.beginPath(); n.arc(x,y,f.r,0,TAU); n.fill(); });
}
window.setT=setT; setT(0);
</script></body></html>`;
}

const kinder = await sql(`select k.alias, k.name, k.nr, k.tw,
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
  await page.evaluate(async () => { await Promise.all(["700 68px Inter", "800 132px 'Barlow Condensed'", "800 72px 'Barlow Condensed'"].map(f => document.fonts.load(f, "Äg9"))); await document.fonts.ready; });
  /* Der Name darf nicht abgeschnitten werden: bei langen Namen die Schrift verkleinern, nie unter 5 % der Kartenhöhe */
  await page.evaluate(() => { const n = document.querySelector(".name"); let s = 132; while (n.scrollWidth > n.clientWidth && s > 70) { s -= 4; n.style.fontSize = s + "px"; } });
  const b = k.alias.toLowerCase();
  // Standbild: Karte gerade (t = 0), mit Glitzer und Schnee
  await page.evaluate(t => window.setT(t), DAUER * 0.5);
  await page.screenshot({ path: join(AUS, `karte-${b}.png`) });
  if (MIT_VIDEO) {
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium", "-movflags", "+faststart", join(AUS, `karte-${b}.mp4`)]);
    const fertig = new Promise((ok, fehl) => ff.on("close", c => c === 0 ? ok() : fehl(new Error("ffmpeg " + c))));
    for (let i = 0; i < DAUER * FPS; i++) {
      await page.evaluate(t => window.setT(t), i / FPS);
      const png = await page.screenshot({ type: "png" });
      if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once("drain", r));
    }
    ff.stdin.end(); await fertig;
  }
  if (MIT_ALPHA) {
    await page.evaluate(() => { for (const id of ["buehne", "schnee"]) document.getElementById(id).style.display = "none";
      document.documentElement.style.background = document.body.style.background = "transparent"; });
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
      "-c:v", "png", "-pix_fmt", "rgba", join(AUS, `karte-${b}.mov`)]);
    const fertig = new Promise((ok, fehl) => ff.on("close", c => c === 0 ? ok() : fehl(new Error("ffmpeg " + c))));
    for (let i = 0; i < DAUER * FPS; i++) {
      await page.evaluate(t => window.setT(t), i / FPS);
      const png = await page.screenshot({ type: "png", omitBackground: true });
      if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once("drain", r));
    }
    ff.stdin.end(); await fertig;
  }
  bericht.push({ buchstabe: k.alias, motiv: k.foto ? "Foto" : "Maskottchen", foto_vorhanden: !!fp, freigabe: frei, video: MIT_VIDEO });
}
await browser.close();
writeFileSync(join(AUS, "bericht.json"), JSON.stringify(bericht, null, 2));   // nur Buchstaben, keine Namen
console.table(bericht);
