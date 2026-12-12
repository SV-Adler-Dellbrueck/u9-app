/* v1029 · M8: Seit v1029 liefert `termine` ohne Anmeldung keine Zeile. trainingstageLaden (md-teams.js) und _tbTrainings
   (md-block.js) merkten sich ihre erste Antwort für die ganze Sitzung – kam sie bei abgelaufenem Token mit dem anonymen
   Schlüssel, blieb ein leeres Set: „Noch kein Training in dieser Saison erfasst“, Quoten „–“, Block-Zuordnung leer.
   a) Token abgelaufen, refresh_token gültig: erst erneuern, dann lesen → 2 Trainingstage, 2 Block-Trainings.
   b) Kein Aufruf an termine mit dem anonymen Schlüssel. */
"use strict";
module.exports = async function (h) {
  const titel = "v1029 Trainingstage und Block-Trainings merken sich ohne Anmeldung keine leere Liste";
  const probleme = [], anon = [];
  const tok = "x." + Buffer.from(JSON.stringify({ sub: "u-trainer" })).toString("base64") + ".y";
  const sb = h.supabaseAttrappe({
    termine: (u, req) => {
      if (!/typ=eq\.training/.test(u.search)) return [];
      if (/Bearer x\./.test(req.headers().authorization || "")) return [{ id: 1, datum: "2026-11-02", uhrzeit: "17:00" }, { id: 2, datum: "2026-11-06", uhrzeit: "17:00" }];
      anon.push(u.search); return [];
    },
    auth: { token: { access_token: tok, refresh_token: "r-neu", expires_in: 3600 } } });
  const s = await h.starten({ start: "/trainer/index.html", angemeldet: false, warten: 1500, supabase: sb });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && (typeof trainingstageLaden !== "function" || typeof _tbTrainings !== "function"); i++) await w(100);
    if (typeof trainingstageLaden !== "function" || typeof _tbTrainings !== "function") return { fehlt: true };
    // vor jedem Aufruf wieder abgelaufen – so steht jede der beiden Stellen für sich
    const abgelaufen = () => localStorage.setItem("adler_sb_auth", JSON.stringify({ access_token: "abgelaufen", refresh_token: "r-alt", expires_at: Math.floor(Date.now() / 1000) - 60 }));
    TEAM_TRAININGSTAGE = null; _tbTrainingsCache = {};
    abgelaufen(); const tage = await trainingstageLaden();
    abgelaufen(); const tr = await _tbTrainings("2026-11-01", "2026-11-30");
    return { tage: tage ? tage.size : null, tr: tr.length };
  });
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["trainingstageLaden/_tbTrainings fehlt"]);
  if (r.tage !== 2) probleme.push(`a) Trainingstage: ${r.tage} statt 2`);
  if (r.tr !== 2) probleme.push(`a) Block-Trainings: ${r.tr} statt 2`);
  if (anon.length) probleme.push(`b) ${anon.length}× termine anonym gefragt`);
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.concat([`Trainingstage ${r.tage} · Block ${r.tr} · anonym ${anon.length}×`]));
};
