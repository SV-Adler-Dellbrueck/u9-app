/* v1029 · M8 aus der Tiefenprüfung v1028 (TT-03, BACKEND-19): Seit v1029 liefert `termine` ohne Anmeldung keine Zeile mehr
   (Regel termine_read nur noch für authenticated und Mitglieder, sitzung_gueltig(); Prüfung in tests/sql/v1029-rollen.sql).
   a) Migration: termine_read gilt „to authenticated“ und prüft sitzung_gueltig() – „authenticated“ allein hielte kein anonymes
      Konto auf, das sich jeder mit dem öffentlichen Schlüssel holt; anon verliert die Schreibrechte. Auf v1028 rot (Datei fehlt).
   b) Wache (auf v1028 ebenfalls grün, Absicht): Das ist nur dann folgenlos, wenn keine öffentliche Seite `termine` liest. Jede
      Seite ohne Anmeldung wird geladen und jeder Zugriff auf /rest/v1/termine gezählt – erwartet: keiner. Wer eine öffentliche
      Seite künftig auf `termine` stützt, sieht hier rot statt später eine leere Seite bei Gastvereinen und Familien. Gegenprobe:
      dieselbe Seite fragt `matchday`, `heimturnier`, `ticker_events` bzw. die RPCs ab, also ist sie wirklich gelaufen.
      ?quiz wird nur statisch geprüft (quiz.js fragt termine nicht ab): Die Route baut im Hintergrund die Trainer-Startseite
      auf, und deren Lader (renderHome, nestHeimspielKarte) fragen termine ohne Anmeldung 3× ab – gemessen 12.12.2026, auf
      v1028 ebenso. Seit v1029 bekommen sie [] und füllen nur verdeckte Trainer-Karten nicht; das Quiz hängt nicht daran. */
"use strict";
const fs = require("fs"), path = require("path");
const T = require("../turnier-attrappe.js");
module.exports = async function (h) {
  const titel = "v1029 Öffentliche Seiten lesen keine Termine (termine nur für Mitglieder)";
  const probleme = [], zeilen = [];
  // a) Migration
  const datei = path.join(h.REPO, "supabase/migrations/20261212_v1029_termine_angemeldet.sql");
  const mig = fs.existsSync(datei) ? fs.readFileSync(datei, "utf8").replace(/^\s*--.*$/gm, "") : "";
  const regel = (mig.match(/create policy "termine_read" on public\.termine[\s\S]*?;/) || [""])[0];
  if (!mig) probleme.push("a) Migration supabase/migrations/20261212_v1029_termine_angemeldet.sql fehlt");
  else if (!/for select to authenticated\b/.test(regel) || !/sitzung_gueltig\(\)/.test(regel))
    probleme.push("a) termine_read gilt nicht „to authenticated“ mit sitzung_gueltig(): " + (regel.replace(/\s+/g, " ").slice(0, 160) || "keine Regel"));
  else zeilen.push("a) termine_read: to authenticated, sitzung_gueltig()");
  if (mig && !/revoke insert, update, delete[^;]*on public\.termine from anon;/.test(mig)) probleme.push("a) anon behält Schreibrechte auf termine");
  const tag = h.tagePlus(2);
  const md = [{ datum: tag, gegner: "FC Muster", treffpunkt: "09:15", anpfiff: "10:00", ort: "Sportplatz", published: true, typ: "spiel", ticker_open: true, clock_status: "idle" }];
  const seiten = [
    { name: "Spieltag ?match", start: "/eltern/index.html?match=" + tag, beleg: /matchday/ },
    { name: "Liveticker ?ticker", start: "/eltern/index.html?ticker=" + tag, beleg: /matchday|ticker_events/ },
    { name: "Ticker-Helfer ?delegate", start: "/eltern/index.html?delegate=abc123", beleg: /matchday_by_token/ },
    { name: "Zu-/Absage ?kind", start: "/eltern/index.html?kind=abc123", beleg: /kind_termine/ },
    { name: "Turnierseite ?turnier", start: "/eltern/index.html?turnier=herbstcup-21-11", beleg: /heimturnier/ },
    { name: "Adler Nest ?heft", start: "/eltern/index.html?heft", beleg: null },
    { name: "Vertretung ?handover", start: "/eltern/index.html?handover", beleg: null }];
  const quiz = fs.readFileSync(path.join(h.REPO, "quiz.js"), "utf8");
  if (/rest\/v1\/termine\b/.test(quiz)) probleme.push("Kinder-Quiz ?quiz: quiz.js fragt termine ab");
  else zeilen.push("Kinder-Quiz ?quiz: quiz.js fragt termine nicht ab (statisch, siehe Kopf)");
  for (const p of seiten) {
    const termine = [];
    const sb = h.supabaseAttrappe({
      termine: u => { termine.push(u.search); return []; },          // so antwortet die Datenbank anon seit v1029
      matchday: md, ticker_events: [], ticker_claps: [], heimturnier: () => [T.zeile()],
      rpc: { matchday_by_token: md[0], ticker_kader: [], kind_termine: { kind: { name: "Kind A" }, termine: [] }, einsatzzeiten_public: [] } });
    const s = await h.starten({ start: p.start, angemeldet: false, warten: 2500, supabase: sb });
    await s.supabaseRuhig(400, 8000);
    const pfade = s.abgefragt.map(x => x.pfad);
    const fe = s.fehler(); await s.schliessen();
    if (termine.length) probleme.push(`${p.name}: ${termine.length}× termine gelesen (${termine.slice(0, 2).join(" · ")})`);
    if (p.beleg && !pfade.some(x => p.beleg.test(x))) probleme.push(`${p.name}: Seite ist nicht gelaufen (kein Zugriff auf ${p.beleg})`);
    zeilen.push(`${p.name}: termine ${termine.length}×, ${pfade.length} Abfragen${fe.length ? ", Konsole: " + fe[0].slice(0, 60) : ""}`);
  }
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
