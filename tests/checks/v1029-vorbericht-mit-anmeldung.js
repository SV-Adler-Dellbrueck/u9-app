/* v1029 · M8: Seit v1029 liefert `termine` ohne Anmeldung keine Zeile mehr. Der Vorbericht im Termin
   (tdVorberichtLoad, md-eltern-portal.js) las termine mit elternHeaders() – immer mit dem anonymen Schlüssel.
   Er muss mit der Anmeldung lesen (sbAuthHeaders), sonst verschwindet die Karte „Vorbericht: n. Duell“.
   b) Token abgelaufen, Erneuerung möglich (Gegenprüfung): erst erneuern (sbTokenFrisch) – sonst fiele sbAuthHeaders auf den
      anonymen Schlüssel zurück, und die Karte bliebe leer. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1029 Vorbericht im Termin liest termine mit der Anmeldung, nicht anonym";
  const probleme = [], wege = [];
  const sbTermine = (u, req) => {
    if (!/ergebnis=not\.is\.null/.test(u.search)) return [];
    const anonym = /sb_publishable_|Bearer ey/.test(req.headers().authorization || "");
    wege.push(anonym ? "anonym" : "angemeldet");
    return anonym ? [] : [{ datum: "2026-10-03", ergebnis: "3:1", heim: true }, { datum: "2026-05-02", ergebnis: "2:2", heim: false }];
  };
  const sb = h.supabaseAttrappe({ termine: sbTermine });
  const s = await h.starten({ start: "/eltern/index.html", warten: 1200, supabase: sb });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof tdVorberichtLoad !== "function"; i++) await w(100);
    if (typeof tdVorberichtLoad !== "function") return { fehlt: true };
    const box = document.createElement("div"); box.id = "td-vorbericht"; document.body.appendChild(box);
    await tdVorberichtLoad({ gegner: "FC Muster", titel: "", datum: "2026-12-19", typ: "spiel" });
    return { text: box.textContent.replace(/\s+/g, " ").trim() };
  });
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["tdVorberichtLoad fehlt"]);
  // b) abgelaufener Token im Eltern-Fach: echte Anmeldelogik (angemeldet: false), die Attrappe erneuert auf /auth/v1/token
  const wegeB = wege.length;
  const tok = "x." + Buffer.from(JSON.stringify({ sub: "u-eltern" })).toString("base64") + ".y";
  const sbB = h.supabaseAttrappe({ termine: sbTermine, auth: { token: { access_token: tok, refresh_token: "r-neu", expires_in: 3600 } } });
  const sB = await h.starten({ start: "/eltern/index.html", angemeldet: false, warten: 1200, supabase: sbB });
  const rB = await sB.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof tdVorberichtLoad !== "function"; i++) await w(100);
    if (typeof tdVorberichtLoad !== "function") return { fehlt: true };
    localStorage.setItem("adler_sb_auth_eltern", JSON.stringify({ access_token: "abgelaufen", refresh_token: "r-alt", expires_at: Math.floor(Date.now() / 1000) - 60 }));
    const box = document.createElement("div"); box.id = "td-vorbericht"; document.body.appendChild(box);
    await tdVorberichtLoad({ gegner: "FC Muster", titel: "", datum: "2026-12-19", typ: "spiel" });
    return { text: box.textContent.replace(/\s+/g, " ").trim() };
  });
  fe.push(...sB.fehler()); await sB.schliessen();
  const wB = wege.slice(wegeB);
  if (rB.fehlt || wB.includes("anonym") || !/3\. Duell mit FC Muster/.test(rB.text || "")) probleme.push(`b) abgelaufener Token: Wege ${wB.join(", ") || "–"} · „${String(rB.text || "").slice(0, 60)}“`);
  // Wache im Code: keine Abfrage auf termine mit festem anonymem Schlüssel (elternHeaders oder Bearer SB_KEY)
  for (const f of fs.readdirSync(h.REPO).filter(x => x.endsWith(".js")))
    fs.readFileSync(path.join(h.REPO, f), "utf8").split("\n").forEach((z, i) => {
      if (/rest\/v1\/termine/.test(z) && /elternHeaders\(\)|Bearer '\+SB_KEY/.test(z)) probleme.push(`${f}:${i + 1} liest termine anonym`); });
  if (wege.includes("anonym")) probleme.push(`termine anonym gelesen (${wege.join(", ")})`);
  if (!/3\. Duell mit FC Muster/.test(r.text)) probleme.push(`Vorbericht fehlt: „${r.text.slice(0, 80)}“`);
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.concat([`Wege: ${wege.join(", ") || "–"} · „${r.text.slice(0, 60)}“`]));
};
