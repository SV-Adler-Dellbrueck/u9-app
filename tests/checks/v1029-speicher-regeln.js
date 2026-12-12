/* v1029 · Tiefenprüfung v1028, S1 und M11: Speicher-Regeln.
   Die Regeln für termin_media, fundbuero und termin-anhang prüften nur den Bucket. Jede Sitzung mit der Rolle authenticated –
   auch ein anonymes Konto, das sich jeder mit dem öffentlichen Schlüssel holen kann – konnte Spieltagsfotos, Fundstücke und
   Termin-Anhänge auflisten, laden und hochladen. Die Wappen-Regeln hießen „nur Trainer“, prüften es aber nicht; SVG war erlaubt.
   Row-Level-Security lässt sich mit der Attrappe nicht messen – das tut tests/sql/v1029-speicher.sql gegen ein Postgres
   (128 Fälle, alt 57 FEHLER, neu 0). Diese Prüfung hält fest, was die Migration zusagt, und wacht über zwei Voraussetzungen:
   a) Migration: Lesen und Hochladen in termin_media, fundbuero und termin-anhang prüfen die Sitzung (sitzung_gueltig) und
      schließen anonyme Konten aus (ist_anonym; das Kindergerät liest in termin_media nur Nest-Fotos, termin_media_im_heft);
      Wappen schreiben, ändern, löschen nur is_trainer(); der Bucket wappen nimmt kein image/svg+xml mehr an. Tabellenzeilen
      und RPCs derselben Wege (Galerie, Fundbüro, Börse, Anhang-Zeilen) ebenfalls nur mit Sitzung und ohne anonymes Konto.
   b) Jeder Bucket, den der Code anspricht (App-Dateien und Edge Functions), steht in GEPRUEFT. Ein neuer Bucket wird rot:
      zuerst eine Speicher-Regel mit Sitzungsprüfung schreiben (Muster „videos lesen“), dann hier eintragen.
   c) Das Kindergerät (kinder/index.html) spricht nur Buckets an, die ihm die Regeln geben. Lädt es eines Tages Fundbüro,
      Anhänge oder Kasse, sieht es dort nichts – dann erst die Regel klären, nicht still einen leeren Kasten zeigen. */
"use strict";
const fs = require("fs"), path = require("path");
const GEPRUEFT = ["backups", "fundbuero", "heft_media", "kabine-lob", "kasse-belege", "rufe-anhang", "spielerfotos",
  "termin_media", "termin-anhang", "videos", "wappen"];
const KIND_ERLAUBT = ["spielerfotos", "heft_media", "termin_media", "kabine-lob"];
const KEIN_BUCKET = ["authenticated", "sign", "public", "list", "info", "upload"];
module.exports = async function (h) {
  const titel = "v1029 Speicher-Regeln: anonyme Konten sehen keine Fotos, Fundstücke und Anhänge; Wappen nur Trainer, kein SVG";
  const probleme = [], zeilen = [];
  const pruef = (ok, gut, schlecht) => (ok ? zeilen.push("✓ " + gut) : probleme.push("✗ " + schlecht));
  const lies = f => { const p = path.join(h.REPO, f); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""; };

  // a) Migration
  const mig = lies("supabase/migrations/20261212_v1029_speicher.sql");
  pruef(!!mig, "Migration 20261212_v1029_speicher.sql liegt im Repo", "Migration supabase/migrations/20261212_v1029_speicher.sql fehlt");
  const regel = name => {
    const m = mig.match(new RegExp("create policy " + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " on [a-z_.]+[\\s\\S]*?;"));
    return m ? m[0] : "";
  };
  const sitzung = /sitzung_gueltig\(\)/, nichtAnonym = /not \(select public\.ist_anonym\(\)\)/;
  const tm = regel("termin_media_read");
  pruef(sitzung.test(tm) && /ist_anonym\(\)/.test(tm) && /termin_media_im_heft\(name\)/.test(tm),
    "a) termin_media lesen: Sitzung geprüft, Kindergerät nur Nest-Fotos", "a) termin_media_read ohne sitzung_gueltig/ist_anonym/termin_media_im_heft");
  ["termin_media_upload", "fundbuero_upload", "fundbuero_read", '"termin-anhang lesen"'].forEach(n => {
    const r = regel(n);
    pruef(sitzung.test(r) && nichtAnonym.test(r), `a) ${n}: Sitzung geprüft, nicht anonym`, `a) ${n} prüft Sitzung oder anonymes Konto nicht`);
  });
  ['"wappen schreiben nur Trainer"', '"wappen aendern nur Trainer"', '"wappen loeschen nur Trainer"'].forEach(n => {
    const r = regel(n);
    pruef(/is_trainer\(\)/.test(r) && !/auth\.role\(\)/.test(r), `a) ${n}: is_trainer()`, `a) ${n} prüft is_trainer() nicht`);
  });
  ["termin_media_insert", "fundbuero_insert", '"boerse insert"', '"boerse read"', "ta_lesen"].forEach(n => {
    const r = regel(n);
    pruef(sitzung.test(r) && nichtAnonym.test(r), `a) Tabelle ${n}: Sitzung geprüft, nicht anonym`, `a) Tabellen-Regel ${n} prüft Sitzung oder anonymes Konto nicht`);
  });
  ["fundbuero_board", "fundbuero_claim", "boerse_reservieren", "termin_gallery"].forEach(f => {
    const k = (mig.match(new RegExp("create or replace function public\\." + f + "\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$")) || [])[1] || "";
    pruef(sitzung.test(k) && /or public\.ist_anonym\(\)/.test(k), `a) RPC ${f}: Sitzung geprüft, nicht anonym`, `a) RPC ${f} fehlt oder lässt anonyme Konten durch`);
  });
  const mime = (mig.match(/update storage\.buckets\s+set allowed_mime_types = array\[([^\]]*)\][\s\S]*?where id = 'wappen'/) || [])[1];
  pruef(mime != null && !/svg/i.test(mime) && /image\/png/.test(mime), "a) Bucket wappen ohne SVG", "a) Bucket wappen: allowed_mime_types ohne SVG fehlt");
  pruef(/function public\.termin_media_im_heft[\s\S]*?status = 'veroeffentlicht'/.test(mig) && /revoke all on function public\.termin_media_im_heft\(text\) from public, anon/.test(mig),
    "a) termin_media_im_heft: nur veröffentlichte Ausgaben, nicht für anon", "a) termin_media_im_heft fehlt oder ist für anon ausführbar");

  // b) Bucket-Inventar über App-Dateien und Edge Functions
  const buckets = text => {
    const s = new Set(); let m;
    const r1 = /storage\/v1\/object\/(?:authenticated\/|sign\/|public\/|list\/)?([a-z][a-z0-9_-]*)\//g;
    const r2 = /storage\.from\(\s*["'`]([a-z][a-z0-9_-]*)["'`]\s*\)/g;
    while ((m = r1.exec(text))) if (!KEIN_BUCKET.includes(m[1])) s.add(m[1]);
    while ((m = r2.exec(text))) s.add(m[1]);
    return s;
  };
  const dateien = fs.readdirSync(h.REPO).filter(f => f.endsWith(".js"));
  const fnDir = path.join(h.REPO, "supabase/functions");
  if (fs.existsSync(fnDir)) fs.readdirSync(fnDir).forEach(d => { if (fs.existsSync(path.join(fnDir, d, "index.ts"))) dateien.push(`supabase/functions/${d}/index.ts`); });
  const fremd = [];
  dateien.forEach(f => buckets(lies(f)).forEach(b => { if (!GEPRUEFT.includes(b)) fremd.push(`${b} (${f})`); }));
  pruef(!fremd.length, `b) ${dateien.length} Dateien sprechen nur geprüfte Buckets an`,
    `b) Bucket ohne geprüfte Speicher-Regel: ${fremd.join(", ")} – Regel mit sitzung_gueltig() anlegen, dann in GEPRUEFT eintragen`);

  // c) Kindergerät
  const kinder = lies("kinder/index.html");
  const alle = ((kinder.match(/const ALLE=\[([^\]]*)\]/) || [])[1] || "").split(",").map(x => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  const kindFremd = [];
  alle.forEach(f => buckets(lies(f)).forEach(b => { if (!KIND_ERLAUBT.includes(b)) kindFremd.push(`${b} (${f})`); }));
  pruef(alle.length > 5 && !kindFremd.length, `c) Kindergerät (${alle.length} Dateien) spricht nur ${KIND_ERLAUBT.join(", ")} an`,
    alle.length > 5 ? `c) Kindergerät spricht ${kindFremd.join(", ")} an – die Speicher-Regel gibt ihm dort nichts` : "c) Ladeliste ALLE in kinder/index.html nicht gefunden");

  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
