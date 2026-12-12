/* v1029 · Kabinen-Code ohne Ersatzwert im Quelltext (Tiefenprüfung v1028, 2d „Kabinen-Code und Trainer-PIN“)
   Der frühere Ersatzwert in md-kabine.js war öffentlich, in Millisekunden umkehrbar und zugleich der gespeicherte Code.
   a) Quelltext: md-kabine.js trägt keinen 64-stelligen Hash mehr.
   b) Elterngerät ohne geladenen Code (kein Eintrag in kabine_config, leerer Speicher): die Kabine geht nicht zu,
      es kommt ein Hinweis – sonst käme das Kind ohne Netz nicht wieder heraus.
   c) Mit Code aus der Datenbank: die Kabine geht zu, ein falscher Code hält sie zu, der richtige öffnet sie.
   d) Kabine schon offen (Neuladen), Code verloren: der Ausgang sagt, dass der Code fehlt, zählt keinen Fehlversuch.
   e) Trainer ändert den Code (Gegenprüfung): der Ausgang hat nur ein Ziffernfeld mit genau vier Stellen. „12345“ und
      „12a4“ gehen nicht hinaus (sonst käme ohne Ersatzwert niemand mehr aus der Kabine), vier Ziffern schon – als Hash.
   f) Token abgelaufen (App über eine Stunde im Hintergrund), Erneuerung möglich (Gegenprüfung): kabineCodeHash erneuert erst
      (sbTokenFrisch) und lädt dann den Code – sonst hieße es beim ersten Tipp „braucht einmal Internet“, obwohl Netz da ist.
   Das Kindergerät fragt kabine_config nie ab und braucht den Code nicht (kein Erwachsenen-Ausgang) – das hält v592 fest. */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
module.exports = async function (h) {
  const titel = "v1029 Kabinen-Code: kein Ersatzwert im Quelltext, kein Einsperren ohne Code";
  const probleme = [], zeilen = [];
  // a) Quelltext
  const q = fs.readFileSync(path.join(h.REPO, "md-kabine.js"), "utf8");
  const hashes = (q.match(/["'][0-9a-f]{64}["']/g) || []).length;
  if (hashes) probleme.push(`a) md-kabine.js enthält ${hashes} Hash-Literal(e)`);
  zeilen.push("a) md-kabine.js ohne Hash-Literal");

  const TESTCODE = "9876";                                   // nur für diese Prüfung, nirgends sonst verwendet
  const hash = crypto.createHash("sha256").update(TESTCODE).digest("hex");
  const lauf = async (zeilenDb, schritt) => {
    const s = await h.starten({ start: "/eltern/index.html", warten: 2500, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), kabine_config: zeilenDb }) });
    const r = await s.page.evaluate(schritt, TESTCODE).catch(e => ({ fehler: String(e) }));
    const f = s.fehler(); await s.schliessen();
    return { r, f };
  };
  const vorbereiten = `
    const w = ms => new Promise(x => setTimeout(x, ms));
    const bis = async (f, n) => { for (let i = 0; i < (n || 60) && !f(); i++) await w(50); return f(); };
    for (let i = 0; i < 80 && typeof kabineOpen !== "function"; i++) await w(50);
    try { localStorage.removeItem("adler_kabine_hash"); localStorage.removeItem("adler_kabine_aktiv"); localStorage.removeItem("adler_kabcode_fehl"); } catch (e) {}
    window._elternKids = [{ spieler_id: 1, label: "", kader: { id: 1, name: "Kind A", nr: 6 } }];
    const toasts = []; const t0 = window.toast; window.toast = (m, a) => { toasts.push(String(m)); try { t0 && t0(m, a); } catch (e) {} };
    const tippe = async code => { for (const z of code) await kabineCodeTip(z); await w(150); };`;

  // b) ohne Code
  const b = await lauf([], new Function("code", `return (async () => { ${vorbereiten}
    await kabineOpen(); await w(300);
    return { kabine: !!document.getElementById("kabine"), aktiv: kabineAktiv(), toast: toasts.join(" | ") };
  })();`));
  if (b.r.fehler || b.r.kabine || b.r.aktiv || !/Internet/.test(b.r.toast || "")) probleme.push(`b) ${JSON.stringify(b.r)}`);
  zeilen.push("b) ohne geladenen Code: Kabine bleibt offen, Hinweis „… braucht einmal Internet …“");

  // c) mit Code aus der Datenbank
  const c = await lauf([{ id: 1, code_hash: hash }], new Function("code", `return (async () => { ${vorbereiten}
    await kabineOpen(); await bis(() => document.getElementById("kabine"));
    const out = { kabine: !!document.getElementById("kabine"), aktiv: kabineAktiv() };
    kabineExit(); await bis(() => document.getElementById("kabexit"));
    await tippe("1111");
    out.falsch = (document.getElementById("kabexit-err") || {}).textContent || "";
    out.nachFalsch = !!document.getElementById("kabine");
    await tippe(code);
    out.nachRichtig = !!document.getElementById("kabine"); out.aktivDanach = kabineAktiv();
    return out;
  })();`));
  const cr = c.r || {};
  if (cr.fehler || !cr.kabine || !cr.aktiv || !/Falscher Code/.test(cr.falsch) || !cr.nachFalsch || cr.nachRichtig || cr.aktivDanach) probleme.push(`c) ${JSON.stringify(cr)}`);
  zeilen.push("c) mit Code: Kabine zu, falscher Code hält sie zu, richtiger öffnet");

  // d) offen, Code verloren
  const d = await lauf([], new Function("code", `return (async () => { ${vorbereiten}
    try { localStorage.setItem("adler_kabine_aktiv", "1"); } catch (e) {}
    await kabineOpen(); await bis(() => document.getElementById("kabine"));
    kabineExit(); await bis(() => document.getElementById("kabexit"));
    await tippe(code);
    return { kabine: !!document.getElementById("kabine"), meldung: (document.getElementById("kabexit-err") || {}).textContent || "",
             fehlversuche: localStorage.getItem("adler_kabcode_fehl") };
  })();`));
  const dr = d.r || {};
  if (dr.fehler || !dr.kabine || !/noch nicht geladen/.test(dr.meldung) || dr.fehlversuche) probleme.push(`d) ${JSON.stringify(dr)}`);
  zeilen.push("d) offen ohne Code: „… noch nicht geladen …“, kein Fehlversuch gezählt");

  // e) Code-Editor in der Trainer-App
  const e = await (async () => {
    const s = await h.starten({ warten: 2000, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen() }) });
    const r = await s.page.evaluate(async code => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      document.getElementById("pin-gate")?.remove();
      const toasts = []; const t0 = window.toast; window.toast = (m, a) => { toasts.push(String(m)); try { t0 && t0(m, a); } catch (e) {} };
      await adlerWeltOpen(); await w(200);
      const el = document.getElementById("aw-kabinencode");
      const out = { feld: !!el, maxlength: el && el.getAttribute("maxlength"), pattern: el && el.getAttribute("pattern") };
      for (const v of ["12345", "12a4"]) { el.value = v; await kabineCodeSave(); await w(150); }
      out.toasts = toasts.slice();
      el.value = code; await kabineCodeSave(); await w(300);
      out.gespeichert = toasts.slice(out.toasts.length);
      document.getElementById("aw-modal")?.remove();
      return out;
    }, TESTCODE).catch(e => ({ fehler: String(e) }));
    await s.supabaseRuhig();
    const posts = s.gesendet.filter(x => /kabine_config/.test(x.pfad)).map(x => x.body && x.body.code_hash);
    const f = s.fehler(); await s.schliessen();
    return { r, f, posts };
  })();
  const er = e.r || {};
  if (er.fehler || !er.feld || er.maxlength !== "4" || er.pattern !== "[0-9]{4}" || (er.toasts || []).filter(t => /Genau vier Ziffern/.test(t)).length !== 2
      || e.posts.length !== 1 || e.posts[0] !== hash) probleme.push(`e) ${JSON.stringify(er)} · POST kabine_config: ${e.posts.length} (Hash des Prüfcodes: ${e.posts[0] === hash})`);
  zeilen.push("e) Code-Editor: „12345“ und „12a4“ abgelehnt („Genau vier Ziffern …“), vier Ziffern gespeichert");

  // f) abgelaufener Token: erst erneuern, dann laden (die Attrappe gibt den Code nur dem erneuerten Token)
  const f6 = await (async () => {
    const tok = "x." + Buffer.from(JSON.stringify({ sub: "u-eltern" })).toString("base64") + ".y";
    const s = await h.starten({ start: "/trainer/index.html", angemeldet: false, warten: 1500, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(),
      kabine_config: (u, req) => (/Bearer x\./.test(req.headers().authorization || "") ? [{ id: 1, code_hash: hash }] : []),
      auth: { token: { access_token: tok, refresh_token: "r-neu", expires_in: 3600 } } }) });
    const r = await s.page.evaluate(new Function("code", `return (async () => { ${vorbereiten}
      localStorage.setItem("adler_sb_auth", JSON.stringify({ access_token: "abgelaufen", refresh_token: "r-alt", expires_at: Math.floor(Date.now() / 1000) - 60 }));
      await kabineOpen(); await bis(() => document.getElementById("kabine"));
      return { kabine: !!document.getElementById("kabine"), code: !!localStorage.getItem("adler_kabine_hash"), toast: toasts.join(" | ") };
    })();`), TESTCODE).catch(e => ({ fehler: String(e) }));
    const fe = s.fehler(); await s.schliessen();
    return { r, f: fe };
  })();
  const fr = f6.r || {};
  if (fr.fehler || !fr.kabine || !fr.code || /Internet/.test(fr.toast || "")) probleme.push(`f) ${JSON.stringify(fr)}`);
  zeilen.push("f) abgelaufener Token: erst erneuert, Code geladen, Kabine zu");

  const f = [].concat(b.f, c.f, d.f, e.f, f6.f);
  if (f.length) probleme.push("Konsole: " + f.slice(0, 3).join(" | "));
  return h.ergebnis(titel, !probleme.length, zeilen.concat(probleme));
};
