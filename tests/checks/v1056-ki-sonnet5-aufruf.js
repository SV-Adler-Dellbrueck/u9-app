/* v1056 · KI-Funktionen rufen Sonnet 5 richtig auf. Bis v1055 schickten ki-uebung, ki-nachbereitung und ki-plan-pruefen
   temperature und einen Prefill („{“ als letzte Assistant-Nachricht). Sonnet 5 lehnt beides mit 400 ab; die Funktionen fielen
   still auf Haiku 4.5 zurück. Geprüft wird llmRuf aus dem echten Quelltext gegen eine Attrappe, die diese Regeln nachstellt –
   nicht die echte Schnittstelle. */
"use strict";
const fs = require("fs"), path = require("path"), { stripTypeScriptTypes } = require("module");

function attrappe(anfragen) {
  return async (url, opt) => {
    const b = JSON.parse(opt.body); anfragen.push(b);
    const alt = /-4-5(-|$)/.test(b.model), prefill = b.messages[b.messages.length - 1].role === "assistant";
    const antwort = (status, d) => ({ ok: status === 200, status, json: async () => d });
    if (!alt && (prefill || "temperature" in b || "top_p" in b || "top_k" in b)) return antwort(400, {});
    if (alt && (b.thinking || b.output_config)) return antwort(400, {});
    return antwort(200, { content: alt
      ? [{ type: "text", text: prefill ? '"ok":1}' : '{"ok":1}' }]
      : [{ type: "thinking", thinking: "" }, { type: "text", text: '{"ok":' }, { type: "text", text: "1}" }] });
  };
}

module.exports = async function (h) {
  const probleme = [], zeilen = [];
  for (const name of ["ki-uebung", "ki-nachbereitung", "ki-plan-pruefen"]) {
    const quelle = fs.readFileSync(path.join(h.REPO, "supabase/functions", name, "index.ts"), "utf8");
    const js = stripTypeScriptTypes(quelle);   // wirft bei einem Syntaxfehler
    const fn = /async function llmRuf[\s\S]*?\n}\n/.exec(js);
    if (!fn) { probleme.push(name + ": llmRuf fehlt"); continue; }
    const wunsch = (/"(claude-sonnet-[^"]+)"/.exec(quelle) || [])[1], rueckfall = (/"(claude-haiku-[^"]+)"/.exec(quelle) || [])[1];
    for (const modell of [wunsch, rueckfall]) {
      const anfragen = [], ruf = new Function("fetch", "console", fn[0] + "return llmRuf;")(attrappe(anfragen), { warn() {} });
      const res = await ruf("anthropic", "x", modell, "s", "u");
      let ok = false; try { ok = JSON.parse(res.text).ok === 1; } catch { /* unlesbar */ }
      if (!res.ok || !ok) probleme.push(name + " mit " + modell + ": Status " + res.status + ", Text " + JSON.stringify(res.text));
      else zeilen.push(name + ": " + modell + " angenommen, JSON gelesen");
    }
  }
  return h.ergebnis("v1056 KI-Aufruf passt zu Sonnet 5 und Haiku 4.5", !probleme.length, probleme.length ? probleme : zeilen);
};
