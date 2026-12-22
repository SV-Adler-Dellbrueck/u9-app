/* v1055 · Trainer-Startseite (Charles 22.12.2026, Entwurf „Ja, so bauen“, dritter Schritt nach Kabine und Eltern-Startseite).
   Oben der nächste Termin: Tag und Uhrzeit groß, der Kader als nummerierte Trikots auf dem Feld, auf der Bank wer offen ist und wer fehlt,
   drei Zahlen und nur das, was noch fehlt – mit dem Knopf, der es erledigt. „Für dich“ ist eine Liste statt eines Karussells.
   Nur Darstellung: Die Daten lädt homeWocheLoad (views.js), das diese Funktionen mit typeof prüft. Flach, ohne Glanz. */
"use strict";
function thStil(){
  if(!document.getElementById("nest-schrift")){ const l=document.createElement("link"); l.id="nest-schrift"; l.rel="stylesheet"; l.href=((typeof appRoot==="function")?appRoot():"../")+"vendor/barlow.css"; document.head.appendChild(l); }
  if(document.getElementById("th-stil"))return;
  const st=document.createElement("style"); st.id="th-stil";
  st.textContent=`.th-held{background:var(--surface);border:1px solid var(--rand-bedien);border-radius:22px;overflow:hidden;margin-bottom:14px}
.th-kopf{background:#0f2a6b;color:#fff;padding:14px 16px 12px}
.th-gross{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-seite)*1.75);line-height:.98;overflow-wrap:anywhere}
.th-unter{font-size:var(--s-text);font-weight:600;line-height:1.35;margin-top:5px}
.th-feld{display:block;width:100%;border:0;padding:0;background:#2f8f5b;cursor:pointer;color:#fff}
.th-feld svg{display:block;width:100%;height:auto}
.th-feld:focus-visible{outline:4px solid #ffd66b;outline-offset:-4px}
.th-aus>*{background:#fff!important;color:#7f1d1d!important}
.th-zahlen{display:flex;flex-wrap:wrap;gap:4px 22px;padding:12px 16px 2px;align-items:baseline;font-size:var(--s-text);color:var(--text)}
.th-zahlen b{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-seite)*1.6);line-height:1}
.th-zeilen{padding:2px 16px 8px}
.th-zeile{display:flex;align-items:center;gap:12px;min-height:56px;padding:6px 0;border-top:1px solid var(--rand,#dde5f0);font-size:var(--s-text)}
.th-zeile:first-child{border-top:0}
.th-zeile>span{flex:1;min-width:0;font-weight:700;line-height:1.3}
.th-zeile .btn{flex:none;min-height:44px}
.th-trikot-auf{animation:th-auf .45s backwards}
@keyframes th-auf{from{opacity:0;transform:translateY(8px)}}
#fuer-dich .fe-titel{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-teil)*1.22)}
#fd-bahn.th-liste{flex-direction:column;overflow:visible;align-items:stretch}
#fd-bahn.th-liste>div>*{flex:none;width:100%;min-height:0}
#fd-bahn .th-spaeter{display:none!important}
#fd-mehr{width:100%;justify-content:center;margin-top:10px}
#main-app[data-th-seite]>.topbar{background:var(--th-flaeche);border:0;border-radius:var(--kopf-rad) var(--kopf-rad) 0 0;box-shadow:none;margin-bottom:0;padding:8px 12px 4px}
#main-app[data-th-seite]>.topbar .logo-t2,#main-app[data-th-seite]>.topbar .cloud-row{display:none}
#main-app[data-th-seite]>.topbar .logo-t1{color:#fff;font-size:var(--s-text)}
#main-app[data-th-seite]>.topbar img{width:32px;height:32px}
#main-app[data-th-seite]>.topbar .btn-kopf{color:#fff;background:rgba(0,0,0,.26)!important}
#main-app[data-th-seite]{--th-flaeche:var(--th-farbe);--kopf-rad:18px}
#main-app[data-th-seite="taktik"]{--th-flaeche:#9a3412}
#main-app[data-th-seite="elki"]{--th-flaeche:#6d28d9}
#main-app[data-th-seite="training"]{--th-flaeche:#15803d}
#main-app .th-band{position:relative;background:var(--th-flaeche);color:#fff;border:0;border-radius:0 0 18px 18px;margin:0 0 16px!important;padding:6px 128px 14px 14px!important;min-height:84px;box-sizing:border-box;flex-wrap:wrap}
#main-app .th-band .bereich-titel,#main-app .th-band .seiten-titel{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-seite)*1.4);line-height:1;color:#fff;overflow-wrap:anywhere}
#main-app .th-band .bereich-sub{color:#fff;font-weight:600;margin-top:4px}
#main-app .th-band .bereich-emo,#main-app .th-band .seiten-titel i{display:none!important}
#main-app .th-band .zurueck-kopf{background:transparent;color:#fff;border-color:#fff!important}
#main-app .th-band .zurueck-kopf:focus-visible{outline:3px solid #ffd66b;outline-offset:2px}
.th-motiv{position:absolute;right:10px;bottom:10px;width:112px;height:66px}
@media (prefers-reduced-motion:reduce){.th-trikot-auf{animation:none}}`;
  document.head.appendChild(st);
}
/* Wer ist dabei, wer offen, wer fehlt? Training gilt als zugesagt; bei Spiel und Turnier zählt die Einteilung, sonst die Zusage. */
function thStand(t,o){
  const kader=(typeof kaderAktiv==="function"?kaderAktiv():[]), r={}; (o.rsvp||[]).forEach(x=>{ if(x.termin_id===t.id&&x.spieler_id!=null)r[x.spieler_id]=x.status; });
  const nom=o.nom||null, aus={dabei:[],offen:[],fehlt:[],eingeteilt:!!nom};
  kader.forEach(k=>{ const s=r[k._id];
    if(s==="abgesagt"||s==="krank")aus.fehlt.push(k);
    else if(nom)(nom[k.name]==="dabei"?aus.dabei:aus.offen).push(k);
    else if(s==="unsicher")aus.offen.push(k);
    else if(t.typ==="training"||s==="zugesagt")aus.dabei.push(k);
    else aus.offen.push(k); });
  return aus;
}
function _thTrikot(x,y,s,nr,art,i){
  const F={dabei:["#1a56db","#fff","#fff"],offen:["#fff","#1a3a8a","#1a3a8a"],fehlt:["#4a5a76","#c3cddd","#fff"]}[art];
  return `<g transform="translate(${x.toFixed(1)},${y}) scale(${s})"><g class="th-trikot-auf" style="animation-delay:${i*30}ms"><path d="M-14 -16L-6 -20Q0 -15 6 -20L14 -16L22 -6L15 1L12 -2V20H-12V-2L-15 1L-22 -6Z" fill="${F[0]}" stroke="${F[1]}" stroke-width="1.6" stroke-linejoin="round"${art==="offen"?' stroke-dasharray="3 2"':""}/><text y="11" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="19" fill="${F[2]}">${nr==null?"":esc(String(nr))}</text></g></g>`;
}
/* Halbes Feld von oben, Tor auf der kurzen Seite; der Kader in Reihen zu höchstens fünf, darunter die Bank */
function thFeldSvg(st){
  const nr=l=>l.slice().sort((a,b)=>(a.nr==null)-(b.nr==null)||a.nr-b.nr), d=nr(st.dabei), n=d.length, reihen=Math.max(1,Math.ceil(n/5)), hoch=n?Math.max(150,reihen*46+26):96;
  let z="", i=0;
  for(let r=0;r<reihen;r++){ const m=Math.floor(n/reihen)+(r>=reihen-(n%reihen)?1:0); for(let c=0;c<m;c++,i++)z+=_thTrikot(195+(c-(m-1)/2)*66,38+r*46+(reihen<3?10:0),.95,d[i].nr,"dabei",i); }
  /* Bank: höchstens sieben je Reihe, dann eine neue – sonst schrumpfen fünfzehn offene auf Punktgröße */
  let b="", y=hoch+24;
  const bank=(l,art)=>{ if(!l.length)return; b+=`<text x="16" y="${y+5}" font-family="Inter,sans-serif" font-weight="700" font-size="14" fill="#fff">${art==="offen"?(st.eingeteilt?"nicht dabei":"offen"):"fehlt"}</text>`; nr(l).forEach((k,j)=>{ if(j&&j%7===0)y+=36; b+=_thTrikot(122+(j%7)*39,y,.74,k.nr,art,n+j); }); y+=38; };
  bank(st.offen,"offen"); bank(st.fehlt,"fehlt"); y-=16;
  const ges=b?y:hoch; let streifen=""; for(let s=0;s*48<hoch;s+=2)streifen+=`<rect y="${s*48}" width="390" height="${Math.min(48,hoch-s*48)}" fill="#2a8453"/>`;
  return `<svg viewBox="0 0 390 ${ges}" aria-hidden="true"><rect width="390" height="${hoch}" fill="#2f8f5b"/>${streifen}<g fill="none" stroke="#fff" stroke-width="2" opacity=".75"><path d="M12 ${hoch}V8H378V${hoch}M110 8V56H280V8M160 8V28H230V8M165 56A34 22 0 0 0 225 56"/><path d="M172 8V2H218V8" stroke-width="3"/></g>${b?`<rect y="${hoch}" width="390" height="${ges-hoch}" fill="#0f2a6b"/>`:""}${z}${b}</svg>`;
}
function thHeldHtml(t,o){
  thStil();
  const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{label:"Termin"}, istSpiel=t.typ==="spiel"||t.typ==="turnier", sport=istSpiel||t.typ==="training", id=Number(t.id);
  const n=Math.round((new Date(t.datum+"T00:00:00")-new Date(isoLokal()+"T00:00:00"))/864e5), d=new Date(t.datum+"T00:00:00");
  const wann=n<=0?"Heute":n===1?"Morgen":n<7?["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"][d.getDay()]:"In "+n+" Tagen", zeit=t.uhrzeit?", "+String(t.uhrzeit).slice(0,5):"";
  const was=t.typ==="training"?"Training":t.typ==="spiel"?"Spiel gegen "+(t.gegner||t.titel||"?"):(t.titel||t.gegner||m.label);
  const ort=typeof terminOrtKurz==="function"?terminOrtKurz(t):"", tag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]+", "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
  const auf=`wocheOpen(${id},'${esc(t.datum)}','${esc(t.typ)}')`;
  const kopf=`<div class="th-kopf"><h2 class="th-gross" style="margin:0">${esc(wann+zeit)}<br>${esc(was)}</h2><div class="th-unter">${o.aus?(typeof terminAbsageChip==="function"?`<span class="th-aus">${terminAbsageChip(t)}</span>`:"Fällt aus")+`<br>${esc(tag)} · die Eltern sehen den Hinweis in ihrer App`:esc(tag)+(ort?" · "+esc(ort):"")+`<span id="wetter-home-symbol"></span>`}</div></div>`;
  const oeffnen=`<div class="th-zeile"><span>${istSpiel?"Alles zum Spieltag":"Alles zum Termin"}</span><button type="button" class="btn" onclick="${auf}">Öffnen</button></div>`;
  if(o.aus||!sport)return `<section id="home-held" class="th-held" data-termin="${id}" aria-label="Nächster Termin">${kopf}<div class="th-zeilen">${oeffnen}</div></section>`;
  const st=thStand(t,o), ts=t.trainer_status||{}, namen=(typeof trainerstabNamen==="function"?trainerstabNamen(ts):Object.keys(ts)).filter(x=>ts[x]==="ja"||ts[x]==="unsicher");
  const ich=o.me&&ts[o.me]?ts[o.me]:"", zeilen=[];
  zeilen.push(`<div class="th-zeile" data-zeile="trainer"><span${namen.length?"":` style="color:var(${o.nah?"--red":"--orange-text"})"`}>${namen.length?"🧢 "+namen.map(x=>esc(x)+(ts[x]==="ja"?" ✓":" – unsicher")).join(" · "):"Noch kein Trainer"}</span>${ich==="ja"?"":`<button type="button" class="btn${namen.length?"":" btn-p"}" onclick="thIchBinDa(${id},this)">Ich bin da</button>`}</div>`);
  if(t.typ==="training"&&!o.plan)zeilen.push(`<div class="th-zeile" data-zeile="plan"><span>Noch kein Plan</span><button type="button" class="btn" onclick="thPlan('${esc(t.datum)}')">Plan füllen</button></div>`);
  if(istSpiel&&!st.eingeteilt)zeilen.push(`<div class="th-zeile" data-zeile="teams"><span>Teams noch offen</span><button type="button" class="btn" onclick="spieltagZuTermin('${esc(t.datum)}')">Einteilen</button></div>`);
  /* v796 (Charles 07.11.): Wer nach der Einteilung zugesagt hat, darf nicht untergehen */
  const spaet=istSpiel&&st.eingeteilt?st.offen.filter(k=>(o.rsvp||[]).some(x=>x.termin_id===t.id&&x.spieler_id===k._id&&x.status==="zugesagt")).length:0;
  if(spaet)zeilen.push(`<div class="th-zeile" data-zeile="spaet"><span style="color:var(--orange-text)">${spaet} zugesagt, noch nicht eingeteilt</span><button type="button" class="btn" onclick="spieltagZuTermin('${esc(t.datum)}')">Einteilen</button></div>`);
  zeilen.push(oeffnen);
  const z=(x,w,f)=>`<span><b${f?` style="color:var(${f})"`:""}>${x}</b> ${w}</span>`, text=`${st.dabei.length} dabei, ${st.offen.length} ${st.eingeteilt?"nicht eingeteilt":"offen"}, ${st.fehlt.length} fehlen`;
  return `<section id="home-held" class="th-held" data-termin="${id}" aria-label="Nächster Termin">${kopf}
    <button type="button" class="th-feld" onclick="${auf}" aria-label="${esc(text)} – Termin öffnen">${thFeldSvg(st)}</button>
    <div class="th-zahlen">${z(st.dabei.length,"dabei")}${z(st.offen.length,st.eingeteilt?"nicht dabei":"offen",st.offen.length?"--orange-text":"")}${z(st.fehlt.length,st.fehlt.length===1?"fehlt":"fehlen","--text2")}</div>
    <div class="th-zeilen">${zeilen.join("")}</div></section>`;
}
/* „Ich bin da“ – derselbe Weg wie „Bist du dabei?“ (trainerRsvpSet), danach zeichnet sich die Startseite neu */
async function thIchBinDa(id,btn){
  if(btn)btn.disabled=true;
  try{
    const me=typeof trainerMe==="function"?await trainerMe():""; if(!me){ toast("Bitte zuerst als Trainer anmelden","err"); return; }
    await _trsvpLoad(); const t=_trsvpRows.find(x=>Number(x.id)===Number(id));
    if(!t){ toast("Der Termin konnte nicht geladen werden – bitte gleich nochmal","err"); return; }
    if((t.trainer_status||{})[me]!=="ja")await trainerRsvpSet(id,"ja");
    await homeWocheLoad(); if(typeof trainerTermineHomeLoad==="function")trainerTermineHomeLoad();
  }finally{ if(btn&&btn.isConnected)btn.disabled=false; }
}
function thPlan(datum){ go("planung"); if(typeof tpVorplanJump==="function")setTimeout(()=>tpVorplanJump(datum),300); }
/* „Für dich“ als Liste: zwei Karten offen, der Rest auf einen Tipp */
const TH_ZAHL=["","Eine Sache braucht","Zwei Dinge brauchen","Drei Dinge brauchen","Vier Dinge brauchen","Fünf Dinge brauchen","Sechs Dinge brauchen"];
function thFuerDich(karten){
  thStil();
  const sek=document.getElementById("fuer-dich"), b=document.getElementById("fd-bahn"), n=karten.length, alle=window._fdAlle===true; if(!sek||!b)return;
  b.classList.add("th-liste");
  const tun=karten.filter(k=>(k.parentElement||{}).id!=="push-hinweis-slot-trainer").length, titel=tun?(TH_ZAHL[tun]||tun+" Dinge brauchen")+" dich":"Neu für dich";
  const t=sek.querySelector(".fe-titel"), z=document.getElementById("fd-zahl"), p=document.getElementById("fd-punkte"), zt=tun?"Für dich":"";
  if(t&&t.textContent!==titel)t.textContent=titel; if(z&&z.textContent!==zt)z.textContent=zt; if(p&&p.innerHTML)p.innerHTML="";
  karten.forEach((k,i)=>{ const weg=!alle&&i>=2; if(k.classList.contains("th-spaeter")!==weg)k.classList.toggle("th-spaeter",weg); });
  let m=document.getElementById("fd-mehr"); const rest=n-2;
  if(rest>0&&!alle){
    if(!m){ m=document.createElement("button"); m.type="button"; m.id="fd-mehr"; m.className="btn"; m.onclick=()=>{ window._fdAlle=true; fuerDichSync(); }; sek.appendChild(m); }
    const x=`${rest} weitere${rest===1?" Karte":" Karten"} zeigen ▾`; if(m.textContent!==x)m.textContent=x;
  } else if(m)m.remove();
}
/* ── Unterseiten: ein gezeichneter Kopf je Bereich. Kopfband und Seitentitel bilden eine Fläche in der Bereichsfarbe, rechts ein
   Motiv; Titel, Zurück-Knopf, Chats und „⋯“ bleiben dieselben Elemente. Die Startseite behält das volle Vereinsband. ── */
const TH_MOTIV={
  training:'<path d="M6 60Q30 30 54 52T104 40" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="6 5"/><path d="M22 62 30 36 38 62Z" fill="#fb923c"/><path d="M26 50H34" stroke="#fff" stroke-width="4"/><path d="M72 66 80 40 88 66Z" fill="#fb923c"/><path d="M76 54H84" stroke="#fff" stroke-width="4"/><circle cx="112" cy="40" r="10" fill="#fff"/><path d="M112 34l5 3.6-1.9 6h-6.2l-1.9-6z" fill="#0f1f3d"/>',
  spieltag:'<path d="M28 26H100L126 68H2Z" fill="#2f8f5b" stroke="#fff" stroke-width="2"/><path d="M64 26V68" stroke="#fff" stroke-width="2"/><ellipse cx="64" cy="45" rx="16" ry="7" fill="none" stroke="#fff" stroke-width="2"/><path d="M23 34V18L13 34V50M105 34V18L115 34V50" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>',
  team:'T',
  taktik:'<rect x="8" y="10" width="112" height="58" rx="6" fill="#1d5a43" stroke="#e2a468" stroke-width="5"/><circle cx="30" cy="50" r="7" fill="none" stroke="#fff" stroke-width="3"/><path d="M42 44Q60 18 84 34" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="6 5"/><path d="M80 26l8 9-11 3M96 46l12 12m0-12L96 58" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  elki:'<path d="M36 44Q40 18 52 18T68 44Z" fill="#fff"/><path d="M62 44Q66 22 77 22T92 44Z" fill="#ffe3a3"/><path d="M18 42H110L98 68H30Z" fill="#8f5729"/><path d="M22 49H106M27 57H101" stroke="#d99b5c" stroke-width="3"/><path d="M100 34Q116 20 118 6Q102 10 97 30Z" fill="#fff"/><path d="M97 34L114 12" stroke="#6d28d9" stroke-width="1.6"/>',
  orga:'<rect x="24" y="14" width="80" height="54" rx="7" fill="#fff"/><path d="M24 28V21Q24 14 31 14H97Q104 14 104 21V28Z" fill="#f5c542"/><path d="M42 8V20M86 8V20" stroke="#0f1f3d" stroke-width="4" stroke-linecap="round"/><path d="M36 40H48M58 40H70M80 40H92M36 54H48" stroke="#9db0cc" stroke-width="6" stroke-linecap="round"/><path d="M58 53l5 6 11-13" fill="none" stroke="#15803d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
};
function _thMotiv(tab){
  let i=TH_MOTIV[tab]; if(!i)return "";
  if(i==="T")i=_thTrikot(28,46,.95,7,"offen",0)+_thTrikot(100,46,.95,10,"offen",0)+_thTrikot(64,40,1.2,1,"dabei",0);
  return `<svg class="th-motiv" viewBox="0 0 128 74" aria-hidden="true">${i}</svg>`;
}
function thSeite(key){
  const app=document.getElementById("main-app"), tab=typeof sectionTab==="function"?sectionTab(key):""; if(!app||(typeof curSection!=="undefined"&&curSection!==key))return;
  thStil();
  if(!TH_MOTIV[tab]){ app.removeAttribute("data-th-seite"); app.style.removeProperty("--th-farbe"); return; }
  const sub=document.getElementById("tab-subbar"), sec=SECS[key]&&document.getElementById(SECS[key].cid), kopf=sub&&sub.style.display!=="none"&&sub.innerHTML?sub:(sec&&sec.querySelector(".bereich-kopf"));
  document.querySelectorAll("#main-app .th-band").forEach(x=>{ if(x!==kopf)x.classList.remove("th-band"); });
  if(!kopf){ app.removeAttribute("data-th-seite"); return; }
  app.setAttribute("data-th-seite",tab); app.style.setProperty("--th-farbe",(typeof KACHELN!=="undefined"&&KACHELN[tab]||{}).col||"var(--blue)");
  kopf.classList.add("th-band");
  if(!kopf.querySelector(".th-motiv"))kopf.insertAdjacentHTML("beforeend",_thMotiv(tab));
}
function trainerStartModulDa(){ return true; }
/* Welle 2: Stand die Startseite schon, zeichnet sie sich jetzt mit dem neuen Kopf neu */
try{ if(document.getElementById("home-woche")&&typeof homeWocheLoad==="function"){ homeWocheLoad(); if(typeof fuerDichSync==="function")fuerDichSync(); } if(typeof curSection!=="undefined"&&curSection)thSeite(curSection); }catch(e){}
