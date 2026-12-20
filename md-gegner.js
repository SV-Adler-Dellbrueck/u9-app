/* ═══════════════════════════════════
   GEGNER-DATENBANK – Adresse + Ansprechpartner/Kontakt pro Gegner.
   Enthält Kontaktdaten Dritter → Tabelle `gegner` ist RLS-strikt trainer-only.
   Bei der Termin-Anlage füllt ein bekannter Gegner die Adresse automatisch; der
   Ansprechpartner erscheint (klickbar) am nächsten Spiel im Trainer-Dashboard.
═══════════════════════════════════ */
let GEGNER_CACHE=null;
/* v601 (PO 23.09.2026): „Platzart in die Datenbank mit aufnehmen." Die vier Beläge, die
   es im Kreis Köln gibt, als Vorschlag – Freitext bleibt möglich, weil die Vereine ihre
   Plätze selbst unterschiedlich nennen. Am Spieltag entscheidet die Platzart, welche
   Schuhe im Rucksack liegen müssen; das ist die Frage, die Eltern am Vorabend stellen. */
const GEGNER_PLATZARTEN=["Kunstrasen","Naturrasen","Asche","Halle"];
/* v601: Das Wappen des Gegners. Es liegt im öffentlichen Storage-Bucket `wappen`, nicht im
   Repo — das Repo ist öffentlich, und fremde Vereinslogos gehören nicht hinein.

   `alt` bleibt leer und das Bild ist `aria-hidden`: Der Vereinsname steht in derselben Zeile
   daneben, ein zweites Mal vorgelesen zu werden hilft niemandem. Fehlt das Wappen oder lädt
   es nicht, verschwindet das Element (`onerror`), statt ein kaputtes Bildsymbol zu zeigen —
   die Zeile rückt dann einfach zusammen. */
function gegnerWappenHtml(g,px){
  if(!g||!g.wappen_url)return "";
  const s=Math.max(20,Number(px)||28);
  return '<img src="'+esc(g.wappen_url)+'" alt="" aria-hidden="true" loading="lazy" '
    +'onerror="this.remove()" style="width:'+s+'px;height:'+s+'px;object-fit:contain;flex:0 0 auto">';
}
async function gegnerLoad(force){
  if(GEGNER_CACHE&&!force){gegnerDatalistFill();return GEGNER_CACHE;}
  try{const r=await fetch(`${SB_URL}/rest/v1/gegner?select=*&order=name.asc`,{headers:sbAuthHeaders()});if(r.ok)GEGNER_CACHE=await r.json();}catch(e){}
  GEGNER_CACHE=GEGNER_CACHE||[];
  gegnerDatalistFill();
  return GEGNER_CACHE;
}
function gegnerDatalistFill(){
  const dl=document.getElementById("gegner-datalist"); if(!dl||!GEGNER_CACHE)return;
  dl.innerHTML=GEGNER_CACHE.map(g=>`<option value="${esc(g.name)}">`).join("");
}
async function gegnerFind(name){
  if(!name)return null;
  const list=await gegnerLoad(), n=name.trim().toLowerCase();
  return list.find(g=>g.name.toLowerCase()===n) || list.find(g=>n.includes(g.name.toLowerCase())) || null;
}
async function gegnerAutofill(){
  const name=(document.getElementById("tm-titel")?.value||"").trim();
  if(!name)return;
  const g=await gegnerFind(name); if(!g)return;
  const ort=document.getElementById("tm-ort");
  if(ort&&!ort.value.trim()&&g.adresse)ort.value=g.adresse;
  const box=document.getElementById("tm-addr-results");
  if(box)box.innerHTML=`<div style="font-size:var(--s-klein);color:#16a34a;padding:4px 2px">✓ Gegner erkannt – Adresse${(g.ansprechpartner||g.telefon)?" & Kontakt":""} aus der Datenbank.</div>`;
}
// Telefonnummer → wa.me-Format (nur Ziffern, deutscher Ländercode 49). 0170… → 49170…
function waNumber(tel){
  if(!tel)return "";
  let d=String(tel).replace(/[^\d+]/g,"");
  if(d.charAt(0)==="+")d=d.slice(1);
  else if(d.slice(0,2)==="00")d=d.slice(2);
  else if(d.charAt(0)==="0")d="49"+d.slice(1); // deutsche Nummer
  return d.replace(/\D/g,"");
}
async function gegnerContactInto(elId,name){
  const g=await gegnerFind(name);
  const el=document.getElementById(elId);
  /* v601: Die Platzart trägt hier allein – auch ohne Ansprechpartner. Wer am Vorabend
     wissen will, ob Stollen oder Multinocken in den Rucksack gehören, findet das sonst
     nirgends. Deshalb reicht jetzt EINES von beidem, damit die Zeile erscheint. */
  if(!el||!g||!(g.ansprechpartner||g.telefon||g.platzart))return;
  const tel=g.telefon?String(g.telefon).replace(/\s/g,""):"", wa=waNumber(g.telefon);
  let kontakt="";
  if(g.ansprechpartner||g.telefon){
    kontakt="📇 "+esc(g.ansprechpartner||"Ansprechpartner");
    if(g.telefon){
      kontakt+=' · <a href="tel:'+esc(tel)+'" style="color:var(--blue-text);font-weight:700;text-decoration:none">☎ '+esc(g.telefon)+"</a>";
      if(wa)kontakt+=' · <a href="https://wa.me/'+wa+'" target="_blank" rel="noopener" style="color:#25D366;font-weight:700;text-decoration:none">💬 WhatsApp</a>';
    }
  }
  const platz=g.platzart?'<span style="white-space:nowrap">🥅 '+esc(g.platzart)+"</span>":"";
  const zeile=[kontakt,platz].filter(Boolean).join(" · ");
  el.innerHTML='<div style="display:flex;align-items:center;gap:6px;font-size:var(--s-klein);color:var(--text2);margin-top:6px">'
    +gegnerWappenHtml(g,22)+"<span>"+zeile+"</span></div>";
}
async function gegnerQuickSave(){
  const name=(document.getElementById("tm-titel")?.value||"").trim();
  const adresse=(document.getElementById("tm-ort")?.value||"").trim();
  if(!name){toast("Kein Gegnername","err");return;}
  try{
    const r=await fetch(`${SB_URL}/rest/v1/gegner?on_conflict=name`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({name,adresse:adresse||null})});
    if(sbCheck401(r))return;
    if(r.ok||r.status===201){toast("Als Gegner gemerkt ✓ – Kontakt in der Gegner-Datenbank ergänzen");await gegnerLoad(true);}
    else toast("Speichern fehlgeschlagen","err");
  }catch(e){toast("Netzwerkfehler","err");}
}
async function gegnerManageOpen(){
  if(!sbToken()){toast("Bitte als Trainer anmelden","err");return;}
  document.getElementById("gegner-modal")?.remove();
  const modal=document.createElement("div");
  modal.id="gegner-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Gegner-Datenbank");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10000;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const card=document.createElement("div");
  card.style.cssText="background:var(--surface);color:var(--text);max-width:520px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  card.innerHTML=`${mdlHead("gegner-modal","🗂️","Gegner-Datenbank","Adresse & Ansprechpartner je Gegner · füllt Termine automatisch","#334155")}
    <div id="gegner-list" style="margin-bottom:8px"><div style="color:var(--text3);font-size:var(--s-text)">Lade…</div></div>
    <div id="gegner-form"></div>
    <button class="btn btn-sm" style="margin-top:12px;width:100%" onclick="document.getElementById('gegner-modal').remove()">Schließen</button>`;
  modal.appendChild(card);document.body.appendChild(modal);
  await gegnerLoad(true);
  gegnerRenderList(); gegnerFormRender(null);
}
function gegnerRenderList(){
  const box=document.getElementById("gegner-list"); if(!box)return;
  const list=GEGNER_CACHE||[];
  if(!list.length){box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text3)">Noch keine Gegner gespeichert.</div>`;return;}
  box.innerHTML=list.map(g=>`<div style="display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-bottom:var(--border)">
    ${gegnerWappenHtml(g,28)}
    <div style="flex:1;min-width:0">
      <div style="font-size:var(--s-text);font-weight:700">${esc(g.name)}</div>
      ${g.adresse?`<div style="font-size:var(--s-klein);color:var(--text2)">📍 ${esc(g.adresse)}${g.platzart?` · ${esc(g.platzart)}`:""}</div>`
        :g.platzart?`<div style="font-size:var(--s-klein);color:var(--text2)">${esc(g.platzart)}</div>`:""}
      ${(g.ansprechpartner||g.telefon)?`<div style="font-size:var(--s-klein);color:var(--text2)">📇 ${esc(g.ansprechpartner||"")}${g.telefon?` · <a href="tel:${esc(String(g.telefon).replace(/\s/g,""))}" style="color:var(--blue-text);text-decoration:none">☎ ${esc(g.telefon)}</a> · <a href="https://wa.me/${waNumber(g.telefon)}" target="_blank" rel="noopener" style="color:#25D366;text-decoration:none">💬 WhatsApp</a>`:""}</div>`:""}
    </div>
    <button class="btn btn-sm" onclick="gegnerEdit(${g.id})"><i class="ti ti-edit"></i></button>
  </div>`).join("");
}
// Bisherige Spiele gegen diesen Gegner (aus den geladenen Terminen + termine.ergebnis).
function gegnerHistoryHtml(name){
  if(!name)return "";
  const n=name.trim().toLowerCase();
  const games=(TM_TERMINE||[]).filter(t=>(t.typ==="spiel"||t.typ==="turnier")&&((t.gegner||"").toLowerCase().includes(n)||(t.titel||"").toLowerCase().includes(n)))
    .sort((a,b)=>String(b.datum).localeCompare(String(a.datum))).slice(0,6);
  if(!games.length)return "";
  return `<div style="margin-top:12px;border-top:var(--border-s);padding-top:10px">
    <div style="font-size:var(--s-klein);font-weight:800;color:var(--text2);margin-bottom:4px">📊 Bisherige Spiele</div>
    ${games.map(t=>{const d=new Date(t.datum+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"});
      return `<div style="font-size:var(--s-klein);color:var(--text2);padding:2px 0">${d} · ${esc(t.titel||t.gegner||"Spiel")}${t.ergebnis?` · <b style="color:var(--text)">${esc(t.ergebnis)}</b>`:` · <span style="color:var(--text3)">kein Ergebnis</span>`}</div>`;}).join("")}
  </div>`;
}
function gegnerFormRender(g){
  const box=document.getElementById("gegner-form"); if(!box)return;
  g=g||{};
  const fld="width:100%;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text);box-sizing:border-box";
  box.innerHTML=`<div style="border-top:var(--border-s);padding-top:10px">
    <div style="font-size:var(--s-klein);font-weight:800;color:var(--text2);margin-bottom:6px">${g.id?"✏️ Gegner bearbeiten":"➕ Neuer Gegner"}</div>
    <input type="hidden" id="gg-id" value="${g.id||""}">
    <label style="font-size:var(--s-klein);color:var(--text2)">Name*<input id="gg-name" value="${esc(g.name||"")}" style="${fld}"></label>
    <label style="font-size:var(--s-klein);color:var(--text2)">Adresse<input id="gg-adresse" value="${esc(g.adresse||"")}" placeholder="Straße, PLZ Ort" style="${fld}"></label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      <label style="font-size:var(--s-klein);color:var(--text2)">Ansprechpartner<input id="gg-ap" value="${esc(g.ansprechpartner||"")}" style="${fld}"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Telefon<input id="gg-tel" value="${esc(g.telefon||"")}" style="${fld}"></label>
    </div>
    <label style="font-size:var(--s-klein);color:var(--text2)">E-Mail<input id="gg-email" value="${esc(g.email||"")}" style="${fld}"></label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      <label style="font-size:var(--s-klein);color:var(--text2)">Platzart<input id="gg-platzart" list="gg-platzarten" value="${esc(g.platzart||"")}" placeholder="Kunstrasen" style="${fld}"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Vereinsseite<input id="gg-website" value="${esc(g.website||"")}" placeholder="https://…" style="${fld}"></label>
    </div>
    <datalist id="gg-platzarten">${GEGNER_PLATZARTEN.map(p=>`<option value="${esc(p)}">`).join("")}</datalist>
    <label style="font-size:var(--s-klein);color:var(--text2)">Notiz<input id="gg-notiz" value="${esc(g.notiz||"")}" style="${fld}"></label>
    <div style="display:flex;gap:8px;margin-top:10px;align-items:center">
      <button class="btn btn-p btn-sm" onclick="gegnerSave()"><i class="ti ti-device-floppy"></i>Speichern</button>
      ${g.id?`<button class="btn btn-sm" onclick="gegnerFormRender(null)">Neu</button><button class="btn btn-sm btn-d" style="margin-left:auto" onclick="gegnerDelete(${g.id})"><i class="ti ti-trash"></i>Löschen</button>`:""}
    </div>
    ${g.id?gegnerHistoryHtml(g.name):""}
  </div>`;
}
function gegnerEdit(id){ const g=(GEGNER_CACHE||[]).find(x=>x.id===id); gegnerFormRender(g||null); }
async function gegnerSave(){
  const name=(document.getElementById("gg-name")?.value||"").trim();
  if(!name){toast("Name fehlt","err");return;}
  const id=document.getElementById("gg-id")?.value;
  const v=i=>(document.getElementById(i)?.value||"").trim()||null;
  /* v601: Jede Spalte, die das Formular zeigt, muss es auch zurückschreiben. Bei einem
     PATCH ohne Feld bliebe der alte Wert zwar stehen – bei einem POST mit
     merge-duplicates aber NICHT, dort gewinnt das gesendete Objekt und die fehlende
     Spalte wird geleert. Genau davor warnt CLAUDE.md beim Muster „ganze Liste ersetzen". */
  const body={name, adresse:v("gg-adresse"), ansprechpartner:v("gg-ap"), telefon:v("gg-tel"),
    email:v("gg-email"), platzart:v("gg-platzart"), website:v("gg-website"), notiz:v("gg-notiz")};
  try{
    let r;
    if(id) r=await fetch(`${SB_URL}/rest/v1/gegner?id=eq.${id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify(body)});
    else   r=await fetch(`${SB_URL}/rest/v1/gegner?on_conflict=name`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify(body)});
    if(sbCheck401(r))return;
    if(r.ok||r.status===201){ toast("Gegner gespeichert ✓"); await gegnerLoad(true); gegnerRenderList(); gegnerFormRender(null); }
    else toast("Speichern fehlgeschlagen","err");
  }catch(e){toast("Netzwerkfehler","err");}
}
async function gegnerDelete(id){
  const g=(GEGNER_CACHE||[]).find(x=>x.id===id);
  if(!await frageJaNein({emoji:"🗑️",titel:"Gegner löschen?",text:`${g?g.name+"\n\n":""}Kontaktdaten und Historie gehen verloren.`,ja:"Löschen",ton:"rot"}))return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/gegner?id=eq.${id}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(sbCheck401(r))return;
    toast("Gegner gelöscht"); await gegnerLoad(true); gegnerRenderList(); gegnerFormRender(null);
  }catch(e){toast("Netzwerkfehler","err");}
}
let TM_TERMINE=[]; // zuletzt geladene Termine (für .ics-Lookup + Gegner-Historie)
/* v528 – PO: „Kann ich einen Meeting-Termin anlegen ohne festes Datum?" Nein – datum ist
   Pflicht, im Formular und in der Datenbank. Der empfohlene Weg ist ein vorlaeufiges Datum,
   das sich beim Festlegen von selbst verschiebt. Damit das nicht nur fuer den ehrlich ist,
   der es angelegt hat: solange die Abstimmung laeuft, sagt der Termin das auch. Die
   Information lag schon vor (trainer_poll.status), sie stand nur nirgends. */
let TM_MEET_OFFEN=new Set();
async function tmMeetingStatusLaden(){
  TM_MEET_OFFEN=new Set();
  if(typeof sbToken==="function"&&!sbToken())return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainer_poll?select=termin_id,status&termin_id=not.is.null`,{headers:sbAuthHeaders()});
    if(!r.ok)return;
    ((await r.json())||[]).forEach(p=>{ if(p.termin_id&&p.status!=="entschieden")TM_MEET_OFFEN.add(Number(p.termin_id)); });
  }catch(e){}
}
/* Ruhig, ohne Farbe und ohne Ausrufezeichen: es ist eine Auskunft, keine Warnung. */
function tmMeetingOffenZeile(t){
  if(!t||t.typ!=="trainermeeting"||!TM_MEET_OFFEN.has(Number(t.id)))return "";
  return `<span style="color:var(--text3)"> · Termin steht noch nicht</span>`;
}
/* ═══ v726 · Anfahrt ab Dellbrück ═══════════════════════════════════════════════════
   PO 02.10.: „auf der Startseite für die Anfahrt die Entfernung … zumindest mal die Entfernung von
   dem Platz in Dellbrück zum jeweiligen Zielort“. Entschieden: Strecke + Abfahrt + Knopf.
   Gerechnet wird EINMAL je Adresse auf einem Trainergerät (OpenStreetMap: Nominatim für die
   Adresse, OSRM von FOSSGIS für die Strecke) und am Termin abgelegt – Elterngeräte fragen keinen
   fremden Dienst. anfahrt_ort merkt, für welche Adresse gerechnet wurde; ändert sich der Ort,
   wird neu gerechnet. FOSSGIS erlaubt höchstens eine Anfrage je Sekunde, daher die Pause.
   Live-Verkehr gibt es bewusst nicht in der App: das macht die Karten-App über „Route starten“. */
const ANFAHRT_START={lat:50.9692,lon:7.0809};   // Thurner Kamp 97 (Nominatim, 02.10.2026)
async function anfahrtBerechnen(ort){
  if(!ort||typeof geocodePlace!=="function")return null;
  const g=await geocodePlace(ort); if(!g||!g.lat)return null;
  try{
    const u=`https://routing.openstreetmap.de/routed-car/route/v1/driving/${ANFAHRT_START.lon},${ANFAHRT_START.lat};${g.lon},${g.lat}?overview=false`;
    const r=await fetch(u); if(!r.ok)return null;
    const rt=((await r.json())||{}).routes; if(!rt||!rt[0])return null;
    return {km:Math.round(rt[0].distance/100)/10, min:Math.max(1,Math.round(rt[0].duration/60))};
  }catch(e){return null;}
}
let _anfahrtLaeuft=false;
async function anfahrtNachziehen(liste){
  if(_anfahrtLaeuft)return; _anfahrtLaeuft=true;
  try{
    const offen=(liste||[]).filter(t=>t&&t.heim===false&&(t.typ==="spiel"||t.typ==="turnier")&&t.ort&&t.anfahrt_ort!==t.ort).slice(0,5);
    for(const t of offen){
      const a=await anfahrtBerechnen(t.ort);
      if(a){
        try{ const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${Number(t.id)}`,{method:"PATCH",headers:sbAuthHeaders(),
          body:JSON.stringify({anfahrt_km:a.km,anfahrt_min:a.min,anfahrt_ort:t.ort})});
          if(r.ok)Object.assign(t,{anfahrt_km:a.km,anfahrt_min:a.min,anfahrt_ort:t.ort}); }catch(e){}
      }
      await new Promise(x=>setTimeout(x,1100));
    }
  }finally{_anfahrtLaeuft=false;}
}
async function tmLoad(){
  const up=document.getElementById("tm-upcoming"),pa=document.getElementById("tm-past");
  if(!up||!pa)return;
  gegnerLoad(); // Gegner-Datenbank → Datalist für Auto-Fill
  up.innerHTML='<div style="font-size:var(--s-klein);color:var(--text3)">Lade...</div>';pa.innerHTML="";
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?select=*&order=datum.asc,uhrzeit.asc.nullslast`,{headers:sbAuthHeaders()});
    if(sbCheck401(r))return;
    if(!r.ok){up.innerHTML='<div style="font-size:var(--s-klein);color:var(--text3)">Keine Verbindung</div>';return;}
    const rows=await r.json();
    TM_TERMINE=rows;
    if(rows.some(x=>x.typ==="trainermeeting"))await tmMeetingStatusLaden();
    const heute=isoLokal();
    // Mit Endzeit wandert ein Termin noch am selben Tag ins Archiv (terminVorbei, core.js)
    const vorbei=(typeof terminVorbei==="function")?terminVorbei:(t=>t.datum<heute);
    const kommend=rows.filter(t=>!vorbei(t));
    const vergangen=rows.filter(t=>vorbei(t)).reverse();
    // Nur der NÄCHSTE Termin als volle Karte (Wetter/Büdchen inline); alle weiteren kompakt
    // hinter einem Button, damit die Liste bei einer ganzen Saison nicht endlos wird.
    /* v937 (Charles 21.11.): Die erste Karte trug eigene Knöpfe (Findet statt, Trainer, Plan, Rückmeldungen, Mehr) – eine
       dritte Bauart für dasselbe. Jetzt sind alle kommenden Termine schlanke Zeilen; ein Tipp öffnet „Termin verwalten“.
       Die ersten acht stehen offen da, der Rest hinter dem Knopf. */
    const OFFEN=8;
    const kFull=[], kZeilen=kommend.slice(0,OFFEN), kRest=kommend.slice(OFFEN);
    up.innerHTML=kommend.length
      ? kZeilen.map(tmRow).join("")+(kRest.length?`<button id="tm-more-btn" class="btn btn-sm" style="width:100%;margin:2px 0 8px" onclick="tmToggleMore()"><i class="ti ti-chevron-down"></i>Weitere ${kRest.length} Termine anzeigen</button><div id="tm-more" style="display:none">${kRest.map(tmRow).join("")}</div>`:"")
      : '<div style="font-size:var(--s-klein);color:var(--text3);padding:6px">Keine kommenden Termine.</div>';
    pa.innerHTML=vergangen.length?vergangen.slice(0,40).map(tmRow).join(""):'<div style="font-size:var(--s-klein);color:var(--text3);padding:6px">Noch keine vergangenen Termine.</div>';
    kFull.forEach(t=>wetterInto("wx-tm-"+t.id,t.datum,t.ort,t.uhrzeit)); // Wetter nur für die vollen Karten
    kFull.filter(t=>t.heim===true&&(t.typ==="spiel"||t.typ==="turnier")).forEach(buedchenTrainerFill); // Büdchen je Heimspiel
    if(typeof anfahrtNachziehen==="function")anfahrtNachziehen(kommend);   // v726: Strecke ab Dellbrück für Auswärtstermine
  }catch(e){up.innerHTML='<div style="font-size:var(--s-klein);color:var(--text3)">Offline</div>';}
}
// J6: Ansage zu einem Termin – öffnet das Ansage-Modal mit vorbefülltem Termin-Text.
function ansageVomTermin(id){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id));
  if(!t||typeof ansageTrainerOpen!=="function")return;
  const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ};
  const d=new Date(t.datum+"T00:00:00");
  const ds=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]+", "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
  const zeit=t.uhrzeit?String(t.uhrzeit).slice(0,5)+" Uhr":"";
  ansageTrainerOpen(`${m.icon} ${t.titel||m.label} am ${ds}${zeit?" um "+zeit:""}${t.ort?" · "+t.ort:""}\nTreffpunkt: `);
}
// Kompakte Termin-Zeile (für den langen Schwanz kommender Termine + das Archiv).
// Ein Tap öffnet das volle Detailfenster (tmDetailOpen) – so bleibt die Liste kurz.
function tmRow(t){
  const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ,col:"#1e3a8a"};
  const d=new Date(t.datum+"T00:00:00");
  const wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  const zeit=t.uhrzeit?String(t.uhrzeit).slice(0,5)+" Uhr":"";
  const hb=heimLabel(t);
  const faelltAus=typeof terminFaelltAus==="function"&&terminFaelltAus(t);
  return `<div role="button" tabindex="0" onclick="tmDetailOpen(${t.id},'orga')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}" class="tm-zeile" style="display:flex;align-items:center;gap:10px;min-height:56px;background:var(--surface);border:var(--border-s);border-left:3px solid ${faelltAus?"var(--text3)":m.col};border-radius:var(--rl);padding:9px 12px;margin-bottom:6px;cursor:pointer">
    <span style="font-size:var(--s-teil)">${m.icon}</span>
    <div style="flex:1;min-width:0">
      <div style="display:flex;align-items:center;gap:6px;min-width:0;font-size:var(--s-text);font-weight:700"><span style="min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${faelltAus?"var(--text2)":"inherit"}">${esc(t.titel||m.label)}</span></div>
      ${faelltAus?`<div class="tm-absage" style="margin:2px 0">${terminAbsageChip(t,true)}</div>`:""}${nomChip(t)}${belastungChips(t)}
      <div style="font-size:var(--s-klein);color:var(--text2)">${wtag} ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"})}${zeit?" · "+zeit:""}${tmMeetingOffenZeile(t)}${(()=>{const o=typeof terminOrtKurz==="function"?terminOrtKurz(t):"";return o?" · "+esc(o):(hb?` · <span style="color:${t.heim?"#15803d":"#b45309"};font-weight:700">${esc(hb)}</span>`:"");})()}</div>
    </div>
    <span style="font-size:var(--s-karte);color:var(--text3)">›</span>
  </div>`;
}
// „Weitere Termine" (kompakter Schwanz) ein-/ausklappen.
function tmToggleMore(){
  const box=document.getElementById("tm-more"), btn=document.getElementById("tm-more-btn");
  if(!box)return;
  const show=box.style.display==="none";
  box.style.display=show?"block":"none";
  if(btn)btn.innerHTML=`<i class="ti ti-chevron-${show?"up":"down"}"></i>Weitere Termine ${show?"ausblenden":"anzeigen"}`;
}
// Trainer-Termin-Detailfenster: zeigt die volle Terminkarte (mit allen Aktionen) als Overlay.
/* v524 - PO: „Wie bewerte ich denn das letzte Festival? Wenn ich die to do kachel anklicke
   komme ich nur auf die orga seite. Muss dann haendisch auf die vergangenen termine gehen
   und dort dann suchen."
   TM_TERMINE haelt auf der Startseite nur die KOMMENDEN Termine (datum>=heute, davon nur
   die noch nicht vorbei sind - views.js). Das To-Do „Ergebnis & Bericht nachtragen" zeigt
   aber immer auf ein VERGANGENES Spiel oder Festival. Der Termin stand also nie in der
   Liste, und das Fenster fiel auf go("termine") zurueck - genau die Orga-Seite, auf der
   die Suche von vorn beginnt. Seit v521 war der Knopf klickbar; sichtbar wurde dieser
   zweite Fehler erst dadurch.
   Das Fenster holt einen unbekannten Termin jetzt selbst nach. Der Rueckfall auf die
   Liste bleibt fuer den Fall, dass es ihn wirklich nicht mehr gibt. */
async function tmTerminNachladen(id){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?select=*&id=eq.${Number(id)}&limit=1`,{headers:sbAuthHeaders()});
    if(!r.ok)return null;
    const t=((await r.json())||[])[0]; if(!t)return null;
    /* In TM_TERMINE ablegen, sonst findet tmDetailNeu den Termin beim Neuzeichnen nicht
       und jedes Tippen im Fenster bliebe wirkungslos. */
    if(typeof TM_TERMINE!=="undefined"&&Array.isArray(TM_TERMINE)&&!TM_TERMINE.some(x=>Number(x.id)===Number(t.id)))TM_TERMINE.push(t);
    return t;
  }catch(e){return null;}
}
/* v937 (Charles 21.11.: „Wenn ich auf den Termin klicke, brauche ich nur Themen, die relevant sind fürs Training oder das
   Spiel. Orga-Themen nicht.“) Das Fenster hat zwei Ansichten: „sport“ (von der Startseite) und „orga“ (aus Orga und der
   Terminliste: „Termin verwalten“). Jede führt mit einem Link zur anderen. Termine ohne Sport (Feier, Meeting) kennen
   nur die Orga-Ansicht. */
let _tmdModus="sport";
function tmdModus(id,modus){ tmDetailOpen(id,modus); }
async function tmDetailOpen(id,modus){
  _tmdModus=modus==="orga"?"orga":"sport";
  let t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id));
  if(!t)t=await tmTerminNachladen(id);
  if(!t){ if(typeof go==="function")go("termine"); return; }
  document.getElementById("tmd-modal")?.remove();
  const modal=document.createElement("div");
  modal.id="tmd-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Termin-Details");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10040;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  modal.dataset.tid=String(t.id);   // damit tmDetailNeu weiss, welcher Termin offen ist
  const c=document.createElement("div");
  c.id="tmd-inhalt";
  c.style.cssText="max-width:460px;width:100%;margin:auto";
  c.innerHTML=_tmdInhalt(t);
  modal.appendChild(c);document.body.appendChild(modal);
  _tmdNachlader(t);
}
/* ═══ v491 – Das Termin-Fenster ist die Arbeitsansicht ══════════════════════
   PO: „Diese Kachel, wenn ich von der Startseite auf einen Termin klicke, ist total
   unübersichtlich und nicht gut strukturell aufgebaut. Hier wäre auch ein Absprung zur
   Festival-Planung oder ins Match sinnvoll. Optimiere diese Seite optisch, strukturell
   und inhaltlich."
   Die LISTE bleibt kompakt (tmCard) – dort wird gescannt. Das FENSTER bekommt eine eigene
   Ordnung, denn dort wird gearbeitet: Kopf → Wo → Was du hier tust → Wer dabei ist → Nach
   dem Spiel → Für die Eltern → Mehr. Die zwei Wege in die Arbeit (Planer und Match) stehen
   groß oben, alles Seltene klappt zu. Am Termintag führt der erste Knopf ins Match, davor
   in die Planung – die Reihenfolge folgt dem Kalender, nicht dem Zufall. */
function tmPlanerOpen(datum,titel,anlass){
  document.getElementById("tmd-modal")?.remove();
  if(typeof htOpen==="function")htOpen(datum,titel,anlass);
  else toast("Der Planer lädt noch – gleich nochmal","err");
}
function _tmdKarte(t){
  const m=TM_META[t.typ]||TM_META.training;
  const heute=isoLokal();
  const kommt=t.datum>=heute, istHeute=t.datum===heute, vorbei=t.datum<heute;
  const istSpiel=t.typ==="spiel"||t.typ==="turnier";
  const routeAddr=t.ort||(t.heim===true?VEREIN_ADRESSE:"");
  const d=new Date(t.datum+"T00:00:00");
  const wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  const datumStr=wtag+" "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
  const zeitStr=t.uhrzeit?String(t.uhrzeit).slice(0,5):((/Uhrzeit:\s*(\d{1,2}:\d{2})/.exec(t.notiz||"")||[])[1]||"");
  const notizClean=(t.notiz&&!/^Uhrzeit:/.test(t.notiz))?t.notiz:"";
  const badge=(txt,bg,col)=>`<span style="font-size:var(--s-klein);font-weight:800;padding:3px 8px;border-radius:10px;background:${bg};color:${col}">${txt}</span>`;
  const hb=heimLabel(t);
  const badges=[
    hb?badge(esc(hb),t.heim?"#dcfce7":"#fef3c7",t.heim?"#15803d":"#b45309"):"",
    (istSpiel&&t.spielform)?badge(esc(sfText(t.spielform)),m.col+"22",m.col):"",
    (typeof ferienBadge==="function")?ferienBadge(t.datum):""
  ].join("");
  const sec=x=>`<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:14px 0 6px">${x}</div>`;
  const zu=(sum,inner,offen)=>`<details${offen?" open":""} style="margin-top:10px;border:var(--border-s);border-radius:12px;background:var(--surface2)">
      <summary style="cursor:pointer;min-height:44px;display:flex;align-items:center;padding:0 12px;font-size:var(--s-text);font-weight:800;color:var(--text2)">${sum}</summary>
      <div style="padding:2px 12px 12px">${inner}</div></details>`;
  const klein=o=>o.href
    ? `<a class="btn btn-sm" href="${o.href}" target="_blank" rel="noopener noreferrer" style="min-height:44px;justify-content:flex-start;text-decoration:none"><i class="ti ${o.i}"></i>${o.l}</a>`
    : `<button class="btn btn-sm" onclick="${o.c}" style="min-height:44px;justify-content:flex-start"><i class="ti ${o.i}"></i>${o.l}</button>`;
  const raster=a=>`<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${a.filter(Boolean).map(klein).join("")}</div>`;

  /* 1 · Was du hier tust – höchstens zwei große Wege, nach dem Kalender sortiert. */
  /* v702: Ein Spieltag hat seine eigene Seite in vier Schritten – dieser Knopf führt hinein. */
  const teamsBtn={i:"ti-soccer-field",l:"Zum Spieltag",c:`document.getElementById('tmd-modal')?.remove();spieltagZuTermin('${t.datum}')`};
  const planerBtn=t.heim===true
    ? {i:"ti-layout-grid",l:t.typ==="spiel"?"Heimspiel planen":"Festival planen",c:`tmPlanerOpen('${t.datum}','${jsq(t.titel||"")}','${t.typ==="spiel"?"heimspiel":"festival"}')`}
    : null;   // v702 PO: „der Turniermodus kann bei Auswärtsspielen … weg“ – auswärts zählt der Spielplan des Gastgebers
  let gross=[];
  if(t.typ==="training")gross=[{...{i:"ti-clipboard-list",l:"Trainingsplan",c:`tmJump('planung','${t.datum}')`},p:true},
                               {...{i:"ti-checkbox",l:"Anwesenheit",c:`tmJump('anwesenheit','${t.datum}')`},p:false}];
  else if(istSpiel)gross=(istHeute||!planerBtn)
    ? [{...teamsBtn,p:true}, planerBtn?{...planerBtn,p:false}:null]
    : [{...planerBtn,p:true}, {...teamsBtn,p:false}];
  /* v527: Beim Trainermeeting ist die eine Aufgabe, die es hier gibt, die Vorbereitung:
     welchen Termin koennen alle, und was wollen wir besprechen. Beides haengt jetzt am
     Termin statt an einer eigenen Kachel. */
  else if(t.typ==="trainermeeting")gross=[{i:"ti-calendar-question",l:"Termin finden & Themen",c:`tmMeetingOeffnen(${Number(t.id)})`,p:true}];
  /* v825: Kinder-Eltern-Turnier – der Termin führt zur Liste der Erwachsenen und von dort ins Trainingsturnier. */
  else if(t.eltern_turnier)gross=[{i:"ti-users-group",l:"Kinder-Eltern-Turnier",c:`typeof elternTurnierOpen==='function'?elternTurnierOpen(${Number(t.id)},'${t.datum}'):toast('Lädt noch – gleich nochmal','err')`,p:true},
                                  t.mitbringen?{i:"ti-basket",l:"Mitbringliste",c:"mitbringTrainerOpen()",p:false}:null].filter(Boolean);
  /* v828: Weihnachtsfeier – der Termin führt zur Mitbringliste der Eltern (Trainer dürfen jeden Eintrag entfernen). */
  else if(typeof feierFuerTermin==="function"&&feierFuerTermin(t))gross=[{i:"ti-gift",l:"Mitbringliste",c:`feierTrainerOeffnen(${Number(t.id)})`,p:true},
                                  t.mitbringen?{i:"ti-basket",l:"Mitbringliste",c:"mitbringTrainerOpen()",p:false}:null].filter(Boolean);
  else gross=[{i:"ti-basket",l:"Mitbringliste",c:"mitbringTrainerOpen()",p:true}];
  const grossBtn=o=>`<button class="btn${o.p?" btn-p":""}" onclick="${o.c}" style="width:100%;min-height:52px;justify-content:center;font-size:var(--s-karte)"><i class="ti ${o.i}"></i>${o.l}</button>`;

  /* 2 · Für die Eltern und 3 · Mehr – getrennt, weil das eine der Verein braucht und das
     andere nur der Trainer. Beides zugeklappt; „Fällt aus" klappt von selbst auf. */
  const istMeeting=t.typ==="trainermeeting";
  const elternRest=[
    {i:"ti-users",l:"Eltern-Info",c:`mdOpen('${t.datum}','${t.typ}')`},
    ["training","spiel","turnier"].includes(t.typ)?{i:"ti-list-check",l:"Rückmeldungen im Detail",c:`rmdOpen(${Number(t.id)})`}:null,
    kommt?{i:"ti-speakerphone",l:"Ansage",c:`ansageVomTermin(${Number(t.id)})`}:null,
    t.typ==="event"?{i:"ti-movie",l:"Video zum Termin",c:`typeof tvTrainerOpen==='function'?tvTrainerOpen(${Number(t.id)}):toast('Lädt noch – gleich nochmal','err')`}:null,   // v1016
    kommt?(()=>{const deepLink=appRoot()+"?portal&rsvp="+t.id;
      const waText=`🦅 SV Adler U9 – bitte kurz rückmelden fürs nächste ${m.label}:\n${t.titel||m.label} am ${datumStr}${zeitStr?" um "+zeitStr+" Uhr":""}${t.ort?" ("+t.ort+")":""}\n👉 Zu-/absagen: ${deepLink}`;
      return {i:"ti-bell",l:"Erinnerung",href:`https://wa.me/?text=${encodeURIComponent(waText)}`};})():null
  ];
  const rest=[
    {i:"ti-edit",l:"Bearbeiten",c:`tmEdit(${Number(t.id)})`},
    /* v702: Spielplan des Gastgebers (Link oder PDF) – auf der Spieltag-Seite oben. */
    (istSpiel&&t.heim!==true)?{i:"ti-file-text",l:"Spielplan",c:`document.getElementById('tmd-modal')?.remove();window._spieltagPlanWunsch=true;spieltagZuTermin('${t.datum}','wer')`}:null,
    {i:"ti-calendar-plus",l:"Kalender",c:`tmIcsOne(${Number(t.id)})`},
    routeAddr?{i:"ti-navigation",l:"Route",href:mapsUrl(routeAddr)}:null,
    kommt?{i:"ti-user-share",l:"Vertretung",c:`handoverOpen(${Number(t.id)})`}:null,
    {i:"ti-photo",l:"Fotos",c:`galerieOpen(${Number(t.id)},'${(t.titel||m.label).replace(/'/g,"")}')`}
  ];
  const ampel=PLATZ_AMPEL[t.platz_status||""]||null;
  const abgesagt=t.platz_status==="abgesagt";

  const sportTyp=istSpiel||t.typ==="training";
  const orga=!sportTyp||_tmdModus==="orga";
  const info=(window._terminInfo||{})[t.id]||{};
  const ortKurz=typeof terminOrtKurz==="function"?terminOrtKurz(t):"";
  /* Eine Kachel-Bauart für beide Ansichten: Symbol, Name, eine Zeile dazu – immer zwei nebeneinander, gleich groß. */
  const kachel=o=>{ if(!o)return "";
    const innen=`<i class="ti ${o.i}" aria-hidden="true" style="font-size:var(--s-seite)"></i><span style="display:block;font-size:var(--s-karte);font-weight:800;line-height:1.2">${o.l}</span>${o.u?`<span style="display:block;font-size:var(--s-text);font-weight:500;line-height:1.3;white-space:normal">${o.u}</span>`:""}`;
    const stil=`display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:4px;min-height:96px;padding:12px;text-align:left;white-space:normal;${o.voll?"grid-column:1/-1;":""}`;
    return o.href?`<a class="btn tmd-kachel" href="${o.href}" target="_blank" rel="noopener noreferrer" style="${stil}text-decoration:none">${innen}</a>`
      :`<button type="button" class="btn tmd-kachel${o.p?" btn-p":""}" onclick="${o.c}" style="${stil}">${innen}</button>`; };
  const kacheln=a=>`<div class="tmd-kacheln" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${a.filter(Boolean).map(kachel).join("")}</div>`;
  const zu2=`document.getElementById('tmd-modal')?.remove();`;
  const wechsel=(modus,text)=>`<button type="button" class="btn" id="tmd-wechsel" onclick="tmdModus(${Number(t.id)},'${modus}')" style="width:100%;min-height:48px;justify-content:center;margin-top:14px">${text} ›</button>`;
  const kopf=`<div style="padding:4px">${terminKarteBand({typ:t.typ,datum:t.datum,zeit:zeitStr,wetterId:"",abgesagt:abgesagt,ring:(!abgesagt&&kommt&&info.ring)||null,
      titelHtml:`${m.icon} ${esc(t.titel||t.gegner||m.label)}${ortKurz?`<span style="display:block;font-weight:700;font-size:var(--s-text)">${esc(ortKurz)}</span>`:""}`})}
      ${badges?`<div style="display:flex;gap:5px;flex-wrap:wrap;margin:8px 8px 0">${badges}</div>`:""}</div>`;
  const trainerBlock=kommt?`${sec("Welche Trainer sind dabei?")}
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        ${trainerstabNamen(t.trainer_status).map(tn=>{const stt=(t.trainer_status||{})[tn];const fz=stt==="ja"?"green":stt==="unsicher"?"amber":stt==="nein"?"red":"";const bg=fz?`var(--${fz}-bg)`:"var(--surface2)";const col=fz?`var(--${fz})`:"var(--text2)";const mk=stt==="ja"?" ✓":stt==="unsicher"?" 🤔":stt==="nein"?" ✕":"";
          return `<button onclick="tmTrainerToggle(${Number(t.id)},'${tn.replace(/'/g,"")}')" title="Tippen wechselt: dabei → unsicher → nicht dabei → offen" style="min-height:48px;border:1px solid ${fz?col:"var(--rand-bedien)"};border-radius:12px;padding:0 14px;font-size:var(--s-text);font-weight:700;background:${bg};color:${col};cursor:pointer;font-family:inherit">${esc(tn)}${mk}</button>`;}).join("")}
      </div>`:"";
  const ampelBlock=(kommt&&!istMeeting)?`<div id="tm-stattfinden-${t.id}" style="margin-top:10px">${platzAmpelTrainer(t,true)}</div>`:"";
  const nachBlock=(vorbei||istHeute)&&sportTyp?`${sec("Nach dem Termin")}
        ${istSpiel?`<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <span style="font-size:var(--s-text);color:var(--text2)">Ergebnis</span>
          <input type="text" value="${esc(t.ergebnis||"")}" placeholder="z. B. 3:2" onchange="tmSetResult(${Number(t.id)},this.value)" style="width:100px;min-height:48px;padding:6px 10px;border:1px solid var(--rand-bedien);border-radius:var(--r);font-size:var(--s-text);font-family:inherit;background:var(--surface2);color:var(--text)">
        </div>
        ${kacheln([{i:"ti-bolt",l:typeof bewFreigegeben==="function"&&bewFreigegeben()?"Auswertung &amp; Blitz-Rating":"Auswertung",c:`tmJump('blitz','${t.datum}','${t.spielform||""}')`},
                   {i:"ti-clipboard-check",l:(t.typ==="turnier"?"Festival":"Spiel")+" nachbereiten",u:"Mannschaft",c:`if(typeof fazitOpen==='function')fazitOpen(${Number(t.id)});else toast('Lädt noch – gleich nochmal','err')`}])}`:""}
        <div id="puls-tm-${t.id}" style="font-size:var(--s-text);color:var(--text2);margin-top:6px"></div>`:"";

  let inhalt="";
  if(!orga){
    /* ── Ansicht „Training / Spiel“ ── */
    let arbeit=[];
    if(t.typ==="training")arbeit=[
      {i:"ti-clipboard-list",l:"Trainingsplan",u:info.plan===true?"steht – ansehen":info.plan===false?"fehlt noch – jetzt planen":"planen oder ansehen",c:`tmJump('planung','${t.datum}')`,p:info.plan!==true},
      /* v937: Vor dem Trainingstag gibt es noch keine Anwesenheit einzutragen – dann zeigt die Kachel, wer kommt
         (Absagen und offene Antworten). Ab dem Tag selbst führt sie in die Anwesenheit. */
      (kommt&&!istHeute)?{i:"ti-list-check",l:"Wer kommt?",u:info.ring?esc(info.ring.text):"Absagen und offene Antworten",c:`rsvpOverviewOpen(${Number(t.id)})`,p:false}
        :{i:"ti-checkbox",l:vorbei?"Anwesenheit":"Anwesenheit eintragen",u:"wer war da?",c:`tmJump('anwesenheit','${t.datum}')`,p:false}];
    else arbeit=(istHeute||!planerBtn)
      ? [{...teamsBtn,u:"Wer kommt, Teams, Spiel",p:true,voll:!planerBtn}, planerBtn?{...planerBtn,u:"Felder, Spielplan, Gäste",p:false}:null]
      : [{...planerBtn,u:"Felder, Spielplan, Gäste",p:true}, {...teamsBtn,u:"Wer kommt, Teams, Spiel",p:false}];
    const auswaerts=istSpiel&&t.heim===false;
    inhalt=`
      ${abgesagt?`${sec(t.typ==="training"?"Fürs Training":"Für den Spieltag")}<div style="font-size:var(--s-text);color:var(--text2);line-height:1.5">Für diesen Termin ist nichts mehr zu planen. Soll er doch stattfinden, unten wieder auf <b>🟢 Findet statt</b> stellen.</div>`
        :`${sec(t.typ==="training"?"Fürs Training":"Für den Spieltag")}${kacheln(arbeit)}`}
      ${auswaerts?`${sec("Auswärts")}
        ${t.ort?`<div style="font-size:var(--s-text);min-height:44px;display:flex;align-items:center;gap:8px"><i class="ti ti-map-pin" aria-hidden="true"></i>${mapsAnchor(t.ort,null,true)}</div>`:`<div style="font-size:var(--s-text);color:var(--text2);margin-bottom:6px">Noch keine Adresse am Termin hinterlegt.</div>`}
        ${kacheln([routeAddr?{i:"ti-navigation",l:"Route",u:"in Karten öffnen",href:mapsUrl(routeAddr)}:null,
                   {i:"ti-file-text",l:"Spielplan",u:"vom Gastgeber",c:`${zu2}window._spieltagPlanWunsch=true;spieltagZuTermin('${t.datum}','wer')`}])}
        <div id="gegner-contact-tm"></div>`:""}
      ${trainerBlock}
      ${sec("Am Platz")}
      ${tmKabineHtml(t)}
      <div id="wx-tm-${t.id}"></div>
      ${belastungChips(t)}
      ${notizClean?`<div class="tm-notiz" style="font-size:var(--s-text);color:var(--text2);margin-top:6px;white-space:pre-line;line-height:1.5">${esc(notizClean)}</div>`:""}
      ${ampelBlock}
      ${nachBlock}
      ${wechsel("orga","Termin verwalten (Orga)")}`;
  }else{
    /* ── Ansicht „Termin verwalten“ ── */
    const er=o=>o&&elternRest.find(x=>x&&x.l===o);
    const verwalten=[
      {i:"ti-edit",l:"Bearbeiten",u:"Zeit, Platz, Halle",c:`tmEdit(${Number(t.id)})`},
      istMeeting?null:{...er("Eltern-Info"),u:"was die Eltern sehen"},
      (kommt&&!istMeeting)?{i:"ti-list-check",l:"Rückmeldungen",u:"wer hat geantwortet, mit Verlauf",c:`rsvpOverviewOpen(${Number(t.id)})`}:null,
      (!istMeeting&&er("Ansage"))?{...er("Ansage"),u:"Nachricht an alle Eltern"}:null,
      (!istMeeting&&er("Erinnerung"))?{...er("Erinnerung"),u:"per WhatsApp teilen"}:null,
      kommt?{i:"ti-user-share",l:"Vertretung",u:"Termin übergeben",c:`handoverOpen(${Number(t.id)})`}:null,
      /* v1007: Turnier mit festgelegten Wechslern – Einteilung und „📣 Nominierung senden“ */
      (kommt&&t.typ==="turnier"&&t.wechsler!=null&&!teIstFestival(t))?{i:"ti-trophy",l:"Nominierung",u:t.nominierung_gesendet_at?"gesendet – ansehen":"einteilen und senden",c:`turnierEinteilungOpen(${Number(t.id)})`}:null,
      /* v1023: auch „Alle“ wird gesendet – erst dann erfahren die Familien es und der Turnier-Chat öffnet */
      (kommt&&t.typ==="turnier"&&t.wechsler==null&&!teIstFestival(t)&&!terminFaelltAus(t))?{i:"ti-trophy",l:"Nominierung",u:t.nominierung_gesendet_at?"gesendet":"alle Zugesagten – senden",c:`nomAlleSenden(${Number(t.id)})`}:null,
      {i:"ti-calendar-plus",l:"Kalender",u:"in meinen Kalender",c:`tmIcsOne(${Number(t.id)})`},
      {i:"ti-photo",l:"Fotos",u:"Galerie zum Termin",c:`galerieOpen(${Number(t.id)},'${(t.titel||m.label).replace(/'/g,"")}')`},
      /* v1019 (Charles 08.12., Bildschirmfoto): „Video zum Termin“ stand seit v1016 nur in elternRest – diese Ansicht
         zeigt aber nur die Kacheln hier, der Knopf war für Trainer nicht zu finden. */
      er("Video zum Termin")?{...er("Video zum Termin"),l:"Video",u:"für die Eltern hochladen"}:null,
      (routeAddr&&!sportTyp)?{i:"ti-navigation",l:"Route",u:"in Karten öffnen",href:mapsUrl(routeAddr)}:null
    ];
    inhalt=`
      ${!sportTyp?`${(t.ort||t.platz)?`<div style="font-size:var(--s-text);color:var(--text2);line-height:1.6">
          ${t.ort?`<div><i class="ti ti-map-pin"></i> ${mapsAnchor(t.ort,null,true)}</div>`:""}</div>`:""}
        <div id="wx-tm-${t.id}"></div>
        ${notizClean?`<div style="font-size:var(--s-text);color:var(--text2);margin-top:6px">${esc(notizClean)}</div>`:""}
        ${abgesagt?"":`${sec("Was du hier tust")}<div style="display:flex;flex-direction:column;gap:6px">${gross.filter(Boolean).map(grossBtn).join("")}</div>`}
        ${trainerBlock}`:""}
      ${ampelBlock}
      ${sportTyp?trainerBlock:""}${/* v993: Charles 28.11. – „Welche Trainer sind dabei?“ auch hier, nicht nur in „Fürs Training/Für den Spieltag“ (Bild freigegeben) */""}
      ${sec("Termin verwalten")}
      ${kacheln(verwalten)}
      ${tmKabineHtml(t)}
      ${(t.heim===true&&istSpiel&&kommt)?`<div id="bd-tm-${t.id}" style="font-size:var(--s-text);color:var(--text2);margin-top:10px">🔥 Grillhütte: lädt …</div>`:""}
      ${kommt?`<div id="helfer-tm-${t.id}" style="font-size:var(--s-text);color:var(--text2);margin-top:6px"></div>`:""}
      ${istMeeting?`<div id="meet-tm-${t.id}" style="font-size:var(--s-text);color:var(--text2);margin-top:8px;line-height:1.5"></div>
      <div style="font-size:var(--s-text);color:var(--text2);margin-top:6px;line-height:1.5">🔒 Diesen Termin sehen nur Trainer – Eltern und die öffentlichen Seiten bekommen ihn nicht zu Gesicht.</div>`:""}
      ${!sportTyp?nachBlock:""}
      <button class="btn btn-d" onclick="tmDelete(${Number(t.id)})" style="width:100%;min-height:48px;justify-content:center;margin-top:10px"><i class="ti ti-trash"></i>Termin löschen</button>
      ${sportTyp?wechsel("sport",t.typ==="training"?"Zum Training":"Zum Spieltag-Überblick"):""}`;
  }
  return `<div class="tmd-karte" data-modus="${orga?"orga":"sport"}" style="--s-klein:var(--s-text);background:var(--surface);color:var(--text);border-radius:var(--rl);overflow:hidden;box-shadow:0 8px 30px rgba(15,23,42,.18)">
    ${kopf}
    ${typeof terminAbsageBanner==="function"?terminAbsageBanner(t):""}
    <div style="padding:4px 14px 14px">${inhalt}
    </div>
  </div>`;
}
function _tmdInhalt(t){
  return `<div style="display:flex;justify-content:flex-end;margin-bottom:6px"><button class="btn" onclick="document.getElementById('tmd-modal').remove()" aria-label="Schließen" style="min-width:44px;font-size:var(--s-seite);line-height:1;justify-content:center">×</button></div>${_tmdKarte(t)}`;
}
// Nachlader wie in der Terminliste anstoßen (Wetter + Büdchen füllen ihre Slots per id).
function _tmdNachlader(t){
  try{ wetterInto("wx-tm-"+t.id,t.datum,t.ort,t.uhrzeit); }catch(e){}
  if(t.typ==="trainermeeting"){ try{ meetStatusFill(t); }catch(e){} }
  if(t.heim===true&&(t.typ==="spiel"||t.typ==="turnier")){ try{ buedchenTrainerFill(t); }catch(e){} }
  if(["training","spiel","turnier"].includes(t.typ)&&t.datum<isoLokal()){ try{ pulsTrainerFill(t); }catch(e){} } // F4
  if(t.datum>=isoLokal()){ try{ helferTrainerFill(t); }catch(e){} } // G4
  if(document.getElementById("gegner-contact-tm")&&typeof gegnerContactInto==="function"){ try{ gegnerContactInto("gegner-contact-tm",t.titel||t.gegner); }catch(e){} }   // v937: Gegner-Kontakt beim Auswärtstermin
}
/* Das Detailfenster zeichnet sich NICHT ueber tmLoad() mit: das steigt ohne die
   Terminliste im DOM sofort wieder aus (`if(!up||!pa)return`), und vom Startbildschirm
   aus ist die Liste nie da. Bis v466 tippte der Trainer dort auf „Trainer dabei?" oder
   „Faellt aus", der Server nahm es an – und im Fenster aenderte sich nichts.
   Scrollstand bleibt, sonst springt das Fenster bei jedem Tippen nach oben. */
function tmDetailNeu(id){
  const modal=document.getElementById("tmd-modal");
  if(!modal||Number(modal.dataset.tid)!==Number(id))return;
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(!t)return;
  const box=document.getElementById("tmd-inhalt"); if(!box)return;
  const oben=modal.scrollTop;
  box.innerHTML=_tmdInhalt(t);
  modal.scrollTop=oben;
  _tmdNachlader(t);
}
/* Laeuft die Abstimmung noch? Dann ist das Datum vorlaeufig, und das gehoert an den Termin
   und nicht nur in den Kopf dessen, der ihn angelegt hat. Vom Startbildschirm aus lief
   tmLoad nie – deshalb hier eine eigene, kleine Abfrage statt der geladenen Menge. */
async function meetStatusFill(t){
  const box=document.getElementById("meet-tm-"+t.id); if(!box)return;
  let offen=null;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainer_poll?termin_id=eq.${Number(t.id)}&select=status&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok){const p=((await r.json())||[])[0]; offen=p?p.status!=="entschieden":null;}
  }catch(e){}
  if(offen===true){
    box.innerHTML='🗓️ <b>Termin steht noch nicht</b> – die Abstimmung läuft. Sobald ihr euch einigt, verschiebt sich dieser Termin von selbst.';
    TM_MEET_OFFEN.add(Number(t.id));
  }else if(offen===false){
    box.innerHTML="";
    TM_MEET_OFFEN.delete(Number(t.id));
  }else box.innerHTML="";
}
// G4: Helferliste im Trainer-Termindetail (Lesesicht; Löschen dürfen Eltern selbst / Trainer per RLS).
async function helferTrainerFill(t){
  const box=document.getElementById("helfer-tm-"+t.id); if(!box)return;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/event_helfer?termin_id=eq.${t.id}&select=name,aufgabe&order=created_at.asc`,{headers:sbAuthHeaders()});if(r.ok)rows=await r.json();}catch(e){}
  /* v981: Tee-Kannen – bei wem sie gerade sind (Trainer sehen die Namen); Zurücksetzen in der Anwesenheit. */
  let tee="";
  if(typeof teeTermin==="function"&&teeTermin(t)&&typeof teeKannenStand==="function"){
    const st=await teeKannenStand();
    if(st&&st.length)tee=`<div class="tm-tee-kannen" style="margin-top:4px">🫖 <b>Tee-Staffel</b>: ${st.map(k=>`Kanne ${Number(k.nr)} ${k.frei?"am Platz":"bei "+esc(k.name||"einer Familie")+(Number(k.tee_termin_id)===Number(t.id)?" (kommt mit Tee)":"")}`).join(" · ")}</div>`;
  }
  if(!rows.length){box.innerHTML='🙌 Helfer: noch niemand eingetragen'+tee;return;}
  box.innerHTML='🙌 <b>Helfer</b>: '+rows.map(x=>`${esc(x.aufgabe)} (${esc(x.name)})`).join(" · ")+tee;
}
/* v981 · Tee-Kannen in der Anwesenheit: wo sind sie, seit wann, wer bringt sie mit Tee mit – und „ist zurück“, falls eine hängen
   bleibt (erster Tipp fragt, zweiter setzt zurück). Ohne Datenbank-Antwort bleibt der Bereich leer.
   v1028 · Tee-Staffel (Charles 11.12.: „Ich finde heraus, wo die beiden aktuell sind, damit wir das schon mal zuweisen können“):
   Eine Kanne am Platz lässt sich einer Familie zuweisen (tee_kanne_zuweisen). Darunter die Saison: wie oft jede Familie Tee
   mitgebracht hat (helfer_uebersicht, Spalte tee – alte Helfer-Einträge und jedes Mal Tee-Staffel). */
/* v1042 · Kannen-Bestätigung (Charles 18.12., Entwurf freigegeben): Mit dem Termin der Anwesenheit steht je Kanne, wie es heute
   aussieht – „kommt mit Tee ✓“, „heute nicht“, „noch keine Antwort“ oder „Kind kommt nicht“ (tee_kanne_heute), dazu die eigenen
   Kannen zusätzlich (tee_extra_stand). Ohne Termin bleibt die Übersicht wie bisher. */
let _teeAwTermin=null;
const TEE_AW_STATUS={kommt:["kommt mit Tee ✓","#15803d;color:#166534;background:#f0fdf4"],nicht:["heute nicht","#b91c1c;color:#991b1b;background:#fef2f2"],
  offen:["noch keine Antwort","#b45309;color:#92400e;background:#fff7ed"],fehlt:["Kind kommt nicht","#475569;color:#334155;background:#fff"]};
async function teeAnwesenheitRender(terminId){
  if(terminId!==undefined)_teeAwTermin=Number(terminId)||null;
  const box=document.getElementById("aw-tee"); if(!box)return;
  if(typeof teeKannenStand!=="function"){ box.innerHTML=""; return; }
  const st=await teeKannenStand(); if(!st||!st.length){ box.innerHTML=""; return; }
  let heute=null, extra=null;
  if(_teeAwTermin&&typeof _teeRpc==="function"){
    try{ const [h,e]=await Promise.all([_teeRpc("tee_kanne_heute",{p_termin_id:_teeAwTermin}),_teeRpc("tee_extra_stand",{p_termin_id:_teeAwTermin})]);
      if(h.ok&&Array.isArray(h.v)&&h.v.length)heute=h.v; if(e.ok&&e.v&&typeof e.v==="object"&&"anzahl" in e.v)extra=e.v; }catch(e){}
  }
  const chipAw=s=>{ const c=TEE_AW_STATUS[s]; return c?`<span class="tee-aw-status" data-status="${s}" style="flex:none;font-size:var(--s-klein);font-weight:700;border-radius:99px;padding:3px 10px;border:1.5px solid ${c[1]}">${c[0]}</span>`:""; };
  const tage=iso=>{ const d=Math.floor((Date.now()-new Date(iso).getTime())/86400000); return d>=1?d:0; };
  const fam=n=>esc(typeof familieVon==="function"?familieVon(n):n);
  const kinder=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k&&k.name&&k.aktiv!==false).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),"de"));
  const kid=k=>(typeof kaderId==="function")?kaderId(k):k.id;
  const zeile=k=>{
    if(k.frei){
      const opt=kinder.map(x=>`<option value="${esc(String(kid(x)))}">${fam(x.name)}</option>`).join("");
      return `<div class="tee-aw-zeile" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;min-height:52px;border-top:1px solid var(--rand,#e2e8f0);padding:4px 0"><span><b>Kanne ${Number(k.nr)} + Becher</b> · am Platz</span>
        ${opt?`<span style="display:flex;gap:6px;align-items:center"><select id="tee-zuweisen-${Number(k.nr)}" aria-label="Kanne ${Number(k.nr)} ist bei Familie" style="min-height:44px;max-width:190px;border:1.5px solid var(--rand-bedien);border-radius:10px;padding:6px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text)"><option value="">Ist bei Familie …</option>${opt}</select>
        <button type="button" class="btn btn-sm" style="min-height:44px" onclick="teeKanneZuweisen(${Number(k.nr)})">zuweisen</button></span>`:""}</div>`;
    }
    const seit=k.seit?new Date(k.seit).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}):"", n=k.seit?tage(k.seit):0;
    const hs=heute?((heute.find(x=>Number(x.nr)===Number(k.nr))||{}).status||""):"";
    const unter=hs?chipAw(hs):k.tee_termin_id?`<span style="font-size:var(--s-klein);color:var(--text2)">kommt mit Tee ✓</span>`
      :(n>=7?`<span style="font-size:var(--s-klein);color:#9a3412">seit ${n} Tagen – noch kein Tee-Termin</span>`:"");
    return `<div class="tee-aw-zeile" style="display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:52px;border-top:1px solid var(--rand,#e2e8f0)">
      <span><b>Kanne ${Number(k.nr)} + Becher</b> · ${esc(k.name||"eine Familie")}${seit?" · seit "+esc(seit):""}${unter?"<br>"+unter:""}</span>
      <button type="button" class="btn btn-sm" style="min-height:44px" data-nr="${Number(k.nr)}" onclick="teeKanneZurueck(${Number(k.nr)},this)">ist zurück</button></div>`;
  };
  let saison="";
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rpc/helfer_uebersicht`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});
    const d=r.ok?await r.json():null;
    const fs=((d&&d.familien)||[]).filter(f=>Number(f.tee)>0).sort((a,b)=>Number(b.tee)-Number(a.tee)||String(a.familie).localeCompare(String(b.familie),"de"));
    const ab=d&&d.saison_ab?new Date(String(d.saison_ab).slice(0,10)+"T00:00:00"):null;
    const titel=ab&&!isNaN(ab)?`Saison ${ab.getFullYear()}/${String(ab.getFullYear()+1).slice(2)}`:"diese Saison";
    if(d)saison=`<div id="tee-aw-saison" style="margin-top:10px"><div style="font-weight:700">🫖 Tee-Staffel – ${esc(titel)}</div>
      <div style="font-size:var(--s-klein);color:var(--text2)">Wie oft eine Familie Tee mitgebracht hat</div>
      ${fs.length?fs.map(f=>`<div class="tee-aw-fam" style="display:flex;justify-content:space-between;min-height:36px;align-items:center;border-top:1px solid var(--rand,#e2e8f0)"><span>${fam(f.familie)}</span><b class="zahl">${Number(f.tee)}×</b></div>`).join("")
        :`<div style="color:var(--text2);padding:4px 0">Noch kein Tee mitgebracht.</div>`}</div>`;
  }catch(e){}
  const zus=extra&&Number(extra.anzahl)>0?`<div class="tee-aw-extra" style="display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:44px;border-top:1px solid var(--rand,#e2e8f0)"><b>Zusätzlich</b>${`<span style="flex:none;font-size:var(--s-klein);font-weight:700;border-radius:99px;padding:3px 10px;border:1.5px solid #15803d;color:#166534;background:#f0fdf4">${Number(extra.anzahl)} eigene Kanne${Number(extra.anzahl)===1?"":"n"}</span>`}</div>`:"";
  box.innerHTML=`<section id="tee-aw" style="margin-top:14px"><div style="font-weight:700">🫖 Tee-Staffel · ${heute?"heute":"Kannen"}</div>${st.map(zeile).join("")}${zus}${saison}</section>`;
}
async function teeKanneZuweisen(nr){
  const sel=document.getElementById("tee-zuweisen-"+Number(nr)); const kind=sel&&sel.value;
  if(!kind){ toast("Erst die Familie wählen"); return; }
  try{ const r=await fetch(`${SB_URL}/rest/v1/rpc/tee_kanne_zuweisen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_nr:Number(nr),p_kind_id:Number(kind)})});
    if(!r.ok){ toast("Konnte nicht zuweisen","err"); return; } toast(`Kanne ${Number(nr)} zugewiesen`); }catch(e){ toast("Kein Netz","err"); return; }
  teeAnwesenheitRender();
}
async function teeKanneZurueck(nr,btn){
  if(!btn)return;
  if(btn.dataset.sicher!=="1"){ btn.dataset.sicher="1"; btn.textContent="nochmal tippen"; clearTimeout(btn._t); btn._t=setTimeout(()=>{ btn.dataset.sicher=""; btn.textContent="ist zurück"; },3500); return; }
  clearTimeout(btn._t); btn.disabled=true;
  try{ const r=await fetch(`${SB_URL}/rest/v1/rpc/tee_kanne_zurueck`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_nr:nr})}); if(!r.ok)toast("Konnte nicht zurücksetzen","err"); }catch(e){ toast("Kein Netz","err"); }
  teeAnwesenheitRender();
}
// F4: Eltern-Puls-Aggregat fürs Trainer-Detail (anonym via puls_aggregate).
async function pulsTrainerFill(t){
  const box=document.getElementById("puls-tm-"+t.id); if(!box)return;
  let a=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/puls_aggregate`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_termin:Number(t.id)})});if(r.ok)a=await r.json();}catch(e){}
  if(!a||!a.n){box.innerHTML='🌡️ Eltern-Puls: noch keine Rückmeldung';return;}
  const comments=(a.comments||[]);
  window._pulsCmt=window._pulsCmt||{}; window._pulsCmt[t.id]=comments;
  box.innerHTML=`🌡️ <b>Eltern-Puls</b> (${a.n}): 😀 ${a.up} · 😐 ${a.mid} · 😟 ${a.down} · Ø ${a.avg}`+
    (comments.length?` <button class="btn btn-link" onclick="pulsComments(${Number(t.id)})" style="font-size:var(--s-klein)">💬 ${comments.length}</button>`:"");
}
function pulsComments(id){
  const arr=(window._pulsCmt||{})[id]||[]; if(!arr.length)return;
  document.getElementById("puls-cmt-modal")?.remove();
  const modal=document.createElement("div"); modal.id="puls-cmt-modal";
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10060;display:flex;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const c=document.createElement("div");
  c.style.cssText="background:var(--surface);color:var(--text);max-width:460px;width:100%;margin:auto;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  c.innerHTML=`${mdlHead("puls-cmt-modal","💬","Eltern-Feedback","anonym gesammelt","#0ea5e9")}
    ${arr.map(x=>`<div style="padding:8px 10px;background:var(--surface2);border-radius:8px;margin-bottom:6px;font-size:var(--s-text)">${esc(x)}</div>`).join("")}
    <button class="btn btn-sm" style="margin-top:6px" onclick="document.getElementById('puls-cmt-modal').remove()">Schließen</button>`;
  modal.appendChild(c); document.body.appendChild(modal);
}
// Archiv (vergangene Termine) ein-/ausklappen – standardmäßig zu, damit nur Kommendes im Fokus ist.
function tmToggleArchiv(){
  const pa=document.getElementById("tm-past"), btn=document.getElementById("tm-archiv-btn");
  if(!pa)return;
  const show=pa.style.display==="none";
  pa.style.display=show?"block":"none";
  if(btn)btn.innerHTML=`<i class="ti ti-archive"></i>🗄️ Archiv: vergangene Termine ${show?"ausblenden":"anzeigen"}`;
}
// Einzel-Termin als .ics (Kalender-Datei) – nutzt die vorhandenen ics-Helfer.
function tmIcsOne(id){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(!t){toast("Termin nicht gefunden","err");return;}
  const m=TM_META[t.typ]||TM_META.training;
  const time=(t.uhrzeit?String(t.uhrzeit).slice(0,5):"")||"17:00";
  const dtStamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//SV Adler Dellbrück//U9//DE","CALSCALE:GREGORIAN","METHOD:PUBLISH",
    "BEGIN:VEVENT","UID:adler-"+t.id+"-"+t.datum+"@adler-u9","DTSTAMP:"+dtStamp,
    "DTSTART:"+icsLocalStart(t.datum,time),"DTEND:"+icsLocalPlus(t.datum,time,90),
    "SUMMARY:"+icsEscape((m.label||"Termin")+": "+(t.titel||m.label||""))];
  if(t.ort)lines.push("LOCATION:"+icsEscape(t.ort));
  lines.push("END:VEVENT","END:VCALENDAR");
  const blob=new Blob([lines.join("\r\n")],{type:"text/calendar"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="adler-termin.ics";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast("Kalenderdatei erstellt ✓");
}
// Offene RSVPs auf einen Blick + WhatsApp-Sammelerinnerung (nur die Nachricht wird vorbefüllt).
async function rsvpOverviewOpen(terminId){
  let t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(terminId));
  if(!t){ try{const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${terminId}&select=*&limit=1`,{headers:sbAuthHeaders()});if(r.ok)t=(await r.json())[0];}catch(e){} } // von der Startseite: Termin nachladen
  t=t||{};
  const m=TM_META[t.typ]||TM_META.training;
  let rm=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${terminId}&select=spieler_id,status`,{headers:sbAuthHeaders()});if(sbCheck401(r))return;if(r.ok)rm=await r.json();}catch(e){}
  const byId={}; rm.forEach(x=>byId[x.spieler_id]=x.status);
  const kids=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false);
  const groups={offen:[],zugesagt:[],abgesagt:[],krank:[]};
  kids.forEach(k=>{const s=byId[kaderId(k)]||"offen"; (groups[s]||groups.offen).push(k.name);});   // v625: KADER führt _id
  const d=new Date(t.datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  const datumStr=wtag+" "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
  const zeitStr=t.uhrzeit?String(t.uhrzeit).slice(0,5):"";
  const deepLink=appRoot()+"?portal&rsvp="+terminId;
  const waText=`🦅 SV Adler U9 – bitte kurz rückmelden fürs nächste ${m.label}:\n${t.titel||m.label} am ${datumStr}${zeitStr?" um "+zeitStr+" Uhr":""}\nNoch offen: ${groups.offen.length} Kind(er)\n👉 Zu-/absagen: ${deepLink}`;
  document.getElementById("rsvp-ov-modal")?.remove();
  const modal=document.createElement("div");
  modal.id="rsvp-ov-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Rückmeldungen");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10000;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.style.zIndex=zOben(10000);  // ueber einen evtl. schon offenen Dialog legen
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const sec=(title,arr,col,emo)=>arr.length?`<div style="margin-top:8px"><div style="font-size:var(--s-klein);font-weight:800;color:${col}">${emo} ${title} (${arr.length})</div><div style="font-size:var(--s-text);color:var(--text2);line-height:1.5">${arr.map(esc).join(", ")}</div></div>`:"";
  const card=document.createElement("div");
  card.style.cssText="background:var(--surface);color:var(--text);max-width:460px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  card.innerHTML=`${mdlHead("rsvp-ov-modal","📋","Rückmeldungen – Stand",`${m.icon} ${esc(t.titel||m.label)} · ${datumStr}${zeitStr?" · "+zeitStr:""}`,"#d97706")}
    <div style="font-size:var(--s-text);font-weight:800;color:${groups.offen.length?"#b45309":"#16a34a"}">${groups.offen.length?groups.offen.length+" noch offen":"Alle haben geantwortet 🎉"}</div>
    ${sec("Offen",groups.offen,"#b45309","❓")}
    ${sec("Zusagen",groups.zugesagt,"#059669","👍")}
    ${sec("Absagen",groups.abgesagt,"#dc2626","👎")}
    ${sec("Krank",groups.krank,"#d97706","🤒")}
    <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
      ${groups.offen.length?`<a class="btn btn-p btn-sm" href="https://wa.me/?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener"><i class="ti ti-brand-whatsapp"></i>WhatsApp</a>`:""}
      ${groups.offen.length?`<button class="btn btn-sm" onclick="rsvpOffeneErinnern(${terminId},this)"><i class="ti ti-bell"></i>Offene per Push erinnern</button>`:""}
      <button class="btn btn-sm" style="margin-left:auto" onclick="document.getElementById('rsvp-ov-modal').remove()">Schließen</button>
    </div>
    ${["training","spiel","turnier"].includes(t.typ)?`<button type="button" id="rsvp-ov-detail" class="btn btn-sm" onclick="rmdOpen(${Number(terminId)})" style="width:100%;min-height:44px;margin-top:10px;justify-content:center"><i class="ti ti-clock"></i>Wann wurde geantwortet? Mit Grund und Verlauf</button>`:""}`;
  modal.appendChild(card);document.body.appendChild(modal);
}
// v702: Push-Erinnerung NUR an Familien ohne Rückmeldung (core.js rsvpOffeneErinnern).
async function rsvpPushErinnern(terminId){ return rsvpOffeneErinnern(terminId); }
/* Platz-Ampel: drei Fat-Finger-Buttons je Termin. Setzt termine.platz_status live;
   die Eltern sehen den Status oben im Dashboard. Optionaler kurzer Zusatz (z. B.
   "Halle 2" beim Ausweichplatz oder der Grund bei Absage). */
const PLATZ_AMPEL={
  normal:  {emo:"🟢", lbl:"Findet statt", col:"#16a34a"},
  ausweich:{emo:"🟡", lbl:"Ausweichplatz", col:"#d97706", hidden:true}, // aktuell ausgeblendet (hidden:false = wieder da)
  abgesagt:{emo:"🔴", lbl:"Fällt aus",     col:"#dc2626"}
};
function platzAmpelTrainer(t,nackt){
  const cur=t.platz_status||null;
  const btns=Object.keys(PLATZ_AMPEL).filter(k=>!PLATZ_AMPEL[k].hidden).map(k=>{
    const a=PLATZ_AMPEL[k], on=cur===k;
    /* v878: gewählt = ✓ + aria-pressed + Zustandsfläche (Farbe trägt nicht allein; hell und dunkel ≥ 4,5:1) */
    const fz={normal:"green",ausweich:"amber",abgesagt:"red"}[k]||"blue";
    return `<button class="btn" onclick="platzAmpelSet(${Number(t.id)},'${k}')" aria-pressed="${on}" style="flex:1;min-width:96px;min-height:46px;justify-content:center;font-size:var(--s-text)${on?`;background:var(--${fz}-bg);border:2px solid var(--${fz});color:var(--${fz});font-weight:800`:""}">${on?"✓ ":""}${a.emo} ${a.lbl}</button>`;
  }).join("");
  const zusatz=cur?`<input id="pa-note-${t.id}" value="${esc(t.platz_status_note||"")}" placeholder="${cur==="ausweich"?"Wohin? z. B. Halle 2":cur==="abgesagt"?(terminKurzfristig(t)?"Grund (Pflicht, Termin unter 24 Std.)":"Grund (optional)"):"Hinweis (optional)"}" onchange="platzAmpelNote(${Number(t.id)},this.value)" style="width:100%;min-height:44px;margin-top:6px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text);box-sizing:border-box">`:"";
  /* v491: Im Termin-Fenster steht die Überschrift schon am Klappdeckel – dort nur die Knöpfe.
     v741: Das Termin-Fenster zeigt die Knöpfe oben, mit einer Zeile, was die Eltern sehen. */
  if(nackt)return `<div style="font-size:var(--s-klein);font-weight:700;color:var(--text2);margin-bottom:4px">Findet der Termin statt? Die Eltern sehen es sofort.</div><div style="display:flex;gap:6px;flex-wrap:wrap">${btns}</div>${zusatz}`;
  return `<div style="margin:8px 0;padding:8px;background:var(--surface2);border-radius:10px">
    <div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin-bottom:5px">📣 Platz-Status für die Eltern</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${btns}</div>${zusatz}
  </div>`;
}
/* v741 (PO 04.10.): „Anstehende Termine wie Trainings jetzt schon absagen wegen Ferien – mit kurzer Begründung,
   was die Eltern dann sehen.“ Kachel: „Ohne Mitteilung“. Ein Fenster für Ferien oder einen freien Zeitraum:
   die Trainings darin abhaken, Grund vorbelegt, ein Tipp sagt alle ab – oder nimmt Absagen zurück.
   Geschrieben wird wie bei der Platz-Ampel (platz_status, platz_status_note); keine Push-Nachricht. */
let _tmAb=null;
async function tmAbsagenOpen(){
  if(typeof ferienLoad==="function"){ try{ await ferienLoad(); }catch(e){} }
  const heute=isoLokal();
  const ferien=(window._ferien||[]).filter(f=>f.bis>=heute).slice(0,4);
  const f0=ferien[0]||null;
  _tmAb={von:f0?(f0.von<heute?heute:f0.von):heute,bis:f0?f0.bis:heute,grund:f0?f0.name:"",ferien:f0?f0.name:"",nurTraining:true,aus:new Set(),erst:true};
  document.getElementById("tm-absagen-modal")?.remove();
  const m=document.createElement("div"); m.id="tm-absagen-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Termine absagen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.style.zIndex=(typeof zOben==="function")?zOben(9999):9999;
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  const inp="min-height:48px;padding:8px 10px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text);box-sizing:border-box";
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:var(--rl);padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("tm-absagen-modal","🏖️","Termine absagen","Ferien oder ein freier Zeitraum · die Eltern sehen „Fällt aus“ mit Grund","#b91c1c")}
    ${ferien.length?`<div style="font-size:var(--s-klein);font-weight:700;color:var(--text2);margin:4px 0">Ferien</div>
      <div id="tm-ab-ferien" style="display:flex;gap:6px;flex-wrap:wrap">${ferien.map((f,i)=>`<button type="button" class="tm-ab-ferien btn btn-sm" data-i="${i}" aria-pressed="${i===0}" onclick="tmAbsagenFerien(${i})" style="min-height:44px">🏖️ ${esc(f.name)} <span style="font-weight:600;color:var(--text2)">${_tmAbKurz(f.von)}–${_tmAbKurz(f.bis)}</span></button>`).join("")}</div>`:""}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
      <label><span style="display:block;font-size:var(--s-klein);font-weight:700;color:var(--text2)">Von</span><input id="tm-ab-von" type="date" min="${heute}" value="${_tmAb.von}" onchange="tmAbsagenZeitraum()" style="width:100%;${inp}"></label>
      <label><span style="display:block;font-size:var(--s-klein);font-weight:700;color:var(--text2)">Bis</span><input id="tm-ab-bis" type="date" min="${heute}" value="${_tmAb.bis}" onchange="tmAbsagenZeitraum()" style="width:100%;${inp}"></label>
    </div>
    <label style="display:block;margin-top:8px"><span style="display:block;font-size:var(--s-klein);font-weight:700;color:var(--text2)">Grund für die Eltern (Pflicht, wenn ein Termin unter 24 Std. entfernt ist)</span>
      <input id="tm-ab-grund" maxlength="80" value="${esc(_tmAb.grund)}" placeholder="z. B. Herbstferien" oninput="_tmAb&&(_tmAb.grund=this.value)" style="width:100%;${inp}"></label>
    <label style="display:flex;align-items:center;gap:10px;min-height:44px;margin-top:6px;font-size:var(--s-text);cursor:pointer"><input id="tm-ab-nur" type="checkbox" checked onchange="_tmAb.nurTraining=this.checked;_tmAb.erst=true;tmAbsagenListe()" style="width:22px;height:22px">Nur Trainings</label>
    <div id="tm-ab-liste" style="margin-top:6px"></div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:8px">Die Eltern sehen „🔴 Fällt aus“ mit dem Grund in Terminliste, Terminkarte und bei „Alle Termine“ – eine Mitteilung aufs Handy geht nicht raus.</div>
    <button type="button" id="tm-ab-los" class="btn btn-p" onclick="tmAbsagenSpeichern(false)" style="width:100%;min-height:52px;justify-content:center;margin-top:10px">Termine absagen</button>
    <button type="button" id="tm-ab-zurueck" class="btn btn-sm" onclick="tmAbsagenSpeichern(true)" style="width:100%;min-height:44px;justify-content:center;margin-top:6px;display:none">Absage zurücknehmen</button>
  </div>`;
  document.body.appendChild(m);
  tmAbsagenListe();
}
function _tmAbKurz(iso){ const d=new Date(iso+"T00:00:00"); return d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}); }
function tmAbsagenFerien(i){
  const heute=isoLokal(), f=(window._ferien||[]).filter(x=>x.bis>=heute)[i]; if(!f||!_tmAb)return;
  const altGrund=_tmAb.grund===_tmAb.ferien;
  _tmAb.von=f.von<heute?heute:f.von; _tmAb.bis=f.bis; _tmAb.ferien=f.name; if(altGrund||!_tmAb.grund)_tmAb.grund=f.name; _tmAb.erst=true;
  const set=(id,v)=>{const el=document.getElementById(id); if(el)el.value=v;};
  set("tm-ab-von",_tmAb.von); set("tm-ab-bis",_tmAb.bis); set("tm-ab-grund",_tmAb.grund);
  document.querySelectorAll(".tm-ab-ferien").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.i)===i)));
  tmAbsagenListe();
}
function tmAbsagenZeitraum(){
  if(!_tmAb)return;
  _tmAb.von=document.getElementById("tm-ab-von")?.value||_tmAb.von; _tmAb.bis=document.getElementById("tm-ab-bis")?.value||_tmAb.bis;
  if(_tmAb.bis<_tmAb.von){ _tmAb.bis=_tmAb.von; const b=document.getElementById("tm-ab-bis"); if(b)b.value=_tmAb.bis; }
  document.querySelectorAll(".tm-ab-ferien").forEach(b=>b.setAttribute("aria-pressed","false"));
  _tmAb.erst=true; tmAbsagenListe();
}
function _tmAbTermine(){
  const heute=isoLokal();
  return (TM_TERMINE||[]).filter(t=>t.datum>=heute&&t.datum>=_tmAb.von&&t.datum<=_tmAb.bis&&t.typ!=="trainermeeting"&&(!_tmAb.nurTraining||t.typ==="training"))
    .sort((a,b)=>(a.datum+String(a.uhrzeit||"")).localeCompare(b.datum+String(b.uhrzeit||"")));
}
function tmAbsagenListe(){
  const box=document.getElementById("tm-ab-liste"); if(!box||!_tmAb)return;
  const liste=_tmAbTermine();
  // Beim ersten Zeichnen eines Zeitraums: alles abgehakt, was noch stattfindet
  if(_tmAb.erst){ _tmAb.aus=new Set(liste.filter(t=>t.platz_status!=="abgesagt").map(t=>Number(t.id))); _tmAb.erst=false; }
  const zeile=t=>{ const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ};
    const d=new Date(t.datum+"T00:00:00"), wt=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()], schon=t.platz_status==="abgesagt";
    return `<label class="tm-ab-zeile" style="display:flex;align-items:center;gap:10px;min-height:48px;padding:6px 8px;border-bottom:1px solid var(--surface2);cursor:pointer">
      <input type="checkbox" data-id="${Number(t.id)}" ${_tmAb.aus.has(Number(t.id))?"checked":""} onchange="tmAbsagenHaken(${Number(t.id)},this.checked)" style="width:22px;height:22px;flex:none">
      <span aria-hidden="true">${m.icon}</span>
      <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-text);font-weight:700">${esc(t.titel||m.label)}</span>
        <span style="display:block;font-size:var(--s-klein);color:var(--text2)">${wt} ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})}${t.uhrzeit?" · "+String(t.uhrzeit).slice(0,5)+" Uhr":""}</span></span>
      ${schon&&typeof terminAbsageChip==="function"?terminAbsageChip(t,true):""}</label>`; };
  box.innerHTML=liste.length?`<div style="font-size:var(--s-klein);font-weight:700;color:var(--text2);margin-bottom:2px">${liste.length} ${liste.length===1?"Termin":"Termine"} im Zeitraum</div>${liste.map(zeile).join("")}`
    :`<div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">In diesem Zeitraum liegt kein ${_tmAb.nurTraining?"Training":"Termin"}.</div>`;
  tmAbsagenKnoepfe();
}
function tmAbsagenHaken(id,an){ if(!_tmAb)return; if(an)_tmAb.aus.add(Number(id)); else _tmAb.aus.delete(Number(id)); tmAbsagenKnoepfe(); }
function tmAbsagenKnoepfe(){
  if(!_tmAb)return;
  const gewaehlt=_tmAbTermine().filter(t=>_tmAb.aus.has(Number(t.id)));
  const neu=gewaehlt.filter(t=>t.platz_status!=="abgesagt").length, zurueck=gewaehlt.filter(t=>t.platz_status==="abgesagt").length;
  const los=document.getElementById("tm-ab-los"), zb=document.getElementById("tm-ab-zurueck");
  if(los){ los.disabled=!neu; los.textContent=neu?`${neu} ${neu===1?"Termin":"Termine"} absagen`:"Termine absagen"; }
  if(zb){ zb.style.display=zurueck?"":"none"; zb.textContent=`Absage für ${zurueck} ${zurueck===1?"Termin":"Termine"} zurücknehmen`; }
}
async function tmAbsagenSpeichern(zuruecknehmen){
  if(!_tmAb)return;
  const ids=_tmAbTermine().filter(t=>_tmAb.aus.has(Number(t.id))&&((t.platz_status==="abgesagt")===!!zuruecknehmen)).map(t=>Number(t.id));
  if(!ids.length)return;
  const grund=(document.getElementById("tm-ab-grund")?.value||"").trim()||null;
  if(!zuruecknehmen&&!grund&&_tmAbTermine().some(t=>_tmAb.aus.has(Number(t.id))&&t.platz_status!=="abgesagt"&&terminKurzfristig(t))){
    toast("Ein Termin beginnt in weniger als 24 Stunden – bitte einen Grund eintragen","err");
    const f=document.getElementById("tm-ab-grund"); if(f)f.focus(); return;
  }
  const jetzt=new Date().toISOString();
  const daten=zuruecknehmen?{platz_status:null,platz_status_note:null,platz_status_at:jetzt}:{platz_status:"abgesagt",platz_status_note:grund,platz_status_at:jetzt};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=in.(${ids.join(",")})`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify(daten)});
    if(sbCheck401(r))return;
    if(!r.ok){ toast(sbDeniedMsg(r,"Nicht gespeichert"),"err"); return; }
  }catch(e){ toast("Keine Verbindung – nichts geändert","err"); return; }
  (TM_TERMINE||[]).forEach(t=>{ if(ids.includes(Number(t.id)))Object.assign(t,daten); });
  toast(zuruecknehmen?`${ids.length} ${ids.length===1?"Termin findet":"Termine finden"} wieder statt`:`${ids.length} ${ids.length===1?"Termin":"Termine"} abgesagt – die Eltern sehen „Fällt aus“${grund?" · "+grund:""}`);
  document.getElementById("tm-absagen-modal")?.remove(); _tmAb=null;
  tmLoad();
}
/* v774: Fällt ein Termin aus und beginnt er in weniger als 24 Stunden, ist der Grund Pflicht (Charles 02.11.). Er steht
   im Hinweisfeld und geht an die Eltern („Fällt aus · Grund“). Bei längerem Vorlauf bleibt er freiwillig. */
function terminKurzfristig(t){
  return !!t&&typeof absageKurzfristig==="function"&&absageKurzfristig(t.datum,t.uhrzeit);
}
const PLATZ_GRUND_CHIPS=["Platz gesperrt","Unwetter","Zu wenige Trainer","Zu wenige Kinder","Feiertag"];
async function platzAmpelSet(id,status){
  const tt=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id));
  let grund=null;
  if(status==="abgesagt"&&terminKurzfristig(tt)){
    const alt=String(tt.platz_status_note||"").trim();
    if(alt)grund=alt;
    else if(typeof rsvpGrundFragen==="function"){
      grund=await rsvpGrundFragen("abgesagt",true,{titel:"🔴 Termin fällt aus – Grund",chips:PLATZ_GRUND_CHIPS,knopf:"Termin absagen",
        hinweis:"Der Termin beginnt in weniger als 24 Stunden – bitte nenne den Grund. Die Eltern sehen ihn bei „Fällt aus“."});
      if(!grund)return;
    }
  }
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${id}`,{method:"PATCH",headers:sbAuthHeaders(),
      body:JSON.stringify(Object.assign({platz_status:status,platz_status_at:new Date().toISOString()},grund?{platz_status_note:grund}:{}))});
    if(sbCheck401(r))return;
    if(!r.ok){toast(sbDeniedMsg(r,"Konnte nicht setzen"),"err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(t){t.platz_status=status;t.platz_status_at=new Date().toISOString();if(grund)t.platz_status_note=grund;}
  try{navigator.vibrate&&navigator.vibrate(20);}catch(e){}
  toast(`Eltern sehen jetzt: ${PLATZ_AMPEL[status].emo} ${PLATZ_AMPEL[status].lbl}`);
  tmDetailNeu(id);   // offenes Detailfenster mitziehen
  tmLoad();  // Liste neu rendern → aktiver Button + Hinweisfeld
}
async function platzAmpelNote(id,val){
  const note=(val||"").trim()||null;
  const t0=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id));
  if(!note&&t0&&t0.platz_status==="abgesagt"&&terminKurzfristig(t0)){
    toast("Bei einem Termin in den nächsten 24 Stunden bleibt der Grund Pflicht","err");
    tmDetailNeu(id); tmLoad(); return;
  }
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({platz_status_note:note})});
    if(sbCheck401(r))return;
    if(!r.ok){toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(t)t.platz_status_note=note;
  toast("Hinweis gespeichert ✓");
}
/* v937: tmCard (volle Karte der Terminliste mit eigenen Knöpfen) und tmMehrToggle sind entfallen – die Liste besteht aus
   Zeilen (tmRow), alles Weitere steht im Fenster „Termin verwalten“ (tmDetailOpen(id,'orga')). */
async function tmSetResult(id,val){
  // Ergebnis fuettert das Saison-Cockpit – ein stiller Fehlschlag waere dort eine Luecke.
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({ergebnis:val})});
    if(!r.ok)toast("Ergebnis konnte nicht gespeichert werden","err");
  }catch(e){toast("Kein Netz – Ergebnis bitte gleich nochmal eintragen","err");}
}
/* ═══════════════════════════════════
   F6: VERTRETUNGS-/HANDOVER-PAKET – selbst-enthaltener Read-Only-Link.
   Alle Infos (Zusagen, Trainingsplan, Notiz) stecken im URL-Fragment (#h=…);
   nichts landet auf dem Server oder in Server-Logs. Snapshot, nicht live.
═══════════════════════════════════ */
function handoverEncode(pkt){ try{ return btoa(unescape(encodeURIComponent(JSON.stringify(pkt)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }catch(e){ return ""; } }
function handoverDecode(s){ try{ s=s.replace(/-/g,"+").replace(/_/g,"/"); return JSON.parse(decodeURIComponent(escape(atob(s)))); }catch(e){ return null; } }
async function handoverOpen(id){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(!t){toast("Termin nicht gefunden","err");return;}
  const m=TM_META[t.typ]||TM_META.training;
  let byId={};
  try{const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${t.id}&select=spieler_id,status`,{headers:sbAuthHeaders()});if(sbCheck401(r))return;if(r.ok)(await r.json()).forEach(x=>byId[x.spieler_id]=x.status);}catch(e){}
  const kids=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false);
  const grp={zugesagt:[],offen:[],abgesagt:[],krank:[]};
  kids.forEach(k=>{const s=byId[kaderId(k)]||"offen";(grp[s]||grp.offen).push(k.name);});   // v625: KADER führt _id
  let plan=[]; if(t.typ==="training"){ try{ plan=await tpPlanLoad(t.datum); }catch(e){} }
  window._handoverData={t,grp,plan};
  document.getElementById("handover-modal")?.remove();
  const modal=document.createElement("div"); modal.id="handover-modal";
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const c=document.createElement("div");
  c.style.cssText="background:var(--surface);color:var(--text);max-width:480px;width:100%;margin:auto;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  const d=new Date(t.datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  const datumStr=wtag+" "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"long"});
  c.innerHTML=`
    ${mdlHead("handover-modal","🧑‍🏫","Vertretungs-Paket",`${m.icon} ${esc(t.titel||m.label)} · ${datumStr}`,"#64748b")}
    <div style="font-size:var(--s-text);color:var(--text2);margin-bottom:8px">Erzeugt einen <b>Read-Only-Link</b> für eine Ersatz-Betreuung. Zusagen, ${t.typ==="training"?"Trainingsplan":"Spielinfos"} und deine Notiz stecken direkt im Link – kein Login, nichts wird gespeichert.</div>
    <label for="handover-notiz" style="font-size:var(--s-text);font-weight:700">Kurz-Notiz für die Vertretung</label>
    <textarea id="handover-notiz" rows="3" placeholder="z. B. Torwart heute Max · Ball-Beutel im Vereinsheim · Abschluss 4+1 …" style="width:100%;margin-top:4px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);resize:vertical;box-sizing:border-box"></textarea>
    <div style="font-size:var(--s-klein);color:var(--text3);margin:6px 0 12px">Zusagen: ${grp.zugesagt.length} · offen: ${grp.offen.length} · ab/krank: ${grp.abgesagt.length+grp.krank.length}${plan.length?` · Plan: ${plan.length} ${plan.length===1?"Übung":"Übungen"}`:""}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-p btn-sm" onclick="handoverGen('open')"><i class="ti ti-external-link"></i>Vorschau</button>
      <button class="btn btn-sm" onclick="handoverGen('copy')"><i class="ti ti-copy"></i>Link kopieren</button>
      <button class="btn btn-sm" onclick="handoverGen('wa')"><i class="ti ti-brand-whatsapp"></i>WhatsApp</button>
    </div>`;
  modal.appendChild(c); document.body.appendChild(modal);
}
function handoverGen(mode){
  const dd=window._handoverData; if(!dd)return;
  const t=dd.t, notiz=(document.getElementById("handover-notiz")?.value||"").slice(0,600);
  const pkt={v:1,typ:t.typ,datum:t.datum,zeit:t.uhrzeit?String(t.uhrzeit).slice(0,5):"",titel:t.titel||"",gegner:t.gegner||"",heim:t.heim,ort:t.ort||"",platz:t.platz||"",spielform:t.spielform||"",
    ja:dd.grp.zugesagt,offen:dd.grp.offen,ab:dd.grp.abgesagt,krank:dd.grp.krank,
    plan:(dd.plan||[]).map(p=>({s:p.slotLabel||"",f:p.formName||"",tr:p.trainer||""})),notiz};
  const link=appRoot()+"?handover#h="+handoverEncode(pkt);
  if(mode==="open"){ window.open(link,"_blank","noopener"); return; }
  if(mode==="wa"){
    const d=new Date(t.datum+"T00:00:00"), ds=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]+" "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
    const txt=`🦅 SV Adler U9 – Vertretung ${pkt.zeit?pkt.zeit+" Uhr ":""}am ${ds}\nAlle Infos (Zusagen, Plan, Notizen):\n${link}`;
    window.open("https://wa.me/?text="+encodeURIComponent(txt),"_blank","noopener"); return;
  }
  if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(link).then(()=>toast("Link kopiert ✓"),()=>toast("Kopieren nicht möglich – Vorschau nutzen","err")); }
  else toast("Kopieren nicht möglich – Vorschau nutzen","err");
}
// Öffentliche Read-Only-Ansicht (?handover, Daten im #-Fragment). Kein Login, kein Server.
function renderHandoverView(){
  const hash=location.hash||"", mm=hash.match(/h=(.+)$/);
  const pkt=mm?handoverDecode(mm[1]):null;
  const root=document.createElement("div");
  root.style.cssText="max-width:520px;margin:0 auto;padding:16px;font-family:inherit;min-height:100vh;background:#f1f5f9;color:#1a1a2e";
  document.body.appendChild(root);
  if(!pkt){ root.innerHTML='<div style="text-align:center;padding:48px;color:#5b6b81">Dieser Vertretungs-Link ist ungültig oder unvollständig.</div>'; return; }
  const META={training:{i:"🏃",l:"Training"},spiel:{i:"⚽",l:"Spiel"},turnier:{i:"🏆",l:"Turnier"},event:{i:"🎉",l:"Event"}};
  const m=META[pkt.typ]||META.training;
  const d=new Date(pkt.datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  const datumStr=wtag+", "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"long",year:"numeric"});
  const addr=pkt.ort||(pkt.heim===true?"Thurner Kamp 97, 51069 Köln":"");
  const e2=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const list=(title,arr,col)=>arr&&arr.length?`<div style="margin-top:6px;font-size:var(--s-karte)"><b style="color:${col}">${title} (${arr.length}):</b> ${arr.map(e2).join(", ")}</div>`:"";
  const planHtml=(pkt.plan&&pkt.plan.length)?`<div style="background:#fff;border-radius:14px;padding:14px;margin-top:12px">
      <div style="font-weight:800;margin-bottom:6px">📋 Trainingsplan</div>
      ${pkt.plan.map(p=>`<div style="padding:6px 0;border-top:1px solid #f1f5f9;font-size:var(--s-karte)">${p.s?`<span style="color:#64748b">${e2(p.s)}: </span>`:""}<b>${e2(p.f)}</b>${p.tr&&p.tr!=="Alle"?` <span style="font-size:var(--s-klein);color:#3730a3">(${e2(p.tr)})</span>`:""}</div>`).join("")}
    </div>`:"";
  root.innerHTML=`
    <div style="text-align:center;margin:8px 0 14px">
      <img src="logo.png" style="width:52px;height:52px" alt="">
      <div style="font-size:var(--s-teil);font-weight:800;color:#1e3a8a;margin-top:6px">🧑‍🏫 Vertretung – ${m.i} ${e2(pkt.titel||m.l)}${pkt.gegner?" · "+e2(pkt.gegner):""}</div>
      <div style="font-size:var(--s-text);color:#64748b">${datumStr}${pkt.zeit?" · "+e2(pkt.zeit)+" Uhr":""}</div>
    </div>
    <div style="background:#fff;border-radius:14px;padding:14px">
      <div style="font-weight:800;margin-bottom:4px">📍 Ort</div>
      <div style="font-size:var(--s-karte)">${addr?e2(addr):(pkt.heim===false?"Auswärts – bitte beim Verein erfragen":"—")}${pkt.platz?` · Platz: ${e2(pkt.platz)}`:""}${pkt.spielform?` · ${e2(sfText(pkt.spielform))}`:""}</div>
      ${addr?`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:8px;padding:8px 12px;background:#eef2ff;color:#1e3a8a;border-radius:8px;text-decoration:none;font-weight:700;font-size:var(--s-text)">🧭 Route</a>`:""}
    </div>
    <div style="background:#fff;border-radius:14px;padding:14px;margin-top:12px">
      <div style="font-weight:800;margin-bottom:2px">✅ Rückmeldungen</div>
      ${list("Dabei",pkt.ja,"#15803d")||'<div style="color:var(--text3);font-size:var(--s-text)">Noch keine Zusagen erfasst.</div>'}
      ${list("Offen",pkt.offen,"#b45309")}
      ${list("Abgesagt",pkt.ab,"#dc2626")}
      ${list("Krank",pkt.krank,"#d97706")}
    </div>
    ${planHtml}
    ${pkt.notiz?`<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:14px;padding:14px;margin-top:12px"><div style="font-weight:800;color:#854d0e;margin-bottom:4px">📝 Notiz vom Trainer</div><div style="font-size:var(--s-karte);white-space:pre-wrap;color:#713f12">${e2(pkt.notiz)}</div></div>`:""}
    <div style="text-align:center;font-size:var(--s-klein);color:var(--text3);margin-top:16px">Snapshot – Stand beim Erstellen des Links · SV Adler Dellbrück e.V.</div>`;
}
async function tmDelete(id){
  // HOTFIX 3: Löschen räumt via ON DELETE CASCADE automatisch Anwesenheit, Live-Aktionen,
  // Rückmeldungen und Event-Fotos dieses Termins mit weg (Server-seitig). XP-Ledger bleibt.
  if(!await frageJaNein({emoji:"🗑️",titel:"Termin löschen?",text:"Termin wirklich löschen?\n\nAlle zugehörigen Anwesenheiten, Live-Aktionen, Rückmeldungen und Event-Fotos werden mitgelöscht. (Gesammelte Adler-"+XP_LABEL+" bleiben erhalten.)",ja:"Löschen",ton:"rot"}))return;
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${id}`,{method:"DELETE",headers:sbAuthHeaders()});if(sbCheck401(r))return;terminIdCacheClear();tmLoad();}catch(e){toast("Netzwerkfehler","err");}
}
// Kommenden/vergangenen Termin bearbeiten (Datum, Uhrzeit, Gegner/Titel, Ort, Platz, Spielform).
function tmEdit(id){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(!t){toast("Termin nicht gefunden","err");return;}
  const isSpiel=(t.typ==="spiel"||t.typ==="turnier"), isTraining=t.typ==="training";
  document.getElementById("tm-edit-modal")?.remove();
  const modal=document.createElement("div");
  modal.id="tm-edit-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Termin bearbeiten");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10001;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.style.zIndex=zOben(10001);  // ueber einen evtl. schon offenen Dialog legen
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const fld="width:100%;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text);box-sizing:border-box";
  const PLATZ=isSpiel?PLATZ_SPIEL:PLATZ_TRAINING;
  const platzCur=t.platz||(isSpiel?tmPlatzDefault(t.typ):""); // Spiele ohne Eintrag: sinnvolle Vorbelegung
  const platzOpts=`<option value=""${!platzCur?" selected":""}>– kein Platz –</option>`+PLATZ.map(p=>`<option${p===platzCur?" selected":""}>${p}</option>`).join("");
  /* v708: Spielform als Knöpfe mit Mehrfachauswahl – auswärts bestimmt der Gastgeber, oft gibt
     es zwei Formen (z. B. FUNiño und 3+1). Gespeichert kommagetrennt in termine.spielform. */
  const sfAn=(sfListe(t.spielform).length?sfListe(t.spielform):["funino","3+1"]).map(x=>x.toLowerCase());   // v709: ohne Eintrag FUNiño + 3+1
  const sfKnoepfe=SF_FORMEN.map(f=>`<button type="button" class="seg-btn te-sf-k${sfAn.includes(f)?" active":""}" data-val="${f}" aria-pressed="${sfAn.includes(f)}" onclick="tmEditSf(this)">${f==="funino"?"FUNiño":f}</button>`).join("");
  const ausw=isSpiel&&t.heim===false;
  // Spieldauer war im Bearbeiten-Dialog gar nicht vorhanden: einmal angelegt, nie änderbar.
  const hz=Number(t.halbzeiten)||1, dauer=Number(t.spieldauer_min)||10;
  const hzOpts=[[1,"1 Spielzeit"],[2,"2 Halbzeiten"]].map(([v,l])=>`<option value="${v}"${v===hz?" selected":""}>${l}</option>`).join("");
  const dauerOpts=[8,10,12,15,20,25,30].map(v=>`<option value="${v}"${v===dauer?" selected":""}>${v} Min.</option>`).join("");
  const m=TM_META[t.typ]||{icon:"📅",label:t.typ};
  const c=document.createElement("div");
  c.style.cssText="background:var(--surface);color:var(--text);max-width:440px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  c.innerHTML=`${mdlHead("tm-edit-modal","✏️",`${m.icon} Termin bearbeiten`,"","#475569")}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <label style="font-size:var(--s-klein);color:var(--text2)">Datum<input type="date" id="te-datum" value="${t.datum}" style="${fld}" onchange="ferienDatumHint(this,'te-ferien-hint')"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Uhrzeit<input type="time" id="te-zeit" value="${t.uhrzeit?String(t.uhrzeit).slice(0,5):''}" style="${fld}"></label>
      ${!isTraining?`<label style="font-size:var(--s-klein);color:var(--text2)">Treffen<input type="time" id="te-treff" value="${t.treffzeit?String(t.treffzeit).slice(0,5):''}" style="${fld}"></label>`:''}
    </div>
    <label style="font-size:var(--s-klein);color:var(--text2);display:block;margin-top:8px">Ende${isSpiel?" (Pflicht – danach wandert der Termin ins Archiv)":" (optional)"}<input type="time" id="te-ende" value="${t.uhrzeit_ende?String(t.uhrzeit_ende).slice(0,5):''}" style="${fld}"></label>
    <div id="te-ferien-hint"></div>
    ${!isTraining?`<label style="font-size:var(--s-klein);color:var(--text2);display:block;margin-top:8px">Gegner / Titel<input id="te-titel" value="${esc(t.titel||'')}" style="${fld}"></label>`:''}
    ${isSpiel?`<div style="margin-top:8px"><div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:3px">Heim oder Auswärts?</div>
      <div class="seg-ctrl" id="te-heim-seg">
        <button type="button" class="seg-btn${ausw?"":" active"}" data-val="heim" aria-pressed="${!ausw}" onclick="tmEditHeim(true,${Number(t.id)})">🏠 Heimspiel</button>
        <button type="button" class="seg-btn${ausw?" active":""}" data-val="ausw" aria-pressed="${ausw}" onclick="tmEditHeim(false,${Number(t.id)})">✈️ Auswärts</button>
      </div></div>`:''}
    <label for="te-ort" style="font-size:var(--s-klein);color:var(--text2);display:block;margin-top:8px">Ort / Adresse</label>
    <div style="display:flex;gap:8px"><input id="te-ort" value="${esc(t.ort||'')}" style="${fld};flex:1;min-width:0">
      <button type="button" class="btn btn-sm" onclick="gegnerAddrSearch('te-ort','te-titel','te-addr-results')" aria-label="Adresse suchen (OpenStreetMap)"><i class="ti ti-map-search"></i>Finden</button></div>
    <div id="te-addr-results"></div>
    ${(isTraining||isSpiel)?`<label id="te-platz-row" style="font-size:var(--s-klein);color:var(--text2);display:${ausw?"none":"block"};margin-top:8px">${isSpiel?"Spielfeld-Aufteilung":"Platz"}<select id="te-platz" style="${fld}">${platzOpts}</select></label>`:''}
    ${isSpiel?`<label id="te-kabine-row" style="font-size:var(--s-klein);color:var(--text2);display:${ausw?"none":"block"};margin-top:8px">Kabine (nur für Trainer)<select id="te-kabine" style="${fld}"><option value="">noch offen</option>${Object.entries(TM_KABINEN).map(([k,l])=>`<option value="${k}"${t.kabine===k?" selected":""}>${l}</option>`).join("")}</select></label>`:''}
    ${isSpiel?`<div style="margin-top:8px"><div id="te-sf-lbl" style="font-size:var(--s-klein);color:var(--text2);margin-bottom:3px">${ausw?"Spielform – was der Gastgeber anbietet, mehrere möglich":"Spielform – mehrere möglich"}</div>
      <div class="seg-ctrl" id="te-sf" role="group" aria-labelledby="te-sf-lbl" style="flex-wrap:wrap">${sfKnoepfe}</div></div>`:''}
    ${isSpiel?`<div style="margin-top:8px"><div id="te-we-lbl" style="font-size:var(--s-klein);color:var(--text2);margin-bottom:3px">Wechsler – wie viele fahren zusätzlich mit?</div>
      <div class="seg-ctrl" id="te-wechsler" role="group" aria-labelledby="te-we-lbl" style="flex-wrap:wrap">${[2,3,4,5,null].map(w=>`<button type="button" class="seg-btn te-we-k${(t.wechsler==null?null:Number(t.wechsler))===w?" active":""}" data-val="${w==null?"":w}" aria-pressed="${(t.wechsler==null?null:Number(t.wechsler))===w}" onclick="tmEditWechsler(this)">${w==null?"Alle":w}</button>`).join("")}</div>
      <div id="te-kader-hinweis" style="font-size:var(--s-klein);color:var(--text2);margin-top:4px">${tmKaderHinweis(t.spielform,t.wechsler,t.teams)}</div></div>`:''}
    ${t.typ==="turnier"?tmEditTurnierFelder(t):''}
    ${["training","spiel","turnier","event"].includes(t.typ)?tmEditBelastungFelder(t):''}
    ${isSpiel&&t.platz_status==="abgesagt"?`<label style="font-size:var(--s-klein);color:var(--text2);display:block;margin-top:8px">Ersatztermin – Eltern sehen am abgesagten Termin den Weg zur Zusage<select id="te-ersatz" style="${fld}"><option value="">kein Ersatztermin</option>${t.ersatz_termin_id?`<option value="${Number(t.ersatz_termin_id)}" selected>Termin ${Number(t.ersatz_termin_id)}</option>`:""}</select></label>`:''}
    ${isSpiel?`<div style="margin-top:8px"><div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:3px">Spieldauer</div>
      <div style="display:flex;gap:6px">
        <select id="te-hz" style="${fld}">${hzOpts}</select>
        <select id="te-dauer" style="${fld}">${dauerOpts}</select>
      </div></div>`:''}
    ${/* v937 (Charles 21.11.): Beim Training braucht es selten Helfer – der Block ist dort zugeklappt, solange nichts
          angefragt ist. Die Felder bleiben im Formular (zugeklappt, nicht entfernt), das Speichern liest sie wie bisher. */""}
    ${isTraining?`<details id="te-helfer-klapp" class="kopf-klapp"${((Array.isArray(t.helfer_aufgaben)&&t.helfer_aufgaben.length)||t.helfer_hinweis)?" open":""} style="border-top:var(--border-s);margin-top:12px;padding-top:6px">
      <summary style="list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;min-height:48px;font-size:var(--s-text);font-weight:700;color:var(--text)"><span style="flex:1">🙌 Eltern-Helfer anfragen <span style="font-weight:500;color:var(--text2)">(Tore, Aufbau, Abbau)</span></span><span style="color:var(--blue-text)">${(Array.isArray(t.helfer_aufgaben)&&t.helfer_aufgaben.length)?t.helfer_aufgaben.length+" angefragt":"öffnen"}</span></summary>`:""}
    <div style="${isTraining?"":"border-top:var(--border-s);margin-top:12px;"}padding-top:${isTraining?4:10}px">
      <div id="te-helfer-titel" style="font-size:var(--s-klein);color:var(--text2);font-weight:700;margin-bottom:6px">${ausw?"Wer betreut die Kinder mit?":"Wer hilft"}</div>
      <div id="te-helfer-box">${tmHelferFreigabeHtml(t)}</div>
      ${isTraining?`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <label style="font-size:var(--s-klein);color:var(--text2)">Wie viele Funino-Tore aufbauen?<input type="number" id="te-funino" min="0" max="40" step="1" inputmode="numeric" placeholder="Anzahl" value="${t.helfer_funino==null?"":Number(t.helfer_funino)}" style="${fld}"></label>
        <label style="font-size:var(--s-klein);color:var(--text2)">Wie viele Jugendtore aufbauen?<input type="number" id="te-jugendtore" min="0" max="40" step="1" inputmode="numeric" placeholder="Anzahl" value="${t.helfer_jugendtore==null?"":Number(t.helfer_jugendtore)}" style="${fld}"></label>
      </div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-top:4px">Die Zahl der Tore steht im Text der Aufgabe, wenn du sie oben anhakst. Die Zahl rechts neben der Aufgabe ist die Zahl der Helfer.</div>`:''}
      <label style="font-size:var(--s-klein);color:var(--text2);display:block;margin-top:8px"><span id="te-hinweis-lbl">${ausw?"Hinweis für die Betreuung":"Hinweis für Helfer"}</span><input id="te-helfer-hinweis" maxlength="140" placeholder="z. B. was heute anders ist als sonst" value="${esc(t.helfer_hinweis||'')}" style="${fld}"></label>
      ${t.typ==="event"?`<label style="display:flex;align-items:center;gap:10px;min-height:44px;margin-top:8px;font-size:var(--s-text);cursor:pointer"><input type="checkbox" id="te-mitbringen" ${t.mitbringen?"checked":""} style="width:22px;height:22px;margin:0">Eltern sollen etwas mitbringen (Mitbringliste an)</label>`:''}
      ${(t.typ==="event"&&("eltern_turnier" in t))?`<label style="display:flex;align-items:center;gap:10px;min-height:44px;margin-top:4px;font-size:var(--s-text);cursor:pointer"><input type="checkbox" id="te-elternturnier" ${t.eltern_turnier?"checked":""} style="width:22px;height:22px;margin:0">Kinder-Eltern-Turnier (Eltern tragen ein, wer mitspielt)</label>`:''}<!-- v825: nur, wenn die Spalte da ist (nach der Migration) -->
    </div>
    ${isTraining?"</details>":""}
    <div id="ta-slot" style="margin-top:14px;padding-top:10px;border-top:1px solid var(--rand-bedien)"></div>
    <div style="display:flex;gap:8px;margin-top:14px">
      <button class="btn btn-p btn-sm" onclick="tmEditSave(${Number(t.id)})"><i class="ti ti-device-floppy"></i>Speichern</button>
      <button class="btn btn-sm" style="margin-left:auto" onclick="document.getElementById('tm-edit-modal').remove()">Abbrechen</button>
    </div>`;
  modal.appendChild(c);document.body.appendChild(modal);
  if(document.getElementById("te-ersatz"))tmErsatzOptionen(t);   // v1004
  if(typeof taTrainer==="function")taTrainer(t.id);   // v789: Anhänge am Termin
  // I-B: liegt der Termin schon jetzt in den Ferien? Hinweis direkt beim Öffnen zeigen
  if(typeof ferienDatumHint==="function")ferienDatumHint(document.getElementById("te-datum"),"te-ferien-hint");
}
/* v662 PO 28.09.: „hier sollte es nur eine Auswahl geben, wenn wir das in der Trainer-App
   freigeben bzw. die Hilfe brauchen. Kann Aufbau und Abbau betreffen. Ebenso bei Spieltagen und
   Festivals. Und auch andere Dinge könnten wir dort als Trainer eintragen.“
   Je Vorlage ein Haken plus „so viele brauchen wir“, dazu zwei freie Zeilen. Gespeichert wird
   termine.helfer_aufgaben = [{t, n, d?}]. Nichts angehakt = Eltern sehen keine Aufgabe. */
/* v580 lebt hier weiter: beim ausdrücklichen Auswärtsspiel wird der Aufbau gar nicht erst
   angeboten – aufgebaut wird beim Gastgeber. */
function _tmHelferVorlagen(typ,t){
  const alle=(typeof HELFER_AUFGABEN!=="undefined")?HELFER_AUFGABEN:[];
  return alle.filter(a=>!a.immer).filter(a=>a.typen.includes(typ||"training")).filter(a=>typeof a.wenn!=="function"||a.wenn(t));   // v809: Tee steht immer da
}
/* v708 PO 01.10.: „Ebenso ‚Wer hilft‘ kann weg. Das einzige, was wir an dieser Stelle als Trainer
   ankreuzen sollen, ist, wer die Kinder am Turnier mit betreuen kann.“ – auswärts nur Betreuung. */
const _tmNurBetreuung=t=>!!t&&(t.typ==="spiel"||t.typ==="turnier")&&t.heim===false;
function tmHelferFreigabeHtml(t){
  const frei=Array.isArray(t.helfer_aufgaben)?t.helfer_aufgaben:[];
  const nurBetr=_tmNurBetreuung(t);
  const hat=k=>frei.find(x=>x&&x.t===k);
  const zeile=(i,a)=>{const f=hat(a.t);
    return `<div style="display:flex;align-items:center;gap:8px;min-height:44px">
      <label style="flex:1;display:flex;align-items:center;gap:10px;font-size:var(--s-text);cursor:pointer"><input type="checkbox" class="te-hf-an" data-t="${esc(a.t)}" ${f?"checked":""} style="width:22px;height:22px;margin:0">${esc(a.t)}</label>
      <input type="number" class="te-hf-n" data-t="${esc(a.t)}" min="1" max="20" step="1" inputmode="numeric" value="${f?Number(f.n)||1:2}" aria-label="So viele Helfer für ${esc(a.t)}" style="width:64px;min-height:44px;padding:6px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)">
    </div>`;};
  const eigene=frei.filter(x=>x&&x.t&&!_tmHelferVorlagen(t.typ,t).some(a=>a.t===x.t)&&/^📌 /.test(x.t));
  const eigen=i=>{const f=eigene[i]||{};
    return `<div style="display:flex;align-items:center;gap:8px;margin-top:6px">
      <input class="te-hf-eigen" maxlength="40" placeholder="Eigene Aufgabe, z. B. Kuchen fürs Fest" value="${esc((f.t||"").replace(/^📌 /,""))}" aria-label="Eigene Aufgabe ${i+1}" style="flex:1;min-width:0;min-height:44px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)">
      <input type="number" class="te-hf-eigen-n" min="1" max="20" step="1" inputmode="numeric" value="${Number(f.n)||1}" aria-label="So viele Helfer für eigene Aufgabe ${i+1}" style="width:64px;min-height:44px;padding:6px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)">
    </div>`;};
  if(nurBetr){
    const b=_tmHelferVorlagen(t.typ,t).filter(a=>/Betreuung|Live-Ticker/.test(a.t));   // v728: Ticker-Helfer auch auswärts
    return `<div id="te-helfer-frei">
    <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:4px">Anhaken, wenn Eltern die Kinder am Turnier mit betreuen oder den Liveticker bedienen sollen. Zahl = so viele brauchst du – beim Live-Ticker eine/r je Team.</div>
    ${b.map((a,i)=>zeile(i,a)).join("")}
  </div>`;
  }
  return `<div id="te-helfer-frei">
    <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:4px">Eltern sehen nur, was du hier anhakst. Zahl = so viele Helfer brauchst du.</div>
    ${_tmHelferVorlagen(t.typ,t).map((a,i)=>zeile(i,a)).join("")}
    ${eigen(0)}${eigen(1)}
  </div>`;
}
function tmHelferFreigabeLesen(){
  const n=v=>Math.max(1,Math.min(20,parseInt(v,10)||1));
  const out=[];
  document.querySelectorAll("#te-helfer-frei .te-hf-an").forEach(c=>{
    if(!c.checked)return;
    const z=document.querySelector(`#te-helfer-frei .te-hf-n[data-t="${CSS.escape(c.dataset.t)}"]`);
    out.push({t:c.dataset.t,n:n(z&&z.value)});
  });
  const texte=[...document.querySelectorAll("#te-helfer-frei .te-hf-eigen")], zahlen=[...document.querySelectorAll("#te-helfer-frei .te-hf-eigen-n")];
  texte.forEach((e,i)=>{const v=(e.value||"").trim().slice(0,40); if(v)out.push({t:"📌 "+v,n:n(zahlen[i]&&zahlen[i].value)});});
  return out.length?out:null;
}
async function tmEditSave(id){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id))||{};
  const isSpiel=(t.typ==="spiel"||t.typ==="turnier");
  const g=i=>document.getElementById(i);
  const datum=g("te-datum")?.value;
  if(!datum){toast("Bitte Datum wählen","err");return;}
  if(isSpiel&&!(g("te-ende")?.value)){toast("Bitte eine Endzeit eintragen – danach wandert der Termin ins Archiv","err");return;}
  // treffzeit: beim Training gibt es das Feld nicht mehr, dann wird eine alte Treffzeit
  // bewusst geleert – sonst zeigen die Eltern-Karten weiter eine Zeit, die niemand pflegen kann.
  const body={datum, uhrzeit:(g("te-zeit")?.value||"")||null, uhrzeit_ende:(g("te-ende")?.value||"")||null, ort:(g("te-ort")?.value||"").trim()||null, treffzeit:(g("te-treff")?.value||"")||null};
  if(g("te-titel")){const tt=(g("te-titel").value||"").trim()||null; body.titel=tt; body.gegner=isSpiel?tt:null;}
  const teAusw=!!document.querySelector('#te-heim-seg .seg-btn[data-val="ausw"].active');
  if(document.getElementById("te-heim-seg"))body.heim=!teAusw;
  if(g("te-platz"))body.platz=teAusw?null:((g("te-platz").value||"").trim()||null);   // v708: auswärts kein Feld
  if(g("te-kabine"))body.kabine=teAusw?null:(TM_KABINEN[g("te-kabine").value]?g("te-kabine").value:null);   // v970
  if(g("te-sf"))body.spielform=[...document.querySelectorAll("#te-sf .te-sf-k.active")].map(b=>b.dataset.val).join(",")||null;
  if(g("te-wechsler")){ const w=document.querySelector("#te-wechsler .te-we-k.active"); body.wechsler=w&&w.dataset.val!==""?Number(w.dataset.val):null; }   // v1004: leer = „Alle“
  if(g("te-ersatz"))body.ersatz_termin_id=Number(g("te-ersatz").value)||null;   // v1004
  if(g("te-untergrund")){ const u=document.querySelector("#te-untergrund .te-ug-k.active"); body.untergrund=u?u.dataset.val:null; }   // v1022
  if(g("te-teams")){ const tz=document.querySelector("#te-teams .te-tz-k.active"); body.teams=tz?Number(tz.dataset.val):1; }   // v1022
  if(g("te-belastung")){ const b=document.querySelector("#te-belastung .te-bl-k.active"); body.belastung=b?b.dataset.val:null; }   // v1025
  if(g("te-twpar"))body.tw_parallel=g("te-twpar").classList.contains("active");   // v1025
  if(g("te-platzhalter"))body.platzhalter=g("te-platzhalter").classList.contains("active");   // v1025
  if(g("te-dauer"))body.spieldauer_min=parseInt(g("te-dauer").value)||10;
  if(g("te-hz"))body.halbzeiten=parseInt(g("te-hz").value)||2;
  /* Torzahlen: leer bleibt null (Aufgabe ohne Zahl), eine ausdrueckliche 0 bleibt 0
     (Aufgabe entfaellt). `parseInt(v)||null` haette die 0 zu null gemacht. */
  const teZahl=id=>{const v=(g(id)?.value||"").trim(); if(v==="")return null; const n=parseInt(v,10); return isNaN(n)?null:Math.max(0,Math.min(40,n));};
  if(g("te-funino"))body.helfer_funino=teZahl("te-funino");
  if(g("te-jugendtore"))body.helfer_jugendtore=teZahl("te-jugendtore");
  if(g("te-helfer-hinweis"))body.helfer_hinweis=(g("te-helfer-hinweis").value||"").trim()||null;
  if(document.getElementById("te-helfer-frei"))body.helfer_aufgaben=tmHelferFreigabeLesen();   // v662
  if(g("te-mitbringen"))body.mitbringen=!!g("te-mitbringen").checked; // v566: Mitbringliste nur auf Wunsch
  if(g("te-elternturnier"))body.eltern_turnier=!!g("te-elternturnier").checked; // v825
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify(body)});
    if(sbCheck401(r))return;
    if(r.ok){
      /* Der Termin ist die Quelle – die Eltern-Abschrift (matchday) sofort nachziehen,
         sonst zeigt der Eltern-Link nach einer Ortsänderung noch den alten Platz. */
      if(typeof tmMatchdaySync==="function")tmMatchdaySync(Object.assign({},t,body));
      { const n=Object.assign({},t,body); if(n.heim===true&&(n.typ==="spiel"||n.typ==="turnier")&&typeof ghAutoEinteilen==="function")setTimeout(()=>ghAutoEinteilen({still:true}),600); }   // v912: Grillhütte automatisch
      toast("Termin aktualisiert ✓");terminIdCacheClear();document.getElementById("tm-edit-modal")?.remove();tmLoad();}
    else if(r.status===409)toast(t.typ==="event"?"Dieses Event gibt es am selben Tag schon mit gleichem Titel und gleicher Uhrzeit – bitte eines von beiden ändern":"An diesem Tag gibt es schon einen Termin dieser Art – bitte ein anderes Datum wählen","err");   // v827
    else toast("Speichern fehlgeschlagen","err");
  }catch(e){toast("Netzwerkfehler","err");}
}
/* v708: Spielform-Knopf an/aus (mehrere möglich). */
function tmEditSf(btn){
  const an=!btn.classList.contains("active");
  btn.classList.toggle("active",an); btn.setAttribute("aria-pressed",String(an));
  tmKaderHinweisNeu();
}
/* v1022 · Charles 11.12.: Bei Turnieren „Halle oder Platz?“ und „Wie viele Teams melden wir?“. Halle steuert bei den
   Eltern den Schuh-Hinweis statt Wetter; die Teamzahl die Kadergröße (je Team gleich), den Torwart-Umlauf (einer je
   Team) und die Teamzahl im Spieltag. Ohne Eintrag: Halle, wenn der Titel „Halle“ enthält; ein Team. */
function tmEditTurnierFelder(t){
  const ug=t.untergrund||(/halle/i.test(String(t.titel||""))?"halle":null), tz=Math.max(1,Number(t.teams)||1);
  const k=(cls,grp,val,txt,an,fn)=>`<button type="button" class="seg-btn ${cls}${an?" active":""}" data-val="${val}" aria-pressed="${an}" onclick="tmEditSeg(this,'${grp}')">${txt}</button>`;
  return `<div style="margin-top:8px"><div id="te-ug-lbl" style="font-size:var(--s-klein);color:var(--text2);margin-bottom:3px">Wo wird gespielt?</div>
      <div class="seg-ctrl" id="te-untergrund" role="group" aria-labelledby="te-ug-lbl">${k("te-ug-k","te-untergrund","halle","🏟️ Halle",ug==="halle")}${k("te-ug-k","te-untergrund","kunstrasen_halle","🏟️ Halle mit Kunstrasen",ug==="kunstrasen_halle")}${k("te-ug-k","te-untergrund","platz","🌳 Platz",ug==="platz")}</div></div>
    <div style="margin-top:8px"><div id="te-tz-lbl" style="font-size:var(--s-klein);color:var(--text2);margin-bottom:3px">Wie viele Teams melden wir?</div>
      <div class="seg-ctrl" id="te-teams" role="group" aria-labelledby="te-tz-lbl">${[1,2,3].map(n=>k("te-tz-k","te-teams",n,n===1?"1 Team":n+" Teams",tz===n)).join("")}</div></div>`;
}
/* ═══ v1025 · Belastungsstufe (Charles 11.12.2026, C-Lizenz 6.0 Sommervorbereitung 2027) ═══
   „Die Belastungsstufe jeder Einheit soll in den Terminen sichtbar sein: RT (leicht, grün), TT (mittel, gelb), FF (hoch, rot),
   Spiel (rot), Zusatz „+TW“ = 30 Min. Torwart-Einheit parallel.“ Kacheln: eigenes Feld, nur für Trainer. Die Farbe steht nie
   allein – Kürzel und Wort stehen im Chip. Platzhalter (Gegner/Tag offen): keine Rückmelde-Erinnerung, keine Elterndienste. */
const BELASTUNG={RT:{t:"RT · leicht",f:"#15803d"},TT:{t:"TT · mittel",f:"#ca8a04"},FF:{t:"FF · hoch",f:"#b91c1c"},SPIEL:{t:"Spiel · hoch",f:"#b91c1c"}};
function belastungChips(t){
  if(!t)return "";
  const chip=(txt,farbe,cls,titel)=>`<span class="${cls}" title="${titel}" style="display:inline-flex;align-items:center;gap:4px;font-size:var(--s-klein);font-weight:700;color:var(--text);border:1.5px solid ${farbe};border-radius:20px;padding:1px 9px;margin:2px 4px 0 0"><span aria-hidden="true" style="width:8px;height:8px;border-radius:50%;background:${farbe}"></span>${txt}</span>`;
  const b=BELASTUNG[t.belastung], out=[];
  if(b)out.push(chip(b.t,b.f,"bl-chip bl-"+String(t.belastung).toLowerCase(),"Belastungsstufe"));
  if(t.tw_parallel)out.push(chip("+TW","#475569","bl-chip bl-tw","30 Min. Torwart-Einheit parallel"));
  if(t.platzhalter)out.push(chip("⏳ noch offen","#64748b","bl-chip bl-offen","Platzhalter – keine Erinnerung, keine Elterndienste"));
  return out.length?`<div class="bl-zeile" style="margin:2px 0">${out.join("")}</div>`:"";
}
function tmEditBelastungFelder(t){
  const k=(cls,grp,val,txt,an,id)=>`<button type="button"${id?` id="${id}"`:""} class="seg-btn ${cls}${an?" active":""}" data-val="${val}" aria-pressed="${an}" onclick="tmEditSeg(this,'${grp}')">${txt}</button>`;
  /* v1047 · Charles 20.12.: Belastung ist eine Trainingsgröße – bei Spiel, Turnier und Festival nicht wählbar. */
  return `${t.typ==="training"?`<div style="margin-top:8px"><div id="te-bl-lbl" style="font-size:var(--s-klein);color:var(--text2);margin-bottom:3px">Belastung (nur für Trainer sichtbar)</div>
      <div class="seg-ctrl" id="te-belastung" role="group" aria-labelledby="te-bl-lbl" style="flex-wrap:wrap">${["RT","TT","FF","SPIEL"].map(v=>k("te-bl-k","te-belastung",v,BELASTUNG[v].t,t.belastung===v)).join("")}</div></div>`:""}
    <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
      ${t.typ==="training"?`<div class="seg-ctrl" id="te-twpar-grp" role="group" aria-label="Torwart-Einheit parallel">${k("te-tw-k","te-twpar-grp","1","+TW · Torwart parallel",!!t.tw_parallel,"te-twpar")}</div>`:""}
      <div class="seg-ctrl" id="te-platzhalter-grp" role="group" aria-label="Platzhalter">${k("te-ph-k","te-platzhalter-grp","1","⏳ Platzhalter – noch offen",!!t.platzhalter,"te-platzhalter")}</div></div>`;
}
function tmEditSeg(btn,grp){
  const an=!btn.classList.contains("active")||grp==="te-teams";   // Teams: genau einer; Untergrund: abwählbar (offen)
  document.querySelectorAll("#"+grp+" .seg-btn").forEach(b=>{ const x=b===btn&&an; b.classList.toggle("active",x); b.setAttribute("aria-pressed",String(x)); });
  tmKaderHinweisNeu();
}
/* v1004 · Charles 06.12. (Bild freigegeben): Wechsler 2/3/4/5 oder „Alle“ (alle Zugesagten fahren mit, keine Einteilung). Genau einer
   ist gewählt; die Zeile darunter rechnet die Kadergröße aus der größten Spielform. */
function tmEditWechsler(btn){
  document.querySelectorAll("#te-wechsler .te-we-k").forEach(b=>{ const an=b===btn; b.classList.toggle("active",an); b.setAttribute("aria-pressed",String(an)); });
  tmKaderHinweisNeu();
}
/* v1004 · Charles 06.12. (hier statt in core.js: die schlanke Turnierseite lädt core.js und hat ein Größenbudget): Kadergröße eines Turniers = größte Spielform (Feldspieler + Torwart) + Wechsler. Ohne Wechsler-Zahl
   (leer = „Alle“) fahren alle Zugesagten mit – dann gibt es keine Kadergröße (null). FUNiño: drei Feldspieler, kein Torwart. */
const SF_KOEPFE={funino:3,"3+1":4,"4+1":5,"5+1":6};
/* v1022 (Charles 11.12.): je gemeldetem Team gleich – Kader = Teams × (größte Spielform + Wechsler). */
function kaderGroesse(spielform,wechsler,teams){
  if(wechsler==null||wechsler==="")return null;
  const max=sfListe(spielform).reduce((a,x)=>Math.max(a,SF_KOEPFE[String(x).toLowerCase()]||0),0);
  return max?(max+Number(wechsler))*Math.max(1,Number(teams)||1):null;
}
function tmKaderHinweis(spielform,wechsler,teams){
  if(wechsler==null||wechsler==="")return "Alle Zugesagten fahren mit – keine Einteilung, zählt nicht für die Verteilung.";
  const n=typeof kaderGroesse==="function"?kaderGroesse(spielform,wechsler,teams):null, tz=Math.max(1,Number(teams)||1);
  return n?(tz>1?`= ${n} Kinder (${tz} Teams × größte Spielform plus ${Number(wechsler)} Wechsler).`:`= ${n} Kinder (größte Spielform plus ${Number(wechsler)} Wechsler).`):"Bitte erst die Spielform wählen.";
}
function tmKaderHinweisNeu(){
  const z=document.getElementById("te-kader-hinweis"); if(!z)return;
  const sf=[...document.querySelectorAll("#te-sf .te-sf-k.active")].map(b=>b.dataset.val).join(",");
  const w=document.querySelector("#te-wechsler .te-we-k.active"), tz=document.querySelector("#te-teams .te-tz-k.active");
  z.textContent=tmKaderHinweis(sf,w?w.dataset.val:"",tz?tz.dataset.val:1);
}
/* v1004: Auswahl für den Ersatztermin – kommende Spiele und Turniere außer dem Termin selbst. */
async function tmErsatzOptionen(t){
  const sel=document.getElementById("te-ersatz"); if(!sel||!t)return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?select=id,datum,titel,gegner,typ&typ=in.(spiel,turnier)&datum=gte.${isoLokal()}&id=neq.${Number(t.id)}&order=datum.asc&limit=40`,{headers:sbAuthHeaders()});
    if(!r.ok)return;
    const rows=await r.json(), cur=Number(t.ersatz_termin_id)||0;
    sel.innerHTML=`<option value="">kein Ersatztermin</option>`+rows.map(x=>{ const d=new Date(x.datum+"T00:00:00");
      return `<option value="${Number(x.id)}"${Number(x.id)===cur?" selected":""}>${esc(d.toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}))} · ${esc(x.titel||x.gegner||"Termin")}</option>`; }).join("");
  }catch(e){}
}
/* v970 · Charles 26.11.: „Wir brauchen noch ein Infofeld für die Trainer, in welcher Kabine wir an Heimspielen sind. Heim 1,
   Heim 2, Gast 1, Gast 2.“ – termine.kabine (Schlüssel, Prüfregel in der Migration v970). Sichtbar nur im Trainerbereich
   (Beschluss: nur Trainer); auswärts gibt es das Feld nicht. */
const TM_KABINEN={heim1:"Heim 1",heim2:"Heim 2",gast1:"Gast 1",gast2:"Gast 2"};
function tmKabineText(t){ return (t&&t.heim===true&&(t.typ==="spiel"||t.typ==="turnier")&&TM_KABINEN[t.kabine])||""; }
function tmKabineHtml(t){ const k=tmKabineText(t); return k?`<div class="tm-kabine" style="font-size:var(--s-text);color:var(--text);margin-top:6px">🚪 <b>Kabine:</b> ${esc(k)}</div>`:""; }
/* v708: Heim/Auswärts im Bearbeiten-Fenster – auswärts verschwindet die Spielfeld-Aufteilung,
   und aus „Wer hilft“ wird „Wer betreut die Kinder mit?“. Schon angehakte Aufgaben bleiben
   erhalten, solange das Fenster offen ist (Betreuung wird übernommen). */
function tmEditHeim(heim,id){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id))||{};
  document.querySelectorAll("#te-heim-seg .seg-btn").forEach(b=>{const an=(b.dataset.val==="heim")===!!heim; b.classList.toggle("active",an); b.setAttribute("aria-pressed",String(an));});
  const frei=(typeof tmHelferFreigabeLesen==="function"&&document.getElementById("te-helfer-frei"))?tmHelferFreigabeLesen():t.helfer_aufgaben;
  const tt=Object.assign({},t,{heim:!!heim,helfer_aufgaben:frei});
  const row=document.getElementById("te-platz-row"); if(row)row.style.display=heim?"block":"none";
  const kr=document.getElementById("te-kabine-row"); if(kr)kr.style.display=heim?"block":"none";   // v970
  const box=document.getElementById("te-helfer-box"); if(box)box.innerHTML=tmHelferFreigabeHtml(tt);
  const ti=document.getElementById("te-helfer-titel"); if(ti)ti.textContent=heim?"Wer hilft":"Wer betreut die Kinder mit?";
  const hl=document.getElementById("te-hinweis-lbl"); if(hl)hl.textContent=heim?"Hinweis für Helfer":"Hinweis für die Betreuung";
  const sl=document.getElementById("te-sf-lbl"); if(sl)sl.textContent=heim?"Spielform – mehrere möglich":"Spielform – was der Gastgeber anbietet, mehrere möglich";
}
// Trainer-Verfügbarkeit am Termin togglen: neutral → dabei (ja) → nicht (nein) → neutral.
async function tmTrainerToggle(id,name){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(!t)return;
  const st=Object.assign({},t.trainer_status||{});
  // Zyklus: (offen) → ja → unsicher → nein → (offen)
  st[name]= st[name]==="ja"?"unsicher":st[name]==="unsicher"?"nein":st[name]==="nein"?undefined:"ja";
  if(st[name]===undefined)delete st[name];
  t.trainer_status=st;
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({trainer_status:st})});if(sbCheck401(r))return;}catch(e){}
  tmDetailNeu(id);   // offenes Detailfenster mitziehen – tmLoad() zeichnet nur die Liste
  tmLoad();
}
// Schnell-Sprung von einem Termin zum passenden Werkzeug, Datum vorbelegt.
// Spielform des Termins wird an Taktikboard + Rotation durchgereicht (Kopplung Schritt 5).
function tmJump(ziel,datum,spielform){
  document.getElementById("tmd-modal")?.remove();   // v486: das Terminfenster schliesst beim Sprung
  spielform=sfListe(spielform)[0]||"";   // v708: mehrere Formen – das Taktikbrett nimmt die erste
  if(spielform&&typeof FORMATIONS!=="undefined"&&FORMATIONS[spielform]){
    if(typeof taktikSetFormation==="function")taktikSetFormation(spielform);
    else tbFormation=spielform;
  }
  if(ziel==="planung"){
    switchTrainSub("planung");
    // tp-date ist ein Termin-Dropdown; das Ziel-Datum als Option sicherstellen (nach dem async Fill).
    /* v475: das Datum allein reichte nicht – Trainer-Chips, Quelle, Prognose und der
       gespeicherte Plan blieben vom vorherigen Tag. tpVorplanJump laedt den ganzen Tag. */
    const setD=()=>{ if(typeof tpVorplanJump==="function")tpVorplanJump(datum); else if(typeof terminSelectEnsure==="function")terminSelectEnsure("tp-date",datum); else {const d=document.getElementById("tp-date");if(d)d.value=datum;} };
    setTimeout(setD,120); setTimeout(()=>{setD();toast("Plan für "+new Date(datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}));},450);
  }else if(ziel==="anwesenheit"){
    /* v473: Die haeufigste Handlung des Trainingstags lag drei Ebenen tief (Home →
       Kachel → Menue → Seite) – der Plan hatte einen Sprungknopf, die Anwesenheit nicht. */
    switchTrainSub("anwesenheit");
    const setD=()=>{ if(typeof terminSelectEnsure==="function")terminSelectEnsure("aw-date",datum); else {const d=document.getElementById("aw-date");if(d)d.value=datum;} if(typeof awLoad==="function")awLoad(); };
    setTimeout(setD,120); setTimeout(setD,450);
  }else if(ziel==="aufstellung"){
    /* v858: die Aufstellung steht im Mini-Feld unter ② */
    switchTrainSub("spieltag");
    setTimeout(()=>{ if(typeof spieltagPhase==="function")spieltagPhase("vor"); },400);
  }else if(ziel==="spieltag"){
    /* v476: nur die Spieltag-Seite mit diesem Datum – ohne aufgeklapptes Blitz-Rating.
       Von der Anwesenheit eines Spiel- oder Turniertags aus. */
    switchTrainSub("spieltag");
    setTimeout(()=>{ spieltagTeam=1; spieltagDatesLoad(datum); toast("Spieltag "+datum); },120);
  }else if(ziel==="blitz"){
    switchTrainSub("spieltag");
    setTimeout(()=>{
      spieltagTeam=1; // Sprung vom Termin: Standard-Team; Multi-Team wird am Spieltag selbst gewählt
      // Das Blitz-Rating liegt IN der Team-Kachel – ohne offene Kachel bliebe es unsichtbar.
      if(typeof TEAM_KARTE_OFFEN!=="undefined")TEAM_KARTE_OFFEN=1;
      spieltagDatesLoad(datum);toast("Spieltag "+datum);
      const ph=document.getElementById("mt-phase-nach"); if(ph)ph.open=true; // Phase „Nach dem Spiel" aufklappen
      // v648: ohne Blitz-Rating (gesperrt bis Ende Hinrunde) zum Spielbericht
      const zielId=typeof bewFreigegeben==="function"&&bewFreigegeben()?"blitz-panel":"bericht-panel";
      setTimeout(()=>document.getElementById(zielId)?.scrollIntoView({behavior:"smooth",block:"start"}),200);
    },120);
  }
}

// Multi-Team-Funino: bei Festivals stellt Adler 2–3 Teams. Da die Spiele NICHT
// zeitgleich laufen, wählt der Trainer das gerade aktive Team. Der Team-Index wird in
// den Supabase-Schlüssel kodiert (Team 1 = reines Datum -> abwärtskompatibel,
// Team 2/3 = "DATE__t2"/"__t3"). So sind Nominierung, Spieluhr, Rotations-Timer,
// Action-Tracker und Liveticker sauber pro Team getrennt; der Delegate-Link ist über
// das team-eigene matchday-Token automatisch team-spezifisch.
let spieltagTeam=1;
function spieltagRawDate(){ return document.getElementById("spieltag-date")?.value||isoLokal(); }
function spieltagKey(){ const d=spieltagRawDate(); return spieltagTeam>1?`${d}__t${spieltagTeam}`:d; }
// HOTFIX 9: Team aus einem Ticker-/Match-Key ableiten (Datum__t2 -> " · Adler 2"); Team 1 = leer.
function teamLabelFromKey(key){ const m=/__t(\d+)$/.exec(String(key||"")); return m?` · Adler ${m[1]}`:""; }
function spieltagSetTeam(n,btn){
  const t=parseInt(n)||1;
  if(t===spieltagTeam)return;
  spieltagTeam=t;
  if(typeof teamFormAnwenden==="function")teamFormAnwenden(t);   // v479: Rotation, Uhr, Aufstellung lesen die Spielform DIESES Teams
  if(btn){btn.parentElement.querySelectorAll(".seg-btn").forEach(b=>b.classList.remove("active"));btn.classList.add("active");}
  // Laufende Uhren stoppen, damit der Team-Wechsel nicht die Uhr des anderen Teams weiterlaufen lässt.
  if(typeof rotStop==="function")rotStop();
  clearInterval(mcTickId);mcTickId=null;
  nomLoad(); // kaskadiert zu Nominierung + mcLoad + Rotation + Action-Tracker + Ticker mit dem neuen Key
}

// Turnier-Modus: mehrere Kurzspiele je Turniertag schnell erfassen (Ergebnis-Log + Bilanz).
// Einsatzzeiten laufen über den Rotations-Timer am selben Datum ohnehin kumulativ weiter.
async function turnierOpen(){
  if(!sbToken()){toast("Bitte als Trainer anmelden","err");return;}
  document.getElementById("turnier-modal")?.remove();
  const modal=document.createElement("div");modal.id="turnier-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Turnier-Modus");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10000;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const p=(spieltagRawDate()||"").split("-"); const ds=p.length===3?`${p[2]}.${p[1]}.${p[0]}`:spieltagRawDate();
  const card=document.createElement("div");
  card.style.cssText="background:var(--surface);color:var(--text);max-width:460px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  card.innerHTML=`${mdlHead("turnier-modal","🏆","Turnier-Modus",`${esc(ds)}${spieltagTeam>1?" · Adler "+spieltagTeam:""} · Kurzspiele erfassen`,"#d97706")}
    <div id="turnier-tally" style="margin-bottom:10px"></div>
    <div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:4px 0 6px">📅 Spielplan</div>
    <div id="turnier-plan" style="margin-bottom:14px"><div style="color:var(--text3);font-size:var(--s-text)">Lade…</div></div>
    <div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:4px 0 6px">⚽ Gespielte Spiele</div>
    <div id="turnier-list" style="margin-bottom:12px"><div style="color:var(--text3);font-size:var(--s-text)">Lade…</div></div>
    <div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:4px">Spontanes Spiel ohne Plan eintragen:</div>
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
      <input id="turnier-gegner" type="text" placeholder="Gegner" style="flex:1;min-width:110px;padding:9px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)">
      <input id="turnier-tore" type="number" min="0" value="0" title="eigene Tore" style="width:52px;padding:9px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-karte);background:var(--surface2);color:var(--text);text-align:center">
      <span style="font-weight:800">:</span>
      <input id="turnier-geg" type="number" min="0" value="0" title="Gegentore" style="width:52px;padding:9px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-karte);background:var(--surface2);color:var(--text);text-align:center">
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">
      <button class="btn btn-p" onclick="turnierAdd()"><i class="ti ti-plus"></i>Spiel eintragen</button>
      <button class="btn btn-sm" onclick="document.getElementById('turnier-modal').remove()">Schließen</button>
    </div>`;
  modal.appendChild(card);document.body.appendChild(modal);
  await Promise.all([turnierPlanLoad(),turnierTerminLoad()]);
  turnierRender();
}
async function turnierRender(){
  const list=document.getElementById("turnier-list"), tally=document.getElementById("turnier-tally");
  if(!list)return;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/turnier_spiele?datum=eq.${encodeURIComponent(spieltagKey())}&select=*&order=created_at.asc`,{headers:sbAuthHeaders()});if(sbCheck401(r))return;if(r.ok)rows=await r.json();}catch(e){}
  turnierPlanRender(rows);
  if(!rows.length){list.innerHTML='<div style="color:var(--text3);font-size:var(--s-text);padding:6px 0">Noch kein Spiel gespielt. 🏆</div>';if(tally)tally.innerHTML="";return;}
  let s=0,u=0,n=0,tf=0,ga=0;
  rows.forEach(x=>{tf+=x.tore;ga+=x.gegentore;if(x.tore>x.gegentore)s++;else if(x.tore===x.gegentore)u++;else n++;});
  if(tally)tally.innerHTML=`<div class="card" style="padding:10px 12px;display:flex;gap:8px;justify-content:space-around;text-align:center">
    <div><div style="font-size:var(--s-teil);font-weight:800;color:#15803d">${s}</div><div style="font-size:var(--s-klein);color:var(--text2)">Siege</div></div>
    <div><div style="font-size:var(--s-teil);font-weight:800;color:#a16207">${u}</div><div style="font-size:var(--s-klein);color:var(--text2)">Unent.</div></div>
    <div><div style="font-size:var(--s-teil);font-weight:800;color:#dc2626">${n}</div><div style="font-size:var(--s-klein);color:var(--text2)">Niederl.</div></div>
    <div><div style="font-size:var(--s-teil);font-weight:800;color:var(--text)">${tf}:${ga}</div><div style="font-size:var(--s-klein);color:var(--text2)">Tore</div></div>
  </div>`;
  list.innerHTML=rows.map((x,i)=>{const w=x.tore>x.gegentore?"#15803d":x.tore===x.gegentore?"#a16207":"#dc2626";
    return `<div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--surface2)">
      <span style="font-size:var(--s-klein);color:var(--text3);width:18px">${i+1}.</span>
      <span style="flex:1;font-size:var(--s-text)">${x.gegner?esc(x.gegner):"Gegner "+(i+1)}</span>
      <span style="font-weight:800;color:${w}">${x.tore}:${x.gegentore}</span>
      <button class="btn btn-sm btn-d" onclick="turnierDelete(${x.id})" title="löschen" style="font-size:var(--s-text);min-width:44px;justify-content:center"><i class="ti ti-trash"></i></button>
    </div>`;}).join("");
}


/* ═══ v769 · Rückmeldungen je Termin im Detail ═══════════════════════════════════════════
   PO 31.10.: „Ich möchte konkret an einem Termin sehen, wer wann abgesagt oder zugesagt hat.“
   RPC rueckmelde_termin (nur Trainer): je Kind Status, Zeitpunkt der letzten Antwort, Vorlauf bis Terminbeginn und der Verlauf aus
   dem Protokoll (seit 29.09.2026). Ohne Protokoll ist nur die erste Antwort bekannt – das steht mit „≈“ da. Keine Rangliste. */
function rmdDauer(std){
  const h=Number(std); if(std==null||!isFinite(h))return "";
  if(h<0)return "nach Beginn";
  return (h<1?"unter 1 Std.":h<24?`${Math.round(h)} Std.`:`${(h/24).toFixed(1).replace(".",",")} Tage`)+" vorher";
}
function rmdWann(iso){
  const d=new Date(iso); if(isNaN(d))return "";
  return d.toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"})+" "+d.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"});
}
/* ═══ v1007 · Turnier-Einteilung (Charles 06.12.2026, Entwurf freigegeben „Ja, so bauen“) ═══
   „Kader = Spielform (Feld + TW) + Wechsler. Gleichmäßig über die Turniere verteilen, Kinderfestivals zählen nicht.
   Eltern erfahren es erst, wenn wir die Nominierung aus dem Termin aktiv rausschicken.“
   - Spalten: kommende Turniere mit festgelegten Wechslern (2–5); „Alle“ (wechsler null) wird nicht eingeteilt, Festivals fehlen.
   - Zeilen: aktive Kinder. Wählbar ist nur, wer zugesagt hat.
   - Vorschlag: je Turnier (der Reihe nach) die Kinder mit den wenigsten Turnier-Einsätzen der Saison – bisherige plus die
     in diesem Vorschlag schon verplanten; je Turnier ein Torwart (tw), und zwar
     reihum: jeder Torhüter ist zuerst genau einmal dran (v1018), weitere Torhüter stehen hinter allen Feldspielern. Gleichstand sonst: feste
     Reihenfolge je Turnier, damit nicht immer dieselben vorne stehen.
   - Speichern schreibt die Nominierung „<datum>__nom“ (dabei/nicht für alle aktiven Kinder, alle in _ovr – der automatische Abgleich
     lässt das Turnier dann in Ruhe; eine spätere Zusage führt nicht von selbst in den Kader).
   - „📣 Senden“ setzt termine.nominierung_gesendet_at und schickt den Familien je Kind „dabei“ oder „diesmal Pause“
     (push-send, art „nominierung“). Erst danach zeigt kind_nominierungsstatus den Eltern das Ergebnis. */
function teIstFestival(t){ return /festival/i.test(String((t&&t.titel)||"")); }
function teKaderPlaetze(t){ return typeof kaderGroesse==="function"?kaderGroesse(t.spielform,t.wechsler,t.teams):null; }
/* Reiner Vorschlag – ohne DOM und Netz (Prüfung v1007): turniere chronologisch, kinder [{id,tw}], zusagen {tid:[ids]},
   einsaetze {id:Zahl} (Saison bis heute), fest {tid:{id:bool}} (gesendete Turniere bleiben, wie sie sind). */
function teVorschlag(turniere,kinder,zusagen,einsaetze,fest){
  const zaehler={}; (kinder||[]).forEach(k=>zaehler[k.id]=Number((einsaetze||{})[k.id]||0));
  const out={};
  /* v1018 (Charles 08.12.): Torhüter im Umlauf – jedes Turnier bekommt einen Torwart, und jeder Torwart ist zuerst
     genau einmal im Tor (drei Torhüter, drei Turniere: jeder eines); danach beginnt die nächste Runde. Ergänzt am selben
     Tag: „alle Kinder fair verteilen, damit alle gleich viele Einsätze haben“ – die übrigen Plätze gehen fair an alle
     Kinder, Torhüter fahren dabei auch als Feldspieler mit (drei Turniere: je 1× Tor, 1× Feld).
     Deshalb in zwei Schritten: erst die Torhüter aller Turniere planen und ihre Tor-Einsätze vorab zählen, dann die
     übrigen Plätze nach den wenigsten Einsätzen – so bekommt kein Torwart zusätzlich einen Feldplatz, wenn er später
     ohnehin noch im Tor steht (bei Gleichstand gehen Torhüter vor, sonst blieben sie wegen des Umlaufs zurück). */
  const istTwG=id=>!!((kinder||[]).find(k=>String(k.id)===String(id))||{}).tw;
  const reihe=(id,tid)=>((Number(id)*7919+Number(tid)*104729)%1000003);
  const twDran=new Set(), twPlan={};
  (turniere||[]).forEach(t=>{
    const tid=t.id;
    if(fest&&fest[tid]){ Object.keys(fest[tid]).forEach(id=>{ if(fest[tid][id]){ zaehler[id]=(zaehler[id]||0)+1; if(istTwG(id))twDran.add(String(id)); } }); return; }
    const twKand=(zusagen[tid]||[]).filter(id=>zaehler[id]!=null&&istTwG(id))
      .sort((a,b)=>zaehler[a]-zaehler[b]||reihe(a,tid)-reihe(b,tid));
    if(!twKand.length)return;
    /* v1022: ein Torwart je gemeldetem Team (termine.teams) – bei zwei Teams also zwei aus dem Umlauf */
    const n=Math.min(twKand.length,Math.max(1,Number(t.teams)||1)); twPlan[tid]=[];
    for(let i=0;i<n;i++){
      let frei=twKand.filter(id=>!twDran.has(String(id))&&!twPlan[tid].includes(id));
      if(!frei.length){ twKand.forEach(id=>{ if(!twPlan[tid].includes(id))twDran.delete(String(id)); }); frei=twKand.filter(id=>!twPlan[tid].includes(id)); }
      if(!frei.length)break;
      const tw=frei[0]; twDran.add(String(tw)); twPlan[tid].push(tw); zaehler[tw]=(zaehler[tw]||0)+1;   // Tor-Einsatz vorab gezählt
    }
  });
  (turniere||[]).forEach(t=>{
    const tid=t.id, kand=(zusagen[tid]||[]).filter(id=>zaehler[id]!=null);
    if(fest&&fest[tid]){ out[tid]={...fest[tid]}; return; }
    const plaetze=teKaderPlaetze(t), wahl={}, tws=twPlan[tid]||[], tw=tws[0];
    if(!plaetze||kand.length<=plaetze) kand.forEach(id=>wahl[id]=true);
    else{
      const istTw=istTwG, gewaehlt=tws.slice(0,plaetze);
      kand.filter(id=>!tws.includes(id)).sort((a,b)=>zaehler[a]-zaehler[b]||(istTw(b)?1:0)-(istTw(a)?1:0)||reihe(a,tid)-reihe(b,tid))
        .forEach(id=>{ if(gewaehlt.length<plaetze)gewaehlt.push(id); });
      kand.forEach(id=>wahl[id]=gewaehlt.includes(id));
    }
    kand.forEach(id=>{ if(wahl[id]&&!tws.includes(id))zaehler[id]=(zaehler[id]||0)+1; });
    if(tw!=null)Object.defineProperty(wahl,"_tw",{value:tw,enumerable:false,writable:true});   // wer im Tor steht (Anzeige 🧤)
    if(tws.length)Object.defineProperty(wahl,"_tws",{value:tws.slice(),enumerable:false,writable:true});   // v1022: je Team einer
    out[tid]=wahl;
  });
  return out;
}
let TE={};   // Zustand des Fensters: turniere, kinder, zusagen, einsaetze, wahl, gesendet, geaendert
async function turnierEinteilungOpen(fokusTid){
  if(typeof sbToken==="function"&&!sbToken()){ toast("Bitte als Trainer anmelden","err"); return; }
  document.getElementById("te-modal")?.remove();
  const m=document.createElement("div"); m.id="te-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Turnier-Einteilung");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10090;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m&&!TE.geaendert)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:760px;width:100%;margin:auto">
    ${typeof mdlHead==="function"?mdlHead("te-modal","🏆","Turnier-Einteilung","Gleich verteilt über die Saison · Festivals zählen nicht · nur für das Trainerteam","#b45309"):""}
    <div id="te-inhalt" style="font-size:var(--s-text);color:var(--text2)">Lädt …</div></div>`;
  document.body.appendChild(m);
  const hole=async p=>{ try{ const r=await fetch(`${SB_URL}/rest/v1/${p}`,{headers:sbAuthHeaders()}); return r.ok?await r.json():null; }catch(e){ return null; } };
  const heute=isoLokal(), d=new Date(), saisonAb=`${d.getMonth()>=6?d.getFullYear():d.getFullYear()-1}-07-01`;
  const alle=await hole(`termine?typ=eq.turnier&datum=gte.${saisonAb}&select=*&order=datum.asc,uhrzeit.asc.nullslast`);
  const box=document.getElementById("te-inhalt"); if(!box)return;
  if(!Array.isArray(alle)){ box.innerHTML="Die Turniere lassen sich gerade nicht laden."; return; }
  const echt=alle.filter(t=>!teIstFestival(t)&&!(typeof terminFaelltAus==="function"&&terminFaelltAus(t)));
  const kommend=echt.filter(t=>String(t.datum)>=heute&&t.wechsler!=null&&teKaderPlaetze(t));
  const vergangen=echt.filter(t=>String(t.datum)<heute);
  const kinder=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false).map(k=>({id:kaderId(k),name:k.name,tw:!!k.tw})).filter(k=>k.id!=null);
  const tage=[...new Set(echt.map(t=>String(t.datum)+"__nom"))];
  const noms=tage.length?(await hole(`nominierungen?select=datum,data&datum=in.(${tage.map(encodeURIComponent).join(",")})`))||[]:[];
  const rm=kommend.length?(await hole(`rueckmeldungen?select=termin_id,spieler_id,status,updated_at&termin_id=in.(${kommend.map(t=>t.id).join(",")})`))||[]:[];
  const nomVon=t=>{ const z=noms.find(n=>n.datum===String(t.datum)+"__nom"); return (z&&z.data&&typeof z.data==="object")?z.data:{}; };
  const status=(data,k)=>data[String(k.id)]||data[k.name]||null;
  const einsaetze={}; kinder.forEach(k=>einsaetze[k.id]=0);
  vergangen.forEach(t=>{ const dta=nomVon(t); kinder.forEach(k=>{ if(status(dta,k)==="dabei")einsaetze[k.id]++; }); });
  const zusagen={}; kommend.forEach(t=>zusagen[t.id]=rm.filter(x=>x.termin_id===t.id&&x.status==="zugesagt").map(x=>Number(x.spieler_id)).filter(id=>kinder.some(k=>k.id===id)));
  const zuZeit={}; rm.filter(x=>x.status==="zugesagt").forEach(x=>{ (zuZeit[x.termin_id]=zuZeit[x.termin_id]||{})[Number(x.spieler_id)]=x.updated_at||""; });   // v1038: wer zuerst zugesagt hat
  /* gespeicherte Einteilung: Kinder in _ovr gelten als entschieden; gesendete Turniere bleiben unverändert */
  const gespeichert={}, fest={};
  kommend.forEach(t=>{ const dta=nomVon(t), ovr=(Array.isArray(dta._ovr)?dta._ovr:[]).map(x=>/^\d+$/.test(String(x))?Number(x):kidId(x));
    const w={}; zusagen[t.id].forEach(id=>{ const k=kinder.find(x=>x.id===id); if(ovr.includes(id))w[id]=status(dta,k)==="dabei"; });
    if(Object.keys(w).length)gespeichert[t.id]=w;
    if(t.nominierung_gesendet_at)fest[t.id]=Object.assign({},...zusagen[t.id].map(id=>({[id]:status(dta,kinder.find(x=>x.id===id))==="dabei"})));
  });
  const vorschlag=teVorschlag(kommend,kinder,zusagen,einsaetze,fest);
  const wahl={}; kommend.forEach(t=>{ wahl[t.id]={...(vorschlag[t.id]||{}),...(gespeichert[t.id]||{})}; });
  TE={turniere:kommend,kinder,zusagen,zuZeit,einsaetze,wahl,fest,geaendert:false,fokus:Number(fokusTid)||null,ungespeichert:new Set(kommend.filter(t=>!gespeichert[t.id]&&zusagen[t.id].length).map(t=>t.id))};
  teZeichnen();
}
function teZeichnen(){
  const box=document.getElementById("te-inhalt"); if(!box)return;
  const {turniere,kinder,zusagen,einsaetze,wahl,fest}=TE;
  if(!turniere.length){ box.innerHTML=`<p style="margin:0 0 12px">Es steht kein Turnier mit festgelegten Wechslern an. Im Termin unter „Bearbeiten“ die Wechsler (2–5) setzen – bei „Alle“ fahren alle Zugesagten mit.</p>
    <button type="button" class="btn" onclick="document.getElementById('te-modal').remove()" style="width:100%;min-height:48px;justify-content:center">Schließen</button>`; return; }
  const geplant=id=>turniere.reduce((n,t)=>n+(wahl[t.id]&&wahl[t.id][id]?1:0),0);
  const tag=d=>{ const x=new Date(d+"T00:00:00"); return ["So","Mo","Di","Mi","Do","Fr","Sa"][x.getDay()]+" "+String(d).slice(8,10)+"."+String(d).slice(5,7)+"."; };
  const kopf=turniere.map(t=>{ const p=teKaderPlaetze(t), n=Object.values(wahl[t.id]||{}).filter(Boolean).length, gesendet=!!fest[t.id];
    return `<th scope="col" class="te-kopf" data-tid="${t.id}" style="padding:6px 4px;min-width:96px;vertical-align:bottom;text-align:center;font-size:var(--s-klein);${TE.fokus===t.id?"background:#fef3c7;":""}">
      <div style="font-weight:800;color:var(--text)">${tag(t.datum)}</div>
      <div style="color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px;margin:0 auto">${esc(t.titel||"Turnier")}</div>
      <div class="te-zahl" style="font-weight:800;color:${n>p?"#b91c1c":"#334155"}">${n} von ${p}</div>
      ${gesendet?`<div class="te-gesendet" style="color:#047857;font-weight:800">📣 gesendet</div>${(()=>{ const nr=teFrei(t,TE.zusagen,fest[t.id])?teNachruecker(t.id,TE.zusagen,fest[t.id],TE.zuZeit):[], k=nr.length?kinder.find(x=>x.id===nr[0]):null;
          return k?`<button type="button" class="btn btn-p btn-sm te-nachruecken" onclick="teNachruecken(${t.id},${k.id})" style="min-height:44px;width:100%;justify-content:center;margin-top:4px;white-space:normal">➕ Nachrücken: ${esc(k.name)}</button>`:""; })()}`
        :`<button type="button" class="btn btn-sm te-senden" onclick="teSenden(${t.id})" style="min-height:44px;width:100%;justify-content:center;margin-top:4px">📣 Senden</button>`}</th>`; }).join("");
  const zeilen=kinder.map(k=>{ const zellen=turniere.map(t=>{
      const zu=(zusagen[t.id]||[]).includes(k.id), an=!!(wahl[t.id]&&wahl[t.id][k.id]), nachW=!!fest[t.id]&&!an&&teFrei(t,zusagen,fest[t.id])>0, zu_fest=!!fest[t.id]&&!nachW, imTor=an&&wahl[t.id]&&(wahl[t.id]._tws||[wahl[t.id]._tw]).includes(k.id);   // v1018
      if(!zu)return `<td style="text-align:center;color:var(--text3)" title="keine Zusage">–</td>`;
      return `<td style="text-align:center;padding:2px"><button type="button" class="te-zelle" data-tid="${t.id}" data-kid="${k.id}" aria-pressed="${an}" ${zu_fest?"disabled":""}
        aria-label="${esc(k.name)}, ${esc(t.titel||"Turnier")} ${tag(t.datum)}: ${an?(imTor?"dabei im Tor":"dabei"):"diesmal Pause"}" onclick="teUmschalten(${t.id},${k.id})"
        style="width:44px;height:44px;border-radius:10px;font-weight:900;font-size:var(--s-text);cursor:${zu_fest?"default":"pointer"};border:1.5px solid ${an?"#047857":"#d97706"};background:${an?"#ecfdf5":"#fffbeb"};color:${an?"#047857":"#92400e"}">${an?(imTor?"🧤":"✓"):"–"}</button></td>`; }).join("");
    return `<tr><th scope="row" style="text-align:left;padding:4px 8px 4px 0;font-weight:700;color:var(--text);white-space:nowrap;position:sticky;left:0;background:var(--surface)">${esc(k.name)}${k.tw?" 🧤":""}</th>${zellen}
      <td class="te-summe" style="text-align:center;font-weight:800;color:var(--text2)" title="Turniere der Saison: bisher ${einsaetze[k.id]||0}, geplant ${geplant(k.id)}">${(einsaetze[k.id]||0)+geplant(k.id)}</td></tr>`; }).join("");
  box.innerHTML=`<p style="margin:0 0 10px;line-height:1.5">✓ dabei · 🧤 im Tor · – diesmal Pause · grau = keine Zusage. Tippen schaltet um. Rechts: Turniere der Saison je Kind (bisher und geplant).</p>
    <div style="overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--rand,#e2e8f0);border-radius:12px;padding:4px">
      <table style="border-collapse:collapse;font-size:var(--s-text)"><thead><tr><th scope="col" style="position:sticky;left:0;background:var(--surface)"></th>${kopf}<th scope="col" style="font-size:var(--s-klein);padding:0 6px">Saison</th></tr></thead><tbody>${zeilen}</tbody></table></div>
    ${turniere.filter(t=>fest[t.id]&&teFrei(t,zusagen,fest[t.id])).map(t=>{ const nr=teNachruecker(t.id,zusagen,fest[t.id],TE.zuZeit); if(!nr.length)return "";
      return `<div class="te-nachruecker" style="margin-top:10px;font-size:var(--s-text);color:var(--text);line-height:1.5"><b>Nachrücker ${tag(t.datum)}</b> (wer zuerst zugesagt hat):${nr.map((id,i)=>{ const k=kinder.find(x=>x.id===id), z=(TE.zuZeit[t.id]||{})[id];
        return `<button type="button" class="btn${i?"":" btn-p"} te-nachruecker-wahl" onclick="teNachruecken(${t.id},${id})" style="width:100%;min-height:48px;justify-content:space-between;gap:8px;margin-top:6px"><span>${i?"":"⭐ "}${i+1}. ${esc(k?k.name:"")} rückt nach</span><span style="font-size:var(--s-klein);font-weight:400">${z?"zugesagt "+new Date(z).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):""}</span></button>`; }).join("")}</div>`; }).join("")}
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
      <button type="button" class="btn" onclick="teNeuVorschlagen()" style="flex:1;min-width:150px;min-height:48px;justify-content:center">🔄 Neu vorschlagen</button>
      <button type="button" class="btn btn-p" id="te-speichern" onclick="teSpeichern()" style="flex:1;min-width:150px;min-height:48px;justify-content:center">💾 Einteilung speichern</button></div>
    <p style="margin:10px 0 0;font-size:var(--s-klein);color:var(--text3);line-height:1.5">Die Eltern sehen die Einteilung erst nach „📣 Senden“. Spätere Zusagen landen nicht von selbst im Kader – dann hier neu einteilen.</p>
    <button type="button" class="btn" onclick="teSchliessen()" style="width:100%;min-height:48px;justify-content:center;margin-top:10px">Schließen</button>`;
  if(TE.fokus){ const th=box.querySelector(`.te-kopf[data-tid="${TE.fokus}"]`); if(th&&th.scrollIntoView)try{ th.scrollIntoView({inline:"center",block:"nearest"}); }catch(e){} }
}
function teUmschalten(tid,kid){
  if(TE.fest&&TE.fest[tid]){ if(!TE.fest[tid][kid])teNachruecken(tid,kid); return; }   // v1038: gesendet – ein Kind mit Pause rückt nach
  const w=TE.wahl[tid]=TE.wahl[tid]||{}; w[kid]=!w[kid]; TE.geaendert=true; TE.ungespeichert.add(Number(tid)); teZeichnen();
}
/* ═══ v1038 · Nachrücken (Charles 14.12.2026, Entwurf freigegeben „So bauen“): „Ein Spieler hat abgesagt. Jetzt können wir
   nachnominieren. Immer der, der als Erster zugesagt hat.“ Nach dem Senden ist die Spalte fest; wird darin ein Platz frei (eine
   Absage), schlägt die App das Kind mit Pause vor, das am frühesten zugesagt hat (rueckmeldungen.updated_at der Zusage). Ein
   anderes Kind mit Pause lässt sich antippen. Nach der Rückfrage: Nominierung „dabei“ (Abgesagte mit „dabei“ werden „nicht“),
   Push nur an diese Familie (push-send, art „nominierung“ mit nur:[id], Version 18). */
function teFrei(t,zusagen,wahl){ const p=teKaderPlaetze(t); if(!p)return 0; return Math.max(0,p-(zusagen[t.id]||[]).filter(id=>wahl&&wahl[id]).length); }
function teNachruecker(tid,zusagen,wahl,zuZeit){
  const z=(zuZeit||{})[tid]||{};
  return (zusagen[tid]||[]).filter(id=>!(wahl&&wahl[id])).sort((a,b)=>String(z[a]||"9999").localeCompare(String(z[b]||"9999"))||a-b);
}
async function nomNachrueckenSchreiben(t,kid,zusagenIds){
  const z=await fetch(`${SB_URL}/rest/v1/nominierungen?datum=eq.${encodeURIComponent(t.datum+"__nom")}&select=data`,{headers:sbAuthHeaders()}).then(r=>r.ok?r.json():null).catch(()=>null);
  if(!z)return null;
  const alt=(z[0]&&z[0].data&&typeof z[0].data==="object")?{...z[0].data}:{};
  const zu=new Set((zusagenIds||[]).map(Number)), ovr=new Set((Array.isArray(alt._ovr)?alt._ovr:[]).map(String));
  Object.keys(alt).forEach(k=>{ if(/^\d+$/.test(k)&&alt[k]==="dabei"&&!zu.has(Number(k))){ alt[k]="nicht"; ovr.add(k); } });   // abgesagt: Platz frei
  alt[String(kid)]="dabei"; ovr.add(String(kid)); alt._ovr=[...ovr].map(x=>/^\d+$/.test(x)?Number(x):x);
  const w=await fetch(`${SB_URL}/rest/v1/nominierungen?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'resolution=merge-duplicates'},body:JSON.stringify({datum:t.datum+"__nom",data:alt})}).catch(()=>null);
  if(!w||!w.ok)return null;
  const r=await fetch(`${SB_URL}/functions/v1/push-send`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({art:"nominierung",termin_id:Number(t.id),nur:[Number(kid)]})}).catch(()=>null);
  return r&&r.ok?(await r.json().catch(()=>({}))):{};
}
function nomNachrueckenFrage(t,name,platz,plaetze){
  const dat=new Date(t.datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"});
  return teFrage({emoji:"🏆",titel:`${name} rückt nach?`,unter:`${t.titel||"Turnier"} · ${dat} · Platz ${platz} von ${plaetze}`,
    text:`Ein Platz ist frei geworden.\n\nNur die Familie von ${name} bekommt die Nachricht „🏆 Nachgerückt: … euer Kind ist am ${dat} dabei.“ Alle anderen bekommen nichts.`,
    ja:"Nachrücken und Familie benachrichtigen",nein:"Abbrechen"});
}
async function teNachruecken(tid,kid){
  const t=TE.turniere.find(x=>x.id===tid), k=TE.kinder.find(x=>x.id===kid); if(!t||!k||!TE.fest[tid])return;
  const p=teKaderPlaetze(t), frei=teFrei(t,TE.zusagen,TE.fest[tid]); if(!frei){ toast("Der Kader ist voll","err"); return; }
  if(!await nomNachrueckenFrage(t,k.name,p-frei+1,p))return;
  const v=await nomNachrueckenSchreiben(t,kid,TE.zusagen[tid]);
  if(!v){ toast("Nachrücken hat nicht geklappt – bitte noch einmal","err"); return; }
  TE.fest[tid][kid]=true; (TE.wahl[tid]=TE.wahl[tid]||{})[kid]=true; teZeichnen();
  toast(`✓ ${k.name} ist nachgerückt${v.familien!=null?" – Familie benachrichtigt":""}`);
  if(typeof homeNominierung==="function")homeNominierung();
}
function teNeuVorschlagen(){
  const v=teVorschlag(TE.turniere,TE.kinder,TE.zusagen,TE.einsaetze,TE.fest);
  TE.turniere.forEach(t=>{ if(!TE.fest[t.id]){ TE.wahl[t.id]=v[t.id]||{}; TE.ungespeichert.add(t.id); } });
  TE.geaendert=true; teZeichnen(); toast("Neu vorgeschlagen – noch nicht gespeichert");
}
async function teSpeichernEins(t){
  const hole=await fetch(`${SB_URL}/rest/v1/nominierungen?datum=eq.${encodeURIComponent(t.datum+"__nom")}&select=data`,{headers:sbAuthHeaders()}).then(r=>r.ok?r.json():[]).catch(()=>[]);
  const alt=(hole[0]&&hole[0].data&&typeof hole[0].data==="object")?{...hole[0].data}:{};
  const ovr=new Set((Array.isArray(alt._ovr)?alt._ovr:[]).map(x=>/^\d+$/.test(String(x))?Number(x):(kidId(x)??x)));
  const w=TE.wahl[t.id]||{};
  /* Alle aktiven Kinder kommen in _ovr: Wer zugesagt hat, steht so in der Einteilung; wer (noch) nicht zugesagt hat, ist „nicht“.
     So macht der automatische Abgleich (nomAutoAbgleich, nomLoad) aus einer späteren Zusage kein „dabei“ – beim begrenzten
     Kader entscheidet nur die Einteilung. */
  const zu=new Set(TE.zusagen[t.id]||[]);
  TE.kinder.forEach(k=>{ delete alt[k.name]; alt[String(k.id)]=zu.has(k.id)&&w[k.id]?"dabei":"nicht"; ovr.add(k.id); });
  alt._ovr=[...ovr];
  const r=await fetch(`${SB_URL}/rest/v1/nominierungen?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'resolution=merge-duplicates'},
    body:JSON.stringify({datum:t.datum+"__nom",data:alt})});
  return r.ok;
}
async function teSpeichern(still){
  let ok=0, fehl=0;
  for(const t of TE.turniere){ if(TE.fest[t.id]||!TE.ungespeichert.has(t.id))continue; (await teSpeichernEins(t).catch(()=>false))?ok++:fehl++; }
  if(fehl){ toast("Speichern fehlgeschlagen – bitte noch einmal","err"); return false; }
  TE.ungespeichert.clear(); TE.geaendert=false;
  if(!still)toast(ok?`Einteilung gespeichert ✓ (${ok} Turnier${ok>1?"e":""})`:"Nichts zu speichern");
  return true;
}
async function teSenden(tid){
  const t=TE.turniere.find(x=>x.id===tid); if(!t)return;
  const w=TE.wahl[tid]||{}, dabei=Object.values(w).filter(Boolean).length, pause=Object.values(w).filter(x=>!x).length;
  if(!await teFrage({emoji:"📣",titel:"Nominierung senden?",unter:`${t.titel||"Turnier"} · ${dabei} dabei · ${pause} diesmal Pause`,text:nomFolgenText(dabei,pause,t.teams)+"\n\nDanach lässt sich die Einteilung hier nicht mehr ändern.",ja:"Senden",nein:"Abbrechen"}))return;
  if(TE.ungespeichert.size&&!(await teSpeichern(true)))return;   // v1026: alles Ungespeicherte mit – danach schließt das Fenster
  try{
    const p=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${Number(tid)}`,{method:"PATCH",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({nominierung_gesendet_at:new Date().toISOString()})});
    if(!p.ok){ toast("Senden fehlgeschlagen","err"); return; }
    const r=await fetch(`${SB_URL}/functions/v1/push-send`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({art:"nominierung",termin_id:Number(tid)})});
    const v=r.ok?await r.json().catch(()=>({})):{};
    TE.fest[tid]={...w}; teZeichnen();
    t.nominierung_gesendet_at=new Date().toISOString();
    await nomGesendetMelden(t,v,dabei);
  }catch(e){ toast("Netzwerkfehler","err"); }
}
/* ═══ v1023 · Nominierung sichtbar machen (Charles 11.12.2026, Bild freigegeben „Ja, so bauen“) ═══
   „Durch die neue Herangehensweise der Nominierung bei Turnieren ist das Thema wichtiger geworden … für den Trainer muss es
   schnell ersichtlich sein und was die Funktion dann auch auslöst.“ Dazu: „der Chat wird automatisch geöffnet, sobald die
   Nominierung festgelegt wird, nicht 7 Tage vorher“ (Migration v1023: Raum beim Senden). Kachel „Auch dort Senden“:
   Turniere mit „Alle“ werden ebenfalls gesendet.
   - nomChip: Status an der Terminzeile (⏳ offen / ✓ gesendet), nur echte kommende Turniere.
   - homeNominierung: Karte je Turnier in „Für dich“ – offen ab 28 Tagen vorher, gesendet bis zum Turniertag.
   - Vor dem Senden nennt der Dialog die vier Folgen; danach Bestätigung mit Sprung in den Turnier-Chat. */
function nomRelevant(t){ return !!t&&t.typ==="turnier"&&!t.platzhalter&&!teIstFestival(t)&&!(typeof terminFaelltAus==="function"&&terminFaelltAus(t))&&String(t.datum||"")>=isoLokal(); }
function nomChip(t){
  if(!nomRelevant(t))return "";
  const g=!!t.nominierung_gesendet_at;
  return `<div style="margin:2px 0"><span class="nom-chip ${g?"nom-gesendet":"nom-offen"}" style="display:inline-flex;align-items:center;gap:4px;font-size:var(--s-klein);font-weight:700;color:var(--text);border:1.5px solid ${g?"#15803d":"#b45309"};border-radius:20px;padding:1px 9px">${g?"✓ Nominierung gesendet":"⏳ Nominierung offen"}</span></div>`;
}
/* v1026 (Charles 11.12.): „Das Fenster schließt sich nach dem Senden nicht, und dahinter erscheint das neue Fenster.“ Die
   Turnier-Einteilung liegt auf Ebene 10090 – über der Grenze, bis zu der zOben (core.js) Fenster berücksichtigt; Rückfragen
   landeten dahinter. teFrage legt die Rückfrage darüber (core.js bleibt unberührt: Größenbudget der Turnierseite). */
function teFrage(o){ const p=frageJaNein(o), m=document.getElementById("frage-modal"); if(m)m.style.zIndex="10095"; return p; }
function nomFolgenText(dabei,pause,teams){
  const tz=Math.max(1,Number(teams)||1);
  return [`1  Jede Familie bekommt einen Push: ${pause?"„dabei“ oder „diesmal Pause“":"„dabei“"}.`,
    "2  Eltern sehen die Einteilung im Termin.",
    `3  💬 Der Turnier-Chat öffnet – mit den Familien der ${dabei} Nominierten und dem Trainerteam.`,
    `4  Der Spieltag übernimmt die ${dabei} Kinder in ${tz} Team${tz>1?"s":""}.`].join("\n");
}
async function nomRaumId(tid){
  try{ const r=await fetch(`${SB_URL}/rest/v1/rufe_raum?termin_id=eq.${Number(tid)}&archiviert=eq.false&select=id`,{headers:sbAuthHeaders()}); if(r.ok){ const z=await r.json(); return z[0]?z[0].id:null; } }catch(e){}
  return null;
}
async function nomGesendetMelden(t,v,dabei){
  try{ await fetch(`${SB_URL}/rest/v1/rpc/turnier_raeume_pflegen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"}); }catch(e){}   // Rückfall, falls der Auslöser fehlt
  const raum=await nomRaumId(t.id);
  if(typeof homeNominierung==="function")homeNominierung();
  const fam=v&&v.familien!=null?v.familien:null;
  const zeilen=[`Push an ${fam!=null?fam+" Familien":"die Familien"} verschickt.`, raum?`💬 Turnier-Chat offen – ${dabei} Kinder, ihre Familien und das Trainerteam.`:"💬 Der Turnier-Chat öffnet, sobald die Datenbank nachzieht."];
  /* v1026: nach dem Senden schließt die Einteilung; die Bestätigung steht vorn */
  if(TE&&TE.ungespeichert&&!TE.ungespeichert.size)document.getElementById("te-modal")?.remove();
  if(await teFrage({emoji:"✅",titel:"Nominierung gesendet",unter:t.titel||"Turnier",text:zeilen.join("\n"),ja:raum?"Zum Turnier-Chat":"Fertig",nein:"Schließen"})&&raum&&typeof rufeOpen==="function"){
    document.getElementById("te-modal")?.remove(); rufeOpen(raum);
  }
}
/* „Alle“: wer zugesagt hat, ist dabei. Die Nominierung „<datum>__nom“ bekommt „dabei“ für jede Zusage, ohne _ovr – spätere
   Zusagen kommen über den gewohnten Abgleich dazu (und über rufe_turnier_mitglied auch in den Chat). Wer vom Trainer
   ausdrücklich auf „nicht“ oder „verletzt“ gesetzt ist, bleibt es. */
async function nomAlleSenden(tid){
  const t=(TM_TERMINE||[]).find(x=>Number(x.id)===Number(tid)); if(!t)return;
  let zu=[], alt={};
  try{
    const [r1,r2]=await Promise.all([fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${Number(tid)}&status=eq.zugesagt&select=spieler_id`,{headers:sbAuthHeaders()}),
      fetch(`${SB_URL}/rest/v1/nominierungen?datum=eq.${encodeURIComponent(t.datum+"__nom")}&select=data`,{headers:sbAuthHeaders()})]);
    if(!r1.ok){ toast("Keine Verbindung","err"); return; }
    zu=(await r1.json()).map(x=>x.spieler_id); const z=r2.ok?await r2.json():[]; alt=(z[0]&&z[0].data&&typeof z[0].data==="object")?{...z[0].data}:{};
  }catch(e){ toast("Netzwerkfehler","err"); return; }
  const ovr=new Set((Array.isArray(alt._ovr)?alt._ovr:[]).map(String));
  const dabei=zu.filter(id=>!(ovr.has(String(id))&&["nicht","verletzt"].includes(alt[String(id)])));
  if(!dabei.length){ toast("Noch keine Zusage – senden geht, sobald jemand zugesagt hat","err"); return; }
  if(!await teFrage({emoji:"📣",titel:"Nominierung senden?",unter:`${t.titel||"Turnier"} · alle ${dabei.length} Zugesagten dabei`,text:nomFolgenText(dabei.length,0,t.teams)+"\n\nWer später noch zusagt, ist automatisch dabei und kommt in den Chat.",ja:"Senden",nein:"Abbrechen"}))return;
  dabei.forEach(id=>alt[String(id)]="dabei");
  try{
    const n=await fetch(`${SB_URL}/rest/v1/nominierungen?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'resolution=merge-duplicates'},body:JSON.stringify({datum:t.datum+"__nom",data:alt})});
    if(!n.ok){ toast("Senden fehlgeschlagen","err"); return; }
    const p=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${Number(tid)}`,{method:"PATCH",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({nominierung_gesendet_at:new Date().toISOString()})});
    if(!p.ok){ toast("Senden fehlgeschlagen","err"); return; }
    const r=await fetch(`${SB_URL}/functions/v1/push-send`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({art:"nominierung",termin_id:Number(tid)})});
    const v=r.ok?await r.json().catch(()=>({})):{};
    t.nominierung_gesendet_at=new Date().toISOString();
    document.getElementById("tmd-modal")?.remove();
    if(typeof tmLoad==="function")try{ tmLoad(); }catch(e){}
    await nomGesendetMelden(t,v,dabei.length);
  }catch(e){ toast("Netzwerkfehler","err"); }
}
/* Karte in „Für dich“: je echtem Turnier eine – offen (bis 28 Tage vorher) mit Zusagen und dem Knopf, gesendet (grün) bis
   zum Turniertag mit dem Weg in den Chat. */
async function homeNominierung(){
  const slot=document.getElementById("home-nominierung"); if(!slot)return;
  if(typeof sbToken!=="function"||!sbToken()){ slot.innerHTML=""; return; }
  const heute=isoLokal(), bis=isoLokal(new Date(Date.now()+28*864e5));
  let tt=[], rm=[], kinder=0, frei=[];
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?typ=eq.turnier&datum=gte.${heute}&datum=lte.${bis}&select=*&order=datum.asc`,{headers:sbAuthHeaders()});
    if(!r.ok){ slot.innerHTML=""; return; }
    const alle=await r.json();
    tt=alle.filter(t=>nomRelevant(t)&&!t.nominierung_gesendet_at);
    frei=await nomFreiePlaetze(alle.filter(t=>nomRelevant(t)&&t.nominierung_gesendet_at&&t.wechsler!=null));   // v1038: Platz frei nach dem Senden   // v1026 (Charles 11.12.): ist die Nominierung gesendet, verlässt die Karte „Für dich“
    if(tt.length){
      const [a,b]=await Promise.all([fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=in.(${tt.map(t=>Number(t.id)).join(",")})&select=termin_id,status`,{headers:sbAuthHeaders()}),
        fetch(`${SB_URL}/rest/v1/kader?select=id&or=(aktiv.is.null,aktiv.eq.true)`,{headers:sbAuthHeaders()})]);
      rm=a.ok?await a.json():[]; kinder=b.ok?(await b.json()).length:0;
    }
  }catch(e){ slot.innerHTML=""; return; }
  const freiHtml=frei.map(f=>`<div class="card nom-karte nom-frei" style="padding:12px 14px;margin-bottom:10px;border-left:4px solid #b45309">
      <div style="font-size:var(--s-karte);font-weight:900;color:var(--text);overflow-wrap:anywhere">🏆 Platz frei: ${esc(f.t.titel||"Turnier")}</div>
      <div style="font-size:var(--s-text);color:var(--text2);margin-top:3px">${esc(new Date(f.t.datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}))} · ${f.frei>1?f.frei+" Plätze frei":"ein Platz frei"} · ${f.dabei} von ${f.plaetze} im Kader</div>
      <div class="nom-empfehlung" style="font-size:var(--s-klein);font-weight:800;color:var(--text);margin-top:10px">⭐ Empfehlung – hat zuerst zugesagt${f.zeit?" ("+new Date(f.zeit).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+")":""}</div>
      <button class="btn btn-p nom-nachruecken" type="button" onclick="nomNachrueckenKarte(${Number(f.t.id)},${Number(f.kid)})" style="width:100%;min-height:48px;justify-content:center;margin-top:6px">➕ ${esc(f.name)} rückt nach</button>
      ${f.liste.length>1?`<div style="font-size:var(--s-klein);font-weight:800;color:var(--text);margin-top:12px">Oder ein anderes Kind mit Zusage:</div>${f.liste.slice(1).map(x=>`<button class="btn nom-alternative" type="button" onclick="nomNachrueckenKarte(${Number(f.t.id)},${Number(x.kid)})" style="width:100%;min-height:48px;justify-content:space-between;margin-top:6px;gap:8px"><span>➕ ${esc(x.name)}</span><span style="font-size:var(--s-klein);font-weight:400;color:var(--text2)">${x.zeit?"zugesagt "+new Date(x.zeit).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):""}</span></button>`).join("")}`:""}
      <button class="btn" type="button" onclick="turnierEinteilungOpen(${Number(f.t.id)})" style="width:100%;min-height:48px;justify-content:center;margin-top:8px">Einteilung ansehen</button></div>`).join("");
  if(!tt.length){ slot.innerHTML=freiHtml; return; }
  const wt=["So","Mo","Di","Mi","Do","Fr","Sa"], dat=d=>{ const x=new Date(d+"T00:00:00"); return wt[x.getDay()]+" "+x.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}); };
  slot.innerHTML=freiHtml+tt.map(t=>{
    const g=!!t.nominierung_gesendet_at, zu=rm.filter(x=>x.termin_id===t.id&&x.status==="zugesagt").length, offen=Math.max(0,kinder-rm.filter(x=>x.termin_id===t.id).length);
    const tz=Math.max(1,Number(t.teams)||1), pl=typeof kaderGroesse==="function"?kaderGroesse(t.spielform,t.wechsler,t.teams):null;
    const kopf=[dat(t.datum),tz+(tz>1?" Teams":" Team"),pl?pl+" Plätze":"alle Zugesagten",t.untergrund==="halle"?"🏟️ Halle":t.untergrund==="kunstrasen_halle"?"🏟️ Halle mit Kunstrasen":t.untergrund==="platz"?"🌳 Platz":""].filter(Boolean).join(" · ");
    const los=t.wechsler!=null?`turnierEinteilungOpen(${Number(t.id)})`:`nomAlleSenden(${Number(t.id)})`;
    const chip=(txt,farbe)=>`<span style="display:inline-flex;font-size:var(--s-klein);font-weight:700;color:var(--text);border:1.5px solid ${farbe};border-radius:20px;padding:1px 9px;margin:6px 4px 0 0">${txt}</span>`;
    return g?`<div class="card nom-karte nom-gesendet" style="padding:12px 14px;margin-bottom:10px;border-left:4px solid #15803d">
        <div style="font-size:var(--s-karte);font-weight:900;color:var(--text);overflow-wrap:anywhere">🏆 ${esc(t.titel||"Turnier")}</div>
        <div style="font-size:var(--s-text);color:var(--text2);margin-top:3px">${esc(kopf)}</div>
        ${chip("✓ Nominierung gesendet am "+new Date(t.nominierung_gesendet_at).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}),"#15803d")}
        <button class="btn" type="button" onclick="nomZumChat(${Number(t.id)})" style="width:100%;min-height:48px;justify-content:center;margin-top:10px">💬 Zum Turnier-Chat</button></div>`
      :`<div class="card nom-karte nom-offen" style="padding:12px 14px;margin-bottom:10px;border-left:4px solid #b45309">
        <div style="font-size:var(--s-karte);font-weight:900;color:var(--text);overflow-wrap:anywhere">🏆 Nominierung offen · ${esc(t.titel||"Turnier")}</div>
        <div style="font-size:var(--s-text);color:var(--text2);margin-top:3px">${esc(kopf)}</div>
        ${chip("⏳ noch nicht gesendet","#b45309")}${chip(zu+" Zusagen"+(offen?" · "+offen+" offen":""),"#1d4ed8")}
        <div style="font-size:var(--s-klein);color:var(--text2);margin-top:6px;line-height:1.45">Erst nach dem Senden erfahren die Eltern die Einteilung und der Turnier-Chat öffnet.</div>
        <button class="btn btn-p" type="button" onclick="${los}" style="width:100%;min-height:48px;justify-content:center;margin-top:10px"><i class="ti ti-trophy" aria-hidden="true"></i>${t.wechsler!=null?"Einteilen und senden":"Senden – alle Zugesagten dabei"}</button></div>`;
  }).join("");
}
/* v1038: gesendete Turniere mit freiem Platz und einem Nachrücker – je Turnier der Erste (wer zuerst zugesagt hat) */
async function nomFreiePlaetze(tt){
  if(!tt||!tt.length)return [];
  try{
    const [a,b]=await Promise.all([fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=in.(${tt.map(t=>Number(t.id)).join(",")})&status=eq.zugesagt&select=termin_id,spieler_id,updated_at`,{headers:sbAuthHeaders()}),
      fetch(`${SB_URL}/rest/v1/nominierungen?select=datum,data&datum=in.(${tt.map(t=>encodeURIComponent(t.datum+"__nom")).join(",")})`,{headers:sbAuthHeaders()})]);
    if(!a.ok||!b.ok)return [];
    const rm=await a.json(), noms=await b.json(), kader=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false);
    return tt.map(t=>{
      const n=noms.find(x=>x.datum===t.datum+"__nom"), d=(n&&n.data)||{}, plaetze=teKaderPlaetze(t);
      const zu=rm.filter(x=>x.termin_id===t.id).map(x=>Number(x.spieler_id)).filter(id=>kader.some(k=>kaderId(k)===id));
      const wahl={}; zu.forEach(id=>wahl[id]=d[String(id)]==="dabei");
      const zuZeit={[t.id]:{}}; rm.filter(x=>x.termin_id===t.id).forEach(x=>zuZeit[t.id][Number(x.spieler_id)]=x.updated_at||"");
      const frei=teFrei(t,{[t.id]:zu},wahl), nr=frei?teNachruecker(t.id,{[t.id]:zu},wahl,zuZeit):[];
      const liste=nr.map(id=>{ const k=kader.find(x=>kaderId(x)===id); return k?{kid:id,name:k.name,zeit:zuZeit[t.id][id]||""}:null; }).filter(Boolean);   // v1039: alle mit Zusage und Pause
      return liste.length?{t,kid:liste[0].kid,name:liste[0].name,zeit:liste[0].zeit,liste,frei,plaetze,dabei:plaetze-frei,zu}:null;
    }).filter(Boolean);
  }catch(e){ return []; }
}
async function nomNachrueckenKarte(tid,kid){
  const tt=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${Number(tid)}&select=*`,{headers:sbAuthHeaders()}).then(r=>r.ok?r.json():[]).catch(()=>[]);
  const f0=(await nomFreiePlaetze(tt||[]))[0], f=f0&&f0.liste.find(x=>x.kid===Number(kid));
  if(!f){ toast("Der Platz ist schon vergeben – Einteilung ansehen","err"); if(typeof homeNominierung==="function")homeNominierung(); return; }
  if(!await nomNachrueckenFrage(f0.t,f.name,f0.dabei+1,f0.plaetze))return;
  const v=await nomNachrueckenSchreiben(f0.t,f.kid,f0.zu);
  if(!v){ toast("Nachrücken hat nicht geklappt – bitte noch einmal","err"); return; }
  toast(`✓ ${f.name} ist nachgerückt${v.familien!=null?" – Familie benachrichtigt":""}`);
  homeNominierung();
}
async function nomZumChat(tid){
  const raum=await nomRaumId(tid);
  if(raum&&typeof rufeOpen==="function")rufeOpen(raum); else toast("Der Turnier-Chat ist noch nicht da – gleich noch einmal","err");
}
async function teSchliessen(){
  if(TE.geaendert&&!await teFrage({emoji:"💾",titel:"Ungespeicherte Einteilung",text:"Die Änderungen sind noch nicht gespeichert. Ohne Speichern schließen?",ja:"Ohne Speichern schließen",nein:"Zurück"}))return;
  document.getElementById("te-modal")?.remove();
}
const RMD_STATUS={zugesagt:["✅","Zusage"],abgesagt:["❌","Absage"],krank:["🤒","Krank"]};
async function rmdOpen(terminId){
  if(typeof sbToken==="function" && !sbToken()){ toast("Bitte als Trainer anmelden","err"); return; }
  document.getElementById("rmd-modal")?.remove();
  const m=document.createElement("div"); m.id="rmd-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Rückmeldungen im Detail");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10090;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:560px;width:100%;margin:auto">
    ${typeof mdlHead==="function"?mdlHead("rmd-modal","📋","Rückmeldungen – im Detail","Wer hat wann geantwortet · nur für das Trainerteam","#1e3a8a"):""}
    <div id="rmd-inhalt" style="font-size:var(--s-text);color:var(--text2)">Lädt …</div></div>`;
  document.body.appendChild(m);
  let rows=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/rueckmelde_termin`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_termin:Number(terminId)})});if(r.ok)rows=await r.json();}catch(e){}
  const box=document.getElementById("rmd-inhalt"); if(!box)return;
  if(!Array.isArray(rows)){ box.innerHTML="Die Rückmeldungen lassen sich gerade nicht laden. Ist die Migration v769 eingespielt?"; return; }
  if(!rows.length){ box.innerHTML="Zu diesem Termin gibt es keine Kinder im Kader."; return; }
  const gruppen=[["zugesagt","Zusagen"],["abgesagt","Absagen"],["krank","Krank"],[null,"Keine Rückmeldung"]];
  const zahl=(k)=>rows.filter(x=>(x.status||null)===k).length;
  const kopf=`<div style="font-weight:800;color:var(--text);margin-bottom:10px">${zahl("zugesagt")} Zusagen · ${zahl("abgesagt")+zahl("krank")} Absagen · ${zahl(null)} ohne Rückmeldung</div>`;
  const zeile=x=>{
    const st=RMD_STATUS[x.status]; const verlauf=Array.isArray(x.verlauf)?x.verlauf:[];
    const wann=x.status&&x.letzte_aenderung?rmdWann(x.letzte_aenderung):"";
    const std=x.status&&x.letzte_aenderung&&x.beginn?(new Date(x.beginn)-new Date(x.letzte_aenderung))/3600e3:null;
    const ca=x.genau?"":"≈ ";
    const weg=verlauf.length>1?verlauf.map(v=>`${(RMD_STATUS[v.status]||["",v.status])[1].toLowerCase()} ${rmdWann(v.am)}${v.trainer?" (Trainerteam)":""}`).join(" → "):"";
    return `<div class="rmd-zeile" style="padding:8px 0;border-top:1px solid var(--surface2)">
      <div style="display:flex;gap:8px;align-items:baseline"><span style="flex:1;font-weight:700;color:var(--text)">${esc(x.name||"")}</span><span style="white-space:nowrap">${st?st[0]+" "+st[1]:"–"}</span></div>
      ${wann?`<div style="font-size:var(--s-klein);color:var(--text2)">${ca}${esc(wann)}${std!=null?" · "+ca+esc(rmdDauer(std)):""}${x.durch_trainer?" · vom Trainerteam eingetragen":""}</div>`:""}
      ${x.grund&&(x.status==="abgesagt"||x.status==="krank")?`<div style="font-size:var(--s-klein);color:var(--text)">Grund: „${esc(x.grund)}“</div>`:""}
      ${weg?`<div style="font-size:var(--s-klein);color:var(--text2)">Verlauf: ${esc(weg)}</div>`:""}
    </div>`;
  };
  box.innerHTML=kopf+gruppen.map(([k,t])=>{ const z=rows.filter(x=>(x.status||null)===k); if(!z.length)return "";
    return `<div style="margin-bottom:12px"><div style="font-weight:800;color:var(--text);margin-bottom:2px">${t} · ${z.length}</div>${z.map(zeile).join("")}</div>`; }).join("")
    +`<div style="font-size:var(--s-klein);color:var(--text2);margin-top:8px;line-height:1.5">Seit dem 29.09.2026 steht jeder Wechsel mit Zeitpunkt im Verlauf. Davor oder ohne Verlauf ist nur die erste Antwort bekannt – das zeigt „≈“.</div>`
    /* v846: Stand und Detail sind zwei Seiten derselben Sache – ein Tipp führt hin und zurück. */
    +`<button type="button" id="rmd-zum-stand" class="btn" onclick="document.getElementById('rmd-modal').remove();if(!document.getElementById('rsvp-ov-modal'))rsvpOverviewOpen(${Number(terminId)})" style="width:100%;min-height:48px;margin-top:12px;justify-content:center"><i class="ti ti-list-check"></i>Zum Stand: wer fehlt noch, erinnern</button>`
    +`<button type="button" class="btn" onclick="document.getElementById('rmd-modal').remove()" style="width:100%;min-height:48px;margin-top:8px;justify-content:center">Schließen</button>`;
}
