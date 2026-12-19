/* v1045 · Charles 19.12.2026: „Nur die Kinder, die gestern beim Training waren, erhalten die Prüfung für den Skill des Monats.“
   a) Eltern, Feier mit 11 von 14: „11 Adler können jetzt die Cruyff-Drehung!“, „11 von 14“; Kind mit Karte → Knopf, Kind ohne Karte →
      „… kann die Cruyff-Drehung beim nächsten Training zeigen“ (kein Knopf).
   b) Kabine ohne eigene Karte: „Zeig sie beim nächsten Training“, ohne Stempel für die Cruyff-Drehung.
   c) Trainer, Anwesenheit: Abschnitt „Nachholen: Cruyff-Drehung“ nur für anwesende Kinder ohne den Skill; der aktive Skill bleibt oben.
   d) Migration: Feier ab der Hälfte, mit „gesamt“, ohne anon. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1045 Skill-Feier mit Zahl, Hinweis ohne Karte, Nachholen in der Anwesenheit";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const feier = { id: 2, titel: "Cruyff-Drehung", abzeichen: "ab2_cruyff", n: 11, gesamt: 14, datum: "2026-12-18" };
  const karte = { art: "skill", id: 2, datum: "2026-12-18", titel: "Cruyff-Drehung", abzeichen: "ab2_cruyff", foto_path: null, nr: 7, name: "Kind A" };
  const s = await h.starten({ start: "/eltern/index.html", warten: 900, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), rpc: { skill_feier: feier, xp_events_for: [],
      sonderkarten_kind: (u, req) => { let b = {}; try { b = req.postDataJSON() || {}; } catch (e) {} return Number(b.p_spieler) === 1 ? [karte] : []; } } }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && (typeof skillFeierEltern !== "function" || typeof skillNachholenHtml !== "function"); i++) await w(100);
    if (typeof skillNachholenHtml !== "function") return { fehlt: "skillNachholenHtml fehlt (Stand vor v1045)" };
    const o = {};
    let slot = document.getElementById("skill-feier-slot"); if (!slot) { slot = document.createElement("div"); slot.id = "skill-feier-slot"; document.body.appendChild(slot); }
    _skillFeier = undefined;
    await skillFeierEltern([{ spieler_id: 1, kader: { name: "Kind A" } }, { spieler_id: 3, kader: { name: "Kind C" } }]); await w(100);
    o.a = { text: slot.textContent.replace(/\s+/g, " ").trim(), knoepfe: [...slot.querySelectorAll(".skf-karte")].map(b => b.textContent.trim()), nach: [...slot.querySelectorAll(".skf-nach")].map(b => b.textContent.trim()) };
    const host = document.createElement("div"); host.id = "skp-test"; document.body.appendChild(host);
    await skillPassInto(3, "skp-test"); await w(100);
    o.b = { text: host.textContent.replace(/\s+/g, " "), stempel: host.querySelectorAll(".skp-da").length };
    const st = k => ({ skill: new Set(k.id === 1 ? ["2"] : []), silber: new Set(), bronze: new Set(), gemeldet: new Set() });
    o.c = await skillNachholenHtml({ id: 3, titel: "Übersteiger", abzeichen: "ab2_uebersteiger" }, [{ name: "Kind A", id: 1 }, { name: "Kind C", id: 3 }], st);
    o.c2 = await skillNachholenHtml({ id: 2, titel: "Cruyff-Drehung", abzeichen: "ab2_cruyff" }, [{ name: "Kind C", id: 3 }], st);
    return o;
  }).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  pruef(/11 Adler können jetzt die Cruyff-Drehung!/.test(r.a.text) && /11 von 14 · 18\.12\./.test(r.a.text) && !/Alle Adler/.test(r.a.text)
      && r.a.knoepfe.length === 1 && /von Kind ansehen/.test(r.a.knoepfe[0]) && r.a.nach.length === 1 && /kann die Cruyff-Drehung beim nächsten Training zeigen/.test(r.a.nach[0]),
    "a) Eltern: „11 Adler können jetzt …“, „11 von 14“, Knopf nur mit Karte, sonst Hinweis aufs nächste Training", "a) " + JSON.stringify(r.a));
  pruef(/11 Adler können jetzt die Cruyff-Drehung! Zeig sie beim nächsten Training/.test(r.b.text) && r.b.stempel === 0,
    "b) Kabine ohne Karte: „Zeig sie beim nächsten Training“, kein Stempel", "b) " + JSON.stringify(r.b));
  pruef(/Nachholen: Cruyff-Drehung/.test(r.c) && /skillAbnehmen\(3,this,2\)/.test(r.c) && !/skillAbnehmen\(1,/.test(r.c) && r.c2 === "",
    "c) Anwesenheit: „Nachholen: Cruyff-Drehung“ nur für das Kind ohne Skill; nicht, wenn er selbst aktiv ist", "c) " + JSON.stringify({ c: r.c.slice(0, 300), c2: r.c2 }));
  const mig = (() => { try { return fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261219_v1045_skill_feier_zahl.sql"), "utf8"); } catch (e) { return ""; } })();
  pruef(/je\.n \* 2 >= \(select count\(\*\) from aktiv\)/.test(mig) && /'gesamt',\(select count\(\*\) from aktiv\)/.test(mig) && /revoke all on function public\.skill_feier\(\) from public, anon/.test(mig),
    "d) Migration: Feier ab der Hälfte, mit gesamt, ohne anon", "d) Migration unvollständig");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
