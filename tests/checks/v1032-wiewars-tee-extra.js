/* v1032 · Charles 13.12.2026 (Entwurf freigegeben, „Bau das ‚gut‘ der Kinder mit ein“):
   a) „Wie war's?“ (Eltern-Puls zum Training): Satz „Wie fand <Kind> das Training? … es geht um seinen Eindruck“ samt „gut“ 😂,
      Knopf „📖 Was haben wir geübt?“ (≥ 44 px); er öffnet einen Dialog nur für diesen Tag mit je Übung dem Ziel – aus der Datenbank
      (uebungen[].ziel), sonst die Kurzfassung aus data.js, sonst nur der Name
   b) Ohne Plan für den Tag kein Knopf, der Satz bleibt
   c) Tee-Staffel-Box: „Eigene Kannen zusätzlich · 1 dabei“ und „➕ Wir bringen zusätzlich eine eigene Kanne mit“ (≥ 44 px) →
      rpc/tee_extra_setzen {p_termin_id, p_an:true}; eingetragen: „✓ Ihr bringt eine eigene Kanne mit – austragen“ → p_an:false
   d) Helfer-Übersicht hat die Spalte „Eigene Kanne zusätzlich“; Migration: Tabelle mit RLS, zwei Funktionen ohne anon,
      helfer_uebersicht zählt tee_extra, Rückblick liefert uebungen mit Ziel; tee_extra in der Sicherung */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1032 „Wie war's?“ mit Eindruck des Kindes und „Was haben wir geübt?“; eigene Tee-Kanne zusätzlich";
  const probleme = [], zeilen = [];
  const tok = sub => "x." + Buffer.from(JSON.stringify({ sub, email: "eltern@example.org" })).toString("base64") + ".y";
  const gestern = h.tagePlus(-1), morgen = h.tagePlus(1);
  let mitPlan = true, extra = { anzahl: 1, mein: false };
  const termine = u => {
    const q = decodeURIComponent(String((u && u.search) || ""));
    if (/datum=lt\./.test(q)) return [{ id: 64, typ: "training", titel: "Training", datum: gestern, platz_status: null }];
    return [];
  };
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), termine, rueckmeldungen: [], event_puls: [],
    rpc: { eltern_dabei: [],
      training_rueckblick: () => mitPlan ? [{ datum: gestern, themen: ["Übung DB", "Korridor-Funino", "Übung Ohne"],
        uebungen: [{ name: "Übung DB", ziel: "Schnell umschalten lernen." }, { name: "Korridor-Funino", ziel: null }, { name: "Übung Ohne", ziel: null }] }] : [],
      tee_kanne_stand: [{ nr: 1, frei: true, mein: false, seit: null, name: null, tee_termin_id: null }, { nr: 2, frei: true, mein: false, seit: null, name: null, tee_termin_id: null }],
      tee_extra_stand: () => extra, tee_extra_setzen: (u, req) => { const b = JSON.parse(req.postData() || "{}"); extra = { anzahl: b.p_an ? 2 : 1, mein: !!b.p_an }; return extra; } } }) });
  await s.page.exposeFunction("__plan", v => { mitPlan = !!v; });
  const r = await s.page.evaluate(async ([t, morgen]) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    const hoch = e => e ? Math.round(e.getBoundingClientRect().height) : 0;
    for (let i = 0; i < 60 && (typeof pulsNudgeLoad !== "function" || typeof teeKachelLoad !== "function"); i++) await w(100);
    if (typeof pulsNudgeLoad !== "function" || typeof rueckblickTagOpen !== "function") return { fehlt: true };
    window.sbToken = () => t; window._sbUid = () => "u-e";
    window._elternKids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A" } }];
    const slot = id => document.getElementById(id) || (() => { const s = document.createElement("div"); s.id = id; document.body.appendChild(s); return s; })();
    slot("puls-nudge-slot");
    const o = {};
    // a)
    window._elternRueckblick = undefined;
    await pulsNudgeLoad(); await w(150);
    const k = slot("puls-nudge-slot");
    o.satz = txt(k.querySelector(".puls-eindruck"));
    const kn = k.querySelector(".puls-geuebt"); o.knopf = kn ? [txt(kn), hoch(kn)] : null;
    kn && kn.click(); await w(200);
    const m = document.getElementById("rb-modal");
    o.dialog = m ? { rolle: m.getAttribute("role"), kopf: txt(m).slice(0, 120), uebungen: [...m.querySelectorAll(".rb-uebung")].map(txt) } : null;
    m && m.remove();
    // b)
    await window.__plan(false); window._elternRueckblick = undefined;
    await pulsNudgeLoad(); await w(150);
    o.ohnePlan = { knopf: !!k.querySelector(".puls-geuebt"), satz: txt(k.querySelector(".puls-eindruck")) };
    // c)
    const T = { id: 300, typ: "training", titel: "Training", datum: morgen, uhrzeit: "17:00:00", platz_status: null };
    slot("td-tee");
    await teeKachelLoad(T, "td-tee"); await w(100);
    const box = slot("td-tee");
    const an = box.querySelector(".tee-extra-an");
    o.tee = { zeile: txt(box.querySelector(".tee-extra")), knopf: an ? [txt(an), hoch(an)] : null };
    an && an.click(); await w(300);
    const aus = slot("td-tee").querySelector(".tee-extra-mein");
    o.tee.danach = { zeile: txt(slot("td-tee").querySelector(".tee-extra")), knopf: aus ? txt(aus) : null };
    aus && aus.click(); await w(300);
    return o;
  }, [tok("u-e"), morgen]).catch(x => ({ fehler: String(x) }));
  const g = s.gesendet.slice(); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["pulsNudgeLoad/rueckblickTagOpen fehlt (Stand vor v1032)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  // a)
  const u = (r.dialog && r.dialog.uebungen) || [];
  const fun = (fs.readFileSync(path.join(h.REPO, "data.js"), "utf8").match(/name:'Korridor-Funino',[\s\S]{0,400}?kurz:'([^']+)'/) || [])[1] || "";
  if (!/Wie fand Kind A das Training\?/.test(r.satz) || !/Eindruck/.test(r.satz) || !/„gut“/.test(r.satz)
      || !r.knopf || !/Was haben wir geübt/.test(r.knopf[0]) || r.knopf[1] < 44
      || !r.dialog || r.dialog.rolle !== "dialog" || !/Was haben wir geübt/.test(r.dialog.kopf) || !/„gut“/.test(r.dialog.kopf)
      || u.length !== 3 || !/Übung DB.*Ziel: Schnell umschalten lernen\./.test(u[0]) || !fun || u[1].indexOf("Ziel: " + fun.slice(0, 20)) < 0 || /Ziel/.test(u[2]))
    probleme.push("a) " + JSON.stringify({ satz: r.satz, knopf: r.knopf, dialog: r.dialog, fun }));
  else zeilen.push(`a) „${r.satz.slice(0, 70)}…“ · Knopf ${r.knopf[1]} px · Dialog: ${u.length} Übungen (Ziel aus DB, aus data.js, ohne)`);
  // b)
  if (r.ohnePlan.knopf || !/Wie fand Kind A/.test(r.ohnePlan.satz) || /„gut“/.test(r.ohnePlan.satz)) probleme.push("b) " + JSON.stringify(r.ohnePlan));
  else zeilen.push("b) ohne Plan für den Tag kein Knopf, der Satz bleibt");
  // c)
  const post = g.filter(x => /rpc\/tee_extra_setzen$/.test(x.pfad) && x.methode === "POST").map(x => x.body);
  if (!/Eigene Kannen zusätzlich.*1 dabei/.test(r.tee.zeile) || !r.tee.knopf || r.tee.knopf[1] < 44
      || !/2 dabei · ihr/.test(r.tee.danach.zeile) || !/Ihr bringt eine eigene Kanne mit – austragen/.test(r.tee.danach.knopf || "")
      || !post.some(b => b && b.p_termin_id === 300 && b.p_an === true) || !post.some(b => b && b.p_termin_id === 300 && b.p_an === false))
    probleme.push("c) " + JSON.stringify({ tee: r.tee, post }));
  else zeilen.push(`c) Tee: „${r.tee.zeile}“, Knopf ${r.tee.knopf[1]} px → tee_extra_setzen an/aus, danach „${r.tee.danach.zeile}“`);
  // d)
  const lies = f => { try { return fs.readFileSync(path.join(h.REPO, f), "utf8"); } catch (e) { return ""; } };
  const mig = lies("supabase/migrations/20261213_v1032_wiewars_tee.sql"), kasse = lies("md-kasse.js");
  const sich = fs.readdirSync(path.join(h.REPO, "supabase/functions")).map(d => lies(path.join("supabase/functions", d, "index.ts"))).join("\n") + lies("views.js") + lies("md-backup.js");
  const ok = [/\["tee_extra","➕","Eigene Kanne zusätzlich"\]/.test(kasse), /create table if not exists public\.tee_extra/.test(mig), /alter table public\.tee_extra enable row level security/.test(mig),
    /revoke all on function public\.tee_extra_stand\(bigint\) from public, anon/.test(mig), /revoke all on function public\.tee_extra_setzen\(bigint, boolean\) from public, anon/.test(mig),
    /'tee_extra', z\.tee_extra/.test(mig), /'uebungen', x\.uebungen/.test(mig), /_uebung_ziel/.test(mig), /tee_extra/.test(sich)];
  if (ok.some(x => !x)) probleme.push("d) Prüfpunkte " + JSON.stringify(ok));
  else zeilen.push("d) Spalte in „Grillhütte & Helfen“, Migration (Tabelle mit RLS, Funktionen ohne anon, Zählung, Rückblick mit Ziel), Sicherung");
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
