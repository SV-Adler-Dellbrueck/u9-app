/* v1014 · Charles 07.12.2026: „Die Kinderkarte aus dem Weihnachtsvideo in die Kabine der Kinder als Sonderkarte.“
   a) Liegt <id>/album/weihnachtskarte-<Jahr>.jpg, zeigt die Sonderkarte „Weihnachtsfeier“ dieses Bild (ganz, eingepasst)
      statt der allgemeinen Grafik – auch im großen Fenster.
   b) Fehlt das Bild (oder darf die Familie es nicht lesen), bleibt die allgemeine Weihnachtskarte.
   c) sonderkartenLaden ergänzt die spieler_id, damit der Pfad gebildet werden kann.
   d) Trainer: „🎄 Weihnachtskarten der Kinder hochladen“ im Fenster „Album-Karten-Fotos“ ordnet mehrere Dateien über den
      Namen zu (voller Name oder eindeutiger Vorname) und lädt nach <id>/album/weihnachtskarte-<Jahr>.jpg; Unbekanntes wird genannt. */
"use strict";
module.exports = async function (h) {
  const titel = "v1014 Kabine: persönliche Weihnachtskarte als Sonderkarte";
  const probleme = [], zeilen = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), rpc: { sonderkarten_kind: [{ art: "weihnachtsfeier", datum: "2026-12-07", titel: "Weihnachtsfeier 2026", nr: 3, name: "Kind C" }] } }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), o = {};
    for (let i = 0; i < 80 && typeof _skCanvas !== "function"; i++) await w(100);
    if (typeof _skCanvas !== "function") return { fehlt: true };
    o.pfade = [];
    window.fotoLoadImage = async (p) => { o.pfade.push(p); if (!/^3\/album\/weihnachtskarte-2026\.jpg$/.test(p)) return null;
      const c = document.createElement("canvas"); c.width = 1080; c.height = 1512; const x = c.getContext("2d"); x.fillStyle = "#ff0000"; x.fillRect(0, 0, 1080, 1512);
      const i = new Image(); i.src = c.toDataURL(); await new Promise(z => i.onload = z); return i; };
    const px = cv => { const d = cv.getContext("2d").getImageData(260, 400, 1, 1).data; return [d[0], d[1], d[2]]; };
    const liste = await sonderkartenLaden(3); o.sid = liste && liste[0] && liste[0].spieler_id;
    const mit = _skCanvas({ ...liste[0] }, 120); await w(300); o.mit = px(mit);
    const ohne = _skCanvas({ art: "weihnachtsfeier", datum: "2026-12-07", name: "Kind D", nr: 4, spieler_id: 4 }, 120); await w(300); o.ohne = px(ohne);
    const c = { ...liste[0] }; _skCanvas(c, 120); await w(300); sonderkarteGross(c); await w(300);
    const g = document.querySelector("#sk-gross canvas"); o.gross = g ? px(g) : null;
    return o;
  });
  const f = s.fehler().filter(x => !/Failed to load resource|net::ERR/.test(x)); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["Sonderkarten-Zeichnung fehlt"]);
  const rot = p => p && p[0] > 200 && p[1] < 40 && p[2] < 40;
  if (!rot(r.mit) || !rot(r.gross) || r.pfade.indexOf("3/album/weihnachtskarte-2026.jpg") < 0) probleme.push("a) " + JSON.stringify({ mit: r.mit, gross: r.gross, pfade: r.pfade }));
  else zeilen.push("a) Karte unter 3/album/weihnachtskarte-2026.jpg ersetzt die Grafik – im Streifen und im großen Fenster");
  if (rot(r.ohne) || !r.pfade.includes("4/album/weihnachtskarte-2026.jpg")) probleme.push("b) " + JSON.stringify({ ohne: r.ohne }));
  else zeilen.push("b) ohne Bild bleibt die allgemeine Weihnachtskarte");
  if (r.sid !== 3) probleme.push("c) spieler_id " + r.sid); else zeilen.push("c) sonderkartenLaden ergänzt spieler_id");
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  const t = await h.starten({ breite: 390, hoehe: 844, warten: 2000, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  await h.sichtbarMachen(t.page, "#main-app");
  const d = await t.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    await loadKader(); for (let i = 0; i < 80 && typeof weihnachtskartenHochladen !== "function"; i++) await w(100);
    await albumFotosOpen(); await w(300);
    const knopf = [...document.querySelectorAll("#albfoto-modal label")].find(l => /Weihnachtskarten der Kinder hochladen/.test(l.textContent));
    const hoehe = knopf ? knopf.getBoundingClientRect().height : 0;
    window.kindAlbumVerkleinern = async f => f;
    const datei = n => new File([new Uint8Array([1, 2, 3])], n, { type: "image/jpeg" });
    let meldung = ""; const t0 = window.toast; window.toast = m => { meldung = m; };
    await weihnachtskartenHochladen({ files: [datei("Kind C.jpg"), datei("kind d.JPG"), datei("Unbekannt.jpg")], disabled: false, value: "" });
    window.toast = t0;
    return { knopf: !!knopf, hoehe, meldung };
  });
  const posts = t.gesendet.filter(g => g.methode === "POST" && /storage\/v1\/object\/spielerfotos\/\d+\/album\/weihnachtskarte-\d{4}\.jpg$/.test(g.pfad)).map(g => g.pfad.replace(/.*spielerfotos\//, ""));
  await t.schliessen();
  const jahr = String(new Date().getFullYear());
  if (!d.knopf || d.hoehe < 44 || posts.join("|") !== `3/album/weihnachtskarte-${jahr}.jpg|4/album/weihnachtskarte-${jahr}.jpg` || !/2 Weihnachtskarten hinterlegt/.test(d.meldung) || !/Unbekannt\.jpg/.test(d.meldung))
    probleme.push("d) " + JSON.stringify({ ...d, posts }));
  else zeilen.push("d) Trainer lädt mehrere Karten auf einmal: Kind C → 3/…, kind d → 4/…, „Unbekannt.jpg“ wird genannt");
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
