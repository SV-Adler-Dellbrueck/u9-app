/* v1044 · Skill des Monats feiern (Charles 18.12.2026, Entwurf freigegeben): alle Kinder haben die Cruyff-Drehung geschafft.
   a) Eltern: skill_feier() liefert den Skill → Karte „Alle Adler können die Cruyff-Drehung!“ ganz vorn in „Für euch“, „14 von 14“,
      Knopf „Cruyff-Drehung-Karte von … ansehen“ (≥ 44 px) öffnet die Skill-Karte als Dialog mit Dreh-Bühne und Folie.
   b) Ohne Feier (null) bleibt der Platz leer.
   c) Kabine: Skill-Pass mit einem Stempel je Skill-Karte (antippbar, ≥ 44 px) und leeren Plätzen, darüber die Feier.
   d) Skill-Karte zeichnet ohne Fehler: Goldrand, „CRUYFF-KARTE“; Großansicht respektiert „weniger Bewegung“ (Regel im Stil).
   e) Übersteiger als Silber-Abzeichen mit Schritten und Tipp; Migration: Art „skill“ in sonderkarten_kind, skill_feier ohne anon,
      Übersteiger aktiv, Cruyff-Drehung inaktiv. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1044 Skill des Monats gefeiert: Eltern-Karte, Skill-Pass, Cruyff-Karte, Übersteiger";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  let feier = { id: 2, titel: "Cruyff-Drehung", abzeichen: "ab2_cruyff", n: 14, datum: "2026-12-18" };
  const karte = { art: "skill", id: 2, datum: "2026-12-18", titel: "Cruyff-Drehung", abzeichen: "ab2_cruyff", foto_path: null, nr: 7, name: "Kind A" };
  const s = await h.starten({ start: "/eltern/index.html", warten: 900, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), rpc: { skill_feier: () => feier, sonderkarten_kind: [karte], xp_events_for: [] } }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && (typeof skillFeierEltern !== "function" || typeof sonderkarteGross !== "function"); i++) await w(100);
    if (typeof skillFeierEltern !== "function") return { fehlt: "skillFeierEltern fehlt (Stand vor v1044)" };
    const o = {};
    let slot = document.getElementById("skill-feier-slot");
    o.slotDa = !!slot;
    if (!slot) { slot = document.createElement("div"); slot.id = "skill-feier-slot"; document.body.appendChild(slot); }
    const bahn = document.getElementById("fe-bahn"); o.vorn = !!bahn && bahn.contains(slot) && !!document.getElementById("feier-slot") && slot.nextElementSibling && slot.nextElementSibling.id === "feier-slot";
    await skillFeierEltern([{ spieler_id: 1, kader: { name: "Kind A" } }]); await w(100);
    const k = slot.querySelector(".skf"), kn = slot.querySelector(".skf-karte");
    o.a = { text: k ? k.textContent.replace(/\s+/g, " ").trim() : "", knopf: kn ? [kn.textContent.trim(), Math.round(kn.getBoundingClientRect().height)] : null };
    if (kn) { kn.click(); for (let i = 0; i < 30 && !document.getElementById("sk-gross"); i++) await w(100); }
    const g = document.getElementById("sk-gross");
    o.gross = g ? { rolle: g.getAttribute("role"), buehne: !!g.querySelector(".sk-buehne .sk-dreher canvas"), folie: !!g.querySelector(".sk-folie"), rueck: !!g.querySelector(".sk-rueck") } : null;
    const stil = document.getElementById("sk-skill-stil"); o.ruhig = !!stil && /prefers-reduced-motion:reduce/.test(stil.textContent);
    g && g.remove();
    // d) Zeichnung
    const cv = document.createElement("canvas"); cv.width = 520; cv.height = 800;
    try { sonderkarteDraw(cv.getContext("2d"), 520, 800, { ...{ art: "skill", id: 2, datum: "2026-12-18", titel: "Cruyff-Drehung", abzeichen: "ab2_cruyff", nr: 7, name: "Kind A" } }, null); o.zeichnet = true; } catch (e) { o.zeichnet = String(e); }
    const px = cv.getContext("2d").getImageData(4, 400, 1, 1).data; o.rand = [px[0], px[1], px[2]];
    o.tag = skTexte({ art: "skill", abzeichen: "ab2_cruyff", datum: "2026-12-18", titel: "Cruyff-Drehung" }).tag;
    // c) Skill-Pass
    const host = document.createElement("div"); host.id = "ak-skill-pass-test"; document.body.appendChild(host);
    _skillFeier = undefined;
    await skillPassInto(1, "ak-skill-pass-test"); await w(100);
    const st = [...host.querySelectorAll(".skp-da")];
    o.c = { da: st.length, leer: host.querySelectorAll(".skp-leer").length, hoehe: st[0] ? Math.round(st[0].getBoundingClientRect().height) : 0, text: host.textContent.replace(/\s+/g, " "), label: st[0] ? st[0].getAttribute("aria-label") : "" };
    if (st[0]) { st[0].click(); await w(200); o.c.oeffnet = !!document.getElementById("sk-gross"); document.getElementById("sk-gross")?.remove(); }
    // e) Abzeichen
    const u = TECHNIK_SILBER.find(a => a.id === "ab2_uebersteiger");
    o.e = u ? { schritte: (u.schritte || []).length, tipp: !!u.tipp, n: TECHNIK_SILBER.length } : null;
    return o;
  }).catch(x => ({ fehler: String(x) }));
  // b) ohne Feier
  feier = null;
  const b = r.fehlt || r.fehler ? null : await s.page.evaluate(async () => { _skillFeier = undefined; const slot = document.getElementById("skill-feier-slot"); await skillFeierEltern([{ spieler_id: 1 }]); return slot ? slot.innerHTML.trim() : "kein slot"; });
  const fe = s.fehler(); await s.schliessen();
  if (r.fehlt || r.fehler) return h.ergebnis(titel, false, [r.fehlt || r.fehler]);
  const ep = fs.readFileSync(path.join(h.REPO, "md-eltern-portal.js"), "utf8");
  const vorn = /<div id="fe-bahn"[^>]*><div id="feier-slot"><\/div>[\s\S]{0,400}<div id="skill-feier-slot"><\/div>/.test(ep) /* v1054: davor steht die Weihnachtsfeier */ && /skillFeierEltern\(kids\)/.test(ep);
  pruef(vorn && /Alle Adler können die Cruyff-Drehung!/.test(r.a.text) && /14 von 14 · 18\.12\./.test(r.a.text) && r.a.knopf && /Cruyff-Drehung-Karte von Kind ansehen/.test(r.a.knopf[0]) && r.a.knopf[1] >= 44
      && r.gross && r.gross.rolle === "dialog" && r.gross.buehne && r.gross.folie && r.gross.rueck,
    `a) Eltern: „${r.a.text.slice(0, 60)}…“ ganz vorn, Knopf ${r.a.knopf && r.a.knopf[1]} px → Karte mit Dreh-Bühne und Folie`, "a) " + JSON.stringify(r));
  pruef(b === "", "b) ohne Feier bleibt der Platz leer", "b) " + b);
  pruef(r.c.da === 1 && r.c.leer === 5 && r.c.hoehe >= 44 && /Mein Skill-Pass/.test(r.c.text) && /Alle Adler können die Cruyff-Drehung/.test(r.c.text) && /Dez 26/.test(r.c.label) && r.c.oeffnet,
    "c) Skill-Pass: ein Stempel (Dez 26, öffnet die Karte), fünf leere Plätze, Feier darüber", "c) " + JSON.stringify(r.c));
  pruef(r.zeichnet === true && r.tag === "CRUYFF-KARTE" && r.rand[0] > 150 && r.rand[1] > 100 && r.ruhig,
    `d) Cruyff-Karte zeichnet (Goldrand ${r.rand.join(",")}), „weniger Bewegung“ beachtet`, "d) " + JSON.stringify({ z: r.zeichnet, tag: r.tag, rand: r.rand, ruhig: r.ruhig }));
  const mig = (() => { try { return fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261218_v1044_skill_feier.sql"), "utf8"); } catch (e) { return ""; } })();
  const ok = /'art','skill'/.test(mig) && /union all select k from skill\) x/.test(mig) && /revoke all on function public\.skill_feier\(\) from public, anon/.test(mig)
    && /update public\.skill_woche set aktiv = false where abzeichen = 'ab2_cruyff'/.test(mig) && /'Übersteiger'.*'ab2_uebersteiger'/s.test(mig) && /je\.n >= \(select count\(\*\) from aktiv\)/.test(mig);
  pruef(r.e && r.e.schritte === 3 && r.e.tipp && ok, `e) Übersteiger (Silber, ${r.e && r.e.n} Abzeichen) mit Schritten und Tipp; Migration vollständig`, "e) " + JSON.stringify({ e: r.e, mig: ok }));
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
