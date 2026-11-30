/* rufe-push Version 7 (28./30.11.2026, Stand App v996): Ein Vater mit iPhone bekam Benachrichtigungen „gar nicht oder alle auf
   einmal“. Server und Apple nahmen alles an – iOS hielt sie zurück. Damit Apple Sofortiges nicht bei wenig Akku liegen lässt:
   a) Sofort-Rufe, Absagen, Nachgeholtes mit Urgency „high“, gebündelte „N neue Adler-Rufe“ und Nest-Hinweise mit „normal“
   b) TTL 24 Stunden
   c) abgelehnte Zustellungen (außer abgemeldeten Geräten) werden gezählt und protokolliert, Antwort trägt „fehler“
   d) der Schutz bleibt: Cron-Schlüssel aus dem Vault, Hinweis „NIE von Hand“ */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "rufe-push Version 7: Dringlichkeit für Sofortiges, TTL 24 h, abgelehnte Zustellungen sichtbar";
  const p = [], z = [];
  const src = fs.readFileSync(path.join(h.REPO, "supabase/functions/rufe-push/index.ts"), "utf8");
  const m = src.match(/const dringlich = (.*);/);
  if (!m) return h.ergebnis(titel, false, ["a) keine Dringlichkeitsregel (Stand vor Version 7)"]);
  const f = new Function("return " + m[1].replace(/: any/g, ""))();
  const faelle = [[{ tag: "rufe", text: "5 neue Adler-Rufe" }, false], [{ tag: "rufe", text: "Trainer T: Hallo · +2 weitere" }, true], [{ tag: "rufe", text: "💬 Eltern E: Frage" }, true],
    [{ tag: "nest-eltern" }, false], [{ tag: "absage-7" }, true], [{ tag: "adler" }, true]];
  const falsch = faelle.filter(([x, soll]) => f(x) !== soll).map(([x]) => JSON.stringify(x));
  if (falsch.length) p.push("a) falsch eingestuft: " + falsch.join(", ")); else z.push("a) gebündelt und Nest „normal“, Sofort-Rufe, Absagen, Nachgeholtes „high“");
  if (!/TTL: 86400/.test(src) || !/urgency: dringlich\(f\) \? "high" : "normal"/.test(src)) p.push("b) TTL/Urgency fehlen beim Senden"); else z.push("b) TTL 24 h, Urgency je Meldung");
  if (!/fehler\+\+/.test(src) || !/console\.error\("push abgelehnt"/.test(src) || !/sent, fehler, removed/.test(src)) p.push("c) Fehler werden nicht gezählt/protokolliert"); else z.push("c) abgelehnte Zustellungen gezählt und protokolliert");
  if (!/adler_cron_secret/.test(src) || !/NIE von Hand/.test(src)) p.push("d) Schutz fehlt"); else z.push("d) Cron-Schlüssel aus dem Vault, Hinweis „NIE von Hand“");
  return h.ergebnis(titel, !p.length, z.concat(p));
};
