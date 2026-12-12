/* v1029 · M9 aus der Tiefenprüfung v1028 (RUFE-06): Moderatoren aus der Elternschaft konnten Räume samt Archiv löschen
   und Trainer bis 2099 stummschalten. Die Regeln stehen jetzt in der Datenbank (Migration 20261212_v1029_rollen.sql,
   geprüft in tests/sql/v1029-rollen.sql). Hier am DOM, mit einem Elternteil als Moderator:
   a) Das Menü bietet „Stummschalten …“ bei einem Elternruf an, bei einem Trainerruf nicht.
   b) Zur Wahl stehen nur „24 Stunden“ und „7 Tage“; „7 Tage“ schickt user_id und ein bis ≤ jetzt + 7 Tage (Upsert).
      Seit v1029 (S5a) gehen nur Ruf-Nummern in den Knopf: rufeStummMenue(nid), rufeStumm(nid, stunden).
   c) Lehnt die Datenbank ab (403, Regel rs_mod_setzen), sagt die App warum – nicht nur „Nicht stummgeschaltet“.
      Fall: Ruf 3 trägt noch autor_rolle „eltern“, das Konto ist inzwischen Trainer. Mehr als 7 Tage lehnt die
      Datenbank nicht ab, sie kappt still – deshalb nennt die Meldung nur den Trainer.
   d) Die App bietet nirgends „Raum löschen“ an (die Datenbank lässt es nur Trainern). */
"use strict";
module.exports = async function (h) {
  const titel = "v1029 Stummschalten: nie Trainer, höchstens 7 Tage – die App sagt, warum es scheitert";
  const probleme = [], zeilen = [];
  const jetzt = Date.now(), iso = m => new Date(jetzt - m * 60000).toISOString();
  const liste = [
    { id: 3, autor: "u-andere", autor_name: "Elternteil B", autor_zusatz: "Eltern von Kind B", autor_rolle: "eltern", text: "Wer fährt?", antwort_auf: null, an_alle: false, bearbeitet_am: null, archiviert_am: null, created_at: iso(5) },
    { id: 1, autor: "u-trainer", autor_name: "Trainer", autor_zusatz: "Trainerteam", autor_rolle: "trainer", text: "Training fällt aus", antwort_auf: null, an_alle: true, bearbeitet_am: null, archiviert_am: null, created_at: iso(30) }];
  let stummAntwort = { status: 201, body: "" };
  const sb = h.supabaseAttrappe({
    rufe_raum: [{ id: 5, name: "Allgemein", emoji: "📣", sort: 0, familie_kind: null }],
    rufe_nachricht: (u, req) => (req.method() === "POST" ? { status: 201, body: "[]" } : liste),
    rufe_stumm: (u, req) => (req.method() === "POST" ? stummAntwort : []),
    rufe_reaktion: [], rufe_fixiert: [], rufe_gelesen: [], rufe_umfrage: [], rufe_push_aus: [], kader: h.kaderZeilen(),
    rpc: { is_rufe_mod: true, rufe_ungelesen: [], rufe_umfrage_stand: [], rufe_fuer_mich: [], turnier_raeume_pflegen: 0 } });
  const tok = "x." + Buffer.from(JSON.stringify({ sub: "u-eigen" })).toString("base64") + ".y";
  const s = await h.starten({ start: "/eltern/index.html", warten: 1200, hoehe: 900, supabase: sb });
  const r = await s.page.evaluate(async tok => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = el => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
    for (let i = 0; i < 60 && typeof rufeOpen !== "function"; i++) await w(100);
    if (typeof rufeOpen !== "function" || typeof rufeStummMenue !== "function") return { fehlt: true };
    window.sbToken = () => tok;
    await rufeOpen(5);
    for (let i = 0; i < 100 && !document.querySelector("#rufe-liste .rf-msg"); i++) await w(50);
    const out = {};
    rufeMenue(3); out.eltern = txt(document.getElementById("rufe-menue")); document.getElementById("rufe-menue")?.remove();
    rufeMenue(1); out.trainer = txt(document.getElementById("rufe-menue")); document.getElementById("rufe-menue")?.remove();
    out.loeschen = /Raum löschen|Raum entfernen/i.test(document.getElementById("rufe-modal")?.textContent || "");
    rufeStummMenue(3);
    const knoepfe = [...document.querySelectorAll("#rufe-menue .btn-zeile")];
    out.wahl = knoepfe.map(b => txt(b));
    const k7 = knoepfe.find(b => /7 Tage/.test(b.textContent)); if (k7) k7.click();
    return out;
  }, tok);
  if (r.fehlt) { await s.schliessen(); return h.ergebnis(titel, false, ["rufeOpen/rufeStummMenue fehlt"]); }
  for (let i = 0; i < 100 && !s.gesendet.some(x => /rufe_stumm/.test(x.pfad)); i++) await new Promise(x => setTimeout(x, 50));
  const post = s.gesendet.find(x => /rufe_stumm/.test(x.pfad)) || {};
  // c) Die Datenbank lehnt ab (das Ziel ist inzwischen Trainer)
  stummAntwort = { status: 403, body: JSON.stringify({ code: "42501", message: "new row violates row-level security policy for table \"rufe_stumm\"" }) };
  const c = await s.page.evaluate(async () => {
    await rufeStumm(3, 24);
    const t = document.getElementById("app-toast");
    return { text: t ? t.textContent : "", rolle: t ? t.getAttribute("role") : "" };
  });
  const fe = s.fehler(); await s.schliessen();

  if (!/Stummschalten/.test(r.eltern)) probleme.push("a) Moderator sieht bei einem Elternruf kein „Stummschalten“");
  if (/Stummschalten/.test(r.trainer)) probleme.push("a) „Stummschalten“ wird bei einem Trainerruf angeboten");
  if (r.wahl.join("|") !== "24 Stunden|7 Tage") probleme.push("b) Auswahl: " + r.wahl.join("|"));
  const bis = Date.parse((post.body || {}).bis || "");
  if (post.methode !== "POST" || !/on_conflict=user_id/.test(post.suche || "")) probleme.push("b) kein Upsert an rufe_stumm: " + JSON.stringify(post).slice(0, 160));
  if ((post.body || {}).user_id !== "u-andere") probleme.push("b) falsches Ziel: " + JSON.stringify(post.body));
  if (!(bis > jetzt + 7 * 864e5 - 5 * 60e3 && bis <= Date.now() + 7 * 864e5)) probleme.push("b) bis ist nicht ≈ jetzt + 7 Tage: " + (post.body || {}).bis);
  if (!/Trainer/.test(c.text) || c.rolle !== "alert") probleme.push(`c) Meldung bei Ablehnung: „${c.text}“ (${c.rolle})`);
  if (r.loeschen) probleme.push("d) Die App bietet „Raum löschen“ an");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 3).join(" | "));
  zeilen.push(`a) Elternruf: Stummschalten ${/Stummschalten/.test(r.eltern)}, Trainerruf: ${/Stummschalten/.test(r.trainer)} · b) ${r.wahl.join("/")}, bis ${(post.body || {}).bis || "–"} · c) „${c.text}“`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
