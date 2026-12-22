/* ═══════════════════════════════════
   KIDS-MODE "DIE KABINE" (Phase 11-P) – kindersicheres Vollbild (read-only), Exit nur
   ueber Mathe-Aufgabe. Inhalt: Team-Galerie (opt-in Fotos), Quiz, Missionen.
   isKidsMode ist ein UX-Schloss (versteckt Editierbares) – die echte Sicherheit bleibt
   die RLS: die Eltern-Session kann ohnehin nur das eigene Kind schreiben.
═══════════════════════════════════ */
let isKidsMode=false, kabineGalleryData=[], kabineIdx=0;
const KABINE_AKTIV_KEY="adler_kabine_aktiv";
/* Der Kids-Modus ueberlebt jetzt Reload UND App-Neustart: ein Kind, das die Seite neu
   laedt, landete vorher wieder im Eltern-Hub (PO-Befund). Raus geht es nur ueber den
   Code - genau das ist der Sinn des Schlosses. */
function kabineAktiv(){ try{return localStorage.getItem(KABINE_AKTIV_KEY)==="1";}catch(e){return false;} }
function kabineAktivSet(an){ try{ an?localStorage.setItem(KABINE_AKTIV_KEY,"1"):localStorage.removeItem(KABINE_AKTIV_KEY); }catch(e){} }
const KABINE_MAX_MIN=60;               // PO: nach einer Stunde ist Kabinen-Zeit vorbei
const KABINE_START_KEY="adler_kabine_start";
/* Zwei Uhren, ein Anzeigefeld.

   Auf dem Eltern- oder Trainergeraet laeuft die Uhr ueber einen gespeicherten
   Startzeitpunkt, nicht ueber einen Timer im Speicher: so wirkt das Limit auch nach
   einem Reload (der Kids-Modus ueberlebt den ja).

   Auf dem Kindergeraet waere genau das wirkungslos - localStorage laesst sich loeschen,
   die App neu installieren. Dort zaehlt der Server: kind_tick() bucht je Minute eine
   Minute auf kind_sitzung und gibt die Restzeit zurueck, und kind_zeit_uebrig() sperrt
   in der RLS jedes Schreiben, sobald das Tageslimit erreicht ist. Ein Neustart dreht
   nichts zurueck, weil die Oberflaeche hier nichts entscheidet. */
let _kgRestMin=null;                   // letzte Restminuten vom Server (nur Kindergeraet)
function kabineKindModus(){ return !!window._kindGeraetModus; }
function kabineZeitRestMin(){
  if(kabineKindModus())return _kgRestMin==null?KABINE_MAX_MIN:_kgRestMin;
  try{
    const t0=parseInt(localStorage.getItem(KABINE_START_KEY)||"0",10);
    if(!t0)return KABINE_MAX_MIN;
    return KABINE_MAX_MIN-Math.floor((Date.now()-t0)/60000);
  }catch(e){return KABINE_MAX_MIN;}
}
/* Eine Minute verbrauchen. Nur auf dem Kindergeraet, nur wenn die App sichtbar ist -
   ein weggelegtes Handy soll die Appzeit des Tages nicht aufbrauchen. */
async function kgTick(){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rpc/kind_tick`,{method:"POST",headers:sbAuthHeaders(),body:"{}"});
    if(!r.ok)return null;
    const d=await r.json();
    return (d&&d.ok)?d:null;
  }catch(e){ return null; }
}
function kabineZeitEnde(){
  clearInterval(window._kabZeitTimer); window._kabZeitTimer=null;
  isKidsMode=false;
  document.getElementById("kabexit")?.remove();
  document.getElementById("kabine")?.remove();
  if(kabineKindModus()){ kgSchluss(); return; }   // Kindergeraet: es gibt kein Dahinter
  kabineAktivSet(false);
  try{localStorage.removeItem(KABINE_START_KEY);}catch(e){}
  /* v609: NICHT zurück in den Eltern-Bereich. Das Handy liegt in diesem Moment beim Kind –
     wer dort landet, kann absagen, die Notfallkarte sehen oder die Eltern abmelden. Die
     Sperre überlebt ein Neuladen (Schlüssel unten) und öffnet sich nur mit dem Code. */
  try{localStorage.setItem(KABINE_SPERRE_KEY,"1");}catch(e){}
  kabineSperre();
}
const KABINE_SPERRE_KEY="adler_kabine_gesperrt";
/* v609: Ist das die Karte des eigenen Kindes? Nur dort steht der Foto-Hinweis – bei fremden
   Karten verriete er, welche Familie keine Foto-Freigabe gegeben hat. Eigene Kinder: im
   Eltern-Bereich aus _elternKids, auf dem Kindergerät aus kind_status. */
function kabineEigenesKind(name){
  const n=String(name||"").trim(); if(!n)return false;
  const eigene=(window._elternKids||[]).map(k=>String((k&&(k.name||(k.kader&&k.kader.name)))||"").trim());
  if(typeof _kgStatus!=="undefined"&&_kgStatus&&_kgStatus.name)eigene.push(String(_kgStatus.name).trim());
  return eigene.includes(n);
}
/* v609: YouTube-Adresse → eingebettete Wiedergabe (youtube-nocookie). Andere Adressen
   liefern "" – dann gibt es in der Kabine keinen Knopf nach draußen. */
function kabineYoutubeEmbed(url){
  const m=String(url||"").match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m?`https://www.youtube-nocookie.com/embed/${m[1]}`:"";
}
/* v645: Fremde Inhalte (YouTube, Spotify) laden erst nach einem Tipp. Vorher ging beim bloßen
   Öffnen der Ansicht die IP-Adresse des Geräts – oft das eines Kindes – an den Anbieter. Der Knopf
   sagt, woher der Inhalt kommt; erst der Tipp setzt den iframe ein. */
function kabineEinbettung(id,src,titel,knopf,herkunft,stil,erlaubt){
  if(!src)return "";
  return `<div id="${esc(id)}" data-src="${esc(src)}" data-titel="${esc(titel)}" data-stil="${esc(stil)}" data-erlaubt="${esc(erlaubt||"")}" style="width:100%;display:flex;flex-direction:column;align-items:center;gap:8px">
    <button type="button" onclick="kabineEinbettungLaden('${esc(id)}')" style="min-height:52px;padding:14px 28px;border-radius:16px;border:none;background:#fff;color:#0b2f4d;font-weight:800;font-size:16px;cursor:pointer">${esc(knopf)}</button>
    <div style="font-size:12px;color:#fff;opacity:.85">${esc(herkunft)}</div></div>`;
}
function kabineEinbettungLaden(id){
  const h=document.getElementById(id); if(!h||!h.dataset.src)return;
  const f=document.createElement("iframe");
  f.title=h.dataset.titel||""; f.src=h.dataset.src; f.setAttribute("style",h.dataset.stil||"");
  if(h.dataset.erlaubt)f.setAttribute("allow",h.dataset.erlaubt);
  f.setAttribute("allowfullscreen","");
  h.replaceChildren(f);
}
function kabineGesperrt(){ try{return localStorage.getItem(KABINE_SPERRE_KEY)==="1";}catch(e){return false;} }
function kabineSperre(){
  if(document.getElementById("kabine-sperre"))return;
  const m=document.createElement("div"); m.id="kabine-sperre";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Kabinen-Zeit vorbei");
  m.style.cssText="position:fixed;inset:0;z-index:10060;background:linear-gradient(160deg,#0f172a,#1e3a8a);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;font-family:inherit";
  m.innerHTML=`<div style="font-size:56px">⏰</div>
    <div style="font-size:22px;font-weight:900">Kabinen-Zeit vorbei</div>
    <div style="font-size:15px;opacity:.9;max-width:320px;line-height:1.5">Super gespielt! Gib das Handy jetzt Mama oder Papa – bis zum nächsten Mal, Adler! 🦅</div>
    <button onclick="kabineExit()" style="margin-top:12px;min-height:48px;padding:12px 22px;border:1.5px solid rgba(255,255,255,.6);border-radius:12px;background:transparent;color:#fff;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer">🔒 Für Erwachsene: entsperren</button>`;
  document.body.appendChild(m);
}
async function kabineZeitTick(){
  if(kabineKindModus()){
    if(document.visibilityState==="hidden")return;
    const d=await kgTick();
    if(d&&typeof d.rest_min==="number")_kgRestMin=d.rest_min;
  }
  kabineZeitAnzeige();
}
/* v636: Nur anzeigen, nichts buchen. kabineHome() rief vorher kabineZeitTick() – auf dem
   Kindergerät kostete damit jeder Rücksprung zur Startseite eine Minute Appzeit (10× zurück
   in einer Sekunde = 10 Minuten). Gebucht wird ausschließlich im Minutentakt. */
function kabineZeitAnzeige(){
  const rest=kabineZeitRestMin();
  if(rest<=0){ kabineZeitEnde(); return; }
  const el=document.getElementById("kab-zeit");
  if(el)el.innerHTML=rest<=10
    ? `<div style="background:rgba(251,191,36,.22);border:1px solid rgba(251,191,36,.5);border-radius:12px;padding:9px 12px;margin:0 16px 10px;font-size:12.5px;font-weight:700">⏰ Noch ${rest} Min. Kabinen-Zeit</div>`
    : "";
}
async function kabineOpen(){
  /* v1029: Ohne Code auf dem Gerät käme das Kind nicht wieder heraus (kein Ersatzwert mehr). Eine offene Kabine
     (Neuladen) bleibt offen – sie hatte den Code beim Öffnen. Das Kindergerät hat keinen Erwachsenen-Ausgang
     (kgKabine setzt _kindGeraetModus) und braucht den Code deshalb nicht. */
  if(!kabineAktiv()&&!kabineKindModus()){
    let da=false; try{ da=!!localStorage.getItem(KABINE_HASH_KEY); }catch(e){}
    if(!da){ const h=await kabineCodeHash().catch(()=>null); if(!h){ if(typeof toast==="function")toast("Die Kabine braucht einmal Internet – dann kennt dieses Gerät den Ausgangs-Code.","err"); return; } }
  }
  window._nutzungRolle="kind";   // Nutzungslog: die Kabine ist der Kinderbereich
  isKidsMode=true;
  kabineAktivSet(true);
  kabFalle();   // v1033: Zurück-Taste bleibt in der Kabine
  // Der Startzeitpunkt gilt nur fuer die Kabine im Eltern-Bereich; auf dem Kindergeraet
  // fuehrt kind_sitzung das Konto, siehe kabineZeitRestMin.
  if(!kabineKindModus()){ try{ if(!localStorage.getItem(KABINE_START_KEY))localStorage.setItem(KABINE_START_KEY,String(Date.now())); }catch(e){} }
  if(kabineZeitRestMin()<=0){ kabineZeitEnde(); return; }   // abgelaufen: gar nicht erst oeffnen
  clearInterval(window._kabZeitTimer);
  window._kabZeitTimer=setInterval(kabineZeitTick,kabineKindModus()?60000:30000);
  document.getElementById("kabine-splash")?.remove(); // Vorhang gegen Dashboard-Aufblitzen
  document.getElementById("kabine")?.remove();
  const m=document.createElement("div");m.id="kabine";
  m.style.cssText="position:fixed;inset:0;z-index:10050;background:linear-gradient(160deg,#0f172a,#1e3a8a);color:#fff;display:flex;flex-direction:column;overflow:hidden";
  m.innerHTML='<div id="kabine-body" style="flex:1;display:flex;flex-direction:column;overflow:hidden"></div>';
  document.body.appendChild(m);
  // Tages-Tüte je Kind (tuete_tag in der DB verhindert Doppelvergabe – auch geräteübergreifend)
  try{const heute=isoLokal();
    (window._elternKids||[]).forEach(async k=>{
      const row=await _albumRow(k.spieler_id);
      if(row.tuete_tag!==heute){row.tuete_tag=heute;row.tueten=Math.min(9,(row.tueten||0)+1);_albumSave(row);}
    });}catch(e){}
  // 🎂 K6: Geburtstags-Post von Horst – hat ein Kind heute Geburtstag, legt die Kabine
  // einmalig eine goldene Post vom Maskottchen in den Briefkasten (+ Konfetti).
  (async()=>{try{
    const kids=window._elternKids||[]; if(!kids.length)return;
    const heute=isoLokal(), md=heute.slice(5);
    const ids=kids.map(k=>k.spieler_id).join(",");
    const r=await fetch(`${SB_URL}/rest/v1/kader?id=in.(${ids})&select=id,geb`,{headers:sbAuthHeaders()});
    if(!r.ok)return;
    let neu=false;
    for(const k of ((await r.json())||[])){
      if(!k.geb||String(k.geb).slice(5)!==md)continue;
      const chk=await fetch(`${SB_URL}/rest/v1/kabine_post?an_spieler=eq.${k.id}&typ=eq.horst&datum=eq.${heute}&select=id&limit=1`,{headers:sbAuthHeaders()});
      if(chk.ok&&((await chk.json())||[]).length)continue;
      await fetch(`${SB_URL}/rest/v1/kabine_post`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({typ:"horst",an_spieler:k.id,text_key:0,datum:heute})});
      neu=true;
    }
    if(neu){
      const b2=document.getElementById("kabine-body");
      if(b2&&typeof confetti==="function")confetti(b2);
      kabinePostLoad(); // Briefkasten zeigt die Geburtstags-Post sofort
    }
  }catch(e){}})();
  window._kabTuer=null; kabineHome(true);   // v965: frisch geöffnet immer auf der Startseite
  /* v593: team_gallery_kind statt team_gallery. Beide liefern dieselben Karten; die
     Kinder-Fassung schickt aber statt der Bewertungsrohwerte jedes Kindes nur die drei
     staerksten Merkmale als Schluessel. Gezeichnet wurde daraus ohnehin nur das
     Staerke-Abzeichen - gesendet wurde bisher alles, auch an die Eltern-Kabine. */
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/team_gallery_kind`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)kabineGalleryData=await r.json();}catch(e){}
  if(typeof loadTeamConfig==="function"){try{await loadTeamConfig();}catch(e){}}
}
/* C1 – Kollektives Adler-Level: die ganze Mannschaft steigt gemeinsam (Summe aller Federn,
   RPC team_federn_total). Ein Wir-Ziel statt Einzel-Ranking. */
const TEAM_LEVEL_STEP=500;
const TEAM_LEVEL_TITLES=["Küken-Schwarm","Junge Adler","Adler-Flug","Adler-Elite","Adler-Legenden","Adler-Dynastie"];
function teamLevelInfo(total){
  total=Math.max(0,total|0);
  const level=Math.floor(total/TEAM_LEVEL_STEP)+1, into=total%TEAM_LEVEL_STEP;
  return {level,into,need:TEAM_LEVEL_STEP-into,pct:Math.round(into/TEAM_LEVEL_STEP*100),total,
    title:TEAM_LEVEL_TITLES[Math.min(level-1,TEAM_LEVEL_TITLES.length-1)]};
}
let _teamFedern={val:0,at:0};
async function teamLevelLoad(elId,schmal){
  const el=document.getElementById(elId); if(!el)return;
  let total=_teamFedern.val;
  if(Date.now()-_teamFedern.at>60000){ // R4: 60s-Cache – wird von mehreren Slots gleichzeitig gerendert
    try{const h=sbToken()?sbAuthHeaders():{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY};
      const r=await fetch(`${SB_URL}/rest/v1/rpc/team_federn_total`,{method:"POST",headers:{...h,'Content-Type':'application/json'},body:"{}"});
      if(r.ok){total=await r.json();_teamFedern={val:total||0,at:Date.now()};}}catch(e){}
  }
  const L=teamLevelInfo(total||0);
  if(schmal){ if(typeof _krStil==="function")_krStil(); const p=Math.max(0,Math.min(100,Number(L.pct)||0));
    el.innerHTML=`<div role="group" aria-label="Team-Level" style="color:#fff;position:relative;padding-top:29px">
    <div style="position:absolute;left:0;right:0;top:0;display:flex;font-size:var(--s-text);font-weight:800"><span>Level ${L.level} · ${esc(L.title)}</span><span style="margin-left:auto;white-space:nowrap">noch ${L.need} ${XP_ICON}</span></div>
    <div class="kr-flug"><i style="width:${p}%"></i><img src="${typeof kfBasis==="function"?kfBasis():""}Maskottchen/varianten/adler_fliegt/adler_fliegt_klein.webp" alt="" style="left:${Math.max(7,p)}%" onerror="this.remove()"><svg viewBox="0 0 38 24" aria-hidden="true"><path d="M8 10Q19 -6 30 10Z" fill="#fff"/><path d="M1 8H37L31 23H7Z" fill="#8f5729"/><path d="M4 13H34M6 18H32" stroke="#d99b5c" stroke-width="2"/></svg></div></div>`; return; }   // v965: eine Zeile statt Karte
  el.innerHTML=`<div style="background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;border-radius:16px;padding:14px 16px">
    <div style="display:flex;align-items:center;gap:10px"><span style="font-size:26px">🦅</span>
      <div style="flex:1;min-width:0"><div style="font-size:13px;opacity:.9;font-weight:700">Team-Level ${L.level}</div>
      <div style="font-size:16px;font-weight:900">${esc(L.title)}</div></div>
      <div style="font-size:12px;opacity:.9;white-space:nowrap">${XP_ICON} ${L.total}</div>
    </div>
    <div style="height:10px;background:rgba(255,255,255,.25);border-radius:6px;overflow:hidden;margin-top:10px"><div style="height:100%;width:${L.pct}%;background:#fbbf24;border-radius:6px;transition:width .6s"></div></div>
    <div style="font-size:13px;opacity:.95;margin-top:6px">Noch ${L.need} ${XP_LABEL} bis Level ${L.level+1} – jede Feder zählt fürs ganze Team!</div>
  </div>`;
}
/* C2 → v322: Panini-Album PRO KIND in der DB (album_kind) – geräteübergreifend und
   Grundlage der TAUSCHBÖRSE. Tüten & Sticker hängen jetzt am Kind, nicht mehr am Handy.
   Tüten verdient man weiter durch Aktionen (täglich, Stimmung, Packliste, Kompliment –
   je +1, max. 9 Vorrat). Ein alter localStorage-Stand wird einmalig allen Familien-
   Kindern gutgeschrieben (sie haben ohnehin gemeinsam am Gerät gesammelt). */
async function _albumRow(sid){
  try{const r=await fetch(`${SB_URL}/rest/v1/album_kind?spieler_id=eq.${sid}&select=*`,{headers:sbAuthHeaders()});
    if(r.ok){const row=((await r.json())||[])[0];if(row){row.sticker=row.sticker||{};return row;}}}catch(e){}
  return {spieler_id:sid,sticker:{},tueten:0,tuete_tag:null};
}
async function _albumSave(row){
  try{await fetch(`${SB_URL}/rest/v1/album_kind?on_conflict=spieler_id`,{method:"POST",headers:sbAuthHeaders({'Prefer':'resolution=merge-duplicates'}),body:JSON.stringify({spieler_id:row.spieler_id,sticker:row.sticker||{},tueten:row.tueten||0,tuete_tag:row.tuete_tag||null,updated_at:new Date().toISOString()})});}catch(e){}
}
async function albumTuete(sid){ if(!sid)return; const row=await _albumRow(sid); row.tueten=Math.min(9,(row.tueten||0)+1); await _albumSave(row); }
// Einmalige Migration: alte Geräte-Sammlung (localStorage) allen Familien-Kindern gutschreiben
async function _albumMigrate(kids){
  try{
    if(localStorage.getItem("adler_album_mig"))return;
    let local=null; try{local=JSON.parse(localStorage.getItem("adler_album")||"null");}catch(e){}
    const lt=Math.max(0,parseInt(localStorage.getItem("adler_tueten")||"0",10)||0);
    if(local&&Object.keys(local).length){
      for(const k of (kids||[])){
        const row=await _albumRow(k.spieler_id);
        Object.keys(local).forEach(key=>{row.sticker[key]=Math.max(row.sticker[key]||0,local[key]||0);});
        row.tueten=Math.min(9,(row.tueten||0)+lt);
        await _albumSave(row);
      }
    }
    localStorage.setItem("adler_album_mig","1");
    localStorage.removeItem("adler_album"); localStorage.removeItem("adler_tueten");
  }catch(e){}
}
// Voller Kader als Sticker-Grundlage (RPC, da Eltern-RLS auf kader nur eigene Kinder zeigt)
async function _albumRoster(){
  if(window._kabRoster&&window._kabRoster.length)return window._kabRoster;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/kader_namen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)rows=(await r.json())||[];}catch(e){}
  if(rows.length)window._kabRoster=rows;
  return rows;
}
/* Raritäten (PO-Wunsch): neben den Kindern gibt es Trainer- (SELTEN), Vereins- (EPISCH,
   mit Foil-Schimmer) und LEGENDÄR-Sticker (Gold + Regenbogen-Holo, sehr selten).
   w = Ziehungs-Gewicht pro Sticker – Legendär fällt im Schnitt 1× in ~25 Ziehungen. */
const KAB_RAR={
  kind:     {lbl:"",         gem:"",   own:"linear-gradient(135deg,#f59e0b,#ec4899)", shadow:"0 4px 14px rgba(236,72,153,.4)",  dash:"", w:100},
  selten:   {lbl:"SELTEN",   gem:"⭐", own:"linear-gradient(135deg,#60a5fa,#1d4ed8)", shadow:"0 4px 14px rgba(59,130,246,.45)", dash:"rgba(96,165,250,.5)", w:30},
  matchday: {lbl:"MATCHDAY", gem:"🔥", own:"linear-gradient(135deg,#fb923c,#dc2626)", shadow:"0 4px 16px rgba(249,115,22,.5)",  dash:"rgba(251,146,60,.55)", w:8, foil:true},
  episch:   {lbl:"EPISCH",   gem:"💎", own:"linear-gradient(135deg,#c084fc,#7c3aed)", shadow:"0 4px 16px rgba(168,85,247,.5)",  dash:"rgba(192,132,252,.5)", w:12, foil:true},
  legendaer:{lbl:"LEGENDÄR", gem:"👑", own:"linear-gradient(135deg,#fde047,#f59e0b)", shadow:"0 4px 18px rgba(250,204,21,.55)", dash:"rgba(253,224,71,.55)", w:4,  foil:true, leg:true},
  /* v745 (PO 04.10.: „im Sticker-Album zu ziehen, aber mit höherer Seltenheit“ – Kachel: alle drei Arten, zwischen
     Episch und Legendär, eigene geschenkt wie MATCHDAY) */
  sonder:   {lbl:"SONDER",   gem:"🃏", own:"linear-gradient(135deg,#22d3ee,#0f766e)", shadow:"0 4px 16px rgba(20,184,166,.5)",  dash:"rgba(45,212,191,.55)", w:6, foil:true}
};
// Spieltage der Saison (für die rollierenden MATCHDAY-Karten), 5-Min-Cache
async function _spieltageSaison(){
  if(window._kabSpieltage&&Date.now()-window._kabSpieltage.at<300000)return window._kabSpieltage.rows;
  const d=new Date(), y=d.getFullYear();
  const saisonAb=`${d.getMonth()>=6?y:y-1}-07-01`;
  const heute=isoLokal();
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?select=id,datum&typ=in.(spiel,turnier)&datum=gte.${saisonAb}&datum=lte.${heute}&order=datum.asc,id.asc`,{headers:sbAuthHeaders()});
    if(r.ok)rows=(await r.json())||[];}catch(e){}
  window._kabSpieltage={at:Date.now(),rows};
  return rows;
}
async function _albumPool(){
  const kids=await _albumRoster();
  const pool=kids.map(k=>({key:k.name,label:k.name,sub:k.nr!=null?"#"+k.nr:"",emo:"🦅",rar:"kind"}));
  ((typeof TRAINER!=="undefined"&&TRAINER)||[]).forEach(t=>pool.push({key:"tr_"+t,label:t,sub:"Trainer",emo:"🧢",rar:"selten"}));
  // Verein & Kultur (SELTEN)
  pool.push({key:"sp_ball",label:"Der Spielball",sub:"Immer mittendrin",emo:"⚽",rar:"selten"});
  pool.push({key:"sp_kaefig",label:"Der Käfig",sub:"Wo alles anfängt",emo:"🥅",rar:"selten"});
  pool.push({key:"sp_buedchen",label:"Das Büdchen",sub:"Halbzeit-Held",emo:"🍿",rar:"selten"});
  // Verein (EPISCH)
  pool.push({key:"sp_wappen",label:"Vereins-Wappen",sub:"SV Adler Dellbrück",img:"logo.png",rar:"episch"});
  pool.push({key:"sp_platz",label:"Thurner Kamp",sub:"Unser Platz",emo:"🏟️",rar:"episch"});
  pool.push({key:"sp_trikot",label:"Adler-Trikot",sub:"Unsere Farben",emo:"👕",rar:"episch"});
  pool.push({key:"sp_adler",label:"Der Adler",sub:"Unser Wappentier",emo:"🦅",rar:"episch"});
  pool.push({key:"sp_kurve",label:"Die Eltern-Kurve",sub:"Unsere Fans",emo:"📣",rar:"episch"});
  pool.push({key:"sp_nest",label:"Das Adler Nest",sub:"Unser Vereinsheft",emo:"🪺",rar:"episch"});
  // LEGENDÄR
  pool.push({key:"sp_pokal",label:"Der Pokal",sub:"Für große Träume",emo:"🏆",rar:"legendaer"});
  pool.push({key:"sp_horst",label:"Horst der Adler",sub:"Unser Maskottchen",emo:"🦅",rar:"legendaer"});
  pool.push({key:"sp_feder",label:"Die Goldene Feder",sub:"1000× verdient",emo:"🪶",rar:"legendaer"});
  // 🔥 MATCHDAY: nach jedem Spieltag der Saison eine Team-Karte EINES Kindes –
  // rollierend durch den Kader (Spieltag-Index % Kadergröße, Reihenfolge nach Kader-ID,
  // damit die Rotation stabil bleibt, auch wenn Namen sich alphabetisch verschieben).
  try{
    const st=await _spieltageSaison();
    const rr=kids.slice().sort((a,b)=>a.id-b.id);
    if(rr.length)st.forEach((t,i)=>{
      const kid=rr[i%rr.length];
      const d=new Date(t.datum+"T00:00:00");
      pool.push({key:"md_"+t.id,label:kid.name,sub:"Spieltag "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}),emo:"🔥",rar:"matchday",kidName:kid.name});
    });
  }catch(e){}
  // 🃏 SONDER (v745): Spieltags-, Kapitäns- und Momentkarten aller Kinder aus sonderkarten_alle – 5-Min-Cache.
  //  Schlüssel bleiben stabil (Art, Kind, Datum, Team bzw. Moment-ID), damit gezogene Sticker im Album bleiben.
  try{
    if(!window._albSonder||Date.now()-window._albSonder.at>300000){
      const r=await fetch(`${SB_URL}/rest/v1/rpc/sonderkarten_alle`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});
      const v=r.ok?await r.json():[]; window._albSonder={at:Date.now(),rows:Array.isArray(v)?v:[]};
    }
    const tag=d=>String(d||"").slice(8,10)+"."+String(d||"").slice(5,7)+".";
    window._albSonder.rows.slice().sort((a,b)=>String(a.datum).localeCompare(String(b.datum))||String(a.art).localeCompare(String(b.art))).forEach(c=>{
      /* v1005: „Weihnachtsfeier 2026“ – Geschenk-Sticker für alle (kommt vom Server erst ab dem 07.12.) */
      const key=c.art==="moment"?"sk_mo_"+c.id:c.art==="kapitaen"?`sk_ka_${c.spieler_id}_${c.datum}_${c.team||1}`:c.art==="weihnachtsfeier"?`sk_wf_${c.spieler_id}_${c.datum}`:`sk_st_${c.spieler_id}_${c.datum}`;
      pool.push({key,label:c.name,kidName:c.name,rar:"sonder",sk:c,
        sub:c.art==="moment"?String(c.titel||"Moment").slice(0,24):c.art==="weihnachtsfeier"?"Weihnachtsfeier 2026":(c.art==="kapitaen"?"Kapitän ":"Spieltag ")+tag(c.datum),
        emo:c.art==="moment"?"🎉":c.art==="weihnachtsfeier"?"🎄":c.art==="kapitaen"?"©️":"⚽",alPath:c.foto_path||null});
    });
  }catch(e){}
  // Vom Trainer hinterlegte Karten-Fotos (album_fotos, Adler-Welt) anheften – 5-Min-Cache
  try{
    if(!window._albFotos||Date.now()-window._albFotos.at>300000){
      const r=await fetch(`${SB_URL}/rest/v1/album_fotos?select=key,path`,{headers:sbAuthHeaders()});
      const map={}; if(r.ok)((await r.json())||[]).forEach(x=>map[x.key]=x.path);
      window._albFotos={at:Date.now(),map};
    }
    const fm=(window._albFotos&&window._albFotos.map)||{};
    pool.forEach(p=>{ if(fm[p.key])p.alPath=fm[p.key]; });
  }catch(e){}
  pool.forEach((p,i)=>p.num=i+1); // Album-Nummern wie im echten Panini-Heft
  return pool;
}
function _poolByKey(pool){ const m={}; pool.forEach(p=>m[p.key]=p); return m; }
// n verschiedene Sticker gewichtet ziehen (seltene Raritäten fallen entsprechend seltener)
function _albumDraw(pool,n){
  const bag=pool.slice(), out=[];
  while(out.length<Math.min(n,bag.length)){
    const total=bag.reduce((s,x)=>s+KAB_RAR[x.rar].w,0);
    let r=Math.random()*total, idx=bag.length-1;
    for(let i=0;i<bag.length;i++){ r-=KAB_RAR[bag[i].rar].w; if(r<=0){idx=i;break;} }
    out.push(bag.splice(idx,1)[0]);
  }
  return out;
}
/* Sticker-Design v2: echte Sammelkarten-Anmutung – Kopfzeile mit Album-Nummer und
   Duplikat-Zähler, Raritäts-Schriftzug, Avatar-Medaillon (Foto bei Freigabe, sonst
   Emoji) mit weißem Ring auf Glanz-Verlauf, dunkles Namensband unten. Grid und
   Tüten-Aufdeckung teilen sich die Optik. */
function _albumStickerHtml(g,n,tap){
  const R=KAB_RAR[g.rar]||KAB_RAR.kind;
  const dunkel=g.rar==="legendaer";
  if(!n)return `<div style="border-radius:14px;aspect-ratio:3/4;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:rgba(255,255,255,.06);color:rgba(255,255,255,.8);${R.dash?`border:1.5px dashed ${R.dash}`:"border:1.5px dashed rgba(255,255,255,.18)"}">
      <span style="font-size:11px;font-weight:800">Nr. ${g.num||"?"}</span>
      <span style="font-size:26px;opacity:.7">❓</span>
      ${R.lbl?`<span style="font-size:10px;font-weight:900;letter-spacing:.5px">${R.gem?R.gem+" ":""}${R.lbl}</span>`:""}
    </div>`;
  /* v752 (PO 04.10.: „Auf dem Tablet sind die Bilder ganz klein in der Mitte der Karte. Und die Spieltagskarte
     unterscheidet sich nicht richtig.“): Foto und Schrift wachsen mit der Stickerbreite (Container-Einheiten
     cqw, nie kleiner als bisher); Sonder-Sticker tragen je Art einen eigenen Rahmen – Spieltag als Rasen mit
     Mittellinie und Datumsband, Kapitän mit „C“-Binde, Moment mit Sternenkranz. */
  const sk=g.rar==="sonder"?(String(g.key).startsWith("sk_st")?"st":String(g.key).startsWith("sk_ka")?"ka":String(g.key).startsWith("sk_wf")?"wf":"mo"):null;
  const SK_RAHMEN={
    st:{bg:"repeating-linear-gradient(0deg,#15803d 0 9%,#16a34a 9% 18%)", lbl:"⚽ SPIELTAG", deko:'<div style="position:absolute;left:0;right:0;top:50%;height:2px;background:rgba(255,255,255,.55)"></div><div style="position:absolute;left:50%;top:50%;width:46cqw;height:46cqw;transform:translate(-50%,-50%);border:2px solid rgba(255,255,255,.55);border-radius:50%"></div>', rund:"18%"},
    ka:{bg:"linear-gradient(160deg,#0b2f4d,#1e3a8a 55%,#b45309)", lbl:"🎗️ KAPITÄN", deko:'<div style="position:absolute;bottom:30%;right:8%;width:22cqw;height:22cqw;min-width:20px;min-height:20px;border-radius:50%;background:#facc15;color:#0b2f4d;font-weight:900;font-size:max(13px,13cqw);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.4);z-index:2">C</div>', rund:"50%"},
    mo:{bg:"radial-gradient(circle at 50% 42%,#fde68a 0 18%,#a855f7 46%,#4c1d95 100%)", lbl:"⭐ MOMENT", deko:'<div style="position:absolute;inset:0;pointer-events:none;font-size:max(10px,9cqw);line-height:1"><span style="position:absolute;top:18%;left:8%">✨</span><span style="position:absolute;top:30%;right:8%">⭐</span><span style="position:absolute;bottom:30%;left:10%">⭐</span><span style="position:absolute;bottom:34%;right:12%">✨</span></div>', rund:"50%"},
    /* v1005 Weihnachtsfeier 2026: Tannengrün mit goldener Linie, wenige ruhige Schneeflocken in den Ecken */
    wf:{bg:"linear-gradient(160deg,#0b3d22,#166534 55%,#0b3d22)", lbl:"🎄 WEIHNACHTSFEIER", deko:'<div style="position:absolute;inset:4px;border:2px solid #e8c25a;border-radius:11px;pointer-events:none"></div><div style="position:absolute;inset:0;pointer-events:none;font-size:max(10px,8cqw);line-height:1;color:#fff;opacity:.85"><span style="position:absolute;top:8%;left:7%">❄</span><span style="position:absolute;top:8%;right:7%">❄</span><span style="position:absolute;bottom:22%;left:7%">❄</span></div>', rund:"18%"}
  }[sk]||null;
  /* v758 (PO 05.10.: „Das Bild ist klein in der Mitte … kreativ werden, vor allem die seltenen und epischen Karten“):
     Das Bild füllt jetzt die ganze Kartenfläche (Foto als Vollbild, Emoji groß vor Strahlen), darüber Nummer und Zähler,
     unten das Namensband. Je Seltenheit ein eigener Rahmen: Selten silbern, Matchday mit Flammen, Episch mit Strahlenkranz
     und Funkeln, Legendär mit goldenem Doppelrahmen, Krone und Strahlen. Sonder-Sticker behalten ihre Rahmen (v752). */
  if(!SK_RAHMEN){
    const T={
      kind:     {rahmen:"rgba(255,255,255,.8)", band:"linear-gradient(0deg,#0f172a,#1e293b)", name:"#fff", sub:"rgba(255,255,255,.85)", pille:""},
      selten:   {rahmen:"#e2e8f0", band:"linear-gradient(0deg,#0f172a,#1e3a8a)", name:"#fff", sub:"#bfdbfe", pille:"linear-gradient(135deg,#3b82f6,#1d4ed8)", glanz:"radial-gradient(circle at 50% 50%,rgba(186,230,253,.55),transparent 62%)", funk:["✦","✧"]},
      matchday: {rahmen:"#fed7aa", band:"linear-gradient(0deg,#450a0a,#991b1b)", name:"#fff", sub:"#fde68a", pille:"linear-gradient(135deg,#f97316,#dc2626)", glanz:"radial-gradient(circle at 50% 70%,rgba(253,186,116,.6),transparent 62%)", flamme:true},
      episch:   {rahmen:"#e9d5ff", band:"linear-gradient(0deg,#1e1b4b,#5b21b6)", name:"#fff", sub:"#e9d5ff", pille:"linear-gradient(135deg,#a855f7,#6d28d9)", glanz:"radial-gradient(circle at 50% 50%,rgba(233,213,255,.6),transparent 62%)", strahlen:"rgba(255,255,255,.2)", funk:["✦","✧","✦"]},
      legendaer:{rahmen:"#fde047", band:"linear-gradient(0deg,#f59e0b,#fde68a)", name:"#3b1d05", sub:"#78350f", pille:"linear-gradient(135deg,#fde047,#f59e0b)", glanz:"radial-gradient(circle at 50% 50%,rgba(255,255,255,.7),transparent 60%)", strahlen:"rgba(255,255,255,.34)", funk:["✦","✧","✦","✧"], krone:true}
    }[g.rar]||{rahmen:"rgba(255,255,255,.8)",band:"linear-gradient(0deg,#0f172a,#1e293b)",name:"#fff",sub:"rgba(255,255,255,.85)",pille:""};
    const bgN=`radial-gradient(130% 80% at 50% -10%,rgba(255,255,255,.35),transparent 55%),${R.own}`;
    const chip="background:rgba(0,0,0,.55);color:#fff;border-radius:8px;padding:0 6px";
    const funkPos=[["top:20%;left:9%"],["top:34%;right:9%"],["top:55%;left:12%"],["top:48%;right:14%"]];
    return `<div class="${(R.foil?"kab-st":"")+(R.leg?" kab-leg kab-pulse":"")}" ${tap?`role="button" tabindex="0" aria-label="${esc(g.label)}, ${R.lbl?esc(R.lbl)+", ":""}Nr. ${g.num||"?"}, ${n}×" onclick="kabineStickerZoom('${jsq(g.key)}')"`:""} style="container-type:inline-size;border-radius:14px;aspect-ratio:3/4;position:relative;overflow:hidden;display:flex;flex-direction:column;background:${bgN};border:2px solid ${T.rahmen};box-shadow:${R.shadow};color:#fff;${tap?"cursor:pointer":""}">
      <div style="flex:1;min-height:0;position:relative">
        ${T.strahlen?`<div style="position:absolute;inset:0;background:repeating-conic-gradient(from 0deg at 50% 55%,${T.strahlen} 0 7deg,transparent 7deg 18deg)"></div>`:""}
        ${T.glanz?`<div style="position:absolute;inset:0;background:${T.glanz}"></div>`:""}
        ${T.flamme?'<div style="position:absolute;left:0;right:0;bottom:0;text-align:center;font-size:max(18px,22cqw);line-height:1;letter-spacing:-.1em;opacity:.85;white-space:nowrap;overflow:hidden">🔥🔥🔥</div>':""}
        <div data-st-ava="${esc(g.key)}" style="position:absolute;inset:0;overflow:hidden"><div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center">${g.img?`<img src="${g.img}" alt="" style="width:62%;height:62%;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(0,0,0,.35))">`:`<span style="font-size:max(44px,52cqw);line-height:1;filter:drop-shadow(0 4px 8px rgba(0,0,0,.35))">${g.emo}</span>`}</div></div>
        <div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,.4) 0,transparent 26%,transparent 62%,rgba(0,0,0,.45) 100%)"></div>
        ${(T.funk||[]).map((f,i)=>`<span style="position:absolute;${funkPos[i%4][0]};font-size:max(9px,8cqw);line-height:1;color:#fff;text-shadow:0 0 6px rgba(255,255,255,.9);pointer-events:none">${f}</span>`).join("")}
        <div style="position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;align-items:center;padding:5px 7px 0;font-size:max(8.5px,6.5cqw);font-weight:900;letter-spacing:.4px;box-sizing:border-box">
          <span style="${chip}">Nr. ${g.num||"?"}</span>${n>1?`<span style="${chip}">${n}×</span>`:"<span></span>"}
        </div>
        ${T.krone?'<div style="position:absolute;left:0;right:0;top:4%;text-align:center;font-size:max(15px,14cqw);line-height:1;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5));pointer-events:none">👑</div>':""}
        ${R.lbl?`<div style="position:absolute;left:50%;bottom:0;transform:translate(-50%,50%);z-index:3;white-space:nowrap;background:${T.pille};color:${g.rar==="legendaer"?"#3b1d05":"#fff"};border:1.5px solid rgba(255,255,255,.9);border-radius:999px;padding:1px 9px;font-size:max(7.5px,5.8cqw);font-weight:900;letter-spacing:1.2px;box-shadow:0 2px 6px rgba(0,0,0,.35)">${R.gem?R.gem+" ":""}${R.lbl}</div>`:""}
      </div>
      <div style="position:relative;z-index:2;background:${T.band};padding:${R.lbl?"max(8px,6.5cqw)":"5px"} 4px 5px;text-align:center;box-sizing:border-box">
        <div style="font-size:max(10.5px,8.6cqw);font-weight:900;line-height:1.1;color:${T.name}">${esc(g.label)}</div>
        ${g.sub?`<div style="font-size:max(8.5px,6.6cqw);color:${T.sub}">${esc(g.sub)}</div>`:""}
      </div>
      ${g.rar==="legendaer"?'<div style="position:absolute;inset:3px;border:1.5px solid rgba(253,224,71,.95);border-radius:10px;pointer-events:none;z-index:4"></div><div style="position:absolute;inset:6px;border:1px solid rgba(255,255,255,.55);border-radius:8px;pointer-events:none;z-index:4"></div>':g.rar==="episch"?'<div style="position:absolute;inset:3px;border:1.5px solid rgba(165,243,252,.8);border-radius:10px;pointer-events:none;z-index:4"></div>':g.rar==="selten"?'<div style="position:absolute;inset:3px;border:1px solid rgba(255,255,255,.55);border-radius:10px;pointer-events:none;z-index:4"></div>':""}
      ${R.foil?'<div class="stfoil"></div>':""}
      ${R.foil||g.rar==="selten"?'<div class="kab-holo-glanz" aria-hidden="true"></div>':""}
    </div>`;
  }
  const bg=SK_RAHMEN?SK_RAHMEN.bg:`radial-gradient(130% 80% at 50% -10%,rgba(255,255,255,.35),transparent 55%),${R.own}`;
  return `<div class="${(R.foil?"kab-st":"")+(R.leg?" kab-leg kab-pulse":"")}" ${tap?`role="button" tabindex="0" onclick="kabineStickerZoom('${jsq(g.key)}')"`:""} style="container-type:inline-size;border-radius:14px;aspect-ratio:3/4;position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;background:${bg};border:2px solid rgba(255,255,255,.6);box-shadow:${R.shadow};color:${dunkel?"#78350f":"#fff"};${tap?"cursor:pointer":""}">
      ${SK_RAHMEN?SK_RAHMEN.deko:""}
      <div style="position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;width:100%;padding:5px 7px 0;font-size:max(8.5px,6cqw);font-weight:900;letter-spacing:.4px;box-sizing:border-box">
        <span>Nr. ${g.num||"?"}</span>${n>1?`<span style="background:rgba(0,0,0,.3);color:#fff;border-radius:8px;padding:0 6px">${n}×</span>`:"<span></span>"}
      </div>
      ${(SK_RAHMEN||R.lbl)?`<div style="position:relative;z-index:1;font-size:max(7.5px,5.5cqw);font-weight:900;letter-spacing:1.2px;margin-top:1px;${SK_RAHMEN?"background:rgba(0,0,0,.35);border-radius:6px;padding:1px 6px":""}">${SK_RAHMEN?SK_RAHMEN.lbl:(R.gem?R.gem+" ":"")+R.lbl}</div>`:""}
      <div data-st-ava="${esc(g.key)}" style="position:relative;z-index:1;flex:1;display:flex;align-items:center;justify-content:center;width:100%;min-height:0">
        <div style="width:max(46px,58cqw);aspect-ratio:1;border-radius:${SK_RAHMEN?SK_RAHMEN.rund:"50%"};background:rgba(255,255,255,.25);border:2px solid rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.3)">${g.img?`<img src="${g.img}" alt="" style="width:72%;height:72%;object-fit:contain">`:`<span style="font-size:max(24px,26cqw)">${g.emo}</span>`}</div>
      </div>
      <div style="position:relative;z-index:1;width:100%;background:rgba(0,0,0,${SK_RAHMEN?".45":".28"});padding:4px 4px 5px;text-align:center;box-sizing:border-box">
        <div style="font-size:max(10.5px,8cqw);font-weight:900;line-height:1.1;color:#fff">${esc(g.label)}</div>
        ${g.sub?`<div style="font-size:max(8.5px,${sk==="st"?"7.5":"6.5"}cqw);${sk==="st"?"font-weight:900;color:#fde047":"color:rgba(255,255,255,.85)"}">${esc(g.sub)}</div>`:""}
      </div>
      ${R.foil?'<div class="stfoil"></div>':""}
    </div>`;
}
// Sticker groß ansehen (Tipp aufs Grid) – Overlay innerhalb der Kabine, Tipp schließt
function kabineStickerZoom(key){
  const pool=window._albPoolCache||[]; const g=pool.find(x=>x.key===key); if(!g)return;
  const n=((_albRow&&_albRow.sticker)||{})[key]||0; if(!n)return;
  document.getElementById("kab-zoom")?.remove();
  const z=document.createElement("div"); z.id="kab-zoom"; z.setAttribute("role","dialog"); z.setAttribute("aria-modal","true"); z.setAttribute("aria-label",g.label);
  z.style.cssText="position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.72);overflow-y:auto;display:flex";
  z.onclick=()=>z.remove();
  /* v758 (PO 05.10.: „Tippen zum Schließen liegt über der Karte“): Die Karte hat jetzt ihre echte Größe statt scale(),
     der Hinweis steht darunter im Fluss, und ein Schließen-Knopf (44 px) sitzt oben rechts. */
  z.innerHTML=`<div style="margin:auto;display:flex;flex-direction:column;align-items:center;gap:14px;padding:56px 16px 24px;width:100%;box-sizing:border-box">
    <button type="button" aria-label="Schließen" onclick="event.stopPropagation();document.getElementById('kab-zoom')?.remove()" style="position:absolute;top:10px;right:10px;width:44px;height:44px;border:none;border-radius:50%;background:rgba(255,255,255,.2);color:#fff;font-size:22px;font-weight:900;cursor:pointer;font-family:inherit">✕</button>
    <div id="kab-zoom-card" class="kab-tilt" style="width:min(78vw,300px)">${_albumStickerHtml(g,n)}</div>
    <div style="font-size:12.5px;color:#fff;opacity:.9">Tippen zum Schließen</div>
  </div>`;
  _stickerKippen(z.querySelector("#kab-zoom-card"));
  const host=document.getElementById("kabine"); if(host)host.appendChild(z);
  try{navigator.vibrate&&navigator.vibrate(15);}catch(e){}
  // Foto auch in der Zoom-Ansicht nachladen
  _albumFotosLaden([g],(_albRow&&_albRow.sticker)||{});
}
/* v759 (PO 05.10.: „Schimmer beim Kippen und Aufdeck-Effekt“): In der Großansicht folgt die Karte dem Finger bzw. der Maus –
   leicht gekippt, mit wanderndem Lichtreflex und Regenbogen-Schimmer (Selten und höher). Beim Öffnen schwenkt sie kurz von allein,
   damit man den Effekt sieht, auch ohne zu wischen. Bei „Bewegung reduzieren“ bleibt die Karte ruhig. */
function _stickerKippen(box){
  if(!box)return;
  const ruhig=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const set=(x,y,ho)=>{box.style.setProperty("--ry",((x-.5)*22).toFixed(1)+"deg");box.style.setProperty("--rx",((.5-y)*22).toFixed(1)+"deg");
    box.style.setProperty("--mx",(x*100).toFixed(0)+"%");box.style.setProperty("--my",(y*100).toFixed(0)+"%");box.style.setProperty("--ho",ho);};
  let frei=false,bewegt=false,t0=null,raf=0;
  const pos=e=>{const r=box.getBoundingClientRect();return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))];};
  box.addEventListener("pointerdown",e=>{frei=true;bewegt=false;cancelAnimationFrame(raf);const [x,y]=pos(e);set(x,y,1);});
  box.addEventListener("pointermove",e=>{if(e.pointerType!=="mouse"&&!frei)return;cancelAnimationFrame(raf);bewegt=true;const [x,y]=pos(e);set(x,y,1);});
  const los=()=>{frei=false;set(.5,.5,0);};
  box.addEventListener("pointerup",los);box.addEventListener("pointerleave",los);box.addEventListener("pointercancel",los);
  box.addEventListener("click",e=>{if(bewegt){e.stopPropagation();bewegt=false;}});
  if(ruhig)return;
  const schritt=t=>{if(!box.isConnected)return;if(t0===null)t0=t;const k=(t-t0)/1800;if(k>=1){set(.5,.5,0);return;}
    const x=.5+.38*Math.sin(k*Math.PI*2),y=.5+.2*Math.sin(k*Math.PI*4);set(x,y,Math.sin(k*Math.PI));raf=requestAnimationFrame(schritt);};
  raf=requestAnimationFrame(schritt);
}
// Fotos progressiv nachladen (nur Kinder MIT Freigabe – team_gallery liefert foto_path
// bereits consent-gefiltert). Emoji bleibt Platzhalter, das Foto ersetzt es sanft.
function _albumFotosLaden(pool,col){
  if(typeof fotoLoadImage!=="function")return;
  const gal=(typeof kabineGalleryData!=="undefined"&&kabineGalleryData)||[];
  const setAva=(key,src)=>document.querySelectorAll(`[data-st-ava="${CSS.escape(key)}"]>div`).forEach(av=>{
    av.innerHTML=""; const im=document.createElement("img"); im.src=src; im.alt="";
    im.style.cssText="width:100%;height:100%;object-fit:cover"; av.appendChild(im);
  });
  pool.filter(g=>col[g.key]).forEach(g=>{
    // Kinder & Matchday: Profilfoto mit Freigabe; Trainer/Verein: vom Trainer gepflegtes Karten-Foto
    let path=null;
    if(g.rar==="kind"||g.rar==="matchday"){
      const gd=gal.find(x=>x.name===(g.kidName||g.key)); path=gd&&gd.foto_path;
    }else if(g.alPath)path=g.alPath;
    if(!path)return;
    fotoLoadImage(path).then(img=>{ if(img)setAva(g.key,img.src); }).catch(()=>{});
  });
}
let _albKid=null,_albName="",_albRow=null;
function kabineAlbum(){
  const kids=window._elternKids||[];
  if(!kids.length)return;
  if(kids.length===1){ kabineAlbumFor(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  kabinePickKid("📖 Wessen Album?","kabineAlbumFor");
}
async function kabineAlbumFor(sid,name){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  await _albumMigrate(window._elternKids||[]);
  const pool=await _albumPool();
  const row=await _albumRow(sid);
  _albKid=sid;_albName=name||"";_albRow=row;
  window._albPoolCache=pool;
  const col=row.sticker||{};
  // 🔥 Eigene MATCHDAY-Karten werden geschenkt: der Star des Spieltags bekommt seine Karte direkt
  const meineMd=pool.filter(g=>(g.rar==="matchday"||g.rar==="sonder")&&g.kidName===name&&!(col[g.key]||0));
  if(meineMd.length){
    meineMd.forEach(g=>col[g.key]=1); row.sticker=col; await _albumSave(row);
    toast(meineMd.length>1?`🔥 ${meineMd.length} Karten von DIR – geschenkt ins Album!`:"🔥 Eine Karte von DIR – geschenkt ins Album!");
  }
  /* v1005 (Charles 06.12. „freigeben“): Die Weihnachtsfeier-Karten aller Kinder liegen als Geschenk im Album – ab dem 07.12. */
  const wf=pool.filter(g=>String(g.key).startsWith("sk_wf_")&&!(col[g.key]||0));
  if(wf.length){
    wf.forEach(g=>col[g.key]=1); row.sticker=col; await _albumSave(row);
    toast(`🎄 Weihnachtsgeschenk: ${wf.length} Karten vom Team in deinem Album!`);
  }
  const got=pool.filter(g=>col[g.key]).length;
  const voll=pool.length>0&&got===pool.length;
  const t=row.tueten||0;
  // Fortschritts-Federn: 50 % und 100 % geben einmalig +25 (idempotent über quelle_id)
  if(pool.length){
    const pct=got/pool.length;
    const marke=voll?"album100":(pct>=0.5?"album50":null);
    if(marke){
      try{const r=await fetch(`${SB_URL}/rest/v1/rpc/xp_award_event`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler_id:sid,p_quelle:"album",p_quelle_id:marke})});
        if(r.ok){const d=await r.json();if(d>0)toast(`📖 ${voll?"Album voll":"Halbes Album geschafft"} – ${XP_ICON} +${d} ${XP_LABEL}!`);}}catch(e){}
    }
  }
  const albSec=t=>`<div style="grid-column:1/-1;font-size:10.5px;font-weight:900;text-transform:uppercase;letter-spacing:.8px;opacity:.65;margin:6px 2px -2px">${t}</div>`;
  const albTeil=f=>pool.filter(f).map(g=>_albumStickerHtml(g,col[g.key]||0,!!col[g.key])).join("");
  const cards=albSec("⚽ Unsere Adler")+albTeil(g=>g.rar==="kind")
    +albSec("🧢 Trainer, Verein & Legenden")+albTeil(g=>g.rar==="selten"||g.rar==="episch"||g.rar==="legendaer")
    +(pool.some(g=>g.rar==="matchday")?albSec("🔥 Spieltags-Karten – nach jedem Spiel eine neue")+albTeil(g=>g.rar==="matchday"):"")
    +(pool.some(g=>String(g.key).startsWith("sk_wf_"))?albSec("🎄 Weihnachtsfeier 2026 – ein Geschenk vom Team")+albTeil(g=>String(g.key).startsWith("sk_wf_")):"")
    +(pool.some(g=>g.rar==="sonder"&&!String(g.key).startsWith("sk_wf_"))?albSec("🃏 Sonderkarten – Spieltag, Kapitän, Moment")+albTeil(g=>g.rar==="sonder"&&!String(g.key).startsWith("sk_wf_")):"");
  b.innerHTML=`<div id="kab-album-view" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;position:relative">
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:18px;font-weight:800">📖 ${esc(name?name+"s":"Mein")} Album</div>
      <div style="font-size:13px;font-weight:800;opacity:.9">${got}/${pool.length}</div>
    </div>
    <div style="margin:0 16px 10px;background:rgba(255,255,255,.12);border-radius:16px;padding:12px 14px;text-align:center">
      <div style="font-size:14px;font-weight:900">🎁 Sticker-Tüten: ${t}</div>
      <button onclick="kabineAlbumPack()" ${t<1||!pool.length?"disabled":""} style="width:100%;margin-top:8px;border:none;border-radius:14px;padding:14px;font-family:inherit;font-size:16px;font-weight:900;cursor:${t<1?"default":"pointer"};${t<1?"background:rgba(255,255,255,.10);color:rgba(255,255,255,.5)":"background:linear-gradient(135deg,#f59e0b,#ec4899);color:#fff;box-shadow:0 4px 14px rgba(236,72,153,.4)"}">${t<1?"Keine Tüte übrig":"Tüte aufreißen! ✂️"}</button>
      <div style="font-size:10.5px;opacity:.8;margin-top:6px">Neue Tüten gibt's für: jeden Kabinen-Tag · Tasche packen · Kompliment schenken</div>
    </div>
    <button onclick="kabineTausch()" style="display:flex;align-items:center;gap:10px;margin:0 16px 10px;border:1px solid rgba(255,255,255,.18);border-radius:16px;background:linear-gradient(135deg,rgba(56,189,248,.45),rgba(2,132,199,.3));color:#fff;font-family:inherit;cursor:pointer;padding:12px 14px;text-align:left">
      <span style="font-size:24px">🔁</span>
      <span style="flex:1;min-width:0"><span style="display:block;font-size:14px;font-weight:900">Tauschbörse</span>
      <span style="display:block;font-size:11px;opacity:.85">Doppelte gegen fehlende tauschen – mit dem ganzen Team!</span></span>
      <span style="font-size:16px;opacity:.85">›</span>
    </button>
    ${voll?'<div style="text-align:center;font-size:14px;font-weight:900;padding:0 16px 8px">🎉 ALBUM VOLL – alles gesammelt, Wahnsinn!</div>':""}
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:0 16px 16px">${cards||'<div style="opacity:.7;grid-column:1/-1;text-align:center;padding:20px">Noch keine Karten im Team.</div>'}</div>
  </div>`;
  _albumFotosLaden(pool,col);
  if(voll){const cont=document.getElementById("kab-album-view");if(cont&&typeof confetti==="function")confetti(cont);}
}
async function kabineAlbumPack(){
  const row=_albRow; if(!row||!_albKid||(row.tueten||0)<1)return;
  const pool=await _albumPool(); if(!pool.length)return;
  row.tueten=(row.tueten||0)-1;
  let picks=_albumDraw(pool,3);
  // ✨ Spieltags-Glückstüte: die erste Tüte am Spieltag enthält garantiert eine Rarität
  let glueck=false;
  try{
    const heute=isoLokal(), gk=`adler_glueck_${_albKid}_${heute}`;
    if(window._kabSpieltag&&!localStorage.getItem(gk)){
      localStorage.setItem(gk,"1");
      if(!picks.some(p=>p.rar!=="kind")){
        const rare=pool.filter(p=>p.rar!=="kind");
        if(rare.length){picks[0]=_albumDraw(rare,1)[0];glueck=true;}
      }else glueck=true;
    }
  }catch(e){}
  const col=row.sticker||{};
  window._packCards=picks.map(p=>{const had=col[p.key]||0;col[p.key]=had+1;return Object.assign({},p,{neu:!had,count:had+1,open:false});});
  row.sticker=col;
  await _albumSave(row);
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div id="kab-pack-open" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;color:#fff;position:relative;overflow:hidden">
    <div style="font-size:20px;font-weight:900">✂️ Tüte ist offen!</div>
    ${glueck?'<div style="font-size:12px;font-weight:800;background:rgba(253,224,71,.25);border:1px solid rgba(253,224,71,.5);border-radius:12px;padding:6px 12px">✨ Spieltags-Glückstüte – heute ist eine Rarität drin!</div>':""}
    <div style="font-size:12.5px;opacity:.85">Tippe die Sticker an, um sie umzudrehen 👀</div>
    <div style="display:flex;gap:10px;width:100%;max-width:380px;justify-content:center">
      ${window._packCards.map((c,i)=>`<button id="pk-${i}" onclick="kabineAlbumFlip(${i})" style="flex:1;max-width:110px;border:none;border-radius:14px;aspect-ratio:3/4;cursor:pointer;font-family:inherit;background:linear-gradient(135deg,#334155,#1e293b);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-shadow:0 4px 14px rgba(0,0,0,.35)"><span style="font-size:34px">🎴</span></button>`).join("")}
    </div>
    <button id="pk-done" onclick="kabineAlbumFor(_albKid,_albName)" style="display:none;margin-top:10px;border:none;border-radius:14px;background:rgba(255,255,255,.16);color:#fff;font-family:inherit;font-size:14px;font-weight:800;padding:12px 22px;cursor:pointer">Ins Album kleben 📖</button>
  </div>`;
}
function kabineAlbumFlip(i){
  const c=(window._packCards||[])[i]; if(!c||c.open)return;
  c.open=true;
  const el=document.getElementById("pk-"+i); if(!el)return;
  const R=KAB_RAR[c.rar]||KAB_RAR.kind;
  try{navigator.vibrate&&navigator.vibrate(R.leg?[60,80,60,80,160]:c.neu?[40,60,90]:30);}catch(e){}
  /* v758: aufgedeckt zeigt die Tüte denselben Sticker wie das Album (Vollbild-Optik), „NEU!“ als Marke darüber */
  el.style.cssText+=";background:none;padding:0;overflow:visible;position:relative;display:block;box-shadow:none;opacity:"+(c.neu?1:.88);
  el.setAttribute("aria-label",c.label+(c.neu?", neu":", schon "+c.count+"×"));
  el.innerHTML=_albumStickerHtml(c,c.neu?1:c.count)+(c.neu?`<span style="position:absolute;left:50%;top:-9px;transform:translateX(-50%);z-index:6;background:#facc15;color:#3b1d05;border-radius:999px;padding:1px 9px;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.4)">✨ NEU!</span>`:"");
  try{const m={};m[c.key]=1;_albumFotosLaden([c],m);}catch(e){}
  /* v759: Umdreh-Bewegung für jede Karte; neue Karten ab Selten bekommen einen Lichtblitz in ihrer Seltenheitsfarbe */
  el.classList.add("kab-flip");
  if(c.neu&&c.rar!=="kind"){const bl=document.createElement("span");bl.className="kab-burst";bl.setAttribute("aria-hidden","true");
    bl.style.background="radial-gradient(circle,rgba(255,255,255,.95),"+({legendaer:"rgba(253,224,71,.6)",episch:"rgba(192,132,252,.6)",matchday:"rgba(251,146,60,.6)",sonder:"rgba(45,212,191,.6)",selten:"rgba(96,165,250,.6)"}[c.rar]||"rgba(255,255,255,.5)")+" 38%,transparent 66%)";
    el.appendChild(bl);setTimeout(()=>bl.remove(),1000);}
  // Legendär aufgedeckt = sofort feiern, egal ob Duplikat
  if(R.leg){const cont=document.getElementById("kab-pack-open");if(cont&&typeof confetti==="function")confetti(cont);}
  if(window._packCards.every(x=>x.open)){
    const done=document.getElementById("pk-done"); if(done)done.style.display="inline-block";
    if(window._packCards.some(x=>x.neu)){const cont=document.getElementById("kab-pack-open");if(cont&&typeof confetti==="function")confetti(cont);}
  }
}
/* ── Tauschbörse: „Ich gebe X (doppelt) und suche Y." Angebote sind team-öffentlich;
   angenommen wird atomar über die RPC album_tausch_annehmen. Kinder-Schutzregel:
   getauscht wird nur, was BEIDE doppelt haben – niemand verliert seinen letzten Sticker. ── */
let _twGebe=null,_twWill=null;
async function kabineTausch(){
  const b=document.getElementById("kabine-body"); if(!b||!_albKid)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  const pool=await _albumPool(); const byKey=_poolByKey(pool);
  const row=await _albumRow(_albKid); _albRow=row;
  const col=row.sticker||{};
  const doppelte=pool.filter(g=>(col[g.key]||0)>=2);
  const fehlende=pool.filter(g=>!(col[g.key]||0));
  let offers=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/album_tausch?status=eq.offen&select=*&order=created_at.desc&limit=25`,{headers:sbAuthHeaders()});if(r.ok)offers=(await r.json())||[];}catch(e){}
  const roster=await _albumRoster(); const nameById={}; roster.forEach(k=>nameById[k.id]=k.name);
  _twGebe=null;_twWill=null;
  const chip=(g,typ)=>`<button data-tw="${typ}" data-key="${esc(g.key)}" onclick="kabineTwPick(this)" style="border:1.5px solid rgba(255,255,255,.3);border-radius:12px;background:rgba(255,255,255,.10);color:#fff;font-family:inherit;font-size:12px;font-weight:800;padding:8px 10px;cursor:pointer">${g.img?"🦅":g.emo} ${esc(g.label)}${(KAB_RAR[g.rar]||{}).lbl?` <span style="font-size:8px;opacity:.8">${KAB_RAR[g.rar].lbl}</span>`:""}</button>`;
  const meine=offers.filter(o=>o.von_spieler===_albKid);
  const andere=offers.filter(o=>o.von_spieler!==_albKid);
  const stLbl=k=>{const g=byKey[k];return g?`${g.img?"🦅":g.emo} ${esc(g.label)}`:esc(k);};
  b.innerHTML=`<div style="flex:1;overflow-y:auto">
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineAlbumFor(_albKid,_albName)" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:18px;font-weight:800;color:#fff">🔁 Tauschbörse</div>
    </div>
    <div style="margin:0 16px 12px;background:rgba(255,255,255,.12);border-radius:16px;padding:12px 14px;color:#fff">
      <div style="font-size:13.5px;font-weight:900">Neues Angebot von ${esc(_albName)}</div>
      ${doppelte.length?`
        <div style="font-size:11px;opacity:.85;margin:8px 0 5px">1️⃣ Was gibst du her? (nur Doppelte)</div>
        <div id="tw-gebe" style="display:flex;flex-wrap:wrap;gap:6px">${doppelte.map(g=>chip(g,"gebe")).join("")}</div>
        <div style="font-size:11px;opacity:.85;margin:10px 0 5px">2️⃣ Was suchst du dafür?</div>
        <div id="tw-will" style="display:flex;flex-wrap:wrap;gap:6px">${(fehlende.length?fehlende:pool.filter(g=>g.key!==(_twGebe||""))).map(g=>chip(g,"will")).join("")}</div>
        <button id="tw-btn" onclick="kabineTwAnbieten(this)" disabled style="width:100%;margin-top:12px;border:none;border-radius:14px;padding:13px;font-family:inherit;font-size:15px;font-weight:900;cursor:pointer;background:rgba(255,255,255,.10);color:rgba(255,255,255,.5)">Erst Sticker auswählen</button>`
      :'<div style="font-size:12px;opacity:.8;margin-top:6px">Du hast noch keine doppelten Sticker – öffne erst ein paar Tüten! 🎁</div>'}
    </div>
    ${meine.length?`<div style="margin:0 16px 12px;color:#fff">
      <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;opacity:.7;margin-bottom:6px">Deine Angebote</div>
      ${meine.map(o=>`<div style="display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.10);border-radius:14px;padding:10px 12px;margin-bottom:6px;font-size:12.5px">
        <span style="flex:1">Gebe ${stLbl(o.gebe_key)} · suche ${stLbl(o.will_key)}</span>
        <button onclick="kabineTwZurueck(${o.id})" style="border:none;background:rgba(0,0,0,.25);color:#fff;border-radius:10px;padding:6px 10px;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer">Zurückziehen</button>
      </div>`).join("")}</div>`:""}
    <div style="margin:0 16px 16px;color:#fff">
      <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;opacity:.7;margin-bottom:6px">Angebote der anderen Adler</div>
      ${andere.length?andere.map(o=>{
        const kannGeben=(col[o.will_key]||0)>=2;
        return `<div style="background:rgba(255,255,255,.10);border-radius:14px;padding:10px 12px;margin-bottom:6px;font-size:12.5px">
          <div><b>${esc(nameById[o.von_spieler]||"Ein Adler")}</b> gibt ${stLbl(o.gebe_key)} · sucht ${stLbl(o.will_key)}</div>
          ${kannGeben?`<button onclick="kabineTwAnnehmen(${o.id},this)" style="width:100%;margin-top:7px;border:none;border-radius:12px;padding:11px;font-family:inherit;font-size:13.5px;font-weight:900;cursor:pointer;background:linear-gradient(135deg,#38bdf8,#0284c7);color:#fff">🔁 Tauschen!</button>`
                     :`<div style="font-size:10.5px;opacity:.75;margin-top:5px">Dafür bräuchtest du ${stLbl(o.will_key)} doppelt.</div>`}
        </div>`;}).join(""):'<div style="font-size:12px;opacity:.75">Gerade hängt kein Angebot aus – häng du das erste auf! 📌</div>'}
    </div>
  </div>`;
}
function kabineTwPick(btn){
  const typ=btn.dataset.tw,key=btn.dataset.key;
  if(typ==="gebe")_twGebe=key; else _twWill=key;
  const wrap=document.getElementById("tw-"+typ);
  if(wrap)wrap.querySelectorAll("button").forEach(x=>{const on=x===btn;x.style.background=on?"linear-gradient(135deg,#38bdf8,#0284c7)":"rgba(255,255,255,.10)";x.style.borderColor=on?"#7dd3fc":"rgba(255,255,255,.3)";});
  const go=document.getElementById("tw-btn");
  if(go){const ok=_twGebe&&_twWill&&_twGebe!==_twWill;go.disabled=!ok;
    go.style.background=ok?"linear-gradient(135deg,#f59e0b,#ec4899)":"rgba(255,255,255,.10)";
    go.style.color=ok?"#fff":"rgba(255,255,255,.5)";
    go.textContent=ok?"Angebot aufhängen 📌":"Erst Sticker auswählen";}
  try{navigator.vibrate&&navigator.vibrate(15);}catch(e){}
}
async function kabineTwAnbieten(btn){
  if(!_twGebe||!_twWill||!_albKid)return;
  if(btn)btn.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/album_tausch`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({von_spieler:_albKid,gebe_key:_twGebe,will_key:_twWill})});
    if(!r.ok&&r.status!==201){toast("Konnte das Angebot nicht aufhängen","err");if(btn)btn.disabled=false;return;}
  }catch(e){toast("Netzwerkfehler","err");if(btn)btn.disabled=false;return;}
  try{navigator.vibrate&&navigator.vibrate([30,50,30]);}catch(e){}
  toast("📌 Angebot hängt an der Tauschbörse!");
  kabineTausch();
}
async function kabineTwZurueck(id){
  try{const r=await fetch(`${SB_URL}/rest/v1/album_tausch?id=eq.${id}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(!r.ok&&r.status!==204){toast("Konnte nicht zurückziehen","err");return;}}catch(e){toast("Netzwerkfehler","err");return;}
  kabineTausch();
}
async function kabineTwAnnehmen(id,btn){
  if(btn)btn.disabled=true;
  let d=null;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rpc/album_tausch_annehmen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_tausch:id,p_spieler:_albKid})});
    if(r.ok)d=await r.json();
  }catch(e){}
  if(!d||!d.ok){toast((d&&d.error)||"Tausch hat nicht geklappt","err");kabineTausch();return;}
  try{navigator.vibrate&&navigator.vibrate([40,60,40,60,120]);}catch(e){}
  toast("🔁 Getauscht – schau in dein Album!");
  kabineTausch();
}
/* C5 – Trainer-Sprachlob: der Trainer nimmt ein kurzes Lob auf (MediaRecorder → Storage),
   das Kind hört es im Eltern-Bereich/der Kabine. Bucket kabine-lob (privat, signierte URLs). */
let _lobRec=null,_lobChunks=[],_lobBlob=null,_lobSpieler=null,_lobName="";
function lobRecordOpen(spielerId,name){
  if(!sbToken()){toast("Bitte als Trainer anmelden","err");return;}
  if(!(navigator.mediaDevices&&window.MediaRecorder)){toast("Aufnahme wird hier nicht unterstützt","err");return;}
  _lobBlob=null;_lobChunks=[];_lobSpieler=spielerId;_lobName=name||"";
  document.getElementById("lob-modal")?.remove();
  const m=document.createElement("div");m.id="lob-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10003;display:flex;align-items:center;justify-content:center;padding:16px";
  m.onclick=e=>{if(e.target===m){lobRecStop();m.remove();}};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:400px;width:100%">
    ${mdlHead("lob-modal","🎤",`Sprachlob für ${esc(_lobName)}`,"","#db2777")}
    <div style="font-size:12px;color:var(--text2);margin-bottom:14px">Kurzes Lob aufnehmen – ${esc(_lobName)} hört es im Eltern-Bereich unter „Für dein Kind".</div>
    <div id="lob-ui" style="text-align:center"></div>
    <button class="btn btn-sm" style="width:100%;margin-top:14px" onclick="lobRecStop();document.getElementById('lob-modal').remove()">Schließen</button>
  </div>`;
  document.body.appendChild(m);
  lobUI("idle");
}
function lobUI(state){
  const el=document.getElementById("lob-ui"); if(!el)return;
  if(state==="recording") el.innerHTML=`<div style="font-size:40px">🔴</div><div style="font-size:13px;color:#dc2626;font-weight:700;margin:6px 0">Aufnahme läuft…</div><button class="btn btn-p" onclick="lobRecStop()"><i class="ti ti-player-stop"></i>Stopp</button>`;
  else if(state==="ready") el.innerHTML=`<audio controls src="${_lobBlob?URL.createObjectURL(_lobBlob):""}" style="width:100%"></audio><div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-sm" onclick="lobRecStart()"><i class="ti ti-refresh"></i>Neu</button><button class="btn btn-p btn-sm" style="margin-left:auto" onclick="lobUpload(this)"><i class="ti ti-cloud-upload"></i>An das Kind senden</button></div>`;
  else el.innerHTML=`<button class="btn btn-p" onclick="lobRecStart()"><i class="ti ti-microphone"></i>Aufnahme starten</button>`;
}
async function lobRecStart(){
  _lobBlob=null;_lobChunks=[];
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    _lobRec=new MediaRecorder(stream);
    _lobRec.ondataavailable=e=>{if(e.data&&e.data.size)_lobChunks.push(e.data);};
    _lobRec.onstop=()=>{ _lobBlob=new Blob(_lobChunks,{type:(_lobRec&&_lobRec.mimeType)||"audio/webm"}); try{stream.getTracks().forEach(t=>t.stop());}catch(_){} lobUI("ready"); };
    _lobRec.start(); lobUI("recording");
  }catch(e){ toast("Mikrofon nicht verfügbar – bitte erlauben.","err"); }
}
function lobRecStop(){ try{ if(_lobRec&&_lobRec.state==="recording")_lobRec.stop(); }catch(e){} }
async function lobUpload(btn){
  if(!_lobBlob||!_lobSpieler){toast("Erst aufnehmen","err");return;}
  if(btn)btn.disabled=true;
  const ext=(_lobBlob.type||"").includes("mp4")?"mp4":"webm";
  const path=`${_lobSpieler}/${Date.now()}.${ext}`;
  try{
    const up=await fetch(`${SB_URL}/storage/v1/object/kabine-lob/${path}`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':_lobBlob.type||"audio/webm"},body:_lobBlob});
    if(!up.ok){toast("Upload fehlgeschlagen","err");if(btn)btn.disabled=false;return;}
    const r=await fetch(`${SB_URL}/rest/v1/kabine_lob`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({spieler_id:_lobSpieler,path})});
    if(sbCheck401(r)){if(btn)btn.disabled=false;return;}
    if(!r.ok){toast(sbDeniedMsg(r,"Speichern fehlgeschlagen"),"err");if(btn)btn.disabled=false;return;}
    toast("🎤 Sprachlob gesendet ✓");
    document.getElementById("lob-modal")?.remove();
  }catch(e){toast("Netzwerkfehler","err");if(btn)btn.disabled=false;}
}
// Kind/Eltern: jüngstes Sprachlob abspielen (signierte URL aus dem privaten Bucket).
async function lobPlay(spielerId){
  let row=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/kabine_lob?spieler_id=eq.${spielerId}&path=not.is.null&select=path&order=created_at.desc&limit=1`,{headers:sbAuthHeaders()});if(r.ok)row=(await r.json())[0];}catch(e){}
  if(!row){toast("Noch kein Sprachlob da 🙂","err");return;}
  try{
    const sr=await fetch(`${SB_URL}/storage/v1/object/sign/kabine-lob/${row.path}`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({expiresIn:600})});
    const sj=await sr.json();
    if(sj&&sj.signedURL){ new Audio(`${SB_URL}/storage/v1${sj.signedURL}`).play().catch(()=>toast("Tippe nochmal zum Abspielen","err")); }
    else toast("Konnte nicht abspielen","err");
  }catch(e){toast("Konnte nicht abspielen","err");}
}
/* v755 (PO 04.10.): Sprachlob als Liste – in der Kabine und im Eltern-Bereich alle Lobe nach Datum, antippen = abspielen.
   „Neu“ bis zum ersten Anhören (kabine_lob.gehoert_am); das Kind sieht den Punkt auf der Kachel in der Kabine, die Eltern
   den vorhandenen Hinweis „Neues Sprachlob für …“ in den Neuigkeiten und das „Neu“ hier. */
let _lobAudio=null,_lobSpielt=null;
function lobDatum(iso){
  const d=new Date(iso); if(isNaN(d))return "";
  const heute=new Date(), gleichesJahr=d.getFullYear()===heute.getFullYear();
  const t=d.toLocaleDateString("de-DE",gleichesJahr?{weekday:"long",day:"numeric",month:"long"}:{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  return t+" · "+d.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})+" Uhr";
}
function lobListeZu(){
  try{ if(_lobAudio){_lobAudio.pause();_lobAudio=null;} }catch(e){}
  _lobSpielt=null;
  document.getElementById("lob-liste")?.remove();
  if(typeof lobNeuLaden==="function")lobNeuLaden();
}
async function lobListeOpen(spielerId,name){
  document.getElementById("lob-liste")?.remove();
  const m=document.createElement("div"); m.id="lob-liste";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Sprachlob für "+(name||"dein Kind"));
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.65);display:flex;flex-direction:column;padding:16px;overflow-y:auto";
  m.style.zIndex=(typeof zOben==="function")?zOben(10060):10060;
  const innen=document.createElement("div");
  innen.style.cssText="margin:auto;width:100%;max-width:440px;background:var(--surface);color:var(--text);border-radius:18px;padding:16px;box-sizing:border-box";
  innen.innerHTML=`<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
      <div style="flex:1;font-size:var(--s-karte);font-weight:800">🎧 Lob vom Trainer${name?" · "+esc(name):""}</div>
      <button type="button" class="btn" onclick="lobListeZu()" aria-label="Schließen" style="min-height:44px;min-width:44px">✕</button></div>
    <div id="lob-liste-inhalt" style="font-size:var(--s-text);color:var(--text2)">Lädt …</div>`;
  m.appendChild(innen); m.onclick=e=>{ if(e.target===m||e.target===innen.parentNode)lobListeZu(); };
  document.body.appendChild(m);
  let zeilen=[];
  try{ const r=await fetch(`${SB_URL}/rest/v1/kabine_lob?spieler_id=eq.${Number(spielerId)}&select=id,path,created_at,gehoert_am,art,nachricht,betreff&order=created_at.desc`,{headers:sbAuthHeaders()}); if(r.ok)zeilen=await r.json(); }catch(e){}
  const el=document.getElementById("lob-liste-inhalt"); if(!el)return;
  if(!zeilen.length){ el.innerHTML='<div style="padding:14px 0;text-align:center">Noch kein Sprachlob da 🙂<br>Wenn das Trainerteam eins aufnimmt, erscheint es hier.</div>'; return; }
  const neu=zeilen.filter(z=>!z.gehoert_am).length;
  el.innerHTML=(neu?`<div style="font-weight:700;color:var(--text);margin-bottom:8px">${neu} neu · ${zeilen.length} insgesamt</div>`:`<div style="margin-bottom:8px">${zeilen.length} Lob${zeilen.length===1?"":"e"} – alle schon gehört 👍</div>`)
    +`<div role="list" style="display:flex;flex-direction:column;gap:8px">`+zeilen.map(z=>z.nachricht||z.art==="spieltag"?lobKarteHtml(z):`<button type="button" role="listitem" class="btn lob-zeile" data-id="${z.id}" data-path="${esc(z.path)}" data-neu="${z.gehoert_am?"0":"1"}" onclick="lobAbspielen(this)" aria-pressed="false" style="display:flex;align-items:center;gap:10px;min-height:56px;padding:8px 12px;text-align:left;border-radius:14px;${z.gehoert_am?"":"border:2px solid #db2777;"}">
      <span aria-hidden="true" class="lob-sym" style="font-size:22px">▶️</span>
      <span style="flex:1;font-weight:${z.gehoert_am?"500":"800"}">${esc(lobDatum(z.created_at))}</span>
      ${z.gehoert_am?"":'<span class="lob-neu" style="font-size:var(--s-klein);font-weight:800;color:#fff;background:#db2777;border-radius:999px;padding:2px 10px">Neu</span>'}</button>`).join("")+`</div>`;  lobKartenGelesen(zeilen);   // v803: gesehene Textnachrichten als gehört vermerken
}
/* v803 · Nachricht vom Trainerteam nach einem Spieltag (art „spieltag“): eine Karte mit Betreff, Text und – wenn aufgesprochen –
   dem Knopf zum Anhören. Wer die Karte sieht, hat den Text gelesen; die Zeile gilt dann als gehört (nur wenn noch leer). */
function lobKarteHtml(z){
  const neu=!z.gehoert_am;
  const hoer=z.path?`<button type="button" class="btn lob-zeile" data-id="${z.id}" data-path="${esc(z.path)}" data-neu="${z.gehoert_am?"0":"1"}" onclick="lobAbspielen(this)" aria-pressed="false" style="display:flex;align-items:center;gap:10px;width:100%;min-height:48px;margin-top:8px;padding:6px 12px;text-align:left;border-radius:12px"><span aria-hidden="true" class="lob-sym" style="font-size:22px">▶️</span><span style="flex:1;font-weight:700">Sprachnachricht anhören</span></button>`:"";
  return `<div role="listitem" class="lob-karte" data-id="${z.id}" style="border:${neu?"2px solid #db2777":"1px solid var(--surface2)"};border-radius:14px;padding:10px 12px;background:var(--surface)">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span aria-hidden="true">💬</span><span style="flex:1;min-width:0;font-weight:800;color:var(--text)">${esc(z.betreff||"Nachricht vom Trainerteam")}</span>${neu?'<span class="lob-neu" style="font-size:var(--s-klein);font-weight:800;color:#fff;background:#db2777;border-radius:999px;padding:2px 10px">Neu</span>':""}</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin:2px 0 6px">${esc(lobDatum(z.created_at))}</div>
    ${z.nachricht?`<div style="font-size:var(--s-text);color:var(--text);line-height:1.5;white-space:pre-wrap">${esc(z.nachricht)}</div>`:""}${hoer}</div>`;
}
function lobKartenGelesen(zeilen){
  const ids=(zeilen||[]).filter(z=>!z.gehoert_am&&(z.nachricht||z.art==="spieltag")).map(z=>Number(z.id)).filter(Boolean);
  if(!ids.length)return;
  fetch(`${SB_URL}/rest/v1/kabine_lob?id=in.(${ids.join(",")})&gehoert_am=is.null`,{method:"PATCH",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({gehoert_am:new Date().toISOString()})}).catch(()=>{});
}
async function lobAbspielen(btn){
  const id=btn.dataset.id, path=btn.dataset.path;
  const alleSym=()=>document.querySelectorAll("#lob-liste .lob-zeile").forEach(b=>{ b.setAttribute("aria-pressed","false"); const y=b.querySelector(".lob-sym"); if(y)y.textContent="▶️"; });
  if(_lobSpielt===id&&_lobAudio){ try{_lobAudio.pause();}catch(e){} _lobAudio=null; _lobSpielt=null; alleSym(); return; }   // zweiter Tipp = Pause
  try{ if(_lobAudio)_lobAudio.pause(); }catch(e){}
  alleSym();
  let url="";
  try{
    const sr=await fetch(`${SB_URL}/storage/v1/object/sign/kabine-lob/${path}`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({expiresIn:600})});
    const sj=await sr.json(); if(sj&&sj.signedURL)url=`${SB_URL}/storage/v1${sj.signedURL}`;
  }catch(e){}
  if(!url){ toast("Konnte nicht abspielen","err"); return; }
  const a=new Audio(url); _lobAudio=a; _lobSpielt=id;
  btn.setAttribute("aria-pressed","true"); const sym=btn.querySelector(".lob-sym"); if(sym)sym.textContent="⏸️";
  a.onended=()=>{ if(_lobAudio===a){ _lobAudio=null; _lobSpielt=null; } alleSym(); };
  a.play().then(()=>{
    if(btn.dataset.neu==="1"){   // einmal als gehört merken (nur wenn noch leer)
      btn.dataset.neu="0"; btn.style.border=""; btn.querySelector(".lob-neu")?.remove(); const t=btn.querySelector("span:nth-of-type(2)"); if(t)t.style.fontWeight="500";
      fetch(`${SB_URL}/rest/v1/kabine_lob?id=eq.${Number(id)}&gehoert_am=is.null`,{method:"PATCH",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({gehoert_am:new Date().toISOString()})}).catch(()=>{});
    }
  }).catch(()=>{ toast("Tippe nochmal zum Abspielen","err"); alleSym(); });
}
/* ═══ v803 · Nachricht an alle Kinder eines Spieltags (Charles 07.11.) ═══════════════════════════════════════════
   „Nach einem Spieltag eine Nachricht (Text oder Sprache) an alle Kinder, die dabei waren – sie geht in die Kabine des Kindes,
   bei den Eltern kommt ein Push.“ Wer dabei war, steht in der Nominierung des Spieltags („dabei“). Je Kind eine Zeile in
   kabine_lob (art „spieltag“, gleiche `gruppe`); eine Sprachnachricht wird je Kind einmal in den privaten Bucket gelegt, weil
   dessen Leserecht am ersten Pfadteil (Kind) hängt. Der Push kommt über lob_push_faellig (Migration v803) im 5-Minuten-Lauf. */
let _botKinder=[], _botSend=new Set(), _botTermin=null, _botRec=null, _botChunks=[], _botBlob=null, _botBusy=false;
const BOT_MAX=600;
function _botKindId(k){ return k&&(k._id!=null?k._id:k.id); }
function botschaftKinder(){
  const st=(typeof nomStatus==="object"&&nomStatus)?nomStatus:{};
  return (typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false&&st[k.name]==="dabei"&&_botKindId(k)!=null);
}
async function botschaftTermin(){
  const datum=(typeof spieltagRawDate==="function")?spieltagRawDate():isoLokal();
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?datum=eq.${encodeURIComponent(datum)}&typ=in.(spiel,turnier)&select=id,typ,titel,gegner,datum&order=uhrzeit.asc.nullslast&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok){ const t=((await r.json())||[])[0]; if(t)return t; }
  }catch(e){}
  return null;
}
function botschaftBetreff(t){
  if(!t)return "Nachricht vom Trainerteam";
  const art=t.typ==="turnier"?"Turnier":"Spiel", name=String(t.titel||t.gegner||"").trim();
  const d=new Date(String(t.datum).slice(0,10)+"T00:00:00");
  const dat=isNaN(d)?"":d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
  return `Nach dem ${art}${name?` „${name}“`:""}${dat?" · "+dat:""}`.slice(0,160);
}
/* Karte im Spieltag unter „③ Nach dem Spiel“: Knopf und, was schon gesendet wurde (mit „wie viele haben es gesehen“). */
async function botschaftRender(){
  const box=document.getElementById("botschaft-panel"); if(!box)return;
  const t=await botschaftTermin(); _botTermin=t;
  if(!document.getElementById("botschaft-panel"))return;
  const kinder=botschaftKinder();
  let gesendet=[];
  if(t){ try{ const r=await fetch(`${SB_URL}/rest/v1/kabine_lob?termin_id=eq.${Number(t.id)}&art=eq.spieltag&select=gruppe,created_at,nachricht,path,gehoert_am,spieler_id&order=created_at.desc`,{headers:sbAuthHeaders()}); if(r.ok)gesendet=await r.json(); }catch(e){} }
  const gruppen={}; gesendet.forEach(z=>{ const g=z.gruppe||("z"+z.created_at); (gruppen[g]=gruppen[g]||{zeilen:[],at:z.created_at}).zeilen.push(z); });
  const liste=Object.keys(gruppen).map(g=>{
    const x=gruppen[g], n=x.zeilen.length, gesehen=x.zeilen.filter(z=>z.gehoert_am).length, z0=x.zeilen[0];
    const wann=new Date(x.at).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
    const was=[z0.nachricht?"Text":"",z0.path?"Sprache":""].filter(Boolean).join(" + ");
    return `<div class="bot-gesendet" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--surface2)">
      <span style="flex:1;min-width:0;font-size:var(--s-text);color:var(--text)">✅ ${esc(wann)} · ${esc(was)} · an ${n} Kind${n===1?"":"er"}<br><span style="font-size:var(--s-klein);color:var(--text2)">${gesehen} von ${n} schon gesehen oder gehört</span></span>
      <button type="button" class="btn btn-sm" style="min-height:44px" onclick="botschaftZurueck('${esc(g)}')">Zurückziehen</button></div>`;
  }).join("");
  box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);line-height:1.5;margin-bottom:8px">${t?`Eine Nachricht an alle Kinder, die beim ${esc(botschaftBetreff(t).replace(/^Nach dem /,""))} dabei waren (<b>${kinder.length}</b>). Sie erscheint in der Kabine des Kindes, die Eltern bekommen eine Benachrichtigung.`:"Für diesen Tag gibt es kein Spiel und kein Turnier – dann gibt es auch keine Spieltag-Nachricht."}</div>
    ${t?`<button type="button" class="btn btn-p" id="bot-offen" style="width:100%;min-height:56px;justify-content:center" ${kinder.length?"":"disabled"} onclick="botschaftOpen()"><i class="ti ti-message-2"></i>Nachricht an die Kinder</button>${kinder.length?"":'<div style="font-size:var(--s-klein);color:var(--text2);margin-top:6px">Noch kein Kind als „dabei“ eingeteilt – oben unter „Wer kommt?“ prüfen.</div>'}`:""}
    ${liste?`<div style="margin-top:12px"><div style="font-weight:800;color:var(--text);margin-bottom:2px">Schon gesendet</div>${liste}</div>`:""}`;
}
function botschaftZu(){ try{ if(_botRec&&_botRec.state==="recording")_botRec.stop(); }catch(e){} document.getElementById("botschaft-modal")?.remove(); }
/* v948 · Charles 22.11. (Bildschirmfoto): „Wenn ich auf die Kachel für das Sprachlob klicke, lande ich in der Spielerverwaltung.
   Eigentlich müsste ich direkt zu einer Seite kommen, um das Sprachlob aufzunehmen – entweder ans ganze Team oder an einzelne.
   Und die Optik ist nicht auf dem neuesten Stand.“ Das Fenster ist jetzt der gemeinsame Weg für beides: aus dem To-do (mit dem
   Termin) und aus dem Spieltag. Oben die Aufnahme als großer runder Knopf, darunter „Ganzes Team“ oder „Einzelne Kinder“, Text
   bleibt möglich. Empfänger: wer laut Nominierung des Termins dabei war; gibt es keine, das ganze aktive Team. */
async function botschaftKinderFuer(t){
  const kader=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false&&_botKindId(k)!=null);
  if(!t||!t.datum)return {kinder:kader,quelle:"team"};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/nominierungen?datum=eq.${encodeURIComponent(String(t.datum).slice(0,10)+"__nom")}&select=data`,{headers:sbAuthHeaders()});
    if(r.ok){ const d=(((await r.json())||[])[0]||{}).data||{};
      const dabei=kader.filter(k=>d[String(_botKindId(k))]==="dabei"||d[k.name]==="dabei");
      if(dabei.length)return {kinder:dabei,quelle:"nominierung"}; }
  }catch(e){}
  return {kinder:kader,quelle:"team"};
}
let _botModus="team", _botQuelle="nominierung";
async function botschaftOpen(tVorgabe){
  if(!sbToken()){ toast("Bitte als Trainer anmelden","err"); return; }
  const t=(tVorgabe&&tVorgabe.id)?tVorgabe:(_botTermin||await botschaftTermin()); if(!t){ toast("Kein Spiel oder Turnier an diesem Tag","err"); return; }
  _botTermin=t;
  if(tVorgabe&&tVorgabe.id){ const k=await botschaftKinderFuer(t); _botKinder=k.kinder; _botQuelle=k.quelle; }
  else { _botKinder=botschaftKinder(); _botQuelle="nominierung"; if(!_botKinder.length){ const k=await botschaftKinderFuer(t); _botKinder=k.kinder; _botQuelle=k.quelle; } }
  _botSend=new Set(_botKinder.map(_botKindId)); _botModus="team"; _botBlob=null; _botChunks=[]; _botBusy=false;
  if(!_botKinder.length){ toast("Kein Kind im Kader gefunden","err"); return; }
  const {grund,karte}=fensterAuf("botschaft-modal",{breite:480});
  grund.setAttribute("aria-label","Sprachlob an die Kinder");
  grund.addEventListener("click",e=>{ if(e.target===grund)botschaftZu(); });
  karte.innerHTML=`${mdlHead("botschaft-modal","🎤","Sprachlob an die Kinder",esc(botschaftBetreff(t)),"#db2777")}
    <div class="bot-schritt">1 · Aufnehmen</div>
    <div id="bot-aufnahme" class="bot-aufnahme"></div>
    <details class="bot-text-auf"><summary>✏️ Lieber schreiben (oder zusätzlich)</summary>
      <textarea id="bot-text" maxlength="${BOT_MAX}" rows="4" oninput="botschaftZaehler()" placeholder="z. B. Ihr habt heute toll zusammengespielt – danke für euren Einsatz!"></textarea>
      <div id="bot-zaehler" class="bot-zaehler">0 / ${BOT_MAX}</div></details>
    <div class="bot-schritt">2 · An wen?</div>
    <div class="bot-modus" role="group" aria-label="Empfänger">
      <button type="button" id="bot-m-team" class="bot-m" aria-pressed="true" onclick="botschaftModus('team')">👥 Ganzes Team<span id="bot-m-team-n"></span></button>
      <button type="button" id="bot-m-einzeln" class="bot-m" aria-pressed="false" onclick="botschaftModus('einzeln')">👤 Einzelne Kinder</button></div>
    <div class="bot-quelle">${_botQuelle==="nominierung"?"Alle, die an dem Tag dabei waren.":"Keine Nominierung gefunden – das ganze aktive Team."} <span id="bot-anzahl"></span></div>
    <div id="bot-kinder" class="bot-kinder" hidden></div>
    <div class="bot-hinweis">Die Kinder hören die Nachricht in ihrer Kabine, die Eltern bekommen einen Push mit dem Vornamen ihres Kindes. Bitte <b>keine Namen anderer Kinder</b> nennen.</div>
    <div id="bot-meldung" role="status" class="bot-meldung"></div>
    <div id="bot-knoepfe" style="display:flex;gap:8px"><button type="button" class="btn" style="flex:1;min-height:48px" onclick="botschaftZu()">Abbrechen</button><button type="button" id="bot-senden" class="btn btn-p" style="flex:2;min-height:48px;justify-content:center" onclick="botschaftPruefen()">Weiter</button></div>`;
  botschaftAufnahmeUI("idle"); botschaftKinderRender();
}
function botschaftModus(m){
  _botModus=m==="einzeln"?"einzeln":"team";
  if(_botModus==="team")_botSend=new Set(_botKinder.map(_botKindId)); else _botSend=new Set();
  botschaftKinderRender();
}
function botschaftZaehler(){ const el=document.getElementById("bot-text"), z=document.getElementById("bot-zaehler"); if(el&&z)z.textContent=`${el.value.length} / ${BOT_MAX}`; }
function botschaftKinderRender(){
  const box=document.getElementById("bot-kinder"); if(!box)return;
  const mt=document.getElementById("bot-m-team"), me=document.getElementById("bot-m-einzeln");
  if(mt){ mt.setAttribute("aria-pressed",String(_botModus==="team")); me.setAttribute("aria-pressed",String(_botModus==="einzeln")); }
  const tn=document.getElementById("bot-m-team-n"); if(tn)tn.textContent=` · ${_botKinder.length}`;
  box.hidden=_botModus!=="einzeln";
  box.innerHTML=_botKinder.map(k=>{ const id=_botKindId(k), an=_botSend.has(id);
    return `<button type="button" class="btn btn-sm" aria-pressed="${an}" onclick="botschaftKindUm(${Number(id)})" style="min-height:44px;${an?"background:var(--blue-bg);border:2px solid var(--blue);color:var(--text);font-weight:800":"color:var(--text2)"}">${an?"✓ ":""}${esc((k.name||"").split(" ")[0])}</button>`; }).join("");
  const n=document.getElementById("bot-anzahl"); if(n)n.textContent=`· ${_botSend.size} von ${_botKinder.length}`;
}
function botschaftKindUm(id){ if(_botSend.has(id))_botSend.delete(id); else _botSend.add(id); botschaftKinderRender(); }
function botschaftAufnahmeUI(zustand){
  const el=document.getElementById("bot-aufnahme"); if(!el)return;
  if(zustand==="recording") el.innerHTML=`<button type="button" class="bot-mic an" onclick="botschaftAufnahmeStopp()" aria-label="Aufnahme stoppen"><span aria-hidden="true">⏹</span></button><div class="bot-mic-text"><b style="color:#b91c1c">Aufnahme läuft …</b><br>Tippen zum Stoppen</div>`;
  else if(zustand==="ready") el.innerHTML=`<div class="bot-fertig"><audio controls src="${_botBlob?URL.createObjectURL(_botBlob):""}"></audio><div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn btn-sm" style="min-height:44px" onclick="botschaftAufnahmeStart()">🔁 Neu aufnehmen</button><button type="button" class="btn btn-sm" style="min-height:44px" onclick="botschaftAufnahmeWeg()">🗑 Verwerfen</button></div></div>`;
  else el.innerHTML=`<button type="button" class="bot-mic" onclick="botschaftAufnahmeStart()" aria-label="Aufnahme starten"><span aria-hidden="true">🎤</span></button><div class="bot-mic-text"><b>Tippen und loslegen</b><br>Ein kurzes Lob, 20 bis 30 Sekunden reichen.</div>`;
}
async function botschaftAufnahmeStart(){
  if(!(navigator.mediaDevices&&window.MediaRecorder)){ toast("Aufnahme wird hier nicht unterstützt","err"); return; }
  _botBlob=null; _botChunks=[];
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    _botRec=new MediaRecorder(stream);
    _botRec.ondataavailable=e=>{ if(e.data&&e.data.size)_botChunks.push(e.data); };
    _botRec.onstop=()=>{ _botBlob=new Blob(_botChunks,{type:(_botRec&&_botRec.mimeType)||"audio/webm"}); try{stream.getTracks().forEach(t=>t.stop());}catch(_){} botschaftAufnahmeUI("ready"); };
    _botRec.start(); botschaftAufnahmeUI("recording");
  }catch(e){ toast("Mikrofon nicht verfügbar – bitte erlauben.","err"); botschaftAufnahmeUI("idle"); }
}
function botschaftAufnahmeStopp(){ try{ if(_botRec&&_botRec.state==="recording")_botRec.stop(); }catch(e){} }
function botschaftAufnahmeWeg(){ _botBlob=null; _botChunks=[]; botschaftAufnahmeUI("idle"); }
/* Zweiter Schritt: eine Zusammenfassung statt eines Systemdialogs – an wen, was, und dass die Eltern eine Benachrichtigung bekommen. */
function botschaftPruefen(){
  const text=(document.getElementById("bot-text")?.value||"").trim(), meld=document.getElementById("bot-meldung");
  const fehler=!text&&!_botBlob?"Bitte einen Text schreiben oder eine Sprachnachricht aufnehmen.":(!_botSend.size?"Bitte mindestens ein Kind auswählen.":"");
  if(fehler){ if(meld)meld.textContent=fehler; return; }
  if(meld)meld.textContent="";
  const n=_botSend.size, was=[text?"Text":"",_botBlob?"Sprachnachricht":""].filter(Boolean).join(" und ");
  const k=document.getElementById("bot-knoepfe"); if(!k)return;
  k.outerHTML=`<div id="bot-knoepfe" style="border:2px solid #db2777;border-radius:12px;padding:10px 12px"><div style="font-weight:800;margin-bottom:4px">${esc(was)} an ${n} Kind${n===1?"":"er"} senden?</div><div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:8px">Die Eltern bekommen dazu eine Benachrichtigung. Gesendetes kannst du unter „③ Nach dem Spiel“ wieder zurückziehen.</div>
    <div style="display:flex;gap:8px"><button type="button" class="btn" style="flex:1;min-height:48px" onclick="botschaftZurueckZumFormular()">Zurück</button><button type="button" id="bot-ja" class="btn btn-p" style="flex:2;min-height:48px;justify-content:center" onclick="botschaftSenden()">Ja, senden</button></div></div>`;
}
function botschaftZurueckZumFormular(){
  const k=document.getElementById("bot-knoepfe"); if(!k)return;
  k.outerHTML=`<div id="bot-knoepfe" style="display:flex;gap:8px"><button type="button" class="btn" style="flex:1;min-height:48px" onclick="botschaftZu()">Abbrechen</button><button type="button" id="bot-senden" class="btn btn-p" style="flex:2;min-height:48px;justify-content:center" onclick="botschaftPruefen()">Prüfen und senden</button></div>`;
}
function _botUuid(){ return (crypto&&crypto.randomUUID)?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==="x"?r:(r&3|8)).toString(16);}); }
async function botschaftSenden(){
  if(_botBusy)return; _botBusy=true;
  const ja=document.getElementById("bot-ja"); if(ja){ ja.disabled=true; ja.textContent="Sendet …"; }
  const meld=document.getElementById("bot-meldung"), t=_botTermin;
  const text=(document.getElementById("bot-text")?.value||"").trim().slice(0,BOT_MAX), gruppe=_botUuid(), betreff=botschaftBetreff(t);
  const kinder=_botKinder.filter(k=>_botSend.has(_botKindId(k)));
  const ext=(_botBlob&&(_botBlob.type||"").includes("mp4"))?"mp4":"webm";
  const zeilen=[], ohne=[];
  const eins=async k=>{
    const id=_botKindId(k); let path=null;
    if(_botBlob){
      path=`${id}/${Date.now()}-sp.${ext}`;
      try{
        const up=await fetch(`${SB_URL}/storage/v1/object/kabine-lob/${path}`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':_botBlob.type||"audio/webm"},body:_botBlob});
        if(!up.ok){ ohne.push(k.name); return; }
      }catch(e){ ohne.push(k.name); return; }
    }
    zeilen.push({spieler_id:id,path,art:"spieltag",nachricht:text||null,betreff,termin_id:t?Number(t.id):null,gruppe});
  };
  /* je vier Kinder gleichzeitig – 15 Kinder sind in wenigen Sekunden durch */
  for(let i=0;i<kinder.length;i+=4) await Promise.all(kinder.slice(i,i+4).map(eins));
  let ok=false, msg="";
  if(zeilen.length){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/kabine_lob`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify(zeilen)});
      if(sbCheck401(r)){ _botBusy=false; return; }
      ok=r.ok; if(!ok)msg=(typeof sbDeniedMsg==="function")?sbDeniedMsg(r,"Speichern fehlgeschlagen – ist die Migration v803 eingespielt?"):"Speichern fehlgeschlagen";
    }catch(e){ msg="Kein Netz – nichts gesendet."; }
  }else msg="Kein Kind erreicht – bitte Netz prüfen und noch einmal senden.";
  _botBusy=false;
  if(!ok){
    if(meld)meld.textContent=msg; botschaftZurueckZumFormular(); return;
  }
  botschaftZu();
  toast(ohne.length?`💬 An ${zeilen.length} Kinder gesendet – nicht erreicht: ${ohne.map(n=>String(n).split(" ")[0]).join(", ")}`:`💬 An ${zeilen.length} Kind${zeilen.length===1?"":"er"} gesendet ✓`,ohne.length?"err":undefined);
  botschaftRender();
}
/* Zurückziehen: die Zeilen der Nachricht und – soweit vorhanden – ihre Sprachdateien löschen. */
async function botschaftZurueck(gruppe){
  if(!sbToken())return;
  const g=String(gruppe||""); if(!g)return;
  let pfade=[];
  try{
    const filter=/^[0-9a-f-]{36}$/i.test(g)?`gruppe=eq.${g}`:null;
    if(!filter){ toast("Diese Nachricht lässt sich nicht zusammen zurückziehen","err"); return; }
    const r=await fetch(`${SB_URL}/rest/v1/kabine_lob?${filter}&select=path`,{headers:sbAuthHeaders()}); if(r.ok)pfade=((await r.json())||[]).map(x=>x.path).filter(Boolean);
    const d=await fetch(`${SB_URL}/rest/v1/kabine_lob?${filter}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(!d.ok){ toast(sbDeniedMsg?sbDeniedMsg(d,"Zurückziehen fehlgeschlagen"):"Zurückziehen fehlgeschlagen","err"); return; }
  }catch(e){ toast("Kein Netz – nicht zurückgezogen","err"); return; }
  pfade.forEach(p=>{ fetch(`${SB_URL}/storage/v1/object/kabine-lob/${p}`,{method:"DELETE",headers:sbAuthHeaders()}).catch(()=>{}); });
  toast("Nachricht zurückgezogen");
  botschaftRender();
}
function kabineLobWahl(){
  const kids=window._elternKids||[];
  if(kids.length===1){ lobListeOpen(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  if(typeof kabinePickKid==="function")kabinePickKid("🎧 Wessen Lob?","lobListeOpen");
}
// „Neu“-Punkt auf der Kachel in der Kabine: ungehörte Lobe aller Kinder dieses Geräts
async function lobNeuLaden(){
  const kids=window._elternKids||[]; if(!kids.length)return;
  let n=0;
  try{ const r=await fetch(`${SB_URL}/rest/v1/kabine_lob?spieler_id=in.(${kids.map(k=>Number(k.spieler_id)).join(",")})&gehoert_am=is.null&select=id`,{headers:sbAuthHeaders()}); if(r.ok)n=(await r.json()).length; }catch(e){}
  document.querySelectorAll("#kabine-body .kab-lob-neu").forEach(x=>x.remove());
  if(!n)return;
  const t=document.querySelector('#kabine-body button[onclick*="kabineLobWahl"]')||document.getElementById("kab-tuer-ich"); if(!t)return;   // v965: auf der Startseite steht „neu“ an der Tür
  if(t.id==="kab-tuer-ich"){ const b=document.createElement("span"); b.className="kab-lob-neu"; b.setAttribute("role","status");
    b.style.cssText="position:absolute;top:8px;right:10px;font-size:13px;font-weight:800;color:#fff;background:#db2777;border-radius:999px;padding:3px 10px";
    b.textContent=n===1?"1 neu":n+" neu"; t.appendChild(b); return; }
  const b=document.createElement("span"); b.className="kab-lob-neu"; b.setAttribute("role","status");
  b.style.cssText="margin-left:auto;font-size:13px;font-weight:800;color:#fff;background:#db2777;border-radius:999px;padding:3px 12px;white-space:nowrap";
  b.textContent=n===1?"1 neu":n+" neu"; t.appendChild(b);
}
/* C3 – Team-Arena: Einlauf-Song + Schlachtruf (team_config). Identität wie bei den Großen. */
async function arenaKabineLoad(elId){
  const el=document.getElementById(elId); if(!el)return;
  let cfg={};
  try{const h=sbToken()?sbAuthHeaders():{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY};
    const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.1&select=einlauf_song,schlachtruf`,{headers:h});if(r.ok)cfg=((await r.json())[0])||{};}catch(e){}
  if(!cfg.einlauf_song&&!cfg.schlachtruf){ el.innerHTML=""; return; }
  el.innerHTML=`<div style="background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:12px 14px;text-align:center">
    ${cfg.schlachtruf?`<div style="font-size:15px;font-weight:900">📣 „${esc(cfg.schlachtruf)}"</div>`:""}
    ${cfg.einlauf_song?`<div style="font-size:12px;opacity:.9;margin-top:${cfg.schlachtruf?4:0}px">🎵 Einlauf-Song: ${esc(cfg.einlauf_song)}</div>`:""}
  </div>`;
}
async function arenaEditOpen(){
  if(!sbToken()){toast("Bitte als Trainer anmelden","err");return;}
  let cfg={};
  try{const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.1&select=einlauf_song,schlachtruf`,{headers:sbAuthHeaders()});if(r.ok)cfg=((await r.json())[0])||{};}catch(e){}
  document.getElementById("arena-modal")?.remove();
  const m=document.createElement("div");m.id="arena-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  const fld="width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:14px;background:var(--surface2);color:var(--text);margin-top:4px";
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:420px;width:100%;margin:auto">
    ${mdlHead("arena-modal","🏟️","Team-Arena","","#8b5cf6")}
    <div style="font-size:12px;color:var(--text2);margin-bottom:12px">Schlachtruf & Einlauf-Song – die Kinder sehen sie in der Kabine.</div>
    <label style="font-size:11px;color:var(--text2)">📣 Schlachtruf<input id="ar-ruf" value="${esc(cfg.schlachtruf||"")}" placeholder="Adler Dellbrück, Adler Dellbrück!" style="${fld}"></label>
    <label style="font-size:11px;color:var(--text2);display:block;margin-top:10px">🎵 Einlauf-Song<input id="ar-song" value="${esc(cfg.einlauf_song||"")}" placeholder="z. B. We Are The Champions – Queen" style="${fld}"></label>
    <div style="display:flex;gap:8px;margin-top:14px">
      <button class="btn btn-p btn-sm" onclick="arenaSave(this)"><i class="ti ti-device-floppy"></i>Speichern</button>
      <button class="btn btn-sm" style="margin-left:auto" onclick="document.getElementById('arena-modal').remove()">Abbrechen</button>
    </div>`;
  document.body.appendChild(m);
}
async function arenaSave(btn){
  const schlachtruf=(document.getElementById("ar-ruf")?.value||"").trim()||null;
  const einlauf_song=(document.getElementById("ar-song")?.value||"").trim()||null;
  if(btn)btn.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/team_config?on_conflict=id`,{method:"POST",headers:sbAuthHeaders({'Prefer':'resolution=merge-duplicates'}),body:JSON.stringify({id:1,schlachtruf,einlauf_song,updated_at:new Date().toISOString()})});
    if(sbCheck401(r))return;
    if(!r.ok){toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  finally{if(btn)btn.disabled=false;}
  toast("Arena gespeichert ✓");
  document.getElementById("arena-modal")?.remove();
}
/* ── Zurück-Taste in der Kabine (PO-Feedback): #kabine selbst bleibt bewusst vom globalen
   Back-Handler ausgenommen (Zurück darf den Kabinen-Code nicht umgehen). Aber UNTERSEITEN
   (Album, Post, Komplimente, Stärken …) bekommen einen History-Eintrag: die Smartphone-
   Zurück-Taste führt dann zur Kabinen-Startseite statt aus der App. Der ←-Button verbraucht
   den Eintrag still (gleiches Muster wie elternCatClose). ── */
window._kabSubOn=false;
function kabSubMark(){
  if(document.getElementById("kabine")&&!window._kabSubOn){
    window._kabSubOn=true;
    try{history.pushState({kabSub:1},"");}catch(e){}
  }
}
function kabSubConsume(){
  if(!window._kabSubOn)return;
  window._kabSubOn=false;
  window._mdlSuppress=(window._mdlSuppress||0)+1;
  try{history.back();}catch(e){window._mdlSuppress--;}
}
// (Der popstate-Teil sitzt im zentralen Back-Handler in core.js – eine Stelle, korrekte Reihenfolge.)
/* v1033 · Feedback einer Mutter (14.12.2026): „Mit der Zurück-Taste kommt man ohne Code aus dem Kinderbereich zurück in die App.“
   #kabine hatte keinen eigenen Verlaufseintrag – Zurück verließ die Seite, und der Browser zeigte die zwischengespeicherte
   Eltern-Startseite. Jetzt legt die Kabine beim Öffnen einen Eintrag an; verlässt Zurück ihn, legt sie ihn neu an und sagt, wo
   der Ausgang ist. Holt der Browser die Seite aus dem Zwischenspeicher zurück (pageshow persisted), öffnet sie die Kabine wieder. */
function kabFalle(){ try{ if(!(history.state&&(history.state.adlerKabine||history.state.kabSub)))history.pushState({adlerKabine:1},""); }catch(e){} }
window.addEventListener("popstate",()=>{
  if(window._kabSubOn||!document.getElementById("kabine")||!kabineAktiv())return;   // Unterseite: core.js führt zur Kabinen-Startseite
  if(history.state&&(history.state.adlerKabine||history.state.kabSub))return;
  kabFalle();
  if(typeof toast==="function")toast("🔒 Raus aus der Kabine geht nur mit dem Code – unten „Für Erwachsene“.");
});
window.addEventListener("pageshow",e=>{ if(e&&e.persisted&&kabineAktiv()&&!document.getElementById("kabine")&&!kabineKindModus())kabineOpen(); });
/* v653: Mein Taktikbrett – schieben und malen, nur auf diesem Gerät (md-brett.js). */
function kabineBrett(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  if(typeof brettKabine!=="function"){ if(typeof toast==="function")toast("Das Brett lädt noch – gleich nochmal","info"); return; }
  kabSubMark(); brettKabine(b);
}
/* v962: die Akademie-Karte der Kabine – Adler, zwei große Wege (Unterricht, Trainingsplatz), darunter der Abzeichen-Stand. */
function kabineAkademieHtml(){
  const weg=(mode,t)=>`<button type="button" class="kab-ak-weg kr-kreide" onclick="kabineQuiz('${mode}')">${t}</button>`;
  return `<section id="kab-akademie" class="kr-tafel" aria-label="Adler-Akademie">
    <button type="button" class="kr-tafel-kopf" onclick="kabineQuiz('schule')">
      <svg viewBox="0 0 140 30" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="16" r="6"/><path class="kr-lauf" d="M22 13q18 -14 36 2t36 0" stroke-dasharray="6 6"/><path d="M106 10l10 10m0-10l-10 10"/></g></svg>
      <span class="kr-gross">Akademie</span><span id="kab-ak-stand">Federn sammeln 🪶</span></button>
    ${weg("theorie","Unterricht")}${weg("praxis","Trainingsplatz")}</section>`;
}
async function kabineAkademieStand(){
  const kids=window._elternKids||[]; if(kids.length!==1||typeof abzeichenStandLaden!=="function")return;
  try{
    const st=await abzeichenStandLaden(kids[0].spieler_id), el=document.getElementById("kab-ak-stand"); if(!el||!st)return;
    const br=abzeichenBronzeZahl(st), si=st.silber.size;
    const siMax=(typeof TECHNIK_SILBER!=="undefined"&&TECHNIK_SILBER.length)||11;   // v1053: Zahl aus der Liste (stand noch auf 10)
    el.textContent=`🥉 ${br}/9 Bronze`+(si||br>=ABZ_SILBER_AB?` · 🥈 ${si}/${siMax} Silber`:"");
    const regal=document.getElementById("kr-regal"); if(regal)regal.innerHTML=_krMedaillen(br,9,"#b4692b","#7c4315")+(si||br>=ABZ_SILBER_AB?_krMedaillen(si,siMax,"#f4f7fb","#5d6f8d"):"");
  }catch(e){}
}
/* v965 · Charles 24.11.: „Können wir die Kabine neu sortieren und aufräumen? Es sind mittlerweile viele gute Funktionen drin.
   Aber am Ende zu viel.“ Freigegeben (Bild): oben Team-Level, höchstens zwei Hinweise für heute und die Akademie, darunter drei
   große Türen – „Ich“, „Unser Team“, „Selber machen“ –, dahinter alle Funktionen (je Tür höchstens sechs). „Mehr entdecken“
   fällt weg. Ungenutztes bleibt (Charles: „Behalten, hinten einsortiert“). Zurück aus einer Funktion führt in ihre Tür,
   Zurück aus der Tür auf die Startseite. */
const KAB_TUEREN={
  ich:{emo:"🃏",t:"Ich",kurz:"Karte, Lob, Stärken",f:"#e9eef7",s:"#0f1f3d",kacheln:[
    ["kabineMyCard()","🃏","Meine Karte",true],
    ["kabineLobWahl()","🎧","Lob vom Trainer"],["kabineStaerken()","💪","Meine Stärken"],
    ["kabineRollen()","🎽","Wo spiele ich?"],["kabineMission()","⭐","Meine Mission"],
    ["kabineAlbum()","📖","Sammelalbum",true]]},
  team:{emo:"🤝",t:"Unser Team",kurz:"Regeln, Missionen, Komplimente",f:"#f5c542",s:"#0f1f3d",kacheln:[
    ["kabineCodex()","🤝","Unsere Regeln",true],
    ["kabineShowQuests()","🏆","Team-Missionen"],["kabineKudos()","👏","Kompliment schenken"],
    ["kabineShowGallery()","🖼️","Team-Galerie"],["kabineHype()","🎵","Kabinen-Hype"]]},
  machen:{emo:"✏️",t:"Selber machen",kurz:"Taktikbrett, Reporter, Nest",f:"#6f421d",s:"#ffffff",kacheln:[
    ["kabineBrett()","✏️","Mein Taktikbrett",true],
    ["kabineReporter()","🎙️","Kabinen-Reporter"],["if(typeof nestOpen==='function')nestOpen(null,{kind:true})","🪺","Adler Nest"],
    ["if(typeof kabineMeinTraining==='function')kabineMeinTraining()","📋","Mein Training",true]]}
};
function _kabKachel(fn,emo,label,T,full){
  return `<button type="button" class="kr-kachel${full?" kr-breit":""}" onclick="${fn}" style="background:${T.f};color:${T.s}"><span aria-hidden="true" class="kr-emo">${emo}</span><span>${label}</span></button>`;
}
/* v1053 · Charles 22.12.2026 („Optimiere die komplette Optik … einzigartig, mit viel Liebe zum Detail“, Entwurf „Ja, so bauen“):
   Die Kabine ist ein gezeichneter Raum, die Gegenstände sind die Türen. Fenster = Countdown (je Nacht ein Mond, draußen Tag oder
   Nacht, im Winter Schnee), Adler auf der Leine = Team-Level, Spind mit der eigenen Nummer = „Ich“ (auf dem Regal die echten
   Abzeichen), Tafel = Akademie, Wimpel = „Unser Team“, Bank = „Selber machen“. Flächig gezeichnet, ohne Glanz und Verläufe
   (Beschluss 04.11.2026); Bewegung nur ohne „Bewegung reduzieren“. Alle Kennungen und Wege bleiben wie in v965. */
function _krStil(){
  if(!document.getElementById("nest-schrift")){ const l=document.createElement("link"); l.id="nest-schrift"; l.rel="stylesheet"; l.href="vendor/barlow.css"; document.head.appendChild(l); }
  if(document.getElementById("kr-stil"))return;
  const st=document.createElement("style"); st.id="kr-stil";
  st.textContent=`.kr-raum{flex:1;overflow-y:auto;background:#1f4fb3;color:#fff;display:flex;flex-direction:column}
.kr-raum>*{flex-shrink:0}
.kr-raum button{font-family:inherit;cursor:pointer}
.kr-gross{display:block;font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-seite)*1.24);line-height:1.02}
.kr-kopf{display:flex;align-items:center;gap:10px;padding:12px 16px 10px;background:#173e90}
.kr-kopf h1{flex:1;margin:0}
.kr-kopf button{flex:none;min-height:44px;padding:6px 14px;border:1.5px solid #fff;border-radius:22px;background:transparent;color:#fff;font-size:var(--s-text);font-weight:800}
.kr-fenster{margin:12px 16px 10px;border:8px solid #fff;border-radius:16px;overflow:hidden;position:relative;min-height:112px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8px 10px 30px;color:#fff}
.kr-fenster>svg{position:absolute;left:0;right:0;bottom:0;width:100%;height:34px}
.kr-fenster>div{position:relative}
.kr-fenster .kr-monde{display:flex;gap:6px;height:18px;margin-bottom:3px}
.kr-fenster .kr-monde svg{width:16px;height:18px;animation:kr-auf .5s backwards}
.kr-fenster small{font-size:var(--s-text);font-weight:600}
.kr-flug{position:relative;height:14px;margin:0 34px 4px 0;border-radius:8px;background:#173e90}
.kr-flug i{display:block;height:100%;border-radius:8px;background:#f5c542;animation:kr-weit .9s ease-out}
.kr-flug img{position:absolute;bottom:-9px;width:46px;margin-left:-24px;animation:kr-schweb 4s ease-in-out infinite}
.kr-flug svg{position:absolute;right:-34px;bottom:-3px;width:38px;height:24px}
.kr-dinge{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:4px 16px 0}
#kab-tueren{display:contents}
#kab-tuer-ich{grid-column:1;grid-row:1/span 2;position:relative;border:8px solid #e9eef7;border-radius:12px;background:#c3cfe3;color:#0f1f3d;padding:8px 4px 10px;display:flex;flex-direction:column;align-items:center;min-height:280px}
#kr-regal{align-self:stretch;min-height:44px;border-bottom:6px solid #7f91b0;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;padding:0 4px 3px}
#kr-regal svg{display:block;width:100%;height:18px}
#kab-tuer-ich>svg{flex:1;width:100%;min-height:150px;max-height:230px}
#kab-tuer-ich small,#kab-tuer-team small,#kab-tuer-machen small{font-size:var(--s-text);font-weight:600;line-height:1.25}
.kr-tafel{grid-column:2;grid-row:1;border:7px solid #7a4a22;border-radius:10px;background:#1d5a43;padding:8px;display:flex;flex-direction:column;gap:8px}
.kr-tafel-kopf{border:0;background:none;color:#fff;padding:0;text-align:center}
.kr-tafel-kopf svg{width:100%;height:28px}
#kab-ak-stand{display:block;font-size:var(--s-text);font-weight:600;margin-top:2px}
.kr-kreide{min-height:48px;border:2px dashed #fff;border-radius:10px;background:transparent;color:#fff;font-size:var(--s-text);font-weight:800;padding:4px}
#kab-tuer-team{grid-column:2;grid-row:2;border:0;background:#f5c542;color:#0f1f3d;padding:20px 6px 44px;min-height:140px;border-top:12px solid #d99b1c;clip-path:polygon(0 0,100% 0,100% calc(100% - 34px),50% 100%,0 calc(100% - 34px))}
.kr-boden{flex:1;margin-top:-30px;padding:0 16px 8px;pointer-events:none;background:linear-gradient(transparent 40px,#8f5729 40px,#8f5729 43px,#a96a38 43px);display:flex;align-items:flex-end;min-height:158px}
.kr-boden button{pointer-events:auto}
#kab-tuer-seite .kr-boden{flex:none;margin-top:auto;background:linear-gradient(transparent 92px,#8f5729 92px,#8f5729 95px,#a96a38 95px)}
.kr-boden #kr-adler{flex:none;width:106px;height:138px;border:0;background:none;padding:0;position:relative;z-index:1}
#kr-adler img{width:100%;height:100%;object-fit:contain;object-position:50% 100%;transform-origin:50% 100%}
#kr-adler.kr-hopp img{animation:kr-hopp .7s}
#kab-tuer-machen{flex:1;margin-left:-14px;align-self:flex-end;margin-bottom:14px;border:0;background:#6f421d;color:#fff;border-top:14px solid #e2a468;border-radius:8px 8px 4px 4px;min-height:92px;padding:8px 12px 10px 24px;text-align:left;position:relative}
.kr-bank{flex:1;height:34px;margin:0 0 14px -14px;border-radius:8px 8px 4px 4px;background:linear-gradient(#e2a468 14px,#6f421d 14px)}
#kr-sagt{position:absolute;left:92px;bottom:122px;right:0;max-width:220px;background:#fff;color:#0f1f3d;border-radius:14px;padding:8px 12px;font-size:var(--s-text);font-weight:700;text-align:left;z-index:2}
.kr-raus{border:0;background:#a96a38;padding:0 16px 14px}
.kr-raus button{font-family:inherit;cursor:pointer;width:100%;min-height:48px;border:0;border-radius:14px;background:#6f421d;color:#fff;font-size:var(--s-text);font-weight:600}
.kr-kachel{border:0;border-radius:18px;min-height:116px;padding:12px 8px;font-size:var(--s-karte);font-weight:800;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center}
.kr-kachel.kr-breit{grid-column:1/-1;flex-direction:row;gap:14px;min-height:96px}
.kr-emo{font-size:calc(var(--s-seite)*1.7);line-height:1}
.kr-raum button:active{transform:scale(.97)}
.kr-raum button:focus-visible{outline:4px solid #ffd66b;outline-offset:2px}
@keyframes kr-schweb{50%{transform:translateY(-5px) rotate(-2deg)}}
@keyframes kr-weit{from{width:0}}
@keyframes kr-auf{from{opacity:0;transform:translateY(8px)}}
@keyframes kr-hopp{30%{transform:scale(1.06,.9)}60%{transform:translateY(-26px) rotate(5deg)}}
@media (prefers-reduced-motion:reduce){.kr-raum *{animation:none!important;transition:none!important}}`;
  document.head.appendChild(st);
}
function _krMedaillen(n,von,farbe,rand){
  const b=14; return `<svg viewBox="0 0 ${von*b} 16" aria-hidden="true">${Array.from({length:von},(_,i)=>`<circle cx="${i*b+7}" cy="9" r="5" fill="${i<n?farbe:"none"}" stroke="${i<n?rand:"#6b7d9c"}" stroke-width="1.4"${i<n?"":' stroke-dasharray="2 2"'}/>`).join("")}</svg>`;
}
function _krTrikot(x,nr,s){
  return `<g transform="translate(${x},78) scale(${s})"><path d="M0 -26V-36M-15 -22L0 -31L15 -22" fill="none" stroke="#40506e" stroke-width="2"/><path d="M-14 -20L-6 -24Q0 -19 6 -24L14 -20L23 -9L15 -1L12 -4V24H-12V-4L-15 -1L-23 -9Z" fill="#1a56db" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><text y="13" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="22" fill="#fff">${esc(nr==null?"":String(nr))}</text></g>`;
}
/* Der Adler auf der Bank trägt, was zur Jahreszeit passt (Maskottchen/README.md) */
function _krAdlerBild(){
  const m=new Date().getMonth()+1, t=new Date().getDate(), v=(m===11&&t>=15)||m===12||(m===1&&t<=6)?"weihnachtsmuetze":m<=2?"vereinsmuetze":m<=5?"bluete":m<=8?"sonnenbrille":"schal";
  return `${typeof kfBasis==="function"?kfBasis():""}Maskottchen/varianten/adler_winkt_${v}/adler_winkt_${v}_klein.webp`;
}
const KR_SPRUECHE=["Schön, dass du da bist!","Kopf hoch, Flügel auf!","Fehler? Gehören dazu!","Heute schon gedribbelt?","Zusammen fliegen wir höher!"];
let _krSpruch=-1;
function krAdlerTipp(){
  const k=document.getElementById("kr-adler"); if(!k)return;
  k.classList.remove("kr-hopp"); void k.offsetWidth; k.classList.add("kr-hopp");
  _krSpruch=(_krSpruch+1)%KR_SPRUECHE.length;
  let b=document.getElementById("kr-sagt"); if(!b){ b=document.createElement("div"); b.id="kr-sagt"; b.setAttribute("role","status"); k.parentNode.appendChild(b); }
  b.textContent=KR_SPRUECHE[_krSpruch]; clearTimeout(window._krWeg); window._krWeg=setTimeout(()=>b.remove(),3500);
}
/* Fenster: der Blick nach draußen. nachts dunkel, tags hell, Dezember bis Februar mit Schnee. */
function _krFenster(innen,monde){
  const h=new Date().getHours(), m=new Date().getMonth(), schnee=m===11||m<2, himmel=h>=20||h<6?"#14235a":h<9||h>=17?"#3b4a9c":"#1d63c4", wiese=schnee?"#eaf3ff":"#2f8f5b", tor=schnee?"#5d6f8d":"#fff";
  return `<div class="kr-fenster" style="background:${himmel}"><svg viewBox="0 0 340 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 16Q90 4 180 14T340 8V34H0Z" fill="${wiese}"/><path d="M40 16V1H76V14" fill="none" stroke="${tor}" stroke-width="2.4"/></svg>
    ${monde?`<div class="kr-monde" aria-hidden="true">${Array.from({length:monde},(_,i)=>`<svg viewBox="0 0 16 18" style="animation-delay:${i*90}ms"><path d="M11 1A8 8 0 1 0 15 13A7 7 0 0 1 11 1Z" fill="#ffd66b"/></svg>`).join("")}</div>`:""}<div>${innen}</div></div>`;
}
function _kabTuerKnopf(id){
  const T=KAB_TUEREN[id], text=`<span class="kr-gross">${T.t}</span><small>${T.kurz}</small>`;
  if(id==="ich"){
    const kids=(window._elternKids||[]).slice(0,2), nr=k=>k&&k.kader?k.kader.nr:null;
    return `<button type="button" id="kab-tuer-ich" onclick="kabineTuer('ich')"><span id="kr-regal"></span>
      <svg viewBox="0 0 120 142" aria-hidden="true">${kids.length>1?_krTrikot(34,nr(kids[0]),1.15)+_krTrikot(86,nr(kids[1]),1.15):_krTrikot(60,nr(kids[0]),1.95)}</svg>${text}</button>`;
  }
  return `<button type="button" id="kab-tuer-${id}" onclick="kabineTuer('${id}')">${text}</button>`;
}
function kabineTuer(id){
  const T=KAB_TUEREN[id], b=document.getElementById("kabine-body"); if(!T||!b)return;
  window._kabTuer=id; kabSubMark();
  _krStil();
  b.innerHTML=`<div id="kab-tuer-seite" class="kr-raum">
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px 8px">
      <button type="button" onclick="kabineHome(true)" aria-label="Zurück zur Kabine" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <h2 class="kr-gross" style="margin:0">${T.t}</h2>
    </div>
    ${id==="team"?`<div id="kab-arena" style="padding:0 16px 6px"></div>`:""}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:6px 16px 20px">
      ${T.kacheln.map(k=>_kabKachel(k[0],k[1],k[2],T,!!k[3])).join("")}
    </div>
    <div class="kr-boden" style="position:relative"><button type="button" id="kr-adler" aria-label="Den Adler antippen"><img src="${_krAdlerBild()}" alt="" onerror="this.parentNode.remove()"></button><span class="kr-bank" aria-hidden="true"></span></div></div>`;
  const ad=document.getElementById("kr-adler"); if(ad)ad.onclick=krAdlerTipp;
  if(id==="team"&&typeof arenaKabineLoad==="function")arenaKabineLoad("kab-arena");   // C3: Schlachtruf und Einlauf-Song gehören zum Team
  if(id==="ich")lobNeuLaden();
}
/* Hinweise für heute (Countdown, Post, Wahl, Packliste …): höchstens zwei stehen offen, der Rest hinter „+ n weitere“. */
function kabHeuteBegrenzen(){
  const box=document.getElementById("kab-heute"); if(!box)return;
  const slots=[...box.children].filter(x=>x.id!=="kab-heute-mehr");
  const voll=slots.filter(x=>x.innerHTML.trim()!=="");
  const offen=window._kabHeuteAlle===true, rest=voll.length-2;
  slots.forEach(x=>{ const i=voll.indexOf(x), aus=!offen&&i>=2; if(x.hidden!==aus)x.hidden=aus; });
  let m=document.getElementById("kab-heute-mehr");
  if(rest>0&&!offen){
    const t=`+ ${rest} ${rest===1?"weiterer Hinweis":"weitere Hinweise"}`;
    if(!m){ m=document.createElement("button"); m.type="button"; m.id="kab-heute-mehr"; m.onclick=()=>{ window._kabHeuteAlle=true; kabHeuteBegrenzen(); };
      m.style.cssText="display:block;margin:0 16px 8px auto;min-height:44px;padding:6px 14px;border:1px dashed rgba(255,255,255,.5);border-radius:22px;background:transparent;color:#fff;font-family:inherit;font-size:14px;font-weight:800;cursor:pointer";
      box.appendChild(m); }
    if(m.textContent!==t)m.textContent=t;
  } else if(m) m.remove();
}
function kabineHome(ganz){
  kabSubConsume(); // Rückkehr per ←-Button: den Unterseiten-History-Eintrag still verbrauchen
  if(ganz!==true&&window._kabTuer&&KAB_TUEREN[window._kabTuer]&&!document.getElementById("kab-tuer-seite")){ kabineTuer(window._kabTuer); return; }  // v965: aus der Funktion zurück in ihre Tür
  window._kabTuer=null;
  const b=document.getElementById("kabine-body"); if(!b)return;
  _krStil();
  b.innerHTML=`
    <div class="kr-raum">
    <div class="kr-kopf"><h1 class="kr-gross">Die Kabine</h1>
      <button id="kab-hilfe" onclick="kabineTourStart()" aria-label="Zeig mir die Kabine">Zeig mir alles</button></div>
    <div id="kab-heute">
      <div id="kab-lob"></div><div id="kab-countdown"></div><div id="kab-nest-hinweis"></div><div id="kab-reveal"></div>
      <div id="kab-pack"></div><div id="kab-post"></div><div id="kab-name"></div><div id="kab-wahl"></div><div id="kab-milestone"></div>
    </div>
    <div id="kab-zeit"></div>
    <!-- Stimmungs-Check („Wie war das Training?") vorerst ausgeblendet (PO) -->
    <div id="kab-level" style="padding:0 16px 10px"></div>
    <div class="kr-dinge">${kabineAkademieHtml()}<div id="kab-tueren">${_kabTuerKnopf("ich")}${_kabTuerKnopf("team")}</div></div>
    <div class="kr-boden" style="position:relative"><button type="button" id="kr-adler" onclick="krAdlerTipp()" aria-label="Den Adler antippen"><img src="${_krAdlerBild()}" alt="" onerror="this.parentNode.remove()"></button>${_kabTuerKnopf("machen")}</div>
    </div>
    ${window._kindGeraetModus?"":`<div class="kr-raus"><button onclick="kabineExit()">🔒 Für Erwachsene: Kabine verlassen</button></div>`}`;
  try{ const box=document.getElementById("kab-heute"); if(box&&typeof MutationObserver==="function"){ let t=null; new MutationObserver(()=>{ clearTimeout(t); t=setTimeout(kabHeuteBegrenzen,60); }).observe(box,{childList:true,subtree:true}); } }catch(e){}
  kabineAkademieStand();                                        // v962: Abzeichen-Stand auf der Akademie-Karte
  teamLevelLoad("kab-level",true);                             // C1: Team-Level (v965: schmal)
  kabineLobLoad();                                              // v675: Federn vom Trainerteam mit Grund
  lobNeuLaden();                                                // v755: „neu“ – v965 auf der Tür „Ich“
  kabineCountdownLoad();                                        // G6: Countdown bis zum nächsten Spiel
  kabineRevealLoad();                                           // H4: Rollen-Reveal am Spieltag
  if(typeof kabineNestHinweisLoad==="function")kabineNestHinweisLoad();   // v734: „Du bist im nächsten Adler Nest!“
  kabinePackLoad();                                             // H3: Spieltag-Packliste
  kabinePostLoad();                                             // I-A: 📬 Adler-Post (Kudos + Genesungsgrüße)
  if(typeof kabineNamenLoad==="function")kabineNamenLoad();       // v1015: 🦅 Namen für den Adler vorschlagen
  kabineWahlLoad();                                             // I-A: 🗳️ Kabinen-Wahl
  kabineZeitAnzeige();                                          // Restzeit-Hinweis (v636: ohne Buchung)
  // kabineStimmungLoad();  // H2 – vom PO vorerst ausgeblendet                                         // H2: Kinder-Stimmungs-Check
  kabineMilestoneLoad();                                        // H7: frische Team-Meilensteine feiern
  if(!window._kabTourGeprueft){ window._kabTourGeprueft=true; setTimeout(kabineTourMaybe,900); }   // v658
}
/* v658 · Tour für Kinder (PO 28.09.: „… für die Kids-App … in kinderverständlicher Sprache für
   7- bis 9- oder 10-Jährige“). Kurze Sätze, Du-Form, ein Ding pro Schritt, keine Fachwörter
   wie „Modul“ oder „App-Zeit“. Große Schrift und Knöpfe (opt.kind). Kein Textfeld, kein Netz.
   Das Quiz lädt eine eigene Seite – deshalb zeigt die Tour auf die Kachel, öffnet sie aber nicht. */
const KABINE_TOUR=[
  {emo:"🦅", t:"Hallo, Adler!", sel:["#kab-hilfe"],
   d:"Das hier ist deine Kabine. Ich zeige dir kurz, was du hier alles machen kannst."},
  {emo:"⏰", t:"Wann ist das nächste Spiel?", sel:["#kab-countdown"],
   d:"Schau aus dem Fenster: Jeder Mond ist einmal schlafen bis zum nächsten Spiel."},
  {emo:"🪶", t:"Euer Team-Level", sel:["#kab-level"],
   d:"Hier siehst du, wie viele Federn euer ganzes Team schon gesammelt hat. Mit jeder Feder fliegt der Adler näher ans Nest. Dort wartet das nächste Level."},
  {emo:"🎓", t:"Adler-Akademie", sel:["#kab-akademie"],
   d:"Hier lernst du. Im Unterricht mit Bildern und Fragen. Auf dem Trainingsplatz übst du mit dem Ball zu Hause. Dafür gibt es Federn 🪶."},
  {emo:"🃏", t:"Ich", sel:["#kab-tuer-ich"],
   d:"Das ist dein Spind. Hier ist alles über dich: deine Spielerkarte, das Lob vom Trainer, deine Stärken und dein Sammelalbum."},
  {emo:"🤝", t:"Unser Team", sel:["#kab-tuer-team"],
   d:"Im Wimpel sind eure Regeln, die Team-Missionen und die Komplimente. Sag einem Mitspieler, was er toll gemacht hat!"},
  {emo:"✏️", t:"Selber machen", sel:["#kab-tuer-machen"],
   d:"Auf der Bank machst du selbst etwas: Aufstellungen auf dem Taktikbrett, ein Interview als Reporter oder du liest das Adler Nest."},
  {emo:"⚽", t:"Viel Spaß!", sel:["#kab-hilfe"],
   d:"Wenn du etwas vergessen hast: Tipp auf „Zeig mir alles“. Und tipp mal auf den Adler! Und jetzt: Los geht's!"},
];
function kabineTourMaybe(){
  if(!document.getElementById("kab-hilfe"))return;          // nur auf der Startseite der Kabine
  try{ if(localStorage.getItem("adler_kinder_tour"))return; }catch(e){}
  kabineTourStart();
}
function kabineTourStart(){ if(typeof fuehrungStart==="function")fuehrungStart(KABINE_TOUR,{kind:true,schluessel:"adler_kinder_tour"}); }
/* v563: Der nächste Termin, bei dem wenigstens eines der angemeldeten Kinder dabei sein
   kann. Ein Spiel, für das abgesagt wurde, ist für dieses Kind kein Spiel: „Noch 4× schlafen"
   wäre eine Vorfreude auf einen Tag zu Hause, und die Packliste eine Aufforderung, für ihn
   die Tasche zu packen. Übersprungen wird nur, wo ALLE Kinder abgesagt haben – wer noch
   nichts gesagt hat, gilt als möglich, denn eine offene Rückmeldung ist keine Absage. */
async function _kabNaechsterTermin(){
  const heute=isoLokal();
  let liste=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?select=id,datum,typ,gegner,titel,uhrzeit,uhrzeit_ende&typ=in.(spiel,turnier)&datum=gte.${heute}&order=datum.asc&limit=8`,{headers:sbAuthHeaders()});if(r.ok)liste=(await r.json())||[];}catch(e){}
  if(!liste.length)return null;
  const kids=(window._elternKids||[]).map(k=>k.spieler_id).filter(Boolean);
  if(!kids.length)return liste[0];
  const abgesagt={};
  /* Auf dem Kindergeraet fragt die Kabine nicht `rueckmeldungen` ab - dort steht neben
     der Absage auch, wer wann was geschrieben hat. kind_abgesagt() liefert genau das,
     was der Countdown braucht: die Termin-IDs, fuer die dieses Kind abgesagt hat. */
  try{
    if(kabineKindModus()){
      for(const id of kids){
        const r=await fetch(`${SB_URL}/rest/v1/rpc/kind_abgesagt`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({p_spieler:id})});
        if(!r.ok)return liste[0];
        ((await r.json())||[]).forEach(tid=>{ (abgesagt[tid]=abgesagt[tid]||{})[id]="abgesagt"; });
      }
    }else{
      const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=in.(${liste.map(t=>t.id).join(",")})&spieler_id=in.(${kids.join(",")})&select=termin_id,spieler_id,status`,{headers:sbAuthHeaders()});
      if(r.ok)((await r.json())||[]).forEach(z=>{ (abgesagt[z.termin_id]=abgesagt[z.termin_id]||{})[z.spieler_id]=z.status; });
    }
  }catch(e){ return liste[0]; }
  return liste.find(t=>kids.some(id=>((abgesagt[t.id]||{})[id]||"")!=="abgesagt"))||null;
}
/* v731 (PO 03.10., Bildschirmfoto Kabine): „Heute ist Spieltag sollte 2 Stunden nach dem offiziellen Ende
   des Spiels auch umspringen auf ‚Heute war Spieltag‘. Vielleicht mit einem motivierenden Hinweis.“
   Grundlage ist uhrzeit_ende des Termins (bei Spielen Pflicht); ohne Endzeit bleibt es beim alten Text. */
const KAB_NACH_SPIEL=[
  "Stark gekämpft, Adler! Jetzt gut essen, viel trinken und die Beine hochlegen. 💪",
  "Egal wie es ausging: Ihr habt als Team gespielt – darauf kommt es an. 🦅",
  "Was hat heute richtig gut geklappt? Erzähl es zu Hause – und beim nächsten Training geht’s weiter! ⚽",
  "Jedes Spiel macht dich ein Stück besser. Ausruhen – und bald wieder Vollgas! 🔥"
];
function _kabSpieltagVorbei(t){
  if(!t||!t.uhrzeit_ende||t.datum!==isoLokal())return false;
  const m=String(t.uhrzeit_ende).match(/^(\d{1,2}):(\d{2})/); if(!m)return false;
  const ende=new Date(t.datum+"T00:00:00"); ende.setHours(+m[1],+m[2]+120,0,0);   // offizielles Ende + 2 Stunden
  return Date.now()>=ende.getTime();
}
// G6: „Noch X× schlafen bis zum nächsten Spiel!" – Motivation im Kinder-Modus.
async function kabineCountdownLoad(){
  const el=document.getElementById("kab-countdown"); if(!el)return;
  const heute=isoLokal();
  const t=await _kabNaechsterTermin();
  if(!t){el.innerHTML="";window._kabSpieltag=false;return;}
  const d=new Date(t.datum+"T00:00:00"), today=new Date(heute+"T00:00:00");
  const days=Math.round((d-today)/864e5);
  window._kabSpieltag=days<=0; // ✨ fürs Album: Spieltags-Glückstüte
  const vorbei=days<=0&&_kabSpieltagVorbei(t);   // v731
  const label=vorbei?"Heute war Spieltag! 🦅":days<=0?"Heute ist Spieltag! 🔥":days===1?"Morgen ist Spieltag! 🔥":`Noch ${days}× schlafen bis zum Spiel!`;
  const mut=vorbei?KAB_NACH_SPIEL[[...String(t.datum)].reduce((a,c)=>a+c.charCodeAt(0),0)%KAB_NACH_SPIEL.length]:"";
  el.innerHTML=_krFenster(`<span class="kr-gross">${label}</span><small>${t.typ==="turnier"?"🏆 Turnier":"gegen "+esc(t.gegner||t.titel||"?")} · ${["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]}, ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})}</small>${mut?`<div class="kab-nach-spiel" style="font-size:13px;font-weight:700;margin-top:8px;line-height:1.4">${mut}</div>`:""}`,days>0&&days<=10?days:0);
}
/* H4 – Rollen-Reveal: hat der Trainer für HEUTE eine Aufstellung gespeichert, darf das Kind
   seine Rolle in der Kabine „aufdecken" (RPC kind_rolle_heute, weil aufstellungen trainer-only ist). */
const KAB_ROLLEN={tw:["🥅","TORWART"],auf:["🛡️","AUFPASSER"],fll:["⚡","FLITZER LINKS"],flr:["⚡","FLITZER RECHTS"],jaeg:["🎯","JÄGER"]};
async function kabineRevealLoad(){
  const el=document.getElementById("kab-reveal"); if(!el)return;
  const kids=window._elternKids||[]; if(!kids.length){el.innerHTML="";return;}
  const heute=isoLokal();
  let hatSpiel=false;
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?select=id&typ=in.(spiel,turnier)&datum=eq.${heute}&limit=1`,{headers:sbAuthHeaders()});if(r.ok)hatSpiel=!!(await r.json()).length;}catch(e){}
  if(!hatSpiel){el.innerHTML="";return;}
  const rollen=[];
  await Promise.all(kids.map(async k=>{
    try{const r=await fetch(`${SB_URL}/rest/v1/rpc/kind_rolle_heute`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler:k.spieler_id})});
      if(r.ok){const d=await r.json();if(d&&d.ok&&d.rolle&&KAB_ROLLEN[d.rolle])rollen.push({sid:k.spieler_id,name:(k.kader&&k.kader.name)||"",rolle:d.rolle});}}catch(e){}
  }));
  if(!rollen.length){el.innerHTML="";return;}
  el.innerHTML=rollen.map(x=>{
    let seen=null; try{seen=localStorage.getItem(`adler_reveal_${x.sid}_${heute}`);}catch(e){}
    if(seen){const R=KAB_ROLLEN[x.rolle];
      return `<div style="margin:2px 16px 8px;background:linear-gradient(135deg,rgba(168,85,247,.5),rgba(124,58,237,.32));border-radius:16px;padding:12px;text-align:center;color:#fff">
        <div style="font-size:12px;opacity:.85">${esc(x.name)} – deine Rolle heute:</div>
        <div style="font-size:20px;font-weight:900;margin-top:2px">${R[0]} ${R[1]}</div></div>`;}
    return `<button onclick="kabineRevealShow(${x.sid},'${x.rolle}','${jsq(x.name)}')" style="display:flex;align-items:center;gap:10px;margin:2px 16px 8px;width:calc(100% - 32px);border:1px solid rgba(255,255,255,.2);border-radius:16px;background:linear-gradient(135deg,rgba(168,85,247,.6),rgba(124,58,237,.4));color:#fff;font-family:inherit;cursor:pointer;padding:14px;text-align:left">
      <span style="font-size:26px">🎁</span>
      <span style="flex:1;min-width:0"><span style="display:block;font-size:14px;font-weight:900">${esc(x.name)} – deine Rolle für heute ist da!</span>
      <span style="display:block;font-size:11.5px;opacity:.9">Tippe zum Aufdecken 🤫</span></span>
    </button>`;
  }).join("");
}
function kabineRevealShow(sid,rolle,name){
  const heute=isoLokal();
  try{localStorage.setItem(`adler_reveal_${sid}_${heute}`,"1");}catch(e){}
  const R=KAB_ROLLEN[rolle]||["⚽","ADLER"];
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div id="kab-reveal-view" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;position:relative;overflow:hidden;padding:24px;text-align:center;color:#fff">
    <div style="font-size:14px;opacity:.85">${esc(name)}, heute bist du…</div>
    <div style="font-size:78px;line-height:1">${R[0]}</div>
    <div style="font-size:30px;font-weight:900;letter-spacing:1px">${R[1]}</div>
    <div style="font-size:13px;opacity:.9;max-width:320px">Gib alles für dein Team – und hab Spaß dabei! 🦅</div>
    <button onclick="kabineHome()" style="margin-top:14px;border:none;border-radius:14px;background:rgba(255,255,255,.16);color:#fff;font-family:inherit;font-size:14px;font-weight:800;padding:12px 22px;cursor:pointer">Zurück zur Kabine</button>
  </div>`;
  try{navigator.vibrate&&navigator.vibrate([60,80,60,80,160]);}catch(e){}
  const cont=document.getElementById("kab-reveal-view");
  if(cont&&typeof confetti==="function")confetti(cont);
}
/* H3 – Spieltag-Packliste: ab dem Vorabend packt das Kind seine Tasche virtuell. Haken lokal
   (localStorage je Kind+Datum); alles gepackt → Konfetti + 5 Federn (xp_award_event 'packliste',
   idempotent über quelle_id – die Federn gibt es je Spieltag genau einmal). */
const KAB_PACK_ITEMS=["👟 Fußballschuhe","🦵 Schienbeinschoner","🧦 Stutzen","👕 Adler-Trikot","🥤 Trinkflasche","🧥 Jacke für danach","😄 Gute Laune"];
let _kabPackTermin=null;
function _kabPackGet(sid,datum){ try{return JSON.parse(localStorage.getItem(`adler_pack_${sid}_${datum}`)||"{}");}catch(e){return {};} }
async function kabinePackLoad(){
  const el=document.getElementById("kab-pack"); if(!el)return;
  const kids=window._elternKids||[]; if(!kids.length){el.innerHTML="";return;}
  const heute=isoLokal();
  const t=await _kabNaechsterTermin();
  _kabPackTermin=t;
  if(!t){el.innerHTML="";return;}
  const days=Math.round((new Date(t.datum+"T00:00:00")-new Date(heute+"T00:00:00"))/864e5);
  if(days>1){el.innerHTML="";return;} // erst ab dem Vorabend
  if(days<=0&&_kabSpieltagVorbei(t)){el.innerHTML="";return;} // v731: nach dem Spiel keine Packliste mehr
  const fertig=kids.every(k=>{const st=_kabPackGet(k.spieler_id,t.datum);return KAB_PACK_ITEMS.every((_,i)=>st[i]);});
  el.innerHTML=`<button onclick="kabinePack()" style="display:flex;align-items:center;gap:10px;margin:2px 16px 8px;width:calc(100% - 32px);border:1px solid rgba(255,255,255,.18);border-radius:16px;background:${fertig?"rgba(34,197,94,.28)":"linear-gradient(135deg,rgba(245,158,11,.55),rgba(217,119,6,.35))"};color:#fff;font-family:inherit;cursor:pointer;padding:12px 14px;text-align:left">
    <span style="font-size:26px">🎒</span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:14px;font-weight:900">${fertig?"Tasche gepackt – stark! ✅":"Tasche packen fürs "+(t.typ==="turnier"?"Turnier":"Spiel")}</span>
    <span style="display:block;font-size:11.5px;opacity:.85">${days<=0?"Heute":"Morgen"} ist ${t.typ==="turnier"?"Turnier":"Spieltag"} – hast du alles dabei?</span></span>
    <span style="font-size:18px;opacity:.85">›</span>
  </button>`;
}
function kabinePack(){
  const kids=window._elternKids||[];
  if(!_kabPackTermin||!kids.length)return;
  if(kids.length===1){ kabinePackFor(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  kabinePickKid("🎒 Wessen Tasche?","kabinePackFor");
}
function kabinePackFor(sid,name){
  const b=document.getElementById("kabine-body"); if(!b||!_kabPackTermin)return;
  const t=_kabPackTermin, st=_kabPackGet(sid,t.datum);
  const alle=KAB_PACK_ITEMS.every((_,i)=>st[i]);
  b.innerHTML=`<div id="kab-pack-view" style="flex:1;overflow-y:auto;position:relative">
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:18px;font-weight:800">🎒 ${esc(name||"Meine")} Tasche</div>
    </div>
    <div style="font-size:12px;opacity:.85;padding:0 16px 10px;text-align:center;color:#fff">Pack deine Tasche fürs ${t.typ==="turnier"?"Turnier":"Spiel"} – Haken für alles, was drin ist!</div>
    <div style="display:flex;flex-direction:column;gap:10px;padding:0 16px 16px">
      ${KAB_PACK_ITEMS.map((it,i)=>`<button onclick="kabinePackTap(${sid},${i},'${jsq(name)}')" style="display:flex;align-items:center;gap:12px;border:none;border-radius:16px;padding:14px;font-family:inherit;font-size:16px;font-weight:800;cursor:pointer;text-align:left;${st[i]?"background:linear-gradient(135deg,rgba(34,197,94,.55),rgba(5,150,105,.35));color:#fff":"background:rgba(255,255,255,.10);color:rgba(255,255,255,.92)"}">
        <span style="font-size:22px">${st[i]?"✅":"⬜"}</span><span style="flex:1">${it}</span>
      </button>`).join("")}
    </div>
    ${alle?`<div style="text-align:center;padding:0 16px 20px;font-size:15px;font-weight:900;color:#fff">Alles drin – du bist startklar! 🦅</div>`:""}
  </div>`;
}
async function kabinePackTap(sid,idx,name){
  if(!_kabPackTermin)return;
  const t=_kabPackTermin, st=_kabPackGet(sid,t.datum);
  st[idx]=st[idx]?0:1;
  try{localStorage.setItem(`adler_pack_${sid}_${t.datum}`,JSON.stringify(st));}catch(e){}
  try{navigator.vibrate&&navigator.vibrate(20);}catch(e){}
  const alle=KAB_PACK_ITEMS.every((_,i)=>st[i]);
  kabinePackFor(sid,name);
  if(alle){
    const cont=document.getElementById("kab-pack-view");
    if(cont&&typeof confetti==="function")confetti(cont);
    try{navigator.vibrate&&navigator.vibrate([40,60,40,60,120]);}catch(e){}
    // Sticker-Tüte fürs komplette Packen – 1× je Kind & Spieltag (Farming-Schutz per Flag)
    try{const pk=`adler_tuete_pack_${sid}_${t.datum}`;
      if(!localStorage.getItem(pk)){localStorage.setItem(pk,"1");albumTuete(sid);}}catch(e){}
    try{
      const r=await fetch(`${SB_URL}/rest/v1/rpc/xp_award_event`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler_id:sid,p_quelle:"packliste",p_quelle_id:"pack"+t.datum})});
      if(r.ok){const d=await r.json();if(d>0)toast(`🎒 Tasche gepackt – ${XP_ICON} +${d} ${XP_LABEL} und 🎁 +1 Sticker-Tüte!`);}
    }catch(e){}
  }
}
/* H2 – Kinder-Stimmungs-Check: am Tag eines Termins fragt die Kabine das Kind selbst
   („Wie war's heute?", 3 Smileys). Ein Eintrag pro Kind & Tag (kind_stimmung); die
   Eltern-Session darf per RLS nur die eigenen Kinder schreiben. Der Trainer sieht die
   Stimmungslage gebündelt im Saison-Cockpit. */
const KAB_MOODS=[[1,"😞","war nicht so gut"],[2,"😐","war okay"],[3,"😄","war super"]];
async function kabineStimmungLoad(){
  const el=document.getElementById("kab-stimmung"); if(!el)return;
  const kids=window._elternKids||[]; if(!kids.length){el.innerHTML="";return;}
  const heute=isoLokal();
  let t=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?select=typ&datum=eq.${heute}&limit=1`,{headers:sbAuthHeaders()});if(r.ok)t=(await r.json())[0]||null;}catch(e){}
  if(!t){el.innerHTML="";return;}
  let done=[];
  try{const ids=kids.map(k=>k.spieler_id).join(",");
    const r=await fetch(`${SB_URL}/rest/v1/kind_stimmung?spieler_id=in.(${ids})&datum=eq.${heute}&select=spieler_id`,{headers:sbAuthHeaders()});
    if(r.ok)done=(await r.json()).map(x=>x.spieler_id);}catch(e){}
  const offen=kids.filter(k=>!done.includes(k.spieler_id));
  if(!offen.length){el.innerHTML="";return;}
  const was=t.typ==="training"?"Training":"Spieltag";
  el.innerHTML=`<div style="margin:2px 16px 8px;background:rgba(255,255,255,.14);border-radius:16px;padding:12px 14px;color:#fff">
    <div style="font-size:14px;font-weight:900;text-align:center">Wie war dein ${was} heute?</div>
    ${offen.map(k=>`<div style="display:flex;align-items:center;gap:8px;margin-top:8px;justify-content:center">
      ${kids.length>1?`<span style="flex:1;font-size:13px;font-weight:700">${esc((k.kader&&k.kader.name)||"")}</span>`:""}
      ${KAB_MOODS.map(m=>`<button onclick="kabineStimmungSet(${k.spieler_id},${m[0]})" aria-label="${m[2]}" style="border:none;background:rgba(255,255,255,.12);border-radius:14px;width:60px;height:54px;font-size:28px;cursor:pointer">${m[1]}</button>`).join("")}
    </div>`).join("")}
  </div>`;
}
async function kabineStimmungSet(sid,mood){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_stimmung?on_conflict=spieler_id,datum`,{method:"POST",headers:sbAuthHeaders({'Prefer':'resolution=merge-duplicates'}),body:JSON.stringify({spieler_id:sid,datum:isoLokal(),mood})});
    if(!r.ok&&r.status!==201){toast("Konnte nicht speichern","err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  try{navigator.vibrate&&navigator.vibrate([30,40,60]);}catch(e){}
  albumTuete(sid); // Sticker-Tüte fürs Mitmachen (max. 1/Tag/Kind über die DB-Unique)
  toast((mood===3?"Super! 😄":mood===2?"Danke dir! 🙂":"Danke, dass du ehrlich bist – dein Trainer ist für dich da! 💙")+" · 🎁 +1 Sticker-Tüte");
  kabineStimmungLoad();
}
/* H7 – Team-Meilensteine: die RPC berechnet & persistiert Team-Marken (Tore/Spiele/Federn/
   „jeder hat getroffen"); frisch Erreichtes (14 Tage) wird in der Kabine gefeiert. */
async function kabineMilestoneLoad(){
  const el=document.getElementById("kab-milestone"); if(!el)return;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/team_meilensteine`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)rows=(await r.json())||[];}catch(e){}
  const grenze=new Date(Date.now()-14*864e5).toISOString().slice(0,10);
  const frisch=(rows||[]).filter(m=>m.erreicht_am>=grenze).slice(0,2);
  if(!frisch.length){el.innerHTML="";return;}
  el.innerHTML=frisch.map(m=>`<div style="margin:2px 16px 8px;background:linear-gradient(135deg,rgba(251,191,36,.5),rgba(245,158,11,.3));border-radius:16px;padding:12px;text-align:center;color:#fff">
    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;opacity:.85">🎉 Team-Meilenstein</div>
    <div style="font-size:15px;font-weight:900;margin-top:2px">${esc(m.label)}</div>
  </div>`).join("");
}
/* I-A – Adler-Post: Kind→Kind-Komplimente (Kudos) & Genesungsgrüße in EINER Tabelle
   (kabine_post). Vordefinierte Texte (text_key) statt Freitext → keine Moderationslast.
   Anti-Spam: 1 Post je Absender→Empfänger & Tag (DB-Unique). Der Empfangs-Slot bündelt
   alles Persönliche in EINEM Briefkasten, damit die Kabine oben nicht zustaut. */
/* ⚠️ REIHENFOLGE IST DATEN. `kabine_post.text_key` speichert den INDEX in dieser Liste –
   eine verschobene Zeile ändert rückwirkend den Text bereits verschickter Post. Also:
   nur ANHÄNGEN, und einen vorhandenen Text nur umformulieren, wenn die Bedeutung bleibt.

   PO: „ein kind gibt dem anderen kind ja nicht während des Spiels oder Training ein
   Kompliment sondern eher von zu Hause über das Handy. Die inhalte sind dafür aber teilweise
   unpassend." Stimmt: „Starker Pass!" ist ein Zuruf aus dem Moment. Von der Couch aus, zwei
   Tage später, gilt zweierlei – der Rückblick braucht eine Zeitangabe („letztes Mal"), und
   das meiste sollte gar nicht an einer einzelnen Szene hängen, sondern an der PERSON. Deshalb
   sind 0–7 behutsam umformuliert (Bedeutung unverändert) und 8–13 neu: Sätze, die man auch
   dann schicken kann, wenn beim letzten Spiel nichts Besonderes passiert ist. */
const KUDOS_TEXTE=[
  "⚽ Dein Pass letztes Mal war stark!",      // 0
  "🔥 Du hast letztes Mal super gekämpft!",   // 1
  "👏 Danke, dass du mich angefeuert hast!",  // 2
  "🤝 Du bist mega fair!",                    // 3
  "😄 Mit dir macht's am meisten Spaß!",      // 4
  "🛡️ Deine Abwehr letztes Mal war stark!",   // 5
  "🎯 Dein Tor letztes Mal war der Hammer!",  // 6
  "💪 Du gibst nie auf!",                     // 7
  "🦅 Schön, dass du in unserem Team bist!",  // 8  ── ab hier neu (v420)
  "😊 Ich freu mich aufs nächste Training mit dir!",
  "🤗 Du machst mir Mut, wenn mal was schiefgeht.",
  "🏃 Du bist immer voll dabei!",
  "🙌 Danke, dass du mir geholfen hast!",
  "🌟 Du bist ein super Teamkollege!"
];
const GENESUNG_TEXTE=["💌 Gute Besserung!","🦅 Wir vermissen dich!","💪 Komm bald wieder!","⚽ Der Platz wartet auf dich!"];
const HORST_TEXTE=["🎂 Alles Gute zum Geburtstag! Das ganze Nest feiert dich heute – dein Horst 🦅"];
function kabinePostText(typ,key){ const L=typ==="genesung"?GENESUNG_TEXTE:typ==="horst"?HORST_TEXTE:KUDOS_TEXTE; return L[key]||L[0]; }
/* v675 · Federn, die das Trainerteam frei vergeben hat, mit Grund – die letzten zwei Wochen.
   Lesend per GET (xp_lob ist stable); Eltern und das Kind selbst sehen nur ihre eigenen. */
async function kabineLobLoad(){
  const el=document.getElementById("kab-lob"); if(!el)return;
  const kids=window._elternKids||[]; if(!kids.length){el.innerHTML="";return;}
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/xp_lob?p_ids=${encodeURIComponent("{"+kids.map(k=>Number(k.spieler_id)).join(",")+"}")}`,{headers:sbAuthHeaders()});
    if(r.ok)rows=(await r.json())||[];}catch(e){}
  if(!rows.length){el.innerHTML="";return;}
  el.innerHTML=`<div class="kab-lob" style="margin:2px 16px 8px;padding:10px 14px;border:1px solid rgba(255,255,255,.25);border-radius:16px;background:rgba(255,255,255,.14);color:#fff">
    <div style="font-size:12px;font-weight:800;opacity:.9;text-transform:uppercase;letter-spacing:.5px">${XP_ICON} Vom Trainerteam</div>
    ${rows.slice(0,3).map(x=>`<div style="display:flex;gap:8px;align-items:baseline;margin-top:4px;font-size:14px"><b style="flex:none">+${Number(x.delta)||0}</b><span>${esc(x.grund||"")}</span></div>`).join("")}
  </div>`;
}
async function kabinePostLoad(){
  const el=document.getElementById("kab-post"); if(!el)return;
  const kids=window._elternKids||[]; if(!kids.length){el.innerHTML="";return;}
  let neu=0;
  try{const ids=kids.map(k=>k.spieler_id).join(",");
    const r=await fetch(`${SB_URL}/rest/v1/kabine_post?an_spieler=in.(${ids})&gesehen=eq.false&select=id`,{headers:sbAuthHeaders()});
    if(r.ok)neu=((await r.json())||[]).length;}catch(e){}
  if(!neu){el.innerHTML="";return;}
  el.innerHTML=`<button onclick="kabinePostOpen()" style="display:flex;align-items:center;gap:10px;margin:2px 16px 8px;width:calc(100% - 32px);border:1px solid rgba(255,255,255,.2);border-radius:16px;background:linear-gradient(135deg,rgba(236,72,153,.55),rgba(190,24,93,.35));color:#fff;font-family:inherit;cursor:pointer;padding:14px;text-align:left">
    <span style="font-size:26px">📬</span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:14px;font-weight:900">Deine Adler-Post ist da!</span>
    <span style="display:block;font-size:11.5px;opacity:.9">${neu} neue Nachricht${neu===1?"":"en"} – tippe zum Öffnen 💌</span></span>
  </button>`;
}
async function kabinePostOpen(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  const kids=window._elternKids||[];
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  const ab=new Date(Date.now()-14*864e5).toISOString();
  let rows=[];
  try{const ids=kids.map(k=>k.spieler_id).join(",");
    const r=await fetch(`${SB_URL}/rest/v1/kabine_post?an_spieler=in.(${ids})&created_at=gte.${ab}&select=*&order=created_at.desc`,{headers:sbAuthHeaders()});
    if(r.ok)rows=(await r.json())||[];}catch(e){}
  // Absender-Namen über die RPC (Eltern-RLS auf kader zeigt nur die eigenen Kinder)
  const nameById={};
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/kader_namen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});
    if(r.ok)((await r.json())||[]).forEach(k=>nameById[k.id]=k.name);}catch(e){}
  const kidName=sid=>{const k=kids.find(x=>x.spieler_id===sid);return (k&&k.kader&&k.kader.name)||"";};
  const neuIds=rows.filter(x=>!x.gesehen).map(x=>x.id);
  b.innerHTML=`<div id="kab-post-view" style="flex:1;overflow-y:auto;position:relative">
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:18px;font-weight:800;color:#fff">📬 Adler-Post</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;padding:0 16px 16px">
      ${rows.length?rows.map(x=>`<div style="border-radius:16px;padding:14px;color:${x.typ==="horst"?"#78350f":"#fff"};background:${x.typ==="horst"?"linear-gradient(135deg,rgba(253,224,71,.85),rgba(245,158,11,.6))":x.typ==="genesung"?"linear-gradient(135deg,rgba(244,63,94,.5),rgba(190,18,60,.32))":"linear-gradient(135deg,rgba(236,72,153,.5),rgba(147,51,234,.32))"};${x.gesehen?"opacity:.75":""}">
        <div style="font-size:11px;opacity:.85">${x.gesehen?"":"🆕 "}von <b>${x.typ==="horst"?"Horst dem Adler 🦅":esc(nameById[x.von_spieler]||"einem Adler")}</b>${kids.length>1?` · für ${esc(kidName(x.an_spieler))}`:""}</div>
        <div style="font-size:17px;font-weight:900;margin-top:4px">${esc(kabinePostText(x.typ,x.text_key))}</div>
      </div>`).join(""):'<div style="text-align:center;color:#fff;opacity:.8;padding:30px 16px">Noch keine Post – schenk doch selbst ein Kompliment! 👏</div>'}
    </div>
  </div>`;
  if(neuIds.length){
    try{await fetch(`${SB_URL}/rest/v1/kabine_post?id=in.(${neuIds.join(",")})`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({gesehen:true})});}catch(e){}
    try{navigator.vibrate&&navigator.vibrate([30,50,30]);}catch(e){}
    const cont=document.getElementById("kab-post-view");
    if(cont&&typeof confetti==="function")confetti(cont);
    const slot=document.getElementById("kab-post"); if(slot)slot.innerHTML="";
  }
}
/* Kompliment schenken: Mitspieler-Grid; pausierte Kinder mit Genesungs-Freigabe erscheinen
   im selben Flow mit 💌-Grüßen statt Komplimenten (ein Flow, zwei Kartentypen). */
function kabineKudos(){
  const kids=window._elternKids||[];
  if(!kids.length)return;
  if(kids.length===1){ kabineKudosFor(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  kabinePickKid("👏 Wer verschenkt?","kabineKudosFor");
}
async function kabineKudosFor(vonSid,vonName){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  const heute=isoLokal();
  let team=[],pausen={};
  // RPC statt Direkt-Select: die Eltern-RLS auf kader zeigt nur die EIGENEN Kinder (Bugfix)
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/kader_namen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)team=(await r.json())||[];}catch(e){}
  try{const r=await fetch(`${SB_URL}/rest/v1/kind_pause?select=spieler_id,gruesse_ok&bis=gte.${heute}`,{headers:sbAuthHeaders()});
    if(r.ok)(await r.json()).forEach(p=>{if(p.gruesse_ok)pausen[p.spieler_id]=1;});}catch(e){}
  const andere=team.filter(k=>k.id!==vonSid);
  b.innerHTML=`<div style="flex:1;overflow-y:auto">
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:18px;font-weight:800;color:#fff">👏 Wem willst du eine Freude machen?</div>
    </div>
    <div style="font-size:12px;opacity:.85;padding:0 16px 10px;text-align:center;color:#fff">Such dir einen Mitspieler aus – ${esc(vonName)} schenkt ein Kompliment!</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0 16px 16px">
      ${andere.map(k=>`<button onclick="kabineKudosPick(${vonSid},'${jsq(vonName)}',${k.id},'${jsq(k.name)}',${pausen[k.id]?1:0})" style="border:none;border-radius:18px;min-height:92px;background:${pausen[k.id]?"linear-gradient(135deg,rgba(244,63,94,.5),rgba(190,18,60,.3))":"rgba(255,255,255,.12)"};color:#fff;font-family:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font-size:15px;font-weight:800">
        <span style="font-size:30px">${pausen[k.id]?"💌":"⚽"}</span>${esc(k.name)}
        ${pausen[k.id]?'<span style="font-size:10px;font-weight:700;opacity:.9">fehlt gerade – schick einen Gruß!</span>':""}
      </button>`).join("")||'<div style="grid-column:1/-1;text-align:center;color:#fff;opacity:.8;padding:20px">Kein Mitspieler gefunden.</div>'}
    </div>
  </div>`;
}
function kabineKudosPick(vonSid,vonName,anSid,anName,pausiert){
  const b=document.getElementById("kabine-body"); if(!b)return;
  const typ=pausiert?"genesung":"kudos";
  const texte=pausiert?GENESUNG_TEXTE:KUDOS_TEXTE;
  b.innerHTML=`<div style="flex:1;overflow-y:auto">
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineKudosFor(${vonSid},'${jsq(vonName)}')" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:18px;font-weight:800;color:#fff">${pausiert?"💌 Gruß":"👏 Kompliment"} für ${esc(anName)}</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;padding:0 16px 16px">
      ${texte.map((t,i)=>`<button onclick="kabineKudosSend(${vonSid},${anSid},'${typ}',${i},this)" style="border:none;border-radius:16px;padding:16px;font-family:inherit;font-size:16px;font-weight:800;cursor:pointer;text-align:left;background:rgba(255,255,255,.12);color:#fff">${esc(t)}</button>`).join("")}
    </div>
  </div>`;
}
async function kabineKudosSend(vonSid,anSid,typ,key,btn){
  if(btn)btn.disabled=true;
  const heute=isoLokal();
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kabine_post`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({typ,von_spieler:vonSid,an_spieler:anSid,text_key:key,datum:heute})});
    if(r.status===409){toast("Du hast heute schon etwas geschickt 🙂","err");kabineHome();return;}
    if(!r.ok&&r.status!==201){toast("Konnte nicht senden","err");if(btn)btn.disabled=false;return;}
  }catch(e){toast("Netzwerkfehler","err");if(btn)btn.disabled=false;return;}
  try{navigator.vibrate&&navigator.vibrate([30,50,80]);}catch(e){}
  // Sticker-Tüte fürs Verschenken – 1× pro Tag (nicht je Empfänger, sonst Tüten-Farming)
  let tuete=false;
  try{const tk="adler_tuete_kudos_"+heute;
    if(!localStorage.getItem(tk)){localStorage.setItem(tk,"1");albumTuete(vonSid);tuete=true;}}catch(e){}
  toast((typ==="genesung"?"💌 Gruß ist unterwegs!":"👏 Kompliment verschenkt – stark von dir!")+(tuete?" · 🎁 +1 Sticker-Tüte":""));
  kabineHome();
}
/* I-A – Kabinen-Wahl: die Kinder stimmen ab (Song/Motto/Spielform). Der Trainer legt die
   Wahl in der Adler-Welt an; Ergebnis kommt anonym aggregiert (RPC wahl_ergebnis). */
async function kabineWahlLoad(){
  const el=document.getElementById("kab-wahl"); if(!el)return;
  const kids=window._elternKids||[]; if(!kids.length){el.innerHTML="";return;}
  let wahl=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/kabinen_wahl?aktiv=eq.true&select=*&order=created_at.desc&limit=1`,{headers:sbAuthHeaders()});if(r.ok)wahl=((await r.json())||[])[0]||null;}catch(e){}
  if(!wahl||!Array.isArray(wahl.optionen)||wahl.optionen.length<2){el.innerHTML="";return;}
  let meine={};
  try{const ids=kids.map(k=>k.spieler_id).join(",");
    const r=await fetch(`${SB_URL}/rest/v1/kabinen_wahl_stimmen?wahl_id=eq.${wahl.id}&spieler_id=in.(${ids})&select=spieler_id,wahl`,{headers:sbAuthHeaders()});
    if(r.ok)(await r.json()).forEach(s=>meine[s.spieler_id]=s.wahl);}catch(e){}
  const offen=kids.filter(k=>meine[k.spieler_id]==null);
  if(offen.length){
    const k=offen[0];
    el.innerHTML=`<div style="margin:2px 16px 8px;background:linear-gradient(135deg,rgba(56,189,248,.45),rgba(2,132,199,.3));border-radius:16px;padding:12px 14px;color:#fff">
      <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;opacity:.85">🗳️ Deine Stimme zählt${kids.length>1?" – "+esc((k.kader&&k.kader.name)||""):""}</div>
      <div style="font-size:15px;font-weight:900;margin:4px 0 8px">${esc(wahl.frage)}</div>
      ${wahl.optionen.map((o,i)=>`<button onclick="kabineWahlVote(${wahl.id},${k.spieler_id},${i})" style="display:block;width:100%;border:none;border-radius:12px;padding:12px;margin-top:6px;font-family:inherit;font-size:14px;font-weight:800;cursor:pointer;background:rgba(255,255,255,.16);color:#fff;text-align:left">${esc(String(o))}</button>`).join("")}
    </div>`;
    return;
  }
  // alle Kinder haben gewählt → Live-Balken zeigen (solange die Wahl aktiv ist)
  let erg=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/wahl_ergebnis`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_wahl:wahl.id})});if(r.ok)erg=(await r.json())||[];}catch(e){}
  const counts=wahl.optionen.map((_,i)=>{const e2=erg.find(x=>x.wahl===i);return e2?e2.n:0;});
  const total=counts.reduce((s,n)=>s+n,0)||1;
  el.innerHTML=`<div style="margin:2px 16px 8px;background:rgba(255,255,255,.12);border-radius:16px;padding:12px 14px;color:#fff">
    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;opacity:.8">🗳️ ${esc(wahl.frage)}</div>
    ${wahl.optionen.map((o,i)=>{const pct=Math.round(counts[i]/total*100);const mine=kids.some(k=>meine[k.spieler_id]===i);
      return `<div style="margin-top:8px">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700"><span>${mine?"✅ ":""}${esc(String(o))}</span><span style="opacity:.85">${counts[i]}</span></div>
        <div style="height:8px;background:rgba(255,255,255,.15);border-radius:5px;overflow:hidden;margin-top:3px"><div style="height:100%;width:${pct}%;background:#38bdf8;border-radius:5px;transition:width .5s"></div></div>
      </div>`;}).join("")}
    <div style="font-size:10.5px;opacity:.75;margin-top:8px">Danke fürs Abstimmen – das Ergebnis wächst, wenn mehr Adler wählen!</div>
  </div>`;
}
/* v1015 · Name für den Adler (Charles 07.12.2026, Entwurf freigegeben): Solange eine Namenssuche offen ist (Stichtag, noch keine
   Abstimmung), schlägt jedes Kind in der Kabine zwei Namen vor – gern zusammen mit Mama oder Papa. Die anderen sehen die Namen
   erst bei der Abstimmung (Leseregel der Datenbank). Danach stellt der Trainer sechs Finalisten in die Kabinen-Wahl (I-A). */
let _kabName=null;
async function kabineNamenLoad(bearbeiten){
  const el=document.getElementById("kab-name"); if(!el)return;
  const kids=window._elternKids||[]; if(!kids.length){ el.innerHTML=""; return; }
  const heute=isoLokal();   // Berliner Datum (core.js, Welle 1)
  let suche=null, rows=[];
  try{ const r=await fetch(`${SB_URL}/rest/v1/namenssuche?wahl_id=is.null&bis=gte.${heute}&select=id,frage,bis&order=created_at.desc&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)suche=((await r.json())||[])[0]||null; }catch(e){}
  if(!suche){ el.innerHTML=""; return; }
  try{ const r=await fetch(`${SB_URL}/rest/v1/namensvorschlag?suche_id=eq.${Number(suche.id)}&spieler_id=in.(${kids.map(k=>Number(k.spieler_id)).join(",")})&select=spieler_id,nr,name`,{headers:sbAuthHeaders()});
    if(r.ok)rows=(await r.json())||[]; }catch(e){}
  const namen=sid=>[1,2].map(n=>((rows.find(x=>Number(x.spieler_id)===Number(sid)&&x.nr===n)||{}).name)||"");
  const kid=(bearbeiten!=null&&kids.find(k=>Number(k.spieler_id)===Number(bearbeiten)))||kids.find(k=>!namen(k.spieler_id).every(Boolean))||kids[0];
  const sid=Number(kid.spieler_id), [n1,n2]=namen(sid), fertig=n1&&n2&&bearbeiten==null;
  _kabName={suche:suche.id};
  const d=new Date(suche.bis+"T12:00:00"), bisTxt=d.toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"2-digit"});
  const wer=kids.length>1?" – "+esc((kid.kader&&kid.kader.name)||""):"";
  if(fertig){
    el.innerHTML=`<div style="margin:2px 16px 8px;background:rgba(255,255,255,.12);border-radius:16px;padding:12px 14px;color:#fff">
      <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;opacity:.85">✅ ${esc(suche.frage)}${wer}</div>
      <div style="font-size:16px;font-weight:900;margin:4px 0 2px">Deine Namen: ${esc(n1)} · ${esc(n2)}</div>
      <div style="font-size:12.5px;opacity:.85">Danke! Ändern geht bis ${esc(bisTxt)}. Danach stimmen alle Adler ab.</div>
      <button type="button" onclick="kabineNamenLoad(${sid})" style="width:100%;min-height:48px;margin-top:10px;border:none;border-radius:12px;background:rgba(255,255,255,.2);color:#fff;font-weight:800;font-size:15px;font-family:inherit;cursor:pointer">Ändern</button></div>`;
    return;
  }
  const feld=(i,v,ph)=>`<input id="kab-name-${i}" maxlength="20" autocomplete="off" value="${esc(v)}" placeholder="${ph}" aria-label="Vorschlag ${i}" style="display:block;width:100%;box-sizing:border-box;min-height:48px;margin-top:8px;border-radius:12px;border:2px solid rgba(255,255,255,.55);background:rgba(255,255,255,.15);color:#fff;font-weight:700;font-size:17px;font-family:inherit;padding:0 12px">`;
  el.innerHTML=`<div style="margin:2px 16px 8px;background:linear-gradient(135deg,rgba(250,204,21,.4),rgba(217,119,6,.3));border-radius:16px;padding:12px 14px;color:#fff">
    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;opacity:.9">🦅 Bis ${esc(bisTxt)}${wer}</div>
    <div style="font-size:17px;font-weight:900;margin:4px 0 4px">${esc(suche.frage)}</div>
    <div style="font-size:13px;opacity:.92;line-height:1.4">Du darfst zwei Namen vorschlagen – gern auch zusammen mit Mama oder Papa. Danach stimmen alle Adler ab!</div>
    ${feld(1,n1,"Dein erster Name")}${feld(2,n2,"Dein zweiter Name")}
    <button type="button" onclick="kabineNamenSpeichern(${sid})" style="width:100%;min-height:48px;margin-top:12px;border:none;border-radius:12px;background:#facc15;color:#422006;font-weight:900;font-size:16px;font-family:inherit;cursor:pointer">Vorschläge abgeben 🦅</button>
    <div style="font-size:12px;opacity:.85;margin-top:8px;line-height:1.4">Du kannst sie bis ${esc(bisTxt)} noch ändern. Die anderen sehen deine Namen erst bei der Abstimmung.</div></div>`;
}
async function kabineNamenSpeichern(sid){
  if(!_kabName)return;
  const werte=[1,2].map(i=>String(document.getElementById("kab-name-"+i)?.value||"").replace(/\s+/g," ").trim().slice(0,20));
  if(!werte.some(Boolean)){ toast("Schreib mindestens einen Namen","err"); return; }
  try{
    const neu=werte.map((name,i)=>({suche_id:_kabName.suche,spieler_id:Number(sid),nr:i+1,name})).filter(x=>x.name);
    const r=await fetch(`${SB_URL}/rest/v1/namensvorschlag?on_conflict=suche_id,spieler_id,nr`,{method:"POST",headers:sbAuthHeaders({'Prefer':'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify(neu)});
    if(!r.ok){ toast("Hat nicht geklappt – nochmal versuchen","err"); return; }
    const leer=werte.map((v,i)=>v?null:i+1).filter(Boolean);
    if(leer.length)await fetch(`${SB_URL}/rest/v1/namensvorschlag?suche_id=eq.${Number(_kabName.suche)}&spieler_id=eq.${Number(sid)}&nr=in.(${leer.join(",")})`,{method:"DELETE",headers:sbAuthHeaders()});
  }catch(e){ toast("Kein Netz – nochmal versuchen","err"); return; }
  try{navigator.vibrate&&navigator.vibrate([30,40,60]);}catch(e){}
  toast("🦅 Danke für deine Namen!");
  kabineNamenLoad();
}
/* v1015 · Trainer: Namenssuche auswerten – Finalisten wählen (bis 6), Kabinen-Wahl starten, Ankündigung vorbereiten */
const NS_ANKUENDIGUNG="🦅 Unser Adler braucht einen Namen! Bis %BIS% darf jedes Kind in der Kabine zwei Namen vorschlagen – gern auch zusammen mit euch. Danach wählen die Kinder aus den sechs Finalisten ihren Lieblingsnamen. Bitte gebt euren Kindern dafür kurz das Handy für die Kabine.";
let _nsT=null;
async function namenssucheTrainerOpen(){
  document.getElementById("ns-modal")?.remove();
  const m=document.createElement("div"); m.id="ns-modal"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Name für den Adler");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto;box-sizing:border-box">
    ${typeof mdlHead==="function"?mdlHead("ns-modal","🦅","Name für den Adler","Kinder schlagen vor, du wählst die Finalisten","#d97706"):""}
    <div id="ns-body"><div style="color:var(--text2);padding:12px 0">Lädt …</div></div></div>`;
  document.body.appendChild(m);
  let suche=null, rows=[];
  try{ const r=await fetch(`${SB_URL}/rest/v1/namenssuche?select=id,frage,bis,wahl_id&order=created_at.desc&limit=1`,{headers:sbAuthHeaders()}); if(r.ok)suche=((await r.json())||[])[0]||null; }catch(e){}
  const box=document.getElementById("ns-body"); if(!box)return;
  if(!suche){ box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">Keine Namenssuche angelegt.</div>`; return; }
  try{ const r=await fetch(`${SB_URL}/rest/v1/namensvorschlag?suche_id=eq.${Number(suche.id)}&select=spieler_id,nr,name`,{headers:sbAuthHeaders()}); if(r.ok)rows=(await r.json())||[]; }catch(e){}
  const kader=(typeof KADER!=="undefined"?KADER:[]).filter(k=>k.aktiv!==false);
  const kidName=id=>{ const k=(typeof KADER!=="undefined"?KADER:[]).find(x=>Number(x._id!=null?x._id:x.id)===Number(id)); return k?k.name:"?"; };
  const gruppen={};
  rows.forEach(x=>{ const key=String(x.name||"").trim().toLowerCase(); if(!key)return; const g=gruppen[key]||(gruppen[key]={schreib:{},kinder:new Set(),n:0}); g.n++; g.schreib[x.name.trim()]=(g.schreib[x.name.trim()]||0)+1; g.kinder.add(kidName(x.spieler_id)); });
  const liste=Object.values(gruppen).map(g=>({name:Object.entries(g.schreib).sort((a,b)=>b[1]-a[1])[0][0],n:g.n,kinder:[...g.kinder].sort()})).sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,"de"));
  const mit=new Set(rows.map(x=>Number(x.spieler_id))).size;
  _nsT={suche,liste,wahl:new Set(liste.slice(0,6).map(x=>x.name))};
  const bisTxt=new Date(suche.bis+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"});
  box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);margin-bottom:10px;line-height:1.45">${esc(suche.frage)} · Vorschläge bis ${esc(bisTxt)}<br><b style="color:var(--text)">${mit} von ${kader.length} Kindern</b> haben vorgeschlagen · ${liste.length} verschiedene Namen${suche.wahl_id?"<br>✅ Die Abstimmung läuft bereits in der Kabine.":""}</div>
    ${suche.wahl_id?"":`<div id="ns-zahl" style="font-weight:800;margin-bottom:6px"></div>`}
    <div id="ns-liste"></div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin:8px 0 4px">Wer was vorgeschlagen hat, siehst nur du – zum Nachfragen bei unklaren Namen.</div>
    ${suche.wahl_id?"":`<button type="button" id="ns-start" class="btn btn-p" onclick="namenssucheWahlStarten()" style="width:100%;min-height:52px;justify-content:center;margin-top:8px"></button>`}
    <button type="button" class="btn" onclick="namenssucheAnkuendigen()" style="width:100%;min-height:48px;justify-content:center;margin-top:8px">📣 Ankündigung an die Eltern</button>`;
  namenssucheListe();
}
function namenssucheListe(){
  const el=document.getElementById("ns-liste"); if(!el||!_nsT)return;
  const zu=!!_nsT.suche.wahl_id;
  el.innerHTML=_nsT.liste.length?_nsT.liste.map((x,i)=>{ const an=_nsT.wahl.has(x.name);
    return `<label style="display:flex;align-items:center;gap:10px;border:1px solid var(--rand-bedien);border-radius:12px;padding:8px 10px;margin-bottom:6px;min-height:44px;box-sizing:border-box;cursor:${zu?"default":"pointer"}">
      ${zu?"":`<input type="checkbox" ${an?"checked":""} onchange="namenssucheWahl(${i},this.checked)" style="width:24px;height:24px;flex:none">`}
      <span style="flex:1;min-width:0"><b>${esc(x.name)}</b><span style="display:block;font-size:var(--s-klein);color:var(--text2)">${x.kinder.map(esc).join(", ")}</span></span>
      <span style="font-size:var(--s-klein);color:var(--text2);flex:none">${x.n}×</span></label>`; }).join("")
    :`<div style="font-size:var(--s-text);color:var(--text2);padding:6px 0">Noch keine Vorschläge – kündige die Suche über die Adler-Rufe an.</div>`;
  const z=document.getElementById("ns-zahl"); if(z)z.textContent=`Wähle bis zu 6 Finalisten (${_nsT.wahl.size} gewählt)`;
  const b=document.getElementById("ns-start"); if(b){ const n=_nsT.wahl.size; b.disabled=n<2; b.innerHTML=`🗳️ Abstimmung mit ${n} Namen starten`; }
}
function namenssucheWahl(i,an){
  if(!_nsT)return; const x=_nsT.liste[i]; if(!x)return;
  if(an&&_nsT.wahl.size>=6){ toast("Höchstens 6 Finalisten","err"); namenssucheListe(); return; }
  if(an)_nsT.wahl.add(x.name); else _nsT.wahl.delete(x.name);
  namenssucheListe();
}
async function namenssucheWahlStarten(){
  if(!_nsT||_nsT.wahl.size<2)return;
  const optionen=_nsT.liste.map(x=>x.name).filter(n=>_nsT.wahl.has(n));
  if(typeof frageJaNein==="function"&&!await frageJaNein({emoji:"🗳️",titel:"Abstimmung starten?",text:`Die Kinder stimmen in der Kabine über ${optionen.length} Namen ab: ${optionen.join(", ")}. Danach lassen sich keine Namen mehr vorschlagen.`,ja:"Starten"}))return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kabinen_wahl`,{method:"POST",headers:sbAuthHeaders({'Prefer':'return=representation'}),body:JSON.stringify({frage:_nsT.suche.frage,optionen})});
    const w=r.ok?((await r.json())||[])[0]:null;
    if(!w){ toast("Abstimmung ließ sich nicht starten","err"); return; }
    const u=await fetch(`${SB_URL}/rest/v1/namenssuche?id=eq.${Number(_nsT.suche.id)}`,{method:"PATCH",headers:sbAuthHeaders({'Prefer':'return=minimal'}),body:JSON.stringify({wahl_id:w.id})});
    if(!u.ok){ toast("Abstimmung läuft, die Suche ist aber noch offen – bitte nochmal öffnen","err"); }
  }catch(e){ toast("Kein Netz","err"); return; }
  toast("🗳️ Die Abstimmung läuft in der Kabine");
  namenssucheTrainerOpen();
}
async function namenssucheAnkuendigen(){
  const bis=_nsT&&_nsT.suche?new Date(_nsT.suche.bis+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"numeric"}):"";
  const text=NS_ANKUENDIGUNG.replace("%BIS%",bis||"zum Stichtag");
  document.getElementById("ns-modal")?.remove();
  if(typeof rufeOpen!=="function"){ toast("Adler-Rufe laden noch – gleich nochmal","err"); return; }
  await rufeOpen();
  for(let i=0;i<30&&!document.getElementById("rufe-text");i++)await new Promise(r=>setTimeout(r,100));
  const t=document.getElementById("rufe-text"); if(!t)return;
  t.value=text; if(typeof rufeTextWachsen==="function")rufeTextWachsen(t); t.focus();
  toast("Text steht im Team-Raum – prüfen und senden");
}
/* v1016 (Charles 07.12.2026: „Die Info zur Namensfindung vom Maskottchen sollte ganz oben in der Eltern-App angezeigt werden“):
   Solange die Namenssuche offen ist und ein eigenes Kind noch keine zwei Namen hat, steht sie als erste Karte in „Für euch“ –
   mit dem Weg in die Kabine. */
async function adlernameElternKarte(){
  const slot=document.getElementById("adlername-slot"); if(!slot)return;
  const kids=window._elternKids||[]; if(!kids.length){ slot.innerHTML=""; return; }
  let suche=null, rows=[];
  try{ const r=await fetch(`${SB_URL}/rest/v1/namenssuche?wahl_id=is.null&bis=gte.${isoLokal()}&select=id,frage,bis&order=created_at.desc&limit=1`,{headers:sbAuthHeaders()}); if(r.ok)suche=((await r.json())||[])[0]||null; }catch(e){}
  if(suche){ try{ const r=await fetch(`${SB_URL}/rest/v1/namensvorschlag?suche_id=eq.${Number(suche.id)}&spieler_id=in.(${kids.map(k=>Number(k.spieler_id)).join(",")})&select=spieler_id`,{headers:sbAuthHeaders()}); if(r.ok)rows=(await r.json())||[]; }catch(e){} }
  if(!document.getElementById("adlername-slot"))return;
  const fehlt=suche?kids.filter(k=>rows.filter(x=>Number(x.spieler_id)===Number(k.spieler_id)).length<2):[];
  if(!suche){ await adlernameWahlKarte(slot,kids); return; }   // v1052: nach der Vorschlagsphase die Abstimmung
  if(!fehlt.length){ slot.innerHTML=""; return; }
  const bis=new Date(suche.bis+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"numeric"});
  slot.innerHTML=`<div class="card" style="padding:12px 14px;border-left:4px solid #d97706">
    <div style="font-size:var(--s-karte);font-weight:900">🦅 Unser Adler braucht einen Namen!</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-top:4px;line-height:1.45">Bis ${esc(bis)} darf ${fehlt.length===1&&kids.length===1?"euer Kind":"jedes Kind"} in der Kabine zwei Namen vorschlagen – gern auch zusammen mit euch. Danach wählen die Kinder aus den sechs Finalisten.</div>
    <button type="button" class="btn btn-p" onclick="if(typeof elternKabineStart==='function')elternKabineStart();else if(typeof kabineOpen==='function')kabineOpen();" style="width:100%;min-height:52px;justify-content:center;margin-top:10px">🦅 Zur Kabine</button></div>`;
}
/* v1052 (Charles 22.12.2026: „Baue die Abstimmung für den Namen des Maskottchens in der Eltern-App oben als Info-Kachel ein mit
   Verlinkung in die Kabine zur Abstimmung“): Läuft die Kabinen-Wahl, die aus der Namenssuche entstanden ist (namenssuche.wahl_id),
   steht sie als erste Karte in „Für euch“ – mit den Namen und dem Weg in die Kabine. Haben alle eigenen Kinder abgestimmt,
   verschwindet die Karte. */
async function adlernameWahlKarte(slot,kids){
  let wahl=null, meine=[];
  try{ const r=await fetch(`${SB_URL}/rest/v1/namenssuche?wahl_id=not.is.null&select=wahl_id&order=created_at.desc&limit=1`,{headers:sbAuthHeaders()});
    const ns=r.ok?((await r.json())||[])[0]:null;
    if(ns){ const w=await fetch(`${SB_URL}/rest/v1/kabinen_wahl?id=eq.${Number(ns.wahl_id)}&aktiv=eq.true&select=id,frage,optionen`,{headers:sbAuthHeaders()}); if(w.ok)wahl=((await w.json())||[])[0]||null; } }catch(e){}
  if(wahl){ try{ const r=await fetch(`${SB_URL}/rest/v1/kabinen_wahl_stimmen?wahl_id=eq.${Number(wahl.id)}&spieler_id=in.(${kids.map(k=>Number(k.spieler_id)).join(",")})&select=spieler_id`,{headers:sbAuthHeaders()}); if(r.ok)meine=(await r.json())||[]; }catch(e){} }
  if(!document.getElementById("adlername-slot"))return;
  const offen=wahl?kids.filter(k=>!meine.some(x=>Number(x.spieler_id)===Number(k.spieler_id))):[];
  if(!wahl||!Array.isArray(wahl.optionen)||!offen.length){ slot.innerHTML=""; return; }
  const namen=wahl.optionen.map(o=>`<span class="an-wahl-name" style="display:inline-block;font-size:var(--s-text);font-weight:700;background:var(--surface2);border:var(--border);border-radius:20px;padding:3px 10px;margin:4px 4px 0 0">${esc(String(o))}</span>`).join("");
  slot.innerHTML=`<div class="card an-wahl" style="padding:12px 14px;border-left:4px solid #d97706">
    <div style="font-size:var(--s-karte);font-weight:900">🗳️ Wie soll unser Adler heißen? Jetzt abstimmen!</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-top:4px;line-height:1.45">${wahl.optionen.length} Namen stehen zur Wahl. ${offen.length===1&&kids.length===1?"Euer Kind hat":"Jedes Kind hat"} eine Stimme – abgestimmt wird in der Kabine, gern zusammen mit euch.</div>
    <div style="margin-top:6px">${namen}</div>
    <button type="button" class="btn btn-p an-wahl-knopf" onclick="adlernameZurWahl()" style="width:100%;min-height:52px;justify-content:center;margin-top:10px">🗳️ Zur Abstimmung in der Kabine</button>
  </div>`;
}
/* Öffnet die Kabine und rollt zur Abstimmung, sobald sie geladen ist */
async function adlernameZurWahl(){
  if(typeof elternKabineStart==="function")await elternKabineStart(); else if(typeof kabineOpen==="function")kabineOpen();
  for(let i=0;i<40;i++){ const w=document.getElementById("kab-wahl"); if(w&&w.innerHTML.trim()){ try{ w.scrollIntoView({behavior:"smooth",block:"center"}); }catch(e){} return; } await new Promise(r=>setTimeout(r,150)); }
}
async function kabineWahlVote(wahlId,sid,idx){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kabinen_wahl_stimmen?on_conflict=wahl_id,spieler_id`,{method:"POST",headers:sbAuthHeaders({'Prefer':'resolution=merge-duplicates'}),body:JSON.stringify({wahl_id:wahlId,spieler_id:sid,wahl:idx})});
    if(!r.ok&&r.status!==201){toast("Konnte nicht abstimmen","err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  try{navigator.vibrate&&navigator.vibrate([30,40,60]);}catch(e){}
  toast("🗳️ Stimme gezählt!");
  kabineWahlLoad();
}
/* I-C – „Meine Stärken": kindgerechte Selbsteinschätzung (5 Fragen, 3 Stufen – bewusst
   nur positive Rahmung, keine Noten). Rhythmus ~6 Wochen wie die Trainer-Bewertung.
   Der Trainer sieht das Selbstbild im Spieler-Profil als Gesprächsanlass. */
let _ksAntworten={},_ksIdx=0,_ksSid=null,_ksName="";
function kabineStaerken(){
  const kids=window._elternKids||[];
  if(!kids.length)return;
  if(kids.length===1){ kabineStaerkenFor(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  kabinePickKid("💪 Wessen Stärken?","kabineStaerkenFor");
}
async function kabineStaerkenFor(sid,name){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  let last=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/kind_selbstbild?spieler_id=eq.${sid}&select=datum,antworten&order=datum.desc&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)last=((await r.json())||[])[0]||null;}catch(e){}
  const head=`<div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:18px;font-weight:800;color:#fff">💪 ${esc(name)}s Stärken</div></div>`;
  if(last){
    const tage=Math.round((Date.now()-new Date(last.datum+"T00:00:00"))/864e5);
    if(tage<42){
      const a=last.antworten||{};
      b.innerHTML=head+`<div style="flex:1;padding:0 16px 16px;color:#fff">
        <div style="background:rgba(255,255,255,.12);border-radius:16px;padding:16px;text-align:center">
          <div style="font-size:14px;font-weight:900">Das hast du vor Kurzem schon gemacht – stark! 💪</div>
          <div style="font-size:11.5px;opacity:.85;margin-top:2px">Nächste Runde in ${42-tage} Tag${42-tage===1?"":"en"}. Das hast du gesagt:</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
          ${KAB_SELBST_FRAGEN.map(f=>{const s=KAB_SELBST_STUFEN[a[f.k]];return s?`<div style="display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.10);border-radius:14px;padding:12px 14px;font-size:14px;font-weight:800"><span style="font-size:20px">${f.emo}</span><span style="flex:1">${esc(f.t)}</span><span>${s[0]} ${s[1]}</span></div>`:"";}).join("")}
        </div>
      </div>`;
      return;
    }
  }
  _ksAntworten={};_ksIdx=0;_ksSid=sid;_ksName=name;
  kabineStaerkenFrage();
}
function kabineStaerkenFrage(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  if(_ksIdx>=KAB_SELBST_FRAGEN.length){kabineStaerkenSave();return;}
  const f=KAB_SELBST_FRAGEN[_ksIdx];
  b.innerHTML=`<div style="display:flex;align-items:center;padding:14px 16px 0">
    <button onclick="kabineHome()" aria-label="Zurück" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
  </div>
  <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:0 24px 24px;text-align:center;color:#fff">
    <div style="font-size:12px;opacity:.8">Frage ${_ksIdx+1} von ${KAB_SELBST_FRAGEN.length} · ${esc(_ksName)}</div>
    <div style="font-size:64px;line-height:1">${f.emo}</div>
    <div style="font-size:24px;font-weight:900">${esc(f.t)}</div>
    <div style="font-size:13px;opacity:.85">Wie gut klappt das bei dir?</div>
    <div style="display:flex;flex-direction:column;gap:10px;width:100%;max-width:340px">
      ${[3,2,1].map(v=>{const s=KAB_SELBST_STUFEN[v];
        return `<button onclick="kabineStaerkenAnswer(${v})" style="border:none;border-radius:16px;padding:15px;font-family:inherit;font-size:16px;font-weight:800;cursor:pointer;background:rgba(255,255,255,.14);color:#fff">${s[0]} ${s[1]}</button>`;}).join("")}
    </div>
  </div>`;
}
function kabineStaerkenAnswer(v){
  _ksAntworten[KAB_SELBST_FRAGEN[_ksIdx].k]=v;
  try{navigator.vibrate&&navigator.vibrate(20);}catch(e){}
  _ksIdx++; kabineStaerkenFrage();
}
async function kabineStaerkenSave(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  const heute=isoLokal();
  try{
    await fetch(`${SB_URL}/rest/v1/kind_selbstbild?on_conflict=spieler_id,datum`,{method:"POST",headers:sbAuthHeaders({'Prefer':'resolution=merge-duplicates'}),body:JSON.stringify({spieler_id:_ksSid,datum:heute,antworten:_ksAntworten})});
  }catch(e){}
  const ueben=KAB_SELBST_FRAGEN.filter(f=>_ksAntworten[f.k]===1);
  b.innerHTML=`<div id="ks-done" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;color:#fff;position:relative;overflow:hidden">
    <div style="font-size:64px;line-height:1">🦅</div>
    <div style="font-size:24px;font-weight:900">Stark, ${esc(_ksName)}!</div>
    <div style="font-size:14px;opacity:.92;max-width:340px">${ueben.length?`Du willst <b>${ueben.map(f=>esc(f.t)).join(" und ")}</b> üben – sag das deinem Trainer, dann übt ihr es zusammen! 💪`:"Du fühlst dich überall sicher – weiter so, und hilf deinen Mitspielern! 🤝"}</div>
    <button onclick="kabineHome()" style="margin-top:10px;border:none;border-radius:14px;background:rgba(255,255,255,.16);color:#fff;font-family:inherit;font-size:14px;font-weight:800;padding:12px 22px;cursor:pointer">Zurück zur Kabine</button>
  </div>`;
  try{navigator.vibrate&&navigator.vibrate([40,60,40]);}catch(e){}
  const cont=document.getElementById("ks-done");
  if(cont&&typeof confetti==="function")confetti(cont);
}
/* I-C – Kabinen-Reporter: das Kind beantwortet lustige Interview-Fragen per Antwort-Chips
   (8-Jährige tippen ungern). Antworten landen in einer Freigabe-Queue; der Trainer gibt
   im Adler Nest frei, was als Rubrik erscheint. */
/* ⚠️ Die FRAGE ist der Schlüssel: `kabine_reporter.frage` speichert den Fragetext, und
   `kabineReporterFor` filtert damit die schon beantworteten heraus. Fragetexte deshalb NIE
   ändern – sonst taucht eine beantwortete Frage wieder auf. Antwortoptionen dürfen wachsen.

   PO: „schaue ob alle Antworten immer passen. zb was vor dem Frühstück gegessen wird. nur 4
   zur Auswahl passt zb nicht immer." Genau: bei einer Geschmacksfrage sind vier Kacheln nie
   vollständig, und ein Kind, dessen Antwort fehlt, tippt irgendwas – dann steht Erfundenes im
   Adler Nest. Zwei Regeln daraus:
   1. Wo die Welt größer ist als die Liste, hat jede Frage einen ehrlichen Ausweg
      („Mal was anderes", „Kommt drauf an") – der ist eine ECHTE Antwort und lässt sich
      drucken, anders als ein leeres Feld.
   2. Fragen, die eine Wertung über andere Kinder auslösen könnten („Wer ist der Beste?"),
      kommen gar nicht erst rein. */
const REPORTER_FRAGEN=[
  {f:"Dein Traumtor?",o:["Fallrückzieher","Volle Pulle aus der Ferne","Solo durch alle durch","Lupfer über den Torwart","Kopfball","Abstauber aus zwei Metern"]},
  {f:"Was isst du am Spieltag?",o:["Nudeln","Müsli","Brötchen","Obst","Pfannkuchen","Mal dies, mal das","Gar nichts – zu aufgeregt!"]},
  {f:"Dein Lieblings-Trick?",o:["Übersteiger","Schnelle Drehung","Tunnel","Hackentrick","Einfach dran vorbeirennen","Noch am Üben!"]},
  {f:"Was macht unser Team stark?",o:["Wir feuern uns an","Wir passen uns den Ball zu","Wir geben nie auf","Wir lachen ganz viel","Wir helfen uns","Wir haben Spaß zusammen"]},
  {f:"Dein bester Moment bisher?",o:["Mein erstes Tor","Ein richtig guter Pass","Eine Mega-Parade","Der Team-Jubel","Ein Sieg mit dem ganzen Team","Als ich etwas Neues konnte"]},
  {f:"Dein Torjubel?",o:["Auf den Knien rutschen","Arme hoch und schreien","Ein Tänzchen","Alle umarmen","Zum Trainer rennen","Ganz cool bleiben"]},
  {f:"Wo spielst du am liebsten?",o:["Im Tor","Hinten aufpassen","Mittendrin","Vorne Tore jagen","Überall – Hauptsache dabei"]},
  {f:"Vor dem Spiel bin ich …",o:["Mega aufgeregt","Total ruhig","Voller Power","Am Kichern","Ein bisschen nervös","Kommt auf den Tag an"]},
  // ── ab hier neu (v420) ──
  {f:"Was machst du direkt nach dem Training?",o:["Erstmal was essen","Duschen","Draußen weiterspielen","Aufs Sofa fallen","Vom Training erzählen","Ganz unterschiedlich"]},
  {f:"Wie kommst du zum Platz?",o:["Mit dem Rad","Zu Fuß","Mit dem Auto","Mit dem Roller","Mal so, mal so"]},
  {f:"Was übst du gerade zuhause?",o:["Jonglieren","Schießen","Dribbeln","Passen an die Wand","Torwart-Sachen","Gerade nichts"]},
  {f:"Was gefällt dir am Training am meisten?",o:["Das Abschlussspiel","Die Torschuss-Übungen","Die Staffeln","Die Spiele mit Ball","Einfach alles"]},
  {f:"Bei welchem Wetter spielst du am liebsten?",o:["Sonne","Wolken","Regen und Matsch","Schnee","Ist mir völlig egal"]},
  {f:"Was nimmst du immer mit zum Spiel?",o:["Meine Trinkflasche","Mein Lieblings-Shirt","Ein Kuscheltier","Extra Socken","Nur mich selbst"]},
  {f:"Was rufst du beim Aufwärmen am lautesten?",o:["Adler Dellbrück!","Auf geht's!","Los Team!","Ich rufe lieber nichts"]},
  {f:"Was sagst du jemandem, der ein Tor verschossen hat?",o:["Kopf hoch, nächstes Mal!","Guter Versuch!","Weiter geht's!","Ich klopf ihm auf die Schulter"]},
  {f:"Wenn du eine Superkraft im Fußball hättest?",o:["Rennen wie der Blitz","Schießen wie eine Rakete","Immer richtig zielen","Überallhin springen","Nie müde werden"]},
  {f:"Was wünschst du dir für diese Saison?",o:["Viele Tore","Viel Spaß","Dass wir zusammenhalten","Ein neuer Trick","Immer besser werden"]},
  // ── v732 (PO 03.10.): Fragen fürs „Adler im Porträt“ – ohne Namen anderer Kinder, mit ehrlichem Ausweg ──
  {f:"Wie lange spielst du schon Fußball?",o:["Seit diesem Jahr","Seit letztem Jahr","Schon ganz lange","Seit ich laufen kann","Weiß ich nicht genau"]},
  {f:"Was kannst du schon richtig gut?",o:["Schnell rennen","Fest schießen","Den Ball halten","Gute Pässe spielen","Dribbeln","Im Tor stehen","Andere anfeuern"]},
  {f:"Was willst du als Nächstes lernen?",o:["Mit links schießen","Kopfball","Einen neuen Trick","Besser passen","Jonglieren","Weiß ich noch nicht"]},
  {f:"Mit wem kickst du zuhause?",o:["Mit Mama","Mit Papa","Mit Geschwistern","Mit Freunden","Ganz allein","Mit allen, die mitmachen"]},
  {f:"Was magst du an den Adlern am meisten?",o:["Meine Freunde im Team","Die Trainer","Die Spiele am Samstag","Das Training","Den Adler-Jubel","Einfach alles"]},
  /* v732: Ein freies Feld – Kachel „Ja, plus ein freies Feld“. Wie jede Antwort erscheint es erst nach
     Freigabe durch das Trainerteam im Adler Nest; so kann nichts Unpassendes durchrutschen. */
  {f:"Was soll jeder über dich wissen?",frei:true}
];
let _krSid=null,_krName="",_krOffen=[];
function kabineReporter(){
  const kids=window._elternKids||[];
  if(!kids.length)return;
  if(kids.length===1){ kabineReporterFor(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  kabinePickKid("🎙️ Wer wird interviewt?","kabineReporterFor");
}
async function kabineReporterFor(sid,name){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  let beantwortet=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/kabine_reporter?spieler_id=eq.${sid}&select=frage`,{headers:sbAuthHeaders()});
    if(r.ok)beantwortet=((await r.json())||[]).map(x=>x.frage);}catch(e){}
  _krSid=sid;_krName=name;
  _krOffen=REPORTER_FRAGEN.filter(q=>!beantwortet.includes(q.f)).sort(()=>Math.random()-.5).slice(0,2);
  if(!_krOffen.length){
    b.innerHTML=`<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;color:#fff">
      <div style="font-size:56px">🎙️</div>
      <div style="font-size:20px;font-weight:900">Alle Fragen beantwortet!</div>
      <div style="font-size:13px;opacity:.9;max-width:320px">Du bist ein echter Kabinen-Reporter, ${esc(name)}. Schau ins Adler Nest, was gedruckt wird!</div>
      <button onclick="kabineHome()" style="margin-top:10px;border:none;border-radius:14px;background:rgba(255,255,255,.16);color:#fff;font-family:inherit;font-size:14px;font-weight:800;padding:12px 22px;cursor:pointer">Zurück zur Kabine</button>
    </div>`;
    return;
  }
  kabineReporterFrage();
}
function kabineReporterFrage(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  const q=_krOffen[0];
  if(!q){
    b.innerHTML=`<div id="kr-done" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;color:#fff;position:relative;overflow:hidden">
      <div style="font-size:56px">🎙️</div>
      <div style="font-size:22px;font-weight:900">Danke, Reporter ${esc(_krName)}!</div>
      <div style="font-size:13px;opacity:.9;max-width:320px">Der Trainer schaut sich deine Antworten an – vielleicht stehst du bald im Adler Nest! 📰</div>
      <button onclick="kabineHome()" style="margin-top:10px;border:none;border-radius:14px;background:rgba(255,255,255,.16);color:#fff;font-family:inherit;font-size:14px;font-weight:800;padding:12px 22px;cursor:pointer">Zurück zur Kabine</button>
    </div>`;
    const cont=document.getElementById("kr-done");
    if(cont&&typeof confetti==="function")confetti(cont);
    return;
  }
  b.innerHTML=`<div style="display:flex;align-items:center;padding:14px 16px 0">
    <button onclick="kabineHome()" aria-label="Zurück" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
  </div>
  <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:0 24px 24px;text-align:center;color:#fff">
    <div style="font-size:12px;opacity:.8">🎙️ Kabinen-Reporter · ${esc(_krName)}</div>
    <div style="font-size:22px;font-weight:900;max-width:340px">${esc(q.f)}</div>
    <div style="display:flex;flex-direction:column;gap:10px;width:100%;max-width:340px">
      ${q.frei?`<textarea id="kr-frei" maxlength="140" rows="3" aria-label="Deine Antwort" placeholder="Schreib es hier hin – ein, zwei Sätze" style="width:100%;box-sizing:border-box;border:none;border-radius:16px;padding:14px;font-family:inherit;font-size:16px;resize:none"></textarea>
      <button onclick="kabineReporterFrei()" style="border:none;border-radius:16px;padding:14px;font-family:inherit;font-size:15px;font-weight:900;cursor:pointer;background:#fbbf24;color:#1e1b4b;min-height:48px">Fertig ✓</button>
      <button onclick="_krOffen.shift();kabineReporterFrage()" style="border:none;border-radius:16px;padding:12px;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;background:rgba(255,255,255,.10);color:#fff;min-height:44px">Lieber nicht</button>`:""}
      ${(q.o||[]).map((o,i)=>`<button onclick="kabineReporterAnswer(${i})" style="border:none;border-radius:16px;padding:14px;font-family:inherit;font-size:15px;font-weight:800;cursor:pointer;background:rgba(255,255,255,.14);color:#fff">${esc(o)}</button>`).join("")}
    </div>
  </div>`;
}
async function kabineReporterFrei(){
  const el=document.getElementById("kr-frei"), txt=((el&&el.value)||"").trim().slice(0,140);
  if(!txt){ if(el)el.focus(); return; }
  const q=_krOffen.shift(); if(!q)return;
  try{ await fetch(`${SB_URL}/rest/v1/kabine_reporter`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({spieler_id:_krSid,frage:q.f,antwort:txt,datum:isoLokal()})}); }catch(e){}
  kabineReporterFrage();
}
async function kabineReporterAnswer(idx){
  const q=_krOffen.shift(); if(!q)return;
  try{navigator.vibrate&&navigator.vibrate(25);}catch(e){}
  try{
    await fetch(`${SB_URL}/rest/v1/kabine_reporter`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({spieler_id:_krSid,frage:q.f,antwort:q.o[idx],datum:isoLokal()})});
  }catch(e){}
  kabineReporterFrage();
}
/* Kabinen-DJ (Phase 23.2): die Spotify-Playlist der U9 in der App. Wandelt einen
   Spotify-Link in die Embed-URL um; akzeptiert Playlist/Album/Track. */
function spotifyEmbed(url){
  const m=/open\.spotify\.com\/(playlist|album|track)\/([A-Za-z0-9]+)/.exec(url||"");
  return m?`https://open.spotify.com/embed/${m[1]}/${m[2]}`:null;
}
async function kabineHype(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  let url="";
  try{const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.1&select=spotify_playlist`,{headers:sbAuthHeaders()});if(r.ok)url=(((await r.json())[0])||{}).spotify_playlist||"";}catch(e){}
  const embed=spotifyEmbed(url);
  const head=`<div style="display:flex;align-items:center;gap:10px;padding:12px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:16px;font-weight:800;color:#fff">🎵 Kabinen-Hype</div></div>`;
  if(!embed){ b.innerHTML=head+'<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#fff;opacity:.85;padding:20px;text-align:center">Noch keine Playlist hinterlegt.<br>Der Trainer kann sie in der Adler-Welt setzen. 🎧</div>'; return; }
  /* v752 (PO 04.10.: „Geht es, dass der Kabinen-Hype weiterläuft, wenn man ihn verlässt?“): Der Player
     steht nicht mehr in der Seite, sondern in #kab-hype-host direkt in #kabine. Ein iframe, das man im DOM
     umhängt, lädt neu (die Musik bräche ab) – deshalb wechselt nur seine Lage: auf dieser Seite groß über
     dem Platzhalter #kh-seite, auf jeder anderen Kabinen-Seite als schmale Leiste unten mit ⏹. Mit der
     Kabine verschwindet auch der Player. */
  b.innerHTML=head+`<div style="flex:1;padding:12px 16px;overflow:auto">
    <div id="kh-seite" style="height:420px;display:flex;align-items:center;justify-content:center">
      ${document.getElementById("kab-hype-host")?"":`<div style="display:flex;flex-direction:column;align-items:center;gap:8px">
        <button type="button" onclick="kabineHypeStart('${jsq(embed)}')" style="min-height:52px;padding:14px 28px;border-radius:16px;border:none;background:#fff;color:#0b2f4d;font-weight:800;font-size:16px;cursor:pointer">🎵 Playlist laden</button>
        <div style="font-size:12px;color:#fff;opacity:.85">Kommt von Spotify. Läuft weiter, wenn du in der Kabine woanders hingehst.</div></div>`}
    </div>
    <div style="text-align:center;color:#fff;opacity:.8;font-size:12px;margin-top:10px">Vor dem Spiel schön laut – auf geht's, Adler! 🦅</div>
  </div>`;
  _khLage();
}
function kabineHypeStart(embed){
  const k=document.getElementById("kabine"); if(!k||!embed)return;
  document.getElementById("kab-hype-host")?.remove();
  const h=document.createElement("div"); h.id="kab-hype-host";
  h.innerHTML=`<div class="kh-leiste"><span class="kh-titel">🎵 Kabinen-Hype läuft</span>
      <button type="button" class="kh-stopp" onclick="kabineHypeStopp()" aria-label="Musik stoppen">⏹ Stopp</button></div>`;
  const f=document.createElement("iframe");
  f.title="Kabinen-Playlist"; f.src=embed; f.setAttribute("allow","encrypted-media; clipboard-write; autoplay");
  f.setAttribute("style","border-radius:14px;width:100%;height:420px;border:0;display:block");
  h.appendChild(f);
  k.appendChild(h);
  const body=document.getElementById("kabine-body");
  if(body&&!h._beobachter){ h._beobachter=new MutationObserver(()=>_khLage()); h._beobachter.observe(body,{childList:true,subtree:true}); }
  _khLage();
}
function kabineHypeStopp(){
  const h=document.getElementById("kab-hype-host"); if(!h)return;
  try{ h._beobachter&&h._beobachter.disconnect(); }catch(e){}
  h.remove();
  if(document.getElementById("kh-seite"))kabineHype();   // auf der Hype-Seite wieder den Knopf zeigen
}
function _khLage(){
  const h=document.getElementById("kab-hype-host"), k=document.getElementById("kabine"); if(!h||!k)return;
  const platz=document.getElementById("kh-seite"), f=h.querySelector("iframe");
  if(platz){
    const r=platz.getBoundingClientRect(), rk=k.getBoundingClientRect();
    h.className="kh-gross"; h.style.top=Math.round(r.top-rk.top)+"px";
    if(f)f.style.height="420px";
  }else{
    h.className="kh-mini"; h.style.top="";
    if(f)f.style.height="80px";
  }
}
// Skill der Woche im Kinder-Modus: aktive Challenge holen und das Video zeigen.
/* v963: der Skill steht als „Skill des Monats“ auf dem Trainingsplatz der Akademie – alte Aufrufe führen dorthin. */
function kabineSkillWoche(){ kabineQuiz("praxis"); }
// mode: "taktik" | "wissen" – springt nach der Namenswahl direkt ins gewählte Quiz.
// from=kabine blendet im Quiz einen „Zurück zur Kabine"-Button ein.
function kabineQuiz(mode){ window.location.href=location.pathname+"?quiz&from=kabine"+(mode?"&mode="+encodeURIComponent(mode):""); }
/* Kids-Modus: eigene FUT-Karte (mit Federn/Holo aus FUT 2.0) + Abzeichen (read-only).
   Bei mehreren Kindern erst eine kindgerechte Auswahl im Kabinen-Body. */
function kabinePickKid(title,fnName){
  const b=document.getElementById("kabine-body"); if(!b)return;
  const kids=window._elternKids||[];
  const head=`<div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="font-size:18px;font-weight:800">${title}</div></div>`;
  if(!kids.length){ b.innerHTML=head+'<div style="flex:1;display:flex;align-items:center;justify-content:center;opacity:.85;padding:20px;text-align:center">Kein Kind gefunden.</div>'; return; }
  b.innerHTML=head+`<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:16px;align-content:start">`+
    kids.map(k=>`<button onclick="${fnName}(${k.spieler_id},'${jsq((k.kader&&k.kader.name)||"")}')" style="border:none;border-radius:22px;background:rgba(255,255,255,.12);color:#fff;font-family:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-size:16px;font-weight:800;min-height:110px"><span style="font-size:40px">⚽</span>${esc((k.kader&&k.kader.name)||"Kind")}</button>`).join("")+`</div>`;
}
function kabineMyCard(){
  const kids=window._elternKids||[];
  if(kids.length===1){ elternCardOpen(kids[0].spieler_id); return; }
  kabinePickKid("🃏 Wessen Karte?","kabineMyCardFor");
}
function kabineMyCardFor(id){ elternCardOpen(id); }
function kabineAbzeichen(){
  const kids=window._elternKids||[];
  if(kids.length===1){ abzeichenOpen(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||"",true); return; }
  kabinePickKid("🎖️ Wessen Abzeichen?","kabineAbzeichenFor");
}
function kabineAbzeichenFor(id,name){ abzeichenOpen(id,name,true); }
/* B-Etappe 2: „Meine Mission" – die offenen Entwicklungsziele kindgerecht im Kabinen-Modus.
   Ziele sind trainer-only; die RPC meine_ziele (is_parent_of-gegatet) erlaubt der Eltern-
   Sitzung den Lesezugriff aufs eigene Kind. */
function kabineMission(){
  const kids=window._elternKids||[];
  if(kids.length===1){ kabineMissionFor(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  kabinePickKid("🎯 Wessen Mission?","kabineMissionFor");
}
async function kabineMissionFor(id,name){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  let ziele=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/meine_ziele`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler_id:id})});if(r.ok)ziele=(await r.json())||[];}catch(e){}
  const head=`<div style="display:flex;align-items:center;gap:10px;padding:12px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:16px;font-weight:800;color:#fff">🎯 ${esc(name||"Meine")} Mission</div></div>`;
  if(!ziele.length){ b.innerHTML=head+'<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#fff;opacity:.85;padding:24px;text-align:center">Noch keine Mission gesetzt.<br>Frag deinen Trainer, woran du arbeiten kannst! 💪</div>'; return; }
  const cards=ziele.map(z=>{const ex=(typeof _zielUebungen==="function")?_zielUebungen((z.meta&&z.meta.tags)||[],3):[];
    return `<div style="background:rgba(255,255,255,.14);border-radius:18px;padding:16px;margin-bottom:12px;color:#fff">
      <div style="font-size:12px;opacity:.8;text-transform:uppercase;letter-spacing:.5px">🎯 Deine Mission</div>
      <div style="font-size:19px;font-weight:900;margin:2px 0 6px">${esc(z.ziel)}</div>
      ${ex.length?`<div style="font-size:13px;opacity:.92">💪 Übe das: ${ex.map(esc).join(" · ")}</div>`:""}
    </div>`;}).join("");
  b.innerHTML=head+`<div style="flex:1;overflow-y:auto;padding:12px 16px">
    <div style="color:#fff;opacity:.85;font-size:13px;margin-bottom:10px">Das nimmt sich dein Trainer mit dir vor. Bleib dran – du schaffst das! 🦅</div>
    ${cards}</div>`;
}
/* A-Etappe 3: „Wo spiele ich?" – Rollen des eigenen Kindes kindgerecht. Aufstellungen sind
   trainer-only; die RPC meine_rollen (is_parent_of-gegatet) liefert die Rollen-Zählung. */
function kabineRollen(){
  const kids=window._elternKids||[];
  if(kids.length===1){ kabineRollenFor(kids[0].spieler_id,(kids[0].kader&&kids[0].kader.name)||""); return; }
  kabinePickKid("🎽 Wessen Rollen?","kabineRollenFor");
}
async function kabineRollenFor(id,name){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  let r={games:0};
  try{const res=await fetch(`${SB_URL}/rest/v1/rpc/meine_rollen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler_id:id})});if(res.ok)r=(await res.json())||{games:0};}catch(e){}
  const head=`<div style="display:flex;align-items:center;gap:10px;padding:12px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:16px;font-weight:800;color:#fff">🎽 Wo spielt ${esc(name||"du")}?</div></div>`;
  if(!r.games){ b.innerHTML=head+'<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#fff;opacity:.85;padding:24px;text-align:center">Noch keine Aufstellung gespeichert.<br>Nach dem nächsten Spiel siehst du hier deine Rollen! ⚽</div>'; return; }
  // Torwart bewusst NICHT anzeigen – wir haben feste Torhüter (Feldrollen sind das Thema).
  const R=[{k:"auf",l:"🛡️ Aufpasser",c:"#3b82f6"},{k:"fll",l:"⚡ Flitzer links",c:"#f97316"},{k:"flr",l:"⚡ Flitzer rechts",c:"#22c55e"},{k:"jaeg",l:"🎯 Jäger",c:"#ef4444"}];
  const max=Math.max(1,...R.map(x=>r[x.k]||0));
  const bars=R.map(x=>{const v=r[x.k]||0, w=Math.round((v/max)*100);
    return `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:14px;font-weight:700;color:#fff"><span>${x.l}</span><span>${v}×</span></div><div style="height:12px;background:rgba(255,255,255,.15);border-radius:6px;overflow:hidden;margin-top:3px"><div style="height:100%;width:${w}%;background:${x.c};border-radius:6px"></div></div></div>`;}).join("");
  b.innerHTML=head+`<div style="flex:1;overflow-y:auto;padding:14px 16px">
    <div style="color:#fff;opacity:.85;font-size:13px;margin-bottom:12px">In ${r.games} Aufstellungen hast du diese Rollen gespielt:</div>
    ${bars}</div>`;
}
function kabineShowQuests(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  b.innerHTML=`
    <div style="display:flex;align-items:center;gap:10px;padding:14px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="font-size:18px;font-weight:800">🏆 Unsere Missionen</div>
    </div>
    <div style="flex:1;overflow-y:auto;padding:0 16px 16px">
      ${teamQuests.map(q=>`<div style="background:rgba(255,255,255,.1);border-radius:14px;padding:14px;margin-bottom:10px;display:flex;align-items:center;gap:12px">
        <span style="font-size:30px">${q.icon}</span>
        <div><div style="font-size:16px;font-weight:800">${esc(q.label)}</div><div style="font-size:13px;opacity:.85">Ziel: ${q.target}</div></div>
      </div>`).join("")}
      ${teamQuestFedern>0?`<div style="background:linear-gradient(135deg,#047857,#0369a1);border-radius:14px;padding:16px;text-align:center;margin-top:6px;color:#fff"><div style="font-size:15px">Schafft ihr ALLE Missionen, gibt's</div><div style="font-size:22px;font-weight:900;margin-top:4px">${XP_ICON} ${teamQuestFedern} Federn für jeden!</div></div>`:""}
      ${teamBelohnung?`<div style="background:linear-gradient(135deg,#f59e0b,#ec4899);border-radius:14px;padding:16px;text-align:center;margin-top:10px"><div style="font-size:13px;opacity:.9">🎁 Extra-Belohnung</div><div style="font-size:18px;font-weight:900;margin-top:4px">${esc(teamBelohnung)}</div></div>`:""}
    </div>`;
}
function kabineShowGallery(){ kabineIdx=0; kabineRenderGallery(); }
function kabineRenderGallery(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  const head=`<div style="display:flex;align-items:center;gap:10px;padding:12px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer">←</button>
      <div style="flex:1;font-size:16px;font-weight:800">🖼️ Team-Galerie</div>
      <div style="font-size:12px;opacity:.8">${kabineGalleryData.length?kabineIdx+1:0} / ${kabineGalleryData.length}</div></div>`;
  if(!kabineGalleryData.length){ b.innerHTML=head+'<div style="flex:1;display:flex;align-items:center;justify-content:center;opacity:.8">Noch keine Karten.</div>'; return; }
  const g=kabineGalleryData[kabineIdx], d=galleryCardData(g);
  b.innerHTML=head+`
    <div style="flex:1;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden">
      <button onclick="kabineGalleryNav(-1)" style="position:absolute;left:8px;z-index:2;background:rgba(255,255,255,.15);border:none;color:#fff;width:46px;height:46px;border-radius:50%;font-size:24px;cursor:pointer">‹</button>
      <canvas id="kabine-card" style="max-width:100%;width:280px;height:auto;border-radius:20px;box-shadow:0 12px 40px rgba(0,0,0,.5)"></canvas>
      <button onclick="kabineGalleryNav(1)" style="position:absolute;right:8px;z-index:2;background:rgba(255,255,255,.15);border:none;color:#fff;width:46px;height:46px;border-radius:50%;font-size:24px;cursor:pointer">›</button>
    </div>
    <div style="text-align:center;padding:0 16px 16px;font-size:13px;opacity:.85">${esc(g.name)}${g.spitzname?` „${esc(g.spitzname)}“`:""}${g.lieblingsverein?` · Fan von ${esc(g.lieblingsverein)}`:""}</div>
    ${(g.foto_path||!kabineEigenesKind(g.name))?"":`<div style="margin:0 16px 16px;background:rgba(255,255,255,.12);border-radius:12px;padding:10px 12px;text-align:center;font-size:11.5px;line-height:1.5">📷 Hier fehlt noch ein Foto von ${esc(g.name)}.<br><span style="opacity:.75">Frag Mama oder Papa, ob sie es freigeben – im Eltern-Bereich unter „Fan-Fakten &amp; Foto“.</span></div>`}`;
  const canvas=document.getElementById("kabine-card");if(!canvas)return;
  canvas.width=500;canvas.height=780;const ctx=canvas.getContext("2d");
  adlerCardDraw(ctx,500,780,d,null);
  cardApplyGlow(canvas,g.trainings||0);
  if(d.fotoPath){ fotoLoadImage(d.fotoPath).then(img=>{ if(img&&document.getElementById("kabine-card")===canvas){ adlerCardDraw(ctx,500,780,d,img); } }); }
  /* v745 (PO 04.10.: „Die Sonderkarten sollen für alle Kinder sichtbar sein“): Streifen unter jeder Karte der Galerie;
     fremde Karten nur ansehen, Fotos dort nur mit Freigabe (sonderkarten_kind) */
  if(g.spieler_id&&typeof sonderkartenStreifen==="function"){
    const host=document.createElement("div"); host.id="kabine-sk"; host.style.cssText="padding:0 12px 12px;display:flex;justify-content:center";
    b.appendChild(host);
    const idx=kabineIdx; sonderkartenStreifen(g.spieler_id,host,{fremd:!(typeof kabineEigenesKind==="function"&&kabineEigenesKind(g.name))}).then(()=>{ if(kabineIdx!==idx)host.remove(); });
  }
}
function kabineGalleryNav(dir){
  if(!kabineGalleryData.length)return;
  kabineIdx=(kabineIdx+dir+kabineGalleryData.length)%kabineGalleryData.length;
  kabineRenderGallery();
}
/* v593: Die Karte entsteht jetzt aus `staerken` - einer Liste von hoechstens drei
   Merkmalsschluesseln, die der Server sortiert hat. Die Farbe leitet sich aus der
   Dimension des staerksten Merkmals ab (feldDimVon in views.js, gespeist aus DIMS_FELD)
   statt aus dem groessten Dimensionsmittel; die Zahlen dafuer verlassen die Datenbank
   nicht mehr. Ohne Bewertung traegt die Karte „NEUE SAISON" - vorher stand dort
   „TECHNIK", weil bei lauter Nullen die erste Dimension gewann. */
function galleryCardData(g){
  const keys=(Array.isArray(g.staerken)?g.staerken:(typeof g.staerken==="string"?safeParse(g.staerken,[]):[]))
    .filter(k=>CARD_BADGES[k]).slice(0,3);
  const dim=keys.length&&typeof feldDimVon==="function"?feldDimVon(keys[0]):null;
  const tw1=typeof kartenTorwart==="function"?kartenTorwart(g):!!g.tw;   // v757: nur „Torwart 1. Wahl“ trägt das Torwart-Thema
  const theme=tw1?CARD_THEMES.keeper
    :(keys.length?(CARD_THEMES[dim]||CARD_THEMES.tech):CARD_THEMES.neu);
  return {name:g.name,nr:g.nr,tw:tw1,fotoPath:g.foto_path,spitzname:g.spitzname||null,
    /* v739 (PO 04.10.: „Dort dürfen schon die Stärken stehen und sowas wie starker Fuß“): Fuß und Position aus
       team_gallery_kind (kind_fuss: Trainer vor Eltern), Stärken seit v739 auf jeder Karte */
    pos:g.position||(tw1?"Torwart":""),fuss:({L:"linker Fuß",R:"rechter Fuß",B:"beidfüßig"})[g.fuss]||"",alter:null,
    badges:keys.map(k=>CARD_BADGES[k]),theme,
    fremd:g.staerken==null,   // v636: fremde Karten tragen keine Stärken mehr (team_gallery_kind liefert null)
    /* v734 (PO 04.10.: „Alle Karten mit Zahlen“): Trainings und Spiele der Saison für jede Karte aus team_gallery_kind.
       Fehlt eine Zahl (Datenbank vor v734), steht „–“ statt einer falschen 0. */
    counts:{trainings:(g.trainings==null?null:Number(g.trainings)),tore:null,paraden:null,aktionen:null,spiele:(g.spiele==null?null:Number(g.spiele)),quizRichtig:0,quizBloecke:0}};
}
// Erwachsenen-Gate der Kabine: fester Code statt Rechenaufgabe (die war für U9 zu leicht).
/* Kabinen-Code: der SHA-256 liegt in team_config.kabine_code_hash, nicht im Quelltext
   (das Repo ist oeffentlich) und ist ohne Deploy aenderbar. Gegen ein hartnaeckiges
   Kind ist das trotzdem nur eine Huerde, kein Schutz – ein vierstelliger Code laesst
   sich in Millisekunden durchprobieren. Die echte Zugriffskontrolle macht die RLS.
   Der Hash wird zwischengespeichert, damit die Kabine auch ohne Netz aufgeht. */
const KABINE_HASH_KEY="adler_kabine_hash";
/* v1029 (Tiefenprüfung, KIDS-02): Der frühere Ersatzwert im Quelltext war zugleich der gespeicherte Code und der
   Trainer-PIN – öffentlich und in Millisekunden umkehrbar. Ohne geladenen Code gibt es jetzt keinen Ersatz: die Kabine
   geht auf einem Gerät erst zu, wenn der Code einmal geladen wurde (kabineOpen), und der Ausgang meldet sich ehrlich. */
async function kabineCodeHash(){
  // Frischer Token: nach über einer Stunde im Hintergrund lieferte sbToken() null, und die Kabine meldete „braucht Internet“
  const tok=(typeof sbTokenFrisch==="function")?await sbTokenFrisch().catch(()=>null):sbToken();
  if(tok){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/kabine_config?id=eq.1&select=code_hash`,{headers:sbAuthHeaders()});
      if(r.ok){
        const h=((await r.json())[0]||{}).code_hash;
        if(h){ try{localStorage.setItem(KABINE_HASH_KEY,h);}catch(e){} return h; }
      }
    }catch(e){/* offline: gleich der Zwischenspeicher */}
  }
  try{ const c=localStorage.getItem(KABINE_HASH_KEY); if(c)return c; }catch(e){}
  return null;
}
/* Code-Eingabe direkt in der App statt per System-Dialog (PO): eigenes grosses Zahlenfeld,
   damit es auf jedem Geraet gleich aussieht und die Tasten kindersicher gross sind - die
   Handy-Tastatur oeffnet sich bei prompt() unzuverlaessig und verdeckt den Dialog. */
let _kabCode="";
function kabineExit(){
  _kabCode="";
  document.getElementById("kabexit")?.remove();
  const m=document.createElement("div"); m.id="kabexit";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Code eingeben");
  m.style.cssText="position:fixed;inset:0;z-index:10065;background:rgba(8,15,35,.92);display:flex;align-items:center;justify-content:center;padding:16px";
  const taste=(t)=>`<button onclick="kabineCodeTip('${t}')" style="min-height:64px;border:none;border-radius:16px;background:rgba(255,255,255,.14);color:#fff;font-family:inherit;font-size:26px;font-weight:800;cursor:pointer">${t}</button>`;
  m.innerHTML=`<div style="width:100%;max-width:320px;text-align:center;color:#fff">
    <div style="font-size:40px">🔒</div>
    <div style="font-size:19px;font-weight:900;margin-top:4px">Nur für Erwachsene</div>
    <div style="font-size:13px;opacity:.75;margin-bottom:14px">Code eingeben, um die Kabine zu verlassen</div>
    <div id="kabexit-dots" style="display:flex;gap:12px;justify-content:center;margin-bottom:6px"></div>
    <div id="kabexit-err" style="min-height:18px;font-size:12.5px;color:#fca5a5;font-weight:700;margin-bottom:10px"></div>
    <div style="font-size:13px;opacity:.8;margin-bottom:12px;line-height:1.4">Code vergessen? Das Trainerteam nennt ihn dir.</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
      ${[1,2,3,4,5,6,7,8,9].map(taste).join("")}
      <button onclick="kabineCodeTip('del')" aria-label="Löschen" style="min-height:64px;border:none;border-radius:16px;background:rgba(255,255,255,.08);color:#fff;font-size:22px;cursor:pointer">⌫</button>
      ${taste(0)}
      <button onclick="document.getElementById('kabexit').remove()" aria-label="Abbrechen" style="min-height:64px;border:none;border-radius:16px;background:rgba(255,255,255,.08);color:#fff;font-size:22px;cursor:pointer">✕</button>
    </div>
  </div>`;
  m.onclick=e=>{if(e.target===m)m.remove();};
  document.body.appendChild(m);
  kabineCodeDots();
}
function kabineCodeDots(){
  const d=document.getElementById("kabexit-dots"); if(!d)return;
  d.innerHTML=[0,1,2,3].map(i=>`<span style="width:18px;height:18px;border-radius:50%;border:2px solid rgba(255,255,255,.5);background:${i<_kabCode.length?"#fff":"transparent"}"></span>`).join("");
}
/* v636: Bremse gegen Durchprobieren. Nach drei falschen Codes eine Minute Pause, danach jeder
   weitere Fehler wieder eine Minute. Überlebt ein Neuladen (localStorage). Kein echter Schutz –
   den macht die RLS –, aber ein Kind probiert 10 000 Codes nicht mehr in ein paar Minuten durch. */
const KABCODE_FEHL_KEY="adler_kabcode_fehl";
function kabineCodePause(){ try{ const f=JSON.parse(localStorage.getItem(KABCODE_FEHL_KEY)||"{}"); return (f.bis||0)>Date.now()?Math.ceil((f.bis-Date.now())/1000):0; }catch(e){ return 0; } }
function kabineCodeFehler(){ try{ const f=JSON.parse(localStorage.getItem(KABCODE_FEHL_KEY)||"{}"); f.n=(f.n||0)+1; if(f.n>=3)f.bis=Date.now()+60000; localStorage.setItem(KABCODE_FEHL_KEY,JSON.stringify(f)); }catch(e){} }
async function kabineCodeTip(t){
  const err=document.getElementById("kabexit-err"); if(err)err.textContent="";
  const pause=kabineCodePause();
  if(pause){ _kabCode=""; kabineCodeDots(); if(err)err.textContent=`Zu viele Versuche – bitte ${pause} Sekunden warten.`; return; }
  if(t==="del"){ _kabCode=_kabCode.slice(0,-1); kabineCodeDots(); return; }
  if(_kabCode.length>=4)return;
  _kabCode+=String(t);
  kabineCodeDots();
  try{navigator.vibrate&&navigator.vibrate(12);}catch(e){}
  if(_kabCode.length<4)return;
  // hashPin braucht crypto.subtle. Faellt das aus (kein sicherer Kontext), muss das
  // Kind trotzdem erfahren, warum nichts passiert - sonst haengt es in der Kabine fest.
  let eingabe,soll;
  try{ [eingabe,soll]=await Promise.all([hashPin(_kabCode),kabineCodeHash()]); }
  catch(e){ _kabCode=""; kabineCodeDots(); if(err)err.textContent="Der Code lässt sich gerade nicht prüfen. Bitte die Seite neu laden."; return; }
  if(!soll){ _kabCode=""; kabineCodeDots(); if(err)err.textContent="Der Code ist auf diesem Gerät noch nicht geladen – bitte kurz mit dem Internet verbinden und noch einmal."; return; }
  if(eingabe===soll){
    try{localStorage.removeItem(KABCODE_FEHL_KEY);}catch(e){}
    isKidsMode=false; kabineAktivSet(false); kabSubConsume();
    clearInterval(window._kabZeitTimer); window._kabZeitTimer=null;
    try{localStorage.removeItem(KABINE_START_KEY);}catch(e){}
    document.getElementById("kabexit")?.remove();
    document.getElementById("kabine")?.remove();
    if(document.getElementById("kabine-sperre")||kabineGesperrt()){          // v609: nach Zeitende erst jetzt zurück
      try{localStorage.removeItem(KABINE_SPERRE_KEY);}catch(e){}
      document.getElementById("kabine-sperre")?.remove();
      if(typeof elternDashLoad==="function")elternDashLoad();
    }
  }else{
    _kabCode=""; kabineCodeDots();
    kabineCodeFehler();
    if(err)err.textContent=kabineCodePause()?"Falscher Code – jetzt eine Minute Pause.":"Falscher Code - die Kabine bleibt zu.";
    try{navigator.vibrate&&navigator.vibrate([40,60,40]);}catch(e){}
  }
}
/* Alle Kabinen-Unterseiten setzen beim Öffnen einen History-Eintrag (kabSubMark), damit die
   Smartphone-Zurück-Taste zur Kabinen-Startseite führt. Wrapper statt 15 Einzel-Edits –
   function-Declarations sind window-Properties, die Neubelegung greift auch für onclick. */
["kabinePickKid","kabinePostOpen","kabineKudosFor","kabinePackFor","kabineStaerkenFor","kabineReporterFor","kabineRevealShow","kabineAlbum","kabineAlbumFor","kabineTausch","kabineHype","kabineSkillWoche","kabineMissionFor","kabineRollenFor","kabineShowQuests","kabineShowGallery"].forEach(fn=>{
  const orig=window[fn];
  if(typeof orig==="function")window[fn]=function(){ kabSubMark(); return orig.apply(this,arguments); };
});
function elternPortalTrainerNotice(root){
  root.innerHTML=`<div style="max-width:360px;margin:8vh auto;background:#fff;border-radius:16px;padding:24px;text-align:center">
    <div style="font-size:40px">🧑‍🏫</div>
    <div style="font-size:16px;font-weight:800;margin-top:8px">Du bist als Trainer angemeldet</div>
    <div style="font-size:13px;color:#64748b;margin:8px 0 16px">Dieses Trainerkonto ist keinem Kind zugeordnet – der Eltern-Bereich zeigt aber die Termine und Rückmeldungen der eigenen Kinder. Bist du auch Vater oder Mutter im Team, trag deine E-Mail unter „Spieler verwalten“ → Kontakte beim Kind ein. Das Adler Nest siehst du als Trainer im Editor unter Eltern &amp; Kinder → Inhalte („👁 Vorschau“).</div>
    <a href="${appRoot()}trainer/" style="display:inline-block;padding:11px 18px;background:#1e3a8a;color:#fff;border-radius:10px;text-decoration:none;font-weight:700">Zur Trainer-App</a>
    <button onclick="elternPortalLogout()" style="display:block;width:100%;margin-top:12px;border:none;background:none;color:#64748b;font-size:12px;cursor:pointer">Abmelden</button>
  </div>`;
}

/* ═══ „Unsere Regeln" – der Codex in Kindersprache (Paket 2, doku/auftrag-adler-luecken) ══
   Der Fairplay-Codex spricht die ELTERN an: elf Punkte, Erwachsenensprache, im
   Eltern-Bereich. Für die Kinder gab es nichts Vergleichbares – in der Kabine stand
   nirgends, wofür diese Mannschaft steht. Ein Achtjähriger, der gefragt wird, was bei
   den Adlern gilt, hatte keine Antwort.

   Kein gekürzter Elterncodex, sondern dessen Gegenstück aus Kindersicht: höchstens
   sechs Sätze, die ein Achtjähriger aufsagen kann, positiv formuliert statt als Verbot.
   Satz 4 ist der Zuruf aus dem Trainerkonzept – er gehört hierher, weil die Kinder ihn
   ohnehin kennen.

   Muster wie bei den übrigen trainerpflegbaren Inhalten: Tabelle + JS-Fallback +
   Ansicht + Editor, der die komplette Liste ersetzt. Der Fallback ist kein Beiwerk –
   Supabase-URLs sind vom SW-Cache ausgenommen, ohne Netz greift IMMER er. Er muss
   deshalb wortgleich mit dem Startinhalt der Migration bleiben. */
const KINDER_CODEX_MAX=6;
const KINDER_CODEX=[
  "Jeder spielt.",
  "Wir jubeln für jedes Tor — auch für das vom anderen.",
  "Wer verliert, gibt trotzdem die Hand.",
  "Erst geht’s nicht. Dann geht’s.",
  "Wir klären es selbst – fair.",
  "Wir räumen gemeinsam auf."
];
/* Sätze aus der Datenbank; leer, kaputt oder offline → die fest verdrahteten.
   Der Zuschnitt auf sechs steht auch hier: schreibt jemand an der App vorbei eine
   siebte Zeile, zeigt die Kabine trotzdem nur sechs. */
async function kinderCodexLaden(){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kinder_codex?select=satz,nr,aktiv&aktiv=is.true&order=nr.asc,id.asc`,{headers:sbAuthHeaders()});
    if(r.ok){
      const rows=await r.json();
      const saetze=(rows||[]).map(x=>String(x.satz||"").trim()).filter(Boolean);
      if(saetze.length)return saetze.slice(0,KINDER_CODEX_MAX);
    }
  }catch(e){}
  return KINDER_CODEX.slice(0,KINDER_CODEX_MAX);
}
/* Kabinen-Ansicht: ein Satz je Zeile, groß, viel Luft. Bewusst keine Nummerierung als
   Rangfolge und kein Fließtext – gelesen wird das von Kindern, die gerade flüssig
   lesen lernen. */
async function kabineCodex(){
  const b=document.getElementById("kabine-body"); if(!b)return;
  const head=`<div style="display:flex;align-items:center;gap:10px;padding:12px 16px">
      <button onclick="kabineHome()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer" aria-label="Zurück">←</button>
      <div style="flex:1;font-size:16px;font-weight:800;color:#fff">🤝 Unsere Regeln</div></div>`;
  b.innerHTML=head+`<div style="text-align:center;padding:60px 16px;opacity:.85;color:#fff">Lade …</div>`;
  const saetze=await kinderCodexLaden();
  b.innerHTML=head+`<div style="flex:1;overflow-y:auto;padding:4px 16px 20px">
    <div style="color:#fff;opacity:.85;font-size:13.5px;line-height:1.5;margin-bottom:14px">Dafür stehen wir Adler. 🦅</div>
    ${saetze.map(t=>`<div style="background:rgba(255,255,255,.14);border-radius:18px;padding:18px;margin-bottom:12px;color:#fff;font-size:21px;font-weight:800;line-height:1.35;overflow-wrap:anywhere">${esc(t)}</div>`).join("")}
  </div>`;
}

/* Trainer-Editor, direkt neben der Kabinen-Wahl. Gespeichert wird als komplette Liste
   (alles löschen, alles neu anlegen) wie beim Fairplay-Codex – die Datenmenge ist winzig
   und das erspart id-Jonglieren beim Umsortieren.

   ACHTUNG (CLAUDE.md): Der Editor muss ALLE Spalten zurückschreiben. Fehlte „aktiv" im
   INSERT, wäre es nach dem Speichern für jede Zeile der Vorgabewert – ohne Fehlermeldung. */
let KC_EDIT=[];
async function codexKinderEditOpen(){
  if(!sbToken()){toast("Bitte als Trainer anmelden","err");return;}
  document.getElementById("kce-modal")?.remove();
  KC_EDIT=[];
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kinder_codex?select=nr,satz,aktiv&order=nr.asc,id.asc`,{headers:sbAuthHeaders()});
    if(r.ok)KC_EDIT=(await r.json()).map(x=>({satz:String(x.satz||""),aktiv:x.aktiv!==false}));
  }catch(e){}
  if(!KC_EDIT.length)KC_EDIT=KINDER_CODEX.map(t=>({satz:t,aktiv:true}));
  const modal=document.createElement("div");
  modal.id="kce-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Unsere Regeln bearbeiten");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10001;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const c=document.createElement("div");
  c.id="kce-card";
  c.style.cssText="background:var(--surface);color:var(--text);max-width:460px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  modal.appendChild(c);document.body.appendChild(modal);
  codexKinderEditRender();
}
/* Gezählt werden die ANGESCHALTETEN Zeilen, auch eine noch leere: eine frisch
   hinzugefügte Zeile ist ein belegter Platz, sonst ließen sich beliebig viele leere
   anlegen und die Grenze griffe nie. Beim Speichern fallen leere Sätze wieder weg. */
function codexKinderAktive(){ return KC_EDIT.filter(r=>r.aktiv).length; }
function codexKinderEditRender(){
  const c=document.getElementById("kce-card"); if(!c)return;
  const fld="padding:9px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:14px;background:var(--surface2);color:var(--text);box-sizing:border-box";
  const aktive=codexKinderAktive(), voll=aktive>=KINDER_CODEX_MAX;
  c.innerHTML=`${mdlHead("kce-modal","🤝","Unsere Regeln bearbeiten","Diese Sätze lesen die Kinder in der Kabine · Reihenfolge mit den Pfeilen","#16a34a")}
    <div id="kce-stand" style="font-size:12px;color:var(--text2);line-height:1.5;margin-bottom:10px">
      <b>${aktive} von ${KINDER_CODEX_MAX}</b> Sätzen sind an. Kurz halten – ein Achtjähriger soll sie aufsagen können.
      Positiv formulieren statt zu verbieten.
    </div>
    ${KC_EDIT.map((r,i)=>`<div style="border:var(--border-s);border-radius:10px;padding:10px;margin-bottom:8px;${r.aktiv?"":"opacity:.6"}">
      <textarea oninput="KC_EDIT[${i}].satz=this.value;codexKinderStandAuffrischen()" rows="2" placeholder="Ein kurzer Satz" aria-label="Satz ${i+1}" style="width:100%;resize:vertical;${fld}">${esc(r.satz)}</textarea>
      <div style="display:flex;gap:6px;margin-top:6px;align-items:center">
        <button class="btn btn-sm" onclick="codexKinderEditAn(${i})" title="${r.aktiv?"Satz ausblenden":"Satz zeigen"}">${r.aktiv?"👁️ an":"🚫 aus"}</button>
        <button class="btn btn-sm" onclick="codexKinderEditMove(${i},-1)" ${i===0?"disabled":""} title="nach oben"><i class="ti ti-arrow-up"></i></button>
        <button class="btn btn-sm" onclick="codexKinderEditMove(${i},1)" ${i===KC_EDIT.length-1?"disabled":""} title="nach unten"><i class="ti ti-arrow-down"></i></button>
        <button class="btn btn-sm btn-d" style="margin-left:auto" onclick="codexKinderEditDel(${i})" title="Satz löschen"><i class="ti ti-trash"></i></button>
      </div>
    </div>`).join("")}
    <button class="btn btn-sm" style="width:100%;margin-bottom:12px" onclick="codexKinderEditAdd()" ${voll?"disabled":""}><i class="ti ti-plus"></i>Satz hinzufügen</button>
    <div style="display:flex;gap:8px">
      <button class="btn btn-p btn-sm" onclick="codexKinderEditSave(this)"><i class="ti ti-device-floppy"></i>Speichern</button>
      <button class="btn btn-sm" style="margin-left:auto" onclick="document.getElementById('kce-modal').remove()">Abbrechen</button>
    </div>`;
}
/* Der Zähler oben soll beim Tippen mitlaufen – aber ohne den ganzen Editor neu zu
   bauen, sonst verliert das Textfeld bei jedem Zeichen den Fokus. */
function codexKinderStandAuffrischen(){
  const el=document.getElementById("kce-stand"); if(!el)return;
  const b=el.querySelector("b"); if(b)b.textContent=`${codexKinderAktive()} von ${KINDER_CODEX_MAX}`;
}
/* „Mehr lässt der Editor nicht zu, mit Hinweis statt Fehlermeldung." */
function codexKinderEditAdd(){
  if(codexKinderAktive()>=KINDER_CODEX_MAX){
    toast("Sechs Sätze sind genug – mehr merkt sich niemand. Blende erst einen aus.");
    return;
  }
  KC_EDIT.push({satz:"",aktiv:true}); codexKinderEditRender();
}
function codexKinderEditDel(i){ KC_EDIT.splice(i,1); codexKinderEditRender(); }
function codexKinderEditAn(i){
  const r=KC_EDIT[i]; if(!r)return;
  if(!r.aktiv&&codexKinderAktive()>=KINDER_CODEX_MAX){
    toast("Sechs Sätze sind genug – mehr merkt sich niemand. Blende erst einen aus.");
    return;
  }
  r.aktiv=!r.aktiv; codexKinderEditRender();
}
function codexKinderEditMove(i,dir){ const j=i+dir; if(j<0||j>=KC_EDIT.length)return; const t=KC_EDIT[i];KC_EDIT[i]=KC_EDIT[j];KC_EDIT[j]=t; codexKinderEditRender(); }
async function codexKinderEditSave(btn){
  /* ALLE Spalten: nr, satz UND aktiv. Ohne „aktiv" im INSERT stünden nach dem Speichern
     alle Zeilen auf dem Vorgabewert – still, ohne Fehlermeldung (CLAUDE.md). */
  const rows=KC_EDIT.map((r,i)=>({nr:i,satz:String(r.satz||"").trim(),aktiv:r.aktiv!==false}))
                    .filter(r=>r.satz);
  if(rows.filter(r=>r.aktiv).length>KINDER_CODEX_MAX){
    toast(`Höchstens ${KINDER_CODEX_MAX} Sätze dürfen an sein.`,"err"); return;
  }
  if(btn)btn.disabled=true;
  try{
    const d=await fetch(`${SB_URL}/rest/v1/kinder_codex?id=gt.0`,{method:"DELETE",headers:sbAuthHeaders()});
    if(sbCheck401(d)){if(btn)btn.disabled=false;return;}
    if(!d.ok){toast(sbDeniedMsg(d,"Konnte nicht speichern"),"err");if(btn)btn.disabled=false;return;}
    if(rows.length){
      const r=await fetch(`${SB_URL}/rest/v1/kinder_codex`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify(rows)});
      if(sbCheck401(r)){if(btn)btn.disabled=false;return;}
      if(!r.ok){toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");if(btn)btn.disabled=false;return;}
    }
  }catch(e){toast("Netzwerkfehler","err");if(btn)btn.disabled=false;return;}
  toast("Unsere Regeln gespeichert ✓");
  if(btn)btn.disabled=false;
  document.getElementById("kce-modal")?.remove();
}

/* ═══ Die Kabine auf dem Gerät des Kindes (v592) ═══════════════════════════════
   Auftragspaket doku/auftrag-kinder-app/, Schritt 4. Aufgerufen von der Route ?kinder.

   Zwei Zustände, mehr gibt es hier nicht:
     gekoppelt   → die Kabine öffnet sofort, ohne Eltern-Dashboard dahinter
     ungekoppelt → der Kopplungsbildschirm mit demselben Ziffernfeld wie der
                   Ausgangscode der Kabine; ein Kind kennt es schon

   Das Gerät meldet sich ANONYM an: ein Konto ohne Namen, ohne E-Mail, ohne Passwort.
   Es liegt in einem eigenen Fach (SB_TOKEN_KEY_KIND) und fällt nie auf die Eltern- oder
   Trainer-Sitzung zurück – was das Kind sehen darf, entscheidet die Datenbank über
   dieses Konto, nicht die Oberfläche.

   Die Anmeldung passiert EINMAL und wird wiederverwendet: jeder Fehlversuch mit einem
   neuen Konto würde die Benutzertabelle vollschreiben und den Fehlversuchszähler der
   Edge Function aushebeln, der genau an diesem Konto hängt. */
let _kgStatus = null;                 // letzter kind_status()

function kgFach(){ return (typeof SB_TOKEN_KEY_KIND!=="undefined")?SB_TOKEN_KEY_KIND:"adler_sb_auth_kind"; }
function kgToken(){ try{ const t=JSON.parse(localStorage.getItem(kgFach())||"null"); return t&&t.access_token?t:null; }catch(e){ return null; } }
function kgHeaders(){ const t=kgToken(); return {apikey:SB_KEY,Authorization:"Bearer "+(t?t.access_token:SB_KEY),"Content-Type":"application/json"}; }

/* Anonymes Konto holen oder anlegen. Gibt den Ausweis zurück oder null. */
async function kgAnmelden(){
  const da=kgToken(); if(da)return da;
  try{
    const r=await fetch(`${SB_URL}/auth/v1/signup`,{method:"POST",headers:{apikey:SB_KEY,"Content-Type":"application/json"},body:"{}"});
    if(!r.ok)return null;
    const d=await r.json();
    if(!d.access_token)return null;
    const t={access_token:d.access_token,refresh_token:d.refresh_token||null,
             expires_at:Math.floor(Date.now()/1000)+(d.expires_in||3600)};
    try{ localStorage.setItem(kgFach(),JSON.stringify(t)); }catch(e){}
    return t;
  }catch(e){ return null; }
}

let _kgNetzFehler=false;              // v636: kein Netz ≠ nicht gekoppelt
/* v659 PO 28.09.: „die Kinderapp lädt beim Start immer noch mal den Code ab". Der Zugangs-Token
   lebt eine Stunde. Nach längerer Pause fragte kgStatus mit dem abgelaufenen Token, bekam 401
   und zeigte den Kopplungsbildschirm – während die Erneuerung aus core.js noch lief. Jetzt wird
   erst erneuert und dann gefragt; ein 401 bekommt einen zweiten Anlauf mit neuem Token.
   Nur wenn der refresh_token abgelehnt wird, ist das Gerät wirklich nicht mehr gekoppelt. */
async function kgFrisch(){
  const t=kgToken();
  if(!t||!t.refresh_token||typeof sbRefreshToken!=="function")return;
  if((t.expires_at||0)*1000-Date.now()>60000)return;
  try{ await sbRefreshToken(); }catch(e){}
}
async function kgStatus(){
  _kgNetzFehler=false;
  if(!kgToken())return null;
  try{
    await kgFrisch();
    let r=await fetch(`${SB_URL}/rest/v1/rpc/kind_status`,{method:"POST",headers:kgHeaders(),body:"{}"});
    if(r.status===401&&kgToken()?.refresh_token&&typeof sbRefreshToken==="function"){
      const ok=await sbRefreshToken();
      if(ok===null){ _kgNetzFehler=true; return null; }     // offline: nicht als „entkoppelt" deuten
      if(ok)r=await fetch(`${SB_URL}/rest/v1/rpc/kind_status`,{method:"POST",headers:kgHeaders(),body:"{}"});
    }
    if(!r.ok){ if(r.status>=500)_kgNetzFehler=true; return null; }
    const d=await r.json();
    return (d&&d.ok)?d:null;
  }catch(e){ _kgNetzFehler=true; return null; }
}

/* Einstieg der Route. Ohne Kopplung der Ziffernbildschirm, mit Kopplung die Kabine. */
async function kinderGeraetStart(){
  document.body.style.background="#0f172a";
  const s=await kgStatus();
  if(s)return kgKabine(s);
  /* v636: Ohne Netz zeigte ein gekoppeltes Gerät den Kopplungsbildschirm („Deine Eltern zeigen dir
     einen Code …“) – als wäre die Kopplung weg. Jetzt: ein eigener Bildschirm mit „Nochmal“. */
  if(_kgNetzFehler&&kgToken()){
    document.getElementById("kg-kopplung")?.remove();
    const m=document.createElement("div"); m.id="kg-kopplung";
    m.style.cssText="position:fixed;inset:0;z-index:10060;background:linear-gradient(160deg,#0f172a,#1e3a8a);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center";
    m.innerHTML=`<div style="max-width:320px"><div style="font-size:58px">📶</div>
      <div style="font-size:21px;font-weight:900;margin-top:10px">Gerade kein Internet</div>
      <div style="font-size:15px;line-height:1.6;margin-top:10px;color:#dbeafe">Die Kabine braucht kurz Netz. Gleich nochmal probieren!</div>
      <button onclick="kinderGeraetStart()" style="margin-top:18px;min-height:56px;padding:12px 26px;border:none;border-radius:14px;background:#fbbf24;color:#1e293b;font-family:inherit;font-size:17px;font-weight:900;cursor:pointer">Nochmal</button></div>`;
    document.body.appendChild(m);
    return;
  }
  kgKopplungsbildschirm();
}

function kgKabine(s){
  _kgStatus=s;
  /* Die Kabine liest ihre Kindliste aus _elternKids. Auf diesem Gerät gibt es keine
     Eltern-Sitzung und damit kein eltern_kinder – die Liste ist genau ein Kind und
     kommt aus kind_status(). */
  window._elternKids=[{spieler_id:s.spieler_id,label:"",kader:{id:s.spieler_id,name:s.name,nr:s.nr,tw:s.tw}}];
  window._kindGeraetModus=true;      // die Kabine blendet damit den Erwachsenen-Ausgang aus
  _kgRestMin=(typeof s.rest_min==="number")?s.rest_min:null;
  document.getElementById("kg-kopplung")?.remove();
  // Ist die Appzeit schon verbraucht, geht die Kabine gar nicht erst auf - sonst blitzte
  // sie beim Neustart kurz auf, bevor der Schluss-Bildschirm sie wieder zumacht.
  if(_kgRestMin!==null&&_kgRestMin<=0){ kgSchluss(); return; }
  if(typeof kabineOpen==="function")kabineOpen();
}

/* Die Appzeit ist auf. Ein ruhiger Bildschirm ohne Bedienelemente: Es gibt nichts zu
   entscheiden, und ein Knopf wuerde eine Tuer versprechen, die es nicht gibt. Der Text
   steht so im Auftragspaket. Er ersetzt die Kabine, laesst sich nicht wegtippen und
   kommt nach einem Neustart wieder, weil der Server die Minuten fuehrt. */
function kgSchluss(){
  document.getElementById("kg-kopplung")?.remove();
  document.getElementById("kabine")?.remove();
  document.getElementById("kg-schluss")?.remove();
  document.body.style.background="#0f172a";
  const m=document.createElement("div"); m.id="kg-schluss"; m.tabIndex=-1;
  m.style.cssText="position:fixed;inset:0;z-index:10060;background:linear-gradient(160deg,#0f172a,#1e3a8a);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center";
  const rest=_kgStatus&&_kgStatus.limit_min===0;
  m.innerHTML=`<div style="max-width:320px">
    <div style="font-size:58px">🦅</div>
    <div style="font-size:21px;font-weight:900;line-height:1.35;margin-top:10px">Für heute ist die Kabine zu — bis morgen!</div>
    <div style="font-size:13.5px;line-height:1.65;margin-top:12px;color:#dbeafe">${rest
      ? "Heute ist keine Appzeit eingestellt. Deine Eltern können das ändern."
      : "Deine Appzeit für heute ist aufgebraucht. Morgen früh geht die Tür wieder auf."}</div>
    <div style="font-size:13.5px;line-height:1.65;margin-top:14px;color:#dbeafe">Und jetzt: raus und kicken! ⚽</div>
  </div>`;
  document.body.appendChild(m);
  try{ m.focus(); }catch(e){}
}

let _kgCode="";
function kgKopplungsbildschirm(fehler){
  document.getElementById("kg-kopplung")?.remove();
  _kgCode="";
  const m=document.createElement("div"); m.id="kg-kopplung";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Code eingeben");
  m.style.cssText="position:fixed;inset:0;z-index:10050;background:linear-gradient(160deg,#0f172a,#1e3a8a);color:#fff;display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto";
  const taste=(t)=>`<button onclick="kgTip('${t}')" style="min-height:64px;border:none;border-radius:16px;background:rgba(255,255,255,.14);color:#fff;font-family:inherit;font-size:26px;font-weight:800;cursor:pointer">${t}</button>`;
  m.innerHTML=`<div style="width:100%;max-width:340px;text-align:center">
    <div style="font-size:44px">🦅</div>
    <div style="font-size:21px;font-weight:900;margin-top:4px">Die Kabine</div>
    <div style="font-size:13.5px;opacity:.85;line-height:1.6;margin:8px 0 14px">Deine Eltern zeigen dir einen Code mit sechs Zahlen. Tippe ihn hier ein.</div>
    <div id="kg-dots" style="display:flex;gap:10px;justify-content:center;margin-bottom:6px"></div>
    <div id="kg-err" style="min-height:36px;font-size:12.5px;color:#fca5a5;font-weight:700;margin-bottom:8px;line-height:1.5">${fehler?esc(fehler):""}</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
      ${[1,2,3,4,5,6,7,8,9].map(taste).join("")}
      <button onclick="kgTip('del')" aria-label="Löschen" style="min-height:64px;border:none;border-radius:16px;background:rgba(255,255,255,.08);color:#fff;font-size:22px;cursor:pointer">⌫</button>
      ${taste(0)}
      <span></span>
    </div>
  </div>`;
  document.body.appendChild(m);
  kgDots();
}
function kgDots(){
  const d=document.getElementById("kg-dots"); if(!d)return;
  d.innerHTML=[0,1,2,3,4,5].map(i=>`<span style="width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.5);background:${i<_kgCode.length?"#fff":"transparent"}"></span>`).join("");
}
async function kgTip(t){
  const err=document.getElementById("kg-err"); if(err&&t!=="del")err.textContent="";
  if(t==="del"){ _kgCode=_kgCode.slice(0,-1); kgDots(); return; }
  if(_kgCode.length>=6)return;
  _kgCode+=String(t);
  kgDots();
  try{ navigator.vibrate&&navigator.vibrate(12); }catch(e){}
  if(_kgCode.length<6)return;
  await kgEinloesen(_kgCode);
}

async function kgEinloesen(code){
  const err=document.getElementById("kg-err");
  if(err)err.innerHTML='<span style="color:#e2e8f0">Einen Moment …</span>';
  const t=await kgAnmelden();
  if(!t){ _kgCode=""; kgDots(); if(err)err.textContent="Die Kabine erreicht das Internet gerade nicht. Versuch es gleich noch einmal."; return; }
  let antwort=null;
  try{
    const r=await fetch(`${SB_URL}/functions/v1/kind-kopplung`,{method:"POST",
      headers:{apikey:SB_KEY,Authorization:"Bearer "+t.access_token,"Content-Type":"application/json"},
      body:JSON.stringify({code})});
    antwort=await r.json().catch(()=>null);
  }catch(e){}
  if(antwort&&antwort.ok){
    _kgCode="";
    kgKabine(antwort);
    return;
  }
  _kgCode=""; kgDots();
  if(err)err.textContent=(antwort&&antwort.fehler)?antwort.fehler:"Das hat nicht geklappt. Frag deine Eltern nach einem neuen Code.";
}

/* ═══ Kinder-App: Gerät koppeln und Appzeit einstellen (v591) ═══════════════════
   Auftragspaket doku/auftrag-kinder-app/, Schritt 6. Die Karte gehört den ELTERN, auch
   wenn sie hier im Kinder-Modul steht: sie ist das Gegenstück zur Kabine und teilt sich
   deren Daten.

   Die Kopplung läuft über einen sechsstelligen Code, von dem hier nur der SHA-256 in die
   Datenbank geht (derselbe hashPin wie beim Kabinen-Code). Der Code selbst steht auf dem
   Bildschirm der Eltern und sonst nirgends – auch nicht im Zwischenspeicher. Einlösen
   kann ihn nur die Edge Function kind-kopplung; sie prüft Ablauf, Verbrauch und Anzahl
   der Fehlversuche.

   Die Appzeit ist ein TAGESBUDGET am Gerät, kein Zähler in der App: gezählt wird auf dem
   Server (kind_tick), damit ein Neustart nichts zurückdreht. Deshalb wirkt eine Änderung
   sofort, auch mitten in einer laufenden Kabinen-Stunde. */
const KA_GUELTIG_MIN = 15;          // so lange gilt ein Kopplungscode
const KA_LIMIT_MAX   = 180;
let _kaDaten = null;                // {konten:[], sitzungen:{uid:minuten}}
let _kaCodeUhr = null;

function kaHeute(){ return isoLokal(); }
function kaKids(){ return (window._elternKids||[]).filter(k=>k&&k.spieler_id); }

async function kinderAppOpen(){
  if(typeof nutzungLog==="function")nutzungLog("kinderapp","open");
  document.getElementById("ka-modal")?.remove();
  const m=document.createElement("div"); m.id="ka-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Kinder-App");
  m.style.cssText="position:fixed;inset:0;background:var(--bg,#f1f5f9);overflow-y:auto";
  m.style.zIndex=(typeof zOben==="function")?zOben():10040;   // ueber allem, was gerade offen ist
  m.innerHTML=`<div style="max-width:560px;margin:0 auto;padding:12px 16px 40px">
    <div style="display:flex;align-items:center;gap:10px;position:sticky;top:0;background:var(--bg,#f1f5f9);padding:8px 0 10px;z-index:1">
      <button class="btn" onclick="kinderAppClose()" aria-label="Zurück" style="width:44px;height:44px;font-size:20px;min-width:44px;justify-content:center">←</button>
      <div style="font-size:17px;font-weight:800">📱 Kinder-App</div>
    </div>
    <div style="background:var(--surface);border:var(--border);border-radius:14px;padding:13px;font-size:13px;line-height:1.6;color:var(--text2);margin-bottom:12px">
      Dein Kind kann die Kabine auf einem <b>eigenen Gerät</b> installieren. Dafür bekommt es
      ein Konto <b>ohne Namen und ohne E-Mail</b>, das du hier an dein Kind bindest und
      jederzeit wieder trennst. Wie lange es täglich darf, stellst du ebenfalls hier ein.
    </div>
    <div id="ka-body"></div>
  </div>`;
  /* Fokus-Trap und Fokus-Sprung erledigt core.js fuer jedes role="dialog" von selbst. */
  document.body.appendChild(m);
  await kinderAppLaden();
}
function kinderAppClose(){
  clearInterval(_kaCodeUhr); _kaCodeUhr=null;
  document.getElementById("ka-modal")?.remove();
}

async function kinderAppLaden(){
  const b=document.getElementById("ka-body"); if(!b)return;
  b.innerHTML=`<div style="text-align:center;padding:36px;color:var(--text3);font-size:13px">Lädt …</div>`;
  const kids=kaKids();
  if(!kids.length){ b.innerHTML=kaKarte(`<div style="font-size:13px;color:var(--text2)">Für diese Adresse ist noch kein Kind hinterlegt. Sag deinem Trainer Bescheid, dann richtet er das ein.</div>`); return; }
  const ids=kids.map(k=>k.spieler_id).join(",");
  let konten=[], sitzungen={};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_konto?select=uid,spieler_id,geraet,tageslimit_min,aktiv,gekoppelt_am&spieler_id=in.(${ids})&order=gekoppelt_am.asc`,{headers:sbAuthHeaders()});
    if(r.ok)konten=await r.json();
  }catch(e){}
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_sitzung?select=uid,minuten&datum=eq.${kaHeute()}`,{headers:sbAuthHeaders()});
    if(r.ok)(await r.json()).forEach(z=>{sitzungen[z.uid]=z.minuten;});
  }catch(e){}
  _kaDaten={konten,sitzungen};
  b.innerHTML=kids.map(k=>kaKindBlock(k,konten.filter(x=>x.spieler_id===k.spieler_id&&x.aktiv),sitzungen)).join("");
}

function kaKarte(inner,extra){ return `<div style="background:var(--surface);border:var(--border);border-radius:16px;padding:14px;margin-bottom:12px;${extra||""}">${inner}</div>`; }

function kaKindBlock(k,geraete,sitzungen){
  const kd=k.kader||{}, name=esc(kd.name||"Kind"), sid=k.spieler_id;
  const liste=geraete.length ? geraete.map(g=>kaGeraetZeile(g,sitzungen[g.uid]||0)).join("")
    : `<div style="font-size:13px;color:var(--text3);padding:8px 0 12px">Noch kein Gerät gekoppelt.</div>`;
  return kaKarte(`
    <div style="font-size:15px;font-weight:800;color:var(--text);margin-bottom:8px">${name}${kd.nr!=null?` <span style="font-weight:600;color:var(--text3)">#${kd.nr}</span>`:""}</div>
    ${liste}
    <div id="ka-code-${sid}"></div>
    <button class="btn" onclick="kinderAppCode(${sid})" style="width:100%;min-height:48px;margin-top:6px;font-size:14px;justify-content:center">📱 Neues Gerät koppeln</button>`);
}

function kaGeraetZeile(g,heute){
  const limit=g.tageslimit_min||0, rest=Math.max(0,limit-heute);
  const gesperrt=limit===0;
  const farbe=gesperrt?"#64748b":(rest<=0?"#b45309":"#15803d");
  const wort=gesperrt?"gesperrt":(rest<=0?"für heute aufgebraucht":`noch ${rest} Min. heute`);
  return `<div style="border:var(--border);border-radius:12px;padding:12px;margin-bottom:10px">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <span style="font-size:13.5px;font-weight:700;color:var(--text)">${esc(g.geraet||"Gerät des Kindes")}</span>
      <span style="font-size:11.5px;font-weight:700;color:${farbe};border:1px solid ${farbe};border-radius:999px;padding:2px 8px">${wort}</span>
    </div>
    <div style="font-size:11.5px;color:var(--text3);margin:3px 0 10px">gekoppelt am ${kaDatum(g.gekoppelt_am)} · heute ${heute} von ${limit} Min. genutzt</div>
    <label style="display:block;font-size:12.5px;font-weight:700;color:var(--text2)">Appzeit pro Tag: <span id="ka-lbl-${g.uid}">${limit} Minuten</span>
      <input type="range" min="0" max="${KA_LIMIT_MAX}" step="15" value="${limit}" aria-label="Appzeit pro Tag in Minuten"
             oninput="document.getElementById('ka-lbl-${g.uid}').textContent=this.value+' Minuten'"
             onchange="kinderAppLimit('${g.uid}',this.value)"
             style="width:100%;min-height:44px;margin-top:4px;accent-color:#7c3aed"></label>
    <div style="font-size:11.5px;color:var(--text3);margin-bottom:10px">0 Minuten heißt: die Kabine bleibt auf diesem Gerät zu.</div>
    <button class="btn btn-d" onclick="kinderAppTrennenFragen('${g.uid}')" style="width:100%;min-height:44px;font-size:13px;justify-content:center">Gerät trennen</button>
  </div>`;
}
function kaDatum(s){ if(!s)return "–"; const d=new Date(s); return isNaN(d)?"–":d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"}); }

/* Sechs Ziffern aus dem Zufallsgenerator des Browsers, nicht aus Math.random: der Code
   ist der einzige Schutz davor, dass ein fremdes Gerät sich an ein Kind hängt. */
function kaCodeNeu(){
  const a=new Uint32Array(1); crypto.getRandomValues(a);
  return String(a[0]%1000000).padStart(6,"0");
}
async function kinderAppCode(sid){
  const ziel=document.getElementById("ka-code-"+sid); if(!ziel)return;
  const uid=(typeof sbUid==="function")?sbUid():null;
  const code=kaCodeNeu();
  let hash; try{ hash=await hashPin(code); }
  catch(e){ toast("Der Code lässt sich gerade nicht erzeugen. Bitte die Seite neu laden.","err"); return; }
  const bis=new Date(Date.now()+KA_GUELTIG_MIN*60000).toISOString();
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_kopplung`,{method:"POST",
      headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},
      body:JSON.stringify({spieler_id:sid,code_hash:hash,erstellt_von:uid,gueltig_bis:bis})});
    if(!r.ok){ toast(sbDeniedMsg(r,"Der Code konnte nicht erzeugt werden."),"err"); return; }
  }catch(e){ toast("Ohne Netz lässt sich kein Code erzeugen.","err"); return; }
  const ende=Date.now()+KA_GUELTIG_MIN*60000;
  ziel.innerHTML=`<div style="border:2px dashed var(--purple-text);border-radius:14px;padding:14px;text-align:center;margin:4px 0 10px;background:var(--purple-bg)">
    <div style="font-size:12px;font-weight:700;color:var(--purple-text)">Code für das Gerät des Kindes</div>
    <div style="font-size:34px;font-weight:900;letter-spacing:6px;color:var(--text);margin:6px 0">${code}</div>
    <div id="ka-uhr-${sid}" style="font-size:12px;color:var(--text3)"></div>
    <div style="font-size:12.5px;color:var(--text2);line-height:1.6;margin-top:8px">Auf dem Gerät des Kindes die Kabine öffnen und diesen Code eingeben.</div>
  </div>
  ${kaLinkBlock(sid)}`;
  kaLinkQr(sid);
  clearInterval(_kaCodeUhr);
  const tick=()=>{
    const el=document.getElementById("ka-uhr-"+sid); if(!el){clearInterval(_kaCodeUhr);return;}
    const s=Math.max(0,Math.round((ende-Date.now())/1000));
    el.textContent=s>0?`gültig noch ${Math.floor(s/60)}:${String(s%60).padStart(2,"0")} Minuten`:"abgelaufen – erzeuge einen neuen Code";
    if(s<=0)clearInterval(_kaCodeUhr);
  };
  tick(); _kaCodeUhr=setInterval(tick,1000);
}

/* v650 – PO: „Ich bekomme einen Code angezeigt, aber die URL ist nicht dabei … über einen
   WhatsApp-Link direkt schicken oder kopieren.“ Kachel: NUR der Link. Der Code bleibt auf dem
   Bildschirm der Eltern (siehe oben: er ist der einzige Schutz gegen ein fremdes Gerät) –
   in der Nachricht stünde er im Chatverlauf, weitergeleitet oder auf dem Familien-Tablet.
   Der QR-Code ist der schnellste Weg, wenn das Gerät des Kindes daneben liegt: Kamera drauf,
   Kabine öffnet sich, Code eintippen. Kein Kindername in der Nachricht. */
function kaKinderUrl(){ return ((typeof appRoot==="function")?appRoot():location.origin+"/")+"kinder/"; }
function kaNachricht(){
  return "🦅 Die Kabine der U9 für dein Gerät: "+kaKinderUrl()
    +"\nIm Browser öffnen (Safari oder Chrome), „Zum Home-Bildschirm“ wählen – den Code mit sechs Zahlen zeige ich dir dann.";
}
function kaLinkBlock(sid){
  const url=kaKinderUrl();
  return `<div style="border:var(--border);border-radius:14px;padding:12px;margin:0 0 10px;text-align:center">
    <div style="font-size:12px;font-weight:700;color:var(--text2)">Kabine auf das Gerät des Kindes holen</div>
    <div id="ka-qr-${sid}" data-url="${esc(url)}" style="width:168px;max-width:100%;margin:8px auto" aria-label="QR-Code zur Kinder-App"></div>
    <div style="font-size:12px;color:var(--text3);line-height:1.5;margin-bottom:8px">Mit der Kamera des Kindergeräts scannen – oder den Link schicken. Der Code oben steht nicht darin.</div>
    <div id="ka-link-${sid}" style="font-size:12.5px;color:var(--text);word-break:break-all;user-select:all;margin-bottom:8px">${esc(url)}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <a href="https://wa.me/?text=${encodeURIComponent(kaNachricht())}" target="_blank" rel="noopener noreferrer"
         style="display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:12px;background:#15803d;color:#fff;font-weight:800;font-size:14px;text-decoration:none">💬 WhatsApp</a>
      <button class="btn" onclick="kaLinkKopieren(${sid})" style="min-height:48px;font-size:14px;justify-content:center">🔗 Link kopieren</button>
    </div>
  </div>`;
}
function kaLinkQr(sid){
  const el=document.getElementById("ka-qr-"+sid); if(!el||typeof qrSvg!=="function")return;
  qrSvg(el.dataset.url,4).then(svg=>{ if(el.isConnected)el.innerHTML=svg; }).catch(()=>{ el.remove(); });
}
async function kaLinkKopieren(sid){
  const text=kaNachricht();
  try{ await navigator.clipboard.writeText(text); toast("Link kopiert ✓"); return; }
  catch(e){}
  /* Ohne Zwischenablage-Recht (ältere Browser, eingebettete Ansichten): den Link markieren,
     dann reicht ein langer Druck auf „Kopieren“. */
  const el=document.getElementById("ka-link-"+sid);
  if(el){ const r=document.createRange(); r.selectNodeContents(el); const s=getSelection(); s.removeAllRanges(); s.addRange(r); }
  toast("Link markiert – jetzt „Kopieren“ wählen");
}
async function kinderAppLimit(uid,wert){
  const min=Math.max(0,Math.min(KA_LIMIT_MAX,parseInt(wert,10)||0));
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_konto?uid=eq.${encodeURIComponent(uid)}`,{method:"PATCH",
      headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify({tageslimit_min:min})});
    if(!r.ok){ toast(sbDeniedMsg(r,"Die Appzeit konnte nicht gespeichert werden."),"err"); return; }
  }catch(e){ toast("Ohne Netz lässt sich die Appzeit nicht ändern.","err"); return; }
  toast(min===0?"Kabine auf diesem Gerät gesperrt ✓":`Appzeit auf ${min} Minuten gesetzt ✓`);
  kinderAppLaden();
}

/* Eigenes Fenster statt confirm(): Systemdialoge sind im Eltern- und Kinderbereich
   ausgeschlossen (CLAUDE.md). */
function kinderAppTrennenFragen(uid){
  document.getElementById("ka-frage")?.remove();
  const m=document.createElement("div"); m.id="ka-frage";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Gerät trennen");
  m.style.cssText="position:fixed;inset:0;background:rgba(8,15,35,.6);display:flex;align-items:center;justify-content:center;padding:16px";
  m.style.zIndex=(typeof zOben==="function")?zOben():10060;
  m.innerHTML=`<div style="background:var(--surface);border-radius:16px;padding:18px;max-width:340px;width:100%">
    <div style="font-size:15px;font-weight:800;color:var(--text)">Gerät trennen?</div>
    <div style="font-size:13px;color:var(--text2);line-height:1.6;margin:8px 0 14px">Die Kabine geht auf diesem Gerät sofort zu. Zum Wiederverbinden brauchst du einen neuen Code.</div>
    <button class="btn btn-d" onclick="kinderAppTrennen('${uid}')" style="width:100%;min-height:48px;font-size:14px;justify-content:center">Trennen</button>
    <button class="btn" onclick="document.getElementById('ka-frage').remove()" style="width:100%;min-height:44px;margin-top:8px;font-size:13.5px;justify-content:center">Abbrechen</button>
  </div>`;
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  document.body.appendChild(m);
}
async function kinderAppTrennen(uid){
  document.getElementById("ka-frage")?.remove();
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_konto?uid=eq.${encodeURIComponent(uid)}`,{method:"PATCH",
      headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify({aktiv:false})});
    if(!r.ok){ toast(sbDeniedMsg(r,"Das Gerät konnte nicht getrennt werden."),"err"); return; }
  }catch(e){ toast("Ohne Netz lässt sich das Gerät nicht trennen.","err"); return; }
  toast("Gerät getrennt ✓");
  kinderAppLaden();
}

/* Der Kader kommt ausschliesslich aus der Datenbank (loadKader in views.js, Welle 1).
   Bis v449 stand hier eine feste Liste mit echten Vornamen als Startwert – in einem
   oeffentlichen Repo. Die Liste wurde beim Laden ohnehin komplett ersetzt. */

// D2: Trainerliste speist Select + beide Checkbox-Leisten.
// TRAINER steht seit v386 in data.js (Welle 1) – hier NICHT erneut definieren,
// ein globaler Name darf nicht in beiden Wellen leben.
/* ── v744 (PO 04.10., Entwurf A/B/C freigegeben): Sonderkarten ────────────────────────────────────────────
   Spieltag (automatisch bei „dabei“), Kapitän (automatisch mit der Binde), Moment (vergibt der Trainer).
   Sehen: seit v745 alle Team-Konten (Team-Galerie); Fotos fremder Kinder nur mit Freigabe (sonderkarten_kind).
   Kein Ergebnis, keine Tore, keine Rangliste: die Kapitänskarte sagt, was ein Kapitän bei uns tut. */
const SK_ART={
  spieltag:{a:"#1e3a8a",b:"#0ea5e9",tag:"SPIELTAG"},
  kapitaen:{a:"#78350f",b:"#f59e0b",tag:"KAPITÄN"},
  moment:{a:"#065f46",b:"#10b981",tag:"MOMENT"},
  weihnachtsfeier:{a:"#0b3d22",b:"#166534",tag:"WEIHNACHTSFEIER 2026"},   // v1005
  skill:{a:"#1e1b4b",b:"#0b1026",tag:"SKILL-KARTE"}   // v1044: je abgenommenem Skill des Monats
};
/* v1044 (Charles 18.12.2026: „eine spezielle Spieler-Sammelkarte als Cruyff-Karte. Die muss ganz speziell besonders sein … sich
   irgendwie auf den Cruyff-Turn beziehen“): Satz und drei Schritte je Skill; ohne Eintrag der Titel und ein allgemeiner Satz. */
const SK_SKILL={
  ab2_cruyff:{tag:"CRUYFF-KARTE",satz:"Antäuschen, Ball hinters Standbein – und weg!",schritte:["Schuss\ntäuschen","Ball hinters\nStandbein","Drehen\nund weg"],bahn:"dreh"},
  ab2_uebersteiger:{tag:"ÜBERSTEIGER-KARTE",satz:"Über den Ball steigen – und mit dem anderen Fuß weg!",schritte:["Fuß über\nden Ball","Gewicht\nverlagern","Andere Seite\nund weg"],bahn:"haken"}
};
const SK_KAPITAEN_TEXT="Kapitäne begrüßen den Gegner, sagen „Gut gespielt“ und trösten, wenn’s nicht klappt.";
const SK_MOMENTE=["Erster Spieltag im Adler-Trikot","Zurück nach Verletzung","Erstes Mal im Tor","Großer Teamgeist","Mutig ausprobiert"];
const SK_FORM={"4+1":"4+1","3+1":"3+1","5+1":"5+1",funino:"FUNiño"};
function skDatum(iso,lang){ if(!iso)return ""; const d=new Date(iso+"T12:00:00"); const t=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  return (lang?t+" ":"")+String(iso).slice(8,10)+"."+String(iso).slice(5,7)+"."; }
function skTexte(c){
  const formen=String(c.spielform||"").split(",").map(x=>SK_FORM[x.trim()]||x.trim()).filter(Boolean).join(" & ");
  if(c.art==="spieltag")return {tag:"SPIELTAG · "+skDatum(c.datum,true).toUpperCase(), zeile:"⚽ "+[c.titel,c.ort,c.team?"Adler "+c.team:""].filter(Boolean).join(" · "),
    box:c.satz?"„"+c.satz+"“ – Trainer":"", chips:[formen].filter(Boolean), stempel:"DABEI"};
  if(c.art==="kapitaen")return {tag:"KAPITÄN", zeile:"🦅 Kapitän von Adler "+(c.team||1)+" · "+skDatum(c.datum,true), box:SK_KAPITAEN_TEXT,
    chips:[(c.mal||1)+". Mal Kapitän"], binde:true};
  if(c.art==="weihnachtsfeier")return {tag:"WEIHNACHTSFEIER 2026", zeile:"🎄 Ein Geschenk vom Adler-Team", box:"", chips:[], weihnacht:true};
  if(c.art==="skill"){ const k=SK_SKILL[c.abzeichen]||{};
    return {tag:k.tag||"SKILL-KARTE", zeile:"„"+(k.satz||((c.titel||"Skill des Monats")+" – geschafft!"))+"“", box:"Abgenommen beim Training am "+skDatum(c.datum,false)+String(c.datum||"").slice(0,4),
      chips:[], skill:k, skillTitel:c.titel||""}; }
  return {tag:"MOMENT", zeile:"🎉 "+(c.titel||""), box:c.satz||"", chips:[skDatum(c.datum,true)]};
}
function _skRR(ctx,x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
function _skZeilen(ctx,text,maxW){ const w=String(text||"").split(/\s+/), z=[]; let a="";
  w.forEach(x=>{ const t=a?a+" "+x:x; if(ctx.measureText(t).width>maxW&&a){ z.push(a); a=x; } else a=t; }); if(a)z.push(a); return z; }
/* Zeichnet eine Sonderkarte (520 × 800) – im Streifen klein, im großen Fenster und beim Speichern dieselbe Grafik */
function sonderkarteDraw(ctx,W,H,c,img){
  const f=W/260, th=SK_ART[c.art]||SK_ART.moment, t=skTexte(c), P=14*f;
  ctx.clearRect(0,0,W,H);
  if(c.art==="skill"){ _skSkillDraw(ctx,W,H,c,img,t); return; }
  if(c._karte){   // v1014: die persönliche Karte aus dem Weihnachtsvideo – ganz, auf die Kartengröße eingepasst
    const k=c._karte, iw=k.width||k.naturalWidth, ih=k.height||k.naturalHeight, s=Math.max(W/iw,H/ih);
    ctx.save(); _skRR(ctx,0,0,W,H,18*f); ctx.clip(); ctx.fillStyle="#0b1d3a"; ctx.fillRect(0,0,W,H);
    ctx.drawImage(k,(W-iw*s)/2,(H-ih*s)/2,iw*s,ih*s); ctx.restore(); return;
  }
  const g=ctx.createLinearGradient(0,0,W*0.6,H); g.addColorStop(0,th.a); g.addColorStop(1,th.b);
  _skRR(ctx,0,0,W,H,18*f); ctx.fillStyle=g; ctx.fill(); ctx.save(); _skRR(ctx,0,0,W,H,18*f); ctx.clip();
  // Kopf
  ctx.font=`900 ${10*f}px system-ui,sans-serif`; const tw=ctx.measureText(t.tag).width+16*f;
  _skRR(ctx,P,12*f,tw,20*f,10*f); ctx.fillStyle="rgba(255,255,255,.18)"; ctx.fill();
  ctx.fillStyle="#fff"; ctx.textBaseline="middle"; ctx.fillText(t.tag,P+8*f,22*f);
  ctx.font=`900 ${28*f}px system-ui,sans-serif`; ctx.textAlign="right"; ctx.fillText(c.nr!=null?"#"+c.nr:"",W-P,24*f); ctx.textAlign="left";
  // Foto
  const fy=46*f, fh=178*f, fw=W-2*P;
  ctx.save(); _skRR(ctx,P,fy,fw,fh,12*f); ctx.clip();
  if(img){ const iw=img.width||img.naturalWidth, ih=img.height||img.naturalHeight, s=Math.max(fw/iw,fh/ih);
    ctx.drawImage(img,P+(fw-iw*s)/2,fy+_skBildOben(fh,ih*s),iw*s,ih*s); }
  else { const pg=ctx.createLinearGradient(0,fy,0,fy+fh); pg.addColorStop(0,"#cbd5e1"); pg.addColorStop(1,"#94a3b8"); ctx.fillStyle=pg; ctx.fillRect(P,fy,fw,fh);
    ctx.fillStyle="rgba(71,85,105,.75)"; ctx.beginPath(); ctx.arc(W/2,fy+70*f,30*f,0,Math.PI*2); ctx.fill(); _skRR(ctx,W/2-55*f,fy+108*f,110*f,90*f,40*f); ctx.fill(); }
  ctx.restore();
  if(t.stempel){ ctx.save(); ctx.translate(W-P-48*f,fy+fh-22*f); ctx.rotate(-0.21); ctx.font=`900 ${16*f}px system-ui,sans-serif`;
    const sw=ctx.measureText(t.stempel).width+18*f; _skRR(ctx,-sw/2,-14*f,sw,28*f,8*f); ctx.fillStyle="rgba(0,0,0,.35)"; ctx.fill();
    ctx.lineWidth=3*f; ctx.strokeStyle="#fff"; ctx.stroke(); ctx.fillStyle="#fff"; ctx.textAlign="center"; ctx.fillText(t.stempel,0,1*f); ctx.restore(); ctx.textAlign="left"; }
  if(t.binde){ const bx=W-P-22*f, by=fy+fh; ctx.beginPath(); ctx.arc(bx,by,29*f,0,Math.PI*2); ctx.fillStyle="#fcd34d"; ctx.fill(); ctx.lineWidth=4*f; ctx.strokeStyle="#fff"; ctx.stroke();
    ctx.fillStyle="#78350f"; ctx.font=`900 ${30*f}px system-ui,sans-serif`; ctx.textAlign="center"; ctx.fillText("C",bx,by+1*f); ctx.textAlign="left"; }
  // Name, Zeile, Kasten
  let y=fy+fh+22*f; ctx.fillStyle="#fff"; ctx.font=`900 ${22*f}px system-ui,sans-serif`; ctx.fillText(c.name||"",P,y);
  y+=24*f; ctx.font=`500 ${12*f}px system-ui,sans-serif`; _skZeilen(ctx,t.zeile,fw).slice(0,2).forEach(z=>{ ctx.fillText(z,P,y); y+=16*f; });
  if(t.box){ ctx.font=`italic 500 ${11.5*f}px system-ui,sans-serif`; const zz=_skZeilen(ctx,t.box,fw-16*f).slice(0,4), bh=zz.length*15*f+12*f;
    _skRR(ctx,P,y,fw,bh,8*f); ctx.fillStyle="rgba(0,0,0,.2)"; ctx.fill(); ctx.fillStyle="#fff"; zz.forEach((z,i)=>ctx.fillText(z,P+8*f,y+13*f+i*15*f)); }
  // Chips unten
  let cx=P; ctx.font=`800 ${11*f}px system-ui,sans-serif`;
  (t.chips||[]).forEach(ch=>{ const cw=ctx.measureText(ch).width+16*f; _skRR(ctx,cx,H-36*f,cw,22*f,11*f); ctx.fillStyle="rgba(255,255,255,.22)"; ctx.fill(); ctx.fillStyle="#fff"; ctx.fillText(ch,cx+8*f,H-25*f); cx+=cw+6*f; });
  if(t.weihnacht){   // v1005: goldene Linie und drei ruhige Schneeflocken
    _skRR(ctx,5*f,5*f,W-10*f,H-10*f,14*f); ctx.lineWidth=2.5*f; ctx.strokeStyle="#e8c25a"; ctx.stroke();
    ctx.fillStyle="rgba(255,255,255,.85)"; ctx.font=`${14*f}px system-ui,sans-serif`; ctx.textAlign="center";
    [[P+4*f,H-48*f],[W-P-4*f,H-48*f],[W/2,H-22*f]].forEach(([x,y])=>ctx.fillText("❄",x,y)); ctx.textAlign="left"; }
  ctx.restore();
}
/* v1044: Skill-Karte – dunkler Grund, Goldrand, Regenbogen-Schimmer, die Bewegung des Skills als goldene Ball-Spur im Bild */
/* v1046 · Charles 19.12.: Hochformat nicht mittig, sondern oben ansetzen – das Gesicht steht fast immer im oberen Drittel. */
function _skBildOben(fh,bh){ return bh>fh?(fh-bh)*0.18:(fh-bh)/2; }
function _skSkillDraw(ctx,W,H,c,img,t){
  const f=W/260, P=14*f, k=t.skill||{};
  const g=ctx.createRadialGradient(W/2,H*0.38,10*f,W/2,H*0.45,H*0.75); g.addColorStop(0,"#2e1065"); g.addColorStop(0.55,"#1e1b4b"); g.addColorStop(1,"#0b1026");
  _skRR(ctx,0,0,W,H,18*f); ctx.fillStyle=g; ctx.fill(); ctx.save(); _skRR(ctx,0,0,W,H,18*f); ctx.clip();
  const fo=ctx.createLinearGradient(0,H*0.15,W,H*0.85);   // Folie (fest; in der Großansicht wandert eine zweite darüber)
  [["rgba(255,0,170,0)",0.25],["rgba(255,0,170,.16)",0.38],["rgba(0,220,255,.18)",0.48],["rgba(255,240,0,.15)",0.58],["rgba(255,240,0,0)",0.7]].forEach(([c2,o])=>fo.addColorStop(o,c2));
  ctx.fillStyle=fo; ctx.fillRect(0,0,W,H);
  ctx.font=`900 ${10*f}px system-ui,sans-serif`; const tw=ctx.measureText(t.tag).width+16*f;
  const gg=ctx.createLinearGradient(P,0,P+tw,0); gg.addColorStop(0,"#f5c542"); gg.addColorStop(1,"#fff3b0");
  _skRR(ctx,P,12*f,tw,20*f,10*f); ctx.fillStyle=gg; ctx.fill(); ctx.fillStyle="#3b2a00"; ctx.textBaseline="middle"; ctx.fillText(t.tag,P+8*f,22.5*f);
  ctx.font=`900 ${26*f}px system-ui,sans-serif`; ctx.textAlign="right"; ctx.fillStyle="#f5c542"; ctx.fillText(c.nr!=null?"#"+c.nr:"",W-P,23*f); ctx.textAlign="left";
  const fy=42*f, fh=160*f, fw=W-2*P;
  ctx.save(); _skRR(ctx,P,fy,fw,fh,12*f); ctx.clip();
  if(img){ const iw=img.width||img.naturalWidth, ih=img.height||img.naturalHeight, s=Math.max(fw/iw,fh/ih); ctx.drawImage(img,P+(fw-iw*s)/2,fy+_skBildOben(fh,ih*s),iw*s,ih*s); }
  else { ctx.fillStyle="#334155"; ctx.fillRect(P,fy,fw,fh); ctx.fillStyle="#64748b"; ctx.beginPath(); ctx.arc(W/2,fy+62*f,26*f,0,Math.PI*2); ctx.fill(); _skRR(ctx,W/2-45*f,fy+94*f,90*f,80*f,38*f); ctx.fill(); }
  ctx.fillStyle="rgba(11,16,38,.25)"; ctx.fillRect(P,fy,fw,fh);
  // Ball-Spur: Dreh-Bogen (Cruyff) oder Haken (Übersteiger)
  ctx.setLineDash([6*f,6*f]); ctx.lineWidth=4*f; ctx.strokeStyle="#f5c542"; ctx.beginPath();
  const x0=P+22*f, y0=fy+fh-20*f, x1=W-P-30*f, y1=fy+fh-40*f;
  if(k.bahn==="haken"){ ctx.moveTo(x0,y0); ctx.lineTo(W/2,fy+fh-70*f); ctx.lineTo(x1,y0-10*f); }
  else { ctx.moveTo(x0,y0); ctx.bezierCurveTo(x0+30*f,fy+10*f,x1-20*f,fy+10*f,x1,y1); }
  ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle="#f5c542"; ctx.beginPath(); ctx.moveTo(x1+8*f,y1+4*f); ctx.lineTo(x1-8*f,y1+2*f); ctx.lineTo(x1-1*f,y1-11*f); ctx.closePath(); ctx.fill();
  ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(x0,y0,8*f,0,Math.PI*2); ctx.fill();
  ctx.restore();
  let y=fy+fh+24*f; ctx.fillStyle="#fff"; ctx.font=`900 ${22*f}px system-ui,sans-serif`; ctx.fillText(c.name||"",P,y);
  y+=22*f; ctx.font=`italic 600 ${11.5*f}px system-ui,sans-serif`; _skZeilen(ctx,t.zeile,fw).slice(0,2).forEach(z=>{ ctx.fillText(z,P,y); y+=15*f; });
  ctx.font=`500 ${10.5*f}px system-ui,sans-serif`; ctx.fillStyle="rgba(255,255,255,.85)"; ctx.fillText(t.box,P,y); y+=12*f;
  const sch=(k.schritte||[]).slice(0,3);
  if(sch.length){ const bw=(fw-2*6*f)/3, by=y; ctx.font=`700 ${9.5*f}px system-ui,sans-serif`; ctx.textAlign="center";
    sch.forEach((txt,i)=>{ const bx=P+i*(bw+6*f); _skRR(ctx,bx,by,bw,44*f,8*f); ctx.fillStyle="rgba(255,255,255,.12)"; ctx.fill(); ctx.fillStyle="#f5c542"; ctx.fillText(String(i+1),bx+bw/2,by+10*f);
      ctx.fillStyle="#fff"; String(txt).split("\n").forEach((z,j)=>ctx.fillText(z,bx+bw/2,by+23*f+j*11*f)); });
    ctx.textAlign="left"; }
  else if(t.skillTitel){ ctx.font=`800 ${12*f}px system-ui,sans-serif`; ctx.fillStyle="#f5c542"; ctx.fillText("⭐ "+t.skillTitel,P,y+14*f); }
  ctx.font=`900 ${9.5*f}px system-ui,sans-serif`; ctx.fillStyle="#f5c542"; ctx.fillText("⭐ SKILL DES MONATS · SV ADLER DELLBRÜCK",P,H-14*f);
  ctx.restore();
  _skRR(ctx,2*f,2*f,W-4*f,H-4*f,17*f); ctx.lineWidth=3.5*f; const rg=ctx.createLinearGradient(0,0,W,H); rg.addColorStop(0,"#f5c542"); rg.addColorStop(0.5,"#fff3b0"); rg.addColorStop(1,"#d97706");
  ctx.strokeStyle=rg; ctx.stroke();
}
async function sonderkartenLaden(sid){
  try{ const r=await fetch(`${SB_URL}/rest/v1/rpc/sonderkarten_kind`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler:Number(sid)})});
    const v=r.ok?await r.json():null; return Array.isArray(v)?v.map(x=>(x&&x.spieler_id==null)?{...x,spieler_id:Number(sid)}:x):null; }catch(e){ return null; }   // v1014: spieler_id für die Weihnachtskarte
}
function _skCanvas(c,breite){
  const cv=document.createElement("canvas"); cv.width=520; cv.height=800; const ctx=cv.getContext("2d");
  sonderkarteDraw(ctx,520,800,c,null);
  cv.style.cssText=`width:${breite}px;height:${Math.round(breite*800/520)}px;border-radius:${Math.round(breite/14)}px;display:block`;
  cv.setAttribute("role","img"); cv.setAttribute("aria-label",(SK_ART[c.art]?{spieltag:"Spieltagskarte",kapitaen:"Kapitänskarte",moment:"Momentkarte",weihnachtsfeier:"Weihnachtskarte",skill:(c.titel||"Skill")+"-Karte"}[c.art]:"Sonderkarte")+" vom "+skDatum(c.datum,false));
  if(c.foto_path&&typeof fotoLoadImage==="function")fotoLoadImage(c.foto_path).then(img=>{ if(img){ c._img=img; sonderkarteDraw(ctx,520,800,c,img); } }).catch(()=>{});
  /* v1014 (Charles 07.12.2026: „die Kinderkarte aus dem Weihnachtsvideo in die Kabine als Sonderkarte“): Liegt die Karte des
     Kindes unter <id>/album/weihnachtskarte-<Jahr>.jpg, ersetzt sie die allgemeine Weihnachtsgrafik. Lesen dürfen sie nur das
     Kind, seine Eltern und die Trainer (Speicherregel) – in der Team-Galerie anderer Familien bleibt die allgemeine Karte. */
  if(c.art==="weihnachtsfeier"&&c.spieler_id!=null&&typeof fotoLoadImage==="function"){
    if(c._karte)sonderkarteDraw(ctx,520,800,c,c._img||null);
    else fotoLoadImage(`${Number(c.spieler_id)}/album/weihnachtskarte-${String(c.datum||"").slice(0,4)}.jpg`).then(img=>{ if(img){ c._karte=img; sonderkarteDraw(ctx,520,800,c,c._img||null); } }).catch(()=>{});
  }
  return cv;
}
/* Streifen unter der eigenen Adler-Karte (Eltern-Portal und Kabine) */
async function sonderkartenStreifen(sid,host,opt){
  opt=opt||{};
  if(!host)return;
  const liste=await sonderkartenLaden(sid);
  if(!liste||!liste.length||!document.body.contains(host))return;
  host.querySelector("#sk-streifen")?.remove();
  const box=document.createElement("div"); box.id="sk-streifen";
  box.style.cssText="width:100%;max-width:520px;color:#fff";
  box.innerHTML=`<div style="font-weight:800;font-size:var(--s-text);margin:4px 0 8px;text-align:center">🃏 Sonderkarten · ${liste.length}</div>
    <div class="sk-reihe" style="display:flex;gap:10px;overflow-x:auto;padding:4px 2px 10px;scroll-snap-type:x mandatory"></div>`;
  const reihe=box.querySelector(".sk-reihe");
  liste.forEach(c=>{ const b=document.createElement("button"); b.type="button"; b.className="sk-karte";
    b.style.cssText="flex:none;border:none;padding:0;background:none;cursor:pointer;scroll-snap-align:start;min-height:44px";
    b.appendChild(_skCanvas(c,120)); b.onclick=()=>sonderkarteGross(c,opt); reihe.appendChild(b); });
  host.appendChild(box);
}
function sonderkarteGross(c,opt){
  opt=opt||{};
  document.getElementById("sk-gross")?.remove();
  const m=document.createElement("div"); m.id="sk-gross"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Sonderkarte");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:10070;display:flex;flex-direction:column;padding:16px;overflow-y:auto";
  const innen=document.createElement("div"); innen.style.cssText="margin:auto;display:flex;flex-direction:column;align-items:center;gap:14px";
  m.onclick=e=>{ if(e.target===m||e.target===innen)m.remove(); };
  const cv=_skCanvas(c,280); if(c._img)sonderkarteDraw(cv.getContext("2d"),520,800,c,c._img);
  innen.appendChild(c.art==="skill"?_skSkillBuehne(cv,c):cv);
  /* v745: fremde Karten (Team-Galerie) nur ansehen, nie speichern; in der Kabine ohnehin kein Teilen */
  const inKabine=(typeof isKidsMode!=="undefined"&&isKidsMode)||!!opt.fremd;
  const bar=document.createElement("div"); bar.style.cssText="display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
  bar.innerHTML=`${inKabine?"":`<button type="button" class="btn btn-p" id="sk-teilen"><i class="ti ti-share"></i>Als Bild speichern</button>`}<button type="button" class="btn" onclick="document.getElementById('sk-gross').remove()">Schließen</button>`;
  innen.appendChild(bar); m.appendChild(innen); document.body.appendChild(m);
  const tb=document.getElementById("sk-teilen");
  if(tb)tb.onclick=()=>cv.toBlob(async b=>{ if(!b)return; const file=new File([b],"adler-sonderkarte.png",{type:"image/png"});
    if(navigator.canShare&&navigator.canShare({files:[file]})){ try{ await navigator.share({files:[file],title:"Adler-Sonderkarte"}); }catch(e){} return; }
    const a=document.createElement("a"); a.href=URL.createObjectURL(b); a.download="adler-sonderkarte.png"; a.click(); },"image/png");
}
/* v1044: Bühne der Skill-Karte in der Großansicht. Beim Öffnen macht die Karte den Skill vor (Cruyff: antäuschen, dann die halbe
   Drehung von der Rückseite nach vorn), eine Regenbogen-Folie folgt Finger oder Maus. Bei „weniger Bewegung“ steht sie still. */
function _skSkillStil(){
  if(document.getElementById("sk-skill-stil"))return;
  const st=document.createElement("style"); st.id="sk-skill-stil";
  st.textContent=`.sk-buehne{perspective:900px;width:280px}
.sk-dreher{position:relative;transform-style:preserve-3d;animation:skDreh 1.9s cubic-bezier(.3,.7,.2,1) both}
.sk-dreher>canvas,.sk-rueck{backface-visibility:hidden;-webkit-backface-visibility:hidden}
.sk-rueck{position:absolute;inset:0;transform:rotateY(180deg);border-radius:20px;background:radial-gradient(circle,#4c1d95,#0b1026 70%);box-shadow:inset 0 0 0 4px #f5c542;display:flex;align-items:center;justify-content:center;font-size:96px}
.sk-folie{position:absolute;inset:0;border-radius:20px;pointer-events:none;mix-blend-mode:screen;opacity:.75;background:linear-gradient(115deg,transparent 25%,rgba(255,0,170,.35) 40%,rgba(0,220,255,.38) 50%,rgba(255,240,0,.32) 60%,transparent 75%);background-size:250% 250%;background-position:var(--fx,100%) var(--fy,50%);animation:skFolie 4s ease-in-out 1.9s infinite alternate}
.sk-funken{position:absolute;inset:-20px;pointer-events:none}
.sk-funken i{position:absolute;width:8px;height:8px;border-radius:50%;background:#f5c542;opacity:0;animation:skFunke 1.2s ease-out 1.5s both}
@keyframes skDreh{0%{transform:rotateY(180deg)}22%{transform:rotateY(200deg) translateX(-14px)}38%{transform:rotateY(170deg) translateX(10px)}100%{transform:rotateY(360deg)}}
@keyframes skFolie{to{background-position:0% 50%}}
@keyframes skFunke{0%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.3)}}
@media (prefers-reduced-motion:reduce){.sk-dreher,.sk-folie,.sk-funken i{animation:none}.sk-funken{display:none}}`;
  document.head.appendChild(st);
}
function _skSkillBuehne(cv,c){
  _skSkillStil();
  const b=document.createElement("div"); b.className="sk-buehne";
  const d=document.createElement("div"); d.className="sk-dreher";
  const r=document.createElement("div"); r.className="sk-rueck"; r.setAttribute("aria-hidden","true"); r.textContent=(typeof abzeichenFinden==="function"&&abzeichenFinden(c.abzeichen)||{}).emo||"⭐";
  const fo=document.createElement("div"); fo.className="sk-folie"; fo.setAttribute("aria-hidden","true");
  const fu=document.createElement("div"); fu.className="sk-funken"; fu.setAttribute("aria-hidden","true");
  fu.innerHTML=Array.from({length:14},(_,i)=>{ const w=i/14*Math.PI*2; return `<i style="left:50%;top:45%;--dx:${Math.round(Math.cos(w)*170)}px;--dy:${Math.round(Math.sin(w)*230)}px"></i>`; }).join("");
  d.appendChild(cv); d.appendChild(r); d.appendChild(fo); b.appendChild(d); b.appendChild(fu);
  const zug=e=>{ const q=b.getBoundingClientRect(), p=e.touches?e.touches[0]:e; if(!p)return;
    fo.style.animation="none"; fo.style.setProperty("--fx",Math.round((p.clientX-q.left)/q.width*100)+"%"); fo.style.setProperty("--fy",Math.round((p.clientY-q.top)/q.height*100)+"%"); };
  b.addEventListener("pointermove",zug); b.addEventListener("touchmove",zug,{passive:true});
  b.style.position="relative";
  return b;
}
/* v1014: Weihnachtskarten auf einmal hochladen (Trainer, im Fenster „Album-Karten-Fotos“). Dateiname = Vorname des Kindes
   („Kind.jpg“, Groß- und Kleinschreibung egal); jede Datei landet unter <id>/album/weihnachtskarte-<Jahr>.jpg (Lesen: Kind,
   Eltern, Trainer). Nicht erkannte Namen werden genannt, nichts wird geraten. */
function weihnachtskartenHochladenHtml(){
  return `<label class="btn btn-p" style="width:100%;min-height:48px;justify-content:center;cursor:pointer;margin-bottom:6px"><input type="file" accept="image/jpeg,image/png" multiple onchange="weihnachtskartenHochladen(this)" style="position:absolute;opacity:0;width:1px;height:1px">🎄 Weihnachtskarten der Kinder hochladen</label>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:12px;line-height:1.45">Mehrere Bilder auf einmal; Dateiname = Vorname des Kindes. Jedes Kind sieht seine Karte in der Kabine als Sonderkarte „Weihnachtsfeier“, andere Familien nicht.</div>`;
}
async function weihnachtskartenHochladen(input){
  const dateien=[...(input.files||[])]; if(!dateien.length)return;
  const kader=(typeof KADER!=="undefined"?KADER:[]), jahr=String(new Date().getFullYear()), ok=[], fremd=[];
  input.disabled=true;
  for(const f of dateien){
    const n=String(f.name||"").replace(/\.[^.]+$/,"").trim().toLowerCase();
    const voll=kader.filter(x=>String(x.name||"").trim().toLowerCase()===n), vor=kader.filter(x=>String(x.name||"").trim().split(/\s+/)[0].toLowerCase()===n);
    const k=voll.length===1?voll[0]:(vor.length===1?vor[0]:null);   // eindeutig – sonst lieber nicht zuordnen
    const id=k?(k._id!=null?k._id:k.id):null;
    if(id==null){ fremd.push(f.name); continue; }
    try{
      const blob=(typeof kindAlbumVerkleinern==="function")?await kindAlbumVerkleinern(f,1600):f;
      const r=await fetch(`${SB_URL}/storage/v1/object/spielerfotos/${Number(id)}/album/weihnachtskarte-${jahr}.jpg`,{method:"POST",headers:{'Authorization':'Bearer '+sbToken(),'Content-Type':'image/jpeg','x-upsert':'true'},body:blob});
      if(r.ok)ok.push(k.name); else fremd.push(f.name+" (Fehler "+r.status+")");
    }catch(e){ fremd.push(f.name+" (nicht lesbar)"); }
  }
  input.disabled=false; input.value="";
  toast(`🎄 ${ok.length} Weihnachtskarte${ok.length===1?"":"n"} hinterlegt`+(fremd.length?` · nicht zugeordnet: ${fremd.join(", ")}`:""),fremd.length?"err":undefined);
}
/* Trainer: Sonderkarten eines Kindes – Satz zum Spieltag, Momentkarte vergeben und löschen */
async function sonderkartenTrainerOpen(sid){
  document.getElementById("sk-trainer")?.remove();
  const k=(typeof KADER!=="undefined"?KADER:[]).find(x=>Number(x._id)===Number(sid))||{};
  const m=document.createElement("div"); m.id="sk-trainer"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Sonderkarten");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10065;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);width:100%;max-width:560px;min-height:100vh;box-sizing:border-box;padding:16px">
    ${typeof mdlHead==="function"?mdlHead("sk-trainer","🃏","Sonderkarten",esc(k.name||""),"#1e3a8a"):""}
    <div style="font-size:var(--s-klein);color:var(--text2);margin:6px 0 12px;line-height:1.45">Spieltags- und Kapitänskarten entstehen von selbst aus „dabei“ und der Kapitänsbinde. Hier ergänzt du einen Satz zum Spieltag oder vergibst eine Momentkarte. Alle Kinder und Familien sehen sie in der Team-Galerie – schreib Sätze, die vor allen passen. Fotos fremder Kinder nur mit Freigabe „Team intern“.</div>
    <section aria-label="Momentkarte vergeben" style="border:var(--border-s);border-radius:14px;padding:12px;margin-bottom:12px">
      <div style="font-weight:800;margin-bottom:8px">🎉 Momentkarte vergeben</div>
      <label for="sk-titel" style="font-size:var(--s-klein);color:var(--text2)">Moment</label>
      <input id="sk-titel" list="sk-titel-liste" maxlength="60" placeholder="z. B. Erster Spieltag im Adler-Trikot" style="width:100%;min-height:48px;box-sizing:border-box;padding:8px;border:1px solid var(--rand-bedien);border-radius:10px;background:var(--surface2);color:var(--text);font-family:inherit;font-size:var(--s-text)">
      <datalist id="sk-titel-liste">${SK_MOMENTE.map(x=>`<option>${esc(x)}</option>`).join("")}</datalist>
      <div style="display:flex;gap:8px;margin-top:8px">
        <div style="flex:none"><label for="sk-datum" style="font-size:var(--s-klein);color:var(--text2)">Datum</label><input id="sk-datum" type="date" value="${typeof isoLokal==="function"?isoLokal():""}" style="display:block;min-height:48px;padding:8px;border:1px solid var(--rand-bedien);border-radius:10px;background:var(--surface2);color:var(--text);font-family:inherit"></div>
        <div style="flex:1"><label for="sk-satz" style="font-size:var(--s-klein);color:var(--text2)">Satz dazu (freiwillig)</label><input id="sk-satz" maxlength="140" placeholder="z. B. Die Mannschaft hat mitgefeiert." style="display:block;width:100%;min-height:48px;box-sizing:border-box;padding:8px;border:1px solid var(--rand-bedien);border-radius:10px;background:var(--surface2);color:var(--text);font-family:inherit;font-size:var(--s-text)"></div>
      </div>
      <button type="button" class="btn btn-p" style="width:100%;min-height:48px;margin-top:10px;justify-content:center" onclick="sonderkarteMomentVergeben(${Number(sid)})">Momentkarte vergeben</button>
    </section>
    <div id="sk-liste" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px"><span style="color:var(--text3)">Lädt …</span></div>
  </div>`;
  document.body.appendChild(m);
  sonderkartenTrainerListe(sid);
}
async function sonderkartenTrainerListe(sid){
  const box=document.getElementById("sk-liste"); if(!box)return;
  const liste=await sonderkartenLaden(sid);
  if(!liste){ box.innerHTML=`<span style="color:var(--text2)">Die Sonderkarten lassen sich gerade nicht laden.</span>`; return; }
  if(!liste.length){ box.innerHTML=`<span style="color:var(--text2);grid-column:1/-1">Noch keine Sonderkarte – die erste entsteht, sobald das Kind an einem Spieltag „dabei“ ist.</span>`; return; }
  box.innerHTML="";
  liste.forEach(c=>{
    const z=document.createElement("div"); z.className="sk-zeile"; z.style.cssText="display:flex;flex-direction:column;gap:6px;align-items:stretch";
    const b=document.createElement("button"); b.type="button"; b.style.cssText="border:none;padding:0;background:none;cursor:pointer"; b.appendChild(_skCanvas(c,150)); b.onclick=()=>sonderkarteGross(c); z.appendChild(b);
    if(c.art==="spieltag"){ const e=document.createElement("button"); e.type="button"; e.className="btn btn-sm sk-satz"; e.style.cssText="min-height:44px;justify-content:center";
      e.innerHTML=c.satz?"✏️ Satz ändern":"✏️ Satz ergänzen"; e.onclick=()=>sonderkarteSatz(sid,c); z.appendChild(e); }
    if(c.art==="moment"){ const e=document.createElement("button"); e.type="button"; e.className="btn btn-sm btn-d sk-weg"; e.style.cssText="min-height:44px;justify-content:center";
      e.textContent="🗑️ Entfernen"; e.onclick=()=>sonderkarteMomentLoeschen(sid,c); z.appendChild(e); }
    box.appendChild(z);
  });
}
async function sonderkarteMomentVergeben(sid){
  const titel=(document.getElementById("sk-titel")||{}).value||"", datum=(document.getElementById("sk-datum")||{}).value||"", satz=((document.getElementById("sk-satz")||{}).value||"").trim();
  if(!titel.trim()){ toast("Welcher Moment? Bitte einen Titel wählen oder eintragen.","err"); return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(datum)){ toast("Bitte ein Datum wählen.","err"); return; }
  try{ const r=await fetch(`${SB_URL}/rest/v1/sonderkarte`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'return=minimal'},
      body:JSON.stringify({spieler_id:Number(sid),art:"moment",datum,titel:titel.trim().slice(0,60),satz:satz?satz.slice(0,140):null})});
    if(!r.ok){ toast("Momentkarte nicht vergeben","err"); return; } }catch(e){ toast("Kein Netz","err"); return; }
  toast("Momentkarte vergeben 🎉"); ["sk-titel","sk-satz"].forEach(i=>{ const el=document.getElementById(i); if(el)el.value=""; });
  sonderkartenTrainerListe(sid);
}
/* Kleines Eingabefenster statt prompt(): löst mit dem Text auf, mit null bei Abbrechen */
function _skTextFrage(titel,wert){
  return new Promise(res=>{
    document.getElementById("sk-frage")?.remove();
    const m=document.createElement("div"); m.id="sk-frage"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label",titel);
    m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10080;display:flex;align-items:center;justify-content:center;padding:16px";
    m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;width:100%;max-width:420px">
      <div style="font-weight:800;font-size:var(--s-karte);margin-bottom:8px">${esc(titel)}</div>
      <textarea id="sk-frage-text" maxlength="140" rows="3" placeholder="z. B. Hat in jeder Runde den Kopf gehoben." style="width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--rand-bedien);border-radius:10px;background:var(--surface2);color:var(--text);font-family:inherit;font-size:var(--s-text)">${esc(wert||"")}</textarea>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-top:4px">Höchstens 140 Zeichen. Leer speichern entfernt den Satz.</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn" id="sk-frage-nein" style="min-height:48px">Abbrechen</button><button type="button" class="btn btn-p" id="sk-frage-ja" style="flex:1;min-height:48px;justify-content:center">Speichern</button></div></div>`;
    document.body.appendChild(m);
    const zu=v=>{ m.remove(); res(v); };
    m.querySelector("#sk-frage-ja").onclick=()=>zu(m.querySelector("#sk-frage-text").value);
    m.querySelector("#sk-frage-nein").onclick=()=>zu(null);
    m.onclick=e=>{ if(e.target===m)zu(null); };
  });
}
async function sonderkarteSatz(sid,c){
  const neu=await _skTextFrage("Satz zum Spieltag "+skDatum(c.datum,true),c.satz||"");
  if(neu==null)return;
  const satz=String(neu).trim().slice(0,140);
  try{
    const alt=await fetch(`${SB_URL}/rest/v1/sonderkarte?spieler_id=eq.${Number(sid)}&art=eq.spieltag&datum=eq.${c.datum}&select=id`,{headers:sbAuthHeaders()}).then(r=>r.ok?r.json():[]);
    const id=alt&&alt[0]&&alt[0].id;
    let r;
    if(!satz)r=id?await fetch(`${SB_URL}/rest/v1/sonderkarte?id=eq.${Number(id)}`,{method:"DELETE",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'}}):{ok:true};
    else if(id)r=await fetch(`${SB_URL}/rest/v1/sonderkarte?id=eq.${Number(id)}`,{method:"PATCH",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({satz})});
    else r=await fetch(`${SB_URL}/rest/v1/sonderkarte`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({spieler_id:Number(sid),art:"spieltag",datum:c.datum,satz})});
    toast(r.ok?(satz?"Satz gespeichert":"Satz entfernt"):"Satz nicht gespeichert",r.ok?undefined:"err");
  }catch(e){ toast("Kein Netz","err"); }
  sonderkartenTrainerListe(sid);
}
async function sonderkarteMomentLoeschen(sid,c){
  if(typeof frageJaNein==="function"&&!await frageJaNein({emoji:"🗑️",ton:"rot",titel:"Momentkarte entfernen?",text:`„${c.titel||""}“ verschwindet beim Kind und bei den Eltern.`,ja:"Entfernen",nein:"Behalten"}))return;
  try{ const r=await fetch(`${SB_URL}/rest/v1/sonderkarte?id=eq.${Number(c.id)}`,{method:"DELETE",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'}});
    toast(r.ok?"Momentkarte entfernt":"Nicht entfernt",r.ok?undefined:"err"); }catch(e){ toast("Kein Netz","err"); }
  sonderkartenTrainerListe(sid);
}
function renderTrainerUI(){
  const sel=document.getElementById("p-trainer");
  /* v635 PO: „Wir bewerten gemeinsam als Trainer, nicht jeder einzeln“ (Entscheidung v607).
     „Trainerteam“ steht deshalb vorn und ist vorgewählt; einzelne Namen bleiben für den Fall,
     dass doch jemand allein nachträgt. */
  if(sel)sel.innerHTML=["Trainerteam",...TRAINER].map(t=>`<option value="${t}">${t}</option>`).join("");
  const tp=document.getElementById("tp-trainer-checks");
  /* v413: die Chip-Zeile der Planung gehoert jetzt tpTrainerChipsRender (boot.js) –
     angehakt wird, wer ZUGESAGT hat, nicht mehr zwei fest verdrahtete Namen. */
  if(tp&&typeof tpTrainerChipsRender==="function")tpTrainerChipsRender();
  else if(tp)tp.innerHTML=TRAINER.map(t=>`<label class="tp-check"><input type="checkbox" value="${t}" onchange="tpRenderTimeline()"><span>${t}</span></label>`).join("");
  const aw=document.getElementById("aw-trainer-checks");
  if(aw)aw.innerHTML=TRAINER.map(t=>`<label class="tp-check"><input type="checkbox" value="${t}" onchange="if(typeof awTrainerToggle==='function')awTrainerToggle(this)"><span>${t}</span></label>`).join("");
  const tn=document.getElementById("tn-autor");
  if(tn)tn.innerHTML=TRAINER.map(t=>`<option value="${t}">${t}</option>`).join("");
  const tv=document.getElementById("tv-autor");
  if(tv)tv.innerHTML=TRAINER.map(t=>`<option value="${t}">${t}</option>`).join("");
  // Die Kopfzeile listete frueher die Trainernamen ("4+1 Raute · …"). HOTFIX 1
  // hatte das nur dynamisch gemacht, weil Finn fehlte – gebraucht hat es dort niemand.
  // Seit v693 steht dort fest „Trainerstab · U9 I“ (der naechste Termin steht in Kachel und „Diese Woche“).
}
renderTrainerUI();
