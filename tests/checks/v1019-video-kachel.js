/* v1019 · Charles 08.12.2026 (Bildschirmfoto „Ich finde hier beim Hochladen für das Video nirgendwo Video zum Termin“):
   Seit v1016 stand „Video zum Termin“ nur in der Liste elternRest. Die Ansicht „Termin verwalten“ zeigt aber nur ihre
   eigenen Kacheln – der Knopf war für Trainer unsichtbar. v1016 rief tvTrainerOpen in der Prüfung direkt auf und merkte
   es deshalb nicht.

   a) Event von gestern (Weihnachtsfeier) und von morgen: in „Termin verwalten“ steht die Kachel „Video“, ein Tipp öffnet
      tvTrainerOpen mit der Termin-Kennung.
   b) Training: keine Video-Kachel. */
"use strict";
module.exports = async function (h) {
  const titel = "v1019 Termin verwalten: Kachel „Video“ bei Events, Tipp öffnet das Hochladen";
  const probleme = [], zeilen = [];
  const T = [{ id: 7101, datum: h.tagePlus(-1), typ: "event", titel: "Weihnachtsfeier", uhrzeit: "17:45", ort: "Vereinsheim", trainer_status: {} },
             { id: 7102, datum: h.tagePlus(1), typ: "event", titel: "Elternabend", uhrzeit: "19:00", trainer_status: {} },
             { id: 7103, datum: h.tagePlus(2), typ: "training", titel: "Training", uhrzeit: "17:00", trainer_status: {} }];
  const s = await h.starten({ supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), termine: T }), hoehe: 1600 });
  const r = await s.page.evaluate(async (T) => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 80 && (typeof tmDetailOpen !== "function" || typeof tvTrainerOpen !== "function"); i++) await w(100);
    if (typeof loadKader === "function") await loadKader();
    TM_TERMINE = T.map(x => ({ ...x }));
    const aufrufe = []; window.tvTrainerOpen = id => aufrufe.push(id);
    const out = {};
    for (const t of T) {
      document.getElementById("tmd-modal")?.remove();
      tmDetailOpen(t.id, "orga"); await w(300);
      const k = [...document.querySelectorAll("#tmd-modal button, #tmd-modal a")].find(b => /^\s*Video\b/.test((b.textContent || "").replace(/\s+/g, " ").trim()) || /Video/.test(b.textContent || "") && /hochladen/.test(b.textContent || ""));
      out[t.id] = { kachel: !!k, text: k ? k.textContent.replace(/\s+/g, " ").trim() : null, verwalten: /Termin verwalten/.test((document.getElementById("tmd-modal") || {}).textContent || "") };
      if (k) { k.click(); await w(100); }
    }
    document.getElementById("tmd-modal")?.remove();
    out.aufrufe = aufrufe;
    return out;
  }, T);
  const f = s.fehler(); await s.schliessen();
  for (const id of [7101, 7102]) {
    if (!r[id].verwalten) probleme.push(`a) Termin ${id}: Ansicht „Termin verwalten“ nicht offen`);
    if (!r[id].kachel) probleme.push(`a) Termin ${id}: keine Kachel „Video“`);
  }
  if (r.aufrufe.join() !== "7101,7102") probleme.push("a) Tipp öffnet tvTrainerOpen: " + JSON.stringify(r.aufrufe));
  if (r[7103].kachel) probleme.push("b) Training zeigt eine Video-Kachel");
  if (f.length) probleme.push("Konsole: " + f.slice(0, 2).join(" | "));
  zeilen.push(`a) Event gestern/morgen: „${r[7101].text}“ · b) Training ohne Video`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
