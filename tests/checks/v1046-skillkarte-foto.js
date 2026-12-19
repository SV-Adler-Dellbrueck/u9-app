/* v1046 · Skill-Karte mit erkennbarem Kind (Charles 19.12.2026: Karte seines Sohnes zeigte das Gesicht oben abgeschnitten).
   a) Hochformatige Fotos werden auf allen Sonderkarten oben angesetzt statt mittig (_skBildOben): ein Bild, dessen oberes
      Drittel rot und dessen Rest blau ist, zeigt am oberen Rand des Fotorahmens Rot – bei der Skill- und der Kapitänskarte.
   b) Querformat bleibt mittig.
   c) Migration: die Art „skill“ in sonderkarten_kind nimmt das Porträt (ohne Porträt das Kartenfoto), nicht mehr das Aktionsfoto. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1046 Skill-Karte zeigt das Kind: Porträt und Zuschnitt von oben";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const s = await h.starten({ start: "/eltern/index.html", warten: 900, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && typeof sonderkarteDraw !== "function"; i++) await w(100);
    if (typeof sonderkarteDraw !== "function") return { fehlt: "sonderkarteDraw fehlt" };
    const bild = document.createElement("canvas"); bild.width = 100; bild.height = 400;
    const b = bild.getContext("2d"); b.fillStyle = "#ff0000"; b.fillRect(0, 0, 100, 120); b.fillStyle = "#0000ff"; b.fillRect(0, 120, 100, 280);
    const farbe = (art, y) => { const cv = document.createElement("canvas"); cv.width = 520; cv.height = 800;
      sonderkarteDraw(cv.getContext("2d"), 520, 800, { art, id: 2, datum: "2026-12-18", titel: "Cruyff-Drehung", abzeichen: "ab2_cruyff", nr: 7, name: "Kind A" }, bild);
      const p = cv.getContext("2d").getImageData(40, y, 1, 1).data; return [p[0], p[1], p[2]]; };
    return { skill: farbe("skill", 94), kapitaen: farbe("kapitaen", 102),
      quer: typeof _skBildOben === "function" ? [_skBildOben(320, 200), _skBildOben(320, 1000)] : null };
  }).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  const rot = p => p[0] > p[2] + 40;
  pruef(rot(r.skill), "a) Skill-Karte zeigt den oberen Bildteil", "a) Skill-Karte schneidet oben ab (Pixel " + r.skill + ")");
  pruef(rot(r.kapitaen), "a) Kapitänskarte zeigt den oberen Bildteil", "a) Kapitänskarte schneidet oben ab (Pixel " + r.kapitaen + ")");
  pruef(r.quer && r.quer[0] === 60 && r.quer[1] < -100 && r.quer[1] > -340, "b) Querformat mittig, Hochformat oben", "b) _skBildOben fehlt oder rechnet falsch: " + JSON.stringify(r.quer));
  const mig = path.join(h.REPO, "supabase/migrations/20261219_v1046_skillkarte_portraet.sql");
  const m = fs.existsSync(mig) ? fs.readFileSync(mig, "utf8") : "";
  const sk = m.slice(m.indexOf("skill as"), m.indexOf("skill as") + 600);
  pruef(/'art','skill'/.test(sk) && /sk_foto\(p_spieler,'portraet',v_eigen\)/.test(sk) && !/'aktion'/.test(sk), "c) Skill-Karte nimmt das Porträt", "c) Migration fehlt oder Skill-Karte nimmt nicht das Porträt");
  pruef(!fe.length, "keine Konsolenfehler", "Konsolenfehler: " + fe.join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
