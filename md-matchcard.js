/* ═══════════════════════════════════
   ELTERN-MATCHDAY-CARD – öffentlicher Read-Only-Link (?eltern / ?match=datum)
   Bewusst nur Logistik, keine Bewertungsdaten. Läuft ohne Login über den Anon-Key.
═══════════════════════════════════ */
async function renderElternView(datum){
  const root=document.createElement("div");
  root.style.cssText="max-width:440px;margin:0 auto;padding:16px;font-family:inherit;min-height:100vh;background:#f1f5f9";
  document.body.appendChild(root);
  root.innerHTML=elternLoader("Spieltag wird geladen …");
  try{
    const heute=isoLokal();
    const url=datum
      /* v636: ausdrückliche Spalten statt * – delegate_token ist für Anonyme nicht mehr lesbar. */
      ? `${SB_URL}/rest/v1/matchday?datum=eq.${encodeURIComponent(datum)}&published=eq.true&select=datum,gegner,treffpunkt,anpfiff,ort,maps_link,trikot,obst,infos,published,updated_at,typ,gegner_adresse,half,clock_status,started_at,paused_ms,ticker_open,spieldauer_min,halbzeiten`
      : `${SB_URL}/rest/v1/matchday?datum=gte.${heute}&published=eq.true&select=datum,gegner,treffpunkt,anpfiff,ort,maps_link,trikot,obst,infos,published,updated_at,typ,gegner_adresse,half,clock_status,started_at,paused_ms,ticker_open,spieldauer_min,halbzeiten&order=datum.asc&limit=1`;
    const r=await fetch(url,{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}});
    const rows=r.ok?await r.json():[];
    if(!rows.length){root.innerHTML=elternEmpty("Aktuell ist kein Spieltag hinterlegt.<br>Schau bald wieder rein!","📅");return;}
    const m=rows[0];
    const istTraining=m.typ==="training";
    const d=new Date(m.datum+"T00:00:00");
    const wtag=["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"][d.getDay()];
    const datumStr=wtag+", "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"long"});
    const row=(icon,label,val)=>val?`<div style="display:flex;gap:10px;padding:11px 0;border-bottom:1px solid #e2e8f0"><span style="font-size:var(--s-teil)">${icon}</span><div><div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text3)">${label}</div><div style="font-size:var(--s-karte);font-weight:600;color:#1e293b">${esc(val)}</div></div></div>`:"";
    // Route: Google-Maps-Suche nach der Gegner-Adresse (oder dem Gegnernamen)
    const routeQuery=m.gegner_adresse||m.gegner||m.ort||"";
    const routeUrl=routeQuery?"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(routeQuery):"";
    // Hub: prominenter Live-Hinweis, wenn die Spieluhr gerade läuft – der Grund, JETZT reinzuschauen.
    const liveBanner=(!istTraining&&m.clock_status==="running")?`<a href="#ev-ticker" style="display:block;text-decoration:none;background:linear-gradient(135deg,#dc2626,#b91c1c);color:#fff;border-radius:14px;padding:14px 16px;margin-bottom:14px;text-align:center;box-shadow:0 4px 16px rgba(220,38,38,.35)"><div style="font-size:var(--s-karte);font-weight:800">🔴 Wir spielen gerade LIVE!</div><div style="font-size:var(--s-text);opacity:.9;margin-top:2px">Zum Liveticker ↓</div></a>`:"";
    root.innerHTML=`<div class="elt-fade">
      <div style="text-align:center;margin:8px 0 16px">
        <img src="logo.png" style="width:64px;height:64px" alt="SV Adler Dellbrück">
        <div style="font-size:var(--s-teil);font-weight:800;color:#1e3a8a;margin-top:6px">${istTraining?"Training":"Spieltag"} U9</div>
        <div style="font-size:var(--s-text);color:#64748b">${datumStr}</div>
      </div>
      ${liveBanner}
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px;box-shadow:0 2px 12px rgba(0,0,0,.06)">
        ${!istTraining&&m.gegner?`<div style="text-align:center;font-size:var(--s-teil);font-weight:800;color:#1e293b;margin-bottom:10px">⚽ gegen ${esc(m.gegner)}</div>`:""}
        ${!istTraining&&m.gegner_adresse?row("🏟️","Adresse Gegner",m.gegner_adresse):""}
        ${row("📍","Ort",m.ort)}
        ${row("⏰","Treffpunkt",m.treffpunkt)}
        ${row(istTraining?"🕐":"🔔",istTraining?"Trainingszeit":"Anpfiff",m.anpfiff)}
        ${row("ℹ️","Infos",m.infos)}
        ${routeUrl?`<a href="${routeUrl}" target="_blank" rel="noopener" style="display:block;text-align:center;margin-top:14px;background:#1e3a8a;color:#fff;padding:13px;border-radius:12px;text-decoration:none;font-weight:600">🗺️ Route ${istTraining?"zum Platz":"zum Gegner"}</a>`:""}
      </div>
      ${istTraining?``:`<div id="ev-ticker" style="margin-top:14px"></div><div id="ev-einsatz" style="margin-top:14px"></div>`}
      <div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin:16px 0 8px;text-align:center">Für Eltern</div>
      <button class="btn btn-p" onclick="elternKalenderIcs()" style="width:100%;margin-bottom:10px;justify-content:center;font-size:var(--s-karte)">🗓️ Termine in meinen Kalender</button>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <a href="${appRoot()}?heft" style="text-align:center;background:#fff;border:1.5px solid #1e3a8a;color:#1e3a8a;padding:13px 8px;border-radius:12px;text-decoration:none;font-weight:700;font-size:var(--s-text)">📰 Adler Nest – in der Eltern-App</a>
        <a href="${appRoot()}?portal" style="text-align:center;background:#fff;border:1.5px solid #1e3a8a;color:#1e3a8a;padding:13px 8px;border-radius:12px;text-decoration:none;font-weight:700;font-size:var(--s-text)">👨‍👩‍👧 Mein Kind</a>
      </div>
      <div style="text-align:center;font-size:var(--s-klein);color:var(--text3);margin-top:16px">SV Adler Dellbrück e.V. · Angaben ohne Gewähr</div></div>`;
    /* Anwesenheit und Mitfahren der Eltern laufen über die Betreuung (betreuung/betreuung_board im
       Eltern-Portal) und elternCarpoolOpen (md-carpool.js). Die alten Funktionen für die Tabellen
       eltern_dabei und fahrgemeinschaft, die es nicht gibt, sind seit v875 gelöscht. */
    if(istTraining){/* Betreuung + Mitfahren laufen ueber das Eltern-Portal */}
    else{
      elTickerLoad(m.datum,m.spieldauer_min||10);
      clearInterval(elTickerTimer);
      elTickerTimer=setInterval(()=>elTickerLoad(m.datum,m.spieldauer_min||10),20000);
      elternEinsatzLoad(m.datum);
    }
  }catch(e){root.innerHTML=elternEmpty("Konnte gerade nicht laden.<br>Bitte später erneut versuchen.","😕");}
}
// Ticker-Ereignis-Icon je Typ – macht den Feed lebendiger & auf einen Blick lesbar.
function elTickerIcon(typ){return {tor:"⚽",gegentor:"🥅",parade:"🧤",aktion:"👏",info:"📣",wechsel:"🔄"}[typ]||"•";}
// Faire Einsatzzeiten für Eltern: transparente Balken je Kind (Vorname + Minuten), aus der
// security-definer-RPC (nur veröffentlichte Spieltage, minimale Daten). U9-Vertrauenssignal.
async function elternEinsatzLoad(datum){
  const box=document.getElementById("ev-einsatz"); if(!box)return;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/einsatzzeiten_public`,{method:"POST",headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_datum:datum})});if(r.ok)rows=await r.json();}catch(e){}
  if(!Array.isArray(rows)||!rows.length){box.innerHTML="";return;}
  const max=Math.max(...rows.map(x=>x.feld_sek||0),1);
  const bar=(x)=>{const min=Math.round((x.feld_sek||0)/60);const pct=Math.round((x.feld_sek||0)/max*100);
    return `<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:var(--s-text);margin-bottom:2px"><span style="font-weight:600;color:#1e293b">${elternEsc(x.spieler)}</span><span style="color:#64748b">${min} Min</span></div><div style="height:8px;background:#e2e8f0;border-radius:4px;overflow:hidden"><div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#1a56db,#3b82f6)"></div></div></div>`;};
  box.innerHTML=`<div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px;box-shadow:0 2px 12px rgba(0,0,0,.06)">
    <div style="font-weight:700;margin-bottom:3px">⚖️ Faire Einsatzzeiten</div>
    <div style="font-size:var(--s-klein);color:#64748b;margin-bottom:12px">Jedes Kind soll fair Spielzeit bekommen – hier ganz transparent.</div>
    ${rows.map(bar).join("")}</div>`;
}
// Eltern-Liveticker: pollt alle 20s (kein Realtime-Client nötig, passt zur REST-Architektur).
// Respektiert den Wolff-Fuss-Toggle des Trainers unabhängig vom ticker_events-Inhalt.
let elTickerTimer=null;
async function elTickerLoad(datum,dauer){
  const box=document.getElementById("ev-ticker");
  if(!box)return;
  const wolffFussMsg='<div style="text-align:center;font-size:var(--s-text);color:#64748b;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:14px">🤫 Trainer fokussieren sich zu 100% auf die Kids – kein Ticker heute.</div>';
  try{
    const [evRes,mdRes]=await Promise.all([
      fetch(`${SB_URL}/rest/v1/ticker_events?datum=eq.${encodeURIComponent(datum)}&select=text,typ,minute,created_at&order=created_at.desc&limit=20`,{headers:elternHeaders()}),
      fetch(`${SB_URL}/rest/v1/matchday?datum=eq.${encodeURIComponent(datum)}&select=ticker_open`,{headers:elternHeaders()})
    ]);
    const mdRows=mdRes.ok?await mdRes.json():[];
    const rows=evRes.ok?await evRes.json():[];
    // Nichts geschrieben und Ticker nicht gestartet: dann gibt es hier nichts zu zeigen.
    if(!rows.length&&!(mdRows.length&&mdRows[0].ticker_open===true)){
      box.innerHTML=wolffFussMsg;
      clearInterval(elTickerTimer);elTickerTimer=null;
      return;
    }
    box.innerHTML=`<div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px">
      <div style="font-weight:700;margin-bottom:8px">📣 Liveticker</div>
      ${rows.length?rows.map(e=>`<div style="display:flex;gap:8px;align-items:baseline;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:var(--s-text)"><span style="font-size:var(--s-karte);flex:0 0 auto">${elTickerIcon(e.typ)}</span><span><strong style="color:#1e3a8a">${e.minute?elternEsc(e.minute):""}</strong> ${elternEsc(e.text)}</span></div>`).join(""):'<div style="font-size:var(--s-text);color:var(--text3)">Noch keine Ereignisse. Bleib dran!</div>'}
    </div>`;
  }catch(e){}
}

/* Delegate-Modus (?delegate=<token>): Eltern-Helfer am Spielfeldrand uebernimmt den
   Ticker – reduziertes UI (nur Kaderchips + Aktions-Buttons), keine Trainer-Rechte.
   Schreibt ausschliesslich ueber die security-definer-RPC ticker_post() mit dem
   Capability-Token; die Text-Engine (tickerPhrase) laeuft identisch zur Trainer-Seite. */
async function renderDelegateView(token){
  const root=document.createElement("div");
  root.style.cssText="max-width:440px;margin:0 auto;padding:16px;font-family:inherit;min-height:100vh;background:#f1f5f9";
  document.body.appendChild(root);
  root.innerHTML='<div style="text-align:center;padding:48px;color:#64748b">Lade...</div>';
  let m=null;
  try{
    /* v636: Der Helfer-Link sucht seinen Spieltag über eine Funktion. Vorher war die ganze Tabelle
       samt aller Helfer-Codes für jeden lesbar – wer einen Code las, konnte in den Ticker schreiben. */
    const r=await fetch(`${SB_URL}/rest/v1/rpc/matchday_by_token`,{method:"POST",headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_token:token})});
    const rows=r.ok?await r.json():[];
    m=(Array.isArray(rows)?rows[0]:rows)||null;
  }catch(e){}
  // v468: Der Helfer kann nur tickern, wenn der Trainer den Ticker gestartet hat.
  if(!m||m.ticker_open!==true){
    root.innerHTML='<div style="text-align:center;padding:48px;color:#5b6b81">Der Liveticker ist gerade nicht aktiv.<br>Frag den Trainer, ob der Link noch gilt.</div>';
    return;
  }
  let selected=null;
  /* v469: Bis hierher stand `KADER.map(...)` – und KADER bleibt im Helfer-Modus LEER,
     weil loadKader() ohne Trainer-Token an der RLS scheitert (steht so im Kommentar dort).
     Der Helfer sah also gar keine Namen; der Link war unbenutzbar. Die Kinder kommen
     jetzt ueber den Schluessel aus der RPC ticker_kader – zwei Bloecke wie beim Trainer,
     dazu die Torhueter, damit „Parade" nur bei ihnen erscheint. */
  let feld=[], weitere=[], twListe=[];
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rpc/ticker_kader`,{method:"POST",headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_token:token})});
    if(r.ok){ const j=await r.json(); if(j){ feld=j.feld||[]; weitere=j.weitere||[]; twListe=j.tw||[]; } }
  }catch(e){}
  const istTW=n=>twListe.includes(n);
  function draw(){
    const dauer=m.spieldauer_min||10;
    const minuteNow=mcMinuteLabel({half:m.half,clock_status:m.clock_status,started_at:m.started_at,paused_ms:m.paused_ms},dauer,m.halbzeiten||2);
    root.innerHTML=`
      <div style="text-align:center;margin:8px 0 16px">
        <img src="logo.png" style="width:56px;height:56px" alt="SV Adler Dellbrück">
        <div style="font-size:var(--s-karte);font-weight:800;color:#1e3a8a;margin-top:6px">Ticker-Helfer${teamLabelFromKey(m.datum)}${m.gegner?` · gegen ${elternEsc(m.gegner)}`:""}</div>
        <div style="font-size:var(--s-text);color:#64748b">Spielminute: ${elternEsc(minuteNow)} · Erst Kind, dann Aktion antippen.</div>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:14px;margin-bottom:12px">
        ${(()=>{ const chip=n=>`<button onclick="dgPick('${n.replace(/'/g,"")}')" aria-pressed="${selected===n}" style="min-height:44px;font-size:var(--s-text);padding:7px 10px;border-radius:16px;border:1px solid var(--rand-bedien);background:${selected===n?"#1e3a8a":"#f1f5f9"};color:${selected===n?"#fff":"#1e293b"};font-weight:${selected===n?800:400};cursor:pointer;font-family:inherit">${selected===n?"✓ ":""}${elternEsc(n)}</button>`;   // v878: aria-pressed + ✓
          if(!feld.length&&!weitere.length)return '<div style="font-size:var(--s-text);color:var(--text3);margin-bottom:12px">Für heute ist noch niemand eingetragen – frag kurz beim Trainer nach.</div>';
          return `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:${weitere.length?"8":"12"}px">${feld.map(chip).join("")}</div>
          ${weitere.length?`${feld.length?'<div style="display:flex;align-items:center;gap:8px;margin:2px 0 8px"><span style="flex:1;border-top:2px dashed #cbd5e1"></span><span style="font-size:var(--s-klein);font-weight:800;letter-spacing:.5px;color:var(--text3)">AUCH HEUTE DABEI</span><span style="flex:1;border-top:2px dashed #cbd5e1"></span></div>':""}
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">${weitere.map(chip).join("")}</div>`:""}`; })()}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button onclick="dgSend('tor')" ${selected?"":"disabled"} style="min-height:52px;border:none;border-radius:12px;background:#15803d;color:#fff;font-weight:700;font-size:var(--s-text);cursor:pointer">⚽ Tor!</button>
          <button onclick="dgSend('aktion')" ${selected?"":"disabled"} style="min-height:52px;border:none;border-radius:12px;background:#1a56db;color:#fff;font-weight:700;font-size:var(--s-text);cursor:pointer">👏 Starke Aktion</button>
          ${(selected&&istTW(selected))?`<button onclick="dgSend('parade')" style="min-height:52px;border:none;border-radius:12px;background:#854d0e;color:#fff;font-weight:700;font-size:var(--s-text);cursor:pointer;grid-column:span 2">🧤 Parade</button>`:""}
        </div>
        <button class="btn" onclick="dgSend('gegentor')" style="width:100%;margin-top:8px;min-height:44px;justify-content:center;font-size:var(--s-text)">Gegentor melden</button>
      </div>
      <div id="dg-status" style="text-align:center;font-size:var(--s-text);color:var(--text3);min-height:16px"></div>
      <div style="text-align:center;font-size:var(--s-klein);color:var(--text3);margin-top:14px">Danke fürs Mithelfen! · SV Adler Dellbrück e.V.</div>`;
  }
  window.dgPick=(n)=>{selected=(selected===n)?null:n;draw();};
  window.dgSend=async(typ)=>{
    const name=typ==="gegentor"?null:selected;
    const text=tickerPhrase(typ,name);
    const dauer=m.spieldauer_min||10;
    const minute=mcMinuteLabel({half:m.half,clock_status:m.clock_status,started_at:m.started_at,paused_ms:m.paused_ms},dauer,m.halbzeiten||2);
    const status=document.getElementById("dg-status");
    try{
      const r=await fetch(`${SB_URL}/rest/v1/rpc/ticker_post`,{method:"POST",headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_text:text,p_typ:typ,p_minute:minute})});
      const ok=r.ok?await r.json():false;
      if(status)status.textContent=ok?"✓ Gesendet: "+text:"Konnte nicht gesendet werden (zu schnell hintereinander?)";
    }catch(e){ if(status)status.textContent="Netzwerkfehler."; }
  };
  draw();
}

/* Read-only-Liveticker (?ticker=<key>): fokussierte Nur-Ansehen-Seite fuer alle Eltern,
   pro Team (key = Datum bzw. Datum__t2/__t3). Keine Eingabe, kein Login. Pollt die
   Ereignisse + berechnet die Spielminute live aus dem Uhr-Anker. Respektiert den
   Wolff-Fuss-Toggle (ticker_open=false -> RLS liefert 0 Zeilen + Hinweistext). */
let tickerViewTimer=null, tickerViewMinuteTimer=null, tickerViewClock=null;
async function renderTickerView(key){
  const konf=/__konf$/.test(key);                     // Konferenz: alle Teams eines Spieltags
  const baseDatum=konf?key.replace(/__konf$/,""):key;
  const keys=konf?[baseDatum,baseDatum+"__t2",baseDatum+"__t3"]:[key];
  const anon={'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY};
  const root=document.createElement("div");
  root.style.cssText="max-width:440px;margin:0 auto;padding:16px;font-family:inherit;min-height:100vh;background:#f1f5f9";
  document.body.appendChild(root);
  root.innerHTML=elternLoader("Liveticker wird geladen …");
  let adlerkasseHtml=""; // FEAT Z: Spenden-Button, einmal geladen (draw() laeuft alle 15s)
  let clocks={};         // key -> matchday-Zeile
  /* v504: Am Festivaltag hat jedes Team mehrere Spiele – der Spielplan (öffentlich lesbar)
     liefert je Runde Gegner, Feld und Stand, der Ticker bekommt einen Absatz je Spiel. */
  let plan=null, spieleJe={};
  async function loadPlan(){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(baseDatum)||typeof fstAdlerSpiele!=="function")return;
    try{
      const r=await fetch(`${SB_URL}/rest/v1/heimturnier?datum=eq.${encodeURIComponent(baseDatum)}&select=id,teams,plan,config&limit=1`,{headers:anon});
      const row=r.ok?(((await r.json())||[])[0]||null):null;
      plan=(row&&(row.plan||[]).length)?row:null; spieleJe=plan?fstAdlerSpiele(plan):{};
    }catch(e){}
  }
  const spieleVon=k=>{ const m=/__t(\d+)$/.exec(k); return spieleJe[m?parseInt(m[1]):1]||[]; };
  const teamName=k=>{ const m=/__t(\d+)$/.exec(k); return m?`Adler ${m[1]}`:"Adler 1"; };
  // Sichtbar am Spieltag und die drei Tage danach; ab dem vierten Tag nur noch der Endstand.
  const TICKER_SICHTBAR_TAGE=3;
  function tickerArchiviert(){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(baseDatum))return false;   // unerwarteter Schluessel: lieber zeigen
    const grenze=new Date(Date.now()-TICKER_SICHTBAR_TAGE*864e5).toISOString().slice(0,10);
    return baseDatum<grenze;
  }
  async function loadClocks(){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/matchday?datum=in.(${keys.map(encodeURIComponent).join(",")})&select=datum,gegner,half,clock_status,started_at,paused_ms,ticker_open,spieldauer_min,halbzeiten`,{headers:anon});
      const rows=r.ok?await r.json():[];
      clocks={}; rows.forEach(x=>clocks[x.datum]=x);
    }catch(e){}
  }
  function minuteFor(k){
    const c=clocks[k]; if(!c)return "";
    return mcMinuteLabel({half:c.half,clock_status:c.clock_status,started_at:c.started_at,paused_ms:c.paused_ms},c.spieldauer_min||10,c.halbzeiten||1);
  }
  async function draw(){
    let events=[];
    try{
      const r=await fetch(`${SB_URL}/rest/v1/ticker_events?datum=in.(${keys.map(encodeURIComponent).join(",")})&select=datum,text,typ,minute,runde,created_at&order=created_at.desc&limit=${konf?60:40}`,{headers:anon});
      events=r.ok?await r.json():[];
    }catch(e){}
    /* Bis v467 wurden hier ALLE Zeilen eines Teams ausgeblendet, sobald der Schalter
       gerade aus stand – nicht nur die neuen. Ein Tap auf „Ticker AUS" am Ende eines
       Turniertags nahm damit den ganzen Tag vom Netz und machte die Drei-Tage-Regel
       wirkungslos. Geschrieben wird ohnehin nur, solange der Ticker laeuft; was da ist,
       war also erlaubt und bleibt sichtbar (PO v468). */
    /* 3-Tage-Grenze (PO v467): „für den live ticker nach 3 tagen aber nicht mehr historisch
       sichtbar sein." Geloescht wird nichts – die Zeilen bleiben in der Datenbank und
       fuettern das Adler Nest. Nur der oeffentliche Link macht die Tuer zu: Aufbewahrung
       und Sichtbarkeit sind zwei verschiedene Dinge. Ein weitergeleiteter Link laeuft
       damit nicht ins Leere, sondern auf den Endstand. */
    if(tickerArchiviert()){
      clearInterval(tickerViewTimer); clearInterval(tickerViewMinuteTimer);
      let t=0,g=0; events.forEach(e=>{ if(e.typ==="tor")t++; else if(e.typ==="gegentor")g++; });
      const nix=!events.length;   // an diesem Tag wurde nie getickert – dann kein „0:0" erfinden
      const c0=clocks[key]||clocks[baseDatum]||{};
      const geg=c0.gegner?elternEsc(c0.gegner):"Gegner";
      const dStr=(()=>{ const d=new Date(baseDatum+"T12:00:00");
        return isNaN(d)?baseDatum:d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"}); })();
      root.innerHTML=`
        <div style="text-align:center;margin:8px 0 14px">
          <img src="logo.png" style="width:56px;height:56px" alt="SV Adler Dellbrück">
          <div style="font-size:var(--s-karte);font-weight:800;color:#1e3a8a;margin-top:6px">📣 Liveticker U9${konf?" · Konferenz":teamLabelFromKey(key)}</div>
          <div style="font-size:var(--s-text);color:#64748b">${dStr}</div>
        </div>
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;text-align:center">
          ${nix?'<div style="font-size:var(--s-text);color:#334155;line-height:1.5">Für diesen Spieltag gab es keinen Liveticker.</div>'
               :`<div style="font-size:var(--s-klein);font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:var(--text3)">Endstand</div>
          <div style="font-size:34px;font-weight:900;color:#1e3a8a;margin:4px 0">${t}:${g}</div>
          <div style="font-size:var(--s-text);color:#64748b">Adler U9 gegen ${geg}</div>
          <div style="font-size:var(--s-text);color:#334155;margin-top:14px;line-height:1.5">Der Liveticker dieses Spieltags ist beendet.<br>Die Höhepunkte stehen im Adler Nest.</div>`}
          <a href="${appRoot()}?heft" style="display:inline-block;margin-top:14px;min-height:46px;line-height:46px;padding:0 20px;border-radius:10px;background:#1e3a8a;color:#fff;text-decoration:none;font-weight:800;font-size:var(--s-karte)">📰 Adler Nest – in der Eltern-App</a>
        </div>
        <div style="text-align:center;font-size:var(--s-klein);color:var(--text3);margin-top:14px">SV Adler Dellbrück e.V.</div>`;
      return;
    }
    // B1: Applaus-Zähler des Spieltags (aggregiert über alle Teams via baseDatum)
    let claps=0; try{const cr=await fetch(`${SB_URL}/rest/v1/ticker_claps?datum=eq.${encodeURIComponent(baseDatum)}&select=count`,{headers:anon});if(cr.ok){const cj=await cr.json();claps=(cj[0]&&cj[0].count)||0;}}catch(e){}
    const clapBar=`<div style="text-align:center;margin-top:16px">
      <button class="btn btn-p" onclick="tvClap()" style="font-size:var(--s-karte)">👏 Applaus fürs Team</button>
      <div style="font-size:var(--s-text);color:#5b6b81;margin-top:8px"><span id="tv-claps" style="font-weight:800;color:#db2777">${claps}</span> mal geklatscht</div>
    </div>`;
    const foot=`${clapBar}${adlerkasseHtml}<div style="text-align:center;font-size:var(--s-klein);color:var(--text3);margin-top:14px">Nur-Ansehen · aktualisiert automatisch · SV Adler Dellbrück e.V.</div>`;

    if(konf){
      const aktive=keys.filter(k=>clocks[k]||events.some(e=>e.datum===k));
      const score=k=>{let t=0,g=0;events.forEach(e=>{if(e.datum!==k)return;if(e.typ==="tor")t++;else if(e.typ==="gegentor")g++;});return t+":"+g;};
      const board=aktive.length?aktive.map(k=>{
        const c=clocks[k], geg=c&&c.gegner?`gegen ${elternEsc(c.gegner)}`:"";
        return `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #f1f5f9">
          <span style="font-weight:800;color:#dc2626;min-width:62px">${teamName(k)}</span>
          <span style="font-size:var(--s-teil);font-weight:900;color:#1e3a8a">${score(k)}</span>
          <span style="flex:1;font-size:var(--s-klein);color:#64748b;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${geg}</span>
          <span style="font-size:var(--s-klein);color:var(--text3)">${elternEsc(minuteFor(k))}</span>
        </div>`;}).join(""):'<div style="font-size:var(--s-text);color:var(--text3)">Noch keine Teams aktiv.</div>';
      const feed=events.length?events.map(e=>`<div style="display:flex;gap:8px;align-items:baseline;padding:7px 0;border-bottom:1px solid #f1f5f9;font-size:var(--s-text)">
          <span style="font-size:var(--s-karte);flex:0 0 auto">${elTickerIcon(e.typ)}</span>
          <span><span style="font-size:var(--s-klein);font-weight:800;color:#dc2626;background:#fee2e2;border-radius:8px;padding:1px 6px;margin-right:4px">${teamName(e.datum)}${e.runde?` · R${e.runde}`:""}</span><strong style="color:#1e3a8a">${e.minute?elternEsc(e.minute):""}</strong> ${elternEsc(e.text)}</span>
        </div>`).join(""):'<div style="font-size:var(--s-text);color:var(--text3)">Noch keine Ereignisse. Die Konferenz startet mit dem Anpfiff!</div>';
      root.innerHTML=`
        <div style="text-align:center;margin:8px 0 14px">
          <img src="logo.png" style="width:56px;height:56px" alt="SV Adler Dellbrück">
          <div style="font-size:var(--s-karte);font-weight:800;color:#1e3a8a;margin-top:6px">📣 Liveticker U9 · Konferenz</div>
          <div style="font-size:var(--s-text);color:#64748b">alle Teams in einem Ticker</div>
        </div>
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:6px 14px;margin-bottom:10px">${board}</div>
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px">${feed}</div>
        ${foot}`;
      return;
    }
    // Einzelteam (unverändertes Verhalten)
    /* „Kein Ticker heute" gilt nur, solange nichts geschrieben wurde. Steht schon etwas
       da, bleibt der Verlauf – mit einem Hinweis, dass gerade nichts Neues kommt. */
    const c=clocks[key], aus=!(c&&c.ticker_open===true), wolffFuss=aus&&!events.length;
    const gegner=c&&c.gegner?` · gegen ${elternEsc(c.gegner)}`:"";
    root.innerHTML=`
      <div style="text-align:center;margin:8px 0 14px">
        <img src="logo.png" style="width:56px;height:56px" alt="SV Adler Dellbrück">
        <div style="font-size:var(--s-karte);font-weight:800;color:#1e3a8a;margin-top:6px">📣 Liveticker U9${teamLabelFromKey(key)}${gegner}</div>
        <div style="font-size:var(--s-text);color:#64748b"><span id="tv-minute">${elternEsc(minuteFor(key))}</span></div>
      </div>
      ${wolffFuss
        ? '<div style="text-align:center;font-size:var(--s-text);color:#64748b;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px">🤫 Trainer fokussieren sich zu 100% auf die Kids – kein Ticker heute.</div>'
        : `${aus?'<div style="text-align:center;font-size:var(--s-text);color:#64748b;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:9px;margin-bottom:8px">⏸️ Gerade läuft kein Spiel – der Ticker meldet sich wieder.</div>':""}
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px">
            ${(()=>{ const zeile=e=>`<div style="display:flex;gap:8px;align-items:baseline;padding:7px 0;border-bottom:1px solid #f1f5f9;font-size:var(--s-text)"><span style="font-size:var(--s-karte);flex:0 0 auto">${elTickerIcon(e.typ)}</span><span><strong style="color:#1e3a8a">${e.minute?elternEsc(e.minute):""}</strong> ${elternEsc(e.text)}</span></div>`;
              if(!events.length)return '<div style="font-size:var(--s-text);color:var(--text3)">Noch keine Ereignisse. Der Ticker startet mit dem Anpfiff – bleib dran!</div>';
              if(!events.some(e=>e.runde!=null)||typeof tickerAbsaetze!=="function")return events.map(zeile).join("");
              return tickerAbsaetze(events,spieleVon(key)).map(g=>`<div style="margin-bottom:10px"><div style="font-size:var(--s-klein);font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:#64748b;padding:6px 0 2px">${g.runde?`Runde ${g.runde}${g.spiel?` · gegen ${elternEsc(g.spiel.gegner)} · ${elternEsc(g.spiel.feldName)}${g.spiel.tore!=null?` · <span style="color:#1e3a8a">${g.spiel.tore}:${g.spiel.gegentore}</span>`:""}`:""}`:"Weitere Ereignisse"}</div>${g.events.map(zeile).join("")}</div>`).join(""); })()}
          </div>`}
      ${foot}`;
  }
  // B1: Applaus senden – optimistisch hochzählen + serverseitig via RPC (anon erlaubt).
  window.tvClap=async()=>{
    const el=document.getElementById("tv-claps"); if(el)el.textContent=(parseInt(el.textContent)||0)+1;
    try{navigator.vibrate&&navigator.vibrate(15);}catch(e){}
    try{const r=await fetch(`${SB_URL}/rest/v1/rpc/ticker_clap`,{method:"POST",headers:{...anon,'Content-Type':'application/json'},body:JSON.stringify({p_datum:baseDatum})});if(r.ok){const n=await r.json();if(el&&typeof n==="number")el.textContent=n;}}catch(e){}
  };
  await loadClocks(); await loadPlan();
  adlerkasseHtml=adlerkasseCardHtml(await adlerkasseLinkGet()); // FEAT Z
  await draw();
  // Minute jede Sekunde lokal (nur Einzelteam-Header); Ereignisse+Uhr alle 15s frisch ziehen.
  clearInterval(tickerViewMinuteTimer);
  if(!konf)tickerViewMinuteTimer=setInterval(()=>{const el=document.getElementById("tv-minute");if(el)el.textContent=minuteFor(key);},1000);
  clearInterval(tickerViewTimer);
  tickerViewTimer=setInterval(async()=>{if(document.hidden)return;await loadClocks();await loadPlan();await draw();},15000); // Hintergrund-Tab pollt nicht weiter
}

// Anonyme Lese-Hilfen der Eltern-Ansichten (Ticker, Einsatzzeiten; md-eltern-portal.js nutzt sie mit).
// v875: Der tote Block edLoad/edSignup/fgLoad/fgOffer/fgJoin (Tabellen eltern_dabei und
// fahrgemeinschaft, die es nicht gibt) ist entfernt; Mitfahren läuft über md-carpool.js.
function elternHeaders(){return {'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'};}
function elternEsc(s){return (s+'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

/* ── Der Termin ist die Quelle, matchday seine öffentliche Abschrift ─────────
   PO v406: „Die meisten Infos stehen doch schon im Termin selbst oder? also Ort,
   Trainingszeit, etc." und „Gegner Adresse ist doch auch im Termin bereits
   aufgeführt oder?" – beides stimmt: von sechs Feldern der Eltern-Info doppelten
   fünf den Termin.

   Warum die Tabelle trotzdem bleibt: `termine` ist NUR für Angemeldete lesbar
   (RLS `termine_read` gilt für authenticated), `matchday` hat eine eigene
   anon-Regel. Die Eltern-Seite ?match=<datum> und der Kalender-Export laufen
   ohne Anmeldung – sie können `termine` gar nicht lesen. matchday ist deshalb
   nicht die zweite Pflegestelle, sondern die veröffentlichte Teilmenge:
   Logistik, keine Namen, keine Bewertungen, kein trainer_status.

   Vorher war das eine echte Doppelpflege – und niemand pflegte doppelt. Ergebnis
   am 12.08.: 33 künftige Termine, 0 matchday-Zeilen; der Eltern-Link zeigte eine
   fast leere Karte, der Kalender-Export meldete „Keine kommenden Termine". */
function tmMatchdayProjektion(t){
  if(!t||!t.datum)return null;
  const istSpiel=(t.typ==="spiel"||t.typ==="turnier");
  const hhmm=v=>v?String(v).slice(0,5):"";
  const von=hhmm(t.uhrzeit), bis=hhmm(t.uhrzeit_ende);
  // Treffpunkt = wann UND wo man sich trifft; der Platz („vorne links") ist für
  // Eltern die eigentliche Auskunft, wenn die Anlage mehrere Felder hat.
  const treff=[hhmm(t.treffzeit)?hhmm(t.treffzeit)+" Uhr":"",(t.platz||"").trim()?"Platz "+String(t.platz).trim():""]
    .filter(Boolean).join(" · ");
  return {
    datum:t.datum, typ:t.typ||"spiel",
    gegner: istSpiel?((t.gegner||t.titel||"").trim()||null):null,
    ort:(t.ort||"").trim()||null,
    treffpunkt:treff||null,
    // führendes HH:MM bleibt erhalten – elternKalenderIcs liest genau das
    anpfiff: von?(bis?`${von}–${bis} Uhr`:`${von} Uhr`):null,
    published:true
  };
}
/* Schreibt die Abschrift. Nur die aufgeführten Spalten werden angefasst –
   `infos` und `gegner_adresse` (die einzigen Felder ohne Gegenstück im Termin)
   überleben jedes Speichern. */
async function tmMatchdaySync(t){
  const p=tmMatchdayProjektion(t); if(!p)return false;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/matchday?on_conflict=datum`,{method:"POST",
      headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify(p)});
    return r.ok||r.status===201;
  }catch(e){return false;}
}
// Trainer-Editor für die Eltern-Info: nur noch das, was im Termin NICHT steht.
async function mdOpen(datum,typ){
  typ=typ||"spiel";
  let cur={};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/matchday?datum=eq.${encodeURIComponent(datum)}&select=*`,{headers:sbAuthHeaders()});
    if(!sbCheck401(r)&&r.ok){const rows=await r.json();if(rows.length)cur=rows[0];}
  }catch(e){}
  // Der Termin selbst – erst aus der geladenen Liste, sonst nachschlagen.
  let t=(typeof TM_TERMINE!=="undefined"&&(TM_TERMINE||[]).find(x=>x.datum===datum&&(!typ||x.typ===typ)))||null;
  if(!t){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/termine?datum=eq.${encodeURIComponent(datum)}&select=*&order=uhrzeit.asc.nullslast&limit=1`,{headers:sbAuthHeaders()});
      if(!sbCheck401(r)&&r.ok)t=(await r.json())[0]||null;
    }catch(e){}
  }
  const p=tmMatchdayProjektion(t)||{};
  const modal=document.createElement("div");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto";
  modal.style.zIndex=zOben(9999);  // ueber einen evtl. schon offenen Dialog legen
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const istSpiel=(typ==="spiel"||typ==="turnier");
  // Aus dem Termin übernommen – hier bewusst NUR zum Lesen. Zwei Eingabefelder für
  // dieselbe Angabe laufen sonst auseinander, und dann gilt die falsche.
  const zeile=(ico,lbl,val)=>`<div style="display:flex;gap:8px;padding:6px 0;border-bottom:var(--border)">
    <span style="width:18px">${ico}</span>
    <div style="min-width:0"><div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text3)">${lbl}</div>
    <div style="font-size:var(--s-text);font-weight:600${val?"":";color:var(--text3);font-weight:400"}">${val?esc(val):"– nicht im Termin hinterlegt –"}</div></div></div>`;
  const ausDemTermin=`<div style="background:var(--surface2);border-radius:10px;padding:10px 12px;margin-bottom:12px">
    <div style="font-size:var(--s-klein);font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin-bottom:4px">Aus dem Termin</div>
    ${istSpiel?zeile("⚽","Gegner",p.gegner):""}
    ${zeile("📍","Ort / Adresse",p.ort)}
    ${zeile("⏰","Treffpunkt",p.treffpunkt)}
    ${zeile(typ==="training"?"🕐":"🔔",typ==="training"?"Trainingszeit":"Anpfiff",p.anpfiff)}
    <div style="font-size:var(--s-klein);color:var(--text3);margin-top:8px;line-height:1.45">Diese Angaben pflegst du am Termin selbst („✏️ Bearbeiten"). Beim Speichern hier werden sie für die Eltern veröffentlicht.</div>
  </div>`;
  const gegnerAdresse=`<div class="mg" style="margin-bottom:8px"><label for="md-gegner_adresse">Adresse des Gegners <span style="font-weight:400;color:var(--text3)">– nur falls abweichend vom Ort oben</span></label>
      <div style="display:flex;gap:6px">
        <input type="text" id="md-gegner_adresse" value="${esc(cur.gegner_adresse||"")}" placeholder="Straße, Ort..." style="flex:1;min-width:0">
        <button class="btn btn-sm" onclick="mdMapsSearch()" title="Auf Karte suchen"><i class="ti ti-map-search"></i></button>
      </div>
      <div style="font-size:var(--s-klein);color:var(--text3);margin-top:2px">Leer lassen ist der Normalfall – die Route führt dann zum Ort aus dem Termin.</div>
    </div>`;
  modal.innerHTML=`<div style="background:var(--surface);border-radius:var(--rl);padding:16px;max-width:400px;width:100%;max-height:90vh;overflow-y:auto">
    <div style="font-weight:700;margin-bottom:4px">Eltern-Info · ${typ==="training"?"🏃 Training":"⚽ Spiel"} · ${/^\d{4}-\d{2}-\d{2}$/.test(datum)?new Date(datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}):esc(datum)}</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:12px">Nur Logistik – für die Eltern sichtbar. Keine Bewertungen.</div>
    ${ausDemTermin}
    ${istSpiel?gegnerAdresse:""}
    <div class="mg" style="margin-bottom:10px"><label for="md-infos">Infos (frei)</label><textarea id="md-infos" rows="2" style="resize:none" placeholder="z. B. Trikot mitbringen, Kuchen für den Kiosk">${esc(cur.infos||"")}</textarea></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-p" onclick="mdSave('${datum}','${typ}',this)"><i class="ti ti-device-floppy"></i>Speichern</button>
      <button class="btn" onclick="mdShareLink('${datum}')"><i class="ti ti-share"></i>Eltern-Link</button>
      <button class="btn" onclick="this.closest('div[style*=fixed]').remove()">Schließen</button>
    </div>
  </div>`;
  modal._termin=t;   // mdSave schreibt die Termin-Angaben gleich mit
  document.body.appendChild(modal);
}
function mdMapsSearch(){
  const q=(document.getElementById("md-gegner_adresse")?.value||document.getElementById("md-gegner")?.value||"").trim();
  if(!q){toast("Erst Gegner oder Adresse eintippen","err");return;}
  window.open("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q),"_blank","noopener");
}
async function mdSave(datum,typ,btn){
  const g=id=>document.getElementById("md-"+id)?.value.trim()||"";
  /* Speichern heißt: die Termin-Angaben veröffentlichen UND die zwei eigenen Felder
     sichern – in EINEM Upsert. Sonst hinge die Eltern-Seite an einem zweiten Klick. */
  const t=btn&&btn.closest("div[style*=fixed]")?btn.closest("div[style*=fixed]")._termin:null;
  const body=Object.assign({datum,typ:typ||"spiel",published:true},tmMatchdayProjektion(t)||{},
    {gegner_adresse:g("gegner_adresse")||null, infos:g("infos")||null});
  try{
    const r=await fetch(`${SB_URL}/rest/v1/matchday?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify(body)});
    if(sbCheck401(r))return;
    if(r.ok||r.status===201)toast("Eltern-Info gespeichert ✓");else toast("Fehler beim Speichern","err");
  }catch(e){toast("Netzwerkfehler","err");}
}
function mdShareLink(datum){
  const url=appRoot()+"?match="+encodeURIComponent(datum);
  const text=`⚽ Spieltag-Infos U9 (${datum}):\n${url}`;
  if(navigator.share){navigator.share({title:"Spieltag U9",text,url}).catch(()=>{});}
  else{navigator.clipboard?.writeText(url).then(()=>toast("Eltern-Link kopiert ✓"),()=>frageText({emoji:"🔗",titel:"Eltern-Link",sub:"Link markieren und kopieren, dann weiterschicken.",wert:url,ja:"Fertig",markieren:true}));}
}

// Rotations-Timer: faire Einsatzzeiten am Spieltag. Feld/Bank, Timer mit Piepton,
// Wechselvorschlag nach längster Bankzeit.
let rotField=[], rotBench=[], rotBenchSec={}, rotFieldSec={}, rotTimerId=null, rotElapsed=0, rotIntervalMin=5, rotTW=null;
/* v503 PO: „Beim Wechseltimer wäre es gut, wenn man die Positionen auch verschieben kann … damit
   ich weiß, wer wo spielt und wen ich gegen wen wechsel." rotSel: der zuerst angetippte Spieler;
   der zweite Tipp entscheidet – Feld↔Feld tauscht die Positionen, Feld↔Bank wechselt gezielt,
   derselbe Spieler nochmal = auf die Bank. Ziehen mit dem Finger macht dasselbe (rotDragInit). */
let rotSel=null; // HOTFIX 12: rotFieldSec = Spielzeit
// Feldgröße folgt der aktuellen Spielform (FORMATIONS): Funino 3, 4+1 = 4, 5+1 = 5.
function rotFieldSize(){ return ((typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{fieldCount:5}).fieldCount; }
// HOTFIX 11: Torwart (Fest) bewusst setzen/entfernen – aus Feld & Bank raus, rotiert getrennt.
function rotSetTW(name){ if(!name)return; rotField=rotField.filter(n=>n!==name); rotBench=rotBench.filter(n=>n!==name); rotTW=name; rotRenderAll(); }
function rotClearTW(){ if(rotTW&&!rotBench.includes(rotTW)&&!rotField.includes(rotTW))rotBench.push(rotTW); rotTW=null; rotRenderAll(); }
// HOTFIX 13: räumliches Mini-Feld – Feldspieler an den echten Formations-Positionen,
// TW im Tor, Spielzeit (grün) auf jedem Chip. Antippen = auf die Bank (rotMove).
function rotFieldSpatialHtml(){
  const form=(typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{slots:[]};
  const slots=form.slots||[];
  const fieldSlots=slots.filter(s=>s.rk!=="tw");
  const twSlot=slots.find(s=>s.rk==="tw");
  const chipF=(n,x,y,tw,rolle)=>{const reco=!tw&&istRecovery(n); const sel=!tw&&rotSel===n;
    return `<button data-rot-name="${esc(n)}" onclick="${tw?'rotClearTW()':`rotTap('${n.replace(/'/g,"")}')`}" aria-pressed="${sel?"true":"false"}" title="${tw?'Torwart entfernen':(reco?'Kürzlich krank – heute Belastung dosieren':(sel?'Gewählt – zweiten Spieler antippen zum Tauschen, nochmal antippen = Bank':'Antippen zum Wählen, ziehen zum Tauschen'))}" style="position:absolute;left:${x}%;top:${y}%;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;border:${sel?'3px solid #facc15':(reco?'3px solid #f97316':'2px solid #fff')};background:${tw?'#f59e0b':'#1e3a8a'};color:#fff;font-weight:700;cursor:${tw?'pointer':'grab'};box-shadow:0 2px 6px rgba(0,0,0,.35)${sel?',0 0 0 4px rgba(250,204,21,.35)':''};display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;padding:0;font-family:inherit;touch-action:none">
    <span style="font-size:var(--s-klein)">${reco?"🩹":(getKader(n)?.nr!=null?getKader(n).nr:(tw?"🥅":""))}</span>
    <span style="max-width:42px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--s-klein)">${esc((n||"").split(" ").slice(-1)[0])}</span>
    <span data-rot-sec="${esc(n)}" data-rot-on="f" style="font-size:var(--s-klein);color:#bbf7d0">${fmtSec(rotFieldSec[n]||0)}</span></button>
    ${rolle?`<span aria-hidden="true" style="position:absolute;left:${x}%;top:calc(${y}% + 25px);transform:translateX(-50%);font-size:var(--s-klein);font-weight:700;color:#dcfce7;background:rgba(0,0,0,.28);border-radius:8px;padding:1px 6px;white-space:nowrap;pointer-events:none">${esc(rolle)}</span>`:""}`;};
  /* Freie Position: gestrichelter Kreis mit dem Rollennamen – Ziel für einen Bankspieler. */
  const leer=(x,y,rolle,i)=>`<button data-rot-leer="${i}" onclick="rotTap('')" aria-label="${esc(rolle)} frei" style="position:absolute;left:${x}%;top:${y}%;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;border:2px dashed rgba(255,255,255,.6);background:rgba(255,255,255,.08);color:#fff;font-size:var(--s-klein);font-weight:700;cursor:pointer;font-family:inherit;line-height:1.1;padding:0 3px">${esc(rolle)}</button>`;
  let h='<div style="position:relative;width:100%;max-width:300px;margin:0 auto 4px;aspect-ratio:3/4;background:linear-gradient(#2d7d2d,#256b25);border-radius:12px;border:2px solid rgba(255,255,255,.35);overflow:hidden">';
  h+='<div style="position:absolute;left:6%;right:6%;top:50%;height:1px;background:rgba(255,255,255,.3)"></div>';
  h+='<div style="position:absolute;left:50%;top:50%;width:46px;height:46px;border:1px solid rgba(255,255,255,.25);border-radius:50%;transform:translate(-50%,-50%)"></div>';
  fieldSlots.forEach((s,i)=>{ const n=rotField[i]; h+=n?chipF(n,s.x,s.y,false,s.role):leer(s.x,s.y,s.role||"frei",i); });
  rotField.slice(fieldSlots.length).forEach((n,i)=>{ h+=chipF(n,50,40+i*8,false,""); });   // mehr Spieler als Positionen (Spielform ohne Slots)
  if(rotTW&&twSlot)h+=chipF(rotTW,twSlot.x,twSlot.y,true,"");
  h+='</div>';
  return h;
}
/* v1056: Wechsel sichtbar machen – wer den Platz tauscht, wandert dorthin, statt umzuspringen. Gemessen wird je Ansicht
   (① und ②) vor und nach dem Zeichnen. Zwischen Feld und Bank fliegt eine Kopie über beiden (das Feld schneidet ab);
   wer neu auf dem Feld steht, bekommt kurz einen Ring. Der Stand selbst gilt sofort, die Bewegung ist nur Anzeige. */
let _rotLos=null;   // Ablagepunkt nach dem Ziehen: von dort geht es weiter, nicht vom alten Platz
function rotLagen(){
  const m=new Map();
  ["auf-panel","rot-live"].forEach(id=>{ const box=document.getElementById(id); if(!box)return;
    box.querySelectorAll("[data-rot-name]").forEach(el=>{ const r=el.getBoundingClientRect(); if(r.width)m.set(id+"|"+el.dataset.rotName,{x:r.left+r.width/2,y:r.top+r.height/2,bank:!!el.closest("[data-rot-bank]")}); }); });
  return m;
}
function rotWandern(vorher){
  const los=_rotLos; _rotLos=null;
  document.querySelectorAll("body > .rot-flug").forEach(x=>x.remove());
  if(_frRuhig()||!document.body.animate)return;
  const zeit={duration:480,easing:"cubic-bezier(.3,.8,.3,1)"};
  rotLagen().forEach((n,key)=>{
    const [id,name]=[key.slice(0,key.indexOf("|")),key.slice(key.indexOf("|")+1)];
    const el=[...document.getElementById(id).querySelectorAll("[data-rot-name]")].find(x=>x.dataset.rotName===name);
    let v=vorher.get(key); if(!v||!el)return;
    const wechsel=v.bank!==n.bank;
    if(los&&los.name===name&&los.box===id)v={x:los.x,y:los.y};
    const dx=v.x-n.x, dy=v.y-n.y; if(Math.hypot(dx,dy)<3)return;
    if(!wechsel){ el.animate([{translate:`${dx}px ${dy}px`},{translate:"0px 0px"}],zeit); return; }
    const flug=el.cloneNode(true);
    ["data-rot-name","onclick","title","aria-pressed"].forEach(a=>flug.removeAttribute(a));
    flug.querySelectorAll("[data-rot-sec]").forEach(x=>x.removeAttribute("data-rot-sec"));
    flug.className="rot-flug"; flug.setAttribute("aria-hidden","true"); flug.tabIndex=-1;
    flug.style.cssText+=`;position:fixed;left:${n.x}px;top:${n.y}px;transform:translate(-50%,-50%);margin:0;z-index:10080;pointer-events:none`;
    document.body.appendChild(flug);
    el.animate([{opacity:0},{opacity:0}],{duration:zeit.duration});
    const a=flug.animate([{translate:`${dx}px ${dy}px`},{translate:"0px 0px"}],zeit);
    a.onfinish=a.oncancel=()=>flug.remove();
    if(!n.bank)el.animate([{outline:"0 solid #22c55e",outlineOffset:"0px"},{outline:"4px solid #22c55e",outlineOffset:"3px",offset:.3},{outline:"0 solid #22c55e",outlineOffset:"8px"}],{duration:900,delay:zeit.duration});
  });
}
/* Zwei Tipps: der erste wählt, der zweite entscheidet. */
let _rotKlickBis=0;   // bis dahin ist ein Klick der Nachläufer eines Ziehens
function rotTap(name){
  if(Date.now()<_rotKlickBis)return;
  const aufFeld=rotField.includes(name), aufBank=rotBench.includes(name);
  if(!rotSel){
    if(aufFeld){ rotSel=name; rotRenderAll(); return; }
    if(aufBank){ if(rotField.length<rotFieldSize()){ rotMove(name); return; } rotSel=name; rotRenderAll(); return; }
    return;
  }
  if(!name){ if(rotBench.includes(rotSel)){ const n=rotSel; rotSel=null; rotMove(n); } return; }   // freie Position angetippt
  if(rotSel===name){ const n=rotSel; rotSel=null; if(aufFeld)rotMove(n); else rotRenderAll(); return; }
  rotDropAuf(rotSel,name);
}
/* Ein Spieler (gewählt oder gezogen) landet auf einem Ziel: Name eines anderen Spielers,
   „bank" oder „leer" (freie Position). Dieselbe Regel für Tippen und Ziehen. */
function rotDropAuf(von,auf){
  rotSel=null;
  const vonFeld=rotField.indexOf(von), aufFeld=rotField.indexOf(auf);
  const vonBank=rotBench.includes(von);
  if(auf==="bank"){ if(vonFeld>=0)rotMove(von); else rotRenderAll(); return; }
  if(auf==="leer"){ if(vonBank)rotMove(von); else rotRenderAll(); return; }
  if(vonFeld>=0&&aufFeld>=0){ const t=rotField[vonFeld]; rotField[vonFeld]=rotField[aufFeld]; rotField[aufFeld]=t; rotRenderAll(); return; }   // Positionen tauschen
  if(vonFeld>=0&&rotBench.includes(auf)){ rotWechsel(auf,von,vonFeld); return; }   // Feldspieler raus, Bankspieler auf seine Position
  if(vonBank&&aufFeld>=0){ rotWechsel(von,auf,aufFeld); return; }
  if(vonBank&&rotBench.includes(auf)){ rotSel=auf; rotRenderAll(); return; }
  rotRenderAll();
}
function rotWechsel(rein,raus,slot){
  rotBench=rotBench.filter(n=>n!==rein); rotField[slot]=rein; rotBench.push(raus);
  if(rotTimerId){ rotLogSub(raus,"aus"); rotLogSub(rein,"ein"); }
  rotRenderAll();
}
/* Ziehen mit dem Finger – einmal für das ganze Dokument, weil Feld und Bank in ① und ② stehen.
   Erst ab 8 px Bewegung wird gezogen; ein Tipp bleibt ein Tipp. Nach dem Ziehen zählt der
   nachlaufende Klick nicht (rotTap prüft _rotKlickBis), sonst holte er den gerade auf die Bank
   gezogenen Spieler gleich wieder aufs Feld. */
let _rotDrag=null;
function rotDragInit(){
  if(rotDragInit.fertig)return; rotDragInit.fertig=true;
  document.addEventListener("pointerdown",e=>{
    const chip=e.target.closest&&e.target.closest("[data-rot-name]"); if(!chip||e.button)return;
    _rotDrag={name:chip.dataset.rotName,x0:e.clientX,y0:e.clientY,geist:null,id:e.pointerId,chip};
  });
  document.addEventListener("pointermove",e=>{
    const d=_rotDrag; if(!d||e.pointerId!==d.id)return;
    if(!d.geist){
      if(Math.hypot(e.clientX-d.x0,e.clientY-d.y0)<8)return;
      d.geist=d.chip.cloneNode(true);
      d.geist.style.cssText+=";position:fixed;left:0;top:0;z-index:10090;pointer-events:none;opacity:.88;transform:translate(-50%,-50%);margin:0";
      document.body.appendChild(d.geist);
      try{d.chip.setPointerCapture(e.pointerId);}catch(x){}
    }
    d.geist.style.left=e.clientX+"px"; d.geist.style.top=e.clientY+"px";
    if(e.cancelable)e.preventDefault();
  },{passive:false});
  const ende=e=>{
    const d=_rotDrag; if(!d||e.pointerId!==d.id)return; _rotDrag=null;
    if(!d.geist)return;
    d.geist.remove();
    _rotKlickBis=Date.now()+350;   // der Klick nach dem Loslassen landet auf einem neu gezeichneten Chip – er zählt nicht
    const el=document.elementFromPoint(e.clientX,e.clientY);
    const ziel=el&&el.closest&&el.closest("[data-rot-name],[data-rot-leer],[data-rot-bank]");
    if(!ziel)return;
    const box=ziel.closest("#auf-panel,#rot-live"); if(box)_rotLos={name:d.name,x:e.clientX,y:e.clientY,box:box.id};
    if(ziel.hasAttribute("data-rot-name")){ const n=ziel.dataset.rotName; if(n&&n!==d.name)rotDropAuf(d.name,n); return; }
    if(ziel.hasAttribute("data-rot-leer")){ rotDropAuf(d.name,"leer"); return; }
    rotDropAuf(d.name,"bank");
  };
  document.addEventListener("pointerup",ende);
  document.addEventListener("pointercancel",()=>{ if(_rotDrag&&_rotDrag.geist)_rotDrag.geist.remove(); _rotDrag=null; });
}
// Korrektur 3: Der Torwart wird separat gehalten – er steht im Tor und rotiert NICHT
// mit den Feldspielern. Nur die Feldspieler wechseln zwischen Feld und Bank.
function rotSeedFromSquad(squad){
  const form=(typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{tw:true,fieldCount:5};
  rotTW=null; rotSel=null; // HOTFIX 11: Torwart-Slot startet LEER – der Trainer setzt ihn bewusst (rotSetTW)
  const outfield=squad.filter(n=>n!==rotTW);
  rotField=outfield.slice(0,form.fieldCount);
  rotBench=outfield.slice(form.fieldCount);
  rotBenchSec={};rotFieldSec={};squad.forEach(n=>{rotBenchSec[n]=0;rotFieldSec[n]=0;}); // HOTFIX 12
  rotElapsed=0;
}
function rotRenderControls(){
  const box=document.getElementById("rot-panel");
  if(!box)return;
  const running=!!rotTimerId;
  box.innerHTML=`
    <!-- v703 PO (Bildschirmfoto): „Kacheln sind verschoben“ – „Reset“ brach allein in die nächste
         Zeile. Jetzt fest: oben Abstand, darunter Start und Reset nebeneinander in voller Breite. -->
    <div class="rot-zeile"><label for="rot-interval">Wechsel alle</label>
      <select id="rot-interval" onchange="rotIntervalMin=parseInt(this.value)">
        ${[3,4,5,6,7].map(m=>`<option value="${m}"${m===rotIntervalMin?" selected":""}>${m} Min.</option>`).join("")}
      </select></div>
    <div class="rot-knoepfe">
      <button class="btn btn-p" id="rot-startbtn" onclick="rotToggle()">${running?'<i class="ti ti-player-pause"></i>Pause':'<i class="ti ti-player-play"></i>Start'}</button>
      <button class="btn" onclick="rotReset()"><i class="ti ti-refresh"></i>Reset</button>
    </div>
    <div id="rot-live"></div>`;
  rotDragInit();
}
/* Phase 7-A: Magic Button – nominierte Spieler optimal aufs Feld der aktuellen
   Spielform verteilen. 4+1 nutzt den echten Kombinator (calcBestCombos, gedeckelt),
   Funino/5+1 nutzen eine Greedy-Verteilung nach Gesamtscore (kein Brute-Force ->
   kein Einfrieren). Torwart separat. Ergebnis ist frei nachjustierbar. */
/* v858 (Charles 18.11.2026): „Feld & Bank fair besetzen“ rechnete 55 % Einsatzzeit und 45 % Gesamt-
   bewertung und stellte bei 4+1 die Positionen nach Bewertung – ab der ersten Bewertungsrunde wären
   bevorzugt höher bewertete Kinder gestartet. Jetzt: Wer startet, entscheidet allein die Einsatzzeit
   der Saison (wenig gespielt = startet, sonst Kader-Reihenfolge). Die Rollen – auch das Tor – bekommt,
   wer sie am seltensten gespielt hat (Rollen-Erfahrung aus den Startaufstellungen, md-teams.js).
   Die Bewertung fließt nicht ein. */
const AUF_RK={aufpasser:"auf",flitzer_l:"fll",flitzer_r:"flr",jaeger:"jaeg",tw:"tw"};
function aufRollenVerteilen(starter,slots,byKid,reihe){
  const zahl=(n,r)=>((byKid[n]||{})[r])||0, ges=n=>((byKid[n]||{}).total)||0, frei=starter.slice(), feld=[];
  slots.forEach(sl=>{
    if(!frei.length){ feld.push(null); return; }
    const r=AUF_RK[sl.rk]||"auf";
    const best=frei.slice().sort((a,b)=>zahl(a,r)-zahl(b,r)||ges(a)-ges(b)||reihe.indexOf(a)-reihe.indexOf(b))[0];
    feld.push(best); frei.splice(frei.indexOf(best),1);
  });
  return feld.filter(Boolean);
}
async function magicLineup(){
  const squad=(typeof nominierteSpieler==="function"?nominierteSpieler():[]);
  const form=(typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{tw:true,fieldCount:5};
  const need=form.fieldCount+(form.tw?1:0);
  if(squad.length<need){toast(`Zu wenige nominierte Spieler (${squad.length}/${need}) für ${tbFormation}`,"err");return;}
  let byKid={};
  try{ if(typeof rollenExpFetch==="function")byKid=((await rollenExpFetch())||{}).byKid||{}; }catch(e){}
  const zahl=(n,r)=>((byKid[n]||{})[r])||0;
  const twKinder=squad.filter(n=>getKader(n)?.tw);
  const keeper=form.tw&&twKinder.length?twKinder.slice().sort((a,b)=>zahl(a,"tw")-zahl(b,"tw")||squad.indexOf(a)-squad.indexOf(b))[0]:null;
  const outfieldPool=squad.filter(n=>n!==keeper);
  // Saison-Fairness: kumulierte Einsatzzeiten laden (best-effort). Wenig gespielt -> startet.
  const minutes={}; let fair=false;
  try{const r=await fetch(`${SB_URL}/rest/v1/einsatzzeiten?select=spieler,feld_sek`,{headers:sbAuthHeaders()});if(r.ok){const rows=await r.json();rows.forEach(x=>{if(x.spieler)minutes[x.spieler]=(minutes[x.spieler]||0)+(x.feld_sek||0);});fair=rows.length>0;}}catch(e){}
  const ranked=fair?outfieldPool.slice().sort((a,b)=>(minutes[a]||0)-(minutes[b]||0)||squad.indexOf(a)-squad.indexOf(b)):outfieldPool.slice();
  const starter=ranked.slice(0,form.fieldCount);
  const slots=(form.slots||[]).filter(sl=>sl.rk!=="tw");
  rotTW=keeper; rotSel=null;
  rotField=slots.length?aufRollenVerteilen(starter,slots,byKid,ranked):starter;
  rotBench=ranked.filter(n=>!rotField.includes(n));
  // Neue Startaufstellung = neuer Anfang: Bank- UND Feldzeiten auf 0. Vorher blieben die
  // Feldzeiten stehen und der Wechselvorschlag rechnete mit Zahlen von vorhin.
  rotBenchSec={};rotFieldSec={};squad.forEach(n=>{rotBenchSec[n]=0;rotFieldSec[n]=0;});rotElapsed=0;
  rotRenderControls();rotRenderAll();
  toast(fair?"⚖️ Fair besetzt – wenig gespielte Kinder starten, Rollen nach Erfahrung":"Feld & Bank besetzt – Rollen nach Erfahrung, frei anpassbar");
}
function fmtSec(s){const m=Math.floor(s/60),ss=s%60;return m+":"+(ss<10?"0":"")+ss;}
// Wechselvorschlag als eigener Helper: längste Bankzeit rein für kürzeste Bankzeit
// (= längste Feldzeit). Ändert sich sekündlich, daher separat updatebar (rotTickLite).
function rotSuggHtml(){
  if(!(rotBench.length&&rotField.length))return "";
  const benchTop=[...rotBench].sort((a,b)=>rotBenchSec[b]-rotBenchSec[a])[0];
  const fieldTired=[...rotField].sort((a,b)=>rotBenchSec[a]-rotBenchSec[b])[0];
  return `<div style="padding:8px 10px;background:#fef9c3;border:1px solid #fde047;border-radius:var(--r);font-size:var(--s-text);color:#854d0e;margin-bottom:10px">🔁 Vorschlag: <strong>${esc(benchTop)}</strong> (Bank ${fmtSec(rotBenchSec[benchTop])}) rein für <strong>${esc(fieldTired)}</strong></div>`;
}
function rotRenderLive(){
  const live=document.getElementById("rot-live");
  if(!live)return;
  const rest=rotIntervalMin*60-rotElapsed;
  // HOTFIX 12: jeder Chip zeigt seine Zeit – grün = Spielzeit (Feld), rot = Bankzeit.
  // data-rot-sec/-on markieren den Zeit-Span, damit rotTickLite ihn pro Sekunde
  // punktgenau aktualisieren kann, ohne das ganze Panel neu zu bauen.
  const chip=rotBankChip;   // v502/v503: eine Chip-Definition für ① und ②
  const recoNamen=[...rotField,...rotBench].filter(istRecovery);
  const recoHinweis=recoNamen.length?`<div style="padding:8px 10px;background:#fff7ed;border:1px solid #fdba74;border-radius:var(--r);font-size:var(--s-text);color:#9a3412;margin-bottom:10px">🩹 <strong>${recoNamen.map(esc).join(", ")}</strong> ${recoNamen.length===1?"war":"waren"} kürzlich krank – heute Einsatzzeit bewusst dosieren.</div>`:"";
  /* v502: Torwart-Zeile und Kapitän stehen in „① Aufstellung" (aufRender); hier bleibt, was
     während des Spiels zählt – Countdown, Vorschlag, Feld und Bank. */
  live.innerHTML=`
    <div id="rot-cd" style="text-align:center;font-size:30px;font-weight:800;color:${rest<=10?"#dc2626":"var(--text)"};margin-bottom:8px">${fmtSec(Math.max(0,rest))}</div>
    ${recoHinweis}
    <div id="rot-sugg">${rotSuggHtml()}</div>
    ${rotFeldBankHtml(chip)}`;
}
/* Feld und Bank – dieselbe Ansicht in ① (Aufstellung) und ② (Wechseltimer). Beide zeigen
   denselben Zustand (rotField, rotBench); ein Tipp an einer Stelle zeichnet beide neu. */
function rotFeldBankHtml(chip){
  return `<div style="font-size:var(--s-text);font-weight:700;color:var(--text2);margin-bottom:4px">Feld (${rotField.length}/${rotFieldSize()})</div>
    ${rotFieldSpatialHtml()}
    <div style="font-size:var(--s-text);font-weight:700;color:var(--text2);margin:10px 0 6px">Bank (${rotBench.length})</div>
    <div data-rot-bank="1" style="display:flex;flex-wrap:wrap;gap:6px;min-height:44px;padding:4px;border:1px dashed var(--rand-bedien);border-radius:12px">${rotBench.map(n=>chip(n,false)).join("")||'<span style="font-size:var(--s-klein);color:var(--text3);align-self:center">Bank leer – Feldspieler hierher ziehen</span>'}</div>
    <div style="font-size:var(--s-klein);color:var(--text3);margin-top:8px">Antippen wählt, der zweite Tipp tauscht (Feld↔Feld: Position, Feld↔Bank: Wechsel) · nochmal antippen = Bank · oder einfach ziehen · 🟢 Spielzeit / 🔴 Bankzeit.</div>`;
}
function rotBankChip(n,onField){
  const sek=onField?(rotFieldSec[n]||0):(rotBenchSec[n]||0);
  const tcol=onField?"#15803d":"#dc2626";
  const reco=istRecovery(n);
  const rand=reco?"2px solid #f97316":"var(--border-s)";
  const sel=rotSel===n;
  return `<button data-rot-name="${esc(n)}" onclick="rotTap('${n.replace(/'/g,"")}')" aria-pressed="${sel?"true":"false"}" title="${reco?'Kürzlich krank – heute Belastung dosieren':'Antippen = aufs Feld, auf einen Feldspieler ziehen = gezielt wechseln'}" style="font-size:var(--s-text);padding:8px 10px;min-height:44px;border:${sel?"2px solid #facc15":rand};border-radius:16px;background:${sel?"#fef9c3":(onField?"#dcfce7":"var(--surface2)")};color:var(--text);font-family:inherit;cursor:grab;display:inline-flex;align-items:center;gap:6px;touch-action:none">${reco?"🩹 ":""}${getKader(n)?.nr?`<span style="font-weight:500;color:var(--text3)">${getKader(n).nr}</span>`:""}${esc(n)}<span data-rot-sec="${esc(n)}" data-rot-on="${onField?"f":"b"}" style="font-size:var(--s-klein);font-weight:700;color:${tcol}">${fmtSec(sek)}</span></button>`;
}
/* v502 ① Aufstellung: Torwart fest, „Feld & Bank fair besetzen", das Mini-Feld mit Bank.
   Der Kader dieses Teams steht im Kachelkopf; die Einteilung wird oben geändert. */
function aufRender(){
  const box=document.getElementById("auf-panel"); if(!box)return;
  const rotForm=(typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{tw:true};
  let twRow="";
  if(rotForm.tw){
    if(rotTW){
      twRow=`<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--amber-bg);border:1px solid var(--amber);border-radius:var(--r);font-size:var(--s-text);color:var(--text);margin-bottom:10px">🥅 <strong>Torwart (Fest): ${esc(rotTW)}</strong><button class="btn btn-sm" onclick="rotClearTW()" style="margin-left:auto;min-width:44px;min-height:44px;font-size:var(--s-text)">entfernen</button></div>`;
    }else{
      const opts=[...rotField,...rotBench].map(n=>`<option value="${esc(n)}">${getKader(n)?.nr?getKader(n).nr+" ":""}${esc(n)}</option>`).join("");
      twRow=`<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--amber-bg);border:1px dashed var(--amber);border-radius:var(--r);font-size:var(--s-text);color:var(--text);margin-bottom:10px">🥅 <strong>Torwart (Fest):</strong><select onchange="rotSetTW(this.value)" style="flex:1;min-height:44px;padding:6px 8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)"><option value="">wählen…</option>${opts}</select></div>`;
    }
  }
  const label=((typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{label:tbFormation}).label;
  box.innerHTML=`${twRow}
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <span style="font-size:var(--s-klein);color:var(--text2)">Spielform <b>${esc(label||"")}</b></span>
      <button class="btn btn-sm" onclick="magicLineup()" title="Verteilt den Kader dieses Teams auf Feld und Bank – wenig gespielte Kinder starten" style="margin-left:auto;min-height:44px">🪄 Feld &amp; Bank fair besetzen</button>
    </div>
    ${rotFeldBankHtml(rotBankChip)}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn btn-sm" style="min-height:44px" onclick="aufTeilen()"><i class="ti ti-share"></i>Teilen</button>
      <button class="btn btn-sm" style="min-height:44px" onclick="aufBild()"><i class="ti ti-photo"></i>Als Bild</button>
      <button class="btn btn-sm" style="min-height:44px" onclick="aufBild(true)"><i class="ti ti-printer"></i>Drucken</button>
    </div>`;
  rotDragInit();
}
/* v858: Teilen, Bild und Drucken – vorher nur auf der Seite „Aufstellung“ (4+1), jetzt am Mini-Feld
   für jede Spielform. Die Positionen kommen aus FORMATIONS (Rolle und Lage je Slot). */
function aufPositionen(){
  const form=(typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{slots:[],label:tbFormation};
  let i=0;
  return {label:form.label||tbFormation,pos:(form.slots||[]).map(sl=>({role:sl.role,x:sl.x,y:sl.y,name:sl.rk==="tw"?(rotTW||""):(rotField[i++]||"")})),bank:rotBench.slice()};
}
function aufTitel(){ const t=(typeof teamLabelFromKey==="function"&&typeof spieltagKey==="function")?teamLabelFromKey(spieltagKey()):""; const d=(typeof spieltagRawDate==="function")?spieltagRawDate():""; return `⚽ Aufstellung U9${t}${d?" · "+new Date(d+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}):""}`; }
function aufTeilen(){
  const a=aufPositionen();
  const text=[aufTitel()+" · "+a.label,"",...a.pos.map(p=>`${p.role}: ${p.name||"– offen –"}`),"","Bank: "+(a.bank.length?a.bank.join(", "):"–")].join("\n");
  if(navigator.share){navigator.share({title:"Aufstellung U9",text}).catch(()=>{});return;}
  try{navigator.clipboard.writeText(text).then(()=>toast("Aufstellung kopiert ✓"),()=>toast("Kopieren nicht möglich","err"));}catch(e){toast("Kopieren nicht möglich","err");}
}
function aufBild(drucken){
  const a=aufPositionen(), W=600, PITCH=690, BENCH=160, H=PITCH+BENCH;
  const c=document.createElement("canvas"); c.width=W; c.height=H; const ctx=c.getContext("2d");
  ctx.fillStyle="#2d6a2d";ctx.fillRect(0,0,W,PITCH);
  ctx.strokeStyle="rgba(255,255,255,.4)";ctx.lineWidth=3;ctx.strokeRect(16,16,W-32,PITCH-32);
  ctx.beginPath();ctx.arc(W/2,PITCH/2,70,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle="#1e293b";ctx.fillRect(0,PITCH,W,BENCH);
  ctx.textAlign="center";
  a.pos.forEach(p=>{
    const x=16+(W-32)*p.x/100, y=16+(PITCH-60)*p.y/100;
    ctx.fillStyle="rgba(255,255,255,.85)";ctx.font="12px Arial";ctx.textBaseline="alphabetic";ctx.fillText(p.role,x,y-26);
    ctx.textBaseline="middle";ctx.font="bold 16px Arial";
    const disp=p.name||"– offen –", pw=Math.max(54,ctx.measureText(disp).width+28), ph=38;
    ctx.fillStyle=p.name?"#1e3a8a":"#64748b";
    if(typeof tbRoundRect==="function")tbRoundRect(ctx,x-pw/2,y-ph/2,pw,ph,ph/2); else ctx.rect(x-pw/2,y-ph/2,pw,ph);
    ctx.fill();ctx.strokeStyle="rgba(255,255,255,.9)";ctx.lineWidth=2.5;ctx.stroke();ctx.fillStyle="#fff";ctx.fillText(disp,x,y);
  });
  ctx.textAlign="left";ctx.textBaseline="top";ctx.fillStyle="rgba(255,255,255,.6)";ctx.font="bold 12px Arial";ctx.fillText("AUSWECHSELBANK",24,PITCH+16);
  ctx.fillStyle="#fff";ctx.font="15px Arial";
  let line="",yy=PITCH+42; (a.bank.length?a.bank:["–"]).forEach(w=>{ const t=line?line+"   ·   "+w:w; if(ctx.measureText(t).width>W-48&&line){ctx.fillText(line,24,yy);yy+=24;line=w;} else line=t; }); if(line)ctx.fillText(line,24,yy);
  ctx.textAlign="center";ctx.fillStyle="rgba(255,255,255,.92)";ctx.font="bold 20px Arial";ctx.textBaseline="alphabetic";
  ctx.fillText(aufTitel().replace("⚽ ","")+" · "+a.label,W/2,PITCH-14);
  if(drucken){
    const url=c.toDataURL("image/png"), w=window.open("","_blank");
    if(!w){toast("Druckfenster blockiert – „Als Bild“ und dann drucken","err");return;}
    w.document.write(`<!doctype html><title>Aufstellung U9</title><style>body{margin:0}img{width:100%;max-width:600px;display:block;margin:auto}</style><img src="${url}" onload="setTimeout(()=>print(),200)">`); w.document.close(); return;
  }
  c.toBlob(async blob=>{
    if(!blob){toast("Bild konnte nicht erzeugt werden","err");return;}
    const file=new File([blob],"aufstellung-u9.png",{type:"image/png"});
    if(navigator.canShare&&navigator.canShare({files:[file]})){ try{await navigator.share({files:[file],title:"Aufstellung U9"});}catch(e){} }
    else{ const l=document.createElement("a");l.href=URL.createObjectURL(blob);l.download="aufstellung-u9.png";document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(l.href),5000);toast("Bild heruntergeladen ✓"); }
  },"image/png");
}
/* Ein Tipp an einer Stelle zeichnet beide Ansichten neu (① und ②). */
function rotRenderAll(){ const vorher=rotLagen(); rotRenderLive(); aufRender(); rotWandern(vorher); aufSichern(); }
/* ── v793 · Die Aufstellung am Spieltag bleibt stehen ─────────────────────────────────────────────
   Charles 06.11.: „Wenn ich die Aufstellung änder, soll das direkt gespeichert werden, wenn ich die Seite schließe.“
   Torwart, Feld und Bank (rotTW, rotField, rotBench) lagen nur im Speicher und waren nach dem Neuladen weg – die App
   setzte sie aus der Nominierung neu. Jetzt: jede Änderung geht nach 0,7 s lokal UND in die Tabelle spieltag_aufstellung
   (ein Eintrag je Spieltag und Team, Schlüssel wie spieltagKey()); beim Schließen oder Wegwechseln der Seite sofort.
   Beim Aufbauen der Seite wird die gespeicherte Aufstellung gegen die Nominierung gehalten: wer nicht (mehr) nominiert ist,
   fliegt raus, wer neu dazukam, steht auf der Bank. Ohne die Tabelle (Migration fehlt) bleibt es bei lokal. */
const AUF_LS="adler_spieltag_auf";
/* v858: Beim ersten Anpfiff eines Spiels wird die Startaufstellung mit Rollen festgehalten (daten.start) –
   die Rollen-Matrix und „fair besetzen“ zählen sie. Spätere Wechsel ändern sie nicht. */
let _aufStart=null;
function aufRollenJetzt(){
  const form=(typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{};
  const slots=(form.slots||[]).filter(sl=>sl.rk!=="tw"), rollen={};
  slots.forEach((sl,i)=>{ const n=rotField[i]; if(!n)return; const r=AUF_RK[sl.rk]||"auf"; (rollen[r]=rollen[r]||[]).push(n); });
  return {tw:(form.tw!==false&&rotTW)||null,rollen,form:tbFormation,t:Date.now(),key:(typeof spieltagKey==="function")?spieltagKey():""};
}
function aufStartMerken(){
  if((_aufStart&&_aufStart.key===spieltagKey())||!rotField.length)return;   // je Spieltag und Team nur der erste Anpfiff
  _aufStart=aufRollenJetzt();
  if(typeof rollenExpClear==="function")rollenExpClear();
  aufSichern(); aufSofortSichern(false);
}
let _aufStumm=false, _aufTimer=null, _aufGeaendert=false, _aufSnap=null, _aufTabelleFehlt=false;
function _aufLokalLesen(){ try{ return JSON.parse(localStorage.getItem(AUF_LS)||"{}")||{}; }catch(e){ return {}; } }
function aufSichern(){
  if(_aufStumm||typeof spieltagKey!=="function")return;
  _aufGeaendert=true;
  _aufSnap={key:spieltagKey(),daten:{tw:rotTW||null,feld:rotField.slice(),bank:rotBench.slice(),form:tbFormation,t:Date.now(),...(_aufStart&&_aufStart.key===spieltagKey()?{start:_aufStart}:{})}};   // Schnappschuss: ein Teamwechsel danach schreibt nichts ins falsche Team
  clearTimeout(_aufTimer); _aufTimer=setTimeout(()=>aufSofortSichern(false),700);
}
async function aufSofortSichern(ende){
  clearTimeout(_aufTimer);
  const sn=_aufSnap; if(!sn)return; _aufSnap=null;
  try{
    const l=_aufLokalLesen(), grenze=Date.now()-30*864e5;
    Object.keys(l).forEach(k=>{ if(!l[k]||(l[k].t||0)<grenze)delete l[k]; });
    l[sn.key]=sn.daten; localStorage.setItem(AUF_LS,JSON.stringify(l));
  }catch(e){}
  if(_aufTabelleFehlt||typeof sbToken!=="function"||!sbToken())return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/spieltag_aufstellung?on_conflict=schluessel`,{method:"POST",keepalive:!!ende,
      headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates,return=minimal'},
      body:JSON.stringify({schluessel:sn.key,daten:sn.daten,updated_at:new Date().toISOString()})});
    if(r.status===404)_aufTabelleFehlt=true;
  }catch(e){/* lokal ist gesichert */}
}
/* Gespeicherte Aufstellung auf die jetzige Nominierung anwenden. false = nichts getan (andere Spielform, keine Nominierung). */
function aufAnwenden(d){
  const squad=(typeof nominierteSpieler==="function")?nominierteSpieler():[];
  if(!squad.length||!d||d.form!==tbFormation)return false;
  const form=(typeof FORMATIONS!=="undefined"&&FORMATIONS[tbFormation])||{tw:true,fieldCount:5};
  const ok=new Set(squad), belegt=new Set();
  const nimm=n=>{ if(typeof n==="string"&&ok.has(n)&&!belegt.has(n)){ belegt.add(n); return true; } return false; };
  const tw=(form.tw!==false&&nimm(d.tw))?d.tw:null;
  const feld=(Array.isArray(d.feld)?d.feld:[]).filter(nimm).slice(0,form.fieldCount);
  const rest=squad.filter(n=>n!==tw&&!feld.includes(n));
  const alt=(Array.isArray(d.bank)?d.bank:[]).filter(n=>rest.includes(n));
  const bank=alt.concat(rest.filter(n=>!alt.includes(n)));
  _aufStart=d.start?{...d.start,key:spieltagKey()}:null;   // v858: Startaufstellung dieses Spiels bleibt erhalten
  _aufStumm=true;
  try{ rotTW=tw; rotField=feld; rotBench=bank; rotSel=null; rotRenderControls(); rotRenderAll(); }
  finally{ _aufStumm=false; }
  return true;
}
async function aufLaden(){
  if(typeof spieltagKey!=="function"||rotTimerId)return;
  const key=spieltagKey();
  if(_aufStart&&_aufStart.key!==key)_aufStart=null;   // v858: anderer Spieltag oder anderes Team
  let d=_aufLokalLesen()[key]||null;
  if(!_aufTabelleFehlt&&typeof sbToken==="function"&&sbToken()){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/spieltag_aufstellung?schluessel=eq.${encodeURIComponent(key)}&select=daten`,{headers:sbAuthHeaders()});
      if(r.status===404)_aufTabelleFehlt=true;
      else if(r.ok){ const rows=await r.json(); const s=rows[0]&&rows[0].daten; if(s&&(!d||(s.t||0)>=(d.t||0)))d=s; }
    }catch(e){}
  }
  // inzwischen selbst etwas geändert, Timer läuft oder anderes Team geöffnet → die Gespeicherte nicht darüberlegen
  if(!d||_aufGeaendert||rotTimerId||key!==spieltagKey())return;
  aufAnwenden(d);
}
if(typeof window!=="undefined"&&!window._aufRaus){
  window._aufRaus=true;
  window.addEventListener("pagehide",()=>{ aufSofortSichern(true); });
  document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="hidden")aufSofortSichern(true); });
}
function rotMove(name){
  rotSel=null;
  let richtung=null;
  if(rotField.includes(name)){rotField=rotField.filter(n=>n!==name);rotBench.push(name);richtung="aus";}
  else if(rotBench.includes(name)){
    if(rotField.length>=rotFieldSize()){toast("Feld ist voll ("+rotFieldSize()+") – erst jemanden rausnehmen","err");return;}
    rotBench=rotBench.filter(n=>n!==name);rotField.push(name);richtung="ein";
  }
  if(richtung&&rotTimerId)rotLogSub(name,richtung); // HOTFIX 12: nur echte Wechsel im laufenden Spiel loggen
  rotRenderAll();
}
// HOTFIX 12: Ein-/Auswechslung in match_substitutions loggen (Fairness-Beweis). Best-effort.
async function rotLogSub(spieler,richtung){
  const datum=spieltagKey();
  const minute=(typeof mcState!=="undefined"&&mcState)?mcMinuteLabel(mcState,typeof mcSpieldauer!=="undefined"?mcSpieldauer:10,typeof mcHalbzeiten!=="undefined"?mcHalbzeiten:1):"";
  let tid=null; try{tid=await terminIdForDatum(datum);}catch(e){}
  const runde=(typeof teamRundeJetzt==="function")?teamRundeJetzt():null;   // v504
  sbQueuedPost("match_substitutions",{datum,termin_id:tid,spieler,richtung,minute,feld_sek:rotFieldSec[spieler]||0,bank_sek:rotBenchSec[spieler]||0,runde});
}
/* v702: EIN Tonerzeuger für den ganzen Spieltag. Bis v701 entstand bei jedem Piep ein neuer –
   aus dem Timer heraus, nicht aus einem Tipp. Das iPhone lässt so einen stumm. rotTonBereit()
   läuft beim Anpfiff (ein Tipp) und schaltet ihn frei; das iPhone kann nicht vibrieren, der
   Ton ist dort das einzige Signal. */
let _rotTon=null;
function rotTonBereit(){
  try{
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
    if(!_rotTon||_rotTon.state==="closed")_rotTon=new AC();
    if(_rotTon.state==="suspended")_rotTon.resume();
    return _rotTon;
  }catch(e){ return null; }
}
function rotBeep(freq,dauer){
  try{
    const ctx=rotTonBereit();if(!ctx)return;
    const o=ctx.createOscillator();const g=ctx.createGain();
    o.connect(g);g.connect(ctx.destination);o.type="sine";o.frequency.value=freq||880;
    g.gain.setValueAtTime(.25,ctx.currentTime);o.start();
    o.stop(ctx.currentTime+(dauer||.45));
  }catch(e){}
}
/* v702 PO: „kann das Handy vibrieren, wenn der Wechselcountdown noch 15 Sekunden läuft?“
   Einmal je Wechsel, genau bei 0:15 – rotElapsed steigt um eins je Sekunde. */
const ROT_VORWARNUNG_SEK=15;
function rotVorwarnung(){
  try{navigator.vibrate&&navigator.vibrate([200,100,200]);}catch(e){}
  try{ if(typeof uhrMeldung==="function")uhrMeldung("⏳ Gleich Wechsel","Noch "+ROT_VORWARNUNG_SEK+" Sekunden.",{vibrate:[200,100,200]}); }catch(e){}   // v974
  rotBeep(660,.25);
  const cd=document.getElementById("rot-cd"); if(cd){ cd.classList.remove("rot-blink"); void cd.offsetWidth; cd.classList.add("rot-blink"); }
}
// Perf: pro Sekunde nur die Textknoten (Countdown, Chip-Zeiten, Wechselvorschlag)
// aktualisieren statt das ganze Panel via innerHTML neu zu bauen. Fehlt die erwartete
// Struktur (z.B. direkt nach Tab-Wechsel), meldet der Rückgabewert false -> voller Render.
function rotTickLite(){
  const cd=document.getElementById("rot-cd");
  const live=document.getElementById("rot-live");
  if(!cd||!live)return false;
  const restRaw=rotIntervalMin*60-rotElapsed;
  cd.textContent=fmtSec(Math.max(0,restRaw));
  cd.style.color=restRaw<=10?"#dc2626":"var(--text)";
  document.querySelectorAll("[data-rot-sec]").forEach(el=>{   // v502: auch die Kopie in „① Aufstellung"
    const n=el.getAttribute("data-rot-sec");
    const onField=el.getAttribute("data-rot-on")==="f";
    el.textContent=fmtSec((onField?rotFieldSec[n]:rotBenchSec[n])||0);
  });
  const sg=document.getElementById("rot-sugg");
  if(sg)sg.innerHTML=rotSuggHtml();
  return true;
}
/* v797: Der Timer zählt nach der Uhr, nicht nach Aufrufen. Im Hintergrund (Display aus, App
   gewechselt) drosselt der Browser setInterval – vorher blieb die Wechseluhr dann stehen.
   _rotLetzt = Zeitpunkt, bis zu dem schon gezählt wurde; ohne Start (direkter Aufruf) zählt ein Aufruf = 1 s. */
let _rotLetzt=null;
function rotTick(){
  const jetzt=Date.now();
  let d=1;
  if(_rotLetzt!==null){ d=Math.floor((jetzt-_rotLetzt+50)/1000); if(d<1)return; _rotLetzt+=d*1000; }
  const ivl=rotIntervalMin*60, vorher=rotElapsed;
  rotElapsed+=d;
  if(ivl>0)uhrRest(ivl-(rotElapsed%ivl),"bis zum Wechsel");   // v975
  rotBench.forEach(n=>{rotBenchSec[n]=(rotBenchSec[n]||0)+d;});
  rotField.forEach(n=>{rotFieldSec[n]=(rotFieldSec[n]||0)+d;}); // HOTFIX 12: Spielzeit der Feldspieler
  if(rotTW)rotFieldSec[rotTW]=(rotFieldSec[rotTW]||0)+d; // Torwart spielt auch (feste Position)
  if(ivl>ROT_VORWARNUNG_SEK&&vorher<ivl-ROT_VORWARNUNG_SEK&&rotElapsed>=ivl-ROT_VORWARNUNG_SEK&&rotElapsed<ivl)rotVorwarnung();
  if(rotElapsed>=ivl){
    rotElapsed=rotElapsed%ivl;rotBeep();try{navigator.vibrate&&navigator.vibrate([100,60,100]);}catch(e){}
    try{ if(typeof uhrMeldung==="function")uhrMeldung("🔁 Wechsel","Jetzt durchwechseln."); }catch(e){}   // v974: auch an die Uhr
  }
  rotPersistCtr+=d;
  if(rotPersistCtr>=30){rotPersistCtr=0;rotPersistTimes();} // Faire Einsatzzeiten: alle 30s sichern
  if(!rotTickLite())rotRenderLive(); // punktgenaues Text-Update; sonst voller Render
}
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible"&&rotTimerId)rotTick(); });
// Idempotente Start/Stop-Funktionen (statt reinem Toggle), damit die Spieluhr den
// Rotations-Timer sicher mitsteuern kann, ohne einen bereits korrekten Zustand zu kippen.
function rotStart(){ rotTonBereit(); if(!rotTimerId&&rotElapsed===0)aufStartMerken(); if(!rotTimerId){_rotLetzt=Date.now();rotTimerId=setInterval(rotTick,1000);requestWakeLock();} rotRenderControls();rotRenderLive(); }
function rotStop(){ if(rotTimerId){rotTick();clearInterval(rotTimerId);rotTimerId=null;} _rotLetzt=null; rotPersistTimes(); rotRenderControls();rotRenderLive(); }
function rotToggle(){ if(rotTimerId)rotStop(); else rotStart(); }
// Faire Einsatzzeiten: aktuelle Feldzeit je Spieler in Supabase sichern (best-effort, Trainer-Auth).
let rotPersistCtr=0;
async function rotPersistTimes(){
  if(typeof sbToken==="function"&&!sbToken())return;
  const datum=spieltagKey();
  const all=new Set([...rotField,...rotBench,...(rotTW?[rotTW]:[])]);
  const payload=[...all].map(n=>({datum,spieler:n,feld_sek:rotFieldSec[n]||0}));
  if(!payload.length)return;
  // Offline-hart: über die Sync-Queue -> am Platz ohne Netz wird es zuverlässig nachgetragen.
  try{ await sbQueuedPost("einsatzzeiten?on_conflict=datum,spieler",payload,"resolution=merge-duplicates"); }catch(e){}
}
/* PO v399: „wenn ich den Wechsel timer resete dann sollten auch die Spielzeiten der
   Spieler reseten oder?" – ja. Vorher wurden nur der Zähler und die BANK-Zeiten
   genullt, die Feldzeiten liefen weiter: nach dem Reset stand 4:00 auf der Uhr und
   2:54 neben einem Kind. Ein halber Reset ist schlimmer als keiner, weil man ihm nicht
   ansieht, was er stehen gelassen hat.
   Weil das die erfassten Einsatzzeiten dieses Spiels verwirft, wird gefragt – und die
   Nullen werden auch gespeichert, sonst käme die alte Zahl beim nächsten Laden zurück. */
/* ═══ v974 · Timer an die Uhr (Charles 26.11.: „Ist es technisch möglich, Teile der App wie Countdown, Wechseltimer,
   Übungstimer auf eine Smartwatch zu übertragen?“ – Stufe 1 beschlossen) ═══
   Eine Web-App kann keine Uhren-App ersetzen; aber Android spiegelt Benachrichtigungen vom Handy auf die gekoppelte Uhr.
   Liegt in md-matchcard.js (Welle 2, nur Trainer und Eltern), nicht in core.js: die schlanke Turnierseite (v899) lädt core.js
   und hat ein Größenbudget. Aufrufer aus Welle 1 (stTimerWhistle) prüfen mit typeof.
   Deshalb meldet jedes Timer-Signal (Abpfiff, Wechsel, Vorwarnung) zusätzlich eine Benachrichtigung mit kräftigem
   Vibrationsmuster – nur wenn der Trainer es auf diesem Gerät eingeschaltet hat (localStorage, je Gerät) und die
   Erlaubnis erteilt ist. Gleicher tag „adler-uhr“: die neue Meldung ersetzt die alte, statt sich zu stapeln.
   Grenze: Die App muss auf dem Handy offen sein – bei gesperrtem Gerät bremst der Browser die Zeitgeber. */
const UHR_KEY="adler_uhr_meldung";
function uhrMeldungAn(){ try{ return localStorage.getItem(UHR_KEY)==="1"; }catch(e){ return false; } }
async function uhrMeldung(titel,text,opt){
  opt=opt||{};
  if(!opt.test&&!uhrMeldungAn())return false;
  if(typeof Notification==="undefined"||Notification.permission!=="granted")return false;
  const jetzt=Date.now();
  if(!opt.test&&uhrMeldung._z&&jetzt-uhrMeldung._z<1500)return false;   // zwei Signale im selben Moment: eine Meldung
  uhrMeldung._z=jetzt;
  const ordner=/\/eltern\//.test(location.pathname)?"./eltern/":"./trainer/";
  const o={body:text||"",tag:"adler-uhr",renotify:true,vibrate:opt.vibrate||[400,150,400,150,400],data:{url:ordner}};
  try{
    const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();
    if(reg&&reg.showNotification){
      o.icon=new URL("logo.png",reg.scope).href; o.badge=new URL("badge-adler.png",reg.scope).href;
      await reg.showNotification(titel,o); return true;
    }
  }catch(e){}
  try{ new Notification(titel,o); return true; }catch(e){ return false; }
}
async function uhrMeldungSchalten(an){
  if(an){
    if(typeof Notification==="undefined"){ if(typeof toast==="function")toast("Dieses Gerät kann keine Benachrichtigungen anzeigen","err"); return uhrMeldungRender(); }
    let p=Notification.permission;
    if(p==="default"){ try{ p=await Notification.requestPermission(); }catch(e){} }
    if(p!=="granted"){ if(typeof toast==="function")toast("Benachrichtigungen sind für die App gesperrt – in den Einstellungen des Handys erlauben","err"); return uhrMeldungRender(); }
  }
  try{ localStorage.setItem(UHR_KEY,an?"1":"0"); }catch(e){}
  if(typeof toast==="function")toast(an?"⌚ Timer melden sich jetzt auch an der Uhr":"Timer melden sich nur noch am Handy");
  uhrMeldungRender();
}
async function uhrMeldungTest(){
  const ok=await uhrMeldung("⌚ Test an die Uhr","Kommt diese Meldung an deiner Uhr an und vibriert sie? Dann klappt es auch mit den Timern.",{test:true});
  if(typeof toast==="function")toast(ok?"Test gesendet – schau auf deine Uhr":"Test nicht gesendet – erst einschalten und Benachrichtigungen erlauben",ok?undefined:"err");
}
function uhrMeldungOpen(){
  document.getElementById("uhr-modal")?.remove();
  const m=document.createElement("div"); m.id="uhr-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Timer an die Uhr");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.style.zIndex=(typeof zOben==="function")?zOben(10004):10004;
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:480px;width:100%;margin:auto">
    ${typeof mdlHead==="function"?mdlHead("uhr-modal","⌚","Timer an die Uhr","Abpfiff, Wechsel und Vorwarnung vibrieren am Handgelenk","var(--blue)"):"<b>⌚ Timer an die Uhr</b>"}
    <div id="uhr-inhalt"></div></div>`;
  document.body.appendChild(m);
  uhrMeldungRender();
}
function uhrMeldungRender(){
  const box=document.getElementById("uhr-inhalt"); if(!box)return;
  const an=uhrMeldungAn(), erlaubt=typeof Notification!=="undefined"&&Notification.permission==="granted";
  const gesperrt=typeof Notification!=="undefined"&&Notification.permission==="denied";
  const knopf=(aktiv,v,txt)=>`<button type="button" class="seg-btn${aktiv?" active":""}" aria-pressed="${aktiv?"true":"false"}" onclick="uhrMeldungSchalten(${v})">${txt}</button>`;
  box.innerHTML=`<div style="font-size:var(--s-text);line-height:1.5;margin-bottom:10px">Jeder Timer-Pfiff kommt zusätzlich als Benachrichtigung – deine Uhr zeigt sie und vibriert, wenn sie Meldungen vom Handy anzeigt (Galaxy Watch: in der Galaxy-Wearable-App unter „Benachrichtigungen“ die Adler-App bzw. Chrome erlauben und „Immer auf beiden anzeigen“ wählen – sonst kommen die Meldungen bei offener App nur aufs Handy).</div>
    <div class="seg-ctrl" id="uhr-schalter" role="group" aria-label="Timer an die Uhr">${knopf(!an,false,"Aus")}${knopf(an,true,"An")}</div>
    ${an?`<div style="font-size:var(--s-text);font-weight:700;margin:14px 0 6px">⏱️ Restzeit jede Minute (leise)</div>
    <div class="seg-ctrl" id="uhr-rest" role="group" aria-label="Restzeit jede Minute">${[[false,"Aus"],[true,"An"]].map(([v,t])=>`<button type="button" class="seg-btn${uhrRestAn()===v?" active":""}" aria-pressed="${uhrRestAn()===v?"true":"false"}" onclick="uhrRestSchalten(${v})">${t}</button>`).join("")}</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:4px">Die Meldung auf der Uhr wird zu jeder vollen Minute still ersetzt: „Noch 3 Min.“ – vibriert wird nur bei Vorwarnung und Abpfiff.</div>`:""}
    ${gesperrt?`<div style="font-size:var(--s-klein);color:var(--red-text,#b91c1c);margin-top:8px">Benachrichtigungen sind für die App gesperrt. Erlauben in den Einstellungen des Handys (App-Info → Benachrichtigungen).</div>`:""}
    <button type="button" class="btn" id="uhr-test" onclick="uhrMeldungTest()" style="width:100%;min-height:48px;margin-top:12px"${an&&erlaubt?"":" disabled"}>⌚ Test an die Uhr</button>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:8px;line-height:1.45">Gilt nur für dieses Handy. Die App muss während des Trainings offen bleiben – bei gesperrtem Handy kommen die Meldungen verspätet.</div>`;
}

/* v975 · Restzeit an die Uhr (Charles 26.11.: „Mehr als vibrieren geht nicht? Also z. B. die Zeit als Countdown anzuzeigen?“ –
   gewählt: stille Minuten-Meldung). Läuft ein Timer, ersetzt die App ihre Benachrichtigung (gleicher tag „adler-uhr“) zu jeder
   vollen Minute leise durch „⏱️ Noch n Min.“ – ohne Vibration, ohne erneutes Melden (silent, renotify false). Vorwarnung,
   Wechsel und Abpfiff ersetzen sie wie bisher mit Vibration. Gezählt wird abgerundet: bei 2:59 steht „Noch 2 Min.“, unter einer
   Minute „Noch weniger als 1 Min.“. Sekunden gehen nicht – die Weiterleitung zur Uhr ist für Sekundentakt nicht gebaut. */
const UHR_REST_KEY="adler_uhr_rest";
function uhrRestAn(){ try{ return localStorage.getItem(UHR_REST_KEY)==="1"; }catch(e){ return false; } }
let _uhrRestLetzt="";
async function uhrRest(sek,was){
  if(!uhrMeldungAn()||!uhrRestAn())return false;
  if(typeof Notification==="undefined"||Notification.permission!=="granted")return false;
  sek=Math.floor(Number(sek)||0); if(sek<=0)return false;
  if(uhrMeldung._z&&Date.now()-uhrMeldung._z<20000)return false;   // Abpfiff, Wechsel, Vorwarnung bleiben 20 s stehen
  const min=Math.floor(sek/60), schl=String(was||"")+"|"+min;
  if(schl===_uhrRestLetzt)return false;
  _uhrRestLetzt=schl;
  const titel=min>=1?`⏱️ Noch ${min} Min.`:"⏱️ Noch weniger als 1 Min.";
  const o={body:String(was||""),tag:"adler-uhr",renotify:false,silent:true,data:{url:/\/eltern\//.test(location.pathname)?"./eltern/":"./trainer/"}};
  try{
    const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();
    if(reg&&reg.showNotification){ o.icon=new URL("logo.png",reg.scope).href; o.badge=new URL("badge-adler.png",reg.scope).href; await reg.showNotification(titel,o); return true; }
  }catch(e){}
  return false;
}
function uhrRestSchalten(an){
  try{ localStorage.setItem(UHR_REST_KEY,an?"1":"0"); }catch(e){}
  _uhrRestLetzt="";
  if(typeof toast==="function")toast(an?"⏱️ Die Uhr zeigt jetzt jede Minute die Restzeit":"Restzeit auf der Uhr aus");
  uhrMeldungRender();
}
async function rotReset(){   // v874: async – die Rückfrage ist ein Fenster der App
  const gespielt=Object.values(rotFieldSec||{}).some(v=>v>0);
  if(gespielt&&!await frageJaNein({emoji:"🔄",titel:"Wechsel-Timer zurücksetzen?",text:"Die erfassten Spielzeiten dieses Spiels werden dabei auf 0:00 gesetzt.",ja:"Zurücksetzen",ton:"rot"}))return;
  if(_aufStart&&typeof spieltagKey==="function"&&_aufStart.key===spieltagKey())_aufStart=null;   // v858: Reset = Neustart, der nächste Anpfiff zählt
  if(rotTimerId){clearInterval(rotTimerId);rotTimerId=null;}
  _rotLetzt=null;
  rotElapsed=0;
  Object.keys(rotBenchSec).forEach(n=>rotBenchSec[n]=0);
  Object.keys(rotFieldSec).forEach(n=>rotFieldSec[n]=0);
  if(gespielt)rotPersistTimes();
  rotRenderControls();rotRenderAll();
}

