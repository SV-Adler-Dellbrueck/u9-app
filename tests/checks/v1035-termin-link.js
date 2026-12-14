/* v1035 · Charles 14.12.2026 (Entwurf freigegeben): „eine url einstellen in die Termine. Für die Eltern zum nachsehen. Vielleicht ist
   die auch direkt über eine Kachel anzuklicken.“
   a) Startkarte: am Vortag ein Knopf „🔗 Spielplan online ›“ (≥ 44 px, neuer Tab, rel noopener), in drei Tagen keiner; javascript:
      und http:// werden nie gezeigt
   b) Termin-Fenster der Eltern: der Link unter den Unterlagen mit Adresse und „öffnet in neuem Tab“
   c) Trainer: „🔗 Link hinzufügen“ öffnet Titel und Adresse; http:// wird abgewiesen (kein POST), https:// geht als POST termin_link
   d) Migration: eigene Tabelle mit RLS, nur https, höchstens drei, schreiben nur Trainer, kein anon; termin_link in der Sicherung */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1035 Link am Termin: Editor, Termin-Fenster, Startkarte am Vortag";
  const probleme = [], zeilen = [];
  const tok = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  const links = [{ id: 1, termin_id: 300, titel: "Spielplan online", url: "https://turnier.example.org/plan?x=1" },
    { id: 2, termin_id: 300, titel: "Böse", url: "javascript:alert(1)" }, { id: 3, termin_id: 300, titel: "Alt", url: "http://example.org/a" },
    { id: 4, termin_id: 301, titel: "Später", url: "https://example.org/spaeter" }];
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 390, hoehe: 900, supabase: h.supabaseAttrappe({
    kader: h.kaderZeilen(), rueckmeldungen: [],
    termin_link: (u, req) => {
      if (req.method() !== "GET") return { status: 201, body: "[]" };
      const q = u.searchParams.get("termin_id") || "", ids = (q.match(/\d+/g) || []).map(Number);
      return links.filter(x => ids.includes(x.termin_id)).map(x => (/select=id,/.test(u.search) ? x : { termin_id: x.termin_id, titel: x.titel, url: x.url }));
    } }) });
  const r = await s.page.evaluate(async ([t, morgen, spaeter]) => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && typeof terminAnhangFertig !== "function"; i++) await w(100);
    if (typeof tlStartHtml !== "function") return { fehlt: true };
    window.sbToken = () => t; window._sbUid = () => "u-e";
    const o = {};
    await taAnzahlLaden([300, 301]);
    const box = document.createElement("div"); document.body.appendChild(box);
    box.innerHTML = tlStartHtml({ id: 300, datum: morgen }) + `<hr>` + tlStartHtml({ id: 301, datum: spaeter });
    const a = [...box.querySelectorAll("a")];
    o.start = a.map(x => ({ text: txt(x), href: x.getAttribute("href"), target: x.target, rel: x.rel, h: Math.round(x.getBoundingClientRect().height) }));
    o.startHtml = box.innerHTML;
    const td = document.createElement("div"); td.id = "td-anhang"; document.body.appendChild(td);
    await taEltern(300); await w(50);
    o.fenster = { text: txt(td), anker: td.querySelectorAll("a").length, html: td.innerHTML };
    const ta = document.createElement("div"); ta.id = "ta-slot"; document.body.appendChild(ta);
    await taTrainer(301); await w(50);
    const k = document.getElementById("tl-knopf");
    o.trainer = { knopf: k ? [txt(k), Math.round(k.getBoundingClientRect().height)] : null, zeilen: ta.querySelectorAll(".tl-zeile").length };
    k && k.click(); await w(50);
    o.form = { titel: !!document.getElementById("tl-titel"), url: !!document.getElementById("tl-url") };
    if (o.form.url) {
      document.getElementById("tl-url").value = "http://example.org/x"; await tlSpeichern(301); await w(100);
      document.getElementById("tl-url").value = "https://example.org/neu"; await tlSpeichern(301); await w(200);
    }
    return o;
  }, [tok("u-e"), h.tagePlus(1), h.tagePlus(3)]).catch(x => ({ fehler: String(x) }));
  const g = s.gesendet.slice(); await s.schliessen();
  if (r.fehlt) return h.ergebnis(titel, false, ["tlStartHtml fehlt (Stand vor v1035)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  const st = r.start;
  if (st.length !== 1 || !/Spielplan online/.test(st[0].text) || st[0].href !== "https://turnier.example.org/plan?x=1" || st[0].target !== "_blank"
      || !/noopener/.test(st[0].rel) || st[0].h < 44 || /javascript:|http:\/\//.test(r.startHtml))
    probleme.push("a) " + JSON.stringify(st));
  else zeilen.push(`a) Startkarte am Vortag: „${st[0].text}“ ${st[0].h} px, neuer Tab; in drei Tagen nichts; javascript:/http:// nie`);
  if (r.fenster.anker !== 1 || !/Link zum Termin/.test(r.fenster.text) || !/turnier\.example\.org · öffnet in neuem Tab/.test(r.fenster.text) || /javascript:|http:\/\//.test(r.fenster.html))
    probleme.push("b) " + JSON.stringify(r.fenster));
  else zeilen.push("b) Termin-Fenster: „🔗 Link zum Termin“ mit Adresse, nur der https-Link");
  const post = g.filter(x => /rest\/v1\/termin_link$/.test(x.pfad) && x.methode === "POST").map(x => x.body);
  if (!r.trainer.knopf || !/Link hinzufügen/.test(r.trainer.knopf[0]) || r.trainer.knopf[1] < 44 || !r.form.titel || !r.form.url
      || post.length !== 1 || !post[0] || post[0].url !== "https://example.org/neu" || post[0].termin_id !== 301 || post[0].titel !== "Spielplan online")
    probleme.push("c) " + JSON.stringify({ t: r.trainer, f: r.form, post }));
  else zeilen.push(`c) Trainer: „${r.trainer.knopf[0]}“ → Titel und Adresse; http:// abgewiesen, https:// gespeichert`);
  const lies = f => { try { return fs.readFileSync(path.join(h.REPO, f), "utf8"); } catch (e) { return ""; } };
  const mig = lies("supabase/migrations/20261214_v1035_termin_link.sql");
  const ok = [/create table if not exists public\.termin_link/.test(mig), /alter table public\.termin_link enable row level security/.test(mig),
    /url ~ '\^https:\/\//.test(mig), /hoechstens drei links/.test(mig), /for insert to authenticated with check \(public\.is_trainer\(\)\)/.test(mig),
    /revoke all on public\.termin_link from anon/.test(mig), /"termin_link"/.test(lies("views.js"))];
  if (ok.some(x => !x)) probleme.push("d) " + JSON.stringify(ok));
  else zeilen.push("d) Migration (RLS, nur https, höchstens drei, nur Trainer schreiben, ohne anon), Sicherung");
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
