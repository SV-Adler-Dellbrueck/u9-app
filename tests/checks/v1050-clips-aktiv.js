/* v1050 · Clips freigeschaltet (Charles 20.12.2026): Der Worker adler-clips steht (R2-Bucket im EU-Rechtsraum), die App trägt
   seine echte Adresse statt des Platzhalters.
   a) TC_WORKER ist kein Platzhalter mehr, sondern eine https-Adresse auf workers.dev
   b) tcAktiv() ist true, der Clip-Bereich erscheint damit im Termin (am echten DOM: tcSlotHtml liefert Inhalt) */
"use strict";
module.exports = async function (h) {
  const titel = "v1050 Clips freigeschaltet: echte Worker-Adresse statt Platzhalter, tcAktiv() true";
  const probleme = [], zeilen = [];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
  try {
    const r = await s.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 60 && typeof tcAktiv !== "function"; i++) await w(100);
      if (typeof tcAktiv !== "function") return { fehlt: true };
      const d = new Date(), heute = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      let slot = "";
      try { slot = typeof tcSlotHtml === "function" ? tcSlotHtml({ id: 1, typ: "spiel", datum: heute }) : ""; } catch (e) { slot = "FEHLER " + e.message; }
      return { adresse: TC_WORKER, aktiv: tcAktiv(), slot: !!slot && !/^FEHLER/.test(slot) };
    });
    if (r.fehlt) probleme.push("tcAktiv fehlt (Modul md-termin-anhang.js nicht geladen)");
    else {
      const ok = /^https:\/\/adler-clips\.[a-z0-9-]+\.workers\.dev$/.test(r.adresse) && !/\.WORKER\./.test(r.adresse);
      ok ? zeilen.push("a) TC_WORKER = " + r.adresse) : probleme.push("a) TC_WORKER ist noch Platzhalter oder keine workers.dev-Adresse: " + r.adresse);
      r.aktiv && r.slot ? zeilen.push("b) tcAktiv() true, Clip-Bereich wird im Termin gerendert") : probleme.push("b) " + JSON.stringify({ aktiv: r.aktiv, slot: r.slot }));
    }
  } finally { await s.schliessen(); }
  return h.ergebnis(titel, probleme.length === 0, probleme.length ? probleme : zeilen);
};
