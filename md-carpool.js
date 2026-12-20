/* ═══════════════════════════════════
   SMART CARPOOL (Phase 11-N) – Mitfahr-Börse im Eltern-Dashboard.
   Baum: Fahrer-Zeile (carpool_status='driver' + seats/area/note), Mitfahrer verweisen
   via carpool_driver_spieler_id. Teamweite Sicht NUR über carpool_board-RPC (Minimaldaten).
═══════════════════════════════════ */
function elternCarpoolOpen(spielerId,terminId){
  document.getElementById("carpool-modal")?.remove();
  const m=document.createElement("div");
  m.id="carpool-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10001;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);border-radius:16px;padding:18px;max-width:420px;width:100%;margin:auto">
    ${mdlHead("carpool-modal","🚗","Fahrgemeinschaft","Mitfahren oder Plätze anbieten","#2563eb")}
    <div id="carpool-body"><div style="text-align:center;padding:24px;color:var(--text3)">Lade…</div></div>
  </div>`;
  document.body.appendChild(m);
  elternCarpoolRender(spielerId,terminId);
}
async function elternCarpoolRender(spielerId,terminId){
  const body=document.getElementById("carpool-body"); if(!body)return;
  let mine=null, board=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${terminId}&spieler_id=eq.${spielerId}&select=carpool_status,carpool_seats,carpool_area,carpool_note,carpool_driver_spieler_id`,{headers:sbAuthHeaders()});if(r.ok)mine=(await r.json())[0]||null;}catch(e){}
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/carpool_board`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_termin:terminId})});if(r.ok)board=await r.json();}catch(e){}
  const st=mine?mine.carpool_status:"none";
  const card=(inner)=>`<div style="background:var(--surface2);border:var(--border);border-radius:12px;padding:12px;margin-bottom:10px">${inner}</div>`;
  let html="";
  if(st==="driver"){
    const me=board.find(d=>d.driver_spieler_id===spielerId);
    const total=(mine.carpool_seats||0), belegt=me?me.belegt:0, frei=Math.max(0,total-belegt);
    html+=card(`<div style="font-weight:700;margin-bottom:4px">🚗 Ihr fahrt selbst</div>
      <div style="font-size:var(--s-text);color:var(--text2)">${frei} von ${total} Plätzen frei${mine.carpool_area?` · ${esc(mine.carpool_area)}`:""}</div>
      ${mine.carpool_note?`<div style="font-size:var(--s-text);color:var(--text2);margin-top:2px">📍 ${esc(mine.carpool_note)}</div>`:""}
      ${me&&me.mitfahrer&&me.mitfahrer.length?`<div style="font-size:var(--s-text);color:var(--text2);margin-top:4px">Mitfahrer: <b>${me.mitfahrer.map(esc).join(", ")}</b></div>`:'<div style="font-size:var(--s-text);color:var(--text3);margin-top:4px">Noch keine Mitfahrer.</div>'}
      ${(window._cpVor={seats:total,area:mine.carpool_area||"",note:mine.carpool_note||"",belegt},"")}
      <button class="btn cp-aendern" onclick="elternCarpoolDriverForm(${spielerId},${terminId},true)" style="width:100%;margin-top:8px;min-height:44px;font-size:var(--s-text);justify-content:center">✏️ Plätze ändern</button>
      <button class="btn btn-sm btn-d" onclick="elternCarpoolReset(${spielerId},${terminId})" style="margin-top:8px;font-size:var(--s-text);justify-content:center">Fahrangebot zurücknehmen</button>`);
  }else if(st==="passenger"){
    const drv=board.find(d=>d.driver_spieler_id===mine.carpool_driver_spieler_id);
    html+=card(`<div style="font-weight:700;margin-bottom:4px">🙋 Ihr fahrt mit</div>
      <div style="font-size:var(--s-text);color:var(--text2)">bei <b>${drv?esc(drv.fahrer):"—"}</b>${drv&&drv.area?` · ${esc(drv.area)}`:""}</div>
      ${drv&&drv.note?`<div style="font-size:var(--s-text);color:var(--text2);margin-top:2px">📍 ${esc(drv.note)}</div>`:""}
      <button class="btn btn-sm btn-d" onclick="elternCarpoolReset(${spielerId},${terminId})" style="margin-top:8px;font-size:var(--s-text);justify-content:center">Abmelden</button>`);
  }else{
    html+=card(`<div style="font-weight:700;margin-bottom:8px">Wie kommt ihr hin?</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-p" onclick="elternCarpoolDriverForm(${spielerId},${terminId})" style="flex:1;min-width:130px;font-size:var(--s-text);justify-content:center">🚗 Wir fahren selbst</button>
        <button class="btn" onclick="document.getElementById('carpool-search').style.display='block';this.parentNode.parentNode.style.display='none'" style="flex:1;min-width:130px;font-size:var(--s-text);justify-content:center">🙋 Mitfahrt suchen</button>
      </div>`);
  }
  const freeDrivers=board.filter(d=>d.driver_spieler_id!==spielerId && (d.seats-d.belegt)>0);
  html+=`<div id="carpool-search" style="${st==="none"?"display:none":""}">
    <div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin:6px 0">Freie Plätze im Team</div>
    ${freeDrivers.length?freeDrivers.map(d=>`<div style="display:flex;align-items:center;gap:8px;padding:8px;background:var(--surface2);border:var(--border);border-radius:10px;margin-bottom:6px">
      <div style="flex:1"><div style="font-weight:700;font-size:var(--s-text)">Bei ${esc(d.fahrer)}</div><div style="font-size:var(--s-klein);color:var(--text3)">${d.seats-d.belegt} frei${d.area?` · ${esc(d.area)}`:""}${d.note?` · 📍 ${esc(d.note)}`:""}</div></div>
      <button class="btn btn-sm" onclick="elternCarpoolPassenger(${spielerId},${terminId},${d.driver_spieler_id})" style="font-size:var(--s-text);justify-content:center">Mitfahren</button>
    </div>`).join(""):'<div style="font-size:var(--s-text);color:var(--text3)">Aktuell bietet niemand freie Plätze an.</div>'}
  </div>`;
  body.innerHTML=html;
}
/* v1048 · Charles 19./20.12. (Entwurf freigegeben): „Wenn ich ‚Ich fahre‘ anklicke, muss danach eine Möglichkeit kommen, die Anzahl
   der Plätze festzulegen, die noch frei sind.“ Platzwahl 1–5 ohne Vorbelegung, nur Plätze für andere Kinder; „Plätze ändern“ in der
   Fahrer-Karte öffnet dasselbe Formular, weniger Plätze als schon vergeben geht nicht. */
function elternCarpoolDriverForm(spielerId,terminId,aendern){
  const body=document.getElementById("carpool-body"); if(!body)return;
  const vor=aendern&&window._cpVor?window._cpVor:{seats:0,area:"",note:"",belegt:0};
  const min=Math.max(1,Number(vor.belegt)||0);
  const inp="width:100%;padding:9px;margin:4px 0 10px;border:var(--border-s);border-radius:8px;box-sizing:border-box;font-family:inherit;font-size:var(--s-text)";
  const chip=n=>`<button type="button" class="seg-btn cp-platz${Number(vor.seats)===n?" active":""}" data-n="${n}" aria-pressed="${Number(vor.seats)===n}"${n<min?" disabled":""} onclick="elternCarpoolPlatz(${n})" style="min-height:48px;font-size:var(--s-teil)">${Number(vor.seats)===n?"✓ ":""}${n}</button>`;
  body.innerHTML=`<div style="font-weight:800;font-size:var(--s-karte);margin-bottom:4px">${aendern?"✏️ Plätze ändern":"🚗 Wie viele Kinder könnt ihr mitnehmen?"}</div>
    <div id="cp-seats-lbl" style="font-size:var(--s-text);color:var(--text2);margin-bottom:8px">Nur freie Plätze für <b>andere</b> Kinder – euer eigenes Kind und Erwachsene im Auto nicht mitzählen.${min>1?` Schon vergeben: ${min}.`:""}</div>
    <div class="seg-ctrl" role="group" aria-labelledby="cp-seats-lbl" style="margin-bottom:10px">${[1,2,3,4,5].map(chip).join("")}</div>
    <input id="cp-seats" type="hidden" value="${Number(vor.seats)||""}">
    <label for="cp-area" style="font-size:var(--s-text);color:var(--text2)">Startpunkt (optional)</label>
    <input id="cp-area" placeholder="z. B. Dellbrück Nord" value="${esc(vor.area||"")}" style="${inp}">
    <label for="cp-note" style="font-size:var(--s-text);color:var(--text2)">Treffpunkt / Zeit (optional)</label>
    <input id="cp-note" placeholder="z. B. Treff Netto-Parkplatz 16:15" value="${esc(vor.note||"")}" style="${inp}">
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button class="btn" onclick="elternCarpoolRender(${spielerId},${terminId})" style="font-size:var(--s-text);justify-content:center">Abbrechen</button>
      <button id="cp-anbieten" class="btn btn-p" onclick="elternCarpoolDriverSave(${spielerId},${terminId})"${vor.seats?"":" disabled"} style="font-size:var(--s-text);justify-content:center">${vor.seats?_cpKnopfText(vor.seats,aendern):"Zahl antippen"}</button>
    </div>`;
  body.dataset.aendern=aendern?"1":"";
}
function _cpKnopfText(n,aendern){ return aendern?`${n} ${n===1?"Platz":"Plätze"} speichern`:`${n} ${n===1?"Platz":"Plätze"} anbieten`; }
function elternCarpoolPlatz(n){
  const h=document.getElementById("cp-seats"); if(h)h.value=String(n);
  document.querySelectorAll(".cp-platz").forEach(b=>{ const an=Number(b.dataset.n)===n; b.classList.toggle("active",an); b.setAttribute("aria-pressed",an);
    b.textContent=(an?"✓ ":"")+b.dataset.n; });   // gewählt: Farbe (seg-btn.active) und Haken zugleich
  const k=document.getElementById("cp-anbieten"), body=document.getElementById("carpool-body");
  if(k){ k.disabled=false; k.textContent=_cpKnopfText(n,!!(body&&body.dataset.aendern)); }
}
async function elternCarpoolDriverSave(spielerId,terminId){
  const seats=parseInt(document.getElementById("cp-seats")?.value)||0;
  if(seats<1){ toast("Bitte die Zahl der freien Plätze antippen","err"); return; }   // v1048: keine Vorbelegung mehr
  const body=document.getElementById("carpool-body"), belegt=body&&body.dataset.aendern&&window._cpVor?Number(window._cpVor.belegt)||0:0;
  if(seats<belegt){ toast(`Es fahren schon ${belegt} Kinder mit – weniger Plätze geht nicht`,"err"); return; }
  const area=(document.getElementById("cp-area")?.value||"").trim()||null;
  const note=(document.getElementById("cp-note")?.value||"").trim()||null;
  await elternCarpoolPatch(spielerId,terminId,{carpool_status:"driver",carpool_seats:seats,carpool_area:area,carpool_note:note,carpool_driver_spieler_id:null});
}
async function elternCarpoolPassenger(spielerId,terminId,driverId){
  await elternCarpoolPatch(spielerId,terminId,{carpool_status:"passenger",carpool_driver_spieler_id:driverId,carpool_seats:null,carpool_area:null,carpool_note:null});
}
async function elternCarpoolReset(spielerId,terminId){
  await elternCarpoolPatch(spielerId,terminId,{carpool_status:"none",carpool_seats:null,carpool_area:null,carpool_note:null,carpool_driver_spieler_id:null});
}
/* ═══ v1001 · Mitfahrt gesucht (Charles 04.12.2026, Bild freigegeben) ═══
   „Wenn ein Elternteil sagt, dass er nicht fahren kann bzw. eine Mitfahrgelegenheit sucht, soll das direkt eingeblendet und
   sofort oben in der ersten Leiste der Eltern angezeigt werden: Kann jemand Kind B mitnehmen – Ja oder Nein.“
   · Jeder Auswärtstermin (Karussellkarte, erste Karte, Termin-Fenster) trägt eine Zeile „🚗 Mitfahrt“ mit Stand und
     „🚙 Ich fahre“ / „🙋 Wir suchen“ – unabhängig von der Zusage.
   · „Wir suchen“: Kind(er) wählen, Abholadresse (vorbelegt aus „Meine Angaben“, änderbar), Hinweis → RPC mitfahrt_suchen.
     Familien mit Zusage bekommen eine Push-Nachricht (Server) und oben unter „Für euch“ die Karte mit Ja/Nein.
   · Ja → mitfahrt_annehmen: das Kind fährt beim eigenen Kind mit (Platz wird gezählt); erst jetzt sieht der Fahrer die Adresse
     samt „🧭 Route zur Abholung“. Nein → mitfahrt_nein, nur für das eigene Konto.
   · Die Adresse sehen nur die suchende Familie, der Fahrer und das Trainerteam (mitfahrt_liste); alle anderen PLZ und Ort.
   Von Welle 1 aus nur mit typeof geprüft aufrufen. */
window._mf=window._mf||{anfragen:[],stand:{}};
function mfIstAuswaerts(t){
  return !!t&&t.heim===false&&(t.typ==="spiel"||t.typ==="turnier")&&String(t.datum)>=isoLokal()
    &&!(typeof _elAbgesagt==="function"&&_elAbgesagt(t))&&!(typeof terminVorbei==="function"&&terminVorbei(t));
}
function mfZeileHtml(t){ return mfIstAuswaerts(t)?`<div class="mf-zeile" data-mf-termin="${Number(t.id)}"></div>`:""; }
function _mfTermine(){ return (typeof ELTERN_TERMINE!=="undefined"&&Array.isArray(ELTERN_TERMINE))?ELTERN_TERMINE:[]; }
function _mfTermin(id){ return _mfTermine().find(x=>Number(x.id)===Number(id))||null; }
function _mfKids(){ return (window._elternKids||[]).filter(k=>k&&k.spieler_id); }
function _mfKindName(k){ return (k&&k.kader&&k.kader.name)||"euer Kind"; }
async function _mfRpc(name,body){
  const r=await fetch(`${SB_URL}/rest/v1/rpc/${name}`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify(body)});
  let d=null; try{ d=await r.json(); }catch(e){}
  if(!r.ok){ const m=(d&&(d.message||d.hint))||""; const e=new Error(m||("HTTP "+r.status)); e.code=m; throw e; }
  return d;
}
async function mfLaden(ids){
  ids=[...new Set((ids||[]).map(Number).filter(Boolean))];
  if(!ids.length){ window._mf={anfragen:[],stand:{}}; return window._mf; }
  try{
    const d=await _mfRpc("mitfahrt_liste",{p_termine:ids});
    const st={}; ((d&&d.stand)||[]).forEach(s=>{ st[s.termin_id]=s; });
    window._mf={anfragen:(d&&d.anfragen)||[],stand:st};
  }catch(e){ /* ohne Netz oder ohne Migration: keine Zeile statt einer falschen */ }
  return window._mf;
}
function mfZeileInnen(tid){
  const s=window._mf.stand[tid]; if(!s)return "";
  const alle=window._mf.anfragen.filter(a=>Number(a.termin_id)===Number(tid));
  const eigene=alle.filter(a=>a.eigene), fahre=alle.filter(a=>a.ich_fahrer), offen=alle.filter(a=>a.offen&&!a.eigene);
  const kids=_mfKids(), frei=kids.filter(k=>!eigene.some(a=>Number(a.spieler_id)===Number(k.spieler_id)));
  const pl=n=>n===1?"Platz":"Plätze";
  const knopf="min-height:46px;flex:1;min-width:120px;justify-content:center;font-size:var(--s-text)";
  const klein="min-height:44px;flex:none;justify-content:center;font-size:var(--s-text)";   // v1048: Knöpfe in der Kopfzeile
  /* v1048 · Charles 20.12. (Entwurf freigegeben): Stand und die Knöpfe „Ich fahre“ / „Suchen“ in einer Zeile. */
  const kopfKnoepfe=(kids.length&&!fahre.length)?(()=>{ const k0=kids.find(k=>!eigene.some(a=>Number(a.spieler_id)===Number(k.spieler_id)))||kids[0];
    return `${typeof elternCarpoolOpen==="function"?`<button type="button" class="btn mf-fahre-knopf" onclick="elternCarpoolOpen(${Number(k0.spieler_id)},${Number(tid)})" style="${klein}">🚙 Ich fahre</button>`:""}${frei.length?`<button type="button" class="btn mf-suchen-knopf" onclick="mfSuchenOpen(${Number(tid)})" style="${klein}">🙋 Suchen</button>`:""}`; })():"";
  let h=`<div class="mf-box" style="margin-top:10px;border:1.5px solid #bfdbfe;background:#eff6ff;color:#0f172a;border-radius:14px;padding:8px 10px">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><div style="flex:1 1 0;min-width:0;font-size:var(--s-text);line-height:1.3">🚗 <b style="color:#1e3a8a">Mitfahrt</b> · ${s.frei} ${pl(s.frei)} frei${s.sucht?` · <b>${s.sucht} ${s.sucht===1?"Kind sucht":"Kinder suchen"}</b>`:""}</div>${kopfKnoepfe}</div>`;
  fahre.forEach(a=>{ h+=`<div class="mf-fahre" style="margin-top:8px;background:#ecfdf5;border:1.5px solid #6ee7b7;border-radius:12px;padding:10px">
      <div style="font-weight:800">🚙 Du nimmst ${esc(a.kind||"")} mit</div>
      ${a.adresse?`<div style="font-size:var(--s-text);margin-top:2px">Abholen: ${esc(a.adresse)}</div>`:""}${a.hinweis?`<div style="font-size:var(--s-klein);color:#475569">„${esc(a.hinweis)}“</div>`:""}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        ${a.adresse?`<a class="btn mf-route" href="${mapsRouteUrl(a.adresse)}" target="_blank" rel="noopener noreferrer" style="${knopf};text-decoration:none">🧭 Route zur Abholung</a>`:""}
        <button type="button" class="btn mf-abgeben" onclick="mfAbgeben(${Number(a.id)})" style="${knopf}">Doch nicht</button></div></div>`; });
  eigene.forEach(a=>{ h+=`<div class="mf-eigene" style="margin-top:8px;font-size:var(--s-text)">${a.offen
      ?`🙋 <b>${esc(a.kind||"")}</b> sucht eine Mitfahrt – die anderen Familien sind informiert.`
      :`✓ <b>${esc(a.kind||"")}</b> fährt mit der Familie von <b>${esc(a.fahrer_kind||"?")}</b>.`}
      <button type="button" class="btn btn-sm mf-zurueck" onclick="mfZurueckziehen(${Number(a.id)})" style="min-height:44px;margin-top:6px;width:100%;justify-content:center">${a.offen?"Anfrage zurückziehen":"Doch nicht mitfahren"}</button></div>`; });
  offen.forEach(a=>{ h+=`<div class="mf-offen" style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:var(--s-text)">
      <span style="flex:1;min-width:150px">🙋 <b>${esc(a.kind||"")}</b> sucht eine Mitfahrt${a.ort_kurz?` · ab ${esc(a.ort_kurz)}`:""}</span>
      ${a.kann?`<button type="button" class="btn mf-ja" onclick="mfJa(${Number(a.id)})" style="min-height:44px">✓ Ich nehme mit</button>`:""}</div>`; });
  return h+"</div>";
}
/* Füllt alle Mitfahr-Zeilen auf der Seite und die Karten oben unter „Für euch“. */
async function mfFuellen(){
  const els=[...document.querySelectorAll(".mf-zeile[data-mf-termin]")];
  const ids=els.map(e=>Number(e.dataset.mfTermin)).concat(_mfTermine().filter(mfIstAuswaerts).map(t=>Number(t.id)));
  await mfLaden(ids);
  document.querySelectorAll(".mf-zeile[data-mf-termin]").forEach(e=>{ e.innerHTML=mfZeileInnen(Number(e.dataset.mfTermin)); });
  mfObenRender();
}
function mfObenRender(){
  const slot=document.getElementById("mitfahrt-slot"); if(!slot)return;
  const karten=window._mf.anfragen.filter(a=>a.offen&&a.kann&&!a.nein&&!a.eigene).slice(0,4).map(a=>{
    const t=_mfTermin(a.termin_id)||{}; const d=t.datum?new Date(t.datum+"T00:00:00"):null;
    const wann=d?d.toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}):"";
    const zeit=String(t.treffzeit||t.uhrzeit||"").slice(0,5);
    return `<div class="mf-oben" data-mf-anfrage="${Number(a.id)}" style="background:var(--surface);color:var(--text);border-radius:14px;padding:16px;margin-bottom:12px;border-left:4px solid var(--amber);box-shadow:0 2px 10px rgba(0,0,0,.05);display:flex;flex-direction:column">
      <div style="font-size:var(--s-klein);font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.04em">Mitfahrt gesucht</div>
      <div style="font-size:var(--s-teil);font-weight:800;margin-top:2px">🚗 ${esc(a.kind||"")} sucht eine Mitfahrt</div>
      <div style="font-size:var(--s-text);color:var(--text2);margin-top:2px">${esc(t.titel||t.gegner||"Auswärtsspiel")}${wann?" · "+esc(wann):""}${zeit?`, ${t.treffzeit?"Treffen":"Beginn"} ${esc(zeit)}`:""}</div>
      ${a.ort_kurz?`<div style="font-size:var(--s-text);margin-top:4px">Abholung in <b>${esc(a.ort_kurz)}</b></div>`:""}
      ${a.hinweis?`<div style="font-size:var(--s-text);color:var(--text2);margin-top:2px">„${esc(a.hinweis)}“</div>`:""}
      <div style="font-size:var(--s-text);font-weight:700;margin-top:10px;margin-bottom:8px">Kannst du mitnehmen?</div>
      <div style="display:flex;gap:8px;margin-top:auto">
        <button type="button" class="btn mf-oben-ja" onclick="mfJa(${Number(a.id)})" style="flex:2;min-height:56px;justify-content:center;font-size:var(--s-karte)">✓ Ja, ich nehme mit</button>
        <button type="button" class="btn mf-oben-nein" onclick="mfNein(${Number(a.id)})" style="flex:1;min-height:56px;justify-content:center;font-size:var(--s-karte)">Nein</button></div>
    </div>`; }).join("");
  slot.innerHTML=karten;
}
async function mfJa(id){
  const a=window._mf.anfragen.find(x=>Number(x.id)===Number(id));
  let d=null;
  try{ d=await _mfRpc("mitfahrt_annehmen",{p_id:Number(id)}); }
  catch(e){ toast(/schon_vergeben/.test(e.code)?"Jemand anderes nimmt das Kind schon mit – danke trotzdem!":/keine_zusage/.test(e.code)?"Mitnehmen geht, wenn euer Kind zugesagt hat.":"Das hat nicht geklappt – bitte nochmal versuchen","err"); mfFuellen(); return; }
  mfFuellen();
  mfJaFenster(a,d||{});
}
function mfJaFenster(a,d){
  document.getElementById("mf-ja-modal")?.remove();
  const m=document.createElement("div"); m.id="mf-ja-modal"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Mitfahrt angenommen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10060;display:flex;align-items:center;justify-content:center;padding:16px";
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:420px;width:100%">
    <div style="font-size:var(--s-teil);font-weight:800">🚙 Danke! Du nimmst ${esc((a&&a.kind)||"das Kind")} mit</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-top:6px">Die Familie bekommt Bescheid. Die Abholadresse steht ab jetzt auch auf der Terminkarte.</div>
    ${d.adresse?`<div style="font-size:var(--s-karte);font-weight:700;margin-top:12px">Abholen: ${esc(d.adresse)}</div>`:""}${d.hinweis?`<div style="font-size:var(--s-text);color:var(--text2)">„${esc(d.hinweis)}“</div>`:""}
    ${d.adresse?`<a class="btn btn-p" href="${mapsRouteUrl(d.adresse)}" target="_blank" rel="noopener noreferrer" style="width:100%;min-height:56px;margin-top:12px;justify-content:center;text-decoration:none;font-size:var(--s-karte)">🧭 Route zur Abholung</a>`:""}
    <button type="button" class="btn" onclick="document.getElementById('mf-ja-modal').remove()" style="width:100%;min-height:48px;margin-top:8px;justify-content:center">Fertig</button></div>`;
  document.body.appendChild(m);
}
async function mfNein(id){
  try{ const r=await fetch(`${SB_URL}/rest/v1/mitfahrt_nein`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify({anfrage_id:Number(id)})}); if(!r.ok&&r.status!==409)throw 0; }
  catch(e){ toast("Das hat nicht geklappt – bitte nochmal versuchen","err"); return; }
  const a=window._mf.anfragen.find(x=>Number(x.id)===Number(id)); if(a)a.nein=true;
  mfObenRender();
  const zurueck=async()=>{ try{ await fetch(`${SB_URL}/rest/v1/mitfahrt_nein?anfrage_id=eq.${Number(id)}`,{method:"DELETE",headers:sbAuthHeaders()}); }catch(e){} mfFuellen(); };
  if(typeof toastUndo==="function")toastUndo("Ausgeblendet – die Anfrage steht weiter auf der Terminkarte.",zurueck); else toast("Ausgeblendet");
}
async function mfAbgeben(id){
  if(typeof frageJaNein==="function"&&!(await frageJaNein({titel:"Doch nicht mitnehmen?",text:"Die Familie bekommt Bescheid, und die Anfrage ist wieder für alle offen.",ja:"Doch nicht",nein:"Abbrechen"})))return;
  try{ await _mfRpc("mitfahrt_abgeben",{p_id:Number(id)}); toast("Die Anfrage ist wieder offen"); }catch(e){ toast("Das hat nicht geklappt – bitte nochmal versuchen","err"); }
  mfFuellen();
}
async function mfZurueckziehen(id){
  const a=window._mf.anfragen.find(x=>Number(x.id)===Number(id));
  if(typeof frageJaNein==="function"&&!(await frageJaNein({titel:a&&!a.offen?"Doch nicht mitfahren?":"Anfrage zurückziehen?",text:a&&!a.offen?"Die Familie, die mitnehmen wollte, bekommt Bescheid.":"Die Anfrage verschwindet bei allen Familien.",ja:a&&!a.offen?"Doch nicht mitfahren":"Zurückziehen",nein:"Abbrechen"})))return;
  try{ await _mfRpc("mitfahrt_zurueckziehen",{p_id:Number(id)}); toast("Erledigt"); }catch(e){ toast("Das hat nicht geklappt – bitte nochmal versuchen","err"); }
  mfFuellen();
}
async function mfSuchenOpen(tid){
  const t=_mfTermin(tid); if(!t)return;
  const eigene=window._mf.anfragen.filter(a=>a.eigene&&Number(a.termin_id)===Number(tid));
  const kids=_mfKids().filter(k=>!eigene.some(a=>Number(a.spieler_id)===Number(k.spieler_id)));
  if(!kids.length){ toast("Für eure Kinder läuft schon eine Anfrage"); return; }
  let profil="";
  const uid=typeof _sbUid==="function"?_sbUid():null;
  if(uid)try{ const r=await fetch(`${SB_URL}/rest/v1/eltern_angaben?user_id=eq.${encodeURIComponent(uid)}&select=abholadresse&limit=1`,{headers:sbAuthHeaders()}); if(r.ok)profil=(((await r.json())||[])[0]||{}).abholadresse||""; }catch(e){}
  document.getElementById("mf-such-modal")?.remove();
  const feld="width:100%;min-height:48px;padding:10px 12px;margin:4px 0 12px;border:1px solid var(--rand-bedien);border-radius:10px;box-sizing:border-box;font-family:inherit;font-size:var(--s-karte);background:var(--surface);color:var(--text)";
  const lbl="font-size:var(--s-text);color:var(--text);font-weight:600";
  const d=new Date(t.datum+"T00:00:00");
  const m=document.createElement("div"); m.id="mf-such-modal"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Mitfahrt suchen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10060;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:420px;width:100%;margin:auto">
    <div style="font-size:var(--s-teil);font-weight:800">🙋 Mitfahrt suchen</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-bottom:10px">${esc(t.titel||t.gegner||"Auswärtsspiel")} · ${esc(d.toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}))}</div>
    <div style="${lbl}">Für wen?</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 12px">${kids.map(k=>`<button type="button" class="btn mf-kind" data-kind="${Number(k.spieler_id)}" aria-pressed="${kids.length===1}" onclick="this.setAttribute('aria-pressed',this.getAttribute('aria-pressed')==='true'?'false':'true')" style="min-height:48px;flex:1;min-width:120px;justify-content:center">${esc(_mfKindName(k))}</button>`).join("")}</div>
    <label for="mf-adresse" style="${lbl}">Abholadresse${profil?' <span style="font-weight:400;color:var(--text2)">(aus euren Angaben, änderbar)</span>':""}</label>
    <input id="mf-adresse" autocomplete="street-address" maxlength="160" placeholder="Straße Nr., PLZ Ort – oder „am Platz“" value="${esc(profil)}" style="${feld}">
    <label style="display:flex;align-items:center;gap:8px;font-size:var(--s-text);margin:-4px 0 12px;min-height:44px"><input id="mf-merken" type="checkbox" ${profil?"":"checked"} style="width:22px;height:22px"> Für nächstes Mal in „Meine Angaben“ merken</label>
    <label for="mf-hinweis" style="${lbl}">Hinweis <span style="font-weight:400;color:var(--text2)">(freiwillig)</span></label>
    <input id="mf-hinweis" maxlength="120" placeholder="z. B. ab 7:40 bereit" style="${feld}">
    <div style="font-size:var(--s-klein);color:var(--text2);background:var(--surface2);border-radius:10px;padding:8px 10px">🔒 Die Adresse sieht nur die Familie, die „Ja“ sagt – und das Trainerteam. Alle anderen sehen nur PLZ und Ort. Nach dem Termin wird sie gelöscht.</div>
    <div id="mf-fehler" role="alert" style="font-size:var(--s-text);color:var(--red);min-height:18px;margin:8px 0"></div>
    <button type="button" id="mf-senden" class="btn btn-p" onclick="mfSuchenSenden(${Number(tid)},this)" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)">Anfrage senden</button>
    <button type="button" class="btn btn-link" onclick="document.getElementById('mf-such-modal').remove()" style="width:100%;justify-content:center;margin-top:8px">Abbrechen</button></div>`;
  document.body.appendChild(m);
  setTimeout(()=>{ const f=document.getElementById(profil?"mf-hinweis":"mf-adresse"); if(f)f.focus(); },50);
}
async function mfSuchenSenden(tid,btn){
  const f=document.getElementById("mf-fehler");
  const ids=[...document.querySelectorAll("#mf-such-modal .mf-kind[aria-pressed=true]")].map(b=>Number(b.dataset.kind));
  const adr=(document.getElementById("mf-adresse")?.value||"").trim(), hw=(document.getElementById("mf-hinweis")?.value||"").trim();
  if(!ids.length){ if(f)f.textContent="Bitte wähle, für welches Kind ihr eine Mitfahrt sucht."; return; }
  if(adr.length<3){ if(f)f.textContent="Bitte eine Abholadresse eintragen – oder „am Platz“."; return; }
  if(btn){ btn.disabled=true; btn.textContent="Sende …"; }
  const namen=Object.fromEntries(_mfKids().map(k=>[Number(k.spieler_id),_mfKindName(k)]));
  for(const sid of ids){
    try{ await _mfRpc("mitfahrt_suchen",{p_termin:Number(tid),p_spieler:sid,p_adresse:adr,p_hinweis:hw||null}); }
    catch(e){
      const n=namen[sid]||"euer Kind";
      if(f)f.textContent=/nicht_zugesagt/.test(e.code)?`Für ${n} ist abgesagt – bitte erst zusagen.`:/faehrt_selbst/.test(e.code)?`Ihr bietet für ${n} schon eine Fahrt an – bitte das erst zurücknehmen.`:/adresse/.test(e.code)?"Die Adresse ist zu kurz oder zu lang.":"Senden hat nicht geklappt. Bitte gleich noch einmal versuchen.";
      if(btn){ btn.disabled=false; btn.textContent="Anfrage senden"; } mfFuellen(); return;
    }
  }
  if(document.getElementById("mf-merken")?.checked){
    try{ await fetch(`${SB_URL}/rest/v1/eltern_angaben?on_conflict=user_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({abholadresse:adr,updated_at:new Date().toISOString()})}); }catch(e){}
  }
  document.getElementById("mf-such-modal")?.remove();
  toast("🙋 Anfrage gesendet – die anderen Familien sind informiert");
  mfFuellen();
}
async function elternCarpoolPatch(spielerId,terminId,fields){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${terminId}&spieler_id=eq.${spielerId}`,{method:"PATCH",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify({...fields,updated_at:new Date().toISOString()})});
    if(!r.ok){toast("Konnte nicht speichern","err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  toast("Fahrgemeinschaft aktualisiert ✓");
  elternCarpoolRender(spielerId,terminId);
  if(typeof mfFuellen==="function")mfFuellen();   // v1001: Mitfahr-Zeilen auf den Karten
}
