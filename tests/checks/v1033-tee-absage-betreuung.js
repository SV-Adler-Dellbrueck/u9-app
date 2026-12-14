/* v1033 · Charles 13.12.2026 (Bildschirmfoto der Eltern-Startkarte):
   a) Betreuung zusammengeklappt: „✓ Betreuung: …“ trägt „· Wir bleiben auch ›“, solange die eigene Familie nicht eingetragen ist;
      ist sie eingetragen, fehlt der Zusatz
   b) Migration: Trigger auf rueckmeldungen trägt die Kanne bei „abgesagt“/„krank“ aus (nur vor Beginn, nicht wenn ein anderes
      Kind der Familie kommt), Funktion ohne Ausführrecht für Clients, in einer Transaktion */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1033 Betreuung: „Wir bleiben auch ›“ in der Zeile; Tee-Kanne bei Absage austragen";
  const probleme = [], zeilen = [];
  const tok = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  let eigen = false;
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), betreuung: () => eigen ? [{ spieler_id: 1, will_stay: true }] : [],
    rpc: { betreuung_board: [{ name: "Erwachsener X" }] } }) });
  await s.page.exposeFunction("__eigen", v => { eigen = !!v; });
  const r = await s.page.evaluate(async t => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && typeof elternBetreuungLoad !== "function"; i++) await w(100);
    if (typeof elternBetreuungLoad !== "function") return { fehlt: true };
    window.sbToken = () => t;
    const kids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A" } }];
    const box = document.getElementById("betreuung-card") || (() => { const d = document.createElement("div"); d.id = "betreuung-card"; document.body.appendChild(d); return d; })();
    const o = {};
    await elternBetreuungLoad(300, kids); await w(100);
    o.ohne = txt(box.querySelector("summary"));
    await window.__eigen(true);
    await elternBetreuungLoad(300, kids); await w(100);
    o.mit = txt(box.querySelector("summary"));
    // c) Turnier ohne Rückmeldung: kein gefüllter Knopf, deutliche Zeile
    const T = [{ id: 501, typ: "turnier", titel: "Hallenturnier", datum: "2099-01-10", uhrzeit: "10:00:00" }];
    const d = document.createElement("div"); d.innerHTML = elternTurniereObenHtml(T, kids, []); document.body.appendChild(d);
    const kn = [...d.querySelectorAll("button[aria-pressed]")];
    o.turnier = { zeile: txt(d.querySelector(".el-keine-antwort")), gefuellt: kn.filter(b => !/#fff|rgb\(255, 255, 255\)/.test(b.style.background)).map(txt) };
    d.remove();
    return o;
  }, tok("u-e")).catch(x => ({ fehler: String(x) }));
  await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["elternBetreuungLoad fehlt"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (!/✓ Betreuung: Erwachsener X · Wir bleiben auch ›/.test(r.ohne) || /Wir bleiben auch/.test(r.mit)) probleme.push("a) " + JSON.stringify(r));
  else zeilen.push(`a) „${r.ohne}“; eingetragen: „${r.mit}“`);
  if (!r.turnier || !/Noch keine Rückmeldung – bitte zu- oder absagen/.test(r.turnier.zeile) || r.turnier.gefuellt.length) probleme.push("c) " + JSON.stringify(r.turnier));
  else zeilen.push("c) Turnier ohne Rückmeldung: „" + r.turnier.zeile + "“, kein Knopf gefüllt");
  let mig = ""; try { mig = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261213_v1033_tee_absage.sql"), "utf8"); } catch (e) {}
  const ok = [/create trigger rueckmeldung_tee_absage after insert or update of status on public\.rueckmeldungen/.test(mig),
    /new\.status not in \('abgesagt', 'krank'\)/.test(mig), /tee_termin_beginn\(new\.termin_id\) > now\(\)/.test(mig),
    /revoke all on function public\._tee_absage\(\) from public, anon, authenticated/.test(mig), /^begin;[\s\S]*commit;\s*$/m.test(mig),
    /delete from public\.tee_staffel_log/.test(mig)];
  if (ok.some(x => !x)) probleme.push("b) Migration " + JSON.stringify(ok));
  else zeilen.push("b) Migration: Trigger bei abgesagt/krank vor Beginn, Geschwister ausgenommen, Funktion ohne Client-Recht, eine Transaktion");
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
