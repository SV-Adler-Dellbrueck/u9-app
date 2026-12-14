/* v1034 · Charles 13./14.12.2026 (Entwurf freigegeben): Tee-Kanne im Voraus vormerken.
   a) Vor dem Training (Kind kommt, Familie ohne Kanne): „🙋 Wir nehmen nach dem Training eine Kanne mit“ (≥ 44 px) →
      rpc/tee_vormerken {p_termin_id, p_an:true}; danach „Ihr nehmt nach dem Training eine Kanne mit“, „Kanne 1“, „1 von 2 vorgemerkt“,
      „Doch nicht – Vormerkung zurücknehmen“ → p_an:false
   b) Zwei Vormerkungen von anderen: nur die Zeile „2 von 2 vorgemerkt“, kein Knopf
   c) Migration: Tabelle mit RLS, Zuteilung nur bei Beginn, Vormerkungen vor „Ich nehme mit“, Absage löscht, Cron-Job, keine
      Ausführung für anon; tee_vormerkung in der Sicherung */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1034 Tee-Kanne vormerken: im Voraus, Zuteilung mit Beginn";
  const probleme = [], zeilen = [];
  const tok = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  let vm = { anzahl: 0, mein: false, zugeteilt: false, kanne: null };
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), rueckmeldungen: [],
    rpc: { tee_kanne_stand: [{ nr: 1, frei: false, mein: false, seit: null, name: null, tee_termin_id: 300 }, { nr: 2, frei: false, mein: false, seit: null, name: null, tee_termin_id: null }],
      tee_extra_stand: { anzahl: 0, mein: false }, tee_vormerk_stand: () => vm,
      tee_vormerken: (u, req) => { const b = JSON.parse(req.postData() || "{}"); vm = b.p_an ? { anzahl: 1, mein: true, zugeteilt: false, kanne: 1 } : { anzahl: 0, mein: false, zugeteilt: false, kanne: null }; return vm; } } }) });
  await s.page.exposeFunction("__vm", v => { vm = v; });
  const r = await s.page.evaluate(async ([t, morgen]) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && typeof teeKachelLoad !== "function"; i++) await w(100);
    if (typeof teeVormerken !== "function") return { fehlt: true };
    window.sbToken = () => t; window._sbUid = () => "u-e";
    window._elternKids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A" } }];
    const T = { id: 300, typ: "training", titel: "Training", datum: morgen, uhrzeit: "17:00:00", platz_status: null };
    const slot = document.getElementById("td-tee") || (() => { const d = document.createElement("div"); d.id = "td-tee"; document.body.appendChild(d); return d; })();
    const o = {};
    await teeKachelLoad(T, "td-tee"); await w(100);
    const an = slot.querySelector(".tee-vormerk-an");
    o.vorher = { knopf: an ? [txt(an), Math.round(an.getBoundingClientRect().height)] : null };
    an && an.click(); await w(300);
    o.danach = { text: txt(slot), weg: !!slot.querySelector(".tee-vormerk-weg") };
    slot.querySelector(".tee-vormerk-weg")?.click(); await w(300);
    await window.__vm({ anzahl: 2, mein: false, zugeteilt: false, kanne: null });
    await teeKachelLoad(T, "td-tee"); await w(100);
    o.voll = { zeile: txt(slot.querySelector(".tee-vormerk")), knopf: !!slot.querySelector(".tee-vormerk-an") };
    return o;
  }, [tok("u-e"), h.tagePlus(1)]).catch(x => ({ fehler: String(x) }));
  const g = s.gesendet.slice(); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["teeVormerken fehlt (Stand vor v1034)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  const post = g.filter(x => /rpc\/tee_vormerken$/.test(x.pfad) && x.methode === "POST").map(x => x.body);
  if (!r.vorher.knopf || !/Wir nehmen nach dem Training eine Kanne mit/.test(r.vorher.knopf[0]) || r.vorher.knopf[1] < 44
      || !/Ihr nehmt nach dem Training eine Kanne mit/.test(r.danach.text) || !/Kanne 1/.test(r.danach.text) || !/1 von 2 vorgemerkt/.test(r.danach.text) || !r.danach.weg
      || !post.some(b => b && b.p_termin_id === 300 && b.p_an === true) || !post.some(b => b && b.p_termin_id === 300 && b.p_an === false))
    probleme.push("a) " + JSON.stringify({ r, post }));
  else zeilen.push(`a) „${r.vorher.knopf[0]}“ ${r.vorher.knopf[1]} px → vorgemerkt („Kanne 1“, „1 von 2“) → zurückgenommen`);
  if (!/2 von 2 vorgemerkt/.test(r.voll.zeile) || r.voll.knopf) probleme.push("b) " + JSON.stringify(r.voll));
  else zeilen.push("b) zwei Vormerkungen: nur die Zeile, kein Knopf");
  const lies = f => { try { return fs.readFileSync(path.join(h.REPO, f), "utf8"); } catch (e) { return ""; } };
  const mig = lies("supabase/migrations/20261214_v1034_tee_vormerken.sql");
  const ok = [/create table if not exists public\.tee_vormerkung/.test(mig), /alter table public\.tee_vormerkung enable row level security/.test(mig),
    /tee_termin_beginn\(t\.id\) > now\(\) then return 0/.test(mig), /perform public\.tee_vormerk_zuteilen\(t\.id\);\s+-- v1034: Vormerkungen gehen vor/.test(mig),
    /create trigger rueckmeldung_tee_vormerk_absage/.test(mig), /cron\.schedule\('adler-tee-vormerkung'/.test(mig),
    /revoke all on function public\.tee_vormerken\(bigint, boolean\) from public, anon/.test(mig), /"tee_vormerkung"/.test(lies("views.js"))];
  if (ok.some(x => !x)) probleme.push("c) " + JSON.stringify(ok));
  else zeilen.push("c) Migration (Tabelle mit RLS, Zuteilung ab Beginn, Vorrang vor „Ich nehme mit“, Absage, Cron, ohne anon), Sicherung");
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
