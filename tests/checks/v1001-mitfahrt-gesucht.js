/* v1001 · Charles 04.12.2026 (Bild freigegeben): „Mitfahrt gesucht“. Die Mitfahrbörse war nur nach einer Zusage auf der ersten
   Karte zu finden. Jetzt:
   a) Jeder Auswärtstermin trägt die Zeile „🚗 Mitfahrt: … Autos · … Plätze frei · 1 Kind sucht“ mit „🚙 Ich fahre“ und
      „🙋 Wir suchen“ (≥ 44 px); ein Heimtraining nicht; der alte Knopf je Kind ist weg
   b) Oben unter „Für euch“: „🚗 Kind B sucht eine Mitfahrt“, „Abholung in 51069 Köln“, Ja/Nein (≥ 44 px) – nicht für eigene,
      schon abgelehnte oder vergebene Anfragen und nicht ohne eigene Zusage
   c) Ja → rpc/mitfahrt_annehmen {p_id}; danach Fenster mit Abholadresse und „🧭 Route zur Abholung“ (Maps-Link)
   d) Nein → POST mitfahrt_nein {anfrage_id}; die Karte verschwindet
   e) „Wir suchen“: Dialog (role=dialog) mit Adresse aus „Meine Angaben“; Senden → rpc/mitfahrt_suchen; „merken“ nur ohne
      gespeicherte Adresse vorausgewählt (dann POST eltern_angaben {abholadresse})
   f) Fahrer sieht „🚙 Du nimmst Kind C mit“ mit Adresse und Route; die suchende Familie „Anfrage zurückziehen“
   g) „Meine Angaben“: Feld „Abholadresse für Fahrgemeinschaften“, Speichern schickt abholadresse mit
   h) Migration: Status 'sucht', Adresse nur für Familie/Fahrer/Trainer, keine Ausführung für anon, Aufräumen nach dem Termin */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1001 Mitfahrt gesucht: Zeile auf jedem Auswärtstermin, Ja/Nein oben unter „Für euch“, Abholadresse nur für den Fahrer";
  const probleme = [], zeilen = [];
  const tok = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  const tag = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const ADR = "Musterstraße 12, 51069 Köln";
  /* v1029: Die Attrappe merkt sich ein „Nein“ wie der echte Server. Nach „Ja“ lädt die App die Liste im Hintergrund neu
     (mfFuellen ohne await); kam diese Antwort auf einem langsamen Rechner erst nach dem „Nein“ an, stand die Karte wieder da. */
  const liste = neinIds => () => {
    const l = {
    anfragen: [
      { id: 11, termin_id: 201, spieler_id: 2, kind: "Kind B", ort_kurz: "51069 Köln", hinweis: "ab 7:40", offen: true, eigene: false, ich_fahrer: false, nein: false, kann: true, adresse: null },
      { id: 12, termin_id: 201, spieler_id: 4, kind: "Kind D", ort_kurz: null, offen: true, eigene: false, ich_fahrer: false, nein: true, kann: true, adresse: null },
      { id: 13, termin_id: 202, spieler_id: 3, kind: "Kind C", ort_kurz: "51069 Köln", offen: false, eigene: false, ich_fahrer: true, nein: false, kann: false, adresse: ADR, fahrer_kind: "Kind A" },
      { id: 14, termin_id: 203, spieler_id: 1, kind: "Kind A", offen: true, eigene: true, ich_fahrer: false, nein: false, kann: false, adresse: ADR }
    ],
    stand: [{ termin_id: 201, autos: 2, frei: 3, sucht: 2 }, { termin_id: 202, autos: 1, frei: 0, sucht: 0 }, { termin_id: 203, autos: 0, frei: 0, sucht: 1 }]
    };
    l.anfragen.forEach(a => { if (neinIds.has(a.id)) a.nein = true; });
    return l;
  };
  const neinTabelle = neinIds => (u, req) => {
    if (req.method() === "POST") { try { const b = JSON.parse(req.postData() || "{}"); if (b.anfrage_id) neinIds.add(Number(b.anfrage_id)); } catch (e) {} return { status: 201, body: "[]" }; }
    if (req.method() === "DELETE") { const m = /anfrage_id=eq\.(\d+)/.exec(u.search); if (m) neinIds.delete(Number(m[1])); return { status: 204, body: "" }; }
    return [];
  };
  const lauf = async profil => {
    const neinIds = new Set();
    const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
      eltern_angaben: profil ? [{ vorname: "V", nachname: "N", handy: null, geburtstag: null, abholadresse: profil }] : [], mitfahrt_nein: neinTabelle(neinIds),
      rpc: { mitfahrt_liste: liste(neinIds), mitfahrt_annehmen: { adresse: ADR, hinweis: "ab 7:40" }, mitfahrt_suchen: 15 } }) });
    const r = await s.page.evaluate(async t => {
      const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
      for (let i = 0; i < 60 && (typeof mfFuellen !== "function" || typeof elternTerminKarteKlein !== "function"); i++) await w(100);
      if (typeof mfFuellen !== "function") return { alt: true };
      window.sbToken = () => t; window._sbUid = () => "u-e";
      window.frageJaNein = async () => true;
      document.querySelectorAll("[role=dialog]").forEach(d => d.remove());
      const tg = d => { const x = new Date(Date.now() + d * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
      const T = [
        { id: 201, typ: "turnier", titel: "Kinderfestival", datum: tg(3), uhrzeit: "09:00:00", treffzeit: "08:30:00", heim: false, ort: "Teststraße 1 Köln" },
        { id: 202, typ: "spiel", titel: "Auswärtsspiel", datum: tg(6), uhrzeit: "10:00:00", heim: false, ort: "Feldweg 2 Köln" },
        { id: 203, typ: "turnier", titel: "Hallenturnier", datum: tg(9), uhrzeit: "10:00:00", heim: false, ort: "Hallenweg 3 Köln" },
        { id: 204, typ: "training", titel: "", datum: tg(2), uhrzeit: "17:00:00", heim: true, ort: "Platzweg 9 Köln" }];
      ELTERN_TERMINE = T;
      window._elternKids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A" } }];
      const box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:10003;background:#fff;width:390px;overflow:auto";
      box.innerHTML = `<div id="mitfahrt-slot"></div>` + T.map(x => elternTerminKarteKlein(x, window._elternKids, {})).join("");
      document.body.appendChild(box);
      await mfFuellen(); await w(200);
      const karte = id => box.querySelector(`.tk-karte-klein[data-termin="${id}"]`);
      const o = {};
      const z = karte(201).querySelector(".mf-zeile");
      o.zeile = txt(z); o.knoepfe = [...z.querySelectorAll(".mf-fahre-knopf,.mf-suchen-knopf")].map(b => Math.round(b.getBoundingClientRect().height));
      o.heimZeile = !!karte(204).querySelector(".mf-zeile");
      o.oben = [...document.querySelectorAll("#mitfahrt-slot .mf-oben")].map(txt);
      o.obenH = [...document.querySelectorAll("#mitfahrt-slot .mf-oben button")].map(b => Math.round(b.getBoundingClientRect().height));
      o.fahrer = txt(karte(202).querySelector(".mf-fahre")); o.route = (karte(202).querySelector(".mf-route") || {}).href || "";
      o.eigene = txt(karte(203).querySelector(".mf-eigene"));
      // c) Ja – mfJa lädt danach im Hintergrund neu; d) wartet, bis dieses Nachladen angekommen ist (v1029)
      let listeOffen = 0; const f0 = window.fetch;
      window.fetch = function (u) { const l = /rpc\/mitfahrt_liste/.test(String(u)); if (l) listeOffen++; const p = f0.apply(this, arguments); if (l) p.then(x => x.clone().text()).catch(() => {}).then(() => { listeOffen--; }); return p; };
      document.querySelector("#mitfahrt-slot .mf-oben-ja").click(); await w(400);
      for (let i = 0; i < 50 && listeOffen > 0; i++) await w(100);
      await w(100);
      const dlg = document.getElementById("mf-ja-modal");
      o.ja = { text: txt(dlg), route: ((dlg && dlg.querySelector("a")) || {}).href || "", rolle: dlg && dlg.getAttribute("role") };
      dlg && dlg.remove();
      // d) Nein
      await mfObenRender();
      document.querySelector("#mitfahrt-slot .mf-oben-nein") && document.querySelector("#mitfahrt-slot .mf-oben-nein").click(); await w(300);
      for (let i = 0; i < 20 && document.querySelectorAll("#mitfahrt-slot .mf-oben").length; i++) await w(100);
      o.nachNein = document.querySelectorAll("#mitfahrt-slot .mf-oben").length;
      // e) Wir suchen
      await mfSuchenOpen(201); await w(200);
      const m = document.getElementById("mf-such-modal");
      o.such = { rolle: m && m.getAttribute("role"), adresse: (document.getElementById("mf-adresse") || {}).value, merken: (document.getElementById("mf-merken") || {}).checked,
        kind: [...m.querySelectorAll(".mf-kind")].map(b => b.getAttribute("aria-pressed") + ":" + txt(b)) };
      if (!document.getElementById("mf-adresse").value) document.getElementById("mf-adresse").value = "Probeweg 5, 51069 Köln";
      await mfSuchenSenden(201, document.getElementById("mf-senden")); await w(300);
      o.suchZu = !document.getElementById("mf-such-modal");
      // g) Meine Angaben
      if (typeof elternAngabenOpen === "function") {
        await elternAngabenOpen(); await w(200);
        const f = document.getElementById("ang-abhol"); o.angFeld = !!f; o.angWert = f && f.value;
        if (f) { f.value = "Neue Straße 1, 51069 Köln"; await elternAngabenSave(document.getElementById("ang-save")); await w(300); }
      }
      return o;
    }, tok("u-e")).catch(x => ({ fehler: String(x) }));
    const g = s.gesendet.slice(), fe = s.fehler(); await s.schliessen();
    return { r, g, fe };
  };
  const A = await lauf(""), B = await lauf("Musterstraße 12, 51069 Köln");
  if (A.r.alt) return h.ergebnis(titel, false, ["mfFuellen fehlt (Stand vor v1001)"]);
  if (A.r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + A.r.fehler]);
  const r = A.r;
  // a)
  const src = fs.readFileSync(path.join(h.REPO, "md-eltern-portal.js"), "utf8");
  if (!/Mitfahrt · 3 Plätze frei · 2 Kinder suchen/.test(r.zeile) || !/Ich fahre/.test(r.zeile) || !/Suchen/.test(r.zeile)   /* v1048: Stand und Knöpfe in einer Zeile, ohne Autozahl */ || r.knoepfe.length !== 2 || r.knoepfe.some(x => x < 44)
      || r.heimZeile || /🚗 Fahrgemeinschaft<\/button>/.test(src))
    probleme.push("a) " + JSON.stringify({ zeile: r.zeile, knoepfe: r.knoepfe, heim: r.heimZeile }));
  else zeilen.push(`a) Zeile „${r.zeile.slice(0, 60)}…“, Knöpfe ${r.knoepfe.join("/")} px; Heimtraining ohne Zeile; alter Knopf je Kind weg`);
  // b)
  if (r.oben.length !== 1 || !/Kind B sucht eine Mitfahrt/.test(r.oben[0]) || !/Abholung in 51069 Köln/.test(r.oben[0]) || /Musterstraße/.test(r.oben[0]) || r.obenH.some(x => x < 44))
    probleme.push("b) " + JSON.stringify({ oben: r.oben, h: r.obenH }));
  else zeilen.push(`b) „Für euch“: nur Kind B (abgelehnte, vergebene, eigene nicht), PLZ statt Adresse, Ja/Nein ${r.obenH.join("/")} px`);
  // c)
  const post = (g, re) => g.filter(x => re.test(x.pfad) && x.methode === "POST").map(x => x.body);
  const ja = post(A.g, /rpc\/mitfahrt_annehmen$/);
  if (!ja.some(b => b && b.p_id === 11) || !/Musterstraße 12, 51069 Köln/.test(r.ja.text) || !/google\.com\/maps\/dir/.test(r.ja.route) || r.ja.rolle !== "dialog")
    probleme.push("c) " + JSON.stringify({ ja, fenster: r.ja }));
  else zeilen.push("c) Ja → mitfahrt_annehmen(11), Fenster mit Abholadresse und Route-Link");
  // d)
  const nein = post(A.g, /mitfahrt_nein$/);
  if (!nein.some(b => b && b.anfrage_id === 11) || r.nachNein !== 0) probleme.push("d) " + JSON.stringify({ nein, nach: r.nachNein }));
  else zeilen.push("d) Nein → mitfahrt_nein(11), Karte weg");
  // e)
  const such = post(A.g, /rpc\/mitfahrt_suchen$/), angA = post(A.g, /eltern_angaben/), angB = post(B.g, /eltern_angaben/);
  if (r.such.rolle !== "dialog" || r.such.merken !== true || B.r.such.adresse !== "Musterstraße 12, 51069 Köln" || B.r.such.merken !== false
      || !such.some(b => b && b.p_termin === 201 && b.p_spieler === 1 && b.p_adresse === "Probeweg 5, 51069 Köln") || !r.suchZu
      || !angA.some(b => b && b.abholadresse === "Probeweg 5, 51069 Köln") || angB.some(b => b && b.abholadresse === "Musterstraße 12, 51069 Köln" && !("vorname" in b)))
    probleme.push("e) " + JSON.stringify({ such: r.such, suchB: B.r.such, rpc: such, angA, angB }));
  else zeilen.push("e) „Wir suchen“: ohne Profil leer + „merken“ an (speichert abholadresse), mit Profil vorbelegt + „merken“ aus; rpc mitfahrt_suchen");
  // f)
  if (!/Du nimmst Kind C mit/.test(r.fahrer) || !/Musterstraße 12/.test(r.fahrer) || !/google\.com\/maps\/dir/.test(r.route) || !/Kind A sucht eine Mitfahrt/.test(r.eigene) || !/Anfrage zurückziehen/.test(r.eigene))
    probleme.push("f) " + JSON.stringify({ fahrer: r.fahrer, route: r.route, eigene: r.eigene }));
  else zeilen.push("f) Fahrer: „Du nimmst Kind C mit“ mit Adresse und Route; eigene Anfrage mit „Anfrage zurückziehen“");
  // g)
  if (!r.angFeld || B.r.angWert !== "Musterstraße 12, 51069 Köln" || !angA.some(b => b && b.abholadresse === "Neue Straße 1, 51069 Köln" && "vorname" in b))
    probleme.push("g) " + JSON.stringify({ feld: r.angFeld, wertB: B.r.angWert, angA }));
  else zeilen.push("g) „Meine Angaben“ mit Abholadresse, Speichern schickt sie mit");
  // h)
  const m = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261204_v1001_mitfahrt_gesucht.sql"), "utf8");
  if (!/'none','driver','passenger','sucht'/.test(m) || !/'adresse', case when x\.eigene or a\.fahrer_user = auth\.uid\(\) or v_tr then a\.adresse end/.test(m)
      || !/revoke all on function public\.mitfahrt_liste\(bigint\[\]\) from public, anon/.test(m) || !/cron\.schedule\('adler-mitfahrt-aufraeumen'/.test(m)
      || !/revoke all on public\.mitfahrt_anfrage from anon, authenticated/.test(m))
    probleme.push("h) Migration unvollständig");
  else zeilen.push("h) Migration: Status 'sucht', Adresse nur für Familie/Fahrer/Trainer, anon ohne Ausführrecht, Aufräumen nach dem Termin");
  const f = A.fe.concat(B.fe).filter(x => !/youtube|Failed to load resource/i.test(x));
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
