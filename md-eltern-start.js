/* v1054 · Eltern-Startseite (Charles 22.12.2026: „Optimiere die komplette Optik“, Entwurf „Ja, so bauen“).
   Der Kopf ist eine gezeichnete Szene (Platz oder Halle, Himmel zur Uhrzeit, Landschaft zur Jahreszeit) mit dem nächsten Termin in großer Schrift.
   Direkt darunter die Terminkarte: Kind mit Trikot und Stand, dazu, was mit muss. „Für euch“ ist eine Liste statt eines Karussells, unten steht
   eine feste Leiste. Hier liegt nur die Darstellung – Daten, Antworten und Ladewege bleiben in md-eltern-portal.js, das diese Funktionen mit
   typeof prüft. Flach gezeichnet, ohne Glanz; Bewegung nur ohne „Bewegung reduzieren“. */
"use strict";
function esStil(){
  if(typeof document==="undefined")return;
  if(!document.getElementById("nest-schrift")){ const l=document.createElement("link"); l.id="nest-schrift"; l.rel="stylesheet"; l.href=((typeof appRoot==="function")?appRoot():"../")+"vendor/barlow.css"; document.head.appendChild(l); }
  if(document.getElementById("es-stil"))return;
  const st=document.createElement("style"); st.id="es-stil";
  st.textContent=`#ep-kopf.es-kopf{position:relative;overflow:hidden;margin:-16px -16px 0;padding:max(14px,env(safe-area-inset-top)) 16px 150px;min-height:340px;box-sizing:border-box;background:#1a56db;color:#fff}
.es-szene{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.es-zeile{position:relative;display:flex;align-items:center;gap:8px;z-index:2}
.es-zeile #ep-gruss{flex:1;min-width:0;font-size:var(--s-text);font-weight:600;line-height:1.25}
.es-kopf .btn-kopf{background:#0f2a6b!important}
.es-kopf #ep-menue{position:relative;z-index:3;background:#0f2a6b;border-radius:16px;padding:10px 6px!important;margin-top:8px!important;border:0!important}
.es-wann{position:relative;z-index:1;margin-top:10px;max-width:100%}
#ep-gruss2{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-seite)*1.9);line-height:.95;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;padding-bottom:4px}
#ep-gruss2 span{display:block;padding-right:128px}
.es-unter{font-size:var(--s-karte);font-weight:600;line-height:1.35;margin-top:2px;padding-right:12px}
#es-adler{color:#fff;position:absolute;right:10px;top:76px;width:124px;height:92px;border:0;background:none;padding:0;cursor:pointer;z-index:2;animation:es-schweb 5s ease-in-out infinite}
#es-adler img{width:100%;height:100%;object-fit:contain}
.es-flocke{animation:es-schnee linear infinite}
@keyframes es-schweb{50%{transform:translateY(-8px) rotate(-2deg)}}
@keyframes es-schnee{to{transform:translate(18px,640px)}}
.ep-wrap #ep-dash-body>.tk-sek{position:relative;z-index:2}
.es-an #ep-dash-body{margin-top:-46px;position:relative;z-index:2;padding-bottom:calc(84px + env(safe-area-inset-bottom))}
.es-an #termine-karussell .fe-kopf{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.es-an #termin-card{border-radius:22px!important}
.es-an #termin-card>.tk-band{display:none!important}
.es-kind{display:flex;align-items:center;gap:12px;min-height:56px}
.es-kind>svg{flex:none;width:48px;height:48px}
.es-kind-text{flex:1;min-width:0}
.es-name{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-teil)*1.3);line-height:1.05}
.es-stand{font-size:var(--s-text);font-weight:700;line-height:1.3}
.es-packen{display:flex;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--rand,#dde5f0)}
.es-packen>div{flex:1;min-width:0;text-align:center;font-size:var(--s-klein);font-weight:600;line-height:1.25;color:var(--text)}
.es-packen svg{display:block;margin:0 auto 5px;width:36px;height:36px}
.es-alles{margin-top:12px;border-top:1px solid var(--rand,#dde5f0)}
.es-alles>summary{min-height:48px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;font-size:var(--s-text);font-weight:800;color:var(--blue);list-style:none}
.es-alles>summary::-webkit-details-marker{display:none}
.es-alles>summary::after{content:"▾"}
.es-alles[open]>summary::after{content:"▴"}
.es-an #fuer-euch .fe-titel{font-family:'Barlow Condensed',Inter,sans-serif;font-weight:800;font-size:calc(var(--s-teil)*1.22)}
.es-an #fe-bahn{display:flex;flex-direction:column;overflow:visible;height:auto!important;gap:10px;align-items:stretch}
.es-an #fe-bahn>div>*{flex:none;min-height:0;width:100%}
.es-an #fe-bahn .es-spaeter{display:none!important}
#fe-mehr{width:100%;justify-content:center;margin-top:10px}
#es-leiste{position:fixed;left:0;right:0;bottom:0;z-index:60;background:var(--surface,#fff);border-top:1px solid var(--rand-bedien,#7487a5);display:flex;justify-content:center;padding-bottom:env(safe-area-inset-bottom)}
#es-leiste button{flex:1;max-width:140px;min-width:0;min-height:64px;border:0;background:none;color:var(--text2);font-family:inherit;font-size:var(--s-klein);font-weight:600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;cursor:pointer;padding:4px 2px}
#es-leiste svg{width:24px;height:24px}
#es-leiste button[aria-current]{color:var(--blue);font-weight:800;box-shadow:inset 0 3px 0 var(--blue)}
#es-leiste button:focus-visible{outline:3px solid var(--blue);outline-offset:-4px}
#es-mehr-ab{outline:none!important}
html[data-theme="dark"] #es-leiste button[aria-current],html[data-theme="dark"] .es-alles>summary{color:#a9c4ff}
@media (prefers-color-scheme:dark){html:not([data-theme="light"]) #es-leiste button[aria-current],html:not([data-theme="light"]) .es-alles>summary{color:#a9c4ff}}
@media (min-width:480px){#ep-kopf.es-kopf{margin:0;border-radius:24px}.es-an #termine-karussell,.es-an #eltern-offline{margin-left:14px;margin-right:14px}}
@media (min-width:1280px){.es-an #ep-dash-body{margin-top:16px}.es-an #fuer-euch{order:-1}}
@media (prefers-reduced-motion:reduce){#es-adler,.es-flocke{animation:none}.es-flocke{display:none}}`;
  document.head.appendChild(st);
}
/* ── Szene ── */
/* Blick von der Seitenlinie: Mittellinie senkrecht, Tore links und rechts auf den kurzen Seiten (Charles 22.12.: standen erst an der langen Seite) */
function esFeld(farbe){
  const seite=`<path d="M93 254H130L116 292H74" fill="none" stroke="#fff" stroke-width="2"/><g class="es-tor" fill="none" stroke-linejoin="round"><path d="M91 235 76 240V262L91 258M80 253 62 259V285L80 280M76 240 62 259M76 262 62 285M71 247V270M66 253V278M76 251 62 272" stroke="#5f7ba6" stroke-width="1.2"/><path d="M91 258V235L80 253V280" stroke="#26364f" stroke-width="6"/><path d="M91 258V235L80 253V280" stroke="#fff" stroke-width="3.4"/></g>`;
  return `<path d="M95 250H295L335 330H55Z" fill="${farbe}" stroke="#fff" stroke-width="2"/><path d="M195 250V330" stroke="#fff" stroke-width="2"/><ellipse cx="195" cy="276" rx="34" ry="12" fill="none" stroke="#fff" stroke-width="2"/>${seite}<g transform="translate(390,0) scale(-1,1)">${seite}</g>`;
}
function esSzene(o){
  const m=o.monat, h=o.stunde, winter=m===12||m<=2, herbst=m>=9&&m<=11;
  /* Am breiten Bildschirm bleibt die Szene in ihrer Größe, Himmel und Boden laufen zu den Seiten weiter – gestreckt stand die Schrift auf Schnee */
  const breit=typeof matchMedia==="function"&&matchMedia("(min-width:480px)").matches;
  const S=(k,i)=>`<svg class="es-szene" data-szene="${k}" viewBox="0 0 390 330" preserveAspectRatio="xMidYMax ${breit?"meet":"slice"}" aria-hidden="true">${i}</svg>`;
  if(o.halle){
    let f=""; for(let x=22-74*14;x<1500;x+=74)f+=`<rect x="${x}" y="207" width="50" height="22" rx="3" fill="#7fa6e8"/>`;
    return S("halle",`<rect x="-1200" width="2790" height="330" fill="#1c3f94"/><path d="M-1200 198H1590" stroke="#2c50a8" stroke-width="6"/>${f}<rect x="-1200" y="236" width="2790" height="16" fill="#17306f"/><path d="M-1200 252H1590V330H-1200Z" fill="${o.kunst?"#2f8f5b":"#c98d4e"}"/>
      ${esFeld(o.kunst?"#2f8f5b":"#c98d4e")}
      <circle cx="236" cy="274" r="6.5" fill="#fff"/><path d="M236 270l3.4 2.5-1.3 4h-4.2l-1.3-4z" fill="#0f1f3d"/>`);
  }
  const nacht=h>=20||h<6, daemmer=!nacht&&(h<8||h>=(winter?16:18));
  const T=nacht?["#14235a","#1c2f70","#24397f"]:daemmer?["#1c3f94","#2c50a8","#f0a56b"]:["#1a56db","#1b5ccc","#8cc3f2"];
  const boden=winter?"#eaf3ff":herbst?"#8fa05a":"#57a869", berg=nacht?["#2b4482","#203a73"]:winter?["#6d8fc4","#3f6ba8"]:herbst?["#7d8fb0","#7a8a4c"]:["#6fa3cf","#3f8a5c"], baumF=herbst?["#c8622a","#d98b2b"]:winter?["#17426b","#17426b"]:["#1f6b45","#2a7f52"];
  const baum=(x,y,s,i)=>`<g transform="translate(${x},${y}) scale(${s})"><rect x="-3" y="-2" width="6" height="10" fill="#3b2a20"/>${herbst?`<circle cy="-22" r="19" fill="${baumF[i%2]}"/>`:`<path d="M0 -46L15 -20H8L20 0H-20L-8 -20H-15Z" fill="${baumF[i%2]}"/>`}${winter?'<path d="M0 -46L15 -20Q8 -25 4 -19Q-2 -26 -7 -20Q-10 -24 -15 -20Z" fill="#eaf3ff"/>':""}</g>`;
  const licht=nacht||daemmer?"#ffeeb0":"#cfd9ea";
  let extra=nacht?'<path d="M226 62A15 15 0 1 0 240 83A12.5 12.5 0 0 1 226 62Z" fill="#ffd66b"/>'+[[262,118],[300,70],[214,128],[250,30],[368,150],[340,64]].map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="1.6" fill="#fff"/>`).join(""):daemmer?'<circle cx="322" cy="222" r="19" fill="#ffd98a"/>':"";
  if(winter)for(let i=0;i<22;i++)extra+=`<circle class="es-flocke" cx="${200+(i*67)%190}" cy="${-10-(i*41)%300}" r="${1.4+(i%3)*.7}" fill="#fff" style="animation-delay:-${((i*.73)%9).toFixed(1)}s;animation-duration:${8+(i%4)*2}s"/>`;
  return S(nacht?"nacht":daemmer?"daemmerung":"tag",`<rect x="-1200" width="2790" height="330" fill="${T[0]}"/><rect x="-1200" y="120" width="2790" height="100" fill="${T[1]}"/><rect x="-1200" y="214" width="2790" height="44" fill="${T[2]}"/>${extra}
    <path d="M-1200 232H0Q60 212 130 230T270 222T390 230H1590V330H-1200Z" fill="${berg[0]}"/><path d="M-1200 242H0Q90 226 190 238T390 234H1590V330H-1200Z" fill="${berg[1]}"/>
    ${baum(26,246,.9,0)}${baum(58,250,.7,1)}${baum(352,246,1,0)}${baum(322,250,.66,1)}${baum(378,252,.7,0)}
    <path d="M-1200 246H1590V330H-1200Z" fill="${boden}"/>
    <path d="M150 250V203M240 250V203" stroke="#26364f" stroke-width="3"/><rect x="140" y="196" width="20" height="9" rx="2" fill="${licht}"/><rect x="230" y="196" width="20" height="9" rx="2" fill="${licht}"/>${esFeld("#2f8f5b")}`);
}
function esKopfHtml(){
  esStil();
  const b=(typeof appRoot==="function")?appRoot():"../";
  return `<div id="es-szene-slot">${esSzene({monat:new Date().getMonth()+1,stunde:new Date().getHours()})}</div>
    <button type="button" id="es-adler" onclick="if(typeof moinVorlesen==='function')moinVorlesen(this)" aria-label="Den Adler sprechen hören"><img src="${b}Maskottchen/varianten/adler_fliegt/adler_fliegt_klein.webp" alt="" onerror="this.parentNode.remove()"></button>`;
}
/* „Morgen“ / „Samstag“ / „In 9 Tagen“, darunter was – dieselben Daten wie die Terminkarte */
function esWann(datum){
  const n=Math.round((new Date(String(datum).slice(0,10)+"T00:00:00")-new Date(isoLokal()+"T00:00:00"))/864e5);
  return n<=0?"Heute":n===1?"Morgen":n<7?["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"][new Date(datum+"T00:00:00").getDay()]:"In "+n+" Tagen";
}
function esKopfFuellen(kids,termin){
  const g=document.getElementById("ep-gruss"), g2=document.getElementById("ep-gruss2"), u=document.getElementById("es-unter"), sz=document.getElementById("es-szene-slot"); if(!g||!g2)return;
  const namen=(kids||[]).map(k=>(k.kader&&k.kader.name)||"").filter(Boolean);
  if(namen.length)g.textContent="Hallo, Familie von "+namen.join(" & ");
  const jetzt=new Date(), halle=!!termin&&typeof elternHalle==="function"&&elternHalle(termin);
  if(sz)sz.innerHTML=esSzene({monat:jetzt.getMonth()+1,stunde:jetzt.getHours(),halle,kunst:halle&&elternKunstrasenHalle(termin)});
  if(!termin||!termin.datum){ g2.innerHTML="<span>Gerade kein Termin</span>"; if(u)u.textContent="Sobald etwas ansteht, steht es hier."; return; }
  const m=(typeof TM_META!=="undefined"&&TM_META[termin.typ])||{label:"Termin"}, ab=typeof _elAbgesagt==="function"&&_elAbgesagt(termin);
  const was=termin.typ==="training"?"Training":termin.typ==="spiel"?"Spiel gegen "+(termin.gegner||termin.titel||"?"):(termin.titel||termin.gegner||m.label);
  const d=new Date(termin.datum+"T00:00:00"), tag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]+", "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
  g2.innerHTML=`<span>${esWann(termin.datum)}</span><span>${esc(ab?was+" fällt aus":was)}</span>`;
  const beg=termin.uhrzeit?String(termin.uhrzeit).slice(0,5):"", ende=termin.uhrzeit_ende?String(termin.uhrzeit_ende).slice(0,5):"", tz=termin.treffzeit?String(termin.treffzeit).slice(0,5):"";
  const spiel=termin.typ==="spiel"||termin.typ==="turnier";
  const zeit=tz?`Treffen ${tz}${beg?` · ${spiel?"Anstoß":"Beginn"} ${beg}`:""} Uhr`:beg?`${beg}${ende?" bis "+ende:""} Uhr`:"";
  const wo=[termin.ort?String(termin.ort).split(",")[0]:"",termin.platz||""].filter(Boolean).join(", ");
  if(u)u.innerHTML=ab?esc(tag):`${esc(tag)}${zeit?" · "+esc(zeit):""}${wo?"<br>"+esc(wo):""}`;
}
/* ── Kind-Zeile: Trikot, Name, Stand; die vier Antworten stehen offen, solange eine fehlt, sonst hinter einem Knopf ── */
function esTrikot(nr){ return `<svg viewBox="-24 -24 48 48" aria-hidden="true"><path d="M-14 -16L-6 -20Q0 -15 6 -20L14 -16L22 -6L15 1L12 -2V20H-12V-2L-15 1L-22 -6Z" fill="#1a56db" stroke="#0f2a6b" stroke-width="1.4" stroke-linejoin="round"/><text y="12" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="19" fill="#fff">${nr==null?"":esc(String(nr))}</text></svg>`; }
function esKindZeile(o){
  const zu=!!(o.st||o.giltZu), id=`es-antw-${o.termin}-${o.kind}`;
  return `<div class="es-kind">${esTrikot(o.nr)}<div class="es-kind-text"><div class="es-name">${esc(o.name||"Kind")}</div><div class="es-stand" style="color:${o.farbe}">${o.stand}</div></div>
      ${zu?`<button type="button" class="btn es-aendern" aria-expanded="false" aria-controls="${id}" onclick="esAntwortZeigen(this)">${o.st?"Ändern":"Absagen"}</button>`:""}</div>
      <div id="${id}" class="es-antwort" ${zu?"hidden":""}>${o.knoepfe}</div>`;
}
function esAntwortZeigen(k){
  const b=document.getElementById(k.getAttribute("aria-controls")); if(!b)return;
  b.hidden=!b.hidden; k.setAttribute("aria-expanded",String(!b.hidden));
}
/* ── Was muss mit? Drei Dinge: Wetter, Schuhe, Trinkflasche. Das Wetter kommt nach (wetterInto liefert die Vorhersage) ── */
const ES_BILD={
  muetze:'<path d="M6 25Q6 8 18 8T30 25Z" fill="#1a56db"/><rect x="4" y="23" width="28" height="7" rx="3.5" fill="#0f2a6b"/><circle cx="18" cy="7" r="4" fill="#9db9f2"/>',
  jacke:'<path d="M12 5H24L33 13 29 20 26 18V32H10V18L7 20 3 13Z" fill="#1a56db"/><path d="M18 6V32" stroke="#fff" stroke-width="2"/><path d="M12 5Q18 12 24 5" fill="none" stroke="#0f2a6b" stroke-width="3"/>',
  regen:'<path d="M12 5H24L33 13 29 20 26 18V32H10V18L7 20 3 13Z" fill="#d99b1c"/><path d="M18 6V32" stroke="#0f2a6b" stroke-width="2"/>',
  kappe:'<path d="M6 22Q6 9 17 9T28 22Z" fill="#1a56db"/><path d="M17 22H34Q33 27 24 26L6 25V22Z" fill="#0f2a6b"/>',
  schoner:'<path d="M9 5H17V29Q13 33 9 29ZM20 5H28V29Q24 33 20 29Z" fill="#1a56db"/><path d="M9 11H17M20 11H28" stroke="#fff" stroke-width="2"/>',
  schuh:'<path d="M4 12L14 10Q19 18 29 19Q34 20 33 26H4Z" fill="#c2410c"/><path d="M4 26H33" stroke="#0f1f3d" stroke-width="2"/>',
  nocken:'<path d="M4 11L14 9Q19 17 29 18Q34 19 33 24H4Z" fill="#c2410c"/><path d="M7 25V29M14 25V29M22 25V29M29 25V29" stroke="#0f1f3d" stroke-width="3"/>',
  flasche:'<rect x="12" y="10" width="13" height="23" rx="4" fill="#2f86b8"/><rect x="14" y="3" width="9" height="7" rx="2" fill="#0f2a6b"/><path d="M12 18H25" stroke="#fff" stroke-width="2"/>'
};
function esSchuhe(t){
  const pl=String(t.platz||"").toLowerCase(), u=t.untergrund;
  if(typeof elternKunstrasenHalle==="function"&&elternKunstrasenHalle(t))return ["nocken","Schuhe für Kunstrasen"];
  if((typeof elternHalle==="function"&&elternHalle(t))||/halle/.test(pl))return ["schuh","Hallenschuhe, helle Sohle"];
  if(u==="kunstrasen"||/kunst/.test(pl))return ["nocken","Schuhe für Kunstrasen"];
  if(u==="rasen"||/rasen/.test(pl))return ["nocken","Schuhe mit Nocken"];
  return ["nocken","Fußball\u00adschuhe"];
}
function esWetterDing(w){
  if(!w)return ["schoner","Schienbein\u00adschoner"];
  const g=w.hour?w.temp:(w.tmin!=null?w.tmin:w.tmax), regen=w.rain!=null&&w.rain>=55;
  if(g!=null&&g<5)return ["muetze",`Mütze, es wird ${g}°`];
  if(regen)return ["regen",`Regenjacke, ${w.rain} % Regen`];
  if(g!=null&&g<=12)return ["jacke",`Lange Sachen, ${g}°`];
  if(g!=null&&g>=21)return ["kappe",`Kappe, es wird ${g}°`];
  return ["schoner","Schienbein\u00adschoner"];
}
function _esDing(x,id){ return `<div${id?` id="${id}"`:""}><svg viewBox="0 0 36 36" aria-hidden="true">${ES_BILD[x[0]]}</svg>${esc(x[1])}</div>`; }
function esPackenHtml(t){
  if(!t||!["training","spiel","turnier"].includes(t.typ))return "";
  const halle=typeof elternHalle==="function"&&elternHalle(t);
  return `<div class="es-packen" role="group" aria-label="Was muss mit?">${_esDing(halle?["jacke","Jacke für die Pausen"]:esWetterDing(null),halle?"":"es-wetter")}${_esDing(esSchuhe(t))}${_esDing(["flasche","Trink\u00adflasche"])}</div>`;
}
function esWetter(w){ const e=document.getElementById("es-wetter"); if(e&&w)e.outerHTML=_esDing(esWetterDing(w),"es-wetter"); }
/* ── „Für euch“ als Liste: zwei Karten offen, der Rest auf einen Tipp ── */
const ES_INFO=["video-slot","skill-feier-slot","lob-slot","fund-hinweis-slot","boerse-hinweis-slot","push-hinweis-slot"];
const ES_ZAHL=["","Eine Sache braucht","Zwei Dinge brauchen","Drei Dinge brauchen","Vier Dinge brauchen","Fünf Dinge brauchen","Sechs Dinge brauchen"];
function esFuerEuch(karten){
  const sek=document.getElementById("fuer-euch"), n=karten.length, alle=window._feAlle===true; if(!sek)return;
  const tun=karten.filter(k=>!ES_INFO.includes((k.parentElement||{}).id)).length, titel=tun?(ES_ZAHL[tun]||tun+" Dinge brauchen")+" euch":"Neu für euch";
  const t=sek.querySelector(".fe-titel"); if(t&&t.textContent!==titel)t.textContent=titel;
  const z=document.getElementById("fe-zahl"), zt=tun?"Für euch":""; if(z&&z.textContent!==zt)z.textContent=zt;   // der Name, auf den Hilfe und Chats verweisen
  karten.forEach((k,i)=>{ const weg=!alle&&i>=2; if(k.classList.contains("es-spaeter")!==weg)k.classList.toggle("es-spaeter",weg); });
  let m=document.getElementById("fe-mehr"); const rest=n-2;
  if(rest>0&&!alle){
    if(!m){ m=document.createElement("button"); m.type="button"; m.id="fe-mehr"; m.className="btn"; m.onclick=()=>{ window._feAlle=true; fuerEuchSync(); const k=fuerEuchKarten()[2]; if(k){ k.tabIndex=-1; try{k.focus({preventScroll:true});}catch(e){} } }; sek.appendChild(m); }
    const x=`${rest} weitere${rest===1?" Karte":" Karten"} zeigen ▾`; if(m.textContent!==x)m.textContent=x;
  } else if(m)m.remove();
}
/* ── Leiste unten ── */
function esLeisteHtml(){
  const s=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
  return `<nav id="es-leiste" aria-label="Schnellzugriff">
    <button type="button" aria-current="page" onclick="window.scrollTo({top:0,behavior:'smooth'})">${s('<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>')}Heute</button>
    <button type="button" onclick="elternTermineOpen()">${s('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>')}Termine</button>
    <button type="button" onclick="if(typeof spieltagGalerieOpen==='function')spieltagGalerieOpen()">${s('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l2-3h4l2 3"/><circle cx="12" cy="13" r="3.4"/>')}Fotos</button>
    <button type="button" onclick="elternKabineStart()">${s('<path d="M8 4 3 8l3 4 2-1v9h8v-9l2 1 3-4-5-4q-4 4-8 0z"/>')}Kabine</button>
    <button type="button" onclick="esMehr()">${s('<path d="M4 7h16M4 12h16M4 17h16"/>')}Mehr</button></nav>`;
}
function esMehr(){
  const z=document.getElementById("es-mehr-ab"); if(!z)return;
  z.scrollIntoView({block:"start",behavior:"smooth"}); try{ z.focus({preventScroll:true}); }catch(e){}
}
function elternStartModulDa(){ return true; }
