/* ═══════════════════════════════════
   TURNIERPLAN – Begegnungen VOR dem Turnier erfassen.
   Bisher kannte der Turnier-Modus nur gespielte Spiele (turnier_spiele). Jetzt gibt es
   den Spielplan (turnier_plan): Uhrzeit, Gegner, Feld, Runde. Ergebnisse haengen per
   plan_id daran. Dazu am Termin ein Link zum Online-Turnierbaum und der hochgeladene
   Aushang (Foto/PDF) – der funktioniert auch, wenn am Platz kein Netz ist.
═══════════════════════════════════ */
const TP_EIGENE=/adler|dellbr[üu]ck|u\s?9|wir|heim/i;
/* Auf jedem Aushang stehen Zeilen, die keine Begegnung sind – sonst erfinden wir Gegner.
   Zusammengesetzte Woerter ohne Wortgrenze suchen ("Kaffeepause"), kurze mehrdeutige
   Woerter dagegen MIT Wortgrenze, sonst faellt "SV Endenich" dem "ende" zum Opfer. */
const TP_KEIN_SPIEL=/(kaffee|pause|ehrung|auslosung|einlaufen|aufw[äa]rmen|er[öo]ffnung|begr[üu][ßs]ung|fr[üu]hst[üu]ck|imbiss|freilos|spielfrei|halbzeit|turnierende|turnierbeginn)/i;
const TP_KEIN_SPIEL2=/\b(ende|beginn|abschluss|mittag|start)\b/i;

/* Der Aushang wird kopiert oder abgetippt und sieht nie gleich aus. Deshalb: Uhrzeit,
   Feld und Runde per Muster herausziehen, den Rest als Begegnung deuten und das eigene
   Team herausrechnen. Was keinen Gegner ergibt, wird verworfen statt geraten. */
function turnierPlanParse(text){
  const zeilen=String(text||"").split(/\r?\n/);
  const treffer=[];
  zeilen.forEach(roh=>{
    let z=roh.replace(/\t/g," ").trim();
    if(!z||z.length<3)return;
    if(TP_KEIN_SPIEL.test(z)||TP_KEIN_SPIEL2.test(z))return;   // Pause, Siegerehrung, Freilos …
    const mZeit=z.match(/\b(\d{1,2})[:.](\d{2})\b/);
    const uhrzeit=mZeit?String(mZeit[1]).padStart(2,"0")+":"+mZeit[2]:null;
    if(mZeit)z=z.replace(mZeit[0]," ");
    const mFeld=z.match(/\b(?:Feld|Platz|Court)\s*([0-9A-Za-z]{1,3})\b/i);
    const feld=mFeld?mFeld[0].replace(/\s+/," "):null;
    if(mFeld)z=z.replace(mFeld[0]," ");
    const mRunde=z.match(/\b(Gruppe\s*[A-Z0-9]|Vorrunde|Zwischenrunde|Halbfinale|Viertelfinale|Finale|Spiel\s*um\s*Platz\s*\d+)\b/i);
    const runde=mRunde?mRunde[0]:null;
    if(mRunde)z=z.replace(mRunde[0]," ");
    z=z.replace(/\b\d+\s*[:\-]\s*\d+\b/g," ")            // bereits eingetragene Ergebnisse ignorieren
       .replace(/^\s*\d+[.)]\s*/,"")                      // "1." / "3)" am Zeilenanfang
       .replace(/\s{2,}/g," ").trim();
    let gegner=null;
    const paar=z.split(/\s+(?:-|–|—|vs\.?|gegen|:)\s+/i);
    if(paar.length>=2){
      const fremd=paar.filter(p=>p.trim()&&!TP_EIGENE.test(p));
      gegner=(fremd.length?fremd[0]:paar[1]).trim();
    }else if(z&&!TP_EIGENE.test(z)){
      gegner=z.trim();
    }
    gegner=(gegner||"").replace(/[|;,.\-–—]+$/,"").trim();
    // Ein Gegner braucht Buchstaben. "---" oder "3" sind keine Mannschaft.
    if(!gegner||!/[A-Za-zÄÖÜäöüß]{2,}/.test(gegner))return; // lieber nichts als Unsinn
    treffer.push({uhrzeit,gegner,feld,runde});
  });
  return treffer;
}

let TP_PLAN=[], TP_TERMIN=null;

/* Spielplan + Quellen (Link/Aushang). ergebnisse = turnier_spiele, damit jede geplante
   Begegnung ihr Ergebnis direkt zeigt bzw. ein Eingabefeld anbietet. */
function turnierPlanRender(ergebnisse){
  const box=document.getElementById("turnier-plan");
  if(!box)return;
  const erg={}; (ergebnisse||[]).forEach(x=>{ if(x.plan_id)erg[x.plan_id]=x; });
  const fld="padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text);box-sizing:border-box";

  // Quellen: Link zum Online-Turnierbaum und hochgeladener Aushang
  let quellen="";
  if(!TP_TERMIN){
    quellen=`<div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px">Für dieses Datum ist kein Termin hinterlegt – Link und Aushang lassen sich erst danach speichern.</div>`;
  }else{
    quellen=`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
        <input id="tp-url" value="${esc(TP_TERMIN.turnierplan_url||"")}" placeholder="https://… Link zum Turnierbaum" style="flex:1;min-width:160px;${fld}">
        <button class="btn btn-sm" onclick="turnierPlanUrlSave()"><i class="ti ti-device-floppy"></i>Speichern</button>
        ${TP_TERMIN.turnierplan_url?`<a class="btn btn-sm" href="${esc(TP_TERMIN.turnierplan_url)}" target="_blank" rel="noopener noreferrer"><i class="ti ti-external-link"></i>Öffnen</a>`:""}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        <input id="tp-datei" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" style="flex:1;min-width:150px;font-size:var(--s-klein)">
        <button class="btn btn-sm" onclick="turnierPlanDateiUpload(this)"><i class="ti ti-upload"></i>Aushang hochladen</button>
        ${TP_TERMIN.turnierplan_datei?`<button class="btn btn-sm" onclick="turnierPlanDateiOeffnen()"><i class="ti ti-file-text"></i>Aushang ansehen</button>`:""}
      </div>`;
  }

  let plan;
  if(!TP_PLAN.length){
    plan=`<div style="font-size:var(--s-text);color:var(--text3);padding:4px 0">Noch kein Spielplan. Kopiere die Begegnungen von der Turnierseite und füge sie unten ein.</div>`;
  }else{
    plan=TP_PLAN.map(p=>{
      const e=erg[p.id];
      const kopf=`<div style="flex:1;min-width:0">
          <div style="font-size:var(--s-text);font-weight:600">${esc(p.gegner||"?")}</div>
          <div style="font-size:var(--s-klein);color:var(--text2)">${p.uhrzeit?esc(p.uhrzeit)+" Uhr":""}${p.feld?" · "+esc(p.feld):""}${p.runde?" · "+esc(p.runde):""}</div>
        </div>`;
      if(e){
        const w=e.tore>e.gegentore?"#15803d":e.tore===e.gegentore?"#a16207":"#dc2626";
        return `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--surface2)">
          ${kopf}<span style="font-weight:800;color:${w};font-size:var(--s-karte)">${e.tore}:${e.gegentore}</span>
          <button class="btn btn-sm btn-d" onclick="turnierPlanDelete(${p.id},'${jsq(p.gegner||"")}')" aria-label="Begegnung entfernen" style="flex:none;min-width:44px;justify-content:center"><i class="ti ti-trash"></i></button>
        </div>`;
      }
      return `<div style="display:flex;align-items:center;gap:6px;padding:8px 0;border-top:1px solid var(--surface2);flex-wrap:wrap">
        ${kopf}
        <input id="tp-tore-${p.id}" type="number" min="0" value="0" style="width:52px;text-align:center;${fld}">
        <span style="font-weight:800">:</span>
        <input id="tp-geg-${p.id}" type="number" min="0" value="0" style="width:52px;text-align:center;${fld}">
        <button class="btn btn-sm btn-p" onclick="turnierPlanErgebnis(${p.id},'${jsq(p.gegner||"")}')">Ergebnis</button>
        <button class="btn btn-sm btn-d" onclick="turnierPlanDelete(${p.id},'${jsq(p.gegner||"")}')" aria-label="Begegnung entfernen" style="flex:none;min-width:44px;justify-content:center"><i class="ti ti-trash"></i></button>
      </div>`;
    }).join("");
  }

  box.innerHTML=quellen+plan+
    `<details style="margin-top:10px">
      <summary style="cursor:pointer;font-size:var(--s-text);font-weight:600;color:var(--blue-text)">📋 Spielplan einfügen</summary>
      <div style="font-size:var(--s-klein);color:var(--text2);margin:6px 0">Begegnungen von der Turnierseite kopieren und hier einfügen. Uhrzeit, Feld und Runde werden erkannt; Pausen und Siegerehrung ignoriert.</div>
      <textarea id="tp-import" rows="4" placeholder="09:00 Feld 1 SV Adler Dellbrück - FC Musterstadt&#10;09:20 Feld 2 TuS Beispiel - SV Adler Dellbrück" style="${fld};width:100%;resize:vertical"></textarea>
      <button class="btn btn-sm" style="margin-top:6px" onclick="turnierPlanImportPreview()"><i class="ti ti-eye"></i>Vorschau</button>
      <div id="tp-import-preview"></div>
    </details>`;
}

async function turnierPlanLoad(){
  TP_PLAN=[];
  try{
    const r=await fetch(`${SB_URL}/rest/v1/turnier_plan?datum=eq.${encodeURIComponent(spieltagKey())}&select=*&order=sort.asc,id.asc`,{headers:sbAuthHeaders()});
    if(sbCheck401(r))return;
    if(r.ok)TP_PLAN=await r.json();
  }catch(e){}
}
async function turnierTerminLoad(){
  TP_TERMIN=null;
  const d=spieltagRawDate(); if(!d)return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?datum=eq.${encodeURIComponent(d)}&select=id,turnierplan_url,turnierplan_datei&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)TP_TERMIN=(await r.json())[0]||null;
  }catch(e){}
}
async function turnierPlanImportPreview(){
  const txt=document.getElementById("tp-import")?.value||"";
  const treffer=turnierPlanParse(txt);
  const box=document.getElementById("tp-import-preview");
  if(!box)return;
  if(!treffer.length){ box.innerHTML='<div style="font-size:var(--s-klein);color:#b45309">Keine Begegnung erkannt. Zeilen brauchen mindestens einen Gegnernamen.</div>'; return; }
  window._tpImport=treffer;
  box.innerHTML=`<div style="font-size:var(--s-klein);color:var(--text2);margin:6px 0">${treffer.length} Begegnung(en) erkannt – bitte prüfen:</div>`
    +treffer.map(t=>`<div style="font-size:var(--s-text);padding:3px 0;border-top:1px solid var(--surface2)">${t.uhrzeit||"--:--"} · <b>${esc(t.gegner)}</b>${t.feld?" · "+esc(t.feld):""}${t.runde?" · "+esc(t.runde):""}</div>`).join("")
    +`<button class="btn btn-p btn-sm" style="margin-top:8px" onclick="turnierPlanImportSave()"><i class="ti ti-check"></i>${treffer.length} übernehmen</button>`;
}
async function turnierPlanImportSave(){
  const treffer=window._tpImport||[];
  if(!treffer.length)return;
  const basis=TP_PLAN.length;
  const rows=treffer.map((t,i)=>({datum:spieltagKey(),sort:basis+i,uhrzeit:t.uhrzeit,gegner:t.gegner,feld:t.feld,runde:t.runde}));
  try{
    const r=await fetch(`${SB_URL}/rest/v1/turnier_plan`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify(rows)});
    if(sbCheck401(r))return;
    if(!r.ok){toast(sbDeniedMsg(r,"Spielplan konnte nicht gespeichert werden"),"err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  toast(`${rows.length} Begegnungen übernommen ✓`);
  window._tpImport=null;
  const ta=document.getElementById("tp-import"); if(ta)ta.value="";
  await turnierPlanLoad(); turnierRender();
}
async function turnierPlanDelete(id,gegner){
  if(!await frageJaNein({emoji:"🗑️",titel:"Begegnung entfernen?",text:`Begegnung gegen ${gegner||"?"} aus dem Spielplan entfernen?`,ja:"Entfernen",ton:"rot"}))return;
  try{const r=await fetch(`${SB_URL}/rest/v1/turnier_plan?id=eq.${id}`,{method:"DELETE",headers:sbAuthHeaders()});if(sbCheck401(r))return;}catch(e){}
  await turnierPlanLoad(); turnierRender();
}
// Ergebnis direkt an der geplanten Begegnung eintragen (haengt per plan_id daran)
async function turnierPlanErgebnis(planId,gegner){
  const t=parseInt(document.getElementById("tp-tore-"+planId)?.value)||0;
  const g=parseInt(document.getElementById("tp-geg-"+planId)?.value)||0;
  const _r=await sbQueuedPost("turnier_spiele",{datum:spieltagKey(),gegner:gegner||null,tore:t,gegentore:g,plan_id:planId},"return=minimal");
  if(_r&&_r.queued)toast("📶 Offline – Ergebnis wird nachgetragen");
  else toast("Ergebnis eingetragen ✓");
  turnierRender();
}
async function turnierPlanUrlSave(){
  if(!TP_TERMIN){toast("Für dieses Datum gibt es keinen Termin","err");return;}
  const url=(document.getElementById("tp-url")?.value||"").trim();
  if(url&&!/^https?:\/\//i.test(url)){toast("Bitte eine vollständige Adresse (https://…)","err");return;}
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${TP_TERMIN.id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({turnierplan_url:url||null})});
    if(sbCheck401(r))return;
    if(!r.ok){toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  TP_TERMIN.turnierplan_url=url||null;
  toast(url?"Turnierplan-Link gespeichert ✓":"Link entfernt");
  turnierRender();
}
async function turnierPlanDateiUpload(btn){
  if(!TP_TERMIN){toast("Für dieses Datum gibt es keinen Termin","err");return;}
  const input=document.getElementById("tp-datei");
  const file=input&&input.files&&input.files[0];
  if(!file){toast("Bitte eine Datei wählen","err");return;}
  if(file.size>5*1024*1024){toast("Datei zu groß (max. 5 MB)","err");return;}
  const istPdf=/pdf$/i.test(file.type)||/\.pdf$/i.test(file.name);
  if(btn)btn.disabled=true;
  try{
    const körper=istPdf?file:await fotoVerkleinern(file,1600); // Foto vom Aushang: lesbar, aber sparsam
    const pfad=`plan/${TP_TERMIN.id}-${Date.now()}.${istPdf?"pdf":"jpg"}`;
    const up=await fetch(`${SB_URL}/storage/v1/object/termin_media/${pfad}`,{method:"POST",
      headers:{'Authorization':'Bearer '+sbToken(),'Content-Type':istPdf?"application/pdf":"image/jpeg"},body:körper});
    if(!up.ok){toast("Upload fehlgeschlagen","err");return;}
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${TP_TERMIN.id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({turnierplan_datei:pfad})});
    if(sbCheck401(r))return;
    if(!r.ok){toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");return;}
    TP_TERMIN.turnierplan_datei=pfad;
    toast("Turnierplan hochgeladen ✓");
    if(input)input.value="";
    turnierRender();
  }catch(e){toast("Datei konnte nicht verarbeitet werden","err");}
  finally{if(btn)btn.disabled=false;}
}
// Der Bucket ist privat: die Datei wird mit dem Token geholt und lokal geöffnet.
async function turnierPlanDateiOeffnen(){
  if(!TP_TERMIN||!TP_TERMIN.turnierplan_datei)return;
  try{
    const r=await fetch(`${SB_URL}/storage/v1/object/authenticated/termin_media/${TP_TERMIN.turnierplan_datei}`,{headers:{'Authorization':'Bearer '+sbToken()}});
    if(!r.ok){toast("Datei nicht gefunden","err");return;}
    const url=URL.createObjectURL(await r.blob());
    window.open(url,"_blank","noopener");
  }catch(e){toast("Netzwerkfehler","err");}
}

async function turnierAdd(){
  const g=(document.getElementById("turnier-gegner")?.value||"").trim();
  const tore=parseInt(document.getElementById("turnier-tore")?.value)||0;
  const geg=parseInt(document.getElementById("turnier-geg")?.value)||0;
  const _r=await sbQueuedPost("turnier_spiele",{datum:spieltagKey(),gegner:g||null,tore,gegentore:geg},"return=minimal");
  if(_r&&_r.queued)toast("📶 Offline – Spiel wird nachgetragen");
  ["turnier-gegner"].forEach(id=>{const el=document.getElementById(id);if(el)el.value="";});
  ["turnier-tore","turnier-geg"].forEach(id=>{const el=document.getElementById(id);if(el)el.value="0";});
  try{navigator.vibrate&&navigator.vibrate(30);}catch(e){}
  turnierRender();
}
async function turnierDelete(id){
  if(!await frageJaNein({emoji:"🗑️",titel:"Turnier-Spiel löschen?",text:"Dieses Turnier-Spiel wirklich löschen?",ja:"Löschen",ton:"rot"}))return;
  let row=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/turnier_spiele?id=eq.${id}&select=*`,{headers:sbAuthHeaders()});if(r.ok)row=(await r.json())[0];}catch(e){}
  try{await fetch(`${SB_URL}/rest/v1/turnier_spiele?id=eq.${id}`,{method:"DELETE",headers:sbAuthHeaders()});}catch(e){}
  turnierRender();
  if(row&&typeof toastUndo==="function")toastUndo("Spiel gelöscht",async()=>{
    try{await fetch(`${SB_URL}/rest/v1/turnier_spiele`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify({datum:row.datum,gegner:row.gegner,tore:row.tore,gegentore:row.gegentore})});}catch(e){}
    turnierRender();
  });
}
// Spieltags-Nominierung: wer ist dabei / nicht / verletzt – speist Rotations-Timer + Blitz
let nomStatus={};
/* Turnier-Banner im Spieltag: erscheint NUR, wenn der gewählte Spieltag ein Turnier ist.
   PO: „Ein Turnier kommt nur selten vor und wird dann vorab in der Termin-Anlage schon
   organisiert" – als Dauergast über jedem normalen Spiel war es Ballast. Dieselbe
   Kontext-Logik wie die Turnier-Gruppe im Kachel-Menü (_kachelTurnierCheck, v346).
   Der Typ kommt aus derselben Abfrage, die die Auswahlliste füllt – keine zweite Runde. */
let _spieltagTypen={}, _spieltagHeim={}, _spieltagNamen={}, _spieltagTermin={};
/* v484 – PO: „Das soll die Kachel Turnier-Modus dann ersetzen." Richten WIR aus, fuehrt der
   Banner in den Festival-Planer (Vereine, Felder, Spielplan, Teilen). Sind wir zu Gast,
   bleibt der Turnier-Modus: dort macht den Plan der Ausrichter, wir erfassen nur Kurzspiele. */
function _spieltagTurnierBanner(){
  const b=document.getElementById("spieltag-turnier-banner"); if(!b)return;
  const d=document.getElementById("spieltag-date")?.value||"";
  const typ=_spieltagTypen[d], heim=_spieltagHeim[d]===true;
  /* v490: Auch das Heimspiel wird geplant wie ein kleines Festival – ein Gegner, evtl. mehrere
     Teams auf beiden Seiten. Nur auswärts bleibt es beim Turnier-Modus. */
  /* v702 PO: „der Turniermodus kann bei Auswärtsspielen ganz unten auch weg.“ Der Banner bleibt
     aus; was ein Spieltag braucht, steht oben in der Termin-Karte (spieltagKopfRender) – bei
     Heimspielen „Planen“, auswärts der Spielplan des Gastgebers. */
  spieltagKopfRender();
  b.hidden=true;
  if(b.hidden)return;
  const anlass=(typ==="spiel")?"heimspiel":"festival";
  b.onclick=heim?(()=>{ if(typeof htOpen==="function")htOpen(d,_spieltagNamen&&_spieltagNamen[d],anlass); else toast("Planer lädt noch"); })
                :(()=>turnierOpen());
  /* v626: Das Zeichen der Kachel (shell.html) steht mit fester Größe da; die Suche darf nicht an
     einer Schreibweise hängen – die Schriftstufen hatten sie umgeschrieben, und beim Heimspiel
     blieb 🏆 stehen. Das erste Kind der Kachel ist das Zeichen. */
  const em=b.querySelector("span[style*='font-size:22px'],span[style*='font-size:var(--s-seite)']")||b.querySelector("span");
  if(em)em.textContent=!heim?"🏆":(anlass==="heimspiel"?"⚽":"🏟️");
  const t=b.querySelector("span[style*='font-weight:800']"), u=b.querySelector("span[style*='opacity']");
  if(t)t.textContent=!heim?"Turnier-Modus":(anlass==="heimspiel"?"Heimspiel planen":"Festival planen");
  if(u)u.textContent=!heim?"Mehrere Kurzspiele erfassen – Spielplan & Ergebnisse"
      :(anlass==="heimspiel"?"Gegner, Teams, Felder, Spielplan – und teilen":"Vereine, Felder, Spielplan – und teilen");
}
// Match-Datum nur aus hinterlegten Spieltagen (termine typ spiel/turnier) wählbar – kein Freitext.
async function spieltagDatesLoad(preferDatum){
  const sel=document.getElementById("spieltag-date"); if(!sel)return;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?typ=in.(spiel,turnier)&select=id,datum,gegner,typ,heim,titel,uhrzeit,treffzeit,ort,platz,platz_status,turnierplan_url,turnierplan_datei&order=datum.asc`,{headers:sbAuthHeaders()});if(sbCheck401(r))return;if(r.ok)rows=await r.json();}catch(e){}
  const seen=new Set(), items=[];
  rows.forEach(t=>{if(t.datum&&!seen.has(t.datum)){seen.add(t.datum);items.push(t);}});
  if(!items.length){ sel.innerHTML='<option value="">— kein Spieltag angelegt (unter Orga anlegen) —</option>'; nomLoad(); return; }
  const heute=isoLokal();
  const def=(preferDatum&&seen.has(preferDatum))?preferDatum:((items.find(t=>t.datum>=heute)||{}).datum||items[items.length-1].datum);
  const fmt=(t)=>{const d=new Date(t.datum+"T00:00:00");const wd=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];const ds=d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"});const g=t.typ==="turnier"?"🏆 Turnier":(t.gegner?"vs "+t.gegner:"Spiel");return `${wd} ${ds} · ${g}`;};
  sel.innerHTML=items.map(t=>`<option value="${esc(t.datum)}"${t.datum===def?" selected":""}>${esc(fmt(t))}</option>`).join("");
  // Typ je Spieltag merken – das Turnier-Banner haengt daran (siehe _spieltagTurnierBanner)
  _spieltagTypen={}; _spieltagHeim={}; _spieltagNamen={}; _spieltagTermin={};
  items.forEach(t=>{ _spieltagTypen[t.datum]=t.typ; _spieltagHeim[t.datum]=t.heim===true; _spieltagNamen[t.datum]=t.titel||""; _spieltagTermin[t.datum]=t; });
  _spieltagTurnierBanner();
  if(window._spieltagPlanWunsch){ window._spieltagPlanWunsch=false; spieltagPlanOpen(); }   // v702: aus dem Termin „Spielplan“
  nomLoad();
}
function nomInit(){
  spieltagTeam=1;                                   // Tab-Eintritt: Standard-Team
  if(typeof TEAM_KARTE_OFFEN!=="undefined")TEAM_KARTE_OFFEN=0;  // … und alle Kacheln zu
  /* v702: Kommt man über einen Termin (spieltagZuTermin), gilt dessen Datum. */
  let wunsch=null; try{ if(typeof _spieltagDatumWunsch!=="undefined"&&_spieltagDatumWunsch){ wunsch=_spieltagDatumWunsch; _spieltagDatumWunsch=null; } }catch(e){}
  spieltagDatesLoad(wunsch||undefined); // Spieltag-Dropdown aus hinterlegten Terminen befüllen (ruft dann nomLoad)
}
// Eltern-RSVP (Phase 10-M, Etappe 3): Rückmeldungen der Eltern zum Termin dieses Datums laden.
let nomRsvp={}, nomOvr=new Set(); // nomRsvp: name->{status,kommentar}; nomOvr: vom Trainer manuell überstimmte Namen
let NOM_TERMIN_ID=null;           // v702: Termin des gewählten Spieltags – für „Offene erinnern“
async function nomLoadRsvp(){
  nomRsvp={}; NOM_TERMIN_ID=null;
  const datum=spieltagRawDate();
  try{
    // v702: nur Spiel oder Turnier – ein Training am selben Tag lieferte sonst dessen Rückmeldungen
    const tr=await fetch(`${SB_URL}/rest/v1/termine?datum=eq.${encodeURIComponent(datum)}&typ=in.(spiel,turnier)&select=id&limit=1`,{headers:sbAuthHeaders()});
    if(!tr.ok)return;
    const trows=await tr.json(); const tid=trows[0]&&trows[0].id;
    if(!tid)return;
    NOM_TERMIN_ID=tid;
    const rr=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${tid}&select=spieler_id,status,kommentar`,{headers:sbAuthHeaders()});
    if(!rr.ok)return;
    (await rr.json()).forEach(x=>{const k=KADER.find(kk=>kk._id===x.spieler_id); if(k)nomRsvp[k.name]={status:x.status,kommentar:x.kommentar};});
  }catch(e){}
}

/* Return-to-Play-Ampel (Phase 18.2): Kinder, die in den letzten 14 Tagen ein Training
   oder Spiel mit "krank" abgesagt haben und heute wieder dabei sind, werden in der
   Live-Aufstellung mit 🩹 markiert – Signal an den Trainer: heute Belastung dosieren. */
let RECOVERY=new Set();
function istRecovery(n){ return RECOVERY.has(n); }
async function recoveryLoad(){
  RECOVERY=new Set();
  const heute=spieltagRawDate();
  const grenze=new Date(Date.now()-14*864e5).toISOString().slice(0,10);
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?status=eq.krank&select=spieler_id,termine(datum)`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return;
    (await r.json()).forEach(x=>{
      const d=x.termine&&x.termine.datum;
      if(!d||d<grenze||d>heute)return;           // nur die letzten 14 Tage
      const k=KADER.find(kk=>kk._id===x.spieler_id);
      if(k)RECOVERY.add(k.name);
    });
    // Wer HEUTE krank gemeldet ist, ist nicht "zurück" – der spielt ja gar nicht.
    Object.keys(nomRsvp).forEach(n=>{ if(nomRsvp[n]&&nomRsvp[n].status==="krank")RECOVERY.delete(n); });
  }catch(e){}
}

/* Kapitäns-Tracker (Phase 17.2): jedes Kind soll mal die Binde tragen. Die App führt
   Buch (Zählung über alle Spiele) und meldet den Kapitän live in den Eltern-Ticker.
   Kapitän = match_actions-Zeile aktion='kapitaen'; genau einer je Spiel. */
/* v502 PO: „Die Wahl des Kapitäns legen wir zukünftig unter Teams festlegen mit fest, und der
   bleibt dann für den ganzen Spieltag Kapitän." KAP_HEUTE: {team → Name} für alle Teams des
   Tages – gespeichert wie bisher je Team-Schlüssel („<datum>", „<datum>__t2"), gezählt über
   alle Spiele, damit jedes Mal ein Kind dran ist, das noch nicht dran war. */
let matchKapitaen=null, KAP_COUNT={}, KAP_HEUTE={};
function _kapKey(t){ const d=spieltagRawDate(); return t>1?`${d}__t${t}`:d; }
async function kapitaenLoad(){
  matchKapitaen=null; KAP_COUNT={}; KAP_HEUTE={};
  const tag=spieltagRawDate();
  try{
    const r=await fetch(`${SB_URL}/rest/v1/match_actions?aktion=eq.kapitaen&select=spieler,datum&order=created_at.desc`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return;
    /* v702 PO: „vor 10 Minuten die Kapitäne festgelegt … jetzt haben die bereits 1× die
       Kapitänsrolle gehabt.“ Gezählt wurde jede Wahl – auch die für einen Spieltag, der noch
       kommt. Jetzt zählt nur, wer an einem VERGANGENEN Spieltag die Binde hatte. */
    const heuteK=new Date().toLocaleDateString("sv-SE");
    (await r.json()).forEach(x=>{
      const m=/^(\d{4}-\d{2}-\d{2})(?:__t(\d+))?$/.exec(String(x.datum||""));
      if(m&&m[1]<heuteK)KAP_COUNT[x.spieler]=(KAP_COUNT[x.spieler]||0)+1;
      if(m&&m[1]===tag){ const t=m[2]?parseInt(m[2]):1; if(!KAP_HEUTE[t])KAP_HEUTE[t]=x.spieler; }   // jüngster je Team
    });
  }catch(e){}
  matchKapitaen=KAP_HEUTE[(typeof spieltagTeam!=="undefined"?spieltagTeam:1)]||null;
}
/* Die Kapitänswahl in der Team-Karte unter „Teams festlegen": eine Auswahl je Team, sortiert
   nach „wer war am seltensten dran", Sterne für die, die noch nie die Binde hatten. */
/* v733 (Befund 03.10.): Die Kapitäne waren am 30.09. gewählt, die Teams am Spieltag um 8:32 Uhr neu
   eingeteilt – die Wahl blieb stehen, obwohl das Kind in einem anderen Team spielte. Steht der Kapitän nicht
   mehr im Team, verwirft die App die Wahl (auch in der Datenbank) und bittet um eine neue. */
let KAP_VERWORFEN={};
function kapitaenPruefen(t,namen){
  const cur=KAP_HEUTE[t]; if(!cur||!namen||!namen.length||namen.includes(cur))return;
  KAP_VERWORFEN[t]=cur; delete KAP_HEUTE[t];
  if(t===((typeof spieltagTeam!=="undefined")?spieltagTeam:1))matchKapitaen=null;
  const datum=_kapKey(t);
  try{ fetch(`${SB_URL}/rest/v1/match_actions?datum=eq.${encodeURIComponent(datum)}&aktion=eq.kapitaen&spieler=eq.${encodeURIComponent(cur)}`,{method:"DELETE",headers:sbAuthHeaders()}).catch(()=>{}); }catch(e){}
}
function kapitaenWahlHtml(t,namen){
  if(!namen||!namen.length)return "";
  kapitaenPruefen(t,namen);
  const cur=KAP_HEUTE[t]||null, weg=!cur&&KAP_VERWORFEN[t];
  const nie=namen.filter(n=>!(KAP_COUNT[n]>0));
  const opts=namen.slice().sort((a,b)=>(KAP_COUNT[a]||0)-(KAP_COUNT[b]||0)).map(n=>`<option value="${esc(n)}"${n===cur?" selected":""}>${getKader(n)?.nr?getKader(n).nr+" ":""}${esc(n)} · ${(KAP_COUNT[n]||0)===0?"noch nie ⭐":(KAP_COUNT[n]+"×")}</option>`).join("");
  return `${weg?`<div class="kap-neu" role="status" style="font-size:var(--s-klein);font-weight:700;color:var(--text);background:var(--orange-bg);border-left:4px solid var(--orange);border-radius:8px;padding:6px 10px;margin:0 0 6px">⚠️ Kapitän neu wählen – ${esc(weg)} spielt jetzt in einem anderen Team.</div>`:""}<div style="display:flex;align-items:center;gap:8px;margin:0 0 6px">
      <span style="font-size:var(--s-text);font-weight:700;white-space:nowrap">©️ Kapitän</span>
      <select onchange="if(this.value)kapitaenSet(this.value,${t})" aria-label="Kapitän Adler ${t}" style="flex:1;min-width:0;min-height:44px;padding:6px 8px;border:1px solid var(--rand-bedien);border-radius:var(--r);font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)">${cur?"":'<option value="">wählen …</option>'}${opts}</select>
    </div>
    ${nie.length?`<div style="font-size:var(--s-klein);color:var(--text2);margin:-2px 0 8px">Noch nie dran ⭐: ${nie.map(esc).join(", ")}</div>`:`<div style="font-size:var(--s-klein);color:var(--green);margin:-2px 0 8px">Alle waren schon mal Kapitän – die Auswahl beginnt bei den seltensten.</div>`}`;
}
/* B2 – Faire Rollen: „jeder mal dran" – mit einer Fairness-Übersicht, wer die Rolle noch nie
   hatte (⭐). v496 PO: „Die Rolle Anstoß können wir rausnehmen." Es blieb der Kapitän; die
   Anstoß-Rolle war eine zweite Auswahl mit denselben Namen und derselben Sternliste, und wer
   anstößt, entscheidet sich am Feld ohnehin in zehn Sekunden. Alte match_actions-Zeilen mit
   aktion="anstoss" bleiben unangetastet liegen – sie stören nichts und niemand liest sie mehr. */
/* v502: In der Kachel wird der Kapitän nur noch ANGEZEIGT – gewählt wird oben in der Team-Karte
   unter „Teams festlegen" (kapitaenWahlHtml). Vorher stand hier die Auswahl, und der Kader-Block
   daneben war ein zweiter Editor für dieselbe Einteilung (PO: „überflüssig"). */
async function rollenPanelRender(){
  const box=document.getElementById("rollen-panel"); if(!box)return;
  const t=(typeof spieltagTeam!=="undefined")?spieltagTeam:1;
  const squad=(typeof nominierteSpieler==="function")?nominierteSpieler():[];
  if(!squad.length){
    box.innerHTML=`<div style="font-size:var(--s-klein);color:var(--text3)">Noch niemand in diesem Team – erst oben unter „Teams festlegen“ einteilen.</div>`;
    return;
  }
  box.innerHTML=kapitaenRow()+`<button class="btn btn-sm" onclick="kapitaenZurWahl(${t})" style="min-height:44px"><i class="ti ti-list-check"></i>${KAP_HEUTE[t]?"Kapitän ändern":"Kapitän wählen"} – unter „Teams festlegen“</button>`;
}
function kapitaenZurWahl(t){
  const vor=document.getElementById("mt-phase-vor"); if(vor)vor.open=true;
  const karte=document.querySelector(`.team-karte[data-team="${t}"]`)||vor;
  if(karte)karte.scrollIntoView({behavior:"smooth",block:"start"});
  const sel=karte&&karte.querySelector("select[aria-label^='Kapitän']"); if(sel)setTimeout(()=>sel.focus(),350);
}
async function kapitaenSet(name,t){
  if(!name)return;
  t=t||((typeof spieltagTeam!=="undefined")?spieltagTeam:1);
  const datum=_kapKey(t);
  // genau ein Kapitän je Team und Spieltag: alten Eintrag dieses Schlüssels entfernen
  try{ await fetch(`${SB_URL}/rest/v1/match_actions?datum=eq.${encodeURIComponent(datum)}&aktion=eq.kapitaen`,{method:"DELETE",headers:sbAuthHeaders()}); }catch(e){}
  /* v702: Der Zähler kennt nur vergangene Spieltage – eine Wahl ändert ihn nicht. */
  KAP_HEUTE[t]=name; delete KAP_VERWORFEN[t];
  if(t===((typeof spieltagTeam!=="undefined")?spieltagTeam:1))matchKapitaen=name;
  try{navigator.vibrate&&navigator.vibrate(30);}catch(e){}
  terminIdForDatum(datum).then(tid=>sbQueuedPost("match_actions",{datum,spieler:name,aktion:"kapitaen",termin_id:tid}));
  if(matchKapitaen===name&&typeof tickerPush==="function")tickerPush(name,"kapitaen");   // Highlight für die Eltern (läuft nur bei offenem Ticker)
  toast(`©️ ${name} ist heute Kapitän von Adler ${t}`);
  if(typeof teamsRender==="function")teamsRender();   // die Auswahl in der Team-Karte
  rollenPanelRender();                                 // und die Anzeige in der Kachel
}
/* Kapitäns-Zeile: nur ANZEIGE (PO v396: „es gibt die Auswahl für Kapitän auch 2 x" – zwei
   Auswahlfelder für dieselbe Entscheidung waren eine Falle). Seit v502 wohnt die Wahl in der
   Team-Karte unter „Teams festlegen"; hier steht, wer es geworden ist. */
function kapitaenRow(){
  const t=(typeof spieltagTeam!=="undefined")?spieltagTeam:1;
  const kap=(typeof KAP_HEUTE!=="undefined"&&KAP_HEUTE[t])||matchKapitaen;
  if(kap){
    const n=(KAP_COUNT[kap]||0)+1;   // v702: das wievielte Mal – dieser Spieltag mitgerechnet
    return `<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:var(--r);font-size:var(--s-text);color:#3730a3;margin-bottom:10px">
      ©️ <strong>Kapitän: ${esc(kap)}</strong><span style="font-size:var(--s-klein);color:#6366f1">${n}. Mal</span></div>`;
  }
  return `<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:#f5f3ff;border:1px dashed #c7d2fe;border-radius:var(--r);font-size:var(--s-text);color:#4338ca;margin-bottom:10px">
    ©️ <span>Noch kein Kapitän – oben unter „Teams festlegen“ in der Team-Karte wählen.</span></div>`;
}
/* Die Nominierung gehoert seit v393 dem SPIELTAG, nicht dem einzelnen Team: „wer ist heute
   ueberhaupt dabei". Sie liegt unter „<datum>__nom" – dieselbe Tabelle, dieselben Rechte,
   nur ein weiterer Schluessel neben „__teams" und den Team-Zeilen.
   Die Aufteilung auf die Teams steckt in TEAMS (md-teams.js); die Team-Zeilen schreibt
   weiterhin teamsAnwenden(), weil Eltern-Ansicht und Liveticker sie lesen. */
function nomKey(){ return spieltagRawDate()+"__nom"; }
async function nomLoad(){
  const tag=spieltagRawDate();
  nomStatus={}; nomOvr=new Set();
  try{
    // Ein Query fuer alle Zeilen des Tages: die globale und (fuer Altbestand) die Team-Zeilen.
    const r=await fetch(`${SB_URL}/rest/v1/nominierungen?datum=like.${encodeURIComponent(tag)}*&select=datum,data`,{headers:sbAuthHeaders()});
    if(!sbCheck401(r)&&r.ok){
      const rows=await r.json();
      if(typeof teamZeilenMerken==="function")teamZeilenMerken(rows,tag);   // v856: Stand der übernommenen Einteilung
      const global=rows.find(x=>x.datum===nomKey());
      if(global&&global.data){
        const d=kidMapFromIds(global.data); if(Array.isArray(d._ovr))nomOvr=new Set(kidListFromIds(d._ovr)); delete d._ovr; nomStatus=d;
      }else{
        /* Altbestand vor v393: die Nominierung lag je Team. Wer in IRGENDEINEM Team dabei
           war, war an diesem Spieltag dabei – sonst stuende ein alter Spieltag plötzlich leer.
           „dabei" gewinnt deshalb immer gegen ein „nicht" aus einer anderen Team-Zeile. */
        rows.forEach(x=>{
          if(/__teams$/.test(x.datum)||!x.data)return;
          const alt=kidMapFromIds(x.data);
          Object.keys(alt).forEach(name=>{
            if(name==="_ovr")return;
            const st=alt[name];
            if(st==="dabei"||!nomStatus[name])nomStatus[name]=st;
          });
        });
      }
    }
  }catch(e){}
  // HOTFIX 14: strikte Trennung Orga/Match – KEIN pauschales "dabei" mehr. Nur explizit
  // Gesetzte (gespeichert / Eltern-Zusage / Trainer-Override) sind dabei; der Rest bleibt "offen".
  KADER.filter(k=>k.aktiv!==false).forEach(k=>{if(!nomStatus[k.name])nomStatus[k.name]="offen";});
  await nomLoadRsvp();
  await recoveryLoad();   // Return-to-Play: kürzlich krank gemeldete Kinder markieren
  await kapitaenLoad();   // Kapitän dieses Spiels + Fairness-Zählung
  // Eltern-Zusagen automatisch übernehmen – außer wo der Trainer manuell überstimmt hat (nomOvr).
  Object.keys(nomRsvp).forEach(name=>{ if(!nomOvr.has(name)) nomStatus[name]=nomRsvp[name].status==="zugesagt"?"dabei":"nicht"; });
  // C: explizit pausierte Kinder sind raus (außer der Trainer hat manuell überstimmt).
  if(typeof pauseLoad==="function"){ await pauseLoad(); Object.keys(PAUSE_MAP||{}).forEach(name=>{ if(!nomOvr.has(name)) nomStatus[name]="nicht"; }); }
  nomRender();
  await teamsLoad();   // Einteilung gehört zum Datum, nicht zum einzelnen Team
  // Faire Rollen ERST danach: sie fragen über nominierteSpieler() den Kader dieses Teams
  // ab, und den kennt die App erst, wenn teamsLoad die Einteilung geladen hat. Vorher
  // stand hier der ganze Kader in der Auswahl (PO-Meldung v396).
  nomApplyToTools();
  if(typeof botschaftRender==="function")botschaftRender();   // v803: Karte „Nachricht an die Kinder“ (Welle 2, geprüft)
  if(document.getElementById("action-panel"))atInit(); // Aktionen fürs neue Datum laden
}
function nomSet(name,status){
  nomStatus[name]=status;nomOvr.add(name);
  if(typeof TEAMS==="object"&&TEAMS){
    // Wer nicht mehr dabei ist, steht in keinem Team – sonst bliebe er in der Kachel stehen.
    if(status!=="dabei")delete TEAMS[name];
    // … und wer zusagt, kommt direkt in ein Team, statt als „pausiert" dazustehen.
    else if(typeof teamPlatzEinsortieren==="function")teamPlatzEinsortieren(name);
  }
  if(typeof teamsSpeichern==="function")teamsSpeichern();
  nomRender();
  if(typeof teamsRender==="function")teamsRender();
  if(typeof spieltagTeamKartenRender==="function")spieltagTeamKartenRender();
  nomApplyToTools();nomSave();
}
/* v801 · „automatische Zusagen“ (Charles 07.11., nach „9 dabei – es haben 12 zugesagt“): Auf der Spieltag-Seite folgt die
   Einteilung den Eltern schon beim Öffnen (nomLoad). Gespeichert wurde das aber nur, wenn ein Trainer die Seite öffnete – bis
   dahin zählte die Startseite die alte Einteilung. Jetzt gleicht die Startseite beim Laden die gespeicherte Einteilung der
   kommenden Spiele und Turniere (14 Tage) selbst mit den Rückmeldungen ab, nach genau den Regeln von nomLoad:
   · Zusage → „dabei“, Absage oder krank → „nicht“, keine Rückmeldung → unverändert
   · was ein Trainer von Hand gesetzt hat (_ovr) bleibt, pausierte Kinder bleiben draußen
   · gibt es noch keine gespeicherte Einteilung, passiert nichts (dann zählt die Startseite die Zusagen)
   · die Aufteilung auf Teams macht weiterhin die Spieltag-Seite beim Öffnen (teamsNachziehen). */
let _nomAutoAt=0;
async function nomAutoAbgleich(termine){
  if(typeof sbToken==="function"&&!sbToken())return 0;
  if(Date.now()-_nomAutoAt<60000)return 0;
  _nomAutoAt=Date.now();
  const spiele=(termine||[]).filter(t=>t&&(t.typ==="spiel"||t.typ==="turnier")&&t.id&&/^\d{4}-\d{2}-\d{2}$/.test(String(t.datum||"")));
  if(!spiele.length)return 0;
  const hole=async url=>{ try{const r=await fetch(`${SB_URL}/rest/v1/${url}`,{headers:sbAuthHeaders()}); return r.ok?((await r.json())||[]):null;}catch(e){return null;} };
  const ids=spiele.map(t=>t.id).join(","), tage=spiele.map(t=>encodeURIComponent(t.datum+"__nom")).join(",");
  const [rm,noms]=await Promise.all([ hole(`rueckmeldungen?select=termin_id,spieler_id,status&termin_id=in.(${ids})`), hole(`nominierungen?select=datum,data&datum=in.(${tage})`) ]);
  if(!rm||!noms||!noms.length)return 0;
  const pause=(typeof pauseLoad==="function")?await pauseLoad():{};
  let geaendert=0;
  for(const t of spiele){
    const zeile=noms.find(n=>n.datum===t.datum+"__nom"); if(!zeile||!zeile.data||typeof zeile.data!=="object")continue;
    const d=kidMapFromIds(zeile.data);
    const ovr=new Set(Array.isArray(d._ovr)?kidListFromIds(d._ovr):[]); delete d._ovr;
    let neu=0;
    rm.filter(x=>x.termin_id===t.id).forEach(x=>{
      const k=KADER.find(kk=>kk.aktiv!==false&&(kk._id===x.spieler_id||kk.id===x.spieler_id)); if(!k||ovr.has(k.name))return;
      let soll=(pause&&pause[k.name])?"nicht":(x.status==="zugesagt"?"dabei":(x.status==="abgesagt"||x.status==="krank")?"nicht":null);
      /* v1007: Bei einem Turnier mit festgelegten Wechslern ist der Kader begrenzt – eine Zusage macht nicht von selbst „dabei“,
         das entscheidet die Turnier-Einteilung. Absagen werden weiter übernommen. */
      if(soll==="dabei"&&t.typ==="turnier"&&t.wechsler!=null&&!/festival/i.test(String(t.titel||"")))soll=null;
      if(soll&&d[k.name]!==soll){ d[k.name]=soll; neu++; }
    });
    if(!neu)continue;
    try{
      const r=await fetch(`${SB_URL}/rest/v1/nominierungen?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'resolution=merge-duplicates'},
        body:JSON.stringify({datum:t.datum+"__nom",data:kidMapToIds({...d,_ovr:kidListToIds([...ovr])})})});
      if(r.ok){ geaendert+=neu; zeile.data=kidMapToIds({...d,_ovr:kidListToIds([...ovr])}); }
    }catch(e){}
  }
  return geaendert;
}
async function nomSave(){
  if(!document.getElementById("spieltag-date")?.value)return;
  try{await fetch(`${SB_URL}/rest/v1/nominierungen?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({datum:nomKey(),data:kidMapToIds({...nomStatus,_ovr:kidListToIds([...nomOvr])})})});}catch(e){}
  // Eltern-Ansicht und Ticker lesen die Team-Zeilen – die müssen mitziehen.
  if(typeof teamsSyncBald==="function")teamsSyncBald();
}
/* Wer spielt im GERADE gewaehlten Team? Bis v392 war das die Nominierung selbst, denn die
   lag je Team vor. Seit v393 ist die Nominierung global und die Aufteilung steckt in TEAMS.
   Solange nichts verteilt ist, gilt die ganze Nominierung – so bleibt der Ein-Team-Fall
   unveraendert. Alles, was einen Kader braucht (Rotation, Aufstellung, Blitz-Rating,
   Spielbericht, Aktions-Tracker), haengt an dieser einen Funktion. */
/* v733 (Befund 03.10.): Im Spieltag standen Aktionen für ein Kind, das als verletzt gemeldet war – Probe-
   Einträge von einer Woche vorher. Aktionen von Kindern, die ausdrücklich „nicht“ oder „verletzt“ gemeldet
   sind, zählen nicht mit (Live-Zähler, Spielbericht); wer gar nicht nominiert ist, bleibt unberührt. */
function nomNichtDabei(name){ const s=(typeof nomStatus==="object"&&nomStatus)?nomStatus[name]:null; return !!s&&s!=="dabei"; }
function nominierteSpieler(){
  const dabei=KADER.filter(k=>k.aktiv!==false).map(k=>k.name).filter(n=>nomStatus[n]==="dabei");
  if(typeof TEAMS!=="object"||!TEAMS||!Object.keys(TEAMS).length)return dabei;
  const t=(typeof spieltagTeam!=="undefined")?spieltagTeam:1;
  return dabei.filter(n=>TEAMS[n]===t);
}
/* Nur noch der KOPF der Nominierung: Stand der Eltern-Rückmeldungen und der Knopf, der
   eigene Änderungen verwirft. Die Kinderzeilen selbst leben seit v393 in teamsRender() –
   dort stehen Anwesenheit und Team-Zuordnung in EINER Zeile beieinander.
   Vorher waren es zwei 16-Zeilen-Listen direkt untereinander: oben „dabei/nicht/verletzt",
   unten dieselben Kinder noch einmal mit den Team-Knöpfen. */
function nomRender(){
  const box=document.getElementById("nom-panel");
  if(!box)return;
  /* v564: Jeder Tipp auf „Dabei" zeichnet die Liste neu – und beim Neuzeichnen entschied
     bisher allein `dabeiAlle`, ob der Block offen ist. Sobald also das ERSTE Kind gesetzt
     war, klappte die Liste unter der Hand zu, und man musste sie für jedes weitere Kind
     neu aufziehen. Das Zuklappen ist als ERSTER Eindruck gedacht, nicht als Antwort auf
     einen Tipp: Steht der Block schon auf der Seite, behält er, was der Trainer zuletzt
     wollte. */
  const warOffen=document.getElementById("nom-dabei")?.open;
  const hasRsvp=Object.keys(nomRsvp).length>0;
  const aktiv=KADER.filter(k=>k.aktiv!==false);
  const dabeiAlle=aktiv.filter(k=>nomStatus[k.name]==="dabei").length;
  const offenAlle=aktiv.filter(k=>nomStatus[k.name]==="offen"||nomStatus[k.name]==null).length;
  const c={zugesagt:0,abgesagt:0,krank:0};
  Object.values(nomRsvp).forEach(x=>{if(c[x.status]!=null)c[x.status]++;});
  /* v481: die Kinderliste liegt in einem zugeklappten Block, sobald jemand dabei ist –
     die Teams darunter sind der Arbeitsplatz. Hier nur noch Dabei/Nicht/Verletzt; das Team
     wechselt man in der Team-Karte per Chip. */
  const stCfg={dabei:{lbl:"Dabei",col:"#15803d"},nicht:{lbl:"Nicht",col:"#475569"},verletzt:{lbl:"Verletzt",col:"#b91c1c"}};   // v708: weiße Schrift – im Dunkelmodus hellten die Variablen auf (1,7:1)
  const rvEmo={zugesagt:"✅",abgesagt:"❌",krank:"🤒"};
  const q=n=>(typeof teamQuoteText==="function"&&typeof teamEinsatzText==="function")?`${teamQuoteText(n)} · ${teamEinsatzText(n)}`:"";
  const zeile=n=>{
    const st=nomStatus[n]||"offen";
    const rv=nomRsvp[n]||null;
    const badge=rv?`<span title="Eltern-Rückmeldung: ${esc(rv.status)}${rv.kommentar?" – "+esc(rv.kommentar):""}" style="width:16px;text-align:center;font-size:var(--s-text)">${rvEmo[rv.status]||""}</span>`:`<span style="width:16px;text-align:center;font-size:var(--s-text);color:var(--text3)" title="noch keine Eltern-Antwort">?</span>`;
    const pause=(typeof istPaused==="function"&&istPaused(n))?` <span title="Pausiert – zählt nicht mit" style="font-size:var(--s-klein);font-weight:700;color:var(--amber)">⏸ bis ${pauseBisLabel(n)}</span>`:"";
    const k=getKader(n);
    return `<div style="padding:6px 0;border-top:var(--border)">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">${badge}
        <span style="flex:1;min-width:0;font-size:var(--s-text);font-weight:600">${k&&k.nr?k.nr+" ":""}${esc(n)}${(typeof istTorwart==="function"&&istTorwart(n))?" 🥅":""}${pause}</span>
        <span style="font-size:var(--s-klein);color:var(--text2)">${q(n)}</span></div>
      <div style="display:flex;gap:5px">${["dabei","nicht","verletzt"].map(s=>`<button onclick="nomSet('${jsq(n)}','${s}')" aria-pressed="${st===s?"true":"false"}"
        style="flex:1;min-height:44px;border:1px solid var(--rand-bedien);border-radius:var(--r);cursor:pointer;font-family:inherit;font-size:var(--s-klein);font-weight:${st===s?"700":"500"};background:${st===s?stCfg[s].col:"var(--surface)"};color:${st===s?"#fff":"var(--text)"}">${stCfg[s].lbl}</button>`).join("")}</div>
    </div>`;
  };
  /* v702 PO: „Bei ‚Vor dem Spiel‘ steht direkt eine lange Liste mit allen Spielern … hier wäre bei
     Bedarf notwendig, händisch als Trainer etwas zu ändern bzw. kurz zu sehen, bei wem die
     Rückmeldung fehlt.“ Schritt 1 zeigt deshalb zuerst, wer noch nicht geantwortet hat – mit
     „Offene erinnern“ (Push nur an diese Familien) –, darunter die Liste in der Reihenfolge:
     ohne Rückmeldung, zugesagt, abgesagt/krank. Die Liste steht offen: sie IST dieser Schritt. */
  const ohneAntwort=aktiv.filter(k=>!nomRsvp[k.name]).map(k=>k.name);
  const rang=n=>!nomRsvp[n]?0:nomRsvp[n].status==="zugesagt"?1:2;
  const sortiert=aktiv.map(k=>k.name).sort((a,b)=>rang(a)-rang(b));
  const offenBlock=ohneAntwort.length?`<div id="nom-ohne-antwort" style="background:var(--surface2);border-radius:12px;padding:10px 12px;margin-bottom:10px">
      <div style="font-size:var(--s-text);font-weight:800">❓ Noch keine Antwort der Eltern · ${ohneAntwort.length}</div>
      <div style="font-size:var(--s-text);color:var(--text2);margin:4px 0 8px;line-height:1.5">${ohneAntwort.map(n=>esc(n)).join(", ")}</div>
      ${NOM_TERMIN_ID?`<button type="button" class="btn btn-p" id="nom-erinnern" onclick="if(typeof rsvpOffeneErinnern==='function')rsvpOffeneErinnern(${Number(NOM_TERMIN_ID)},this)" style="width:100%;min-height:48px;justify-content:center"><i class="ti ti-bell"></i>Offene per Push erinnern</button>`:""}
    </div>`:(hasRsvp?`<div style="font-size:var(--s-text);color:var(--green);font-weight:700;margin-bottom:8px">Alle Eltern haben geantwortet ✓</div>`:"");
  box.innerHTML=`<div style="font-size:var(--s-text);margin-bottom:8px;line-height:1.5">Eltern: ✅ <b>${c.zugesagt}</b> zugesagt · ❌ ${c.abgesagt} · 🤒 ${c.krank} · ❓ ${ohneAntwort.length} offen<br>Am Spieltag dabei: <b>${dabeiAlle} von ${aktiv.length}</b></div>
  ${offenBlock}
  <details id="nom-dabei" class="tp-tipp"${(warOffen===undefined?true:warOffen)?" open":""}>
    <summary>👥 Wer ist dabei? <b>${dabeiAlle} von ${aktiv.length}</b> · jedes Kind ändern${offenAlle?` <span style="font-weight:400;color:var(--text2)">· ${offenAlle} noch nicht gesetzt</span>`:""}</summary>
    <div>
      <div id="nom-quelle" style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px;line-height:1.4">📣 Vorbelegt aus den Eltern-Rückmeldungen (zugesagt = Dabei, abgesagt = Nicht, ohne Rückmeldung = offen). Ein Tipp überstimmt die Eltern. <b>Dabei</b> ist die Anwesenheit dieses Spieltags und zählt für die Spiele-Quote.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
        ${offenAlle?`<button class="btn btn-sm" id="nom-offene-dabei" onclick="nomOffeneDabei()"><i class="ti ti-users-plus"></i>${offenAlle} Offene auf „Dabei“ setzen</button>`:""}
        ${hasRsvp?`<button class="btn btn-sm" onclick="nomApplyRsvp()" title="Setzt die Einteilung auf den Stand der Eltern-Rückmeldungen zurück">Eltern-Stand wieder übernehmen</button>`:""}
      </div>
      ${sortiert.map(zeile).join("")}
    </div>
  </details>
  <button type="button" class="btn" onclick="spieltagPhaseZeigen('vor')" style="width:100%;min-height:48px;margin-top:10px;justify-content:center">Weiter: Teams und Kapitäne →</button>`;
}
/* v477: Wer ohne Eltern-Antwort am Platz steht, ist dabei – ein Tipp fuer alle Offenen. */
function nomOffeneDabei(){
  const offen=KADER.filter(k=>k.aktiv!==false&&(nomStatus[k.name]==="offen"||nomStatus[k.name]==null)).map(k=>k.name);
  if(!offen.length){toast("Niemand mehr offen");return;}
  offen.forEach(n=>{ nomStatus[n]="dabei"; nomOvr.add(n); if(typeof teamPlatzEinsortieren==="function")teamPlatzEinsortieren(n); });
  if(typeof teamsSpeichern==="function")teamsSpeichern();
  nomRender();
  if(typeof teamsRender==="function")teamsRender();
  if(typeof spieltagTeamKartenRender==="function")spieltagTeamKartenRender();
  nomApplyToTools();nomSave();
  toast(`${offen.length} Kinder auf „Dabei“ gesetzt`);
}

/* v564: Die Kachel „Anwesenheit" auf der Spieltag-Seite führte zur Anwesenheit des
   TRAININGS. Das war kein Versehen der Kachel, sondern ihr Ziel: dort stehen seit v477
   bewusst nur Trainingstermine („ein Ort je Termintyp"). Die Anwesenheit des Spieltags ist
   die Nominierung — „Dabei" IST die Anwesenheit dieses Spieltags und zählt für die
   Spiele-Quote. Sie liegt im Match unter „Teams festlegen" und klappt zu, sobald jemand
   dabei ist; von einer Kachel aus war sie so nicht zu finden. Dieser Weg geht hin, klappt
   beides auf und stellt die Liste vor Augen.

   Gewartet wird auf die Liste, statt einen festen Zeitwert zu raten: `go` rendert die
   Seite erst, und ein zu kurzer Timeout hätte je nach Gerät mal geklappt und mal nicht. */
function spieltagAnwesenheitOpen(){
  /* v702: „Wer kommt?“ ist ein eigener Schritt. */
  if(typeof spieltagZuTermin==="function"){ spieltagZuTermin(null,"wer"); return; }
  if(typeof go==="function")go("spieltag");
  let versuche=0;
  (function warten(){
    const vor=document.getElementById("mt-phase-vor");
    const liste=document.getElementById("nom-dabei");
    if(vor)vor.open=true;
    if(liste){
      liste.open=true;
      liste.scrollIntoView({behavior:"smooth",block:"start"});
      return;
    }
    if(++versuche<40)setTimeout(warten,50);
    else if(vor)vor.scrollIntoView({behavior:"smooth",block:"start"});
  })();
}

/* ═══ v702 · Termin-Karte oben auf dem Spieltag ═══════════════════════════════════
   PO: „bei einem Auswärtsspiel kann es vorkommen, dass wir eine URL bekommen mit dem Spielplan
   oder ein PDF … beim Klick brauch ich eigentlich nur eine Möglichkeit, die URL einzugeben und
   oder das PDF reinzuladen.“ Link und Datei hingen bisher im Turnier-Modus (termine.turnierplan_url
   bzw. turnierplan_datei, Bucket termin_media) – dieselben Felder, jetzt ohne Umweg. Eltern sehen
   beides wie bisher auf ihrer Termin-Seite. */
function spieltagTerminAktuell(){
  const d=document.getElementById("spieltag-date")?.value||"";
  return (typeof _spieltagTermin!=="undefined"&&_spieltagTermin[d])||null;
}
function spieltagKopfRender(){
  const box=document.getElementById("spieltag-kopf"); if(!box)return;
  const t=spieltagTerminAktuell();
  if(!t){ box.innerHTML=""; return; }
  const heim=t.heim===true;
  const zeit=t.uhrzeit?String(t.uhrzeit).slice(0,5)+" Uhr":"";
  const treff=t.treffzeit?String(t.treffzeit).slice(0,5):"";
  const ort=t.ort||(heim&&typeof VEREIN_ADRESSE!=="undefined"?VEREIN_ADRESSE:"");
  const hatPlan=!!(t.turnierplan_url||t.turnierplan_datei);
  const knopf=(html,cls)=>`<button type="button" class="btn${cls?" "+cls:""}" style="min-height:48px;justify-content:center" ${html}</button>`;
  const knoepfe=[];
  if(heim) knoepfe.push(knopf(`onclick="spieltagHeimPlanen('${esc(t.datum)}')"><i class="ti ti-layout-grid"></i>${t.typ==="spiel"?"Heimspiel planen":"Festival planen"}`,"btn-p"));
  else knoepfe.push(knopf(`id="st-plan-knopf" onclick="spieltagPlanOpen()"><i class="ti ti-file-text"></i>${hatPlan?"Spielplan":"Spielplan hinzufügen"}`));
  if(ort&&!heim&&typeof mapsUrl==="function")knoepfe.push(`<a class="btn" href="${esc(mapsUrl(ort))}" target="_blank" rel="noopener noreferrer" style="min-height:48px;justify-content:center;text-decoration:none"><i class="ti ti-navigation"></i>Route</a>`);
  if(typeof tmDetailOpen==="function")knoepfe.push(knopf(`onclick="tmDetailOpen(${Number(t.id)},'orga')"><i class="ti ti-info-circle"></i>Termin`));
  box.innerHTML=`<div id="st-kopf" style="margin-top:4px">
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:var(--s-text);color:var(--text2);line-height:1.5">
      <span style="font-weight:800;color:var(--text)">${heim?"🏠 Heim":"🚌 Auswärts"}</span>
      ${treff?`<span>· Treff ${esc(treff)}</span>`:""}${zeit?`<span>· Beginn ${esc(zeit)}</span>`:""}${t.ort?`<span>· ${esc(t.ort)}</span>`:""}
      ${!heim&&hatPlan?`<span style="color:var(--green);font-weight:700">· Spielplan da ✓</span>`:""}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:8px">${knoepfe.join("")}</div>
  </div>`;
}
/* Spielplan eines Auswärtsspiels: Link eintragen und/oder PDF bzw. Foto hochladen – ein Fenster. */
function spieltagPlanOpen(){
  const t=spieltagTerminAktuell(); if(!t){ toast("Kein Spieltag gewählt","err"); return; }
  document.getElementById("st-plan-modal")?.remove();
  const ov=document.createElement("div");
  ov.id="st-plan-modal"; ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-label","Spielplan");
  ov.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10060;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  ov.onclick=e=>{ if(e.target===ov) ov.remove(); };
  const fld="width:100%;box-sizing:border-box;min-height:48px;padding:10px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)";
  ov.innerHTML=`<div style="background:var(--surface);color:var(--text);max-width:440px;width:100%;margin:auto;border-radius:16px;padding:16px">
    ${typeof mdlHead==="function"?mdlHead("st-plan-modal","📄","Spielplan",esc(t.titel||t.gegner||"Spieltag"),"var(--fam-spieltag)"):""}
    <label style="display:block;font-size:var(--s-text);font-weight:700;margin-top:6px">Link vom Gastgeber
      <input id="st-plan-url" type="url" inputmode="url" value="${esc(t.turnierplan_url||"")}" placeholder="https://…" style="${fld};margin-top:4px"></label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
      <button type="button" class="btn btn-p" onclick="spieltagPlanUrlSpeichern(this)" style="min-height:48px;justify-content:center">Link speichern</button>
      ${t.turnierplan_url?`<a class="btn" href="${esc(t.turnierplan_url)}" target="_blank" rel="noopener noreferrer" style="min-height:48px;justify-content:center;text-decoration:none"><i class="ti ti-external-link"></i>Öffnen</a>`:""}
    </div>
    <label style="display:block;font-size:var(--s-text);font-weight:700;margin-top:14px">PDF oder Foto vom Aushang
      <input id="st-plan-datei" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" style="display:block;margin-top:6px;min-height:44px;font-size:var(--s-text)"></label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
      <button type="button" class="btn btn-p" onclick="spieltagPlanDateiHochladen(this)" style="min-height:48px;justify-content:center"><i class="ti ti-upload"></i>Hochladen</button>
      ${t.turnierplan_datei?`<button type="button" class="btn" onclick="spieltagPlanDateiOeffnen()" style="min-height:48px;justify-content:center"><i class="ti ti-file-text"></i>Ansehen</button>`:""}
    </div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:10px;line-height:1.45">Die Eltern sehen Link und Datei auf ihrer Termin-Seite.</div>
    <button type="button" class="btn" onclick="document.getElementById('st-plan-modal').remove()" style="width:100%;min-height:48px;margin-top:12px;justify-content:center">Schließen</button>
  </div>`;
  document.body.appendChild(ov);
}
async function spieltagPlanUrlSpeichern(btn){
  const t=spieltagTerminAktuell(); if(!t)return;
  const url=(document.getElementById("st-plan-url")?.value||"").trim();
  if(url&&!/^https?:\/\/\S+$/i.test(url)){ toast("Bitte einen Link mit https:// eintragen","err"); return; }
  if(btn)btn.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${Number(t.id)}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({turnierplan_url:url||null})});
    if(sbCheck401(r))return;
    if(!r.ok){ toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err"); return; }
    t.turnierplan_url=url||null;
    toast(url?"Link gespeichert ✓":"Link entfernt");
    spieltagKopfRender(); spieltagPlanOpen();
  }catch(e){ toast("Netzwerkfehler","err"); }
  finally{ if(btn)btn.disabled=false; }
}
async function spieltagPlanDateiHochladen(btn){
  const t=spieltagTerminAktuell(); if(!t)return;
  const input=document.getElementById("st-plan-datei");
  const file=input&&input.files&&input.files[0];
  if(!file){ toast("Bitte erst eine Datei wählen","err"); return; }
  if(file.size>5*1024*1024){ toast("Datei zu groß (höchstens 5 MB)","err"); return; }
  const istPdf=/pdf$/i.test(file.type)||/\.pdf$/i.test(file.name);
  if(btn)btn.disabled=true;
  try{
    const koerper=istPdf?file:(typeof fotoVerkleinern==="function"?await fotoVerkleinern(file,1600):file);
    const pfad=`plan/${Number(t.id)}-${Date.now()}.${istPdf?"pdf":"jpg"}`;
    const up=await fetch(`${SB_URL}/storage/v1/object/termin_media/${pfad}`,{method:"POST",headers:{'Authorization':'Bearer '+sbToken(),'Content-Type':istPdf?"application/pdf":"image/jpeg"},body:koerper});
    if(!up.ok){ toast("Hochladen fehlgeschlagen","err"); return; }
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${Number(t.id)}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({turnierplan_datei:pfad})});
    if(sbCheck401(r))return;
    if(!r.ok){ toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err"); return; }
    t.turnierplan_datei=pfad;
    toast("Spielplan hochgeladen ✓");
    spieltagKopfRender(); spieltagPlanOpen();
  }catch(e){ toast("Datei konnte nicht verarbeitet werden","err"); }
  finally{ if(btn)btn.disabled=false; }
}
async function spieltagPlanDateiOeffnen(){
  const t=spieltagTerminAktuell(); if(!t||!t.turnierplan_datei)return;
  try{
    const r=await fetch(`${SB_URL}/storage/v1/object/authenticated/termin_media/${t.turnierplan_datei}`,{headers:{'Authorization':'Bearer '+sbToken()}});
    if(!r.ok){ toast("Datei nicht gefunden","err"); return; }
    window.open(URL.createObjectURL(await r.blob()),"_blank","noopener");
  }catch(e){ toast("Netzwerkfehler","err"); }
}

/* ═══════════════════════════════════
   M1: BLITZTURNIER – schnelles Turnier zum Trainingsabschluss, jetzt mit Zeitbudget-
   Automatik: Budget (15/20/30/40/frei) + 1–4 Felder (FUNiño!) → die Automatik wählt
   Spielzeit (5–10 Min.) und Format. Kürzungsleiter: Spielzeit runter → Felder parallel
   → Finale nur bei Restzeit → 2 Los-Gruppen mit Finale + kleinem Finale → ehrliche
   „braucht X Min. mehr“-Meldung (nie heimlich unter 5 Minuten). Bei mehreren Feldern
   gilt EIN Pfiff für alle (Festival-Praxis). Reines Frontend + localStorage.
═══════════════════════════════════ */
const BLZ_FARBEN=["#1a56db","#dc2626","#059669","#7c3aed","#d97706"];
const BLZ_MIN=5, BLZ_MAX=10, BLZ_W=1; // Spielzeit-Grenzen + Wechselminute zwischen Fenstern
let BLZ=null;
function _blzHeute(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
/* ── Speichern: Gerät UND Server ────────────────────────────────────────────────
   Bisher lag das Turnier nur im localStorage – an kein Datum gebunden, eines auf
   einmal, weg beim Gerätewechsel. Damit war „am Mittwoch für Freitag planen"
   unmöglich. Jetzt hängt es am TERMINDATUM und liegt zusätzlich in der Datenbank.

   Das Datum wird beim Anlegen festgeschrieben (BLZ.datum) und beim Speichern NICHT
   neu aus #tp-date gelesen: sonst wanderte ein offenes Turnier in einen anderen
   Termin, sobald jemand die Terminauswahl umstellt. */
function _blzBindeDatum(){
  const sel=document.getElementById("tp-date");
  return (sel&&sel.value)||_blzHeute();
}
let _blzDbTimer=null;
function blzSave(){
  try{localStorage.setItem("adler_blitz",JSON.stringify(BLZ));}catch(e){}
  clearTimeout(_blzDbTimer);
  _blzDbTimer=setTimeout(_blzDbSpeichern,1200);   // gebündelt: ein Tipp = ein Schreibvorgang
}
async function _blzDbSpeichern(){
  if(!BLZ||!BLZ.datum)return;
  if(typeof sbToken!=="function"||!sbToken())return;   // ohne Anmeldung bleibt es lokal
  try{
    await fetch(`${SB_URL}/rest/v1/trainingsturnier?on_conflict=datum`,{method:"POST",
      headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates,return=minimal'},
      body:JSON.stringify({datum:BLZ.datum,data:_blzMit(BLZ,kidListToIds),updated_at:new Date().toISOString()})});
  }catch(e){/* lokal ist gespeichert – der Server ist die Kür, nicht die Pflicht */}
}
async function _blzDbLaden(datum){
  if(typeof sbToken!=="function"||!sbToken())return null;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsturnier?datum=eq.${encodeURIComponent(datum)}&select=data`,{headers:sbAuthHeaders()});
    if(typeof sbCheck401==="function"&&sbCheck401(r))return null;
    if(!r.ok)return null;
    const rows=await r.json();
    return (rows[0]&&rows[0].data)?_blzMit(rows[0].data,kidListFromIds):null;
  }catch(e){return null;}
}
/* Teams in der Datenbank nach kader.id, im Speicher nach Name; Trainer-Marken („🧢 …")
   und Eltern-Teams bleiben, wie sie sind. */
function _blzMit(b,f){
  if(!b||!Array.isArray(b.teams))return b;
  return {...b,teams:b.teams.map(t=>({...t,spieler:Array.isArray(t.spieler)?f(t.spieler):t.spieler}))};
}
/* Wurde für DIESEN Termin schon etwas vorbereitet – auf einem anderen Gerät oder vor
   Tagen? Dann nachladen. Nur wenn lokal nichts zu diesem Termin liegt: was der Trainer
   gerade in der Hand hat, wird nie vom Server überschrieben. */
async function _blzVomServer(datum,still){
  const vom=await _blzDbLaden(datum);
  if(!vom||(!still&&!document.getElementById("blitz-modal")))return;
  if(still&&BLZ&&BLZ.datum===datum&&BLZ.phase!=="setup")return;   // v792: ein laufendes Turnier nie überschreiben
  vom.datum=datum;
  BLZ=vom;
  try{localStorage.setItem("adler_blitz",JSON.stringify(BLZ));}catch(e){}
  if(BLZ.phase==="setup")_blzTeamsAufraeumen();
  blzRender();
  if(typeof toast==="function"&&document.getElementById("blitz-modal"))toast("Vorbereitetes Turnier für diesen Termin geladen ✓");
}
function _blzLoad(){
  try{
    // Bewusst KEINE Tages-Grenze mehr: ein vorbereitetes Turnier (z. B. am Vorabend
    // angelegt) wartet, bis es am Platz geöffnet wird. Weg geht es nur über
    // „Turnier beenden“ oder „Neu starten“.
    const s=JSON.parse(localStorage.getItem("adler_blitz")||"null");
    if(s){
      // Migration älterer Stände (vor der Zeitbudget-Automatik)
      if(s.budget==null)s.budget=0;
      if(!s.felder)s.felder=1;
      if(!s.modus)s.modus="rr";
      if(!s.spielmodus)s.spielmodus="kinder";
      if(!s.trainer)s.trainer=[];
      if(!s.spielform)s.spielform="frei";
      if(!s.elternAnzahl)s.elternAnzahl=1;
      if(s.spielmodus!=="duell")s.teams=(s.teams||[]).filter(t=>!t.eltern); // Kinder-Modus nie mit Eltern-Team
      (s.plan||[]).forEach((p,i)=>{if(!p.phase)p.phase="runde";if(p.slot==null)p.slot=i;if(!p.feld)p.feld=1;});
      return s;
    }
  }catch(e){}
  return null;
}
function _blzDatumKurz(d){
  try{ return new Date(d+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}); }
  catch(e){ return d; }
}
/* Spielerpool: die Anwesenheit des GEPLANTEN Trainings (nur wer da ist), sonst alle
   aktiven Kader-Kinder.

   Vorher stand hier _blzHeute(). Ein Blitzturnier wird aber am Vorabend geplant – die
   Anwesenheit steht dann schon fuer den Trainingstag, fuer HEUTE gibt es keine. Der
   Griff ins Leere fiel still auf „ganzer Kader" zurueck und teilte damit auch Kinder
   ein, die fuer den Tag ausdruecklich abgemeldet waren. */
function _blzPoolDatum(){
  const sel=document.getElementById("tp-date");
  return (sel&&sel.value)||_blzHeute();
}
function _blzPool(){
  const aktive=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false).map(k=>k.name);
  try{
    const datum=_blzPoolDatum();
    const day=(typeof AW_DATA!=="undefined"?AW_DATA:{})[datum]||{};
    const da=aktive.filter(n=>day[n]&&day[n].da===true);
    if(da.length>=4)return {namen:da,quelle:"Anwesenheit "+_blzDatumKurz(datum)};
  }catch(e){}
  return {namen:aktive,quelle:"ganzer Kader"};
}
/* Eine gebaute Einteilung bleibt gespeichert – auch ueber Tage. Wird ein Kind danach
   inaktiv gesetzt oder fuer den Tag abgemeldet, stand es trotzdem weiter in seinem Team:
   die Teams wurden beim Oeffnen nie gegen den aktuellen Pool gehalten. Trainer (🧢) und
   von Hand angelegte Teams bleiben unangetastet. */
let _blzEntfernt=[], _blzErgaenzt=[];
function _blzTeamsAufraeumen(){
  _blzEntfernt=[]; _blzErgaenzt=[];
  if(!BLZ||!Array.isArray(BLZ.teams))return;
  const pool=_blzPool();
  const erlaubt=new Set(pool.namen);
  const ziele=BLZ.teams.filter(t=>!t.eltern);
  if(!ziele.length)return;

  // a) Wer nicht (mehr) in den Pool gehoert, fliegt raus
  ziele.forEach(t=>{
    t.spieler=(t.spieler||[]).filter(n=>{
      if(typeof n!=="string"||n.indexOf("🧢 ")===0)return true;   // Trainer bleiben
      if(erlaubt.has(n))return true;
      _blzEntfernt.push(n);
      return false;
    });
  });

  /* b) Und der umgekehrte Fall: wer laut Anwesenheit DA ist, aber in der gespeicherten
        Einteilung fehlt, stuende sonst ohne Team am Platz. Kommt jeweils ins kleinste. */
  const drin=new Set(); ziele.forEach(t=>(t.spieler||[]).forEach(n=>drin.add(n)));
  pool.namen.forEach(n=>{
    if(drin.has(n))return;
    let ziel=ziele[0];
    ziele.forEach(t=>{ if((t.spieler||[]).length<(ziel.spieler||[]).length)ziel=t; });
    ziel.spieler=(ziel.spieler||[]).concat(n);
    _blzErgaenzt.push(n);
  });

  if(_blzEntfernt.length||_blzErgaenzt.length){
    // Die Einteilung deckt sich jetzt mit dem Pool – dann darf die Quelle das auch sagen.
    BLZ.quelle=pool.quelle;
    blzSave();
  }
}
/* Fisher-Yates. Ohne das war „🎲 Neu mischen" wirkungslos: die Verteilung unten ist
   deterministisch, und bei U9 liefert teamStaerke für alle 0 – also war die Reihenfolge
   immer die Kader-Reihenfolge und jede Neuverteilung erzeugte exakt dieselben Teams.
   Der Knopf reagierte, das Ergebnis änderte sich nie. */
function _blzMischen(liste){
  const a=liste.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
// Ausgewogene Auto-Einteilung: stärkstes Kind ins momentan schwächste Team (wie Spieltag-Einteilung)
function _blzAuto(n){
  const pool=_blzPool();
  const st=x=>(typeof teamStaerke==="function")?Math.max(0,teamStaerke(x)):0;
  const teams=[];for(let i=0;i<n;i++)teams.push({name:"Adler "+(i+1),spieler:[],fest:false});
  const summe=new Array(n).fill(0);
  /* Erst mischen, dann nach Stärke sortieren: Array.sort ist stabil, also bleibt die
     Balance erhalten (stärkstes Kind zuerst) und nur GLEICH starke Kinder landen in
     wechselnder Reihenfolge – genau das, was „neu mischen" meint. */
  _blzMischen(pool.namen).sort((a,b)=>st(b)-st(a)).forEach(name=>{
    let ziel=0;for(let t=1;t<n;t++){if(teams[t].spieler.length<teams[ziel].spieler.length||(teams[t].spieler.length===teams[ziel].spieler.length&&summe[t]<summe[ziel]))ziel=t;}
    teams[ziel].spieler.push(name);summe[ziel]+=st(name);
  });
  return {teams,quelle:pool.quelle};
}
/* v792 · Teams aus den Trainingsgruppen (Charles 06.11.: „Teams wenn es passt erstmal aus den Trainingsgruppen
   übernehmen, aber optional änderbar“). Ein Team je Gruppe, mit dem Namen der Gruppe. „Passt“ heißt: zwei bis vier
   Gruppen, und jede hat nach Abgleich mit der Anwesenheit mindestens „min“ Kinder (die Spielform braucht so viele je Team).
   Kinder, die in keiner Gruppe stehen, kommen ins kleinste Team. Sonst null – dann mischt die App wie bisher. */
function _blzGruppenTeams(min){
  try{
    const tg=(typeof tgFor==="function")?tgFor():null;
    const gr=(tg&&Array.isArray(tg.gruppen))?tg.gruppen.filter(g=>g&&Array.isArray(g.kinder)&&g.kinder.length):[];
    if(gr.length<2||gr.length>4)return null;
    const pool=_blzPool(), erlaubt=new Set(pool.namen), gesehen=new Set();
    const teams=gr.map(g=>({name:String(g.name||"Gruppe").split(" + ")[0],spieler:g.kinder.filter(n=>{ if(!erlaubt.has(n)||gesehen.has(n))return false; gesehen.add(n); return true; }),fest:false}));
    pool.namen.filter(n=>!gesehen.has(n)).forEach(n=>{
      const t=teams.reduce((a,b)=>b.spieler.length<a.spieler.length?b:a); t.spieler.push(n);
    });
    if(teams.some(t=>t.spieler.length<Math.max(2,min||3)))return null;
    return {teams,quelle:"Trainingsgruppen"};
  }catch(e){ return null; }
}
/* ── PLATZRECHNER ───────────────────────────────────────────────────────────────
   Wie viele Kinder stehen bei dieser Feld-/Spielform-Kombination GLEICHZEITIG auf
   dem Platz? Die Frage entscheidet vor dem Aufbauen, ob eine Kombination ueberhaupt
   aufgeht – und sie wurde bisher nirgends beantwortet. Beispiel aus der Praxis:
   zwei FUNiño-Felder plus ein 4+1-Feld braucht 6+6+10 = 22 Kinder. Bei 15 im Kader
   geht das nicht, egal wie gut der Spielplan ist.

   Die Mannschaftsgroesse steht schon in BLZ_SPIELFORM (funino:3, f4:5 …) – hier wird
   sie nur zu Ende gerechnet, statt sie im Kopf des Trainers zu lassen. */
function _blzSpielformKurz(label){ return String(label||"").split(" · ")[0]; }
function _blzPlatz(){
  const form=BLZ_SPIELFORM[BLZ.spielform];
  const groesse=(form||[])[1]||0;               // 0 = „frei", keine feste Groesse
  const felder=Math.max(1,BLZ.felder||1);
  const pool=_blzPool();
  const trainerMit=(BLZ.trainer||[]).length;
  const da=pool.namen.length+trainerMit;
  const proFeld=groesse*2;
  const bedarf=proFeld*felder;
  return {groesse,felder,proFeld,bedarf,da,kinder:pool.namen.length,trainerMit,
          quelle:pool.quelle,label:form?form[0]:"",
          passtFelder:proFeld?Math.floor(da/proFeld):0,
          fehlt:Math.max(0,bedarf-da), uebrig:Math.max(0,da-bedarf)};
}
/* „es soll immer gespielt werden mit kurzen Pausen zum Trinken und Platzwechsel."
   Ob das aufgeht, haengt an ZWEI Bedingungen – gemessen, nicht geschaetzt:
     • gerade Teamzahl: bei ungerader hat in JEDER Runde ein Team spielfrei,
       egal wie viele Felder stehen;
     • genug Felder: es laufen hoechstens so viele Spiele wie Felder, also
       braucht es Teams/2 Felder, damit kein Team wartet.
   Ein Kind auf der Bank eines spielenden Teams zaehlt als im Spiel (fliegender
   Wechsel) – daneben steht nur, wessen TEAM pausiert. */
function _blzDurchspielen(){
  if(BLZ.spielmodus==="duell")return null;
  const teams=BLZ.teams.filter(t=>!t.eltern).length;
  if(teams<2)return null;
  const felder=Math.max(1,BLZ.felder||1);
  const noetig=Math.ceil(teams/2);
  const gerade=teams%2===0;
  const v=_blzTeamVorschlag();
  return {teams,felder,noetig,gerade,ok:gerade&&felder>=noetig,
          vTeams:v?v.teams:null,vFelder:v?v.felder:null};
}
function _blzDurchspielHtml(){
  const d=_blzDurchspielen(); if(!d)return "";
  if(d.ok){
    return `<div style="font-size:var(--s-klein);color:var(--text);background:var(--green-bg);border:1px solid var(--green);border-radius:9px;padding:7px 9px;margin-bottom:8px;line-height:1.45">
      ▶️ <b>Alle Teams sind durchgehend im Spiel</b> – kein Team wartet. Zwischen den Runden liegt ${BLZ_W} Min. für Trinken und Platzwechsel.</div>`;
  }
  const grund=!d.gerade
    ? `Bei <b>${d.teams} Teams</b> (ungerade) hat in jeder Runde eines spielfrei – daran ändert auch ein zusätzliches Feld nichts.`
    : `<b>${d.teams} Teams</b> brauchen <b>${d.noetig} Felder</b>, damit alle gleichzeitig spielen – aufgebaut ${d.felder}.`;
  const rat=(d.vTeams&&d.vFelder)
    ? ` Durchgehend spielen alle mit <b>${d.vTeams} Teams auf ${d.vFelder} Feld${d.vFelder===1?"":"ern"}</b>.`:"";
  return `<div style="font-size:var(--s-klein);color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:7px 9px;margin-bottom:8px;line-height:1.45">
    ⏸️ ${grund}${rat}</div>`;
}
function _blzPlatzHtml(){
  const p=_blzPlatz();
  // Pro-Feld-Bedarf aller Spielformen: die Grundlage fuer eine Kombination aus
  // verschiedenen Feldern, die von Hand aufgebaut wird.
  const tabelle=Object.keys(BLZ_SPIELFORM).map(k=>BLZ_SPIELFORM[k]).filter(v=>v[1]>0)
    .map(v=>`${esc(_blzSpielformKurz(v[0]))} <b>${v[1]*2}</b>`).join(" · ");
  /* Die farbigen Kaesten haben einen FEST hellen Grund. var(--text3) waere dort im
     dunklen Modus hell auf hell (2,8:1 – Hausregel verlangt 4,5:1), deshalb je Kasten
     eine feste Fussfarbe; nur der neutrale Kasten folgt dem Thema. */
  const fuss=farbe=>`<div style="font-size:var(--s-klein);color:${farbe};margin-top:5px">Pro Feld: ${tabelle} — zum Kombinieren verschiedener Felder zusammenzählen.</div>`;
  if(!p.groesse){
    return `<div style="font-size:var(--s-klein);color:var(--text2);background:var(--surface2);border:var(--border-s);border-radius:9px;padding:7px 9px;margin-bottom:8px;line-height:1.4">
      📐 Ohne feste Spielform lässt sich der Platzbedarf nicht rechnen.${fuss("var(--text3)")}</div>`;
  }
  const wer=`${p.kinder} Kind${p.kinder===1?"":"er"}`+(p.trainerMit?` + ${p.trainerMit} Trainer`:"");
  const kopf=`${p.felder} Feld${p.felder===1?"":"er"} × ${esc(_blzSpielformKurz(p.label))} = <b>${p.bedarf}</b> gleichzeitig auf dem Platz`;
  if(p.fehlt>0){
    const rat=p.passtFelder>=1
      ? `Es ${p.passtFelder===1?"passt":"passen"} <b>${p.passtFelder} Feld${p.passtFelder===1?"":"er"}</b>.`
      : `Für ein volles Feld fehlen Kinder.`;
    return `<div style="font-size:var(--s-klein);color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:7px 9px;margin-bottom:8px;line-height:1.45">
      📐 ${kopf}.<br>${wer} dabei (${esc(p.quelle)}) → <b>${p.fehlt} zu wenig</b>. ${rat}${fuss("#8a5a17")}</div>`;
  }
  const rest=p.uebrig?`<b>${p.uebrig}</b> wechseln durch`:`alle spielen gleichzeitig`;
  return `<div style="font-size:var(--s-klein);color:var(--text);background:var(--green-bg);border:1px solid var(--green);border-radius:9px;padding:7px 9px;margin-bottom:8px;line-height:1.45">
    📐 ${kopf}.<br>${wer} dabei (${esc(p.quelle)}) → ${rest}.${fuss("var(--text2)")}</div>`;   // v708: Grund folgt jetzt dem Thema
}
/* Struktur-Änderung (Modus, Team-Anzahl) macht einen gebauten Spielplan ungültig.
   Ohne Ergebnisse wird er still verworfen; mit Ergebnissen erst nach Rückfrage.
   v875: async – die Rückfrage ist ein Fenster der App. Jeder Aufrufer wartet mit await auf
   true/false, bevor er etwas ändert (blzAnzahl, blzModus, blzElternAnzahl, blzTeamPlus,
   blzTeamWeg, abschlussGruppen, elternTurnierUebernehmen; über blzAnzahl auch _abschlussAnpassen). */
async function _blzPlanVerwerfen(){
  if(!BLZ.plan||!BLZ.plan.length)return true;
  const hatErg=BLZ.plan.some(p=>p.ta!=null);
  if(hatErg&&!await frageJaNein({emoji:"⚠️",titel:"Spielplan verwerfen?",text:"Es gibt schon Ergebnisse – diese Änderung verwirft Spielplan UND Ergebnisse.",ja:"Verwerfen",ton:"rot"}))return false;
  BLZ.plan=[];
  return true;
}
/* Anwesende Trainer als Mitspieler in die Kinder-Teams verteilen (🧢-Kennung).
   Reihum ins jeweils kleinste Team; per Tipp wie jedes Kind weiter verschiebbar. */
function _blzTrainerVerteilen(){
  const ziele=BLZ.teams.filter(t=>!t.eltern);
  if(!ziele.length)return;
  (BLZ.trainer||[]).forEach(name=>{
    const tag="🧢 "+name;
    if(BLZ.teams.some(t=>t.spieler.indexOf(tag)>=0))return;
    let ziel=ziele[0];
    ziele.forEach(t=>{if(t.spieler.length<ziel.spieler.length)ziel=t;});
    ziel.spieler.push(tag);
  });
}
function blzTrainerToggle(name){
  BLZ.trainer=BLZ.trainer||[];
  const ix=BLZ.trainer.indexOf(name);
  if(ix>=0){
    BLZ.trainer.splice(ix,1);
    const tag="🧢 "+name;
    BLZ.teams.forEach(t=>{t.spieler=t.spieler.filter(s=>s!==tag);});
  }else{
    BLZ.trainer.push(name);
    _blzTrainerVerteilen();
  }
  blzSave();blzRender();
}
/* Duell-Modus: 1–4 Eltern-Teams (abstrakt, ohne Kader) + 1–4 Kinder-Teams; gespielt
   wird IMMER NUR Kinder gegen Eltern – bei gleich vielen Teams laufen die Duelle
   parallel auf mehreren Feldern (13 Kinder + 13 Eltern, FUNiño, 4 Felder!). */
function _blzDuellTeams(nKids){
  const m=Math.min(4,Math.max(1,BLZ.elternAnzahl||1));
  const alteEltern=BLZ.teams.filter(t=>t.eltern);
  const eltern=[];
  for(let i=0;i<m;i++)eltern.push(alteEltern[i]||{name:m>1?"Eltern "+(i+1):"Eltern",spieler:[],fest:false,eltern:true});
  // Standard-Namen an die neue Anzahl anpassen (umbenannte Teams bleiben unangetastet)
  if(m===1&&/^Eltern \d$/.test(eltern[0].name))eltern[0].name="Eltern";
  if(m>1)eltern.forEach((t,i)=>{if(t.name==="Eltern")t.name="Eltern "+(i+1);});
  const a=_blzAuto(nKids);
  BLZ.teams=eltern.concat(a.teams);
  BLZ.quelle=a.quelle;
  _blzTrainerVerteilen();
}
async function blzElternAnzahl(m){if(!await _blzPlanVerwerfen())return;BLZ.elternAnzahl=m;_blzDuellTeams(BLZ.anzahl);blzSave();blzRender();}
const BLZ_SPIELFORM={f2:["2 gegen 2 · ohne Torwart",2],funino:["FUNiño (3 gegen 3)",3],f3:["3+1",4],f4:["4+1",5],f5:["5+1",6],frei:["frei",0]};
function blzSpielform(sf){BLZ.spielform=sf;_blzEingestellt();blzSave();blzRender();}
/* v687: einmal eingestellt → beim nächsten Öffnen zugeklappt; solange das Fenster offen ist,
   bleibt der Bereich offen, in dem gerade getippt wurde. */
let _blzEinstOffen=null;
function _blzEingestellt(){ BLZ.eingestellt=true; if(_blzEinstOffen==null)_blzEinstOffen=true; }
// Team-Größen-Vorschlag aus Kinderzahl + Spielform (13 Kinder, FUNiño → 4 Teams)
function _blzTeamVorschlag(){
  const groesse=(BLZ_SPIELFORM[BLZ.spielform]||[])[1];
  if(!groesse)return null;
  const pool=_blzPool().namen.length;
  if(!pool)return null;
  const max=BLZ.spielmodus==="duell"?4:6; // 2 gegen 2 braucht viele Teams (13 Kinder → 6)
  if(BLZ.spielmodus==="duell")
    return {pool,teams:Math.min(max,Math.max(1,Math.round(pool/groesse)))};
  /* GERADE Teamzahl. Bei ungerader Zahl hat in jeder Runde ein Team spielfrei – der
     PO-Wunsch „es soll immer gespielt werden" ist dann strukturell unmöglich, egal wie
     viele Felder aufgebaut sind. Vorher rundete hier Math.round(15/3) auf 5 Teams und
     schrieb damit ein Dauer-Pausenteam fest.
     Grundlage ist, wie viele Teams der Pool VOLL besetzen kann (abrunden), davon die
     nächstkleinere gerade Zahl; die Restkinder verteilen sich als Auswechsler. */
  const passen=Math.floor(pool/groesse);
  const teams=Math.min(max-(max%2),Math.max(2,passen-(passen%2)));
  return {pool,teams,felder:teams/2};
}
async function blzModus(m){
  if(m===BLZ.spielmodus)return;
  if(!await _blzPlanVerwerfen())return;
  BLZ.spielmodus=m;
  if(m==="duell"){BLZ.anzahl=Math.min(3,Math.max(1,BLZ.anzahl===4?3:BLZ.anzahl));_blzDuellTeams(BLZ.anzahl);}
  else{BLZ.teams=BLZ.teams.filter(t=>!t.eltern);if(BLZ.teams.filter(t=>!t.fest).length<2)await blzAnzahl(Math.max(2,BLZ.anzahl));}
  blzSave();blzRender();
}
// Berger-Rotation: jeder gegen jeden, fair verteilt (niemand spielt zweimal direkt hintereinander)
function _blzRR(n){
  const ids=[...Array(n).keys()];if(n%2)ids.push(-1);
  const runden=ids.length-1,halb=ids.length/2,out=[];
  let arr=ids.slice();
  for(let r=0;r<runden;r++){
    for(let i=0;i<halb;i++){const a=arr[i],b=arr[arr.length-1-i];if(a!==-1&&b!==-1)out.push([a,b]);}
    arr=[arr[0],arr[arr.length-1]].concat(arr.slice(1,arr.length-1));
  }
  return out;
}
/* Echte Spiele in Zeitfenster packen: bis zu <felder> parallel, kein Team doppelt je
   Fenster. Liefert die Anzahl Fenster zurück; Finals bekommen danach eigene Fenster. */
function _blzSlots(matches,felder){
  const queue=matches.slice(); let slot=0;
  while(queue.length&&slot<100){
    const belegt=new Set(); let f=1;
    for(let i=0;i<queue.length&&f<=felder;){
      const m=queue[i];
      if(!belegt.has(String(m.a))&&!belegt.has(String(m.b))){
        m.slot=slot;m.feld=f++;belegt.add(String(m.a));belegt.add(String(m.b));
        queue.splice(i,1);continue;
      }
      i++;
    }
    slot++;
  }
  return matches.length?Math.max(...matches.map(m=>m.slot))+1:0;
}
/* Zeitbudget-Automatik. Liefert {ms,slots,z,modus,dauer,hinweis,rueckrunde}:
   ms = fertige Spielliste (Finals als Platzhalter a/b=null, werden live aufgelöst),
   hinweis = fehlende Minuten, wenn selbst das kürzeste faire Format nicht passt. */
function _blzPlanen(n,budget,felder,spielmodus,elternAnzahl){
  /* Mit weniger als 2 Teams gibt es keine Begegnung. Ohne diesen Riegel rechnete zMax(0)
     durch 0 und die Vorschau meldete grün „à 10 Min. → 0 Spiele" statt zu sagen, was fehlt. */
  if(!(n>=2))return {ms:[],slots:0,z:null,modus:"rr",dauer:0,hinweis:null,fehler:"Mindestens 2 Teams nötig"};
  const dauer=(slots,z)=>slots*z+Math.max(0,slots-1)*BLZ_W;
  const zMax=slots=>Math.floor((budget-(slots-1)*BLZ_W)/slots);
  /* Duell-Modus (Kinder gegen Eltern): Teams 0..m-1 = Eltern-Teams, dahinter die
     Kinder-Teams. Je Durchgang spielt JEDES Kinder-Team genau einmal – gegen ein
     rotierendes Eltern-Team (nie Kind gegen Kind, nie Eltern gegen Eltern). Bei
     gleich vielen Eltern-Teams laufen die Duelle parallel auf den Feldern; die
     Fenster-Packung verhindert, dass ein Eltern-Team doppelt im selben Fenster steht. */
  if(spielmodus==="duell"){
    const m=Math.max(1,elternAnzahl||1);
    const nKids=Math.max(1,n-m);
    const runde=d=>{
      const ms=[];
      for(let r=0;r<d;r++)for(let k=0;k<nKids;k++)ms.push({a:(k+r)%m,b:m+k,phase:"runde",ta:null,tb:null});
      const slots=_blzSlots(ms,felder);
      return {ms,slots};
    };
    if(!budget||budget<=0)return {...runde(2),z:null,modus:"duell",dauer:null,hinweis:null,rueckrunde:false};
    for(let d=3;d>=1;d--){
      const v=runde(d), z=zMax(v.slots);
      if(z>=BLZ_MIN){const z2=Math.min(BLZ_MAX,z);return {...v,z:z2,modus:"duell",dauer:dauer(v.slots,z2),hinweis:null,rueckrunde:false};}
    }
    const v=runde(1), braucht=dauer(v.slots,BLZ_MIN);
    return {...v,z:BLZ_MIN,modus:"duell",dauer:braucht,hinweis:braucht-budget,rueckrunde:false};
  }
  const bau=modus=>{
    let ms=[],finals=[];
    if(modus==="gruppen"){
      const na=Math.ceil(n/2);
      const A=[...Array(na).keys()],B=[...Array(n-na).keys()].map(i=>i+na);
      const ra=_blzRR(A.length).map(([x,y])=>({a:A[x],b:A[y],phase:"gruppeA",ta:null,tb:null}));
      const rb=_blzRR(B.length).map(([x,y])=>({a:B[x],b:B[y],phase:"gruppeB",ta:null,tb:null}));
      const max=Math.max(ra.length,rb.length);
      for(let i=0;i<max;i++){if(ra[i])ms.push(ra[i]);if(rb[i])ms.push(rb[i]);}
      /* PO: „beim Training soll es kein klassisches Finale geben, damit keine Kinder am
         Ende nur zugucken müssen." Vorher standen hier kleines Finale + Finale – bei einem
         Feld zwei Zeitfenster, in denen von 15 Kindern 9 danebenstanden. Jetzt spielen die
         Gruppen ihre Runde zu Ende und hören gemeinsam auf. */
      finals=[];
    }else if(n===2){
      ms=[{a:0,b:1,phase:"runde",ta:null,tb:null},{a:1,b:0,phase:"runde",ta:null,tb:null}];
    }else{
      ms=_blzRR(n).map(([a,b])=>({a,b,phase:"runde",ta:null,tb:null}));
    }
    let slots=_blzSlots(ms,felder);
    finals.forEach(f2=>{f2.slot=slots++;f2.feld=1;});
    return {ms:ms.concat(finals),slots};
  };
  // Ohne Budget (frei): volles Programm, Spielzeit stellt der Trainer selbst
  if(!budget||budget<=0){const v0=bau("rr");return {...v0,z:null,modus:"rr",dauer:null,hinweis:null,rueckrunde:false};}
  /* Stufe 1: volle Runde, Spielzeit 10 → 5. Bleibt Zeit übrig, geht sie in eine
     RÜCKRUNDE statt in ein Finale. Ein Finale beschäftigt zwei Teams; alle anderen
     schauen zu – genau das soll beim Training nicht passieren. Eine Rückrunde
     beschäftigt wieder alle. */
  const v=bau("rr");
  let z=zMax(v.slots);
  if(z>=BLZ_MIN){
    if(n>=3){
      const hin=v.ms.filter(m=>m.phase==="runde");
      const rueck=hin.map(m=>({a:m.b,b:m.a,phase:"runde",ta:null,tb:null}));
      const alle=hin.concat(rueck);
      const slots2=_blzSlots(alle,felder);          // verteilt Fenster und Felder neu
      const z2=zMax(slots2);
      if(z2>=BLZ_MIN){
        const zR=Math.min(BLZ_MAX,z2);
        return {ms:alle,slots:slots2,z:zR,modus:"rr",dauer:dauer(slots2,zR),hinweis:null,rueckrunde:true};
      }
      _blzSlots(v.ms,felder);                        // Fensterzuteilung wiederherstellen
    }
    z=Math.min(BLZ_MAX,z);
    return {...v,z,modus:"rr",dauer:dauer(v.slots,z),hinweis:null,rueckrunde:false};
  }
  // Stufe 2 (ab 4 Teams): 2 Los-Gruppen + kleines Finale + Finale – jedes Team gleich viele Spiele
  if(n>=4){
    const g=bau("gruppen");
    const zg=zMax(g.slots);
    if(zg>=BLZ_MIN){const z2=Math.min(BLZ_MAX,zg);return {...g,z:z2,modus:"gruppen",dauer:dauer(g.slots,z2),hinweis:null,rueckrunde:false};}
    const braucht=dauer(g.slots,BLZ_MIN);
    return {...g,z:BLZ_MIN,modus:"gruppen",dauer:braucht,hinweis:braucht-budget,rueckrunde:false};
  }
  // Stufe 3 (2–3 Teams): ehrlich sagen, was das kürzeste faire Format braucht
  if(n===2){
    const eins={ms:[{a:0,b:1,phase:"runde",ta:null,tb:null,slot:0,feld:1}],slots:1};
    const z1=Math.min(BLZ_MAX,budget);
    if(z1>=BLZ_MIN)return {...eins,z:z1,modus:"rr",dauer:z1,hinweis:null,rueckrunde:false};
    return {...eins,z:BLZ_MIN,modus:"rr",dauer:BLZ_MIN,hinweis:BLZ_MIN-budget,rueckrunde:false};
  }
  const braucht=dauer(v.slots,BLZ_MIN);
  return {...v,z:BLZ_MIN,modus:"rr",dauer:braucht,hinweis:braucht-budget,rueckrunde:false};
}
// Vorschau-Text für das Setup (transparent: Format, Spielzeit, Gesamtdauer, Warnung)
function _blzVorschauHtml(){
  if(!BLZ.budget)return `<div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px">Freies Spiel: Du stellst die Spielzeit selbst ein – ohne Zeitbudget, ohne Automatik.</div>`;
  const p=_blzPlanen(BLZ.teams.length,BLZ.budget,BLZ.felder||1,BLZ.spielmodus,BLZ.teams.filter(t=>t.eltern).length);
  if(p.fehler)return `<div style="background:#fef3c7;color:#92400e;border-radius:10px;padding:10px 12px;font-size:var(--s-text);font-weight:700;margin-bottom:8px">⚠️ ${esc(p.fehler)} – lege noch ein Team an.</div>`;
  const nKids=BLZ.teams.filter(t=>!t.eltern).length;
  const fmt=p.modus==="duell"?`Kinder gegen Eltern – ${Math.round(p.ms.length/Math.max(1,nKids))} Durchgang${p.ms.length/Math.max(1,nKids)>1?"e":""} je Kinder-Team`
    :p.modus==="gruppen"?"2 Los-Gruppen, jede Gruppe für sich":(BLZ.teams.length===2?(p.slots===1?"ein Spiel":"Hin- und Rückspiel"):"jeder gegen jeden"+(p.rueckrunde?" + Rückrunde":""));
  const felderTxt=(BLZ.felder||1)>1?` · ${BLZ.felder} Felder, ein Pfiff für alle`:"";
  // BLZ_W gab es immer, benannt wurde es nie – der Trainer sah nur, dass die Rechnung
  // nicht ganz aufging. Es ist die Trinkpause zwischen den Runden.
  if(p.hinweis>0)return `<div style="font-size:var(--s-text);color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:8px 10px;margin-bottom:8px">⏰ Fair (min. ${BLZ_MIN} Min. je Spiel) braucht das kürzeste Format <b>${p.dauer} Min.</b> – das sind <b>${p.hinweis} Min. mehr</b> als geplant. Budget erhöhen, ein Feld dazu – oder bewusst überziehen und trotzdem starten.</div>`;
  return `<div style="font-size:var(--s-text);color:var(--text);background:var(--green-bg);border:1px solid var(--green);border-radius:10px;padding:8px 10px;margin-bottom:8px">✅ Vorschlag: <b>${fmt}</b> à <b>${p.z} Min.</b> → ${p.ms.length} Spiele, ca. <b>${p.dauer} von ${BLZ.budget} Min.</b>${felderTxt}</div>`;
}
/* v792 · Das Turnier-Objekt (BLZ) für den gewählten Termin bereitstellen – für das Trainingsturnier-Fenster
   UND für den Abschlussspiel-Block im Trainingsplan. „still“: nichts speichern (der Block darf beim bloßen Zeichnen
   keinen Datenbankeintrag anlegen; gespeichert wird erst, wenn jemand dort etwas ändert). Ein noch nicht gespeichertes
   Turnier im Speicher bleibt dabei erhalten, damit das Fenster dieselben Teams zeigt wie der Block. */
function _blzBereit(vorgabeBudget,still){
  const alt=_blzLoad();
  const datum=_blzBindeDatum();
  /* Ein Turnier gehört jetzt zu EINEM Termin. Der lokale Stand zählt deshalb nur,
     wenn er zu diesem Termin gehört – sonst zeigte die App beim Freitagstermin das
     Turnier vom Mittwoch. Ausnahme: ein LAUFENDES Turnier mit Ergebnissen bleibt in
     jedem Fall stehen; mitten im Turnier darf nichts verschwinden. */
  const laeuft=!!(alt&&(alt.plan||[]).some(x=>x.ta!=null));
  const lokalPasst=!!(alt&&(alt.datum===datum||laeuft));
  if(lokalPasst){BLZ=alt;}
  else if(BLZ&&BLZ.datum===datum&&BLZ.phase==="setup"){ if(!still)blzSave(); /* ungespeichert aus dem Abschlussspiel-Block – bleibt, wird jetzt gespeichert */ }
  else{
    // v792: Teams zuerst aus den Trainingsgruppen, wenn die passen; sonst wie bisher gemischt
    const a=_blzGruppenTeams(3)||_blzAuto(2);
    BLZ={datum:_blzBindeDatum(),phase:"setup",spielmodus:"kinder",anzahl:a.teams.length||2,elternAnzahl:1,spielform:"frei",runde:8,budget:20,felder:1,modus:"rr",quelle:a.quelle,teams:a.teams,trainer:[],plan:[]};
    if(!still)blzSave();
  }
  // Aus dem Trainingsplan geöffnet: die Dauer des Abschluss-Slots wird zum Zeitbudget
  if(vorgabeBudget>0&&BLZ.phase==="setup"){BLZ.budget=Math.round(vorgabeBudget);if(!still)blzSave();}
  if(!BLZ.datum)BLZ.datum=_blzBindeDatum();          // Altbestand ohne Termin-Bindung
  if(BLZ.phase==="setup"&&(alt||still))_blzTeamsAufraeumen(); // gespeicherte Teams gegen den heutigen Pool halten
  return {alt,datum,lokalPasst};
}
function blitzOpen(vorgabeBudget){
  const {datum,lokalPasst}=_blzBereit(vorgabeBudget,false);
  document.getElementById("blitz-modal")?.remove();
  _blzEinstOffen=null;
  const m=document.createElement("div");m.id="blitz-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Trainingsturnier");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto;overflow-x:hidden;box-sizing:border-box">
    ${mdlHead("blitz-modal","🏆","Trainingsturnier","Vorab planen und speichern – die Automatik baut den Spielplan","#d97706")}
    <div id="blitz-body" style="max-width:100%;overflow-x:hidden"></div>
  </div>`;
  document.body.appendChild(m);
  blzRender();
  // Nur nachladen, wenn lokal nichts zu diesem Termin lag: was der Trainer gerade in
  // der Hand hat, wird nie vom Server überschrieben.
  if(!lokalPasst)_blzVomServer(datum);
}
/* v792 · Abschlussspiel im Trainingsplan: Spielform (FUNiño oder 4+1) und Teams direkt im Block. Dieselben Daten wie
   das Trainingsturnier (BLZ): was hier eingestellt wird, steht dort, und umgekehrt. Der Platz im Block ist
   <div class="tp-abschluss-teams"> (boot.js); gefüllt wird er hier, weil boot.js zu Welle 1 gehört. */
const ABSCHLUSS_FORMEN=[["funino","FUNiño","3 gegen 3 auf 4 Minitore, ohne Torwart"],["f3","3+1","drei Feldspieler + Torwart – die aktuelle Vorgabe des Verbands"],["f4","4+1","vier Feldspieler + Torwart"]];
/* v810 · Charles 08.11.2026: „Abschlussturnier oder Abschlussspiel. Das sollte auch so in der App unterschieden werden.
   Wenn wir 3 gegen 3 spielen, spielen wir eine Turnierform. Brauchen dazu mindestens 9 Kinder. Bei 4+1 ist es nur ein
   Abschlussspiel, dazu brauchen wir mindestens 10 Kinder. Da wir nur maximal 13 Kinder haben, geht hier kein Turnier.
   Sollten wir weniger als 9 Kinder sein, dann spielen entweder die Trainer mit oder wir machen ein Abschlussspiel.
   Auch 3+1 ist gewünscht … Hier wäre Turnier oder Abschlussspiel möglich.“ (3+1: Turnier ab 12, Spiel ab 8, bestätigt.)
   Gezählt werden die Kinder des Tages plus mitspielende Trainer. Ein Turnier hat so viele volle Teams wie möglich –
   auch eine ungerade Zahl (bei 9 Kindern drei Teams, eines pausiert je Runde); die gerade Teamzahl des Fensters
   „Trainingsturnier“ bleibt davon unberührt. */
const ABSCHLUSS_REGEL={funino:{turnierAb:9,spielAb:6},f3:{turnierAb:12,spielAb:8},f4:{turnierAb:null,spielAb:10}};
function abschlussArt(sf,n,wunsch){
  const r=ABSCHLUSS_REGEL[sf]; if(!r) return null;
  const g=(BLZ_SPIELFORM[sf]||[])[1]||3;
  const kannT=r.turnierAb!=null&&n>=r.turnierAb, kannS=n>=r.spielAb;
  let art=null;
  if(sf==="funino") art=kannT&&wunsch!=="spiel"?"turnier":(wunsch==="spiel"&&kannS?"spiel":null);
  else if(sf==="f4") art=kannS?"spiel":null;
  else art=kannT&&wunsch!=="spiel"?"turnier":(kannS?"spiel":null);
  return {art,teams:art==="turnier"?Math.floor(n/g):art==="spiel"?2:0,kannT,kannS,n,g,r};
}
function _abschlussZahl(){
  const kinder=(typeof _blzPool==="function"?_blzPool().namen.length:0);
  const trainer=(BLZ&&Array.isArray(BLZ.trainer))?BLZ.trainer.length:0;
  return {kinder,trainer,n:kinder+trainer};
}
/* Blockname im Plan: „Abschlussturnier …“ ↔ „Abschlussspiel …“ (nur das erste Wort, der Rest der Beschriftung bleibt) */
function _abschlussNameSetzen(art){
  if(!art||typeof tpSlots==="undefined"||!Array.isArray(tpSlots)) return false;
  const wort=art==="turnier"?"Abschlussturnier":"Abschlussspiel";
  let neu=false;
  tpSlots.forEach(sl=>{ if(sl&&sl.typ==="abschluss"&&typeof sl.label==="string"&&/^Abschluss(turnier|spiel)\b/.test(sl.label)){
    const l=sl.label.replace(/^Abschluss(turnier|spiel)\b/,wort); if(l!==sl.label){ sl.label=l; neu=true; } } });
  return neu;
}
async function _abschlussAnpassen(){   // v875: async – blzAnzahl kann nach dem Verwerfen fragen
  if(!BLZ||BLZ.phase!=="setup") return;
  const sf=BLZ.spielform==="frei"?"funino":BLZ.spielform;
  const a=abschlussArt(sf,_abschlussZahl().n,BLZ.abschlussWunsch);
  if(a&&a.teams&&BLZ.anzahl!==a.teams&&typeof blzAnzahl==="function") await blzAnzahl(a.teams);
  if(a&&_abschlussNameSetzen(a.art)&&typeof tpRenderTimeline==="function") tpRenderTimeline();
}
async function abschlussWunsch(w){ _blzBereit(0,true); if(BLZ.phase!=="setup")return; BLZ.abschlussWunsch=w; blzSave(); await _abschlussAnpassen(); blzRender(); }
async function abschlussTrainer(name){ _blzBereit(0,true); if(BLZ.phase!=="setup"||typeof blzTrainerToggle!=="function")return; blzTrainerToggle(name); await _abschlussAnpassen(); }
/* v820: Die Teamlisten sind zugeklappt eine Zeile („Teams: Adler 1 (8) · Adler 2 (7)“) – offen waren sie am Handy
   gut ein halber Bildschirm. Fehlen in einem Team Kinder, steht die Klappe von selbst offen, damit die Warnung
   nicht verschwindet. _abschlussTeamsAuf hält sie offen, wenn ein Tipp auf ein Kind neu zeichnet. */
let _abschlussTeamsAuf=false;
function _abschlussHtml(){
  if(!BLZ)return "";
  if(BLZ.phase!=="setup"||BLZ.spielmodus==="duell")
    return `<div style="font-size:var(--s-klein);color:var(--text2);padding:6px 0;line-height:1.5">🏆 ${BLZ.phase!=="setup"?"Das Trainingsturnier läuft":"Kinder gegen Eltern"} – Spielform und Teams stehen im Trainingsturnier.</div>`;
  const sf=BLZ.spielform==="frei"?"funino":BLZ.spielform;
  const groesse=(BLZ_SPIELFORM[sf]||[])[1]||3;
  const chips=ABSCHLUSS_FORMEN.map(([k,l])=>`<button type="button" aria-pressed="${sf===k}" onclick="abschlussSpielform('${k}')" style="flex:1;min-width:30%;min-height:44px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer;background:${sf===k?"var(--text)":"var(--surface)"};color:${sf===k?"var(--surface)":"var(--text)"}">${l}${sf===k?" ✓":""}</button>`).join("");
  const info=(ABSCHLUSS_FORMEN.find(f=>f[0]===sf)||[])[2]||"";
  const team=(t,i)=>`<div style="border:var(--border-s);border-left:4px solid ${BLZ_FARBEN[i%BLZ_FARBEN.length]};border-radius:12px;padding:8px 10px;margin-top:6px">
      <div style="font-size:var(--s-text);font-weight:800;color:var(--text)">${esc(t.name)} <span style="font-weight:400;color:var(--text2)">· ${t.spieler.length}</span></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${t.spieler.map(n=>`<button class="btn btn-sm" type="button" onclick="blzCycle('${jsq(n)}')" title="Tippen = ins nächste Team" style="min-height:44px;font-size:var(--s-text)">${esc(n)}</button>`).join("")||`<span style="font-size:var(--s-klein);color:var(--text3)">noch keine Kinder</span>`}</div>
    </div>`;
  const zuWenig=BLZ.teams.filter(t=>!t.eltern&&t.spieler.length<groesse);
  const warn=zuWenig.length?`<div style="font-size:var(--s-klein);color:var(--text2);margin-top:6px;line-height:1.5">⚠️ ${esc((BLZ_SPIELFORM[sf]||[])[0]||"")} braucht ${groesse} Kinder je Team – es fehlen Kinder bei ${zuWenig.map(t=>esc(t.name)+" ("+t.spieler.length+")").join(", ")}. Tippe ein Kind an, um es ins nächste Team zu schieben.</div>`:"";
  const ausGruppen=!!_blzGruppenTeams(groesse);
  const z=_abschlussZahl(), a=abschlussArt(sf,z.n,BLZ.abschlussWunsch)||{};
  const wer=`${z.kinder} Kinder${z.trainer?` + ${z.trainer} Trainer`:""}`;
  const knopf=(t,on)=>`<button type="button" class="btn btn-sm" style="min-height:44px" onclick="${on}">${t}</button>`;
  const trainerKn=(typeof TRAINER!=="undefined"&&TRAINER.length)?TRAINER.map(t=>{const an=(BLZ.trainer||[]).includes(t);return `<button type="button" aria-pressed="${an}" onclick="abschlussTrainer('${jsq(t)}')" style="min-height:44px;padding:6px 12px;border:${an?"2px solid var(--accent)":"1px solid var(--rand-bedien)"};border-radius:999px;background:${an?"var(--accent-bg,var(--surface2))":"var(--surface)"};color:var(--text);font-family:inherit;font-size:var(--s-text);cursor:pointer">🧢 ${esc(t)}${an?" ✓":""}</button>`;}).join(""):"";
  let artHtml="";
  if(a.art==="turnier") artHtml=`<div class="tp-abschluss-art" data-art="turnier" style="font-size:var(--s-text);font-weight:800;color:var(--text)">🏆 Abschlussturnier · ${a.teams} Teams à ${a.g} <span style="font-weight:400;color:var(--text2)">· ${esc(wer)}</span></div>
      ${sf==="f3"&&a.kannS?`<div style="margin-top:4px">${knopf("⚽ Lieber Abschlussspiel (2 Teams)","abschlussWunsch('spiel')")}</div>`:""}`;
  else if(a.art==="spiel") artHtml=`<div class="tp-abschluss-art" data-art="spiel" style="font-size:var(--s-text);font-weight:800;color:var(--text)">⚽ Abschlussspiel · 2 Teams à ${a.g} <span style="font-weight:400;color:var(--text2)">· ${esc(wer)}</span></div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-top:2px">${sf==="f4"?"4+1 spielen wir nur als Abschlussspiel – ein Turnier bräuchte 15 Kinder.":""}</div>
      ${a.kannT?`<div style="margin-top:4px">${knopf("🏆 Lieber Abschlussturnier","abschlussWunsch('turnier')")}</div>`:""}`;
  else if(a.r){
    const bis=sf==="funino"?a.r.turnierAb:a.r.spielAb;
    artHtml=`<div class="tp-abschluss-art" data-art="zuwenig" style="font-size:var(--s-text);font-weight:800;color:var(--text)">⚠️ Zu wenige für ${sf==="funino"?"ein Turnier":"ein Abschlussspiel "+esc((BLZ_SPIELFORM[sf]||[])[0]||"")} <span style="font-weight:400;color:var(--text2)">· ${esc(wer)} von ${bis}</span></div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-top:2px">${sf==="funino"?"Entweder spielen Trainer mit, oder es wird ein Abschlussspiel mit zwei Teams.":"Trainer spielen mit, oder du wählst eine kleinere Spielform."}</div>
      ${sf==="funino"&&a.kannS?`<div style="margin-top:4px">${knopf("⚽ Abschlussspiel (2 Teams)","abschlussWunsch('spiel')")}</div>`:""}`;
  }
  return `<div style="margin:6px 0 4px">
    <div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin-bottom:4px">Spielform</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${chips}</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin:4px 0 6px">${esc(info)}</div>
    <div style="border:var(--border-s);border-radius:12px;padding:8px 10px;margin:4px 0 8px;background:var(--surface2)">${artHtml}
      ${trainerKn&&(a.art!=="turnier"||(BLZ.trainer||[]).length)?`<div style="font-size:var(--s-klein);font-weight:700;color:var(--text2);margin-top:6px">Trainer spielen mit</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${trainerKn}</div>`:""}
    </div>
    <details class="tp-teams-d"${_abschlussTeamsAuf||zuWenig.length?" open":""} ontoggle="_abschlussTeamsAuf=this.open" style="border:var(--border-s);border-radius:12px;padding:0 10px;background:var(--surface)">
    <summary style="cursor:pointer;min-height:48px;display:flex;align-items:center;gap:8px;font-size:var(--s-text);font-weight:800;color:var(--text);list-style:none"><span style="flex:1;min-width:0">👥 Teams: <span style="font-weight:600;color:var(--text2)">${BLZ.teams.filter(t=>!t.eltern).map(t=>esc(t.name)+" ("+t.spieler.length+")").join(" · ")||"noch keine"}</span></span><span aria-hidden="true" style="color:var(--text2)">▾</span></summary>
    <div style="font-size:var(--s-klein);color:var(--text2)">${esc(BLZ.quelle||"")} · Kind antippen = nächstes Team</div>
    ${BLZ.teams.filter(t=>!t.eltern).map((t,i)=>team(t,i)).join("")}
    ${warn}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 10px">
      ${ausGruppen?`<button type="button" class="btn btn-sm" style="min-height:44px" onclick="abschlussGruppen()">👥 Aus Trainingsgruppen</button>`:""}
      <button type="button" class="btn btn-sm" style="min-height:44px" onclick="abschlussMischen()">🎲 Neu mischen</button>
    </div></details></div>`;
}
let _abschlussServer={};
function abschlussFuellen(){
  const els=document.querySelectorAll(".tp-abschluss-teams"); if(!els.length)return;
  const b=_blzBereit(0,true);
  els.forEach(el=>{el.innerHTML=_abschlussHtml();});
  // Wurde für diesen Termin schon etwas vorbereitet (anderes Gerät)? Einmal nachladen, ohne etwas zu überschreiben.
  if(!b.lokalPasst&&!_abschlussServer[b.datum]){_abschlussServer[b.datum]=1;_blzVomServer(b.datum,true);}
}
async function abschlussSpielform(k){ _blzBereit(0,true); if(BLZ.phase!=="setup")return; BLZ.abschlussWunsch=null; blzSpielform(k); await _abschlussAnpassen(); }
async function abschlussGruppen(){
  _blzBereit(0,true); if(BLZ.phase!=="setup")return;
  const sf=BLZ.spielform==="frei"?"funino":BLZ.spielform;
  const g=_blzGruppenTeams((BLZ_SPIELFORM[sf]||[])[1]||3);
  if(!g){ if(typeof toast==="function")toast("Die Trainingsgruppen passen nicht zur Spielform","err"); return; }
  if(typeof _blzPlanVerwerfen==="function"&&!await _blzPlanVerwerfen())return;
  BLZ.teams=g.teams.concat(BLZ.teams.filter(t=>t.fest&&!t.eltern)); BLZ.anzahl=g.teams.length; BLZ.quelle=g.quelle;
  if(typeof _blzTrainerVerteilen==="function")_blzTrainerVerteilen();
  blzSave(); blzRender();
}
function abschlussMischen(){
  _blzBereit(0,true); if(BLZ.phase!=="setup")return;
  blzNeuMischen();
}
function blzRender(){
  if(typeof abschlussFuellen==="function"&&document.querySelector(".tp-abschluss-teams")&&BLZ)document.querySelectorAll(".tp-abschluss-teams").forEach(el=>{el.innerHTML=_abschlussHtml();});
  const el=document.getElementById("blitz-body");if(!el||!BLZ)return;
  if(BLZ.phase!=="setup")_blzResolve();
  el.innerHTML=(BLZ.phase==="setup")?_blzSetupHtml():_blzLiveHtml();
}
function _blzSetupHtml(){
  const chip=(aktiv,label,onclick)=>`<button onclick="${onclick}" aria-pressed="${!!aktiv}" style="flex:1;min-width:30%;min-height:44px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer;background:${aktiv?"#b45309":"var(--surface2)"};color:${aktiv?"#fff":"var(--text2)"}">${aktiv?"✓ ":""}${label}</button>`;   // v878: aria-pressed + ✓
  const duell=BLZ.spielmodus==="duell";
  const vorschlag=_blzTeamVorschlag();
  const mChips=chip(!duell,"⚽ Kinder-Turnier","blzModus('kinder')")+chip(duell,"👨‍👩‍👧 Kinder gegen Eltern","blzModus('duell')");
  const nChips=(duell?[1,2,3,4]:[2,3,4,5,6]).map(n=>chip(BLZ.anzahl===n,n+(duell?" Kinder-Team"+(n>1?"s":""):" Teams")+(vorschlag&&vorschlag.teams===n?" ✦":""),`blzAnzahl(${n})`)).join("");
  const eChips=[1,2,3,4].map(m=>chip((BLZ.elternAnzahl||1)===m,m+" Eltern-Team"+(m>1?"s":""),`blzElternAnzahl(${m})`)).join("");
  const sfChips=Object.entries(BLZ_SPIELFORM).map(([k,v])=>chip((BLZ.spielform||"frei")===k,v[0],`blzSpielform('${k}')`)).join("");
  /* 25 und 35 ergänzt (PO): die Sprünge 20→30→40 waren für einen Abschluss-Slot zu
     grob. Die Automatik rechnet sie ohne Zusatzarbeit mit – geprüft über alle 7 Budgets
     × 5 Teamzahlen × 3 Feldzahlen: die Gesamtdauer bleibt im Budget, und wo es nicht
     reicht, wird weiterhin ehrlich gesagt, wie viele Minuten fehlen. */
  const bChips=[10,15,20,25,30,35,40,0].map(b=>chip((BLZ.budget||0)===b,b?b+" Min.":"frei",`blzBudget(${b})`)).join("");
  const fChips=[1,2,3,4].map(f=>chip((BLZ.felder||1)===f,f+(f===1?" Feld":" Felder"),`blzFelder(${f})`)).join("");
  const trainerChips=(typeof TRAINER!=="undefined"&&TRAINER.length)?`<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin-bottom:4px">Trainer spielen mit <span style="font-weight:400;text-transform:none;letter-spacing:0">(landen erst bei den Kindern – antippen schiebt sie weiter${duell?", auch in die Eltern-Teams":""})</span></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${TRAINER.map(t=>`<button onclick="blzTrainerToggle('${jsq(t)}')" aria-pressed="${(BLZ.trainer||[]).indexOf(t)>=0}" style="min-height:44px;padding:6px 12px;border:1px solid var(--rand-bedien);border-radius:18px;font-family:inherit;font-size:var(--s-text);font-weight:700;cursor:pointer;background:${(BLZ.trainer||[]).indexOf(t)>=0?"var(--orange)":"var(--surface2)"};color:${(BLZ.trainer||[]).indexOf(t)>=0?"#fff":"var(--text2)"}">${(BLZ.trainer||[]).indexOf(t)>=0?"✓ ":""}🧢 ${esc(t)}</button>`).join("")}</div>`:"";
  const nEltern=BLZ.teams.filter(t=>t.eltern).length;
  const teamKarte=(t,i)=>`<div style="border:var(--border-s);border-left:4px solid ${t.eltern?"#7c3aed":BLZ_FARBEN[i%BLZ_FARBEN.length]};border-radius:12px;padding:8px 10px;margin-bottom:8px">
      <div style="display:flex;align-items:center;gap:6px">
        <button class="btn btn-link" onclick="blzRename(${i})" title="Team umbenennen" style="min-height:44px;margin:-8px 0;font-size:var(--s-text)">${t.eltern?"👨‍👩‍👧 ":""}${esc(t.name)} ✏️</button>
        <span style="margin-left:auto;font-size:var(--s-klein);color:var(--text3)">${t.eltern?(t.spieler.length?t.spieler.length+" dabei · ":"")+(nEltern>1?"Duell-Gegner im Wechsel":"tritt in jedem Duell an"):(t.spieler.length?t.spieler.length+" im Team":"ohne Kader-Kinder")}</span>
        ${t.fest?`<button class="btn btn-sm btn-d" onclick="blzTeamWeg(${i})" aria-label="Team entfernen" style="min-width:44px;min-height:44px;margin:-8px -8px -8px 0;justify-content:center"><i class="ti ti-trash"></i></button>`:""}
      </div>
      ${t.spieler.length?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${t.spieler.map(n=>`<button class="btn btn-sm" onclick="blzCycle('${jsq(n)}')" title="Tippen = ins nächste Team" style="min-height:44px;font-size:var(--s-text)">${esc(n)}</button>`).join("")}</div>`:""}
    </div>`;
  // Im Duell sichtbar getrennt: erst die Eltern-Seite, dann die Kinder-Teams
  const gruppe=titel=>`<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:8px 0 4px">${titel}</div>`;
  const teams=duell
    ?gruppe(`👨‍👩‍👧 Eltern-Seite (${nEltern} Team${nEltern>1?"s":""})`)
      +BLZ.teams.map((t,i)=>t.eltern?teamKarte(t,i):"").join("")
      +gruppe("⚽ Kinder-Teams")
      +BLZ.teams.map((t,i)=>t.eltern?"":teamKarte(t,i)).join("")
    :BLZ.teams.map(teamKarte).join("");
  return `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${mChips}</div>
    ${duell?`<div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px">Duell-Tag: Gespielt wird NUR Kinder gegen Eltern – nie Kinder gegen Kinder, nie Eltern gegen Eltern. Bei gleich vielen Teams laufen die Duelle parallel auf den Feldern.</div>`:""}
    <!-- v687: Spielform, Zeit und Felder stehen in einem Klappbereich mit Zusammenfassung. Beim
         ersten Turnier offen; hat der Trainer sie einmal eingestellt, zu – am Platz zählt dann
         nur „Teams prüfen, los“. Wer darin etwas ändert, behält ihn offen (_blzEinstOffen). -->
    <details id="blz-einst" class="blz-einst"${(_blzEinstOffen==null?!BLZ.eingestellt:_blzEinstOffen)?" open":""} ontoggle="_blzEinstOffen=this.open">
    <summary><span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-text);font-weight:800">⚙️ So wird gespielt</span><span style="display:block;font-size:var(--s-text);color:var(--text2)">${esc((BLZ_SPIELFORM[BLZ.spielform||"frei"]||["frei"])[0])} · ${BLZ.budget?BLZ.budget+" Min.":"Zeit frei"} · ${BLZ.felder||1} Feld${(BLZ.felder||1)>1?"er":""}</span></span><span class="blz-aendern">ändern</span></summary>
    <div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:8px 0 4px">Spielform</div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px">${sfChips}</div>
    ${vorschlag?`<div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px">💡 ${vorschlag.pool} Kinder → Vorschlag: <b>${vorschlag.teams} Kinder-Team${vorschlag.teams>1?"s":""}</b> (${BLZ_SPIELFORM[BLZ.spielform][0]})${duell?" – und genauso viele Eltern-Teams, dann spielt alles parallel":""}</div>`:""}
    <div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin-bottom:4px">Zeitbudget</div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px">${bChips}</div>
    <div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin-bottom:4px">Spielfelder <span style="font-weight:400;text-transform:none;letter-spacing:0">(3–4 = FUNiño/Kleinfelder · ein Pfiff für alle)</span></div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px">${fChips}</div>
    ${_blzPlatzHtml()}
    ${_blzDurchspielHtml()}
    </details>
    ${duell?`<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin-bottom:4px">Eltern-Teams</div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px">${eChips}</div>`:""}
    ${_blzVorschauHtml()}
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:10px">${nChips}</div>
    ${trainerChips}
    ${(_blzEntfernt.length||_blzErgaenzt.length)?`<div style="font-size:var(--s-klein);color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:7px 9px;margin-bottom:8px;line-height:1.4">ℹ️ Gespeicherte Einteilung an diesen Termin angepasst.${
      _blzEntfernt.length?`<br>Nicht dabei, deshalb herausgenommen: <b>${_blzEntfernt.map(n=>esc(n)).join(", ")}</b>`:""}${
      _blzErgaenzt.length?`<br>Dabei, aber ohne Team – ergänzt: <b>${_blzErgaenzt.map(n=>esc(n)).join(", ")}</b>`:""}</div>`:""}
    <div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px">Quelle: ${esc(BLZ.quelle)} · Kind antippen = wandert ins nächste Team · Würfel = neu mischen</div>
    ${teams}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <button class="btn btn-sm" onclick="blzNeuMischen()">🎲 Neu mischen</button>
      <button class="btn btn-sm" onclick="blzTeamPlus()">➕ Team von Hand (z. B. Eltern)</button>
    </div>
    ${!BLZ.budget?`<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
      <label for="blz-runde" style="font-size:var(--s-text);color:var(--text2)">Spielzeit je Begegnung</label>
      <input id="blz-runde" type="number" min="1" max="30" value="${BLZ.runde}" style="width:64px;text-align:center;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-karte);background:var(--surface2);color:var(--text)"> <span style="font-size:var(--s-text);color:var(--text2)">Min.</span>
    </div>`:""}
    ${BLZ.plan&&BLZ.plan.length?`
      <div style="font-size:var(--s-klein);color:var(--text);background:var(--green-bg);border:1px solid var(--green);border-radius:10px;padding:8px 10px;margin-bottom:8px">💾 Turnier ist gebaut${BLZ.datum!==_blzHeute()?" (angelegt "+new Date(BLZ.datum+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})+")":""} und bleibt gespeichert, bis ihr es beendet. Kinder/Trainer umsetzen und Namen ändern geht jederzeit – nur Modus- oder Team-Anzahl-Änderungen verwerfen den Plan.</div>
      <button class="btn btn-p" style="width:100%" onclick="blzWeiter()">▶ Weiter im Turnier (Plan &amp; Ergebnisse behalten)</button>
      <button class="btn btn-sm" style="width:100%;margin-top:8px" onclick="blzStart()">🔁 Spielplan neu erzeugen</button>`
    :`<button class="btn btn-p" style="width:100%" onclick="blzStart()"><i class="ti ti-tournament"></i>Turnier bauen &amp; los</button>`}`;
}
function blzBudget(b){BLZ.budget=b;_blzEingestellt();blzSave();blzRender();}
function blzFelder(f){BLZ.felder=f;_blzEingestellt();blzSave();blzRender();}
async function blzAnzahl(n){   // v875: async – aufrufen mit await
  if(!await _blzPlanVerwerfen())return;
  BLZ.anzahl=n;
  if(BLZ.spielmodus==="duell"){_blzDuellTeams(n);}
  else{const a=_blzAuto(n);BLZ.teams=a.teams.concat(BLZ.teams.filter(t=>t.fest&&!t.eltern));BLZ.quelle=a.quelle;_blzTrainerVerteilen();}
  blzSave();blzRender();
}
function blzNeuMischen(){
  // Mischen ändert nur die Zusammensetzung, nicht die Team-Anzahl – der Plan bleibt gültig
  if(BLZ.spielmodus==="duell"){_blzDuellTeams(BLZ.anzahl);}
  else{const a=_blzAuto(BLZ.anzahl);BLZ.teams=a.teams.concat(BLZ.teams.filter(t=>t.fest&&!t.eltern));BLZ.quelle=a.quelle;_blzTrainerVerteilen();}
  blzSave();blzRender();
}
function blzCycle(name){
  const von=BLZ.teams.findIndex(t=>t.spieler.indexOf(name)>=0);if(von<0)return;
  // Kinder wandern nie ins abstrakte Eltern-Team – Trainer (🧢) dürfen überall hin,
  // damit sie beim Eltern-Duell auch auf der Eltern-Seite mitspielen können.
  const istTrainer=name.indexOf("🧢 ")===0;
  let ziel=(von+1)%BLZ.teams.length, runden=0;
  /* v825: Erwachsene aus der Mitspieler-Liste (👤) wandern nur zwischen den Eltern-Teams – nie in ein Kinder-Team. */
  if(name.indexOf("👤 ")===0){ while(!BLZ.teams[ziel].eltern&&runden++<BLZ.teams.length)ziel=(ziel+1)%BLZ.teams.length; }
  else
  while(!istTrainer&&BLZ.teams[ziel].eltern&&runden++<BLZ.teams.length)ziel=(ziel+1)%BLZ.teams.length;
  if(ziel===von)return;
  BLZ.teams[von].spieler=BLZ.teams[von].spieler.filter(x=>x!==name);
  BLZ.teams[ziel].spieler.push(name);
  blzSave();blzRender();
}
/* v825 · Kinder-Eltern-Turnier (Charles 10.11.2026): Beim Event mit dem Haken „Kinder-Eltern-Turnier“ tragen die Eltern
   in ihrer App ein, wer von den Erwachsenen mitspielt (Tabelle event_mitspieler: sich selbst per Tipp, weitere per Namen).
   Hier sieht der Trainer die Liste und übernimmt sie ins Trainingsturnier „Kinder gegen Eltern“: die Erwachsenen werden
   reihum auf die Eltern-Teams verteilt (👤 vor dem Namen); ein Tipp schiebt sie ins nächste Eltern-Team. */
// v995: Verhältnis, Familie
async function elternTurnierMitspieler(terminId,alt){
  try{ const r=await fetch(`${SB_URL}/rest/v1/event_mitspieler?termin_id=eq.${Number(terminId)}&select=id,name,selbst,created_by${alt?"":",verhaeltnis,kader(name)"}&order=id.asc`,{headers:sbAuthHeaders()});
    if(r.ok)return (await r.json())||[];
    if(!alt&&r.status===400)return elternTurnierMitspieler(terminId,1); }catch(e){}
  return null;   // nicht lesbar
}
async function elternTurnierOpen(terminId,datum){
  document.getElementById("et-modal")?.remove();
  const m=document.createElement("div");m.id="et-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Kinder-Eltern-Turnier");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10030;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto;box-sizing:border-box">
    ${mdlHead("et-modal","⚽","Kinder-Eltern-Turnier","Wer von den Erwachsenen mitspielt – eingetragen in der Eltern-App","#7c3aed")}
    <div id="et-body"><div style="padding:16px;text-align:center;color:var(--text2)">Lade…</div></div>
  </div>`;
  document.body.appendChild(m);
  elternTurnierRender(terminId,datum);
}
async function elternTurnierRender(terminId,datum){
  const box=document.getElementById("et-body"); if(!box)return;
  const liste=await elternTurnierMitspieler(terminId);
  if(!document.getElementById("et-body"))return;
  if(liste===null){ box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">Die Liste lässt sich gerade nicht laden.</div>`; return; }
  const zeilen=liste.length
    ? liste.map(x=>`<div class="et-zeile" style="display:flex;align-items:center;gap:8px;min-height:44px;border-top:1px solid var(--rand-bedien);font-size:var(--s-text)">
        <span style="flex:1;min-width:0;overflow-wrap:anywhere"><b>${esc(x.name)}</b> <span style="color:var(--text2);font-size:var(--s-klein)">· ${esc(x.verhaeltnis||(x.selbst?"Elternteil":"von einer Familie eingetragen"))}${x.kader&&x.kader.name?" · Familie "+esc(String(x.kader.name).split(" ")[0]):""}</span></span>
        <button class="btn btn-sm" type="button" onclick="elternTurnierEntfernen(${Number(x.id)},${Number(terminId)},'${datum}')" aria-label="${esc(x.name)} aus der Liste nehmen" style="flex:none;min-width:44px;justify-content:center"><i class="ti ti-x" aria-hidden="true"></i></button>
      </div>`).join("")
    : `<div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">Noch niemand eingetragen. Die Eltern sehen den Termin mit dem Knopf „Ich spiele mit“.</div>`;
  box.innerHTML=`<div id="et-anzahl" style="font-size:var(--s-karte);font-weight:800;margin-bottom:4px">${liste.length} Erwachsene${liste.length===1?"r":""} ${liste.length===1?"spielt":"spielen"} mit</div>
    ${zeilen}
    <button type="button" class="btn btn-p" ${liste.length?"":"disabled"} onclick="elternTurnierUebernehmen(${Number(terminId)},'${datum}')" style="width:100%;min-height:52px;justify-content:center;margin-top:12px"><i class="ti ti-trophy"></i>Ins Trainingsturnier übernehmen</button>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:6px;line-height:1.5">Öffnet das Trainingsturnier „Kinder gegen Eltern“ für diesen Termin und verteilt die Erwachsenen auf die Eltern-Teams. Die Kinder kommen wie immer aus Anwesenheit oder Kader.</div>
    <button type="button" class="btn" onclick="document.getElementById('et-modal').remove()" style="width:100%;min-height:48px;justify-content:center;margin-top:8px">Schließen</button>`;
}
async function elternTurnierEntfernen(id,terminId,datum){
  try{ const r=await fetch(`${SB_URL}/rest/v1/event_mitspieler?id=eq.${Number(id)}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(!r.ok){ toast("Nicht entfernt – bitte nochmal versuchen","err"); return; } }catch(e){ toast("Offline – nicht entfernt","err"); return; }
  elternTurnierRender(terminId,datum);
}
/* Namen eindeutig machen (blzCycle findet einen Spieler über seinen Namen) und reihum verteilen. */
function elternTurnierVerteilen(namen,teams){
  const gesehen={};
  const eindeutig=namen.map(n=>{ const k=String(n||"").trim()||"Gast"; gesehen[k]=(gesehen[k]||0)+1; return "👤 "+k+(gesehen[k]>1?" ("+gesehen[k]+")":""); });
  teams.forEach(t=>{ t.spieler=(t.spieler||[]).filter(n=>String(n).indexOf("👤 ")!==0); });
  eindeutig.forEach((n,i)=>teams[i%teams.length].spieler.push(n));
  return eindeutig;
}
async function elternTurnierUebernehmen(terminId,datum){
  const liste=await elternTurnierMitspieler(terminId);
  if(!liste||!liste.length){ toast("Noch niemand eingetragen","err"); return; }
  if(typeof terminSelectEnsure==="function")terminSelectEnsure("tp-date",datum);
  const sel=document.getElementById("tp-date"); if(sel)sel.value=datum;   // das Turnier gehört zu diesem Termin (_blzBindeDatum)
  _blzBereit(0,false);
  if(BLZ.phase!=="setup"){ toast("Für diesen Termin läuft schon ein Turnier – die Liste wurde nicht übernommen","err"); }
  else if(await _blzPlanVerwerfen()){
    const groesse=(BLZ_SPIELFORM[BLZ.spielform]||[])[1]||4;
    if(BLZ.spielmodus!=="duell"){ BLZ.spielmodus="duell"; BLZ.anzahl=Math.min(3,Math.max(1,BLZ.anzahl===4?3:BLZ.anzahl)); }
    BLZ.elternAnzahl=Math.min(4,Math.max(1,Math.round(liste.length/groesse)));
    _blzDuellTeams(BLZ.anzahl);
    elternTurnierVerteilen(liste.map(x=>x.name),BLZ.teams.filter(t=>t.eltern));
    blzSave();
    toast(`${liste.length} Erwachsene auf ${BLZ.elternAnzahl} Eltern-Team${BLZ.elternAnzahl===1?"":"s"} verteilt`);
  }
  document.getElementById("et-modal")?.remove(); document.getElementById("tmd-modal")?.remove();
  blitzOpen();
}
async function blzTeamPlus(){
  const name=(await frageText({emoji:"➕",titel:"Team von Hand",sub:"Name des Teams (z. B. Eltern, Trainer):",ja:"Hinzufügen",einzeilig:true})||"").trim();if(!name)return;
  if(!await _blzPlanVerwerfen())return;
  BLZ.teams.push({name,spieler:[],fest:true});blzSave();blzRender();
}
async function blzTeamWeg(i){if(!await _blzPlanVerwerfen())return;BLZ.teams.splice(i,1);blzSave();blzRender();}
// Aus dem laufenden Turnier zurück ins Setup: Trainer/Kinder umsetzen, Namen ändern –
// Spielplan und Ergebnisse bleiben erhalten, solange die Team-Struktur gleich bleibt.
function blzBearbeiten(){BLZ.phase="setup";blzSave();blzRender();}
function blzWeiter(){BLZ.phase="live";blzSave();blzRender();}
async function blzRename(i){
  const t=BLZ.teams[i]; if(!t)return;
  const name=(await frageText({emoji:"✏️",titel:"Team umbenennen",sub:"Neuer Team-Name:",wert:t.name,ja:"Übernehmen",einzeilig:true,markieren:true})||"").trim();if(!name)return;
  t.name=name;blzSave();blzRender();
}
async function blzStart(){
  if(BLZ.teams.length<2){toast("Mindestens 2 Teams","err");return;}
  if(BLZ.plan&&BLZ.plan.some(p=>p.ta!=null)&&!await frageJaNein({emoji:"🔁",titel:"Spielplan neu erzeugen?",text:"Es gibt schon Ergebnisse – alle Ergebnisse gehen verloren.",ja:"Neu erzeugen",ton:"rot"}))return;
  const p=_blzPlanen(BLZ.teams.length,BLZ.budget||0,BLZ.felder||1,BLZ.spielmodus,BLZ.teams.filter(t=>t.eltern).length);
  if(BLZ.budget){BLZ.runde=p.z;}
  else{const r=Number(document.getElementById("blz-runde")?.value)||8;BLZ.runde=Math.min(30,Math.max(1,r));}
  BLZ.plan=p.ms;
  BLZ.modus=p.modus;
  BLZ.dauer=BLZ.budget?p.dauer:null;
  BLZ.hinweis=BLZ.budget?(p.hinweis||0):0;
  BLZ.phase="live";blzSave();blzRender();
}
// Tabelle über eine Phasen-Teilmenge (Finale/kleines Finale zählen nie in die Tabelle)
function _blzTab(phasenRx){
  const t=BLZ.teams.map((team,i)=>({i,name:team.name,pkt:0,tore:0,geg:0,sp:0}));
  BLZ.plan.forEach(p=>{
    if(p.a==null||p.b==null||p.ta==null||p.tb==null||!phasenRx.test(p.phase))return;
    const A=t[p.a],B=t[p.b];if(!A||!B)return;
    A.sp++;B.sp++;A.tore+=p.ta;A.geg+=p.tb;B.tore+=p.tb;B.geg+=p.ta;
    if(p.ta>p.tb)A.pkt+=3;else if(p.ta<p.tb)B.pkt+=3;else{A.pkt++;B.pkt++;}
  });
  return t.sort((a,b)=>b.pkt-a.pkt||(b.tore-b.geg)-(a.tore-a.geg)||b.tore-a.tore);
}
// Finale/kleines Finale besetzen, sobald die Vorrunde komplett ist
function _blzResolve(){
  if(!BLZ||!BLZ.plan)return;
  const vorrundeFertig=BLZ.plan.filter(p=>p.a!=null&&!/finale/.test(p.phase)).every(p=>p.ta!=null);
  if(!vorrundeFertig)return;
  BLZ.plan.forEach(p=>{
    if(p.a!=null||!/finale/.test(p.phase))return;
    if(BLZ.modus==="gruppen"){
      const gA=_blzGruppe("A"),gB=_blzGruppe("B");
      const rangA=_blzTab(/^gruppeA$/).filter(z=>gA.indexOf(z.i)>=0);
      const rangB=_blzTab(/^gruppeB$/).filter(z=>gB.indexOf(z.i)>=0);
      const r=p.phase==="finale"?0:1;
      if(rangA[r]&&rangB[r]){p.a=rangA[r].i;p.b=rangB[r].i;}
    }else{
      const t=_blzTab(/^runde$/);
      if(t[0]&&t[1]){p.a=t[0].i;p.b=t[1].i;}
    }
  });
  blzSave();
}
function _blzGruppe(g){
  const na=Math.ceil(BLZ.teams.length/2);
  return g==="A"?[...Array(na).keys()]:[...Array(BLZ.teams.length-na).keys()].map(i=>i+na);
}
const BLZ_PHASE={runde:"",gruppeA:"Gruppe A",gruppeB:"Gruppe B",kfinale:"Kleines Finale",finale:"Finale"};
function _blzLiveHtml(){
  const felder=BLZ.felder||1;
  // nächstes offenes Fenster (kleinster Slot mit einem Spiel ohne Ergebnis)
  const offene=BLZ.plan.filter(p=>p.ta==null);
  const naechsterSlot=offene.length?Math.min(...offene.map(p=>p.slot)):-1;
  const slots=[...new Set(BLZ.plan.map(p=>p.slot))].sort((a,b)=>a-b);
  const step=(mi,seite,wert)=>`<span style="display:inline-flex;align-items:center;gap:2px;flex:none">
      <button class="btn btn-sm" onclick="blzTor(${mi},'${seite}',-1)" aria-label="Tor zurücknehmen" style="flex:none;min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-karte)">−</button>
      <b style="min-width:26px;text-align:center;font-size:var(--s-teil)">${wert==null?"–":wert}</b>
      <button class="btn btn-sm" onclick="blzTor(${mi},'${seite}',1)" aria-label="Tor" style="flex:none;min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-karte)">+</button>
    </span>`;
  const karte=p=>{
    const mi=BLZ.plan.indexOf(p);
    const offenPlatzh=p.a==null;
    const nameVon=v=>offenPlatzh?(p.phase==="finale"?(BLZ.modus==="gruppen"?(v==="a"?"1. Gruppe A":"1. Gruppe B"):(v==="a"?"Erster":"Zweiter")):(v==="a"?"2. Gruppe A":"2. Gruppe B")):esc(BLZ.teams[p[v]].name);
    const fA=p.a!=null?BLZ_FARBEN[p.a%BLZ_FARBEN.length]:"#94a3b8";
    const fB=p.b!=null?BLZ_FARBEN[p.b%BLZ_FARBEN.length]:"#94a3b8";
    return `<div style="border:var(--border-s);border-radius:12px;padding:8px 10px;flex:1 1 200px;min-width:0;box-sizing:border-box;${p.ta!=null?"opacity:.75;":""}">
      <div style="display:flex;align-items:center;gap:6px;font-size:var(--s-text);font-weight:800;flex-wrap:wrap">
        ${felder>1?`<span style="font-size:var(--s-klein);font-weight:800;background:var(--surface2);border-radius:8px;padding:2px 7px;color:var(--text2)">Feld ${p.feld||1}</span>`:""}
        ${BLZ_PHASE[p.phase]?`<span style="font-size:var(--s-klein);font-weight:800;color:#b45309">${BLZ_PHASE[p.phase]}</span>`:""}
        <span style="color:${fA}">${nameVon("a")}</span><span style="color:var(--text3)">vs</span><span style="color:${fB}">${nameVon("b")}</span>
      </div>
      ${p.a!=null?`<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-top:6px">${step(mi,"ta",p.ta)}<span style="font-weight:900">:</span>${step(mi,"tb",p.tb)}</div>`:'<div style="font-size:var(--s-klein);color:var(--text3);margin-top:4px">Wird nach der Vorrunde besetzt.</div>'}
    </div>`;
  };
  const fenster=slots.map(s=>{
    const ms=BLZ.plan.filter(p=>p.slot===s);
    const aktiv=s===naechsterSlot;
    return `<div style="margin-bottom:10px;${aktiv?"box-shadow:0 0 0 2px #d97706;border-radius:14px;padding:8px;":""}">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
        <span style="font-size:var(--s-klein);font-weight:800;color:${aktiv?"#d97706":"var(--text3)"}">Fenster ${s+1}/${slots.length}${ms.length>1?` · ${ms.length} Spiele parallel`:""}</span>
        ${aktiv?`<button class="btn btn-sm btn-p" style="margin-left:auto" onclick="blzTimerStart(${s})">⏱️ ${BLZ.runde} Min.${felder>1?" – Pfiff für alle Felder":""}</button>`:""}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${ms.map(karte).join("")}</div>
    </div>`;
  }).join("");
  // Tabellen
  let tabellen="";
  const tabHtml=(titel,rows)=>`<div style="font-weight:800;font-size:var(--s-text);margin:12px 0 4px">📊 ${titel}</div>`
    +rows.map((z,pl)=>`<div style="display:flex;align-items:center;gap:8px;font-size:var(--s-text);padding:3px 0">
      <span style="width:22px">${["🥇","🥈","🥉"][pl]||(pl+1)+"."}</span>
      <span style="flex:1;color:${BLZ_FARBEN[z.i%BLZ_FARBEN.length]};font-weight:700">${esc(z.name)}</span>
      <span style="font-size:var(--s-klein);color:var(--text3)">${z.tore}:${z.geg}</span>
      <span style="font-weight:900;min-width:24px;text-align:right">${z.pkt}</span>
    </div>`).join("");
  if(BLZ.modus==="duell"){
    // großes Duell-Scoreboard (Gesamttore) + Rangliste der Kinder-Teams gegen die Eltern
    let kTore=0,eTore=0;
    BLZ.plan.forEach(p=>{if(p.ta!=null){eTore+=p.ta;kTore+=p.tb;}});
    const elternSet=new Set(BLZ.teams.map((t,i)=>t.eltern?i:-1).filter(i=>i>=0));
    tabellen=`<div style="display:flex;align-items:center;justify-content:center;gap:14px;background:var(--surface2);border-radius:14px;padding:12px;margin:12px 0 4px">
        <div style="text-align:center"><div style="font-size:var(--s-klein);font-weight:800;color:var(--text2)">KINDER</div><div style="font-size:30px;font-weight:900;color:#059669">${kTore}</div></div>
        <div style="font-size:var(--s-seite);font-weight:900;color:var(--text3)">:</div>
        <div style="text-align:center"><div style="font-size:var(--s-klein);font-weight:800;color:var(--text2)">ELTERN</div><div style="font-size:30px;font-weight:900;color:#7c3aed">${eTore}</div></div>
      </div>`
      +tabHtml("Beste Kinder-Teams gegen die Eltern",_blzTab(/^runde$/).filter(z=>!elternSet.has(z.i)));
  }else if(BLZ.modus==="gruppen"){
    const gA=_blzGruppe("A"),gB=_blzGruppe("B");
    tabellen=tabHtml("Gruppe A",_blzTab(/^gruppeA$/).filter(z=>gA.indexOf(z.i)>=0))
            +tabHtml("Gruppe B",_blzTab(/^gruppeB$/).filter(z=>gB.indexOf(z.i)>=0));
  }else{
    tabellen=tabHtml("Tabelle",_blzTab(/^runde$/));
  }
  const kopf=`<div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:8px">${BLZ.dauer?`~${BLZ.dauer} Min. geplant (Budget ${BLZ.budget})`:`Spielzeit frei gewählt`} · ${BLZ.runde} Min. je Spiel · ${felder>1?felder+" Felder, ein Pfiff für alle":"1 Feld"}${(BLZ.spielform&&BLZ.spielform!=="frei")?" · ⚽ "+BLZ_SPIELFORM[BLZ.spielform][0]:""}</div>`
    +(BLZ.hinweis>0?`<div style="font-size:var(--s-text);color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:8px 10px;margin-bottom:8px">⏰ Ehrlich gesagt: Das kürzeste faire Format braucht <b>${BLZ.hinweis} Min. mehr</b> als geplant – ihr überzieht bewusst.</div>`:"");
  return kopf+fenster+tabellen+`
    <button class="btn btn-p" style="width:100%;margin-top:12px" onclick="blzEnde()"><i class="ti ti-trophy"></i>Turnier beenden</button>
    <div style="display:flex;gap:8px;margin-top:8px">
      <button class="btn btn-sm" style="flex:1" onclick="blzBearbeiten()">✏️ Bearbeiten (Teams/Trainer)</button>
      <button class="btn btn-sm btn-d" style="flex:1" onclick="blzReset()">🗑️ Neu starten</button>
    </div>`;
}
function blzTor(mi,seite,delta){
  const p=BLZ.plan[mi];
  if(!p||p.a==null)return;
  p[seite]=Math.max(0,(p[seite]==null?0:p[seite])+delta);
  const andere=seite==="ta"?"tb":"ta";if(p[andere]==null)p[andere]=0; // Ergebnis zählt erst, wenn beide Seiten stehen
  blzSave();blzRender();
}
async function blzEnde(){
  const offen=BLZ.plan.filter(p=>p.ta==null).length;
  if(offen&&!await frageJaNein({emoji:"🏆",titel:"Turnier beenden?",text:offen+" Begegnung"+(offen===1?"":"en")+" ohne Ergebnis – trotzdem beenden?",ja:"Beenden"}))return;
  if(!BLZ)return;   // v875: während der Rückfrage schon anderweitig beendet
  // Sieger: Duell = Gesamttore Kinder vs Eltern; sonst gespieltes Finale vor Tabelle
  let kopf;
  if(BLZ.modus==="duell"){
    let kTore=0,eTore=0;BLZ.plan.forEach(p=>{if(p.ta!=null){eTore+=p.ta;kTore+=p.tb;}});
    const elternSet=new Set(BLZ.teams.map((t,i)=>t.eltern?i:-1).filter(i=>i>=0));
    const besteKids=_blzTab(/^runde$/).filter(z=>!elternSet.has(z.i))[0];
    const titel=kTore>eTore?"DIE KINDER GEWINNEN!":kTore<eTore?"Die Eltern gewinnen!":"Unentschieden!";
    const unter=kTore>eTore?`${kTore}:${eTore} gegen die Eltern – was für ein Team! 🦅`
      :kTore<eTore?`${eTore}:${kTore} für die Eltern – Revanche im nächsten Training! 💪`
      :`${kTore}:${kTore} – ehrenvoll für beide Seiten! 🤝`;
    kopf=`<div style="text-align:center;padding:14px 0">
      <div style="font-size:56px">${kTore>=eTore?"🏆":"👨‍👩‍👧"}</div>
      <div style="font-size:var(--s-teil);font-weight:900;margin:8px 0">${titel}</div>
      <div style="font-size:var(--s-text);color:var(--text2)">${unter}</div>
      ${besteKids&&besteKids.sp?`<div style="font-size:var(--s-text);color:var(--text2);margin-top:6px">⭐ Bestes Kinder-Team: <b>${esc(besteKids.name)}</b></div>`:""}
    </div>`;
  }else{
    const finale=BLZ.plan.find(p=>p.phase==="finale"&&p.a!=null&&p.ta!=null);
    let erste;
    if(finale&&finale.ta!==finale.tb){
      erste=[{name:BLZ.teams[finale.ta>finale.tb?finale.a:finale.b].name}];
    }else{
      const tab=BLZ.modus==="gruppen"?_blzTab(/^gruppe/):_blzTab(/^runde$/);
      erste=tab.filter(z=>z.pkt===tab[0].pkt&&(z.tore-z.geg)===(tab[0].tore-tab[0].geg));
    }
    kopf=`<div style="text-align:center;padding:14px 0">
      <div style="font-size:56px">🏆</div>
      <div style="font-size:var(--s-teil);font-weight:900;margin:8px 0">${erste.map(z=>esc(z.name)).join(" & ")}</div>
      <div style="font-size:var(--s-text);color:var(--text2)">${erste.length>1?"Geteilter Turniersieg":"gewinnt das Trainingsturnier"} – stark gespielt, alle zusammen! 🦅</div>
    </div>`;
  }
  const el=document.getElementById("blitz-body");if(!el)return;
  el.innerHTML=kopf
    +BLZ.plan.filter(p=>p.a!=null&&p.ta!=null).map(p=>`<div style="display:flex;gap:8px;font-size:var(--s-text);padding:2px 0;justify-content:center"><span>${BLZ_PHASE[p.phase]?BLZ_PHASE[p.phase]+": ":""}${esc(BLZ.teams[p.a].name)}</span><b>${p.ta}:${p.tb}</b><span>${esc(BLZ.teams[p.b].name)}</span></div>`).join("")
    +`<button class="btn btn-sm" style="width:100%;margin-top:12px" onclick="blzReset()">Neues Trainingsturnier</button>`;
  try{if(typeof confetti==="function")confetti(el);}catch(e){}
  try{navigator.vibrate&&navigator.vibrate([60,40,60]);}catch(e){}
  try{localStorage.removeItem("adler_blitz");}catch(e){}
  BLZ=null;
}
async function blzReset(){
  if(BLZ&&BLZ.plan&&BLZ.plan.length&&!await frageJaNein({emoji:"🗑️",titel:"Alles verwerfen?",text:"Alles verwerfen und komplett neu starten?",ja:"Verwerfen",ton:"rot"}))return;
  try{localStorage.removeItem("adler_blitz");}catch(e){}
  BLZ=null;blitzOpen();
}
/* Rundentimer: Vollbild-Countdown (ein Pfiff für alle Felder). Nach dem Abpfiff wird
   das Vollbild zur großen Ergebnis-Eingabe für GENAU dieses Fenster – eintragen,
   „Fenster abschließen“, und die Live-Ansicht steht schon auf dem nächsten Fenster. */
let _blzT=null;
function blzTimerStart(slot){
  const sek=(BLZ?BLZ.runde:8)*60;
  document.getElementById("blz-timer")?.remove();
  const ov=document.createElement("div");ov.id="blz-timer";
  ov.style.cssText="position:fixed;inset:0;background:#0b1220;color:#fff;z-index:11000;overflow-y:auto;padding:20px;text-align:center";
  document.body.appendChild(ov);
  _blzT={left:sek,paused:false,slot:(slot==null?-1:slot),phase:"lauf",timer:setInterval(_blzTick,1000)};
  try{if(typeof requestWakeLock==="function")requestWakeLock();}catch(e){}
  _blzTimerRender();
}
function _blzTick(){
  if(!_blzT||_blzT.paused||_blzT.phase!=="lauf")return;
  _blzT.left--;
  if(_blzT.left>0&&typeof uhrRest==="function")uhrRest(_blzT.left,"in dieser Runde");   // v975
  if(_blzT.left<=0)blzAbpfiff();
  else _blzTimerRender();
}
// Abpfiff (automatisch bei 0:00 oder per Knopf): Pfiff + Wechsel zur Ergebnis-Eingabe
function blzAbpfiff(){
  if(!_blzT)return;
  try{if(typeof stTimerWhistle==="function")stTimerWhistle();}catch(e){}
  if(_blzT.timer){clearInterval(_blzT.timer);_blzT.timer=null;}
  _blzT.left=0;_blzT.phase="ergebnis";
  _blzTimerRender();
}
// Große Stepper direkt im Vollbild – schreibt in den Plan, Punktetafel rechnet live mit
function blzTorOv(mi,seite,delta){
  const p=BLZ&&BLZ.plan[mi]; if(!p||p.a==null)return;
  p[seite]=Math.max(0,(p[seite]==null?0:p[seite])+delta);
  const andere=seite==="ta"?"tb":"ta"; if(p[andere]==null)p[andere]=0;
  blzSave();blzRender();_blzTimerRender();
}
function _blzTimerRender(){
  const ov=document.getElementById("blz-timer");if(!ov||!_blzT)return;
  if(_blzT.phase==="ergebnis"){
    const spiele=BLZ.plan.map((p,mi)=>({p,mi})).filter(x=>x.p.slot===_blzT.slot&&x.p.a!=null);
    const step=(mi,seite,wert)=>`<span style="display:inline-flex;align-items:center;gap:4px">
        <button onclick="blzTorOv(${mi},'${seite}',-1)" aria-label="Tor zurücknehmen" style="min-width:52px;min-height:52px;border:1px solid #334155;border-radius:12px;background:#1e293b;color:#fff;font-size:var(--s-teil);cursor:pointer">−</button>
        <b style="min-width:38px;text-align:center;font-size:30px;font-variant-numeric:tabular-nums">${wert==null?0:wert}</b>
        <button onclick="blzTorOv(${mi},'${seite}',1)" aria-label="Tor" style="min-width:52px;min-height:52px;border:1px solid #334155;border-radius:12px;background:#1e293b;color:#fff;font-size:var(--s-teil);cursor:pointer">+</button>
      </span>`;
    ov.innerHTML=`<div style="max-width:520px;margin:0 auto">
      <div style="font-size:26px;font-weight:900;margin:8px 0 2px">⏱️ Abpfiff${(BLZ&&BLZ.felder>1)?" – alle Felder":""}!</div>
      <div style="font-size:var(--s-text);opacity:.75;margin-bottom:14px">Ergebnisse eintragen – dann weiter zum nächsten Fenster.</div>
      ${spiele.length?spiele.map(x=>`<div style="background:#111c33;border-radius:16px;padding:14px;margin-bottom:12px">
        <div style="font-size:var(--s-karte);font-weight:800;margin-bottom:10px">${(BLZ.felder>1)?`<span style="font-size:var(--s-klein);font-weight:800;background:#334155;border-radius:8px;padding:2px 8px;margin-right:6px">Feld ${x.p.feld||1}</span>`:""}${esc(BLZ.teams[x.p.a].name)} <span style="opacity:.5">vs</span> ${esc(BLZ.teams[x.p.b].name)}</div>
        <div style="display:flex;align-items:center;justify-content:center;gap:14px">${step(x.mi,"ta",x.p.ta)}<span style="font-size:var(--s-seite);font-weight:900">:</span>${step(x.mi,"tb",x.p.tb)}</div>
      </div>`).join(""):'<div style="font-size:var(--s-karte);opacity:.75;padding:20px 0">Für dieses Fenster stehen die Teams noch nicht fest.</div>'}
      <button onclick="blzTimerStop()" style="width:100%;min-height:54px;border:none;border-radius:14px;background:#15803d;color:#fff;font-size:var(--s-karte);font-weight:900;font-family:inherit;cursor:pointer;margin-top:4px">✅ Fenster abschließen</button>
    </div>`;
    return;
  }
  const mm=Math.floor(_blzT.left/60),ss=_blzT.left%60;
  ov.innerHTML=`<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:90vh">
    <div style="font-size:var(--s-karte);opacity:.7">🏆 Trainingsturnier${(BLZ&&BLZ.felder>1)?" · "+BLZ.felder+" Felder":""}</div>
    <div style="font-size:88px;font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:2px">${mm+":"+(ss<10?"0":"")+ss}</div>
    <div style="display:flex;gap:10px;margin-top:24px">
      <button onclick="_blzT.paused=!_blzT.paused;_blzTimerRender()" style="padding:14px 24px;border:none;border-radius:12px;background:#334155;color:#fff;font-size:var(--s-karte);font-weight:800;font-family:inherit;cursor:pointer">${_blzT.paused?"▶ Weiter":"⏸ Pause"}</button>
      <button onclick="blzAbpfiff()" style="padding:14px 24px;border:none;border-radius:12px;background:#15803d;color:#fff;font-size:var(--s-karte);font-weight:800;font-family:inherit;cursor:pointer">⏹ Abpfiff &amp; Ergebnisse</button>
    </div>
  </div>`;
}
function blzTimerStop(){
  if(_blzT&&_blzT.timer)clearInterval(_blzT.timer);
  _blzT=null;
  document.getElementById("blz-timer")?.remove();
  try{if(typeof releaseWakeLock==="function")releaseWakeLock();}catch(e){}
  blzRender(); // Live-Ansicht springt aufs nächste Fenster (Markierung + Timer-Knopf)
}


/* ═══════════════════════════════════
   M2/M3: HEIMTURNIER – wir richten selbst aus. Teams direkt aus der Gegner-DB (Vereine
   dürfen mehrere Mannschaften stellen → automatische „2"/„3"-Nummerierung), 2–4 Gruppen
   je nach Meldezahl, 1–4 Felder parallel, Spielform (FUNiño, 4+1, 5+1 …) mit hinterlegtem,
   anpassbarem Regelwerk. Der Plan geht per öffentlichem Link (?turnier=<slug>) ohne Login
   an die Gast-Trainer – er enthält NUR Teamnamen, nie Kindernamen.
   Formate: Liga (jeder gegen jeden), Gruppen + Finalrunde, Festival (keine Tabelle).
═══════════════════════════════════ */
let _HT=null;
/* v499 PO: „Können wir die URL für den externen Link umbenennen, so dass ein Bezug zum Turnier
   drinsteht?" Die Kennung war eine Zufallsfolge – jetzt spricht sie: „kinderfestival-12-09".
   Kollidiert sie mit einer bestehenden, haengt eine Zahl an. Bestehende Turniere behalten ihre
   alte Kennung, damit schon verschickte Links weiter funktionieren. */
function _htSlug(name,datum){
  const roh=String(name||"").toLowerCase()
    .replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40);
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(datum||""));
  const tag=m?`${m[3]}-${m[2]}`:"";
  return [roh||"turnier",tag].filter(Boolean).join("-");
}
/* Frei ist die Kennung, wenn sie noch niemand hat – sonst „…-2", „…-3". */
async function _htSlugFrei(basis){
  let vorhanden=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/heimturnier?slug=like.${encodeURIComponent(basis+"*")}&select=slug`,{headers:sbAuthHeaders()});
    if(r.ok)vorhanden=((await r.json())||[]).map(x=>x.slug);}catch(e){}
  if(!vorhanden.includes(basis))return basis;
  for(let i=2;i<50;i++){ if(!vorhanden.includes(basis+"-"+i))return basis+"-"+i; }
  return basis+"-"+Math.random().toString(36).slice(2,6);
}
/* v915 (Charles 20.11., Bild: „WhatsApp-Link immer noch mit schlechtem Bild“): WhatsApp merkt sich die Vorschau
   je Adresse und holt sie für denselben Link nicht neu – ein neues Bild kommt nur über eine neue Adresse an.
   Jeder Spielplan-Link (Teilen, WhatsApp, QR, Ergebnis-Link) trägt deshalb den Stand des Vorschaubildes; die Seite beachtet den Zusatz nicht.
   Wer og-vorschau-N.jpg erneuert, zählt HT_VORSCHAU mit. */
const HT_VORSCHAU="2";
function _htUrl(slug){ return appRoot()+"?turnier="+encodeURIComponent(slug)+"&v="+HT_VORSCHAU; }
const HT_FORMATE={liga:"Liga – jeder gegen jeden",gruppen:"Gruppen + Finalrunde",festival:"Festival – alle spielen, keine Tabelle"};
const HT_SPIELFORM={funino:"FUNiño (3 gegen 3)",f3:"3+1",f4:"4+1",f5:"5+1",f6:"6+1",f7:"7 gegen 7",frei:"eigene Spielform"};
/* Regel-Vorlagen je Spielform – bewusst als VORLAGE beschriftet, der Trainer passt sie an
   die eigene Ausschreibung/Kreis-Vorgaben an (die Details sind regional unterschiedlich). */
const HT_REGELN={
  funino:"FUNiño – 3 gegen 3 (Vorlage, bitte an eure Ausschreibung anpassen)\n• 3 gegen 3 auf vier Minitore, ohne Torwart\n• Tore zählen nur aus der Schusszone vor den Toren\n• Eindribbeln oder einpassen statt Einwurf, Ecke und Abstoß – wer eindribbelt, darf selbst direkt aufs Tor schießen\n• Nach einem Tor: eindribbeln von der Torauslinie, kein Gegenspieler in der Schusszone\n• Gegner mindestens 3 m Abstand\n• Nach jedem Tor und in festen Abständen wird gewechselt – alle spielen gleich viel\n• Ohne Schiedsrichter: die Kinder entscheiden selbst, die Trainer begleiten\n• Fair-Play-Regel: Zuschauer feuern an, coachen nicht",
  f4:"4+1 (Vorlage, bitte an eure Ausschreibung anpassen)\n• 4 Feldspieler + Torwart, fliegender Wechsel\n• Kein Abseits\n• Seitenaus: eindribbeln oder einpassen – wer eindribbelt, darf selbst direkt aufs Tor schießen\n• Nach einem Tor und im Toraus: von der Torauslinie eindribbeln oder einpassen\n• Tore nur aus der gegnerischen Hälfte\n• Gegner mindestens 3 m Abstand\n• Torwart spielt mit: Eröffnung flach, ohne Abschlag · Rückpass ohne Hände\n• Fair-Play-Liga: ohne Schiedsrichter, die Trainer begleiten das Spiel\n• Zuschauerzone mit Abstand zum Spielfeld – anfeuern ja, coachen nein",
  f5:"5+1 (Vorlage, bitte an eure Ausschreibung anpassen)\n• 5 Feldspieler + Torwart, fliegender Wechsel\n• Kein Abseits\n• Einwurf oder Eindribbeln (je nach Ausschreibung)\n• Freistöße indirekt, Gegner mindestens 3 m Abstand\n• Fair-Play-Liga: ohne Schiedsrichter, die Trainer begleiten das Spiel\n• Zuschauerzone mit Abstand zum Spielfeld – anfeuern ja, coachen nein",
  f6:"6+1 (Vorlage, bitte an eure Ausschreibung anpassen)\n• 6 Feldspieler + Torwart, fliegender Wechsel\n• Kein Abseits\n• Einwurf regulär\n• Freistöße indirekt, Gegner mindestens 3 m Abstand\n• Spielbegleiter statt Schiedsrichter (je nach Ausschreibung)",
  f7:"7 gegen 7 (Vorlage, bitte an eure Ausschreibung anpassen)\n• 6 Feldspieler + Torwart, fliegender Wechsel\n• Abseits je nach Kreis-Ausschreibung\n• Einwurf regulär, Freistöße nach Ausschreibung\n• Schiedsrichter oder Spielbegleiter je nach Turnierordnung",
  frei:"Eigene Spielform – Regeln hier eintragen."
};
const HT_INFOS_VORLAGE="⏰ Bitte 30 Minuten vor dem ersten Spiel da sein\n⚽ Bitte bringt zum Aufwärmen eure eigenen Bälle mit\n☕ Kaffee und Brötchen stehen bereit\n🧑‍⚖️ Kein Schiedsrichter: die Kinder klären selbst, die Trainer helfen nur, wenn es hakt";
const HT_GRLABEL=["A","B","C","D"];
// Platzhalter der Finalrunde lesbar machen ("A1" = Erster Gruppe A, "S|Halbfinale 1" = Sieger HF 1 …)
function _htName(v,teams){
  if(typeof v==="number")return teams[v]||"?";
  const s=String(v);
  let m=/^([A-D])(\d+)$/.exec(s); if(m)return `${m[2]}. Gruppe ${m[1]}`;
  m=/^S\|(.+)$/.exec(s); if(m)return "Sieger "+m[1];
  m=/^V\|(.+)$/.exec(s); if(m)return "Verlierer "+m[1];
  if(s==="GS1")return "Bester Gruppensieger";
  if(s==="GS2")return "Zweitbester Gruppensieger";
  if(s==="GS3")return "Drittbester Gruppensieger";
  if(s==="GZ1")return "Bester Gruppenzweiter";
  return s;
}
// Gruppen-Einteilung: Teamliste in <gruppen> Blöcke (Reihenfolge bestimmt der Trainer)
function _htGruppenN(row){
  const n=(row.teams||[]).length, g=Math.min(4,Math.max(2,Number((row.config||{}).gruppen)||2));
  const out=[]; const basis=Math.floor(n/g); let rest=n%g, start=0;
  for(let i=0;i<g;i++){const groesse=basis+(i<rest?1:0);out.push([...Array(groesse).keys()].map(x=>x+start));start+=groesse;}
  return out;
}
function _htGrVorschlag(n){ if(n>=12&&n%4===0)return 4; if(n>=9&&n%3===0)return 3; if(n>=13)return 4; if(n>=10)return 3; return 2; }
/* Spielplan-Generator: Begegnungen je Format, dann Zeitfenster füllen (bis zu <felder>
   Spiele parallel, kein Team doppelt im selben Fenster). Finalrunde startet erst nach den
   Gruppenspielen (+ Puffer); Finale/Platz 3 nach den Halbfinals; das Finale spielt allein. */
function _htGen(teams,cfg){
  const n=teams.length;
  let ms=[];
  if(cfg.format==="gruppen"&&n>=4){
    const gruppen=_htGruppenN({teams,config:cfg});
    const rr=gruppen.map((idxs,g)=>_blzRR(idxs.length).map(([x,y])=>({a:idxs[x],b:idxs[y],phase:"Gruppe "+HT_GRLABEL[g]})));
    const max=Math.max(...rr.map(r=>r.length));           // Gruppen abwechselnd = faire Pausen
    for(let i=0;i<max;i++)rr.forEach(r=>{if(r[i])ms.push(r[i]);});
    if(gruppen.length===2){
      const plaetze=Math.min(gruppen[0].length,gruppen[1].length);
      for(let r=plaetze-1;r>=0;r--)ms.push({a:"A"+(r+1),b:"B"+(r+1),phase:r===0?"Finale":"Spiel um Platz "+(2*r+1)});
    }else if(gruppen.length===3){
      ms.push({a:"GS3",b:"GZ1",phase:"Spiel um Platz 3"});
      ms.push({a:"GS1",b:"GS2",phase:"Finale"});
    }else{
      ms.push({a:"A1",b:"C1",phase:"Halbfinale 1"});
      ms.push({a:"B1",b:"D1",phase:"Halbfinale 2"});
      ms.push({a:"V|Halbfinale 1",b:"V|Halbfinale 2",phase:"Spiel um Platz 3"});
      ms.push({a:"S|Halbfinale 1",b:"S|Halbfinale 2",phase:"Finale"});
    }
  }else{
    ms=_blzRR(n).map(([a,b])=>({a,b,phase:cfg.format==="festival"?"Festival":"Runde"}));
  }
  const felder=Math.min(4,Math.max(1,Number(cfg.felder)||1)), dauer=Math.max(1,Number(cfg.spieldauer)||10), pause=Math.max(0,Number(cfg.pause)||0), puffer=Math.max(0,Number(cfg.puffer)||0);
  const [sh,sm]=(cfg.start||"10:00").split(":").map(Number);
  let slot=0, extra=0; const done=[]; const queue=ms.slice();
  while(queue.length&&slot<300){
    const belegt=new Set(); let f=1, slotGruppe=false, slotHF=false;
    for(let i=0;i<queue.length&&f<=felder;){
      const m=queue[i], finale=m.phase==="Finale", platzh=typeof m.a==="string";
      const gruppenOffen=queue.some(q=>typeof q.a==="number"&&/^(Gruppe|Runde|Festival)/.test(q.phase));
      const hfOffen=queue.some(q=>/^Halbfinale/.test(q.phase))||slotHF;
      // Finalrunde nie im selben Fenster wie ein Gruppenspiel; Finale/Platz 3 erst NACH den Halbfinals
      const wartet=platzh&&(gruppenOffen||slotGruppe||(/^[SV]\|/.test(String(m.a))&&hfOffen));
      if(!belegt.has(String(m.a))&&!belegt.has(String(m.b))&&!wartet&&(!finale||(f===1&&!belegt.size))){
        if(platzh&&!extra)extra=puffer;                    // Verschnaufpause vor der Finalrunde
        const t=sh*60+sm+slot*(dauer+pause)+extra;
        m.zeit=String(Math.floor(t/60)%24).padStart(2,"0")+":"+String(t%60).padStart(2,"0");
        m.feld=f++; belegt.add(String(m.a)); belegt.add(String(m.b));
        if(typeof m.a==="number")slotGruppe=true;
        if(/^Halbfinale/.test(m.phase))slotHF=true;
        done.push(m); queue.splice(i,1);
        if(finale)break;
      }else i++;
    }
    slot++;
  }
  /* v923: Gruppen- und Runden-Spiele gleich oft auf jedem Feld; das Finale bleibt auf Feld 1 */
  return feldAusgleich(done,felder,{zeitscheibe:x=>x.zeit,fest:x=>x.phase==="Finale"}).map(m=>({...m,ta:null,tb:null}));
}
// Tabelle über eine Teilmenge des Plans (nur echte Team-Indizes, nur mit Ergebnis).
// v897: zaehlt (optional) wählt die Spiele – die öffentliche Seite und der Monitor zählen nur
// abgeschlossene (_htpFertig); Trainer-Ansicht und htFinalsFill rufen ohne und bleiben, wie sie sind.
function _htTabelle(plan,idxs,teams,zaehlt){
  const t={}; idxs.forEach(i=>t[i]={i,name:teams[i],pkt:0,tore:0,geg:0,sp:0});
  plan.forEach(p=>{
    if(typeof p.a!=="number"||typeof p.b!=="number"||p.ta==null||p.tb==null)return;
    if(zaehlt&&!zaehlt(p))return;
    if(!t[p.a]||!t[p.b])return;
    const A=t[p.a],B=t[p.b];A.sp++;B.sp++;A.tore+=p.ta;A.geg+=p.tb;B.tore+=p.tb;B.geg+=p.ta;
    if(p.ta>p.tb)A.pkt+=3;else if(p.ta<p.tb)B.pkt+=3;else{A.pkt++;B.pkt++;}
  });
  return Object.values(t).sort((a,b)=>b.pkt-a.pkt||(b.tore-b.geg)-(a.tore-a.geg)||b.tore-a.tore);
}
/* v476: mit Datum aufgerufen (aus der Anwesenheit eines Heimturnier-Termins) oeffnet sich
   das Turnier dieses Tages direkt – oder das Anlege-Formular steht schon mit Datum und Namen. */
async function htOpen(datum,name,anlass){
  _htAnlass=anlass||"";
  document.getElementById("hturnier-modal")?.remove();
  const m=document.createElement("div");m.id="hturnier-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Heimturnier");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("hturnier-modal","🏆",_htAnlass==="heimspiel"?"Heimspiel bei uns":"Heimturnier","Wir richten aus – Spielplan erstellen und per Link an Trainer und Eltern","#b45309")}
    <div id="ht-body"><div style="font-size:var(--s-text);color:var(--text3)">Lade…</div></div>
  </div>`;
  document.body.appendChild(m);
  const rows=await htListe();
  if(datum){
    const vorhanden=(rows||[]).find(t=>String(t.datum||"")===String(datum));
    if(vorhanden){ htEdit(vorhanden.id); return; }
    const d=document.getElementById("ht-datum"), n=document.getElementById("ht-name");
    if(d)d.value=datum;
    const tag=new Date(datum+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
    if(n&&!n.value)n.value=(String(name||"").replace(/\s*·\s*Heim\s*$/i,"").trim())||(_htAnlass==="heimspiel"?("Heimspiel "+tag):("Kinderfestival "+tag));
  }
}
async function htListe(){
  _HT=null;
  const el=document.getElementById("ht-body"); if(!el)return;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/heimturnier?select=id,slug,name,datum,teams,aktiv,config&order=created_at.desc&limit=10`,{headers:sbAuthHeaders()});if(!sbCheck401(r)&&r.ok)rows=(await r.json())||[];}catch(e){}
  const fld="box-sizing:border-box;padding:9px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)";
  el.innerHTML=`
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:6px">
      <input id="ht-name" placeholder="Name, z. B. Kinderfestival September" style="${fld}">
      <div style="display:flex;gap:8px"><input id="ht-datum" type="date" style="${fld};flex:1"><button class="btn btn-p btn-sm" onclick="htNeu(this)"><i class="ti ti-plus"></i>Anlegen</button></div>
    </div>
    <div style="font-weight:800;font-size:var(--s-text);margin:12px 0 6px">Unsere Turniere</div>
    ${rows.length?rows.map(t=>`<div style="display:flex;align-items:center;gap:8px;border:var(--border-s);border-left:4px solid #b45309;border-radius:12px;padding:10px 12px;margin-bottom:8px">
        <div style="flex:1;min-width:0"><div style="font-size:var(--s-text);font-weight:800">${esc(t.name)}</div>
        <div style="font-size:var(--s-klein);color:var(--text2)">${t.datum?new Date(t.datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit",year:"numeric"})+" · ":""}${(t.teams||[]).length} Teams${((t.config||{}).anlass==="heimspiel")?" · ⚽ Heimspiel":((t.config||{}).art==="festival")?" · 🏟️ Festival":""}</div></div>
        <button class="btn btn-sm btn-p" onclick="htEdit(${t.id})">Öffnen</button>
      </div>`).join(""):'<div style="font-size:var(--s-text);color:var(--text3)">Noch kein Heimturnier angelegt.</div>'}`;
  return rows;
}
async function htNeu(btn){
  const name=(document.getElementById("ht-name")?.value||"").trim();
  const datum=document.getElementById("ht-datum")?.value||null;
  if(!name){toast("Bitte einen Turniernamen eingeben","err");return;}
  if(btn)btn.disabled=true;
  try{
    /* v484: Neu angelegt wird immer ein FESTIVAL – der Fall, den wir wirklich ausrichten
       (2–3 Gastvereine, eine Stunde, gemischte Felder). Die alten Turniere mit Gruppen und
       Finalrunde bleiben lesbar und editierbar, es entstehen nur keine neuen mehr. */
    /* v486: Beginn aus der Uhrzeit des Termins (sonst 10:15), unsere Kinder und Teams aus
       „Teams festlegen" – da sind sie schon erfasst (PO). */
    let start=FST_START, termin=null;
    if(datum){ try{const r=await fetch(`${SB_URL}/rest/v1/termine?datum=eq.${encodeURIComponent(datum)}&typ=in.(spiel,turnier)&select=uhrzeit,typ,gegner&limit=1`,{headers:sbAuthHeaders()});if(r.ok){termin=((await r.json())||[])[0]||null;if(termin&&termin.uhrzeit)start=String(termin.uhrzeit).slice(0,5);}}catch(e){} }
    /* v490: Beim Heimspiel steht der Gegner schon im Termin – er kommt als zweiter Verein
       gleich mit hinein, mit so vielen Teams wie wir. Kinderzahl trägt der Trainer nach. */
    const anlass=(_htAnlass==="heimspiel"||(termin&&termin.typ==="spiel"))?"heimspiel":"festival";
    const ein=datum?await fstEinteilungLaden(datum):null;
    const adler={name:"SV Adler Dellbrück",kinder:ein&&ein.dabei?ein.dabei:14,teams:ein&&ein.dabei?(ein.teams||fstTeamsVorschlag(ein.dabei,FST_STANDARD_FELDER)):2};
    const vereine=[adler];
    if(termin&&termin.gegner)vereine.push({name:termin.gegner,kinder:0,teams:adler.teams});
    const body={slug:await _htSlugFrei(_htSlug(name,datum)),name,datum,ort:(typeof VEREIN_ADRESSE!=="undefined"?VEREIN_ADRESSE:"Thurner Kamp 97, 51069 Köln"),
      edit_code:Math.random().toString(36).slice(2,8),   // v488: Gast-Trainer tragen Ergebnisse ueber den Link ein
      config:{art:"festival",format:"festival",ergebnisse:false,anlass,start,dauer:60,spieldauer:8,wechsel:FST_PAUSE,
        felder:FST_STANDARD_FELDER.slice(),
        vereine,
        infos:HT_INFOS_VORLAGE},
      teams:fstTeamsBauen(vereine).map(t=>t.name)};
    const r=await fetch(`${SB_URL}/rest/v1/heimturnier?select=id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'return=representation'},body:JSON.stringify(body)});   // v707: edit_code nicht zurücklesen
    if(sbCheck401(r))return;
    if(!r.ok){toast(sbDeniedMsg(r,"Konnte nicht anlegen"),"err");return;}
    const row=(await r.json())[0];
    toast(anlass==="heimspiel"?"⚽ Heimspiel angelegt":"🏆 Festival angelegt");
    htEdit(row.id);
  }catch(e){toast("Netzwerkfehler","err");}
  finally{if(btn)btn.disabled=false;}
}
async function htEdit(id){
  const el=document.getElementById("ht-body"); if(!el)return;
  el.innerHTML='<div style="font-size:var(--s-text);color:var(--text3)">Lade…</div>';
  try{const r=await fetch(`${SB_URL}/rest/v1/heimturnier?id=eq.${id}&select=id,slug,name,datum,ort,config,teams,plan,aktiv,created_at,updated_at`,{headers:sbAuthHeaders()});if(r.ok)_HT=((await r.json())||[])[0]||null;}catch(e){}
  /* v707: Den Schreib-Code (Helfer-Link) dürfen nur Trainer lesen – über heimturnier_code(); vorher
     konnte jedes angemeldete Elternteil ihn per REST abfragen und damit Ergebnisse eintragen. */
  if(_HT){try{const c=await fetch(`${SB_URL}/rest/v1/rpc/heimturnier_code`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_id:_HT.id})});if(c.ok){const v=await c.json();if(v)_HT.edit_code=v;}}catch(e){}}
  if(!_HT){el.innerHTML='<div style="font-size:var(--s-text);color:var(--text3)">Nicht gefunden.</div>';return;}
  // v615: Turniere von vor den Wappen bekommen sie beim ersten Öffnen – still, ohne Meldung
  if(_HT.config&&!_HT.config.wappen){ const c=await _htWappenErgaenzen(_HT.config,_HT.teams);
    if(Object.keys(c.wappen).length)await htPatch({config:c}); }
  // Gegner-DB einmal laden – daraus werden die Schnellwahl-Chips
  if(!window._htGegner){
    try{const r=await fetch(`${SB_URL}/rest/v1/gegner?select=name&order=name.asc&limit=60`,{headers:sbAuthHeaders()});if(r.ok)window._htGegner=((await r.json())||[]).map(g=>g.name);}catch(e){}
    if(!window._htGegner)window._htGegner=[];
  }
  if(fstIst(_HT)){
    /* v487 PO: „Die Infos sind nicht vollstaendig … Start immer 10:15 und mit allen 4 Plaetzen."
       Die Vorgaben galten nur fuer neu angelegte Festivals; ein bestehendes trug den alten
       Stand. Beim Oeffnen ziehen wir die Standards nach – nur dort, wo noch der alte Standard
       steht, nie ueber eine bewusste Aenderung des Trainers hinweg. */
    const nz=fstStandardNachziehen(_HT);
    if(nz.geaendert&&await htPatch({config:nz.config}))toast("Standard nachgezogen: "+nz.was.join(", "));
    fstRender();
  } else htRender();   // v484: Festival hat eine eigene, schlanke Oberflaeche
}
function fstStandardNachziehen(row){
  const cfg={...((row&&row.config)||{})}, was=[];
  const plan=(row&&row.plan)||[];
  const infos=String(cfg.infos||"");
  if(!/Bälle/.test(infos)){
    const z=infos?infos.split("\n"):[];
    z.splice(z.length&&/^⏰/.test(z[0])?1:0,0,"⚽ Bitte bringt zum Aufwärmen eure eigenen Bälle mit");
    cfg.infos=z.join("\n"); was.push("Bälle-Hinweis");
  }
  if(!plan.length){   // mit fertigem Plan haengen Zeiten und Felder am Plan – dann nichts anfassen
    if(!cfg.start||cfg.start==="10:00"){ cfg.start=FST_START; was.push("Beginn 10:15"); }
    if(cfg.wechsel==null||cfg.wechsel===2){ cfg.wechsel=FST_PAUSE; was.push("Trinkpause 5 Min."); }
    const f=cfg.felder||[];
    const alterStandard=f.length===3&&f.every((x,i)=>!x.name&&(x.form||"funino")===["f4","funino","funino"][i]);
    if(!f.length||alterStandard){ cfg.felder=FST_STANDARD_FELDER.slice(); was.push("alle 4 Felder"); }
  }
  return {config:cfg,geaendert:was.length>0,was};
}
/* v615 PO: „Wenn wir das Kinderfestival planen über einen externen Link, wäre es super, wenn wir
   dort die Vereinslogos der jeweiligen Mannschaften auch hinterlegen aus der Gegnerdatenbank."
   Die öffentliche Seite liest ohne Anmeldung – die Tabelle `gegner` ist für sie gesperrt. Die
   Wappen-Adressen (öffentlicher Storage-Bucket, v601) wandern deshalb beim Speichern als
   Schnappschuss in `config.wappen` {Vereinsname: URL}; die Turnierzeile ist ohnehin öffentlich.
   Kein Wappen in der Datenbank → kein Eintrag, die Seite zeigt dann nur den Namen. */
async function _htWappenDB(){
  if(window._htWappenListe)return window._htWappenListe;
  let l=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/gegner?select=name,wappen_url&wappen_url=not.is.null`,{headers:sbAuthHeaders()});if(r.ok)l=(await r.json())||[];}catch(e){}
  return (window._htWappenListe=l.filter(g=>g&&g.name&&/^https:\/\//.test(g.wappen_url||"")));
}
function _htVereinVonTeam(name){ return String(name||"").replace(/\s+\d+$/,"").trim(); }   // „Holweide 2" → „Holweide"
/* Im Festival steht der Verein oft kürzer als in der Gegner-Datenbank: „Roland West" ist
   „DJK Roland Köln-West", „Wahn Grengel" ist „SpVg Wahn-Grengel". Verglichen werden deshalb
   die Namensteile ohne Vereinskürzel, Bindestriche und „Köln"; alle Teile des kürzeren Namens
   müssen im längeren stecken. Passen zwei Vereine gleich gut („Chorweiler"), gibt es lieber
   kein Wappen als ein falsches. */
const HT_KUERZEL=/^(sv|sc|fc|tus|vfl|vfb|djk|sg|tsv|spvg|spvgg|rsv|ssv|bsv|fsv|cfr|1)$/;
/* v907: „SC SW Köln U9 I“ fand „SC Schwarz-Weiß Köln“ nicht – die Farbkürzel (SW, RW, BW, GW …) werden zu den
   ausgeschriebenen Farben, und Mannschaftszusätze (U9, U10, I, II, III, IV, 1., 2.) zählen nicht zum Vereinsnamen. */
const HT_FARBKUERZEL={sw:"schwarz weiss",rw:"rot weiss",bw:"blau weiss",gw:"gruen weiss",ws:"weiss schwarz",rs:"rot schwarz",gb:"gelb blau"};
const HT_MANNSCHAFT=/^(u\d{1,2}|i|ii|iii|iv|\d)$/;
function _htNamensteile(n){
  return String(n||"").toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss")
    .replace(/[^a-z0-9]+/g," ").trim().split(" ").flatMap(t=>(HT_FARBKUERZEL[t]||t).split(" "))
    .filter(t=>t&&!HT_KUERZEL.test(t)&&!HT_MANNSCHAFT.test(t)&&t!=="koeln"&&t!=="e"&&t!=="v");
}
function _htWappenFinden(liste,name){
  const n=_htNamensteile(name); if(!n.length)return null;
  const gleich=liste.filter(x=>_htNamensteile(x.name).join(" ")===n.join(" "));
  if(gleich.length===1)return gleich[0].wappen_url;
  const passt=liste.filter(x=>{ const g=_htNamensteile(x.name); if(!g.length)return false;
    const [kurz,lang]=g.length<=n.length?[g,n]:[n,g]; return kurz.every(t=>lang.includes(t)); });
  return passt.length===1?passt[0].wappen_url:null;
}
async function _htWappenErgaenzen(config,teams){
  const cfg={...(config||{})};
  const namen=fstIst({config:cfg})
    ?(cfg.vereine||[]).map(v=>String(v.name||"").trim())
    :(teams||[]).map(_htVereinVonTeam);
  const liste=await _htWappenDB(), alt=cfg.wappen||{}, neu={};
  [...new Set(namen.filter(Boolean))].forEach(n=>{
    if(/adler/i.test(n)&&/dellbr/i.test(n)){ neu[n]="logo.png"; return; }   // unser eigenes Wappen liegt im Repo
    const url=_htWappenFinden(liste,n)||alt[n]; if(url)neu[n]=url;
  });
  cfg.wappen=neu;
  return cfg;
}
async function htPatch(fields){
  if(!_HT)return false;
  if(fields&&fields.config)fields={...fields,config:await _htWappenErgaenzen(fields.config,fields.teams||_HT.teams)};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/heimturnier?id=eq.${_HT.id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({...fields,updated_at:new Date().toISOString()})});
    if(!r.ok&&r.status!==204){toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");return false;}
    Object.assign(_HT,fields);
    return true;
  }catch(e){toast("Netzwerkfehler","err");return false;}
}
function htRender(){
  const el=document.getElementById("ht-body"); if(!el||!_HT)return;
  const cfg=_HT.config||{}, teams=_HT.teams||[], plan=_HT.plan||[];
  const fld="box-sizing:border-box;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)";
  const istGruppen=cfg.format==="gruppen";
  const gruppen=istGruppen?_htGruppenN(_HT):null;
  const grVon=i=>{if(!gruppen)return "";const g=gruppen.findIndex(idxs=>idxs.indexOf(i)>=0);return g>=0?HT_GRLABEL[g]:"";};
  const teamZeile=(name,i)=>`<div style="display:flex;align-items:center;gap:6px;padding:2px 0">
      ${istGruppen?`<span style="font-size:var(--s-klein);font-weight:800;color:#b45309;width:18px">${grVon(i)}</span>`:""}
      <span style="flex:1;font-size:var(--s-text)">${esc(name)}</span>
      ${i>0?`<button class="btn btn-sm" onclick="htTeamHoch(${i})" aria-label="nach oben" style="min-width:44px;min-height:44px;margin:-8px 0;justify-content:center"><i class="ti ti-arrow-up"></i></button>`:'<span style="min-width:44px"></span>'}
      <button class="btn btn-sm btn-d" onclick="htTeamWeg(${i})" aria-label="Team entfernen" style="min-width:44px;min-height:44px;margin:-8px 0;justify-content:center"><i class="ti ti-trash"></i></button>
    </div>`;
  // Schnellwahl aus der Gegner-DB: Tippen fügt hinzu; nochmal tippen = zweite Mannschaft („… 2")
  const dbChips=(window._htGegner||[]).length?`<div style="font-size:var(--s-klein);color:var(--text2);margin:6px 0 4px">Aus der Gegner-Datenbank (nochmal tippen = 2. Mannschaft):</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${(window._htGegner||[]).map(g=>`<button class="btn btn-sm" onclick="htTeamAusDB('${jsq(g)}')" style="min-height:44px;font-size:var(--s-text)">${esc(g)}</button>`).join("")}</div>`:"";
  // Spielplan-Zeilen mit Ergebnis-Steppern (Platzhalter erst nach „Finalrunde füllen" spielbar)
  const spielZeile=(p,mi)=>{
    const echt=typeof p.a==="number"&&typeof p.b==="number";
    const step=(seite,wert)=>`<span style="display:inline-flex;align-items:center;gap:2px">
      <button class="btn btn-sm" onclick="htTor(${mi},'${seite}',-1)" aria-label="Tor zurücknehmen" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-karte)">−</button>
      <b style="min-width:24px;text-align:center;font-size:var(--s-karte)">${wert==null?"–":wert}</b>
      <button class="btn btn-sm" onclick="htTor(${mi},'${seite}',1)" aria-label="Tor" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-karte)">+</button>
    </span>`;
    return `<div style="border:var(--border-s);border-radius:12px;padding:8px 10px;margin-bottom:8px;${p.ta!=null?"opacity:.78;":""}">
      <div style="font-size:var(--s-klein);color:var(--text2);display:flex;gap:8px"><b>${esc(p.zeit||"")}</b><span>Feld ${p.feld||1}</span><span style="margin-left:auto;color:#b45309;font-weight:700">${esc(p.phase||"")}</span></div>
      <div style="font-size:var(--s-text);font-weight:800;margin-top:2px">${esc(_htName(p.a,teams))} <span style="color:var(--text3);font-weight:400">vs</span> ${esc(_htName(p.b,teams))}</div>
      ${echt?`<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-top:6px">${step("ta",p.ta)}<span style="font-weight:900">:</span>${step("tb",p.tb)}</div>`:'<div style="font-size:var(--s-klein);color:var(--text3);margin-top:4px">Wird über „Finalrunde füllen" besetzt.</div>'}
    </div>`;
  };
  // Tabellen (Festival: bewusst keine)
  let tabellen="";
  if(plan.length&&cfg.format!=="festival"){
    const blocks=istGruppen
      ?_htGruppenN(_HT).map((idxs,g)=>["Gruppe "+HT_GRLABEL[g],idxs])
      :[["Tabelle",teams.map((_,i)=>i)]];
    tabellen=blocks.map(([titel,idxs])=>`<div style="font-weight:800;font-size:var(--s-text);margin:10px 0 2px">📊 ${titel}</div>`
      +_htTabelle(plan,idxs,teams).map((z,pl)=>`<div style="display:flex;align-items:center;gap:8px;font-size:var(--s-text);padding:2px 0">
        <span style="width:20px">${pl+1}.</span><span style="flex:1">${esc(z.name)}</span>
        <span style="font-size:var(--s-klein);color:var(--text3)">${z.tore}:${z.geg}</span><b style="min-width:22px;text-align:right">${z.pkt}</b>
      </div>`).join("")).join("");
  }
  const url=_htUrl(_HT.slug);
  const finalsOffen=istGruppen&&plan.some(p=>typeof p.a==="string");
  const vorschlag=_htGrVorschlag(teams.length);
  el.innerHTML=`
    <button class="btn btn-sm" style="margin-bottom:10px" onclick="htListe()"><i class="ti ti-arrow-left"></i>Alle Turniere</button>
    <div style="font-size:var(--s-karte);font-weight:900;margin-bottom:8px">${esc(_HT.name)}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
      <label style="font-size:var(--s-klein);color:var(--text2)">Datum<input id="ht-e-datum" type="date" value="${esc(_HT.datum||"")}" style="${fld};width:100%;margin-top:3px"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Start<input id="ht-e-start" type="time" value="${esc(cfg.start||"10:00")}" style="${fld};width:100%;margin-top:3px"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Spielfelder<select id="ht-e-felder" style="${fld};width:100%;margin-top:3px">${[1,2,3,4].map(f=>`<option value="${f}"${cfg.felder==f?" selected":""}>${f} ${f===1?"Feld":"Felder parallel"}</option>`).join("")}</select></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Format<select id="ht-e-format" onchange="htRenderCfg()" style="${fld};width:100%;margin-top:3px">${Object.entries(HT_FORMATE).map(([k,v])=>`<option value="${k}"${cfg.format===k?" selected":""}>${v}</option>`).join("")}</select></label>
      ${istGruppen?`<label style="font-size:var(--s-klein);color:var(--text2)">Gruppen<select id="ht-e-gruppen" style="${fld};width:100%;margin-top:3px">${[2,3,4].map(g=>`<option value="${g}"${(cfg.gruppen||2)==g?" selected":""}>${g} Gruppen${g===vorschlag?" (Vorschlag)":""}</option>`).join("")}</select></label>`:""}
      <label style="font-size:var(--s-klein);color:var(--text2)">Spielform<select id="ht-e-spielform" style="${fld};width:100%;margin-top:3px">${Object.entries(HT_SPIELFORM).map(([k,v])=>`<option value="${k}"${(cfg.spielform||"f4")===k?" selected":""}>${v}</option>`).join("")}</select></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Spielzeit (Min.)<input id="ht-e-dauer" type="number" min="4" max="30" value="${cfg.spieldauer||12}" style="${fld};width:100%;margin-top:3px"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Pause (Min.)<input id="ht-e-pause" type="number" min="0" max="15" value="${cfg.pause==null?3:cfg.pause}" style="${fld};width:100%;margin-top:3px"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Puffer vor Finalrunde (Min.)<input id="ht-e-puffer" type="number" min="0" max="60" value="${cfg.puffer==null?10:cfg.puffer}" style="${fld};width:100%;margin-top:3px"></label>
    </div>
    ${istGruppen?`<div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px">${teams.length} Teams → Vorschlag: <b>${vorschlag} Gruppen</b>. Finalrunde: 2 Gruppen = Platzierungsspiele Rang gegen Rang · 3 Gruppen = Finale der besten Gruppensieger · 4 Gruppen = Überkreuz-Halbfinals + Finale.</div>`:""}
    <div style="font-weight:800;font-size:var(--s-text);margin:10px 0 4px">Teams <span style="font-weight:400;font-size:var(--s-klein);color:var(--text3)">(${teams.length}${istGruppen?" · Reihenfolge = Gruppen-Blöcke, ↑ zum Sortieren":""})</span></div>
    ${teams.map(teamZeile).join("")}
    ${dbChips}
    <div style="display:flex;gap:6px;margin:6px 0 10px">
      <input id="ht-team-neu" placeholder="Team von Hand, z. B. FC Musterstadt" style="${fld};flex:1;min-width:0" onkeydown="if(event.key==='Enter')htTeamPlus()">
      <button class="btn btn-sm" onclick="htTeamPlus()"><i class="ti ti-plus"></i></button>
    </div>
    <details style="margin-bottom:10px"${plan.length?"":" open"}>
      <summary style="cursor:pointer;font-size:var(--s-text);font-weight:700;color:var(--blue-text);min-height:44px;display:flex;align-items:center">📖 Regelwerk &amp; Infos für Gastvereine</summary>
      <div style="font-size:var(--s-klein);color:var(--text2);margin:6px 0 4px">Regelwerk (steht auf der öffentlichen Turnierseite):</div>
      <textarea id="ht-e-regeln" rows="7" style="${fld};width:100%;resize:vertical">${esc(cfg.regeln||"")}</textarea>
      <button class="btn btn-sm" style="margin-top:4px" onclick="htRegelnVorlage()">↺ Vorlage zur gewählten Spielform laden</button>
      <div style="font-size:var(--s-klein);color:var(--text2);margin:10px 0 4px">Infos für die Gastvereine (Anreise, Parken, Turnierleitung …):</div>
      <textarea id="ht-e-infos" rows="6" style="${fld};width:100%;resize:vertical">${esc(cfg.infos||"")}</textarea>
      <button class="btn btn-sm btn-p" style="margin-top:6px" onclick="htTexteSave(this)"><i class="ti ti-device-floppy"></i>Regeln &amp; Infos speichern</button>
    </details>
    <button class="btn btn-p" style="width:100%" onclick="htGenerieren()"><i class="ti ti-calendar-bolt"></i>${plan.length?"Spielplan NEU erzeugen":"Spielplan erzeugen"}</button>
    ${plan.length?`
      <div style="font-weight:800;font-size:var(--s-text);margin:14px 0 6px">📅 Spielplan <span style="font-weight:400;font-size:var(--s-klein);color:var(--text3)">(${plan.length} Spiele · ${HT_SPIELFORM[cfg.spielform]||""})</span></div>
      <div style="display:flex;gap:8px;margin-bottom:8px">
        <button class="btn btn-sm" style="flex:1" onclick="htShift(5)" title="Alle noch offenen Spiele 5 Minuten nach hinten – wenn sich der Zeitplan schiebt">⏩ Rest +5 Min.</button>
        <button class="btn btn-sm" style="flex:1" onclick="htShift(-5)" title="Wieder 5 Minuten nach vorn">⏪ Rest −5 Min.</button>
      </div>
      ${plan.map(spielZeile).join("")}
      ${finalsOffen?`<button class="btn btn-sm" style="width:100%" onclick="htFinalsFill()">🏁 Finalrunde füllen (nach Gruppen bzw. Halbfinals)</button>`:""}
      ${tabellen}
      ${cfg.format==="festival"?'<div style="font-size:var(--s-klein);color:#16a34a;margin-top:6px">🦅 Festival-Modus: alle spielen gleich viel, bewusst keine Tabelle (DFB-Kinderfußball).</div>':""}
      <div style="font-weight:800;font-size:var(--s-text);margin:14px 0 6px">📤 Spielplan-Link – zum Weitergeben an alle</div>
      <div style="font-size:var(--s-klein);color:var(--text2);word-break:break-all;background:var(--surface2);border-radius:8px;padding:8px 10px;margin-bottom:8px">${esc(url)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm btn-p" onclick="htShare()"><i class="ti ti-share"></i>Spielplan-Link teilen</button>
        <a class="btn btn-sm" href="https://wa.me/?text=${encodeURIComponent(htTeilenText(_HT,url))}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a class="btn btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><i class="ti ti-external-link"></i>Ansicht öffnen</a>
      </div>
      <div id="ht-qr" style="width:180px;height:180px;margin:10px auto 0;border-radius:10px;background:#fff;padding:6px;box-sizing:border-box" data-url="${esc(url)}"></div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-top:12px">✏️ <b>Ergebnis-Link</b> – derselbe Spielplan, aber mit Schreib-Code: wer ihn hat (z. B. der Anzeigetisch), darf Ergebnisse eintragen, sonst nichts. Nicht in die Eltern-Gruppe geben.</div>
      <button class="btn btn-sm" style="margin-top:4px" onclick="htShareErgebnis()"><i class="ti ti-pencil"></i>Ergebnis-Link teilen</button>
      <div style="font-weight:800;font-size:var(--s-text);margin:14px 0 4px">📣 Live-Durchsage</div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:6px">Erscheint groß auf der öffentlichen Seite und im Monitor-Modus – z. B. wenn sich der Plan schiebt.</div>
      ${cfg.durchsage?`<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px 10px;font-size:var(--s-text);margin-bottom:6px">📣 <b>${esc(cfg.durchsage)}</b> <span style="color:var(--text3);font-size:var(--s-klein)">(${esc(cfg.durchsage_um||"")} Uhr)</span></div>`:""}
      <div style="display:flex;gap:6px">
        <input id="ht-durchsage" placeholder="z. B. Siegerehrung 13:30 am Vereinsheim" style="${fld};flex:1;min-width:0" onkeydown="if(event.key==='Enter')htDurchsage()">
        <button class="btn btn-sm btn-p" onclick="htDurchsage()"><i class="ti ti-speakerphone"></i>Senden</button>
      </div>
      ${cfg.durchsage?`<button class="btn btn-sm" style="margin-top:6px" onclick="htDurchsage(true)">Durchsage beenden</button>`:""}
      <div style="font-weight:800;font-size:var(--s-text);margin:14px 0 4px">🤝 Fair-Play-Pokal</div>
      <select id="ht-fairplay" onchange="htFairplay(this.value)" style="${fld};width:100%"><option value="">– noch nicht vergeben –</option>${teams.map((t,i)=>`<option value="${i}"${cfg.fairplay==i?" selected":""}>${esc(t)}</option>`).join("")}</select>
      <div style="font-size:var(--s-klein);color:var(--text3);margin-top:4px">Das fairste Team des Turniers – erscheint auf der öffentlichen Seite und bekommt eine eigene Urkunde.</div>
      <div style="font-weight:800;font-size:var(--s-text);margin:14px 0 4px">🖨️ Drucken</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" onclick="htFeldDruck()">🖨️ Feld-Aushänge (je Feld eine Seite)</button>
        <button class="btn btn-sm" onclick="htUrkundenDruck()">🏅 Team-Urkunden (alle Teams)</button>
      </div>
    `:""}
    <button class="btn btn-sm btn-d" style="width:100%;margin-top:14px" onclick="htDelete()"><i class="ti ti-trash"></i>Turnier löschen</button>`;
  /* v642: Der QR-Code entsteht im Browser (vendor/qrcode.js, wie seit v604 bei den Einladungskarten)
     statt bei api.qrserver.com – der Dienst hätte bei jedem Öffnen die Turnier-Adresse bekommen. */
  const qr=document.getElementById("ht-qr");
  if(qr&&typeof qrSvg==="function")qrSvg(qr.dataset.url,4).then(svg=>{ if(qr.isConnected)qr.innerHTML=svg; }).catch(()=>{ qr.textContent="QR-Code nicht verfügbar"; });
}
// Formatwechsel: Gruppen-Auswahl ein-/ausblenden, ohne Eingaben zu verlieren
function htRenderCfg(){ Object.assign(_HT.config,_htCfgLesen()); htRender(); }
function _htCfgLesen(){
  const alt=_HT&&_HT.config||{};
  // Spread zuerst: unbekannte Schlüssel (durchsage, fairplay …) überleben jedes Speichern
  return {...alt,
    felder:Number(document.getElementById("ht-e-felder")?.value)||alt.felder||1,
    start:document.getElementById("ht-e-start")?.value||alt.start||"10:00",
    spieldauer:Number(document.getElementById("ht-e-dauer")?.value)||alt.spieldauer||12,
    pause:document.getElementById("ht-e-pause")?(Number(document.getElementById("ht-e-pause").value)||0):(alt.pause==null?3:alt.pause),
    puffer:document.getElementById("ht-e-puffer")?(Number(document.getElementById("ht-e-puffer").value)||0):(alt.puffer==null?10:alt.puffer),
    format:document.getElementById("ht-e-format")?.value||alt.format||"liga",
    gruppen:Number(document.getElementById("ht-e-gruppen")?.value)||alt.gruppen||2,
    spielform:document.getElementById("ht-e-spielform")?.value||alt.spielform||"f4",
    regeln:document.getElementById("ht-e-regeln")?document.getElementById("ht-e-regeln").value:(alt.regeln||""),
    infos:document.getElementById("ht-e-infos")?document.getElementById("ht-e-infos").value:(alt.infos||"")
  };
}
async function htRegelnVorlage(){
  const sf=document.getElementById("ht-e-spielform")?.value||"f4";
  const ta=document.getElementById("ht-e-regeln"); if(!ta)return;
  if(ta.value.trim()&&!await frageJaNein({emoji:"↺",titel:"Regelwerk ersetzen?",text:"Regelwerk durch die Vorlage ersetzen?",ja:"Ersetzen",ton:"rot"}))return;
  ta.value=HT_REGELN[sf]||"";
}
async function htTexteSave(btn){
  if(btn)btn.disabled=true;
  const ok=await htPatch({config:_htCfgLesen(),datum:document.getElementById("ht-e-datum")?.value||_HT.datum});
  if(btn)btn.disabled=false;
  if(ok)toast("Gespeichert ✓");
}
// Aus der Gegner-DB: erster Tipp = Vereinsname, weitere Tipps = „… 2", „… 3" (mehrere Mannschaften)
async function htTeamAusDB(name){
  const teams=_HT.teams||[];
  let neu=name, nr=2;
  while(teams.some(t=>t.toLowerCase()===neu.toLowerCase())){neu=name+" "+nr;nr++;}
  if(await htPatch({teams:[...teams,neu],config:_htCfgLesen(),datum:document.getElementById("ht-e-datum")?.value||_HT.datum}))htRender();
}
async function htTeamPlus(){
  const inp=document.getElementById("ht-team-neu");
  const name=(inp?.value||"").trim(); if(!name)return;
  if((_HT.teams||[]).some(t=>t.toLowerCase()===name.toLowerCase())){toast("Team ist schon dabei – für eine zweite Mannschaft z. B. „… 2“ anhängen","err");return;}
  if(await htPatch({teams:[...(_HT.teams||[]),name],config:_htCfgLesen(),datum:document.getElementById("ht-e-datum")?.value||_HT.datum}))htRender();
}
async function htTeamWeg(i){
  const teams=(_HT.teams||[]).slice();
  if((_HT.plan||[]).length&&!await frageJaNein({emoji:"🗑️",titel:"Team entfernen?",text:"Der Spielplan muss danach neu erzeugt werden.",ja:"Entfernen",ton:"rot"}))return;
  teams.splice(i,1);
  if(await htPatch({teams,plan:[]}))htRender();
}
async function htTeamHoch(i){
  const teams=(_HT.teams||[]).slice();
  const t=teams.splice(i,1)[0];teams.splice(i-1,0,t);
  if(await htPatch({teams}))htRender();
}
async function htGenerieren(){
  const teams=_HT.teams||[];
  if(teams.length<3){toast("Mindestens 3 Teams eintragen","err");return;}
  const cfg=_htCfgLesen();
  if(cfg.format==="gruppen"&&teams.length<cfg.gruppen*2){toast("Zu wenige Teams für "+cfg.gruppen+" Gruppen","err");return;}
  const hatErg=(_HT.plan||[]).some(p=>p.ta!=null);
  if(hatErg&&!await frageJaNein({emoji:"🔁",titel:"Spielplan neu erzeugen?",text:"Es gibt schon Ergebnisse – alle Ergebnisse gehen verloren.",ja:"Neu erzeugen",ton:"rot"}))return;
  const plan=_htGen(teams,cfg);
  if(await htPatch({config:cfg,plan,datum:document.getElementById("ht-e-datum")?.value||_HT.datum})){
    toast("📅 Spielplan steht – "+plan.length+" Spiele");
    htRender();
  }
}
async function htTor(mi,seite,delta){
  const plan=(_HT.plan||[]).slice();
  const p=plan[mi]; if(!p)return;
  p[seite]=Math.max(0,(p[seite]==null?0:p[seite])+delta);
  const andere=seite==="ta"?"tb":"ta"; if(p[andere]==null)p[andere]=0;
  if(await htPatch({plan}))htRender();
}
/* Finalrunde füllen: löst Platzhalter auf, sobald die Daten da sind.
   Gruppen-Ränge (A1…D3) nach der Gruppenphase; GS/GZ (3 Gruppen) im Quer-Vergleich
   aller Gruppensieger bzw. Zweiten; Sieger/Verlierer der Halbfinals (4 Gruppen)
   nach den HF-Ergebnissen – bei HF-Unentschieden bitte erst einen Sieger eintragen. */
async function htFinalsFill(){
  const plan=(_HT.plan||[]).slice(), teams=_HT.teams||[];
  const offenGruppe=plan.some(p=>typeof p.a==="number"&&/^Gruppe/.test(p.phase||"")&&p.ta==null);
  if(offenGruppe&&!await frageJaNein({emoji:"🏁",titel:"Finalrunde jetzt füllen?",text:"Noch nicht alle Gruppenspiele haben ein Ergebnis – Platzhalter trotzdem nach aktuellem Stand füllen?",ja:"Füllen"}))return;
  const gruppen=_htGruppenN(_HT);
  const tabs=gruppen.map((idxs,g)=>_htTabelle(plan.filter(p=>p.phase==="Gruppe "+HT_GRLABEL[g]),idxs,teams));
  const cmp=(a,b)=>b.pkt-a.pkt||(b.tore-b.geg)-(a.tore-a.geg)||b.tore-a.tore;
  const sieger=tabs.map(t=>t[0]).filter(Boolean).sort(cmp);
  const zweite=tabs.map(t=>t[1]).filter(Boolean).sort(cmp);
  let hfUnentschieden=false;
  const aufloesen=v=>{
    const s=String(v);
    let m=/^([A-D])(\d+)$/.exec(s);
    if(m){const rang=(tabs[HT_GRLABEL.indexOf(m[1])]||[])[Number(m[2])-1];return rang?rang.i:v;}
    m=/^GS(\d)$/.exec(s); if(m)return sieger[Number(m[1])-1]?sieger[Number(m[1])-1].i:v;
    if(s==="GZ1")return zweite[0]?zweite[0].i:v;
    m=/^([SV])\|(.+)$/.exec(s);
    if(m){
      const hf=plan.find(p=>p.phase===m[2]&&typeof p.a==="number"&&typeof p.b==="number"&&p.ta!=null);
      if(!hf)return v;
      if(hf.ta===hf.tb){hfUnentschieden=true;return v;}
      const siegerIdx=hf.ta>hf.tb?hf.a:hf.b, verliererIdx=hf.ta>hf.tb?hf.b:hf.a;
      return m[1]==="S"?siegerIdx:verliererIdx;
    }
    return v;
  };
  plan.forEach(p=>{if(typeof p.a==="string")p.a=aufloesen(p.a);if(typeof p.b==="string")p.b=aufloesen(p.b);});
  if(await htPatch({plan})){
    toast(hfUnentschieden?"Halbfinale unentschieden – bitte erst einen Sieger eintragen (z. B. nach Neunmeter)":"🏁 Finalrunde gefüllt");
    htRender();
  }
}
/* Spielplan-Link: dieselbe Seite fuer Gast-Trainer, Gast-Eltern und unsere Eltern.
   Nur zum Ansehen – Ergebnisse eintragen kann nur, wer den Ergebnis-Link hat. */
/* v909 PO 20.11.: „Ist es möglich, dass der WhatsApp-Link schöner aussieht?“ – Das Vorschaubild kommt aus den
   Open-Graph-Angaben (für alle Links gleich, die Seite ist statisch); je Turnier steht hier der Text: Name, Tag mit
   Uhrzeit, Ort, eine Zeile, was der Link bietet, und der Link allein in der letzten Zeile. */
function htTeilenText(row,url){
  const cfg=(row&&row.config)||{}, fest=fstIst(row);
  const tag=row&&row.datum?new Date(row.datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"2-digit"}):"";
  const uhr=fest?(cfg.startIst||cfg.start||""):(cfg.start||"");
  const z=["🏆 "+((row&&row.name)||"Turnier")];
  if(tag)z.push("📅 "+tag+(uhr?" · ab "+uhr+" Uhr":""));
  if(row&&row.ort)z.push("📍 "+row.ort);
  /* v911 (Charles 20.11.): „mit eurem Wappen“ raus – lieber, was Gäste wirklich brauchen: Regeln und Verhalten am Rand. */
  z.push(fest?"👉 Spielplan, Felder, Regeln und unsere Bitte an den Spielfeldrand:":"👉 Spielplan, Live-Stand, Regeln und Infos für Gäste:");
  if(url)z.push(url);
  return z.join("\n");
}
function htShare(){
  const url=_htUrl(_HT.slug);
  if(navigator.share){navigator.share({title:_HT.name,text:htTeilenText(_HT,url)}).catch(()=>{});return;}   // Link im Text als letzte Zeile – manche Apps hängen ein url-Feld ohne Umbruch an
  const zeigen=()=>frageText({emoji:"🔗",titel:"Spielplan-Link",sub:"Link markieren und kopieren, dann weiterschicken.",wert:url,ja:"Fertig",markieren:true});
  try{navigator.clipboard.writeText(url).then(()=>toast("Spielplan-Link kopiert ✓"),zeigen);}catch(e){zeigen();}
}
/* Ergebnis-Link = Spielplan-Link + Schreib-Code (nur Ergebnisse, via RPC heimturnier_ergebnis).
   v508: hiess bis dahin „Helfer-Link". Der Name stand auch dort, wo der Plan an Gast-Trainer
   UND Eltern ging – und dieser Link darf genau dort nicht hin. Zwei Namen, zwei Knoepfe:
   „Spielplan-Link" fuer alle, „Ergebnis-Link" fuer den Anzeigetisch. */
function htShareErgebnis(){
  if(!_HT.edit_code){toast("Kein Schreib-Code vorhanden","err");return;}
  const url=_htUrl(_HT.slug)+"&code="+encodeURIComponent(_HT.edit_code);
  if(navigator.share){navigator.share({title:_HT.name+" (Ergebnisse eintragen)",text:"✏️ Ergebnis-Link "+_HT.name+" – nur für den Anzeigetisch",url}).catch(()=>{});return;}
  const zeigen=()=>frageText({emoji:"🔗",titel:"Ergebnis-Link",sub:"Nur für den Anzeigetisch. Link markieren und kopieren.",wert:url,ja:"Fertig",markieren:true});
  try{navigator.clipboard.writeText(url).then(()=>toast("Ergebnis-Link kopiert ✓"),zeigen);}catch(e){zeigen();}
}
function htShareHelfer(){ htShareErgebnis(); }   // alter Name, falls ihn noch etwas ruft
/* Turniertage schieben sich gern nach hinten: verschiebt alle noch offenen Begegnungen
   (ab dem ersten Spiel ohne Ergebnis) um +/- Minuten – der öffentliche Link zieht mit. */
async function htShift(delta){
  const plan=(_HT.plan||[]).slice();
  const ab=plan.findIndex(p=>p.ta==null);
  if(ab<0){toast("Alle Spiele haben schon ein Ergebnis","err");return;}
  for(let i=ab;i<plan.length;i++){
    const [h,m]=(plan[i].zeit||"00:00").split(":").map(Number);
    const t=Math.max(0,h*60+m+delta);
    plan[i].zeit=String(Math.floor(t/60)%24).padStart(2,"0")+":"+String(t%60).padStart(2,"0");
  }
  if(await htPatch({plan})){
    toast(delta>0?"⏩ Offene Spiele +"+delta+" Min. geschoben":"⏪ Offene Spiele "+Math.abs(delta)+" Min. vorgezogen");
    htRender();
  }
}
/* Live-Durchsage: kurze Nachricht, die groß auf der öffentlichen Seite und im
   Monitor-Modus erscheint (Auto-Refresh trägt sie in <30 s zu allen). */
async function htDurchsage(beenden){
  const cfg=_htCfgLesen();
  if(beenden){cfg.durchsage="";cfg.durchsage_um="";}
  else{
    const txt=(document.getElementById("ht-durchsage")?.value||"").trim();
    if(!txt){toast("Bitte erst den Text eingeben","err");return;}
    cfg.durchsage=txt;
    cfg.durchsage_um=new Date().toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"});
  }
  if(await htPatch({config:cfg})){
    toast(beenden?"Durchsage beendet":"📣 Durchsage ist draußen – erscheint bei allen in unter 30 Sekunden");
    htRender();
  }
}
async function htFairplay(v){
  const cfg=_htCfgLesen();
  cfg.fairplay=(v===""?null:Number(v));
  if(await htPatch({config:cfg}))toast(v===""?"Fair-Play-Pokal zurückgenommen":"🤝 Fair-Play-Pokal vergeben");
}
/* Endstand aus den Platzierungsspielen (Finale = 1/2, Spiel um Platz N = N/N+1);
   Liga füllt aus der Tabelle auf. Wer kein Platzierungsspiel hatte (3./4. Gruppen,
   Festival), bleibt ohne Nummer und bekommt eine Teilnahme-Urkunde. */
function _htEndstand(row){
  const teams=row.teams||[], plan=row.plan||[], cfg=row.config||{};
  const platz={};
  if(cfg.format!=="festival"){
    plan.forEach(p=>{
      if(typeof p.a!=="number"||typeof p.b!=="number"||p.ta==null||p.tb==null||p.ta===p.tb)return;
      let basis=null;
      if(p.phase==="Finale")basis=1;
      else{const m=/^Spiel um Platz (\d+)$/.exec(p.phase||"");if(m)basis=Number(m[1]);}
      if(basis==null)return;
      const w=p.ta>p.tb?p.a:p.b, l=p.ta>p.tb?p.b:p.a;
      platz[w]=basis; platz[l]=basis+1;
    });
    if(cfg.format==="liga"){
      _htTabelle(plan,teams.map((_,i)=>i),teams).forEach((z,i)=>{if(platz[z.i]==null)platz[z.i]=i+1;});
    }
  }
  const nummeriert=teams.map((_,i)=>i).filter(i=>platz[i]!=null).sort((a,b)=>platz[a]-platz[b]);
  const rest=teams.map((_,i)=>i).filter(i=>platz[i]==null);
  return {platz,nummeriert,rest};
}
// Druck über ein unsichtbares iframe: kein Popup-Blocker, App bleibt unangetastet
function _htDruck(html,titel,css){
  const f=document.createElement("iframe");
  f.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  const d=f.contentDocument;
  d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(titel)}</title><style>${css}</style></head><body>${html}</body></html>`);
  d.close();
  setTimeout(()=>{try{f.contentWindow.focus();f.contentWindow.print();}catch(e){}},350);
  setTimeout(()=>f.remove(),60000);
}
function htUrkundenDruck(){
  const teams=_HT.teams||[], cfg=_HT.config||{};
  if(!teams.length){toast("Erst Teams eintragen","err");return;}
  const {platz,nummeriert,rest}=_htEndstand(_HT);
  const datum=_HT.datum?new Date(_HT.datum+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"long",year:"numeric"}):"";
  const seite=(team,zeile)=>`<div class="seite"><div class="rahmen">
      <div style="font-size:54px">🏆</div>
      <div class="t1">URKUNDE</div>
      <div class="t2">${esc(_HT.name)}</div>
      <div class="team">${esc(team)}</div>
      <div class="platz">${zeile}</div>
      <div class="fuss">${esc(datum)}${datum?" · ":""}SV Adler Dellbrück U9 · Fairness zuerst 🦅</div>
    </div></div>`;
  let html="";
  nummeriert.forEach(i=>{const p=platz[i];html+=seite(teams[i],p===1?"🥇 1. Platz":p===2?"🥈 2. Platz":p===3?"🥉 3. Platz":p+". Platz");});
  rest.forEach(i=>{html+=seite(teams[i],cfg.format==="festival"?"⚽ Starke Leistung beim Festival":"⚽ Starke Teilnahme");});
  if(cfg.fairplay!=null&&teams[cfg.fairplay])html+=seite(teams[cfg.fairplay],"🤝 Fair-Play-Pokal – das fairste Team des Turniers");
  const css=`body{font-family:Georgia,'Times New Roman',serif;margin:0}
    .seite{page-break-after:always;display:flex;align-items:center;justify-content:center;min-height:96vh}
    .rahmen{border:6px double #b45309;border-radius:14px;padding:56px 40px;text-align:center;width:82%}
    .t1{font-size:34px;font-weight:700;letter-spacing:8px;color:#b45309;margin-top:8px}
    .t2{font-size:var(--s-karte);color:#555;margin-top:10px}
    .team{font-size:38px;font-weight:700;margin:26px 0 10px}
    .platz{font-size:var(--s-seite);color:#1e3a8a;font-weight:700}
    .fuss{font-size:var(--s-text);color:#777;margin-top:40px}`;
  _htDruck(html,"Team-Urkunden "+_HT.name,css);
  toast("🏅 "+(nummeriert.length+rest.length+((cfg.fairplay!=null&&teams[cfg.fairplay])?1:0))+" Urkunden im Druckdialog");
}
function htFeldDruck(){
  const teams=_HT.teams||[], plan=_HT.plan||[], cfg=_HT.config||{};
  if(!plan.length){toast("Erst den Spielplan erzeugen","err");return;}
  const felder=[...new Set(plan.map(p=>p.feld||1))].sort((a,b)=>a-b);
  const html=felder.map(f=>`<div class="seite">
      <h1>🏆 ${esc(_HT.name)} · Feld ${f}</h1>
      <table><tr><th>Zeit</th><th>Runde</th><th>Begegnung</th><th class="erg">Ergebnis</th></tr>
      ${plan.filter(p=>(p.feld||1)===f).map(p=>`<tr><td class="z">${esc(p.zeit||"")}</td><td class="ph">${esc(p.phase||"")}</td><td>${esc(_htName(p.a,teams))} – ${esc(_htName(p.b,teams))}</td><td class="erg">${p.ta!=null?p.ta+" : "+p.tb:""}</td></tr>`).join("")}
      </table>
      <div class="fuss">Spielzeit ${cfg.spieldauer||"?"} Min.${HT_SPIELFORM[cfg.spielform]?" · "+HT_SPIELFORM[cfg.spielform]:""} · SV Adler Dellbrück U9</div>
    </div>`).join("");
  const css=`body{font-family:Inter,Arial,sans-serif;margin:0;padding:24px}
    .seite{page-break-after:always}
    h1{font-size:26px;margin:0 0 14px}
    table{width:100%;border-collapse:collapse;font-size:var(--s-teil)}
    th{text-align:left;font-size:var(--s-text);text-transform:uppercase;letter-spacing:1px;color:#666;padding:6px 8px;border-bottom:2px solid #333}
    td{padding:10px 8px;border-bottom:1px solid #ccc}
    .z{font-weight:700;white-space:nowrap}
    .ph{color:#b45309;font-size:var(--s-karte);white-space:nowrap}
    .erg{min-width:110px;font-weight:700}
    .fuss{font-size:var(--s-text);color:#777;margin-top:16px}`;
  _htDruck(html,"Feld-Aushänge "+_HT.name,css);
  toast("🖨️ "+felder.length+" Feld-Aushänge im Druckdialog");
}
async function htDelete(){
  if(!await frageJaNein({emoji:"🗑️",titel:"Turnier löschen?",text:`„${_HT.name}“ samt Spielplan wirklich löschen?`,ja:"Löschen",ton:"rot"}))return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/heimturnier?id=eq.${_HT.id}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(!r.ok&&r.status!==204){toast("Konnte nicht löschen","err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  toast("Gelöscht ✓");
  htListe();
}
/* ── M3: Öffentliche Turnierseite (?turnier=<slug>) – kein Login, nur Teamnamen.
   Eigenes helles Layout (unabhängig vom App-Theme), Auto-Aktualisierung alle 30 s.
   Mit &code=<edit_code> wird sie zum Helfer-Modus: Ergebnisse antippbar (RPC-gesichert);
   anon darf die Spalte edit_code nicht lesen, deshalb hier eine explizite Spaltenliste. ── */
let _htPub=null;
/* ═══════════════════════════════════════════════════════════════════════════
   FESTIVAL (v484) – PO: „Wenn wir ein Festival als Heimspiel haben, kommen 2 bis 3
   andere Mannschaften zu uns. Dafuer muessen wir ein kleines Turnier mit 1 Stunde Dauer
   organisieren und planen. Wir erfahren vorher, welche Mannschaften es sind und auch mit
   wie vielen Kindern die Teams anreisen. … Standard waere ein 4+1 Feld und 2 x FUNiño
   Felder." Entscheidungen (Kacheln): die App rechnet Teams aus den Kinderzahlen und der
   Trainer korrigiert; Runden, auf allen Feldern gleichzeitig; keine Tabelle, Tore optional;
   das Festival ersetzt das grosse Turnier-Formular als Standardweg.
   Gespeichert in derselben Tabelle heimturnier – config.art="festival" unterscheidet. */
/* v501 PO: „In die Erstellung des Spielplans muss auch die Form 3+1 aufgenommen werden, inkl.
   der kompletten Logik – Aufbau, Felder, Teams." Drei Feldspieler und Torwart auf zwei
   Jugendtore (Kacheln): dieselben Tore wie 4+1, also dieselben Plätze – Käfig und obere
   Platzhälfte. `auf` treibt die Teamgröße, `tore` den Aufbau, `farbe` die Marken. */
const FST_FORMEN={
  f4:    {label:"4+1",        kurz:"4+1", lang:"4+1 mit Torwart", auf:5, tore:"2 Jugendtore", farbe:"#1d4ed8"},
  f3:    {label:"3+1",        kurz:"3+1", lang:"3+1 mit Torwart", auf:4, tore:"2 Jugendtore", farbe:"#6d28d9"},
  funino:{label:"FUNiño 3:3", kurz:"3:3", lang:"FUNiño 3 gegen 3",auf:3, tore:"4 Minitore",   farbe:"#15803d"}
};
/* Formen auf Jugendtore (mit Torwart) teilen sich die Plätze: Käfig und „oben". */
function _fstJugendtore(form){ return form==="f4"||form==="f3"; }
const FST_GRUSS="Herzlich willkommen bei den Adlern! Schön, dass ihr dabei seid – wir freuen uns auf tolle Spiele mit euch.";
const FST_STANDARD_FELDER=[{form:"f4"},{form:"funino"},{form:"funino"},{form:"f4"}];   // v486 PO: „Standard alle 4 Felder anlegen" – Käfig, Funino 1, Funino 2, 4+1 oben
const FST_START="10:15", FST_PAUSE=5;   // PO: „Beginn ist immer 10:15" · „5 Minuten Trinkpause zwischen den Spielen"
function fstIst(row){ return ((row||_HT||{}).config||{}).art==="festival"; }
/* v900 PO: „Beim Anlegen des Turniers sollte immer eingestellt sein, dass wir keine Ergebnisse zählen.
   Durch einen Klick … soll man das verändern können, so dass auch Ergebnisse eingetragen werden können."
   config.ergebnisse: neu angelegte Festivals tragen false. Turniere ohne den Schlüssel (vor v900 angelegt)
   behalten ihr bisheriges Verhalten – Ergebnisse an; Liga und Gruppen brauchen sie ohnehin für die Tabelle.
   Aus heißt: kein Eingabefeld, kein Stand – weder im Planer noch auf der Seite, dem Monitor oder im Ticker.
   Eingetragene Tore bleiben gespeichert und erscheinen wieder, wenn der Schalter an geht. */
function htErgebnisseAn(row){
  const cfg=(row&&row.config)||{};
  return !(cfg.ergebnisse===false&&cfg.art==="festival");
}
function fstErgSchalterHtml(){
  const an=htErgebnisseAn(_HT);
  return `<button type="button" id="fst-erg-schalter" class="btn btn-zeile" role="switch" aria-checked="${an}" onclick="fstErgebnisseSetzen(${!an})" style="display:block;width:100%;margin:0 0 10px">⚽ Ergebnisse eintragen: <b>${an?"an":"aus"}</b><span style="display:block;font-size:var(--s-klein);color:var(--text2);margin-top:2px">${an?"Tore werden eingetragen und auf dem Spielplan-Link gezeigt – weiter ohne Tabelle.":"Wir zählen keine Ergebnisse – wie im DFB-Kinderfußball. Antippen, um Tore einzutragen."}</span></button>`;
}
/* v901 PO 20.11.: „Beim Heimspiel sollte es noch einen Schieberegler geben, der den Spielplan direkt in den Termin in der
   Eltern-App integriert, damit die Eltern diesen auch direkt sehen und anklicken können."
   config.imTermin: aus, bis der Trainer es einschaltet – erst dann steht im Termin (Heimspiel oder Turnier am selben Tag)
   der Block „Spielplan“ mit den Spielen unserer Teams und dem Knopf zur ganzen Turnierseite. Kein Kindername: der Plan
   kennt nur Teamnamen. */
function fstImTerminSchalterHtml(){
  const an=!!(_HT&&_HT.config&&_HT.config.imTermin);
  return `<button type="button" id="fst-termin-schalter" class="btn btn-zeile" role="switch" aria-checked="${an}" onclick="fstImTerminSetzen(${!an})" style="display:block;width:100%;margin:8px 0 4px">📅 Spielplan im Termin der Eltern-App: <b>${an?"an":"aus"}</b><span style="display:block;font-size:var(--s-klein);color:var(--text2);margin-top:2px">${an?"Unsere Eltern sehen im Termin die Spiele unserer Teams und öffnen mit einem Tipp den ganzen Spielplan.":"Antippen, damit unsere Eltern den Spielplan direkt im Termin sehen."}</span></button>`;
}
async function fstImTerminSetzen(an){
  const cfg={...(_HT&&_HT.config||{}),imTermin:!!an};
  if(await htPatch({config:cfg})){ toast(an?"📅 Spielplan steht im Termin":"Spielplan nicht mehr im Termin"); fstRender(); }
}
/* Der Block im Termin-Fenster der Eltern. row = heimturnier-Zeile (öffentlich lesbar). Leer, solange der Schalter aus ist
   oder es noch keinen Plan gibt. */
function htTerminBlockHtml(row){
  /* v918 (Charles 20.11., Bild): „Wenn ich in der Eltern-App den Heimspieltag öffne, werden dort direkt die
     Begegnungen angezeigt. Das können wir wieder rausnehmen. Es reicht der Hinweis, auf den Spieltagslink zu
     klicken.“ – Die Begegnungen aus v901 stehen nur noch auf der Turnierseite; dort wählt man Verein und Team.
     „&von=app“ zeigt dort die Leiste „Zurück zur Adler-App“. */
  const cfg=(row&&row.config)||{}, plan=(row&&row.plan)||[];
  if(!row||!cfg.imTermin||!plan.length||!row.slug)return "";
  const url=((typeof _htUrl==="function")?_htUrl(row.slug):("?turnier="+encodeURIComponent(row.slug)))+"&von=app";
  return `<div class="td-spielplan" style="border-top:var(--border);margin-top:12px;padding-top:10px">
    <div style="font-weight:700;font-size:var(--s-text)">🏆 Spielplan${row.name?" · "+esc(row.name):""}</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-top:4px">Alle Spiele, Felder und Zeiten – auf der Turnierseite wählst du euer Team.</div>
    <a class="btn" href="${esc(url)}" style="width:100%;justify-content:center;margin-top:10px;min-height:48px;text-decoration:none">📅 Spielplan ansehen</a>
  </div>`;
}
async function fstErgebnisseSetzen(an){
  const cfg={...(_HT&&_HT.config||{}),ergebnisse:!!an};
  if(await htPatch({config:cfg})){ toast(an?"⚽ Ergebnisse an":"🦅 Ohne Ergebnisse"); fstRender(); }
}
/* v490 PO: „Das gleiche Vorgehen brauchen wir für jedes Heimspiel, auch wenn es kein Festival
   ist. Bei einem Heimspiel kommt nur ein Gegner, der stellt aber evtl. mehrere Teams, so wie
   wir auch." Das ist derselbe Fall mit zwei Vereinen statt vier – also dieselbe Maschine
   (art bleibt „festival"), nur ein anderes Wort auf den Knöpfen. */
function fstWort(row){ return (((row||_HT||{}).config||{}).anlass==="heimspiel")?"Heimspiel":"Festival"; }
let _htAnlass="";
function _fstF(k){ return FST_FORMEN[k]||FST_FORMEN.funino; }
/* v505 PO: „Wenn wir mit 3 Feldern planen und 2 davon FUNiño, dann das Feld unten rechts nach
   oben rechts schieben." Und: „Die Felder, die oben am Platz liegen, sind aus Vereinsgründen nur
   für Spieler und Trainer erlaubt."  Damit ist „wo liegt ein Feld" keine Frage der Zeichnung
   mehr, sondern eine Eigenschaft: Der Käfig ist das erste Jugendtor-Feld, OBEN liegt das zweite
   Jugendtor-Feld – und wenn es keins gibt, rutscht das letzte FUNiño-Feld hinauf, weil vorn
   Platz für zwei ist. Skizze, Zonen-Regel und Codex lesen dieselbe Rechnung; sonst müsste der
   Satz „keine Eltern an den oberen Feldern" bei jedem Aufbau von Hand nachgezogen werden. */
function fstFeldLage(felder){
  const f=(felder&&felder.length)?felder:FST_STANDARD_FELDER;
  const jug=[], fun=[];
  f.forEach((x,i)=>(_fstJugendtore(x.form||"funino")?jug:fun).push(i));
  const kaefig=jug.length?jug[0]:null;
  const oben=jug.slice(1);            // jedes weitere Jugendtor-Feld liegt oben („4+1 oben")
  const vorne=fun.slice();
  while(vorne.length>2||(!oben.length&&vorne.length>1))oben.push(vorne.pop());   // hinten rechts wandert nach oben
  return {kaefig,oben,vorne};
}
/* Die beiden Zonen in Worten, mit den Namen von heute – für Gast-Seite, Info-Blatt und Aushang. */
function fstZonenSatz(felder){
  const f=(felder&&felder.length)?felder:FST_STANDARD_FELDER;
  const l=fstFeldLage(f), nm=i=>fstFeldName(f,i);
  if(!l.oben.length)return "";
  const vorn=(l.kaefig!=null?[nm(l.kaefig)]:[]).concat(l.vorne.map(nm));
  return `An den oberen Feldern (${l.oben.map(nm).join(", ")}) sind nur Spieler und Trainer am Platz – das ist eine Vorgabe unseres Vereins, und dort spielen die Kinder unter sich. Angefeuert und gejubelt wird ${vorn.length?`am ${vorn.join(" und ")}`:"an den vorderen Feldern"}.`;
}
const FST_FAN_SATZ="Coach, Schreihals, Bürgermeister Besserwisser sind schon besetzt – die schönste Rolle am Rand ist Fan. 😊";
/* Feldnamen, wie sie am Platz heissen (PO): das erste Feld mit Jugendtoren ist immer der
   „Käfig", das zweite „4+1 oben" bzw. „3+1 oben" (obere Haelfte des grossen Platzes),
   FUNiño-Felder „Funino 1, 2 …". Ein eigener Name je Feld ueberschreibt den Standard.
   v501: 4+1 und 3+1 zaehlen zusammen – wer den Käfig auf 3+1 stellt, spielt weiter im Käfig. */
function fstFeldName(felder,i){
  const f=(felder&&felder.length)?felder:FST_STANDARD_FELDER;
  const x=f[i]; if(!x)return "Feld "+(i+1);
  if(x.name&&String(x.name).trim())return String(x.name).trim();
  const form=x.form||"funino";
  if(_fstJugendtore(form)){
    const gleich=f.slice(0,i+1).filter(y=>_fstJugendtore(y.form||"funino")).length;   // wievieltes Jugendtor-Feld
    return gleich===1?"Käfig":gleich===2?(_fstF(form).kurz+" oben"):(_fstF(form).kurz+" "+gleich);
  }
  const gleich=f.slice(0,i+1).filter(y=>(y.form||"funino")===form).length;   // wievieltes Feld dieser Form
  return "Funino "+gleich;
}
async function fstFeldNameSet(i,wert){
  const cfg=_fstCfgLesen(); const f=cfg.felder.slice(); if(!f[i])return;
  const name=String(wert||"").trim();
  f[i]=name?{...f[i],name}:{form:f[i].form};
  if(await _fstSpeichern(f))fstRender();
}
/* Wie viele Teams stellt ein Verein? So viele, dass jedes Team eine spielbare Groesse hat
   (Feldbesetzung plus mindestens ein Wechselkind). Bei gemischten Feldern zaehlt der
   Durchschnitt der Feldgroessen – 10 Kinder auf 4+1/FUNiño ergeben zwei Teams. */
function fstTeamsVorschlag(kinder,felder){
  const f=(felder&&felder.length)?felder:FST_STANDARD_FELDER;
  const schnitt=f.reduce((a,x)=>a+_fstF(x.form).auf,0)/f.length;
  return Math.max(1,Math.min(4,Math.round(kinder/(schnitt+1))));
}
/* Felder aus der Teamzahl: je Feld eine Paarung, also Teams/2 Felder. Das erste Feld ist
   4+1 (Jugendtore), die weiteren FUNiño – genau der Aufbau, den der Verein hinstellt. */
function fstFelderVorschlag(teamZahl){
  const n=Math.max(1,Math.round(teamZahl/2));
  return Array.from({length:n},(_,i)=>({form:i===0?"f4":"funino"}));
}
/* v486 PO: „Standard alle 4 Felder … wenn dann nur 3 Felder benoetigt werden, soll das
   angepasst werden … grundsaetzlich 4+1 oben loeschen, aber pruefen, was besser auf die Teams
   passt." Der Plan braucht Teams/2 Felder. Ueberzaehlige fallen von hinten weg – also zuerst
   „4+1 oben". Nur bei grossen Teams (im Schnitt 6+ Kinder) bleibt das zweite 4+1 und ein
   FUNiño-Feld geht, weil dort sonst die Haelfte auf der Bank saesse. */
function fstFelderKuerzen(felder,teams){
  const f=((felder&&felder.length)?felder:FST_STANDARD_FELDER).slice();
  const n=Math.max(1,Math.round((teams||[]).length/2));
  if(f.length<=n)return f;
  const kinder=(teams||[]).reduce((a,t)=>a+(t.kinder||0),0);
  const gross=teams.length>0&&kinder/teams.length>=6;
  while(f.length>n){
    const f4=f.map((x,i)=>_fstJugendtore(x.form||"funino")?i:-1).filter(i=>i>=0);     // Jugendtor-Felder (4+1, 3+1)
    const fu=f.map((x,i)=>!_fstJugendtore(x.form||"funino")?i:-1).filter(i=>i>=0);
    let weg;
    if(gross&&f4.length>=2&&fu.length>=1)weg=fu[fu.length-1];      // grosse Teams: das Feld „oben" bleibt, letztes FUNiño geht
    else if(f4.length>=2)weg=f4[f4.length-1];                       // sonst zuerst das zweite Jugendtor-Feld (oben)
    else weg=f.length-1;
    f.splice(weg,1);
  }
  return f;
}
/* Aus den Vereinen die Teamliste bauen: „Adler 1", „Adler 2", „Auweiler 1" …
   Die Kinder eines Vereins werden gleichmaessig auf seine Teams verteilt. */
function fstTeamsBauen(vereine){
  const teams=[];
  (vereine||[]).forEach(v=>{
    const anz=Math.max(1,v.teams||1);
    /* Kurzname fuer die Spielplan-Zeile: „SV Adler Dellbrück" → „Adler Dellbrück".
       Nur kuerzen, wenn danach wirklich ein Name steht – „VfB 05 Köln" bliebe sonst „05 Köln". */
    const ohne=String(v.name||"Team").replace(/^(SV|SC|FC|TuS|VfL|VfB|DJK|SG|TSV|1\.\s*FC)\s+/i,"").trim();
    const kurz=(ohne&&/^[A-Za-zÄÖÜäöüß]/.test(ohne))?ohne:String(v.name||"Team");
    for(let i=0;i<anz;i++){
      const rest=Math.floor((v.kinder||0)/anz)+(i<((v.kinder||0)%anz)?1:0);
      teams.push({name:anz>1?`${kurz} ${i+1}`:kurz, verein:v.name, kinder:rest});
    }
  });
  return teams;
}
/* Kreismethode: n-1 Runden, in jeder Runde spielt jedes Team hoechstens einmal.
   Bei ungerader Teamzahl setzt reihum eines aus (-1 = Freilos). */
function _fstRunden(n){
  const idx=Array.from({length:n},(_,i)=>i);
  if(n%2)idx.push(-1);
  const m=idx.length, runden=[];
  for(let r=0;r<m-1;r++){
    const paare=[];
    for(let i=0;i<m/2;i++){ const a=idx[i], b=idx[m-1-i]; if(a>=0&&b>=0)paare.push(r%2?[b,a]:[a,b]); }
    runden.push(paare);
    idx.splice(1,0,idx.pop());
  }
  return runden;
}
/* v616 PO: „Beim Festival sollten interne Duelle vermieden werden. Eher nochmal gegen eine andere
   Mannschaft mehrfach spielen." Die Kreismethode paarte jedes Team mit jedem – auch Adler 1
   gegen Adler 2. Jetzt wird je Zeitscheibe gesucht, welche Paarungen am besten passen:
     1. nie zwei Teams desselben Vereins (nur wenn es gar nicht anders geht, z. B. ein Verein allein),
     2. wer bisher am wenigsten gespielt hat, kommt zuerst dran (Aussetzen reihum),
     3. lieber ein Gegner, gegen den man noch nicht oder seltener gespielt hat.
   Gesucht wird vollständig über alle Paarungen einer Zeitscheibe – bei höchstens zwölf Teams
   und vier Feldern sind das wenige tausend Möglichkeiten. Heim/Gast (a/b) wechselt fair. */
function _fstPaarungen(teams,scheibenZahl,k){
  const n=teams.length, verein=i=>String((teams[i]&&teams[i].verein)||(teams[i]&&teams[i].name)||teams[i]||i);
  const gespielt=Array(n).fill(0), links=Array(n).fill(0), treffen={}, key=(a,b)=>a<b?a+"|"+b:b+"|"+a;
  const alle=[]; for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)alle.push([a,b]);
  const intern=([a,b])=>verein(a)===verein(b);
  const out=[];
  for(let s=0;s<scheibenZahl&&k>0;s++){
    const kosten=([a,b])=>(intern([a,b])?100000:0)+(treffen[key(a,b)]||0)*1000+(gespielt[a]+gespielt[b])*10;
    const kand=alle.slice().sort((x,y)=>kosten(x)-kosten(y));
    let best=null,bestK=Infinity;
    const such=(start,wahl,benutzt,summe)=>{
      if(summe>=bestK)return;
      if(wahl.length===k){ best=wahl.slice(); bestK=summe; return; }
      for(let i=start;i<kand.length;i++){ const [a,b]=kand[i]; if(benutzt.has(a)||benutzt.has(b))continue;
        if(kand.length-i<k-wahl.length)break;
        benutzt.add(a);benutzt.add(b); wahl.push(kand[i]); such(i+1,wahl,benutzt,summe+kosten(kand[i]));
        wahl.pop(); benutzt.delete(a);benutzt.delete(b); }
    };
    such(0,[],new Set(),0);
    if(!best)break;
    out.push(best.map(([a,b])=>{
      gespielt[a]++;gespielt[b]++; treffen[key(a,b)]=(treffen[key(a,b)]||0)+1;
      const p=links[a]<=links[b]?[a,b]:[b,a]; links[p[0]]++; return p;
    }));
  }
  return out;
}
/* Der Spielplan: Runden nacheinander, in jeder Zeitscheibe spielen alle Felder gleichzeitig.
   Passen mehr Paarungen in eine Runde als Felder da sind, wird die Runde geteilt – so spielt
   nie ein Team zweimal gleichzeitig. Das Feld wandert je Zeitscheibe weiter, damit jede
   Mannschaft beide Formate sieht (PO: „nicht fest 4+1 oder nur FUNiño, sondern durchwechseln"). */
function fstPlanBauen(teams,cfg){
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const F=felder.length, n=teams.length;
  if(n<2)return [];
  const spiel=Math.max(3,cfg.spieldauer||8), wechsel=Math.max(0,cfg.wechsel==null?FST_PAUSE:cfg.wechsel);
  const gesamt=Math.max(spiel,cfg.dauer||60);
  const max=Math.max(1,Math.floor((gesamt+wechsel)/(spiel+wechsel)));
  /* Die Runden füllen die Gesamtzeit. Früher endete das Festival nach „jeder gegen jeden"
     auch dann, wenn noch Zeit war; jetzt spielt man lieber noch einmal gegen einen anderen
     Verein (PO v616). */
  const scheiben=_fstPaarungen(teams,max,Math.min(F,Math.floor(n/2)));
  const [sh,sm]=String(cfg.start||"10:00").split(":").map(Number);
  const plan=[];
  scheiben.slice(0,max).forEach((paare,s)=>{
    const min=(sh||0)*60+(sm||0)+s*(spiel+wechsel);
    const zeit=String(Math.floor(min/60)%24).padStart(2,"0")+":"+String(min%60).padStart(2,"0");
    const fu=felder.map((f,i)=>i).filter(i=>!_fstJugendtore(felder[i].form||"funino")), jr=felder.map((f,i)=>i).filter(i=>_fstJugendtore(felder[i].form||"funino"));
    paare.forEach((p,k)=>{
      const fi=paare.length<F?(k<jr.length?jr[k]:fu[(k-jr.length+s)%fu.length]):(k+s)%F;   // v984: Käfig immer belegt
      plan.push({runde:s+1,feld:fi+1,form:felder[fi].form||"funino",zeit,a:p[0],b:p[1],phase:"Runde "+(s+1)});
    });
  });
  /* v923: danach je Mannschaft gleich oft auf jedem Feld; wer nie auf einem Jugendtor-Feld stand, kostet viel */
  const jugNr=felder.map((f,i)=>_fstJugendtore(f.form||"funino")?i+1:0).filter(Boolean);
  return feldAusgleich(fstFelderAusgleichen(plan,felder),F,{zeitscheibe:x=>x.runde,
    strafe:zt=>(jugNr.length&&jugNr.length<F&&!jugNr.some(f=>zt[f]>0))?1000:0,
    form:nr=>(felder[nr-1]||{}).form||"funino",vorrang:jugNr});
}
/* ═══ v516 – Jede Mannschaft einmal aufs grosse Feld ═══ (PO: „Jedes Team soll auf jeden Fall mal 4+1 spielen.")
   Tauscht die Felder ZWEIER Partien derselben Zeitscheibe, wenn dadurch mehr Mannschaften erstmals aufs Jugendtor-Feld
   kommen; Paarungen, Runden und Zeiten bleiben. Zu kleine Teams räumt er bewusst nicht weg – dafür warnt fstZuKlein. */
function fstFelderAusgleichen(plan,felder){
  const f=(felder&&felder.length)?felder:FST_STANDARD_FELDER;
  const jug=nr=>_fstJugendtore(((f[nr-1]||{}).form)||"funino");     // p.feld ist 1-basiert
  const p=(plan||[]).map(x=>({...x}));
  const hatte=new Set();                                            // wer war schon auf einem Jugendtor-Feld
  [...new Set(p.map(x=>x.runde))].sort((a,b)=>a-b).forEach(r=>{
    const sp=p.filter(x=>x.runde===r);
    const neu=x=>[x.a,x.b].filter(t=>!hatte.has(t)).length;
    sp.forEach(g=>{
      if(!jug(g.feld))return;
      const k=sp.filter(x=>x!==g&&!jug(x.feld)).sort((x,y)=>neu(y)-neu(x))[0];
      if(!k||neu(k)<=neu(g))return;
      const fe=g.feld, fo=g.form;
      g.feld=k.feld; g.form=k.form; k.feld=fe; k.form=fo;
    });
    sp.forEach(x=>{ if(jug(x.feld)){hatte.add(x.a);hatte.add(x.b);} });
  });
  return p;
}
/* ═══ v923 – Jede Mannschaft gleich oft auf jedem Feld ═══
   Charles 21.11.: „… so weit ausgeglichen, dass jede Mannschaft auch gleich häufig auf den verschiedenen Plätzen
   spielt.“ Am Festival 21.11. stand ein Team 4× auf Feld 1 und 1× auf Feld 2, ein anderes umgekehrt.
   Wie fstFelderAusgleichen ändert dieser Nachlauf nur, WO gespielt wird: er tauscht die Felder zweier Spiele derselben
   Zeitscheibe oder legt ein Spiel auf ein freies Feld dieser Zeitscheibe. Paarungen, Runden und Uhrzeiten bleiben.
   Ziel: je Mannschaft und Feld möglichst gleich viele Spiele (Summe der Quadrate minimal → Unterschied höchstens 1,
   wo es aufgeht). Vorrang hat weiter v516: jede Mannschaft mindestens einmal auf einem Jugendtor-Feld (strafe).
   zeitscheibe(x) nennt die Scheibe, fest(x) schließt Spiele aus (Finale bleibt auf Feld 1). */
function feldAusgleich(plan,F,o){
  o=o||{};
  const p=(plan||[]).map(x=>({...x}));
  const fest=o.fest||(()=>false), scheibe=o.zeitscheibe||(x=>x.runde), strafe=o.strafe||(()=>0), form=o.form||null, vr=o.vorrang||[];
  const spiele=p.filter(x=>!fest(x)&&typeof x.a==="number"&&typeof x.b==="number"&&x.feld>=1&&x.feld<=F);
  if(F<2||spiele.length<2)return p;
  const teams=[...new Set(spiele.flatMap(x=>[x.a,x.b]))];
  const z={}; teams.forEach(t=>z[t]=Array(F+1).fill(0));
  spiele.forEach(x=>{ z[x.a][x.feld]++; z[x.b][x.feld]++; });
  /* Kosten je Mannschaft: Summe der Quadrate (gleichmäßig) plus ein Aufschlag für jede Stufe über „höchstens 1 Unterschied“
     – sonst gewinnt eine Verteilung 3/2/2/0 gegen 3/1/2/1 */
  const kosten=()=>{ let k=0, gross=0; teams.forEach(t=>{ let mx=0, mn=Infinity; for(let f=1;f<=F;f++){ const c=z[t][f]; k+=c*c; if(c>mx)mx=c; if(c<mn)mn=c; }
    if(mx-mn>1)k+=100*(mx-mn-1); if(mx-mn>gross)gross=mx-mn; k+=strafe(z[t]); }); return k+(gross>1?10000*(gross-1):0); };   // zuerst der größte Unterschied
  const setze=(x,f)=>{ z[x.a][x.feld]--; z[x.b][x.feld]--; x.feld=f; z[x.a][f]++; z[x.b][f]++; };
  const gruppen={}; spiele.forEach(x=>{ const k=String(scheibe(x)); (gruppen[k]=gruppen[k]||[]).push(x); });
  /* Je Zeitscheibe alle Zuordnungen ihrer Spiele auf die Felder durchprobieren, die sie nicht mit festen Spielen teilen
     (höchstens 4 Felder → höchstens 24 Möglichkeiten), und die günstigste nehmen; so lange, bis sich nichts mehr bessert. */
  const perms=(frei,m)=>{ const out=[]; const geh=(w,rest)=>{ if(w.length===m){out.push(w.slice());return;} rest.forEach((f,i)=>{ w.push(f); geh(w,rest.filter((_,j)=>j!==i)); w.pop(); }); }; geh([],frei); return out; };
  const permsV=(frei,m)=>{ const v=vr.filter(f=>frei.includes(f)), n=Math.min(m,v.length); return perms(frei,m).filter(w=>w.filter(f=>v.includes(f)).length===n); };
  const keys=Object.keys(gruppen);
  const freiIn={}; keys.forEach(k=>{ const g=gruppen[k]; const festIn=new Set(p.filter(x=>String(scheibe(x))===k&&!g.includes(x)).map(x=>x.feld));
    freiIn[k]=[]; for(let f=1;f<=F;f++)if(!festIn.has(f))freiIn[k].push(f); });
  const abstieg=()=>{ let jetzt=kosten();
    for(let runde=0;runde<30;runde++){
      let besser=false;
      for(const k of keys){
        const g=gruppen[k]; if(freiIn[k].length<g.length)continue;
        let best=g.map(x=>x.feld), bestK=jetzt;
        for(const w of permsV(freiIn[k],g.length)){ g.forEach((x,i)=>setze(x,w[i])); const neu=kosten(); if(neu<bestK){ bestK=neu; best=w; } }
        g.forEach((x,i)=>setze(x,best[i]));
        if(bestK<jetzt){ jetzt=bestK; besser=true; }
      }
      if(!besser)break;
    }
    return jetzt; };
  /* Mehrere Anläufe aus gemischten Startzuordnungen (fester Zufall – derselbe Plan ergibt dasselbe Ergebnis);
     der erste Anlauf startet von der bisherigen Verteilung. Behalten wird der beste. */
  let seed=12345; const zufall=n=>{ seed=(Math.imul(seed^(seed>>>15),2246822519)+374761393)>>>0; seed=(seed^(seed>>>13))>>>0; return seed%n; };   // 32-Bit-Ganzzahl, bleibt genau
  let bestK=abstieg(), bestF=spiele.map(x=>x.feld);
  for(let anlauf=0;anlauf<300&&bestK>0;anlauf++){
    keys.forEach(k=>{ const g=gruppen[k]; if(freiIn[k].length<g.length)return; const ps=permsV(freiIn[k],g.length); const w=ps[zufall(ps.length)]; g.forEach((x,i)=>setze(x,w[i])); });
    const k=abstieg(); if(k<bestK){ bestK=k; bestF=spiele.map(x=>x.feld); }
  }
  spiele.forEach((x,i)=>setze(x,bestF[i]));
  /* Bleibt eine Mannschaft mehr als 1 auseinander, gezielt suchen: Zeitscheibe für Zeitscheibe, nie mehr als
     ⌈Spiele/Felder⌉+e auf einem Feld, am Ende höchstens 1+e Unterschied. Mit Obergrenze an Schritten, damit große
     Turniere nicht hängen; gefunden wird sie nur übernommen, wenn sie insgesamt günstiger ist. */
  const spreiz=()=>Math.max(...teams.map(t=>{ const c=z[t].slice(1); return Math.max(...c)-Math.min(...c); }));
  const spiel={}; teams.forEach(t=>spiel[t]=0); spiele.forEach(x=>{ spiel[x.a]++; spiel[x.b]++; });
  for(let e=0;e<spreiz()-1;e++){
    const hoch=t=>Math.ceil(spiel[t]/F)+e; let schritte=0, treffer=null;
    const vorher=spiele.map(x=>x.feld);
    const geh=i=>{
      if(treffer||++schritte>150000)return;
      if(i===keys.length){ if(teams.every(t=>{ const c=z[t].slice(1); return Math.max(...c)-Math.min(...c)<=1+e; }))treffer=spiele.map(x=>x.feld); return; }
      const g=gruppen[keys[i]]; if(freiIn[keys[i]].length<g.length){ geh(i+1); return; }
      for(const w of permsV(freiIn[keys[i]],g.length)){
        g.forEach((x,j)=>setze(x,w[j]));
        if(g.every(x=>z[x.a][x.feld]<=hoch(x.a)&&z[x.b][x.feld]<=hoch(x.b)))geh(i+1);
        if(treffer)return;
      }
    };
    geh(0);
    if(treffer){ spiele.forEach((x,i)=>setze(x,treffer[i])); const k=abstieg(); if(k<bestK){ bestK=k; bestF=spiele.map(x=>x.feld); } }
    spiele.forEach((x,i)=>setze(x,(treffer&&bestF)?bestF[i]:vorher[i]));
    if(treffer)break;
  }
  if(form)spiele.forEach(x=>{ x.form=form(x.feld); });
  return p;
}
/* ═══ v516 – „Team zu klein fuer dieses Feld" ═══
   Jede Mannschaft traegt ihre Kinderzahl mit sich (fstTeamsBauen setzt `kinder`) – die
   Feldverteilung hat sie nie gelesen. Und fstTeamsVorschlag rechnet mit dem DURCHSCHNITT der
   Feldgroessen: Kaefig + 2× FUNiño ergibt (5+3+3)/3 = 3,67 plus ein Wechselkind, also 4,67 je
   Team. Auf FUNiño stimmt das, auf 4+1 fehlt genau einer. So standen am 12.09. zwei Teams mit
   vier Kindern im Kaefig, und niemandem fiel es auf, bis der Trainer den Plan gelesen hat.
   Gemeldet wird es dort, wo es sich noch aendern laesst: beim Planen. */
function fstZuKlein(plan,teams,felder){
  const f=(felder&&felder.length)?felder:FST_STANDARD_FELDER;
  const out=[];
  (plan||[]).forEach(p=>{
    const auf=_fstF(p.form).auf;
    [p.a,p.b].forEach(i=>{
      const t=(teams||[])[i];
      if(!t||t.kinder==null||t.kinder>=auf)return;
      out.push({runde:p.runde,feld:fstFeldName(f,(p.feld||1)-1),kurz:_fstF(p.form).label,
                auf,name:t.name,kinder:t.kinder,fehlt:auf-t.kinder});
    });
  });
  return out;
}
function fstZuKleinHtml(plan,teams,felder){
  const l=fstZuKlein(plan,teams,felder);
  if(!l.length)return "";
  const zeilen=l.map(x=>`<li><b>Runde ${x.runde}</b>, ${esc(x.feld)} (${esc(x.kurz)}, ${x.auf} auf dem Feld): ${esc(x.name)} hat ${x.kinder} – <b>${x.fehlt} zu wenig</b>.</li>`).join("");
  return `<div style="font-size:var(--s-klein);color:var(--amber);background:var(--amber-bg);border:1px solid var(--amber);border-radius:10px;padding:9px 11px;margin-bottom:8px;line-height:1.5">
    <b>⚠️ Zu wenig Kinder für das Feld</b>
    <ul style="margin:6px 0 6px;padding-left:18px">${zeilen}</ul>
    Aushelfen lassen (ein Kind aus einer Mannschaft, die in der Runde pausiert), das Feld auf eine kleinere Spielform stellen – oder die Partien der Runde tauschen.</div>`;
}
/* Wie viele Zeitscheiben braucht es fuer die volle Runde? Fuer die ehrliche Ansage
   „passt in eine Stunde" bzw. „dafuer braucht ihr X Minuten". */
function fstBedarf(teams,cfg){
  const F=Math.max(1,((cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER).length);
  const n=teams.length;
  if(n<2)return {scheiben:0,minuten:0};
  let scheiben=0; _fstRunden(n).forEach(paare=>{ scheiben+=Math.ceil(paare.length/F); });
  const spiel=Math.max(3,cfg.spieldauer||8), wechsel=Math.max(0,cfg.wechsel==null?FST_PAUSE:cfg.wechsel);
  return {scheiben,minuten:scheiben*spiel+(scheiben-1)*wechsel};
}
/* v616 PO: „Wenn ich alle Teams angegeben habe, wäre es super, wenn die App die optimale Spielzeit
   pro Begegnung berechnen würde. Alles zwischen 7 und 10 Minuten ist erlaubt."
   Optimal heißt, in dieser Reihenfolge:
     1. die Gesamtzeit möglichst voll nutzen (am Ende bleibt am wenigsten Leerlauf),
     2. alle Teams spielen gleich oft (wenn es aufgeht),
     3. bei Gleichstand die längere Spielzeit – mehr Fußball je Begegnung.
   Wer die Spielzeit von Hand einträgt, wird nicht überstimmt (spieldauerManuell). */
const FST_SPIEL_MIN=7, FST_SPIEL_MAX=10;
function fstSpielzeitOptimal(teamZahl,cfg){
  const n=teamZahl, F=Math.max(1,((cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER).length);
  const gesamt=Math.max(1,Number(cfg.dauer)||60), w=Math.max(0,cfg.wechsel==null?FST_PAUSE:Number(cfg.wechsel)||0);
  const k=Math.min(F,Math.floor(n/2));
  let best=null;
  for(let m=FST_SPIEL_MIN;m<=FST_SPIEL_MAX;m++){
    const runden=Math.max(1,Math.floor((gesamt+w)/(m+w)));
    const belegt=runden*m+(runden-1)*w, rest=gesamt-belegt;
    const gleich=n>1&&k>0&&(runden*k*2)%n===0;
    const c={min:m,runden,rest,gleich,spieleJeTeam:n?Math.floor(runden*k*2/n):0};
    if(!best||c.rest<best.rest||(c.rest===best.rest&&(c.gleich&&!best.gleich||(c.gleich===best.gleich&&c.min>best.min))))best=c;
  }
  return best;
}
function fstSpielzeitHand(){ if(_HT&&_HT.config)_HT.config.spieldauerManuell=true; fstZeitSpeichern(); }
function fstSpielzeitAuto(){ if(_HT&&_HT.config)_HT.config.spieldauerManuell=false; const i=document.getElementById("fst-spiel"); if(i)i.value=""; fstZeitSpeichern(); }
function _fstCfgLesen(){
  const alt=(_HT&&_HT.config)||{};
  const felder=(alt.felder&&alt.felder.length)?alt.felder:FST_STANDARD_FELDER.slice();
  return {...alt, art:"festival", format:"festival",
    start:document.getElementById("fst-start")?.value||alt.start||FST_START,
    dauer:Number(document.getElementById("fst-dauer")?.value)||alt.dauer||60,
    spieldauer:Number(document.getElementById("fst-spiel")?.value)||alt.spieldauer||8,
    wechsel:document.getElementById("fst-wechsel")?(Number(document.getElementById("fst-wechsel").value)||0):(alt.wechsel==null?FST_PAUSE:alt.wechsel),
    felder, vereine:alt.vereine||[],
    infos:document.getElementById("fst-infos")?document.getElementById("fst-infos").value:(alt.infos||HT_INFOS_VORLAGE)
  };
}
/* Solange niemand von Hand eingegriffen hat, gilt die errechnete Spielzeit. */
function _fstSpielzeitAnwenden(cfg){
  if(cfg.spieldauerManuell)return cfg;
  const n=fstTeamsBauen(cfg.vereine||[]).length; if(n<2)return cfg;
  const o=fstSpielzeitOptimal(n,{...cfg,felder:fstFelderKuerzen(cfg.felder,fstTeamsBauen(cfg.vereine||[]))});
  return {...cfg,spieldauer:o.min};
}
/* v518 – Die Teamrechnung folgt der Spielform.
   PO: „Umstellung kann jeder Trainer in der App. Danach dann die Logik Berechnungen für die
   Teams." Wie viele Teams ein Verein stellt, haengt an der Feldgroesse – fstTeamsVorschlag
   rechnet mit dem Durchschnitt aller Felder. Wer den Kaefig von 4+1 auf 3+1 stellt, aendert
   damit die Rechnung; bisher blieben die Teamzahlen stehen, die zu den ALTEN Feldern
   gehoerten, und niemand sah es.
   Von Hand gesetzte Teamzahlen bleiben unangetastet (teamsManuell) – wer selbst entschieden
   hat, soll nicht ueberstimmt werden. Was sich aendert, wird gesagt statt still getan. */
function fstTeamsNachziehen(cfg){
  const v=(cfg.vereine||[]).slice(), geaendert=[];
  v.forEach((x,i)=>{
    if(!x||x.teamsManuell)return;
    const neu=fstTeamsVorschlag(x.kinder||0,cfg.felder);
    if(neu!==x.teams){ geaendert.push(`${x.name}: ${x.teams} → ${neu}`); v[i]={...x,teams:neu}; }
  });
  cfg.vereine=v;
  return geaendert;
}
async function _fstSpeichern(felder){
  const cfg=_fstCfgLesen();
  if(felder)cfg.felder=felder;
  const nachgezogen=fstTeamsNachziehen(cfg);
  const teams=fstTeamsBauen(cfg.vereine);
  const ok=await htPatch({config:cfg,teams:teams.map(t=>t.name),
    datum:document.getElementById("fst-datum")?.value||_HT.datum});
  if(ok&&nachgezogen.length&&typeof toast==="function")
    toast("Teams nachgezogen – "+nachgezogen.join(" · "));
  return ok;
}
/* Vereine pflegen – Name, angereiste Kinder, Teams. Die Teamzahl schlaegt die App vor,
   der Trainer aendert sie. */
async function fstVereinPlus(name){
  const cfg=_fstCfgLesen();
  const v=(cfg.vereine||[]).slice();
  const kinder=10;
  v.push({name:name||"Neuer Verein",kinder,teams:fstTeamsVorschlag(kinder,cfg.felder)});
  cfg.vereine=v;
  if(await htPatch({config:cfg,teams:fstTeamsBauen(v).map(t=>t.name)}))fstRender();
}
async function fstVereinWeg(i){
  const cfg=_fstCfgLesen(); const v=(cfg.vereine||[]).slice(); v.splice(i,1); cfg.vereine=v;
  if(await htPatch({config:cfg,teams:fstTeamsBauen(v).map(t=>t.name)}))fstRender();
}
async function fstVereinSet(i,feld,wert){
  const cfg=_fstCfgLesen(); const v=(cfg.vereine||[]).slice(); if(!v[i])return;
  if(feld==="kinder"){ v[i].kinder=Math.max(0,parseInt(wert)||0); v[i].teams=fstTeamsVorschlag(v[i].kinder,cfg.felder); if(fstIstUnser(v[i]))v[i].manuell=true; }
  /* v518: Eine von Hand gesetzte Teamzahl ist eine Entscheidung – sie ueberlebt jede
     spaetere Feldaenderung. Eigener Merker, damit „manuell" weiter nur die Frage
     beantwortet, ob unsere Einteilung aus „Teams festlegen" nachgezogen werden darf. */
  else if(feld==="teams"){ v[i].teams=Math.max(1,Math.min(4,parseInt(wert)||1)); v[i].teamsManuell=true; if(fstIstUnser(v[i]))v[i].manuell=true; }
  else v[i].name=String(wert||"").trim()||v[i].name;
  cfg.vereine=v;
  if(await htPatch({config:cfg,teams:fstTeamsBauen(v).map(t=>t.name)}))fstRender();
}
async function fstFeldSet(i,form){ const cfg=_fstCfgLesen(); const f=cfg.felder.slice(); if(f[i])f[i]=f[i].name?{form,name:f[i].name}:{form}; if(await _fstSpeichern(f))fstRender(); }
async function fstFeldPlus(){ const cfg=_fstCfgLesen(); if(cfg.felder.length>=6)return; if(await _fstSpeichern(cfg.felder.concat([{form:"funino"}])))fstRender(); }
async function fstFeldWeg(i){ const cfg=_fstCfgLesen(); if(cfg.felder.length<=1)return; const f=cfg.felder.slice(); f.splice(i,1); if(await _fstSpeichern(f))fstRender(); }
async function fstFelderAuto(){
  const cfg=_fstCfgLesen();
  const teams=fstTeamsBauen(cfg.vereine);
  if(!teams.length){toast("Erst Vereine eintragen","err");return;}
  if(await _fstSpeichern(fstFelderVorschlag(teams.length)))fstRender();
}
async function fstZeitSpeichern(){ if(await _fstSpeichern())fstRender(); }
async function fstPlanErstellen(){
  const cfg=_fstSpielzeitAnwenden(_fstCfgLesen());
  const teams=fstTeamsBauen(cfg.vereine);
  if(teams.length<2){toast("Mindestens zwei Teams – bitte Vereine eintragen","err");return;}
  if((_HT.plan||[]).some(p=>p.ta!=null)&&!await frageJaNein({emoji:"🔁",titel:"Spielplan neu erzeugen?",text:"Es gibt schon Ergebnisse – die Tore gehen verloren.",ja:"Neu erzeugen",ton:"rot"}))return;
  const felderVorher=cfg.felder.length;
  cfg.felder=fstFelderKuerzen(cfg.felder,teams);   // v486: ueberzaehlige Felder fallen weg, zuerst „4+1 oben"
  _fstTauschWahl=null;
  const plan=fstPlanBauen(teams,cfg);
  if(await htPatch({config:cfg,teams:teams.map(t=>t.name),plan,datum:document.getElementById("fst-datum")?.value||_HT.datum})){
    toast(`📅 Spielplan steht – ${plan.length} Spiele${cfg.felder.length<felderVorher?` auf ${cfg.felder.length} Feldern`:""}`);
    fstRender();
  }
}
/* v486 PO: „Die Anzahl der Kinder fuer unseren Verein direkt aus der Einteilung und
   Anwesenheit Spieltag/Match uebernehmen – da haben wir alle Kinder bereits erfasst und
   auch die Teams gebildet." Quelle: nominierungen „<datum>__nom" (dabei) und „__teams"
   (_anzahl). Unsere Zeile folgt der Einteilung, bis der Trainer sie von Hand aendert. */
function fstIstUnser(v){ return /adler/i.test(String((v&&v.name)||"")); }
async function fstEinteilungLaden(datum){
  if(!datum)return null;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/nominierungen?datum=in.(${encodeURIComponent(datum+"__nom")},${encodeURIComponent(datum+"__teams")})&select=datum,data`,{headers:sbAuthHeaders()});
    if(!r.ok)return null;
    const rows=(await r.json())||[];
    const nom=rows.find(x=>x.datum===datum+"__nom"), tm=rows.find(x=>x.datum===datum+"__teams");
    const d=(nom&&nom.data)||{};
    const dabei=Object.keys(d).filter(k=>k.charAt(0)!=="_"&&d[k]==="dabei").length;
    const teams=tm&&tm.data&&tm.data._anzahl?Math.max(1,Math.min(4,parseInt(tm.data._anzahl)||1)):0;
    return {dabei,teams};
  }catch(e){return null;}
}
let _fstEinteilung=null;
async function fstEinteilungSync(){
  if(!_HT||!_HT.datum)return;
  const ein=await fstEinteilungLaden(_HT.datum); _fstEinteilung=ein;
  const hinweis=document.getElementById("fst-einteilung");
  if(!ein||!ein.dabei){ if(hinweis)hinweis.textContent="Noch keine Einteilung unter „Teams festlegen“ – Kinderzahl von Hand."; return; }
  const cfg=_HT.config||{}, v=(cfg.vereine||[]).slice();
  const i=v.findIndex(fstIstUnser);
  const teams=ein.teams||fstTeamsVorschlag(ein.dabei,cfg.felder);
  if(i>=0&&!v[i].manuell&&(v[i].kinder!==ein.dabei||v[i].teams!==teams)){
    v[i]={...v[i],kinder:ein.dabei,teams};
    const neu={...cfg,vereine:v};
    if(await htPatch({config:neu,teams:fstTeamsBauen(v).map(t=>t.name)})){ fstRender(); return; }
  }
  if(hinweis)hinweis.innerHTML=`Aus „Teams festlegen“: <b>${ein.dabei} dabei</b>, ${teams} Team${teams===1?"":"s"}${i>=0&&v[i].manuell?` – hier von Hand geändert. <a href="#" onclick="fstEinteilungFolgen();return false" style="color:var(--blue-text);font-weight:700">Wieder übernehmen</a>`:""}`;
}
async function fstEinteilungFolgen(){
  const cfg=_fstCfgLesen(); const v=(cfg.vereine||[]).slice(); const i=v.findIndex(fstIstUnser); if(i<0)return;
  delete v[i].manuell; cfg.vereine=v;
  if(await htPatch({config:cfg}))fstEinteilungSync();
}
/* v486 PO: „Der Plan soll speicherbar und veraenderbar sein von allen Trainern." Gespeichert
   ist er in der Datenbank fuer alle; veraendern heisst: zwei Teams antippen, sie tauschen
   die Plaetze. Zeiten und Felder bleiben. Spielt ein Team dadurch in einer Runde zweimal,
   sagt die App es – und laesst es zu, der Trainer sieht es. */
/* v488 PO: „Regeln in den externen Link einbauen, 4+1 und FUNiño, aus dem DFB-Portal kurz
   auflisten" plus seine eigenen Vereinbarungen. Kacheln: Torwart darf den Rueckpass in die
   Hand nehmen; Abstoss/Abwurf Gegner hinter die Mittellinie; Abklatschen; Eltern feuern an. */
/* v618 PO: „Passe die Regeln im Spielplan-Link und in der App an, so dass sie den offiziellen
   Bestimmungen entsprechen – vor allem das Eindribbeln und direkt Tor erzielen dürfen."
   Quelle ist dieselbe wie in md-wissen.js (WISSEN_QUELLE_KIFU): Durchführungsbestimmungen
   Kinderfußball des Fußballkreises Köln, gültig ab 01.08.2026. Geändert gegenüber v488:
   · Wer eindribbelt, darf selbst abschließen (vorher: erst ein Kontakt eines Mitspielers).
   · Nach einem Tor und im Toraus wird eingedribbelt (vorher: Anstoß in der Mitte).
   · Rückpass ohne Hände (vorher: der Torwart durfte ihn aufnehmen), Eröffnung ohne Abschlag.
   · Spieleröffnung mit Wettlauf, 3 m Abstand, Überzahl-Regel vollständig, Penalty.
   Bleiben als unsere Vereinbarung (widersprechen den Bestimmungen nicht): keine Wechselregeln im
   Link (Sache jedes Teams, v488), Gegner hinter die Mittellinie bei Toraus, abgehängtes Tor,
   Abklatschen. */
const FST_REGELN={
  alle:{t:"Für alle Spiele",z:[
    "Spieleröffnung: Wettlauf zum Ball in der Mitte – alle starten von der eigenen Torauslinie",
    "Seitenaus: eindribbeln oder einpassen. Wer eindribbelt, darf selbst direkt aufs Tor schießen – der Ball liegt ruhig auf der Linie, kein Schwung von außen",
    "Nach einem Tor: das Team, das es bekommen hat, dribbelt von der eigenen Torauslinie ein",
    "Der Gegner hält 3 m Abstand bei Seitenaus, Ecke und einfachen Regelverstößen",
    "Bei 3 Toren Vorsprung darf das unterlegene Team einen Spieler mehr aufs Feld bringen, bis der Abstand nur noch ein Tor beträgt – hat es keinen, nimmt das führende Team einen vom Feld",
    "Kein Abseits",
    "Unklare Situationen (Aus, Foul) klären die Kinder zuerst selbst auf dem Platz – erst dann helfen die Trainer",
    "Berührt der Ball das abgehängte Tor und geht danach rein, zählt das Tor",
    "Abklatschen nach jedem Spiel – Tore werden nicht gegen den Gegner bejubelt",
    "Fairer Umgang mit den anderen Teams – wir Trainer sind das Vorbild",
    "Eltern feuern an, coachen nicht – mit etwa 15 m Abstand zum Feld",
    "Der Spaß der Kinder steht im Vordergrund – keine Tabelle, kein Ergebnisdruck"]},
  f4:{t:"4+1",z:[
    "4 Feldspieler und Torwart auf zwei Jugendtore",
    "Tore zählen nur aus der gegnerischen Hälfte – keine Weitschüsse aus der eigenen Hälfte",
    "Toraus: von der Torauslinie eindribbeln oder einpassen, der Gegner geht hinter die Mittellinie",
    "Der Torwart spielt mit: Eröffnung flach, ohne Abschlag",
    "Rückpass zum Torwart: ohne Hände – die Trainer begleiten, bestrafen nicht"]},
  /* v501 (Kachel): 3+1 spielt nach denselben Regeln wie 4+1, nur mit drei Feldspielern. */
  f3:{t:"3+1",z:[
    "3 Feldspieler und Torwart auf zwei Jugendtore",
    "Tore zählen nur aus der gegnerischen Hälfte – keine Weitschüsse aus der eigenen Hälfte",
    "Toraus: von der Torauslinie eindribbeln oder einpassen, der Gegner geht hinter die Mittellinie",
    "Der Torwart spielt mit: Eröffnung flach, ohne Abschlag",
    "Rückpass zum Torwart: ohne Hände – die Trainer begleiten, bestrafen nicht"]},
  funino:{t:"FUNiño",z:[
    "3 gegen 3 auf vier Minitore, ohne Torwart",
    "Tore zählen nur aus der Schusszone (6 m vor den Toren)",
    "Toraus: von der Torauslinie eindribbeln oder einpassen – kein Angreifer in der Schusszone",
    "Nach einem Tor: eindribbeln von der Torauslinie – kein Gegenspieler in der Schusszone",
    "Statt Eckball: vom Hütchen der Schusszone eindribbeln oder einpassen",
    "Penalty bei grobem Foul in der eigenen Schusszone: ein Kind dribbelt von der Mittellinie aufs Tor, ein Verteidiger steht in der Schusszone, alle anderen hinter dem Angreifer"]}
};
function fstRegelnHtml(hell,cfg){
  const pause=Math.max(0,(cfg&&cfg.wechsel!=null)?cfg.wechsel:FST_PAUSE);
  const karte=(k)=>`<div style="background:${hell?"#fff":"var(--surface)"};border-radius:14px;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
      <div style="font-size:var(--s-text);font-weight:800;color:${hell?"#475569":"var(--text2)"};text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">${esc(k.t)}</div>
      <ul style="margin:0;padding-left:18px;font-size:var(--s-text);line-height:1.55">${k.z.map(z=>`<li style="margin-bottom:4px">${esc(z)}</li>`).join("")}</ul></div>`;
  const alle={t:FST_REGELN.alle.t,z:FST_REGELN.alle.z.concat(pause?[`Zwischen den Spielen liegen ${pause} Minuten Trinkpause – zum Erholen und für den Platzwechsel`]:[])};
  /* v501: eine Regelkarte je Spielform, die auf den Feldern steht – mit den Feldnamen im Titel
     („4+1 · Käfig und 4+1 oben"). Ein Feld auf 3+1 bringt seine Karte mit, ohne 3+1 fehlt sie. */
  const felder=(cfg&&cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const formen=Object.keys(FST_FORMEN).filter(k=>felder.some(f=>(f.form||"funino")===k));
  const formKarte=k=>{ const namen=felder.map((f,i)=>(f.form||"funino")===k?fstFeldName(felder,i):null).filter(Boolean);
    const liste=namen.length>1?namen.slice(0,-1).join(", ")+" und "+namen[namen.length-1]:namen.join("");
    return karte({t:FST_REGELN[k].t+(liste?" · "+liste:""),z:FST_REGELN[k].z}); };
  return formen.map(formKarte).join("")+karte(alle)
    +`<div style="font-size:var(--s-klein);color:${hell?"#64748b":"var(--text3)"};margin:4px 0 10px">Nach den Durchführungsbestimmungen Kinderfußball des Fußballkreises Köln (gültig ab 01.08.2026), ergänzt um unsere Vereinbarungen.</div>`;
}
function fstRegelnOpen(){
  document.getElementById("fst-regeln")?.remove();
  const d=document.createElement("div"); d.id="fst-regeln";
  d.setAttribute("role","dialog"); d.setAttribute("aria-modal","true"); d.setAttribute("aria-label","Regeln");
  d.style.cssText="position:fixed;inset:0;background:#f1f5f9;z-index:1000;overflow:auto;-webkit-overflow-scrolling:touch;color:#0f172a;font-family:Inter,system-ui,sans-serif";
  d.innerHTML=`<div style="max-width:560px;margin:0 auto;padding:14px 14px 40px">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <div style="font-size:var(--s-teil);font-weight:900;flex:1">📖 So spielen wir</div>
      <button class="btn" onclick="document.getElementById('fst-regeln').remove()" aria-label="Schließen" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-teil)">✕</button>
    </div>
    ${fstRegelnHtml(true,((_htPub&&_htPub.row&&_htPub.row.config)||(_HT&&_HT.config)||{}))}
    <button class="btn btn-p" onclick="document.getElementById('fst-regeln').remove()" style="width:100%;min-height:48px;justify-content:center;font-size:var(--s-karte)">Zurück zum Spielplan</button>
  </div>`;
  document.body.appendChild(d);
}
/* ═══ v505 – Codex fuer den Platz ══════════════════════════════════════════════
   PO: „Wir brauchen eine Erweiterung in den Regeln: Verhalten auf dem und neben dem Platz, eine
   Art Codex, der bei uns am Platz gilt. Schau, welche Inhalte aus der Eltern-App wichtig waeren,
   damit unsere Gaeste davon wissen." Die Haltungs-Punkte stehen schon im Fairplay-Codex der
   Eltern-App – sie werden hier AUSGEWAEHLT, nicht abgeschrieben: aendert der Trainer dort einen
   Satz, aendert er sich auch fuer die Gaeste. Dazu vier Punkte, die nur am Platz gelten.
   Der Link geht ausdruecklich auch an die Eltern der Gastvereine und an unsere – deshalb sind
   alle Texte an Eltern gerichtet, nicht an Trainer. */
const FST_CODEX_EIGEN={
  platz:{emo:"🙌",t:"Oben spielen die Kinder unter sich"},   // Text rechnet fstZonenSatz aus
  feld: {emo:"🩹",t:"Nicht selbst aufs Feld",d:"Ob behandelt oder gewechselt wird, entscheidet das Trainerteam des Kindes. Bleibt bitte auch dann hinter der Linie, wenn es einmal wehtut – wir kümmern uns sofort."},
  hund: {emo:"🐕",t:"Geschwister und Hunde hinter der Linie",d:"Kleine Geschwister und Vierbeiner sind herzlich willkommen, aber bitte nicht auf den Spielfeldern. Bälle nachlaufen lenkt die Kinder ab und kann gefährlich werden."},
  rauch:{emo:"🚭",t:"Kein Rauchen, kein Alkohol am Kinderfeld",d:"Rund um die Spielfelder bleibt beides weg. Die Kinder schauen sich alles ab – auch das."}
};
/* Reihenfolge des Blattes: erst die Platz-Regel, dann die Haltung aus dem Fairplay-Codex,
   zuletzt die drei ortsgebundenen Punkte. Strings sind Titel aus FAIRPLAY_REGELN. */
const FST_CODEX_REIHE=["platz",
  "Anfeuern statt anweisen","Eine ruhige Stimme statt Stimmengewirr","Jedes Kind bejubeln",
  "Fehler gehören dazu","Trösten geht vor Analyse","Einsatz loben, nicht nur Tore",
  "Ergebnis ist Nebensache","Abstand zum Spielfeld halten",
  "feld","hund","rauch"];
function fstCodexPunkte(felder){
  const app=(typeof FAIRPLAY_REGELN!=="undefined")?FAIRPLAY_REGELN:[];
  const zone=fstZonenSatz(felder);
  return FST_CODEX_REIHE.map(k=>{
    const eig=FST_CODEX_EIGEN[k];
    if(eig)return (k==="platz")?(zone?{...eig,d:zone+" "+FST_FAN_SATZ}:null):eig;
    const r=app.find(x=>x.t===k);
    return r?{emo:r.emo,t:r.t,d:r.d}:null;
  }).filter(Boolean);
}
function fstCodexHtml(hell,felder){
  const p=fstCodexPunkte(felder);
  if(!p.length)return "";
  const zone=p[0]&&p[0].t===FST_CODEX_EIGEN.platz.t?p[0]:null;
  const rest=zone?p.slice(1):p;
  const karte=(inhalt,rand)=>`<div style="background:${hell?"#fff":"var(--surface)"};border-radius:14px;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.08)${rand?";border-left:5px solid "+rand:""}">${inhalt}</div>`;
  return (zone?karte(`<div style="font-size:var(--s-text);font-weight:800;margin-bottom:4px">${zone.emo} ${esc(zone.t)}</div>
      <div style="font-size:var(--s-text);line-height:1.55">${esc(zone.d)}</div>`,"#b91c1c"):"")
    +karte(`<div style="font-size:var(--s-text);font-weight:800;color:${hell?"#475569":"var(--text2)"};text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">Am Spielfeldrand</div>
      ${rest.map(x=>`<div style="display:flex;gap:9px;align-items:flex-start;padding:5px 0">
        <span style="font-size:var(--s-karte);line-height:1.3;flex:0 0 auto">${x.emo}</span>
        <div style="min-width:0"><b style="font-size:var(--s-text)">${esc(x.t)}</b>
        <div style="font-size:var(--s-text);line-height:1.5;color:${hell?"#475569":"var(--text2)"}">${esc(x.d)}</div></div>
      </div>`).join("")}`)
    +`<div style="font-size:var(--s-klein);color:${hell?"#94a3b8":"var(--text3)"};margin:4px 0 10px">Das gilt für alle am Platz – für unsere Familien genauso wie für eure. Danke, dass ihr es mittragt. 💚</div>`;
}
function fstCodexOpen(){
  const row=(typeof _htPub!=="undefined"&&_htPub&&_htPub.row)||(typeof _HT!=="undefined"?_HT:null)||{};
  const cfg=row.config||{};
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  document.getElementById("fst-codex")?.remove();
  const d=document.createElement("div"); d.id="fst-codex";
  d.setAttribute("role","dialog"); d.setAttribute("aria-modal","true"); d.setAttribute("aria-label","So gehen wir miteinander um");
  d.style.cssText="position:fixed;inset:0;background:#f1f5f9;z-index:1000;overflow:auto;-webkit-overflow-scrolling:touch;color:#0f172a;font-family:Inter,system-ui,sans-serif";
  d.innerHTML=`<div style="max-width:560px;margin:0 auto;padding:14px 14px 40px">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <div style="font-size:var(--s-teil);font-weight:900;flex:1">🤝 So gehen wir miteinander um</div>
      <button class="btn" onclick="document.getElementById('fst-codex').remove()" aria-label="Schließen" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-teil)">✕</button>
    </div>
    <div style="font-size:var(--s-text);color:#475569;line-height:1.55;margin-bottom:12px">Diese Seite dürft ihr gern an alle Eltern eurer Mannschaft weiterleiten – je mehr sie kennen, desto entspannter wird der Tag für die Kinder.</div>
    ${fstCodexHtml(true,felder)}
    <button class="btn btn-p" onclick="document.getElementById('fst-codex').remove()" style="width:100%;min-height:48px;justify-content:center;font-size:var(--s-karte)">Zurück zum Spielplan</button>
  </div>`;
  document.body.appendChild(d);
}
/* v488 PO: „Wo kann der Adler-Trainer das Turnier starten? Dann soll die Uhrzeit starten und
   der Spielplan entsprechend angepasst werden – starten wir um 10:18, alle Spiele um 3 Minuten
   nach hinten." Der Plan bleibt, wie er ist; nur die ANZEIGE verschiebt sich um die Differenz
   zwischen geplantem Beginn (start) und tatsaechlichem (startIst). Der oeffentliche Link
   laedt alle 30 s neu und zieht mit. */
function _fstMin(hhmm){ const m=/^(\d{1,2}):(\d{2})/.exec(String(hhmm||"")); return m?(+m[1])*60+(+m[2]):null; }
function _fstHhmm(min){ min=((min%1440)+1440)%1440; return String(Math.floor(min/60)).padStart(2,"0")+":"+String(min%60).padStart(2,"0"); }
function fstVerzug(cfg){ const a=_fstMin(cfg&&cfg.start), b=_fstMin(cfg&&cfg.startIst); return (a==null||b==null)?0:b-a; }
function fstZeitIst(zeit,cfg){ const v=fstVerzug(cfg); const m=_fstMin(zeit); return (m==null||!v)?(zeit||""):_fstHhmm(m+v); }
function _fstJetztHhmm(){ const d=new Date(); return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"); }
async function fstStarten(wert){
  const cfg=_fstCfgLesen(); cfg.startIst=wert||_fstJetztHhmm();
  if(await htPatch({config:cfg})){ const v=fstVerzug(cfg); toast(v?`▶️ Gestartet ${cfg.startIst} – Plan ${v>0?"+":""}${v} Min.`:`▶️ Gestartet ${cfg.startIst} – pünktlich`); fstRender(); }
}
async function fstStartZurueck(){ const cfg=_fstCfgLesen(); delete cfg.startIst; if(await htPatch({config:cfg}))fstRender(); }
/* Welche Runde laeuft gerade? Nur am Festivaltag und nur nach dem Start. */
function fstRundeJetzt(row){
  const cfg=(row&&row.config)||{};
  /* v489: Ist wirklich angepfiffen, gilt die Uhr – nicht die geplante Uhrzeit. */
  const st=fstUhrStand(row);
  if(st.phase==="laeuft")return {runde:st.runde,status:"laeuft"};
  if(st.phase==="pause"||st.phase==="ende")return st.naechste?{runde:st.naechste,status:"naechste"}:null;
  if(!cfg.startIst||!row.datum)return null;
  if(row.datum!==isoLokal())return null;
  const jetzt=_fstMin(_fstJetztHhmm()), dauer=Math.max(3,cfg.spieldauer||8);
  const runden=[...new Set((row.plan||[]).map(p=>p.runde))].sort((a,b)=>a-b);
  for(const r of runden){ const p=(row.plan||[]).find(x=>x.runde===r); const t=_fstMin(fstZeitIst(p&&p.zeit,cfg)); if(t!=null&&jetzt>=t&&jetzt<t+dauer)return {runde:r,status:"laeuft"}; }
  const naechste=runden.find(r=>{ const p=(row.plan||[]).find(x=>x.runde===r); const t=_fstMin(fstZeitIst(p&&p.zeit,cfg)); return t!=null&&t>jetzt; });
  return naechste?{runde:naechste,status:"naechste"}:null;
}
/* v488 PO: „Wo koennen optional die Ergebnisse eingetragen werden? Die externen Trainer
   ueber den Link, die Adler-Trainer in der App korrigieren und ergaenzen." Im Link laeuft das
   ueber den Helfer-Code (RPC heimturnier_ergebnis, wie beim alten Turnier); in der App direkt. */
function fstErgebnis(i){
  if(!htErgebnisseAn(_HT))return;   // v900: Ergebnisse aus – kein Eingabeblatt
  const plan=(_HT&&_HT.plan)||[]; const p=plan[i]; if(!p)return;
  const teams=_HT.teams||[]; const nm=k=>esc(teams[k]||("Team "+(k+1)));
  document.getElementById("fst-erg")?.remove();
  const d=document.createElement("div"); d.id="fst-erg";
  d.setAttribute("role","dialog"); d.setAttribute("aria-modal","true"); d.setAttribute("aria-label","Ergebnis eintragen");
  d.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10050;display:flex;align-items:flex-end;justify-content:center";
  const taste=(seite,delta,lbl)=>`<button class="btn" onclick="fstErgTor(${i},'${seite}',${delta})" aria-label="${lbl}" style="min-width:52px;min-height:52px;justify-content:center;font-size:var(--s-teil)">${delta>0?"+":"−"}</button>`;
  d.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px 16px 0 0;padding:16px;width:100%;max-width:560px;box-shadow:0 -6px 30px rgba(0,0,0,.3)">
    <div style="font-weight:800;font-size:var(--s-karte);text-align:center">${nm(p.a)} <span style="color:var(--text3)">vs</span> ${nm(p.b)}</div>
    <div style="display:flex;align-items:center;justify-content:center;gap:12px;margin:14px 0">
      <span style="display:inline-flex;align-items:center;gap:4px">${taste("ta",-1,"Tor zurücknehmen")}<b id="fst-erg-ta" style="min-width:36px;text-align:center;font-size:28px">${p.ta==null?0:p.ta}</b>${taste("ta",1,"Tor")}</span>
      <span style="font-weight:900;font-size:var(--s-seite)">:</span>
      <span style="display:inline-flex;align-items:center;gap:4px">${taste("tb",-1,"Tor zurücknehmen")}<b id="fst-erg-tb" style="min-width:36px;text-align:center;font-size:28px">${p.tb==null?0:p.tb}</b>${taste("tb",1,"Tor")}</span>
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn btn-sm btn-d" onclick="fstErgLoeschen(${i})">Ergebnis löschen</button>
      <button class="btn btn-p" onclick="document.getElementById('fst-erg').remove();fstRender()" style="flex:1;min-height:48px">Fertig</button>
    </div></div>`;
  document.body.appendChild(d);
}
async function fstErgTor(i,seite,delta){
  const plan=(_HT.plan||[]).slice(); const p={...plan[i]};
  p.ta=Math.max(0,(p.ta==null?0:p.ta)+(seite==="ta"?delta:0)); p.tb=Math.max(0,(p.tb==null?0:p.tb)+(seite==="tb"?delta:0));
  plan[i]=p;
  if(await htPatch({plan})){ const el=document.getElementById("fst-erg-"+seite); if(el)el.textContent=String(seite==="ta"?p.ta:p.tb); }
}
async function fstErgLoeschen(i){
  const plan=(_HT.plan||[]).slice(); const p={...plan[i]}; delete p.ta; delete p.tb; plan[i]=p;
  if(await htPatch({plan})){ document.getElementById("fst-erg")?.remove(); fstRender(); }
}
/* ═══ v489 – Gemeinsamer Anpfiff je Runde ═══════════════════════════════════
   PO: „Jedes Spiel im Festival soll gemeinsam angepfiffen werden … dann läuft im
   Spielplan live ein Countdown, den jeder Trainer sieht, egal ob Adler oder extern …
   gekoppelt mit dem Liveticker und den Auswechslungen … gestartet werden kann an
   beiden Stellen." Umgesetzt wie die Spieluhr: EIN Anker-Zeitstempel in
   config.uhr={runde,start,dauer}. Niemand sendet Sekunden – jedes Gerät rechnet die
   Restzeit selbst aus dem Anker. Derselbe Anker geht in die matchday-Zeilen der
   Adler-Teams dieser Runde, damit Ticker und Wechsel dieselbe Zeit zeigen.
   Kacheln: nach Ablauf zählt die Trinkpause rückwärts · Ton und Vibration auf dem
   Gerät, das angepfiffen hat · alle Adler-Teams der Runde starten mit. */
/* v504: Unsere Spiele je Adler-Team aus einer heimturnier-Zeile – für „Teams festlegen",
   „③ Ergebnisse", den Trainer-Ticker und den Eltern-Ticker dieselbe Rechnung. Adler 1 ist das
   erste Team im Plan, das „Adler" heisst, Adler 2 das zweite. Je Spiel: Runde, Gegner, Feld,
   Seite (a/b) und der Stand aus unserer Sicht. */
function fstAdlerSpiele(row){
  const plan=(row&&row.plan)||[], teams=(row&&row.teams)||[], cfg=(row&&row.config)||{};
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const namen=felder.map((f,i)=>fstFeldName(felder,i));
  const spiele={}, mitErg=htErgebnisseAn(row);   // v900: Ergebnisse aus – kein Stand im Ticker
  const unsere=[]; teams.forEach((n,i)=>{ if(/adler/i.test(String(n||"")))unsere.push(i); });
  unsere.forEach((idx,k)=>{
    spiele[k+1]=plan.map((x,i)=>({x,i})).filter(({x})=>x.a===idx||x.b===idx).map(({x,i})=>({
      idx:i,runde:x.runde,zeit:x.zeit||"",feld:x.feld||1,feldName:namen[(x.feld||1)-1]||("Feld "+(x.feld||1)),
      seite:x.a===idx?"a":"b",gegner:teams[x.a===idx?x.b:x.a]||"",
      tore:(!mitErg||x.ta==null)?null:(x.a===idx?x.ta:x.tb),gegentore:(!mitErg||x.ta==null)?null:(x.a===idx?x.tb:x.ta)}));
  });
  return spiele;
}
/* Ticker-Ereignisse in Absätze je Spiel: [{runde, spiel, events}] – neueste Runde zuerst,
   Ereignisse ohne Runde (alte Zeilen, Eltern-Helfer ohne Plan) in einem Absatz ohne Kopf. */
function tickerAbsaetze(events,spiele){
  const gruppen=[], je={};
  (events||[]).forEach(e=>{ const r=e.runde==null?0:Number(e.runde); if(!je[r]){je[r]={runde:r,spiel:(spiele||[]).find(p=>p.runde===r)||null,events:[]};gruppen.push(je[r]);} je[r].events.push(e); });
  return gruppen.sort((a,b)=>b.runde-a.runde);
}
let _fstAudio=null, _fstSignalFuer=null, _fstUhrTimer=null, _fstUhrMarke="";
function _fstMmSs(sec){ sec=Math.max(0,Math.round(sec)); return Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0"); }
function fstUhrStand(row){
  const cfg=(row&&row.config)||{}, u=cfg.uhr, plan=(row&&row.plan)||[];
  const runden=[...new Set(plan.map(p=>p.runde))].sort((a,b)=>a-b);
  if(!u||!u.start||!runden.length)return {phase:"aus",runde:null,rest:0,naechste:runden[0]||null,runden};
  const dauer=Math.max(1,u.dauer||cfg.spieldauer||8)*60;
  const pause=Math.max(0,cfg.wechsel==null?FST_PAUSE:cfg.wechsel)*60;
  const weg=(Date.now()-new Date(u.start).getTime())/1000;
  const naechste=runden.find(r=>r>u.runde)||null;
  if(weg<dauer)   return {phase:"laeuft",runde:u.runde,rest:dauer-weg,naechste,runden};
  if(naechste&&weg<dauer+pause)return {phase:"pause",runde:u.runde,rest:dauer+pause-weg,naechste,runden};
  return {phase:"ende",runde:u.runde,rest:0,naechste,runden};
}
/* Welche Felder spielen in dieser Runde – als Zeile unter der Uhr. */
function _fstRundeFelder(row,r){
  const cfg=(row&&row.config)||{}, felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  return [...new Set(((row&&row.plan)||[]).filter(p=>p.runde===r).map(p=>fstFeldName(felder,(p.feld||1)-1)))].join(" · ");
}
function fstUhrInnen(row,st,trainer){
  const gross="font-size:44px;font-weight:900;line-height:1;letter-spacing:1px;font-variant-numeric:tabular-nums";
  const knopf=(r,txt)=>trainer?`<button class="btn btn-p" onclick="fstAnpfiff(${r})" style="width:100%;min-height:52px;margin-top:10px"><i class="ti ti-whistle"></i>${txt}</button>`:"";
  if(st.phase==="aus")
    return `<div style="font-size:var(--s-text);font-weight:700;opacity:.85">${st.naechste?`Runde ${st.naechste} steht bereit`:"Noch kein Spielplan"}</div>
      <div style="font-size:var(--s-text);opacity:.75;margin-top:2px">${st.naechste?"Alle Felder werden gemeinsam angepfiffen.":""}</div>
      ${st.naechste?knopf(st.naechste,`Runde ${st.naechste} anpfeifen`):""}`;
  if(st.phase==="laeuft")
    return `<div style="font-size:var(--s-text);font-weight:800">▶ Runde ${st.runde} läuft</div>
      <div id="fst-uhr-zeit" style="${gross};margin:6px 0 2px">${_fstMmSs(st.rest)}</div>
      <div style="font-size:var(--s-klein);opacity:.8">${esc(_fstRundeFelder(row,st.runde))}</div>`;
  if(st.phase==="pause")
    return `<div style="font-size:var(--s-text);font-weight:800">⏸ Zeit um – Runde ${st.runde} ist durch</div>
      <div id="fst-uhr-zeit" style="${gross};margin:6px 0 2px">${_fstMmSs(st.rest)}</div>
      <div style="font-size:var(--s-klein);opacity:.8">bis zum Anpfiff von Runde ${st.naechste}</div>
      ${knopf(st.naechste,`Runde ${st.naechste} anpfeifen`)}`;
  return `<div style="font-size:var(--s-text);font-weight:800">⏹ Runde ${st.runde} ist durch</div>
    <div style="font-size:var(--s-text);opacity:.8;margin-top:2px">${st.naechste?`Runde ${st.naechste} wartet auf den Anpfiff.`:"Das war die letzte Runde – danke euch allen!"}</div>
    ${st.naechste?knopf(st.naechste,`Runde ${st.naechste} anpfeifen`):""}`;
}
function _fstUhrFarbe(st){
  if(st.phase==="laeuft")return {bg:"linear-gradient(135deg,#15803d,#16a34a)",fg:"#fff"};
  if(st.phase==="pause") return {bg:"linear-gradient(135deg,#b45309,#d97706)",fg:"#fff"};
  return {bg:"linear-gradient(135deg,#1e3a8a,#2563eb)",fg:"#fff"};
}
/* Malt die Uhr. Laeuft nur die Zeit weiter, wird bloss die Ziffernzeile getauscht –
   sonst wuerde der Knopf unter dem Finger des Trainers jede Sekunde neu entstehen. */
function fstUhrMalen(){
  const el=document.getElementById("fst-uhr"); if(!el)return;
  const trainer=!(typeof _htPub!=="undefined"&&_htPub);
  const row=(typeof _htPub!=="undefined"&&_htPub&&_htPub.row)||_HT; if(!row)return;
  const st=fstUhrStand(row);
  const marke=st.phase+"|"+st.runde+"|"+st.naechste;
  if(marke===_fstUhrMarke){
    const z=document.getElementById("fst-uhr-zeit");
    if(z){ z.textContent=_fstMmSs(st.rest); return; }
  }
  _fstUhrMarke=marke;
  const f=_fstUhrFarbe(st);
  el.style.cssText=`background:${f.bg};color:${f.fg};border-radius:16px;padding:14px;margin-bottom:10px;text-align:center;box-shadow:0 4px 16px rgba(0,0,0,.18)`;
  el.innerHTML=fstUhrInnen(row,st,trainer);
  if(st.phase!=="laeuft"&&_fstSignalFuer!=null&&_fstSignalFuer===st.runde){ _fstSignalFuer=null; _fstSignal(); }
}
function fstUhrTicken(){ clearInterval(_fstUhrTimer); _fstUhrMarke=""; fstUhrMalen();
  _fstUhrTimer=setInterval(()=>{ if(!document.getElementById("fst-uhr")){clearInterval(_fstUhrTimer);return;} fstUhrMalen(); },1000); }
/* Ton nur auf dem Geraet, das angepfiffen hat: der Tastendruck erlaubt die Audioausgabe. */
function _fstTonVorbereiten(){ try{ const A=window.AudioContext||window.webkitAudioContext; if(A&&!_fstAudio)_fstAudio=new A(); if(_fstAudio&&_fstAudio.state==="suspended")_fstAudio.resume(); }catch(e){} }
function _fstSignal(){
  try{ navigator.vibrate&&navigator.vibrate([220,120,220]); }catch(e){}
  try{ if(!_fstAudio)return;
    [0,0.36].forEach(t=>{ const o=_fstAudio.createOscillator(), g=_fstAudio.createGain();
      o.type="sine"; o.frequency.value=880; o.connect(g); g.connect(_fstAudio.destination);
      const s=_fstAudio.currentTime+t;
      g.gain.setValueAtTime(0.0001,s); g.gain.exponentialRampToValueAtTime(0.35,s+0.02); g.gain.exponentialRampToValueAtTime(0.0001,s+0.3);
      o.start(s); o.stop(s+0.32); });
  }catch(e){}
}
/* Anpfiff aus dem Festival-Plan. Setzt den Anker, zieht die geplanten Zeiten auf die
   Wirklichkeit nach (die angepfiffene Runde steht ab jetzt) und startet die Spieluhren. */
async function fstAnpfiff(runde){
  /* v490 PO: „Anpfiff dürfen nur die Adler-Trainer, kein externer." Drei Schlösser: der Knopf
     wird nur im Trainer-Fenster gezeichnet, _HT gibt es nur dort, und die Datenbank lässt das
     Schreiben von config ohnehin nur angemeldeten Trainern zu (der Gäste-Code kann per
     RPC ausschliesslich Tore setzen). */
  if(!_HT||(typeof _htPub!=="undefined"&&_htPub))return;
  const cfg=_fstCfgLesen(), plan=_HT.plan||[];
  const st=fstUhrStand(_HT);
  const r=runde||st.naechste||st.runden[0];
  if(!r){toast("Erst den Spielplan erstellen","err");return;}
  _fstTonVorbereiten();
  const anker=new Date().toISOString();
  cfg.uhr={runde:r,start:anker,dauer:Math.max(3,cfg.spieldauer||8)};
  const geplant=_fstMin((plan.find(p=>p.runde===r)||{}).zeit), basis=_fstMin(cfg.start);
  if(geplant!=null&&basis!=null)cfg.startIst=_fstHhmm(basis+(_fstMin(_fstJetztHhmm())-geplant));
  if(await htPatch({config:cfg})){
    _fstSignalFuer=r;
    fstMatchdayAnpfiff(_HT,r,anker);
    toast(`▶️ Runde ${r} angepfiffen`);
    fstRender();
  }
}
async function fstUhrStoppen(){
  const cfg=_fstCfgLesen(); delete cfg.uhr; _fstSignalFuer=null;
  if(await htPatch({config:cfg})){ toast("Uhr zurückgesetzt"); fstRender(); }
}
/* Derselbe Anker in die matchday-Zeilen der Adler-Teams, die in dieser Runde spielen:
   Team 1 liegt auf dem Datum, Team n auf „datum__tn" – so liest die Spieluhr im
   Spieltag dieselbe Zeit, und Ticker wie Wechsel-Timer haengen daran. */
async function fstMatchdayAnpfiff(row,runde,anker,ausser){
  const cfg=(row&&row.config)||{}, teams=(row&&row.teams)||[], plan=(row&&row.plan)||[];
  if(!row||!row.datum)return;
  const drin=new Set(plan.filter(p=>p.runde===runde).flatMap(p=>[p.a,p.b]));
  const dauer=Math.max(3,cfg.spieldauer||8);
  let n=0, angezeigtSpielt=false;
  const gezeigt=(typeof spieltagTeam!=="undefined")?spieltagTeam:1;
  for(let i=0;i<teams.length;i++){
    if(!/adler/i.test(String(teams[i]||"")))continue;
    n++;
    if(n===gezeigt&&drin.has(i))angezeigtSpielt=true;
    if(!drin.has(i))continue;
    const key=n===1?row.datum:`${row.datum}__t${n}`;
    if(ausser&&key===ausser)continue;
    try{await fetch(`${SB_URL}/rest/v1/matchday?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},
      body:JSON.stringify({datum:key,half:1,clock_status:"running",started_at:anker,paused_ms:0,spieldauer_min:dauer,halbzeiten:1})});}catch(e){}
  }
  if(typeof mcLoad==="function"&&typeof spieltagRawDate==="function"&&spieltagRawDate()===row.datum){try{mcLoad();}catch(e){}}
  /* v493: „Teams festlegen" liest Feld, Spielform und Gegner aus dem Plan – nach dem Anpfiff
     gilt die nächste Runde, also die Ansicht mitziehen. */
  if(typeof teamPlanNachziehen==="function"){try{teamPlanNachziehen();}catch(e){}}
  /* v496 PO: „Rotations-Timer immer mit dem Countdown gleichzeitig starten. Kann bei Bedarf
     angehalten werden." In der App tat der Anpfiff das längst (mcStart ruft rotStart); der
     zentrale Anpfiff im Planer ging daran vorbei. Jetzt läuft er hier mit – aber nur, wenn das
     angezeigte Team in dieser Runde auch spielt. Das Wechsel-Intervall ist die halbe Spielzeit
     (PO-Kachel): bei 8 Minuten also einer in der Mitte und einer am Ende. */
  if(typeof rotStart==="function"){
    try{
      if(angezeigtSpielt){
        if(typeof rotIntervalMin!=="undefined"){
          rotIntervalMin=Math.max(1,Math.round(dauer/2));
          const sel=document.getElementById("rot-interval"); if(sel)sel.value=String(rotIntervalMin);
        }
        /* Nur den Rundenzähler auf 0 – rotReset() fragt bei erfassten Zeiten nach und
           würde beim Anpfiff einen Dialog aufmachen; die gesammelten Spielzeiten des Tages
           bleiben ohnehin stehen, sie sind die Grundlage der fairen Einteilung. */
        if(typeof rotElapsed!=="undefined")rotElapsed=0;
        rotStart();
      }
    }catch(e){}
  }
}
/* Gegenrichtung: der Anpfiff an der Spieluhr im Spieltag startet die Festival-Runde mit
   demselben Anker – damit zeigt der Gast-Link dieselbe Restzeit. */
async function fstAppAnpfiff(anker){
  if(typeof spieltagRawDate!=="function")return;
  const datum=spieltagRawDate(); let row=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/heimturnier?datum=eq.${encodeURIComponent(datum)}&select=id,datum,config,teams,plan&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)row=((await r.json())||[])[0]||null;}catch(e){}
  if(!row||!fstIst(row)||!((row.plan||[]).length))return;
  const cfg=row.config||{}, st=fstUhrStand(row);
  const r=st.phase==="aus"?st.naechste:(st.naechste||st.runde);
  if(!r)return;
  cfg.uhr={runde:r,start:anker,dauer:Math.max(3,cfg.spieldauer||8)};
  const geplant=_fstMin((row.plan.find(p=>p.runde===r)||{}).zeit), basis=_fstMin(cfg.start);
  if(geplant!=null&&basis!=null)cfg.startIst=_fstHhmm(basis+(_fstMin(_fstJetztHhmm())-geplant));
  try{await fetch(`${SB_URL}/rest/v1/heimturnier?id=eq.${row.id}`,{method:"PATCH",headers:sbAuthHeaders(),
    body:JSON.stringify({config:cfg,updated_at:new Date().toISOString()})});}catch(e){}
  if(_HT&&_HT.id===row.id){_HT.config=cfg;}
  fstMatchdayAnpfiff({...row,config:cfg},r,anker,typeof spieltagKey==="function"?spieltagKey():null);
  if(typeof toast==="function")toast(`▶️ Runde ${r} im Festival angepfiffen`);
}
let _fstTauschWahl=null;
async function fstTausch(i,seite){
  const plan=(_HT&&_HT.plan||[]).slice(); if(!plan[i])return;
  if(!_fstTauschWahl){ _fstTauschWahl={i,seite}; fstRender(); toast("Jetzt das Team antippen, mit dem getauscht wird"); return; }
  const w=_fstTauschWahl; _fstTauschWahl=null;
  if(w.i===i&&w.seite===seite){ fstRender(); return; }
  const a={...plan[w.i]}, b={...plan[i]};
  const t=a[w.seite]; a[w.seite]=b[seite]; b[seite]=t;
  plan[w.i]=a; plan[i]=b;
  if(a.a===a.b||b.a===b.b){ toast("So spielt ein Team gegen sich selbst","err"); fstRender(); return; }
  const doppelt=[a,b].filter(p=>plan.some(q=>q!==p&&q.runde===p.runde&&[q.a,q.b].some(x=>x===p.a||x===p.b)));
  if(await htPatch({plan})){ toast(doppelt.length?`Getauscht – Achtung: in Runde ${doppelt[0].runde} spielt ein Team zweimal`:"Getauscht ✓"); fstRender(); }
}
/* v500 PO: „Wenn ich in dieser Kachel etwas ändere, z. B. ein Feld hinzufüge, schließt sich das
   Fenster sofort und die Maske darunter wird sichtbar und startet in der Mitte." Das Fenster
   blieb – aber seit v497 steckt die Vorbereitung in einem Klappblock, und jeder Neuaufbau nach
   dem Speichern baute ihn zugeklappt neu; die Ansicht sprang auf den Plan darunter. Was der
   Trainer aufgeklappt hat, bleibt beim Neuaufbau offen, und die Scrollposition bleibt stehen. */
function _fstOffenMerken(el){
  const offen=new Set([...el.querySelectorAll("details[id][open]")].map(d=>d.id));
  const roller=el.closest("#hturnier-modal")||el; const y=roller.scrollTop;
  return ()=>{ offen.forEach(id=>{const d=document.getElementById(id); if(d)d.open=true;}); if(y)roller.scrollTop=y; };
}
function fstRender(){
  const el=document.getElementById("ht-body"); if(!el||!_HT)return;
  const wiederher=_fstOffenMerken(el);
  const cfg=_HT.config||{}, vereine=cfg.vereine||[];
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const teams=fstTeamsBauen(vereine);
  const plan=_HT.plan||[];
  const fld="box-sizing:border-box;padding:9px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text);min-height:44px";
  const bedarf=fstBedarf(teams,{...cfg,felder});
  const kinderGesamt=vereine.reduce((a,v)=>a+(v.kinder||0),0);
  const platz=felder.reduce((a,f)=>a+_fstF(f.form).auf*2,0);

  const vHtml=vereine.map((v,i)=>`<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
      <input value="${esc(v.name||"")}" onchange="fstVereinSet(${i},'name',this.value)" aria-label="Vereinsname" style="${fld};flex:1;min-width:0">
      <input type="number" min="0" max="40" value="${v.kinder||0}" onchange="fstVereinSet(${i},'kinder',this.value)" aria-label="Kinder" title="angereiste Kinder" style="${fld};width:60px;text-align:center">
      <select onchange="fstVereinSet(${i},'teams',this.value)" aria-label="Teams" title="Teams dieses Vereins" style="${fld};width:64px">${[1,2,3,4].map(n=>`<option value="${n}"${(v.teams||1)===n?" selected":""}>${n}×</option>`).join("")}</select>
      <button class="btn btn-sm" onclick="fstVereinWeg(${i})" aria-label="${esc(v.name||"Verein")} entfernen" style="min-width:44px;justify-content:center">✕</button>
    </div>`).join("");

  const vorschlag=fstFelderVorschlag(teams.length);
  const gekuerzt=fstFelderKuerzen(felder,teams);
  const passt=vorschlag.length===felder.length;

  el.innerHTML=`
    <div style="display:flex;gap:8px;margin-bottom:10px">
      <input id="fst-datum" type="date" value="${esc(_HT.datum||"")}" onchange="fstZeitSpeichern()" style="${fld};flex:1">
      <button class="btn btn-sm" onclick="htShare()" title="Spielplan-Link an Gast-Trainer, Gast-Eltern und unsere Eltern schicken"><i class="ti ti-share"></i>Teilen</button>
    </div>${typeof fpOpen==="function"?'<button class="btn" onclick="fpOpen()" style="width:100%;min-height:48px;margin-bottom:10px">🧮 Festival-Planer: Teams und Felder rechnen</button>':""}

    ${plan.length?`<details id="fst-vorbereitung" style="margin:12px 0;border:var(--border-s);border-radius:12px;background:var(--surface2)">
      <summary style="cursor:pointer;min-height:44px;display:flex;align-items:center;padding:0 12px;font-size:var(--s-text);font-weight:800;color:var(--text2)">⚙️ Vereine, Felder und Zeiten ändern</summary>
      <div style="padding:2px 12px 12px">`:""}

    <div style="font-size:var(--s-text);font-weight:800;margin:14px 0 6px">${plan.length?"":"1 · "}${cfg.anlass==="heimspiel"?"Wer spielt mit?":"Wer kommt?"}</div>
    ${vereine.length?vHtml:'<div style="font-size:var(--s-text);color:var(--text3);margin-bottom:6px">Noch kein Verein eingetragen.</div>'}
    <div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:6px">Name · angereiste Kinder · Teams (Vorschlag der App, änderbar)</div>
    <details id="fst-gegner-db" hidden style="margin-bottom:6px">
      <summary style="cursor:pointer;min-height:44px;display:flex;align-items:center;gap:6px;font-size:var(--s-text);font-weight:700;color:var(--text2)">📇 Aus der Gegner-Datenbank wählen <span id="fst-gegner-zahl" style="font-weight:400;color:var(--text3)"></span></summary>
      <div style="font-size:var(--s-klein);color:var(--text3);margin:0 0 6px">Tippen fügt den Verein hinzu.</div>
      <div id="fst-gegner" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px"></div>
    </details>
    <button class="btn btn-sm" onclick="fstVereinPlus()" style="width:100%;margin-bottom:4px"><i class="ti ti-plus"></i>Verein hinzufügen</button>
    <div id="fst-einteilung" style="font-size:var(--s-klein);color:var(--text3);margin-bottom:6px">Unsere Kinder kommen aus „Teams festlegen“ …</div>
    ${teams.length?`<div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:10px">➜ <b>${teams.length} Teams</b>, ${kinderGesamt} Kinder: ${esc(teams.map(t=>t.name+" ("+t.kinder+")").join(" · "))}</div>`:""}

    <div style="font-size:var(--s-text);font-weight:800;margin:14px 0 6px">${plan.length?"":"2 · "}Felder aufbauen</div>
    ${felder.map((f,i)=>{const F=_fstF(f.form);const name=fstFeldName(felder,i);return `<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
      <input id="fst-feld-name-${i}" value="${esc(name)}" aria-label="Name Feld ${i+1}" onchange="fstFeldNameSet(${i},this.value)" style="${fld};width:92px;font-weight:800;color:${F.farbe}">
      <div class="seg-ctrl" role="group" aria-label="Spielform Feld ${i+1} (${esc(name)})" style="flex:1">${Object.entries(FST_FORMEN).map(([k,v])=>`<button class="seg-btn${f.form===k?" active":""}" onclick="fstFeldSet(${i},'${k}')" aria-pressed="${f.form===k?"true":"false"}">${v.label}</button>`).join("")}</div>
      <button class="btn btn-sm" onclick="fstFeldWeg(${i})" aria-label="Feld ${esc(name)} entfernen" style="min-width:44px;justify-content:center"${felder.length<=1?" disabled":""}>✕</button>
    </div>`;}).join("")}
    <div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:6px">🥅 ${felder.map((f,i)=>`${esc(fstFeldName(felder,i))}: ${_fstF(f.form).tore}`).join(" · ")} – Namen wie am Platz, antippen zum Ändern</div>
    <div style="display:flex;gap:6px;margin-bottom:6px">
      <button class="btn btn-sm" onclick="fstFeldPlus()" style="flex:1"><i class="ti ti-plus"></i>Feld</button>
      <button class="btn btn-sm" onclick="fstFelderAuto()" style="flex:1"${passt?" disabled":""}><i class="ti ti-wand"></i>${passt?"passt":(vorschlag.length===1?"1 Feld vorschlagen":`${vorschlag.length} Felder vorschlagen`)}</button>
    </div>
    <div style="font-size:var(--s-klein);color:${passt?"var(--text2)":"var(--amber)"};margin-bottom:10px">${passt
      ? `Alle ${teams.length} Teams spielen gleichzeitig · ${platz} Kinder auf den Feldern`
      : gekuerzt.length<felder.length
        ? `${teams.length} Teams brauchen ${gekuerzt.length} Feld${gekuerzt.length===1?"":"er"} – beim Erstellen des Plans bleiben ${esc(gekuerzt.map((f,i)=>fstFeldName(gekuerzt,i)).join(", "))}.`
        : `Bei ${teams.length} Teams und ${felder.length} Feld${felder.length===1?"":"ern"} spielt nicht jeder gleichzeitig – ${vorschlag.length} Feld${vorschlag.length===1?" passt":"er passen"} genau.`}</div>

    <div style="font-size:var(--s-text);font-weight:800;margin:14px 0 6px">${plan.length?"":"3 · "}Zeitplan</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px">
      <label style="font-size:var(--s-klein);color:var(--text2)">Beginn<input id="fst-start" type="time" value="${esc(cfg.start||FST_START)}" onchange="fstZeitSpeichern()" style="${fld};width:100%"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Gesamt (Min.)<input id="fst-dauer" type="number" min="20" max="180" step="5" value="${cfg.dauer||60}" onchange="fstZeitSpeichern()" style="${fld};width:100%"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Spielzeit (Min.)${cfg.spieldauerManuell?"":" · errechnet"}<input id="fst-spiel" type="number" min="3" max="20" value="${_fstSpielzeitAnwenden(cfg).spieldauer||8}" onchange="fstSpielzeitHand()" style="${fld};width:100%"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Trinkpause (Min.)<input id="fst-wechsel" type="number" min="0" max="10" value="${cfg.wechsel==null?FST_PAUSE:cfg.wechsel}" onchange="fstZeitSpeichern()" title="Pause zwischen zwei Runden – trinken und Feld wechseln" style="${fld};width:100%"></label>
    </div>
    ${teams.length>1?(()=>{ const o=fstSpielzeitOptimal(teams.length,{...cfg,felder:fstFelderKuerzen(cfg.felder||FST_STANDARD_FELDER,teams)});
        const k=Math.min(((cfg.felder&&cfg.felder.length)?fstFelderKuerzen(cfg.felder,teams):FST_STANDARD_FELDER).length,Math.floor(teams.length/2));
        const hi=Math.ceil(o.runden*k*2/teams.length), lo=o.spieleJeTeam;
        return `<div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:10px;line-height:1.5">⏱️ Empfohlen: <b>${o.min} Min. je Spiel</b> · ${o.runden} Runden · jedes Team ${lo===hi?lo:lo+"–"+hi} Spiele · ${o.rest?`${o.rest} Min. bleiben frei`:`füllt die ${cfg.dauer||60} Min. genau`}. Keine Spiele zwischen Teams desselben Vereins.
          ${cfg.spieldauerManuell&&Number(cfg.spieldauer)!==o.min?`<button class="btn btn-sm" onclick="fstSpielzeitAuto()" style="margin-top:6px;width:100%">Empfehlung übernehmen (${o.min} Min.)</button>`:""}</div>`; })():""}

    ${plan.length?"":fstErgSchalterHtml()}
    <button class="btn${plan.length?" btn-sm":" btn-p"}" onclick="fstPlanErstellen()" style="width:100%;min-height:${plan.length?"44":"52"}px"${teams.length<2?" disabled":""}><i class="ti ti-calendar-event"></i>${plan.length?"Spielplan neu erstellen":"Spielplan erstellen"}</button>
    ${plan.length?`</div></details>`:""}

    ${plan.length?`<div style="font-size:var(--s-text);font-weight:800;margin:16px 0 6px">Der Plan <span style="font-weight:400;color:var(--text3)">· ${plan.length} Spiele</span></div>
      <div id="fst-uhr" data-rolle="trainer"></div>
      ${fstErgSchalterHtml()}
      ${cfg.startIst
        ? `<div style="display:flex;align-items:center;gap:8px;background:var(--green-bg,#dcfce7);border-radius:12px;padding:8px 10px;margin-bottom:8px">
            <span style="font-size:var(--s-text);font-weight:800;flex:1">🕘 Zeitplan ${fstVerzug(cfg)?`${fstVerzug(cfg)>0?"+":""}${fstVerzug(cfg)} Min. verschoben`:"pünktlich"} · Beginn ${esc(cfg.startIst)}</span>
            <input type="time" value="${esc(cfg.startIst)}" onchange="fstStarten(this.value)" aria-label="Tatsächlicher Beginn" style="${fld};width:122px;padding:6px">
            <button class="btn btn-sm" onclick="${cfg.uhr?"fstUhrStoppen()":"fstStartZurueck()"}" aria-label="${cfg.uhr?"Uhr zurücksetzen":"Start zurücksetzen"}">↺</button>
          </div>`
        : ""}
      ${fstAufwaermZeile(_HT)?`<div style="font-size:var(--s-klein);color:var(--text2);background:var(--surface2);border-radius:10px;padding:8px 10px;margin-bottom:8px">🔥 <b>Aufwärmen vor der ersten Runde:</b> ${fstAufwaermZeile(_HT)}</div>`:""}
      ${fstAufwKeins(cfg)?`<div class="fst-aufw-keins" style="font-size:var(--s-klein);color:var(--text2);background:var(--surface2);border-radius:10px;padding:8px 10px;margin-bottom:8px">🔥 <b>Aufwärmen:</b> kein Feld zugewiesen – vor uns läuft ein anderes Turnier.</div>`:""}
      ${fstZuKleinHtml(plan,fstTeamsBauen(cfg.vereine||[]),felder)}
      <div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:6px">${_fstTauschWahl?"Tauschen: jetzt das zweite Team antippen":"Teams antippen zum Tauschen"+(htErgebnisseAn(_HT)?" · Ergebnis rechts antippen":"")}</div>
      ${fstPlanHtml(plan,_HT.teams||[],felder,true,cfg)}
      <button class="btn" onclick="htShare()" style="width:100%;min-height:48px;margin-top:8px"><i class="ti ti-share"></i>Spielplan-Link teilen</button>
      ${fstImTerminSchalterHtml()}
      <div style="font-size:var(--s-klein);color:var(--text3);margin:4px 0 6px">Zum Weitergeben an alle: Gast-Trainer, Gast-Eltern und unsere Eltern. Nur zum Ansehen.</div>
      ${_HT.edit_code&&htErgebnisseAn(_HT)?`<button class="btn btn-sm" onclick="htShareErgebnis()" style="width:100%;margin-top:2px"><i class="ti ti-pencil"></i>Ergebnis-Link (Anzeigetisch)</button>
      <div style="font-size:var(--s-klein);color:var(--text3);margin:4px 0 6px">Trägt den Schreib-Code: wer ihn hat, darf Ergebnisse eintragen – sonst nichts. Nur an den Anzeigetisch und die Gast-Trainer, nicht in die Eltern-Gruppe.</div>`:""}`:""}

    ${fstAufwWahlHtml(cfg)}
    ${typeof fstBuntWahlHtml=="function"?fstBuntWahlHtml(cfg):""}
    <div style="font-size:var(--s-text);font-weight:800;margin:16px 0 6px">Infos für die Gäste</div>
    <textarea id="fst-infos" rows="4" onchange="fstZeitSpeichern()" style="${fld};width:100%;resize:vertical">${esc(cfg.infos||HT_INFOS_VORLAGE)}</textarea>

    <div style="display:flex;gap:8px;margin-top:14px">
      <button class="btn btn-sm" onclick="htListe()"><i class="ti ti-arrow-left"></i>Übersicht</button>
      <button class="btn btn-sm btn-d" style="margin-left:auto" onclick="htDelete()"><i class="ti ti-trash"></i>Löschen</button>
    </div>`;
  wiederher();
  fstGegnerChips();
  fstEinteilungSync();
  fstUhrTicken();
}
/* Schnellwahl aus der Gegner-Datenbank – tippen statt abtippen. */
async function fstGegnerChips(){
  const box=document.getElementById("fst-gegner"); if(!box)return;
  if(!window._htGegner){
    try{const r=await fetch(`${SB_URL}/rest/v1/gegner?select=name&order=name.asc&limit=40`,{headers:sbAuthHeaders()});if(r.ok)window._htGegner=((await r.json())||[]).map(g=>g.name);}catch(e){}
    if(!window._htGegner)window._htGegner=[];
  }
  const drin=new Set(((_HT&&_HT.config&&_HT.config.vereine)||[]).map(v=>v.name));
  const frei=window._htGegner.filter(n=>!drin.has(n)).slice(0,8);
  box.innerHTML=frei.map(n=>`<button class="btn btn-sm" onclick="fstVereinPlus('${jsq(n)}')" style="font-size:var(--s-klein)">+ ${esc(n)}</button>`).join("");
  /* v617 PO: „Die Gegner-Datenbank in der Festival-Planung einklappen." Die Chips stehen in
     einem zugeklappten <details>; ohne freie Vereine verschwindet es ganz. Aufgeklappt
     bleibt es über jedes Neuzeichnen (_fstOffenMerken merkt sich details[id][open]). */
  const wrap=document.getElementById("fst-gegner-db"); if(wrap)wrap.hidden=!frei.length;
  const zahl=document.getElementById("fst-gegner-zahl"); if(zahl)zahl.textContent=frei.length?`· ${frei.length}`:"";
}
/* Der Plan als Runden-Karten – dieselbe Darstellung im Trainer-Fenster und im Aushang. */
function fstPlanHtml(plan,teams,felder,tausch,cfg){
  const runden=[...new Set(plan.map(p=>p.runde))].sort((a,b)=>a-b);
  const nm=i=>esc((teams&&teams[i])||("Team "+(i+1)));
  /* v497 PO: „Schön, wenn nur das nächste anstehende Spiel sichtbar ist und der Rest
     eingeklappt." Fünf Runden à drei Spielen sind fünfzehn Zeilen; am Platz zählt eine.
     Offen ist die Runde, die läuft oder als Nächstes drankommt. */
  const stand=cfg?fstUhrStand({config:cfg,plan}):null;
  const aktiv=(stand&&stand.phase!=="aus")?(stand.phase==="laeuft"?stand.runde:(stand.naechste||stand.runde)):runden[0];
  /* v488 PO: „Alles verrueckt und in der Summe zu gross" – eine Zeile je Spiel: Feld-Marke,
     Team, Team, Ergebnis. Die Teamnamen bleiben Tasten (zwei antippen = tauschen), aber
     flach und in einem festen Raster; lange Namen werden abgeschnitten statt umzubrechen. */
  const tn=(p,seite)=>{ if(!tausch)return `<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${nm(p[seite])}</span>`;
    const pi=plan.indexOf(p); const akt=_fstTauschWahl&&_fstTauschWahl.i===pi&&_fstTauschWahl.seite===seite;
    return `<button class="fst-tausch" onclick="fstTausch(${pi},'${seite}')" aria-pressed="${akt?"true":"false"}" title="${nm(p[seite])}" style="min-width:0;min-height:44px;padding:0 6px;border:1px solid ${akt?"var(--blue)":"var(--rand-bedien)"};border-radius:8px;background:${akt?"var(--blue)":"var(--surface2)"};color:${akt?"#fff":"var(--text)"};font:inherit;font-size:var(--s-klein);line-height:1.15;font-weight:700;cursor:pointer;overflow:hidden;text-align:${seite==="a"?"right":"left"}">${nm(p[seite])}</button>`; };
  const mitErg=htErgebnisseAn({config:{...(cfg||{}),art:"festival"},plan});
  const erg=(p)=>{ if(!mitErg)return "<span></span>"; const pi=plan.indexOf(p); const txt=p.ta!=null?`${p.ta}:${p.tb}`:"–:–";
    if(!tausch)return `<span style="font-size:var(--s-text);font-weight:900;color:${p.ta!=null?"var(--text)":"var(--text3)"};text-align:center">${txt}</span>`;
    return `<button class="btn btn-sm" onclick="fstErgebnis(${pi})" aria-label="Ergebnis eintragen" style="min-height:44px;min-width:48px;justify-content:center;font-size:var(--s-text)">${txt}</button>`; };
  return runden.map(r=>{
    const spiele=plan.filter(p=>p.runde===r);
    const offen=r===aktiv;
    const kopf=`<span style="font-size:var(--s-text);font-weight:900">Runde ${r}</span>
        <span style="font-size:var(--s-klein);color:var(--text2)">${esc(fstZeitIst(spiele[0]?spiele[0].zeit:"",cfg))} Uhr</span>
        ${offen?"":`<span style="margin-left:auto;font-size:var(--s-klein);color:var(--text3)">${spiele.length} Spiel${spiele.length===1?"":"e"}${mitErg&&spiele.every(p=>p.ta!=null)?" · fertig":""}</span>`}`;
    const zeilen=spiele.map(p=>{const F=_fstF(p.form);return `<div style="display:grid;grid-template-columns:auto minmax(0,1fr) 10px minmax(0,1fr) auto;gap:6px;align-items:center;padding:3px 0;font-size:var(--s-text);font-weight:700">
        <span style="font-size:var(--s-klein);font-weight:800;color:#fff;background:${F.farbe};border-radius:6px;padding:3px 6px;white-space:nowrap">${esc(fstFeldName(felder,(p.feld||1)-1))}</span>
        ${tn(p,"a")}<span style="color:var(--text3);font-weight:400;text-align:center">–</span>${tn(p,"b")}
        ${erg(p)}
      </div>`;}).join("");
    if(!offen)return `<details id="fst-runde-${r}" style="border:var(--border-s);border-radius:12px;margin-bottom:6px;background:var(--surface)">
      <summary style="cursor:pointer;min-height:44px;display:flex;align-items:baseline;gap:8px;padding:10px">${kopf}</summary>
      <div style="padding:0 10px 8px">${zeilen}</div></details>`;
    return `<div style="border:var(--border-s);border-radius:12px;padding:8px 10px;margin-bottom:6px;background:var(--surface)${aktiv===r?";border-color:var(--blue)":""}">
      <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:4px">${kopf}</div>
      ${zeilen}
    </div>`;
  }).join("");
}
/* v495 PO: „In der Festival-Planung sollte auch drinstehen, auf welchem Feld die Teams jeweils
   warm machen dürfen. Adler immer im Käfig. Die anderen Teams aufteilen auf die Felder, die durch
   den Plan feststehen." Vor der ersten Runde sind alle Felder frei – wir nehmen den Käfig, die
   Gäste verteilen sich der Reihe nach auf die übrigen. Mehr Vereine als Felder: dann teilen sich
   zwei ein Feld, das sagt die Liste dann auch. */
/* v971 · Charles 26.11.: „Wenn vor uns ein anderes Turnier läuft, sind nicht alle Plätze zum Warmmachen verfügbar. Das sollten wir
   in der Info an die anderen Vereine und Eltern festhalten – bzw. bei der Erstellung auswählen können, ob wir jedem Team einen
   Platz zum Aufwärmen zuweisen oder den Part komplett weglassen.“ cfg.aufwaermen: fehlt/„felder“ = wie bisher, „keins“ = keine
   Liste; stattdessen steht FST_AUFW_KEINS über den Infos für die Gäste (Wortlaut: „Nur Hinweis, kein Ort“). Der Satz wird beim
   Anzeigen vorangestellt, nicht in cfg.infos geschrieben – so verschwindet er beim Zurückschalten von selbst. */
const FST_AUFW_KEINS="🔥 Vor uns läuft noch ein anderes Turnier – zum Aufwärmen sind nicht alle Plätze frei. Eine feste Aufwärmfläche gibt es nicht.";
function fstAufwKeins(cfg){ return !!cfg&&cfg.aufwaermen==="keins"; }
function fstInfosText(cfg){ cfg=cfg||{}; const p=cfg.planer||{}, i=[String(cfg.infos||"").trim(),p.wechselregel?"🔁 "+p.wechselregel:"",p.betreuer?"👥 Höchstens "+p.betreuer+" Betreuer auf dem Platz.":""].filter(Boolean).join("\n"); return fstAufwKeins(cfg)?(FST_AUFW_KEINS+(i?"\n"+i:"")):i; }   // v979: Planer
function fstAufwSetzen(v){
  if(!_HT)return; _HT.config=_HT.config||{};
  _HT.config.aufwaermen=v==="keins"?"keins":"felder";
  fstZeitSpeichern();
}
function fstAufwWahlHtml(cfg){
  const k=fstAufwKeins(cfg), b=(an,v,txt)=>`<button type="button" class="seg-btn${an?" active":""}" aria-pressed="${an?"true":"false"}" onclick="fstAufwSetzen('${v}')">${txt}</button>`;
  return `<div style="font-size:var(--s-text);font-weight:800;margin:16px 0 6px">🔥 Aufwärmen vor der ersten Runde</div>
    <div class="seg-ctrl" id="fst-aufw" role="group" aria-label="Aufwärmen vor der ersten Runde" style="flex-wrap:wrap">${b(!k,"felder","Jedes Team bekommt ein Feld")}${b(k,"keins","Kein Feld – vor uns läuft ein Turnier")}</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:4px">${k?"Gäste und Eltern lesen unter „Gut zu wissen“: „"+esc(FST_AUFW_KEINS.replace(/^🔥 /,""))+"“":"Die Adler wärmen im Käfig auf, die Gäste der Reihe nach auf den übrigen Feldern."}</div>`;
}
function fstAufwaermen(row){
  const cfg=(row&&row.config)||{};
  if(fstAufwKeins(cfg))return [];   // v971
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const vereine=(cfg.vereine||[]).map(v=>String(v.name||"").trim()).filter(Boolean);
  if(!vereine.length||!felder.length)return [];
  const namen=felder.map((f,i)=>fstFeldName(felder,i));
  let kaefig=namen.findIndex(n=>/käfig/i.test(n)); if(kaefig<0)kaefig=0;
  const rest=namen.filter((_,i)=>i!==kaefig);
  let r=0;
  return vereine.map(v=>{
    if(/adler/i.test(v))return {verein:v,feld:namen[kaefig]};
    const f=rest.length?rest[r%rest.length]:namen[kaefig]; r++;
    return {verein:v,feld:f};
  });
}
function fstAufwaermZeile(row){
  const a=fstAufwaermen(row);
  return a.length?a.map(x=>`<b>${esc(x.verein)}</b> → ${esc(x.feld)}`).join(" · "):"";
}
/* Skizze der Felder (schematisch, nach der Luftaufnahme): links der eingezaeunte Käfig, daneben
   der grosse Platz quer. Fuers Festival haben wir den Käfig und die LINKE Haelfte des grossen
   Platzes: oben quer „4+1 oben", darunter nebeneinander Funino 1 und 2. Die rechte Haelfte
   bleibt frei. Rechts vom Platz der Parkplatz, unten das Vereinsheim (WC ebenerdig). */
/* v982 · 🌈 Buntes Feld (Charles 27.11.): ein FUNiño-Feld oben links für Kinder in der Pause – nur wenn dort frei ist. */
function fstBunt(c,f){const l=fstFeldLage(f);return !!(c&&c.bunt)&&(!l.oben.length||l.oben.length==1&&!_fstJugendtore(f[l.oben[0]].form||"funino"));}
function fstSkizzeFelder(felder,bunt){
  const f=(felder&&felder.length)?felder:FST_STANDARD_FELDER;
  const l=fstFeldLage(f);
  const nm=i=>fstFeldName(f,i);
  const farbe=i=>_fstF(f[i].form).farbe;
  const gross=i=>_fstJugendtore(f[i].form||"funino");
  /* Eine Reihe Felder in einen Streifen zeichnen: ein Jugendtor-Feld allein nimmt die ganze
     Breite, FUNiño-Felder bleiben klein. Ein einzelnes kleines Feld oben liegt rechts – so hat
     es der PO eingezeichnet, und so steht es auch am Platz. */
  const reihe=(idxs,x0,y,breite,hoehe,rechts)=>{
    if(!idxs.length)return "";
    const voll=idxs.length===1&&gross(idxs[0]);
    const w=voll?breite:Math.min(53,Math.floor((breite-6*(idxs.length-1))/idxs.length));
    const ganz=w*idxs.length+6*(idxs.length-1);
    const start=(rechts&&!voll)?(x0+breite-ganz):x0;
    return idxs.map((i,k)=>{
      const x=start+k*(w+6), name=nm(i);
      return `<rect x="${x}" y="${y}" width="${w}" height="${hoehe}" rx="6" fill="${farbe(i)}" opacity=".92"/>
        <text x="${x+w/2}" y="${y+hoehe/2+4}" text-anchor="middle" font-size="${w<60?"10.5":"13"}" font-weight="800" fill="#fff">${esc(name)}</text>`;
    }).join("");
  };
  /* v507: Die zwei Zonen-Hinweise standen als nackter Text zwischen den Feldern und lagen
     halb auf dem gruenen Rand – am Handy kaum zu lesen. Jetzt sind es Schilder mit eigener
     Flaeche, und das obere haengt am oberen Feld selbst, so wie es am Platz auch steht. */
  const zone=(y,fuell,farbe,txt)=>`<rect x="68" y="${y}" width="122" height="19" rx="9.5" fill="${fuell}" stroke="${farbe}" stroke-width="1.5"/>
    <text x="129" y="${y+13}" text-anchor="middle" font-size="9" font-weight="800" fill="${farbe}">${esc(txt)}</text>`;
  const frei=(x,y,w,h,txt)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="none" stroke="#94a3b8" stroke-dasharray="6 4" stroke-width="2"/><text x="${x+w/2}" y="${y+h/2+4}" text-anchor="middle" font-size="11" fill="#64748b">${esc(txt)}</text>`;
  const kaefigName=l.kaefig!=null?nm(l.kaefig):null;
  const obenNamen=l.oben.map(nm);
  return `<svg viewBox="0 0 360 322" role="img" aria-label="Skizze der Spielfelder mit Zuschauer-Zonen" style="width:100%;height:auto;display:block;font-family:inherit">
    <rect x="0" y="0" width="360" height="322" rx="12" fill="#f0fdf4"/>
    <text x="180" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="#334155">Sportanlage Thurner Kamp – Skizze</text>
    <!-- Käfig: kleines eingezaeuntes Feld links -->
    <rect x="8" y="60" width="48" height="150" rx="6" fill="none" stroke="#475569" stroke-width="3" stroke-dasharray="3 3"/>
    ${kaefigName?`<rect x="14" y="66" width="36" height="138" rx="6" fill="${farbe(l.kaefig)}" opacity=".92"/>
      <text x="32" y="139" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fff">${esc(kaefigName)}</text>`
     :frei(14,66,36,138,"Käfig")}
    <text x="32" y="224" text-anchor="middle" font-size="10" fill="#64748b">eingezäunt</text>
    <!-- grosser Platz quer, linke Haelfte fuers Festival -->
    <rect x="64" y="40" width="254" height="190" rx="8" fill="#dcfce7" stroke="#16a34a" stroke-width="3"/>
    <line x1="191" y1="40" x2="191" y2="230" stroke="#16a34a" stroke-width="2"/>
    ${l.oben.length?reihe(l.oben,72,48,112,72,true):bunt?"":frei(72,48,112,72,"oben heute frei")}
    ${bunt?`<rect x="72" y="48" width="53" height="72" rx="6" fill="#6d28d9" stroke="#c4b5fd" stroke-width="3" stroke-dasharray="7 5"/><text x="98" y="80" text-anchor="middle" font-size="10" font-weight="800" fill="#fff">🌈 Buntes</text><text x="98" y="93" text-anchor="middle" font-size="10" font-weight="800" fill="#fff">Feld</text>`:""}
    ${l.vorne.length?reihe(l.vorne,72,132,112,84,false):frei(72,132,112,84,"vorn heute frei")}
    ${l.oben.length||bunt?zone(96,"#fef2f2","#b91c1c","🚫 nur Spieler & Trainer"):""}
    ${l.vorne.length||kaefigName?zone(190,"#f0fdf4","#15803d","👏 anfeuern & jubeln"):""}
    <rect x="198" y="48" width="112" height="174" rx="6" fill="#f1f5f9" opacity=".8"/>
    <text x="254" y="130" text-anchor="middle" font-size="10.5" fill="#64748b">rechte Hälfte</text>
    <text x="254" y="144" text-anchor="middle" font-size="10.5" fill="#64748b">nicht im Festival</text>
    <!-- Parkplatz rechts vom Platz, Vereinsheim unten -->
    <rect x="326" y="60" width="26" height="140" rx="5" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
    <text x="339" y="130" text-anchor="middle" font-size="10" font-weight="700" fill="#92400e" transform="rotate(-90 339 130)">Parkplatz</text>
    <rect x="155" y="252" width="72" height="22" rx="5" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
    <text x="191" y="267" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">Vereinsheim</text>
    <text x="191" y="288" text-anchor="middle" font-size="10" fill="#64748b">WC/Kabinen ebenerdig darunter</text>
    ${obenNamen.length?`<text x="180" y="301" text-anchor="middle" font-size="10" font-weight="700" fill="#b91c1c">Oben (${esc(obenNamen.join(", "))}): nur Spieler &amp; Trainer</text>
      <text x="180" y="314" text-anchor="middle" font-size="10" fill="#b91c1c">Dort bitte nicht am Feldrand stehen</text>`:""}
  </svg>`;
}
/* Skizze der Parkplaetze (schematisch, nach der Luftaufnahme): der Parkplatz liegt rechts
   neben dem grossen Platz und ist oft voll; die Zufahrt kommt vom Thurner Kamp, der schraeg
   an den Tennisplaetzen vorbeilaeuft – dort, entlang der Strasse, ist genug Platz. */
function fstSkizzeParken(){
  const auto=(x,y,farbe)=>`<rect x="${x}" y="${y}" width="12" height="7" rx="2" fill="${farbe}"/>`;
  return `<svg viewBox="0 0 360 280" role="img" aria-label="Skizze der Parkmöglichkeiten" style="width:100%;height:auto;display:block;font-family:inherit">
    <defs><clipPath id="fstParkClip"><rect x="0" y="0" width="360" height="280" rx="12"/></clipPath></defs>
    <rect x="0" y="0" width="360" height="280" rx="12" fill="#f8fafc"/>
    <text x="180" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="#334155">Parken – Skizze</text>
    <!-- Strasse Thurner Kamp, schraeg von links unten nach rechts oben -->
    <g clip-path="url(#fstParkClip)"><g transform="translate(200,170) rotate(-37)">
      <rect x="-230" y="-13" width="460" height="26" fill="#cbd5e1"/>
      <line x1="-230" y1="0" x2="230" y2="0" stroke="#fff" stroke-width="2" stroke-dasharray="10 8"/>
      <text x="70" y="30" text-anchor="middle" font-size="11" font-weight="800" fill="#334155">Thurner Kamp</text>
      <!-- Parkstreifen an der Strasse, platzseitig, suedlich der Zufahrt -->
      <rect x="-150" y="-31" width="140" height="14" rx="3" fill="#dcfce7" stroke="#16a34a" stroke-width="1.5"/>
      ${[-146,-128,-110,-92,-74,-56,-38,-20].map(x=>auto(x,-28,"#16a34a")).join("")}
    </g></g>
    <!-- Zufahrt von der Strasse zum Parkplatz am Platz -->
    <path d="M214 156 L200 124" stroke="#e2e8f0" stroke-width="12" stroke-linecap="round" fill="none"/>
    <text x="232" y="132" font-size="9" fill="#475569">Zufahrt</text>
    <!-- grosser Platz und Parkplatz daneben -->
    <rect x="20" y="40" width="150" height="88" rx="8" fill="#dcfce7" stroke="#16a34a" stroke-width="2.5"/>
    <text x="95" y="88" text-anchor="middle" font-size="12" font-weight="800" fill="#166534">Sportplatz</text>
    <rect x="176" y="42" width="30" height="84" rx="5" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
    ${[180,180,180,180,180].map((x,i)=>auto(x+2,48+i*15,"#b45309")).join("")}
    <text x="191" y="140" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400e">am Platz</text>
    <text x="191" y="151" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400e">oft voll</text>
    <!-- Vereinsheim und Tennis suedlich -->
    <rect x="65" y="138" width="60" height="22" rx="5" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
    <text x="95" y="153" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">Vereinsheim</text>
    <rect x="12" y="168" width="68" height="50" rx="6" fill="#fee2e2" stroke="#ef4444" stroke-width="1.5"/>
    <text x="46" y="197" text-anchor="middle" font-size="10" fill="#991b1b">Tennis</text>
    <text x="12" y="266" font-size="12" font-weight="800" fill="#15803d">an der Straße parken – genug Plätze</text>
  </svg>`;
}
/* Info-Blatt fuer die Gast-Trainer: Adresse mit Karte, Parken mit Skizze, Felder mit Skizze. */
function fstInfoOpen(){
  const row=(_htPub&&_htPub.row)||_HT||{}; const cfg=row.config||{};
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const adr=row.ort||(typeof VEREIN_ADRESSE!=="undefined"?VEREIN_ADRESSE:"Thurner Kamp 97, 51069 Köln");
  document.getElementById("fst-info")?.remove();
  const d=document.createElement("div"); d.id="fst-info";
  d.setAttribute("role","dialog"); d.setAttribute("aria-modal","true"); d.setAttribute("aria-label","Anfahrt, Parken und Felder");
  d.style.cssText="position:fixed;inset:0;background:#f1f5f9;z-index:1000;overflow:auto;-webkit-overflow-scrolling:touch;color:#0f172a;font-family:Inter,system-ui,sans-serif";
  const karte=(t,inhalt)=>`<div style="background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
      <div style="font-size:var(--s-text);font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">${t}</div>${inhalt}</div>`;
  d.innerHTML=`<div style="max-width:560px;margin:0 auto;padding:14px 14px 40px">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <div style="font-size:var(--s-teil);font-weight:900;flex:1">ℹ️ Anfahrt, Parken &amp; Felder</div>
      <button class="btn" onclick="document.getElementById('fst-info').remove()" aria-label="Schließen" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-teil)">✕</button>
    </div>
    ${karte("Adresse",`<div style="font-size:var(--s-karte);font-weight:800">${esc(adr)}</div>
      <a href="${mapsUrl(adr)}" target="_blank" rel="noopener" style="display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;margin-top:8px;border-radius:12px;background:#1e3a8a;color:#fff;font-weight:800;font-size:var(--s-karte);text-decoration:none">📍 Route in Karten öffnen</a>`)}
    ${karte("Parken",`<div style="font-size:var(--s-text);line-height:1.55;margin-bottom:8px">Direkt am Platz gibt es Parkplätze, wenn ihr hineinfahrt – die sind aber oft schon belegt. <b>Besser gleich an der Straße parken (Thurner Kamp)</b>, dort ist genug Platz.</div>${fstSkizzeParken()}`)}
    ${karte("WC &amp; Kabinen",`<div style="font-size:var(--s-text);line-height:1.55">🚻 Ebenerdig unter dem Vereinsheim – gleich hinter dem großen Platz.</div>`)}
    ${karte("Wo welches Feld liegt",`<div style="font-size:var(--s-text);color:#475569;margin-bottom:8px">Wir spielen im Käfig und auf der linken Hälfte des großen Platzes.</div>${fstZonenSatz(felder)?`<div style="font-size:var(--s-text);line-height:1.55;color:#0f172a;background:#fef2f2;border-left:4px solid #b91c1c;border-radius:8px;padding:8px 10px;margin-bottom:8px">🙌 ${esc(fstZonenSatz(felder))}</div>`:""}${fstAufwaermZeile(row)?`<div style="font-size:var(--s-text);color:#0f172a;margin-bottom:8px">🔥 Aufwärmen: ${fstAufwaermZeile(row)}</div>`:""}<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${felder.map((f,i)=>{const F=_fstF(f.form);return `<span style="font-size:var(--s-klein);font-weight:700;color:#fff;background:${F.farbe};border-radius:20px;padding:5px 11px">${esc(fstFeldName(felder,i))} · ${F.label} · ${F.tore}</span>`;}).join("")}</div>${fstSkizzeFelder(felder,fstBunt(cfg,felder))}`)}
    ${fstInfosText(cfg)?karte("Gut zu wissen",`<div style="font-size:var(--s-text);white-space:pre-wrap;line-height:1.6">${esc(fstInfosText(cfg))}</div>`):""}
    <button class="btn btn-p" onclick="document.getElementById('fst-info').remove()" style="width:100%;min-height:48px;justify-content:center;font-size:var(--s-karte)">Zurück zum Spielplan</button>
  </div>`;
  document.body.appendChild(d);
}
/* Öffentliche Festival-Seite – das bekommen die Gast-Trainer per Link. Wappen, Felder,
   Runden, Infos. Keine Kindernamen, keine Tabelle (PO: Fairness vor Ergebnis). */
/* v623 PO: „In den Festival-Link noch aufnehmen, wie lange die Spielzeiten sind und dass wir
   zwischen jedem Spiel 5 Minuten Trinkpause und Wechselfenster einplanen." – Aus dem Plan
   errechnet, nicht als fester Text: ändert der Trainer die Spielzeit, stimmt die Zeile trotzdem. */
function fstTaktZeile(row){
  const cfg=(row&&row.config)||{}, plan=(row&&row.plan)||[];
  const runden=[...new Set(plan.map(p=>p.runde))].length;
  if(!runden)return "";
  const spiel=Math.max(3,Number(cfg.spieldauer)||8), pause=Math.max(0,cfg.wechsel==null?FST_PAUSE:Number(cfg.wechsel)||0);
  const starts=plan.map(p=>_fstMin(fstZeitIst(p.zeit,cfg))).filter(m=>m!=null);
  const von=starts.length?_fstHhmm(Math.min(...starts)):"", bis=starts.length?_fstHhmm(Math.max(...starts)+spiel):"";
  return `<div id="fst-takt" style="background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);display:flex;gap:10px;align-items:flex-start">
      <span style="font-size:var(--s-teil);line-height:1.2" aria-hidden="true">⏱️</span>
      <div style="font-size:var(--s-text);line-height:1.55"><b>${runden} Runde${runden===1?"":"n"} à ${spiel} Minuten</b>${von?`, von ${von} bis ${bis} Uhr`:""}.${runden>1&&pause?` Zwischen den Runden liegen jeweils <b>${pause} Minuten Trinkpause und Wechselfenster</b> – zum Trinken, Durchatmen und für den Weg zum nächsten Feld.`:""}</div>
    </div>`;
}
/* v897: Wappenreihe aller Vereine im Kopf der Festivalseite – dieselben Medaillen wie auf der Turnierseite. */
function _fstWappenreihe(row){
  const cfg=row.config||{}, vereine=[...new Set((cfg.vereine||[]).map(v=>v&&v.name).filter(Boolean))];
  if(!vereine.length)return "";
  return `<ul class="htp-wappenreihe" style="width:100%;margin-top:4px" aria-label="Teilnehmende Vereine">${vereine.map((n,i)=>`<li><button class="htp-medaille" style="--i:${i}" onclick="htpFunkeln(this)" aria-label="${esc(n)}" title="${esc(n)}">${_htWappen(cfg,n)}</button></li>`).join("")}</ul>`;
}
/* v908 PO 20.11.: „gerne noch ein paar optische Highlights mehr“ – die Festivalseite bekommt, was die Turnierseite
   seit v897 hat: Kopf mit Spielfeld-Linien und Wasserzeichen, „Wer ist dein Verein?“ (Wappen antippen, das Handy merkt
   sich die Wahl) samt Karte „Euer nächstes Spiel“, die Spiele des eigenen Vereins golden markiert (mit ★ und Text, nie nur
   Farbe), die laufende Runde mit pulsierendem LIVE-Punkt und Laufbalken, die Mannschaften mit Wappen. */
function _fstMeinVerein(row){
  const vereine=((row&&row.config&&row.config.vereine)||[]).map(v=>v&&v.name).filter(Boolean);
  let v=_htPub&&_htPub.verein;
  if(v===undefined){ try{ v=localStorage.getItem("adler_festival_"+((_htPub&&_htPub.slug)||""))||null; }catch(e){ v=null; } if(_htPub)_htPub.verein=v; }
  return vereine.includes(v)?v:null;
}
function fstPubVerein(nr){
  if(!_htPub)return;
  /* Nummer statt Name im onclick: die schlanke Turnierseite (v899) lädt kein views.js und damit kein jsq. */
  const row=_htPub.row, name=typeof nr==="number"?[...new Set(((row&&row.config&&row.config.vereine)||[]).map(v=>v&&v.name).filter(Boolean))][nr]:nr;
  if(!name)return;
  _htPub.verein=(_htPub.verein===name)?null:name;
  try{ const k="adler_festival_"+(_htPub.slug||""); if(_htPub.verein)localStorage.setItem(k,_htPub.verein); else localStorage.removeItem(k); }catch(e){}
  _htPub.team=null;   // v918: neuer Verein, neue Teamwahl
  try{ localStorage.removeItem("adler_festival_team_"+(_htPub.slug||"")); }catch(e){}
  if(_htPub.row&&_htPub.wrap)_fstPublicRender(_htPub.wrap,_htPub.row);
}
/* v918 (Charles 20.11.): „wir stellen 2 oder 3 Teams … es muss eine Auswahlmöglichkeit geben, welches Team ich
   genau verfolge.“ – Team-Index (in row.teams) oder null für alle Teams des Vereins; das Handy merkt es sich. */
function _fstMeinTeam(row,verein){
  if(!verein||!_htPub)return null;
  const teams=(row&&row.teams)||[], cfg=(row&&row.config)||{};
  let t=_htPub.team;
  if(t===undefined){ try{ const x=localStorage.getItem("adler_festival_team_"+(_htPub.slug||"")); t=x!=null&&/^\d+$/.test(x)?Number(x):null; }catch(e){ t=null; } _htPub.team=t; }
  return t!=null&&teams[t]!=null&&_htVereinFuer(cfg,teams[t])===verein?t:null;
}
function fstPubTeam(i){
  if(!_htPub)return;
  _htPub.team=(i==null||i<0||_htPub.team===i)?null:Number(i);
  try{ const k="adler_festival_team_"+(_htPub.slug||""); if(_htPub.team!=null)localStorage.setItem(k,String(_htPub.team)); else localStorage.removeItem(k); }catch(e){}
  if(_htPub.row&&_htPub.wrap)_fstPublicRender(_htPub.wrap,_htPub.row);
}
/* Anteil der laufenden Runde (0–1) und Restminuten – aus der Anpfiffzeit der Runde und der Spielzeit. */
function _fstLauf(row,r){
  const cfg=(row&&row.config)||{}, p=((row&&row.plan)||[]).find(x=>x.runde===r); if(!p)return null;
  const st=fstUhrStand(row), dauer=Math.max(3,Number(cfg.spieldauer)||8);
  if(st&&st.phase==="laeuft"&&st.runde===r&&st.rest!=null)return {anteil:Math.min(1,Math.max(0,1-st.rest/(dauer*60))),rest:Math.ceil(st.rest/60)};
  const t=_fstMin(fstZeitIst(p.zeit,cfg)), j=_fstMin(_fstJetztHhmm()); if(t==null||j==null)return null;
  const vorbei=j-t; return {anteil:Math.min(1,Math.max(0,vorbei/dauer)),rest:Math.max(0,dauer-vorbei)};
}
/* Nächstes (oder laufendes) Spiel eines Vereins: {p, team, gegner, zeit, feld}. */
function _fstNaechstesSpiel(row,verein,team){
  const cfg=row.config||{}, teams=row.teams||[], plan=row.plan||[], dauer=Math.max(3,Number(cfg.spieldauer)||8);
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const heute=row.datum===isoLokal(), j=_fstMin(_fstJetztHhmm());
  const vom=i=>team!=null?i===team:_htVereinFuer(cfg,teams[i])===verein;
  const eigene=plan.filter(p=>vom(p.a)||vom(p.b)).map(p=>({p,t:_fstMin(fstZeitIst(p.zeit,cfg))})).sort((a,b)=>(a.t||0)-(b.t||0));
  const x=eigene.find(e=>!heute||e.t==null||e.t+dauer>j);
  if(!x)return {fertig:eigene.length>0};
  const mein=vom(x.p.a)?x.p.a:x.p.b, geg=mein===x.p.a?x.p.b:x.p.a;
  return {p:x.p,team:teams[mein],gegner:teams[geg],zeit:fstZeitIst(x.p.zeit,cfg),feld:fstFeldName(felder,(x.p.feld||1)-1),laeuft:heute&&x.t!=null&&j>=x.t};
}
function _fstPublicRender(wrap,row){
  const teams=row.teams||[], plan=row.plan||[], cfg=row.config||{};
  const felder=(cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER;
  const dat=row.datum?new Date(row.datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"}):"";
  const nm=i=>_htWappenImg(cfg,teams[i],24)+esc(teams[i]||("Team "+(i+1))), bunt=fstBunt(cfg,felder);
  const runden=[...new Set(plan.map(p=>p.runde))].sort((a,b)=>a-b);
  const mitErg=htErgebnisseAn(row), helfer=mitErg&&!!(_htPub&&_htPub.code), jetzt=fstRundeJetzt(row), verzug=fstVerzug(cfg);
  const wiederher=_fstOffenMerken(wrap);
  /* v908: Verein des Handys, seine Spiele, nächstes Spiel */
  const vereine=[...new Set((cfg.vereine||[]).map(v=>v&&v.name).filter(Boolean))];
  const mein=_fstMeinVerein(row), meinTeam=_fstMeinTeam(row,mein);
  const istMein=i=>!!mein&&(meinTeam!=null?i===meinTeam:_htVereinFuer(cfg,teams[i])===mein);
  const naechstes=mein?_fstNaechstesSpiel(row,mein,meinTeam):null;
  const vereinsTeams=mein?teams.map((t,i)=>i).filter(i=>_htVereinFuer(cfg,teams[i])===mein):[];
  /* Kurz: „Adler Dellbrück 2“ → „Team 2“, wenn sich die Teams nur in der Endung unterscheiden – sonst der ganze Name. */
  const teamName=i=>{ const n=String(teams[i]||""), m=n.match(/\s(\d{1,2}|I{1,3}|IV)$/); const rumpf=m?n.slice(0,-m[0].length):null;
    return m&&vereinsTeams.every(j=>String(teams[j]||"").startsWith(rumpf+" "))?"Team "+m[1]:n; };
  const teamHtml=vereinsTeams.length>1?`<div class="htp-filter fst-filter fst-teamwahl"><div class="htp-filter-titel">Welches Team verfolgst du?</div>
      <div class="htp-chips"><button type="button" class="htp-chip" aria-pressed="${meinTeam==null}" onclick="fstPubTeam(-1)">Alle Teams${meinTeam==null?'<span class="htp-haken" aria-hidden="true">✓</span>':""}</button>${vereinsTeams.map(i=>`<button type="button" class="htp-chip" aria-pressed="${meinTeam===i}" onclick="fstPubTeam(${i})" aria-label="${esc(teams[i])}">${esc(teamName(i))}${meinTeam===i?'<span class="htp-haken" aria-hidden="true">✓</span>':""}</button>`).join("")}</div></div>`:"";
  const meinHtml=!mein?"":naechstes&&naechstes.p
    ?`<div class="htp-mein fst-mein">${_htWappen(cfg,mein,"gross")}<div><div class="z1">${naechstes.laeuft?"Läuft gerade":"Euer nächstes Spiel"}</div>
        <div class="z2">${esc(naechstes.zeit)} Uhr · ${esc(naechstes.feld)}</div>
        <div class="z3">${esc(naechstes.team)} gegen ${esc(naechstes.gegner)}</div></div></div>`
    :`<div class="htp-mein fst-mein">${_htWappen(cfg,mein,"gross")}<div><div class="z1">${naechstes&&naechstes.fertig?"Alle Spiele gespielt":"Noch kein Spielplan"}</div>
        <div class="z2">${naechstes&&naechstes.fertig?"Danke fürs Mitspielen!":"Gleich geht es los"}</div></div></div>`;
  const filterHtml=vereine.length>1?`<div class="htp-filter fst-filter"><div class="htp-filter-titel">Wer ist dein Verein? Antippen – deine Spiele leuchten.</div>
      <div class="htp-chips">${vereine.map(v=>`<button type="button" class="htp-chip" aria-pressed="${v===mein}" onclick="fstPubVerein(${vereine.indexOf(v)})">${_htWappen(cfg,v)}${esc(v)}${v===mein?'<span class="htp-haken" aria-hidden="true">✓</span>':""}</button>`).join("")}</div></div>`:"";
  wrap.innerHTML=`
    <div class="fst-kopf">
      <img class="htp-kopf-adler" src="logo.png" alt="" aria-hidden="true" onerror="this.remove()">
      <img src="logo.png" alt="SV Adler Dellbrück" style="width:58px;height:58px;flex:0 0 auto;filter:drop-shadow(0 2px 6px rgba(0,0,0,.3))">
      <div style="min-width:0">
        <div style="font-size:var(--s-teil);font-weight:900;line-height:1.15">${esc(row.name||"Kinderfestival")}</div>
        <div style="font-size:var(--s-text);opacity:.92;margin-top:2px">${esc(dat)}</div>
        <div style="font-size:var(--s-text);opacity:.85">${esc(row.ort||"")}</div>
      </div>
      ${_fstWappenreihe(row)}
    </div>
    ${_fstEnde(row)?_htpAbschlussHtml(row,true):""}
    ${filterHtml}
    ${teamHtml}
    ${meinHtml}

    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 12px">
      <button class="btn" onclick="fstInfoOpen()" style="flex:1;min-height:48px;justify-content:center;gap:6px;font-size:var(--s-text)">ℹ️ Anfahrt &amp; Felder</button>
      <button class="btn" onclick="fstRegelnOpen()" style="flex:1;min-height:48px;justify-content:center;gap:6px;font-size:var(--s-text)">📖 Regeln</button>
      <button class="btn" onclick="fstCodexOpen()" style="flex:1;min-height:48px;justify-content:center;gap:6px;font-size:var(--s-text)">🤝 Am Rand</button>
    </div>
    <div style="background:#fff;border-radius:14px;padding:12px 14px;margin:14px 0 10px;box-shadow:0 1px 3px rgba(0,0,0,.08);display:flex;gap:10px;align-items:flex-start">
      <span style="font-size:var(--s-teil);line-height:1.2">👋</span>
      <div style="font-size:var(--s-text);line-height:1.5;font-weight:600">${esc(FST_GRUSS)}</div>
    </div>
    ${fstZonenSatz(felder)?`<div style="background:#fff;border-radius:14px;border-left:5px solid #b91c1c;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
      <div style="font-size:var(--s-text);font-weight:800;margin-bottom:4px">🙌 Am Spielfeldrand</div>
      <div style="font-size:var(--s-text);line-height:1.55;color:#334155">${esc(fstZonenSatz(felder))}</div>
      <div style="font-size:var(--s-text);line-height:1.55;color:#334155;margin-top:4px">${esc(FST_FAN_SATZ)}</div>
      <button class="btn" onclick="fstCodexOpen()" style="width:100%;min-height:44px;margin-top:8px;justify-content:center;font-size:var(--s-text)">Alles lesen: unsere Bitte an alle am Spielfeldrand</button>
    </div>`:""}

    <div id="fst-uhr"></div>
    ${cfg.startIst&&verzug?`<div style="font-size:var(--s-klein);color:#475569;text-align:center;margin:-2px 0 10px">Die Uhrzeiten unten sind ${verzug>0?"um "+verzug+" Min. nach hinten":"um "+(-verzug)+" Min. nach vorn"} gerückt – so, wie wir wirklich spielen.</div>`:""}
    ${helfer?`<div style="font-size:var(--s-klein);color:#475569;margin:-4px 0 10px;text-align:center">✏️ Ergebnisse antippen und eintragen – freiwillig, es gibt keine Tabelle.</div>`:""}

    ${fstAufwaermen(row).length?`<div style="background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
      <div style="font-size:var(--s-text);font-weight:800;color:#475569;margin-bottom:6px">🔥 Aufwärmen</div>
      <div style="font-size:var(--s-text);color:#475569;margin-bottom:6px">Vor der ersten Runde hat jede Mannschaft ihr eigenes Feld:</div>
      ${fstAufwaermen(row).map(x=>`<div style="display:flex;gap:8px;align-items:center;padding:3px 0;font-size:var(--s-text)"><span style="min-width:0;flex:1;font-weight:700;display:flex;align-items:center">${_htWappenImg(cfg,x.verein,26)}${esc(x.verein)}</span><span style="font-weight:800;color:#1e3a8a">${esc(x.feld)}</span></div>`).join("")}
    </div>`:""}

    ${bunt?`<div id="fst-bunt" style="background:#f5f3ff;border-left:4px solid #6d28d9;border-radius:14px;padding:12px 14px;margin-bottom:12px;font-size:var(--s-text)"><b>🌈 Buntes Feld · oben links</b><br>Wer Pause hat oder ausgewechselt ist, kickt hier mit Kindern aller Vereine und hält sich warm – ohne Ergebnis, auch spontane Spiele.</div>`:""}
    ${teams.length?`<div style="background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
      <div style="font-size:var(--s-text);font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">Mannschaften</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${teams.map((t,i)=>`<span class="fst-team${istMein(i)?" mein":""}">${_htWappenImg(cfg,t,22)}${esc(t)}</span>`).join("")}</div>
    </div>`:""}

    ${fstTaktZeile(row)}
    ${runden.length?runden.map(r=>{
      const spiele=plan.filter(p=>p.runde===r);
      /* v497: offen ist nur die Runde, die läuft oder als Nächstes kommt – der Rest klappt auf. */
      const aktiv=jetzt?jetzt.runde===r:r===runden[0];
      const kopf=`<span style="font-size:var(--s-karte);font-weight:900">Runde ${r}</span>
          <span style="font-size:var(--s-text);color:#475569;font-weight:700">${esc(fstZeitIst(spiele[0]?spiele[0].zeit:"",cfg))} Uhr</span>
          ${aktiv&&jetzt?(jetzt.status==="laeuft"?`<span class="fst-live"><span class="fst-live-punkt" aria-hidden="true"></span>LIVE</span>`:`<span style="margin-left:auto;font-size:var(--s-klein);font-weight:800;color:#166534;background:#dcfce7;border-radius:10px;padding:2px 8px">als Nächstes</span>`)
            :(aktiv?"":`<span style="margin-left:auto;font-size:var(--s-klein);color:var(--text3)">${spiele.length} Spiel${spiele.length===1?"":"e"}${mitErg&&spiele.every(p=>p.ta!=null)?" · fertig":""}</span>`)}`;
      const zeilen=spiele.map(p=>{const F=_fstF(p.form); const mi=plan.indexOf(p); const erg=p.ta!=null?`${p.ta} : ${p.tb}`:"– : –";
          const meins=istMein(p.a)||istMein(p.b);
          return `<div class="fst-zeile${meins?" mein":""}" style="display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:6px 0">
          <span style="font-size:var(--s-klein);font-weight:800;color:#fff;background:${F.farbe};border-radius:7px;padding:3px 7px;min-width:52px;text-align:center;white-space:nowrap">${esc(fstFeldName(felder,(p.feld||1)-1))}</span>
          <span style="min-width:0;font-size:var(--s-karte);font-weight:700;line-height:1.3">${meins?'<span class="fst-stern">★ euer Spiel</span>':""}${nm(p.a)} <span style="color:var(--text3);font-weight:400">gegen</span> ${nm(p.b)}</span>
          ${!mitErg?"<span></span>":helfer?`<button class="btn btn-sm" onclick="htPubEdit(${mi})" aria-label="Ergebnis eintragen" style="min-height:44px;min-width:64px;justify-content:center;font-size:var(--s-text)">${erg}</button>`
                  :`<span style="font-size:var(--s-karte);font-weight:900;color:${p.ta!=null?"#0f172a":"#cbd5e1"};min-width:44px;text-align:center">${erg}</span>`}
        </div>`;}).join("")+(bunt?((f)=>f.length?`<div class="fst-pause" style="font-size:var(--s-klein);font-weight:700;color:#5b21b6;padding-top:6px">Pause: ${f.map(nm).join(", ")} → 🌈 Buntes Feld</div>`:"")(teams.map((t,i)=>i).filter(i=>!spiele.some(p=>p.a===i||p.b===i))):"");
      if(!aktiv)return `<details id="fst-runde-${r}" style="background:#fff;border-radius:14px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
        <summary style="cursor:pointer;min-height:48px;display:flex;align-items:center;gap:8px;padding:12px 14px">${kopf}</summary>
        <div style="padding:0 14px 12px">${zeilen}</div></details>`;
      const live=jetzt&&jetzt.status==="laeuft", lauf=live?_fstLauf(row,r):null;
      return `<div class="fst-runde${live?" live":""}" style="background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,.08)${jetzt&&!live?";border:2px solid #16a34a":""}">
        <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:6px;border-bottom:1px solid #e2e8f0;padding-bottom:6px">${kopf}</div>
        ${zeilen}
        ${lauf?`<div class="htp-lauf" role="progressbar" aria-label="Spielzeit der Runde" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(lauf.anteil*100)}"><i style="--anteil:${lauf.anteil.toFixed(3)}"></i></div>
          <div class="htp-lauf-text"><span>läuft</span><span>noch ${lauf.rest} Min.</span></div>`:""}
      </div>`;}).join("")
      :'<div style="background:#fff;border-radius:14px;padding:20px;text-align:center;color:#64748b;font-size:var(--s-text)">Der Spielplan wird gerade erstellt.</div>'}

    ${fstInfosText(cfg)?`<div style="background:#fff;border-radius:14px;padding:12px 14px;margin-top:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
      <div style="font-size:var(--s-text);font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">Gut zu wissen</div>
      <div style="font-size:var(--s-text);white-space:pre-wrap;line-height:1.6">${esc(fstInfosText(cfg))}</div></div>`:""}

    <div style="text-align:center;font-size:var(--s-klein);color:var(--text3);margin-top:16px;line-height:1.6">
      ${mitErg?"Wir spielen ohne Tabelle":"Wir zählen keine Ergebnisse"} – bei uns gewinnt die Freude am Spiel.<br>SV Adler Dellbrück · U9 · Die Seite aktualisiert sich von selbst
    </div>`;
  wiederher();
  fstUhrTicken();
  if(_fstEnde(row))_htpAbschlussBeobachten(wrap);
}
/* v898: Festival vorbei, wenn die letzte Runde (mit Verschiebung) ihre Spielzeit hinter sich hat. */
function _fstEnde(row){
  const cfg=(row&&row.config)||{}, plan=(row&&row.plan)||[]; if(!plan.length)return false;
  const dauer=Math.max(3,Number(cfg.spieldauer)||8);
  const letzte=Math.max(...plan.map(p=>_htpZeit(row,fstZeitIst(p.zeit,cfg))));
  return Date.now()>=letzte+dauer*60000;
}
/* v615: Wappen neben dem Teamnamen. Leeres alt + aria-hidden: der Name steht daneben. Nur https-Adressen
   und unser eigenes logo.png.
   v897: Lädt das Bild nicht oder fehlt das Wappen, stehen die Initialen des Vereins im Kreis – nie eine
   Lücke. Die Kreisfarbe kommt aus dem Namen (feste Palette in styles.css, jede ≥ 4,5:1 zu Weiß); die
   Datenbank kennt keine Vereinsfarben. */
function _htVereinFuer(cfg,team){
  if(fstIst({config:cfg})){ const t=fstTeamsBauen((cfg&&cfg.vereine)||[]).find(x=>x.name===team); if(t)return t.verein; }
  return _htVereinVonTeam(team);
}
function _htInitialen(n){
  const t=String(n||"").replace(/^(SV|SC|FC|TuS|VfL|VfB|VfR|DJK|SG|TSV|TV|SpVgg|SpVg|SSV|BSV|FSV|JSG|SpG|SF)\s+/i,"").split(/[\s\-.]+/).filter(Boolean);
  return (t.length>1?t[0][0]+t[1][0]:(t[0]||"?").slice(0,2)).toUpperCase();
}
function _htIniFarbe(n){ let h=0; for(const c of String(n||""))h=(h*31+c.charCodeAt(0))>>>0; return h%8; }
function _htWappen(cfg,team,klasse,px){
  const v=_htVereinFuer(cfg,team)||team, w=(cfg&&cfg.wappen)||{}, url=w[v]||w[team];
  const ini=_htInitialen(v), f=_htIniFarbe(v), gr=px?` style="--wp:${Number(px)}px"`:"";
  if(!url||!(url==="logo.png"||/^https:\/\//.test(url)))return `<span class="htp-wp ini ${klasse||""}" data-f="${f}"${gr} aria-hidden="true">${esc(ini)}</span>`;
  return `<span class="htp-wp ${klasse||""}" data-f="${f}"${gr} aria-hidden="true"><img src="${esc(url)}" alt="" aria-hidden="true" loading="lazy" decoding="async" onerror="_htWpFehler(this)" data-ini="${esc(ini)}"></span>`;
}
function _htWpFehler(img){
  const s=img&&img.parentNode; if(!s)return;
  const t=img.getAttribute("data-ini")||"?"; img.remove();
  s.classList.add("ini"); s.textContent=t;
}
/* Alter Name, weiter genutzt von der Festivalseite: Wappen in einer Textzeile. */
function _htWappenImg(cfg,team,px){ return _htWappen(cfg,team,"htp-wp-zeile",px||24); }
async function renderHeimturnierView(slug){
  /* v615: Die Seite hat ein festes helles Layout (weiße Karten). Im dunklen Modus des Handys
     hätten die Farb-Tokens auf Dunkel umgeschaltet – helles Grau auf Weiß. */
  document.documentElement.setAttribute("data-theme","light");
  document.body.style.cssText="margin:0";
  document.body.classList.add("htp-body");   // v897: Grund und Schrift aus styles.css
  const wrap=document.createElement("div");
  wrap.id="ht-public";
  wrap.style.cssText="max-width:560px;margin:0 auto;padding:14px 14px 40px";
  document.body.appendChild(wrap);
  /* v918: Wer aus der Eltern-App kommt (&von=app), hat in der App kein Zurück (iPhone ohne Taste, App ohne
     Adresszeile) – eine feste Leiste oben führt zurück. Gäste mit dem geteilten Link sehen sie nicht. */
  const _q=new URLSearchParams(location.search);
  if(_q.get("von")==="app"&&!_q.has("monitor")){
    const z=document.createElement("div"); z.id="htp-zurueck"; z.className="htp-zurueck";
    z.innerHTML='<button type="button" onclick="htZurueckZurApp()">← Zurück zur Adler-App</button>';
    document.body.insertBefore(z,wrap);
  }
  _htPub={slug,code:new URLSearchParams(location.search).get("code")||"",wrap,row:null,filter:_htPubFilterGemerkt(slug),erstmals:true};
  await _htPubLoad();
  /* v898: ?monitor=1 startet direkt als Tafel (Fernseher am Vereinsheim), ohne Schließen-Knopf. */
  if(new URLSearchParams(location.search).has("monitor"))htPubMonitor(true);
  /* v489: Der gemeinsame Anpfiff muss schnell bei den Gast-Trainern ankommen – der
     Countdown selbst laeuft lokal aus dem Anker, nur der Start braucht die Runde. */
  setInterval(()=>{if(!document.hidden&&!document.getElementById("htpub-sheet"))_htPubLoad();},10000);
}
function htZurueckZurApp(){
  if(history.length>1){ history.back(); return; }
  location.href=(typeof appRoot==="function"?appRoot():"./")+"eltern/";
}
/* v897: Die Wahl „Mein Verein“ merkt sich das Gerät – nur Bequemlichkeit, darf fehlen. */
function _htPubFilterGemerkt(slug){
  try{ const x=localStorage.getItem("adler_turnier_"+slug); if(x!=null&&/^\d+$/.test(x))return Number(x); }catch(e){}
  return null;
}
async function _htPubLoad(){
  if(!_htPub)return;
  let row=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/heimturnier?slug=eq.${encodeURIComponent(_htPub.slug)}&select=id,slug,name,datum,ort,config,teams,plan,aktiv`,{headers:sbAuthHeaders()});if(r.ok)row=((await r.json())||[])[0]||null;}catch(e){}
  _htPub.row=row;
  _htPublicRender(_htPub.wrap,row);
}
// Ergebnis-Modus (Anzeigetisch): großes Eingabe-Blatt für EIN Spiel, 52px-Tasten
function htPubEdit(mi){
  if(_htPub&&_htPub.row&&!htErgebnisseAn(_htPub.row))return;   // v900
  const row=_htPub&&_htPub.row; if(!row)return;
  const p=row.plan[mi]; if(!p||typeof p.a!=="number"||typeof p.b!=="number")return;
  document.getElementById("htpub-sheet")?.remove();
  const sh=document.createElement("div");sh.id="htpub-sheet";
  sh.style.cssText="position:fixed;left:0;right:0;bottom:0;background:#fff;border-radius:16px 16px 0 0;box-shadow:0 -6px 30px rgba(0,0,0,.3);padding:16px;z-index:1000;max-width:560px;margin:0 auto";
  sh.innerHTML=`<div style="font-weight:800;font-size:var(--s-karte);text-align:center">${esc(_htName(p.a,row.teams))} <span style="color:var(--text3)">vs</span> ${esc(_htName(p.b,row.teams))}</div>
    <div style="display:flex;align-items:center;justify-content:center;gap:12px;margin:14px 0">
      <span style="display:inline-flex;align-items:center;gap:4px">
        <button class="btn" onclick="htPubTor(${mi},'ta',-1)" aria-label="Tor zurücknehmen" style="min-width:52px;min-height:52px;justify-content:center;font-size:var(--s-teil)">−</button>
        <b id="htpub-ta" style="min-width:36px;text-align:center;font-size:28px">${p.ta==null?0:p.ta}</b>
        <button class="btn" onclick="htPubTor(${mi},'ta',1)" aria-label="Tor" style="min-width:52px;min-height:52px;justify-content:center;font-size:var(--s-teil)">+</button>
      </span>
      <span style="font-weight:900;font-size:var(--s-seite)">:</span>
      <span style="display:inline-flex;align-items:center;gap:4px">
        <button class="btn" onclick="htPubTor(${mi},'tb',-1)" aria-label="Tor zurücknehmen" style="min-width:52px;min-height:52px;justify-content:center;font-size:var(--s-teil)">−</button>
        <b id="htpub-tb" style="min-width:36px;text-align:center;font-size:28px">${p.tb==null?0:p.tb}</b>
        <button class="btn" onclick="htPubTor(${mi},'tb',1)" aria-label="Tor" style="min-width:52px;min-height:52px;justify-content:center;font-size:var(--s-teil)">+</button>
      </span>
    </div>
    <button class="btn btn-p" onclick="document.getElementById('htpub-sheet').remove();_htPubLoad()" style="width:100%;min-height:48px;justify-content:center;font-size:var(--s-karte)">Fertig</button>`;
  document.body.appendChild(sh);
}
async function htPubTor(mi,seite,delta){
  const row=_htPub&&_htPub.row; if(!row)return;
  const p=row.plan[mi];
  const ta=Math.max(0,(p.ta==null?0:p.ta)+(seite==="ta"?delta:0));
  const tb=Math.max(0,(p.tb==null?0:p.tb)+(seite==="tb"?delta:0));
  let ok=false;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rpc/heimturnier_ergebnis`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_slug:_htPub.slug,p_code:_htPub.code,p_idx:mi,p_ta:ta,p_tb:tb})});
    ok=r.ok&&(await r.json())===true;
  }catch(e){}
  if(!ok){if(typeof toast==="function")toast("Eintragen nicht möglich – Schreib-Code ungültig?","err");return;}
  p.ta=ta;p.tb=tb;
  const el=document.getElementById("htpub-"+seite); if(el)el.textContent=String(seite==="ta"?ta:tb);
}
/* ══ v897: Öffentliche Turnierseite (Liga und Gruppen) – Entwurf vom 19.11. ══════════════════════
   Reihenfolge nach dem, was Eltern und Gastvereine zuerst wissen wollen: Kopf mit Wappenreihe,
   „Mein Verein“, Durchsage, Jetzt live, Als Nächstes, Spielplan nach Zeit, Tabellen, Gut zu wissen.
   Ein Spiel zählt in der Tabelle erst nach Ablauf seiner geplanten Spielzeit; bis dahin ist das
   eingetragene Ergebnis ein „Zwischenstand“ (Beschluss 19.11., kein neuer Knopf). Gerechnet wird mit
   Datum UND Uhrzeit des Plans – am Tag danach sind alle Spiele vorbei, am Tag davor keines. */
function _htpHeute(){ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function _htpZeit(row,zeit){
  const m=/^(\d{1,2}):(\d{2})$/.exec(String(zeit||""));
  const d=new Date(((row&&row.datum)||_htpHeute())+"T00:00:00");
  if(m)d.setHours(Number(m[1]),Number(m[2]),0,0);
  return d.getTime();
}
function _htpDauer(cfg){ return Math.max(1,Number((cfg||{}).spieldauer)||10); }
function _htpLive(row,p){ const a=_htpZeit(row,p.zeit), n=Date.now(); return n>=a&&n<a+_htpDauer(row.config)*60000; }
function _htpVorbei(row,p){ return Date.now()>=_htpZeit(row,p.zeit)+_htpDauer(row.config)*60000; }
function _htpKommt(row,p){ return Date.now()<_htpZeit(row,p.zeit); }
function _htpFertig(row,p){ return p.ta!=null&&p.tb!=null&&_htpVorbei(row,p); }
function _htpUhr(){ return new Date().toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"}); }
/* Platzhalter-Spiel (Finalrunde, „1. Gruppe A“), das ein Team noch erreichen kann: beim Vereinsfilter
   bleibt es sichtbar (v888 zeigte danach „Keine weiteren Spiele“, obwohl noch eines kam). */
function _htpPlatzhalterFuer(row,p,f){
  if(typeof p.a==="number"&&typeof p.b==="number")return false;
  if(p.a===f||p.b===f)return true;
  const g=_htGruppenN(row).findIndex(idxs=>idxs.includes(f)), L=HT_GRLABEL[g];
  return [p.a,p.b].some(v=>{ if(typeof v==="number")return false; const m=/^([A-D])\d+$/.exec(String(v)); return m?m[1]===L:true; });
}
function _htpTeam(row,v){
  const t=row.teams||[];
  if(typeof v!=="number")return `<div class="htp-team platzhalter"><span class="htp-wp ghost" aria-hidden="true">?</span><span class="name">${esc(_htName(v,t))}</span></div>`;
  return `<div class="htp-team">${_htWappen(row.config,t[v])}<span class="name">${esc(t[v]||"?")}</span></div>`;
}
/* Eine Spielkarte: Wappen – Ergebnis – Wappen, darunter immer ein Wort. mi ist der Index im GESAMTEN
   Plan – auch in der gefilterten Liste schreibt der Eintragen-Knopf das richtige Spiel. */
function _htpKarte(row,p,mi,i){
  const t=row.teams||[], f=_htPub?_htPub.filter:null, helfer=!!(_htPub&&_htPub.code);
  const echt=typeof p.a==="number"&&typeof p.b==="number", erg=p.ta!=null&&p.tb!=null;
  const live=_htpLive(row,p), vorbei=_htpVorbei(row,p), fertig=erg&&vorbei;
  const unser=f!=null&&(p.a===f||p.b===f), platz=/Finale|Platz|Halbfinale/.test(p.phase||"");
  const wort=fertig?"Endstand":erg?"Zwischenstand":live?"läuft":vorbei?"ohne Ergebnis":"Anpfiff "+(p.zeit||"");
  const tore=erg?`<span class="htp-tore">${p.ta}<span aria-hidden="true">:</span><span class="htp-sr"> zu </span>${p.tb}</span>`
               :`<span class="htp-tore leer">${live?"0:0":"–:–"}</span>`;
  const mitte=(helfer&&echt)
    ?`<button class="htp-erg-knopf" onclick="htPubEdit(${mi})" aria-label="Ergebnis eintragen: ${esc(_htName(p.a,t))} gegen ${esc(_htName(p.b,t))}">${tore}<span class="htp-wort">${wort}</span><span class="htp-stift" aria-hidden="true">✏️ eintragen</span></button>`
    :`${tore}<span class="htp-wort">${wort}</span>`;
  let lauf="";
  if(live){
    const weg=(Date.now()-_htpZeit(row,p.zeit))/1000, dauer=_htpDauer(row.config), ant=Math.min(1,weg/(dauer*60));
    lauf=`<div class="htp-lauf" aria-hidden="true"><i style="--anteil:${ant.toFixed(3)}"></i></div><div class="htp-lauf-text"><span>${Math.floor(weg/60)+1}. Minute</span><span>noch ${Math.max(0,Math.ceil(dauer-weg/60))} Min.</span></div>`;
  }
  return `<article class="htp-spiel htp-auftauchen${live?" live":""}${fertig?" fertig":""}${unser?" unser":""}" style="--i:${i||0}" data-mi="${mi}" aria-label="${esc(_htName(p.a,t))} gegen ${esc(_htName(p.b,t))}, ${wort}${erg?", "+p.ta+" zu "+p.tb:""}">
    <span class="htp-torblitz" aria-hidden="true"></span><span class="htp-tor-label" aria-hidden="true">⚽ Tor!</span>
    <div class="htp-spiel-kopf">${live?`<span class="htp-live"><span class="htp-puls" aria-hidden="true"></span>LIVE</span>`:""}<span class="htp-feld">📍 Feld ${esc(p.feld||1)}</span>
      <span class="htp-phase${platz?" platz":""}">${platz?"🏅 ":""}${esc(p.phase||"")}</span><span class="htp-unser-marke">Euer Spiel</span></div>
    <div class="htp-paarung">${_htpTeam(row,p.a)}<div class="htp-ergebnis">${mitte}</div>${_htpTeam(row,p.b)}</div>${lauf}
  </article>`;
}
function _htpTabellenBloecke(row){
  const cfg=row.config||{}, teams=row.teams||[];
  return cfg.format==="gruppen"?_htGruppenN(row).map((idxs,g)=>["Gruppe "+HT_GRLABEL[g],idxs]):[["Tabelle",teams.map((_,i)=>i)]];
}
function _htpTabellen(row){
  const plan=row.plan||[], teams=row.teams||[], f=_htPub?_htPub.filter:null;
  const zaehlt=p=>_htpFertig(row,p);
  return _htpTabellenBloecke(row).map(([titel,idxs],g)=>`<div class="htp-karte htp-auftauchen" style="--i:${g}"><table class="htp-tabelle"><caption>${esc(titel)}</caption>
    <thead><tr><th><span class="htp-sr">Platz</span></th><th>Verein</th><th>Sp.</th><th>Tore</th><th>Pkt.</th></tr></thead><tbody>
    ${_htTabelle(plan,idxs,teams,zaehlt).map((z,pl)=>`<tr${z.i===f?' class="unser"':""}><td class="pl">${pl+1}.</td><td class="verein"><div>${_htWappen(row.config,teams[z.i],"klein")}<span>${esc(z.name)}${z.i===f?'<span class="htp-sr"> (euer Verein)</span>':""}</span></div></td><td>${z.sp}</td><td>${z.tore}:${z.geg}</td><td class="pkt">${z.pkt}</td></tr>`).join("")}
    </tbody></table></div>`).join("");
}
function _htpSeite(wrap,row){
  const teams=row.teams||[], plan=row.plan||[], cfg=row.config||{};
  if(_htPub&&_htPub.filter!=null&&!(teams[_htPub.filter]!=null))_htPub.filter=null;
  const f=_htPub?_htPub.filter:null, helfer=!!(_htPub&&_htPub.code), erst=!!(_htPub&&_htPub.erstmals);
  const dat=row.datum?new Date(row.datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long",year:"numeric"}):"";
  const sf=HT_SPIELFORM[cfg.spielform]||"";
  const sicht=plan.map((p,mi)=>({p,mi})).filter(({p})=>f==null||p.a===f||p.b===f||_htpPlatzhalterFuer(row,p,f));
  const live=sicht.filter(x=>_htpLive(row,x.p));
  const kommend=sicht.filter(x=>_htpKommt(row,x.p)).sort((a,b)=>_htpZeit(row,a.p.zeit)-_htpZeit(row,b.p.zeit));
  const nZeit=kommend.length?kommend[0].p.zeit:null, naechste=kommend.filter(x=>x.p.zeit===nZeit);
  const laufend=plan.filter(p=>_htpLive(row,p)), kommtNoch=plan.some(p=>_htpKommt(row,p));
  const ersterAnpfiff=plan.length?plan.map(p=>p.zeit).sort()[0]:"";
  /* v898: Turnierende – alle Spiele mit festen Teams, Ergebnis und abgelaufener Spielzeit. */
  const ende=plan.length>0&&plan.every(p=>typeof p.a==="number"&&typeof p.b==="number"&&_htpFertig(row,p));
  const statusText=ende?"🏁 Alle Spiele gespielt – danke an alle Teams!":laufend.length?`${laufend.length===1?"1 Spiel":laufend.length+" Spiele"} live`
    :(plan.length&&!plan.some(p=>!_htpKommt(row,p))?`Anpfiff ${ersterAnpfiff} Uhr`
    :(plan.length&&!kommtNoch?"🏁 Alle Spiele gespielt":(kommtNoch?"Gleich geht es weiter":"")));

  /* Spielplan nach Zeit: frühere Runden eingeklappt (die letzte vorbeie bleibt stehen) */
  const zeiten=[...new Set(sicht.map(x=>x.p.zeit))].sort();
  const vorbeiZeiten=zeiten.filter(z=>sicht.filter(x=>x.p.zeit===z).every(x=>_htpVorbei(row,x.p)));
  const alleVorbei=zeiten.length&&vorbeiZeiten.length===zeiten.length;
  const verbergen=(!(_htPub&&_htPub.alleRunden)&&!alleVorbei&&vorbeiZeiten.length>1)?vorbeiZeiten.slice(0,-1):[];
  let ersterPlatz=true;
  const planHtml=zeiten.filter(z=>!verbergen.includes(z)).map(z=>{
    const sp=sicht.filter(x=>x.p.zeit===z);
    const platz=sp.some(x=>typeof x.p.a!=="number"||/Platz|Finale|Halbfinale/.test(x.p.phase||""));
    const zw=platz&&ersterPlatz?(ersterPlatz=false,`<div class="htp-zwischentitel">🏅 Platzierungsspiele${Number(cfg.puffer)>0?` – nach ${Number(cfg.puffer)} Min. Verschnaufpause`:""}</div>`):"";
    return `${zw}<div class="htp-zeitblock${vorbeiZeiten.includes(z)?" vorbei":""}"><div class="htp-uhr">${esc(z)}</div><div class="htp-kompakt">${sp.map((x,i)=>_htpKarte(row,x.p,x.mi,i)).join("")}</div></div>`;
  }).join("");
  const mehr=verbergen.length?`<button class="btn htp-mehr" data-k="mehr" onclick="htpAlleRunden()">${verbergen.length} frühere Runde${verbergen.length>1?"n":""} zeigen</button>`:"";
  const platzHinweis=f!=null&&sicht.some(x=>typeof x.p.a!=="number"||typeof x.p.b!=="number")
    ?`<div class="htp-hinweis-platz">🏅 Euer Gegner in den Platzierungsspielen steht nach der Gruppenphase fest – eines dieser Spiele ist eures.</div>`:"";

  const jetzt=(live.length?`<h2 class="htp-h2">🔴 Jetzt live <small>${live.length} ${live.length===1?"Spiel":"Spiele"}</small></h2>${live.map((x,i)=>_htpKarte(row,x.p,x.mi,i)).join("")}`:"")
    +(naechste.length?`<h2 class="htp-h2">⏭️ Als Nächstes <small>${esc(nZeit)} Uhr · in ${Math.max(1,Math.ceil((_htpZeit(row,nZeit)-Date.now())/60000))} Min.</small></h2>${naechste.map((x,i)=>_htpKarte(row,x.p,x.mi,i+live.length)).join("")}`:"");

  const tabTitel=cfg.format==="gruppen"?"📊 Gruppen":"📊 Tabelle";
  const tabs=plan.length?`<h2 class="htp-h2">${tabTitel} <small>${alleVorbei?"Endstand":"Zwischenstand"}</small></h2>${_htpTabellen(row)}
    <p class="htp-hinweis">Gezählt werden abgeschlossene Spiele. Ein laufendes Spiel kommt mit dem Abpfiff dazu.</p>`:"";
  const fp=cfg.fairplay!=null&&teams[cfg.fairplay]!=null?cfg.fairplay:null;

  const offen=new Set([...wrap.querySelectorAll("details[id][open]")].map(d=>d.id));
  const fokus=document.activeElement&&wrap.contains(document.activeElement)?document.activeElement.getAttribute("data-k"):null;
  const y=window.scrollY;
  wrap.className="htp-liga"+(erst?" erstmals":"");
  wrap.style.cssText="";
  wrap.innerHTML=`
  <header class="htp-kopf">
    <img class="htp-kopf-adler" src="logo.png" alt="" aria-hidden="true" onerror="this.remove()">
    <div class="htp-kopf-innen">
      <div class="htp-veranstalter"><img src="logo.png" alt="">SV Adler Dellbrück · U9 lädt ein</div>
      <h1 class="htp-titel">${esc(row.name||"Turnier")}</h1>
      <div class="htp-eckdaten">${dat?`<span>📅 ${esc(dat)}</span>`:""}${row.ort?`<span>📍 ${esc(row.ort)}</span>`:""}<span>⚽ ${sf?esc(sf)+" · ":""}${_htpDauer(cfg)} Min. je Spiel</span></div>
      ${statusText?`<div class="htp-status${ende?" ende":""}">${laufend.length?`<span class="htp-live"><span class="htp-puls" aria-hidden="true"></span>LIVE</span>`:""}${esc(statusText)}</div>`:""}
      ${teams.length?`<ul class="htp-wappenreihe" aria-label="Teilnehmende Vereine">${teams.map((n,i)=>`<li><button class="htp-medaille" style="--i:${i}" onclick="htpFunkeln(this)" aria-label="${esc(n)}" title="${esc(n)}">${_htWappen(cfg,n)}</button></li>`).join("")}</ul>`:""}
    </div>
  </header>
  <main class="htp-seite">
    ${helfer?'<div class="htp-helfer">✏️ Ergebnisse eintragen: Ergebnis antippen und speichern – mehr geht mit diesem Link nicht.</div>':""}
    ${plan.length&&teams.length?`<nav class="htp-filter" aria-label="Verein wählen">
      <div class="htp-filter-titel">Mein Verein – wann und wo spielen wir?</div>
      <div class="htp-chips">
        <button class="htp-chip alle" data-k="f-alle" aria-pressed="${f==null}" onclick="htPubFilter(null)">${f==null?"✓ ":""}Alle Spiele</button>
        ${teams.map((n,i)=>`<button class="htp-chip" data-k="f-${i}" aria-pressed="${f===i}" onclick="htPubFilter(${i})">${f===i?'<span class="htp-haken">✓</span>':""}${_htWappen(cfg,n)}${esc(n)}</button>`).join("")}
      </div>
    </nav>${f!=null?_htPubCountdown(row,f):""}`:""}
    ${cfg.durchsage?`<div class="htp-durchsage"><span aria-hidden="true">📣</span><div>${esc(cfg.durchsage)}${cfg.durchsage_um?`<small>Durchsage ${esc(cfg.durchsage_um)} Uhr</small>`:""}</div></div>`:""}
    ${ende?_htpAbschlussHtml(row,false):""}
    <div class="htp-raster">
      <div class="htp-links">
        ${jetzt}
        ${plan.length?`<h2 class="htp-h2">🗓️ Spielplan <small>${f!=null?"nur "+esc(teams[f]):"alle Spiele"}</small></h2>${(cfg.planer||{}).abweichung?`<div class="htp-leer">⚠️ ${esc(cfg.planer.abweichung)}</div>`:""}${platzHinweis}${mehr}${planHtml}`
          :'<div class="htp-leer">Der Spielplan wird gerade erstellt – gleich nochmal schauen.</div>'}
      </div>
      <div class="htp-rechts">
        ${tabs}
        ${fp!=null&&!ende?`<div class="htp-fairplay-zeile"><b>🤝 Fair-Play-Pokal: ${esc(teams[fp])}</b><div>Das fairste Team des Turniers – Glückwunsch!</div></div>`:""}
        <h2 class="htp-h2">ℹ️ Gut zu wissen</h2>
        ${fstInfosText(cfg)?`<details class="htp-info" id="htp-info-ablauf"><summary>🚗 Anfahrt &amp; Ablauf</summary><div class="inhalt">${esc(fstInfosText(cfg))}</div></details>`:""}
        ${cfg.regeln?`<details class="htp-info" id="htp-info-regeln"><summary>📖 Regelwerk${sf?" ("+esc(sf)+")":""}</summary><div class="inhalt">${esc(cfg.regeln)}</div></details>`:""}
        <details class="htp-info" id="htp-info-rand"><summary>🤝 Am Spielfeldrand</summary><div class="inhalt">Anfeuern ja, coachen nein – die Kinder entscheiden selbst, die Trainer begleiten.\n${esc(FST_FAN_SATZ)}</div></details>
        <div class="htp-aktionen">
          <button class="btn" data-k="teilen" onclick="htpTeilen()">🔗 Teilen</button>
          <button class="btn" data-k="monitor" onclick="htPubMonitor()">📺 Monitor</button>
          <button class="btn" data-k="drucken" onclick="window.print()">🖨️ Drucken</button>
        </div>
        <p class="htp-fuss">Stand ${_htpUhr()} Uhr · aktualisiert sich von selbst<br>Bei uns zählt die Freude am Spiel. SV Adler Dellbrück · U9</p>
      </div>
    </div>
  </main>`;
  /* v897: Aufgeklapptes bleibt offen, die Seite springt nicht (v888 klappte das Regelwerk bei jeder
     10-s-Aktualisierung zu und warf die Scrollposition zurück). */
  offen.forEach(id=>{ const d=document.getElementById(id); if(d)d.open=true; });
  if(!erst)window.scrollTo(0,y);
  if(fokus){ const el=wrap.querySelector(`[data-k="${fokus}"]`); if(el)try{el.focus({preventScroll:true});}catch(e){} }
  if(erst){ _htPub.erstmals=false; setTimeout(()=>wrap.classList.remove("erstmals"),2200); }
  _htpTorMomente(row);
  if(ende)_htpAbschlussBeobachten(wrap);
}
function htpAlleRunden(){ if(!_htPub)return; _htPub.alleRunden=true; _htPublicRender(_htPub.wrap,_htPub.row); }
function htpFunkeln(b){ b.classList.remove("funkeln"); void b.offsetWidth; b.classList.add("funkeln"); }
/* Teilen ohne Schreib-Code: der Link für Gäste, nie der Anzeigetisch-Link. */
function htpTeilen(){
  const row=_htPub&&_htPub.row, url=_htUrl(_htPub?_htPub.slug:"");
  if(navigator.share){ navigator.share({title:(row&&row.name)||"Turnier",text:"🏆 "+((row&&row.name)||"Turnier")+" – Spielplan und Ergebnisse",url}).catch(()=>{}); return; }
  try{ navigator.clipboard.writeText(url).then(()=>{ if(typeof toast==="function")toast("Link kopiert ✓"); }).catch(()=>{}); }catch(e){}
}
function _htPublicRender(wrap,row){
  if(row&&fstIst(row)){   // v484: Festival-Seite mit Wappen
    const erst=!!(_htPub&&_htPub.erstmals);
    wrap.className=erst?"erstmals":""; wrap.style.cssText="max-width:560px;margin:0 auto;padding:14px 14px 40px";
    _fstPublicRender(wrap,row);
    if(erst&&_htPub&&_htPub.wrap===wrap){ _htPub.erstmals=false; setTimeout(()=>wrap.classList.remove("erstmals"),2200); }
    return;
  }
  if(!row){wrap.className="";wrap.innerHTML=`<div style="text-align:center;padding:60px 20px"><div style="font-size:44px">🏆</div><div style="font-weight:800;margin-top:8px">Turnier nicht gefunden</div><div style="font-size:var(--s-text);color:var(--text3);margin-top:4px">Der Link ist abgelaufen oder falsch – bitte beim Veranstalter nachfragen.</div></div>`;return;}
  _htpSeite(wrap,row);
}

/* Team-Filter auf der öffentlichen Seite: Gast-Trainer tippt sein Team an und sieht nur
   die eigenen Spiele plus „Euer nächstes Spiel“. Rein clientseitig; seit v897 merkt sich das Gerät die Wahl. */
function htPubFilter(i){
  if(!_htPub)return;
  _htPub.filter=(i==null||_htPub.filter===i)?null:i;
  try{ const k="adler_turnier_"+_htPub.slug; if(_htPub.filter==null)localStorage.removeItem(k); else localStorage.setItem(k,String(_htPub.filter)); }catch(e){}
  _htPublicRender(_htPub.wrap,_htPub.row);
}
/* Karte „Euer nächstes Spiel“ (Name aus v4xx: früher der Countdown-Balken). Kommt nach den festen Spielen
   noch ein Platzierungsspiel, sagt sie das – statt „Keine weiteren Spiele“. */
function _htPubCountdown(row,teamIdx){
  const plan=row.plan||[], teams=row.teams||[], cfg=row.config||{};
  const nach=(a,b)=>_htpZeit(row,a.zeit)-_htpZeit(row,b.zeit);
  const n=plan.filter(p=>(p.a===teamIdx||p.b===teamIdx)&&!_htpVorbei(row,p)).sort(nach)[0];
  const wp=_htWappen(cfg,teams[teamIdx],"gross");
  if(n){
    const l=_htpLive(row,n), g=n.a===teamIdx?n.b:n.a, inMin=Math.ceil((_htpZeit(row,n.zeit)-Date.now())/60000);
    return `<div class="htp-mein">${wp}<div><div class="z1">${l?"Jetzt am Ball":"Euer nächstes Spiel"}</div>
      <div class="z2">gegen ${esc(_htName(g,teams))}</div>
      <div class="z3">📍 Feld ${esc(n.feld||1)} · ${esc(n.zeit||"")} Uhr${l?' <span class="htp-countdown">LIVE</span>':inMin>0?` <span class="htp-countdown">in ${inMin} Min.</span>`:""}</div></div></div>`;
  }
  const pl=plan.filter(p=>_htpPlatzhalterFuer(row,p,teamIdx)&&!_htpVorbei(row,p)).sort(nach)[0];
  if(pl)return `<div class="htp-mein">${wp}<div><div class="z1">Danach</div><div class="z2">Platzierungsspiel ab ${esc(pl.zeit||"")} Uhr</div>
      <div class="z3">Euer Gegner steht nach der Gruppenphase fest.</div></div></div>`;
  return `<div class="htp-mein">${wp}<div><div class="z1">Alle Spiele gespielt</div><div class="z2">Danke fürs Mitspielen, ${esc(teams[teamIdx]||"")}!</div></div></div>`;
}
/* ══ v898: Tor-Moment und Abschluss ══════════════════════════════════════════════════════════════
   Tor-Moment: Ergebnis federt, Karte leuchtet golden, „⚽ Tor!“ – nur wenn zwischen zwei Aktualisierungen
   von AUSSEN ein Tor dazukam. Verglichen wird mit der zuletzt gezeichneten Zeile; trägt der Anzeigetisch
   selbst ein (htPubTor), steht das Tor dort schon und löst nichts aus. */
function _htpTorMomente(row){
  const vor=_htPub&&_htPub.zeile;
  if(vor&&vor!==row&&Array.isArray(vor.plan))(row.plan||[]).forEach((p,mi)=>{
    const q=vor.plan[mi]; if(!q||p.ta==null||p.tb==null)return;
    const alt=(q.ta||0)+(q.tb||0), neu=p.ta+p.tb;
    if(neu>alt&&String(q.a)===String(p.a)&&String(q.b)===String(p.b))_htpTorMoment(mi);
  });
  if(_htPub)_htPub.zeile=row;
}
function _htpTorMoment(mi){
  document.querySelectorAll(`#ht-public .htp-spiel[data-mi="${mi}"]`).forEach(k=>{
    k.classList.remove("tor-jetzt"); void k.offsetWidth; k.classList.add("tor-jetzt");
    const t=k.querySelector(".htp-tore"); if(t){ t.classList.remove("neu"); void t.offsetWidth; t.classList.add("neu"); }
  });
}
/* Abschluss: Pokal, alle Wappen gleich groß, „Jedes Kind bekommt heute eine Medaille“, Fair-Play-Pokal.
   Kein Podest, keine neue Rangfolge – die Platzierungsspiele stehen im Spielplan, die Tabellen darunter. */
const HTP_POKAL=`<svg viewBox="0 0 96 96" aria-hidden="true"><defs><linearGradient id="htp-pk-g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" class="s1"/><stop offset=".5" class="s2"/><stop offset="1" class="s3"/></linearGradient><clipPath id="htp-pk-c"><path d="M28 10h40v20c0 13-9 24-20 24S28 43 28 30z"/><rect x="43" y="53" width="10" height="14"/><rect x="30" y="66" width="36" height="8"/></clipPath></defs><path class="gold" d="M28 10h40v20c0 13-9 24-20 24S28 43 28 30z"/><path class="henkel" d="M28 16H14c0 12 6 20 16 21M68 16h14c0 12-6 20-16 21"/><rect class="gold" x="43" y="53" width="10" height="14"/><rect class="gold" x="30" y="66" width="36" height="8" rx="3"/><rect class="sockel" x="24" y="74" width="48" height="12" rx="3"/><g clip-path="url(#htp-pk-c)"><g transform="skewX(-20)"><rect class="htp-pk-glanz" x="10" y="0" width="16" height="96"/></g></g></svg>`;
function _htpAbschlussHtml(row,festival){
  const cfg=row.config||{}, teams=row.teams||[];
  const namen=festival?[...new Set((cfg.vereine||[]).map(v=>v&&v.name).filter(Boolean))]:teams;
  const fp=!festival&&cfg.fairplay!=null&&teams[cfg.fairplay]!=null?cfg.fairplay:null;
  const gezeigt=!!(_htPub&&_htPub.abschlussGezeigt);
  return `<section class="htp-abschluss${gezeigt?" gezeigt":""}" id="htp-abschluss" aria-labelledby="htp-ab-t">
    <div class="htp-pokal">${HTP_POKAL}</div>
    <h2 id="htp-ab-t">Danke, ihr wart großartig!</h2>
    <p>${festival?namen.length+" Vereine":teams.length+" Teams"}, ${(row.plan||[]).length} Spiele, unzählige Pässe – jedes Kind bekommt heute eine Medaille.</p>
    <ul class="htp-alle-wappen">${namen.map((n,i)=>`<li style="--i:${i}">${_htWappen(cfg,n,"gross")}<span>${esc(n)}</span></li>`).join("")}</ul>
    ${fp!=null?`<div class="htp-fairplay">${_htWappen(cfg,teams[fp],"gross")}<div><span>🤝 Fair-Play-Pokal</span><b>${esc(teams[fp])}</b><span>Das fairste Team des Turniers</span></div></div>`:""}
  </section>`;
}
/* Pokal-Glanz, Wappen und Konfetti laufen EINMAL, wenn der Abschluss ins Bild kommt; danach steht er still
   (auch bei der 10-s-Aktualisierung). Konfetti einmal je Sitzung und Turnier, nie bei reduzierter Bewegung. */
function _htpAbschlussBeobachten(wrap){
  const el=wrap&&wrap.querySelector("#htp-abschluss"); if(!el||!_htPub||_htPub.abschlussGezeigt)return;
  if(_htPub.abschlussIO)_htPub.abschlussIO.disconnect();
  const los=()=>{ if(!_htPub||_htPub.abschlussGezeigt)return; _htPub.abschlussGezeigt=true; const a=document.getElementById("htp-abschluss"); if(a)a.classList.add("zeigen"); _htpKonfetti(); };
  if(typeof IntersectionObserver!=="function"){ los(); return; }
  const io=new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)){ io.disconnect(); los(); } },{threshold:.35});
  _htPub.abschlussIO=io; io.observe(el);
}
function _htpKonfetti(){
  const k="adler_konfetti_"+(_htPub?_htPub.slug:"");
  try{ if(sessionStorage.getItem(k))return; sessionStorage.setItem(k,"1"); }catch(e){}
  if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const box=document.createElement("div"); box.className="htp-konfetti"; box.setAttribute("aria-hidden","true"); document.body.appendChild(box);
  const n=window.innerWidth<600?70:120, h=window.innerHeight+40;
  for(let i=0;i<n;i++){
    const c=document.createElement("i"); c.style.left=(Math.random()*100)+"vw"; if(i%3===0)c.className="rund";
    box.appendChild(c);
    const x=(Math.random()-.5)*160, r=Math.random()*720-360, d=2200+Math.random()*1400;
    if(c.animate)c.animate([{transform:"translate3d(0,0,0) rotate(0)",opacity:1},{transform:`translate3d(${x}px,${h*.6}px,0) rotate(${r*.6}deg)`,opacity:1,offset:.7},{transform:`translate3d(${x*1.3}px,${h}px,0) rotate(${r}deg)`,opacity:0}],{duration:d,delay:Math.random()*350,easing:"cubic-bezier(.2,.6,.4,1)",fill:"forwards"});
  }
  setTimeout(()=>box.remove(),4300);
}
/* Monitor-Modus: Vollbild-Anzeigetafel fürs Vereinsheim/Tablet. v898: EINE Tafel statt Umblättern
   alle 10 s – links „Jetzt live“ groß mit Wappen und „Gleich dran“, rechts die Tabellen. Die Uhr tickt
   sekündlich, die Daten kommen aus der 10-s-Aktualisierung der Seite. Mit ?monitor=1 startet er direkt
   (Fernseher am Vereinsheim) und hat keinen Schließen-Knopf. Schrift in vmin: ein Tablet im Hochformat
   bleibt lesbar. Wachhalten über requestWakeLock (views.js) – fehlt es, direkt über navigator.wakeLock. */
let _htMon=null, _htMonSperre=null;
function htPubMonitor(fest){
  document.getElementById("htpub-monitor")?.remove();
  const ov=document.createElement("div");ov.id="htpub-monitor";ov.className="htp-mon";
  ov.setAttribute("role","dialog");ov.setAttribute("aria-modal","true");ov.setAttribute("aria-label","Monitor-Ansicht");
  document.body.appendChild(ov);
  _htMon={fest:fest===true,timer:setInterval(_htMonRender,1000)};
  _htMonWach(true);
  if(!_htMon.fest)try{document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{});}catch(e){}
  _htMonRender();
}
function htPubMonitorStop(){
  if(_htMon){clearInterval(_htMon.timer);}
  _htMon=null;
  document.getElementById("htpub-monitor")?.remove();
  try{document.exitFullscreen&&document.fullscreenElement&&document.exitFullscreen();}catch(e){}
  _htMonWach(false);
}
function _htMonWach(an){
  try{
    if(typeof requestWakeLock==="function"){ if(an)requestWakeLock(); else if(typeof releaseWakeLock==="function")releaseWakeLock(); return; }
    if(an&&navigator.wakeLock)navigator.wakeLock.request("screen").then(l=>{_htMonSperre=l;}).catch(()=>{});
    else if(!an&&_htMonSperre){ _htMonSperre.release(); _htMonSperre=null; }
  }catch(e){}
}
function _htMonRender(){
  const ov=document.getElementById("htpub-monitor"); if(!ov||!_htMon)return;
  const row=_htPub&&_htPub.row;
  if(!row){ov.innerHTML='<div class="htp-mon-leer">Lade…</div>';return;}
  const teams=row.teams||[], plan=row.plan||[], cfg=row.config||{}, fest=fstIst(row), mitErg=htErgebnisseAn(row);
  const felder=fest?((cfg.felder&&cfg.felder.length)?cfg.felder:FST_STANDARD_FELDER):null;
  const zt=p=>fest?fstZeitIst(p.zeit,cfg):p.zeit, dauer=fest?Math.max(3,Number(cfg.spieldauer)||8):_htpDauer(cfg);
  const start=p=>_htpZeit(row,zt(p)), n=Date.now();
  const istLive=p=>n>=start(p)&&n<start(p)+dauer*60000;
  const uhr=new Date().toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
  const live=plan.filter(istLive);
  const komm=plan.filter(p=>start(p)>n).sort((a,b)=>start(a)-start(b)).slice(0,live.length>=2?2:live.length?3:4);
  const team=(v,r)=>`<div class="htp-mon-team${r?" r":""}">${typeof v==="number"?_htWappen(cfg,teams[v]):'<span class="htp-wp ghost" aria-hidden="true">?</span>'}<span>${esc(_htName(v,teams))}</span></div>`;
  const feld=p=>fest?fstFeldName(felder,(p.feld||1)-1):"Feld "+(p.feld||1);
  const spiel=(p,klein)=>{ const l=istLive(p), erg=p.ta!=null&&p.tb!=null;
    return `<div class="htp-mon-spiel${l?" live":""}${klein?" klein":""}"><div class="kopf2">${l?"🔴 LIVE · ":""}${esc(feld(p))} · ${esc(zt(p)||"")} Uhr${p.phase&&!fest?" · "+esc(p.phase):""}</div>
      <div class="htp-mon-paar">${team(p.a)}<span class="htp-mon-tore">${!mitErg?'<small>gegen</small>':erg?p.ta+":"+p.tb:l?"0:0":"–:–"}${mitErg&&l&&erg?'<small>Zwischenstand</small>':""}</span>${team(p.b,1)}</div></div>`; };
  const tabs=(!fest&&plan.length)?_htpTabellenBloecke(row).map(([titel,idxs])=>`<table class="htp-mon-tab"><caption>${esc(titel)}</caption>${_htTabelle(plan,idxs,teams,p=>_htpFertig(row,p)).map((z,pl)=>`<tr><td>${pl+1}.</td><td>${_htWappen(cfg,teams[z.i])}${esc(z.name)}</td><td>${z.tore}:${z.geg}</td><td>${z.pkt}</td></tr>`).join("")}</table>`).join("")
    :(fest?`<div class="htp-mon-hinweis">🦅 ${mitErg?"Wir spielen ohne Tabelle":"Wir zählen keine Ergebnisse"} – bei uns gewinnt die Freude am Spiel.</div>`:"");
  const vorbei=plan.length&&!live.length&&!komm.length;
  const fp=cfg.fairplay!=null&&teams[cfg.fairplay]!=null?teams[cfg.fairplay]:null;
  ov.innerHTML=`<div class="htp-mon-kopf"><img src="logo.png" alt=""><span class="t">${esc(row.name||"Turnier")}</span><span class="htp-mon-uhr">${uhr}</span>${_htMon.fest?"":'<button class="htp-mon-zu" onclick="htPubMonitorStop()" aria-label="Monitor beenden">✕</button>'}</div>
    ${cfg.durchsage?`<div class="htp-mon-durchsage">📣 ${esc(cfg.durchsage)}</div>`:"<div></div>"}
    <div class="htp-mon-raster"><div>${live.length?`<div class="htp-mon-titel rot">● Jetzt live</div>${live.map(p=>spiel(p)).join("")}`:""}
      ${komm.length?`<div class="htp-mon-titel gelb">⏭ Gleich dran</div>${komm.map(p=>spiel(p,true)).join("")}`:""}
      ${vorbei?`<div class="htp-mon-ende">🏁 Alle Spiele gespielt – Siegerehrung! 🦅${fp?`<small>🤝 Fair-Play-Pokal: ${esc(fp)}</small>`:""}</div>`:""}
      ${!plan.length?'<div class="htp-mon-ende">🦅 Gleich geht es los!</div>':""}</div>
      <div>${tabs}</div></div>`;
}
