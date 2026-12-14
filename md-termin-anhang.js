/* ═══════════════════════════════════════════════════════════════════════════════
   v789 · Anhänge am Termin (Charles 05.11.: „im Termin für die Eltern einen Anhang hinzufügen, der den Spielplan zeigt, den die Gastgeber
   uns geschickt haben“). Nach dem Muster der Rufe-Anhänge (md-adler-rufe.js, v736), aber nur Bilder und PDF, höchstens drei je Termin.

   · Trainer: im Fenster „Termin bearbeiten“ ein Abschnitt „📎 Anhänge“ – Datei wählen, Titel geben (Vorgabe „Spielplan der Gastgeber“),
     hochladen; löschen je Anhang. Bilder werden verkleinert (längste Kante 1600 px), PDF bleibt unverändert.
   · Eltern: im Termin-Fenster eine Karte mit Vorschau (Bild: antippen = groß mit Zoom; PDF: öffnet im Browser). Auf der Terminkarte und in der
     Liste „Danach“ steht ein kleiner Hinweis „📎 Spielplan“.
   · Speicher: privater Bucket termin-anhang, Tabelle termin_anhang (supabase/migrations/20261105_v789_termin_anhang.sql). Lesen wer den Termin sieht,
     schreiben und löschen nur Trainer. Die Datei wird nur mit dem Token des Angemeldeten geladen (kein öffentlicher Link).

   Ohne die Migration meldet die Abfrage einen Fehler; dann zeigt die App einfach nichts (Eltern) bzw. einen ruhigen Hinweis (Trainer).
   Von Welle 1 darf nichts hierher zeigen, ohne vorher auf typeof ... === "function" zu prüfen. */
const TA_MAX = 3, TA_BYTES = 10485760;
const TA_TYPEN = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", pdf: "application/pdf" };
let _taBlobs = {};          // pfad → Objekt-URL (nur für diese Sitzung)
window._taAnz = window._taAnz || {};   // termin_id → Titel der Anhänge (fürs Dashboard)

/* Reine Regeln (im Prüfstand ohne Netz testbar) */
function taName(roh) {
  let n = String(roh == null ? "" : roh).split(/[\\/]/).pop();
  n = n.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[:*?"<>|]/g, "_").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  if (!n) n = "Datei";
  if (n.length > 120) { const m = n.match(/(\.[A-Za-z0-9]{1,5})$/); const e = m ? m[1] : ""; n = n.slice(0, 120 - e.length) + e; }
  return n;
}
function taPruefen(name, groesse) {
  const m = String(name || "").toLowerCase().match(/\.([a-z0-9]{1,5})$/), e = m ? m[1] : "";
  const mime = TA_TYPEN[e];
  if (!mime) return { ok: false, grund: `„${taName(name)}“ geht nicht: erlaubt sind Bilder (JPEG, PNG, WebP, HEIC) und PDF. Eine Tabelle bitte als Screenshot oder PDF anhängen.` };
  if (!(Number(groesse) > 0)) return { ok: false, grund: `„${taName(name)}“ ist leer.` };
  if (Number(groesse) > TA_BYTES) return { ok: false, grund: `„${taName(name)}“ ist größer als 10 MB und lässt sich deshalb nicht anhängen.` };
  return { ok: true, endung: e === "jpeg" ? "jpg" : e, mime, art: /^image\//.test(mime) ? "bild" : "pdf" };
}
function taGroesse(b) { b = Number(b) || 0; return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1048576).toFixed(1).replace(".", ",") + " MB"; }
function taUuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const h = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/* ── Laden ───────────────────────────────────────────────────────────────────── */
async function taListe(terminId) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/termin_anhang?termin_id=eq.${Number(terminId)}&select=id,pfad,titel,name,mime,groesse&order=id.asc`, { headers: sbAuthHeaders() });
    if (!r.ok) return null;     // null = nicht lesbar (z. B. Migration fehlt); [] = lesbar, nichts da
    return (await r.json()) || [];
  } catch (e) { return null; }
}
/* Fürs Dashboard: je Termin die Titel der Anhänge, in einer Abfrage */
async function taAnzahlLaden(ids) {
  const l = (ids || []).map(Number).filter(Boolean);
  if (!l.length) return {};
  try {
    const r = await fetch(`${SB_URL}/rest/v1/termin_anhang?termin_id=in.(${l.join(",")})&select=termin_id,titel&order=id.asc`, { headers: sbAuthHeaders() });
    if (!r.ok) return {};
    const o = {};
    ((await r.json()) || []).forEach(x => { (o[x.termin_id] = o[x.termin_id] || []).push(x.titel); });
    window._taAnz = Object.assign(window._taAnz || {}, o);
    await tlAnzahlLaden(l);      // v1035: Links für die Startkarte (window._tlAnz)
    return o;
  } catch (e) { return {}; }
}
/* v798: Auf der Dashboard-Karte sah der Hinweis wie ein Link aus und tat nichts (Eltern fanden den Spielplan nicht).
   Dort (klickbar=true) ist er jetzt ein Knopf, der das Termin-Fenster mit dem Anhang öffnet. In Listenzeilen, die selbst
   schon ein Knopf sind, bleibt es Text. */
function taChip(terminId, klickbar) {
  const t = (window._taAnz || {})[terminId]; if (!t || !t.length) return "";
  const txt = `📎 ${esc(t[0])}${t.length > 1 ? ` · +${t.length - 1}` : ""}`;
  if (!klickbar) return `<span class="ta-chip" style="display:block;font-size:var(--s-klein);font-weight:700;color:var(--text2);margin-top:3px">${txt}</span>`;
  return `<button type="button" class="ta-chip btn btn-sm" onclick="terminDetailOpen(${Number(terminId)})" aria-label="Anhang ansehen: ${esc(t[0])}" style="display:flex;align-items:center;gap:6px;min-height:44px;margin-top:4px;font-size:var(--s-text)">${txt}<span aria-hidden="true">›</span></button>`;
}
async function taBlob(pfad) {
  if (_taBlobs[pfad]) return _taBlobs[pfad];
  try {
    const r = await fetch(`${SB_URL}/storage/v1/object/authenticated/termin-anhang/${pfad}`, { headers: { 'Authorization': 'Bearer ' + sbToken(), 'apikey': SB_KEY } });
    if (!r.ok) return null;
    const u = URL.createObjectURL(await r.blob());
    _taBlobs[pfad] = u; return u;
  } catch (e) { return null; }
}
async function taOeffnen(pfad, mime, name) {
  const u = await taBlob(pfad);
  if (!u) { toast("Der Anhang lässt sich gerade nicht laden – bitte gleich noch einmal", "err"); return; }
  if (/^image\//.test(mime)) {
    if (typeof rufeBildGross === "function") return rufeBildGross(u, name);
    window.open(u, "_blank"); return;
  }
  const w = window.open(u, "_blank"); if (w) return;
  const l = document.createElement("a"); l.href = u; l.download = name; l.rel = "noopener"; document.body.appendChild(l); l.click(); l.remove();
}

/* ── Eltern: Karte im Termin-Fenster ────────────────────────────────────────────────────── */
async function taEltern(terminId) {
  const box = document.getElementById("td-anhang"); if (!box) return;
  const [roh, links] = await Promise.all([taListe(terminId), tlListe(terminId)]);
  if (!document.getElementById("td-anhang")) return;     // Fenster schon zu
  const liste = roh || [], lk = (links || []).filter(x => tlUrlOk(x.url));
  if (!liste.length && !lk.length) { box.innerHTML = ""; return; }
  window._taAnz = window._taAnz || {}; if (liste.length) window._taAnz[terminId] = liste.map(a => a.titel);
  const kopf = liste.length + lk.length > 1 ? (lk.length ? "📎 Unterlagen zum Termin" : "📎 Anhänge zum Termin") : liste.length ? "📎 " + esc(liste[0].titel) : "🔗 Link zum Termin";
  box.innerHTML = `<div style="border-top:var(--border);margin-top:12px;padding-top:10px">
    <div style="font-weight:700;font-size:var(--s-text);margin-bottom:6px">${kopf}</div>
    ${liste.map(a => /^image\//.test(a.mime)
      ? `<div style="margin-bottom:8px">${liste.length > 1 ? `<div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:2px">${esc(a.titel)}</div>` : ""}
          <button type="button" onclick="taOeffnen('${esc(a.pfad)}','${esc(a.mime)}','${esc(a.titel).replace(/'/g, "")}')" aria-label="${esc(a.titel)} groß ansehen" style="display:block;width:100%;padding:0;border:var(--border-s);border-radius:12px;background:var(--surface2);cursor:pointer;overflow:hidden">
            <img data-ta-pfad="${esc(a.pfad)}" alt="${esc(a.titel)}" style="display:block;width:100%;max-height:260px;min-height:120px;object-fit:contain"></button>
          <div style="font-size:var(--s-klein);color:var(--text2);margin-top:2px">Antippen zum Vergrößern</div></div>`
      : `<button class="btn btn-zeile" type="button" onclick="taOeffnen('${esc(a.pfad)}','${esc(a.mime)}','${esc(a.name).replace(/'/g, "")}')" aria-label="PDF öffnen: ${esc(a.titel)}" style="display:flex;align-items:center;gap:10px;width:100%;min-height:56px;margin-bottom:8px;text-align:left">
          <span aria-hidden="true" style="font-size:var(--s-teil)">📄</span>
          <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-text);font-weight:800">${esc(a.titel)}</span><span style="display:block;font-size:var(--s-klein);color:var(--text2)">PDF · ${taGroesse(a.groesse)} · antippen zum Öffnen</span></span></button>`).join("")}
    ${lk.map(x => tlKnopf(x, true)).join("")}
  </div>`;
  box.querySelectorAll("img[data-ta-pfad]").forEach(async img => { const u = await taBlob(img.dataset.taPfad); if (u && img.isConnected) img.src = u; });
}

/* ── Trainer: Abschnitt im Fenster „Termin bearbeiten“ ────────────────────────────────────── */
let _taAuswahl = null;      // { file, name, mime, endung, art } – die gerade gewählte, noch nicht hochgeladene Datei
async function taTrainer(terminId) {
  const box = document.getElementById("ta-slot"); if (!box) return;
  const [liste, links] = await Promise.all([taListe(terminId), tlListe(terminId)]);
  if (!document.getElementById("ta-slot")) return;
  _taAuswahl = null;
  if (liste === null) { box.innerHTML = `<div style="font-size:var(--s-klein);color:var(--text2)">📎 Anhänge sind noch nicht freigeschaltet (Datenbank-Update fehlt).</div>`; return; }
  const voll = liste.length >= TA_MAX;
  const lk = links || [], lkVoll = lk.length >= TL_MAX;
  box.innerHTML = `<div style="font-size:var(--s-text);font-weight:800;margin-bottom:4px">📎 Anhänge ${links ? "und Links " : ""}für die Eltern</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:6px;line-height:1.45">Zum Beispiel der Spielplan der Gastgeber als Bild, PDF${links ? " oder Link" : ""}. Die Eltern sehen ihn im Termin${links ? ", einen Link am Vortag und am Tag selbst auch auf der Startseite" : ""}. Bitte keine Namen von Kindern.</div>
    ${liste.map(a => `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span aria-hidden="true">${/^image\//.test(a.mime) ? "🖼️" : "📄"}</span>
        <span style="flex:1;min-width:0;font-size:var(--s-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.titel)} <span style="color:var(--text2);font-size:var(--s-klein)">· ${taGroesse(a.groesse)}</span></span>
        <button class="btn btn-sm btn-d" type="button" onclick="taLoeschen(${Number(terminId)},${Number(a.id)})" aria-label="Anhang ${esc(a.titel)} entfernen" style="min-width:44px;min-height:44px;justify-content:center">✕</button></div>`).join("")}
    ${lk.map(x => `<div class="tl-zeile" style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span aria-hidden="true">🔗</span>
        <span style="flex:1;min-width:0;font-size:var(--s-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.titel)} <span style="color:var(--text2);font-size:var(--s-klein)">· ${esc(tlHost(x.url))}</span></span>
        <button class="btn btn-sm btn-d" type="button" onclick="tlLoeschen(${Number(terminId)},${Number(x.id)})" aria-label="Link ${esc(x.titel)} entfernen" style="min-width:44px;min-height:44px;justify-content:center">✕</button></div>`).join("")}
    <div id="ta-neu"></div><div id="tl-neu"></div>
    <div style="display:flex;flex-wrap:wrap;gap:8px">
    ${voll ? `<div style="font-size:var(--s-klein);color:var(--text2)">Höchstens ${TA_MAX} Anhänge je Termin. Zum Ersetzen erst einen entfernen.</div>`
      : `<label class="btn btn-sm" id="ta-knopf" style="min-height:48px;cursor:pointer;display:inline-flex;align-items:center;gap:6px"><i class="ti ti-paperclip"></i>Anhang hinzufügen
          <input type="file" accept="image/*,application/pdf,.pdf" style="position:absolute;width:1px;height:1px;opacity:0" onchange="taDateiWahl(this,${Number(terminId)})"></label>`}
    ${!links ? "" : lkVoll ? `<div style="font-size:var(--s-klein);color:var(--text2)">Höchstens ${TL_MAX} Links je Termin.</div>`
      : `<button type="button" class="btn btn-sm" id="tl-knopf" style="min-height:48px" onclick="tlFormular(${Number(terminId)})"><span aria-hidden="true">🔗</span> Link hinzufügen</button>`}
    </div>`;
}
async function taDateiWahl(input, terminId) {
  const f = (input.files || [])[0]; input.value = ""; if (!f) return;
  const pr = taPruefen(f.name, f.size);
  if (!pr.ok) { toast(pr.grund, "err"); return; }
  _taAuswahl = { file: f, name: taName(f.name), mime: pr.mime, endung: pr.endung, art: pr.art };
  const neu = document.getElementById("ta-neu"); if (!neu) return;
  const vorgabe = "Spielplan der Gastgeber";
  neu.innerHTML = `<div style="border:1px solid var(--rand-bedien);border-radius:10px;padding:10px;margin:6px 0;background:var(--surface2)">
    <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:4px">${pr.art === "bild" ? "🖼️" : "📄"} ${esc(_taAuswahl.name)} · ${taGroesse(f.size)}</div>
    <label style="display:block;font-size:var(--s-klein);color:var(--text2)">Titel für die Eltern
      <input id="ta-titel" type="text" maxlength="80" value="${vorgabe}" style="width:100%;box-sizing:border-box;min-height:48px;margin-top:2px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text)"></label>
    <div style="display:flex;gap:8px;margin-top:8px"><button type="button" id="ta-hoch" class="btn btn-p btn-sm" style="min-height:48px" onclick="taHochladen(${Number(terminId)})"><i class="ti ti-upload"></i>Hochladen</button>
      <button type="button" class="btn btn-sm" style="min-height:48px" onclick="_taAuswahl=null;document.getElementById('ta-neu').innerHTML=''">Abbrechen</button></div></div>`;
}
async function taHochladen(terminId) {
  const a = _taAuswahl; if (!a) return;
  const titel = (document.getElementById("ta-titel")?.value || "").trim();
  if (!titel) { toast("Bitte einen Titel eingeben, z. B. „Spielplan der Gastgeber“", "err"); return; }
  const knopf = document.getElementById("ta-hoch"); if (knopf) { knopf.disabled = true; knopf.textContent = "…"; }
  const zurueck = () => { if (knopf) { knopf.disabled = false; knopf.innerHTML = '<i class="ti ti-upload"></i>Hochladen'; } };
  let blob = a.file, mime = a.mime, endung = a.endung;
  if (a.art === "bild" && typeof rufeBildKleiner === "function") {
    const k = await rufeBildKleiner(a.file, a.mime);       // längste Kante 1600 px; kann der Browser das Bild nicht lesen (HEIC), geht es unverändert
    if (k) { blob = k.blob; mime = k.mime; endung = k.endung; }
  }
  if (blob.size > TA_BYTES) { toast("Die Datei ist auch verkleinert größer als 10 MB.", "err"); zurueck(); return; }
  const pfad = `${Number(terminId)}/${taUuid()}.${endung}`;
  let r;
  try { r = await fetch(`${SB_URL}/storage/v1/object/termin-anhang/${pfad}`, { method: "POST", headers: { 'Authorization': 'Bearer ' + sbToken(), 'apikey': SB_KEY, 'Content-Type': mime, 'x-upsert': 'false' }, body: blob }); } catch (e) { r = null; }
  if (!r || !r.ok) { toast("Hochladen hat nicht geklappt – bitte gleich noch einmal. Der Termin ist unverändert.", "err"); zurueck(); return; }
  try {
    const z = await fetch(`${SB_URL}/rest/v1/termin_anhang`, { method: "POST", headers: sbAuthHeaders({ 'Prefer': 'return=minimal' }), body: JSON.stringify({ termin_id: Number(terminId), pfad, titel: titel.slice(0, 80), name: a.name, mime, groesse: blob.size }) });
    if (!z.ok) { await taDateiWeg(pfad); toast("Der Anhang ließ sich nicht speichern (höchstens drei je Termin).", "err"); zurueck(); return; }
  } catch (e) { await taDateiWeg(pfad); toast("Kein Netz – Anhang nicht gespeichert.", "err"); zurueck(); return; }
  toast("Anhang gespeichert ✓");
  window._taAnz = window._taAnz || {}; delete window._taAnz[terminId];
  await taTrainer(terminId);
}
async function taDateiWeg(pfad) {
  try { await fetch(`${SB_URL}/storage/v1/object/termin-anhang/${pfad}`, { method: "DELETE", headers: { 'Authorization': 'Bearer ' + sbToken(), 'apikey': SB_KEY } }); } catch (e) { }
}
async function taLoeschen(terminId, id) {
  const liste = await taListe(terminId); const a = (liste || []).find(x => Number(x.id) === Number(id)); if (!a) return;
  const ok = await frageJaNein({ emoji: "🗑️", titel: "Anhang entfernen?", text: `„${a.titel}“ sehen die Eltern danach nicht mehr.`, ja: "Entfernen", nein: "Behalten", ton: "rot" });
  if (!ok) return;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/termin_anhang?id=eq.${Number(id)}`, { method: "DELETE", headers: sbAuthHeaders({ 'Prefer': 'return=minimal' }) });
    if (!r.ok) { toast("Entfernen hat nicht geklappt – bitte gleich noch einmal", "err"); return; }
  } catch (e) { toast("Kein Netz", "err"); return; }
  await taDateiWeg(a.pfad);
  if (_taBlobs[a.pfad]) { try { URL.revokeObjectURL(_taBlobs[a.pfad]); } catch (e) { } delete _taBlobs[a.pfad]; }
  window._taAnz = window._taAnz || {}; delete window._taAnz[terminId];
  toast("Anhang entfernt");
  await taTrainer(terminId);
}
/* ── v1035 · Link am Termin (Charles 14.12.2026: „eine url einstellen in die Termine. Für die Eltern zum nachsehen. Vielleicht ist
   die auch direkt über eine Kachel anzuklicken.“) ─────────────────────────────────────────────────────────────────────────
   Tabelle termin_link (Migration 20261214_v1035_termin_link.sql): Titel und https-Adresse, höchstens drei je Termin, schreiben nur
   Trainer. Eltern: im Termin-Fenster unter den Anhängen, am Vortag und am Tag selbst zusätzlich als Knopf auf der Startkarte.
   Geöffnet wird immer in einem neuen Tab (rel="noopener noreferrer"), nichts wird eingebettet. */
const TL_MAX = 3;
window._tlAnz = window._tlAnz || {};   // termin_id → [{titel,url}] (fürs Dashboard)
function tlUrlOk(roh) {
  const u = String(roh == null ? "" : roh).trim();
  if (u.length > 500 || !/^https:\/\/[^\s<>"'`]+$/.test(u)) return null;
  try { const x = new URL(u); if (x.protocol !== "https:" || !/\./.test(x.hostname)) return null; } catch (e) { return null; }
  return u;
}
function tlHost(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
/* Vortag oder Tag selbst (Ortszeit des Geräts) */
function tlZeigtStart(datum, jetzt) {
  const d = jetzt ? new Date(jetzt) : new Date(), iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const heute = iso(d), morgen = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  const t = String(datum || "").slice(0, 10);
  return t === heute || t === morgen;
}
async function tlListe(terminId) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/termin_link?termin_id=eq.${Number(terminId)}&select=id,titel,url&order=id.asc`, { headers: sbAuthHeaders() });
    if (!r.ok) return null;     // null = nicht lesbar (Migration fehlt)
    return (await r.json()) || [];
  } catch (e) { return null; }
}
async function tlAnzahlLaden(ids) {
  const l = (ids || []).map(Number).filter(Boolean); if (!l.length) return {};
  try {
    const r = await fetch(`${SB_URL}/rest/v1/termin_link?termin_id=in.(${l.join(",")})&select=termin_id,titel,url&order=id.asc`, { headers: sbAuthHeaders() });
    if (!r.ok) return {};
    const o = {}; l.forEach(id => o[id] = []);
    ((await r.json()) || []).forEach(x => { if (tlUrlOk(x.url)) (o[x.termin_id] = o[x.termin_id] || []).push({ titel: x.titel, url: x.url }); });
    window._tlAnz = Object.assign(window._tlAnz || {}, o);
    return o;
  } catch (e) { return {}; }
}
function tlKnopf(x, zeile) {
  const u = tlUrlOk(x && x.url); if (!u) return "";
  return `<a class="btn ${zeile ? "btn-zeile" : ""} tl-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(x.titel)} – öffnet in einem neuen Tab" style="display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;min-height:${zeile ? 56 : 48}px;margin-${zeile ? "bottom:8px" : "top:8px"};text-align:left;text-decoration:none${zeile ? "" : ";justify-content:center"}">
    <span aria-hidden="true" style="font-size:var(--s-teil)">🔗</span>
    <span style="${zeile ? "flex:1;" : ""}min-width:0"><span style="display:block;font-size:var(--s-text);font-weight:800">${esc(x.titel)}</span>${zeile ? `<span style="display:block;font-size:var(--s-klein);color:var(--text2)">${esc(tlHost(u))} · öffnet in neuem Tab</span>` : ""}</span>
    <span aria-hidden="true">›</span></a>`;
}
/* Startkarte (Eltern-Dashboard): am Vortag und am Tag selbst */
function tlStartHtml(termin) {
  if (!termin || !tlZeigtStart(termin.datum)) return "";
  return ((window._tlAnz || {})[termin.id] || []).map(x => tlKnopf(x, false)).join("");
}
function tlFormular(terminId) {
  const neu = document.getElementById("tl-neu"); if (!neu) return;
  neu.innerHTML = `<div style="border:1px solid var(--rand-bedien);border-radius:10px;padding:10px;margin:6px 0;background:var(--surface2)">
    <label style="display:block;font-size:var(--s-klein);color:var(--text2)">Titel für die Eltern
      <input id="tl-titel" type="text" maxlength="80" value="Spielplan online" style="width:100%;box-sizing:border-box;min-height:48px;margin-top:2px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text)"></label>
    <label style="display:block;font-size:var(--s-klein);color:var(--text2);margin-top:6px">Adresse (https://…)
      <input id="tl-url" type="url" inputmode="url" maxlength="500" placeholder="https://" autocomplete="off" style="width:100%;box-sizing:border-box;min-height:48px;margin-top:2px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text)"></label>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:4px">Nur https-Adressen. Die Eltern öffnen sie in einem neuen Tab.</div>
    <div style="display:flex;gap:8px;margin-top:8px"><button type="button" id="tl-speichern" class="btn btn-p btn-sm" style="min-height:48px" onclick="tlSpeichern(${Number(terminId)})">Link speichern</button>
      <button type="button" class="btn btn-sm" style="min-height:48px" onclick="document.getElementById('tl-neu').innerHTML=''">Abbrechen</button></div></div>`;
  document.getElementById("tl-url")?.focus();
}
async function tlSpeichern(terminId) {
  const titel = (document.getElementById("tl-titel")?.value || "").trim().slice(0, 80);
  const url = tlUrlOk(document.getElementById("tl-url")?.value);
  if (!titel) { toast("Bitte einen Titel eingeben, z. B. „Spielplan online“", "err"); return; }
  if (!url) { toast("Die Adresse muss mit https:// beginnen und darf keine Leerzeichen enthalten.", "err"); return; }
  const k = document.getElementById("tl-speichern"); if (k) k.disabled = true;
  let r = null;
  try { r = await fetch(`${SB_URL}/rest/v1/termin_link`, { method: "POST", headers: sbAuthHeaders({ 'Prefer': 'return=minimal' }), body: JSON.stringify({ termin_id: Number(terminId), titel, url }) }); } catch (e) { }
  if (!r || !r.ok) { if (k) k.disabled = false; toast(r ? `Der Link ließ sich nicht speichern (höchstens ${TL_MAX} je Termin).` : "Kein Netz – Link nicht gespeichert.", "err"); return; }
  if (window._tlAnz) delete window._tlAnz[terminId];
  toast("Link gespeichert ✓");
  await taTrainer(terminId);
}
async function tlLoeschen(terminId, id) {
  const x = ((await tlListe(terminId)) || []).find(y => Number(y.id) === Number(id)); if (!x) return;
  const ok = await frageJaNein({ emoji: "🗑️", titel: "Link entfernen?", text: `„${x.titel}“ sehen die Eltern danach nicht mehr.`, ja: "Entfernen", nein: "Behalten", ton: "rot" });
  if (!ok) return;
  let r = null;
  try { r = await fetch(`${SB_URL}/rest/v1/termin_link?id=eq.${Number(id)}`, { method: "DELETE", headers: sbAuthHeaders({ 'Prefer': 'return=minimal' }) }); } catch (e) { }
  if (!r || !r.ok) { toast("Entfernen hat nicht geklappt – bitte gleich noch einmal", "err"); return; }
  if (window._tlAnz) delete window._tlAnz[terminId];
  toast("Link entfernt");
  await taTrainer(terminId);
}
/* ── v1016 · Video zum Termin (Charles 07.12.2026: „Das Video der Weihnachtsfeier in der App hinterlegen“) ──────────────────
   Ein Video je Termin im geschützten Speicher „videos“: lesen nur angemeldete Team-Konten (Speicherregel), hochladen nur
   Trainer. Abspielen über eine zeitlich begrenzte Adresse, ohne Download-Knopf (ganz verhindern lässt es sich nie).
   Eltern: im Termin „🎬 Video ansehen“ und 14 Tage lang als erste Karte in „Für euch“. */
async function tvLaden(terminId){
  try{ const q=terminId!=null?`termin_id=eq.${Number(terminId)}`:`created_at=gte.${new Date(Date.now()-14*864e5).toISOString()}`;
    const r=await fetch(`${SB_URL}/rest/v1/termin_video?${q}&select=termin_id,pfad,titel,created_at&order=created_at.desc`,{headers:sbAuthHeaders()});
    return r.ok?((await r.json())||[]):[]; }catch(e){ return []; }
}
async function tvAdresse(pfad){
  try{ const r=await fetch(`${SB_URL}/storage/v1/object/sign/videos/${pfad}`,{method:"POST",headers:{...sbAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({expiresIn:7200})});
    if(!r.ok)return null; const j=await r.json(); const u=j.signedURL||j.signedUrl; return u?(/^https?:/.test(u)?u:`${SB_URL}/storage/v1${u.startsWith("/")?"":"/"}${u}`):null; }catch(e){ return null; }
}
async function tvAbspielen(terminId){
  const v=(await tvLaden(terminId))[0]; if(!v){ toast("Das Video ist gerade nicht erreichbar","err"); return; }
  const url=await tvAdresse(v.pfad); if(!url){ toast("Das Video ließ sich nicht laden – bitte später nochmal","err"); return; }
  document.getElementById("tv-modal")?.remove();
  const m=document.createElement("div"); m.id="tv-modal"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label",v.titel||"Video");
  m.style.cssText="position:fixed;inset:0;background:#000;z-index:10080;display:flex;flex-direction:column";
  m.innerHTML=`<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;color:#fff"><div style="flex:1;min-width:0;font-weight:800">🎬 ${esc(v.titel||"Video")}</div>
      <button type="button" class="btn" onclick="document.getElementById('tv-modal')?.remove()" aria-label="Schließen" style="min-width:44px;min-height:44px">✕</button></div>
    <video src="${esc(url)}" controls playsinline controlsList="nodownload noremoteplayback" disablePictureInPicture oncontextmenu="return false" style="flex:1;min-height:0;width:100%;background:#000"></video>`;
  document.body.appendChild(m);
  const vid=m.querySelector("video"); try{ vid.play().catch(()=>{}); }catch(e){}
}
async function tvEltern(terminId){
  const box=document.getElementById("td-video"); if(!box)return;
  const v=(await tvLaden(terminId))[0];
  if(!document.getElementById("td-video"))return;
  box.innerHTML=v?`<button type="button" class="btn btn-p" onclick="tvAbspielen(${Number(terminId)})" style="width:100%;min-height:52px;justify-content:center;margin-top:12px"><i class="ti ti-movie" aria-hidden="true"></i>${esc(v.titel||"Video ansehen")}</button>`:"";
}
async function tvFuerEuch(){
  const slot=document.getElementById("video-slot"); if(!slot)return;
  const v=(await tvLaden(null))[0];
  if(!document.getElementById("video-slot"))return;
  slot.innerHTML=v?`<div class="card" style="padding:12px 14px;border-left:4px solid #b45309">
    <div style="font-size:var(--s-karte);font-weight:900">🎬 ${esc(v.titel||"Neues Video")}</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-top:4px">Nur für unsere Adler-Familien – bitte nicht weitergeben.</div>
    <button type="button" class="btn btn-p" onclick="tvAbspielen(${Number(v.termin_id)})" style="width:100%;min-height:52px;justify-content:center;margin-top:10px"><i class="ti ti-movie" aria-hidden="true"></i>Ansehen</button></div>`:"";
}
/* Trainer: Video hochladen (mit Fortschritt), Titel, ersetzen oder entfernen */
async function tvTrainerOpen(terminId){
  const v=(await tvLaden(terminId))[0];
  const t=(typeof TM_TERMINE!=="undefined"&&TM_TERMINE||[]).find(x=>Number(x.id)===Number(terminId))||{};
  document.getElementById("tv-trainer")?.remove();
  const m=document.createElement("div"); m.id="tv-trainer"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Video zum Termin");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10070;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto;box-sizing:border-box">
    ${typeof mdlHead==="function"?mdlHead("tv-trainer","🎬","Video zum Termin",esc(t.titel||""),"#b45309"):""}
    <label for="tv-titel" style="display:block;font-size:var(--s-klein);color:var(--text2);margin-top:6px">Titel für die Eltern</label>
    <input id="tv-titel" type="text" maxlength="60" value="${esc(v?v.titel:("Unser Video – "+(t.titel||"Termin")))}" style="width:100%;box-sizing:border-box;min-height:48px;margin-top:4px">
    <div style="font-size:var(--s-klein);color:var(--text2);margin:10px 0;line-height:1.45">${v?"Es ist schon ein Video hinterlegt. Eine neue Datei ersetzt es.":"MP4, höchstens 100 MB – am besten im WLAN hochladen."} Sehen können es nur angemeldete Familien des Teams und die Trainer.</div>
    <label class="btn btn-p" style="width:100%;min-height:52px;justify-content:center;cursor:pointer"><input type="file" accept="video/mp4" onchange="tvHochladen(${Number(terminId)},this)" style="position:absolute;opacity:0;width:1px;height:1px"><i class="ti ti-upload" aria-hidden="true"></i>${v?"Neues Video wählen":"Video wählen und hochladen"}</label>
    <div id="tv-fortschritt" role="status" aria-live="polite" style="font-size:var(--s-text);margin-top:10px"></div>
    ${v?`<button type="button" class="btn" onclick="tvAbspielen(${Number(terminId)})" style="width:100%;min-height:48px;justify-content:center;margin-top:8px"><i class="ti ti-movie" aria-hidden="true"></i>Ansehen</button>
    <button type="button" class="btn" onclick="tvTitelSpeichern(${Number(terminId)})" style="width:100%;min-height:48px;justify-content:center;margin-top:8px">Titel speichern</button>
    <button type="button" class="btn btn-d" onclick="tvEntfernen(${Number(terminId)})" style="width:100%;min-height:48px;justify-content:center;margin-top:8px"><i class="ti ti-trash" aria-hidden="true"></i>Video entfernen</button>`:""}
  </div>`;
  document.body.appendChild(m);
}
function _tvTitel(){ return String(document.getElementById("tv-titel")?.value||"").trim().slice(0,60)||"Unser Video"; }
async function tvHochladen(terminId,input){
  const f=input.files&&input.files[0]; if(!f)return;
  if(f.size>100*1048576){ toast("Das Video ist größer als 100 MB","err"); return; }
  const alt=(await tvLaden(terminId))[0];
  const pfad=`${Number(terminId)}/${String((crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now()).replace(/[^A-Za-z0-9_-]/g,"")}.mp4`;
  const anz=document.getElementById("tv-fortschritt"); input.disabled=true;
  const ok=await new Promise(res=>{ const x=new XMLHttpRequest(); x.open("POST",`${SB_URL}/storage/v1/object/videos/${pfad}`);
    x.setRequestHeader("Authorization","Bearer "+sbToken()); x.setRequestHeader("Content-Type","video/mp4");
    x.upload.onprogress=e=>{ if(anz&&e.lengthComputable)anz.textContent=`⏳ ${Math.round(e.loaded/e.total*100)} % hochgeladen …`; };
    x.onload=()=>res(x.status>=200&&x.status<300); x.onerror=()=>res(false); x.send(f); });
  input.disabled=false;
  if(!ok){ if(anz)anz.textContent=""; toast("Hochladen hat nicht geklappt – im WLAN nochmal versuchen","err"); return; }
  const r=await fetch(`${SB_URL}/rest/v1/termin_video?on_conflict=termin_id`,{method:"POST",headers:sbAuthHeaders({'Prefer':'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify({termin_id:Number(terminId),pfad,titel:_tvTitel(),created_at:new Date().toISOString()})}).catch(()=>null);
  if(!r||!r.ok){ toast("Video hochgeladen, aber nicht am Termin gespeichert – bitte nochmal","err"); return; }
  if(alt&&alt.pfad&&alt.pfad!==pfad)fetch(`${SB_URL}/storage/v1/object/videos/${alt.pfad}`,{method:"DELETE",headers:{'Authorization':'Bearer '+sbToken()}}).catch(()=>{});
  toast("🎬 Video ist für die Eltern da");
  tvTrainerOpen(terminId);
}
async function tvTitelSpeichern(terminId){
  const r=await fetch(`${SB_URL}/rest/v1/termin_video?termin_id=eq.${Number(terminId)}`,{method:"PATCH",headers:sbAuthHeaders({'Prefer':'return=minimal'}),body:JSON.stringify({titel:_tvTitel()})}).catch(()=>null);
  toast(r&&r.ok?"Titel gespeichert":"Titel nicht gespeichert",r&&r.ok?undefined:"err");
}
async function tvEntfernen(terminId){
  if(typeof frageJaNein==="function"&&!await frageJaNein({emoji:"🗑️",ton:"rot",titel:"Video entfernen?",text:"Die Eltern sehen es danach nicht mehr.",ja:"Entfernen"}))return;
  const v=(await tvLaden(terminId))[0]; if(!v)return;
  const r=await fetch(`${SB_URL}/rest/v1/termin_video?termin_id=eq.${Number(terminId)}`,{method:"DELETE",headers:sbAuthHeaders()}).catch(()=>null);
  if(!r||!r.ok){ toast("Nicht entfernt","err"); return; }
  fetch(`${SB_URL}/storage/v1/object/videos/${v.pfad}`,{method:"DELETE",headers:{'Authorization':'Bearer '+sbToken()}}).catch(()=>{});
  toast("Video entfernt"); tvTrainerOpen(terminId);
}
/* ganz unten: Modulwache (Loader prüft, dass die Datei bis hierher gelaufen ist) */
function terminAnhangFertig() { return true; }
