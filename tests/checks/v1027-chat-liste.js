/* v1027 · Charles 11.12.2026: „Auf dem Handy ist es schwer, den richtigen Chat zu finden, weil viele nebeneinander dargestellt
   sind oben und man wischen muss. Hier brauchen wir ein neues Konzept.“ Bild freigegeben („Ja, so bauen“).
   a) Handy (360 px): „Chats“ öffnet die Liste – Gruppen „Aktuell“ (Turnier-Chat, Ungelesenes) und „Team“, letzte Nachricht,
      Zeit, Zahl ungelesen; keine Wischleiste; Zeilen ≥ 44 px; kein waagerechtes Scrollen.
   b) Tipp auf eine Zeile öffnet den Raum; „←“ führt zurück zur Liste.
   c) Android-Zurück im Raum führt zur Liste, nicht aus dem Chat (unsichtbares Fenster „rufe-raum-ov“).
   d) Trainer: Familien-Räume in einer Zeile „Familien-Chats“; Filter „Ungelesen“ zeigt nur Räume mit Ungelesenem.
   e) Desktop (1440 px): Liste und Raum nebeneinander, beide sichtbar.
   f) Öffnen mit Raum (z. B. aus dem Push) zeigt direkt den Raum; „←“ führt zur Liste. */
"use strict";
module.exports = async function (h) {
  const titel = "v1027 Chats als Liste statt Wischleiste (Handy), Liste neben dem Raum (Desktop)";
  const probleme = [], zeilen = [];
  const jetzt = Date.now(), iso = m => new Date(jetzt - m * 60000).toISOString();
  const raeume = [{ id: 5, name: "Allgemein", emoji: "📣", sort: 0, familie_kind: null }, { id: 6, name: "App-Ideen", emoji: "💡", sort: 1, familie_kind: null },
    { id: 31, name: "Hallenturnier Musterstadt · 20.12.", emoji: "🏆", sort: 20, familie_kind: null, termin_id: 109 }, { id: 40, name: "Familie", emoji: "🔒", sort: 30, familie_kind: 3 }];
  const vorschau = [{ raum_id: 31, autor_name: "Trainer", text: "Willkommen im Turnier-Chat!", created_at: iso(30) }, { raum_id: 5, autor_name: "Elternteil", text: "Danke fürs Training", created_at: iso(60 * 26) }];
  const sb = () => h.supabaseAttrappe({ rufe_raum: raeume, rufe_nachricht: u => /raum_id=in/.test(u.search) ? vorschau : [], rufe_umfrage: [], rufe_reaktion: [], rufe_fixiert: [], rufe_gelesen: [], rufe_push_aus: [], kader: h.kaderZeilen(),
    rpc: { is_rufe_mod: false, rufe_ungelesen: [{ raum_id: 31, anzahl: 2 }, { raum_id: 40, anzahl: 1 }], rufe_umfrage_stand: [], turnier_raeume_pflegen: 0, rufe_fuer_mich: [] } });
  const oeffnen = async (s, raum) => s.page.evaluate(async raum => { const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 50 && typeof rufeOpen !== "function"; i++) await w(100);
    document.querySelectorAll("[role=dialog]").forEach(d => { if (d.id !== "rufe-modal") d.remove(); });
    window.sbToken = () => "x.eyJzdWIiOiJ1In0.y"; await rufeOpen(raum); await w(900); return typeof rufeListeRender === "function"; }, raum);
  const lage = s => s.page.evaluate(() => { const m = document.getElementById("rufe-modal"), u = document.getElementById("rufe-uebersicht"), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    const sicht = e => !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0;
    return { offen: !!m, liste: sicht(u) && !!(m && m.classList.contains("rf-liste-an")), listeSicht: sicht(u), reiter: sicht(document.getElementById("rufe-raeume")),
      gruppen: [...document.querySelectorAll("#rufe-uebersicht .rfu-grp")].map(txt), zeilen: [...document.querySelectorAll("#rufe-uebersicht .rfu-zeile")].map(z => ({ t: txt(z.querySelector(".rfu-titel")), v: txt(z.querySelector(".rfu-vor")), n: txt(z.querySelector(".rfu-zahl")), h: Math.round(z.getBoundingClientRect().height) })),
      marke: !!document.getElementById("rufe-raum-ov"), raum: (typeof _rf !== "undefined" && _rf) ? _rf.raum : null, breite: document.documentElement.scrollWidth,
      raumSicht: sicht(document.getElementById("rufe-liste")) && document.getElementById("rufe-liste").getBoundingClientRect().left < innerWidth }; });

  // Eltern am Handy
  const s = await h.starten({ start: "/eltern/index.html", warten: 1200, breite: 360, hoehe: 780, supabase: sb() });
  if (!(await oeffnen(s, undefined))) { await s.schliessen(); return h.ergebnis(titel, false, ["rufeListeRender fehlt (Stand vor v1027)"]); }
  const a = await lage(s);
  if (!a.liste || a.reiter) probleme.push("a) Liste nicht vorn oder Wischleiste sichtbar: " + JSON.stringify({ liste: a.liste, reiter: a.reiter }));
  if (a.gruppen.slice(0, 2).join("|") !== "Aktuell|Team") probleme.push("a) Gruppen: " + a.gruppen.join("|"));
  const tz = a.zeilen.find(z => /Hallenturnier/.test(z.t));
  if (!tz || tz.n !== "2" || !/Trainer: Willkommen/.test(tz.v)) probleme.push("a) Turnier-Zeile: " + JSON.stringify(tz));
  if (a.zeilen.some(z => z.h < 44)) probleme.push("a) Zeile unter 44 px");
  if (a.breite > 360) probleme.push("a) waagerechtes Scrollen");
  // b) Tipp und ←
  await s.page.evaluate(() => document.querySelector('#rufe-uebersicht .rfu-zeile[data-raum="5"]').click()); await s.page.waitForTimeout(500);
  const b1 = await lage(s);
  if (b1.liste || b1.raum !== 5 || !b1.marke) probleme.push("b) Tipp öffnet den Raum nicht: " + JSON.stringify({ liste: b1.liste, raum: b1.raum, marke: b1.marke }));
  await s.page.evaluate(() => document.querySelector("#rufe-modal .rf-zurueck").click()); await s.page.waitForTimeout(400);
  const b2 = await lage(s);
  if (!b2.liste || !b2.offen) probleme.push("b) ← führt nicht zur Liste");
  // c) Android-Zurück
  await s.page.evaluate(() => document.querySelector('#rufe-uebersicht .rfu-zeile[data-raum="6"]').click()); await s.page.waitForTimeout(500);
  await s.page.goBack().catch(() => {}); await s.page.waitForTimeout(600);
  const c = await lage(s);
  if (!c.offen || !c.liste) probleme.push("c) Zurück-Taste: " + JSON.stringify({ offen: c.offen, liste: c.liste }));
  const fE = s.fehler(); await s.schliessen();

  // d) Trainer am Handy
  const t = await h.starten({ start: "/trainer/index.html", warten: 1200, breite: 360, hoehe: 780, supabase: sb() });
  await oeffnen(t, undefined);
  const d1 = await lage(t);
  if (!d1.zeilen.some(z => z.t === "Familien-Chats" && z.n === "1") || d1.zeilen.some(z => /^Familie$/.test(z.t))) probleme.push("d) Familien-Zeile: " + JSON.stringify(d1.zeilen.map(z => z.t + "/" + z.n)));
  await t.page.evaluate(() => rufeListeFilter("ungelesen")); await t.page.waitForTimeout(200);
  const d2 = await lage(t);
  if (d2.zeilen.map(z => z.t).join("|") !== "Hallenturnier Musterstadt · 20.12.|Familien-Chats") probleme.push("d) Filter Ungelesen: " + d2.zeilen.map(z => z.t).join("|"));
  const fT = t.fehler(); await t.schliessen();

  // e) Desktop
  const dk = await h.starten({ start: "/trainer/index.html", warten: 1200, breite: 1440, hoehe: 800, supabase: sb() });
  await oeffnen(dk, undefined);
  const e = await lage(dk);
  if (!e.listeSicht || !e.raumSicht) probleme.push("e) Desktop: Liste " + e.listeSicht + ", Raum " + e.raumSicht);
  const fD = dk.fehler(); await dk.schliessen();

  // f) mit Raum
  const f = await h.starten({ start: "/eltern/index.html", warten: 1200, breite: 360, hoehe: 780, supabase: sb() });
  await oeffnen(f, 31);
  const f1 = await lage(f);
  await f.page.evaluate(() => document.querySelector("#rufe-modal .rf-zurueck").click()); await f.page.waitForTimeout(400);
  const f2 = await lage(f);
  if (f1.liste || f1.raum !== 31 || !f2.liste) probleme.push("f) mit Raum: " + JSON.stringify({ zuerst: f1.liste, raum: f1.raum, danach: f2.liste }));
  const fF = f.fehler(); await f.schliessen();

  [...fE, ...fT, ...fD, ...fF].slice(0, 2).forEach(x => probleme.push("Konsole: " + x));
  zeilen.push(`a) Liste vorn: ${a.gruppen.join(" · ")}, ${a.zeilen.length} Zeilen ≥ 44 px · b) Tipp → Raum, ← → Liste · c) Zurück-Taste → Liste · d) Familien in einer Zeile, Filter „Ungelesen“ · e) Desktop nebeneinander · f) aus dem Push direkt in den Raum`);
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
