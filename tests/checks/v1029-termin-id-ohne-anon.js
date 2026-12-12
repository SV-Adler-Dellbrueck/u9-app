/* v1029 · M8 aus der Tiefenprüfung v1028: `termine` liefert ohne Anmeldung keine Zeile mehr. terminIdForDatum (core.js) fragte bei
   abgelaufenem Token mit dem anon-Schlüssel (sbAuthHeaders fällt dann darauf zurück) und merkte sich die Antwort für die ganze
   Sitzung. Seit v1029 wäre das „kein Termin“ – Anwesenheit, match_actions und match_substitutions (auch aus der
   Offline-Warteschlange) verlören ihre termin_id, und ON DELETE CASCADE griffe nicht mehr.
   a) Token abgelaufen, refresh_token gültig: erst erneuern, dann mit dem neuen Token lesen → Termin 42.
   b) Ohne Sitzung: null und nichts gemerkt – danach, angemeldet, kommt Termin 42.
   c) Kein Aufruf an termine mit dem nackten anon-Schlüssel. */
"use strict";
module.exports = async function (h) {
  const titel = "v1029 terminIdForDatum merkt sich ohne Anmeldung kein „kein Termin“";
  const probleme = [];
  const tok = "x." + Buffer.from(JSON.stringify({ sub: "u-trainer" })).toString("base64") + ".y";
  const anon = [], andere = [];   // andere: Abfragen beim Laden ohne Anmeldung (nicht Gegenstand dieser Prüfung)
  const sb = h.supabaseAttrappe({
    // so antwortet die Datenbank seit v1029: angemeldet die Zeile, mit dem anon-Schlüssel nichts
    termine: (u, req) => { if (/Bearer x\./.test(req.headers().authorization || "")) return [{ id: 42 }]; if (/select=id&limit=1/.test(u.search)) anon.push(u.search); else andere.push(u.search); return []; },
    auth: { token: { access_token: tok, refresh_token: "r-neu", expires_in: 3600 } } });
  const s = await h.starten({ start: "/trainer/index.html", angemeldet: false, warten: 1500, supabase: sb });
  const r = await s.page.evaluate(async tok => {
    if (typeof terminIdForDatum !== "function" || typeof terminIdCacheClear !== "function") return { fehlt: true };
    const out = {};
    localStorage.setItem("adler_sb_auth", JSON.stringify({ access_token: "abgelaufen", refresh_token: "r-alt", expires_at: Math.floor(Date.now() / 1000) - 60 }));
    terminIdCacheClear();
    out.a = await terminIdForDatum("2026-12-19");
    localStorage.removeItem("adler_sb_auth"); terminIdCacheClear();
    out.b1 = await terminIdForDatum("2026-12-20");
    localStorage.setItem("adler_sb_auth", JSON.stringify({ access_token: tok, refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 }));
    out.b2 = await terminIdForDatum("2026-12-20");
    return out;
  }, tok);
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["terminIdForDatum fehlt"]);
  if (r.a !== 42) probleme.push(`a) abgelaufener Token: ${r.a} statt 42 (anon gefragt statt erst erneuert)`);
  if (r.b1 !== null) probleme.push(`b) ohne Sitzung: ${r.b1} statt null`);
  if (r.b2 !== 42) probleme.push(`b) nach der Anmeldung: ${r.b2} statt 42 (ein „kein Termin“ von vorher klebt im Cache)`);
  if (anon.length) probleme.push(`c) ${anon.length}× termine mit dem anon-Schlüssel gefragt`);
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.concat([`a) ${r.a} · b) ${r.b1} → ${r.b2} · c) anon ${anon.length}× (sonst beim Laden ohne Anmeldung: ${andere.length}× termine)`, ...andere.slice(0, 4)]));
};
