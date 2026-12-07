/* v1015 · Name für den Adler (Charles 07.12.2026, Entwurf freigegeben).
   a) Kabine: Bei offener Namenssuche zeigt die Karte Frage, Stichtag, „gern auch zusammen mit Mama oder Papa“ und zwei
      Felder; „Vorschläge abgeben“ schreibt nr 1 und 2 (upsert) für das eigene Kind. Leeres zweites Feld löscht nr 2.
   b) Mit zwei Namen zeigt die Karte „Deine Namen: …“ und „Ändern“ (≥ 44 px); ohne offene Suche bleibt der Platz leer.
   c) Trainer: Vorschläge gleicher Schreibweise (Groß/klein) zusammengefasst und nach Häufigkeit sortiert, die ersten 6
      vorgewählt, ein siebter lässt sich nicht dazuwählen; „Abstimmung starten“ legt die Kabinen-Wahl mit genau diesen
      Namen an und trägt sie in die Suche ein.
   d) „Ankündigung an die Eltern“ öffnet die Adler-Rufe mit dem Text (mit „zusammen mit euch“), gesendet wird nichts. */
"use strict";
module.exports = async function (h) {
  const titel = "v1015 Adlername: Kinder schlagen vor, Trainer wählt Finalisten, Wahl in der Kabine";
  const probleme = [], zeilen = [];
  const heute = h.heute();
  const bis = h.tagePlus(7);
  // ── Kabine ──
  const kab = async (suche, eigene) => {
    const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900,
      supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), namenssuche: suche, namensvorschlag: (u, req) => req.method() === "GET" ? eigene : { status: 201, body: "" } }) });
    const r = await s.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 80 && typeof kabineNamenLoad !== "function"; i++) await w(100);
      const d = document.createElement("div"); d.id = "kab-name"; document.body.appendChild(d);
      window._elternKids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
      await kabineNamenLoad(); await w(200);
      const o = { text: d.innerText, felder: d.querySelectorAll("input").length, knopf: [...d.querySelectorAll("button")].map(b => b.textContent.trim() + ":" + Math.round(b.getBoundingClientRect().height)) };
      if (o.felder === 2) { d.querySelector("#kab-name-1").value = "  Flitzi "; d.querySelector("#kab-name-2").value = ""; await kabineNamenSpeichern(1); await w(300); }
      return o;
    });
    const g = s.gesendet.filter(x => /namensvorschlag/.test(x.pfad) && x.methode !== "GET"); await s.schliessen(); return { r, g };
  };
  const offen = await kab([{ id: 5, frage: "Wie soll unser Adler heißen?", bis }], []);
  const post = offen.g.find(x => x.methode === "POST"), del = offen.g.find(x => x.methode === "DELETE");
  if (offen.r.felder !== 2 || !/Wie soll unser Adler heißen\?/.test(offen.r.text) || !/zusammen mit Mama oder Papa/.test(offen.r.text) || !post || !/on_conflict=suche_id,spieler_id,nr/.test(post.suche || "")
      || JSON.stringify(post.body) !== JSON.stringify([{ suche_id: 5, spieler_id: 1, nr: 1, name: "Flitzi" }]) || !del || !/nr=in\.\(2\)/.test(del.suche || ""))
    probleme.push("a) " + JSON.stringify({ r: offen.r, post, del }));
  else zeilen.push("a) Karte mit zwei Feldern und Eltern-Hinweis; Abgeben schreibt nr 1 „Flitzi“ (getrimmt), leeres Feld löscht nr 2");
  const fertig = await kab([{ id: 5, frage: "Wie soll unser Adler heißen?", bis }], [{ spieler_id: 1, nr: 1, name: "Flitzi" }, { spieler_id: 1, nr: 2, name: "Kralle" }]);
  const leer = await kab([], []);
  if (!/Deine Namen: Flitzi · Kralle/.test(fertig.r.text) || !fertig.r.knopf.some(k => /^Ändern:(4[4-9]|[5-9]\d)/.test(k)) || leer.r.text.trim() !== "")
    probleme.push("b) " + JSON.stringify({ fertig: fertig.r, leer: leer.r.text }));
  else zeilen.push("b) mit zwei Namen „Deine Namen: …“ und „Ändern“ (≥ 44 px); ohne offene Suche leer");
  // ── Trainer ──
  const vorschlaege = [["Flitzi", 1], ["flitzi", 2], ["Flitzi", 3], ["Kralle", 4], ["Kralle", 5], ["Blitz", 6], ["Sky", 7], ["Federico", 8], ["Adlerino", 9], ["Dellbrücki", 10]]
    .map(([name, id], i) => ({ spieler_id: id, nr: 1 + (i % 2), name }));
  const t = await h.starten({ breite: 390, hoehe: 900, warten: 2000,
    supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), namenssuche: (u, req) => req.method() === "GET" ? [{ id: 5, frage: "Wie soll unser Adler heißen?", bis, wahl_id: null }] : { status: 204, body: "" },
      namensvorschlag: vorschlaege, kabinen_wahl: (u, req) => req.method() === "POST" ? { status: 201, body: JSON.stringify([{ id: 42 }]) } : [] }) });
  await h.sichtbarMachen(t.page, "#main-app");
  const tr = await t.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    await loadKader(); for (let i = 0; i < 80 && typeof namenssucheTrainerOpen !== "function"; i++) await w(100);
    window.frageJaNein = async () => true;
    await namenssucheTrainerOpen(); await w(300);
    const m = document.getElementById("ns-modal"), o = {};
    o.namen = [...m.querySelectorAll("#ns-liste label b")].map(b => b.textContent);
    o.haken = [...m.querySelectorAll("#ns-liste input")].map(i => i.checked);
    o.kopf = m.innerText.match(/\d+ von \d+ Kindern/)?.[0];
    const siebter = m.querySelectorAll("#ns-liste input")[6]; siebter.checked = true; siebter.dispatchEvent(new Event("change")); await w(100);
    o.nachSiebtem = [...m.querySelectorAll("#ns-liste input")].filter(i => i.checked).length;
    o.start = m.querySelector("#ns-start").textContent;
    await namenssucheWahlStarten(); await w(400);
    return o;
  });
  const wahlPost = t.gesendet.find(x => /kabinen_wahl$/.test(x.pfad) && x.methode === "POST");
  const patch = t.gesendet.find(x => /namenssuche$/.test(x.pfad) && x.methode === "PATCH");
  const ank = await t.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && typeof rufeOpen !== "function"; i++) await w(100);
    await namenssucheTrainerOpen(); await w(300); await namenssucheAnkuendigen(); await w(600);
    const t = document.getElementById("rufe-text"); return { text: t ? t.value : "" };
  });
  const gesendetRuf = t.gesendet.filter(x => /rufe_nachricht/.test(x.pfad) && x.methode === "POST").length;
  const fe = t.fehler().filter(x => !/Failed to load resource|net::ERR/.test(x)); await t.schliessen();
  const erwartet = ["Flitzi", "Kralle", "Adlerino", "Blitz", "Dellbrücki", "Federico", "Sky"];
  if (tr.namen.join() !== erwartet.join() || tr.haken.filter(Boolean).length !== 6 || tr.haken[6] || tr.nachSiebtem !== 6 || tr.kopf !== "10 von 15 Kindern")
    probleme.push("c) Liste " + JSON.stringify(tr));
  else if (!wahlPost || JSON.stringify(wahlPost.body) !== JSON.stringify({ frage: "Wie soll unser Adler heißen?", optionen: erwartet.slice(0, 6) }) || !patch || JSON.stringify(patch.body) !== JSON.stringify({ wahl_id: 42 }))
    probleme.push("c) Start " + JSON.stringify({ wahlPost, patch }));
  else zeilen.push("c) „Flitzi“ 3× zusammengefasst, Top 6 vorgewählt, kein siebter; Start legt Kabinen-Wahl mit den 6 Namen an und trägt wahl_id 42 ein");
  if (!/Unser Adler braucht einen Namen/.test(ank.text) || !/zusammen mit euch/.test(ank.text) || gesendetRuf) probleme.push("d) " + JSON.stringify({ ank, gesendetRuf }));
  else zeilen.push("d) Ankündigung steht im Rufe-Feld (mit „zusammen mit euch“), nichts gesendet");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
