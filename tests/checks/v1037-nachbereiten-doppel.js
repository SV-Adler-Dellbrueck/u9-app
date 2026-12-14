/* v1037 · Charles 14.12.2026 (Bild): Auf der Trainer-Startseite standen „Wie war's?“ (Training 14.12.) und darunter
   „📝 Nachbereiten – 1 offen“ – zweimal derselbe Weg. Ursache: trainerTodoLoad rief todoDoppelWeg nur, wenn es To-dos gab.
   War „Wie war's?“ zuerst fertig und sonst nichts offen, setzte trainerTodoLoad den Knopf danach ungeprüft unter das Karussell.
   a) „Wie war's?“ zuerst, kein To-do, ein Offenes: nach trainerTodoLoad steht kein „Nachbereiten“
   b) zwei Offene: „Nachbereiten – 2 offen“ bleibt als Zeile stehen */
"use strict";
module.exports = async function (h) {
  const probleme = [], zeilen = [];
  const s = await h.starten({ warten: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  const r = await s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    for (let i = 0; i < 60 && (typeof trainerTodoLoad !== "function" || typeof todoDoppelWeg !== "function"); i++) await w(100);
    const box = id => { let b = document.getElementById(id); if (!b) { b = document.createElement("div"); b.id = id; document.body.appendChild(b); } return b; };
    const slot = box("trainer-todo-slot"), unten = box("home-nachbereiten");
    window.sbToken = () => "x.e30.y"; window.trainerMe = async () => "Trainer A"; window.fazitOffene = async () => [];
    const o = {};
    for (const n of [1, 2]) {
      window.ebOffeneZahl = async () => n;
      slot.innerHTML = ""; unten.innerHTML = "";
      window._wieWarsKey = "d2026-12-14"; todoDoppelWeg();     // „Wie war's?“ ist zuerst fertig
      await trainerTodoLoad(); await w(50);
      o["n" + n] = { slot: slot.textContent.replace(/\s+/g, " ").trim(), unten: unten.textContent.replace(/\s+/g, " ").trim() };
    }
    return o;
  });
  const fe = s.fehler(); await s.schliessen();
  if (r.n1.slot || r.n1.unten) probleme.push("a) " + JSON.stringify(r.n1)); else zeilen.push("a) „Wie war's?“ zuerst, ein Offenes: kein zweites „Nachbereiten“");
  if (!/Nachbereiten – 2 offen/.test(r.n2.unten)) probleme.push("b) " + JSON.stringify(r.n2)); else zeilen.push("b) zwei Offene: „Nachbereiten – 2 offen“ bleibt als Zeile");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis("v1037 „Nachbereiten – 1 offen“ nicht doppelt neben „Wie war's?“", !probleme.length, probleme.length ? probleme : zeilen);
};
