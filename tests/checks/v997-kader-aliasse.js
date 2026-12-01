/* v997 · Charles 01.12.2026 (Bildschirmfoto Kader): „oben einen kleinen Button … Aliasse. Und wenn ich drauf drücke,
   erscheinen hinter den einzelnen Kindern die entsprechenden Buchstaben.“
   a) Beim Öffnen keine Buchstaben in der Liste; Knopf „🔤 Aliasse“ oben, ≥ 44 px, aria-pressed false
   b) Tipp: hinter jedem Namen „Kind X“ (fester Buchstabe aus kader.alias), aria-pressed true
   c) auch in der Liste mit Bewertungen; zweiter Tipp blendet sie wieder aus
   d) nichts wird geschrieben (kein Schreibzugriff, kein localStorage-Eintrag) */
module.exports = async function (h) {
  const K = h.KINDER, probleme = [], zeilen = [];
  const rows = h.kaderZeilen(); rows.forEach((r, i) => { r.alias = String.fromCharCode(65 + i); });
  const s = await h.starten({ supabase: h.supabaseAttrappe({ kader: rows, spielerprofile: [] }), hoehe: 2000 });
  const r = await s.page.evaluate(async ({ K }) => {
    if (typeof kaderAliasUmschalten !== "function") return { alt: true };
    await loadKader(); DB = {}; window._dbLoaded = true;
    const ls0 = Object.keys(localStorage).length;
    go("kader"); await new Promise(r => setTimeout(r, 400)); activeFilter = "all"; renderKader();
    const chips = () => [...document.querySelectorAll("#kader-content .kader-alias")].map(x => x.textContent.trim());
    const zeile = n => ([...document.querySelectorAll("#kader-content tbody tr")].find(t => t.textContent.includes(n)) || {}).textContent || "";
    const b = document.getElementById("kader-alias-knopf"), o = {};
    for (let e = b; e && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).display === "none") e.style.display = "block";
    o.anzahl = (typeof KADER !== "undefined" ? KADER : []).filter(k => k.aktiv !== false).length;
    o.vorher = chips().length; o.hoehe = b ? Math.round(b.getBoundingClientRect().height) : 0; o.pressed0 = b && b.getAttribute("aria-pressed"); o.text = b && b.textContent.trim();
    b.click(); o.an = chips(); o.pressed1 = b.getAttribute("aria-pressed"); o.zeileC = zeile(K[2]).replace(/\s+/g, " ").trim();
    DB[K[0]] = [{ name: K[0], datum: "2026-11-01", scores: "[60,50,40,0,0]", total_score: 55, pot_score: 70, position: "aufpasser", trainer: "T" }];
    renderKader(); o.bewertet = zeile(K[0]).includes("Kind A");
    b.click(); o.aus = chips().length; o.pressed2 = b.getAttribute("aria-pressed");
    o.ls = Object.keys(localStorage).length - ls0;
    return o;
  }, { K });
  const g = s.gesendet.slice(), fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis("v997 Kader: Knopf „Aliasse“ zeigt die Buchstaben", false, ["Knopf fehlt (Stand vor v997)"]);
  if (r.vorher || r.hoehe < 44 || r.pressed0 !== "false" || !/Aliasse/.test(r.text || "")) probleme.push("a) " + JSON.stringify({ vorher: r.vorher, hoehe: r.hoehe, p: r.pressed0, t: r.text }));
  else zeilen.push(`a) beim Öffnen keine Buchstaben, Knopf „${r.text}“ ${r.hoehe} px`);
  if (r.an.length !== r.anzahl || r.an[0] !== "Kind A" || r.pressed1 !== "true" || (r.zeileC.match(/Kind C/g) || []).length < 2) probleme.push("b) " + JSON.stringify({ an: r.an.slice(0, 3), n: r.an.length, p: r.pressed1, z: r.zeileC }));
  else zeilen.push(`b) Tipp: ${r.an.length} Buchstaben, z. B. „${r.zeileC.slice(0, 40)}“`);
  if (!r.bewertet || r.aus !== 0 || r.pressed2 !== "false") probleme.push("c) " + JSON.stringify({ bewertet: r.bewertet, aus: r.aus, p: r.pressed2 }));
  else zeilen.push("c) auch mit Bewertung; zweiter Tipp blendet aus");
  const schreib = g.filter(x => x.methode !== "GET");
  if (schreib.length || r.ls) probleme.push("d) geschrieben: " + JSON.stringify({ schreib: schreib.map(x => x.pfad), ls: r.ls }));
  else zeilen.push("d) nichts gespeichert");
  const f = fe.filter(x => !/youtube|Failed to load resource/i.test(x));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis("v997 Kader: Knopf „Aliasse“ zeigt die Buchstaben", !probleme.length, zeilen.concat(probleme));
};
