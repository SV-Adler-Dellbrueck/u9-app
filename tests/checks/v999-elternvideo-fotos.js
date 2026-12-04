/* v999 · Charles 04.12.2026 (Bild freigegeben): Fotos fürs Elternvideo der Weihnachtsfeier.
   a) Trainer: Großansicht eines Galerie-Fotos zeigt „🎬 Elternvideo“ (aria-pressed nach termin_media.anlass); ein Tipp ruft
      termin_media_anlass_setzen mit „eltern“ bzw. null; das Kennzeichen im Raster folgt
   b) Eltern: weder Umschalter noch Knopf zum Laden
   c) Trainer: „🎬 Fotos fürs Elternvideo laden“ liefert ein ZIP mit eltern/<id>.jpg (nur markierte), profil/Kind-<Buchstabe>.jpg
      (nur mit Video-Freigabe und Profilfoto) und liste.json; Dateinamen ohne Namen
   d) Fehlt einem Kind die Video-Freigabe: keine Mannschaftsfotos, sein Profilfoto fehlt, liste.json nennt es
   e) Migration: Spalte mit Prüfregel, RPC nur für Trainer mit gültiger Sitzung, kein Ausführrecht für anon */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v999 Elternvideo: Fotos markieren und für das Video laden (nur Trainer)";
  const probleme = [], zeilen = [];
  const tok = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  const items = [1, 2, 3].map(i => ({ id: i, foto_path: `t/${i}.jpg`, created_at: "2026-11-28T10:00:00Z" }));
  const kader = h.kaderZeilen().map((k, i) => Object.assign(k, { alias: String.fromCharCode(65 + i), foto_path: i < 3 ? `p/${i}.jpg` : null }));
  const lauf = async (rolle, consentAlle) => {
    const rpcAufrufe = [];
    const s = await h.starten({ breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader,
      termin_media: u => /anlass=eq\.eltern/.test(u.search) ? [{ id: 2, termin_id: 91, foto_path: "t/2.jpg" }] : items.map(x => ({ id: x.id, anlass: x.id === 2 ? "eltern" : null })),
      foto_consent: kader.map((k, i) => ({ spieler_id: k.id, intern: true, video: consentAlle || i !== 1, public_ok: false })),
      termine: [{ id: 91, typ: "turnier", titel: "Festival", datum: "2026-11-28", heim: true }],
      rpc: { termin_gallery: items, termin_media_anlass_setzen: (u, req) => { rpcAufrufe.push(JSON.parse(req.postData() || "{}")); return true; } } }) });
    await s.page.route(/storage\/v1\/object\/authenticated/, r => r.fulfill({ status: 200, contentType: "image/jpeg", body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) }));
    const r = await s.page.evaluate(async ({ t, rolle }) => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 60 && typeof elternvideoPaket !== "function"; i++) await w(100);
      if (typeof elternvideoPaket !== "function") return { alt: true };
      window.sbToken = () => t; window.authRole = async () => rolle; window.frageJaNein = async () => true;
      document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
      let zipBlob = null; const alt = URL.createObjectURL;
      URL.createObjectURL = b => { if (b && b.type === "application/zip") zipBlob = b; return alt.call(URL, b); };
      HTMLAnchorElement.prototype.click = function () {};
      const o = {};
      await galerieOpen(91, "Festival"); await w(600);
      o.marke = [...document.querySelectorAll(".gal-eltern-marke")].filter(x => !x.hidden).map(x => x.id);
      await galerieGross(91, 1); await w(300);
      const k = document.getElementById("gal-gross-eltern");
      o.knopf = k && k.style.display !== "none" ? { text: k.textContent, pressed: k.getAttribute("aria-pressed"), h: Math.round(k.getBoundingClientRect().height) } : null;
      if (o.knopf) { k.click(); await w(300); o.nachKlick = { pressed: k.getAttribute("aria-pressed"), marke: !document.getElementById("gal-eltern-2").hidden }; }
      document.getElementById("gal-gross")?.remove(); document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
      await spieltagGalerieOpen(); await w(800);
      const lade = document.getElementById("elternvideo-laden");
      o.ladeKnopf = !!lade && Math.round(lade.getBoundingClientRect().height);
      if (lade) { await elternvideoPaket(); await w(200); }
      if (zipBlob) {
        const b = new Uint8Array(await zipBlob.arrayBuffer()), dv = new DataView(b.buffer), namen = []; let p = 0, liste = null;
        while (p + 30 <= b.length && dv.getUint32(p, true) === 0x04034b50) {
          const g = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), n = new TextDecoder().decode(b.slice(p + 30, p + 30 + nl));
          namen.push(n); if (n === "liste.json") liste = JSON.parse(new TextDecoder().decode(b.slice(p + 30 + nl, p + 30 + nl + g)));
          p += 30 + nl + g;
        }
        o.zip = { namen, liste };
      }
      return o;
    }, { t: tok("u-" + rolle), rolle });
    const f = s.fehler(); await s.schliessen();
    return { r, rpcAufrufe, f };
  };
  const tr = await lauf("trainer", true);
  if (tr.r.alt) return h.ergebnis(titel, false, ["Funktionen fehlen (Stand vor v999)"]);
  const t = tr.r;
  // a)
  if (!t.knopf || t.knopf.pressed !== "true" || t.knopf.h < 44 || t.marke.join() !== "gal-eltern-2" || !t.nachKlick || t.nachKlick.pressed !== "false" || t.nachKlick.marke
      || !tr.rpcAufrufe.some(x => x.p_id === 2 && x.p_anlass === null)) probleme.push("a) " + JSON.stringify({ knopf: t.knopf, marke: t.marke, nach: t.nachKlick, rpc: tr.rpcAufrufe }));
  else zeilen.push(`a) Trainer: „${t.knopf.text}“ ${t.knopf.h} px, gedrückt bei markiertem Foto; Tipp ruft die RPC mit null, Kennzeichen verschwindet`);
  // c)
  const namen = (t.zip && t.zip.namen) || [];
  const erwartet = ["eltern/2.jpg", "profil/Kind-A.jpg", "profil/Kind-B.jpg", "profil/Kind-C.jpg", "liste.json"];
  if (!t.ladeKnopf || t.ladeKnopf < 44 || erwartet.some(n => !namen.includes(n)) || namen.some(n => !/^(eltern\/\d+\.jpg|profil\/Kind-[A-O]\.jpg|liste\.json)$/.test(n)) || namen.length !== erwartet.length)
    probleme.push("c) " + JSON.stringify({ knopf: t.ladeKnopf, namen }));
  else zeilen.push(`c) ZIP: ${namen.join(", ")}`);
  // b)
  const el = await lauf("parent", true);
  if (el.r.knopf || el.r.ladeKnopf || el.r.zip) probleme.push("b) Eltern sehen Umschalter oder Laden: " + JSON.stringify({ knopf: el.r.knopf, lade: el.r.ladeKnopf }));
  else zeilen.push("b) Eltern: kein Umschalter, kein Knopf zum Laden");
  // d)
  const oh = await lauf("trainer", false), on = (oh.r.zip && oh.r.zip.namen) || [], li = (oh.r.zip && oh.r.zip.liste) || {};
  if (on.some(n => n.startsWith("eltern/")) || on.includes("profil/Kind-B.jpg") || !(li.ohne_video_freigabe || []).includes("Kind B") || !/weggelassen/.test(li.mannschaftsfotos || ""))
    probleme.push("d) " + JSON.stringify({ namen: on, liste: li }));
  else zeilen.push("d) ohne Video-Freigabe eines Kindes: keine Mannschaftsfotos, sein Profilfoto fehlt, liste.json nennt „Kind B“");
  // e)
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261204_v999_termin_media_anlass.sql"), "utf8");
  if (!/add column if not exists anlass text/.test(m) || !/anlass in \('eltern'\)/.test(m) || !/is_trainer\(\)/.test(m) || !/sitzung_gueltig\(\)/.test(m) || !/revoke all on function public\.termin_media_anlass_setzen\(bigint, text\) from public, anon/.test(m))
    probleme.push("e) Migration unvollständig");
  else zeilen.push("e) Migration: Spalte mit Prüfregel, RPC nur Trainer mit gültiger Sitzung, anon ohne Ausführrecht");
  const fk = tr.f.concat(el.f, oh.f).filter(x => !/youtube|Failed to load resource/i.test(x));
  if (fk.length) probleme.push("Konsole: " + fk.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
