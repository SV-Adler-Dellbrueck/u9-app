#!/usr/bin/env node
/* Weihnachtsvideo U9 I – Render-Skript (Auftrag doku/auftrag-weihnachtsvideo/auftrag.md).
 *
 * Eingabe (lokal, nie einchecken – der Ordner steht in .gitignore):
 *   weihnachtsvideo/kinder.json        je Kind: kuerzel, anzeige_name, rolle, formation, foto, text, reihenfolge, einverstanden
 *   weihnachtsvideo/elternvideo-fotos/ das ausgepackte ZIP aus der App („🎬 Fotos fürs Elternvideo laden“, nur Trainer):
 *                                      eltern/<id>.jpg, profil/Kind-<Buchstabe>.jpg, liste.json. Verwendet wird nur,
 *                                      was liste.json aufführt – die App packt nur Fotos mit Video-Freigabe ein.
 *   weihnachtsvideo/fotos/<foto>       ältere Fotos, wenn kinder.json „foto“ nennt (sonst profil/Kind-<kuerzel>.jpg)
 *   weihnachtsvideo/zahlen.json        aus tools/weihnachtsvideo/zahlen.mjs (App-Datenbank, mit Abrufdatum und Abgleich)
 *   weihnachtsvideo/audio/             audio_intro.mp3, eltern-dank.mp3, eltern-zahlen.mp3, eltern-wuensche.mp3, uebergang.mp3,
 *                                      audio_<kuerzel>.mp3, audio_ausblick.mp3, namen.mp3 (Schluss „Wie soll der Adler heißen?“)
 *   weihnachtsvideo/karten/            karte-a.png … karte-o.png aus tools/weihnachtskarten.mjs (Modus „sonderkarte“)
 * Ausgabe:
 *   weihnachtsvideo/ausgabe/szenen/*.mp4   eine Datei je Szene (Neurendern einer Szene lässt die anderen unberührt)
 *   weihnachtsvideo/ausgabe/teil1.mp4, teil2.mp4, gesamt.mp4, elternteil.mp4
 *   weihnachtsvideo/ausgabe/einzelclips/Kind-<kuerzel>.mp4   je Kind ein Clip zum Weitergeben
 *
 * Aufruf:
 *   node tools/weihnachtsvideo/render.mjs              alles rendern
 *   node tools/weihnachtsvideo/render.mjs --nur A      nur die Karte von Kind A neu (danach Teile und Gesamtvideo neu zusammengesetzt)
 *   node tools/weihnachtsvideo/render.mjs --teil 2     nur die Szenen von Teil 2 neu
 *   node tools/weihnachtsvideo/render.mjs --nur eltern  nur den Elternteil (Dank, Zahlen, Wünsche, Übergang) neu
 *   node tools/weihnachtsvideo/render.mjs --karten sonderkarte|ohne|mit|auto   Weihnachtskarte, Adler-Pose oder Profilfoto (Standard auto:
 *                                      Weihnachtskarten, wenn für jedes Kind eine vorliegt, sonst ohne; früher:
 *                                                      „mit“ nur, wenn jedes Kind ein freigegebenes Foto hat)
 *   node tools/weihnachtsvideo/render.mjs --probe      Probelauf mit Platzhaltern (Kind A–C, Testton statt Stimme)
 *   node tools/weihnachtsvideo/render.mjs --probe --alle-fotos   Probelauf, in dem jedes Platzhalterkind ein Foto hat
 *   node tools/weihnachtsvideo/render.mjs --pruefen    nur prüfen und berichten, nichts rendern
 *
 * In Ausgaben und Meldungen stehen nur Kürzel, nie Namen (der Name erscheint nur im Bild des Videos).
 */
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HIER = path.dirname(fileURLToPath(import.meta.url));
/* Playwright wie im Prüfwerkzeug über require: so findet es auch eine global installierte Fassung. */
const { chromium } = createRequire(import.meta.url)("playwright");
const WURZEL = path.resolve(HIER, "..", "..");
const args = process.argv.slice(2);
const wert = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const PROBE = args.includes("--probe"), NUR_PRUEFEN = args.includes("--pruefen"), ALLE_FOTOS = args.includes("--alle-fotos");
const KARTEN = wert("--karten") || "auto";
if (!["mit", "ohne", "sonderkarte", "auto"].includes(KARTEN)) { console.error("--karten mit|ohne|sonderkarte|auto"); process.exit(2); }
const NUR = wert("--nur"), TEIL = wert("--teil");
const ORDNER = path.resolve(wert("--ordner") || path.join(WURZEL, "weihnachtsvideo"));
const AUSGABE = path.join(ORDNER, PROBE ? "probe-ausgabe" : "ausgabe"), SZENEN = path.join(AUSGABE, "szenen"), TMP = path.join(AUSGABE, ".arbeit");
const FOTOORDNER = PROBE ? path.join(TMP, "probe-fotos") : path.join(ORDNER, "elternvideo-fotos");
const FPS = 30, VOR = 1.5, NACH = 1.5, PAUSE_DAUER = 10;
const ELTERN_SEK = [150, 180], ELTERN_FOTOS = [6, 8];
const POSEN = ["praesentiert", "winkt", "jubelt-ball", "staunt", "fliegt"];
/* 06.12.2026 (Charles): Die Kindertexte haben 85–102 Wörter – so entschieden, nicht kürzen. Warnschwellen deshalb 85–105 Wörter
   und Karten bis 50 Sekunden (vorher 60–75 Wörter, 25–30 s). */
const WOERTER = [85, 105], KARTE_SEK = [25, 50];
const M = p => pathToFileURL(path.join(WURZEL, "Maskottchen", "varianten", `adler_${p}_weihnachtsmuetze`, `adler_${p}_weihnachtsmuetze_gross.png`)).href;
const RAHMEN = {
  intro:    { art: "intro", adler: M("fliegt"), ueber: "Rückblick", titel: "Unsere Hinrunde", unter: "Euer Adler fliegt einmal über den Platz" },
  ausblick: { art: "ausblick", adler: M("staunt"), ueber: "Ausblick", titel: "Auf in die Rückrunde", unter: "" },   // ohne Turniernamen (Charles 06.12.2026)
  /* 06.12.2026: Schluss – der Adler fragt nach seinem Namen; danach übernimmt das Portal am Beamer. Kein QR-Code, kein Kinderbild. */
  namen:    { art: "namen", adler: M("praesentiert"), ueber: "Zum Schluss", titel: "Wie soll der Adler heißen?", unter: "" },
  /* Elternteil: Dank, Zahlen, Wünsche, Übergang zu den Kinderkarten */
  eltern_dank:     { art: "eltern", adler: M("winkt"), ueber: "Liebe Eltern", titel: "Danke!", unter: "Fürs Fahren, Anfeuern, Trösten und Dasein" },
  eltern_zahlen:   { art: "zahlen", adler: M("staunt"), ueber: "Unsere Hinrunde", titel: "In Zahlen", unter: "" },
  eltern_wuensche: { art: "eltern", adler: M("praesentiert"), ueber: "Für die Rückrunde", titel: "Unsere Wünsche", unter: "Weiter mit Freude, Mut und Fairness" },
  uebergang:       { art: "uebergang", adler: M("fliegt"), ueber: "Und jetzt", titel: "Unsere Adler!", unter: "" }
};

const meldungen = [], warnungen = [];
const sag = x => { console.log(x); meldungen.push(x); };
const warn = x => { console.log("⚠ " + x); warnungen.push(x); };
const ff = (a, opt = {}) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...a], { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28, ...opt });
const dauer = f => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }));

/* ── Eingabe lesen und prüfen ─────────────────────────────────────────────── */
function kinderLesen() {
  const datei = PROBE ? path.join(HIER, "beispiel", "kinder.beispiel.json") : path.join(ORDNER, "kinder.json");
  if (!fs.existsSync(datei)) { console.error(`Eingabe fehlt: ${path.relative(WURZEL, datei)} (Vorlage: tools/weihnachtsvideo/beispiel/kinder.beispiel.json)`); process.exit(2); }
  const roh = JSON.parse(fs.readFileSync(datei, "utf8"));
  const liste = Array.isArray(roh) ? roh : roh.kinder || [];
  const ok = [];
  for (const k of liste) {
    if (!/^[A-O]$/.test(k.kuerzel || "")) { warn(`Eintrag ohne gültiges Kürzel (A–O) übersprungen`); continue; }
    if (k.einverstanden !== true) { sag(`Kind ${k.kuerzel}: kein Einverständnis – wird nicht gerendert`); continue; }
    if (!k.anzeige_name) { warn(`Kind ${k.kuerzel}: anzeige_name fehlt – übersprungen`); continue; }
    const w = String(k.text || "").trim().split(/\s+/).filter(Boolean).length;
    if (w < WOERTER[0] || w > WOERTER[1]) warn(`Kind ${k.kuerzel}: Text hat ${w} Wörter (vorgesehen ${WOERTER[0]}–${WOERTER[1]})`);
    ok.push(k);
  }
  ok.sort((a, b) => (a.reihenfolge ?? 99) - (b.reihenfolge ?? 99));
  return ok;
}

/* Testton für den Probelauf: rosa Rauschen, in Silben moduliert – klingt nach nichts, hat aber den Rhythmus einer Stimme. */
function probeTon(ziel, sek) {
  ff(["-f", "lavfi", "-i", `anoisesrc=d=${sek}:c=pink:a=0.25`, "-af", "volume='0.15+0.85*abs(sin(2*PI*2.6*t))*(0.55+0.45*sin(2*PI*0.37*t))':eval=frame,lowpass=f=2500", "-ar", "48000", ziel]);
}

/* Reihenfolge: Anflug, Elternteil (Dank, Zahlen, Wünsche), Übergang mit Collage – harter Schnitt auf die erste Kinderkarte –,
   Kinderkarten (ohne Pause dazwischen, Charles 06.12.2026: „Wir brauchen keine Pause.“), Ausblick, Schluss „Wie soll der Adler heißen?“ (namen.mp3). Das Video endet dort;
   der frühere Schlussdank entfällt (06.12.2026). */
function szenenListe(kinder) {
  const haelfte = Math.ceil(kinder.length / 2);
  const kSzene = (k, i) => ({ id: "kind_" + k.kuerzel, teil: i < haelfte ? 1 : 2, kind: k, audio: `audio_${k.kuerzel}.mp3` });
  const E = (id, audio) => ({ id, teil: 1, eltern: true, rahmen: RAHMEN[id], audio });
  return [
    { id: "intro", teil: 1, rahmen: RAHMEN.intro, audio: "audio_intro.mp3" },
    E("eltern_dank", "eltern-dank.mp3"), E("eltern_zahlen", "eltern-zahlen.mp3"), E("eltern_wuensche", "eltern-wuensche.mp3"), E("uebergang", "uebergang.mp3"),
    ...kinder.map(kSzene),
    { id: "ausblick", teil: 2, rahmen: RAHMEN.ausblick, audio: "audio_ausblick.mp3" },
    { id: "namen", teil: 2, rahmen: RAHMEN.namen, audio: "namen.mp3" }
  ];
}

/* ── Fotos: nur, was die App mit Freigabe eingepackt hat (liste.json im ZIP) ───────────────────────────────── */
function fotosLesen(ordner) {
  const leer = { eltern: [], profil: new Set(), ohneFreigabe: [] };
  const lf = path.join(ordner, "liste.json");
  if (!fs.existsSync(lf)) { warn(`${path.relative(WURZEL, ordner)}/liste.json fehlt – ohne Freigabeliste aus der App werden keine Fotos verwendet`); return leer; }
  const l = JSON.parse(fs.readFileSync(lf, "utf8"));
  const eltern = (l.eltern || []).map(e => path.join(ordner, "eltern", `${Number(e.id)}.jpg`)).filter(f => fs.existsSync(f));
  const profil = new Set((l.profil || []).filter(b => /^Kind-[A-O]$/.test(b) && fs.existsSync(path.join(ordner, "profil", b + ".jpg"))));
  const fremd = ["eltern", "profil"].flatMap(u => { const d = path.join(ordner, u); return fs.existsSync(d) ? fs.readdirSync(d).map(n => path.join(d, n)) : []; })
    .filter(f => !eltern.includes(f) && !profil.has(path.basename(f, ".jpg")));
  if (fremd.length) warn(`${fremd.length} Foto(s) im Ordner stehen nicht in liste.json – werden nicht verwendet`);
  if (l.mannschaftsfotos && l.mannschaftsfotos !== "dabei") sag(`Mannschaftsfotos: ${l.mannschaftsfotos}`);
  return { eltern, profil, ohneFreigabe: l.ohne_video_freigabe || [] };
}
/* Modus „sonderkarte“ (06.12.2026): die Weihnachtskarte (tools/weihnachtskarten.mjs) bildet die Kinderkarte – karten/karte-<kürzel>.png */
const KARTENORDNER = PROBE ? path.join(TMP, "probe-karten") : path.join(ORDNER, "karten");
const sonderkarte = k => { const f = path.join(KARTENORDNER, `karte-${k.kuerzel.toLowerCase()}.png`); return fs.existsSync(f) ? f : null; };
/* Bewegte Karte (Charles 06.12.2026: „sich etwas bewegen und funkeln, man soll das Cracked Ice erkennen“): karte-<kürzel>.mov mit
   durchsichtigem Hintergrund (tools/weihnachtskarten.mjs --alpha), 6-s-Schleife; ffmpeg legt sie über die Szene. */
/* Eine abgebrochene Ausgabe ergibt eine zu kurze Schleife – die Karte springt dann ständig zurück. Unter 5,9 s: Standbild und Warnung. */
const clipGeprueft = new Map();
const kartenClip = k => { const f = path.join(KARTENORDNER, `karte-${k.kuerzel.toLowerCase()}.mov`); if (!fs.existsSync(f)) return null;
  if (!clipGeprueft.has(f)) { const d = dauer(f); clipGeprueft.set(f, d >= 5.9); if (d < 5.9) warn(`Kind ${k.kuerzel}: Kartenschleife nur ${d.toFixed(1)} s (unvollständig) – Standbild statt Bewegung, Karte neu erzeugen`); }
  return clipGeprueft.get(f) ? f : null; };
/* HeyGen-Clips des sprechenden Adlers: adler/<szenen-id>.mp4 im Videoordner (nicht im Repo) */
const adlerClip = id => { const f = path.join(PROBE ? TMP : ORDNER, "adler", id + ".mp4"); return fs.existsSync(f) ? f : null; };
const kindFoto = (k, fotos) => fotos.profil.has("Kind-" + k.kuerzel) ? path.join(FOTOORDNER, "profil", `Kind-${k.kuerzel}.jpg`) : null;

/* ── Zahlen: aus zahlen.json (tools/weihnachtsvideo/zahlen.mjs), nie hartkodiert ────────────────────────────── */
function zahlenLesen() {
  const f = path.join(PROBE ? TMP : ORDNER, "zahlen.json");
  if (!fs.existsSync(f)) return { fehlt: `zahlen.json fehlt – erst node tools/weihnachtsvideo/zahlen.mjs` };
  const z = JSON.parse(fs.readFileSync(f, "utf8"));
  if (!Array.isArray(z.zahlen) || !z.zahlen.length || z.zahlen.some(x => !Number.isFinite(x.wert) || !x.label)) return { fehlt: "zahlen.json unvollständig" };
  if (!z.abgeglichen) return { ...z, fehlt: "Zahlen noch nicht mit Charles abgeglichen – danach node tools/weihnachtsvideo/zahlen.mjs --abgeglichen" };
  return z;
}
const datumDe = d => { const [j, m, t] = String(d).slice(0, 10).split("-"); return `${t}.${m}.${j}`; };

/* ── Ton vorbereiten: Lautheit angleichen, 1,5 s Ruhe davor und danach; Lautstärke je Bild für das Wippen ── */
function tonVorbereiten(sz, audioOrdner) {
  const aus = path.join(TMP, sz.id + ".wav");
  if (!sz.audio) { ff(["-f", "lavfi", "-i", `anullsrc=r=48000:cl=stereo`, "-t", String(PAUSE_DAUER), aus]); return { wav: aus, sek: PAUSE_DAUER, amp: [] }; }
  const quelle = path.join(audioOrdner, sz.audio);
  ff(["-i", quelle, "-af", `loudnorm=I=-16:TP=-1.5:LRA=11,adelay=${VOR * 1000}:all=1,apad=pad_dur=${NACH}`, "-ar", "48000", "-ac", "2", aus]);
  const sek = dauer(aus);
  const pcm = ff(["-i", aus, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]);
  const je = 8000 / FPS, n = Math.ceil(pcm.length / 2 / je), roh = [];
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.floor(i * je); j < Math.min(Math.floor((i + 1) * je), pcm.length / 2); j++) { const v = pcm.readInt16LE(j * 2) / 32768; s += v * v; c++; } roh.push(Math.sqrt(s / Math.max(1, c))); }
  const sortiert = roh.filter(x => x > 0.002).sort((a, b) => a - b), oben = sortiert[Math.floor(sortiert.length * 0.95)] || 1;
  let g = 0; const amp = roh.map(x => (g = g * 0.6 + Math.min(1, x / oben) * 0.4));
  return { wav: aus, sek, amp };
}

const KARTEN_POSEN = ["winkt", "jubelt-ball", "staunt", "fliegt"];
const posenFuer = (k, i) => KARTEN_POSEN.includes(k.pose) ? k.pose : KARTEN_POSEN[i % KARTEN_POSEN.length];
const buchstabe = k => String(k.buchstabe || k.anzeige_name || "?").trim().charAt(0).toUpperCase();
const url = f => pathToFileURL(f).href;

function szeneDaten(sz, ton, ctx) {
  const k = sz.kind;
  let szene;
  if (k) {
    const i = ctx.kinder.indexOf(k), f = kindFoto(k, ctx.fotos);
    /* Keine Rolle und keine Position (Charles 06.12.2026) – nur der Name neben der Karte. */
    szene = { art: "kind", name: k.anzeige_name, rolle: "", formation: "", ersatz: M("winkt"), adler: M("praesentiert") };
    if (ctx.modus === "sonderkarte" && sonderkarte(k)) { szene.sonderkarte = url(sonderkarte(k)); if (kartenClip(k)) szene.sonderclip = true; }
    else if (ctx.modus === "sonderkarte") warn(`Kind ${k.kuerzel}: keine Weihnachtskarte – die Karte zeigt den winkenden Adler`);
    else if (ctx.modus === "mit" && f) szene.foto = url(f);
    else if (ctx.modus === "mit") warn(`Kind ${k.kuerzel}: kein freigegebenes Foto – die Karte zeigt den winkenden Adler`);
    else { szene.pose = M(posenFuer(k, i)); szene.buchstabe = buchstabe(k); }
  } else {
    szene = { ...sz.rahmen };
    if (sz.id === "eltern_dank" || sz.id === "eltern_wuensche") {
      const h = Math.ceil(ctx.fotos.eltern.length / 2);
      szene.fotos = (sz.id === "eltern_dank" ? ctx.fotos.eltern.slice(0, h) : ctx.fotos.eltern.slice(h)).map(url);
    }
    if (sz.id === "eltern_zahlen") { szene.zahlen = ctx.zahlen.zahlen; szene.stand = PROBE ? "Probelauf – Platzhalterzahlen" : `Aus der App · ${datumDe(ctx.zahlen.zeitraum.von)} bis ${datumDe(ctx.zahlen.zeitraum.bis)}`; }
    if (sz.id === "uebergang") szene.kacheln = ctx.kinder.map((kk, i) => ctx.modus === "sonderkarte" && sonderkarte(kk) ? { karte: url(sonderkarte(kk)) }
      : ctx.modus === "mit" && kindFoto(kk, ctx.fotos) ? { foto: url(kindFoto(kk, ctx.fotos)) } : { pose: M(posenFuer(kk, i)), buchstabe: buchstabe(kk) });
  }
  szene.amp = ton.amp; szene.fps = FPS; szene.sek = ton.sek;
  if (adlerClip(sz.id)) szene.adlervideo = true;
  return szene;
}

async function szeneRendern(browser, sz, ton, ctx) {
  const ziel = path.join(SZENEN, sz.id + ".mp4");
  const k = sz.kind;
  const szene = szeneDaten(sz, ton, ctx);
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.addInitScript(s => { window.SZENE = s; }, szene);
  await page.goto(pathToFileURL(path.join(HIER, "vorlage.html")).href);
  await page.evaluate(() => einrichten());
  const bilder = Math.round(ton.sek * FPS);
  /* Die Karte liegt im Bild bei left 240/top 120 (571 × 800); der Clip (1080 × 1512, Karte 920 × 1288 mittig) wird auf 671 × 939
     verkleinert und bei 190/50 aufgelegt – dieselbe Lage wie das Standbild. Einblenden wie die Karte in den ersten 0,6 s. */
  const clip = szene.sonderclip && kartenClip(k);
  /* Sprechender Adler (Charles 06.12.2026: „Schnabel über HeyGen/ElevenLabs, der Adler darf sich auch mehr bewegen“): liegt
     adler/<szene>.mp4 (HeyGen, Adler vor reinem Grün, Bild um 16 % breiter und 8 % höher gepolstert) vor, bleibt der Adler der
     Vorlage unsichtbar, und ffmpeg stanzt das Video per Chromakey aus und legt es genau auf seinen Platz. Vor und nach der Stimme
     (VOR/NACH) steht das erste bzw. letzte Bild. */
  const adlerVideo = szene.adlervideo ? adlerClip(sz.id) : null;
  const eingaenge = [], filter = [];
  let basis = "[0:v]", nr = 2;
  if (clip) {
    eingaenge.push("-stream_loop", "-1", "-i", clip);
    filter.push(`[${nr}:v]scale=671:939,format=rgba,fade=t=in:st=0:d=0.6:alpha=1[k];${basis}[k]overlay=190:50:shortest=1[b${nr}]`);
    basis = `[b${nr}]`; nr++;
  }
  if (adlerVideo) {
    const r = await page.evaluate(() => { const q = document.getElementById("adler-in").getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
    const W = Math.round(r.w * 1.16 / 2) * 2, H = Math.round(r.h * 1.08 / 2) * 2, X = Math.round(r.x - r.w * 0.08), Y = Math.round(r.y - r.h * 0.04);
    eingaenge.push("-i", adlerVideo);
    filter.push(`[${nr}:v]fps=${FPS},scale=${W}:${H},chromakey=0x00FF00:0.22:0.06,despill=type=green,format=yuva420p,` +
      `tpad=start_duration=${VOR}:start_mode=clone:stop_duration=${NACH + 2}:stop_mode=clone[a];${basis}[a]overlay=${X}:${Y}:eof_action=repeat[b${nr}]`);
    basis = `[b${nr}]`; nr++;
  }
  const mitClip = filter.length ? [...eingaenge, "-filter_complex", filter.join(";"), "-map", basis, "-map", "1:a"] : [];
  const enc = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-", "-i", ton.wav, ...mitClip,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS), "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
    "-t", ton.sek.toFixed(3), "-movflags", "+faststart", ziel], { stdio: ["pipe", "inherit", "inherit"] });
  const fertig = new Promise((res, rej) => enc.on("close", c => c === 0 ? res() : rej(new Error("ffmpeg " + c))));
  for (let i = 0; i < bilder; i++) {
    await page.evaluate(t => zeigeZeit(t), i / FPS);
    const b = await page.screenshot({ type: "jpeg", quality: 92 });
    if (!enc.stdin.write(b)) await new Promise(r => enc.stdin.once("drain", r));
  }
  enc.stdin.end(); await fertig; await page.close();
  const sek = dauer(ziel);
  if (k && (sek < KARTE_SEK[0] || sek > KARTE_SEK[1])) warn(`Kind ${k.kuerzel}: Karte dauert ${sek.toFixed(1)} s (vorgesehen ${KARTE_SEK[0]}–${KARTE_SEK[1]} s)`);
  sag(`${sz.id}: ${sek.toFixed(1)} s`);
}

function zusammensetzen(szenen) {
  const verbinden = (liste, ziel) => {
    const fehlt = liste.filter(s => !fs.existsSync(path.join(SZENEN, s.id + ".mp4")));
    if (fehlt.length) { warn(`${path.basename(ziel)}: Szene fehlt (${fehlt.map(s => s.id).join(", ")}) – erst alles rendern`); return; }
    const txt = path.join(TMP, path.basename(ziel) + ".txt");
    fs.writeFileSync(txt, liste.map(s => `file '${path.join(SZENEN, s.id + ".mp4").replace(/'/g, "'\\''")}'`).join("\n"));
    ff(["-f", "concat", "-safe", "0", "-i", txt, "-c", "copy", "-movflags", "+faststart", ziel]);
    sag(`${path.basename(ziel)}: ${dauer(ziel).toFixed(1)} s`);
  };
  const t1 = szenen.filter(s => s.teil === 1), t2 = szenen.filter(s => s.teil === 2);
  verbinden(t1, path.join(AUSGABE, "teil1.mp4"));
  verbinden(t2, path.join(AUSGABE, "teil2.mp4"));
  verbinden([...t1, ...t2], path.join(AUSGABE, "gesamt.mp4"));
  const el = szenen.filter(s => s.eltern);
  verbinden(el, path.join(AUSGABE, "elternteil.mp4"));
  const elSek = el.every(s => fs.existsSync(path.join(SZENEN, s.id + ".mp4"))) ? el.reduce((a, s) => a + dauer(path.join(SZENEN, s.id + ".mp4")), 0) : null;
  if (elSek != null && (elSek < ELTERN_SEK[0] || elSek > ELTERN_SEK[1])) warn(`Elternteil dauert ${elSek.toFixed(0)} s (vorgesehen ${ELTERN_SEK[0]}–${ELTERN_SEK[1]} s)`);
  /* Einzelclips je Kind: dieselbe Datei wie die Szene, nur mit Kürzel benannt (zum Weitergeben an die Familie). */
  const clips = path.join(AUSGABE, "einzelclips"); fs.mkdirSync(clips, { recursive: true });
  let n = 0;
  for (const s of szenen.filter(x => x.kind)) { const q = path.join(SZENEN, s.id + ".mp4"); if (fs.existsSync(q)) { fs.copyFileSync(q, path.join(clips, `Kind-${s.kind.kuerzel}.mp4`)); n++; } }
  sag(`einzelclips: ${n} Datei(en)`);
}

/* ── Ablauf ───────────────────────────────────────────────────────────────── */
const kinder = kinderLesen();
fs.mkdirSync(SZENEN, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
let audioOrdner = path.join(ORDNER, "audio");
if (PROBE) {
  /* Probelauf: Platzhalter-Fotos (Farbverläufe) in derselben Form wie das ZIP aus der App, Platzhalterzahlen, Testton. */
  fs.rmSync(FOTOORDNER, { recursive: true, force: true });
  fs.mkdirSync(path.join(FOTOORDNER, "eltern"), { recursive: true }); fs.mkdirSync(path.join(FOTOORDNER, "profil"), { recursive: true });
  const verlauf = (ziel, farbe, w, h) => ff(["-f", "lavfi", "-i", `color=c=${farbe}:s=${w}x${h}:d=1`, "-vf", "geq=r='r(X,Y)*0.6+X/12':g='g(X,Y)*0.7+Y/14':b='b(X,Y)*0.8+40'", "-frames:v", "1", ziel]);
  const farben = ["0x6b8fc7", "0xc78f6b", "0x6bc79a", "0xb56bc7", "0xc7c06b", "0x6bb8c7", "0xc76b84", "0x8fc76b"];
  const liste = { erzeugt: new Date().toISOString(), eltern: [], profil: [], ohne_profilfoto: [], ohne_video_freigabe: [], mannschaftsfotos: "dabei" };
  farben.forEach((c, i) => { verlauf(path.join(FOTOORDNER, "eltern", `${i + 1}.jpg`), c, 1600, 1066); liste.eltern.push({ id: i + 1, termin_id: 1 }); });
  kinder.forEach((k, i) => { if (ALLE_FOTOS || i === 0) { verlauf(path.join(FOTOORDNER, "profil", `Kind-${k.kuerzel}.jpg`), farben[i % 8], 800, 1000); liste.profil.push("Kind-" + k.kuerzel); } else liste.ohne_profilfoto.push("Kind-" + k.kuerzel); });
  fs.writeFileSync(path.join(FOTOORDNER, "liste.json"), JSON.stringify(liste));
  fs.writeFileSync(path.join(TMP, "zahlen.json"), JSON.stringify({ zeitraum: { von: "2026-08-31", bis: "2026-11-30" }, abgeglichen: "probe",
    zahlen: [{ wert: 12, label: "Trainings" }, { wert: 3, label: "Turniere und Festivals" }, { wert: 34, label: "Trainingsformen" }, { wert: 20, label: "Trainingsvorlagen" }] }));
  audioOrdner = path.join(TMP, "probe-ton"); fs.mkdirSync(audioOrdner, { recursive: true });
}
const szenen = szenenListe(kinder);
if (PROBE && KARTEN === "sonderkarte") {   // Probe: Platzhalter-Weihnachtskarten (Farbfläche 1080 × 1512)
  fs.mkdirSync(KARTENORDNER, { recursive: true });
  kinder.forEach(k => ff(["-f", "lavfi", "-i", "color=c=0x14532d:s=1080x1512:d=1", "-frames:v", "1", path.join(KARTENORDNER, `karte-${k.kuerzel.toLowerCase()}.png`)]));
}
if (PROBE) for (const s of szenen) if (s.audio) probeTon(path.join(audioOrdner, s.audio), s.kind ? 38 : s.eltern ? (s.id === "uebergang" ? 30 : 40) : 8);

const fotos = fotosLesen(FOTOORDNER);
const mitFoto = kinder.filter(k => kindFoto(k, fotos)).length;
/* auto (06.12.2026): liegen für alle Kinder Weihnachtskarten vor → „sonderkarte“, sonst „ohne“ (Adler-Pose). Nie gemischt.
   „mit“ (Profilfotos aus dem ZIP) nur noch ausdrücklich mit --karten mit. */
const mitKarte = kinder.filter(k => sonderkarte(k)).length;
const modus = KARTEN === "auto" ? (kinder.length && mitKarte === kinder.length ? "sonderkarte" : "ohne") : KARTEN;
if (modus === "sonderkarte") {
  sag(`Kinderkarten: alle als Weihnachtskarte – ${mitKarte} von ${kinder.length} Karten liegen vor`);
  if (mitKarte < kinder.length) warn(`--karten sonderkarte, aber ${kinder.length - mitKarte} Karte(n) fehlen: ${kinder.filter(k => !sonderkarte(k)).map(k => k.kuerzel).join(", ")}`);
} else sag(`Kinderkarten: ${modus === "mit" ? "alle mit Foto" : "alle ohne Foto (Adler-Pose, Buchstabe)"} – ${mitFoto} von ${kinder.length} Kindern haben ein freigegebenes Foto`);
if (modus === "mit" && mitFoto < kinder.length) warn(`--karten mit, aber ${kinder.length - mitFoto} Kind(er) ohne Foto – deren Karte zeigt den Adler`);
const nE = fotos.eltern.length;
sag(`Elternszenen: ${nE} freigegebene(s) Foto(s)`);
if (nE < ELTERN_FOTOS[0] || nE > ELTERN_FOTOS[1]) warn(`Elternszenen: ${nE} Foto(s) (vorgesehen ${ELTERN_FOTOS[0]}–${ELTERN_FOTOS[1]})`);
const zahlen = zahlenLesen();
if (zahlen.zahlen) sag(`Zahlen: ${zahlen.zahlen.map(x => `${x.wert} ${x.label}`).join(" · ")}${zahlen.abgerufen ? ` (abgerufen ${datumDe(zahlen.abgerufen)})` : ""}${zahlen.abgeglichen ? `, abgeglichen ${zahlen.abgeglichen}` : ""}`);
if (zahlen.fehlt) warn(zahlen.fehlt);

const fehlend = szenen.filter(s => s.audio && !fs.existsSync(path.join(audioOrdner, s.audio))).map(s => s.audio);
if (fehlend.length) { console.error("Audio fehlt in " + path.relative(WURZEL, audioOrdner) + ": " + fehlend.join(", ")); if (!NUR_PRUEFEN) process.exit(3); }
const elAudio = szenen.filter(s => s.eltern && fs.existsSync(path.join(audioOrdner, s.audio)));
if (elAudio.length === 4) {
  const sek = elAudio.reduce((a, s) => a + dauer(path.join(audioOrdner, s.audio)) + VOR + NACH, 0);
  sag(`Elternteil voraussichtlich ${sek.toFixed(0)} s`);
  if (sek < ELTERN_SEK[0] || sek > ELTERN_SEK[1]) warn(`Elternteil voraussichtlich ${sek.toFixed(0)} s (vorgesehen ${ELTERN_SEK[0]}–${ELTERN_SEK[1]} s)`);
}
sag(`${kinder.length} Kinder mit Einverständnis · Teil 1: ${szenen.filter(s => s.teil === 1).map(s => s.id).join(", ")} · Teil 2: ${szenen.filter(s => s.teil === 2).map(s => s.id).join(", ")}`);
if (NUR_PRUEFEN) process.exit(warnungen.length || fehlend.length ? 1 : 0);

const zuRendern = szenen.filter(s => NUR ? (NUR.toLowerCase() === "eltern" ? s.eltern : s.id === "kind_" + NUR.toUpperCase()) : TEIL ? String(s.teil) === String(TEIL) : true);
if (NUR && !zuRendern.length) { console.error(`Kind ${NUR} steht nicht in der Liste (oder ohne Einverständnis)`); process.exit(4); }
if (zuRendern.some(s => s.id === "eltern_zahlen") && zahlen.fehlt) { console.error("Szene „Zahlen“ wird nicht gerendert: " + zahlen.fehlt); process.exit(5); }
const ctx = { kinder, fotos, modus, zahlen };
const browser = await chromium.launch();
try { for (const s of zuRendern) await szeneRendern(browser, s, tonVorbereiten(s, audioOrdner), ctx); }
finally { await browser.close(); }
zusammensetzen(szenen);
fs.writeFileSync(path.join(AUSGABE, "bericht.txt"), [...meldungen, ...warnungen.map(w => "⚠ " + w), "", "Nicht automatisch geprüft: ob Text und Aufnahme Wort für Wort übereinstimmen – bitte beim Probelauf anhören."].join("\n") + "\n");
console.log(warnungen.length ? `Fertig mit ${warnungen.length} Hinweis(en) – siehe ${path.relative(WURZEL, path.join(AUSGABE, "bericht.txt"))}` : "Fertig ohne Hinweise.");
