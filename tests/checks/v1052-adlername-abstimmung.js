/* v1052 · Charles 22.12.2026: „Baue die Abstimmung für den Namen des Maskottchens in der Eltern-App oben als Info-Kachel ein mit
   Verlinkung in die Kabine zur Abstimmung.“
   a) Namenssuche vorbei, Kabinen-Wahl aus der Namenssuche aktiv, eigenes Kind hat noch nicht gewählt: Kachel ganz vorn in
      „Für euch“ (adlername-slot) mit Frage, allen Namen und Knopf „🗳️ Zur Abstimmung in der Kabine“ (≥ 44 px).
   b) Der Knopf startet die Kabine und rollt zur Abstimmung (#kab-wahl).
   c) Hat das Kind gewählt, verschwindet die Kachel; ohne aktive Wahl ebenso. */
"use strict";
module.exports = async function (h) {
  const titel = "v1052 Namens-Abstimmung des Adlers als Kachel in „Für euch“, Weg in die Kabine";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  let stimmen = [], aktiv = true;
  const s = await h.starten({ start: "/eltern/index.html", warten: 900, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
    namenssuche: u => /wahl_id=is\.null/.test(u.search) ? [] : [{ wahl_id: 1 }],
    kabinen_wahl: () => aktiv ? [{ id: 1, frage: "Wie soll unser Adler heißen?", optionen: ["Name A", "Name B", "Name C", "Name D", "Name E", "Name F"] }] : [],
    kabinen_wahl_stimmen: () => stimmen }) });
  const lauf = async () => s.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && typeof adlernameElternKarte !== "function"; i++) await w(100);
    if (typeof adlernameWahlKarte !== "function") return { fehlt: "adlernameWahlKarte fehlt (Stand vor v1052)" };
    let slot = document.getElementById("adlername-slot");
    if (!slot) { slot = document.createElement("div"); slot.id = "adlername-slot"; document.body.appendChild(slot); }
    window._elternKids = [{ spieler_id: 1, kader: { id: 1, name: "Kind A" } }];
    await adlernameElternKarte();
    const k = slot.querySelector(".an-wahl-knopf");
    return { text: txt(slot), namen: slot.querySelectorAll(".an-wahl-name").length, h: k ? Math.round(k.getBoundingClientRect().height) : 0, vorn: !!document.getElementById("fe-bahn") && document.getElementById("fe-bahn").firstElementChild === slot };
  }).catch(x => ({ fehler: String(x) }));
  const a = await lauf();
  let b = null;
  if (!a.fehlt && !a.fehler) b = await s.page.evaluate(async () => {
    let gestartet = false, gerollt = false;
    window.elternKabineStart = async () => { gestartet = true; const d = document.createElement("div"); d.id = "kab-wahl"; d.innerHTML = "<b>Wahl</b>"; d.scrollIntoView = () => { gerollt = true; }; document.body.appendChild(d); };
    await adlernameZurWahl();
    document.getElementById("kab-wahl")?.remove();
    return { gestartet, gerollt };
  });
  stimmen = [{ spieler_id: 1 }]; const c1 = a.fehlt || a.fehler ? null : await lauf();
  stimmen = []; aktiv = false; const c2 = a.fehlt || a.fehler ? null : await lauf();
  const fe = s.fehler(); await s.schliessen();
  if (a.fehlt || a.fehler) return h.ergebnis(titel, false, [a.fehlt || a.fehler]);
  pruef(/Wie soll unser Adler heißen\? Jetzt abstimmen!/.test(a.text) && a.namen === 6 && /Zur Abstimmung in der Kabine/.test(a.text) && a.h >= 44,
    `a) Kachel mit 6 Namen, Knopf ${a.h} px` + (a.vorn ? ", ganz vorn in „Für euch“" : ""), "a) " + JSON.stringify(a));
  pruef(b && b.gestartet && b.gerollt, "b) Knopf öffnet die Kabine und rollt zur Abstimmung", "b) " + JSON.stringify(b));
  pruef(c1 && c1.text === "" && c2 && c2.text === "", "c) nach der Stimme und ohne aktive Wahl keine Kachel", "c) " + JSON.stringify([c1, c2]));
  pruef(!fe.length, "keine Konsolenfehler", "Konsolenfehler: " + fe.join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
