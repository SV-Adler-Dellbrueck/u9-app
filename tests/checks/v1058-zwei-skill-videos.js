/* v1058 · Charles 26.12.2026: „Das sind die beiden Videos für den Skill des Monats … Übersteiger.“ Zwei Links im Feld video_url, durch
   Leerzeichen getrennt. a) zwei Abspielflächen (≥ 150 px) mit „Video 1“/„Video 2“, vor dem Tipp keine Anfrage an YouTube, der Hinweis einmal;
   b) Tipp lädt genau dieses Video; das zweite hält das erste an; c) ein einzelner Link sieht aus wie bisher; d) Editor: zwei Links gehen durch,
   ein kaputter zweiter nicht, höchstens drei; e) 320 px ohne Querscrollen. */
"use strict";
module.exports = async function (h) {
  const titel = "v1058 Skill des Monats mit zwei Videos", probleme = [], zeilen = [], pruef = (b, ok, nein) => b ? zeilen.push(ok) : probleme.push(nein);
  const U = "https://www.youtube.com/watch?v=AAAAAAAAAAA https://youtu.be/BBBBBBBBBBB?is=xyz";
  const s = await h.starten({ breite: 320, hoehe: 700, warten: 800, supabase: h.supabaseAttrappe({ kader: h.kaderZeilen(), skill_woche: [] }) });
  await h.sichtbarMachen(s.page, "#main-app");
  const yt = []; s.page.on("request", q => { if (/youtube|ytimg/.test(q.url())) yt.push(q.url()); });
  const r = await s.page.evaluate(async U => {
    const w = m => new Promise(x => setTimeout(x, m)), o = {}; for (let i = 0; i < 80 && !(typeof skillVideoHtml === "function" && typeof skillWocheSave === "function"); i++) await w(100);
    const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#fff;overflow:auto;padding:16px"; document.body.appendChild(d);
    const q = x => [...d.querySelectorAll(x)], stand = () => q(".skm-video").map(v => ((v.querySelector("iframe") || { src: "" }).src.match(/embed\/([\w-]{11})/) || ["", ""])[1]);
    d.innerHTML = skillVideoHtml({ titel: "Übersteiger", video_url: U }, "t"); o.titel = q(".skm-player-titel").map(x => x.textContent); o.hoch = q(".skm-player").map(x => Math.round(x.getBoundingClientRect().height)); o.hinweis = q(".skm-quelle").map(x => x.textContent); o.quer = d.scrollWidth - d.clientWidth; o.vor = q("iframe").length;
    if (q(".skm-player").length < 2) return { alt: true };
    q(".skm-player")[0].click(); o.eins = stand(); q(".skm-player")[0].click(); o.zwei = stand(); o.wieder = q(".skm-player").length;
    d.innerHTML = skillVideoHtml({ titel: "Übersteiger", video_url: "https://youtu.be/CCCCCCCCCCC" }, "e"); o.einzeln = [q(".skm-player-titel")[0].textContent, q(".skm-quelle")[0].textContent, q(".skm-video").length]; d.remove();
    const f = document.createElement("div"); f.innerHTML = '<input id="skw-titel" value="Übersteiger"><input id="skw-url">'; document.body.appendChild(f); const meld = []; window.toast = t => meld.push(t);
    for (const u of [U, "https://youtu.be/AAAAAAAAAAA quatsch", "https://a.de https://b.de https://c.de https://d.de"]) { document.getElementById("skw-url").value = u; await skillWocheSave(null); } o.meld = meld; return o;
  }, U).catch(x => ({ fehler: String(x) }));
  const post = s.gesendet.filter(x => x.methode === "POST" && /skill_woche/.test(x.pfad)), f = s.fehler().filter(x => !/ERR_|Failed to load/.test(x)); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["nur ein Video (Stand vor v1058)"]);
  if (r.fehler) return h.ergebnis(titel, false, [r.fehler]);
  pruef(r.titel.join("|") === "Übersteiger · Video 1|Übersteiger · Video 2" && r.hoch.every(x => x >= 150) && r.hinweis.length === 1 && r.vor === 0 && r.quer <= 0, `a/e) ${r.titel.join(", ")} · ${r.hoch.join("/")} px bei 320 px Breite`, "a/e) " + JSON.stringify(r));
  pruef(r.eins.join() === "AAAAAAAAAAA," && r.zwei.join() === ",BBBBBBBBBBB" && r.wieder === 1, "b) ein Tipp lädt genau dieses Video, das andere hält an", "b) " + JSON.stringify([r.eins, r.zwei, r.wieder]));
  pruef(r.einzeln[0] === "Übersteiger" && /^Das Video kommt/.test(r.einzeln[1]) && r.einzeln[2] === 1, "c) einzelner Link wie bisher", "c) " + JSON.stringify(r.einzeln));
  pruef(post.length === 1 && post[0].body.video_url === U && r.meld.some(x => /vollständigen Link/.test(x)) && r.meld.some(x => /Höchstens drei/.test(x)), "d) Editor speichert zwei, weist Kaputtes und vier ab", "d) " + JSON.stringify([post.map(x => x.body), r.meld]));
  pruef(!f.length, "keine Konsolenfehler", "Konsole: " + f.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme.concat(zeilen) : zeilen);
};
