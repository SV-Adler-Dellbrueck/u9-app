/* v1026 · Charles 11.12.2026, zwei Bildschirmfotos:
   1) „Das Fenster nach Senden schließt sich nicht automatisch und dahinter erscheint das neue Fenster. Das neue Fenster sollte
      vor das andere rutschen.“ Die Turnier-Einteilung lag auf Ebene 10090, Rückfragen (frageJaNein, zOben bis 10069) darunter.
   2) Turnier-Chat: „Die Rückmeldungen und wer dabei ist und wer nicht hat hier nichts mehr zu suchen. Die nominierten Kinder
      sollen aufgelistet werden, damit jeder sieht, wer dabei ist.“
   a) Rückfrage „Nominierung senden?“ liegt über der Einteilung; nach dem Senden ist die Einteilung zu, vorn steht nur
      „Nominierung gesendet“.
   b) Im Turnier-Chat zeigt die Karte des Turniers „🏆 Nominiert (n)“ mit den Vornamen – keine Zusage-Knöpfe, keine Zahlen
      „dabei · abgesagt · offen“; die Mitfahrt bleibt.
   c) Im allgemeinen Raum bleibt die Karte wie bisher (Zahlen).
   d) Migration: turnier_nominierte nur für Trainer und Raum-Mitglieder, nur nach dem Senden. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1026 Turnier-Chat zeigt die Nominierten; Bestätigung nach dem Senden vorn";
  const probleme = [], zeilen = [];
  // a) Fensterreihenfolge
  const T1 = { id: 901, typ: "turnier", titel: "Hallenturnier Ost", datum: h.tagePlus(10), uhrzeit: "10:00:00", spielform: "4+1", wechsler: 3 };
  const sbA = h.supabaseAttrappe({ kader: h.kaderZeilen(),
    termine: (u, req) => req.method() === "PATCH" ? { status: 204, body: "" } : (/typ=eq\.turnier/.test(decodeURIComponent(u.search)) ? [T1] : []),
    rueckmeldungen: u => /termin_id=in\./.test(decodeURIComponent(u.search)) ? [1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ termin_id: 901, spieler_id: id, status: "zugesagt" })) : [],
    nominierungen: (u, req) => req.method() !== "GET" ? { status: 201, body: "[]" } : [], rufe_raum: [{ id: 7 }], rpc: { turnier_raeume_pflegen: 0 },
    funktionen: { "push-send": { ok: true, familien: 8, dabei: 8, pause: 0, sent: 0 } } });
  const s = await h.starten({ warten: 1500, supabase: sbA, breite: 400, hoehe: 800 });
  const fenster = () => s.page.evaluate(() => [...document.querySelectorAll("[role=dialog]")].map(d => ({ id: d.id, z: Number(getComputedStyle(d).zIndex), l: d.getAttribute("aria-label") })));
  await s.page.evaluate(async () => { const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && !(typeof KADER !== "undefined" && KADER.length && typeof teFrage === "function"); i++) await w(100);
    document.querySelectorAll("[role=dialog]").forEach(d => d.remove()); if (typeof teFrage === "function") { await turnierEinteilungOpen(); await w(400); } });
  const neu = await s.page.evaluate(() => typeof teFrage === "function");
  let vor = [], nach = [];
  if (neu) {
    await s.page.evaluate(() => [...document.querySelectorAll("#te-modal button")].find(b => /Senden/.test(b.textContent)).click());
    await s.page.waitForTimeout(400); vor = await fenster();
    await s.page.click("#frage-ja", { timeout: 3000 }).catch(e => probleme.push("a) „Senden“ in der Rückfrage nicht klickbar: " + String(e).slice(0, 80)));
    await s.page.waitForTimeout(1500); nach = await fenster();
  }
  const fA = s.fehler(); await s.schliessen();
  if (!neu) return h.ergebnis(titel, false, ["teFrage fehlt (Stand vor v1026)"]);
  const te = vor.find(x => x.id === "te-modal"), fr = vor.find(x => x.id === "frage-modal");
  if (!te || !fr || fr.z <= te.z) probleme.push("a) Rückfrage nicht über der Einteilung: " + JSON.stringify(vor));
  if (nach.length !== 1 || nach[0].l !== "Nominierung gesendet") probleme.push("a) nach dem Senden: " + JSON.stringify(nach));
  else zeilen.push(`a) Rückfrage ${fr.z} über Einteilung ${te.z}; nach dem Senden nur „Nominierung gesendet“`);

  // b/c) Turnier-Chat
  const token = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  const TT = { id: 109, typ: "turnier", titel: "Hallenturnier Musterstadt", datum: h.tagePlus(9), uhrzeit: "14:30:00", treffzeit: "13:45", heim: false };
  const msg = raum => [{ id: 1, raum_id: raum, autor: "u-trainer", autor_name: "Trainer", autor_zusatz: "Trainerteam", autor_rolle: "trainer", text: "Willkommen im Turnier-Chat!", created_at: new Date().toISOString(), termin_id: 109, erwaehnt: [], an_alle: false, still: true }];
  const lauf = async raum => {
    const sb = h.supabaseAttrappe({
      rufe_raum: [{ id: 5, name: "Allgemein", emoji: "📣", sort: 0, familie_kind: null }, { id: 31, name: "Hallenturnier Musterstadt · 20.12.", emoji: "🏆", sort: 20, familie_kind: null, termin_id: 109 }],
      rufe_nachricht: u => /raum_id=eq\.(\d+)/.test(u.search) ? msg(Number(/raum_id=eq\.(\d+)/.exec(u.search)[1])) : [],
      termine: [TT], rueckmeldungen: [], rufe_umfrage: [], rufe_reaktion: [], rufe_fixiert: [], rufe_gelesen: [], rufe_push_aus: [],
      rpc: { is_rufe_mod: false, rufe_ungelesen: [], rufe_umfrage_stand: [], turnier_raeume_pflegen: 0,
             rufe_termin_stand: [{ termin_id: 109, dabei: 8, abgesagt: 2, offen: 4, autos: 1, frei: 4 }],
             turnier_nominierte: [{ name: "Kind A" }, { name: "Kind C" }, { name: "Kind F" }] } });
    const e = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 360, hoehe: 800, supabase: sb });
    const r = await e.page.evaluate(async ([tok, raum]) => { const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 40 && typeof rufeOpen !== "function"; i++) await w(100);
      window.sbToken = () => tok; window._elternKids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
      await rufeOpen(raum); await w(1200);
      const k = document.querySelector("#rufe-liste .rf-termin"); return k ? k.textContent.replace(/\s+/g, " ").trim() : "(keine Karte)"; }, [token("u-eltern"), raum]);
    const f = e.fehler(); await e.schliessen(); return { r, f };
  };
  const tur = await lauf(31), alg = await lauf(5);
  if (!/🏆 Nominiert \(3\) ?Kind A · Kind C · Kind F/.test(tur.r) || /abgesagt|offen|Absagen/.test(tur.r) || !/1 Auto · 4 Plätze frei/.test(tur.r)) probleme.push("b) Turnier-Chat: " + tur.r);
  else zeilen.push("b) Turnier-Chat: „🏆 Nominiert (3)“ mit Vornamen, Mitfahrt bleibt, keine Zusage und keine Zahlen");
  if (!/8 dabei · ✗ 2 abgesagt · 4 offen/.test(alg.r) || /Nominiert/.test(alg.r)) probleme.push("c) Allgemeiner Raum: " + alg.r);
  // d)
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261211_v1026_turnier_nominierte.sql"), "utf8");
  if (!/nominierung_gesendet_at is not null/.test(m) || !/public\.is_trainer\(\) or public\.rufe_turnier_mitglied\(p_termin/.test(m) || !/revoke all on function public\.turnier_nominierte\(bigint\) from public, anon/.test(m)) probleme.push("d) Migration: Rechte oder Senden-Bedingung fehlen");
  [...fA, ...tur.f, ...alg.f].slice(0, 2).forEach(x => probleme.push("Konsole: " + x));
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
