/* v1028 · Tee-Staffel (Charles 11.12.2026, Bild freigegeben: Name „Tee-Staffel“, je Kanne ein Satz Becher; „Ich finde heraus, wo die
   beiden aktuell sind, damit wir das schon mal zuweisen können“)
   a) Die Box steht weit oben: auf der Startkarte (#tee-card) vor den Rückmelde-Knöpfen und vor „Wer hilft mit?“, im Termin-Fenster
      (#td-tee) im oberen Teil; die alte Helfer-Aufgabe „🫖 Tee mitbringen“ gibt es nicht mehr
   b) Andere Eltern sehen „kommt mit Tee“ (Wort, nicht nur Farbe) für die Kanne, die zu diesem Termin kommt, und „Nach dem Training kann
      jemand Kanne 1 … übernehmen“; die Startkarte zeigt das offen
   c) Trainer, Anwesenheit: eine Kanne am Platz lässt sich einer Familie zuweisen (tee_kanne_zuweisen mit Kind-ID); ohne Auswahl
      passiert nichts; darunter „Tee-Staffel – Saison 2026/27“: Familien mit Zahl, meiste zuerst, Familien ohne Tee fehlen
   d) Datenbank: Migration mit tee_staffel_log (RLS), tee_kanne_zuweisen nur für Trainer, „mein“ für die ganze Familie, helfer_uebersicht
      zählt die Staffel; tee_staffel_log in der Sicherung; „Grillhütte & Helfen“ nennt die Spalte „Tee-Staffel“ */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const lokal = x => { const z = new Date(x.getTime() - x.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
  const tag = n => { const y = new Date(); y.setDate(y.getDate() + n); return lokal(y); };
  const T = [{ id: 801, typ: "training", datum: tag(2), uhrzeit: "17:00:00" }];
  const rpc = [];
  const stand = [{ nr: 1, frei: false, mein: false, seit: null, name: null, tee_termin_id: 801 }, { nr: 2, frei: true, mein: false, seit: null, name: null, tee_termin_id: null }];
  const ruf = name => (u, req) => { let b = {}; try { b = req.postDataJSON() || {}; } catch (e) {} rpc.push({ name, b }); return true; };
  const attrappe = () => h.supabaseAttrappe({
    kader: h.kaderZeilen(), termine: () => T, event_helfer: [], rueckmeldungen: [],
    rpc: { tee_kanne_stand: () => stand, tee_kanne_zuweisen: ruf("tee_kanne_zuweisen"), tee_kanne_zurueck: ruf("tee_kanne_zurueck"), xp_events_for: [],
      helfer_uebersicht: () => ({ status: 200, body: JSON.stringify({ saison_ab: "2026-07-01", heimspiele: [], familien: [
        { familie: "Kind A", tee: 2 }, { familie: "Kind C", tee: 3 }, { familie: "Kind F", tee: 1 }, { familie: "Kind B", tee: 0 }] }) }) }
  });
  const src = fs.readFileSync(path.join(h.REPO, "md-eltern-portal.js"), "utf8");

  // a) Lage im Code und keine Helfer-Aufgabe mehr
  const karte = src.slice(src.indexOf('else terminHtml=`<div id="termin-card"'));
  const iTee = karte.indexOf('id="tee-card"'), iRsvp = karte.indexOf("${faelltAus?\"\":rsvpRows}"), iHelfer = karte.indexOf('id="helfer-card"');
  const oben = src.slice(src.indexOf("function tdDetailOben"), src.indexOf("function tdDetailUnten"));
  pruef(iTee > 0 && iTee > iRsvp && iTee < iHelfer   /* v1048: Rückmeldung zuerst; v1054: Tee offen vor den Helfern, nicht unter „Alles zum Termin“ */ && iTee < karte.indexOf('class="es-alles"') && /id="td-tee"/.test(oben) && !/eigenen Becher<\/b>/.test(src) && !/\{t:"🫖 Tee mitbringen"/.test(src),
    "a) Box weit oben (Startkarte vor Rückmeldung und Helfern, Termin-Fenster oben), keine Helfer-Aufgabe „Tee mitbringen“, kein Becher-Hinweis",
    "a) " + JSON.stringify({ iTee, iRsvp, iHelfer, td: /id="td-tee"/.test(oben) }));

  // b) Eltern ohne Kanne
  { const s = await h.starten({ start: "/eltern/index.html", warten: 900, supabase: attrappe() });
    const r = await s.page.evaluate(async ({ T }) => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 60 && typeof teeKachelLoad !== "function"; i++) await w(100);
      window._elternKids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
      for (const id of ["td-tee", "tee-card"]) { const b = document.createElement("div"); b.id = id; document.body.appendChild(b); }
      await teeKachelLoad(T[0], "td-tee"); await teeKachelLoad(T[0], "tee-card"); await w(60);
      const td = document.getElementById("td-tee"), hk = document.getElementById("hk-tee");
      return { text: td.textContent.replace(/\s+/g, " "), chips: [...td.querySelectorAll(".tee-chip")].map(c => c.textContent.trim()),
        hk: hk ? hk.tagName : "", helfer: typeof HELFER_AUFGABEN !== "undefined" ? HELFER_AUFGABEN.filter(a => /Tee/.test(a.t)).length : -1 };
    }, { T });
    const fe = s.fehler(); await s.schliessen();
    pruef(/Tee-Staffel/.test(r.text) && r.chips.join("|") === "kommt mit Tee|am Platz" && /Nach dem Training kann jemand Kanne 1 für das nächste Mal übernehmen/.test(r.text)
      && /Kanne 1 \+ Becher/.test(r.text) && r.hk === "DIV" && r.helfer === 0,
      "b) andere Eltern: „Kanne 1 + Becher · kommt mit Tee“, „Kanne 2 + Becher · am Platz“, Hinweis aufs Übernehmen; Startkarte offen",
      "b) " + JSON.stringify(r));
    if (fe.length) probleme.push("Konsole Eltern: " + fe.slice(0, 2).join(" | "));
  }

  // c) Trainer
  { const s = await h.starten({ supabase: attrappe(), hoehe: 2000 });
    await h.sichtbarMachen(s.page, "#aw-list");
    const r = await s.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 60 && typeof teeKanneZuweisen !== "function"; i++) await w(100);
      awRenderList(); await w(600);
      const sec = document.getElementById("tee-aw"), sel = document.getElementById("tee-zuweisen-2");
      const o = { aw: sec ? sec.textContent.replace(/\s+/g, " ") : "", optionen: sel ? sel.options.length : 0, hoehe: sel ? sel.getBoundingClientRect().height : 0,
        fam: [...document.querySelectorAll("#tee-aw-saison .tee-aw-fam")].map(x => x.textContent.replace(/\s+/g, " ").trim()) };
      await teeKanneZuweisen(2); await w(100); o.ohneWahl = true;
      if (sel) { sel.value = sel.options[2].value; o.wert = sel.value; await teeKanneZuweisen(2); await w(300); }
      return o;
    });
    const fe = s.fehler(); await s.schliessen();
    const z = rpc.filter(x => x.name === "tee_kanne_zuweisen");
    pruef(/Tee-Staffel · Kannen/.test(r.aw) && /Kanne 2 \+ Becher · am Platz/.test(r.aw) && r.optionen >= 3 && r.hoehe >= 44
      && z.length === 1 && z[0].b.p_nr === 2 && String(z[0].b.p_kind_id) === String(r.wert)
      && /Tee-Staffel – Saison 2026\/27/.test(r.aw) && r.fam.map(x => x.replace(/\s/g, "")).join("|") === "KindCsFamilie3×|KindAsFamilie2×|KindFsFamilie1×",
      "c) Trainer: Kanne am Platz einer Familie zuweisen (nur mit Auswahl → tee_kanne_zuweisen); Saison 2026/27 mit Zahl, meiste zuerst, ohne Familien mit 0",
      "c) " + JSON.stringify({ r, z }));
    if (fe.length) probleme.push("Konsole Trainer: " + fe.slice(0, 2).join(" | "));
  }

  // d) Datenbank, Sicherung, Helfer-Übersicht
  const migP = path.join(h.REPO, "supabase/migrations/20261211_v1028_tee_staffel.sql");
  const mig = fs.existsSync(migP) ? fs.readFileSync(migP, "utf8") : "";
  const views = fs.readFileSync(path.join(h.REPO, "views.js"), "utf8"), kasse = fs.readFileSync(path.join(h.REPO, "md-kasse.js"), "utf8");
  const tab = views.slice(views.indexOf('const tables=["kader"'), views.indexOf("];", views.indexOf('const tables=["kader"')));
  pruef(/create table if not exists public\.tee_staffel_log/.test(mig) && /tee_staffel_log enable row level security/.test(mig)
      && /function public\.tee_kanne_zuweisen[\s\S]*?nur Trainer/.test(mig) && /is_parent_of\(k\.kind_id\)/.test(mig)
      && /tee_staffel_log l join termine/.test(mig) && !/insert into public\.event_helfer/.test(mig)
      && /"tee_staffel_log"/.test(tab) && /"Tee-Staffel/.test(kasse),
    "d) Migration (Log mit RLS, Zuweisen nur Trainer, Familie statt Konto, Zählung in helfer_uebersicht, kein Helfer-Eintrag mehr), Sicherung, Spalte „Tee-Staffel“",
    "d) Migration/Sicherung/Helfer-Übersicht unvollständig");

  return h.ergebnis("v1028 Tee-Staffel: Box oben, „kommt mit Tee“, Zuweisen, Zählung", !probleme.length, zeilen.concat(probleme));
};
