/* v1031 · Charles 13.12.2026 (zwei Bildschirmfotos aus dem Eltern-Bereich):
   „Die Abstimmung für den 16.07. erst 4 Wochen vorher als Kachel oben einblenden. Also Termin in der Liste drin haben.
    Und wie war's nicht für ausgefallene Termine.“
   a) „Spielt ihr mit?“ in „Für euch“: Kinder-Eltern-Turnier in 40 Tagen → keine Karte; in 20 Tagen → Karte
   b) „Wie war's?“ (Eltern-Puls): ein abgesagtes Training von gestern → keine Frage; dasselbe Training ohne Absage → Frage */
"use strict";
module.exports = async function (h) {
  const titel = "v1031 Eltern: „Spielt ihr mit?“ erst 4 Wochen vorher, kein „Wie war's?“ zu ausgefallenen Terminen";
  const probleme = [], zeilen = [];
  const tok = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  let fall = { turnierTage: 40, abgesagt: true };
  const termine = u => {
    const q = decodeURIComponent(String((u && u.search) || ""));
    if (/eltern_turnier=is\.true/.test(q)) return [{ id: 120, typ: "event", titel: "Kinder-Eltern-Turnier", datum: h.tagePlus(fall.turnierTage), uhrzeit: "16:45:00", eltern_turnier: true }];
    if (/datum=lt\./.test(q)) return [{ id: 64, typ: "training", titel: "Training", datum: h.tagePlus(-1), platz_status: fall.abgesagt ? "abgesagt" : "normal", platz_status_note: fall.abgesagt ? "Zu wenige Kinder" : null }];
    return [];
  };
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), termine, rueckmeldungen: [], event_puls: [], event_mitspieler: (u, req) => req.method() !== "GET" ? { status: 201, body: "[]" } : [],
    rpc: { eltern_dabei: [] } }) });
  await s.page.exposeFunction("__fall", f => { fall = f; });
  const r = await s.page.evaluate(async t => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && (typeof mitspielenObenLoad !== "function" || typeof pulsNudgeLoad !== "function"); i++) await w(100);
    if (typeof mitspielenObenLoad !== "function" || typeof pulsNudgeLoad !== "function") return { fehlt: true };
    window.sbToken = () => t; window._sbUid = () => "u-e";
    window._elternKids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A" } }];
    try { localStorage.removeItem("adler_ms_weg_120"); } catch (e) {}
    const slot = id => document.getElementById(id) || (() => { const s = document.createElement("div"); s.id = id; document.body.appendChild(s); return s; })();
    slot("mitspielen-slot"); slot("puls-nudge-slot");   // Plätze vorher anlegen – beide Lader brechen ohne ihren Platz ab
    const o = {};
    await window.__fall({ turnierTage: 40, abgesagt: true });
    await mitspielenObenLoad(); await w(100); o.ms40 = !!slot("mitspielen-slot").querySelector(".ms-oben");
    await window.__fall({ turnierTage: 20, abgesagt: true });
    await mitspielenObenLoad(); await w(100); o.ms20 = txt(slot("mitspielen-slot").querySelector(".ms-oben")).slice(0, 60);
    await pulsNudgeLoad(); await w(100); o.pulsAbgesagt = slot("puls-nudge-slot").innerHTML.trim().length > 0;
    await window.__fall({ turnierTage: 20, abgesagt: false });
    await pulsNudgeLoad(); await w(100); o.pulsNormal = /Wie war/.test(txt(slot("puls-nudge-slot")));
    return o;
  }, tok("u-e")).catch(x => ({ fehler: String(x) }));
  await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["mitspielenObenLoad oder pulsNudgeLoad fehlt"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  if (r.ms40 || !/Spielt ihr mit/i.test(r.ms20)) probleme.push("a) " + JSON.stringify({ ms40: r.ms40, ms20: r.ms20 }));
  else zeilen.push("a) „Spielt ihr mit?“: in 40 Tagen keine Karte, in 20 Tagen „" + r.ms20 + "…“");
  if (r.pulsAbgesagt || !r.pulsNormal) probleme.push("b) " + JSON.stringify({ abgesagt: r.pulsAbgesagt, normal: r.pulsNormal }));
  else zeilen.push("b) „Wie war's?“: zum ausgefallenen Training keine Frage, zum gelaufenen schon");
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
