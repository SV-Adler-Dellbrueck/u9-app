/* v1033 · Feedback einer Mutter (14.12.2026): „Mit der Zurück-Taste kommt man ohne Code aus dem Kinderbereich zurück in die App.“
   a) Nach kabineOpen trägt der Verlauf einen Kabinen-Eintrag; dreimal Zurück lässt die Kabine offen (Seite bleibt, #kabine sichtbar)
   b) Nach dem Zurück steht ein Hinweis auf den Ausgang mit Code */
"use strict";
module.exports = async function (h) {
  const titel = "v1033 Kabine: Zurück-Taste verlässt die Kabine nicht mehr ohne Code";
  const s = await h.starten({ start: "/eltern/index.html", warten: 1500, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const p = s.page;
  const r0 = await p.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof kabineOpen !== "function"; i++) await w(100);
    if (typeof kabFalle !== "function") return { alt: true };
    localStorage.setItem("adler_kabine_hash", "0".repeat(64));
    window.__toasts = []; const t0 = window.toast; window.toast = (m, k) => { window.__toasts.push(String(m)); try { t0 && t0(m, k); } catch (e) {} };
    await kabineOpen(); await w(400);
    return { kab: !!document.getElementById("kabine"), state: history.state };
  }).catch(e => ({ fehler: String(e) }));
  const zurueck = [];
  if (!r0.alt && !r0.fehler) for (let i = 0; i < 3; i++) {
    await p.goBack({ timeout: 2500 }).catch(() => {});
    await p.waitForTimeout(400);
    zurueck.push(await p.evaluate(() => ({ kab: !!document.getElementById("kabine"), url: location.pathname, toasts: (window.__toasts || []).length })).catch(e => ({ fehler: String(e).slice(0, 60) })));
  }
  const toast = await p.evaluate(() => (window.__toasts || [])[0] || "").catch(() => "");
  await s.schliessen();
  if (r0.alt) return h.ergebnis(titel, false, ["kabFalle fehlt (Stand vor v1033)"]);
  if (r0.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r0.fehler]);
  const probleme = [], zeilen = [];
  if (!r0.kab || !(r0.state && r0.state.adlerKabine) || zurueck.length !== 3 || zurueck.some(z => !z.kab || z.url !== "/eltern/index.html"))
    probleme.push("a) " + JSON.stringify({ r0, zurueck }));
  else zeilen.push("a) Kabinen-Eintrag im Verlauf, dreimal Zurück: Kabine bleibt offen");
  if (!/nur mit dem Code/.test(toast)) probleme.push("b) Hinweis: " + JSON.stringify(toast));
  else zeilen.push(`b) Hinweis „${toast}“`);
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
