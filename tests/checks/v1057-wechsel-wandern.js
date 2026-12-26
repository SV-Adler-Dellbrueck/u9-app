/* v1057 – Beim Wechsel wandern die Spieler sichtbar, statt umzuspringen.
   Geprueft: Feld gegen Bank laesst je eine Kopie fliegen, die danach weg ist; ein Positionstausch bewegt die Chips selbst;
   blosses Auswaehlen bewegt nichts; nach dem Ziehen startet die Bewegung am Ablagepunkt; mit „Bewegung reduzieren“ passiert
   nichts davon; Feld und Bank stimmen in jedem Fall sofort. */
module.exports = async function (h) {
  const K = h.KINDER, probleme = [];
  const s = await h.starten({ supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termine: [], nominierungen: [], matchday: [] }), hoehe: 1800 });
  await h.sichtbarMachen(s.page, "#train-sub-spieltag");
  const lauf = () => s.page.evaluate(async ({ K }) => {
    if (typeof rotWandern !== "function") return { fehlt: true };
    await loadKader();
    const warte = ms => new Promise(r => setTimeout(r, ms));
    TEAM_ANZAHL = 1; spieltagTeamKartenRender();
    document.getElementById("mt-phase-nom").open = true; await warte(300);
    tbFormation = "4+1"; rotSel = null; rotSeedFromSquad(K.slice(1, 7)); rotRenderControls(); rotRenderAll(); await warte(700);
    const auf = document.getElementById("auf-panel");
    const bewegt = () => [...auf.querySelectorAll("[data-rot-name]")].filter(e => e.getAnimations().some(a => a.effect.getKeyframes()[0].translate)).map(e => e.dataset.rotName);
    const fluege = () => document.querySelectorAll("body > .rot-flug").length;
    rotTap(K[1]); const wahl = { bewegt: bewegt().length, fluege: fluege() };
    rotTap(K[3]); const tausch = { bewegt: bewegt().sort(), fluege: fluege(), feld: rotField.slice() }; await warte(600);
    rotTap(K[5]); rotTap(K[2]); const wechsel = { fluege: fluege(), feld: rotField.slice(), bank: rotBench.slice() };
    await warte(700); wechsel.danach = fluege();
    const el = auf.querySelector(`[data-rot-name="${rotField[0]}"]`), r = el.getBoundingClientRect(), n = rotField[0];
    _rotLos = { name: n, x: r.left - 100, y: r.top - 50, box: "auf-panel" };
    rotDropAuf(n, rotField[1]);
    const neu = auf.querySelector(`[data-rot-name="${n}"]`), nr = neu.getAnimations()[0];
    const start = nr ? nr.effect.getKeyframes()[0].translate : null;
    return { wahl, tausch, wechsel, start, los: _rotLos };
  }, { K });
  const r = await lauf();
  await s.page.emulateMedia({ reducedMotion: "reduce" });
  const ruhig = r.fehlt ? null : await lauf();
  const fehler = s.fehler(); await s.schliessen();
  if (r.fehlt) return h.ergebnis("Wechsel wandern sichtbar", false, ["rotWandern fehlt"]);
  if (r.wahl.bewegt || r.wahl.fluege) probleme.push("Schon das Auswählen bewegt Spieler");
  if (r.tausch.bewegt.join() !== [K[1], K[3]].sort().join() || r.tausch.fluege) probleme.push(`Positionstausch: bewegt ${r.tausch.bewegt.join(", ")}, Kopien ${r.tausch.fluege}`);
  if (r.wechsel.fluege < 2) probleme.push(`Feld gegen Bank: ${r.wechsel.fluege} Kopien statt mindestens 2`);
  if (r.wechsel.danach) probleme.push("Die Kopien bleiben nach dem Wechsel im Dokument");
  if (!r.wechsel.feld.includes(K[5]) || !r.wechsel.bank.includes(K[2])) probleme.push("Der Stand stimmt nach dem Wechsel nicht sofort");
  if (!r.start || r.los) probleme.push("Nach dem Ziehen startet die Bewegung nicht am Ablagepunkt");
  if (ruhig.tausch.bewegt.length || ruhig.wechsel.fluege) probleme.push("„Bewegung reduzieren“ wird nicht beachtet");
  if (ruhig.tausch.feld.join() !== r.tausch.feld.join()) probleme.push("Ohne Bewegung entsteht ein anderer Stand");
  if (fehler.length) probleme.push(...fehler);
  return h.ergebnis("Wechsel wandern sichtbar", !probleme.length, probleme.length ? probleme : ["Tausch, Wechsel, Ablagepunkt und ruhige Anzeige stimmen"]);
};
