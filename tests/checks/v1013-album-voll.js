/* v1013 · Rückmeldung eines Vaters (Charles 07.12.2026): „Es sind schon 6 Fotos im Album“ beim Hochladen in eine Steckbrief-
   Kachel, obwohl oben „1 von 4“ stand – ältere Fotos (Porträt, Frei) zählen mit, stehen aber in keiner Kachel.
   a) Bei vollem Album ist die leere Kachel ein Knopf (keine Dateiwahl) und öffnet ein Fenster (role=dialog, oben) mit allen
      Fotos, ihrem jetzigen Zweck und je „Für „Beim Sport“ nehmen“ und „Löschen“ (≥ 44 px).
   b) „nehmen“ ändert nur den Zweck dieses Fotos (PATCH zweck=sport), das Fenster schließt.
   c) „Löschen“ löscht das Foto (nach Rückfrage); danach bietet das Fenster „Neues Foto für „Beim Sport““ an.
   d) Mit Platz im Album bleibt die leere Kachel die Dateiwahl wie bisher.
   Seit derselben Version passen 10 statt 6 Fotos ins Album (Charles 07.12.2026) – „voll“ heißt hier 10. */
"use strict";
module.exports = async function (h) {
  const titel = "v1013 Steckbrief: volles Album – vorhandenes Foto für die Kachel nehmen oder eines löschen";
  const probleme = [], zeilen = [];
  const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
  const TOKEN = b64({ alg: "none" }) + "." + b64({ email: "eltern@example.org", sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600 }) + ".x";
  const fotos = n => [["portraet"], ["frei"], ["frei"], ["frei"], ["frei"], ["aktion"], ["jubel"], ["team"], ["frei"], ["frei"]].slice(0, n).map(([z], i) => ({ id: i + 1, spieler_id: 1, zweck: z, pfad: `1/album/${i}.jpg`, karte: false, created_at: "2026-10-0" + (i + 1) }));
  const lauf = async (n, schritte) => {
    let db = fotos(n);
    const e = await h.starten({ start: "/eltern/index.html?portal", angemeldet: false, warten: 1200, breite: 390, hoehe: 844,
      supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), profiles: [{ role: "parent" }], dsgvo_consent: [{ version: "x" }],
        eltern_kinder: [{ spieler_id: 1, label: "", kader: { id: 1, name: "Kind A", nr: 7 } }], kind_fanfacts: [{ spieler_id: 1, hobby: "Lego" }],
        kind_foto: (u, req) => {
          const id = Number((u.searchParams.get("id") || "").replace("eq.", ""));
          if (req.method() === "GET") return db;
          if (req.method() === "PATCH") { const b = JSON.parse(req.postData() || "{}"); db = db.map(f => f.id === id ? { ...f, ...b } : f); return { status: 204, body: "" }; }
          if (req.method() === "DELETE") { db = db.filter(f => f.id !== id); return { status: 204, body: "" }; }
          return { status: 201, body: "" };
        } }) });
    await e.page.evaluate(t => { localStorage.setItem("adler_sb_auth_eltern", JSON.stringify({ access_token: t, refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 })); }, TOKEN);
    await e.page.reload({ waitUntil: "networkidle" });
    await e.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      window.fotoLoadImage = async () => { const c = document.createElement("canvas"); c.width = 300; c.height = 400; const x = c.getContext("2d"); x.fillStyle = "#2f855a"; x.fillRect(0, 0, 300, 400); const i = new Image(); i.src = c.toDataURL(); await new Promise(r => i.onload = r); return i; };
      for (let i = 0; i < 50 && !document.querySelector("#steckbrief-slot .sb-karte-los"); i++) await w(150);
      document.querySelector("#steckbrief-slot .sb-karte-los").click();
      for (let i = 0; i < 40 && document.querySelectorAll("#fanfacts-modal .sb-foto").length < 4; i++) await w(100);
      await w(300);
    });
    const r = await schritte(e);
    const fe = e.fehler().filter(f => !/Failed to load resource|net::ERR/.test(f)); const gesendet = e.gesendet; await e.schliessen();
    return { r, fe, gesendet };
  };
  const voll = await lauf(10, async (e) => {
    const out = await e.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms)), o = {};
      const kachel = [...document.querySelectorAll("#fanfacts-modal .sb-foto")].find(k => /Beim Sport/.test(k.textContent));
      o.tag = kachel ? kachel.tagName : ""; o.datei = !!(kachel && kachel.querySelector("input[type=file]"));
      if (typeof sbAlbumVoll !== "function") return { alt: true };
      kachel.click(); for (let i = 0; i < 20 && !document.getElementById("sb-album-voll"); i++) await w(100); await w(300);
      const d = document.getElementById("sb-album-voll"), mitte = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      o.dialog = d ? d.getAttribute("role") + "/" + d.getAttribute("aria-modal") : ""; o.oben = !!(d && mitte && d.contains(mitte));
      o.bilder = d ? d.querySelectorAll(".sbv-bild").length : 0;
      o.nehmen = d ? [...d.querySelectorAll("button")].filter(b => /Für „Beim Sport“ nehmen/.test(b.textContent)).length : 0;
      o.loeschen = d ? [...d.querySelectorAll("button")].filter(b => /Löschen/.test(b.textContent)).length : 0;
      o.min = d ? Math.min(...[...d.querySelectorAll("button")].map(b => b.getBoundingClientRect().height)) : 0;
      o.zweck = d ? /Jetzt: Frei/.test(d.textContent) && /Jetzt: Porträt/.test(d.textContent) : false;
      return o;
    });
    await e.page.screenshot({ path: process.env.V1013_BILD || "/dev/null" }).catch(() => {});
    if (out.alt) return out;
    const b = await e.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      const k = [...document.querySelectorAll("#sb-album-voll button")].find(x => /nehmen/.test(x.textContent)); k.click(); await w(600);
      return { zu: !document.getElementById("sb-album-voll"), sport: !!document.querySelector("#fanfacts-modal .sb-foto.voll") && [...document.querySelectorAll("#fanfacts-modal .sb-foto.voll")].some(x => /Beim Sport/.test(x.textContent)) };
    });
    return { ...out, b };
  });
  if (voll.r.alt) return h.ergebnis(titel, false, ["kein Auswahlfenster bei vollem Album (Stand vor v1013)"]);
  const t = voll.r;
  if (t.tag !== "BUTTON" || t.datei || t.dialog !== "dialog/true" || !t.oben || t.bilder !== 10 || t.nehmen !== 10 || t.loeschen !== 10 || t.min < 44 || !t.zweck) probleme.push("a) " + JSON.stringify(t));
  else zeilen.push("a) volle Kachel = Knopf → Fenster oben mit 10 Fotos, Zweck, „nehmen“ und „Löschen“ (≥ 44 px)");
  const patch = voll.gesendet.filter(g => g.methode === "PATCH" && /kind_foto$/.test(g.pfad));
  if (patch.length !== 1 || !/"zweck":"sport"/.test(JSON.stringify(patch[0].body || "")) || !t.b.zu || !t.b.sport) probleme.push("b) " + JSON.stringify({ patch, b: t.b }));
  else zeilen.push("b) „nehmen“ → PATCH zweck=sport, Fenster zu, Kachel „Beim Sport“ gefüllt");
  const loesch = await lauf(10, async (e) => e.page.evaluate(async () => {
    const w = ms => new Promise(x => setTimeout(x, ms));
    window.frageJaNein = async () => true;
    await sbAlbumVoll(1, "sport"); await w(300);
    [...document.querySelectorAll("#sb-album-voll button")].filter(b => /Löschen/.test(b.textContent))[1].click(); await w(800);
    const d = document.getElementById("sb-album-voll");
    return { neu: !!(d && [...d.querySelectorAll("label")].some(l => /Neues Foto für „Beim Sport“/.test(l.textContent) && l.querySelector("input[type=file]"))), bilder: d ? d.querySelectorAll(".sbv-bild").length : 0 };
  }));
  const del = loesch.gesendet.filter(g => g.methode === "DELETE" && /kind_foto$/.test(g.pfad));
  if (del.length !== 1 || !loesch.r.neu || loesch.r.bilder !== 9) probleme.push("c) " + JSON.stringify({ del: del.length, ...loesch.r }));
  else zeilen.push("c) „Löschen“ → ein DELETE, danach „Neues Foto für „Beim Sport““ mit Dateiwahl, 9 Fotos");
  const platz = await lauf(9, async (e) => e.page.evaluate(() => { const k = [...document.querySelectorAll("#fanfacts-modal .sb-foto")].find(x => /Beim Sport/.test(x.textContent)); return { tag: k ? k.tagName : "", datei: !!(k && k.querySelector("input[type=file]")) }; }));
  if (platz.r.tag !== "LABEL" || !platz.r.datei) probleme.push("d) " + JSON.stringify(platz.r)); else zeilen.push("d) mit Platz bleibt die Kachel die Dateiwahl");
  const fe = voll.fe.concat(loesch.fe, platz.fe); if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
