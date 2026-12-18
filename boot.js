/* ═══════════════════════════════════════════════════════════
   ADLER BOOT & ORGA LAYER (Modularisierung 8/8 – Schlussstein)
   INIT (Mode-Routing, Trainingsbibliothek), Team-Modul (Block G),
   Anwesenheits-Tracker, Trainingsplanung, PIN-Gate,
   Trainings-Bewertung, Auto-Trainingsvorschlag, PWA-Setup (SW-Reg.).
   Laedt als LETZTES Skript – orchestriert den App-Start.
   ═══════════════════════════════════════════════════════════ */


/* ═══════════════════════════════════
   INIT
═══════════════════════════════════ */


let CUSTOM_FORMS=[];
/* v585: Ob die Datenbank wirklich geantwortet hat. Der Bibliotheks-Abgleich entscheidet
   „neu oder vorhanden" anhand von CUSTOM_FORMS – eine leere Liste, weil die Antwort noch
   unterwegs oder ausgeblieben ist, sähe sonst genauso aus wie eine leere Datenbank. Genau
   so entstanden am 14. und 15.09. zweimal 24 Dubletten. */
let CUSTOM_FORMS_OK=false, _customFormsLaden=null;
function customFormsGeladen(){ return _customFormsLaden||Promise.resolve(); }
let activeTF=null; // bewusst KEINE Vorbelegung: 100+ Übungen aufgeklappt erschlagen – erst Kategorie wählen oder suchen
// FEAT AC-Folge: EINE gemeinsame Formenliste (Bibliothek + eigene/KI-Übungen).
// Die Planung ist index-basiert – deshalb MUSS ueberall dieselbe Liste (gleicher
// Index-Raum) genutzt werden, sonst zeigt ein Slot die falsche Uebung.
function tpAllForms(){ return (typeof TRAININGSFORMEN!=="undefined"?TRAININGSFORMEN:[]).concat(typeof CUSTOM_FORMS!=="undefined"?CUSTOM_FORMS:[]); }

async function loadCustomForms(){
  const lauf=_loadCustomForms();
  _customFormsLaden=lauf;
  return lauf;
}
async function _loadCustomForms(){
  try{
    /* v586: Reihenfolge = id, ausdrücklich. Ohne `order` liefert PostgREST die Zeilen in
       der Reihenfolge, in der sie physisch liegen – und die ändert sich, sobald eine Zeile
       aktualisiert wird (der Abgleich tut das seit v585). Solange Pläne den Index als
       Hinweis tragen, muss die Liste an jedem Gerät gleich sortiert sein. */
    const r=await fetch(SB_URL+'/rest/v1/trainingsformen?select=*&order=id.asc',{
      headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}
    });
    if(r.ok){
      CUSTOM_FORMS=(await r.json()||[]).slice().sort((a,b)=>Number(a&&a.id||0)-Number(b&&b.id||0));
      CUSTOM_FORMS_OK=true;
    }
    else CUSTOM_FORMS_OK=false;
  }catch(e){CUSTOM_FORMS=[]; CUSTOM_FORMS_OK=false;}
  // PO: Eigene/KI-Übungen ohne Zeichnung – KI liefert jetzt eine skizze-Spec (Spalte
  // trainingsformen.skizze), ältere und handangelegte bekommen die Kategorie-Symbolskizze.
  try{
    /* PO v412: „die Zeichnung ist falsch weil nirgendwo gepasst werden soll."
       Die Zeichnung war gar nicht seine – ohne eigene Skizze sprang bisher das
       KATEGORIE-Symbolbild ein (SKZ_KAT), und das der Kategorie „raute" enthält nun mal
       Pass-Pfeile. Beschriftet war es mit „Symbolskizze", aber niemand liest ein Bild als
       „das ist NICHT deine Übung" – ein plausibel aussehendes falsches Bild ist schlimmer
       als gar keines. Ohne echte Skizze bleibt das Feld jetzt leer; die Detailansicht
       bietet stattdessen an, eine zu zeichnen. */
    CUSTOM_FORMS.forEach(f=>{
      if(f.svg&&f.svg.length>10)return;
      /* v1029 (Tiefenprüfung S6): Die Skizze kommt aus der Datenbank – vor dem Zeichnen durch die Grenze in
         data.js (skzSpecSaeubern). f.skizze selbst bleibt, wie sie ist, damit ein Speichern aus dem Editor nichts
         verliert; gezeichnet wird nur die gesäuberte Fassung (am Bestand vom 12.12. Zeichen für Zeichen dasselbe Bild). */
      const sp=(f.skizze&&typeof f.skizze==="object")?skzSpecSaeubern(f.skizze):null;
      f.svg=sp?_skz(sp):"";
    });
  }catch(e){}
  renderTraining();
}

/* v640 – PO 27.09.: „Angelegte Übungen müssen auch einen Bearbeiten-Button bekommen."
   Dieselbe Maske wie beim Erfassen, gefüllt mit der Übung. TF_EDIT_IDX sagt saveCustomTraining,
   dass es ändern statt anfügen soll. Der NAME bleibt gesperrt, sobald die Übung in einem Plan
   oder in einer Bewertung steht: seit v586 finden Pläne ihre Übungen über den Namen – eine
   Umbenennung risse sie los, und der eindeutige Name in der Datenbank würde eine Dublette
   ohnehin ablehnen. */
window.TF_EDIT_IDX=null;
/* Bearbeitbar ist, was in der Tabelle trainingsformen steht (Zahl als id) oder hier erfasst
   wurde. Die mitgelieferten Übungen aus data.js tragen Kennungen wie „tf001“ – sie haben keine
   Zeile, die ein PATCH treffen könnte. */
function uebungEditierbar(f){ return !!f&&(f.custom===true||/^\d+$/.test(String(f.id==null?"":f.id))); }
function uebungBearbeiten(formIdx){
  var f=tpAllForms()[formIdx];
  if(!uebungEditierbar(f)){toast("Diese Übung gehört zur mitgelieferten Bibliothek und lässt sich nicht bearbeiten","info");return;}
  document.getElementById("uebung-modal")?.remove();
  openAddTraining();
  window.TF_EDIT_IDX=formIdx;
  _tfFuellen(f);
  /* v716 (PO 02.10.): Der Name ist wieder änderbar. Steht die Übung schon in Plänen oder
     Bewertungen, nimmt uebung_umbenennen sie dort mit – der Hinweis sagt, wie oft. */
  var plaene=tpGetExerciseHistory(formIdx).length, komm=(typeof tpUebungKommentare==="function")?tpUebungKommentare(formIdx).length:0;
  var nf=document.getElementById("tf-name"); if(nf)nf.readOnly=false;
  var nh=document.getElementById("tf-name-hinweis");
  if(nh){ nh.hidden=!(plaene||komm); nh.textContent=(plaene||komm)?`Steht in ${plaene} Plan${plaene===1?"":"en"}${komm?` und ${komm} Bewertung${komm===1?"":"en"}`:""} – ein neuer Name wird dort mitgenommen.`:""; }
  var t=document.getElementById("tf-titel"); if(t)t.textContent="✏️ Übung bearbeiten";
  var k=document.getElementById("tf-haupt"); if(k)k.innerHTML='<i class="ti ti-check"></i>Änderungen speichern';
  var vk=document.getElementById("tf-variante"); if(vk)vk.hidden=false;   // v722: Kopieren auch von hier
}
/* v640 – PO: „Auch Übung kopieren macht Sinn. Dann wird eine neue Übung angelegt als
   Alternative, die man dann bearbeiten kann." Geht bei JEDER Übung, auch den mitgelieferten:
   die Maske öffnet gefüllt, aber als neue Übung mit freiem Namen „… (Variante)“; erst
   „Übung erfassen“ legt sie an. Das Original bleibt unberührt. */
function _tfFreierName(basis){
  var namen=new Set(tpAllForms().map(function(f){return _tfNormName(f.name);}));
  var n=basis+" (Variante)", i=2;
  while(namen.has(_tfNormName(n))){ n=basis+" (Variante "+i+")"; i++; }
  return n;
}
function uebungKopieren(formIdx){
  var f=tpAllForms()[formIdx]; if(!f)return;
  document.getElementById("uebung-modal")?.remove();
  openAddTraining();
  /* v722: Aus dem Bearbeiten heraus kopiert – ohne das hier schriebe „Übung erfassen“ in das
     Original statt eine neue Übung anzulegen. */
  window.TF_EDIT_IDX=null;
  var nh=document.getElementById("tf-name-hinweis"); if(nh)nh.hidden=true;
  _tfFuellen(f);
  var nf=document.getElementById("tf-name"); if(nf){ nf.readOnly=false; nf.value=_tfFreierName(f.name); }
  var t=document.getElementById("tf-titel"); if(t)t.textContent="📋 Variante von „"+f.name+"“";
  tfKiModus("variante",f.name);   // v722: das KI-Feld fragt jetzt nach der Änderung
  var k=document.getElementById("tf-haupt"); if(k)k.innerHTML='<i class="ti ti-check"></i>Übung erfassen';
}
/* v722 (PO 02.10.): „Wenn ich eine Übung kopieren will … öffnet sich die gleiche Übung als
   Alternative, die ich dann nochmal ändern kann und mit einem KI-Feld die Variation oder Änderung
   einsprechen kann.“ Das KI-Feld oben im Formular hat zwei Gesichter: bei einer neuen Übung
   beschreibt man sie ganz („die KI füllt alles aus“), bei einer Kopie nur, was anders sein soll –
   die KI bekommt dann die ganze Übung mit (ki-uebung, modus „variante“) und ändert nur das. */
function tfKiModus(modus,name){
  window.TF_KI_MODUS=modus==="variante"?"variante":"neu";
  const v=window.TF_KI_MODUS==="variante";
  const t=document.getElementById("tf-ki-t"), sub=document.querySelector(".tf-ki .tf-ki-s"), feld=document.getElementById("tf-ki-text"), los=document.getElementById("tf-ki-los"), st=document.getElementById("tf-ki-stand");
  if(t)t.textContent=v?"✨ Was soll anders sein?":"✨ Beschreib die Übung – die KI füllt alles aus";
  if(sub)sub.textContent=v?`Sprich oder tipp nur die Änderung – die KI kennt „${name||"die Übung"}“ und passt Ablauf, Kinder, Feld und Skizze an. Was du nicht nennst, bleibt.`:"Aufbau, Ablauf, wie viele Kinder, was du coachst. Name, Felder und Skizze entstehen daraus; danach änderst du, was nicht passt.";
  if(feld){ feld.value=""; feld.placeholder=v?"Zum Beispiel: Statt Minitore zwei Jugendtore, nur 4 Kinder, der Verteidiger startet hinter dem Ball.":"Zum Beispiel: Vier Hütchen in einer Reihe, jedes Kind dribbelt im Slalom durch und schießt aufs Minitor. Danach außen zurück. Acht Kinder, Feld 20 mal 15."; }
  if(los)los.innerHTML=v?'<i class="ti ti-sparkles"></i>Änderung einarbeiten':'<i class="ti ti-sparkles"></i>KI-Auswertung';
  if(st)st.textContent="";
}
/* v720: Felder „Kinder je Station von–bis“ und „mit Torwart“. Gespeicherte Werte gewinnen; sonst
   liest tpSpielerAusText den Text vor. Von Hand Getipptes (data-hand) überschreibt das Tippen im
   Textfeld nicht mehr. */
function tfSpielerZahlSetzen(f){
  const mn=document.getElementById("tf-min"), mx=document.getElementById("tf-max"), tw=document.getElementById("tf-tw");
  if(!mn||!mx||!tw)return;
  [mn,mx,tw].forEach(e=>{ delete e.dataset.hand; });
  const a=Number(f&&f.spieler_min)||0, b=Number(f&&f.spieler_max)||0;
  if(a>0&&b>=a){ mn.value=a; mx.value=b; tw.checked=!!f.mit_torwart; [mn,mx,tw].forEach(e=>{ e.dataset.hand="1"; }); return; }
  mn.value=""; mx.value=""; tw.checked=!!(f&&f.mit_torwart);
  tfSpielerAbleiten();
}
function tfSpielerAbleiten(){
  const mn=document.getElementById("tf-min"), mx=document.getElementById("tf-max"), tw=document.getElementById("tf-tw");
  const txt=document.getElementById("tf-spieler"); if(!mn||!mx||!tw||!txt)return;
  const t=tpSpielerAusText(txt.value), name=(document.getElementById("tf-name")||{}).value||"";
  if(!mn.dataset.hand&&!mx.dataset.hand){ mn.value=t.sicher?t.min:""; mx.value=t.sicher?t.max:""; }
  if(!tw.dataset.hand)tw.checked=t.tw||/\d\s*\+\s*1\b|torw|torh(?:ü|ue)ter/i.test(name);
}
function tfSpielerZahlLesen(){
  const mn=document.getElementById("tf-min"), mx=document.getElementById("tf-max"), tw=document.getElementById("tf-tw");
  if(!mn||!mx||!tw)return {};
  let a=parseInt(mn.value,10), b=parseInt(mx.value,10);
  if(!(a>0)&&b>0)a=b; if(!(b>0)&&a>0)b=a;
  if(!(a>0))return {spieler_min:null,spieler_max:null,mit_torwart:tw.checked};
  a=Math.min(30,a); b=Math.min(30,Math.max(a,b));
  return {spieler_min:a,spieler_max:b,mit_torwart:tw.checked};
}
function _tfFuellen(f){
  var setz=function(id,v){var el=document.getElementById(id); if(el){el.value=(v==null?"":String(v)); if(typeof feldWachsen==="function"&&el.tagName==="TEXTAREA")feldWachsen(el);}};
  setz("tf-name",f.name); setz("tf-ablauf",f.ablauf); setz("tf-varianten",f.varianten); setz("tf-coaching",f.coaching);
  setz("tf-spieler",f.spieler); setz("tf-feld",f.feld); setz("tf-dauer",f.dauer);
  tfSpielerZahlSetzen(f);   // v720
  var kat=document.getElementById("tf-kat"); if(kat&&[...kat.options].some(function(o){return o.value===f.kat;}))kat.value=f.kat;
  if(f.spass)setz("tf-spass",f.spass); if(f.diff)setz("tf-diff",f.diff);
  /* Mitgelieferte Übungen tragen oft nur eine fertige Zeichnung (svg) ohne Beschreibung –
     die lässt sich nicht bearbeiten, die Kopie startet dann ohne Skizze. */
  var spec=(f.skizze&&typeof f.skizze==="object")?f.skizze:(typeof skzSpecVon==="function"?skzSpecVon(f):null);
  window.TF_SKIZZE=spec?JSON.parse(JSON.stringify(spec)):null;
  if(typeof tfSkizzeVorschau==="function")tfSkizzeVorschau();
}
async function uebungAendern(formIdx,form){
  var f=tpAllForms()[formIdx]; if(!f)return;
  /* v716: Neuer Name → erst überall umbenennen (Pläne, Bewertungen, Vorlagen, Einordnung), dann
     den Rest speichern. Schlägt das Umbenennen fehl, bleibt alles beim Alten. */
  if(form.name!==f.name){
    if(tpAllForms().some(function(x){return x!==f&&_tfNormName(x.name)===_tfNormName(form.name);})){toast("Diesen Namen trägt schon eine Übung – bitte einen anderen wählen","err");return;}
    if(f.id&&/^\d+$/.test(String(f.id))){
      try{
        var rr=await fetch(SB_URL+'/rest/v1/rpc/uebung_umbenennen',{method:'POST',headers:sbAuthHeaders(),body:JSON.stringify({p_alt:f.name,p_neu:form.name})});
        if(typeof sbCheck401==="function"&&sbCheck401(rr))return;
        if(!rr.ok){toast("Umbenennen fehlgeschlagen – nichts geändert","err");return;}
        var erg={}; try{erg=await rr.json()||{};}catch(e){}
        window._uebungAlias=Object.assign({},window._uebungAlias||{}); window._uebungAlias[f.name]=form.name;
        ["_uebungMeta","_uebungArt","_uebungBetreuung"].forEach(function(k){ var o=window[k]; if(o&&Object.prototype.hasOwnProperty.call(o,f.name)){ o[form.name]=o[f.name]; delete o[f.name]; } });
        if(Array.isArray(window._uebungArchiv))window._uebungArchiv=window._uebungArchiv.map(function(n){return n===f.name?form.name:n;});
        if(typeof _tpEinsatz!=="undefined")_tpEinsatz=null;   // Historie neu aus den Plänen lesen
        var mit=(erg.plaene||0)+(erg.bewertungen||0)+(erg.vorlagen||0);
        if(mit)toast(`✏️ Umbenannt – mitgenommen in ${erg.plaene||0} Plänen, ${erg.bewertungen||0} Bewertungen, ${erg.vorlagen||0} Vorlagen`);
      }catch(e){toast("Offline – Änderung nicht gespeichert","err");return;}
    }
  }
  var patch={name:form.name,kat:form.kat,ablauf:form.ablauf,varianten:form.varianten,coaching:form.coaching,
    spieler:form.spieler,feld:form.feld,dauer:form.dauer,spass:form.spass,diff:form.diff,kurz:form.kurz,skizze:form.skizze,
    spieler_min:form.spieler_min,spieler_max:form.spieler_max,mit_torwart:form.mit_torwart};   // v720
  if(f.tags==="Import")patch.tags="Import (bearbeitet)";   // v585: der Abgleich zieht sie dann nicht mehr nach
  if(f.id){
    try{
      var r=await fetch(SB_URL+'/rest/v1/trainingsformen?id=eq.'+encodeURIComponent(f.id),{method:'PATCH',headers:sbAuthHeaders(),body:JSON.stringify(patch)});
      if(typeof sbCheck401==="function"&&sbCheck401(r))return;
      if(!r.ok){toast(r.status===409?"Diesen Namen trägt schon eine andere Übung":"Nicht gespeichert – bitte nochmal","err");return;}
    }catch(e){toast("Offline – Änderung nicht gespeichert","err");return;}
  }
  Object.assign(f,patch);
  try{ f.svg=f.skizze?_skz(f.skizze):""; }catch(e){}
  closeAddTraining();
  renderTraining();
  toast("Übung geändert ✓");
}
async function saveCustomTraining(){
  var name=document.getElementById('tf-name').value.trim();
  if(!name){toast('Bitte Name eingeben','err');return;}
  var form={
    name:name,kat:document.getElementById('tf-kat').value,
    ablauf:document.getElementById('tf-ablauf').value,
    varianten:document.getElementById('tf-varianten').value,
    coaching:document.getElementById('tf-coaching').value,
    spieler:document.getElementById('tf-spieler').value,
    ...tfSpielerZahlLesen(),   // v720: Kinder je Station von–bis, mit Torwart
    feld:document.getElementById('tf-feld').value,
    dauer:document.getElementById('tf-dauer').value,
    spass:parseInt(document.getElementById('tf-spass').value),
    diff:parseInt(document.getElementById('tf-diff').value),
    custom:true,focus:false,tags:'Eigene Übung',
    kurz:document.getElementById('tf-ablauf').value.slice(0,80),
    /* v409: die selbst getippte oder aus einer Vorlage geladene Skizze. Die Spalte
       `skizze` (jsonb) gab es schon – gefüllt hat sie nur nie jemand. */
    skizze:(window.TF_SKIZZE&&typeof window.TF_SKIZZE==="object")?window.TF_SKIZZE:null
  };
  if(window.TF_EDIT_IDX!=null){ await uebungAendern(window.TF_EDIT_IDX,form); return; }
  /* v640: Eine Kopie mit unverändertem Namen scheiterte sonst am eindeutigen Namen in der
     Datenbank und landete still „nur lokal“. */
  if(tpAllForms().some(function(f){return _tfNormName(f.name)===_tfNormName(name);})){toast("Diesen Namen trägt schon eine Übung – bitte einen anderen wählen","err");return;}
  try{
    // Trainer-Token statt anon (RLS: trainingsformen schreibbar nur fuer is_trainer). Kein svg-Feld (Spalte existiert nicht).
    // return=representation: die id kommt zurueck und die Uebung ist sofort nachtraeglich
    // bearbeitbar (Skizze nachtragen) – vorher ging das erst nach einem Neuladen.
    var res=await fetch(SB_URL+'/rest/v1/trainingsformen',{
      method:'POST',
      headers:sbAuthHeaders({'Prefer':'return=representation'}),
      body:JSON.stringify(form)
    });
    if(!res.ok){toast("Cloud-Speicherung fehlgeschlagen – nur lokal gespeichert","info");}
    else{ try{const zeile=(await res.json())[0]; if(zeile&&zeile.id)form.id=zeile.id;}catch(e){} }
  }catch(e){toast("Offline – Übung nur lokal gespeichert","info");}
  // Bild sofort mitrechnen, damit die neue Übung in der Liste nicht erst nach einem
  // Neuladen ihre Skizze zeigt. OHNE eigene Skizze bleibt es leer (v412) – siehe oben.
  try{ form.svg=form.skizze?_skz(form.skizze):""; }catch(e){}
  CUSTOM_FORMS.push(form);
  closeAddTraining();
  renderTraining();
  toast("Übung erfasst ✓");
}

function openAddTraining(){
  document.getElementById('training-modal').style.display='block';
  var ki=document.getElementById('tf-ki-stand'); if(ki)ki.textContent='';   // v639: KI-Kasten oben startet leer
  window.TF_SKIZZE=null;                                   // jede Übung startet ohne Skizze
  tfKiModus("neu");                                        // v722: KI-Feld wieder für eine neue Übung
  var vk=document.getElementById("tf-variante"); if(vk)vk.hidden=true;   // nur beim Bearbeiten sichtbar
  tfSpielerZahlSetzen({});                                 // v720: leere Felder, liest den Text beim Tippen
  if(typeof tfSkizzeVorschau==="function")tfSkizzeVorschau(); // Welle 2 – ungeschützt reißt es den Dialog mit
}
function closeAddTraining(){
  if(typeof tfKiStopp==="function")tfKiStopp();   // v639: ein laufendes Diktat endet mit der Maske
  document.getElementById('training-modal').style.display='none';
  window.TF_SKIZZE=null;
  window.TF_EDIT_IDX=null;   // v640: die nächste Maske erfasst wieder neu
  var t=document.getElementById('tf-titel'); if(t)t.textContent='➕ Eigene Übung';
  var k=document.getElementById('tf-haupt'); if(k)k.innerHTML='<i class="ti ti-check"></i>Übung erfassen';
  var nf=document.getElementById('tf-name'); if(nf)nf.readOnly=false;
  var nh=document.getElementById('tf-name-hinweis'); if(nh)nh.hidden=true;
  if(typeof tfSkizzeVorschau==="function")tfSkizzeVorschau();
  ['tf-ki-text','tf-name','tf-ablauf','tf-varianten','tf-coaching','tf-spieler','tf-feld','tf-dauer'].forEach(function(id){
    var el=document.getElementById(id);if(el)el.value='';
  });
  document.getElementById('tf-spass').value='5';
  document.getElementById('tf-diff').value='2';
  document.getElementById('tf-kat').value='raute';
}

/* setTF/ftag-Filter entfernt (PO-Umbau) – die Datenbank filtert über Gruppen-Kacheln (TF_GRUPPEN). */

// Trainings-Periodisierung: Saison-Themenplan (ein Schwerpunkt je Monat) – zeigt oben im Trainings-Tab.
const PERIOD_CATS={aufwaermen:'Aufwärmen',raute:'Raute & Grundordnung',passspiel:'Passspiel',wahrnehmung:'Wahrnehmung & IQ',technik:'Technik & Ball',pressing:'Pressing & Umschalten',spass:'Spass & Wettbewerb',torwart:'Torwart',individual:'Individual',mindset:'Mindset'};
async function periodLoad(){
  const box=document.getElementById("period-banner"); if(!box)return;
  const monat=new Date().toISOString().slice(0,7);
  let cur=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/periodisierung?monat=eq.${monat}&select=*`,{headers:sbAuthHeaders()});if(r.ok)cur=(await r.json())[0];}catch(e){}
  const monName=new Date().toLocaleDateString("de-DE",{month:"long",year:"numeric"});
  window._periodKat=cur&&cur.kategorie?cur.kategorie:null; // fürs Schwerpunkt-Badge auf den Übungskarten
  if(cur){
    box.innerHTML=`<div style="display:flex;align-items:flex-start;gap:8px"><div style="flex:1"><strong>🎯 Schwerpunkt ${esc(monName)}: ${esc(cur.thema)}</strong>${cur.kategorie?`<div style="font-size:var(--s-klein);margin-top:2px">Passende Übungen: <b>${esc(PERIOD_CATS[cur.kategorie]||cur.kategorie)}</b> – über die Kategorien unten filtern.</div>`:""}</div><button onclick="periodOpen()" class="btn btn-sm" style="flex:none">📅 Plan</button></div>`;
  }else{
    /* v682: ohne Schwerpunkt kein Kasten – der Themenplan steht als Kachel unter „Werkzeuge“,
       der Hinweis darüber war derselbe Weg ein zweites Mal. */
    box.innerHTML="";
  }
  // v650: läuft ein Trainingsblock, steht er an dieser Stelle (md-block.js, Welle 2)
  if(typeof blockBannerRender==="function")blockBannerRender();
}
async function periodOpen(){
  if(!sbToken()){toast("Bitte als Trainer anmelden","err");return;}
  document.getElementById("period-modal")?.remove();
  const modal=document.createElement("div");modal.id="period-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Saison-Themenplan");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10000;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const fld="width:100%;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text);box-sizing:border-box";
  const opts=Object.entries(PERIOD_CATS).map(([k,v])=>`<option value="${k}">${v}</option>`).join("");
  const card=document.createElement("div");
  card.style.cssText="background:var(--surface);color:var(--text);max-width:480px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  card.innerHTML=`${mdlHead("period-modal","📅","Saison-Themenplan","Ein Schwerpunkt je Monat · steht dann oben unter Übungen","#2563eb")}
    <div id="period-list" style="margin-bottom:12px"><div style="color:var(--text3);font-size:var(--s-text)">Lade…</div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
      <label style="font-size:var(--s-klein);color:var(--text2)">Monat<input type="month" id="period-monat" value="${new Date().toISOString().slice(0,7)}" style="${fld}"></label>
      <label style="font-size:var(--s-klein);color:var(--text2)">Kategorie<select id="period-kat" style="${fld}"><option value="">—</option>${opts}</select></label>
    </div>
    <label style="font-size:var(--s-klein);color:var(--text2)">Thema<input id="period-thema" placeholder="z. B. Dribbling & 1-gegen-1" style="${fld}"></label>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
      <button class="btn btn-p" onclick="periodSave()"><i class="ti ti-plus"></i>Speichern</button>
      <button class="btn btn-sm" onclick="document.getElementById('period-modal').remove()">Schließen</button>
    </div>`;
  modal.appendChild(card);document.body.appendChild(modal);
  periodListRender();
}
async function periodListRender(){
  const box=document.getElementById("period-list"); if(!box)return;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/periodisierung?select=*&order=monat.asc`,{headers:sbAuthHeaders()});if(sbCheck401(r))return;if(r.ok)rows=await r.json();}catch(e){}
  if(!rows.length){box.innerHTML='<div style="color:var(--text3);font-size:var(--s-text);padding:6px 0">Noch keine Monate geplant.</div>';return;}
  const fmtM=m=>{const p=String(m).split("-");return p.length===2?new Date(p[0],p[1]-1,1).toLocaleDateString("de-DE",{month:"short",year:"2-digit"}):m;};
  box.innerHTML=rows.map(x=>`<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--surface2)">
    <span style="font-weight:700;font-size:var(--s-klein);color:var(--blue-text);width:58px">${esc(fmtM(x.monat))}</span>
    <span style="flex:1;font-size:var(--s-text)">${esc(x.thema)}${x.kategorie?` <span style="font-size:var(--s-klein);color:var(--text3)">(${esc(PERIOD_CATS[x.kategorie]||x.kategorie)})</span>`:""}</span>
    <button class="btn btn-sm btn-d" onclick="periodDelete('${esc(x.monat)}')" title="löschen" style="min-width:44px;justify-content:center"><i class="ti ti-trash"></i></button>
  </div>`).join("");
}
async function periodSave(){
  const monat=document.getElementById("period-monat")?.value;
  const thema=(document.getElementById("period-thema")?.value||"").trim();
  const kategorie=document.getElementById("period-kat")?.value||null;
  if(!monat||!thema){toast("Monat und Thema angeben","err");return;}
  try{const r=await fetch(`${SB_URL}/rest/v1/periodisierung?on_conflict=monat`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({monat,thema,kategorie,updated_at:new Date().toISOString()})});if(sbCheck401(r))return;if(!r.ok&&r.status!==201){toast("Speichern fehlgeschlagen","err");return;}}catch(e){toast("Netzwerkfehler","err");return;}
  const t=document.getElementById("period-thema");if(t)t.value="";
  toast("Themenplan gespeichert ✓");periodListRender();periodLoad();
}
async function periodDelete(monat){
  if(!await frageJaNein({emoji:"🗑️",titel:"Monats-Schwerpunkt löschen?",text:`Monats-Schwerpunkt für ${monat} wirklich löschen?`,ja:"Löschen",ton:"rot"}))return;
  try{await fetch(`${SB_URL}/rest/v1/periodisierung?monat=eq.${encodeURIComponent(monat)}`,{method:"DELETE",headers:sbAuthHeaders()});}catch(e){}
  periodListRender();periodLoad();
}
/* PO-Umbau: Die Formen-Datenbank spricht dieselbe Sprache wie der Übungs-Picker in der
   Planung – Gruppen-Kacheln statt Filter-Chips, Karten statt Klapplisten, ⭐-Schwierigkeit,
   „lange nicht gemacht“-Filter und Übernahme direkt in den Trainingsplan. */
const TF_GRUPPEN=[
  {key:"aufwaermen",label:"🔥 Aufwärmen",kats:["aufwaermen"]},
  {key:"technik",label:"⚽ Technik & Ballgefühl",kats:["technik","wahrnehmung"]},
  {key:"passen",label:"🎯 Passen & Spielaufbau",kats:["passspiel","raute"]},
  {key:"zweikampf",label:"🛡️ 1 gegen 1 & Zweikampf",kats:["pressing"]},
  {key:"kopf",label:"🎉 Spaß & Kopf",kats:["spass","mindset"]},
  {key:"torwart",label:"🧤 Torwart",kats:["torwart"]},
  {key:"individual",label:"🧍 Individual",kats:["individual"]},
  {key:"custom",label:"🧪 Eigene & KI",kats:["custom"]}
];
/* v539: Drei ruhige Zwischenüberschriften über den acht Gruppen-Kacheln. Bewusst KEINE
   weitere Kachelebene: die zehn Kategorien aus data.js liegen bereits unter diesen acht
   Gruppen, und eine dritte Ebene zum Durchtippen kostete einen Tipp mehr bis zur Übung,
   statt Übersicht zu schaffen. Die Reihenfolge folgt dem Aufbau einer Einheit – so sucht
   man beim Planen, nicht alphabetisch. Eine Gruppe, die hier fehlt, landet unter der
   letzten Überschrift; so bleibt eine neue Gruppe sichtbar, statt stillschweigend zu
   verschwinden. */
const TF_OBER=[
  {label:"Einstieg",  gruppen:["aufwaermen","kopf"]},
  {label:"Hauptteil", gruppen:["technik","passen","zweikampf"]},
  {label:"Speziell",  gruppen:["torwart","individual","custom"]}
];
/* v539: „🆕 neu" heißt ab jetzt „neu ANGELEGT", nicht mehr „noch nie eingesetzt".
   Vorher hing das Abzeichen an tpLastUsedDays()===null – eine Übung, die nie dran war,
   trug es für immer. Genau das war der Punkt: es verschwand nie von allein. Jetzt zählt
   trainingsformen.created_at, und nach vier Wochen ist es weg.

   Die Übungen aus data.js tragen kein Anlagedatum und sind damit nie „neu" – sie sind es
   auch nicht. Ob eine Übung schon einmal am Platz war, bleibt sichtbar, aber als ruhiger
   Text statt als Abzeichen: beim Planen ist das eine nützliche Angabe, keine Neuigkeit. */
const TF_NEU_TAGE=28;
function _tfIstNeu(f){
  const d=f&&f.created_at; if(!d)return false;
  const tage=(Date.now()-new Date(d).getTime())/864e5;
  return tage>=0&&tage<TF_NEU_TAGE;
}
function _tfFrische(f,i){
  const d=tpLastUsedDays(i);
  const neu=_tfIstNeu(f)?'<span style="color:#16a34a;font-weight:800">🆕 neu</span> · ':"";
  return neu+(d===null?'<span style="color:var(--text3)">noch nicht eingesetzt</span>'
    :(d<14?`<span style="color:var(--amber)">vor ${d} T.</span>`:`vor ${d} T.`));
}
let _tfDb={gruppe:null,stern:0,lange:false};
/* v586 – Charles: „Wo finde ich die neue Übung? In welcher Kategorie ist die?" Die Raute
   aus dem Lehrgang lag unter „Eigene & KI", obwohl sie die Kategorie „raute" trägt – jede
   Zeile aus der Datenbank galt hier pauschal als eigene. Im Trainingsplan stand dieselbe
   Übung unter „Passen & Spielaufbau". Jetzt liegen Bibliotheks-Übungen (tags „Import" und
   „Import (bearbeitet)") in ihrer Kategorie-Kachel; „Eigene & KI" bleibt für selbst
   angelegte und KI-Übungen. */
function _tfGruppeVon(f,i){
  const eingebaut=i<(typeof TRAININGSFORMEN!=="undefined"?TRAININGSFORMEN.length:0);
  const bibliothek=/^Import/.test(String(f&&f.tags||""));
  if(!eingebaut&&!bibliothek)return "custom";
  const g=TF_GRUPPEN.find(g2=>g2.kats.includes(f&&f.kat));
  return g?g.key:"custom";
}
function renderTraining(){
  const wrap=document.getElementById('training-content'); if(!wrap)return;
  if(!window._periodLoaded){window._periodLoaded=true;periodLoad();}
  if(!window._uebungMeta)uebungMetaLoad().then(()=>renderTraining()); // ⭐-Overrides einmal nachladen
  if(!_tpEinsatz)tpEinsatzLaden();                                     // v586: Einsatz-Historie aus den Plänen, einmal je Sitzung
  const search=((document.getElementById('training-search')||{}).value||"").trim().toLowerCase();
  /* v716: Archivierte stehen nur in der Archiv-Ansicht. */
  const alleMitArchiv=tpAllForms().map((f,i)=>({i,f,gr:_tfGruppeVon(f,i)})).filter(x=>!tfDublette(x.i));   // v585
  const archivZahl=alleMitArchiv.filter(x=>tpIstArchiviert(x.f)).length;
  if(!archivZahl)_tfDb.archiv=false;
  const alle=alleMitArchiv.filter(x=>_tfDb.archiv?tpIstArchiviert(x.f):!tpIstArchiviert(x.f));
  // Team-Schwäche einmal je Render bestimmen (Badge „stärkt …“ auf passenden Karten)
  let weak=[];window._tfWeakLabel=null;
  try{
    const avg=(teamAggregate()||{}).avg||{};
    const s=Object.entries(avg).filter(([,v])=>v!=null).sort((a,b)=>a[1]-b[1]);
    if(s.length){window._tfWeakLabel=AUTOPLAN_DIMLABEL[s[0][0]]||null;weak=AUTOPLAN_DIMKAT[s[0][0]]||[];}
  }catch(e){}
  window._tfWeak=weak;
  /* v541: Der Einstieg in die Durchsicht steht nur da, solange es etwas durchzusehen
     gibt. Ist alles eingeordnet, verschwindet er – ein Knopf ohne Arbeit dahinter ist
     Rauschen, und die einzelne Übung lässt sich weiter am Chip in der Liste ändern. */
  const aEl=document.getElementById("tf-art-einstieg");
  if(aEl){
    const offen=(typeof artDurchsichtOffen==="function")?artDurchsichtOffen().length:0;
    aEl.innerHTML=(offen?`<button class="btn" onclick="artDurchsichtOpen()" style="width:100%;min-height:48px;justify-content:center;gap:8px;font-size:var(--s-text)">⚽ ${offen} Übung${offen===1?"":"en"} einordnen</button>`:"")
      /* v631: zweiter Einstieg – läuft die Übung ohne Trainer? Verschwindet, wenn alles bestätigt ist. */
      +((typeof betrDurchsichtOffen==="function"&&betrDurchsichtOffen().length)?`<button class="btn" onclick="betrDurchsichtOpen()" style="width:100%;min-height:48px;margin-top:${offen?8:0}px;justify-content:center;gap:8px;font-size:var(--s-text)">👤 ${betrDurchsichtOffen().length} Übungen: läuft sie ohne Trainer?</button>`:"");
  }
  const kEl=document.getElementById("tf-kacheln");
  if(kEl){
    const counts={};alle.forEach(x=>{counts[x.gr]=(counts[x.gr]||0)+1;});
    const kachel=g=>`<button onclick="_tfDb.gruppe=_tfDb.gruppe==='${g.key}'?null:'${g.key}';renderTraining()" aria-pressed="${_tfDb.gruppe===g.key}" style="min-height:64px;border:1px solid var(--rand-bedien);${_tfDb.gruppe===g.key?"background:#15803d;color:#fff;border-color:#15803d;":"background:var(--surface);color:var(--text);"}border-top:3px solid #16a34a;border-radius:14px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer;padding:8px 6px">${g.label}<span style="display:block;font-size:var(--s-klein);font-weight:700;opacity:.7;margin-top:2px">${counts[g.key]} Übungen</span></button>`;
    const vergeben=new Set(TF_OBER.flatMap(o=>o.gruppen));
    kEl.innerHTML=TF_OBER.map((o,oi)=>{
      // Die letzte Überschrift sammelt auch, was in keiner Liste steht (neue Gruppe).
      const keys=o.gruppen.concat(oi===TF_OBER.length-1?TF_GRUPPEN.filter(g=>!vergeben.has(g.key)).map(g=>g.key):[]);
      const drin=keys.map(k=>TF_GRUPPEN.find(g=>g.key===k)).filter(g=>g&&counts[g.key]);
      if(!drin.length)return "";
      return `<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:${oi?"12px":"0"} 0 4px">${o.label}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${drin.map(kachel).join("")}</div>`;
    }).join("")+(archivZahl?`<button class="btn" type="button" onclick="_tfDb.archiv=!_tfDb.archiv;_tfDb.gruppe=null;renderTraining()" aria-pressed="${!!_tfDb.archiv}" style="width:100%;margin-top:12px;min-height:48px;justify-content:center;font-size:var(--s-text)">📦 Archiv (${archivZahl})${_tfDb.archiv?" – zurück zur aktiven Liste":""}</button>`:"");
  }
  const fEl=document.getElementById("tf-filter");
  if(fEl)fEl.innerHTML=[0,1,2,3].map(s=>`<button onclick="_tfDb.stern=${s};renderTraining()" aria-pressed="${_tfDb.stern===s}" style="flex:1;min-height:44px;border:1px solid var(--rand-bedien);${_tfDb.stern===s?"background:#15803d;color:#fff;border-color:#15803d;":"background:var(--surface2);color:var(--text2);"}border-radius:10px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer">${_tfDb.stern===s?"✓ ":""}${s===0?"Alle":"⭐".repeat(s)}</button>`).join("")
    +`<button onclick="_tfDb.lange=!_tfDb.lange;renderTraining()" title="Übungen, die 4+ Wochen nicht dran waren" aria-pressed="${!!_tfDb.lange}" style="flex:1.4;min-height:44px;border:1px solid var(--rand-bedien);${_tfDb.lange?"background:#15803d;color:#fff;border-color:#15803d;":"background:var(--surface2);color:var(--text2);"}border-radius:10px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer">${_tfDb.lange?"✓ ":""}🕘 lange her</button>`;
  // Ohne Auswahl nur die Kacheln zeigen – keine 100-Übungen-Liste
  if(!search&&!_tfDb.gruppe&&!_tfDb.stern&&!_tfDb.lange&&!_tfDb.archiv){
    wrap.innerHTML='<div style="text-align:center;padding:1.6rem 1rem;color:var(--text2)"><div style="font-size:30px;margin-bottom:6px">📚</div><div style="font-size:var(--s-text);font-weight:700;color:var(--text)">Gruppe antippen oder suchen</div></div>';
    return;
  }
  let items=alle;
  if(search)items=items.filter(x=>((x.f.name||"")+" "+(x.f.kurz||"")+" "+(x.f.kat||"")).toLowerCase().includes(search));
  else if(_tfDb.gruppe)items=items.filter(x=>x.gr===_tfDb.gruppe);
  if(_tfDb.stern)items=items.filter(x=>_tpStern(x.f)===_tfDb.stern);
  if(_tfDb.lange)items=items.filter(x=>{const d=tpLastUsedDays(x.i);return d===null||d>=28;});
  if(!items.length){wrap.innerHTML='<div style="text-align:center;padding:2rem;color:var(--text3);font-size:var(--s-text)">Keine Übung gefunden.</div>';return;}
  items=items.filter(x=>x.f.focus).concat(items.filter(x=>!x.f.focus)); // Fokus-Übungen zuerst
  wrap.innerHTML=`<div style="font-size:var(--s-text);font-weight:800;color:var(--text2);margin:2px 0 6px">${items.length} Übung${items.length===1?"":"en"}</div>`+items.map(_tfKarte).join("");
}
function _tfKarte(x){
  const frische=_tfFrische(x.f,x.i);   // v539: „neu" = angelegt vor < 4 Wochen
  const stern=_tpStern(x.f);
  const badges=[];
  if(x.f.focus)badges.push('<span style="background:#fef3c7;color:#92400e;border-radius:6px;padding:1px 6px;font-size:var(--s-klein);font-weight:800;white-space:nowrap">⭐ Fokus</span>');
  if(window._periodKat&&x.f.kat===window._periodKat)badges.push('<span style="background:#dbeafe;color:#1e40af;border-radius:6px;padding:1px 6px;font-size:var(--s-klein);font-weight:800;white-space:nowrap">🎯 Monats-Schwerpunkt</span>');
  if((window._tfWeak||[]).includes(x.f.kat))badges.push(`<span style="background:#fee2e2;color:#991b1b;border-radius:6px;padding:1px 6px;font-size:var(--s-klein);font-weight:800;white-space:nowrap">📊 stärkt ${esc(window._tfWeakLabel||"Team-Schwäche")}</span>`);
  return `<div style="display:flex;align-items:center;gap:8px;border:var(--border-s);border-radius:12px;padding:10px 12px;margin-bottom:8px;background:var(--surface)">
    <button onclick="tpShowExercise(${x.i})" style="flex:1;min-width:0;min-height:44px;border:none;background:transparent;color:var(--text);font-family:inherit;text-align:left;cursor:pointer;padding:0">
      <span style="display:block;font-size:var(--s-karte);font-weight:800">${esc(x.f.name)}${badges.length?" "+badges.join(" "):""}</span>
      <span style="display:block;font-size:var(--s-klein);color:var(--text2);margin-top:2px">${x.f.dauer||"?"} Min. · ${esc(String(x.f.spieler||"?"))} Sp. · ${esc(x.f.feld||"?")} · ${frische}${(()=>{ const bk=tpBewKurz(x.i); return bk?" · "+bk:""; })()}</span>
    </button>
    <button onclick="tpArtTipp('${(x.f.name||"").replace(/'/g,"\\'")}')" title="Übungsform oder Spielform – antippen zum Einordnen" aria-label="Art der Übung: ${_tpArt(x.f)?UEBUNG_ART[_tpArt(x.f)].lang:"noch nicht eingeordnet"}" style="flex:none;min-height:44px;padding:0 4px;border:none;background:transparent;cursor:pointer">${tpArtChip(x.f,true)}</button>
    <span role="img" aria-label="Schwierigkeit ${stern} von 3" title="Schwierigkeit – ändern im Übungsdetail" style="min-width:48px;display:inline-flex;align-items:center;justify-content:center;color:#f59e0b;font-size:var(--s-text);letter-spacing:1px">${"⭐".repeat(stern)}</span>
    ${uebungEditierbar(x.f)?`<button onclick="uebungBearbeiten(${x.i})" class="btn btn-sm tf-bearbeiten" aria-label="${esc(x.f.name)} bearbeiten" title="Übung bearbeiten" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-text)">✏️</button>`:""}
    <button class="btn btn-sm" onclick="tfInPlan(${x.i})" aria-label="In den Trainingsplan übernehmen" title="In den Trainingsplan übernehmen" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-teil)">➕</button>
  </div>`;
}
// Übung aus der Datenbank in den nächsten freien, passenden Slot des Trainingsplans legen.
// Passend = ein Slot, dessen (typ-gefiltertes) Auswahl-Select diese Übung überhaupt anbietet.
async function tfInPlan(i){
  /* v914: statt fest 900 ms warten, bis das Öffnen fertig ist. go("planung") startet tpPlanRestore (über
     terminSelectFill, also nach dem Netz), und der Lauf leert ALLE Felder, bevor er sie neu setzt – eine
     vorher gesetzte Wahl wäre still weg. Das Signal ist der Lauf-Zähler: ein neuer Lauf hat begonnen
     (_tpRestoreLauf > vorher) und ist fertig (_tpRestoring false). Beginnt binnen 1,2 s keiner (Plan schon
     offen, nichts zu laden), geht es ohne ihn weiter; länger als 8 s wird nie gewartet (kein Netz). */
  const vorher=_tpRestoreLauf;
  go("planung");
  for(let t=50;;t+=50){                 // gezählt, nicht Date.now – die Uhr kann gestellt sein
    await new Promise(r=>setTimeout(r,50));
    if(_tpRestoreLauf>vorher&&!_tpRestoring)break;
    if(_tpRestoreLauf===vorher&&t>=1200)break;
    if(t>=8000)break;
  }
  const ziel=_tpWahlFeldFuer(i,true);
  if(!ziel){toast("Kein freier passender Slot – erst einen Block hinzufügen","err");return;}
  try{tpWahlWaehlen(ziel,Number(i));}catch(e){}
  const el=document.getElementById(ziel);
  (el&&(el.closest(".tp-station")||el.closest(".tp-slot")))?.scrollIntoView({behavior:"smooth",block:"center"});
  toast("Übung im Plan ✓");
}

/* PRINT: printView() ist weiter oben (bei renderProfil) vollständig definiert –
   inkl. Titel/Meta-Kopf und Aufklappen eingeklappter Dim-Blöcke. Die frühere
   schlanke Duplikat-Definition an dieser Stelle wurde entfernt (sie überschrieb
   die vollständige Variante und unterdrückte so die Druck-Kopfzeile). */

// p-date (Bewertung), tp-date (Planung) und aw-date (Anwesenheit) sind jetzt Termin-Dropdowns –
// gefüllt aus den echten Terminen beim Öffnen des jeweiligen Tabs (terminSelectFill).
/* Nach einem Neuladen (Browser-Refresh, Tab-Wiederherstellung) wieder dort landen, wo man
   war – nicht auf der Startseite. Erst nach loadKader, damit die Seite ihre Daten vorfindet. */
/* Sofort lesen: openTab("home") drei Zeilen weiter unten schreibt „home" hinein, bevor
   die Kette unten fertig ist – gelesen wird also, was VOR dem Neuladen galt. */
const _bootLetzteSeite=(()=>{try{return sessionStorage.getItem("adler_letzte_seite");}catch(e){return null;}})();
function bootSeiteZurueck(){
  const k=_bootLetzteSeite;
  if(!k||k==="home"||typeof SECS==="undefined"||!SECS[k])return false;
  window._nutzungStumm=true; try{go(k);}finally{window._nutzungStumm=false;}   // ein Neuladen ist kein Besuch
  return true;
}
/* v593: Auf dem Kindergeraet faehrt diese Kette nicht weiter als bis zum Kader. Sie
   gehoert der Trainer-Oberflaeche (renderHome, SECS, Seite-zurueck) und beginnt mit
   loadDB() - einer Abfrage auf `spielerprofile`, der Tabelle mit den Bewertungen aller
   Kinder. Die RLS gibt dem Kind dort nichts; aber eine Anfrage, die es nie geben duerfte,
   ueberlaesst man nicht der RLS. Gemessen wurde sie im Pruefsatz v593, nachdem das
   Pruefwerkzeug auch Lesezugriffe protokolliert. Den Kader laedt die Kinder-App weiter -
   die RLS gibt dort genau das eine gekoppelte Kind zurueck. loadCustomForms holt die
   Uebungsdatenbank des Trainers und hat auf einem Kindergeraet nichts zu suchen. */
if(typeof _kindGeraet==="function"&&_kindGeraet()){
  loadKader().catch(()=>{});
}else if(/\/eltern\//.test(location.pathname)){
  /* v636: Dasselbe für den Eltern-Einstieg. loadDB() fragte auch dort `spielerprofile?select=*`
     ab – die RLS gibt Eltern nichts, aber die Anfrage gehört nicht in eine Eltern-Sitzung. */
  loadKader().catch(()=>{});
  loadCustomForms();
}else{
  loadKader().then(()=>loadDB()).then(()=>{if(!bootSeiteZurueck()&&curSection==="home")renderHome();}).then(()=>teamSyncLoad()).then(()=>{if(typeof showMilestoneHint==="function")setTimeout(showMilestoneHint,1500);}); // Kader (Supabase) zuerst, dann G1 + KI-Light + Home-Stats
  loadCustomForms();
}
/* v512: Bibliotheks-Abgleich. Wartet auf md-einheit-import.js (Welle 2) UND auf eine
   Sitzung – ohne Trainer-Token lehnt die RLS den Schreibvorgang ohnehin ab. Nach einer
   frischen Anmeldung stoesst doLogin() denselben Aufruf noch einmal an. */
(function bibWarte(n){
  if(typeof bibliothekAbgleich==="function"&&typeof sbToken==="function"&&sbToken()){ bibliothekAbgleich(); return; }
  if(n>40)return;                                  // ~20 s ohne Sitzung oder ohne Modul: nichts tun
  setTimeout(()=>bibWarte(n+1),500);
})(0);
/* v912: Grillhütte einmal am Tag automatisch einteilen – wartet wie oben auf md-kasse.js (Welle 2) und eine
   Sitzung; nur in der Trainer-App (die Datenbank lässt ohnehin nur das Trainerteam einteilen). */
(function grillWarte(n){
  if(!/\/trainer\//.test(location.pathname))return;
  if(typeof ghAutoEinteilenTaeglich==="function"&&typeof sbToken==="function"&&sbToken()){ setTimeout(()=>{ try{ ghAutoEinteilenTaeglich(); }catch(e){} },4000); return; }
  if(n>40)return;
  setTimeout(()=>grillWarte(n+1),500);
})(0);
openTab("home"); // Start auf dem Trainer-Dashboard + Sub-Tab-Leiste initial rendern
/* loadTeamConfig lebt in md-quests.js = Welle 2. Seit dem Zwei-Wellen-Laden ist es hier
   (Welle 1, boot.js-Top-Level) noch NICHT definiert -> ReferenceError killte den ganzen
   Startup und das PIN-Gate blieb taub. Erst rufen, wenn Welle 2 die Funktion bereitstellt. */
(function waitTeamConfig(n){
  if(typeof loadTeamConfig==="function"){
    if(sbToken())loadTeamConfig().then(()=>{if(typeof curSection!=="undefined"&&curSection==="home")renderHome();}).catch(()=>{});
  }else if(n<40){ setTimeout(()=>waitTeamConfig(n+1),100); }
})(0);

/* Pull-to-Refresh (Schritt 6): am Listenanfang nach unten wischen -> Daten still neu laden. */
async function appRefresh(){
  try{ await loadDB(); if(typeof refreshSelects==="function")refreshSelects(); }catch(e){}
  try{ const sec=SECS[curSection]; if(sec&&sec.init)sec.init(); }catch(e){}
  try{ if(typeof elternAkademieNachladen==="function")elternAkademieNachladen(); }catch(e){}   // v964: „Geschafft!“ der Kinder
}
(function(){
  let startY=0, pulling=false, dist=0, ind=null;
  const THRESH=70;
  const scrollTop=()=>window.scrollY||document.documentElement.scrollTop||0;
  function el(){
    if(ind)return ind;
    ind=document.createElement("div");
    ind.id="ptr-ind";
    ind.style.cssText="position:fixed;top:0;left:50%;z-index:60;background:var(--club-accent,#1a56db);color:#fff;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.25);transition:transform .18s;transform:translate(-50%,-56px);font-size:var(--s-teil)";
    ind.innerHTML='<i class="ti ti-refresh"></i>';
    document.body.appendChild(ind);
    return ind;
  }
  document.addEventListener("touchstart",e=>{
    if(scrollTop()>0||document.body.classList.contains("quiz-extern")){pulling=false;return;}
    startY=e.touches[0].clientY; pulling=true; dist=0;
  },{passive:true});
  document.addEventListener("touchmove",e=>{
    if(!pulling)return;
    dist=e.touches[0].clientY-startY;
    if(dist<=0||scrollTop()>0){ pulling=false; el().style.transform="translate(-50%,-56px)"; return; }
    const pull=Math.min(dist,120);
    el().style.transform=`translate(-50%,${Math.min(pull-56,20)}px) rotate(${Math.round(pull*3)}deg)`;
  },{passive:true});
  document.addEventListener("touchend",async()=>{
    if(!pulling)return;
    pulling=false;
    const e=el();
    if(dist>=THRESH){
      e.style.transform="translate(-50%,16px)";
      e.querySelector("i").classList.add("ptr-spin");
      await appRefresh();
      if(typeof toast==="function")toast("Aktualisiert ✓");
      e.querySelector("i").classList.remove("ptr-spin");
    }
    e.style.transform="translate(-50%,-56px)";
  },{passive:true});
})();

/* switchTrainSub() lebt jetzt als Shim im 5-Tab-Router (siehe oben, delegiert an go()).
   Die frühere vollständige Definition wurde entfernt – ihre Init-Logik steckt in SECS. */

/* ═══════════════════════════════════
   TEAM-MODUL (Block G)
═══════════════════════════════════ */
// Header-Helfer für Team-Tabellen – seit Block I mit User-Token (RLS: nur authenticated)
function sbTeamHeaders(){
  return sbAuthHeaders();
}

/* v619: Team-Daten (Anwesenheit, Einheit-Bewertung) gehören der Trainer-Sitzung. Trainer- und
   Eltern-Bereich teilen sich auf demselben Handy den Speicher – wer beides ist, hat lokale
   Anwesenheits-Zeitstempel liegen. teamSyncLoad lief auch im Eltern-Bereich und reichte sie
   mit dem Eltern-Konto nach: 403, und bei jedem Öffnen die rote Meldung „Nur lokal gespeichert
   – Team-Sync „anwesenheit" gerade nicht möglich". Außerhalb des Trainer-Fachs wird nichts
   gelesen und nichts geschrieben; die Daten bleiben liegen, bis der Trainer-Bereich sie abgleicht. */
function _teamSyncHier(){ try{ return typeof sbWriteKey!=="function"||sbWriteKey()===SB_TOKEN_KEY; }catch(e){ return false; } }
// G1: local-first Upsert (Fehler still schlucken – offline-fähig bleiben)
async function teamSyncUpsert(table,datum,data,extra){
  if(!_teamSyncHier())return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/${table}?on_conflict=datum`,{
      method:"POST",
      headers:{...sbTeamHeaders(),'Prefer':'resolution=merge-duplicates'},
      /* v478: updated_at MUSS mit – ein Upsert per merge-duplicates laesst die Spalte sonst
         auf dem Wert des ersten Anlegens stehen. Die Konfliktregel „juengerer updated_at
         gewinnt" (teamSyncLoad) hielt den Server damit fuer immer aelter als jede lokale
         Kopie, und zwei Handys ueberschrieben sich gegenseitig (07.09.: die Trainerliste
         vom Platz wurde abends durch den Vorab-Stand von gestern ersetzt). Seit v478 setzt
         zusaetzlich ein Datenbank-Trigger die Spalte bei jedem Update. */
      body:JSON.stringify(Object.assign({datum,data:(table==="anwesenheit"&&typeof kidMapToIds==="function")?kidMapToIds(data):data,updated_at:new Date().toISOString()},extra||{})) // HOTFIX 3-FE: optional termin_id
    });
    /* Vorher wurde r.ok NIE geprueft: bei 403/500 glaubte der Trainer "gespeichert",
       das Zweitgeraet sah aber nichts. Einmal pro Minute ehrlich Bescheid geben. */
    if(!r.ok&&(!teamSyncUpsert._warnAt||Date.now()-teamSyncUpsert._warnAt>60000)){
      teamSyncUpsert._warnAt=Date.now();
      /* v563: Die Meldung nennt jetzt die Tabelle. Ohne sie ließ sich ein Bericht aus dem
         Eltern-Bereich nicht auflösen – man wusste, DASS ein Team-Write scheiterte, aber
         nicht welcher, und die Suche danach begann jedes Mal von vorn. */
      toast(`⚠️ Nur lokal gespeichert – Team-Sync „${table}" gerade nicht möglich (${r.status})`,"err");
    }
  }catch(e){/* offline: Daten liegen lokal, Sync folgt beim naechsten Speichern */}
}
// Schritt 6 (API-Debouncing): Netzwerk-Schutz. Bursts auf DIESELBE (table,datum)-Zeile
// werden zu einem Write zusammengefasst (1,5 s). Lokal wird sofort gespeichert (local-first),
// nur der Supabase-Write wartet – schützt vor Request-Spam bei schnellem Tippen/Speichern.
const _tsuTimers={};
function teamSyncUpsertDebounced(table,datum,data,extra){
  const key=table+"|"+datum;
  clearTimeout(_tsuTimers[key]);
  _tsuTimers[key]=setTimeout(()=>{ delete _tsuTimers[key]; teamSyncUpsert(table,datum,data,extra); }, 1500);
}
// Generischer Debounce-Helfer (wiederverwendbar)
function debounce(fn,ms){ let t; return function(...a){ clearTimeout(t); t=setTimeout(()=>fn.apply(this,a),ms); }; }

// G1: lokale Schreib-Zeitstempel je Datum (für Konfliktregel "jüngerer updated_at gewinnt")
const AW_TS_KEY="adler_anwesenheit_ts",EVAL_TS_KEY="adler_training_eval_ts";
function teamTsSet(key,datum){
  const ts=safeParse(localStorage.getItem(key),{})||{};
  ts[datum]=new Date().toISOString();
  localStorage.setItem(key,JSON.stringify(ts));
}

/* v609: Die Anwesenheit eines Termins frisch vom Server holen, bevor die Gruppen daran
   abgeglichen werden. AW_DATA wurde nur beim Start der App gemischt: Trug Trainer A am Platz
   eine Abwesenheit ein, rechnete das Handy von Trainer B mit dem alten Stand weiter – und
   schrieb das Kind über den Gruppenabgleich wieder in die Einteilung zurück. Dieselbe Regel
   wie beim Start: der Server gewinnt, außer das Gerät hat danach selbst gespeichert. */
async function awFrischLaden(datum){
  if(!datum||typeof sbTeamHeaders!=="function")return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/anwesenheit?datum=eq.${encodeURIComponent(datum)}&select=data,updated_at`,{headers:sbTeamHeaders()});
    if(!r.ok)return;
    const row=((await r.json())||[])[0]; if(!row||!row.data)return;
    const lts=(safeParse(localStorage.getItem(AW_TS_KEY),{})||{})[datum];
    if(AW_DATA[datum]&&lts&&new Date(row.updated_at||0)<new Date(lts))return;   // das Gerät ist neuer
    AW_DATA[datum]=(typeof kidMapFromIds==="function")?kidMapFromIds(row.data):row.data;
    try{localStorage.setItem(AW_KEY,JSON.stringify(AW_DATA));}catch(e){}
  }catch(e){/* offline: es bleibt beim Stand des Geräts */}
}
// G1: beim Start beide Tabellen laden und mit localStorage mergen
async function teamSyncLoad(){
  if(!_teamSyncHier())return;   // v619: nur in der Trainer-Sitzung
  const merge=async(table,localObj,storeKey,tsKey)=>{
    try{
      const r=await fetch(`${SB_URL}/rest/v1/${table}?select=*`,{headers:sbTeamHeaders()});
      if(!r.ok)return;
      const rows=await r.json();
      const localTs=safeParse(localStorage.getItem(tsKey),{})||{};
      const remoteByDatum={};
      rows.forEach(row=>{if(row&&row.datum)remoteByDatum[row.datum]=row;});
      rows.forEach(row=>{
        if(!row||!row.datum)return;
        const lts=localTs[row.datum];
        // Remote übernehmen, wenn lokal nichts da ist oder Remote jünger ist
        if(!localObj[row.datum]||!lts||new Date(row.updated_at||0)>=new Date(lts)){
          // Anwesenheit liegt in der Datenbank nach kader.id, im Speicher nach Name
          localObj[row.datum]=(table==="anwesenheit"&&typeof kidMapFromIds==="function")?kidMapFromIds(row.data):row.data;
        }
      });
      // Push-Back: lokale Änderungen, die beim Offline-Speichern nie ankamen (oder neuer als
      // der Remote-Stand sind), jetzt im Hintergrund nachreichen statt für immer lokal gefangen
      // zu bleiben
      Object.keys(localObj).forEach(datum=>{
        const lts=localTs[datum];
        if(!lts)return; // kein lokaler Zeitstempel = nie offline geändert, nichts zu pushen
        const remote=remoteByDatum[datum];
        if(!remote||new Date(lts)>new Date(remote.updated_at||0)){
          teamSyncUpsert(table,datum,localObj[datum]);
        }
      });
      localStorage.setItem(storeKey,JSON.stringify(localObj));
    }catch(e){/* offline */}
  };
  await merge("anwesenheit",AW_DATA,AW_KEY,AW_TS_KEY);
  await merge("trainings_eval",EVAL_DATA,EVAL_KEY,EVAL_TS_KEY);
}

// Micro-Voting: Schwerpunkt-Abstimmung fürs nächste Training (async, aggregiert)
const TV_OPTIONS=["Umschaltspiel","Passschärfe","Zweikampf","Spaß & Motivation"];
function tvInit(){
  const box=document.getElementById("tv-buttons");
  if(!box)return;
  box.innerHTML=TV_OPTIONS.map(o=>`<button class="btn btn-sm" style="min-height:44px" onclick="tvVote('${o.replace(/'/g,"")}')">${o}</button>`).join("");
  tvLoad();
}
async function tvVote(wahl){
  const autor=document.getElementById("tv-autor")?.value||"";
  if(!autor){toast("Bitte Trainer wählen","err");return;}
  const datum=isoLokal();
  try{
    const r=await fetch(`${SB_URL}/rest/v1/team_polls?on_conflict=datum,autor`,{
      method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},
      body:JSON.stringify({datum,autor,wahl})
    });
    if(sbCheck401(r))return;
    if(r.ok||r.status===201){toast("Stimme gezählt ✓");tvLoad();}
    else toast("Fehler beim Abstimmen","err");
  }catch(e){toast("Netzwerkfehler","err");}
}
async function tvLoad(){
  const wrap=document.getElementById("tv-results");
  if(!wrap)return;
  const datum=isoLokal();
  try{
    const r=await fetch(`${SB_URL}/rest/v1/team_polls?datum=eq.${encodeURIComponent(datum)}&select=autor,wahl`,{headers:sbAuthHeaders()});
    if(sbCheck401(r))return;
    if(!r.ok){wrap.innerHTML="";return;}
    const rows=await r.json();
    const counts={};TV_OPTIONS.forEach(o=>counts[o]=0);
    rows.forEach(v=>{if(counts[v.wahl]!=null)counts[v.wahl]++;});
    const total=rows.length;
    if(!total){wrap.innerHTML='<div style="font-size:var(--s-klein);color:var(--text3)">Noch keine Stimme heute.</div>';return;}
    wrap.innerHTML=`<div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:6px">${total} Stimme${total!==1?"n":""} heute</div>`+TV_OPTIONS.map(o=>{
      const c=counts[o], pct=total?Math.round(c/total*100):0;
      return `<div style="margin-bottom:6px">
        <div style="display:flex;justify-content:space-between;font-size:var(--s-klein);margin-bottom:2px"><span>${o}</span><span style="color:var(--text2)">${c}</span></div>
        <div style="height:8px;background:var(--surface2);border-radius:4px;overflow:hidden"><div style="height:100%;width:${pct}%;background:var(--blue);border-radius:4px;transition:width .3s"></div></div>
      </div>`;
    }).join("");
  }catch(e){wrap.innerHTML="";}
}

/* ═══════════════════════════════════
   ANWESENHEITS-TRACKER
═══════════════════════════════════ */
let AW_DATA={};
const AW_KEY="adler_anwesenheit";
try{AW_DATA=JSON.parse(localStorage.getItem(AW_KEY)||"{}");}catch(e){AW_DATA={};}

/* Generisch: ein <select> aus den echten Terminen füllen – keine freien Datumsfelder mehr.
   opt.types (Standard alle 4), opt.future (true = künftige zuerst + nächster vorgewählt,
   sonst neueste zuerst + jüngster vergangener vorgewählt), opt.onReady (Callback danach). */
function terminOptionLabel(t){
  const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ};
  const d=new Date(t.datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  const dd=d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"});
  return `${wtag} ${dd} · ${m.icon} ${esc(t.titel||t.gegner||m.label)}`;
}
// Eine gecachte Terminliste bedient alle drei Datums-Selects (Anwesenheit/Planung/Bewertung)
// – statt bei jedem Tab-Öffnen 90 Termine neu zu ziehen (45s-TTL).
let _termineSel={rows:null,at:0};
async function _termineSelLoad(){
  if(_termineSel.rows && Date.now()-_termineSel.at<45000) return _termineSel.rows;
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?select=datum,typ,titel,gegner,uhrzeit,uhrzeit_ende&order=datum.desc,uhrzeit.desc.nullslast&limit=120`,{headers:sbAuthHeaders()});if(!sbCheck401(r)&&r.ok)rows=await r.json();}catch(e){}
  _termineSel={rows:rows||[],at:Date.now()};
  return _termineSel.rows;
}
async function terminSelectFill(selId, opt){
  opt=opt||{}; const sel=document.getElementById(selId); if(!sel)return;
  const types=opt.types||["training","spiel","turnier","event"], future=!!opt.future;
  const heute=isoLokal();
  let rows=(await _termineSelLoad()).filter(t=>types.includes(t.typ));
  // future: NUR heute + kommende (geplant wird nie für die Vergangenheit – PO);
  // vonTagen: zusätzlich die letzten N Tage (Anwesenheits-Nachträge), Rest fliegt raus.
  if(future)rows=rows.filter(t=>t.datum>=heute).slice().sort((a,b)=>(a.datum<b.datum?-1:a.datum>b.datum?1:0));
  else if(opt.vonTagen){const min=new Date(Date.now()-opt.vonTagen*864e5).toISOString().slice(0,10);rows=rows.filter(t=>t.datum>=min);}
  if(!rows.length){ sel.innerHTML=`<option value="${heute}">Heute (${heute}) – noch kein Termin hinterlegt</option>`; if(opt.onReady)opt.onReady(); return; }
  sel.innerHTML=rows.map(t=>`<option value="${t.datum}">${terminOptionLabel(t)}</option>`).join("");
  let def;
  /* v478: vorbeiUeberspringen – der Plan stand um 22 Uhr noch auf dem Training von 16:45.
     Geplant wird fuer das naechste, nicht fuer das beendete. Die Anwesenheit dagegen
     bleibt auf heute: nach dem Training wird nachgetragen. */
  if(future){ const kand=opt.vorbeiUeberspringen?rows.find(t=>t.datum>=heute&&!(typeof terminVorbei==="function"&&terminVorbei(t))):null;
    def=(kand||rows.find(t=>t.datum>=heute)||rows[rows.length-1]).datum; }   // nächster künftiger
  else { const past=rows.find(t=>t.datum<=heute); def=past?past.datum:rows[rows.length-1].datum; } // jüngster vergangener
  sel.value=def;
  if(opt.onReady)opt.onReady();
}
// Stellt sicher, dass ein bestimmtes Datum als Option existiert (z. B. das Datum einer alten
// Bewertung, das keinem Termin entspricht) und wählt es aus.
function terminSelectEnsure(selId, datum){
  const sel=document.getElementById(selId); if(!sel||!datum)return;
  if(![...sel.options].some(o=>o.value===datum)){
    const d=new Date(datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
    const dd=d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"});
    const o=document.createElement("option"); o.value=datum; o.textContent=`${wtag} ${dd}`; sel.insertBefore(o,sel.firstChild);
  }
  sel.value=datum;
}
// Anwesenheit: heute + kommende + die letzten 7 Tage (Nachträge) – ältere raus (PO).
/* PO: In der Auswahl stehen nur heute + kommende Termine – Anwesenheit wird am Platz
   erfasst. Wer etwas vergessen hat, holt die letzten 3 Wochen bewusst per Klick dazu. */
async function awDatesLoad(){
  const hint=document.getElementById("aw-nachtragen");
  if(hint)hint.innerHTML=`<button class="btn btn-sm" style="margin-top:6px" onclick="awNachtragen()">🕘 Vergangenes nachtragen</button>`;
  /* v477 – PO: „Die Reiter Trainingsplan und Übungen sind immer noch da, obwohl es kein
     Training ist. Und das Turnier läuft unter dem Reiter Training." Ein Ort je Termintyp:
     hier nur Trainings. Spiel und Turnier haben ihre Anwesenheit in „Teams festlegen"
     (Dabei = anwesend, zaehlt fuer die Spiele-Quote); Events brauchen keine – niemand las sie. */
  return terminSelectFill("aw-date",{types:["training"],future:true,onReady:awLoad});
}
async function awNachtragen(){
  const hint=document.getElementById("aw-nachtragen");
  if(hint)hint.innerHTML=`<div style="font-size:var(--s-klein);color:var(--text2);margin-top:6px">🕘 Auch vergangene Termine (3 Wochen) in der Liste</div>`;
  return terminSelectFill("aw-date",{types:["training"],vonTagen:21,onReady:awLoad});
}
function awRenderList(){
  const wrap=document.getElementById("aw-list");
  if(!wrap)return;
  const de=document.getElementById("aw-date"); const datum=de?de.value:"";
  const existing=AW_DATA[datum]||{};
  // PO-Umbau: statt langer Zeilenliste ein 3-spaltiges Kachel-Raster – ein Tipp pro Kind
  // (grün = da). Die Sterne aus „Einheit bewerten" bleiben klein auf der Kachel sichtbar.
  /* v666 PO: „Einmal 4 Spieler, in der Übersicht keiner und bei Diese Woche 14." Vor dem
     Speichern stand hier kein einziger Haken, obwohl ein Training als zugesagt gilt. Ist für
     ein Training noch nichts gespeichert, sind jetzt alle außer den Absagen vorbelegt – wie in
     „Diese Woche" und im Trainingsplan. Tatsache wird es erst mit „Speichern". */
  const aktivK=KADER.filter(k=>k.aktiv!==false);
  const gespeichert=aktivK.some(k=>existing[k.name]);
  const vorab=(!gespeichert&&window._awVorab&&window._awVorab[datum])||null;
  /* v775: Stand je Kind aus den Rückmeldungen. „keine Antwort“ gilt weiter als dabei (ein Training gilt als zugesagt), ist aber
     sichtbar – an der Kachel und in der Zeile darüber – und lässt sich per Push nachfragen. */
  const stand=n=>{ if(!vorab)return ""; if(vorab.absage.has(n))return "abgesagt"; if(!vorab.zusage)return ""; if(vorab.zusage.has(n))return "zugesagt"; if(vorab.unsicher&&vorab.unsicher.has(n))return "unsicher"; return "keine Antwort"; };
  const zahl=w=>aktivK.filter(k=>stand(k.name)===w).length, nOffen=zahl("keine Antwort");
  const tagesGeschehen=vorab&&vorab.datum&&vorab.datum<isoLokal();
  const pushKnopf=(vorab&&vorab.zusage&&nOffen&&vorab.terminId&&!tagesGeschehen)
    ?` <button type="button" class="btn btn-sm" id="aw-offen-push" style="min-height:44px;margin-top:6px" onclick="rsvpOffeneErinnern(${Number(vorab.terminId)},this)"><i class="ti ti-bell"></i> ${nOffen} ohne Rückmeldung per Push erinnern</button>`:"";
  let html=(vorab?`<div id="aw-vorab-hinweis" style="font-size:var(--s-klein);color:var(--text2);margin:8px 0 0;line-height:1.4">📣 ${vorab.zusage?`Aus den Rückmeldungen: <b>${zahl("zugesagt")} zugesagt</b> · ${vorab.absage.size} abgesagt${zahl("unsicher")?` · ${zahl("unsicher")} unsicher`:""} · <b>${nOffen} ohne Rückmeldung</b>. Ohne Rückmeldung gilt als dabei – noch nicht gespeichert. Fehlende abwählen und speichern.`:`Vorbelegt: alle außer Absagen${vorab.absage.size?` (${vorab.absage.size} abgesagt)`:""} – noch nicht gespeichert. Fehlende abwählen und speichern.`}${pushKnopf}</div>`:"")
    /* v687: Zählung statt Aufforderung. „Alle da (dann Fehlende abwählen)“ stand auch dann da,
       wenn schon alle angehakt waren – jetzt zeigt eine Zeile den Stand, und „Alle da“ kommt nur,
       wenn jemand fehlt. Der Speichern-Knopf nennt dieselbe Zahl (awZaehlen). */
    +`<div id="aw-zaehlung" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0">
      <span id="aw-zahl" style="font-size:var(--s-karte);font-weight:900"></span>
      <button class="btn btn-sm" id="aw-alle" style="margin-left:auto" onclick="awAlleDa()">✅ Alle da</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">`;
  aktivK.forEach(k=>{
    const p=existing[k.name]||{da:vorab?!vorab.absage.has(k.name):false,qual:0};
    const st=existing[k.name]?"":stand(k.name);   // gespeicherte Anwesenheit ist Tatsache – dann kein Rückmelde-Stand
    html+=`<button class="aw-tile${p.da?" on":""}${st==="keine Antwort"?" aw-offen":""}" onclick="awToggle(this,'${jsq(k.name)}')" data-player="${esc(k.name)}" data-stand="${st}">
      <span class="aw-ok">✓</span>
      <span style="font-size:var(--s-text);font-weight:800;line-height:1.2">${esc(k.name)}</span>${st?`<span class="aw-stand" style="font-size:var(--s-klein);${st==="keine Antwort"?"font-weight:800":"color:var(--text2)"}">${st}</span>`:""}
      ${p.qual?`<span title="Bewertung aus „Einheit bewerten“" style="font-size:var(--s-klein);color:#f59e0b;letter-spacing:1px">${"★".repeat(p.qual)}</span>`:""}
    </button>`;
  });
  html+='</div>';
  wrap.innerHTML=html;
  awRenderStats();
  awZaehlen();
  if(typeof skillAbnahmeRender==="function")skillAbnahmeRender(datum);   // v980: Skill des Monats abnehmen
  if(typeof teeAnwesenheitRender==="function")teeAnwesenheitRender((vorab&&vorab.terminId)||null);   // v981: Tee-Kannen · v1042: Stand zum Termin
}
function awZaehlen(){
  const alle=[...document.querySelectorAll("#aw-list .aw-tile")], da=alle.filter(b=>b.classList.contains("on")).length, fehlt=alle.length-da;
  const z=document.getElementById("aw-zahl"); if(z)z.textContent=`✓ ${da} da · ${fehlt} fehl${fehlt===1?"t":"en"}`;
  const a=document.getElementById("aw-alle"); if(a)a.hidden=!fehlt;
  const k=document.getElementById("aw-save-btn"); if(k&&alle.length)k.lastChild.textContent=` Anwesenheit speichern · ${da} da`;
}

function awToggle(btn,name){
  window._awDirty=true; awStandRender(); // Haken gesetzt, aber noch nicht gespeichert
  btn.classList.toggle("on");
  awZaehlen();
  if(typeof skillAbnahmeRender==="function")skillAbnahmeRender((document.getElementById("aw-date")||{}).value||"");   // v980
}
/* v475: Trainer-Haken in der Anwesenheit. Ist der Tag noch nicht da, geht der Tipp in die
   Quelle (Rueckmeldung des Trainings-Termins); am Tag selbst ist er Teil der Anwesenheit
   und wird mit „Speichern" zur Tatsache. */
async function awTrainerToggle(cb){
  const datum=document.getElementById("aw-date")?.value||"";
  if(awZaehltAlsTatsache(datum)){ window._awDirty=true; awStandRender(); return; }
  const optText=document.getElementById("aw-date")?.selectedOptions?.[0]?.textContent||"";
  const t=await terminDesTages(datum,optText); const tid=t?t.id:null;   // v476: auch Spiel/Turnier/Event
  if(!tid){ window._awDirty=true; awStandRender(); return; }   // kein Termin an diesem Tag: wie bisher lokal
  const st=await trainerRsvpSetzen(tid,cb.value,cb.checked?"ja":"nein",datum);
  if(!st)cb.checked=!cb.checked;   // nicht gespeichert – Haken zuruecknehmen, sonst luegt die Anzeige
}
function awAlleDa(){
  document.querySelectorAll("#aw-list .aw-tile").forEach(b=>b.classList.add("on"));
  try{navigator.vibrate&&navigator.vibrate(20);}catch(e){}
  awZaehlen();
}

/* v845: Der Plan sagt seit v797, ob er gespeichert ist – die Anwesenheit sagte es nur in einer
   Meldung, die nach zwei Sekunden verschwand. Jetzt steht über dem Speichern-Knopf dauerhaft,
   woran der Trainer ist: offene Haken („Noch nicht gespeichert“) oder der gespeicherte Stand,
   mit Uhrzeit, wenn in dieser Sitzung gespeichert wurde. Farbe ist nicht der einzige Träger:
   beide Zustände haben ein eigenes Zeichen und einen eigenen Satz. */
const _awGespeichertUm={};
function awStandRender(){
  const el=document.getElementById("aw-stand"); if(!el)return;
  const datum=(document.getElementById("aw-date")||{}).value||"";
  if(window._awDirty){
    el.innerHTML=`<span style="font-size:var(--s-text);font-weight:700;color:var(--warn-text,#b45309)">● Noch nicht gespeichert – tippe unten auf „Anwesenheit speichern“.</span>`;
    return;
  }
  const um=_awGespeichertUm[datum];
  const da=(typeof AW_DATA!=="undefined"&&AW_DATA&&AW_DATA[datum]);
  el.innerHTML=um?`<span style="font-size:var(--s-text);color:var(--text2)">✓ Gespeichert um ${um.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})} Uhr</span>`
    :da?`<span style="font-size:var(--s-text);color:var(--text2)">✓ Gespeichert</span>`:"";
}
function awSave(){
  const datum=document.getElementById("aw-date").value;
  if(!datum){toast("Bitte Datum wählen","err");return;}
  /* v475: Vor dem Tag sind die Trainer-Haken nur die Rueckmeldungen – die stehen schon
     am Termin. Nicht als Tatsache abspeichern, sonst friert der Stand von heute ein und
     ueberdeckt am Tag selbst jede spaetere Zu- oder Absage (so geschehen am 11.09.). */
  const trainers=awZaehltAlsTatsache(datum)?Array.from(document.querySelectorAll("#aw-trainer-checks input:checked")).map(c=>c.value):[];
  const data={_trainers:trainers};
  const vorher=AW_DATA[datum]||{};
  KADER.forEach(k=>{
    const toggle=document.querySelector(`.aw-tile[data-player="${k.name}"]`);
    // qual wird hier NICHT mehr erfasst (steht in "Einheit bewerten") – bestehenden Wert
    // uebernehmen, sonst wuerde jedes Anwesenheits-Speichern die Sterne auf 0 setzen.
    data[k.name]={da:toggle?.classList.contains("on")||false,qual:(vorher[k.name]||{}).qual||0};
  });
  AW_DATA[datum]=data;
  localStorage.setItem(AW_KEY,JSON.stringify(AW_DATA));
  teamTsSet(AW_TS_KEY,datum); // G1
  // HOTFIX 3-FE: termin_id mitschreiben (falls Termin am Datum existiert) -> Cascade greift
  terminIdForDatum(datum).then(tid=>teamSyncUpsertDebounced("anwesenheit",datum,data,tid?{termin_id:tid}:null));
  // FEAT S: Trainings-XP für anwesende Kinder – idempotent pro Datum (quelle_id),
  // Mehrfach-Speichern vergibt also nie doppelt. Un-Toggle nimmt bewusst nichts weg.
  // v647: Serien erst nach den Trainings-Federn – der Server zählt für eine Serie nur
  // Trainings seit dem Stichtag (team_einstellungen.federn_ab) und muss die heutige schon sehen.
  Promise.all(KADER.filter(k=>data[k.name]&&data[k.name].da).map(k=>xpAwardByName(k.name,"training",datum).catch(()=>0)))
    .then(()=>awStreakAward(data)); // F7: Serien-Meilensteine + Feier-Toast
  awRenderStats();
  awRenderTrainerStats();
  try{navigator.vibrate&&navigator.vibrate(50);}catch(e){} // 1C: haptische Bestätigung
  /* v574: Die Einteilung des Tages folgt der Anwesenheit – direkt hier, damit der Trainer
     den Plan nicht erst öffnen muss, um zu sehen, wer jetzt wo steht. */
  if(typeof _tgDatum==="function"&&_tgDatum()===datum&&typeof tgAnwesenheitAbgleich==="function"){
    const erg=tgAnwesenheitAbgleich();
    if(erg){ tgAbgleichMelden(erg); if(typeof tpRenderTimeline==="function")tpRenderTimeline(); }
  }
  toast("Anwesenheit gespeichert ✓"); _awGespeichertUm[datum]=new Date(); window._awDirty=false; awStandRender();
}

/* ═══════════════════════════════════
   FEAT V: BUDDY-AUSLOSUNG (Welle 1)
   Fisher-Yates über die anwesend markierten Kinder → Zweier-Paare,
   bei ungerader Zahl wird das letzte Paar zum Dreier-Team.
   Anzeige zuerst (fürs Hochhalten am Platz), Persistenz best-effort
   in termine.buddies des Termins am gewählten Datum.
═══════════════════════════════════ */
/* FEAT V2: KLEINGRUPPEN-AUSLOSUNG – aus der Anwesenheit in die Trainings-Planung
   umgezogen (PO). 2er/3er/4er-Gruppen, zufällig (Buddy-Charakter) oder ausgewogen
   (nach Stärke, Schlangenlinie). Reste machen die letzten Gruppen größer – nie eine
   Mini-Restgruppe (13 Kinder in 4ern = 4+4+5). Quelle: heutige Anwesenheit, sonst
   der aktive Kader; pausierte Kinder bleiben außen vor. */
let _kgGroesse=2;
function _kgPool(){
  const h=new Date(), d=h.getFullYear()+"-"+String(h.getMonth()+1).padStart(2,"0")+"-"+String(h.getDate()).padStart(2,"0");
  const day=(AW_DATA||{})[d]||{};
  const aktive=KADER.filter(k=>k.aktiv!==false).map(k=>k.name);
  const da=aktive.filter(n=>day[n]&&day[n].da===true);
  const basis=da.length>=2?da:aktive;
  return {
    namen:basis.filter(n=>!(typeof istPaused==="function"&&istPaused(n))),
    ausAnwesenheit:da.length>=2
  };
}
function kleingruppenOpen(){
  document.getElementById("kg-modal")?.remove();
  const m=document.createElement("div");m.id="kg-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Kleingruppen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("kg-modal","👥","Kleingruppen","Buddy-Auslosung für Übungen – 2er, 3er oder 4er","#16a34a")}
    <div id="kg-chips" style="display:flex;gap:8px;margin-bottom:10px"></div>
    <div id="kg-quelle" style="font-size:var(--s-text);margin-bottom:10px"></div>
    <div style="display:flex;gap:8px;margin-bottom:6px">
      <button class="btn btn-p" style="flex:1;min-height:52px" onclick="kgLos('zufall')">🎲 Zufällig losen</button>
      <button class="btn" style="flex:1;min-height:52px" onclick="kgLos('ausgewogen')">⚖️ Ausgewogen</button>
    </div>
    <div id="kg-result"></div>
  </div>`;
  document.body.appendChild(m);
  _kgChipsRender();
  const p=_kgPool();
  const q=document.getElementById("kg-quelle");
  if(q)q.innerHTML=p.ausAnwesenheit
    ?`<span style="color:#166534">Quelle: Anwesenheit heute – ${p.namen.length} Kinder.</span>`
    :`<span style="color:#92400e;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:6px 10px;display:inline-block">Heute ist noch keine Anwesenheit erfasst – ich nehme den ganzen Kader (${p.namen.length} Kinder).</span>`;
}
function _kgChipsRender(){
  const el=document.getElementById("kg-chips"); if(!el)return;
  el.innerHTML=[2,3,4].map(n=>`<button onclick="kgGroesse(${n})" aria-pressed="${_kgGroesse===n}" style="flex:1;min-height:48px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-karte);font-weight:800;cursor:pointer;background:${_kgGroesse===n?"#16a34a":"var(--surface2)"};color:${_kgGroesse===n?"#fff":"var(--text2)"}">${_kgGroesse===n?"✓ ":""}${n}er-Gruppen</button>`).join("");
}
function kgGroesse(n){_kgGroesse=n;_kgChipsRender();}
async function kgLos(modus){
  if(typeof pauseLoad==="function")await pauseLoad();
  const pool=_kgPool();
  let namen=pool.namen.slice();
  if(namen.length<2){toast("Mindestens 2 Kinder nötig","err");return;}
  const gr=_kgGroesse, g=Math.max(1,Math.floor(namen.length/gr));
  const gruppen=Array.from({length:g},()=>[]);
  if(modus==="ausgewogen"){
    const st=x=>(typeof teamStaerke==="function")?Math.max(0,teamStaerke(x)):0;
    namen.sort((a,b)=>st(b)-st(a));
    // Schlangenlinie: stark und weniger stark mischen sich gleichmäßig
    namen.forEach((n,i)=>{const runde=Math.floor(i/g), pos=runde%2===0?(i%g):(g-1-(i%g));gruppen[pos].push(n);});
  }else{
    for(let i=namen.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[namen[i],namen[j]]=[namen[j],namen[i]];}
    // Reste vergrößern die LETZTEN Gruppen (13 in 4ern = 4+4+5, keine Mini-Gruppe)
    const rest=namen.length-g*gr;
    let idx=0;
    // min(): bei weniger Kindern als Gruppengröße (3 Kinder, 4er-Gruppen) wäre rest
    // negativ und die Schleife hätte über das Array hinaus gegriffen → "undefined" im Team.
    for(let gi=0;gi<g;gi++){const size=Math.min(gr+(gi>=g-rest?1:0),namen.length-idx);for(let j=0;j<size;j++)gruppen[gi].push(namen[idx++]);}
  }
  const farben=["#eff6ff","#f0fdf4","#fef3c7","#fdf2f8","#f0f9ff","#f5f3ff","#fff7ed","#f0fdfa"];
  const el=document.getElementById("kg-result");
  if(el)el.innerHTML=`<div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">
    ${gruppen.map((p,i)=>`<div style="padding:14px;border-radius:12px;background:${farben[i%farben.length]};color:#1e293b;font-size:var(--s-karte);font-weight:800;text-align:center">${p.map(esc).join(" 🤝 ")}</div>`).join("")}
  </div>`;
  _kgPersist(gruppen);
  try{navigator.vibrate&&navigator.vibrate([30,40,30]);}catch(e){}
}
// Persistenz best effort am geplanten Termin (tp-date), sonst am heutigen Termin
async function _kgPersist(gruppen){
  const h=new Date(), heute=h.getFullYear()+"-"+String(h.getMonth()+1).padStart(2,"0")+"-"+String(h.getDate()).padStart(2,"0");
  const datum=document.getElementById("tp-date")?.value||heute;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?datum=eq.${encodeURIComponent(datum)}&select=id&limit=1`,{headers:sbAuthHeaders()});
    if(!r.ok)return;
    const rows=await r.json();
    if(!rows.length)return; // kein Termin an dem Tag -> nur Anzeige, kein Fehler
    await fetch(`${SB_URL}/rest/v1/termine?id=eq.${rows[0].id}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({buddies:gruppen.map(g=>kidListToIds(g))})});
  }catch(e){}
}

/* v836: Die Rückfrage ist ein eigenes Fenster statt confirm(). Bei „Zurück“ springt die
   Terminwahl wieder auf den Tag, dessen Haken noch offen sind – vorher stand oben der neue
   Tag über den Haken des alten. Ohne offene Haken lädt awLoad sofort, wie bisher. */
function awLoad(){
  if(!window._awDirty||typeof frageJaNein!=="function"){ _awLoadJetzt(); return; }
  frageJaNein({emoji:"✅",titel:"Haken noch nicht gespeichert",text:"Du hast Anwesenheits-Haken gesetzt und noch nicht gespeichert. Beim Wechsel des Termins gehen sie verloren.",ja:"Verwerfen und wechseln",nein:"Zurück",ton:"rot"}).then(ja=>{
    if(ja){ _awLoadJetzt(); return; }
    const sel=document.getElementById("aw-date");
    if(sel&&window._awDatumGeladen&&[...sel.options].some(o=>o.value===window._awDatumGeladen))sel.value=window._awDatumGeladen;
  });
}
function _awLoadJetzt(){
  window._awDirty=false; awStandRender();
  const datum=document.getElementById("aw-date").value;
  window._awDatumGeladen=datum;
  const existing=AW_DATA[datum]||{};
  const savedTrainers=existing._trainers;
  const apply=list=>document.querySelectorAll("#aw-trainer-checks input").forEach(cb=>{cb.checked=(list||[]).includes(cb.value);});
  /* v475: Erst wenn der Tag da ist, sind die Haken die Tatsache. Vorher zeigen sie die
     Rueckmeldungen – und ein Tipp darauf aendert die Rueckmeldung (awTrainerToggle). */
  const tatsache=awZaehltAlsTatsache(datum);
  const quelle=document.getElementById("aw-trainer-quelle");
  if(quelle)quelle.innerHTML=tatsache
    ? '<span title="Was du hier anhakst und speicherst, ist die Anwesenheit dieses Tages – sie zählt im Trainingsplan und in der Saison-Statistik.">✅ Anwesenheit dieses Tages – Haken setzen und speichern</span>'
    : '<span title="Der Tag ist noch nicht da. Die Haken zeigen die Rückmeldungen aus „Bist du dabei?“; antippen setzt die Rückmeldung des Trainers – für alle sichtbar.">📣 Aus den <b>Rückmeldungen</b> – antippen ändert die Rückmeldung für alle</span>';
  if(tatsache&&savedTrainers&&savedTrainers.length){ apply(savedTrainers); }
  else apply([]);
  /* v476: der Termin des Tages – auch Spiel, Turnier, Event. Vorher nur typ=training, an
     einem Turniertag also nichts. Liefert Rueckmeldungen fuer die Haken und den Typ fuer
     die Karte darunter. */
  const optText=document.getElementById("aw-date")?.selectedOptions?.[0]?.textContent||"";
  terminDesTages(datum,optText).then(async t=>{
    if(document.getElementById("aw-date")?.value!==datum)return;   // inzwischen umgeschaltet
    if(!(tatsache&&savedTrainers&&savedTrainers.length)){
      const ts=(t&&t.trainer_status)||{}; const ja=Object.keys(ts).filter(n=>ts[n]==="ja"); if(ja.length)apply(ja);
    }
    /* v666: Beim Training die Absagen holen – daraus entsteht die Vorbelegung der Kinder. */
    if(t&&t.typ==="training"&&t.id!=null){
      /* v775 (PO 02.11.): Zusage, Absage, Unsicher und „noch keine Antwort“ sind vier Dinge. Vorher kannte die Vorbelegung nur die
         Absagen – wer nie geantwortet hatte, sah aus wie jemand, der zugesagt hat. Jetzt trägt jede Kachel ihren Stand. */
      let rows=[], geladen=false;
      try{const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${t.id}&select=spieler_id,status`,{headers:sbAuthHeaders()});if(r.ok){rows=await r.json()||[];geladen=true;}}catch(e){}
      const von=f=>new Set((typeof kidListFromIds==="function")?kidListFromIds(rows.filter(f).map(x=>x.spieler_id)):[]);
      const vorabEintrag={absage:von(x=>x.status==="abgesagt"||x.status==="krank"),terminId:t.id,datum:datum};
      if(geladen){vorabEintrag.zusage=von(x=>x.status==="zugesagt");vorabEintrag.unsicher=von(x=>x.status==="unsicher");}
      (window._awVorab=window._awVorab||{})[datum]=vorabEintrag;
      if(document.getElementById("aw-date")?.value===datum&&!window._awDirty)awRenderList();
    }
  }).catch(()=>{});
  awRenderList();
  // v482: Kader noch nicht da (Start ohne gueltigen Token)? Dann nach dem Laden nachzeichnen.
  if(typeof KADER!=="undefined"&&!KADER.length&&typeof loadKader==="function")loadKader().then(()=>{ if(KADER.length&&document.getElementById("aw-date")?.value===datum)awRenderList(); }).catch(()=>{});
}
/* v477: Das Vorhaken der Anwesenheit aus der Nominierung ist weg – Spieltage stehen
   nicht mehr in dieser Auswahl. Die Anwesenheit eines Spieltags IST die Nominierung. */

/* Saison-Übersichten hinter EINER Kachel (PO): Modal mit zwei großen Kacheln,
   die Inhalte rendern in die bekannten Container-IDs (aw-stats / aw-trainer-stats). */
function awUebersichtOpen(){
  document.getElementById("awueb-modal")?.remove();
  const m=document.createElement("div");m.id="awueb-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Anwesenheits-Übersicht");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("awueb-modal","📊","Anwesenheit (Saison)","Spieler, Trainer und die Quote inklusive Spiele","#16a34a")}
    <div id="awueb-tabs" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px"></div>
    <div id="awueb-inhalt"></div>
  </div>`;
  document.body.appendChild(m);
  awUebersichtZeig("spieler");
}
function awUebersichtZeig(art){
  const tabs=document.getElementById("awueb-tabs");
  // Dritter Reiter „Spiele" seit v381: die Quote (inkl. Nominierungen) sass frueher auf
  // einer eigenen Team-Kachel direkt daneben. Zwei aehnliche Einstiege nebeneinander –
  // jetzt eine Tuer, drei Reiter.
  if(tabs)tabs.innerHTML=[["spieler","🧒","Spieler"],["trainer","🧑‍🏫","Trainer"],["spiele","⚽","Spiele"]].map(([k,emo,l])=>
    `<button onclick="awUebersichtZeig('${k}')" style="min-height:72px;border:1px solid var(--rand-bedien);${art===k?"border-top:3px solid #16a34a;background:var(--surface2);":"border-top:3px solid transparent;background:var(--surface);"}border-radius:14px;color:var(--text);cursor:pointer;font-family:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:10px 6px">
      <span style="font-size:26px">${emo}</span><span style="font-size:var(--s-text);font-weight:800">${l}</span>
    </button>`).join("");
  const wrap=document.getElementById("awueb-inhalt"); if(!wrap)return;
  if(art==="spiele"){
    wrap.innerHTML='<div id="awueb-quote">Lade…</div>';
    // Welle-1-Funktion, aber der Schutz kostet nichts und haelt den Reiter am Leben,
    // falls die Quote spaeter in ein Modul wandert.
    if(typeof anwesenheitQuoteInto==="function")anwesenheitQuoteInto(document.getElementById("awueb-quote"));
    else wrap.innerHTML='<div style="color:var(--text2);font-size:var(--s-text);padding:8px">Die Quote ist gerade nicht verfügbar.</div>';
    return;
  }
  wrap.innerHTML=art==="spieler"?'<div id="aw-stats"></div>':'<div id="aw-trainer-stats"></div>';
  art==="spieler"?awRenderStats():awRenderTrainerStats();
}
/* Zähltage der Saison – EINE Grundlage fuer Spieler-Tabelle, Trainer-Tabelle und Serie.
   Dieselben zwei Regeln wie die Zahlen neben der Nominierung (v462/v463): erst ab dem
   Saison-Stichtag, und nur echte Trainingstage – am Spiel- oder Turniertag wird auch
   eine Anwesenheit gefuehrt, die hier sonst als Training durchginge.
   saisonStart()/trainingstageSet() liegen in Welle 2, deshalb nur ueber die typeof-Wache;
   ohne das Modul zaehlen wie frueher alle erfassten Tage. */
let _awTageGeholt=false;
function awZaehltage(){
  const ab=(typeof saisonStart==="function")?saisonStart():"0000-01-01";
  const tage=(typeof trainingstageSet==="function")?trainingstageSet():null;
  /* Beim ersten Zeichnen ist das Set oft noch nicht da. Einmal nachladen und die
     offenen Tabellen neu zeichnen – sonst zaehlten sie dauerhaft die Spieltage mit. */
  if(!tage&&!_awTageGeholt&&typeof trainingstageLaden==="function"){
    _awTageGeholt=true;
    trainingstageLaden().then(()=>{
      if(document.getElementById("aw-stats"))awRenderStats();
      if(document.getElementById("aw-trainer-stats"))awRenderTrainerStats();
    }).catch(()=>{});
  }
  return Object.keys(AW_DATA||{}).filter(d=>d>=ab&&(!tage||tage.has(d))).sort();
}
function awRenderTrainerStats(){
  const wrap=document.getElementById("aw-trainer-stats");
  if(!wrap)return;
  const dates=awZaehltage();
  const allTrainers=((typeof TRAINER!=="undefined"&&TRAINER)||[]); // Single Source: TRAINER aus data.js (Welle 1), keine Notfall-Kopie mehr
  if(!dates.length){wrap.innerHTML='<div style="color:var(--text2);font-size:var(--s-text);padding:8px">Noch kein Training in dieser Saison erfasst.</div>';return;}
  const stats={};
  allTrainers.forEach(t=>{stats[t]={da:0,total:dates.length};});
  dates.forEach(d=>{
    const trainers=AW_DATA[d]._trainers||[];
    trainers.forEach(t=>{if(stats[t])stats[t].da++;});
  });
  /* Hier stand bis v465 eine Auswertung der durchgefuehrten Uebungen je Trainer aus
     EVAL_DATA. Sie wurde bei jedem Zeichnen berechnet und nie ausgegeben – PO hat sich
     gegen das Feature entschieden. Die Spalte „Einheiten" zeigt die Anwesenheit. */
  let html='<div class="card" style="overflow:hidden;font-size:var(--s-text)">';
  html+='<div style="display:grid;grid-template-columns:1fr 60px 70px;padding:6px 10px;background:var(--surface2);font-weight:600;font-size:var(--s-text);font-weight:800;color:var(--text)">';
  html+='<div>Trainer</div><div>Quote</div><div>Einheiten</div></div>';
  allTrainers.forEach(t=>{
    const s=stats[t];
    const pct=s.total?Math.round(s.da/s.total*100):0;
    const col=pct>=80?"#16a34a":pct>=50?"#b45309":"#dc2626";
    html+=`<div style="display:grid;grid-template-columns:1fr 60px 70px;padding:6px 10px;border-top:var(--border);align-items:center">
      <div style="font-weight:600">${t}</div>
      <div style="color:${col};font-weight:700">${pct}%</div>
      <div style="color:var(--text2)">${s.da}/${s.total}</div>
    </div>`;
  });
  html+='</div>';
  html+=`<div style="font-size:var(--s-klein);color:var(--text3);margin-top:6px">Grundlage: ${dates.length} Training${dates.length===1?"":"s"} dieser Saison – Spiel- und Turniertage zählen nicht mit.</div>`;
  wrap.innerHTML=html;
}

/* F7: Anwesenheits-Serie – aufeinanderfolgende ERFASSTE Einheiten (neueste zuerst), in
   denen das Kind „da" war. Erste Abwesenheit beendet die Serie; Einheiten vor dem Beitritt
   (Kind fehlt im Datensatz) werden übersprungen, nicht als Lücke gewertet. */
const AW_STREAK_MILES=[3,5,8,12,16,20];
function awStreak(name){
  // Dieselben Zähltage: ein Turnier, bei dem das Kind nicht dabei war, ist keine
  // gerissene Trainings-Serie.
  const dates=awZaehltage().reverse();
  let s=0;
  for(const d of dates){ const day=AW_DATA[d]; if(!day||!(name in day))continue; if(day[name]&&day[name].da)s++; else break; }
  return s;
}
// Milestone-Federn für erreichte Serien (idempotent pro Meilenstein via xp_award_event) +
// eine Feier-Toast für die längste neue Serie. Aufruf nach dem Speichern der Anwesenheit.
function awStreakAward(data){
  let bestStreak=0,bestName="";
  KADER.forEach(k=>{
    if(!(data[k.name]&&data[k.name].da))return;
    const st=awStreak(k.name);
    AW_STREAK_MILES.filter(m=>m<=st).forEach(m=>{try{xpAwardByName(k.name,"streak","s"+m).catch(()=>{});}catch(e){}});
    if(st>bestStreak){bestStreak=st;bestName=k.name;}
  });
  if(bestStreak>=3)setTimeout(()=>toast(`🔥 ${bestName}: ${bestStreak}× in Folge dabei!`),700);
}
function awRenderStats(){
  const wrap=document.getElementById("aw-stats");
  if(!wrap)return;
  const dates=awZaehltage();
  if(!dates.length){wrap.innerHTML='<div style="color:var(--text2);font-size:var(--s-text);padding:8px">Noch kein Training in dieser Saison erfasst.</div>';return;}
  const stats={};
  KADER.forEach(k=>{stats[k.name]={total:0,da:0,qualSum:0,qualCount:0};});
  dates.forEach(d=>{
    const day=AW_DATA[d];
    KADER.forEach(k=>{
      stats[k.name].total++;
      if(day[k.name]?.da){
        stats[k.name].da++;
        if(day[k.name].qual>0){stats[k.name].qualSum+=day[k.name].qual;stats[k.name].qualCount++;}
      }
    });
  });
  let html='<div class="card" style="overflow:hidden;font-size:var(--s-text)">';
  html+='<div style="display:grid;grid-template-columns:1fr 60px 60px 70px;padding:6px 10px;background:var(--surface2);font-weight:600;font-size:var(--s-text);font-weight:800;color:var(--text)">';
  html+='<div>Spieler</div><div>Quote</div><div title="Durchschnitt der Sterne-Bewertung aus „Einheit bewerten" (nur Tage, an denen das Kind da war)">Ø ★</div><div>Einheiten</div></div>';
  KADER.forEach(k=>{
    const s=stats[k.name];
    const pct=s.total?Math.round(s.da/s.total*100):0;
    const avgQ=s.qualCount?Math.round(s.qualSum/s.qualCount*10)/10:"-";
    const col=pct>=80?"#16a34a":pct>=50?"#b45309":"#dc2626";
    const st=awStreak(k.name);
    const flame=st>=2?` <span title="${st}× in Folge dabei" style="font-size:var(--s-klein);font-weight:700;color:#ea580c">🔥${st}</span>`:"";
    html+=`<div style="display:grid;grid-template-columns:1fr 60px 60px 70px;padding:6px 10px;border-top:var(--border);align-items:center">
      <div style="font-weight:600">${k.name}${flame}</div>
      <div style="color:${col};font-weight:700">${pct}%</div>
      <div>${avgQ!=="-"?"★".repeat(Math.round(avgQ)):"-"}</div>
      <div style="color:var(--text2)">${s.da}/${s.total}</div>
    </div>`;
  });
  html+='</div>';
  html+='<div style="font-size:var(--s-klein);color:var(--text3);margin-top:6px">Ø ★ = durchschnittliche Trainings-Bewertung des Kindes aus „Einheit bewerten" (an Anwesenheits-Tagen).</div>';
  wrap.innerHTML=html;
}

/* ═══════════════════════════════════
   TRAININGSPLANUNG
═══════════════════════════════════ */
/* Standard-Einheit nach DFB-/FIFA-Linie: Ankommensspiele ab dem ersten Kind, zwei
   Hauptteile (mit Variations-Hinweis nach ~10 Min – Aufmerksamkeitsspanne 7–9 J.),
   Abschluss 20 statt 15 Min, weil das freie Spiel im Wettspielformat (3v3/FUNiño)
   der wichtigste Teil der Einheit ist. 10+20+20+20 = 70 von 75 Min. */
const TP_PHASEN=[
  {label:"Ankommen & Aufwärmen",dauer:10,farbe:"#059669",typ:"warmup"},
  {label:"Hauptteil 1",dauer:20,farbe:"#1a56db",typ:"main"},
  {label:"Hauptteil 2",dauer:20,farbe:"#7c3aed",typ:"main"},
  {label:"Abschlussspiel",dauer:20,farbe:"#c2410c",typ:"abschluss"}
];
/* v834: Was „Training füllen“ aus dem Nichts baut, trägt denselben Rahmen wie die Vorlagen und
   das Ausbildungskonzept (§2): zehn Minuten freies Spiel ohne Anleitung, acht Minuten Aufwärmen,
   34 Minuten Hauptteil, 18 Minuten Abschluss – 10+8+34+18 = 70 von 75. Das leere Gerüst oben
   (TP_PHASEN) bleibt, wie es ist: Altpläne ohne gespeicherte Struktur hängen an seinen Namen. */
const TP_RAHMEN_KOPF=[
  {label:"Straßenfußball-Fenster",dauer:10,farbe:"#059669",typ:"warmup"},
  {label:"Aufwärmen",dauer:8,farbe:"#059669",typ:"warmup"}
];
const TP_RAHMEN_ENDE={label:"Abschlussspiel",dauer:18,farbe:"#c2410c",typ:"abschluss"};
/* v834: Ein Hauptteil „Stufe 1/2/3“ ist eine Stufe derselben Spielform (frei → eng → offen).
   Dort spielen alle Felder dieselbe Übung – sonst erlebt keine Gruppe die ganze Folge. */
function tpIstStufe(slot){ return /^\s*Stufe\s*\d/i.test(String((slot||{}).label||"")); }
/* Nur ein Hauptteil mit dem Standardnamen bekommt von selbst eine Zusatzregel – was aus einer
   Vorlage kommt oder von Hand benannt ist, regelt sich selbst. */
function tpIstStandardHauptteil(slot){ return /^\s*Hauptteil\s*\d+\s*$/i.test(String((slot||{}).label||"")); }
let tpSlots=[...TP_PHASEN];
/* v586 – EINSATZ-HISTORIE AUS DEN GESPEICHERTEN PLÄNEN, NACH NAMEN.

   Bis v585 las die Historie („3× verwendet – zuletzt …", „🕘 lange her", „Zuletzt
   genutzt") aus `localStorage.adler_exercise_log`: je Datum eine Liste von INDIZES, nur
   auf dem Gerät, das den Plan gespeichert hatte. Geschrieben wurde die Liste seit v474
   nicht mehr – jede Übung stand seitdem auf „noch nicht eingesetzt", ohne dass etwas rot
   war. Und ein Index verschiebt sich, sobald eine Zeile der Datenbank fehlt (v586 löscht
   die 24 Dubletten des Abgleichs).

   Jetzt kommt die Historie aus `trainingsplan` – dieselben Pläne, die alle Trainer
   sehen –, nach dem NAMEN der Übung. Gezählt werden nur Termine bis heute: ein Plan für
   nächste Woche ist kein Einsatz. Geladen wird einmal je Sitzung, sobald die
   Übungsdatenbank gezeichnet wird; ein gespeicherter Plan trägt sich selbst nach. */
let _tpEinsatz=null, _tpEinsatzLauf=null;          // {datum: [Übungsname (normiert), …]}
try{localStorage.removeItem("adler_exercise_log");}catch(e){}
function _tpHeuteISO(){ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function _tpEinsatzNamen(plan){ return (Array.isArray(plan)?plan:[]).map(p=>_tfNormName(p&&(p.formName||p.name))).filter(Boolean); }
function tpEinsatzLaden(){
  if(_tpEinsatzLauf)return _tpEinsatzLauf;
  if(typeof sbToken!=="function"||!sbToken())return Promise.resolve();
  _tpEinsatzLauf=(async()=>{
    try{
      const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?select=datum,plan&datum=lte.${_tpHeuteISO()}&order=datum.desc&limit=300`,{headers:sbAuthHeaders()});
      if(sbCheck401(r)||!r.ok){_tpEinsatzLauf=null;return;}
      const rows=await r.json()||[], m={}, heute=_tpHeuteISO();
      rows.forEach(row=>{
        const d=row&&row.datum?String(row.datum).slice(0,10):"";
        if(d&&d<=heute)m[d]=_tpEinsatzNamen(row.plan);        // ein Plan für nächste Woche ist kein Einsatz – auch wenn die Antwort ihn enthält
      });
      _tpEinsatz=m;
      renderTraining();                              // die Karten tragen jetzt „vor N T." statt „noch nicht eingesetzt"
    }catch(e){_tpEinsatzLauf=null;}
  })();
  return _tpEinsatzLauf;
}
/* Ein gerade gespeicherter Plan zählt sofort – aber nur, wenn sein Termin nicht in der Zukunft liegt. */
function tpEinsatzMerken(datum,plan){
  if(!datum||String(datum).slice(0,10)>_tpHeuteISO())return;
  if(!_tpEinsatz)_tpEinsatz={};
  _tpEinsatz[String(datum).slice(0,10)]=_tpEinsatzNamen(plan);
}
function tpGetExerciseHistory(formIdx){
  const f=tpAllForms()[formIdx], n=f?_tfNormName(f.name):"";
  if(!n||!_tpEinsatz)return [];
  return Object.keys(_tpEinsatz).filter(d=>_tpEinsatz[d].includes(n)).sort().reverse();
}
// Tage seit letztem Einsatz einer Form (null = nie genutzt) – für Vielfalt-Hinweise.
function tpLastUsedDays(formIdx){
  const h=tpGetExerciseHistory(formIdx);
  if(!h.length)return null;
  const last=new Date(h[0]); if(isNaN(last))return null;
  return Math.max(0,Math.floor((Date.now()-last.getTime())/86400000));
}
/* autoPlanFreshHint entfernt (letzter Nutzer war autoPlanBuild) – die Uebungs-Datenbank
   zeigt die Frische selbst in _tfKarte an. */

function tpGetTrainerCount(){
  return document.querySelectorAll("#tp-trainer-checks input:checked").length;
}

/* v585/v586 – DUBLETTEN AUS DEM ABGLEICH WERDEN NICHT GEZEIGT.

   Bis v584 konnte der Abgleich beim Start loslaufen, bevor die Datenbank geantwortet
   hatte – dann sah jede Bibliotheksübung „neu" aus und wurde ein zweites Mal angelegt.
   Vierzehn Übungen standen deshalb zwei- oder dreimal in trainingsformen.

   v585 blendete sie nur aus, weil Pläne und Bewertungen Übungen als INDEX merkten und
   jede gelöschte Zeile alte Pläne verschoben hätte. Seit v586 entscheidet der Name
   (tfIndexVon unten); die 24 Dubletten sind am 20.09. gelöscht, ein Unique-Index auf
   dem Namen der Import-Zeilen verhindert neue. Diese Funktion bleibt als Wache: sollte
   je wieder eine Kopie entstehen, zeigt die Liste je Name nur die jüngste – und eine
   vom Trainer bearbeitete gewinnt immer. */
function _tfNormName(n){ return String(n||"").trim().toLowerCase(); }
function tfDublette(i){
  const alle=tpAllForms(), f=alle[i];
  if(!f||f.tags!=="Import")return false;          // Bearbeitetes und Eigenes wird immer gezeigt
  const n=_tfNormName(f.name);
  let juengste=null, bearbeitet=false;
  alle.forEach(g=>{
    if(!g||_tfNormName(g.name)!==n)return;
    if(g.tags==="Import (bearbeitet)")bearbeitet=true;   // die Kopie des Trainers gewinnt, egal wie alt
    else if(g.tags==="Import"&&Number(g.id||0)>Number(juengste==null?-1:juengste))juengste=Number(g.id||0);
  });
  if(bearbeitet)return true;
  return juengste!=null&&Number(f.id||0)!==juengste;
}
/* v586 – DER NAME IST DIE WAHRHEIT, DER INDEX NUR EIN HINWEIS.

   Trainingsplan (`trainingsplan.plan`) und Nachbereitung (`trainings_eval.data`) tragen je
   Eintrag beides: `formIdx` (Position in tpAllForms()) und `formName`. Bis v585 zählte nur
   der Index – deshalb durfte keine Zeile aus trainingsformen verschwinden, und eine
   veränderte Antwortreihenfolge hätte still falsche Übungen in alte Pläne gesetzt.

   Regel seit v586: Der Index gilt, wenn er auf eine sichtbare Übung mit genau diesem
   Namen zeigt. Sonst entscheidet der Name – die sichtbare Kopie zuerst (eine vom Trainer
   bearbeitete gewinnt über tfDublette). Ohne Namen (Einträge vor v447) bleibt der Index.
   Gibt es den Namen nirgends mehr, ist die Übung weg: -1, der Eintrag fällt aus dem Plan,
   statt eine fremde Übung anzuzeigen. Gespeichert wird weiterhin beides – der Index als
   Hinweis für alte Fassungen der App, der Name als das, was zählt. */
function tfIndexVon(e){
  const alle=tpAllForms();
  const n=_tfNormName(e&&(e.formName||e.name));
  const i=Number(e&&e.formIdx);
  if(Number.isInteger(i)&&i>=0&&alle[i]&&!tfDublette(i)&&(!n||_tfNormName(alle[i].name)===n))return i;
  if(!n)return -1;
  let k=-1;
  alle.forEach((f,j)=>{ if(k<0&&f&&_tfNormName(f.name)===n&&!tfDublette(j))k=j; });
  if(k<0)k=alle.findIndex(f=>f&&_tfNormName(f.name)===n);
  /* v716: umbenannt? Dann unter dem heutigen Namen suchen. */
  if(k<0&&typeof tpNameAktuell==="function"){ const neu=tpNameAktuell(e&&(e.formName||e.name)); if(neu&&neu!==(e.formName||e.name))return tfIndexVon({formName:neu}); }
  return k;
}
/* Zwei Einträge meinen dieselbe Übung, wenn ihre Namen gleich sind; nur wenn einer keinen
   Namen trägt, entscheidet der Index. Einträge tragen `formName` (Plan) oder `name` (Bewertung). */
function tfGleicheUebung(a,b){
  const na=_tfNormName(a&&(a.formName||a.name)), nb=_tfNormName(b&&(b.formName||b.name));
  if(na&&nb)return na===nb;
  return !!(a&&b)&&a.formIdx!=null&&b.formIdx!=null&&Number(a.formIdx)===Number(b.formIdx);
}
function tpFilteredOpts(typ,kat){
  const allForms=tpAllForms().map((f,i)=>tfDublette(i)?null:f);   // v585: Dubletten raus, Indizes bleiben
  if(typ==="warmup"){
    // v724: dazu die Übungen aus UEBUNG_AUCH_AUFWAERMEN – sie bleiben zugleich im Hauptteil wählbar
    const auch=(typeof UEBUNG_AUCH_AUFWAERMEN!=="undefined")?UEBUNG_AUCH_AUFWAERMEN.map(_tfNormName):[];
    return allForms.map((f,i)=>({i,f})).filter(x=>x.f&&(x.f.kat==="aufwaermen"||auch.includes(_tfNormName(x.f.name))));
  }
  if(typ==="tw") return allForms.map((f,i)=>({i,f})).filter(x=>x.f&&x.f.kat==="torwart");
  if(typ==="individual") return allForms.map((f,i)=>({i,f})).filter(x=>x.f&&x.f.kat==="individual");
  const mainForms=allForms.map((f,i)=>({i,f})).filter(x=>x.f&&!["aufwaermen","torwart","individual"].includes(x.f.kat)); // custom/KI-Übungen jetzt im Hauptteil wählbar
  if(kat) return mainForms.filter(x=>x.f.kat===kat);
  return mainForms;
}
/* Torwart- UND Individual-Training laufen NEBEN einem Hauptteil, nicht dahinter: die
   Torhüter bzw. das eine Kind sind während dieser Station weg, die Einheit wird dadurch
   nicht länger. Bis v382 galt das nur für „individual" – ein Torwart-Block wurde hinten
   angehängt und zählte voll auf die Gesamtzeit („85 von 75 Min. – zu lang!"), obwohl
   parallel trainiert wird. Beide Typen laufen jetzt durch dieselben Weichen. */
const TP_PARALLEL_TYPEN=["individual","tw"];
/* v959 · Charles 23.11.: „Wir haben montags jetzt immer einen Part Torwart-Skill-Training, 30 Minuten ca. … [ein Vater]
   macht das … Also montags diesen Block bei der Trainingsplanung mit einsetzen. Kann aber wie alle anderen gelöscht werden.
   Da brauchen wir aber keine inhaltliche Planung. Wenn … die Torhüter da sind, dann trainieren die mit [ihm] und nicht in
   der Zeit in den anderen Übungen.“ Freigegeben (Bild): ab einem Torhüter, fester Name am Block, neben dem ganzen
   Hauptteil. Der Block ist ein Torwart-Block mit zwei Merkmalen: extern (Name des Torwarttrainers; er belegt kein Feld,
   eine Übung ist nicht nötig) und alle (läuft neben allen Hauptteilen; Dauer = ihre Summe). Der Name steht nur in den
   gespeicherten Plänen (Datenbank), nie im Code – der nächste Montag übernimmt ihn aus dem letzten Plan. */
const TP_TW_MONTAG={label:"Torwart-Training",farbe:"#854d0e",typ:"tw",extern:"",alle:true};
function tpTwExtern(slot){ return !!slot&&(slot.typ||"")==="tw"&&slot.extern!=null; }
/* Torhüter, die heute da sind (Pool ohne Absagen, nach der Anwesenheit die Anwesenden) */
function tpTwDa(){ const pool=new Set((typeof _tgPool==="function")?_tgPool().namen:[]); return KADER.filter(k=>k.tw&&k.aktiv!==false&&pool.has(k.name)); }
let _tpTwExternName=null;
async function _tpTwExternLaden(){
  if(_tpTwExternName!=null)return _tpTwExternName;
  _tpTwExternName="";
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?select=slots&slots=cs.${encodeURIComponent('[{"typ":"tw","alle":true}]')}&order=datum.desc&limit=5`,{headers:sbAuthHeaders()});
    if(r.ok)for(const row of ((await r.json())||[])){ const sl=(row.slots||[]).find(x=>x&&x.typ==="tw"&&x.extern); if(sl){ _tpTwExternName=String(sl.extern); break; } }
  }catch(e){}
  return _tpTwExternName;
}
/* Montags beim Bauen eines Plans (Training füllen, Vorlage): Block dazu, wenn noch keiner da ist und mindestens ein Torhüter
   kommt. Gibt true zurück, wenn er eingesetzt wurde. Ein gelöschter Block kommt nur beim nächsten Neubau wieder. */
async function tpTorwartMontag(datum){
  if(!datum||new Date(String(datum).slice(0,10)+"T12:00:00").getDay()!==1)return false;
  if(tpSlots.some(x=>x&&(x.typ||"")==="tw"))return false;
  if(!tpTwDa().length)return false;
  const mi=tpSlots.findIndex(x=>x&&tpIstHauptteil(x.typ)); if(mi<0)return false;
  const name=await _tpTwExternLaden();
  tpSlots.push({...TP_TW_MONTAG,extern:name||"",parallelZu:mi});
  return true;
}
/* ═══ Blocktypen: Spielform und Übungsform (Paket 3) ══════════════════════════
   Die Trainingsphilosophie Deutschland rechnet in NETTOSPIELZEIT – Minuten, in denen
   wirklich gespielt wird. Bis hierher liefen Spielform und Übungsform beide als
   Blocktyp „main"; die App konnte also gar nicht wissen, welcher Block welcher ist.

   Zwei Fragen, die vorher eine waren, und jetzt getrennt gestellt werden:

   1. tpIstHauptteil – trägt der Block die volle Planungsmechanik (Gruppen auf Felder,
      Trainer je Station, Ringtausch, parallele Torwart-/Einzelblöcke)? Das gilt für
      Spielform UND Übungsform: in beiden stehen Kinder an Stationen.
      Vorher war das an die Zeichenkette „main" gebunden – ein Block mit einem anderen
      Typ wurde zwar gezeichnet, verlor beim Speichern aber still seine Trainer und
      bekam keine Gruppen. Gemessen am gerenderten Plan, nicht vermutet.

   2. tpIstSpielform – zählt der Block auf die Nettospielzeit? Nur Spielform.
      „main" gilt weiter als Spielform, damit bestehende Pläne und Vorlagen sich nicht
      ändern. Warm-up, Übungsform und Abschluss zählen NICHT (Abnahme 3 des Pakets).

   Der Abschluss ist damit bewusst draußen, obwohl er freies Spiel ist. Das ist die
   Vorgabe des Auftraggebers und weicht von der alten Rechnung im Vorlagen-Import ab,
   die main UND abschluss zusammenzählte. Es gibt jetzt EINE Definition, hier. */
const TP_HAUPT_TYPEN=["main","spielform","uebungsform"];
/* v773: „Turnier" – ein Block, in dem nur noch Turnier gespielt wird (Aufwärmen davor, dann
   Turnier bis zum Schluss). Er braucht keine Übung und keine Gruppen wie das Abschlussspiel,
   zählt aber – anders als dieses – als Spielform: Nettospielzeit und Spielform-Anteil. */
/* v977 (Charles 26.11.2026): Das Abschlussspiel zählt jetzt mit – es ist freies Spiel mit Toren und Gegner.
   Damit ist die Vorgabe von Paket 3 („Abschluss zählt NICHT“, Abnahme 3) aufgehoben. */
const TP_SPIEL_TYPEN=["main","spielform","turnier","abschluss"];
function tpIstHauptteil(typ){ return TP_HAUPT_TYPEN.includes(typ||"main"); }
function tpIstSpielform(typ){ return TP_SPIEL_TYPEN.includes(typ||"main"); }
/* Nettospielzeit einer Einheit: die Summe der Spielform-Blöcke. Parallele Blöcke
   (Torwart, Einzeltraining) verlängern die Einheit nicht und zählen deshalb nie mit. */
/* Kennzeichnung am Block. Wort statt Farbe – Farbe darf nie der einzige
   Bedeutungsträger sein (CLAUDE.md), und die Blockfarbe trägt hier schon die Phase.
   Ein Block vom alten Typ „main" bleibt unbeschriftet: er ist Bestand, keine
   Aussage des Trainers, und eine Marke „Spielform" wäre eine Behauptung. */
function tpTypMarke(typ){
  const t=typ||"main";
  if(t!=="spielform"&&t!=="uebungsform"&&t!=="turnier")return "";
  const wort=t==="spielform"?"Spielform":t==="turnier"?"Turnier · Spielform":"Übungsform";
  return ` <span style="font-size:var(--s-klein);font-weight:800;color:var(--text2);background:var(--surface2);border:var(--border-s);border-radius:6px;padding:1px 6px;white-space:nowrap">${wort}</span>`;
}
/* v690: Gesamtdauer der Einheit wie in der Zeitleiste – parallele Blöcke (Torwart, Individual)
   zählen nicht doppelt. Nenner für den Spielform-Anteil in Schritt 5. */
function tpGesamtMinuten(){
  return (tpSlots||[]).reduce((a,s)=>a+(tpIstParallel(s)?0:(Number(s&&s.dauer)||0)),0);
}
function tpNettoMinuten(slots){
  return (slots||[]).reduce((a,s)=>{
    if(!s||!tpIstSpielform(s.typ))return a;
    if(typeof tpKannParallel==="function"&&tpKannParallel(s.typ))return a;
    return a+(Number(s.dauer)||0);
  },0);
}
function tpKannParallel(typ){return TP_PARALLEL_TYPEN.includes(typ||"main");}
function tpIstParallel(slot){return !!(slot&&tpKannParallel(slot.typ)&&slot.parallelZu!=null&&tpSlots[slot.parallelZu]);}
function tpParallelIcon(typ){return typ==="tw"?"🧤 ":"🎯 ";}
function tpGetCheckedTrainers(){
  return Array.from(document.querySelectorAll("#tp-trainer-checks input:checked")).map(c=>c.value);
}
const TP_MAIN_CATS=[
  {key:"raute",label:"Raute & Grundordnung"},
  {key:"mindset",label:"Mindset & Selbstvertrauen"},
  {key:"passspiel",label:"Passspiel & Freilaufen"},
  {key:"wahrnehmung",label:"Wahrnehmung & IQ"},
  {key:"technik",label:"Technik & Ball"},
  {key:"pressing",label:"Pressing & Umschalten"},
  {key:"spass",label:"Spaß & Wettbewerb"}
];
function tpOnCatChange(selId,si,p){
  const catSel=document.getElementById("tp-cat-"+si+"-"+p);
  const formSel=document.getElementById(selId);
  if(!catSel||!formSel)return;
  const kat=catSel.value;
  const filtered=tpFilteredOpts("main",kat||null);
  formSel.innerHTML='<option value="">— Übung wählen —</option>'+filtered.map(x=>`<option value="${x.i}">${esc(x.f.name)} (${esc(x.f.dauer)})</option>`).join("");
  { const w=TP_ZUSTAND.wahl[selId]||{}; tpWahlSetzen(selId,null,{station:w.station,alle:w.alle,erbt:w.erbt}); }   // v884: das Feld ist leer – im Zustand, die Marken bleiben
  const histDiv=document.getElementById(selId+"-hist");
  if(histDiv)histDiv.innerHTML="";
}

/* v795 · Bewertung der Übung durch die Trainer (Charles 07.11.): Wie wurde sie bewertet, wenn wir sie eingesetzt haben?
   Quelle sind die drei Antippreihen je Übung in „Einheit bewerten“ (EVAL_DATA[datum][i]: Durchführung, Spaßfaktor Kinder,
   Anforderung umgesetzt, je 1–5). Übersprungene und nicht bewertete Übungen zählen nicht. Schnitt = Mittel aller vergebenen Werte.
   Bewusst als „★ 4,3“ mit Zahl, nicht als Sterne: die ⭐ in der Übungsliste sind die SCHWIERIGKEIT. */
const TP_BEW_DIMS=["Durchführung","Spaßfaktor Kinder","Anforderung umgesetzt"];
function tpUebungBewertung(formIdx){
  const out={n:0,schnitt:null,dims:{},einsaetze:[]};
  if(typeof EVAL_DATA!=="object"||!EVAL_DATA)return out;
  const f=tpAllForms()[formIdx], ich={formIdx,formName:f&&f.name};
  const summe={},anz={}; let sAll=0,nAll=0;
  Object.keys(EVAL_DATA).sort().reverse().forEach(datum=>{
    (EVAL_DATA[datum]||[]).forEach(e=>{
      if(!e||e.skipped||!tfGleicheUebung(e,ich))return;
      const w={}; let da=false;
      TP_BEW_DIMS.forEach(k=>{ const v=Number(e[k]); if(v>=1&&v<=5){ w[k]=v; da=true; summe[k]=(summe[k]||0)+v; anz[k]=(anz[k]||0)+1; sAll+=v; nAll++; } });
      if(da)out.einsaetze.push({datum,trainer:e.trainer||e.von||"",werte:w,notiz:String(e.notiz||"").trim()});
    });
  });
  out.n=out.einsaetze.length;
  if(nAll){ out.schnitt=sAll/nAll; TP_BEW_DIMS.forEach(k=>{ if(anz[k])out.dims[k]=summe[k]/anz[k]; }); }
  return out;
}
function tpBewZahl(x){ return x==null?"–":x.toFixed(1).replace(".",","); }
/* Kurzform für Liste und Auswahl: leer, wenn nie bewertet. */
function tpBewKurz(formIdx){
  const b=tpUebungBewertung(formIdx); if(!b.n)return "";
  return `<span title="Ø Bewertung der Trainer: Durchführung, Spaß, Anforderung" aria-label="Bewertung der Trainer im Schnitt ${tpBewZahl(b.schnitt)} von 5, ${b.n} mal bewertet" style="white-space:nowrap">★ ${tpBewZahl(b.schnitt)} <span style="color:var(--text3)">(${b.n}×)</span></span>`;
}
/* Detail: Schnitt je Antippreihe und jeder Einsatz mit Datum, Trainer und seinen drei Werten. */
function tpBewDetailHtml(formIdx){
  const b=tpUebungBewertung(formIdx); if(!b.n)return "";
  const kurz={"Durchführung":"Durchführung","Spaßfaktor Kinder":"Spaß","Anforderung umgesetzt":"Anforderung"};
  const dims=TP_BEW_DIMS.filter(k=>b.dims[k]!=null).map(k=>`${kurz[k]} <b>${tpBewZahl(b.dims[k])}</b>`).join(" · ");
  const zeilen=b.einsaetze.slice(0,8).map(x=>`<div style="margin-top:3px">• ${new Date(x.datum+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"})}${x.trainer?" · "+esc(x.trainer):""}: ${TP_BEW_DIMS.filter(k=>x.werte[k]!=null).map(k=>`${kurz[k]} ${x.werte[k]}/5`).join(" · ")}</div>`).join("");
  return `<div style="margin-top:8px;font-size:var(--s-klein);color:var(--text2)"><strong>★ Bewertung der Trainer (${b.n}×, Ø ${tpBewZahl(b.schnitt)} von 5)</strong><div style="margin-top:2px">${dims}</div>${zeilen}</div>`;
}
/* v483: Kommentare der Trainer zu einer Uebung aus „Einheit bewerten" – juengster zuerst. */
function tpUebungKommentare(formIdx){
  const out=[];
  if(typeof EVAL_DATA!=="object"||!EVAL_DATA)return out;
  const f=tpAllForms()[formIdx], ich={formIdx,formName:f&&f.name};   // v586: der Name entscheidet, der Index nur ohne Namen
  Object.keys(EVAL_DATA).sort().reverse().forEach(datum=>{
    (EVAL_DATA[datum]||[]).forEach(e=>{ if(e&&tfGleicheUebung(e,ich)&&e.notiz&&String(e.notiz).trim())out.push({datum,trainer:e.trainer||"",notiz:String(e.notiz).trim()}); });
  });
  return out;
}
function tpExerciseHistoryHtml(formIdx){
  const hist=tpGetExerciseHistory(formIdx);
  if(!hist.length) return '<span style="color:var(--text3);font-size:var(--s-klein)">Noch nie verwendet</span>';
  const k=tpUebungKommentare(formIdx)[0];
  const kurz=k?` · 💬 „${esc(k.notiz.length>70?k.notiz.slice(0,68)+"…":k.notiz)}“`:"";
  const bew=tpBewKurz(formIdx);
  return `<span style="color:var(--text3);font-size:var(--s-klein)" title="${k?esc(k.notiz+" ("+(k.trainer?k.trainer+", ":"")+new Date(k.datum).toLocaleDateString("de-DE")+")"):""}">${bew?bew+" · ":""}✓ ${hist.length}× verwendet – zuletzt ${new Date(hist[0]).toLocaleDateString("de-DE")}${kurz}</span>`;
}

/* v518 – PO: „Beim Warm up Adler ist nur eine der vier Übungen zu sehen. Alle vier wären
   sinnvoll." Das Einlaufprogramm hat eine Übersichts-Skizze, die vier Stufen liegen aber als
   eigene Übungen mit eigener Zeichnung daneben. Hier werden sie zusammengeholt – nicht
   kopiert: ändert jemand eine Stufe, ändert sie sich auch hier.
   Zugeklappt, weil vier Skizzen die Ansicht der Dach-Übung sonst erschlagen. */
function tpReiheHtml(name){
  const reihe=(typeof UEB_REIHEN==="object"&&UEB_REIHEN)?UEB_REIHEN[String(name||"").trim()]:null;
  if(!reihe||!reihe.length)return "";
  const alle=(typeof tpAllForms==="function")?(tpAllForms()||[]):[];
  const treffer=reihe.map(n=>alle.find(f=>String(f.name||"").trim()===n)).filter(Boolean);
  if(!treffer.length)return "";
  const stufen=treffer.map((f,i)=>`<div style="margin-top:8px;padding-top:8px;border-top:var(--border)">
      <div style="font-size:var(--s-text);font-weight:800">${i+1} · ${esc(f.name)}</div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin:2px 0 3px">⏱ ${esc(f.dauer||"?")} Min · 📐 ${esc(f.feld||"?")}</div>
      ${f.svg||""}
      <div style="font-size:var(--s-klein);line-height:1.5;white-space:pre-wrap">${esc(f.ablauf||f.kurz||"")}</div>
    </div>`).join("");
  return `<details style="border:var(--border-s);border-radius:10px;padding:8px 10px;margin-bottom:8px">
    <summary style="cursor:pointer;font-size:var(--s-text);font-weight:800;min-height:28px;display:flex;align-items:center">🔎 Die ${treffer.length} Stufen einzeln</summary>
    ${stufen}</details>`;
}
/* Welle 1 darf eine Welle-2-Funktion nie ungeprüft aufrufen (CLAUDE.md). Ohne das
   Skizzen-Modul gibt es eben keine Beschreibung – und damit keine Materialzeile. */
function _skzSpecSicher(f){ return (typeof skzSpecVon==="function")?skzSpecVon(f):null; }
function tpShowExercise(formIdx,planMin){
  if(typeof _skzDetailBild!=="undefined")_skzDetailBild=0;   // v557: jede Übung beginnt bei Bild 1
  const allForms=tpAllForms();
  const f=allForms[formIdx];
  if(!f)return;
  const hist=tpGetExerciseHistory(formIdx);
  const komm=tpUebungKommentare(formIdx).slice(0,3);
  const kommHtml=komm.length?`<div style="margin-top:8px;font-size:var(--s-klein);color:var(--text2)"><strong>💬 Kommentare der Trainer:</strong>${komm.map(k=>`<div style="margin-top:3px">„${esc(k.notiz)}“ <span style="color:var(--text3)">– ${k.trainer?esc(k.trainer)+", ":""}${new Date(k.datum).toLocaleDateString("de-DE")}</span></div>`).join("")}</div>`:"";
  const histHtml=tpBewDetailHtml(formIdx)+kommHtml+(hist.length?`<div style="margin-top:8px;font-size:var(--s-klein);color:var(--text2)"><strong>Einsatz-Historie (${hist.length}×):</strong><br>${hist.slice(0,8).map(d=>'• '+new Date(d).toLocaleDateString("de-DE")).join('<br>')}</div>`:'<div style="margin-top:8px;font-size:var(--s-klein);color:var(--text3)">Noch nie in einer Einheit verwendet.</div>');
  /* PO v412: „oben die Zeile ist abgetrennt im text und unten steht der text komplett
     nochmal." – `kurz` ist bei eigenen Übungen genau der abgeschnittene Anfang von
     `ablauf` (slice(0,80)). Als Untertitel über demselben Text ist das keine
     Zusammenfassung, sondern eine kaputte Dopplung. Nur zeigen, wenn es wirklich etwas
     anderes ist. */
  const kurz=String(f.kurz||"").trim(), ablauf=String(f.ablauf||"").trim();
  const norm=s=>s.replace(/\s+/g," ").toLowerCase();
  const zeigKurz=kurz&&!norm(ablauf).startsWith(norm(kurz).replace(/[.…]+$/,""));
  const eigene=!!(f.custom||f.id);
  const modal=document.createElement("div");
  modal.id="uebung-modal"; modal.dataset.name=f.name;
  // v691: als Dialog gekennzeichnet – vorher griff der zentrale Fokus-Trap hier nicht
  modal.setAttribute("role","dialog"); modal.setAttribute("aria-modal","true"); modal.setAttribute("aria-labelledby","uebung-modal-titel");
  modal.style.cssText="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px";
  if(typeof zOben==="function")modal.style.zIndex=zOben(9999);
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  modal.innerHTML=`<div style="background:var(--surface);border-radius:var(--rl);padding:16px;max-width:380px;width:100%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,.25)">
    <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
      <div id="uebung-modal-titel" style="font-size:var(--s-karte);font-weight:700;color:var(--text)">${esc(f.name)}</div>
      <button class="btn" aria-label="Schließen" onclick="this.closest('div[style*=fixed]').remove()" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-teil)">×</button>
    </div>
    ${zeigKurz?`<div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:6px">${esc(kurz)}</div>`:""}
    <!-- v691: Kennzahlen zuerst, dann Bild, Ablauf und Coaching; die Handlungen (bearbeiten,
         kopieren) ans Ende – vorher standen sie zwischen Ablauf und Coaching-Tipps. -->
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      ${planMin
        ?`<span class="tp-ex-planzeit" style="font-size:var(--s-klein);font-weight:700;background:var(--surface2);border:1px solid var(--rand-bedien);padding:2px 6px;border-radius:4px">⏱ Im Plan: ${planMin} Min.</span>${f.dauer&&String(f.dauer).trim()!==String(planMin)?`<span style="font-size:var(--s-klein);background:var(--surface);padding:2px 6px;border-radius:4px">Richtwert ${esc(f.dauer)}${/min/i.test(String(f.dauer))?"":" Min."}</span>`:""}`
        :`<span style="font-size:var(--s-klein);background:var(--surface);padding:2px 6px;border-radius:4px">⏱ ${esc(f.dauer)}</span>`}
      ${(function(){ /* v720: Kinder je Station aus den festen Feldern, der Text als Erklärung daneben */
        const sp=tpUebungSpanne(formIdx), zahl=sp.alle?"alle":(sp.max?(sp.min===sp.max?String(sp.min):sp.min+"–"+sp.max)+" je Feld":"");
        return `<span class="tp-ex-spieler" title="${esc(String(f.spieler||""))}" style="font-size:var(--s-klein);background:var(--surface);padding:2px 6px;border-radius:4px">👥 ${zahl?esc(zahl):esc(String(f.spieler||"?"))}${sp.tw?" · 🧤 Torwart":""}</span>${zahl&&f.spieler&&String(f.spieler).trim()!==zahl?`<span style="font-size:var(--s-klein);color:var(--text2);padding:2px 0">${esc(String(f.spieler))}</span>`:""}`;
      })()}
      <span style="font-size:var(--s-klein);background:var(--surface);padding:2px 6px;border-radius:4px">📐 ${f.feld||"?"}</span>
      ${(function(){const b=typeof tpBetreuungWert==="function"?tpBetreuungWert(f):null;return b?`<span class="tp-ex-betr" style="font-size:var(--s-klein);background:var(--surface);padding:2px 6px;border-radius:4px">👤 ${UEBUNG_BETREUUNG[b.wert].kurz}${b.bestaetigt?"":" (Vorschlag)"}</span>`:"";})()}
    </div>
    <div id="uebung-sterne" role="group" aria-label="Schwierigkeit" style="display:flex;align-items:center;gap:6px;margin:0 0 8px">
      <span style="font-size:var(--s-klein);font-weight:700;color:var(--text2);margin-right:2px">Schwierigkeit</span>
      ${[1,2,3].map(n=>`<button type="button" data-stern="${n}" aria-pressed="${_tpStern(f)===n}" onclick="tpSternSetzen(this.closest('#uebung-modal').dataset.name,${n})" style="min-height:44px;min-width:56px;padding:0 8px;border:1px solid var(--rand-bedien);border-radius:10px;background:var(--surface);color:var(--text);font-family:inherit;font-size:var(--s-text);cursor:pointer">${"⭐".repeat(n)}</button>`).join("")}
    </div>
    ${f.svg
      ? `<div id="uebung-skizze" style="margin-bottom:2px">${f.svg}</div>${typeof skzLegende==="function"?skzLegende(false,_skzSpecSicher(f)):""}${typeof skzBilderLeiste==="function"?skzBilderLeiste(formIdx):""}${typeof matBedarfZeile==="function"?matBedarfZeile(_skzSpecSicher(f)):""}${typeof skzGrossKnopf==="function"?skzGrossKnopf(f.name,formIdx):""}${typeof skzTeilenKnopf==="function"?skzTeilenKnopf(f.name):""}`
      : (eigene?`<div style="border:1px dashed var(--text3);border-radius:10px;padding:12px;margin-bottom:8px;text-align:center">
          <div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:8px">Für diese Übung gibt es noch keine Skizze.</div>
          <button class="btn btn-sm" onclick="uebungSkizzeNachtragen(${formIdx})" style="min-height:44px;font-size:var(--s-text)">🎨 Skizze zeichnen</button>
        </div>`:"")}
    <div style="font-size:var(--s-klein);color:var(--text);white-space:pre-wrap;line-height:1.5;margin-bottom:8px">${esc(f.ablauf||"")}</div>
    ${String(f.ablauf_lang||"").trim()?`<details class="ue-lang" style="border:var(--border-s);border-radius:10px;padding:8px 10px;margin-bottom:8px"><summary style="cursor:pointer;font-size:var(--s-text);font-weight:700;min-height:44px;display:flex;align-items:center">📖 Ganze Beschreibung – Ziele und alle Einzelheiten</summary><div style="font-size:var(--s-klein);color:var(--text);white-space:pre-wrap;line-height:1.5;margin-top:6px">${esc(f.ablauf_lang)}</div></details>`:""}
    ${f.coaching?`<div style="font-size:var(--s-klein);color:var(--text2);background:var(--surface);padding:8px;border-radius:6px;white-space:pre-wrap;margin-bottom:8px"><strong>🎯 Coaching-Tipps:</strong>\n${esc(f.coaching)}</div>`:""}
    ${(typeof PROVOKATIONEN!=="undefined"&&Array.isArray(PROVOKATIONEN[f.name]||PROVOKATIONEN[tpNameUrsprung(f.name)]))?`<div class="ue-provokation" style="font-size:var(--s-klein);color:var(--text2);background:var(--surface);padding:8px;border-radius:6px;margin-bottom:8px"><strong>📏 Zusatzregeln</strong>${typeof infoTipp==="function"?infoTipp("Zusatzregel",INFO_ZUSATZREGEL):""} <strong>(optional, eine pro Block):</strong><ul style="margin:4px 0 0 18px;padding:0">${(PROVOKATIONEN[f.name]||PROVOKATIONEN[tpNameUrsprung(f.name)]).map(r=>`<li>${esc(r)}</li>`).join("")}</ul></div>`:""}
    ${tpReiheHtml(f.name)}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      ${uebungEditierbar(f)?`<button type="button" class="btn" onclick="uebungBearbeiten(${formIdx})" style="flex:1 1 140px;min-height:44px;justify-content:center"><i class="ti ti-pencil"></i>Übung bearbeiten</button>`:""}
      <button type="button" class="btn" onclick="uebungKopieren(${formIdx})" style="flex:1 1 140px;min-height:44px;justify-content:center"><i class="ti ti-copy"></i>Übung kopieren</button>
      <button type="button" class="btn" onclick="uebungArchivieren(${formIdx},${tpIstArchiviert(f)?"false":"true"})" style="flex:1 1 140px;min-height:44px;justify-content:center">${tpIstArchiviert(f)?"↩ Zurückholen":"📦 Archivieren"}</button>
    </div>
    ${histHtml}
  </div>`;
  document.body.appendChild(modal);
}

// Stationen-Board: Trainer-Zuweisung pro Übungs-Station (wer macht was)
let tpCoaches={};
/* ═══ v883 · 4.8 Schritt 4 – DIE ÜBUNGSWAHL LIEGT IM ZUSTAND ═════════════════════════════
   Welche Übung in welchem Feld steht, steht in TP_ZUSTAND.wahl, nicht mehr nur im versteckten
   Auswahlfeld. Schlüssel wie bei tpCoaches: die Kennung „tp-form-<Block>-<Feld>“; Wert
   {i, station?, alle?, erbt?} – i ist der Index in tpAllForms() (null: Feld leer, nur Marken),
   station/alle die Vorlagen-Marken (v608), erbt die geerbte Übung im Durchgang (v621).
   Gelesen wird nur noch über tpWahlIdx, geändert über tpWahlSetzen. Das Zeichnen projiziert
   den Zustand auf Auswahlfeld, Picker-Knopf und Marken (data-station, data-alle, data-erbt).
   v888 · 4.8 Schritt 8: Die Übergangsbrücke (_tpDomNachziehen) ist entfernt – der Zustand führt
   allein. Ein sel.value= von außen ohne Ereignis ändert weder Zustand noch Speicherung; das
   nächste Zeichnen setzt das Feld zurück. Übernommen wird nur, was über ein Ereignis
   (tpOnSelectChange) oder einen Setter kommt. */
const TP_ZUSTAND={wahl:{},tw:{},kind:{},roll:{}};
/* ═══ v886 · 4.8 Schritt 6 – TORWART-HAKEN UND EINZELKIND IM ZUSTAND ═══════════════════════
   TP_ZUSTAND.tw:   Blockindex → Liste der angehakten Torhüter-Namen; fehlt der Eintrag
                    (undefined), gilt die Vorgabe „alle angebotenen“ (tpTwAngebot) – wie früher
                    der frisch gezeichnete Haken ohne gemerkten Wert.
   TP_ZUSTAND.kind: Blockindex → Liste der Kinder im Einzeltraining (v977: Häkchen statt einer Auswahl;
                    vorher ein Name oder "").
   TP_ZUSTAND.roll: Blockindex → {n,takt} – „Alle rollierend“ (v977): niemand fehlt im Hauptteil, der Trainer
                    holt sich alle takt Minuten n Kinder heraus; fehlt der Eintrag, gilt „Ausgewählte“.
   Geändert wird über tpTwSetzen/tpKindSetzen (Haken und Auswahl rufen sie), beim Öffnen über
   tpZustandLaden, beim Verschieben über _tpTwKindUmbenennen. Das Zeichnen projiziert beides auf
   .checked bzw. den Wert der Auswahl (_tpTwKindAufSeite). Einträge ohne Haken/Auswahl auf der
   Seite fallen bei der Projektion weg (wie früher der gemerkte Wert eines verschwundenen Blocks).
   v888: Die Brücke (_tpTwKindNachziehen) ist entfernt – ein .checked=/.value= ohne Ereignis
   ändert den Zustand nicht; Haken und Auswahl rufen ihre Setter per onchange. */
/* Angehakte Torhüter des Blocks si in der Reihenfolge des Angebots (wie die Haken auf der Seite). */
function tpTwAn(si){ const l=TP_ZUSTAND.tw[si]; return tpTwAngebot(si).map(k=>k.name).filter(n=>l===undefined||l.includes(n)); }
/* v977: Kinder des Einzelblocks als Liste; tpKindVon bleibt die Zeile zum Anzeigen („Kind A, Kind B“). */
function tpKinderVon(si){ const k=TP_ZUSTAND.kind[si]; return Array.isArray(k)?k.slice():(k?[String(k)]:[]); }
function tpKindVon(si){ return tpKinderVon(si).join(", "); }
function tpRollVon(si){ const r=TP_ZUSTAND.roll[si]; return r?{n:r.n,takt:r.takt,...(r.versetzt?{versetzt:true}:{})}:null; }
const TP_ROLL_N=[1,2,3,4], TP_ROLL_TAKT=[3,4,5,6,7,8,10];
/* „Alle rollierend“ an/aus; obj ergänzt n oder takt. Speichert nicht selbst. */
function tpRollSetzen(si,obj){
  if(!obj){ delete TP_ZUSTAND.roll[si]; return; }
  const alt=TP_ZUSTAND.roll[si]||{n:2,takt:6};
  const n=Number(obj.n!=null?obj.n:alt.n), takt=Number(obj.takt!=null?obj.takt:alt.takt);
  const versetzt=obj.versetzt!=null?obj.versetzt===true:alt.versetzt===true;   // v1043: versetzt wechseln (aus der Vorlage L5-10)
  TP_ZUSTAND.roll[si]={n:TP_ROLL_N.includes(n)?n:2,takt:TP_ROLL_TAKT.includes(takt)?takt:6,...(versetzt?{versetzt:true}:{})};
}
/* Haken name an/aus; name null: zurück zur Vorgabe (alle angebotenen). Speichert nicht selbst – der
   Haken ruft danach tpGeaendert (v895: verzögert speichern, Fehlerbild 7 behoben). */
function tpTwSetzen(si,name,an){
  const tw=TP_ZUSTAND.tw;
  if(name==null)delete tw[si];
  else{ const l=(tw[si]===undefined?tpTwAngebot(si).map(k=>k.name):tw[si]).filter(n=>n!==name); if(an)l.push(String(name)); tw[si]=l; }
}
/* v977: mit an (true/false) ein Häkchen; ohne an wie früher: genau dieses Kind (oder keins). Eine Liste setzt alle. */
function tpKindSetzen(si,name,an){
  if(Array.isArray(name)){ TP_ZUSTAND.kind[si]=name.map(String); return; }
  if(an===undefined){ TP_ZUSTAND.kind[si]=name?[String(name)]:[]; return; }
  const l=tpKinderVon(si).filter(n=>n!==String(name)); if(an)l.push(String(name));
  const reihe=KADER.map(k=>k.name); l.sort((a,b)=>reihe.indexOf(a)-reihe.indexOf(b));
  TP_ZUSTAND.kind[si]=l;
}
/* Neue Blockindizes (tpSlotsNeuOrdnen): neuVon alter → neuer Index; fehlt einer, ist der Block weg. */
function _tpTwKindUmbenennen(neuVon){
  ["tw","kind","roll"].forEach(art=>{
    const alt=TP_ZUSTAND[art], neu={};
    Object.keys(alt).forEach(si=>{ const ni=neuVon[si]; if(ni!=null)neu[ni]=alt[si]; });
    TP_ZUSTAND[art]=neu;
  });
}
/* Haken und Auswahl auf der Seite, je Blockindex. */
function _tpTwKindAufDom(){
  const tw={}, kind={}, wer={};
  document.querySelectorAll(".tp-tw-player").forEach(c=>{ const si=c.dataset.slot; if(/^\d+$/.test(si))(tw[si]=tw[si]||[]).push(c); });
  /* v977: Häkchen je Kind statt einer Auswahl; dazu der Umschalter „Ausgewählte / Alle rollierend“ */
  document.querySelectorAll(".tp-ind-player").forEach(c=>{ const si=c.dataset.slot; if(/^\d+$/.test(si))(kind[si]=kind[si]||[]).push(c); });
  document.querySelectorAll(".tp-ind-wer").forEach(w=>{ const si=w.dataset.slot; if(/^\d+$/.test(si))wer[si]=w; });
  return {tw,kind,wer};
}
const _tpTwSoll=(l,name)=>l===undefined||l.includes(name);
/* Gespeicherte Slots → tw/kind (index: gespeicherter Block → heutiger Index). Ohne Seite: ein Haken
   gilt nur am Torwart-Block, ein Kind nur am Einzelblock und nur, wenn es (aktiv) im Kader steht –
   dieselben Bedingungen wie früher die vorhandenen Haken bzw. Optionen. v892: tpZustandLaden leert
   tw/kind vorher – was nicht gespeichert ist, gilt als Vorgabe (Fehlerbild 6 behoben). */
function _tpTwKindLaden(slots,index){
  (slots||[]).forEach((s,si0)=>{
    const si=index?index[si0]:si0; if(si==null||!tpSlots[si])return;
    const art=_tpFeldArt(tpSlots[si]);
    if(Array.isArray(s.tw)&&art==="tw"){ TP_ZUSTAND.tw[si]=((typeof kidListFromIds==="function")?kidListFromIds(s.tw):s.tw).map(String); }
    if(s.kind!=null&&art==="einzel"){   // v977: ein Kind (ID) wie bisher oder eine Liste
      const name=x=>(typeof kidName==="function"&&/^\d+$/.test(String(x)))?kidName(x):x;
      const l=(Array.isArray(s.kind)?s.kind:[s.kind]).map(name).filter(n=>n&&KADER.some(k=>k.aktiv!==false&&k.name===n));
      if(l.length)tpKindSetzen(si,l);
    }
    if(s.rolliert&&art==="einzel")tpRollSetzen(si,s.rolliert);
  });
}
/* Projektion: Zustand → Haken (.checked) und Auswahl (Wert); danach die Empfehlungen im
   Einzeltraining wie früher beim Wiedereinsetzen. Ein Kind, das die Auswahl nicht anbietet,
   fällt still weg. */
function _tpTwKindAufSeite(){
  const d=_tpTwKindAufDom(), tw=TP_ZUSTAND.tw, kind=TP_ZUSTAND.kind;
  Object.keys(d.tw).forEach(si=>d.tw[si].forEach(c=>{ const soll=_tpTwSoll(tw[si],c.value); if(c.checked!==soll)c.checked=soll; }));
  Object.keys(tw).forEach(si=>{ if(!d.tw[si])delete tw[si]; });
  /* v977: Häkchen der Kinder, Umschalter und die beiden Zahlen bei „rollierend“; ein Kind, das nicht
     (mehr) angeboten wird, fällt still weg. */
  Object.keys(kind).forEach(si=>{ if(!d.wer[si])delete kind[si]; });
  Object.keys(TP_ZUSTAND.roll).forEach(si=>{ if(!d.wer[si])delete TP_ZUSTAND.roll[si]; });
  Object.keys(d.wer).forEach(si=>{
    const boxen=d.kind[si]||[], angebot=boxen.map(c=>c.value);
    if(Array.isArray(kind[si]))kind[si]=kind[si].filter(n=>angebot.includes(n));
    const an=tpKinderVon(si), roll=tpRollVon(si), w=d.wer[si];
    boxen.forEach(c=>{ const soll=an.includes(c.value); if(c.checked!==soll)c.checked=soll; });
    w.querySelectorAll(".tp-ind-modus .seg-btn").forEach(b=>{ const soll=String(!!roll===(b.dataset.roll==="1")); if(b.getAttribute("aria-pressed")!==soll)b.setAttribute("aria-pressed",soll); b.classList.toggle("active",soll==="true"); });
    const ausw=w.querySelector(".tp-ind-auswahl"), rol=w.querySelector(".tp-ind-roll");
    if(ausw)ausw.hidden=!!roll; if(rol)rol.hidden=!roll;
    if(roll){ const nS=w.querySelector(".tp-ind-n"), tS=w.querySelector(".tp-ind-takt"); if(nS&&nS.value!==String(roll.n))nS.value=String(roll.n); if(tS&&tS.value!==String(roll.takt))tS.value=String(roll.takt); }
    if(typeof tpIndPlayerChange==="function")tpIndPlayerChange(Number(si));
  });
  /* Was die Projektion zuletzt gezeigt hat – daran erkennt tpZustandPruefen einen fremden Eingriff. */
  _tpTwKindProj={tw:{},kind:{}};
  Object.keys(d.tw).forEach(si=>{ const m=_tpTwKindProj.tw[si]={}; d.tw[si].forEach(c=>{ m[c.value]=c.checked; }); });
  Object.keys(d.kind).forEach(si=>{ const m=_tpTwKindProj.kind[si]={}; d.kind[si].forEach(c=>{ m[c.value]=c.checked; }); });
}
let _tpTwKindProj={tw:{},kind:{}};
/* Gespeicherte Haken und Kind setzen und gleich zeigen (für eine bereits gezeichnete Zeitleiste). */
function _tpTwKindAnwenden(slots,index){ _tpTwKindLaden(slots,index); _tpTwKindAufSeite(); }
function tpWahlIdx(selId){ const w=TP_ZUSTAND.wahl[selId]; return (w&&w.i!=null&&!isNaN(w.i))?w.i:null; }
/* Eintrag in einheitlicher Form – oder null, wenn er nichts trägt. */
function _tpWahlNorm(i,o){
  o=o||{};
  const w={i:(i==null||i===""||isNaN(Number(i)))?null:Number(i)};
  if(o.station!=null&&o.station!==""&&!isNaN(Number(o.station)))w.station=Number(o.station);
  if(o.alle===true||o.alle==="1")w.alle=true;
  if(o.erbt===true||o.erbt==="1")w.erbt=true;
  return (w.i==null&&w.station==null&&!w.alle&&!w.erbt)?null:w;
}
/* opt.hand: der Trainer hat gewählt – Hand schlägt Vorlage (Regel aus v535/v608): die Marken
   fallen überall weg, und die eigene Wahl im Durchgang ersetzt die geerbte (v621). */
function tpWahlSetzen(selId,i,opt){
  opt=opt||{};
  const wahl=TP_ZUSTAND.wahl;
  if(opt.hand)Object.keys(wahl).forEach(id=>{ const w=wahl[id]; if(w.station!=null||w.alle){ const n=_tpWahlNorm(w.i,{erbt:w.erbt}); if(n)wahl[id]=n; else delete wahl[id]; } });
  const w=_tpWahlNorm(i,opt.hand?{}:opt);
  if(w)wahl[selId]=w; else delete wahl[selId];
  return w;
}
/* Bietet das Auswahlfeld eines Blocks diese Übung an? Genau die <option>-Liste, die das Zeichnen
   aus tpFilteredOpts baut. v893: Was dort fehlt, fällt beim Zeichnen nicht mehr weg (Fehlerbild 4,
   siehe tpWahlMoeglich); es dient weiter zur Auswahl von Vorschlägen. menge: Zwischenspeicher je Blocktyp für eine Runde. */
function tpWahlZulaessig(si,i,menge){
  const slot=tpSlots[si]; if(!slot||i==null||isNaN(i))return false;
  const typ=slot.typ||"main";
  let m=menge&&menge[typ];
  if(!m){ m=new Set(tpFilteredOpts(typ).map(x=>x.i)); if(menge)menge[typ]=m; }
  return m.has(Number(i));
}
/* v893: Gibt es die Übung überhaupt? Eine gewählte Übung bleibt, auch wenn der Blocktyp sie nicht
   anbietet (Fehlerbild 4) – sie bekommt dann einen Hinweis am Feld (_tpFremdHinweis). */
function tpWahlMoeglich(i){ return i!=null&&!isNaN(i)&&!!tpAllForms()[Number(i)]; }
/* v893: Hinweis unter der Übungszeile, wenn die gewählte Übung nicht zum Blocktyp passt. Text und
   Zeichen tragen die Bedeutung, nicht die Farbe. */
function _tpFremdHinweis(sel,an){
  const id=sel.id+"-fremd", da=document.getElementById(id);
  if(!an){ if(da)da.remove(); return; }
  if(da)return;
  const zeile=sel.closest(".tp-feld-zeile")||sel; if(!zeile.parentNode)return;
  const d=document.createElement("div"); d.id=id; d.className="tp-fremd-hinweis";
  d.style.cssText="font-size:var(--s-klein);color:var(--text2);padding:2px 0 4px;line-height:1.4";
  d.textContent="⚠️ Passt nicht zum Blocktyp – bleibt trotzdem im Plan.";
  zeile.parentNode.insertBefore(d,zeile.nextSibling);
}
/* Die Felder eines Blocks in ihrer Reihenfolge (Zahl aus dem Modell, v881). */
function tpWahlFelder(si){ return Array.from({length:tpFelderZahl(si)},(_,p)=>`tp-form-${si}-${p}`); }
/* v884: Alle Felder in der Reihenfolge der Seite (parallele Blöcke unter ihrem Hauptteil). */
function _tpAlleFelder(){ const out=[]; _tpRenderReihe().forEach(si=>tpWahlFelder(si).forEach((id,p)=>out.push({id,si,p}))); return out; }
/* v884: Erstes Feld, das Übung i anbietet (tpWahlZulaessig) – mit nurFrei nur ein leeres. Ersetzt
   die Suche über die Auswahlfelder (In den Plan, Empfehlung). */
function _tpWahlFeldFuer(i,nurFrei){
  i=Number(i); const menge={};
  const f=_tpAlleFelder().find(x=>(!nurFrei||tpWahlIdx(x.id)==null)&&tpWahlZulaessig(x.si,i,menge));
  return f?f.id:null;
}
function _tpWahlAusSel(s){ const d=s.dataset; return _tpWahlNorm(s.value,{station:d.station,alle:d.alle,erbt:d.erbt}); }
function _tpWahlGleich(a,b){ return JSON.stringify(_tpWahlNorm(a&&a.i,a))===JSON.stringify(_tpWahlNorm(b&&b.i,b)); }
/* v884 · Bündel-Setter: Blöcke bekommen neue Indizes (Verschieben, Löschen, Rückgängig,
   Durchgänge). neuVon: alter Index → neuer Index; fehlt einer, ist der Block weg und seine Wahl
   mit ihm. Wie tpCoaches. */
function tpWahlUmbenennen(neuVon){
  const wahl=TP_ZUSTAND.wahl, neu={};
  const um=k=>{ const m=/^tp-form-(\d+)-(\d+)$/.exec(k); if(!m)return k; const ni=neuVon[m[1]]; return ni!=null?`tp-form-${ni}-${m[2]}`:null; };
  Object.keys(wahl).forEach(k=>{ const nk=um(k); if(nk)neu[nk]=wahl[k]; delete wahl[k]; });
  Object.assign(wahl,neu);
}
/* Nach dem Zeichnen, vor der Projektion: was die neuen Auswahlfelder nicht tragen, fällt weg –
   Felder, die es nicht mehr gibt; Übungen, die der Block nicht anbietet (die Marken bleiben am
   leeren Feld); geerbte Übungen, die _tpKetteNachziehen gleich neu vom Kopf holt. */
function _tpWahlBereinigen(){
  const wahl=TP_ZUSTAND.wahl, felder=new Set(), menge={};
  tpSlots.forEach((s,si)=>tpWahlFelder(si).forEach(id=>felder.add(id)));
  Object.keys(wahl).forEach(id=>{
    const w=wahl[id], m=/^tp-form-(\d+)-\d+$/.exec(id);
    if(!felder.has(id)||!m){ delete wahl[id]; return; }
    let i=w.i;
    if(w.erbt)i=null;
    else if(i!=null&&!tpWahlMoeglich(i))i=null;   // v893: nur, was es nicht mehr gibt – nicht, was der Blocktyp nicht anbietet
    const n=_tpWahlNorm(i,{station:w.station,alle:w.alle});
    if(n)wahl[id]=n; else delete wahl[id];
  });
}
/* Projektion: Zustand → Auswahlfeld (Wert), Marken und Picker-Knopf; mitHist auch die
   Einsatz-Historie unter dem Feld (beim Zeichnen, wie zuvor beim Wiedereinsetzen). Eine Übung,
   die das Auswahlfeld nicht anbietet, fällt still weg – wie bisher beim Zeichnen. */
function _tpWahlAufSeite(mitHist){
  const wahl=TP_ZUSTAND.wahl;
  document.querySelectorAll(".tp-form-sel").forEach(s=>{
    let w=wahl[s.id];
    let v=(w&&w.i!=null)?String(w.i):"";
    /* v893 (Fehlerbild 4): Eine gewählte Übung, die der Blocktyp nicht anbietet (Tausch, KI-Tausch),
       bekommt eine eigene Option im Feld und bleibt – vorher fiel sie hier still weg. Nur eine Übung,
       die es gar nicht (mehr) gibt, fällt weg. */
    s.querySelectorAll("option[data-fremd]").forEach(o=>{ if(o.value!==v)o.remove(); });
    if(v&&!s.querySelector(`option[value="${v}"]`)){
      if(tpWahlMoeglich(w.i)){ const f=tpAllForms()[w.i], o=new Option(`${f.name} (${f.dauer})`,v); o.dataset.fremd="1"; s.add(o); }
      else{ w=_tpWahlNorm(null,w); if(w)wahl[s.id]=w; else delete wahl[s.id]; v=""; }
    }
    _tpFremdHinweis(s,!!(v&&s.querySelector(`option[value="${v}"][data-fremd]`)));
    const neu=s.value!==v; if(neu)s.value=v;
    if(w&&w.station!=null)s.dataset.station=String(w.station); else delete s.dataset.station;
    if(w&&w.alle)s.dataset.alle="1"; else delete s.dataset.alle;
    if(w&&w.erbt)s.dataset.erbt="1"; else delete s.dataset.erbt;
    if((neu||w)&&typeof tpPickSync==="function")tpPickSync(s.id);
    if(mitHist&&w&&w.i!=null&&!w.erbt){ const hd=document.getElementById(s.id+"-hist"); if(hd&&typeof tpExerciseHistoryHtml==="function")hd.innerHTML=tpExerciseHistoryHtml(w.i); }
  });
  try{ tpDetailWege(); }catch(e){}   // v952: „Training füllen“ nur bei leerem Plan
}
/* Prüfhilfe (Prüffall v883): wo weichen Auswahlfeld, Marken oder Picker-Knopf vom Zustand ab?
   Leere Liste = Seite und Zustand stimmen überein. Liest nur, ändert nichts.
   v888: Ein sel.value= ohne Ereignis wird gemeldet (die Seite weicht vom führenden Zustand ab,
   bis das nächste Zeichnen sie zurücksetzt). */
function tpZustandPruefen(opt){
  opt=opt||{};
  const wahl=TP_ZUSTAND.wahl, ab=[], gesehen=new Set(), kurz=w=>w?JSON.stringify(w):"leer";
  document.querySelectorAll(".tp-form-sel").forEach(s=>{
    gesehen.add(s.id);
    const d=_tpWahlAusSel(s), w=wahl[s.id];
    if(!_tpWahlGleich(d,w))ab.push(`${s.id}: Seite ${kurz(d)} · Zustand ${kurz(_tpWahlNorm(w&&w.i,w))}`);
    const b=document.getElementById(s.id+"-pick"), i=tpWahlIdx(s.id), o=i!=null?s.querySelector(`option[value="${i}"]`):null;
    const soll=o?o.textContent:"— Übung wählen —";
    if(b&&b.textContent!==soll)ab.push(`${s.id}-pick: Knopf „${b.textContent}“ · Zustand „${soll}“`);
  });
  Object.keys(wahl).forEach(id=>{ if(!gesehen.has(id))ab.push(`${id}: im Zustand ${kurz(wahl[id])}, aber kein Auswahlfeld`); });
  /* v886: Torwart-Haken und Einzelkind. Ein fremder Eingriff (Haken oder Auswahl weicht von der
     letzten Projektion ab, ohne dass ein Setter lief – .checked=/.value= ohne Ereignis) ist kein
     Fehler von Zustand oder Projektion. v888: Er wird nicht übernommen – der Zustand führt, das
     nächste Zeichnen setzt die Seite zurück. Gemeldet wird er nur mit opt.fremd. */
  const d=_tpTwKindAufDom(), tw=TP_ZUSTAND.tw, kind=TP_ZUSTAND.kind, pj=_tpTwKindProj;
  Object.keys(d.tw).forEach(si=>d.tw[si].forEach(c=>{
    const soll=_tpTwSoll(tw[si],c.value); if(c.checked===soll)return;
    const zuletzt=pj.tw[si]?pj.tw[si][c.value]:undefined, fremd=zuletzt!==undefined&&zuletzt!==c.checked;
    if(!fremd||opt.fremd)ab.push(`Torwart-Haken ${si}/${c.value}: Seite ${c.checked?"an":"aus"} · Zustand ${soll?"an":"aus"}${fremd?" (fremder Eingriff, nicht übernommen)":""}`);
  }));
  Object.keys(tw).forEach(si=>{ if(!d.tw[si])ab.push(`Torwart-Haken ${si}: im Zustand ${JSON.stringify(tw[si])}, aber keine Haken`); });
  Object.keys(d.kind).forEach(si=>d.kind[si].forEach(c=>{   // v977: Häkchen je Kind
    const soll=tpKinderVon(si).includes(c.value); if(c.checked===soll)return;
    const zuletzt=pj.kind[si]?pj.kind[si][c.value]:undefined, fremd=zuletzt!==undefined&&zuletzt!==c.checked;
    if(!fremd||opt.fremd)ab.push(`Einzelkind ${si}/${c.value}: Seite ${c.checked?"an":"aus"} · Zustand ${soll?"an":"aus"}${fremd?" (fremder Eingriff, nicht übernommen)":""}`);
  }));
  Object.keys(kind).forEach(si=>{ if(!d.wer[si]&&tpKinderVon(si).length)ab.push(`Einzelkind ${si}: im Zustand „${tpKindVon(si)}“, aber keine Auswahl`); });
  return ab;
}
/* Ein Trainer, ein Platz: wer an einem parallelen Block (Torwart-/Einzeltraining) dieses
   Hauptteils haengt, steht fuer dessen Felder nicht zur Verfuegung. Vorher zaehlte die
   Feldzahl alle angehakten Trainer – vier Trainer, Finn beim Torwart-Training, und
   trotzdem vier Felder, das vierte mit einem Trainer, der schon eines hatte. */
function tpParallelTrainer(mainIdx){
  const s=new Set();
  tpSlots.forEach((sl,i)=>{ if(tpIstParallel(sl)&&sl.parallelZu===mainIdx){const t=tpCoaches[`tp-form-${i}-0`]; if(t)s.add(t);} });
  return s;
}
/* Weniger Felder als ausgeloste Gruppen (weil ein Trainer am Torwart-/Einzelblock steht):
   die ueberzaehligen Gruppen spielen bei den kleinsten Feldern mit – nur fuer diesen
   Hauptteil, die Auslosung selbst bleibt unangetastet (ein anderer Hauptteil ohne Block
   hat wieder alle Gruppen). Kein Kind verschwindet, keine Gruppe wird gespeichert. */
/* ═══════════════════════════════════════════════════════════════════════════
   v573 – AN JEDEM FELD DIE ZAHL, DIE DIE ÜBUNG BRAUCHT

   PO am 18.09., dritter Anlauf am selben Bildschirmfoto: „Bei der Gruppe Grüne Krokodile
   ist die Übung aber für sechs Kinder. Und in der Gruppeneinteilung sind nur vier
   eingeteilt." Bei L4-8 brauchen die drei Stationen verschieden viele Kinder: „2 gegen 1
   plus Torwart" und „FUNiño 3 gegen 1" je vier aktive Plätze (ihre Beschreibung rechnet
   zwei Wartende dazu), „3 gegen 2 mit Wandspieler" sechs – dort wartet niemand. Vierzehn
   Kinder ergeben also genau 4 + 4 + 6. Die App teilte gleichmäßig 5/5/4 und stellte die
   Vierergruppe ausgerechnet ans Feld, das sechs braucht.

   Die Gruppen bleiben, wie sie sind – Namen, Trainer und Einteilung ändern sich nicht. Nur
   für den einzelnen Hauptteil wandern so viele Kinder von einem Feld zum anderen, wie die
   Übungen es verlangen, und der Plan sagt namentlich, wer. Beim Weiterrücken rechnet sich
   das neu: In jedem Hauptteil steht an jedem Feld die Zahl, die dort gebraucht wird.

   Bewusst so herum: Die gespeicherte Einteilung anzufassen hieße, die Gruppe des Kindes zu
   ändern – „meine Gruppe, mein Trainer" aus v514 gilt weiter. Geliehen wird immer vom Feld
   mit dem größten Überschuss, und ein Feld gibt nie unter seinen eigenen Bedarf ab.
   ═══════════════════════════════════════════════════════════════════════════ */
function tpFeldBedarfe(si,n){
  const slots=(typeof tpSlots!=="undefined")?tpSlots:[];
  const slot=slots[si]||{};
  const alle=(typeof tpAllForms==="function")?tpAllForms():[];
  const out=[];
  for(let p=0;p<n;p++){
    let idx=tpWahlIdx(`tp-form-${si}-${p}`);   // v883: aus dem Zustand
    /* Ohne Wahl sagt die Einheit selbst, welche Übung an dieses Feld gehört (slot.felder,
       seit v571). */
    if((idx==null||isNaN(idx))&&Array.isArray(slot.felder)&&slot.felder.length){
      const nm=(slot.felder[p%slot.felder.length]||{}).u;
      const i=alle.findIndex(f=>f&&f.name===nm);
      idx=(i>=0)?i:null;
    }
    out.push((idx!=null&&!isNaN(idx)&&typeof tpUebungBedarf==="function")?tpUebungBedarf(idx):0);
  }
  return out;
}
/* Kinder zwischen den Feldern ausgleichen, bis jedes seinen Bedarf trägt. Die Felder sind
   hier schon gedreht (Versatz), die Übung hängt am Feld – Index i ist also die Feldnummer. */
function tpFelderAusgleich(felder,bedarfe){
  if(!Array.isArray(bedarfe)||!Array.isArray(felder)||felder.length<2)return felder;
  const b=felder.map((f,i)=>Math.max(0,Number(bedarfe[i])||0));
  if(!b.some(Boolean))return felder;
  for(let schutz=0;schutz<60;schutz++){
    /* Das Feld mit der größten Unterdeckung zuerst – sonst bekäme ein Feld, dem eines
       fehlt, das Kind, das ein anderes zweimal braucht. */
    let fehlt=-1;
    felder.forEach((f,i)=>{
      const luecke=b[i]-f.kinder.length;
      if(b[i]&&luecke>0&&(fehlt<0||luecke>b[fehlt]-felder[fehlt].kinder.length))fehlt=i;
    });
    if(fehlt<0)break;
    let quelle=-1;
    felder.forEach((f,i)=>{
      if(i===fehlt)return;
      const ueber=f.kinder.length-b[i];
      if(ueber>0&&(quelle<0||ueber>felder[quelle].kinder.length-b[quelle]))quelle=i;
    });
    if(quelle<0)break;   // niemand hat etwas übrig – dann bleibt die Lücke und wird gemeldet
    const kind=felder[quelle].kinder.pop();
    if(kind==null)break;
    felder[fehlt].kinder.push(kind);
    (felder[fehlt].geliehen=felder[fehlt].geliehen||[]).push({kind,von:felder[quelle].name,emo:felder[quelle].emo});
    (felder[quelle].abgegeben=felder[quelle].abgegeben||[]).push({kind,an:felder[fehlt].name,emo:felder[fehlt].emo,feld:fehlt+1});
  }
  return felder;
}
/* v514 – PO: „Wenn wir zwei Gruppen haben und zwei Übungen machen, die Gruppen darauf
   aufteilen und dann die Gruppen einfach nur switchen."
   Bis dahin stand Gruppe 1 in JEDEM Hauptteil an Feld 1. Bei zwei Übungen nebeneinander
   machte Gruppe 1 also nur die eine und Gruppe 2 nur die andere. Jetzt rückt die
   Zuordnung von Hauptteil zu Hauptteil um eine Station weiter (Ringtausch): bei zwei
   Gruppen ist das ein Tausch, bei drei oder vier ein Weiterrücken.
   Der Versatz ist die EINZIGE Stelle, an der das passiert – wer die Gruppen anzeigt,
   fragt hier, statt selbst zu rechnen. */
function tpFelderGruppen(tg,n,weg,versatz,bedarfe){
  const alle=(tg&&tg.gruppen)||[];
  if(!alle.length)return [];
  const raus=Array.isArray(weg)?weg:[];
  // Vom Trainer weggelassene Felder: ihre Gruppe wird auf die anderen verteilt
  const g=alle.filter((x,i)=>!raus.includes(i)).concat(alle.filter((x,i)=>raus.includes(i)));
  n=Math.max(1,Math.min(n||g.length,g.length));
  const felder=g.slice(0,n).map(x=>({...x,kinder:(x.kinder||[]).slice(),dazu:[]}));
  g.slice(n).forEach(x=>{
    let ziel=felder[0]; felder.forEach(f=>{if(f.kinder.length<ziel.kinder.length)ziel=f;});
    ziel.kinder=ziel.kinder.concat(x.kinder||[]); ziel.dazu.push(x.name);
  });
  felder.forEach(f=>{ if(f.dazu.length)f.name=f.name+" + "+f.dazu.join(" + "); });
  /* Erst zusammenlegen, dann drehen: die weggelassenen Felder sind vorher verteilt, sonst
     wanderte eine Gruppe in ein Feld, das es in diesem Block gar nicht gibt. */
  const v=((Number(versatz)||0)%felder.length+felder.length)%felder.length;
  const gedreht=v?felder.slice(v).concat(felder.slice(0,v)):felder;
  /* v573: Erst drehen, dann ausgleichen – die Übung hängt am Feld, die Gruppe rückt weiter. */
  return tpFelderAusgleich(gedreht,bedarfe);
}
/* Der wievielte Hauptteil ist das? Daraus entsteht der Versatz von selbst – ohne dass
   jemand etwas einstellen muss. `slot.versatz` schlägt das über (Knopf am Block) und wird
   mit dem Plan gespeichert, weil tpSlotsMitZuordnung den ganzen Slot übernimmt. */
function tpVersatz(si){
  const slot=tpSlots[si]; if(!slot)return 0;
  if(slot.versatz!=null)return Number(slot.versatz)||0;
  let n=0; for(let i=0;i<si;i++) if(tpIstHauptteil((tpSlots[i]||{}).typ))n+=tpDurchgaenge(tpSlots[i]);   // v605: ein Block mit zwei Durchgängen rückt zweimal weiter
  return n;
}
/* v605 – PO: „Wir bauen 2 oder 3 Stationen auf, die Kinder wechseln in den Gruppen. Die
   Übungen sind in allen Hauptteilen identisch, nur die Gruppen rotieren. Bei jedem Wechsel
   wäre es aktuell ein neuer Hauptteil."
   Statt Hauptteile zu kopieren, bekommt EIN Block Durchgänge: Die Übung hängt am Feld wie
   bisher (v514/v573), und innerhalb des Blocks rückt die Einteilung je Durchgang um ein Feld
   weiter – dieselbe Rechnung wie „⇄ weiterrücken", nur mehrmals hintereinander. Die Dauer
   des Blocks ist die Gesamtzeit; sie wird auf die Durchgänge verteilt. */
function tpDurchgaenge(slot){
  /* v621: Ein Block teilt seine Zeit nicht mehr auf. Durchgänge laufen als eigene Hauptteile
     (Kette, siehe unten) – jeder mit voller Dauer. Rückgabe 1 hält Versatz, Timer und
     „Einheit bewerten“ auf dem einfachen Weg: jeder Hauptteil ist ein Durchgang. */
  return 1;
}
/* v621 – PO: „Wenn ich den Hauptteil 1 durchplane, zum Beispiel mit zwei Übungen, dann den
   zweiten Durchgang im zweiten Hauptteil habe, sodass ich am Ende auch in der Bewertung zwei
   Hauptteile habe, die sich dann zeitlich entsprechend anpassen.“ Vorher teilte v605 die 12
   Minuten von Hauptteil 1 auf 2 × 6 auf, und Hauptteil 2 („Gruppen wechseln die Station“)
   blieb leer daneben stehen – der Wechsel stand doppelt im Plan.
   Jetzt: „Durchgänge“ am Hauptteil bindet die folgenden Hauptteile als Durchgang 2, 3 … an
   (gleiche `kette` am Slot). Sie erben die Übungen je Station und die Trainer, die Gruppen
   rücken über den Versatz von selbst weiter, jeder behält seine volle Dauer. Fehlt ein
   folgender Hauptteil, wird er angelegt (Entscheidung PO: „Neuen Hauptteil anlegen“) – die
   Gesamtzeit wächst, und die App sagt es. Eine eigene Übung im Durchgang ersetzt die geerbte. */
function _tpKetteIdx(id){ return id?_tpKette().filter(i=>tpSlots[i]&&tpSlots[i].kette===id):[]; }
function _tpKetteVon(si){ const s=tpSlots[si]; if(!s||!s.kette)return [si]; const k=_tpKetteIdx(s.kette); return k.length?k:[si]; }
function _tpGesamtMin(){ return tpSlots.reduce((a,s)=>a+(tpIstParallel(s)?0:(Number(s.dauer)||0)),0); }
/* Station p des Kopfes → Station p des Durchgangs: der Trainer (die Übung erbt
   _tpKetteNachziehen beim Zeichnen, nur wo dort keine eigene steht). */
function _tpKetteErben(kopf,folge){
  const a=tpSlots[kopf], b=tpSlots[folge]; if(!a||!b)return;
  if(Array.isArray(a.weg)&&!b.weg)b.weg=a.weg.slice();
  // Der Trainer bleibt an seiner Station, die Gruppen wandern (wie am Platz) – beim Anbinden gilt der Kopf.
  for(let p=0;p<8;p++){ const t=tpCoaches[`tp-form-${kopf}-${p}`]; if(t)tpCoaches[`tp-form-${folge}-${p}`]=t; }
}
function tpDurchgaengeSetzen(si,wert){
  if(!tpSlots[si])return;
  const vorher=_tpGesamtMin();
  const {neu,weg}=_tpDurchgaengeKern(si,wert,tpSlotsNeuOrdnen);
  tpGeaendert({speichern:"verzoegert"});
  const nachher=_tpGesamtMin();
  if(neu&&typeof toast==="function")toast(`${neu===1?"Ein Hauptteil":neu+" Hauptteile"} als Durchgang angelegt – die Einheit dauert jetzt ${nachher} statt ${vorher} Min.`);
  else if(weg&&typeof toast==="function")toast(`Durchgang entfernt – die Einheit dauert jetzt ${nachher} Min.`);
}
/* v884: Die Struktur der Durchgänge ohne Zeichnen und Speichern. neuOrdnen ordnet die Blöcke um:
   tpSlotsNeuOrdnen (mit Seite) – oder beim Öffnen (tpZustandLaden) eine Fassung ohne Seite.
   Die Übungen des angebundenen Hauptteils werden im Zustand als geerbt markiert. */
function _tpDurchgaengeKern(si,wert,neuOrdnen){
  const kopf=_tpKetteVon(si)[0], kopfSlot=tpSlots[kopf];
  const n=Math.max(1,Math.min(5,Number(wert)||1));
  const id=kopfSlot.kette||("k"+Date.now().toString(36)+Math.random().toString(36).slice(2,5));
  kopfSlot.kette=id; delete kopfSlot.durchgaenge;
  let neu=0, weg=0;
  // mehr Durchgänge: erst folgende Hauptteile ohne Kette übernehmen, sonst anlegen
  let guard=0;
  while(_tpKetteIdx(id).length<n&&guard++<10){
    const k=_tpKetteIdx(id), letzter=k[k.length-1], reihe=_tpKette(), naechst=reihe[reihe.indexOf(letzter)+1];
    if(naechst!=null&&tpIstHauptteil((tpSlots[naechst]||{}).typ)&&!tpSlots[naechst].kette){
      /* Wer „2 Durchgänge“ wählt, will dieselben Stationen – die Übungen des angebundenen
         Hauptteils werden deshalb durch die des Kopfes ersetzt (danach wieder frei wählbar). */
      const felderVorher=tpWahlFelder(naechst);   // die Felder, wie sie gerade stehen (vor dem geerbten „weg“)
      tpSlots[naechst].kette=id; _tpKetteErben(kopf,naechst);
      felderVorher.forEach(fid=>{ const w=TP_ZUSTAND.wahl[fid]||{}; tpWahlSetzen(fid,w.i,{station:w.station,alle:w.alle,erbt:true}); });   // v884: im Zustand
      continue;
    }
    const nr=k.length+1;
    tpSlots.push({typ:kopfSlot.typ||"main",label:`${tpSlotKopfText(kopfSlot.label||"Hauptteil")} – Durchgang ${nr}`,dauer:kopfSlot.dauer,kette:id,auto:true});
    const ni=tpSlots.length-1, kk=_tpKette(); kk.splice(kk.indexOf(ni),1); kk.splice(kk.indexOf(letzter)+1,0,ni);
    const reiheNeu=_tpReiheAusKette(kk);
    const pos=reiheNeu.indexOf(ni);
    neuOrdnen(reiheNeu);
    _tpKetteErben(_tpKetteIdx(id)[0],pos); neu++;
  }
  // weniger Durchgänge: hintere Glieder lösen; selbst angelegte ohne eigene Übung verschwinden
  while(_tpKetteIdx(id).length>n){
    const k=_tpKetteIdx(id), letzter=k[k.length-1], sl=tpSlots[letzter];
    const eigene=tpWahlFelder(letzter).some(id=>{ const w=TP_ZUSTAND.wahl[id]; return w&&w.i!=null&&!w.erbt; });   // v883: aus dem Zustand
    if(sl.auto&&!eigene){ neuOrdnen(tpSlots.map((_,i)=>i).filter(i=>i!==letzter)); weg++; }
    else { delete sl.kette; delete sl.auto; }
  }
  if(_tpKetteIdx(id).length<=1)delete tpSlots[_tpKetteIdx(id)[0]||kopf].kette;
  return {neu,weg};
}
/* Geerbte Übungen nachziehen: leere Station im Durchgang → Übung des Kopfes an derselben
   Station. Gleiche Übung wie der Kopf gilt ebenfalls als geerbt (so bleibt das nach dem
   Neuladen erhalten, ohne ein eigenes Merkmal im Plan).
   v883: im Zustand – die Seite folgt über die Projektion (_tpWahlAufSeite). */
function _tpKetteNachziehen(){
  const koepfe={}, wahl=TP_ZUSTAND.wahl, menge={};
  tpSlots.forEach((s,i)=>{ if(s&&s.kette){ const k=_tpKetteIdx(s.kette); if(k.length>1&&k[0]!==i)koepfe[i]=k[0]; } });
  Object.keys(koepfe).forEach(fi=>{
    const hi=koepfe[fi];
    tpWahlFelder(+fi).forEach((id,p)=>{
      const w=wahl[id], kv=tpWahlIdx(`tp-form-${hi}-${p}`);
      if(!w||w.i==null||w.erbt||(kv!=null&&w.i===kv)){
        if(kv!=null&&(tpWahlZulaessig(+fi,kv,menge)||tpWahlMoeglich(kv)))tpWahlSetzen(id,kv,{station:w&&w.station,alle:w&&w.alle,erbt:true});   // v884: über den Setter; v893: auch eine fremde Übung des Kopfes
        else if(w&&w.erbt)tpWahlSetzen(id,null,{station:w.station,alle:w.alle,erbt:true});
      }
    });
  });
}
function tpDurchgangMinuten(slot){
  const n=tpDurchgaenge(slot), d=Math.max(1,Number(slot&&slot.dauer)||10);
  const je=Math.max(1,Math.floor(d/n)), liste=Array(n).fill(je);
  liste[n-1]=Math.max(1,d-je*(n-1));   // der Rest geht in den letzten Durchgang
  return liste;
}
/* „⇄ weiterrücken" am Hauptteil. Setzt den Versatz fest – ab dann gilt er, auch wenn
   davor noch ein Block dazukommt. */
function tpVersatzSetzen(si,delta){
  const slot=tpSlots[si]; if(!slot)return;
  slot.versatz=tpVersatz(si)+(Number(delta)||0);
  tpGeaendert({speichern:"sofort"});
}
function tpVersatzZurueck(si){
  const slot=tpSlots[si]; if(!slot)return;
  delete slot.versatz;
  tpGeaendert({speichern:"sofort"});
}
/* „✕ Feld weglassen" im Trainer-Dropdown eines Hauptteils: weniger Uebungen als Felder
   moeglich – die Gruppe dieses Feldes spielt bei den anderen mit. Position der Felder
   dahinter rueckt nach, die Trainer-Zuordnung wandert mit. Zurueck ueber „wieder aufnehmen". */
function tpFeldWeglassen(si,p){
  const slot=tpSlots[si]; if(!slot)return;
  const anzahl=tpFelderZahl(si);   // v881: aus dem Modell
  if(anzahl<=1)return;
  const weg=Array.isArray(slot.weg)?slot.weg.slice():[];
  // p ist die Position unter den SICHTBAREN Feldern; auf den Gruppen-Index abbilden
  const tg=(typeof tgFor==="function")?tgFor():null;
  const sichtbar=tg&&tg.gruppen?tg.gruppen.map((x,i)=>i).filter(i=>!weg.includes(i)):null;
  weg.push(sichtbar?(sichtbar[p]!=null?sichtbar[p]:p):(weg.length+p));
  slot.weg=weg;
  /* v889 (Fehlerbild 1): Trainer UND Übung rücken nach – vorher nur die Trainer, danach passten
     Trainer und Übung nicht mehr zusammen. */
  const wahl=TP_ZUSTAND.wahl;
  for(let q=p;q<anzahl-1;q++){
    const a=tpCoaches[`tp-form-${si}-${q+1}`]; if(a)tpCoaches[`tp-form-${si}-${q}`]=a; else delete tpCoaches[`tp-form-${si}-${q}`];
    const w=wahl[`tp-form-${si}-${q+1}`]; if(w)wahl[`tp-form-${si}-${q}`]=w; else delete wahl[`tp-form-${si}-${q}`];
  }
  delete tpCoaches[`tp-form-${si}-${anzahl-1}`];
  delete wahl[`tp-form-${si}-${anzahl-1}`];
  tpGeaendert({speichern:"verzoegert"});
}
function tpFeldZurueck(si){ if(tpSlots[si]){delete tpSlots[si].weg; tpGeaendert({speichern:"verzoegert"});} }
function tpSetCoach(stationId,name){
  if(name==="__weg"){const m=String(stationId).match(/^tp-form-(\d+)-(\d+)$/); if(m)tpFeldWeglassen(+m[1],+m[2]); return;}
  const _alt=tpCoaches[stationId]||"";
  tpCoaches[stationId]=name;
  /* v621: Trainer am Kopf einer Kette gewechselt → die Durchgänge ziehen an derselben Station
     mit, solange dort niemand oder noch der bisherige Trainer steht. */
  const mk=String(stationId).match(/^tp-form-(\d+)-(\d+)$/);
  if(mk&&typeof _tpKetteVon==="function"){ const k=_tpKetteVon(+mk[1]); if(k.length>1&&k[0]===+mk[1]){ k.slice(1).forEach(fi=>{ const id=`tp-form-${fi}-${mk[2]}`; if(!tpCoaches[id]||tpCoaches[id]===_alt){ tpCoaches[id]=name; const cs=document.querySelector(`.tp-coach-sel[data-station="${id}"]`); if(cs)cs.value=name; } }); } }
  if(typeof tpBetreuungHinweis==="function")tpBetreuungHinweis(stationId);   // v631
  // Trainer eines parallelen Blocks gewechselt → die Felder des Hauptteils rechnen neu (sonst kein Neuzeichnen, wie bisher)
  const m=String(stationId).match(/^tp-form-(\d+)-0$/);
  tpGeaendert({zeichnen:!!(m&&tpIstParallel(tpSlots[+m[1]])),speichern:"verzoegert"});   // Zuordnung am Datum festhalten
}
function tpCoachSelect(stationId,ausschluss,wegOption){
  const avail=tpGetCheckedTrainers();
  const cur=tpCoaches[stationId]||"";
  const list=(avail.length?avail:TRAINER).filter(t=>!(ausschluss&&ausschluss.has(t)&&t!==cur));
  const weg=wegOption?`<option value="__weg">✕ Feld weglassen</option>`:"";
  return `<select class="tp-coach-sel" data-station="${stationId}" onchange="tpSetCoach('${stationId}',this.value)" aria-label="Trainer für dieses Feld" title="Wer leitet dieses Feld?">
    <option value="">👤 Trainer?</option>${list.map(t=>`<option value="${t}"${t===cur?" selected":""}>${t}</option>`).join("")}${weg}
  </select>`;
}

/* ── Trainer-Chips in der Planung folgen den Rückmeldungen (PO v413) ─────────
   „Die trainer die hier angeklickt sind sollen sich aus den Rückmeldungen der Trainer
   automatisch befüllen bzw offen bleiben oder mit rot markiert werden wenn der Trainer
   nicht kann oder gelb wenn es unsicher ist."

   Vorher waren zwei Namen fest angehakt – geraten, nicht gewusst. Die Antwort
   steht längst in `termine.trainer_status` (die „Bist du dabei?"-Kachel schreibt sie).

   Regel: nur ZUGESAGT wird automatisch angehakt. Unsicher bleibt sichtbar offen – ein
   Plan, der mit einem „vielleicht" rechnet, fällt am Platz auseinander; wer es trotzdem
   will, tippt einmal. Abgesagt ist rot und ebenfalls offen.
   Farbe ist nie der einzige Träger: jedes Chip trägt zusätzlich ein Zeichen (✓ 🤔 ✕). */
let TP_RSVP={}, TP_TRAINER_MANUELL={}, TP_VORBELEGT="", TP_ANWESEND=null;
/* Paket C: die Zusagen der KINDER für den Plantermin. Gruppen entstehen aus den
   zugesagten Kindern, nicht aus dem Kader – der Kader enthält auch, wer abgesagt hat.
   Gehalten wie TP_RSVP: beim Terminwechsel geleert und neu geladen. */
let TP_KIND_RSVP=null;
/* v605: die ABSAGEN der Kinder (abgesagt/krank) für den Plantermin – ebenfalls Namen.
   Eine Absage nach dem Speichern der Anwesenheit schlägt die vorab gespeicherte Liste. */
let TP_KIND_ABSAGE=[];
const TP_RSVP_MARKE={ja:{ico:"✓",farbe:"var(--green)",titel:"hat zugesagt"},
                     unsicher:{ico:"🤔",farbe:"var(--amber)",titel:"ist unsicher"},
                     nein:{ico:"✕",farbe:"var(--red)",titel:"hat abgesagt"},
                     offen:{ico:"?",farbe:"var(--text3)",titel:"noch keine Rückmeldung"}};   // v475: „keine Antwort" sichtbar machen
let TP_TERMIN_ID=null;   // v475: der Trainings-Termin des Tages – Ziel fuer Aenderungen an der Rueckmeldung
/* v475 – PO: „Eigentlich müsste doch eine Quelle vorgegeben werden, wo ich als Trainer
   angebe, ob ich da bin, und dann müssten sich diese Ergebnisse in die weiteren
   Unterbereiche automatisch einpflegen … Dann muss es noch eine Möglichkeit geben, das
   händisch zu ändern, wenn ein Kollege kurzfristig absagt."
   Die Quelle ist die Rueckmeldung (termine.trainer_status – „Bist du dabei?" auf der
   Startseite, Trainerplan, Termin-Detail). Die Anwesenheit ist die Tatsache – aber erst,
   wenn der Tag da ist (heute oder vergangen). Vorher konnte eine im Voraus gespeicherte
   Anwesenheit (11.09., gespeichert am 07.09.) die Rueckmeldungen dauerhaft ueberdecken.
   Aendern heisst seit v475: in die Quelle schreiben, nicht daneben. */
function tpTrainerChipsRender(){
  const box=document.getElementById("tp-trainer-checks"); if(!box)return;
  // Woher die Haken kommen – sonst ist unerklaerlich, warum jemand angehakt ist oder nicht.
  const hinweis=document.getElementById("tp-trainer-quelle");
  if(hinweis)hinweis.innerHTML=TP_ANWESEND
    ? '<span title="Die Anwesenheitsliste dieses Tages ist erfasst – sie zählt mehr als die Rückmeldung.">✅ Aus der <b>Anwesenheit</b> dieses Tages – antippen ändert die Anwesenheit</span>'
    : (TP_TERMIN_ID
      ? '<span title="Die Rückmeldungen aus „Bist du dabei?“ bzw. dem Trainerplan. Antippen setzt die Rückmeldung des Trainers für diesen Termin – für alle sichtbar.">📣 Aus den <b>Rückmeldungen</b> – antippen ändert die Rückmeldung für alle</span>'
      : '<span title="Für diesen Tag gibt es keinen Trainings-Termin – die Haken gelten nur für diesen Plan.">📝 Kein Trainings-Termin an diesem Tag – Haken gelten nur hier</span>');
  const liste=(typeof TRAINER!=="undefined"&&Array.isArray(TRAINER))?TRAINER:[];
  box.innerHTML=liste.map(t=>{
    const st=TP_RSVP[t]||"", m=TP_RSVP_MARKE[st]||TP_RSVP_MARKE.offen;
    const dabei=TP_ANWESEND?TP_ANWESEND.includes(t):(st==="ja");
    /* Paket C – vierter Zustand: Wer die Rolle Organisation hat (bei uns Markus), ist
       anwesend, bekommt aber kein Feld. „Dabei" heißt hier nicht „plant mit einer
       Station". Deshalb wird er NICHT vorbelegt, obwohl er zugesagt hat.
       Ein Tipp auf den Chip macht ihn doch zum Feldtrainer – für diesen Termin:
       TP_TRAINER_MANUELL wird bei jedem Terminwechsel geleert (tpTrainerRsvpLaden). */
    const orga=(typeof trainerRolle==="function")&&trainerRolle(t)==="organisation";
    const auto=orga?false:dabei;
    const an=(t in TP_TRAINER_MANUELL)?TP_TRAINER_MANUELL[t]:auto;
    const ohneFeld=orga&&dabei&&!an;

    /* v478 – PO: „Die Haken oder Kreuze hinter den Namen stimmen irgendwie nicht." Am Tag
       mit erfasster Anwesenheit stand „Charles ✕" auf einem gruenen Chip – die Rueckmeldung
       (abgesagt) neben der Tatsache (war da). Zwei Wahrheiten in einem Chip. Am Tatsache-Tag
       zeigt der Chip nur noch die Anwesenheit; die Rueckmeldung bleibt im Tooltip. */
    /* Farbe ist nie der einzige Bedeutungsträger (CLAUDE.md): der orange Chip trägt ein
       eigenes Zeichen UND einen Kurztext, und beide unterscheiden sich klar vom gelben
       „unsicher" (🤔). Ein Kompass steht für Organisation, kein Fragezeichen. */
    const zeichen=ohneFeld?" 🧭 dabei, ohne Feld":(TP_ANWESEND?"":(m?" "+m.ico:""));
    /* Tatsache schlaegt Vorhersage: liegt fuer den Tag schon Anwesenheit vor, zaehlt der
       Haken dort – sonst wie bisher die Rueckmeldung. */
    // angehakt gewinnt optisch (grün wie bisher), das Zeichen bleibt trotzdem stehen –
    // sonst sieht man nicht mehr, dass der Trainer eigentlich „unsicher" gesagt hat
    const stil=an?"" : (ohneFeld?"border-color:var(--orange);color:var(--orange)"
                                 : ((m&&!TP_ANWESEND)?`border-color:${m.farbe};color:${m.farbe}`:""));
    const grund=TP_ANWESEND
      ? (TP_ANWESEND.includes(t)?"steht in der Anwesenheit als anwesend":"in der Anwesenheit nicht angehakt")+" · Rückmeldung: "+m.titel
      : m.titel;
    const titel=(ohneFeld?"Rolle Organisation: ist dabei, bekommt aber kein Feld – antippen, um ihn für diesen Termin als Feldtrainer einzuplanen. · ":"")
      +grund
      +(an!==auto?(t===TP_VORBELEGT?" – du planst gerade, deshalb vorbelegt":(orga?" – für diesen Termin als Feldtrainer eingeplant":" – von dir eingeplant")):"");
    return `<label class="tp-check"><input type="checkbox" value="${esc(t)}"${an?" checked":""}
      onchange="tpTrainerManuell('${String(t).replace(/'/g,"")}',this.checked)">
      <span style="${stil}" title="${esc(titel)}">${esc(t)}${zeichen}</span></label>`;
  }).join("");
}
/* v475: Antippen schreibt in die Quelle. Liegt die Anwesenheit des Tages vor, in die
   Anwesenheit; sonst in die Rueckmeldung des Trainings-Termins (ja/nein) – damit Startseite,
   Trainerplan, Termin-Detail und Anwesenheit dasselbe zeigen. Nur ohne Termin bleibt der
   Haken lokal (wie bisher). */
async function tpTrainerManuell(name,an){
  const datum=document.getElementById("tp-date")?.value||"";
  /* Paket C: Bei der Rolle Organisation bedeutet der Tipp etwas anderes als bei allen
     anderen. Markus hat bereits zugesagt – seine Rückmeldung ist richtig und darf nicht
     überschrieben werden. Der Tipp sagt nur: „für DIESEN Termin übernimmt er doch ein
     Feld." Das bleibt lokal und ist beim nächsten Termin wieder weg, weil
     TP_TRAINER_MANUELL dort geleert wird. */
  if((typeof trainerRolle==="function")&&trainerRolle(name)==="organisation"){
    TP_TRAINER_MANUELL[name]=!!an;
    tpTrainerChipsRender(); tpRenderTimeline();
    return;
  }
  if(TP_ANWESEND&&datum){
    const liste=await awTrainerSetzen(datum,name,!!an);
    if(liste)TP_ANWESEND=liste.slice();
  }else if(TP_TERMIN_ID){
    const st=await trainerRsvpSetzen(TP_TERMIN_ID,name,an?"ja":"nein",datum);
    if(st)TP_RSVP=st;
    else TP_TRAINER_MANUELL[name]=!!an;   // nicht gespeichert – wenigstens diesen Plan richtig rechnen
  }else{
    TP_TRAINER_MANUELL[name]=!!an;
  }
  tpTrainerChipsRender(); tpRenderTimeline();
}
/* Rueckmeldung eines Trainers fuer einen Termin setzen – frisch vom Server lesen, dann
   nur diesen Namen aendern, damit die Antwort eines Kollegen von eben nicht ueberschrieben
   wird. Gibt den neuen trainer_status zurueck (oder null bei Fehler). */
async function trainerRsvpSetzen(terminId,name,status,datum){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${terminId}&select=trainer_status`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return null;
    const st=Object.assign({},(((await r.json())||[])[0]||{}).trainer_status||{});
    if(status)st[name]=status; else delete st[name];
    const p=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${terminId}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({trainer_status:st})});
    if(sbCheck401(p)||!p.ok){toast("Rückmeldung nicht gespeichert","err");return null;}
    const wann=datum?new Date(datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}):"diesen Termin";
    toast(`${name}: ${status==="ja"?"dabei":"nicht dabei"} am ${wann} – gilt überall`);
    try{ if(typeof TM_TERMINE!=="undefined"&&Array.isArray(TM_TERMINE)){const t=TM_TERMINE.find(x=>Number(x.id)===Number(terminId)); if(t)t.trainer_status=st;} }catch(e){}
    try{navigator.vibrate&&navigator.vibrate(15);}catch(e){}
    return st;
  }catch(e){toast("Netzwerkfehler","err");return null;}
}
/* Trainer in der erfassten Anwesenheit eines Tages an- oder abhaken – nur `_trainers`
   aendern, die Kinder bleiben, wie sie sind. Gibt die neue Liste zurueck. */
async function awTrainerSetzen(datum,name,an){
  const tag=AW_DATA[datum]; if(!tag)return null;
  const liste=(Array.isArray(tag._trainers)?tag._trainers:[]).filter(t=>t!==name);
  if(an)liste.push(name);
  tag._trainers=liste;
  try{localStorage.setItem(AW_KEY,JSON.stringify(AW_DATA));}catch(e){}
  teamTsSet(AW_TS_KEY,datum);
  try{const tid=await terminIdForDatum(datum); teamSyncUpsertDebounced("anwesenheit",datum,tag,tid?{termin_id:tid}:null);}catch(e){}
  toast(`${name}: ${an?"anwesend":"nicht anwesend"} – in der Anwesenheit geändert`);
  document.querySelectorAll("#aw-trainer-checks input").forEach(cb=>{ if(cb.value===name)cb.checked=an; });
  return liste;
}
/* v476: Der Termin des Tages – egal welchen Typs. Bisher fragten Anwesenheit und Plan nur
   nach typ=training; an einem Turniertag (Kinderfestival, Samstag) fand sich so kein Termin,
   die Trainer-Chips blieben leer und ein Tipp darauf ging ins Leere. Steht in der Auswahl
   ein bestimmter Termin (Beschriftung), gewinnt der; sonst Training vor Spiel/Turnier/Event. */
async function terminDesTages(datum,optionText){
  if(!datum||typeof sbAuthHeaders!=="function")return null;
  let rows=[];
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?datum=eq.${encodeURIComponent(datum)}&select=id,typ,titel,gegner,ort,uhrzeit,heim,trainer_status&order=uhrzeit.asc.nullslast`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return null;
    rows=(await r.json())||[];
  }catch(e){return null;}
  if(!rows.length)return null;
  const txt=(optionText||"").replace(/\s+/g," ").trim();
  if(txt&&typeof terminOptionLabel==="function"){
    const passt=rows.find(t=>terminOptionLabel(Object.assign({datum},t)).replace(/\s+/g," ").trim()===txt);
    if(passt)return passt;
  }
  return rows.find(t=>t.typ==="training")||rows[0];
}
/* Gilt eine erfasste Anwesenheit als Tatsache? Erst, wenn der Tag da ist. Eine im Voraus
   gespeicherte Liste ist nur ein Abzug der Rueckmeldungen von damals. */
function awZaehltAlsTatsache(datum){
  if(!datum)return false;
  const heute=new Date(); const h=`${heute.getFullYear()}-${String(heute.getMonth()+1).padStart(2,"0")}-${String(heute.getDate()).padStart(2,"0")}`;
  return datum<=h;
}
/* ═══════════════════════════════════════════════════════════════════════════
   v577 – ERST WISSEN, WER ZUGESAGT HAT, DANN GRUPPEN BILDEN

   Beim Prüflauf zu v576 fiel eine Einheit einmal mit sechs statt vier Feldern auf; drei
   Wiederholungen waren grün. Die Ursache ist kein Zufall, sondern ein Wettlauf seit v570:
   `tpTrainerRsvpLaden` setzt `TP_KIND_RSVP` zuerst auf null und holt die Zusagen DANACH.
   In dieser Lücke fällt `_tgPool()` auf den ganzen Kader zurück – fünfzehn Kinder statt der
   zehn, die zugesagt haben –, und `tgBedarf` bildet drei Gruppen statt zwei.

   Am Platz heißt das: Wer eine Vorlage gleich nach dem Terminwechsel übernimmt, bekommt eine
   andere Feldzahl als zwei Sekunden später. Deshalb merkt sich das Laden seinen Lauf, und
   wer Gruppen bildet, wartet darauf. Kein Zeitlimit, kein Pollen: Es ist dasselbe Promise.
   ═══════════════════════════════════════════════════════════════════════════ */
let _tpRsvpLauf=null, _tpRsvpDatum=null;
function tpRsvpBereit(datum){
  const d=datum||document.getElementById("tp-date")?.value||"";
  /* Ein Lauf für ein anderes Datum sagt über dieses nichts – dann gibt es nichts zu warten. */
  if(_tpRsvpDatum!==d||!_tpRsvpLauf)return Promise.resolve();
  return _tpRsvpLauf;
}
let TP_TERMIN_MIN=0;
let TP_TERMIN_ZEIT="";   // v940: Beginn des Trainings (für das Einfrieren der automatischen Anpassung)
/* v868 (Bestandsaufnahme 5.11): Die freien Minuten sind der Puffer für Trinken und Umbau – und so heißen sie jetzt.
   Unter drei Minuten sagt die Zeile, dass keine Zeit dafür bleibt; ab neun sind es wirklich freie Minuten. */
function tpPufferText(frei){
  if(frei>=9)return ` · noch ${frei} Min. frei`;
  if(frei>=3)return ` · ${frei} Min. Puffer für Trinken und Umbau`;
  return ` · <span class="tp-kein-puffer" style="color:var(--amber);font-weight:800">${frei>0?`nur ${frei} Min.`:"kein"} Puffer für Trinken und Umbau</span>`;
}
function tpTerminMinuten(t){
  const m=s=>{ const x=String(s||"").match(/^(\d{1,2}):(\d{2})/); return x?(+x[1])*60+(+x[2]):null; };
  const a=m(t&&t.uhrzeit), b=m(t&&t.uhrzeit_ende);
  return (a!=null&&b!=null&&b>a&&b-a<=180)?b-a:0;
}
async function tpTrainerRsvpLaden(datum){
  datum=datum||document.getElementById("tp-date")?.value||"";
  const p=_tpRsvpLadenIntern(datum);
  _tpRsvpDatum=datum;
  _tpRsvpLauf=p.catch(()=>{});   // ein Fehler beim Laden darf niemanden hängen lassen
  return p;
}
async function _tpRsvpLadenIntern(datum){
  TP_RSVP={}; TP_TRAINER_MANUELL={}; TP_VORBELEGT=""; TP_ANWESEND=null; TP_TERMIN_ID=null;   // neuer Termin, neue Lage
  TP_KIND_RSVP=null; TP_KIND_ABSAGE=[];
  /* v470 – PO: „Check mal die Anwesenheiten der Trainer bezogen auf Trainingsplan und
     Anwesenheit. Die scheinen sich nicht abzugleichen."
     Sie taten es nicht: der Plan las `termine.trainer_status` (die Vorhersage aus „Bist du
     dabei?"), die Anwesenheitsliste `anwesenheit.data._trainers` (die Tatsache). Am 07.09.
     hatte Finn nie geantwortet, war aber angehakt – der Plan rechnete mit zwei Trainern
     statt drei, und aus der Trainerzahl folgen Felder und Gruppen.
     Regel jetzt: ist die Anwesenheit des Tages erfasst, gewinnt sie. Eine LEERE Liste gilt
     als „nichts erfasst" – sonst plante man mit null Trainern. */
  try{
    const tag=(typeof AW_DATA==="object"&&AW_DATA)?AW_DATA[datum]:null;
    if(awZaehltAlsTatsache(datum)&&tag&&Array.isArray(tag._trainers)&&tag._trainers.length)TP_ANWESEND=tag._trainers.slice();
  }catch(e){}
  if(datum&&typeof sbAuthHeaders==="function"){
    try{
      /* typ=eq.training ist entscheidend: die Auswahl gab bisher den FRUEHESTEN Termin
         des Tages her. Am 17.07. standen Spiel (10:45, ohne Rueckmeldungen), Training
         (16:45, drei Rueckmeldungen) und Event am selben Tag - geladen wurde das Spiel,
         und weil dann niemand zugesagt hatte, belegte die Automatik still nur den
         eingeloggten Trainer vor. Das Dropdown des Plans bietet ohnehin nur Trainings an. */
      const r=await fetch(`${SB_URL}/rest/v1/termine?select=id,trainer_status,uhrzeit,uhrzeit_ende&datum=eq.${encodeURIComponent(datum)}&typ=eq.training&order=uhrzeit.asc.nullslast&limit=1`,{headers:sbAuthHeaders()});
      if(r.ok){const t=((await r.json())||[])[0];
        if(t&&t.id!=null)TP_TERMIN_ID=t.id;
        /* v868 (5.11): Die Ziel-Dauer folgt dem Termin – vorher stand sie immer auf 75 Minuten, auch an 90-Minuten-Trainings. */
        TP_TERMIN_MIN=tpTerminMinuten(t);
        TP_TERMIN_ZEIT=(t&&t.uhrzeit)?String(t.uhrzeit).slice(0,5):"";
        const dsel=document.getElementById("tp-dauer"); if(dsel&&TP_TERMIN_MIN){ if(![...dsel.options].some(o=>+o.value===TP_TERMIN_MIN))dsel.add(new Option(String(TP_TERMIN_MIN),String(TP_TERMIN_MIN))); dsel.value=String(TP_TERMIN_MIN); }
        if(t&&t.trainer_status&&typeof t.trainer_status==="object")TP_RSVP=t.trainer_status;}
    }catch(e){}
  }
  /* Hat noch NIEMAND zugesagt, wäre nichts angehakt – „automatisch planen" bräche mit
     „Mindestens 1 Trainer auswählen" ab. Dann den eingeloggten Trainer vorbelegen: wer
     gerade plant, ist mit hoher Wahrscheinlichkeit dabei. Das ist immer noch eine
     Annahme, aber eine begründete – und sie steht im Titel des Chips. */
  const jemand=!!TP_ANWESEND||Object.keys(TP_RSVP).some(k=>TP_RSVP[k]==="ja");
  if(!jemand&&typeof trainerMe==="function"){
    try{
      const me=await trainerMe();
      if(me&&typeof TRAINER!=="undefined"&&TRAINER.includes(me)){ TP_TRAINER_MANUELL[me]=true; TP_VORBELEGT=me; }
    }catch(e){}
  }
  await awFrischLaden(datum);     // v609: Anwesenheit dieses Termins vom Server, nicht vom Start der App
  await tpKindRsvpLaden(datum);   // Paket C: Zusagen der Kinder für die Gruppen
  tpTrainerChipsRender();
  tpRenderTimeline();
  tpNachbereitenKnopf(datum);
}
/* Zugesagte Kinder dieses Termins als Namensliste. `null` heißt „nicht ermittelbar"
   (kein Termin, kein Netz) – dann bleibt es beim bisherigen Weg über den Kader. */
async function tpKindRsvpLaden(datum){
  TP_KIND_RSVP=null; TP_KIND_ABSAGE=[];
  if(!datum||TP_TERMIN_ID==null||typeof sbAuthHeaders!=="function")return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${TP_TERMIN_ID}&select=spieler_id,status`,{headers:sbAuthHeaders()});
    if(!r.ok)return;
    const rows=await r.json()||[];
    const zu=rows.filter(x=>x&&x.status==="zugesagt").map(x=>x.spieler_id);
    const ab=rows.filter(x=>x&&(x.status==="abgesagt"||x.status==="krank")).map(x=>x.spieler_id);
    if(ab.length&&typeof kidListFromIds==="function")TP_KIND_ABSAGE=kidListFromIds(ab);
    if(!zu.length)return;                     // niemand hat zugesagt → nicht ermittelbar
    /* Kind-IDs werden über kidListFromIds in Namen übersetzt (views.js). Im Speicher
       trägt ein Kader-Eintrag `_id`, nicht `id` – direkt auf k.id zu filtern ergab eine
       leere Liste, ohne dass irgendwo etwas rot wurde. */
    const namen=(typeof kidListFromIds==="function")?kidListFromIds(zu):[];
    const aktiv=new Set(KADER.filter(k=>k.aktiv!==false).map(k=>k.name));
    const treffer=namen.filter(n=>aktiv.has(n));
    if(treffer.length)TP_KIND_RSVP=treffer;
  }catch(e){}
}
/* v483 – PO-Wahl: „Im Trainingsplan nach der Einheit". Ist das gewaehlte Training vorbei,
   steht oben im Plan der Weg in die Nachbereitung – auch fuer Trainer, die im Plan nicht
   eingeteilt waren und deshalb kein To-do bekommen. */
async function tpNachbereitenKnopf(datum){
  const slot=document.getElementById("tp-nachbereiten"); if(!slot)return;
  slot.innerHTML="";
  if(!datum||typeof _termineSelLoad!=="function"||typeof terminVorbei!=="function")return;
  let rows=[]; try{rows=await _termineSelLoad();}catch(e){}
  const t=rows.find(x=>x.datum===datum&&x.typ==="training");
  if(!t||!terminVorbei(t))return;
  if(document.getElementById("tp-date")?.value!==datum)return;
  slot.innerHTML=`<button class="btn btn-sm" onclick="if(typeof einheitNachbereiten==='function')einheitNachbereiten('${String(datum).replace(/'/g,"")}')" style="width:100%;min-height:44px;justify-content:center;margin:2px 0 8px"><i class="ti ti-star"></i>Einheit nachbereiten – Sterne und Kommentare zu den Übungen</button>`;
}
/* v473: Die Phasen-Hinweise standen als Absatz in JEDER Phase bei JEDEM Oeffnen – die
   Planseite war 2500 px hoch, und wer den Satz kannte, scrollte trotzdem daran vorbei.
   Jetzt ein zugeklappter Tipp: ein Tap zeigt ihn, die Erklaerung bleibt erreichbar. */
function tpTipp(text){
  return `<details class="tp-tipp"><summary>💡 Tipp</summary><div>${esc(text)}</div></details>`;
}
/* ═══════════════════════════════════════════════════════════════════════════
   v571 – WAS AN DIESEM FELD FÜR DIESE GRUPPE GILT

   PO am 18.09., mit Bildschirmfoto: „Die letzte Übung braucht 5 Spieler, es sind aber nur
   4 Spieler in der Gruppe." Die Antwort stand längst in der Einheit – das Block-Label von
   L4-8 sagt für Feld 3 „(bei 5 nur ein Verteidiger, bei 4 zwei Angreifer gegen einen
   Verteidiger plus Wandspieler)". Nur sah sie niemand: Das Label stand einmal oben am
   Block, alle drei Felder in einer Zeile, und wurde am Handy abgeschnitten; unter der
   Station stand allein der Übungsname.

   Ein Label trennt seine Feldtexte mit „|" in der Reihenfolge der Felder. Hauptteil 2 und 3
   verweisen zurück („Regeln wie in Hauptteil 1") und holen sie sich von dort – das Feld
   behält seine Übung, nur die Gruppen rücken weiter.

   Zugeordnet wird über den ÜBUNGSNAMEN, sobald die Einheit ihn mitgebracht hat
   (`slot.felder`, seit v571 beim Übernehmen gesetzt): Tauscht der Trainer die Übung an
   einem Feld, verschwindet der Text mit ihr, statt stehenzubleiben und etwas anderes zu
   behaupten. Für Pläne, die vor v571 übernommen wurden, bleibt die Reihenfolge – dann aber
   nur, solange kein Feld weggelassen ist, weil sich sonst die Positionen verschieben.
   ═══════════════════════════════════════════════════════════════════════════ */
function tpLabelFeldTexte(lab){
  const t=String(lab||"").split("|").map(x=>x.trim()).filter(Boolean);
  if(t.length<2)return null;
  t[0]=t[0].replace(/^[^:]*–[^:]*:\s*/,"");   // „Hauptteil 1 – …: " gehört zum Block, nicht zum Feld
  return t;
}
/* ═══ v598 – DER BLOCKKOPF ZEIGT NUR NOCH DEN BLOCK (PO 22.09.) ═══
   „Oben links steht immer die Information Hauptteil 1 etc. Den Sinn verstehe ich nicht.
   Außerdem nimmt das viel zu viel Platz weg."

   Der Sinn ist echt, nur am falschen Ort sichtbar: Das Label einer übernommenen Einheit
   trägt hinter „|" die Regeln JE FELD — und seit v571 stehen genau die unten an ihrer
   Station, wo sie hingehören. Oben standen sie ein zweites Mal, vollständig ausgeschrieben,
   und schoben am Handy alles nach unten: aus „Hauptteil 1" wurden sechs Zeilen.

   Gekürzt wird nur die ANZEIGE. Das Label selbst bleibt Zeichen für Zeichen, wie es war —
   `tpFeldTexte` liest weiter daraus, und ein Plan, der zurückgespielt wird, verliert
   nichts. Der volle Text steht im `title`, also beim Daraufzeigen. */
/* v623 PO: „Der Hinweis 3 Minuten frei, dann eng – macht der Sinn?" – Er fiel weg: Die feste
   Minutenzahl passte zu keiner Slotlänge, und „eng" las sich wie ein kleineres Feld. Die
   Vorlagen tragen ihn nicht mehr; gespeicherte Pläne verlieren ihn hier beim Zeichnen. */
function tpOhneFreiEng(lab){
  return String(lab==null?"":lab).replace(/,\s*3 Min\.? frei,? dann eng(?=\s*(?:[:|–]|$))/g,"");
}
function tpSlotKopfText(lab){
  const voll=tpOhneFreiEng(lab).trim();
  if(!voll)return "";
  const bis=voll.indexOf("|");
  if(bis<0)return voll;
  /* Vor dem ersten „|" steht der Blockteil samt Einleitung („Hauptteil 1 – Stationen,
     3 Min frei, dann eng: Adler aus dem Tor …"). Die Einleitung endet am Doppelpunkt;
     was danach kommt, ist bereits der erste Feldtext und steht unten an Feld 1. */
  const kopf=voll.slice(0,bis).trim();
  const dp=kopf.search(/[^:]*–[^:]*:/)===0?kopf.indexOf(":"):-1;
  return (dp>0?kopf.slice(0,dp):kopf).trim();
}
/* v658 (PO 28.09., mit Bildschirmfoto): „Die Überschriften bei den Spielblöcken, sei es
   Spielblock 1 oder Zwischenblock, können wir bitte streichen. Wenn ich in diesen Blöcken
   noch händisch was ändere und eine andere Übung einfüge, dann bleiben diese trotzdem
   stehen.“ Der Kopf zeigt deshalb nur noch den Namen des Blocks – alles hinter dem ersten
   „ – “ beschreibt die Übung der Vorlage und steht, wenn sie noch gilt, ohnehin an der
   Station. Wieder nur die Anzeige: das Label bleibt, Pläne ordnen ihre Übungen darüber zu.
   „– Durchgang n“ gehört zum Namen und bleibt. */
/* v800: Das Neuzeichnen der ganzen Leiste (bei jeder Dauer, jedem Trainerwechsel) setzte den Bildschirm nach oben und
   nahm Tastatur- und Screenreader-Nutzern den Fokus. Jetzt werden Scrollstand und fokussiertes Element gemerkt und
   danach wiederhergestellt (Kennung oder Block + Klasse). */
["wheel","touchmove","keydown"].forEach(ev=>window.addEventListener(ev,()=>{window._tpHandScroll=Date.now();},{passive:true}));
/* v857 (Bestandsaufnahme 2.4, Charles 18.11.2026): Ein gefüllter Plan mit sieben Blöcken war am
   Handy rund sechs Bildschirme lang – jede Blockkarte 230 bis 740 px. Jetzt zeigt ein gefüllter
   Block nur Kopf und eine Zeile mit seinen Übungen; ein Tipp auf Name, Pfeil oder Zeile klappt
   ihn auf. Ein Block, in dem noch eine Übung fehlt, bleibt offen. Solange der Plan gar keine Übung
   hat, ist nichts eingeklappt.
   Reine Sichtebene: die Auswahlfelder bleiben im DOM (nur ausgeblendet) – Speichern, Zeiten und
   Trainingsstart lesen wie bisher. */
let _tpOffen=new Set(), _tpAlleOffen=false;
/* v883: Felder und Wahl aus dem Modell bzw. Zustand, nicht aus den Auswahlfeldern im Block */
function tpSlotGefuellt(el){
  const felder=tpWahlFelder(Number(el.dataset.si));
  if(!felder.length)return true;                                 // freies Spiel, Fenster ohne Übung
  const typ=((typeof tpSlots!=="undefined"&&tpSlots[Number(el.dataset.si)])||{}).typ||"main";
  if(typ==="abschluss"||typ==="turnier")return true;             // Abschluss ist auch ohne Übung fertig
  return felder.every(id=>tpWahlIdx(id)!=null);
}
function tpSlotKurz(el){
  const alle=(typeof tpAllForms==="function")?tpAllForms():[];
  const namen=tpWahlFelder(Number(el.dataset.si)).map(id=>{ const i=tpWahlIdx(id); return i==null?null:((alle[i]||{}).name||null); }).filter(Boolean);
  const regel=((typeof tpSlots!=="undefined"&&tpSlots[Number(el.dataset.si)])||{}).regel;   // die Zusatzregel steht sonst nur im offenen Block
  return (namen.length?[...new Set(namen)].join(" · "):"freies Spiel – keine Übung")+(regel?` · Regel: ${regel}`:"");
}
/* v954 · Charles 22./23.11. (Bild freigegeben): „Die Blöcke … sind immer noch optisch nicht ansehnlich und nicht gut
   strukturiert. Muss intuitiver und einfacher sein.“ Statt langer Karten steht jeder Block als eine Zeile (Name, Minuten, je
   Feld Übung und Trainer, Fehlendes orange). Antippen öffnet den Block als Fenster von unten (dieselbe Karte, alle Felder und
   IDs bleiben im DOM – Werte, Speichern und Prüfwege unverändert). Ohne jede gewählte Übung bleiben die Karten offen
   (Erstplanung); „Alle Blöcke ausführlich“ zeigt sie wie bisher (_tpAlleOffen). Löst das Einklappen aus v857 ab. */
let _tpSheet=null, _tpSheetSlot=null;   // offen ist ein BLOCK, nicht eine Position – wandert beim Verschieben/Löschen mit (wie v891)
function _tpBlockZeileHtml(el){
  const si=Number(el.dataset.si), sl=(typeof tpSlots!=="undefined"&&tpSlots[si])||{}, typ=sl.typ||"main";
  const alle=(typeof tpAllForms==="function")?tpAllForms():[], ids=tpWahlFelder(si);
  const zeilen=ids.map(id=>{ const i=tpWahlIdx(id), n=i==null?null:((alle[i]||{}).name||null), g=(typeof _tpStationGruppe!=="undefined"&&_tpStationGruppe[id])||null;
    const tr=(typeof tpCoaches!=="undefined"&&tpCoaches[id])||"";
    const grp=el.querySelector(`[data-station="${id}"]`)?.closest(".tp-station")?.querySelector(".tp-station-nr")?.textContent||"";
    return `<span class="tp-z-zeile">${grp&&!/^\d+$/.test(grp.trim())?esc(grp.trim())+" ":""}${n?esc(n):'<b class="tp-z-fehlt">Übung fehlt</b>'}${tr?` · ${esc(tr)}`:(ids.length>1?' · <span class="tp-z-leer">Trainer?</span>':"")}</span>`; });
  if(tpTwExtern(sl)){ const tw=tpTwAn(si); return `<span class="tp-z-zeile">mit ${esc(sl.extern||"Torwarttrainer")} · ${tw.length?esc(tw.join(", ")):"kein Torhüter da"}</span>`; }   // v959
  const regel=sl.regel?`<span class="tp-z-zeile">Regel: ${esc(sl.regel)}</span>`:"";
  const frei=!ids.length?`<span class="tp-z-zeile">${typ==="abschluss"||typ==="turnier"?"Abschlussspiel / Trainingsturnier":"freies Spiel – keine Übung"}</span>`:"";
  return [...new Set(zeilen)].join("")+frei+regel;
}
function tpKlappenAnwenden(){
  const tl=document.getElementById("tp-timeline"); if(!tl)return;
  const slots=[...tl.querySelectorAll(".tp-slot")];
  const hat=slots.some(el=>tpWahlFelder(Number(el.dataset.si)).some(id=>tpWahlIdx(id)!=null));
  const liste=hat&&!_tpAlleOffen;
  tl.classList.toggle("tp-liste",liste);
  if(_tpSheetSlot){ const i=(typeof tpSlots!=="undefined")?tpSlots.indexOf(_tpSheetSlot):-1; _tpSheet=i>=0?i:null; } else _tpSheet=null;
  if(_tpSheet!=null&&!slots.some(el=>Number(el.dataset.si)===_tpSheet))_tpSheet=null;
  slots.forEach(el=>{
    const si=Number(el.dataset.si), head=el.querySelector(".tp-slot-head"); if(!head)return;
    el.querySelector(":scope > .tp-kurz")?.remove(); el.querySelector(":scope > .tp-sheet-fuss")?.remove();
    head.querySelector(".tp-klapp")?.remove(); head.querySelector(".tp-sheet-zu")?.remove();
    el.classList.remove("tp-zu");
    const label=head.querySelector(".tp-slot-label"), name=label?label.textContent.trim():"Block";
    const sheet=liste&&_tpSheet===si;
    el.classList.toggle("tp-sheet",sheet); el.classList.toggle("tp-zeile",liste&&!sheet);
    if(sheet){ el.setAttribute("role","dialog"); el.setAttribute("aria-modal","true"); el.setAttribute("aria-label",`${name} bearbeiten`); }
    else { el.removeAttribute("role"); el.removeAttribute("aria-modal"); el.removeAttribute("aria-label"); }
    if(label){ label.onclick=liste&&!sheet?()=>tpBlockOeffnen(si):null; label.style.cursor=liste&&!sheet?"pointer":""; }
    const zt=head.querySelector(".tp-slot-time"); if(zt){ const sl0=(typeof tpSlots!=="undefined"&&tpSlots[si])||{}; if(liste&&!sheet&&sl0.dauer)zt.dataset.min=sl0.dauer+" Min"; else delete zt.dataset.min; }
    if(!liste)return;
    if(sheet){
      const x=document.createElement("button"); x.type="button"; x.className="tp-sheet-zu"; x.setAttribute("aria-label",`${name} schließen`); x.textContent="✕"; x.onclick=()=>tpBlockSchliessen();
      head.appendChild(x);
      const kette=_tpKette(), pos=kette.indexOf(si), f=document.createElement("div"); f.className="tp-sheet-fuss";
      f.innerHTML=(pos>0?`<button type="button" onclick="tpBlockSchliessen();tpSlotVerschieben(${si},${pos-1})">↑ Nach oben</button>`:"")
        +(pos>=0&&pos<kette.length-1?`<button type="button" onclick="tpBlockSchliessen();tpSlotVerschieben(${si},${pos+1})">↓ Nach unten</button>`:"")
        +`<button type="button" class="tp-remove" onclick="tpBlockSchliessen();tpRemoveSlot(${si})" aria-label="Block ${esc(name)} löschen">🗑 Löschen</button>`;
      el.appendChild(f);
      return;
    }
    const k=document.createElement("button"); k.type="button"; k.className="tp-kurz"; k.innerHTML=`<span class="tp-z-text">${_tpBlockZeileHtml(el)}</span><span class="tp-z-pfeil" aria-hidden="true">›</span>`;
    k.setAttribute("aria-label",`${name}: ${k.textContent.replace("›","").trim()} – bearbeiten`); k.onclick=()=>tpBlockOeffnen(si);
    el.appendChild(k);
  });
  let dim=document.getElementById("tp-sheet-dim");
  if(liste&&_tpSheet!=null){ if(!dim){ dim=document.createElement("div"); dim.id="tp-sheet-dim"; dim.className="tp-sheet-dim"; dim.setAttribute("role","presentation");   /* sonst macht _dialogKennzeichnen ihn zum Dialog und die Fokus-Falle hielte den Fokus dort */ dim.onclick=()=>tpBlockSchliessen(); document.body.appendChild(dim); } document.body.classList.add("tp-sheet-offen"); }
  else { dim?.remove(); document.body.classList.remove("tp-sheet-offen"); }
  document.getElementById("tp-klapp-alle")?.remove();
  if(!hat)return;
  const sch=document.createElement("button"); sch.type="button"; sch.id="tp-klapp-alle"; sch.className="btn btn-link tp-klapp-alle";
  sch.textContent=liste?"Alle Blöcke ausführlich zeigen":"Blöcke als Liste zeigen";
  sch.onclick=()=>{ _tpAlleOffen=liste; _tpOffen.clear(); _tpSheet=null; _tpSheetSlot=null; tpKlappenAnwenden(); };
  const letzte=slots[slots.length-1]; if(letzte)letzte.parentNode.insertBefore(sch,letzte.nextSibling);
}
function tpBlockOeffnen(si){
  _tpSheet=si; _tpSheetSlot=(typeof tpSlots!=="undefined"&&tpSlots[si])||null; tpKlappenAnwenden();
  const el=document.querySelector(`#tp-timeline .tp-slot[data-si="${si}"]`);
  if(el){ el.scrollTop=0; (el.querySelector(".tp-sheet-zu")||el).focus({preventScroll:true}); }
}
function tpBlockSchliessen(){
  const si=_tpSheet; _tpSheet=null; _tpSheetSlot=null; tpKlappenAnwenden();
  const k=document.querySelector(`#tp-timeline .tp-slot[data-si="${si}"] .tp-kurz`); if(k)k.focus({preventScroll:true});
}
window.addEventListener("keydown",e=>{   // am Fenster (window), damit es vor den Escape-Wächtern am document läuft
  if(e.key!=="Escape"||_tpSheet==null)return;
  const anderer=[...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(d=>!d.classList.contains("tp-sheet")&&!d.classList.contains("tp-sheet-dim")&&d.getClientRects().length&&getComputedStyle(d).visibility!=="hidden");
  if(anderer)return;   // ein Fenster darüber (Übungswahl, Rückfrage) schließt zuerst
  e.stopPropagation(); tpBlockSchliessen();
},true);
function tpKlapp(si){
  const tl0=document.getElementById("tp-timeline");
  if(tl0&&tl0.classList.contains("tp-liste")){ if(_tpSheet===si)tpBlockSchliessen(); else tpBlockOeffnen(si); return; }   // v954
  const el=document.querySelector(`#tp-timeline .tp-slot[data-si="${si}"]`); if(!el)return;
  if(el.classList.contains("tp-zu")){ _tpOffen.add(si); }
  else{
    if(_tpAlleOffen){ _tpAlleOffen=false; document.querySelectorAll("#tp-timeline .tp-slot").forEach(x=>_tpOffen.add(Number(x.dataset.si))); }
    _tpOffen.delete(si);
  }
  tpKlappenAnwenden();
  const kn=document.querySelector(`#tp-timeline .tp-slot[data-si="${si}"] .tp-klapp`); if(kn)kn.focus({preventScroll:true});
}
/* Wer in einem offenen Block von Hand eine Übung wählt, arbeitet dort – der Block bleibt offen,
   auch wenn er damit vollständig wird. */
document.addEventListener("change",e=>{ const t=e.target; if(!t||!t.classList||!t.classList.contains("tp-form-sel"))return; const sl=t.closest(".tp-slot"); if(sl&&sl.dataset.si!=null)_tpOffen.add(Number(sl.dataset.si)); },true);
/* v952: „Training füllen“ steht nur, solange kein Block eine Übung trägt; danach reicht der Link „Andere Vorlage wählen“. */
function tpDetailWege(){
  const k=document.getElementById("tp-fuellen"); if(!k)return;
  let voll=false; try{ voll=tpPlanEntries().length>0; }catch(e){}
  k.hidden=voll; k.style.display=voll?"none":"flex";   // das Inline-display der .btn schlägt sonst hidden
}
function tpRenderTimeline(){
  const wrap=document.getElementById("tp-timeline");
  const sy=window.scrollY, fo=document.activeElement;
  let sel=null;
  if(wrap&&fo&&fo!==document.body&&wrap.contains(fo)){
    if(fo.id)sel="#"+(window.CSS&&CSS.escape?CSS.escape(fo.id):fo.id);
    else{
      const blk=fo.closest(".tp-slot"), kl=fo.classList&&fo.classList[0];
      if(blk&&kl&&blk.dataset.si!=null)sel=`.tp-slot[data-si="${blk.dataset.si}"] .${kl}`;
    }
  }
  const r=_tpRenderTimelineIntern();
  try{ tpKlappenAnwenden(); }catch(e){}   // v857: gefüllte Blöcke als eine Zeile
  try{ tpDetailWege(); }catch(e){}       // v952: „Training füllen“ nur bei leerem Plan
  try{
    if(sel){ const el=document.querySelector(sel); if(el&&el.focus)el.focus({preventScroll:true}); }
    /* Direkt nach dem Zeichnen ist die Seite oft noch kürzer (Gruppen, Netto-Zeile, Prognose laden nach) – dann
       schnitte der Browser den Stand ab. Darum noch zweimal nachziehen, solange die Hand nicht selbst gescrollt hat. */
    const t0=Date.now();
    const nachziehen=()=>{
      if((window._tpHandScroll||0)>t0)return;   // Nutzer hat inzwischen selbst gescrollt (Rad, Finger, Tastatur)
      if(Math.abs(window.scrollY-sy)>2)window.scrollTo({top:sy,left:0,behavior:"instant"});
    };
    nachziehen(); setTimeout(nachziehen,150); setTimeout(nachziehen,450);
  }catch(e){}
  return r;
}
/* ═══ v887 · 4.8 Schritt 7 – EIN ÄNDERUNGSWEG ═══════════════════════════════════════════════
   Jede Änderung am Plan endet in tpGeaendert({speichern, zeichnen}):
   – zeichnen (Vorgabe true): die Zeitleiste neu aus dem Zustand; false nur dort, wo bisher auch
     nicht neu gezeichnet wurde (Übungswahl mit Projektion, Trainer am Feld, Haken, Einzelkind).
   – die Materialzeile zieht sofort nach (bisher setTimeout(tpMaterialRender,0)); sie liest den Zustand.
   – speichern nach der Regel, die die Stelle schon vorher hatte (TP_SPEICHERN):
       "verzoegert" – tpPlanSaveDebounced (1,2 s, beim Öffnen gesperrt),
       "sofort"     – tpPlanSave (nur „⇄ weiterrücken“ und „Versatz zurück“),
       "nein"       – nur noch das Zwischen-Zeichnen in tpGenerate und tpAnpassenUebernehmen (gespeichert wird dort nach dem Füllen).
     v895 (Fehlerbild 7): Dauer, neuer Block, „läuft parallel zu“, Torwart-Haken, Einzelkind und
     Ziel-Dauer speichern jetzt ebenfalls verzögert; die Schutzregel in tpPlanSave (nie leer über voll)
     gilt dabei wie für jede Automatik.
   Seit die Seite nicht mehr die Wahrheit ist, entfallen die Wartezeiten, die nur auf die Seite
   warteten: 60 ms in tpGenerate und tpAnpassenUebernehmen, Materialzeile 0 ms, der Durchgangs-Umbau
   aus dem Zeichnen (alte `durchgaenge` macht seit v884 das Öffnen, tpZustandLaden). */
const TP_SPEICHERN=["verzoegert","sofort","nein"];
function tpGeaendert(opt){
  const o=opt||{};
  if(!TP_SPEICHERN.includes(o.speichern))throw new Error("tpGeaendert: speichern muss "+TP_SPEICHERN.join("|")+" sein");
  if(o.zeichnen!==false)tpRenderTimeline();
  try{ tpMaterialRender(); }catch(e){}   // v867: Materialzeile folgt dem Zustand
  if(o.speichern==="sofort")return tpPlanSave();
  if(o.speichern==="verzoegert")tpPlanSaveDebounced();
}
function tpSlotName(lab){
  const kopf=tpSlotKopfText(lab);
  const dg=kopf.match(/\s+–\s+Durchgang\s+(\d+)\s*$/);
  const ohneDg=dg?kopf.slice(0,dg.index):kopf;
  const i=ohneDg.search(/\s+–\s+/);
  const name=(i>0?ohneDg.slice(0,i):ohneDg).trim();
  return dg?`${name} · Durchgang ${dg[1]}`:name;
}
function tpFeldTexte(si){
  const slots=(typeof tpSlots!=="undefined")?tpSlots:[];
  const slot=slots[si]||{};
  const teile=tpLabelFeldTexte;
  const eigen=teile(slot.label);
  if(eigen)return eigen;
  const soll=Number(slot.stationen)||0;
  for(let i=si-1;i>=0;i--){
    if(!tpIstHauptteil(slots[i]&&slots[i].typ))continue;
    const t=teile(slots[i].label);
    if(t&&(!soll||t.length===soll))return t;
  }
  return null;
}
/* Den Feldtext zur gewählten Übung suchen: erst über die Namen, die die Einheit mitgebracht
   hat, sonst über die Position (Felder wiederholen die Stationsliste, siehe tpPlanRestore). */
function tpFeldTextFuer(si,p,formIdx){
  const slot=((typeof tpSlots!=="undefined")?tpSlots:[])[si]||{};
  const name=(formIdx!=null&&typeof tpAllForms==="function")?((tpAllForms()[formIdx]||{}).name||""):"";
  if(Array.isArray(slot.felder)&&slot.felder.length){
    if(!name)return "";
    const tr=slot.felder.find(f=>f&&f.u===name);
    return tr?String(tr.t||""):"";
  }
  const texte=tpFeldTexte(si);
  if(!texte)return "";
  const weg=Array.isArray(slot.weg)?slot.weg.length:0;
  if(weg)return "";
  return texte[p%texte.length]||"";
}
/* Die Klammer hinter einer Station nennt, was bei kleinerer Gruppe gilt. Gesucht ist der
   Eintrag zur tatsächlichen Gruppengröße; gibt es keinen, bleibt es beim Grundtext. */
function tpFeldVariante(text,groesse){
  const g=Number(groesse)||0; if(!g)return null;
  const m=String(text||"").match(/\(([^()]*\bbei \d+\b[^()]*)\)/);
  if(!m)return null;
  const treffer=m[1].split(/,\s*(?=bei \d+\b)/)
    .map(x=>x.match(/^bei (\d+) (.+)$/)).filter(Boolean)
    .find(x=>Number(x[1])===g);
  return treffer?treffer[2].trim():null;
}
function tpFeldGrundtext(text){
  return String(text||"").replace(/\s*\([^()]*\bbei \d+\b[^()]*\)/g,"").trim();
}
/* Wie viele Kinder eine Übung an EINER Station MINDESTENS braucht. Die Bibliothek führt das
   als Freitext („6 je Station (3 Angreifer, 2 Verteidiger, 1 Wandspieler)"), und daraus sind
   zwei Dinge zu lesen:
   · Die führende Zahl gilt nur dann fürs einzelne Feld, wenn der Text das auch sagt –
     „12 (3 Felder à 4)" meint alle Kinder zusammen. Ohne „je …" gibt es keinen Hinweis;
     im Zweifel lieber keine Zahl als eine falsche.
   · Wartende zählen nicht zum Minimum. „6 je Station (3 Angreifer, 1 Verteidiger, 2 warten
     als nächste)" läuft mit vier Kindern tadellos – wer das als Bedarf 6 läse, würde vor
     jeder zweiten Station warnen und der Trainer hörte bald weg. */
/* v595: Die Spielerangabe kennt drei Formen, und alle drei sind zu lesen.

   Bis v594 zaehlte nur die erste: „6 je Station (…)". Das schreiben genau die 19
   Uebungen aus der Bibliothek. Die 107 mitgelieferten Uebungen in data.js schreiben
   stattdessen eine Spanne – „6–10" bei Quer vor Tor, „8-13" bei Hai & Fische –, und
   damit schwieg der Hinweis bei 107 von 140 Uebungen (PO am 21.09.: „Einige Uebungen
   geben keinen Hinweis, wie viele aktiv sind und wie viele Auswechselspieler").

   Eine Spanne IST der Stationsbedarf, ihr fehlt nur das Wort. Gefaehrlich sind allein
   die Gesamtangaben: „12 (3 Felder à 4)" meint alle Kinder zusammen, und wer die 12 als
   Stationsbedarf laese, zeigte Unsinn. Die bleiben deshalb ausdruecklich draussen.

   Rueckgabe {min,max,alle}: `alle` fuer „beliebig"/„alle"/„Paare" – Uebungen ohne feste
   Besetzung –, sonst die Spanne. min===max bei einer einzelnen Zahl. {min:0} heisst
   weiterhin: keine Angabe, es wird nichts behauptet. */
const TP_GESAMTANGABE=/\bà\b|\bFelder\b|\binsgesamt\b|\bzusammen\b/i;
/* v720 (PO 02.10.): Jede Übung trägt „Kinder je Station von … bis …“ und „mit Torwart“ als feste
   Felder (trainingsformen.spieler_min/_max/mit_torwart). Fehlen sie – mitgelieferte Übungen aus
   data.js, ältere Zeilen –, liest tpSpielerAusText den Text „Spieler“. Dieselbe Rechnung füllt im
   Editor die Felder vor und hat die Datenbank einmalig vorbelegt.
   Geändert gegenüber v656: Wartende zählen zur OBERGRENZE, statt abgezogen zu werden. „6 je Station
   (2 gegen 2, 2 Rotationsspieler)“ galt vorher als „genau 4“ und damit für Gruppen von 6 – genau
   wofür die Übung gebaut ist – als unpassend. Jetzt: 4 bis 6. Der Torwart zählt immer mit. */
function tpSpielerAusText(text){
  const s=String(text||"").trim();
  const tw=/torw|torh(?:ü|ue)ter|\bTW\b|keeper/i.test(s);
  let warten=0;
  s.replace(/(\d+)\s+(?:warten|wartet|Rotationsspieler)/gi,(_,n)=>{warten+=Number(n);return _;});
  /* aktiv: wie viele gleichzeitig spielen, wenn der Text Wartende nennt – die Station sagt dann
     „4 spielen, eines wechselt ein“, auch wenn die Übung bis 6 passt (v572). */
  const aus=(min,max,sicher)=>({min,max,alle:false,tw,sicher:sicher!==false&&max>0,aktiv:warten>0&&max>0?min:null});
  if(!s)return aus(0,0,false);
  if(/\b(beliebig|alle)\b/i.test(s)||/^Paare$/i.test(s))return {min:0,max:0,alle:true,tw,sicher:true,aktiv:null};
  // „… bis 8“ / „bis zu 8“ hinter der eigentlichen Angabe hebt die Obergrenze (Wechselkinder)
  const bis=m=>{ const b=s.match(/\bbis\s+(?:zu\s+)?(\d+)\b/i); return b&&Number(b[1])>m?Number(b[1]):m; };
  // Form 1: „N je Station/Feld/…“
  if(/\bje (Station|Feld|Quadrat|Dreieck)/i.test(s)){
    const m=s.match(/^\s*(\d+)/); if(!m)return aus(0,0,false);
    const n=Number(m[1]);
    return aus(Math.max(2,n-warten),bis(n));
  }
  // Form 2: Ausdrücklich ausgerechnet („= 6 - 8“) – zählt den Torwart schon mit
  const gl=s.match(/=\s*(\d+)\s*(?:[–—-]|bis)\s*(\d+)/);
  if(gl){ const a=Number(gl[1]), b=Math.max(a,Number(gl[2])); return aus(a,b); }
  // Gesamtangabe – „12 (3 Felder à 4)“ nennt die Station selbst, sonst lieber nichts sagen
  if(TP_GESAMTANGABE.test(s)){
    const a=s.match(/à\s*(\d+)/); if(a){ const n=Number(a[1]); return aus(n,n); }
    return aus(0,0,false);
  }
  const plusTw=/\bplus\s+(?:1\s+|einen?\s+|ein\s+)?(?:Torw|Torh)/i.test(s)?1:0;
  // Form 3: „N+M“ (Feldspieler plus Torhüter) zählt zusammen
  const plus=s.match(/^\s*(\d+)\s*\+\s*(\d+)/);
  if(plus){ const n=Number(plus[1])+Number(plus[2]); return aus(Math.max(1,n-warten),bis(n)); }
  // Form 4: Spanne „N–M“ (Halbgeviert, Bindestrich oder „bis“)
  const sp=s.match(/^\s*(\d+)\s*(?:[–—-]|bis)\s*(\d+)/);
  if(sp){ const a=Number(sp[1])+plusTw, b=Math.max(a,Number(sp[2])+plusTw); return aus(Math.max(1,a-warten),bis(b)); }
  // Form 5: eine einzelne Zahl
  const eins=s.match(/^\s*(\d+)\s*(?:\(|$|[A-Za-zÄÖÜäöü])/);
  if(eins){ const n=Number(eins[1])+plusTw; return aus(Math.max(1,n-warten),bis(n)); }
  return aus(0,0,false);
}
function tpUebungSpanne(formIdx){
  const f=(typeof tpAllForms==="function")?tpAllForms()[formIdx]:null;
  if(!f)return {min:0,max:0,alle:false,tw:false};
  const a=Number(f.spieler_min)||0, b=Number(f.spieler_max)||0;
  const t=tpSpielerAusText(f.spieler);
  if(a>0&&b>=a)return {min:a,max:b,alle:false,tw:!!f.mit_torwart,aktiv:(t.aktiv&&t.aktiv>=a&&t.aktiv<=b)?t.aktiv:null};
  // Torwart auch am Namen: „3+1 gegen 3“, „… plus Torwart“
  const twName=/\d\s*\+\s*1\b|torw|torh(?:ü|ue)ter/i.test(String(f.name||""));
  return {min:t.min,max:t.max,alle:t.alle,tw:f.mit_torwart!=null?!!f.mit_torwart:(t.tw||twName),aktiv:t.aktiv};
}
/* Der Mindestbedarf allein – fuer alles, was nur eine Zahl braucht (Feldzahl, Warnungen). */
function tpUebungBedarf(formIdx){ return tpUebungSpanne(formIdx).min; }
/* v595: Bloecke, in denen frei gespielt wird und deshalb keine Uebung zu waehlen ist.
   Steht als Liste da, damit ein weiterer Fall eine Zeile kostet und keine Suche. */
const TP_FREIE_FENSTER=[/stra(ß|ss)enfu(ß|ss)ball/i];
function tpFreiesFenster(slot){
  const t=String((slot||{}).label||(slot||{}).titel||"");
  return TP_FREIE_FENSTER.some(re=>re.test(t));
}
/* selId → {n: Kinder in der Gruppe, variante: true, wenn die Einheit diese Größe selbst regelt} */
let _tpStationGruppe={};
/* Der Bedarf hängt an der GEWÄHLTEN Übung, und die steht erst nach dem Neuzeichnen im
   Select (die gemerkte Auswahl wird danach eingesetzt). Deshalb füllt sich dieser Hinweis
   nachträglich – wie die Einsatz-Historie direkt darunter.
   Nennt die Einheit für genau diese Größe eine Anpassung, schweigt er: dann steht die
   Antwort schon darüber. */
function tpGruppeHinweis(selId){
  const el=document.getElementById(selId+"-grp"); if(!el)return;
  el.innerHTML="";
  const info=_tpStationGruppe[selId], idx=tpWahlIdx(selId);   // v883: aus dem Zustand
  if(!info||idx==null)return;
  const text=tpFeldTextFuer(info.si,info.p,idx);
  const grund=tpFeldGrundtext(text);
  const vari=tpFeldVariante(text,info.n);
  let html=grund?`<div style="font-size:var(--s-klein);color:var(--text2);padding:3px 0 0;line-height:1.5">${esc(grund)}</div>`:"";
  if(vari){
    /* Die Einheit regelt diese Größe selbst – dann ist nichts zu melden, sondern zu zeigen. */
    html+=`<div style="font-size:var(--s-klein);color:var(--text);padding:3px 0 0;line-height:1.5;font-weight:700">👥 ${info.n} Kinder: ${esc(vari)}</div>`;
  }else if(info.n){
    /* v572: Die Aufstellung dieser Gruppe an dieser Übung – immer, nicht nur im Notfall.
       PO am 18.09.: „Bei Rot sind fünf Spieler und kein Hinweis, dass einer wartet, weil die
       spielen ja nur drei plus eins." Bis v571 schwieg die Zeile, sobald die Gruppe groß
       genug war; dass eines der fünf Kinder draußen steht, stand nirgends. Die Einheit sagt
       es nur dort, wo jemand daran gedacht hat: L4-8 nennt es für Feld 1 („bei 5 wartet
       eines") und für Feld 3, für Feld 2 nicht. Gerechnet ist es immer möglich – die
       Übungsbeschreibung nennt die aktiven Plätze und die Wartenden getrennt. */
    /* v595: Die Uebung nennt eine Spanne oder eine feste Zahl – beides wird hier zu
       demselben Satz. Bei einer Spanne spielen alle mit, solange die Gruppe hineinpasst;
       erst oberhalb der Obergrenze wechselt jemand ein. */
    const sp=tpUebungSpanne(idx), aktiv=sp.min;
    /* v720: Wie viele spielen gleichzeitig? Nennt der Text Wartende, die aktiven Plätze – sonst
       alle bis zur Obergrenze. */
    const spielen=Math.min(info.n,sp.aktiv||sp.max||info.n);
    if(sp.alle){
      html+=`<div style="font-size:var(--s-klein);color:var(--text);padding:3px 0 0;line-height:1.5;font-weight:700">👥 ${info.n} Kinder: alle spielen mit</div>`;
    }else if(aktiv&&info.n>sp.max){
      const rest=info.n-spielen;
      html+=`<div style="font-size:var(--s-klein);color:var(--text);padding:3px 0 0;line-height:1.5;font-weight:700">👥 ${info.n} Kinder: ${spielen} spielen, ${rest===1?"eines wechselt":rest+" wechseln"} ein</div>`;
      /* v656 (PO 28.09.): Ein Wechsler je Station ist machbar, mehr nicht – dann keine neue
         Gruppe, sondern eine Übung, die mit so vielen Kindern läuft, oder die bestehende per
         KI angepasst. */
      if(rest>1)html+=tpGroesserHinweis(selId,idx,info.n);
    }else if(aktiv&&info.n>=aktiv){
      const rest=info.n-spielen;
      html+=`<div style="font-size:var(--s-klein);color:var(--text);padding:3px 0 0;line-height:1.5;font-weight:700">👥 ${info.n} Kinder: ${rest>0?`${spielen} spielen, ${rest===1?"eines wechselt":rest+" wechseln"} ein`:"alle spielen"}</div>`;
    }else if(aktiv&&info.n<aktiv){
      const kinder=(typeof _tgPool==="function")?_tgPool().namen.length:0;
      const jetzt=(((typeof tgFor==="function"&&tgFor())||{}).gruppen||[]).length;
      const passt=Math.max(1,Math.min(Math.floor(kinder/aktiv),TG_NAMEN.length));
      /* Zusammenlegen hilft nur, wenn dadurch wirklich Gruppen in Übungsgröße entstehen –
         und es kostet ein Feld. Beides steht im Knopf, damit es niemand nebenbei wegtippt. */
      const knopf=(passt<jetzt&&Math.floor(kinder/passt)>=aktiv)
        ? ` <button class="btn btn-sm" onclick="tgAnzahlSetzen(${passt});tgFertig()" style="margin-left:6px;min-height:44px;font-size:var(--s-klein)">👥 ${passt===1?"Alle Kinder an ein Feld":"Auf "+passt+" Gruppen zusammenlegen"} (${jetzt-passt===1?"ein Feld":(jetzt-passt)+" Felder"} weniger)</button>`
        : " Die Einheit nennt für diese Größe keine Anpassung – Regel selbst anpassen oder eine andere Übung wählen.";
      html+=`<div class="tp-gruppe-hinweis" style="font-size:var(--s-klein);color:var(--text2);padding:3px 0 0;line-height:1.5">ℹ️ ${info.n} Kinder an diesem Feld, die Übung ist für ${aktiv} gedacht.${knopf}</div>`;
    }
  }
  html+=tpTorwartHinweis(idx,info);   // v720
  el.innerHTML=html;
}
/* v720: Braucht die Übung einen Torwart, sagt die Station, wer es in dieser Gruppe sein kann – ein
   Kind mit Torwart-Vorliebe aus dem Kader (Rangfolge wie im Kader, tw_prio), sonst „wechselt durch“. */
/* v865 (Charles 18.11., 1.11): Rotation nach „zuletzt im Tor“ – zuerst das Kind mit Torwart-Haken, das am längsten nicht
   im Tor stand (noch nie zuerst). Quelle sind die gespeicherten Spieltag-Aufstellungen (Torwart beim Anpfiff, rollenExpFetch);
   ohne diese Daten gilt die Rangfolge aus dem Kader. Der Haken bleibt Voraussetzung. */
function tpTwZuletzt(name){
  const d=(typeof _rollenExp!=="undefined"&&_rollenExp&&_rollenExp.data)?_rollenExp.data:null;
  if(!d||!d.games)return null;   // ohne gespeicherte Aufstellung kein „noch nie im Tor“ an jedem Kind
  return ((d.byKid||{})[name]||{}).twZuletzt||"";
}
function tpTwSortieren(kinder){
  const prio=k=>Number(k.twPrio||k.tw_prio)||99;
  return kinder.slice().sort((a,b)=>{ const za=tpTwZuletzt(a.name), zb=tpTwZuletzt(b.name);
    if(za!=null&&zb!=null&&za!==zb)return za<zb?-1:1; return prio(a)-prio(b); });
}
function tpTwZusatz(name){
  const z=tpTwZuletzt(name); if(z==null)return "";
  if(!z)return " (noch nie im Tor)";
  const [y,m,t]=z.split("-"); return t?` (zuletzt im Tor ${Number(t)}.${Number(m)}.)`:"";
}
function tpTorwartHinweis(idx,info){
  const sp=tpUebungSpanne(idx);
  if(!sp.tw||!info||!Array.isArray(info.kinder)||!info.kinder.length)return "";
  const kader=(typeof KADER!=="undefined"&&Array.isArray(KADER))?KADER:[];
  const tw=tpTwSortieren(info.kinder.map(n=>kader.find(k=>k&&k.name===n)).filter(k=>k&&k.tw)).map(k=>k.name);
  return `<div class="tp-torwart-hinweis" style="font-size:var(--s-klein);color:var(--text);padding:3px 0 0;line-height:1.5">🧤 Torwart: ${tw.length?tw.map(n=>esc(n)+esc(tpTwZusatz(n))).join(" oder "):"wechselt durch – kein Torwart-Kind in dieser Gruppe"}</div>`;
}
function tpGruppeHinweisAll(){
  Object.keys(_tpStationGruppe).forEach(tpGruppeHinweis);
  try{ tpMaterialRender(); }catch(e){}   // v867
  /* v865: Die Torwart-Rotation braucht die Spieltag-Aufstellungen – einmal nachladen und die Hinweise neu setzen. */
  if(typeof rollenExpFetch==="function"&&!(typeof _rollenExp!=="undefined"&&_rollenExp&&_rollenExp.data)&&!tpGruppeHinweisAll._laedt){
    tpGruppeHinweisAll._laedt=true;
    rollenExpFetch().then(()=>{ tpGruppeHinweisAll._laedt=false; Object.keys(_tpStationGruppe).forEach(tpGruppeHinweis); }).catch(()=>{ tpGruppeHinweisAll._laedt=false; });
  }
}
/* v656 · Mehr Kinder an der Station, als die Übung trägt. PO am 28.09.: „… dann keine neue
   Gruppe aufmachen, sondern eine Übung suchen, die mit mehr Spielern funktioniert oder die
   bestehende Übung entsprechend über KI automatisch anpassen und vorschlagen.“ Ein Wechsler
   ist in Ordnung (der Aufrufer meldet sich erst ab zwei). Vorgeschlagen werden höchstens drei
   Übungen, in die die Gruppe passt – gleiche Kategorie zuerst, nichts, was in diesem Block
   schon an einer anderen Station steht. */
function tpGroesserVorschlaege(selId,idx,n){
  const info=_tpStationGruppe[selId]||{};
  const alle=tpAllForms(), f=alle[idx]||{};
  const belegt=new Set(info.si!=null?tpWahlFelder(info.si).map(id=>String(tpWahlIdx(id)??"")):[]);   // v883: aus dem Zustand
  const passt=alle.map((x,i)=>({x,i})).filter(o=>{
    if(!o.x||!o.x.name||o.i===idx||belegt.has(String(o.i))||!tpStationTauglich(o.x))return false;   // v714
    const sp=tpUebungSpanne(o.i);
    return !sp.alle&&sp.min>0&&sp.min<=n&&n<=sp.max+1;
  });
  /* v657: Rangfolge, damit ein Tausch im Thema bleibt – eine Spielform wird durch eine
     Spielform ersetzt (nicht durch „Positions-Bingo“), dann zählt das Saisonformat (FUNiño,
     3+1, Raute; PO 28.09.: „nur FUNiño 3:3 und 3:1 … stark darauf fokussieren“), dann die
     Kategorie, zuletzt die engste Spanne. */
  const art=o=>(typeof _tpArt==="function"&&_tpArt(o))||(typeof _tpArtVorschlag==="function"&&_tpArtVorschlag(o))||"";
  const artF=art(f);
  const format=o=>/FUNi(ñ|n)o|3\+1|Raute|Flitzer|Aufpasser/i.test(String(o.name||""))?0:1;
  const rang=o=>[artF&&art(o.x)===artF?0:1, format(o.x), o.x.kat===f.kat?0:1, n-tpUebungSpanne(o.i).max];
  passt.sort((a,c)=>{ const ra=rang(a), rc=rang(c); for(let k=0;k<ra.length;k++){ if(ra[k]!==rc[k])return ra[k]-rc[k]; } return 0; });
  return passt.slice(0,3);
}
function tpGroesserHinweis(selId,idx,n){
  const vor=tpGroesserVorschlaege(selId,idx,n);
  const f=tpAllForms()[idx]||{};
  return `<div class="tp-groesser" role="note" style="font-size:var(--s-klein);color:var(--text);background:var(--surface2);border:1px solid var(--rand-bedien);border-left:4px solid var(--amber);border-radius:8px;padding:6px 8px;margin-top:4px;line-height:1.5">
    ⚠️ <b>Zu viele Wechsler</b> – „${esc(f.name||"")}“ trägt weniger Kinder, als hier stehen.
    ${vor.length?`<div style="margin-top:4px">Passt für ${n} Kinder:</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${vor.map(o=>`<button class="btn btn-sm" style="min-height:44px" onclick="tpUebungTausch('${selId}',${o.i})">${esc(o.x.name)}</button>`).join("")}</div>`:""}
    <div style="margin-top:6px"><button class="btn btn-sm" style="min-height:44px" onclick="tpUebungKiAnpassen(${idx},${n})">🤖 Per KI für ${n} Kinder anpassen</button></div>
  </div>`;
}
function tpUebungTausch(selId,idx){
  const sel=document.getElementById(selId); if(!sel)return;
  /* Gewählt wird über den Zustand (v884). v893 (Fehlerbild 4): eine Übung außerhalb des Blocktyps
     bekommt ihre Option über die Projektion (_tpWahlAufSeite) und bleibt auch nach dem nächsten
     Zeichnen und im gespeicherten Plan erhalten – vorher fiel sie beim Neuzeichnen still weg. */
  if(!tpWahlMoeglich(idx))return;
  tpWahlWaehlen(selId,idx);
  if(typeof toast==="function")toast("🔁 Getauscht – „"+(tpAllForms()[idx]||{}).name+"“");
}
/* Öffnet die Übung als Kopie und schreibt den Auftrag ins KI-Feld. Namen von Kindern stehen
   darin nicht – nur Übung und Zahl. Die Auswertung selbst liegt in Welle 2 (md-skizze.js). */
function tpUebungKiAnpassen(idx,n){
  const f=tpAllForms()[idx]; if(!f)return;
  uebungKopieren(idx);
  const t=document.getElementById("tf-ki-text"); if(!t)return;
  // v722: Die Kopie ist eine Variante – ins Feld gehört nur die Änderung, die Übung kennt die KI
  t.value=`Für ${n} Kinder an einem Feld anpassen: Alle sollen spielen, höchstens ein Kind wechselt ein. Gleiches Ziel, gleiche Idee – nur Feld, Teams oder Regeln anpassen.`;
  if(typeof feldWachsen==="function")feldWachsen(t);
  if(typeof tfKiAuswerten==="function")tfKiAuswerten();
  else { const st=document.getElementById("tf-ki-stand"); if(st)st.textContent="Die KI lädt noch – gleich „Änderung einarbeiten“ tippen."; }
}
/* ═══ v631 · Ein Trainer, mehrere Felder ═══════════════════════════════════════════
   PO: „… Trainingsformen, die auch mit einem einzigen Trainer durchführbar sind“. Seit v570
   richtet sich die Feldzahl nach den Kindern, nicht nach den Trainern – ein Feld ohne Trainer
   ist erlaubt. Steht dort eine Übung, die einen Trainer braucht, sagt die Station es jetzt und
   bietet drei Übungen an, die allein laufen. Geraten wird nicht: ohne Einordnung und ohne
   Vorschlag schweigt der Hinweis; ein bloßer Vorschlag wird als solcher benannt. */
function tpBetreuungHinweis(selId){
  const el=document.getElementById(selId+"-betr"); if(!el)return;
  el.innerHTML="";
  const info=_tpStationGruppe[selId], idx=tpWahlIdx(selId);   // v883: Wahl aus dem Zustand
  if(!info||idx==null)return;
  const felder=tpFelderZahl(info.si);   // v881: aus dem Modell
  if(felder<2||tpCoaches[selId])return;
  const alle=tpAllForms(), f=alle[idx];
  const b=tpBetreuungWert(f); if(!b||b.wert==="allein")return;
  const kat=f.kat, belegt=new Set(tpWahlFelder(info.si).map(id=>String(tpWahlIdx(id)??"")));
  const allein=alle.map((x,i)=>({x,i})).filter(o=>o.x&&o.x.name&&o.i!==idx&&!belegt.has(String(o.i))&&(tpBetreuungWert(o.x)||{}).wert==="allein"&&["raute","passspiel","pressing","wahrnehmung","spass","technik"].includes(o.x.kat));
  allein.sort((a,c)=>(a.x.kat===kat?0:1)-(c.x.kat===kat?0:1)||(_tpStern(c.x)===_tpStern(f)?1:0)-(_tpStern(a.x)===_tpStern(f)?1:0));
  const vor=allein.slice(0,3);
  el.innerHTML=`<div class="tp-betr-warn" role="note" style="font-size:var(--s-klein);color:var(--text);background:var(--surface2);border:1px solid var(--rand-bedien);border-left:4px solid var(--red);border-radius:8px;padding:6px 8px;margin-top:4px;line-height:1.5">
    ⚠️ <b>Hier ist kein Trainer eingeteilt</b> – „${esc(f.name)}“: ${esc(UEBUNG_BETREUUNG[b.wert].lang)}${b.bestaetigt?"":" (Vorschlag, noch nicht bestätigt)"}.
    ${vor.length?`<div style="margin-top:4px">Läuft allein:</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${vor.map(o=>`<button class="btn btn-sm" style="min-height:44px" onclick="tpBetreuungTausch('${selId}',${o.i})">${esc(o.x.name)}</button>`).join("")}</div>`:""}
  </div>`;
}
function tpBetreuungTausch(selId,idx){
  const sel=document.getElementById(selId); if(!sel)return;
  if(![...sel.options].some(o=>o.value===String(idx))){ const f=tpAllForms()[idx]; if(!f)return; sel.add(new Option(f.name,String(idx))); }
  tpWahlWaehlen(selId,idx);   // v884: über den Zustand
  if(typeof toast==="function")toast("👤 Getauscht – „"+(tpAllForms()[idx]||{}).name+"“ läuft allein");
}

/* v792: Der Abschlussspiel-Block zeigt Spielform und Teams aus md-turnierplan.js (Welle 2). Ist das Modul noch nicht
   da, wartet er kurz, statt leer zu bleiben – und reißt nichts mit, wenn es fehlt. */
function _tpAbschlussNachladen(n){
  if(!document.querySelector(".tp-abschluss-teams"))return;
  if(typeof abschlussFuellen==="function"){ try{ abschlussFuellen(); }catch(e){} return; }
  if(n<12)setTimeout(()=>_tpAbschlussNachladen(n+1),400);
}
/* v881 · 4.8 Schritt 3 – FELDERZAHL, REIHENFOLGE UND TORWART-ANGEBOT AUS DEM MODELL.
   Drei reine Funktionen ohne DOM-Zugriff und ohne Nebenwirkung; das Zeichnen nutzt sie selbst,
   es gibt nur noch eine Rechenstelle. Bisher zählten Speichern, Feld weglassen, Timer,
   „Training füllen“, Anpassen und Trainingsstart die Auswahlfelder auf der Seite.
   Trainerauswahl und Trainingsgruppen gehören nicht zum Plan-Zustand (plan-zustand.md,
   „Bewusst nicht“) und stehen in der Seite: Sie gelten so, wie das Zeichnen sie zuletzt
   vorgefunden hat (_tpFelderStand) – genau das, woraus die Felder auf der Seite entstanden sind.
   Vor dem ersten Zeichnen hat kein Block ein Feld, wie zuvor die leere Seite. */
let _tpFelderStand=null;   // {trainer: angehakte Trainer, tgAnz: Zahl der Gruppen} beim letzten Zeichnen
/* Was ein Block zeigt: freies Fenster und Abschluss/Turnier ohne Auswahl, Torwart- und Einzelblock
   ein Feld, alle anderen ihre Felder. Dieselbe Reihenfolge der Fragen wie beim Zeichnen. */
function _tpFeldArt(slot){
  const typ=(slot&&slot.typ)||"main";
  if(tpFreiesFenster(slot))return "frei";
  if(typ==="abschluss"||typ==="turnier")return "ohne";
  if(typ==="tw")return "tw";
  if(typ==="individual")return "einzel";
  return "felder";
}
/* Stationen = angehakte Trainer, MINDESTENS aber so viele, wie ausgeloste Gruppen existieren.
   Sagt ein Trainer nach der Auslosung ab, fiel sonst eine komplette Gruppe aus Anzeige und
   Trainingsstart – die Kinder tauchten nirgends mehr auf.
   Haengt ein Trainer am Torwart-/Einzelblock, zaehlen fuer diesen Hauptteil nur die freien
   Trainer – ohne die Untergrenze „Gruppenzahl", denn die ueberzaehligen Gruppen spielen hier bei
   den anderen Feldern mit (tpFelderGruppen). Sonst gilt weiter: nie weniger Felder als Gruppen,
   damit bei einer Absage keine Gruppe verschwindet.
   v605: Das Aufwärmen kann mehrere Übungen hintereinander haben (PO: „über ein Plus eine Übung
   mehr einbauen"). Alle Kinder machen jede davon – es bleibt ein Feld je Übung, nur ohne Gruppen. */
function _tpFelderRechnung(si){
  const slot=tpSlots[si]||{}, st=_tpFelderStand||{trainer:[],tgAnz:0};
  const typ=slot.typ||"main";
  const noGroups=typ==="warmup"||typ==="abschluss"||typ==="turnier"||typ==="tw";
  const gebunden=tpIstHauptteil(typ)?tpParallelTrainer(si):new Set();
  const trainersAlle=st.trainer.slice();
  const trainers=trainersAlle.filter(t=>!gebunden.has(t));
  const weg=(tpIstHauptteil(typ)&&Array.isArray(slot.weg))?slot.weg:[];
  const warmFolge=typ==="warmup"?Math.max(1,Math.min(4,Number(slot.folge)||1)):1;
  /* v1043: ein Block mit einFeld (Vorlage ein_feld, z. B. L5-10: 4+1 gegen 4+1 für alle) hat genau ein Feld – die Gruppen spielen
     zusammen, auch wenn zwei Trainer da sind. */
  const basisFelder=noGroups?warmFolge:slot.einFeld===true?1:(tpIstHauptteil(typ)&&gebunden.size)?Math.min(Math.max(1,trainers.length),5):Math.min(Math.max(1,trainersAlle.length,st.tgAnz),5);
  const parallelSlots=Math.max(1,basisFelder-weg.length);   // vom Trainer weggelassene Felder
  return {gebunden,trainersAlle,trainers,weg,warmFolge,parallelSlots};
}
/* Wie viele Übungsfelder hat Block si? So viele Auswahlfelder tp-form-<si>-0 … stehen auf der Seite. */
function tpFelderZahl(si){
  const slot=tpSlots[si]; if(!slot||!_tpFelderStand)return 0;
  const art=_tpFeldArt(slot);
  if(art==="frei"||art==="ohne")return 0;
  if(art==="tw"&&tpTwExtern(slot))return 0;   // v959: der Torwarttrainer plant selbst
  if(art==="tw"||art==="einzel")return 1;
  return _tpFelderRechnung(si).parallelSlots;
}
/* Render-Reihenfolge: parallele Blöcke stehen direkt UNTER ihrem Ziel-Slot
   (PO: „zeitlich vor dem Abschluss, aber optisch dahinter eingereiht"). si bleibt der
   echte Array-Index – alle IDs/Handler zeigen weiter auf tpSlots[si]. */
function _tpRenderReihe(){
  const reihe=[];
  tpSlots.forEach((s,i)=>{
    if(tpIstParallel(s))return;
    reihe.push(i);
    tpSlots.forEach((s2,i2)=>{if(tpKannParallel(s2.typ)&&s2.parallelZu===i)reihe.push(i2);});
  });
  tpSlots.forEach((s,i)=>{if(!reihe.includes(i))reihe.push(i);});
  return reihe;
}
/* Welche Torhüter bietet der Torwart-Block si zum Anhaken an? Ausgetragene nicht mehr;
   v865: wer am längsten nicht im Tor war, zuerst. Andere Blöcke bieten keine an. */
function tpTwAngebot(si){
  const slot=tpSlots[si]; if(!slot||_tpFeldArt(slot)!=="tw")return [];
  if(tpTwExtern(slot)){ const da=tpTwDa(); if(da.length)return tpTwSortieren(da); }   // v959: heute da
  return tpTwSortieren(KADER.filter(k=>k.tw&&k.aktiv!==false));
}
/* Individual läuft PARALLEL zu einem Hauptteil (PO) – Alt-Slots ohne Zuordnung bekommen
   automatisch den ersten Hauptteil; die Zeitfenster paralleler Slots kommen vom Ziel.
   Ungültige Ziele (gelöscht, kein Hauptteil, auf sich selbst) zuerst zurücksetzen,
   damit die Auto-Zuordnung darunter greifen kann. v884: ohne Seite – das Zeichnen und
   tpZustandLaden (Öffnen) rufen sie. */
function _tpParallelOrdnen(){
  tpSlots.forEach((s,i)=>{
    if(s.parallelZu==null)return;
    const z=tpSlots[s.parallelZu];
    if(!z||s.parallelZu===i||!tpIstHauptteil(z.typ||"main"))s.parallelZu=null;   // v864: auch parallel zu einer Spiel- oder Übungsform-Stufe (seit v847)
  });
  // Altbestand + neu angelegte Blöcke ohne Ziel: an den ersten Hauptteil hängen (umstellbar
  // über „Läuft parallel zu"). Gilt seit v383 auch für Torwart-Blöcke.
  tpSlots.forEach(s=>{if(tpKannParallel(s.typ)&&s.parallelZu==null){const mi=tpSlots.findIndex(x=>tpIstHauptteil(x.typ));if(mi>=0)s.parallelZu=mi;}});
  // Parallele Bloecke dauern so lange wie ihr Hauptteil – auch im gespeicherten Plan
  tpSlots.forEach(s=>{if(tpIstParallel(s))s.dauer=tpSlots[s.parallelZu].dauer;});
  /* v959: der Montags-Torwartblock läuft neben ALLEN Hauptteilen – ab dem ersten, so lange wie sie zusammen */
  tpSlots.forEach(s=>{ if(s&&s.alle&&tpIstParallel(s)){ const h=tpSlots.map((x,i)=>({x,i})).filter(y=>!tpIstParallel(y.x)&&tpIstHauptteil(y.x.typ)); if(h.length){ s.parallelZu=h[0].i; s.dauer=h.reduce((a,y)=>a+(Number(y.x.dauer)||0),0); } } });
}
function _tpRenderTimelineIntern(){
  /* v621: Pläne mit Durchgängen alter Art (v605–v620: ein Block, Zeit geteilt) werden zur Kette.
     v887: nicht mehr hier (vorher ein setTimeout nach dem Zeichnen) – das macht seit v884 das
     Öffnen (tpZustandLaden), der einzige Weg, auf dem solche Blöcke in tpSlots gelangen. */
  tpSlots.forEach(s=>{ if(s&&s.label){ const l=tpOhneFreiEng(s.label); if(l!==s.label)s.label=l; } });   // v623
  _tpStationGruppe={};   // v571: Zuordnung Station → Gruppe wird beim Zeichnen neu gesetzt
  /* v574: Erst die Einteilung an die Anwesenheit angleichen, dann zeichnen – sonst stünde
     ein Kind am Feld, das abgesagt hat, oder eines fehlte, das gekommen ist. */
  if(typeof tgAnwesenheitAbgleich==="function")tgAbgleichMelden(tgAnwesenheitAbgleich());
  const wrap=document.getElementById("tp-timeline");
  if(!wrap)return;
  /* v883: Die Übungswahl steht im Zustand (TP_ZUSTAND.wahl) und wird nach dem Zeichnen auf die
     Seite projiziert. v886: ebenso Torwart-Haken und Einzelkind (TP_ZUSTAND.tw/kind) – der
     Merk-Weg entfällt. v888: Die Brücke davor ist weg – was nur auf der Seite steht, gilt nicht. */
  if(typeof renderTeamDiagnose==="function")renderTeamDiagnose(); // Phase 7-C: Team-Diagnose oben
  const allForms=tpAllForms();
  let time=0;
  // F5: Stationstimer + G3: Anwesenheits-Prognose (async gefüllt).
  /* PO-Umbau: die lose Button-Reihe ist weg. Oben nur Prognose + die Trainingsgruppen-
     Kachel; Kleingruppen wandert an den Aufwärm-Slot, Blitzturnier an den Abschluss-Slot,
     Trainingsstart + Solo-Timer nach unten zu den Aktionen. */
  let html='<div style="display:flex;justify-content:flex-end;margin-bottom:6px"><span id="tp-prognose"></span></div>'
    +tgKachelHtml()
    +'<div id="ziel-uebungen-hint"></div>';
  _tpParallelOrdnen();   // v884: eine Rechenstelle, auch für tpZustandLaden
  let acc=0; const startsArr=tpSlots.map(s=>{const st0=acc;if(!tpIstParallel(s))acc+=s.dauer;return st0;});
  /* v881: Trainerauswahl und Gruppenzahl, aus denen die Felder entstehen – für tpFelderZahl */
  _tpFelderStand={trainer:tpGetCheckedTrainers(),tgAnz:((typeof tgFor==="function"&&tgFor())||{}).gruppen?.length||0};
  _tpRenderReihe().forEach(si=>{ const slot=tpSlots[si];
    const typ=slot.typ||"main";
    const parallel=tpIstParallel(slot);
    const startMin=parallel?startsArr[slot.parallelZu]:time;
    const endMin=startMin+(parallel?(slot.alle?slot.dauer:tpSlots[slot.parallelZu].dauer):slot.dauer);   // v959
    const noGroups=typ==="warmup"||typ==="abschluss"||typ==="turnier"||typ==="tw";
    /* v595: Zwei Blockarten brauchen gar keine Uebung.

       Das Abschlussspiel ist freies Spiel; das war schon so. Dazu kommt jetzt das
       Strassenfussball-Fenster: Ball raus, Kinder spielen, fertig. Ein leeres Auswahlfeld
       forderte dort zu etwas auf, das dem Sinn des Blocks widerspricht (PO am 21.09.:
       „Das Warmup Strassenfussball-Fenster braucht keine Auswahl an Uebungen").

       Erkannt wird es am Namen des Blocks, den die Vorlage mitbringt - die Vorlagen
       tragen kein eigenes Merkmal dafuer, und eines nachzuruesten hiesse, jede Vorlage
       in Datei UND Datenbank anzufassen, ohne dass es mehr aussagte als der Name. */
    const art=_tpFeldArt(slot);
    const frei=art==="frei";
    const noSelect=art==="ohne"||frei;
    /* v881: Felder, Trainer und weggelassene Felder rechnet _tpFelderRechnung (eine Rechenstelle) */
    const {gebunden,trainersAlle,trainers,weg,warmFolge,parallelSlots}=_tpFelderRechnung(si);
    const felderGruppen=(tpIstHauptteil(typ)&&typeof tgFor==="function"&&tgFor())?tpFelderGruppen(tgFor(),parallelSlots,weg,tpVersatz(si),tpFeldBedarfe(si,parallelSlots)):null;
    const filtered=tpFilteredOpts(typ);
    const formOpts=filtered.map(x=>`<option value="${x.i}">${esc(x.f.name)} (${esc(x.f.dauer)})</option>`).join("");

    /* v605: Griff zum Verschieben (PO: „per Drag and Drop an die richtige Position ziehen").
       Nur an Blöcken der Kette – ein paralleler Block hängt an seinem Hauptteil und wandert
       mit ihm. Der Griff ist ein Knopf: Pfeiltasten verschieben auch ohne Ziehen. */
    const griff=parallel?"":`<button class="tp-griff" aria-label="${esc(tpSlotName(slot.label))} verschieben – ziehen oder Pfeiltasten" title="Ziehen zum Verschieben" onpointerdown="tpZiehStart(event,${si})" onkeydown="tpGriffTaste(event,${si})">≡</button>`;
    html+=`<div class="tp-slot" data-si="${si}"${parallel?"":' data-kette="1"'} style="border-left:3px solid ${slot.farbe};${parallel?"margin-left:14px;":""}">
      <div class="tp-slot-head">
        ${griff}<span class="tp-slot-label">${parallel?tpParallelIcon(typ):""}${esc(tpSlotName(slot.label))}${tpTypMarke(typ)}</span>
        <button class="tp-mehr" onclick="tpBlockMenu(${si},this)" aria-haspopup="menu" aria-expanded="false" aria-label="Mehr zu ${esc(tpSlotName(slot.label))}: verschieben, löschen" title="Verschieben, löschen">⋯</button>
        <span class="tp-slot-time">${startMin}' – ${endMin}'${parallel?(slot.alle?" · neben dem ganzen Hauptteil":` · parallel zu ${tpSlots[slot.parallelZu].label}`):""}</span>
        ${parallel?"":`<span class="tp-dauer"><button class="tp-dauer-k" onclick="tpDauerSchritt(${si},-1)" aria-label="${esc(tpSlotName(slot.label))} 5 Minuten kürzer">−</button>${tpDauerSelect(si,slot)}<button class="tp-dauer-k" onclick="tpDauerSchritt(${si},1)" aria-label="${esc(tpSlotName(slot.label))} 5 Minuten länger">+</button></span>`}
      </div>`;
    if(parallel&&!slot.alle){   // v959: neben dem ganzen Hauptteil steht schon in der Zeitzeile
      const mains=tpSlots.map((s2,i2)=>({s2,i2})).filter(x=>tpIstHauptteil(x.s2.typ));
      html+=`<div class="tp-feld"><label>Läuft parallel zu</label>
        <select onchange="tpSlots[${si}].parallelZu=Number(this.value);tpGeaendert({speichern:'verzoegert'})" style="width:100%;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)">
          ${mains.map(x=>`<option value="${x.i2}"${slot.parallelZu===x.i2?" selected":""}>${x.s2.label}</option>`).join("")}
        </select></div>`;
    }
    if(tpIstHauptteil(typ)&&(slot.dauer||0)>=15){
      html+=tpTipp("Nach ~10 Min. variieren oder steigern – 20 Min. dieselbe Übung überfordert die Aufmerksamkeit von 7–9-Jährigen.");
    }
    if(tpIstHauptteil(typ)&&slot.regel)html+=tpRegelZeile(si,slot);   // v714
    if(tpIstHauptteil(typ)&&(gebunden.size||weg.length)){
      const zusammen=(felderGruppen||[]).filter(f=>f.dazu.length).map(f=>`${f.dazu.join(" + ")} spielt bei ${f.emo} ${f.name.split(" + ")[0]} mit`).join(" · ");
      const grund=gebunden.size?`🧤 ${esc([...gebunden].join(", "))} ${gebunden.size===1?"ist":"sind"} beim Torwart-/Einzeltraining`:"";
      const wegText=weg.length?`✕ ${weg.length} Feld${weg.length===1?"":"er"} weggelassen`:"";
      html+=`<div class="tp-parallel-hinweis" style="font-size:var(--s-klein);color:var(--text2);padding:2px 0 6px">${[grund,wegText].filter(Boolean).join(" · ")} – ${parallelSlots} Feld${parallelSlots===1?"":"er"} statt ${Math.max(1,trainersAlle.length)}${zusammen?" · "+esc(zusammen):""}${weg.length?` <button class="btn btn-sm tp-feld-zurueck" onclick="tpFeldZurueck(${si})" style="margin-left:6px;min-height:44px;font-size:var(--s-klein)">↩ Feld wieder aufnehmen</button>`:""}</div>`;
    }
    /* v570: Die Einheit bringt ihren Feldbedarf mit (`slot.stationen` aus der Vorlage).
       Passen die Stationen nicht auf die Felder, steht das jetzt AM BLOCK – bisher erfuhr
       man es nur vor dem Übernehmen und danach nie wieder, die Station war einfach weg.
       Trägt die Kinderzahl ein weiteres Feld, steht der Weg dorthin daneben; trägt sie es
       nicht, steht der Grund. Ein weggelassenes Feld ist die Entscheidung des Trainers und
       bekommt keinen Hinweis. */
    if(tpIstHauptteil(typ)&&!weg.length&&(Number(slot.stationen)||0)>parallelSlots){
      const soll=Number(slot.stationen), fehlt=soll-parallelSlots;
      const kinder=(typeof _tgPool==="function")?_tgPool().namen.length:0;
      /* v656: Die Gruppenzahl folgt den Trainern – mehr Felder sind Wahl des Trainers. Der
         Knopf rechnet deshalb nur mit der Kinderzahl und sagt, was er kostet. */
      const moeglich=Math.min(soll,Math.max(1,Math.floor(kinder/TG_ZIEL_MIN)));
      const trainerDa=(typeof tpGetCheckedTrainers==="function")?tpGetCheckedTrainers().length:0;
      const ohne=trainerDa>0?moeglich-trainerDa:0;
      const weg2=moeglich>parallelSlots
        ? ` <button class="btn btn-sm" onclick="tgAnzahlSetzen(${moeglich});tgFertig()" style="margin-left:6px;min-height:44px;font-size:var(--s-klein)">👥 ${moeglich} Gruppen bilden${ohne>0?` (${ohne===1?"eine":ohne} ohne Trainer)`:""}</button>`
        : ` Für ein weiteres Feld bräuchte es ${(parallelSlots+1)*TG_ZIEL_MIN} Kinder – ${kinder} sind da, und unter ${TG_ZIEL_MIN} je Gruppe lässt sich keine Spielform spielen.`;
      html+=`<div class="tp-stationen-hinweis" style="font-size:var(--s-klein);color:var(--text2);padding:2px 0 6px;line-height:1.5">ℹ️ ${soll} Felder geplant, nur ${parallelSlots} verfügbar – ${fehlt===1?"ein Feld entfällt":fehlt+" Felder entfallen"}.${weg2}</div>`;
    }
    /* v514: Wer steht in diesem Block an welchem Feld – und der Ringtausch von Hand.
       Sichtbar nur, wenn es überhaupt mehrere Gruppen auf mehreren Feldern gibt. */
    if(tpIstHauptteil(typ)&&felderGruppen&&felderGruppen.length>1){
      const v=tpVersatz(si), eigen=tpSlots[si]&&tpSlots[si].versatz!=null;
      /* v573: mit der Feldstärke – sie kann sich durch den Ausgleich von der Gruppengröße
         unterscheiden, und der Timer zeigt dieselbe Zeile. */
      const wer=felderGruppen.map((f,i)=>`${f.emo||"👥"} ${esc((f.name||"").split(" + ")[0])} (${f.kinder.length}) → Feld ${i+1}`).join(" · ");
      /* v605: Durchgänge – dieselben Übungen, die Gruppen wechseln innerhalb des Blocks. */
      /* v621: Die Zahl ist die Länge der Kette. Ein Durchgang (nicht der Kopf) zeigt statt der
         Wahl, wessen Übungen er spielt. */
      const _kt=_tpKetteVon(si), _istFolge=_kt.length>1&&_kt[0]!==si;
      const nDg=_kt.length, maxDg=Math.min(5,Math.max(2,felderGruppen.length));
      const dgWahl=`<label style="display:inline-flex;align-items:center;gap:6px;font-size:var(--s-klein);font-weight:700;color:var(--text)">🔁 Gruppen wechseln
          <select aria-label="Gruppen wechseln in ${esc(tpSlotName(slot.label))}" onchange="tpDurchgaengeSetzen(${si},this.value)" style="min-height:44px;padding:4px 8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text)">
            ${Array.from({length:maxDg},(_,i)=>i+1).map(n=>`<option value="${n}"${n===nDg?" selected":""}>${n===1?"nie":`${n-1}× (${n} Durchgänge)`}</option>`).join("")}
          </select></label>`;
      if(_istFolge){
        html+=`<div class="tp-durchgang-von" style="font-size:var(--s-klein);line-height:1.5;padding:4px 8px;margin:2px 0 6px;border-left:3px solid var(--fam-training);background:var(--surface2);border-radius:6px">
          🔁 <b>Durchgang ${_kt.indexOf(si)+1} von ${nDg}</b> · Übungen und Trainer wie in „${esc(tpSlotName((tpSlots[_kt[0]]||{}).label||"Hauptteil"))}“, die Gruppen wechseln das Feld. Eine eigene Übung hier ersetzt die übernommene.</div>`;
      }
      {
      html+=`<div class="tp-ringtausch" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:4px 0 6px">
        <span style="font-size:var(--s-klein);color:var(--text2);flex:1 1 140px;min-width:0">⇄ ${wer}${v?` <b>· ${v}× gewechselt</b>`:""}</span>
        <button class="btn btn-sm" onclick="tpVersatzSetzen(${si},1)" title="Alle Gruppen wechseln ein Feld weiter – bei zwei Gruppen ist das der Tausch" style="min-height:44px;font-size:var(--s-klein)">⇄ einmal wechseln</button>
        ${eigen?`<button class="btn btn-sm" onclick="tpVersatzZurueck(${si})" title="Wieder der Reihe nach – so wie es sich aus der Reihenfolge der Blöcke ergibt" style="min-height:44px;font-size:var(--s-klein)">↩ automatisch</button>`:""}
        ${_istFolge?"":dgWahl}
      </div>`;
      }
    }
    if(typ==="warmup"){
      html+=tpTipp("Ankommensspiel wählen: ab dem ERSTEN Kind spielbar, Nachzügler docken einfach an – kein Warten, kein Laufen ohne Ball.");
    }
    if(frei){
      /* Kein Auswahlfeld und auch kein Turnier-Knopf: Strassenfussball heisst, dass die
         Kinder selbst entscheiden, was gespielt wird. Der Tipp darueber steht schon. */
      html+=`<div style="font-size:var(--s-klein);color:var(--text2);padding:4px 0;line-height:1.5">Freies Spiel ohne Anleitung – die Kinder entscheiden selbst, was und mit wem sie spielen. Du stellst nur Tore und Bälle hin.</div>`;
    }else if(noSelect){
      // PO-Wunsch: das Abschlussspiel kann direkt als Blitzturnier laufen – die Slot-Dauer
      // wird zum Zeitbudget (auch 2 gegen 2 ohne Torwart mit bis zu 6 Teams).
      html+=`<div style="font-size:var(--s-klein);color:var(--text2);padding:4px 0">Freies Spiel – Standard: 3 gegen 3 auf 4 Minitore (FUNiño), ohne Torwart</div>
        ${typ==="abschluss"?`<div class="tp-abschluss-teams"></div>`:""}
        <button class="btn btn-sm" style="margin-top:4px" onclick="blitzOpen(${Number(slot.dauer)||15})" title="Trainingsturnier mit dieser Slot-Dauer als Zeitbudget – vorab planbar, wird zum Termin gespeichert">🏆 Als Trainingsturnier spielen (${slot.dauer} Min.)</button>`;
    } else if(art==="tw"&&tpTwExtern(slot)){   // v959
      const twPlayers=tpTwAngebot(si);
      html+=`<div class="tp-tw-extern" style="margin-top:6px">
        <div style="font-size:var(--s-klein);color:var(--text2);font-weight:600;margin-bottom:4px">Torhüter heute</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">
          ${twPlayers.map(k=>`<label class="tp-check"><input type="checkbox" value="${esc(k.name)}" class="tp-tw-player" data-slot="${si}" onchange="tpTwSetzen(Number(this.dataset.slot),this.value,this.checked);tpGeaendert({zeichnen:false,speichern:'verzoegert'})"> ${esc(k.name)}</label>`).join("")||'<span style="color:var(--text2)">Keiner der Torhüter kommt heute.</span>'}
        </div>
        <div class="tp-feld"><label for="tp-tw-extern-${si}">Torwarttrainer</label>
          <input type="text" id="tp-tw-extern-${si}" class="tp-tw-extern-name" value="${esc(slot.extern||"")}" maxlength="40" placeholder="Vorname" autocomplete="off" onchange="tpSlots[${si}].extern=this.value.trim();_tpTwExternName=tpSlots[${si}].extern;tpGeaendert({zeichnen:false,speichern:'verzoegert'})" style="width:100%;min-height:44px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font:inherit;background:var(--surface);color:var(--text)">
        </div>
        <div class="tp-tw-extern-hin" style="font-size:var(--s-klein);color:var(--text2);line-height:1.45">Keine Übung nötig – der Torwarttrainer plant selbst. Läuft neben dem ganzen Hauptteil; die Torhüter sind dort in keiner Gruppe und spielen das Abschlussspiel wieder mit.</div>
      </div>`;
    } else if(art==="tw"){
      const twPlayers=tpTwAngebot(si);   // ausgetragene Torhueter nicht mehr anbieten; v865: wer am längsten nicht im Tor war, zuerst
      html+=`<div style="margin-top:6px">
        <div style="font-size:var(--s-klein);color:var(--text2);font-weight:600;margin-bottom:4px">Torwart-Spieler</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">
          ${twPlayers.map(k=>`<label class="tp-check"><input type="checkbox" value="${esc(k.name)}" class="tp-tw-player" data-slot="${si}" onchange="tpTwSetzen(Number(this.dataset.slot),this.value,this.checked);tpGeaendert({zeichnen:false,speichern:'verzoegert'})" checked><span>${k.name}${k.twPrio===1?" ⭐":""}<span style="color:var(--text2);font-size:var(--s-klein)">${esc(tpTwZusatz(k.name))}</span></span></label>`).join("")}
        </div>
        <div class="tp-feld"><label for="tp-form-${si}-0">Übung</label>
          <div class="tp-feld-zeile">
            <select class="tp-form-sel" id="tp-form-${si}-0" onchange="tpOnSelectChange(this)" style="display:none">
              <option value="">— Übung wählen —</option>${formOpts}
            </select>
            <button class="tp-pick" id="tp-form-${si}-0-pick" onclick="tpPickerOpen('tp-form-${si}-0')">— Übung wählen —</button>
            <button class="tp-info" onclick="tpShowExFromSel('tp-form-${si}-0')" aria-label="Übung ansehen" title="Übung ansehen">ℹ️</button>
          </div>
        </div>
        <div class="tp-feld"><label>Trainer</label>${tpCoachSelect(`tp-form-${si}-0`)}</div>
        <div id="tp-form-${si}-0-hist"></div>
      </div>`;
    } else if(art==="einzel"){
      /* v977 (Charles 26.11.): mehrere Kinder per Häkchen – oder „Alle rollierend“: niemand fehlt im Hauptteil,
         der Trainer holt sich alle paar Minuten zwei heraus und gibt die anderen zurück. */
      const kids=KADER.filter(k=>k.aktiv!==false);
      html+=`<div class="tp-ind-wer" data-slot="${si}">
        <div style="font-size:var(--s-klein);color:var(--text2);font-weight:600;margin-bottom:4px" id="tp-ind-wer-${si}">Wer?</div>
        <div class="seg-ctrl tp-ind-modus" role="group" aria-labelledby="tp-ind-wer-${si}" style="margin-bottom:8px">
          <button type="button" class="seg-btn active" data-roll="0" aria-pressed="true" onclick="tpRollSetzen(${si},null);tpGeaendert({speichern:'verzoegert'})">✓ Ausgewählte</button>
          <button type="button" class="seg-btn" data-roll="1" aria-pressed="false" onclick="tpRollSetzen(${si},{});tpGeaendert({speichern:'verzoegert'})">🔄 Alle rollierend</button>
        </div>
        <div class="tp-ind-auswahl">
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">
            ${kids.map(k=>`<label class="tp-check"><input type="checkbox" value="${esc(k.name)}" class="tp-ind-player" data-slot="${si}" onchange="tpKindSetzen(Number(this.dataset.slot),this.value,this.checked);tpIndPlayerChange(${si});tpGeaendert({zeichnen:false,speichern:'verzoegert'})"><span>${esc(k.name)}</span></label>`).join("")||`<span style="font-size:var(--s-klein);color:var(--text2)">Noch keine Kinder im Kader.</span>`}
          </div>
        </div>
        <div class="tp-ind-roll" hidden>
          <div style="display:grid;grid-template-columns:auto 84px auto;gap:8px 10px;align-items:center;font-size:var(--s-text)">
            <label for="tp-ind-n-${si}">Gleichzeitig</label>
            <select id="tp-ind-n-${si}" class="tp-ind-n" style="min-height:44px;width:84px" onchange="tpRollSetzen(${si},{n:this.value});tpIndPlayerChange(${si});tpGeaendert({zeichnen:false,speichern:'verzoegert'})">${TP_ROLL_N.map(n=>`<option value="${n}">${n}</option>`).join("")}</select>
            <span>Kinder</span>
            <label for="tp-ind-takt-${si}">Wechsel alle</label>
            <select id="tp-ind-takt-${si}" class="tp-ind-takt" style="min-height:44px;width:84px" onchange="tpRollSetzen(${si},{takt:this.value});tpIndPlayerChange(${si});tpGeaendert({zeichnen:false,speichern:'verzoegert'})">${TP_ROLL_TAKT.map(n=>`<option value="${n}">${n}</option>`).join("")}</select>
            <span>Min.</span>
          </div>
          <div class="tp-ind-roll-hinweis" style="font-size:var(--s-klein);color:var(--text2);background:var(--surface2);border-radius:10px;padding:8px 10px;margin-top:8px"></div>
        </div>
      </div>
      <div id="tp-ind-reco-${si}" style="margin-bottom:8px"></div>
      <div class="tp-feld"><label for="tp-form-${si}-0">Übung</label>
        <div class="tp-feld-zeile">
          <select class="tp-form-sel" id="tp-form-${si}-0" onchange="tpOnSelectChange(this)" style="display:none">
            <option value="">— Übung wählen —</option>${formOpts}
          </select>
          <button class="tp-pick" id="tp-form-${si}-0-pick" onclick="tpPickerOpen('tp-form-${si}-0')">— Übung wählen —</button>
          <button class="tp-info" onclick="tpShowExFromSel('tp-form-${si}-0')" aria-label="Übung ansehen" title="Übung ansehen">ℹ️</button>
        </div>
      </div>
      <div class="tp-feld"><label>Trainer</label>${tpCoachSelect(`tp-form-${si}-0`)}</div>
      <div id="tp-form-${si}-0-hist"></div>`;
    } else {
      const tg=(typeof tgFor==="function")?tgFor():null; // Trainingsgruppen: Namen + Trainer je Gruppe
      const nFelder=tpFelderZahl(si);
      for(let p=0;p<nFelder;p++){
        const selId=`tp-form-${si}-${p}`;
        const tgg=(!noGroups)?(felderGruppen?felderGruppen[p]:(tg&&tg.gruppen?tg.gruppen[p]:null)):null;
        if(tpCoaches[selId]&&gebunden.has(tpCoaches[selId]))delete tpCoaches[selId]; // steht jetzt am Torwart-/Einzelblock
        const vorschlag=(tgg&&tgg.trainer&&!gebunden.has(tgg.trainer))?tgg.trainer:trainers[p];
        if(!tpCoaches[selId]&&!noGroups&&vorschlag)tpCoaches[selId]=vorschlag; // Station dem Gruppen-Trainer zuweisen
        const isMain=tpIstHauptteil(typ);
        /* v571: Wer steht hier, und wie viele sind es? Der Feldtext samt der Anpassung für
           genau diese Gruppengröße wird nachträglich gefüllt (tpGruppeHinweis) – die
           gewählte Übung steht erst nach dem Neuzeichnen im Select. */
        if(isMain)_tpStationGruppe[selId]={n:(tgg&&Array.isArray(tgg.kinder))?tgg.kinder.length:0,si,p,kinder:(tgg&&Array.isArray(tgg.kinder))?tgg.kinder.slice():[]};   // v720: Kinder für den Torwart-Hinweis
        // Eine Karte je Station. Frueher stand hier eine einzige Zeile, die am Handy in
        // fuenf Elemente umbrach – man sah nicht mehr, welches Feld zu welcher Gruppe gehoert.
        // Der Trainername stand doppelt: einmal als Etikett, einmal im (funktionslosen) Dropdown.
        /* v621: Stationen einer Kette zeigen die Reihenfolge der Gruppen über alle Durchgänge. */
        const _kSt=isMain?_tpKetteVon(si):[si], dgN=_kSt.length, _v0=tpVersatz(_kSt[0]);
        const folgeGr=(dgN>1&&tgg)?Array.from({length:dgN},(_,d)=>{const fg=tpFelderGruppen(tgFor(),parallelSlots,weg,_v0+d,tpFeldBedarfe(si,parallelSlots))[p];return fg?`${fg.emo||"👥"} ${esc((fg.name||"").split(" + ")[0])}`:"";}).filter(Boolean).join(" → "):"";
        const warmTitel=p===0?"Alle Kinder":`Alle Kinder · danach (${p+1}.)`;
        html+=`<div class="tp-station">
          <div class="tp-station-head">
            <span class="tp-station-nr">${noGroups?"👥":(folgeGr?p+1:(tgg?tgg.emo:p+1))}</span>
            <span class="tp-station-titel">${noGroups?warmTitel:(folgeGr?`Feld ${p+1}<br><span style="font-weight:400;font-size:var(--s-klein);color:var(--text2)">${folgeGr}</span>`:(tgg?`${tgg.name} (${tgg.kinder.length})`:`Gruppe ${p+1}`))}</span>
            ${(typ==="warmup"&&p>0&&p===parallelSlots-1)?`<button class="tp-remove" onclick="tpWarmMinus(${si})" aria-label="Diese Aufwärm-Übung entfernen" title="Diese Aufwärm-Übung entfernen"><i class="ti ti-x"></i></button>`:""}
            ${noGroups?"":tpCoachSelect(selId,gebunden,isMain&&parallelSlots>1)}
          </div>`;
        /* v573: Wer für diesen einen Block das Feld wechselt, steht namentlich da – sonst
           sucht der Trainer am Platz ein Kind, das zwei Felder weiter spielt. Die gespeicherte
           Gruppe des Kindes ändert sich dabei nicht. */
        if(isMain&&tgg){
          const lg=Array.isArray(tgg.geliehen)?tgg.geliehen:[], ab=Array.isArray(tgg.abgegeben)?tgg.abgegeben:[];
          const kurz=x=>String(x||"").split(" + ")[0];
          const zeilen=[];
          if(lg.length)zeilen.push(`↪ Dazu für diesen Block: ${lg.map(x=>`${esc(x.kind)} (${x.emo||"👥"} ${esc(kurz(x.von))})`).join(", ")}`);
          if(ab.length)zeilen.push(`↩ ${ab.map(x=>`${esc(x.kind)} spielt an Feld ${x.feld}`).join(", ")}`);
          if(zeilen.length)html+=`<div class="tp-leih" style="font-size:var(--s-klein);color:var(--text2);padding:0 0 4px;line-height:1.5">${zeilen.join(" · ")}</div>`;
        }

        // Kategorie-Dropdown entfällt – der Übungs-Picker gruppiert selbst (PO: keine Ellenlisten)
        html+=`<div class="tp-feld"><label for="${selId}">Übung</label>
            <div class="tp-feld-zeile">
              <select class="tp-form-sel" id="${selId}" onchange="tpOnSelectChange(this)" style="display:none">
                <option value="">— Übung wählen —</option>${formOpts}
              </select>
              <button class="tp-pick" id="${selId}-pick" onclick="tpPickerOpen('${selId}')">— Übung wählen —</button>
              <button class="tp-info" onclick="tpShowExFromSel('${selId}')" aria-label="Übung ansehen" title="Übung ansehen">ℹ️</button>
            </div>
          </div>
          <div id="${selId}-grp"></div>
          <div id="${selId}-betr"></div>
          <div id="${selId}-hist"></div>
        </div>`;
      }
      // PO: Kleingruppen erscheinen NUR, wenn die gewählte Aufwärm-Übung sie braucht
      // (z. B. Schattenläufer = paarweise; Hai & Fische = alle zusammen → kein Button)
      if(typ==="warmup"){
        html+=`<div id="tp-kg-${si}"></div>`;
        if(warmFolge<4)html+=`<button class="btn tp-plus" onclick="tpWarmPlus(${si})" style="width:100%;min-height:44px;margin-top:6px;justify-content:center;font-size:var(--s-text)">＋ Übung im Aufwärmen</button>`;
      }
    }
    html+='</div>';
    if(!parallel)time+=slot.dauer; // parallele Blöcke (Torwart/Individual) zählen nicht doppelt
  });
  const zielDauer=parseInt(document.getElementById("tp-dauer")?.value)||TP_TERMIN_MIN||75;   // v868: ohne Auswahl die Länge des Termins // H3 (Wert VOR dem Neuzeichnen gelesen)
  const passt=time<=zielDauer;
  /* Gewarnt wurde bisher nur nach oben. Loescht man eine Phase, sinkt „Gesamt" still –
     25 unverplante Minuten sahen genauso aus wie ein perfekt gefuellter Plan. */
  const frei=zielDauer-time;
  // Ziel-Dauer wohnt jetzt HIER statt als eigene „Zeitplan"-Zeile im Kopf (PO: schlanker)
  /* v690: Hier stand „Spielform-Anteil: 29 %“ (aus den gewählten Übungen geschätzt), in Schritt 5
     „Spielform: 40 Minuten“ (aus der Art der Blöcke) – zwei Zahlen für dieselbe Frage, die sich
     widersprachen. Es gilt nur noch die Minutenzahl in Schritt 5, dort mit ihrem Anteil. */
  html+=`<div style="display:flex;justify-content:flex-end;align-items:center;gap:6px;font-size:var(--s-text);font-weight:${passt?"600":"800"};color:${passt?"var(--text2)":"#dc2626"};margin-top:6px">Gesamt: ${time} von
    <select id="tp-dauer" onchange="tpGeaendert({speichern:'verzoegert'})" style="font-size:var(--s-text);min-height:44px;padding:4px 8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;background:var(--surface);color:var(--text)">${[...new Set([60,75,90].concat(TP_TERMIN_MIN?[TP_TERMIN_MIN]:[]))].sort((x,y)=>x-y).map(d=>`<option value="${d}"${zielDauer===d?" selected":""}>${d}</option>`).join("")}</select>
    Min.${passt?tpPufferText(frei):" – zu lang!"}</div>`;
  wrap.innerHTML=html;
  // v883: Übungswahl aus dem Zustand auf die neuen Auswahlfelder (Wert, Marken, Picker-Knopf, Historie)
  _tpWahlBereinigen();
  _tpKetteNachziehen();   // v621: Durchgänge erben die Übungen ihres Kopfes
  _tpWahlAufSeite(true);
  _tpTwKindAufSeite();   // v886: Torwart-Haken und Einzelkind aus dem Zustand
  tpPrognoseLoad(); // G3: erwartete Kinderzahl fürs gewählte Datum
  if(typeof zielUebungenHint==="function")zielUebungenHint(); // B: Übungen zu offenen Entwicklungszielen
  if(typeof tlCheck==="function")tlCheck(); // laufender Trainingsstart? → Bereit-Fenster
  if(typeof tgSync==="function")tgSync();  // Trainingsgruppen vom Server (re-rendert bei Änderung einmal)
  if(typeof tpKgHintAll==="function")tpKgHintAll(); // Kleingruppen-Bedarf initial prüfen
  if(typeof tpNettoRender==="function")tpNettoRender(); // Paket 3: Nettospielzeit + Wochenstand
  tpGruppeHinweisAll();   // v571: Feldtext und Gruppengröße je Station (braucht die gesetzten Selects)
  _tpAbschlussNachladen(0);   // v792: Spielform und Teams im Abschlussspiel-Block (Welle 2, deshalb mit Warten)
  Object.keys(_tpStationGruppe).forEach(id=>tpBetreuungHinweis(id));   // v631: Feld ohne Trainer braucht eine Übung, die allein läuft
  try{ tpDetailWege(); }catch(e){}   // v952
}
/* G3 → v605: Wie viele Kinder sind dabei? – PO: „Die Angabe Kinder erwartet ist wenig
   zielführend. Wichtiger wäre, wie viele tatsächlich zugesagt haben bzw. in der Anwesenheit
   stehen." Die Zahl kommt jetzt aus derselben Quelle wie die Trainingsgruppen (_tgPool),
   damit Chip und Gruppen nie verschiedene Kinder zählen. Keine Schätzung mehr: Die alte
   Prognose fand ohnehin nie eine Zusage (sie suchte k.id, im Speicher heißt es _id). */
async function tpPrognoseLoad(){
  const el=document.getElementById("tp-prognose"); if(!el)return;
  if(typeof pauseLoad==="function")await pauseLoad(); // C: Pausen berücksichtigen
  const pool=(typeof _tgPool==="function")?_tgPool():null;
  if(!pool){el.innerHTML="";return;}
  const n=pool.namen.length, fehlen=Math.max(0,pool.basis-n);
  let text, quelle;
  if(pool.quelle==="anwesenheit"){ text=`${n} dabei · ${fehlen} fehlen`; quelle="Anwesenheit"+(pool.abgesagt?`, ${pool.abgesagt} später abgesagt`:""); }
  else { text=`${n} dabei`+(pool.abgesagt?` · ${pool.abgesagt} abgesagt`:""); quelle="alle außer Absagen, Anwesenheit noch offen"+(pool.zugesagt?` · ${pool.zugesagt} ausdrücklich zugesagt`:""); }
  el.innerHTML=`<span style="display:inline-flex;align-items:center;gap:6px;font-size:var(--s-text);font-weight:700;background:var(--surface2);border:var(--border);border-radius:20px;padding:4px 12px">👥 ${text} <span style="font-weight:400;color:var(--text2)">(${quelle})</span></span>`;
}

/* v608: Hand schlägt Vorlage (Regel aus v535: sobald der Trainer ein Feld ändert, wird der
   Plan Feld für Feld gespeichert). Die Marken fallen deshalb überall weg; jedes Feld steht
   ab dann mit Block und Feld im Plan und braucht sie nicht mehr.
   v883: tpOnSelectChange ist der Weg Auswahlfeld → Zustand (das change-Ereignis des versteckten
   Auswahlfelds selbst; v888: der einzige, seit die Übergangsbrücke weg ist); beim Öffnen eines Plans ohne „hand“: die Marken des Feldes bleiben.
   v884 · 4.8 Schritt 5: Alle anderen Schreibstellen (Picker, Tausch, Empfehlung, „In den Plan“,
   Training füllen) wählen über tpWahlWaehlen – derselbe Weg, ohne das Auswahlfeld zu lesen oder
   zu beschreiben: der Zustand ändert sich, die Seite folgt über die Projektion. */
function tpOnSelectChange(sel){
  if(sel){
    const d=sel.dataset;
    tpWahlSetzen(sel.id,sel.value,{station:d.station,alle:d.alle,erbt:d.erbt,hand:!_tpRestoring});
  }
  _tpWahlFolgen(sel.id);
}
function tpWahlWaehlen(selId,i){
  const w=TP_ZUSTAND.wahl[selId]||{};
  tpWahlSetzen(selId,i,{station:w.station,alle:w.alle,erbt:w.erbt,hand:!_tpRestoring});
  _tpWahlFolgen(selId);
}
/* Was einer Wahl folgt: Durchgänge erben, Seite projizieren, Hinweise, verzögert speichern. */
function _tpWahlFolgen(selId){
  if(typeof _tpKetteNachziehen==="function")_tpKetteNachziehen();
  _tpWahlAufSeite(false);
  const histDiv=document.getElementById(selId+"-hist"), idx=tpWahlIdx(selId);
  if(histDiv&&idx!=null) histDiv.innerHTML=tpExerciseHistoryHtml(idx);
  else if(histDiv) histDiv.innerHTML="";
  if(typeof tpPickSync==="function")tpPickSync(selId); // sichtbaren Auswahl-Button nachziehen
  if(typeof tpKgHintAll==="function")tpKgHintAll();     // Kleingruppen-Bedarf der Aufwärm-Übung
  if(typeof tpGruppeHinweis==="function")tpGruppeHinweis(selId); // v571: Feldtext/Größe der neuen Übung
  if(typeof tpBetreuungHinweis==="function")tpBetreuungHinweis(selId); // v631: Feld ohne Trainer?
  tpGeaendert({zeichnen:false,speichern:"verzoegert"}); // v887: Materialzeile sofort; Plan am Datum festhalten -> "Einheit bewerten" kennt ihn spaeter
}
/* Braucht eine Übung Kleingruppen? Text-Analyse über Name/Kurz/Ablauf – erkennt auch
   künftige und KI-Übungen. „Gruppenbildung im Spiel" (Atomspiel) zählt bewusst nicht. */
function _kgBedarf(f){
  if(!f)return null;
  const txt=((f.name||"")+" "+(f.kurz||"")+" "+(f.ablauf||"")).toLowerCase();
  if(/paarweise|zu zweit|partnerübung|partner-übung|2er[- ]?(paar|team|gruppe)/.test(txt))return 2;
  if(/zu dritt|dreiergruppe|3er[- ]?(team|gruppe)/.test(txt))return 3;
  if(/zu viert|vierergruppe|4er[- ]?(team|gruppe)/.test(txt))return 4;
  return null;
}
/* Braucht die Übung Sonder-ROLLEN (Haie, Fänger, Diebe)? Die werden zu Beginn bestimmt. */
function _kgRolle(f){
  if(!f)return null;
  const txt=((f.name||"")+" "+(f.kurz||"")+" "+(f.ablauf||"")).toLowerCase();
  if(/\bhai/.test(txt))return {lbl:"Haie",emo:"🦈"};
  if(/fänger|fangspiel/.test(txt))return {lbl:"Fänger",emo:"🏃"};
  if(/\bdieb/.test(txt))return {lbl:"Diebe",emo:"🕵️"};
  return null;
}
/* Spielform vs. Übungsform (FA: 70 % "ball rolling time", DFB: kleine Spielformen als
   Schlüssel): grobe Text-Heuristik über die gewählten Übungen – die Quote unten im Plan
   zeigt dem Trainer, ob die Einheit genug ECHTES Spielen enthält (Ziel: ≥ 50 %). */
function _istSpielform(f){
  if(!f)return false;
  const kat=f.kat||"", t=((f.name||"")+" "+(f.kurz||"")+" "+(f.ablauf||"")).toLowerCase();
  // Kategorien mit eingebautem Gegner + Ziel sind per Definition Spielformen
  if(kat==="spass"||kat==="raute"||kat==="pressing")return true;
  // Solo-/TW-Arbeit nur, wenn wirklich ein Duell beschrieben ist (1gg1 ja, 1gg0 nein)
  if(kat==="individual"||kat==="torwart")return /\d\s*(gg|gegen)\s*[1-9]/.test(t);
  // Aufwaermen: Fang-/Abwurfspiele haben Gegner + Entscheidungen, Laufschule nicht
  if(kat==="aufwaermen")return /fangspiel|fänger|hai|dieb|zombie|abwurf/.test(t);
  return /\d\s*(gg|gegen)\s*[1-9]|funino|turnier|wettbewerb|staffel|duell|zielspiel/.test(t);
}

function tpSpielformQuote(){
  let spiel=0,gesamt=0;
  /* v883: Wahl aus dem Zustand, Felder aus dem Modell (die Summe hängt nicht an der Reihenfolge) */
  tpSlots.flatMap((s,si)=>tpWahlFelder(si)).forEach(id=>{
    const i=tpWahlIdx(id); if(i==null)return;
    const f=tpAllForms()[i];
    // Dauer des zugehörigen Slots grob über tpSlots ermitteln
    const m=id.match(/^tp-form-(\d+)-/);
    const d=m&&tpSlots[Number(m[1])]?(tpSlots[Number(m[1])].dauer||0):10;
    gesamt+=d;
    /* Paket 3: Wo der Trainer den Block ausdrücklich als Spielform oder Übungsform
       angelegt hat, gilt SEINE Angabe – nicht die Schätzung aus dem Übungstext.
       Sonst stünde hier ein geratener Prozentsatz neben einer erklärten Minutenzahl,
       und beide könnten sich widersprechen. Nur wo nichts erklärt ist (Typ „main",
       Bestand), schätzt _istSpielform weiter wie bisher. */
    const slotTyp=m&&tpSlots[Number(m[1])]?(tpSlots[Number(m[1])].typ||"main"):"main";
    const erklaert=(slotTyp==="spielform"||slotTyp==="uebungsform");
    if(erklaert?slotTyp==="spielform":_istSpielform(f))spiel+=d;
  });
  // Abschluss zählt immer als Spiel (freies Spiel), auch ohne gewählte Übung
  tpSlots.forEach(sl=>{if((sl.typ||"main")==="abschluss"||sl.typ==="turnier"){const belegt=tpWahlIdx(`tp-form-${tpSlots.indexOf(sl)}-0`)!=null;if(!belegt){gesamt+=sl.dauer||0;spiel+=sl.dauer||0;}}});
  if(!gesamt)return null;
  return Math.round(spiel/gesamt*100);
}
function tpSfqRender(){
  const el=document.getElementById("tp-sfq"); if(!el)return;   // v690: ohne Ziel – die Zahl steht in tpNettoRender
  const q=tpSpielformQuote();
  if(q==null){el.innerHTML="";return;}
  const gut=q>=50;
  el.innerHTML=`⚽ Spielform-Anteil: <b style="color:${gut?"#16a34a":"#b45309"}">${q}%</b>${gut?"":" – DFB/FIFA empfehlen ≥ 50% echtes Spielen (Tore + Gegner + Entscheidungen)"}`;
}
/* ═══ Nettospielzeit: Einheit und Woche (Paket 3) ══════════════════════════════
   Die Trainingsphilosophie Deutschland nennt für U8 bis U16 mindestens 48 Minuten
   Nettospielzeit PRO WOCHE. Unsere Einheiten haben 75 Minuten brutto und netto 35 bis
   40 – zwei Einheiten je Woche erfüllen den Richtwert mit Reserve, eine allein nicht.
   Deshalb steht hier bewusst KEINE Sollvorgabe je Einheit: die Zahl der Einheit
   informiert, geurteilt wird nur über die Woche.

   Und auch dort nur leise: kein Rot, kein Ausrufezeichen, kein Lob, wenn es reicht.
   Dasselbe Muster wie der Lückenhinweis im Tagebuch – eine Erinnerung, keine Warnung. */
const TP_NETTO_STANDARD=48;
function tpNettoRichtwert(){
  const w=Number(window._nettoRichtwert);
  return (isFinite(w)&&w>0)?w:TP_NETTO_STANDARD;
}
// Montag bis Sonntag der Woche, in der das Datum liegt (ISO-Woche, Montag zuerst).
function tpWocheSpanne(datum){
  const d=new Date(datum+"T00:00:00");
  if(isNaN(d))return null;
  const tag=(d.getDay()+6)%7;                 // Montag = 0
  const mo=new Date(d); mo.setDate(d.getDate()-tag);
  const so=new Date(mo); so.setDate(mo.getDate()+6);
  const iso=x=>isoLokal(x);   // v707: Ortszeit – vorher lief die Woche Sonntag bis Samstag
  return {von:iso(mo), bis:iso(so)};
}
/* Die Woche zählt die GESPEICHERTEN Einheiten, für den gerade offenen Tag aber den
   Stand auf dem Bildschirm – sonst zeigte die Zeile eine Zahl, die der Trainer
   gerade veraendert und noch nicht wiedererkennt. */
async function tpWocheNetto(datum){
  const sp=tpWocheSpanne(datum); if(!sp)return null;
  let fremd=0;
  if(sbToken()){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=gte.${sp.von}&datum=lte.${sp.bis}&select=datum,slots`,{headers:sbAuthHeaders()});
      if(r.ok){
        (await r.json()||[]).forEach(row=>{
          if(!row||row.datum===datum)return;    // der offene Tag kommt vom Bildschirm
          fremd+=tpNettoMinuten(row.slots||[]);
        });
      }
    }catch(e){}                                  // ohne Netz nur die offene Einheit
  }
  return fremd+tpNettoMinuten(tpSlots);
}
async function tpNettoRender(){
  const el=document.getElementById("tp-netto"); if(!el)return;
  const datum=document.getElementById("tp-date")?.value||"";
  const netto=tpNettoMinuten(tpSlots);
  const ziel=tpNettoRichtwert();
  const zeile=(inhalt)=>`<div style="font-size:var(--s-text);color:var(--text2);line-height:1.5">${inhalt}</div>`;
  /* v690: eine Zahl für die Spielform – Minuten und ihr Anteil an der Einheit. Unter der Hälfte
     steht der Hinweis auf die DFB-Empfehlung dabei, als Satz, nicht nur als Farbe. */
  const gesamt=tpGesamtMinuten();
  const anteil=gesamt?Math.round(netto/gesamt*100):null;
  const wenig=anteil!=null&&anteil<50;
  const kern=`⚽ Spielform: <b style="color:var(--text)">${netto} von ${gesamt} Minuten</b>${anteil!=null?` (${anteil} %)`:""}`
    +(wenig?`<br><span style="color:var(--amber);font-weight:700">Weniger als die Hälfte – der DFB empfiehlt mindestens 50 % echtes Spielen.</span>`:"");
  el.innerHTML=zeile(kern);
  if(!datum)return;
  const woche=await tpWocheNetto(datum);
  if(woche==null)return;
  // Reicht die Woche, bleibt es bei der Zahl der Einheit – kein Lob (Vorgabe des Pakets).
  const knopf=`<button class="btn btn-link" onclick="tpRichtwertAendern()" title="Richtwert ändern" style="font-size:var(--s-klein)">Richtwert ${ziel} ändern</button>`;
  if(woche<ziel){
    el.innerHTML=zeile(kern)
      +zeile(`Diese Woche ${woche} von ${ziel} Minuten Spielform. ${knopf}`);
  }else{
    el.innerHTML=zeile(kern)+zeile(`Diese Woche ${woche} Minuten Spielform. ${knopf}`);
  }
}
/* Abnahme 6: der Richtwert ist änderbar, ohne dass jemand Code anfasst. Er wird dort
   gepflegt, wo er wirkt – ein eigener Einstellungsbildschirm auf Vorrat wäre ein
   Bildschirm mehr, den niemand findet. */
async function tpRichtwertAendern(){
  if(!sbToken()){toast("Bitte als Trainer anmelden","err");return;}
  const jetzt=tpNettoRichtwert();
  const ein=await frageText({emoji:"⏱️",titel:"Richtwert Spielform-Minuten je Woche",sub:"Trainingsphilosophie Deutschland: 48 für U8 bis U16, ab U17 sind es 32.",wert:String(jetzt),einzeilig:true,zahl:true,markieren:true,ja:"Übernehmen"});   // v874: eigenes Fenster statt Systemdialog
  if(ein==null)return;
  const wert=Math.round(Number(String(ein).replace(",","."))); 
  if(!isFinite(wert)||wert<1||wert>600){toast("Bitte eine Zahl zwischen 1 und 600","err");return;}
  window._nettoRichtwert=wert;
  tpNettoRender();
  try{
    if(window._uebungMetaId==null)await uebungMetaLoad();
    if(window._uebungMetaId!=null){
      const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.${window._uebungMetaId}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({netto_richtwert:wert})});
      if(r.ok){toast("Richtwert gespeichert ✓");return;}
      toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");
    }
  }catch(e){toast("Kein Netz – Richtwert nur auf diesem Gerät","err");}
}
function tpKgHintAll(){
  document.querySelectorAll("[id^='tp-kg-']").forEach(slotEl=>{
    const si=slotEl.id.split("-")[2];
    const i0=tpWahlIdx(`tp-form-${si}-0`);   // v883: aus dem Zustand
    const f=i0!=null?tpAllForms()[i0]:null;
    const gr=_kgBedarf(f), rolle=_kgRolle(f);
    let html="";
    if(gr)html+=`<button class="btn btn-sm" style="margin-top:6px" onclick="_kgGroesse=${gr};kleingruppenOpen()">👥 ${gr}er-Gruppen auslosen – „${esc(f.name)}“ braucht sie</button>`;
    if(rolle)html+=`<button class="btn btn-sm" style="margin-top:6px" onclick="rolleLosOpen('${rolle.lbl}','${rolle.emo}')">${rolle.emo} ${rolle.lbl} auslosen (1–2) – zu Beginn bestimmen</button>`;
    slotEl.innerHTML=html;
  });
  tpSfqRender();
}
/* Rollen-Auslosung (z. B. 1–2 Haie bei „Hai & Fische“): zufällig aus den Anwesenden,
   Ergebnis groß zum Hochhalten, Neu-losen jederzeit. */
let _rolleAnzahl=2;
function rolleLosOpen(lbl,emo){
  document.getElementById("rolle-modal")?.remove();
  const m=document.createElement("div");m.id="rolle-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label",lbl+" auslosen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("rolle-modal",emo,lbl+" auslosen","Wer startet in der Rolle? Zufällig aus den Anwesenden","#16a34a")}
    <div id="rolle-chips" style="display:flex;gap:8px;margin-bottom:10px"></div>
    <button class="btn btn-p" style="width:100%;min-height:52px" onclick="rolleLos('${lbl}','${emo}')">🎲 Auslosen</button>
    <div id="rolle-result" style="margin-top:10px"></div>
  </div>`;
  document.body.appendChild(m);
  _rolleChips(lbl,emo);
}
function _rolleChips(lbl,emo){
  const el=document.getElementById("rolle-chips"); if(!el)return;
  el.innerHTML=[1,2].map(n=>`<button onclick="_rolleAnzahl=${n};_rolleChips('${lbl}','${emo}')" aria-pressed="${_rolleAnzahl===n}" style="flex:1;min-height:48px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-karte);font-weight:800;cursor:pointer;background:${_rolleAnzahl===n?"#16a34a":"var(--surface2)"};color:${_rolleAnzahl===n?"#fff":"var(--text2)"}">${_rolleAnzahl===n?"✓ ":""}${n} ${n===1?lbl.replace(/e$/,""):lbl}</button>`).join("");
}
async function rolleLos(lbl,emo){
  if(typeof pauseLoad==="function")await pauseLoad();
  const pool=_kgPool();
  const namen=pool.namen.slice();
  if(namen.length<_rolleAnzahl){toast("Zu wenige Kinder","err");return;}
  for(let i=namen.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[namen[i],namen[j]]=[namen[j],namen[i]];}
  const gezogen=namen.slice(0,_rolleAnzahl);
  const el=document.getElementById("rolle-result");
  if(el)el.innerHTML=`<div style="background:#f0fdf4;color:#14532d;border:2px solid #4ade80;border-radius:14px;padding:16px;text-align:center">
      <div style="font-size:40px">${emo}</div>
      <div style="font-size:var(--s-teil);font-weight:900;margin-top:6px">${gezogen.map(esc).join(" & ")}</div>
      <div style="font-size:var(--s-text);color:#166534;margin-top:4px">${gezogen.length===1?"startet":"starten"} als ${lbl}!</div>
    </div>
    <button class="btn btn-sm" style="width:100%;margin-top:8px" onclick="rolleLos('${lbl}','${emo}')">🎲 Neu losen</button>`;
  try{navigator.vibrate&&navigator.vibrate([30,40,30]);}catch(e){}
}

function tpShowExFromSel(selId){
  const idx=tpWahlIdx(selId);   // v883: aus dem Zustand
  if(idx==null)return;
  /* v623: Die Minuten im Übungstext sind Richtwerte – im Plan zählt die Länge des Blocks. */
  const m=/^tp-form-(\d+)-/.exec(String(selId)), slot=m&&typeof tpSlots!=="undefined"?tpSlots[+m[1]]:null;
  const quelle=slot&&typeof tpIstParallel==="function"&&tpIstParallel(slot)&&tpSlots[slot.parallelZu]?tpSlots[slot.parallelZu]:slot;
  tpShowExercise(idx,quelle?Number(quelle.dauer)||null:null);
}

function tpIndPlayerChange(slotIdx){
  const reco=document.getElementById("tp-ind-reco-"+slotIdx);
  /* v977: aus dem Zustand. Bei „rollierend“ steht die Rechnung im Hinweis, eine Empfehlung gibt es nur
     für genau ein Kind (das Profil gehört zu einem Kind). */
  const roll=tpRollVon(slotIdx), hinweis=document.querySelector(`.tp-ind-wer[data-slot="${slotIdx}"] .tp-ind-roll-hinweis`);
  if(hinweis&&roll){
    const slot=tpSlots[slotIdx]||{}, dauer=Number(slot.dauer)||0, ziel=tpSlots[slot.parallelZu];
    const runden=Math.max(1,Math.ceil(dauer/roll.takt)), dran=runden*roll.n, alle=KADER.filter(k=>k.aktiv!==false).length;
    /* v1043: versetzt – jedes Kind gleich lange (roll.n × roll.takt Minuten) */
    const da=(typeof _tgPool==="function"&&_tgPool()&&Array.isArray(_tgPool().namen)&&_tgPool().namen.length)?_tgPool().namen.length:alle;
    if(roll.versetzt){ const je=roll.n*roll.takt, gesamt=(da+roll.n-1)*roll.takt;
      hinweis.textContent=`Versetzt wechseln: Alle ${roll.takt} Min. geht ein Kind ans Individualfeld, und das Kind, das am längsten dort ist, geht zurück in ${ziel?tpSlotName(ziel.label):"die Spielform"} (zu Beginn kommen sie nacheinander dazu, bis ${roll.n} dort ${roll.n===1?"ist":"sind"}). So ist jedes Kind ${je} Min. dran – bei ${da} Kindern sind alle nach ${gesamt} Min. durch${gesamt>dauer?" – das ist länger als der Block, wähle einen kürzeren Takt":""}. Der Timer meldet jeden Wechsel („🔄 Wechsel Individual“).`;
    }else
    hinweis.textContent=`Alle bleiben in ${ziel?tpSlotName(ziel.label):"der Spielform"} eingeteilt. Du holst dir alle ${roll.takt} Min. ${roll.n} ${roll.n===1?"Kind":"Kinder"} heraus und gibst die anderen zurück – in ${dauer} Min. ${alle&&dran>=alle?"kommen alle "+alle+" Kinder dran":"kommen "+dran+" Kinder dran"}. Der Timer meldet jeden Wechsel („🔄 Wechsel Individual“).`;
  }
  if(!reco)return;
  const kinder=roll?[]:tpKinderVon(slotIdx);
  const name=kinder.length===1?kinder[0]:"";
  if(!name){reco.innerHTML="";return;}
  const allForms=tpAllForms();
  const indForms=allForms.map((f,i)=>({i,f})).filter(x=>x.f.kat==="individual");
  const playerKey="adler_player_"+name;
  let vals={};
  try{vals=JSON.parse(localStorage.getItem(playerKey)||"{}");}catch(e){vals={};}
  if(!Object.keys(vals).length){
    reco.innerHTML='<div style="font-size:var(--s-klein);color:var(--text3);padding:2px 0">Kein Spielerprofil vorhanden – alle Übungen verfügbar.</div>';
    return;
  }
  // v2: Defizite über die 16 f_-Kriterien (Skala 1–4; <=2 = Entwicklungsfeld)
  const deficits=[];
  const critLabels={f_ballkontrolle:"Ballkontrolle & Dribbling",f_pass:"Passspiel",f_abschluss:"Torabschluss",f_raum:"Raumverständnis",f_umschalt:"Umschalten & Pressing",f_laufweg:"Laufwege",f_defense:"Zweikampf & Verteidigen",f_tempo:"Tempo",f_koord:"Koordination",f_einsatz:"Laufbereitschaft",f_selbst:"Selbstvertrauen",f_team:"Kommunikation",f_resil:"Resilienz",f_coach:"Fokus"};
  Object.keys(critLabels).forEach(k=>{const s=vals[k]||0;if(s>0&&s<=2)deficits.push({key:k,label:critLabels[k],score:s});});

  const matched=[];
  indForms.forEach(x=>{
    if(x.f.deficit){
      const hit=deficits.find(d=>d.key===x.f.deficit);
      if(hit) matched.push({...x,deficit:hit});
    }
  });

  if(!deficits.length){
    reco.innerHTML='<div style="font-size:var(--s-klein);color:#059669;padding:2px 0">✅ Keine auffälligen Defizite – freie Übungswahl!</div>';
    return;
  }

  let html='<div style="font-size:var(--s-klein);color:var(--text2);padding:2px 0"><strong>Empfohlen für '+esc(name)+':</strong></div>';
  if(matched.length){
    matched.forEach(m=>{
      html+=`<div style="display:flex;align-items:center;gap:4px;padding:2px 0">
        <button class="btn btn-sm" onclick="tpWahlWaehlen('tp-form-${slotIdx}-0',${m.i})" style="font-size:var(--s-klein)">
          ⭐ ${esc(m.f.name)}</button>
        <span style="font-size:var(--s-klein);color:var(--text3)">→ ${m.deficit.label} verbessern</span>
      </div>`;
    });
  } else {
    html+='<div style="font-size:var(--s-klein);color:var(--text3)">Defizite: '+deficits.map(d=>d.label).join(", ")+'</div>';
  }
  reco.innerHTML=html;
}

function tpAddSlot(){
  document.getElementById("tp-add-modal")?.remove();
  const modal=document.createElement("div"); modal.id="tp-add-modal";   // v800: -modal → Esc schließt (zentrale Regel in core.js)
  modal.setAttribute("role","dialog"); modal.setAttribute("aria-modal","true"); modal.setAttribute("aria-label","Block hinzufügen");
  modal.style.cssText="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  /* Frueher stand hier eine ZWEITE Liste. Sie war auseinandergelaufen: der Knopf versprach
     „Abschlussspiel · 15 Min.", eingefuegt wurden 20, und aus „Torwart-Training" wurde in
     der Leiste „Torwart-Spielen (rotierend)". Jetzt beschreibt TP_ADD_OPTS beides. */
  const opts=TP_ADD_OPTS;
  let btns=opts.map((o,i)=>`<button class="btn btn-zeile" onclick="tpDoAddSlot('${o.typ}');this.closest('div[style*=fixed]').remove()" style="gap:8px;font-size:var(--s-text)"><span style="font-size:var(--s-teil)">${o.icon}</span><div><strong>${o.label}</strong><br><span style="font-size:var(--s-klein);color:var(--text2)">${tpKannParallel(o.typ)?"parallel zum Hauptteil, gleiche Dauer":o.dauer+" Min."}</span></div></button>`).join("");
  modal.innerHTML=`<div style="background:var(--surface);border-radius:var(--rl);padding:16px;max-width:320px;width:100%">
    <div style="font-size:var(--s-text);font-weight:700;margin-bottom:10px">Block hinzufügen</div>
    <div style="display:flex;flex-direction:column;gap:6px">${btns}</div>
  </div>`;
  document.body.appendChild(modal);
}
/* EINE Quelle fuer den Hinzufuegen-Dialog UND das tatsaechliche Einfuegen: Beschriftung,
   Dauer und Farbe muessen dasselbe sagen wie das, was hinterher in der Leiste steht. */
const TP_ADD_OPTS=[
  /* Paket 3: „Hauptteil" heißt jetzt beim Namen, was er ist. Der alte Typ „main" bleibt
     gültig und wird wie eine Spielform gewertet – bestehende Pläne ändern sich nicht –,
     aber neu angelegt wird ausdrücklich das eine oder das andere. Sonst stünden zwei
     Knöpfe für dieselbe Sache im Dialog. */
  {label:"Spielform",dauer:20,farbe:"#1a56db",typ:"spielform",icon:"⚽"},
  {label:"Übungsform",dauer:15,farbe:"#7c3aed",typ:"uebungsform",icon:"🔁"},
  {label:"Torwart-Spielen (rotierend)",dauer:15,farbe:"#854d0e",typ:"tw",icon:"🧤"},
  {label:"Individual-Training",dauer:15,farbe:"#0e7490",typ:"individual",icon:"🎯"},
  {label:"Aufwärmen",dauer:10,farbe:"#059669",typ:"warmup",icon:"🔥"},
  {label:"Abschlussspiel",dauer:20,farbe:"#c2410c",typ:"abschluss",icon:"🏆"},
  {label:"Turnierphase",dauer:30,farbe:"#be185d",typ:"turnier",icon:"🏅"}
];
/* Die Dauer stand bisher nur als Text da. Wer eine Phase loeschte, konnte die frei
   gewordene Zeit nirgends verteilen – ein Abschlussspiel liess sich nicht verlaengern. */
const TP_DAUER_WERTE=[5,10,15,20,25,30,35,40,45,50,60];
function tpDauerSelect(si,slot){
  const jetzt=Number(slot.dauer)||10;
  // Altbestand kann krumme Werte tragen (z. B. 12) – die duerfen beim Anzeigen nicht
  // stillschweigend auf einen Nachbarwert springen.
  const werte=TP_DAUER_WERTE.includes(jetzt)?TP_DAUER_WERTE:TP_DAUER_WERTE.concat(jetzt).sort((a,b)=>a-b);
  return `<select class="tp-dauer-sel" aria-label="Dauer von ${esc(slot.label||"Block")} in Minuten" onchange="tpSetDauer(${si},this.value)">`
    +werte.map(d=>`<option value="${d}"${d===jetzt?" selected":""}>${d} Min.</option>`).join("")
    +`</select>`;
}
/* v952 · Charles 22.11. (Bild freigegeben): Minuten mit − / + direkt am Block; die Auswahl dazwischen bleibt für den großen Sprung. */
function tpDauerSchritt(si,richtung){
  const sl=tpSlots[si]; if(!sl)return;
  const jetzt=Number(sl.dauer)||10, w=TP_DAUER_WERTE;
  const ziel=richtung>0?(w.find(x=>x>jetzt)||jetzt):([...w].reverse().find(x=>x<jetzt)||jetzt);
  if(ziel!==jetzt)tpSetDauer(si,ziel);
}
/* v952: ⋯ am Block – nach oben, nach unten, löschen. Ein kleines Menü am Knopf; Escape oder ein Tipp daneben schließt es. */
function tpBlockMenuZu(){ const m=document.getElementById("tp-block-menu"); if(!m)return; const k=m._knopf; m.remove(); if(k){ k.setAttribute("aria-expanded","false"); } document.removeEventListener("pointerdown",_tpMenuAussen,true); document.removeEventListener("keydown",_tpMenuTaste,true); }
function _tpMenuAussen(e){ const m=document.getElementById("tp-block-menu"); if(m&&!m.contains(e.target)&&e.target!==m._knopf)tpBlockMenuZu(); }
function _tpMenuTaste(e){ if(e.key==="Escape"){ const m=document.getElementById("tp-block-menu"); const k=m&&m._knopf; tpBlockMenuZu(); if(k)k.focus(); e.stopPropagation(); } }
function tpBlockMenu(si,knopf){
  const offen=document.getElementById("tp-block-menu"); const war=offen&&offen._knopf===knopf; tpBlockMenuZu(); if(war)return;
  const sl=tpSlots[si]; if(!sl)return;
  const kette=_tpKette(), pos=kette.indexOf(si), name=esc(tpSlotName(sl.label));
  const m=document.createElement("div"); m.id="tp-block-menu"; m.className="tp-block-menu"; m.setAttribute("role","menu"); m.setAttribute("aria-label","Block "+tpSlotName(sl.label)); m._knopf=knopf;
  m.innerHTML=(pos>0?`<button role="menuitem" onclick="tpBlockMenuZu();tpSlotVerschieben(${si},${pos-1})">↑ Nach oben</button>`:"")
    +(pos>=0&&pos<kette.length-1?`<button role="menuitem" onclick="tpBlockMenuZu();tpSlotVerschieben(${si},${pos+1})">↓ Nach unten</button>`:"")
    +`<button role="menuitem" class="tp-remove" onclick="tpBlockMenuZu();tpRemoveSlot(${si})" aria-label="Block ${name} löschen"><i class="ti ti-trash" aria-hidden="true"></i> Block löschen</button>`;
  knopf.parentElement.appendChild(m); knopf.setAttribute("aria-expanded","true");
  setTimeout(()=>{ document.addEventListener("pointerdown",_tpMenuAussen,true); document.addEventListener("keydown",_tpMenuTaste,true); m.querySelector("button")?.focus(); },0);
}
function tpSetDauer(si,wert){
  if(!tpSlots[si])return;
  tpSlots[si].dauer=Math.max(1,Number(wert)||10);
  tpSlots.forEach(s=>{if(tpKannParallel(s.typ)&&s.parallelZu===si)s.dauer=tpSlots[si].dauer;}); // Torwart/Einzel laufen genauso lang
  tpGeaendert({speichern:"verzoegert"});   // v895 (Fehlerbild 7): speichert verzögert wie die übrigen Änderungen
}
/* Angesprochen wird der Blocktyp beim NAMEN, nicht über seine Position im Dialog.
   Die Position hat sich mit Paket 3 verschoben (Spielform und Übungsform kamen dazu) –
   wer „Nummer 1" sagte, meinte plötzlich etwas anderes. Die Zahl bleibt gültig, damit
   nichts bricht, aber der Dialog übergibt den Typ. */
function tpDoAddSlot(idx){
  const o=(typeof idx==="string")?TP_ADD_OPTS.find(x=>x.typ===idx):TP_ADD_OPTS[idx];
  if(!o)return;
  const {icon,...ohneIcon}=o;   // das Symbol ist Dialog-Schmuck und hat im Plan nichts zu suchen
  const neu={...ohneIcon};
  // Torwart/Individual hängen sich parallel an den letzten Hauptteil (PO: nie ans Ende der Kette)
  if(tpKannParallel(neu.typ)){
    let mi=-1; tpSlots.forEach((s,i)=>{if(tpIstHauptteil(s.typ))mi=i;});
    if(mi>=0){neu.parallelZu=mi;neu.dauer=tpSlots[mi].dauer;}   // gleiche Dauer wie der Hauptteil
  }
  tpSlots.push(neu);
  tpGeaendert({speichern:"verzoegert"});   // v895 (Fehlerbild 7): speichert verzögert wie die übrigen Änderungen
}

function tpRemoveSlot(idx){
  /* parallelZu zeigt auf einen ARRAY-INDEX – nach dem Löschen verschiebt sich alles
     dahinter. Ohne Nachziehen hing ein Einzeltraining plötzlich am falschen Hauptteil
     (oder an einem gelöschten Slot, dann verschluckte _tlSnapshot es ganz).
     v605: Dasselbe galt für die gewählten Übungen – sie hängen an der Feld-Kennung
     tp-form-<Block>-<Feld>, und die wanderte beim Löschen nicht mit. tpSlotsNeuOrdnen
     zieht Kennungen, Trainer-Zuordnung und parallelZu gemeinsam nach. */
  /* v797: Der Papierkorb sitzt neben dem Zeitfeld – ein Fehltipp löschte den Block samt Übungswahl
     ohne Rückfrage. Jetzt bleibt eine Rückgängig-Meldung stehen; sie stellt Block, Auswahlfelder und
     Trainer an derselben Stelle wieder her (parallele Blöcke, die an ihm hingen, verlieren die Verbindung). */
  const slot=tpSlots[idx];
  if(!slot)return;
  /* v884: Die Übungswahl des Blocks aus dem Zustand. v886: das Einzelkind ebenso (vorher über das
     Präfix tp-ind-player-<idx> gesucht, das auch -<idx>X traf – die Gegenstücke tp-ind-player-<n>X
     gab es beim Rückgängig nie, der Fehler blieb ohne Folge). v890 (Fehlerbild 2): die Torwart-Haken
     werden mitgemerkt und kommen so zurück, wie sie vor dem Löschen waren (vorher: alle angehakt). */
  const wahlAlt=tpWahlFelder(idx).map(id=>tpWahlIdx(id));
  const kindAlt=TP_ZUSTAND.kind[idx]!==undefined?tpKinderVon(idx):undefined;   // v977: Liste
  const rollAlt=tpRollVon(idx);
  const twAlt=Array.isArray(TP_ZUSTAND.tw[idx])?TP_ZUSTAND.tw[idx].slice():undefined;
  const offenAlt=_tpOffen.has(idx);   // v891: Klappzustand kommt mit zurück
  const sheetAlt=typeof _tpSheetSlot!=="undefined"&&_tpSheetSlot===slot;   // v954: offenes Block-Fenster kommt mit zurück
  const coaches={}; Object.keys(tpCoaches).forEach(k=>{ const m=k.match(/^tp-form-(\d+)-(\d+)$/); if(m&&+m[1]===idx)coaches[m[2]]=tpCoaches[k]; });
  const kopie=JSON.parse(JSON.stringify(slot));
  if(kopie.parallelZu!=null&&kopie.parallelZu>idx)kopie.parallelZu--;
  tpSlotsNeuOrdnen(tpSlots.map((_,i)=>i).filter(i=>i!==idx));
  if(typeof toastUndo==="function")toastUndo(`Block „${tpSlotName(slot.label)}“ gelöscht`,()=>{
    const n=tpSlots.length;
    tpSlots.push(kopie);
    Object.keys(coaches).forEach(f=>{tpCoaches[`tp-form-${n}-${f}`]=coaches[f];});
    tpRenderTimeline();
    /* Übungen über den Zustand: der alte Wert je Feld, die Marken des neuen Feldes bleiben (wie früher
       am Auswahlfeld) – tpSlotsNeuOrdnen unten zieht die Kennungen nach. */
    const felderNeu=tpWahlFelder(n);
    wahlAlt.forEach((i,p)=>{ const id=`tp-form-${n}-${p}`; if(!felderNeu.includes(id))return; const w=TP_ZUSTAND.wahl[id]||{}; tpWahlSetzen(id,i,{station:w.station,alle:w.alle,erbt:w.erbt}); });
    if(kindAlt!==undefined&&_tpFeldArt(tpSlots[n])==="einzel")tpKindSetzen(n,kindAlt);
    if(rollAlt&&_tpFeldArt(tpSlots[n])==="einzel")tpRollSetzen(n,rollAlt);
    if(twAlt!==undefined&&_tpFeldArt(tpSlots[n])==="tw")TP_ZUSTAND.tw[n]=twAlt.slice();   // v890: Haken wie vor dem Löschen
    else tpTwSetzen(n,null);                                                               // nie geändert: Vorgabe (alle)
    if(offenAlt)_tpOffen.add(n); else _tpOffen.delete(n);   // v891: tpSlotsNeuOrdnen zieht ihn an die alte Stelle
    if(sheetAlt)_tpSheetSlot=kopie;
    const reihe=tpSlots.map((_,i)=>i); reihe.pop(); reihe.splice(Math.min(idx,reihe.length),0,n);
    tpSlotsNeuOrdnen(reihe);
  },8000);
}
/* v605: Blöcke neu ordnen – für Ziehen, Pfeiltasten und Löschen. `reihe` nennt die alten
   Indizes in der neuen Reihenfolge; wer fehlt, ist gelöscht.
   Drei Dinge hängen am Index und müssen mit: die Kennungen der Auswahlfelder (daran merkt
   sich das Neuzeichnen die gewählte Übung), tpCoaches (Trainer je Feld) und parallelZu. */
function tpSlotsNeuOrdnen(reihe){
  const neuVon={};
  reihe.forEach((oi,ni)=>{neuVon[oi]=ni;});
  const wrap=document.getElementById("tp-timeline");
  if(wrap){
    /* Zwei Schritte über einen Zwischennamen, damit kein Feld ein anderes überschreibt.
       v884: Die Übungswahl zieht der Zustand nach (tpWahlUmbenennen); umbenannt werden hier nur noch
       die Kennungen. v886: Torwart-Haken und Einzelkind zieht der Zustand nach (_tpTwKindUmbenennen);
       Haken und Auswahl werden mit umbenannt, damit die Seite bis zum Neuzeichnen zum Zustand passt. */
    const els=[...wrap.querySelectorAll(".tp-form-sel,select[id^='tp-ind-player-'],.tp-tw-player")];
    els.forEach(el=>{
      if(el.classList.contains("tp-tw-player")){const ni=neuVon[el.dataset.slot]; el.dataset.slot=ni==null?"weg":"~"+ni; return;}
      const m=el.id.match(/^(tp-form-|tp-ind-player-)(\d+)(.*)$/); if(!m)return;
      const ni=neuVon[m[2]]; el.id=ni==null?"weg-"+el.id:"~"+m[1]+ni+m[3];
      if(ni==null)el.classList.remove("tp-form-sel");
    });
    els.forEach(el=>{
      if(el.classList.contains("tp-tw-player")){if(el.dataset.slot.charAt(0)==="~")el.dataset.slot=el.dataset.slot.slice(1);return;}
      if(el.id.charAt(0)==="~")el.id=el.id.slice(1);
    });
    _tpTwKindUmbenennen(neuVon);
  }
  /* v891 (Fehlerbild 3): der Klappzustand hängt am Blockindex und wandert mit dem Block mit –
     vorher blieb er an der Stelle, danach war ein anderer Block auf- bzw. zugeklappt. */
  const offen=new Set(); _tpOffen.forEach(si=>{ const ni=neuVon[si]; if(ni!=null)offen.add(ni); }); _tpOffen=offen;
  _tpReihenfolgeAnwenden(reihe);
  tpGeaendert({speichern:"verzoegert"});
}
/* v884: Die neue Reihenfolge im Zustand, ohne Seite: Blöcke, Trainer je Feld, parallelZu und die
   Übungswahl (tpWahlUmbenennen). Gibt neuVon (alter Index → neuer) zurück. */
function _tpReihenfolgeAnwenden(reihe){
  const alt=tpSlots.slice(), neuVon={};
  reihe.forEach((oi,ni)=>{neuVon[oi]=ni;});
  const c={};
  Object.keys(tpCoaches).forEach(k=>{
    const m=k.match(/^tp-form-(\d+)-(\d+)$/);
    if(!m){c[k]=tpCoaches[k];return;}
    const ni=neuVon[m[1]]; if(ni!=null)c[`tp-form-${ni}-${m[2]}`]=tpCoaches[k];
  });
  tpCoaches=c;
  tpWahlUmbenennen(neuVon);
  tpSlots.length=0; reihe.forEach(oi=>tpSlots.push(alt[oi]));
  tpSlots.forEach(s=>{ if(s.parallelZu!=null)s.parallelZu=(neuVon[s.parallelZu]!=null)?neuVon[s.parallelZu]:null; });
  return neuVon;
}
/* Neue Reihenfolge der KETTE (Blöcke ohne parallele) → vollständige Reihe aller Blöcke.
   Parallele Blöcke folgen ihrem Hauptteil; ihre Position im Feld ist egal, ihr Ziel zählt. */
function _tpReiheAusKette(kette){
  const reihe=[];
  kette.forEach(i=>{ reihe.push(i); tpSlots.forEach((s,j)=>{ if(j!==i&&tpIstParallel(s)&&s.parallelZu===i)reihe.push(j); }); });
  tpSlots.forEach((_,j)=>{ if(!reihe.includes(j))reihe.push(j); });
  return reihe;
}
function _tpKette(){ return tpSlots.map((s,i)=>i).filter(i=>!tpIstParallel(tpSlots[i])); }
function tpSlotVerschieben(si,nachPos){
  const kette=_tpKette(), von=kette.indexOf(si); if(von<0)return;
  const ziel=Math.max(0,Math.min(kette.length-1,nachPos));
  if(ziel===von)return;
  kette.splice(von,1); kette.splice(ziel,0,si);
  tpSlotsNeuOrdnen(_tpReiheAusKette(kette));
  const neu=_tpKette()[ziel];
  setTimeout(()=>document.querySelector(`.tp-slot[data-si="${neu}"] .tp-griff`)?.focus(),0);
}
function tpGriffTaste(ev,si){
  if(ev.key!=="ArrowUp"&&ev.key!=="ArrowDown")return;
  ev.preventDefault();
  const pos=_tpKette().indexOf(si);
  tpSlotVerschieben(si,pos+(ev.key==="ArrowUp"?-1:1));
}
/* Ziehen mit Zeiger (Finger, Maus, Stift) – nur am Griff, damit das Scrollen der Seite
   frei bleibt. Der Block folgt dem Finger, eine Linie zeigt, wo er landet. Nahe am Rand
   scrollt die Seite mit, denn eine Einheit ist am Handy länger als der Bildschirm. */
let _tpZieh=null;
function tpZiehStart(ev,si){
  const griff=ev.currentTarget, el=griff&&griff.closest(".tp-slot"); if(!el)return;
  if(ev.button!=null&&ev.button!==0)return;
  ev.preventDefault();
  try{griff.setPointerCapture(ev.pointerId);}catch(e){}
  const kette=[...document.querySelectorAll('#tp-timeline .tp-slot[data-kette="1"]')];
  const linie=document.createElement("div"); linie.className="tp-zieh-linie";
  el.classList.add("tp-zieht");
  _tpZieh={si,el,griff,y0:ev.clientY,sy0:window.scrollY,kette,linie,ziel:kette.indexOf(el),scroll:null};
  el.parentNode.insertBefore(linie,el);
  const bewegen=e=>{
    if(!_tpZieh)return;
    el.style.transform=`translateY(${e.clientY-_tpZieh.y0+window.scrollY-_tpZieh.sy0}px)`;
    // Wohin? Vor den ersten Kettenblock, dessen Mitte unter dem Finger liegt
    let pos=kette.length;
    for(let i=0;i<kette.length;i++){ if(kette[i]===el)continue; const r=kette[i].getBoundingClientRect(); if(e.clientY<r.top+r.height/2){pos=i;break;} }
    const vorEl=kette[pos]||null;
    if(vorEl)vorEl.parentNode.insertBefore(linie,vorEl); else { const letzte=kette[kette.length-1]; let n=letzte; while(n.nextElementSibling&&n.nextElementSibling.classList.contains("tp-slot")&&!n.nextElementSibling.dataset.kette)n=n.nextElementSibling; n.after(linie); }
    const eigen=kette.indexOf(el);
    _tpZieh.ziel=pos>eigen?pos-1:pos;
    const rand=60, h=window.innerHeight;
    clearInterval(_tpZieh.scroll); _tpZieh.scroll=null;
    if(e.clientY<rand||e.clientY>h-rand){ const dy=e.clientY<rand?-12:12; _tpZieh.scroll=setInterval(()=>window.scrollBy(0,dy),30); }
  };
  const ende=()=>{
    griff.removeEventListener("pointermove",bewegen); griff.removeEventListener("pointerup",ende); griff.removeEventListener("pointercancel",ende);
    const z=_tpZieh; _tpZieh=null; if(!z)return;
    clearInterval(z.scroll); z.linie.remove(); el.classList.remove("tp-zieht"); el.style.transform="";
    const von=z.kette.indexOf(el);
    if(z.ziel!==von)tpSlotVerschieben(si,z.ziel);
  };
  griff.addEventListener("pointermove",bewegen);
  griff.addEventListener("pointerup",ende);
  griff.addEventListener("pointercancel",ende);
}
/* v605: Aufwärmen mit mehreren Übungen hintereinander. `folge` wird mit dem Block
   gespeichert (tpSlotsMitZuordnung übernimmt den ganzen Slot), also stehen beim Öffnen
   wieder so viele Felder da, wie Übungen im Plan stehen. */
function tpWarmPlus(si){
  const s=tpSlots[si]; if(!s)return;
  s.folge=Math.min(4,(Number(s.folge)||1)+1);
  tpGeaendert({speichern:"verzoegert"});
  const neu=document.getElementById(`tp-form-${si}-${s.folge-1}-pick`); if(neu)neu.focus();
}
function tpWarmMinus(si){
  const s=tpSlots[si]; if(!s)return;
  const n=Number(s.folge)||1; if(n<=1)return;
  tpWahlSetzen(`tp-form-${si}-${n-1}`,null);   // v884: die letzte Aufwärm-Übung fällt im Zustand weg
  if(n-1>1)s.folge=n-1; else delete s.folge;
  tpGeaendert({speichern:"verzoegert"});
}

/* ═══════════════════════════════════
   PIN GATE
═══════════════════════════════════ */
const PIN_HASH="2c1f3f5f6523af84fde4af934caa1126ae6bcebacd36e397fbddcb8a620c1d73"; // SHA-256 der Vorgabe-PIN (v636: Klartext entfernt) – PIN ist nur UI-Sichtschutz, echte Zugriffskontrolle: Supabase RLS (Block I)
const PIN_SESSION_KEY="adler_pin_ok";
try{const d=document.getElementById("pin-diag");if(d){d.textContent="Bereit ✓";
  if(window.caches)caches.keys().then(ks=>{const v=ks.find(k=>k.indexOf("u9i-adler")===0);if(v)d.textContent="Bereit ✓ · "+v.replace("u9i-adler-","");}).catch(()=>{});
}}catch(e){}
const PIN_SESSION_TTL=30*24*60*60*1000; // 30 Tage (B7)
function pinSessionValid(){
  try{
    const raw=localStorage.getItem(PIN_SESSION_KEY);
    if(!raw)return false;
    const until=parseInt(raw);
    return !isNaN(until)&&Date.now()<until;
  }catch(e){return false;}
}
function pinSessionSet(){
  try{localStorage.setItem(PIN_SESSION_KEY,String(Date.now()+PIN_SESSION_TTL));}catch(e){}
}

async function hashPin(pin){
  const enc=new TextEncoder().encode(pin);
  const buf=await crypto.subtle.digest("SHA-256",enc);
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,"0")).join("");
}

function pinNext(el,next){
  /* iOS-/Android-Autofill und schnelles Tippen stecken gern MEHRERE Ziffern in EIN Feld
     (maxlength schneidet erst nach dem input-Event). Alles einsammeln und sauber auf die
     vier Felder verteilen – sonst blieb pinCheck still unter 4 Zeichen haengen. */
  const roh=String(el.value||"").replace(/\D/g,"");
  if(roh.length>1){
    const felder=[1,2,3,4].map(i=>document.getElementById("pin"+i));
    const start=felder.indexOf(el);
    for(let k=0;k<roh.length&&start+k<4;k++)felder[start+k].value=roh[k];
    const voll=felder.every(f=>f.value);
    if(voll)pinCheck(); else felder.find(f=>!f.value)?.focus();
    return;
  }
  if(el.value.length===1){
    const n=document.getElementById("pin"+next);
    if(n)n.focus();
    else pinCheck();
  }
}
function pinBack(e,prev){ // Backspace bei leerem Feld springt zurück statt hängenzubleiben
  if(e.key==="Backspace"&&e.target.value===""){
    const p=document.getElementById("pin"+prev);
    if(p){p.focus();p.value="";}
  }
}

async function pinCheck(){
  const err=document.getElementById("pin-err");
  const felder=[1,2,3,4].map(i=>document.getElementById("pin"+i));
  const pin=felder.map(f=>f.value).join("");
  if(pin.length<4){ // vorher STILLES return – "nichts passiert" war nicht diagnostizierbar
    if(err)err.textContent="Bitte alle 4 Ziffern eingeben";
    felder.find(f=>!f.value)?.focus();
    return;
  }
  if(!(window.crypto&&crypto.subtle)){ // http statt https: subtle existiert nicht
    if(err)err.textContent="Bitte die App über https öffnen (Adresszeile prüfen)";
    return;
  }
  let h="";
  try{ h=await hashPin(pin); }
  catch(e){ if(err)err.textContent="Technischer Fehler – bitte Seite neu laden"; return; }
  if(h===PIN_HASH){
    pinSessionSet();
    document.getElementById("pin-gate").classList.add("hidden");
    document.getElementById("main-app").style.display="";
    ensureLogin(); // Block I
  } else {
    document.getElementById("pin-err").textContent="Falscher PIN – bitte erneut versuchen";
    [1,2,3,4].forEach(i=>{document.getElementById("pin"+i).value="";});
    document.getElementById("pin1").focus();
  }
}

(function(){
  const params=new URLSearchParams(window.location.search);
  /* v673: Push zu Adler-Rufen öffnet ./eltern/?rufe bzw. ./trainer/?rufe. Die Absicht wird gemerkt;
     md-adler-rufe.js öffnet den Chat, sobald angemeldet ist (im Trainerbereich erst nach der PIN). */
  /* v802: Push „Kurzfristige Absage“ öffnet ./trainer/?absagen – direkt die Absagen-Liste, sobald angemeldet und die PIN offen ist. */
  if(params.has("absagen")){ try{sessionStorage.setItem("adler_absagen_intent","1");}catch(e){} setTimeout(()=>{ if(typeof absagenAbsichtJetzt==="function")absagenAbsichtJetzt(); },0); }
  if(params.has("rufe")){ try{sessionStorage.setItem("adler_rufe_intent",/^\d+$/.test(params.get("rufe")||"")?params.get("rufe"):"1");}catch(e){} }
  /* v701: Push „Wie war's?“ öffnet ./trainer/?wiewars=<d Datum | t Termin | e Eintrag>; md-tagebuch.js
     startet die Aufnahme (bzw. die Prüfkarte), sobald angemeldet und die PIN offen ist. */
  if(/^(d\d{4}-\d{2}-\d{2}|[te]\d+)$/.test(params.get("wiewars")||"")){ try{sessionStorage.setItem("adler_wiewars_intent",params.get("wiewars"));}catch(e){} }
  // Eltern-Ansicht: öffentlicher Read-Only-Matchday, kein Login, kein Trainer-/Quiz-UI
  if(params.has("eltern")||params.has("match")){
    document.title="Spieltag – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#1e3a8a");
    // Trainer-/Quiz-Oberfläche komplett aus dem DOM entfernen – Eltern sehen nur die Card
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    // ueber routeRender, wie die uebrigen Sonderrouten: wartet kurz auf das Modul,
    // statt bei langsamem Netz weiss zu bleiben (md-matchcard.js ist Welle 2).
    routeRender("renderElternView",params.get("match")||"");
    setTimeout(pwaInstallNudge,1800); // Adoption: Hub aufs Handy holen
    return;
  }
  // Delegate-Modus: Eltern-Helfer übernimmt den Ticker am Platz (Capability-Token, keine Trainer-Rechte)
  if(params.has("delegate")){
    document.title="Ticker-Helfer – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#1e3a8a");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    routeRender("renderDelegateView",params.get("delegate"));
    return;
  }
  // Eltern-Portal (?portal): Passwort oder Einmal-Code, v604 auch Einladungskarte (&einladung=) → rollenbasiert (parent-Dashboard / Trainer-Hinweis)
  if(params.has("portal")){
    document.title="Eltern-Bereich – SV Adler Dellbrück U9";
    // Manifest/Icon/Theme setzt der Inline-Block im <head> von index.html (Timing!).
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    // UX 3: Deep-Link-Intent (?rsvp=<termin_id>) puffern und die URL SOFORT saeubern,
    // damit Reload/Re-Share den Flow nicht doppelt triggert. Feuert nach Auth im Dashboard.
    const rsvpId=params.get("rsvp");
    if(rsvpId&&/^\d+$/.test(rsvpId)){
      try{sessionStorage.setItem("adler_rsvp_intent",rsvpId);}catch(e){}
      try{history.replaceState({},"",location.pathname+"?portal");}catch(e){}
    }
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    routeRender("renderElternPortal");
    setTimeout(pwaInstallNudge,1800); // UX 1: Soft-Install-Nudge für Eltern
    return;
  }
  // Read-only-Liveticker: Nur-Ansehen fuer alle Eltern (?ticker=<key>), kein Login, keine Eingabe
  if(params.has("ticker")){
    document.title="Liveticker – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#1e3a8a");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    routeRender("renderTickerView",params.get("ticker")||"");
    setTimeout(pwaInstallNudge,1800);
    return;
  }
  // Die Kabine auf dem Geraet des Kindes (?kinder) – eigener Einstieg, eigenes Konto.
  // Nicht zu verwechseln mit ?kind: das ist der Zu-/Absage-Link fuer die Familie.
  if(params.has("kinder")){
    document.title="Die Kabine – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#0f172a");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    routeRender("kinderGeraetStart");
    setTimeout(pwaInstallNudge,1800);
    return;
  }
  // Persönlicher Kind-Link (?kind=<token>): 1-Tap Zu-/Absage ohne Login (Capability-Token).
  if(params.has("kind")){
    document.title="Zu-/Absage – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#1e3a8a");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    routeRender("renderKindView",params.get("kind")||"");
    setTimeout(pwaInstallNudge,1800);
    return;
  }
  // F6: Vertretungs-Paket (?handover) – selbst-enthaltener Read-Only-Snapshot (Daten im #-Fragment), kein Login, kein Server.
  if(params.has("handover")){
    document.title="Vertretung – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#1e3a8a");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    routeRender("renderHandoverView");
    return;
  }
  // M3: Öffentliche Heimturnier-Seite (?turnier=<slug>) – für Gast-Trainer, kein Login.
  // Enthält nur Teamnamen + Spielplan (keine Kindernamen), deshalb anonym lesbar.
  if(params.has("turnier")){
    document.title="Turnierplan – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#b45309");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    routeRender("renderHeimturnierView",params.get("turnier")||"");
    return;
  }
  /* v756: Hörseite des Adler Nest (?hoeren=<token>): ohne Login, nur die Hördatei einer Ausgabe (Edge Function heft-audio) */
  if(params.has("hoeren")){
    document.title="Adler Nest zum Hören – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#0A1A3A");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    routeRender("renderHoerseite",params.get("hoeren")||"");
    return;
  }
  // Digitales Stadionheft: Nur-Ansehen fuer alle Eltern (?heft), kein Login. Namen maskiert, Fotos nur bei Einwilligung.
  if(params.has("heft")){
    document.title="Adler Nest – SV Adler Dellbrück U9";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#1e3a8a");
    document.getElementById("pin-gate")?.remove();
    document.getElementById("main-app")?.remove();
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    renderStadionheftView();
    setTimeout(pwaInstallNudge,1800);
    return;
  }
  const isQuizMode=params.has("quiz");
  if(isQuizMode){
    document.title="Taktik-Quiz U9 I – SV Adler Dellbrück";
    // Das Quiz ist keine eigene App mehr – die Kinder kommen ueber die Kabine im
    // Eltern-Zugang hierher. Das Manifest entfernt der Inline-Block im <head>.
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#059669");
    document.getElementById("pin-gate").classList.add("hidden");
    document.getElementById("main-app").style.display="";
    document.body.classList.add("quiz-extern");
    document.querySelectorAll("#main-nav,.view").forEach(el=>el.style.display="none");
    document.getElementById("view-taktik").style.display="";
    window.savePlayer=()=>{};window.delPlayer=()=>{};window.delSnapshot=()=>{};
    const qMode=params.get("mode"); if(qMode)window._quizMode=qMode; // direkt ins Taktik-/Wissens-Quiz
    if(params.get("from")==="kabine"){ // sichtbarer Rückweg für die Kinder
      const back=document.createElement("button");
      back.id="quiz-back"; back.type="button"; back.textContent="← Zurück zur Kabine";
      // Zurueck in den KINDER-Modus, nicht ins Eltern-Dashboard: das Flag ueberlebt das
      // replaceState der ?portal-Route, elternDashLoad oeffnet danach direkt die Kabine.
      /* v636: Auf dem Kindergerät führt der Rückweg in die Kabine des Kindes (?kinder), nicht in
         den Eltern-Login (?portal) – das war eine Sackgasse mit E-Mail-Feld. */
      const kindGeraet=typeof _kindGeraet==="function"&&_kindGeraet();
      back.onclick=()=>{
        if(kindGeraet){ location.href=location.pathname+"?kinder"; return; }
        try{sessionStorage.setItem("adler_open_kabine","1");}catch(e){} location.href=location.pathname+"?portal";
      };
      if(kindGeraet){
        /* v636: Auch im Quiz zählt die Appzeit des Kindergeräts – beim Server, wie in der Kabine.
           Vorher lief hier gar keine Uhr: über ?quiz&from=kabine war unbegrenzt Zeit. */
        (async()=>{
          const s=(typeof kgStatus==="function")?await kgStatus():null;
          if(s&&typeof s.rest_min==="number"&&s.rest_min<=0){ location.href=location.pathname+"?kinder"; return; }
          window._kindGeraetModus=true;
          setInterval(async()=>{
            if(document.visibilityState==="hidden"||typeof kgTick!=="function")return;
            const d=await kgTick();
            if(d&&typeof d.rest_min==="number"&&d.rest_min<=0)location.href=location.pathname+"?kinder";
          },60000);
        })();
      }else{
        // Das 60-Minuten-Limit der Kabine muss auch hier greifen - sonst haette ein Kind
        // ueber den Quiz-Umweg unbegrenzt Zeit.
        const kabLimit=setInterval(()=>{
          if(typeof kabineZeitRestMin!=="function")return;
          if(kabineZeitRestMin()<=0){
            clearInterval(kabLimit);
            if(typeof kabineAktivSet==="function")kabineAktivSet(false);
            try{localStorage.removeItem("adler_kabine_start");}catch(e){}
            /* v636: gesperrt zurück – wie kabineZeitEnde (v609). Vorher landete das Kind ohne
               Code im Eltern-Dashboard (absagen, Notfallkarte, abmelden). */
            try{localStorage.setItem("adler_kabine_gesperrt","1");}catch(e){}
            location.href=location.pathname+"?portal";
          }
        },30000);
      }
      back.style.cssText="position:fixed;bottom:12px;left:12px;z-index:9990;padding:10px 14px;border:none;border-radius:12px;background:#1e3a8a;color:#fff;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)";
      document.body.appendChild(back);
    }
    // Erst klaeren, WER spielt (eigenes Kind aus der Eltern-Sitzung / gemerkter Name).
    // Nur wenn das misslingt, erscheint ueberhaupt eine Namensauswahl.
    setTimeout(async()=>{
      // quiz.js ist Welle 2. Der try fing bisher nur den ersten Aufruf ab – schlug er
      // fehl, weil das Modul fehlt, lief tqStart() ungeschützt hinterher und warf.
      // Für die Kinder bliebe die Seite weiß; jetzt greift die Meldung aus routeRender.
      if(typeof tqStart!=="function"){ routeRender("tqStart"); return; }
      let steht=false;
      try{ if(typeof tqInitPlayer==="function")steht=await tqInitPlayer(); }catch(e){}
      if(!steht)tqStart();
    },100);
    setTimeout(()=>{if(typeof kidsIntroMaybe==="function")kidsIntroMaybe();},250); // einmalige Federn/Karten-Erklärung
    setTimeout(pwaInstallNudge,1800); // UX 1: Soft-Install-Nudge für die Kids
    return;
  }
  /* Der ELTERN-Einstieg darf NIE das Trainer-PIN-Gate zeigen: unbekannte Routen
     (z. B. ein verunglückter ?kabine-Link) landen sonst vor "Zugang zum Trainerstab-
     Tool" - und der Kabinen-Code wirkt dort "kaputt". Immer ins Portal umleiten. */
  if(location.pathname.includes("/eltern")){
    const q=location.search&&location.search.length>1?location.search+"&portal":"?portal";
    location.replace(location.pathname+q); return; // Query bleibt erhalten (Deep-Links)
  }
  if(pinSessionValid()){
    document.getElementById("pin-gate").classList.add("hidden");
    document.getElementById("main-app").style.display="";
    ensureLogin(); // Block I
  }
  /* Selbstheilung fuer schnelle Tipper: Wer den PIN eingibt, BEVOR boot.js geladen war
     (Inline-Handler liefen ins Leere), hat 4 gefuellte Felder ohne Pruefung - jetzt,
     wo pinCheck existiert, einmal nachpruefen. */
  else if([1,2,3,4].every(i=>document.getElementById("pin"+i)?.value)){ pinCheck(); }
})();

/* ═══════════════════════════════════
   TRAININGS-BEWERTUNG
═══════════════════════════════════ */
const EVAL_KEY="adler_training_eval";
let EVAL_DATA={};
try{EVAL_DATA=JSON.parse(localStorage.getItem(EVAL_KEY)||"{}");}catch(e){EVAL_DATA={};}

/* ═══════════════════════════════════
   PHASE 7-C: TEAM-DIAGNOSE (Data-Driven Trainingsplanung)
   Aggregiert die 14 trainierbaren f_-Kriterien ueber alle bewerteten Spieler,
   findet die schwaechste Team-Metrik und schlaegt passende Uebungen vor
   (deficit-Tags). Wiederverwendung derselben Logik wie die Einzel-Empfehlung.
═══════════════════════════════════ */
const DIAG_LABELS={f_ballkontrolle:"Ballkontrolle & Dribbling",f_pass:"Passspiel",f_abschluss:"Torabschluss",f_raum:"Raumverständnis",f_umschalt:"Umschalten & Pressing",f_laufweg:"Laufwege",f_defense:"Zweikampf & Verteidigen",f_tempo:"Tempo",f_koord:"Koordination",f_einsatz:"Laufbereitschaft",f_selbst:"Selbstvertrauen",f_team:"Kommunikation",f_resil:"Resilienz",f_coach:"Fokus"};
function teamDiagnose(){
  const keys=Object.keys(DIAG_LABELS);
  const sum={},cnt={};
  let players=0;
  Object.keys(DB).forEach(name=>{
    const snaps=DB[name]; if(!snaps||!snaps.length)return;
    const lat=snaps[snaps.length-1];
    const v=typeof lat.radios==="string"?safeParse(lat.radios,{}):(lat.radios||{});
    let counted=false;
    keys.forEach(k=>{const val=v[k];if(val){sum[k]=(sum[k]||0)+((val-1)/3)*100;cnt[k]=(cnt[k]||0)+1;counted=true;}});
    if(counted)players++;
  });
  const means=keys.filter(k=>cnt[k]).map(k=>({key:k,label:DIAG_LABELS[k],mean:Math.round(sum[k]/cnt[k]),n:cnt[k]}));
  means.sort((a,b)=>a.mean-b.mean);
  return {players,weakest:means};
}
function renderTeamDiagnose(){
  const box=document.getElementById("tp-diagnose");
  if(!box)return;
  const {players,weakest}=teamDiagnose();
  if(players<2){box.innerHTML="";return;} // erst ab 2 bewerteten Spielern aussagekräftig
  const allForms=tpAllForms();
  const top=weakest[0];
  const reco=allForms.map((f,i)=>({i,f})).filter(x=>x.f.deficit===top.key);
  const chip=(m)=>`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;background:var(--surface);border:var(--border-s);border-radius:var(--r);margin-top:6px">
    <div style="font-size:var(--s-text)"><strong>${esc(m.f.name)}</strong> <span style="font-size:var(--s-klein);color:var(--text3)">${m.f.dauer||""}</span></div>
    <button class="btn btn-sm" onclick="tpAddRecoExercise(${m.i})"><i class="ti ti-plus"></i>In Plan</button>
  </div>`;
  box.innerHTML=`<div style="background:linear-gradient(135deg,#eff6ff,#f0fdfa);border:1px solid #bfdbfe;border-radius:var(--rl);padding:12px 14px;margin-bottom:12px">
    <div style="font-size:var(--s-text);font-weight:800;color:#1e40af"><i class="ti ti-target-arrow" style="font-size:var(--s-text)"></i> Team-Diagnose <span style="font-weight:400;color:var(--text3);text-transform:none;letter-spacing:0">· ${players} bewertete Spieler</span></div>
    <div style="font-size:var(--s-karte);font-weight:700;margin:6px 0 2px">Schwerpunkt heute: ${esc(top.label)} <span style="font-size:var(--s-text);color:#dc2626">Ø ${top.mean}%</span></div>
    <div style="font-size:var(--s-klein);color:var(--text2)">Danach: ${weakest.slice(1,3).map(w=>`${esc(w.label)} (${w.mean}%)`).join(" · ")||"–"}</div>
    ${reco.length?`<div style="margin-top:8px"><div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin-bottom:2px">Passende Übungen</div>${reco.slice(0,4).map(chip).join("")}</div>`
      :`<div style="font-size:var(--s-klein);color:var(--text3);margin-top:8px">Keine getaggte Übung für „${esc(top.label)}" – im Reiter „Übungen“ eine auswählen.</div>`}
  </div>`;
}
// Empfohlene Uebung in eine kompatible Planer-Station uebernehmen (nur wo sie als Option existiert).
function tpAddRecoExercise(formIdx){
  // bevorzugt eine leere Station, die die Uebung anbietet (v884: Felder und Wahl aus Modell und Zustand)
  const target=_tpWahlFeldFuer(formIdx,true)||_tpWahlFeldFuer(formIdx,false);
  if(!target){toast("Erst einen passenden Block (z. B. Individual/Hauptteil) hinzufügen","err");return;}
  tpWahlWaehlen(target,Number(formIdx));
  document.getElementById(target)?.scrollIntoView({behavior:"smooth",block:"center"});
  toast("Übung in den Plan übernommen ✓");
}

/* v879 (4.8 Schritt 2): Gespeichert wird aus einem Zustand, nicht mehr direkt aus der Seite.
   tpPlanAusZustand/tpSlotsAusZustand sind rein – kein DOM, keine Uhr; sie rechnen nur aus dem
   Zustandsobjekt (und den Kader-Hilfen kidListToIds/kidId). Den Zustand liest vorerst
   _tpZustandJetzt (bis v887 _tpZustandAusDom, damals über die Übergangsbrücke) aus dem Zustand. Das Ergebnis ist
   Zeichen für Zeichen das alte (Golden-Master v877): dieselbe Schlüsselreihenfolge, dieselbe
   Reihenfolge der Einträge (Dokumentreihenfolge der Auswahlfelder).
   Zustand:
     slots   – tpSlots (Struktur)
     coaches – tpCoaches (Trainer je Feld, Schlüssel Element-ID tp-form-<Block>-<Feld>)
     trainer – gewählte Trainer in Reihenfolge
     formen  – tpAllForms()
     felder  – [{id, wert, station, alle}] je Feld in der Reihenfolge des Zeichnens, auch leere
               (ihre Zahl je Block ist die Felderzahl); station/alle als Zeichenketten wie die
               Marken data-station/data-alle (v883: aus TP_ZUSTAND.wahl)
     tw      – {Blockindex: [angehakte Werte]} nur für Blöcke mit Torwart-Angebot
     kind    – {Blockindex: Wert der Einzelkind-Auswahl}
     felderZahl – (v881, wahlweise) [Felderzahl je Block] aus tpFelderZahl; fehlt sie, zählen die
               Felder des Zustands je Block */
function tpPlanAusZustand(z){
  const allForms=z.formen||[], trainers=z.trainer||[], coaches=z.coaches||{}, slots=z.slots||[];
  const entries=[];
  (z.felder||[]).forEach(f=>{
    if(!f.wert)return;
    const match=String(f.id||"").match(/tp-form-(\d+)-(\d+)/);
    if(!match)return;
    const slotIdx=parseInt(match[1]);
    const groupIdx=parseInt(match[2]);
    const slot=slots[slotIdx];
    const typ=slot?.typ||"main";
    const noGrp=typ==="warmup"||typ==="abschluss"||typ==="turnier"||typ==="tw";
    // tpCoaches entscheidet, wem die Übung zugerechnet wird (Trainer-Statistik und
    // „Einheit bewerten“). Fällt auf den Gruppen-Trainer zurück.
    const trainer=noGrp?"Alle":(coaches[f.id]||trainers[groupIdx]||`Trainer ${groupIdx+1}`);
    const formIdx=parseInt(f.wert);
    const formName=allForms[formIdx]?.name||"?";
    const eintrag={formIdx,formName,trainer,slotLabel:slot?.label||"",key:`${formIdx}-${trainer}`,block:slotIdx,feld:groupIdx};
    if(f.station!=null&&f.station!=="")eintrag.station=Number(f.station);   // v608: Vorlagen-Marken bleiben erhalten
    if(f.alle==="1")eintrag.alleFelder=true;
    entries.push(eintrag);
  });
  return entries;
}
function tpSlotsAusZustand(z){
  const ids=arr=>(typeof kidListToIds==="function")?kidListToIds(arr):arr;
  const id=n=>{const k=(typeof kidId==="function")?kidId(n):null; return k!=null?k:n;};
  const coaches=z.coaches||{}, felder=z.felder||[], tw=z.tw||{}, kind=z.kind||{}, roll=z.roll||{};
  return (z.slots||[]).map((s,si)=>{
    const o={...s}; delete o.coaches; delete o.trainer; delete o.tw; delete o.kind; delete o.rolliert;
    const typ=s.typ||"main";
    if(tpKannParallel(typ)){
      const t=coaches[`tp-form-${si}-0`]; if(t)o.trainer=t;
      if(typ==="tw"){const an=tw[si]; if(Array.isArray(an))o.tw=ids(an.slice());}
      /* v977: „rollierend“ ohne Kinder; ein Kind wie bisher als ID, mehrere als Liste */
      else if(roll[si])o.rolliert={n:roll[si].n,takt:roll[si].takt,...(roll[si].versetzt?{versetzt:true}:{})};
      else{const k=Array.isArray(kind[si])?kind[si]:(kind[si]?[kind[si]]:[]); if(k.length===1)o.kind=id(k[0]); else if(k.length)o.kind=ids(k.slice());}
    }else if(tpIstHauptteil(typ)){
      /* v881: Felderzahl aus dem Modell (z.felderZahl); ohne sie zählen die Felder des Zustands */
      const c=[];
      if(Array.isArray(z.felderZahl)){ for(let p=0;p<(Number(z.felderZahl[si])||0);p++)c[p]=coaches[`tp-form-${si}-${p}`]||""; }
      else felder.filter(f=>String(f.id||"").startsWith(`tp-form-${si}-`)).forEach((f,p)=>{c[p]=coaches[f.id]||"";});
      if(c.some(Boolean))o.coaches=c;
    }
    return o;
  });
}
/* Der Zustand, wie ihn die Serialisierer brauchen – zusammengestellt, nicht aus der Seite gelesen.
   v883: die Übungswahl aus TP_ZUSTAND.wahl, die Felder in der Reihenfolge des Zeichnens
   (_tpRenderReihe, je Block tpWahlFelder) – wie zuvor die Dokumentreihenfolge.
   v888 (4.8 Schritt 8): hieß bis v887 _tpZustandAusDom und zog vorher die Brücke nach; seit die
   Brücke weg ist, liest er nichts mehr aus der Seite – daher der neue Name. */
function _tpZustandJetzt(){
  const wahl=TP_ZUSTAND.wahl, drin=new Set();
  const feld=id=>{ drin.add(id); const w=wahl[id]||{}; return {id,wert:w.i!=null?String(w.i):"",station:w.station!=null?String(w.station):undefined,alle:w.alle?"1":undefined}; };
  const felder=_tpRenderReihe().flatMap(si=>tpWahlFelder(si).map(feld));
  /* Sicherheitsnetz der Übergangszeit: eine Wahl ohne Feld im Modell geht nicht verloren */
  Object.keys(wahl).filter(id=>!drin.has(id)&&wahl[id].i!=null).forEach(id=>felder.push(feld(id)));
  /* v886: Torwart-Haken und Einzelkind aus dem Zustand – die Haken in der Reihenfolge des Angebots
     (tpTwAngebot, wie früher die Haken auf der Seite), nur an Blöcken mit Angebot bzw. Auswahl. */
  const tw={}, kind={}, roll={};
  tpSlots.forEach((s,si)=>{
    if(tpTwAngebot(si).length)tw[si]=tpTwAn(si);
    if(_tpFeldArt(s)==="einzel"){ kind[si]=tpKinderVon(si); const r=tpRollVon(si); if(r)roll[si]=r; }   // v977
  });
  return {slots:tpSlots,coaches:tpCoaches,trainer:tpGetCheckedTrainers(),formen:tpAllForms(),felder,tw,kind,roll,felderZahl:tpSlots.map((s,si)=>tpFelderZahl(si))};
}
/* Der geplante Zeitplan als Datenstruktur – frueher nur inline in evalRenderList.
   Wird auch von tpPlanSave() gebraucht, damit "Einheit bewerten" spaeter weiss,
   welche Uebungen an einem vergangenen Termin geplant waren. */
function tpPlanEntries(){
  return tpPlanAusZustand(_tpZustandJetzt());
}
/* Plan pro Datum sichern (debounced). Ohne Trainer-Token still ueberspringen –
   der Plan ist trainer-only und darf offline nicht die Queue verstopfen. */
let _tpPlanTimer=null;
/* v608: Solange ein Plan wiederhergestellt wird, speichert die Automatik nicht. Das
   Einsetzen der Übungen läuft über tpOnSelectChange – und das stieß 1,2 s nach jedem
   Öffnen eine Speicherung an, die den gerade geladenen Plan in vereinfachter Form
   zurückschrieb (ohne Stationsmarken; bei einem schnellen Terminwechsel sogar unter
   dem falschen Datum). Wiederherstellen ist Lesen, kein Griff des Trainers. */
let _tpRestoring=false, _tpRestoreLauf=0;
function tpPlanSaveDebounced(){ if(_tpRestoring)return; clearTimeout(_tpPlanTimer); _tpPlanTimer=setTimeout(()=>tpPlanSave(false),1200); }
/* v895 (Nachtrag): Stand des Plans auf dieser Seite. tpPlanSave nimmt Plan und Slots am Anfang auf und
   wartet danach noch (Abgleich, Trainername). Wird in dieser Zeit eine Vorlage übernommen oder der Plan
   neu geöffnet, ist das Aufgenommene veraltet – ohne diese Prüfung landete es NACH der Vorlage in der
   Datenbank und überschrieb sie (gesehen in v568 unter Last: Struktur der Vorlage, Übungen des vorigen
   Plans, „Training füllen“ baute dann neu). */
let _tpPlanGen=0;
/* Wer den Plan dieses Termins an tpPlanSave vorbei schreibt (Vorlage übernehmen, Block planen), ruft das
   vorher: die ausstehende Speicherung entfällt, eine laufende schreibt nicht mehr. Andere Termine
   berühren den offenen Plan nicht. */
function tpPlanFremdGeschrieben(datum){
  const offen=document.getElementById("tp-date")?.value;
  if(datum&&offen&&datum!==offen)return;
  clearTimeout(_tpPlanTimer); _tpPlanGen++;
}
/* Die Zuordnung gehoert zur Struktur: welcher Trainer welches Feld hat, wer am Torwart-
   oder Einzelblock steht, welche Torhueter angehakt sind, welches Kind einzeln trainiert.
   Bis v455 lebte das alles nur im DOM und in tpCoaches – nach dem Neuladen war Finn nicht
   mehr am Torwart-Block, und der Hauptteil hatte wieder vier Felder. Kinder als kader.id. */
function tpSlotsMitZuordnung(){
  return tpSlotsAusZustand(_tpZustandJetzt());
}
/* ═══════════════════════════════════════════════════════════════════════════
   v542 – WER HAT ZULETZT GESPEICHERT, UND WIRD ER ÜBERSCHRIEBEN?

   Der Plan wird per Upsert auf das DATUM geschrieben, und tpPlanSaveDebounced
   speichert 1,2 Sekunden nach jeder Änderung automatisch. Wer am Freitag den Plan
   öffnete, den Peter am Donnerstag gebaut hatte, und eine Übung umstellte, hatte
   Peters Fassung überschrieben, bevor er den Speichern-Knopf auch nur ansah.

   Zwei Teile dagegen:
   1. `gespeichert_von` in der Tabelle, dazu eine ruhige Zeile unter der Terminwahl.
   2. Ein Abgleich des `updated_at`, das beim Laden galt. Weicht es ab, hat jemand
      anderes seither geschrieben – dann wird NICHT still überschrieben.

   Die Automatik schreibt in dem Fall gar nicht und sagt es einmal. Der Knopf fragt,
   weil ein bewusster Tipp etwas anderes ist als ein Nebeneffekt des Tippens.
   ═══════════════════════════════════════════════════════════════════════════ */
const TP_STAND={};                 // datum → {updated_at, von} wie zuletzt gesehen
let _tpKonfliktGemeldet="";        // damit die Automatik nicht bei jedem Tastendruck meckert
/* Was steht gerade auf dem Server? Gibt null zurück, wenn es keinen Plan gibt oder
   die Frage nicht beantwortet werden kann – dann wird wie bisher geschrieben. */
async function tpStandLesen(datum){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}&select=updated_at,gespeichert_von`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return null;
    const z=(await r.json())||[];
    return z.length?{updated_at:z[0].updated_at||"",von:z[0].gespeichert_von||""}:null;
  }catch(e){ return null; }
}
function tpStandRender(datum){
  const el=document.getElementById("tp-gespeichert"); if(!el)return;
  const s=TP_STAND[datum];
  if(!s||!s.updated_at){ el.innerHTML=""; return; }
  const d=new Date(s.updated_at);
  const wann=isNaN(d)?"":`${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})}, ${d.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})} Uhr`;
  /* Ohne Namen (Pläne von vor v542) wird kein Name erfunden – dann steht nur das Wann. */
  el.innerHTML=`<span style="font-size:var(--s-klein);color:var(--text3)">💾 Zuletzt gespeichert${s.von?` von <b>${esc(s.von)}</b>`:""}${wann?` · ${wann}`:""}</span>`;
}
/* Der Konflikt-Hinweis. Eigenes Overlay statt confirm(): die Meldung muss sagen, WER
   und WANN, und das passt in keinen Systemdialog. */
function tpKonfliktFragen(datum,stand){
  document.getElementById("tp-konflikt")?.remove();
  const d=new Date(stand.updated_at);
  const wann=isNaN(d)?"":`${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})} um ${d.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})} Uhr`;
  const m=document.createElement("div");
  m.id="tp-konflikt";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Plan wurde inzwischen geändert");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px";
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:420px;width:100%">
    <div style="font-size:var(--s-karte);font-weight:900;margin-bottom:8px">Der Plan wurde inzwischen geändert</div>
    <div style="font-size:var(--s-text);color:var(--text2);line-height:1.6;margin-bottom:14px">
      ${stand.von?`<b>${esc(stand.von)}</b> hat`:"Jemand hat"} ${wann?`am ${wann} `:""}für diesen Termin gespeichert, seit du ihn geöffnet hast.
      Speicherst du jetzt, wird diese Fassung vollständig ersetzt.</div>
    <button class="btn btn-p" onclick="tpKonfliktTrotzdem('${String(datum).replace(/'/g,"")}')" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)">Meine Fassung speichern</button>
    <button onclick="tpKonfliktHolen('${String(datum).replace(/'/g,"")}')" class="btn btn-sm" style="width:100%;min-height:48px;margin-top:8px;justify-content:center">Seine Fassung laden und meine verwerfen</button>
    <div style="display:flex;margin-top:8px"><button class="btn btn-sm" style="margin-left:auto;min-height:48px" onclick="document.getElementById('tp-konflikt').remove()">Erst mal nichts tun</button></div>
  </div>`;
  document.body.appendChild(m);   // Fokus-Trap greift über role="dialog" (core.js), kein eigener Aufruf nötig
}
async function tpKonfliktTrotzdem(datum){
  document.getElementById("tp-konflikt")?.remove();
  delete TP_STAND[datum];            // ohne Stand wird ohne Abgleich geschrieben
  await tpPlanSave(true);
}
async function tpKonfliktHolen(datum){
  document.getElementById("tp-konflikt")?.remove();
  _tpKonfliktGemeldet="";
  await tpPlanRestore(datum);
  toast("Fassung vom Server geladen");
}
async function tpPlanSave(erzwungen){
  if(!sbToken()){if(erzwungen)toast("Bitte zuerst als Trainer anmelden","err");return;}
  const datum=document.getElementById("tp-date")?.value; if(!datum){if(erzwungen)toast("Bitte einen Termin wählen","err");return;}
  const gen=_tpPlanGen;                 // v895: Stand, aus dem Plan und Slots stammen
  const plan=tpPlanEntries();
  const slots=tpSlotsMitZuordnung();
  /* v514: `versatz` gehört zur Zuordnung. Ohne ihn hielt die Schutzregel unten einen
     Plan, in dem NUR die Gruppen weitergerückt wurden, für leer – und speicherte ihn nie. */
  const zuordnung=slots.some(s=>s.trainer||s.coaches||s.tw||s.kind!=null||s.rolliert||s.versatz!=null);
  // Automatik: einen leeren Plan nie ueber einen vollen schreiben. Der Knopf darf immer.
  if(!plan.length&&!zuordnung&&!erzwungen)return;
  /* v542: Hat jemand anderes seit dem Laden geschrieben? Nur prüfen, wenn wir beim Laden
     überhaupt einen Stand gesehen haben – sonst gäbe es nichts zu vergleichen. */
  const gesehen=TP_STAND[datum];
  if(gesehen&&gesehen.updated_at){
    const jetzt=await tpStandLesen(datum);
    if(jetzt&&jetzt.updated_at&&jetzt.updated_at!==gesehen.updated_at){
      TP_STAND[datum]=jetzt; tpStandRender(datum);
      if(erzwungen){ tpKonfliktFragen(datum,jetzt); return; }
      /* Die Automatik schreibt NICHT und sagt es einmal je Termin. Stiller Verzicht wäre
         genauso falsch wie stilles Überschreiben – der Trainer tippt ja weiter. */
      if(_tpKonfliktGemeldet!==datum){
        _tpKonfliktGemeldet=datum;
        toast(`${jetzt.von||"Jemand"} hat diesen Plan inzwischen gespeichert – tippe auf „Plan speichern“`,"err");
      }
      return;
    }
  }
  try{
    const von=(typeof trainerMe==="function")?(await trainerMe()||null):null;
    /* v895: Inzwischen neu geöffnet oder eine Vorlage übernommen? Dann ist das Aufgenommene veraltet. */
    if(gen!==_tpPlanGen){ if(erzwungen)toast("Der Plan wurde inzwischen neu geladen – bitte noch einmal speichern","err"); return; }
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?on_conflict=datum`,{method:"POST",
      headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates,return=representation'},
      /* `slots` traegt die STRUKTUR der Einheit (welche Phasen, wie lang, was parallel)
         samt Zuordnung. Ohne sie kam beim zweiten Trainer nur die Uebungsauswahl an. */
      body:JSON.stringify({datum,plan,slots,gespeichert_von:von,updated_at:new Date().toISOString()})});
    if(r.ok||r.status===201){
      /* Den eigenen Schreibvorgang als neuen Stand merken – sonst hielte der nächste
         Abgleich die eigene Änderung für die eines anderen. */
      let zeile=null; try{ zeile=((await r.json())||[])[0]; }catch(e){}
      TP_STAND[datum]={updated_at:(zeile&&zeile.updated_at)||new Date().toISOString(),von:(zeile&&zeile.gespeichert_von)||von||""};
      tpEinsatzMerken(datum,plan);                   // v586: zählt sofort als Einsatz, wenn der Termin nicht in der Zukunft liegt
      _tpKonfliktGemeldet=""; _tpFehlerOffen=false;
      tpStandRender(datum);
      if(_tpFokus.offen&&_tpFokus.datum===datum)tpFokusSichern();   // v795: der Fokus war gewählt, bevor es die Zeile gab
    }
    if(erzwungen){
      if(r.ok||r.status===201){ toast("Plan gespeichert ✓"); if(typeof tpStartGespeichert==="function")tpStartGespeichert(datum); }   // v952: Startkarte klappt zu
      else toast("Plan nicht gespeichert – "+((r.status===401||r.status===403)?"kein Trainer-Recht":"Server antwortet "+r.status),"err");
    }
    if(!(r.ok||r.status===201))tpSpeicherFehler(datum);
  }catch(e){ if(erzwungen)toast("Kein Netz – Plan nicht gespeichert","err"); tpSpeicherFehler(datum); }
}
/* v797: Die Automatik schluckte Fehler still – am Platz ohne Netz stand weiter „Zuletzt gespeichert“,
   obwohl die letzten Änderungen nur auf dem Handy lagen. Jetzt steht dort die Warnung, und sobald
   das Netz zurück ist, wird noch einmal gespeichert. */
let _tpFehlerOffen=false;
function tpSpeicherFehler(datum){
  _tpFehlerOffen=true;
  const el=document.getElementById("tp-gespeichert");
  if(el)el.innerHTML=`<span role="status" style="font-size:var(--s-klein);color:var(--warn-text,#b45309);font-weight:700">⚠️ Nicht gespeichert – Netz fehlt. Wird nachgeholt, sobald es wieder da ist.</span>`;
}
window.addEventListener("online",()=>{ if(_tpFehlerOffen){ _tpFehlerOffen=false; if(typeof tpPlanSave==="function")tpPlanSave(false); } });
async function tpPlanLoad(datum){
  if(!sbToken())return [];
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}&select=plan`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return [];
    const rows=await r.json();
    return (rows[0]&&rows[0].plan)||[];
  }catch(e){return [];}
}
/* Eigene Funktion statt einer Erweiterung von tpPlanLoad: vier Stellen erwarten dort
   ein Uebungs-Array (Einheit bewerten, Eltern-Info, Sprachlob, Vorplanung). */
/* v892: false = nicht lesbar (ohne Anmeldung, Fehler, kein Netz) – dann bleibt die Seite, wie sie
   ist; null = gelesen, aber keine Struktur gespeichert (kein Plan oder Altbestand) – dann gilt das
   Grundgerüst. */
async function tpSlotsLoad(datum){
  if(!sbToken())return false;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}&select=slots`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return false;
    const rows=await r.json();
    const sl=rows[0]&&rows[0].slots;
    return (Array.isArray(sl)&&sl.length)?sl:null;   // Altbestand ohne Struktur: null
  }catch(e){return false;}
}
/* Weg B (Bucket-List, jetzt gebaut): den gespeicherten Plan beim Öffnen/Terminwechsel
   wieder in die Übungs-Dropdowns laden. Damit sind Übungen FEST pro Termin vorgemerkt
   und mehrere Einheiten im Voraus planbar. Zuordnung über das Phasen-Label; bei
   Form-Index-Drift (gelöschte eigene Übungen) wird der Eintrag lieber ausgelassen. */
/* v506: Der Kopf der Einheit – Schwerpunkt, Material, Beobachtung, Notiz für die
   Folgeeinheit. Er kommt aus dem Import (`trainingsplan.kopf`) und steht über der
   Zeitleiste, dort wo die Einheit anfängt. Aufklappbar: beim Planen ist er wichtig,
   während des Trainings kostet er nur Platz. */
/* ── v795 · Fokus der Einheit: „Verbesserung von …“ ───────────────────────────────────────────
   Charles 07.11.: Statt der Vorsätze aus dem eigenen Tagebuch (für die anderen Trainer ohne Belang) steht in Schritt 3
   der Fokus der Einheit – Chips zum Antippen, dazu ein freies Wort. Die Auswahl kommt aus dem Ausbildungskonzept U9
   (die sechs Leitfragen) und den Übungskategorien der App; sie ist NICHT aus der Trainingsphilosophie Deutschland
   abgeschrieben (deren Seiten waren beim Bauen nicht abrufbar). Gespeichert in `trainingsplan.kopf.fokus`
   ({keys:[…], text:""}) – ohne Schemaänderung; alle Trainer sehen denselben Fokus, im Tagebuch steht er im Auslöser.
   Die eigenen Vorsätze aus dem Tagebuch bleiben darunter, zugeklappt. */
const TP_FOKUS=[["ballbesitz","Ball behalten"],["dribbling","Dribbling & 1 gegen 1"],["abschluss","Torabschluss"],["passspiel","Passspiel"],
  ["anbieten","Anbieten & Freilaufen"],["defensive","Defensivverhalten"],["wahrnehmung","Wahrnehmung & Kopf hoch"],
  ["taktik","Taktik & Grundordnung"],["umschalten","Umschalten & Pressing"],["torwart","Torwart"],["mindset","Spaß & Mindset"]];
let _tpFokus={keys:[],text:"",datum:null,offen:false}, _tpFokusTimer=null;
function tpFokusLabels(f){
  if(!f||typeof f!=="object")return "";
  const namen=(Array.isArray(f.keys)?f.keys:[]).map(k=>(TP_FOKUS.find(x=>x[0]===k)||[])[1]).filter(Boolean);
  const t=String(f.text||"").trim(); if(t)namen.push(t);
  return namen.join(", ");
}
/* v820: Der Fokus ist zugeklappt eine Zeile („Fokus der Einheit: …“). Offen belegten die elf Chips am Handy
   fast einen Bildschirm, bevor der erste Block kam. Ob die Zeile offen steht, merkt sich _tpFokusAuf, damit ein
   Tipp auf einen Chip (rendert neu) sie nicht wieder zuklappt. Die Vorsätze aus dem Tagebuch stehen darunter,
   außerhalb der Klappe – sonst lägen sie zwei Tipps tief. */
let _tpFokusAuf=false;
function tpFokusRender(){
  const box=document.getElementById("tp-fokus"); if(!box)return;
  const f=_tpFokus, gewaehlt=tpFokusLabels(f);
  box.innerHTML=`<div class="tp-fokus-karte" style="background:var(--surface);border:1px solid var(--rand-bedien);border-left:4px solid var(--fam-training);border-radius:var(--rl);padding:2px 12px;margin:6px 0 10px">
    <details id="tp-fokus-d"${_tpFokusAuf?" open":""} ontoggle="_tpFokusAuf=this.open">
    <summary style="cursor:pointer;min-height:48px;display:flex;align-items:center;gap:8px;font-size:var(--s-text);font-weight:800;list-style:none"><span style="flex:1;min-width:0">🎯 Fokus der Einheit: <span id="tp-fokus-gewaehlt" style="font-weight:600;color:var(--text2)">${gewaehlt?esc(gewaehlt):"noch keiner – antippen"}</span></span><span aria-hidden="true" style="color:var(--text2)">▾</span></summary>
    <div style="font-size:var(--s-klein);color:var(--text2)">Verbesserung von … – alle Trainer sehen den Fokus.</div>
    <div role="group" aria-label="Fokus der Einheit" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
      ${TP_FOKUS.map(([k,l])=>{const an=f.keys.includes(k);return `<button type="button" aria-pressed="${an}" onclick="tpFokusToggle('${k}')" style="min-height:44px;padding:0 12px;border:${an?"2px solid var(--fam-training)":"1px solid var(--rand-bedien)"};border-radius:22px;background:${an?"var(--surface2)":"var(--surface)"};color:var(--text);font-family:inherit;font-size:var(--s-text);font-weight:${an?800:600};cursor:pointer">${an?"✓ ":""}${esc(l)}</button>`;}).join("")}
    </div>
    <input type="text" id="tp-fokus-text" maxlength="80" value="${esc(f.text||"")}" oninput="tpFokusTextAendern(this.value)" placeholder="Eigener Fokus (optional), z. B. Torwartspiel mit dem Fuß" aria-label="Eigener Fokus" style="width:100%;box-sizing:border-box;min-height:44px;margin:8px 0 10px;padding:0 10px;border:var(--border-s);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)">
    </details>
    <details id="tp-vorsaetze-d" hidden style="border-top:1px solid var(--border)"><summary style="cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:var(--s-text);font-weight:700;color:var(--text2)">Eigene Vorsätze aus dem Tagebuch</summary><div id="tp-vorsaetze"></div></details>
  </div>`;
}
function tpFokusToggle(k){
  const i=_tpFokus.keys.indexOf(k); if(i>=0)_tpFokus.keys.splice(i,1); else _tpFokus.keys.push(k);
  const t=document.getElementById("tp-fokus-text"), v=t?t.value:_tpFokus.text;
  tpFokusRender(); const t2=document.getElementById("tp-fokus-text"); if(t2)t2.value=v;
  tpFokusVorsaetze();
  clearTimeout(_tpFokusTimer); _tpFokusTimer=setTimeout(tpFokusSichern,600);
}
function tpFokusTextAendern(v){ _tpFokus.text=String(v||"").slice(0,80); const g=document.getElementById("tp-fokus-gewaehlt"); if(g)g.textContent=tpFokusLabels(_tpFokus)||"noch keiner – antippen"; clearTimeout(_tpFokusTimer); _tpFokusTimer=setTimeout(tpFokusSichern,900); }
async function tpFokusSichern(){
  clearTimeout(_tpFokusTimer);
  const datum=_tpFokus.datum; if(!datum||!sbToken())return;
  const stand={keys:_tpFokus.keys.slice(),text:_tpFokus.text||""};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}&select=kopf`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return;
    const rows=(await r.json())||[];
    if(!rows[0]){ _tpFokus.offen=true; return; }   // noch kein Plan für den Tag: wird beim Speichern des Plans nachgetragen
    const kopf=Object.assign({},rows[0].kopf||{},{fokus:stand});
    const w=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}`,{method:"PATCH",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({kopf})});
    _tpFokus.offen=!(w.ok||w.status===204);
  }catch(e){ _tpFokus.offen=true; }
}
async function tpFokusVorsaetze(){
  const d=document.getElementById("tp-vorsaetze-d"); if(!d||typeof tbFokusInto!=="function")return;
  try{ await tbFokusInto("tp-vorsaetze",_tpFokus.datum,"plan"); }catch(e){}
  const inh=document.getElementById("tp-vorsaetze"); const dd=document.getElementById("tp-vorsaetze-d");
  if(dd&&inh)dd.hidden=!inh.children.length;
}
async function tpKopfLaden(datum){
  const box=document.getElementById("tp-kopf"); if(!box)return;
  box.innerHTML="";
  datum=datum||document.getElementById("tp-date")?.value;
  _tpFokus={keys:[],text:"",datum:datum||null,offen:false};
  tpFokusRender();
  tpFokusVorsaetze();   // v712: Trainerkreislauf (Welle 2), seit v795 zugeklappt unter dem Fokus
  if(!datum||!sbToken())return;
  let k=null;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}&select=kopf`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return;
    const rows=(await r.json())||[];
    k=(rows[0]&&rows[0].kopf)||null;
  }catch(e){return;}
  if(_tpFokus.datum===datum&&k&&k.fokus&&typeof k.fokus==="object"){   // nur übernehmen, wenn der Trainer inzwischen nichts gewählt hat
    if(!_tpFokus.keys.length&&!_tpFokus.text){ _tpFokus.keys=Array.isArray(k.fokus.keys)?k.fokus.keys.filter(x=>TP_FOKUS.some(f=>f[0]===x)):[]; _tpFokus.text=String(k.fokus.text||"").slice(0,80); tpFokusRender(); tpFokusVorsaetze(); }
  }
  tpKopfRender(k);
}
/* v867 (Charles 18.11., Bestandsaufnahme 5.8): „🎒 Mitnehmen“ – aus den Skizzen der gewählten Übungen gezählt.
   Je Block die Summe über alle Felder (ein paralleler Torwart-/Individual-Block zählt zu seinem Hauptteil dazu),
   über die Einheit das Größte, weil Material zwischen den Blöcken wandert. Bälle: einer je Kind.
   Tor mit Jugendtor-Marke oder ab 32 Breite = Tor, schmaler = Minitor. Feldmarkierung (Zonen, Linien) zählt nicht.
   Eine eigene Angabe (kopf.material) gilt vor dem Vorschlag und lässt sich hier setzen. */
const TP_MAT_NAMEN=[["tore","Tor","Tore"],["minitore","Minitor","Minitore"],["huetchen","Hütchen","Hütchen"],["stangen","Stange","Stangen"],
  ["teller","Teller","Teller"],["dummys","Dummy","Dummys"],["leitern","Leiter","Leitern"],["matten","Skillmatte","Skillmatten"],["gymbaelle","Gymnastikball","Gymnastikbälle"]];   // v968
function tpMaterialVonSpec(sp){
  const m={tore:0,minitore:0,huetchen:0,stangen:0,teller:0,dummys:0,leitern:0,matten:0,gymbaelle:0}; if(!sp)return m;
  (sp.tor||[]).forEach(t=>{ if(t[4]==="j"||Number(t[3])>=32)m.tore++; else m.minitore++; });
  m.huetchen+=(sp.h||[]).length;
  (sp.dtor||[]).forEach(t=>{ if(t[4]==="s")m.stangen+=2; else m.huetchen+=2; });
  (sp.ger||[]).forEach(g=>{ const t=g[2]; if(t==="stange")m.stangen++; else if(t==="teller")m.teller++; else if(t==="dummy")m.dummys++; else if(t==="matte")m.matten++; else if(t==="gymball")m.gymbaelle++; });
  m.leitern+=(sp.leiter||[]).length;
  return m;
}
function tpMaterialZaehlen(){
  const alle=tpAllForms(), slots=(typeof tpSlots!=="undefined"?tpSlots:[]);
  const jeSlot=slots.map(()=>({tore:0,minitore:0,huetchen:0,stangen:0,teller:0,dummys:0,leitern:0,matten:0,gymbaelle:0}));
  const ohne=new Set(); let gezaehlt=0;
  slots.forEach((s,si)=>{
    tpWahlFelder(si).forEach(id=>{   // v883: Wahl aus dem Zustand
      const i=tpWahlIdx(id); if(i==null)return; const f=alle[i]; if(!f)return;
      const sp=_skzSpecSicher(f); if(!sp){ ohne.add(f.name); return; }
      gezaehlt++; const m=tpMaterialVonSpec(sp); Object.keys(m).forEach(k=>jeSlot[si][k]+=m[k]);
    });
  });
  // Parallele Blöcke laufen gleichzeitig mit ihrem Hauptteil: dazurechnen
  slots.forEach((s,si)=>{ if(s&&s.parallelZu!=null&&jeSlot[s.parallelZu]){ Object.keys(jeSlot[si]).forEach(k=>{ jeSlot[s.parallelZu][k]+=jeSlot[si][k]; jeSlot[si][k]=0; }); } });
  const summe={tore:0,minitore:0,huetchen:0,stangen:0,teller:0,dummys:0,leitern:0,matten:0,gymbaelle:0};
  jeSlot.forEach(m=>Object.keys(m).forEach(k=>{ if(m[k]>summe[k])summe[k]=m[k]; }));
  const kinder=(typeof _tgPool==="function")?_tgPool().namen.length:0;
  return {summe,ohne:[...ohne],gezaehlt,baelle:kinder};
}
function tpMaterialText(z){
  const teile=TP_MAT_NAMEN.filter(([k])=>z.summe[k]>0).map(([k,e,m])=>`${z.summe[k]} ${z.summe[k]===1?e:m}`);
  teile.push(z.baelle?`${z.baelle} Bälle`:"ein Ball je Kind");
  return teile.join(", ");
}
function tpMaterialRender(){
  const box=document.getElementById("tp-material"); if(!box)return;
  const k=window._tpKopfAkt||null, eigen=String((k&&k.material)||"").trim();
  const knopf=`<button type="button" class="btn btn-sm" onclick="tpMaterialEigen()" style="min-height:44px" aria-label="Material selbst eintragen">✏️ Ändern</button>`;
  if(eigen){
    box.innerHTML=`<div class="tp-material" style="display:flex;align-items:flex-start;gap:8px;padding:6px 10px;margin:0 0 8px;border:var(--border-s);border-radius:10px;font-size:var(--s-text);line-height:1.5">
      <span aria-hidden="true">🎒</span><span style="flex:1;min-width:0"><b>Mitnehmen:</b> ${esc(eigen)}<span style="display:block;font-size:var(--s-klein);color:var(--text3)">eigene Angabe – leer speichern holt den Vorschlag zurück</span></span>${knopf}</div>`;
    return;
  }
  const z=tpMaterialZaehlen();
  if(!z.gezaehlt&&!z.ohne.length){ box.innerHTML=""; return; }
  const ohne=z.ohne.length?` <span style="color:var(--text3)">· ohne Skizze: ${z.ohne.length} ${z.ohne.length===1?"Übung":"Übungen"}</span>`:"";
  box.innerHTML=`<div class="tp-material" style="display:flex;align-items:flex-start;gap:8px;padding:6px 10px;margin:0 0 8px;border:var(--border-s);border-radius:10px;font-size:var(--s-text);line-height:1.5">
    <span aria-hidden="true">🎒</span><span style="flex:1;min-width:0"><b>Mitnehmen:</b> ${esc(tpMaterialText(z))}${ohne}<span style="display:block;font-size:var(--s-klein);color:var(--text3)">aus den Skizzen gezählt, ohne Feldmarkierung</span></span>
    ${knopf}
  </div>`;
}
async function tpMaterialEigen(){
  const datum=document.getElementById("tp-date")?.value; if(!datum)return;
  const vorschlag=tpMaterialText(tpMaterialZaehlen()), jetzt=String((window._tpKopfAkt&&window._tpKopfAkt.material)||"").trim();
  const t=await frageText({emoji:"🎒",titel:"Material für diese Einheit",sub:"Leer lassen = Vorschlag aus den Skizzen.",wert:jetzt||vorschlag,ja:"Übernehmen"});   // v874: eigenes Fenster statt Systemdialog
  if(t==null)return;
  const material=String(t).trim().slice(0,300);
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}&select=kopf`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)throw new Error("lesen");
    const rows=(await r.json())||[];
    if(!rows[0]){ if(typeof toast==="function")toast("Erst den Plan speichern, dann das Material eintragen."); return; }
    const kopf=Object.assign({},rows[0].kopf||{}); if(material&&material!==vorschlag)kopf.material=material; else delete kopf.material;
    const w=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}`,{method:"PATCH",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({kopf})});
    if(!(w.ok||w.status===204))throw new Error("schreiben");
    tpKopfRender(kopf); if(typeof toast==="function")toast("🎒 Material gespeichert");
  }catch(e){ if(typeof toast==="function")toast("Material konnte nicht gespeichert werden – bitte erneut versuchen."); }
}
function tpKopfRender(k){
  window._tpKopfAkt=k||null;   // v867: die Materialzeile weicht einer eigenen Angabe
  try{ tpMaterialRender(); }catch(e){}
  const box=document.getElementById("tp-kopf"); if(!box)return;
  const zeilen=[["\u{1F3AF}","Schwerpunkt",k&&k.schwerpunkt],["\u{1F392}","Material",document.getElementById("tp-material")?"":(k&&k.material)],   // v867: Material steht in der eigenen Zeile
                ["\u{1F440}","Beobachtung",k&&k.beobachtung],["\u27A1\uFE0F","F\u00fcr die Folgeeinheit",k&&k.notiz_folge]]
                .filter(z=>String(z[2]||"").trim());
  if(!zeilen.length){ box.innerHTML=""; return; }
  box.innerHTML=`<details class="tp-tipp" style="margin:4px 0 8px" open>
    <summary>\u{1F4CB} Zur Einheit<span style="font-weight:400;color:var(--text3)"> \u2013 ${zeilen.length} Notiz${zeilen.length===1?"":"en"}</span></summary>
    <div>${zeilen.map(z=>`<div style="display:flex;gap:8px;padding:3px 0;font-size:var(--s-text);line-height:1.5"><span style="flex:0 0 auto">${z[0]}</span><span><b>${esc(z[1])}:</b> ${esc(z[2])}</span></div>`).join("")}</div>
  </details>`;
}
async function tpPlanRestore(datum){
  datum=datum||document.getElementById("tp-date")?.value; if(!datum)return;
  if(window._tpKlappDatum!==datum){ window._tpKlappDatum=datum; _tpOffen.clear(); _tpAlleOffen=false; }   // v857: neuer Termin, neue Übersicht
  const lauf=++_tpRestoreLauf;
  clearTimeout(_tpPlanTimer);            // eine noch ausstehende Speicherung des VORIGEN Termins gehört nicht hierher
  _tpPlanGen++;                          // v895: eine schon laufende ebenso nicht
  _tpRestoring=true;
  try{ await _tpPlanRestoreIntern(datum,lauf); }
  finally{
    if(lauf===_tpRestoreLauf)_tpRestoring=false;
  }
}
/* Gilt dieser Lauf noch? Wer schnell von A nach B tippt, startet zwei Läufe; der ältere
   darf nach seinem Warten nichts mehr zeichnen – sonst stünde die Struktur von A unter B. */
let _tpStrukturDatum=null;   // v892: Termin, dessen Struktur gerade auf der Seite steht
function _tpRestoreGilt(datum,lauf){ return lauf===_tpRestoreLauf&&(document.getElementById("tp-date")?.value||datum)===datum; }
async function _tpPlanRestoreIntern(datum,lauf){
  /* v542: Den Stand merken, der beim Öffnen galt. Nur dagegen kann tpPlanSave später
     erkennen, ob jemand anderes zwischendurch geschrieben hat. Ohne diesen Griff wäre
     der Abgleich wertlos: ein Plan, der nie geladen wurde, hat keinen Bezugspunkt. */
  tpStandLesen(datum).then(s=>{ if(s)TP_STAND[datum]=s; else delete TP_STAND[datum]; tpStandRender(datum); });
  tpKopfLaden(datum);   // v506: Kopf der Einheit über der Zeitleiste – unabhängig vom Plan
  if(!_tpEinsatz)tpEinsatzLaden();   // v586: Einsatz-Historie für Auswahl und Zeilen unter den Feldern
  /* Reihenfolge ist entscheidend: erst die Phasen herstellen, dann die Uebungen
     einsetzen. Andersherum gaebe es die Auswahlfelder noch gar nicht, in die sie
     gehoeren - und die Zuordnung ueber das Phasen-Label ginge ins Leere. */
  /* v608: Erst die Trainer-Rückmeldungen DIESES Termins abwarten. Das Zeichnen rechnet
     aus den angehakten Trainern die Zahl der Felder; mit den Haken des vorigen Termins
     fehlten Felder, und Einträge ohne Feld fielen weg. */
  if(typeof tpRsvpBereit==="function")await tpRsvpBereit(datum);
  if(!_tpRestoreGilt(datum,lauf))return;
  // v650: Einheit des Trainingsblocks für diesen Termin – nach den Zusagen, denn der Aufbau richtet sich nach der Kinderzahl
  if(typeof blockPlanKarte==="function")blockPlanKarte(datum);
  const slots=await tpSlotsLoad(datum);
  if(!_tpRestoreGilt(datum,lauf))return;
  if(slots){
    /* v884: Struktur und Zuordnung über den Zustand (tpZustandLaden), VOR dem Zeichnen – denn das
       Zeichnen liest tpCoaches und rechnet daraus die Felder. Alte `durchgaenge` werden dabei zur
       Kette (bisher ein setTimeout aus dem Zeichnen, der während des Ladens unten lief). */
    /* v906: Beim Wechsel des Termins gehört auch die Auswahl samt Vorlagen-Marken (station/alle) zum neuen Termin.
       Bisher wurden nur die Übungen geleert, die Marken gleichnamiger Felder blieben vom vorigen Termin stehen und
       gingen bei der nächsten Speicherung als `station` mit. Die eigenen Marken kommen aus dem gespeicherten Plan.
       Derselbe Termin erneut geöffnet behält den Stand, an dem gerade geplant wird (wie v892). */
    if(_tpStrukturDatum!==datum)Object.keys(TP_ZUSTAND.wahl).forEach(k=>delete TP_ZUSTAND.wahl[k]);
    const info=tpZustandLaden(slots);   // v886: samt Torwart-Haken und Einzelkind
    _tpStrukturDatum=datum;
    tpRenderTimeline();
    if(typeof toast==="function")info.meldungen.forEach(m=>toast(m));
  }else if(slots===null&&_tpStrukturDatum!==datum){
    /* v892 (Fehlerbild 6, Charles 19.11.): Ein Termin ohne gespeicherte Struktur startet mit dem
       Grundgerüst – nicht mit Blöcken, Trainern, Torhütern, Kind und Übungen des zuvor geöffneten
       Termins (die bei der ersten Änderung hier gespeichert worden wären). Altpläne ohne Struktur
       hängen ohnehin an den Namen des Grundgerüsts. Nur beim Wechsel des Termins: öffnet derselbe
       Termin neu (Gruppen fertig, Tab erneut), bleibt die Struktur, an der gerade geplant wird. */
    _tpStrukturDatum=datum;
    Object.keys(TP_ZUSTAND.wahl).forEach(k=>delete TP_ZUSTAND.wahl[k]);
    tpZustandLaden(TP_PHASEN.map(s=>({...s})));
    tpRenderTimeline();
  }
  const plan=await tpPlanLoad(datum);
  if(!_tpRestoreGilt(datum,lauf))return;
  const r=tpZustandLaden(null,plan);
  if(r.felder)_tpWahlGeladenZeigen(r);
  /* v940: oben der fertige Plan; Zu- und Absagen seit dem Speichern passen ihn selbst an (md-block.js, Welle 2 – geprüft) */
  if(typeof tpStartNachLaden==="function"&&_tpRestoreGilt(datum,lauf))tpStartNachLaden(datum);
}
/* ═══ v884 · 4.8 Schritt 5 – ÖFFNEN ÜBER DEN ZUSTAND ═══════════════════════════════════════
   tpZustandLaden(slots, plan) – rein: kein DOM, kein Zeichnen, kein Speichern.
   slots (gespeicherte Struktur oder null = Struktur bleibt; v892: ein Termin ohne Struktur ruft es mit
     dem Grundgerüst TP_PHASEN): setzt tpSlots und
     tpCoaches (Feld-Trainer, Trainer am Torwart-/Einzelblock), ordnet parallele Blöcke und
     Namen wie das Zeichnen und macht alte `durchgaenge` zur Kette (v621).
   plan (gespeicherte Einträge; undefined = Wahl noch nicht laden): setzt TP_ZUSTAND.wahl.
     Die Felder kommen aus dem Modell (tpFelderZahl, Reihenfolge wie auf der Seite), nicht aus
     vorhandenen Auswahlfeldern. Der Algorithmus ist der bisherige, Schritt für Schritt:
     erst leeren (die Übung, nicht die Marken – wie früher am Auswahlfeld), dann je Eintrag über
     block/feld, sonst station, sonst alleFelder, sonst das erste freie Feld mit gleichem
     slotLabel; nach jedem Setzen erben die Durchgänge (wie tpOnSelectChange); danach die
     Stationen-Wiederholung (v568). v894: Was das Feld nicht anbietet, bleibt mit Hinweis (Fehlerbild 5
     behoben); eine Dublette bleibt an Block/Feld; eigene Einträge im Durchgang erben nicht.
   Felder und Trainerauswahl gelten so, wie das Zeichnen sie zuletzt vorgefunden hat (_tpFelderStand).
   Rückgabe: {index, meldungen} für slots; {felder, gesetzt} für plan (felder null: kein Feld, nichts geleert). */
function tpZustandLaden(slots,plan){
  const out={index:null,meldungen:[],felder:null,gesetzt:[]};
  if(slots){
    tpSlots.length=0;
    slots.forEach(s=>tpSlots.push({...s}));
    tpCoaches={};
    slots.forEach((s,si)=>{
      if(Array.isArray(s.coaches))s.coaches.forEach((t,p)=>{if(t)tpCoaches[`tp-form-${si}-${p}`]=t;});
      if(s.trainer)tpCoaches[`tp-form-${si}-0`]=s.trainer;
    });
    out.index=slots.map((_,i)=>i);
    tpSlots.forEach(s=>{ if(s&&s.label){ const l=tpOhneFreiEng(s.label); if(l!==s.label)s.label=l; } });   // v623, wie beim Zeichnen
    _tpParallelOrdnen();
    /* v621: alte Durchgänge (ein Block, Zeit geteilt) → Kette, wie tpDurchgaengeSetzen, aber ohne Seite */
    const ordnen=reihe=>{ const nv=_tpReihenfolgeAnwenden(reihe); out.index=out.index.map(i=>i==null||nv[i]==null?null:nv[i]); _tpParallelOrdnen(); };
    for(let guard=0;guard<10;guard++){
      const alt=tpSlots.findIndex(s=>s&&!s.kette&&Number(s.durchgaenge)>1); if(alt<0)break;
      const n=Number(tpSlots[alt].durchgaenge); delete tpSlots[alt].durchgaenge;
      const vorher=_tpGesamtMin();
      const r=_tpDurchgaengeKern(alt,n,ordnen);
      const nachher=_tpGesamtMin();
      if(r.neu)out.meldungen.push(`${r.neu===1?"Ein Hauptteil":r.neu+" Hauptteile"} als Durchgang angelegt – die Einheit dauert jetzt ${nachher} statt ${vorher} Min.`);
      else if(r.weg)out.meldungen.push(`Durchgang entfernt – die Einheit dauert jetzt ${nachher} Min.`);
    }
    TP_ZUSTAND.tw={}; TP_ZUSTAND.kind={}; TP_ZUSTAND.roll={};   // v892: nichts vom zuvor geöffneten Termin (Fehlerbild 6)
    _tpTwKindLaden(slots,out.index);   // v886: Torwart-Haken und Einzelkind (vorher nach dem Zeichnen im DOM)
  }
  if(plan===undefined)return out;
  /* Neue Struktur in derselben Runde (ohne Zeichnen dazwischen): was das Zeichnen täte – Felder, die
     es nicht mehr gibt, fallen weg, Durchgänge erben. Ohne neue Struktur gilt der Stand, wie er ist
     (wie bisher: geleert und eingesetzt wurde auf der Seite, wie sie gerade stand). */
  if(slots){ _tpWahlBereinigen(); _tpKetteNachziehen(); }
  const felder=_tpAlleFelder();
  if(!felder.length)return out;
  out.felder=felder.map(f=>f.id);
  const wahl=TP_ZUSTAND.wahl, allForms=tpAllForms(), menge={};
  /* v548: ERST LEEREN, dann einsetzen – der gespeicherte Plan ist die Wahrheit. Kein Griff von Hand:
     keine Speicherung (das Öffnen schreibt nichts). Die Marken bleiben wie früher am Auswahlfeld. */
  felder.forEach(f=>{ const w=wahl[f.id]; if(w&&w.i!=null)tpWahlSetzen(f.id,null,{station:w.station,alle:w.alle,erbt:w.erbt}); });
  if(!plan||!plan.length)return out;
  const belegt=new Set(), gesetzt=[];
  const frei=f=>!belegt.has(f.id)&&tpWahlIdx(f.id)==null;
  /* v894: Ein Feld im Durchgang, das nur die Übung des Kopfes erbt, ist für einen eigenen Eintrag frei –
     sonst ersetzte die geerbte Übung die eigene still (alte `durchgaenge`, Fehlerbild 5). */
  const freiFuerEintrag=f=>!belegt.has(f.id)&&(tpWahlIdx(f.id)==null||!!(wahl[f.id]&&wahl[f.id].erbt));
  /* Setzen wie früher „el.value=…; tpOnSelectChange(el)“ samt Marken des Eintrags: eine Übung, die das
     Feld nicht anbietet, belegt es und bleibt leer; die Marken des Feldes bleiben, die des Eintrags
     kommen dazu (v608); danach erben die Durchgänge. */
  /* v894 (Fehlerbild 5): Eine Übung, die das Feld nicht (mehr) anbietet, bleibt – mit Hinweis am Feld
     (Projektion, v893); nur eine Übung, die es gar nicht mehr gibt, bleibt leer. Ein eigener Eintrag
     erbt nicht vom Kopf des Durchgangs (gleicher Wert wie der Kopf gilt weiter als geerbt). */
  const setzen=(f,fi,e)=>{
    const w=wahl[f.id]||{};
    belegt.add(f.id);
    const ok=tpWahlZulaessig(f.si,fi,menge)||tpWahlMoeglich(fi);
    tpWahlSetzen(f.id,ok?fi:null,{station:(e&&e.station!=null)?e.station:w.station,alle:(e&&e.alleFelder)||w.alle,erbt:(e&&ok)?false:w.erbt});
    _tpKetteNachziehen();
    out.gesetzt.push(f.id);
  };
  plan.forEach(e0=>{
    /* v586: Der Name entscheidet, welche Übung gemeint ist; der gespeicherte Index ist nur ein Hinweis. */
    const fi=tfIndexVon(e0); if(fi<0)return;
    const e=Object.assign({},e0,{formIdx:fi});
    const passend=felder.filter(f=>freiFuerEintrag(f)&&((tpSlots[f.si]||{}).label||"")===(e.slotLabel||""));
    /* v608: Block und Feld genau dorthin – sofern der Block dort noch denselben Namen trägt.
       v894 (Fehlerbild 5): auch, wenn das Feld schon belegt ist – eine Dublette bleibt an ihrem Platz,
       statt ins nächste freie Feld des Blocks zu rutschen. */
    if(e.block!=null&&e.feld!=null){
      const id=`tp-form-${e.block}-${e.feld}`, f=felder.find(x=>x.id===id), slotHier=tpSlots[e.block];
      if(f&&slotHier&&(slotHier.label||"")===(e.slotLabel||"")){
        setzen(f,fi,e);
        if(e.station!=null)gesetzt.push({si:+e.block,station:Number(e.station),formIdx:fi});
        return;
      }
    }
    /* Paket B: Stationsnummer → genau dieses Feld; gibt es das Feld nicht, fällt die Station weg. */
    if(e.station!=null){
      const ziel=passend.find(x=>new RegExp(`-${e.station}$`).test(x.id));
      if(!ziel)return;
      setzen(ziel,fi,e);
      gesetzt.push({si:ziel.si,station:Number(e.station),formIdx:fi});
      return;
    }
    /* Paket A: „gilt für alle Felder“ – nur die Felder DESSELBEN Blocks. */
    if(e.alleFelder&&passend.length){
      passend.filter(x=>x.si===passend[0].si).forEach(x=>setzen(x,fi,e));
      return;
    }
    /* v548: kein Ausweichen in eine fremde Phase. */
    if(!passend.length)return;
    setzen(passend[0],fi,e);
  });
  /* v568: Stationen wiederholen sich, wenn es mehr Felder als Stationen gibt (Feld 3 → Station 1 …). */
  const jeSlot={};
  gesetzt.forEach(g=>{ (jeSlot[g.si]=jeSlot[g.si]||[]).push(g); });
  Object.keys(jeSlot).forEach(si=>{
    const liste=jeSlot[si].slice().sort((a,b)=>a.station-b.station);
    if(!liste.length)return;
    felder.forEach(f=>{
      if(!frei(f)||String(f.si)!==String(si))return;
      const e=liste[f.p%liste.length];
      if(e.formIdx==null||!allForms[e.formIdx])return;
      setzen(f,e.formIdx,null);
    });
  });
  return out;
}
/* Nach dem Laden der Wahl: die Seite folgt dem Zustand (Wert, Marken, Picker-Knopf), die Zeile unter
   jedem gesetzten Feld zeigt die Einsatz-Historie, geleerte nichts mehr; Hinweise wie nach einer Wahl. */
function _tpWahlGeladenZeigen(r){
  _tpWahlAufSeite(false);
  const gesetzt=new Set(r.gesetzt);
  r.felder.forEach(id=>{ const h=document.getElementById(id+"-hist"); if(!h)return; const i=tpWahlIdx(id); h.innerHTML=(gesetzt.has(id)&&i!=null&&typeof tpExerciseHistoryHtml==="function")?tpExerciseHistoryHtml(i):""; });
  if(!r.gesetzt.length)return;
  try{ tpMaterialRender(); }catch(e){}   // v867 · v887: sofort (der Zustand ist schon gesetzt); Öffnen speichert nicht
  if(typeof tpKgHintAll==="function")tpKgHintAll();
  r.gesetzt.forEach(id=>{ if(typeof tpGruppeHinweis==="function")tpGruppeHinweis(id); if(typeof tpBetreuungHinweis==="function")tpBetreuungHinweis(id); });
}
/* Terminwahl des Trainingsplans: die nächsten sechs Trainings als Kacheln, je mit
   Plan-Status (✅ geplant / 📝 offen) und der Marke, welcher gerade bearbeitet wird.

   v538: Das Dropdown darüber ist entfallen. Es zeigte exakt dieselbe Liste ein zweites
   Mal – terminSelectFill füllte es mit {types:["training"],future:true}, also mit genau
   den Terminen, die hier als Kachel stehen. `#tp-date` bleibt als UNSICHTBARER Speicher
   im shell.html: fünfundzwanzig Stellen lesen das Datum daraus, von der Nettospielzeit
   bis zum Stationstimer. Alle übrigen Termine – auch vergangene – stehen unter
   Orga → Termine; geplant wird bewusst nur nach vorn. */
const TP_VORPLAN_MAX=6;
async function tpVorplanLoad(){
  const el=document.getElementById("tp-vorplan"); if(!el)return;
  const heute=isoLokal();
  const rows=(await _termineSelLoad()).filter(t=>t.typ==="training"&&t.datum>=heute)
    .sort((a,b)=>a.datum<b.datum?-1:1).slice(0,TP_VORPLAN_MAX);
  const kopf="";   // v687: die Schritt-Überschrift „1 Termin“ darüber sagt es schon
  /* Ohne Termin keine Terminwahl: ein Satz und der Weg dorthin, wo Termine entstehen.
     Vorher stand hier bei weniger als zwei Terminen einfach nichts – zusammen mit dem
     entfallenen Dropdown wäre der Trainingsplan damit unbedienbar geworden. */
  if(!rows.length){
    el.innerHTML=kopf+`<div style="font-size:var(--s-text);color:var(--text3);line-height:1.5">Kein Training in Sicht. Termine legst du unter <b>Orga → Termine</b> an.</div>`;
    return;
  }
  let geplant=new Set();
  try{const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=in.(${rows.map(t=>t.datum).join(",")})&select=datum`,{headers:sbAuthHeaders()});
    if(r.ok)((await r.json())||[]).forEach(x=>geplant.add(String(x.datum)));}catch(e){}
  const aktiv=document.getElementById("tp-date")?.value||"";
  el.innerHTML=kopf+`<div style="display:flex;gap:6px;flex-wrap:wrap">${rows.map(t=>{
      const on=geplant.has(t.datum), hier=t.datum===aktiv;
      const d=new Date(t.datum+"T00:00:00");
      const lbl=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]+" "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
      /* Der gewählte Termin trägt kräftigeren Rahmen UND den Zusatz „gewählt" – Farbe
         darf nie der einzige Bedeutungsträger sein (CLAUDE.md). Ohne das Dropdown wäre
         sonst nicht mehr erkennbar, welchen Termin man gerade plant.
         48 px statt der 36 px eines Listenknopfes: das hier ist jetzt die einzige
         Terminwahl der Seite und kein Beiwerk mehr (cockpit-ui). */
      const rand=hier?"border-color:var(--text);border-width:2px;font-weight:900":(on?"border-color:#16a34a;color:#15803d":"");
      return `<button onclick="tpVorplanJump('${t.datum}')" class="btn btn-sm" aria-pressed="${hier}" style="min-height:48px;font-size:var(--s-text);${rand}">${on?"✅":"📝"} ${lbl}${hier?" · gewählt":""}</button>`;
    }).join("")}</div>`;
}
function tpVorplanJump(datum){
  if(typeof terminSelectEnsure==="function")terminSelectEnsure("tp-date",datum);
  /* v475: sel.value= loest kein change aus – Trainer-Chips, Quelle und Prognose blieben
     vom vorherigen Tag stehen, nur der Plan wechselte. Jetzt der ganze Tag. */
  tpTrainerRsvpLaden(datum);
  tpPlanRestore(datum);
  tpVorplanLoad();   // v538: die Marke „gewählt" muss mitwandern
}

/* ═══════════════════════════════════
   F5: TRAININGS-STATIONSTIMER – die Plan-Stationen (tpSlots) am Platz mit
   Countdown + Pfiff durchlaufen. Reines Frontend, kein Server.
═══════════════════════════════════ */
let _stT={ix:0,left:0,timer:null,stations:[],paused:false};
/* v883: Name der gewählten Übung eines Feldes wie bisher aus dem Text der Option („Name (Dauer)“
   ohne die Klammer am Ende) – jetzt aus dem Zustand; leer ohne Wahl. */
function _tpWahlText(id){
  const i=tpWahlIdx(id); if(i==null)return "";
  const f=tpAllForms()[i]; if(!f)return "";
  return `${f.name} (${f.dauer})`.replace(/\s*\([^)]*\)\s*$/,"").trim();
}
// Stationen aus dem aktuellen Zeitplan: Label + Dauer je Slot, plus die gewählten Übungen.
/* ═══ v977 · Rollierendes Einzeltraining: alle takt Minuten ein Wechsel-Signal ═══
   Der Individual-Block mit „Alle rollierend“ hängt an seinem Hauptteil; der Timer, der diesen Hauptteil zählt
   (Stationen-Timer, Trainingsstart auf allen Handys, Trainingsablauf), meldet jeden Wechsel – kurz, ein Ton,
   eine Vibration und dieselbe Meldung an die Uhr. Nicht in den letzten Sekunden: dann kommt ohnehin der Abpfiff. */
function einzelRollAn(si){
  const p=tpSlots.findIndex((x,pi)=>tpIstParallel(x)&&(x.typ||"")!=="tw"&&tpRollVon(pi)&&(x.alle?tpIstHauptteil((tpSlots[si]||{}).typ):x.parallelZu===si));
  if(p<0)return null;
  const r=tpRollVon(p); return {n:r.n,takt:r.takt,dauer:Number(tpSlots[p].dauer)||0};
}
function einzelRollTick(roll,verstrichen,dauerSek,merk,schluessel){
  if(!roll||!roll.takt||!merk)return false;
  const t=roll.takt*60, nr=Math.floor(verstrichen/t), ende=Math.min(dauerSek,(roll.dauer||0)*60||dauerSek);
  if(nr<1||verstrichen>=ende-5)return false;
  const marke=String(schluessel)+":"+nr;
  if(merk.einzelRoll===marke)return false;
  merk.einzelRoll=marke;
  try{ if(typeof rotBeep==="function")rotBeep(); }catch(e){}
  try{ navigator.vibrate&&navigator.vibrate([200]); }catch(e){}
  try{ if(typeof uhrMeldung==="function")uhrMeldung("🔄 Wechsel Individual",`${roll.n===1?"Ein Kind zurück in die Spielform, das nächste zu dir.":roll.n+" Kinder zurück in die Spielform, die nächsten zu dir."}`); }catch(e){}
  try{ if(typeof toast==="function")toast(`🔄 Wechsel Individual – ${roll.n===1?"das nächste Kind":"die nächsten "+roll.n}`); }catch(e){}
  return true;
}
function stTimerStations(){
  /* v605: Durchgänge werden zu eigenen Stationen – mit der weitergerückten Einteilung. */
  /* v609: Torwart- und Einzeltraining laufen PARALLEL zu ihrem Hauptteil. Als eigene Station
     hängte der Timer sie hinten an – die Uhr lief länger als der Plan. Jetzt stehen sie als
     Zusatzzeile bei ihrem Hauptteil, wie im Trainingsstart (_tlSnapshot). */
  const zusatz=si=>tpSlots.map((p,pi)=>({p,pi})).filter(x=>tpIstParallel(x.p)&&(x.p.alle?tpIstHauptteil((tpSlots[si]||{}).typ):x.p.parallelZu===si)).map(({p,pi})=>{
    if(tpTwExtern(p)){ const w=tpTwAn(pi); return `🧤 Torwart-Training${w.length?" ("+w.join(", ")+")":""}: mit ${p.extern||"Torwarttrainer"}`; }   // v959
    const uebung=tpWahlFelder(pi).length?(_tpWahlText(`tp-form-${pi}-0`)||"Übung wählen"):"Übung wählen";   // v883: aus dem Zustand
    const tw=(p.typ||"")==="tw";
    const roll=tw?null:tpRollVon(pi);   // v977
    const wer=tw?tpTwAn(pi).join(", "):roll?`🔄 ${roll.n} rollierend, alle ${roll.takt} Min.`:tpKindVon(pi);   // v886: aus dem Zustand
    return `${tw?"🧤 Torwart":"🎯 Einzeltraining"}${wer?" ("+wer+")":""}: ${uebung}`;
  });
  return tpSlots.flatMap((slot,si)=>{
    if(tpIstParallel(slot))return [];
    const nDg=tpDurchgaenge(slot), minuten=tpDurchgangMinuten(slot);
    return Array.from({length:nDg},(_,d)=>{
    const forms=tpWahlFelder(si).map(_tpWahlText).filter(Boolean);   // v883: aus dem Zustand
    /* v514: Wer in diesem Block an welchem Feld steht – am Platz die eigentliche Frage,
       wenn die Gruppen von Block zu Block weiterrücken. Dieselbe Quelle wie die Zeitleiste
       (tpFelderGruppen mit tpVersatz), damit Timer und Plan nie auseinanderlaufen. */
    let gruppen=[];
    try{
      if(tpIstHauptteil(slot.typ)&&typeof tgFor==="function"&&tgFor()){
        const n=Math.max(1,tpFelderZahl(si));   // v881: aus dem Modell
        gruppen=tpFelderGruppen(tgFor(),n,(slot.weg||[]),tpVersatz(si)+d,tpFeldBedarfe(si,n)).map((f,i)=>`${f.emo||"👥"} ${(f.name||"").split(" + ")[0]} (${f.kinder.length}) → Feld ${i+1}`);
      }
    }catch(e){}
    gruppen=gruppen.concat(zusatz(si));
    const roll=einzelRollAn(si);   // v977: rollierendes Einzeltraining an diesem Hauptteil
    return {label:(slot.label||("Block "+(si+1)))+(nDg>1?` · Durchgang ${d+1}/${nDg}`:""),dauer:nDg>1?minuten[d]:Math.max(1,slot.dauer||10),farbe:slot.farbe||"#1a56db",forms:[...new Set(forms)],gruppen,...(roll?{roll}:{})};
    });
  });
}
function stTimerStart(){
  const st=stTimerStations();
  if(!st.length){toast("Kein Plan vorhanden – erst Blöcke anlegen („Training füllen“)","err");return;}
  _stT={ix:0,left:st[0].dauer*60,timer:null,stations:st,paused:false};
  document.getElementById("st-timer")?.remove();
  const ov=document.createElement("div"); ov.id="st-timer"; ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-label","Solo-Timer");   // v691
  ov.style.cssText="position:fixed;inset:0;background:#0b1220;color:#fff;z-index:11000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;text-align:center;font-family:inherit";
  document.body.appendChild(ov);
  stTimerRender();
  _stT.timer=setInterval(stTimerTick,1000);
  try{if(typeof requestWakeLock==="function")requestWakeLock();}catch(e){}
}
function stTimerTick(){
  if(_stT.paused)return;
  _stT.left--;
  if(_stT.left>0&&typeof uhrRest==="function")uhrRest(_stT.left,"in dieser Station");   // v975
  { const st=_stT.stations[_stT.ix]; if(st&&st.roll)einzelRollTick(st.roll,st.dauer*60-_stT.left,st.dauer*60,_stT,_stT.ix); }   // v977
  if(_stT.left<=0){
    stTimerWhistle();
    if(_stT.ix>=_stT.stations.length-1){ stTimerRender(true); if(_stT.timer){clearInterval(_stT.timer);_stT.timer=null;} return; }
    _stT.ix++; _stT.left=_stT.stations[_stT.ix].dauer*60;
  }
  stTimerRender();
}
function stTimerWhistle(){ try{if(typeof rotBeep==="function"){rotBeep();setTimeout(rotBeep,260);}}catch(e){} try{navigator.vibrate&&navigator.vibrate([120,80,120]);}catch(e){}
  try{ if(typeof uhrMeldung==="function")uhrMeldung("⏱️ Abpfiff","Die Zeit ist um."); }catch(e){} }   // v974: auch an die Uhr
function stTimerNext(){
  if(!_stT.stations.length)return; stTimerWhistle();
  if(_stT.ix>=_stT.stations.length-1){ stTimerRender(true); if(_stT.timer){clearInterval(_stT.timer);_stT.timer=null;} return; }
  _stT.ix++; _stT.left=_stT.stations[_stT.ix].dauer*60; stTimerRender();
}
function stTimerPause(){ _stT.paused=!_stT.paused; stTimerRender(); }
function stTimerStop(){ if(_stT.timer){clearInterval(_stT.timer);_stT.timer=null;} document.getElementById("st-timer")?.remove(); try{if(typeof releaseWakeLock==="function")releaseWakeLock();}catch(e){} }
function stTimerRender(done){
  const ov=document.getElementById("st-timer"); if(!ov)return;
  if(done){
    ov.innerHTML=`<div style="font-size:60px">🎉</div><div style="font-size:26px;font-weight:800;margin:12px 0">Training geschafft!</div>
      <button onclick="stTimerStop()" style="margin-top:20px;padding:14px 28px;border:none;border-radius:12px;background:#15803d;color:#fff;font-size:var(--s-karte);font-weight:800;font-family:inherit;cursor:pointer">Fertig</button>`;
    return;
  }
  const s=_stT.stations[_stT.ix]||{}, next=_stT.stations[_stT.ix+1];
  const mm=Math.floor(Math.max(0,_stT.left)/60), ss=Math.max(0,_stT.left)%60, clock=mm+":"+(ss<10?"0":"")+ss;
  const warn=_stT.left<=10;
  ov.innerHTML=`
    <div style="font-size:var(--s-text);letter-spacing:1px;color:#94a3b8;text-transform:uppercase">Block ${_stT.ix+1}/${_stT.stations.length}${_stT.paused?" · ⏸ Pause":""}</div>
    <div style="font-size:26px;font-weight:800;margin:8px 0;color:${s.farbe||"#60a5fa"}">${esc(s.label||"")}</div>
    ${s.forms&&s.forms.length?`<div style="font-size:var(--s-karte);color:#e2e8f0;margin-bottom:6px;max-width:520px">${s.forms.map(esc).join(" · ")}</div>`:""}
    ${s.gruppen&&s.gruppen.length>1?`<div style="font-size:var(--s-karte);color:#fbbf24;margin-bottom:6px;max-width:520px;font-weight:700">⇄ ${s.gruppen.map(esc).join(" · ")}</div>`:""}
    <div style="font-size:84px;font-weight:900;line-height:1;margin:10px 0;color:${warn?"#f87171":"#fff"}">${clock}</div>
    ${next?`<div style="font-size:var(--s-karte);color:#94a3b8;max-width:520px">Als Nächstes: ${esc(next.label)}${next.forms&&next.forms.length?" – "+esc(next.forms.join(", ")):""}${(next.gruppen&&next.gruppen.length>1)?`<br><span style="color:#fbbf24">⇄ dann rücken die Gruppen weiter: ${next.gruppen.map(esc).join(" · ")}</span>`:""}</div>`:'<div style="font-size:var(--s-karte);color:#94a3b8">Letzter Block</div>'}
    <div style="display:flex;gap:10px;margin-top:26px;flex-wrap:wrap;justify-content:center">
      <button onclick="stTimerPause()" style="padding:14px 22px;border:none;border-radius:12px;background:#334155;color:#fff;font-size:var(--s-karte);font-weight:700;font-family:inherit;cursor:pointer">${_stT.paused?"▶️ Weiter":"⏸ Pause"}</button>
      <button onclick="stTimerNext()" style="padding:14px 22px;border:none;border-radius:12px;background:#1a56db;color:#fff;font-size:var(--s-karte);font-weight:700;font-family:inherit;cursor:pointer">⏭ Nächste</button>
      <button onclick="stTimerStop()" style="padding:14px 22px;border:1px solid #475569;border-radius:12px;background:transparent;color:#cbd5e1;font-size:var(--s-karte);font-weight:700;font-family:inherit;cursor:pointer">✕ Beenden</button>
    </div>`;
}

/* ═══════════════════════════════════
   AUTO-TRAININGSVORSCHLAG
═══════════════════════════════════ */
/* ═══ v713 – TRAINING FÜLLEN (PO 01.10.) ═══════════════════════════════════════
   „Ziel ist es, ohne großen Aufwand und Recherche ein Training per Knopfdruck zu befüllen.
   Die Anzahl der anwesenden Trainer bestimmt die Stationen in den Hauptteilen. Die gewählten
   Übungen ergeben sich aus der Anzahl der Stationen und Anzahl der anwesenden Kinder.“
   Entscheidungen PO am selben Tag: Stationen rotieren (jeder Trainer bleibt an seinem
   Aufbau, die Gruppen wechseln je Hauptteil – das macht tpVersatz ohnehin), Thema ohne
   Vorlage aus offenen Tagebuch-Konsequenzen, sonst aus dem Monatsschwerpunkt.

   Bis v712 würfelte der Auto-Plan je Feld und je Hauptteil eine Übung – ohne Blick auf die
   Gruppengröße, das Thema oder den Aufbau. Und 20 der 37 Vorlagen nennen im ganzen Hauptteil
   eine einzige Übung (Stufe 1 bis 3 derselben Form), die über `alleFelder` auf jedes Feld
   ging: bei drei Trainern spielten drei Gruppen dasselbe.

   Jetzt zwei Wege mit derselben Rechnung:
   · Steht schon ein Plan (Vorlage, Trainingsblock, von Hand), wird er AUFGEFÜLLT: Feld 1 je
     Hauptteil bleibt, jedes weitere Feld, das leer ist oder nur die Übung von Feld 1
     wiederholt, bekommt eine eigene – und zwar in allen Hauptteilen dieselbe (Rotation).
     Was ein Trainer oder eine Vorlage mit eigenen Stationen dort gesetzt hat, bleibt.
   · Steht noch nichts, entsteht der Ablauf: Aufwärmen, so viele Hauptteile wie Stationen
     (mindestens zwei, höchstens vier), Abschlussspiel – und dann dieselbe Füllung.

   Welche Übung? Spielerzahl der Übung (tpUebungSpanne) passt zur Gruppe (eine Person mehr ist erlaubt –
   PO 28.09.: „lieber eine Übung mit einem Spieler mehr, den man ein- und auswechselt“),
   Kategorie passt zum Thema, Spielform vor Übungsform, keine Übung doppelt, was in den letzten zwei Wochen lief,
   tritt zurück. Bei Gleichstand entscheidet ein fester Zufall je Datum: derselbe Termin
   gibt dasselbe Ergebnis, ein anderer Termin ein anderes. */
/* v714: Zusatzregeln (data.js) und Übungen für Erwachsene (Lehrgang) gehören nie an eine Station
   der Kinder – weder per „Training füllen“ noch als Tausch- oder Tagebuch-Vorschlag. */
function tpIstZusatzregel(f){ return !!(f&&typeof ZUSATZREGELN!=="undefined"&&(ZUSATZREGELN.includes(f.name)||ZUSATZREGELN.includes(tpNameUrsprung(f.name)))); }
function tpNurErwachsene(f){ return !!f&&(/erwachsene/i.test(String(f.name||"")+" "+String(f.kurz||"").slice(0,40))||/^\s*lehrgang\b/i.test(String(f.name||""))); }   // v834: Lehrgangsformen tragen „Lehrgang“ vorn
function tpStationTauglich(f){ return !!f&&!tpIstZusatzregel(f)&&!tpNurErwachsene(f)&&!tpIstArchiviert(f); }   // v716: Archiv
/* 0 passt, 1 eine Person zu viel (auswechseln), 2 Spielerzahl unbekannt, sonst je fehlender
   oder überzähliger Person mehr. Die Spanne liest tpUebungSpanne – dieselbe Rechnung, mit der
   die Station „zu groß für die Übung“ meldet (v656). */
function tpGruppePasst(i,g){
  const sp=tpUebungSpanne(i);
  if(sp.alle)return 0;
  if(!sp.max)return 2;
  if(g>=sp.min&&g<=sp.max)return 0;
  if(g===sp.max+1)return 1;
  return 2+(g<sp.min?sp.min-g:g-sp.max);
}
function _tpSaat(text){
  let h=2166136261>>>0;
  for(const c of String(text))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return ()=>{ h=(h+0x6D2B79F5)>>>0; let x=Math.imul(h^(h>>>15),1|h); x^=x+Math.imul(x^(x>>>7),61|x); return ((x^(x>>>14))>>>0)/4294967296; };
}
async function _tpThemaFuer(datum){
  const leer={quelle:"",kats:[],bevorzugt:new Set()};
  if(typeof tbFokusLaden==="function"&&typeof tbUebungVorschlaege==="function"){
    try{
      const pk=await tbFokusLaden(datum), vs=[];
      (pk||[]).forEach(p=>tbUebungVorschlaege(p.text).forEach(v=>vs.push(v.i)));
      if(vs.length){
        const alle=tpAllForms();
        return {quelle:"Tagebuch",kats:[...new Set(vs.map(i=>(alle[i]||{}).kat).filter(Boolean))],bevorzugt:new Set(vs)};
      }
    }catch(e){}
  }
  try{
    const monat=String(datum||isoLokal()).slice(0,7);
    const r=await fetch(`${SB_URL}/rest/v1/periodisierung?monat=eq.${monat}&select=thema,kategorie`,{headers:sbAuthHeaders()});
    if(r.ok){ const z=((await r.json())||[])[0]; if(z&&z.kategorie)return {quelle:"Monatsschwerpunkt"+(z.thema?" „"+z.thema+"“":""),kats:[z.kategorie],bevorzugt:new Set()}; }
  }catch(e){}
  if(typeof window!=="undefined"&&window._periodKat)return {quelle:"Monatsschwerpunkt",kats:[window._periodKat],bevorzugt:new Set()};
  return leer;
}
/* Eine Übung für eine Station. `kats` sind die Kategorien, die zum Thema gehören (zuerst die
   der Vorlage, dann Tagebuch/Monat); `weg` ist, was im Training schon steht. */
/* v865 (Charles 18.11., Bestandsaufnahme 1.7): Der Tagesfokus „Verbesserung von“ gibt das Thema vor (vor der
   Kategorie von Feld 1). Fokus → Übungskategorie: */
const TP_FOKUS_KAT={ballbesitz:"passspiel",dribbling:"technik",abschluss:"technik",passspiel:"passspiel",anbieten:"passspiel",
  defensive:"pressing",wahrnehmung:"wahrnehmung",taktik:"raute",umschalten:"pressing",mindset:"spass"};
function tpFokusKats(datum){
  const f=(typeof _tpFokus!=="undefined")?_tpFokus:null;
  if(!f||!Array.isArray(f.keys)||(f.datum&&datum&&f.datum!==datum))return [];
  return [...new Set(f.keys.map(k=>TP_FOKUS_KAT[k]).filter(Boolean))];
}
/* Richtwert-Untergrenze der Übungsdauer („20–25“ → 20, 15 → 15). */
function tpDauerMin(f){ const m=String((f&&f.dauer)||"").match(/\d+/); return m?Number(m[0]):0; }
/* v865: opt.dauer = Länge des Blocks, opt.betreut = steht an diesem Feld ein Trainer. Beides sind kleine Abzüge
   (unter 10) – die Gruppengröße bleibt das wichtigste Kriterium. */
function tpStationWahl(g,thema,weg,datum,zufall,opt){
  opt=opt||{};
  // „Freies Spielen“ ist das Abschlussspiel, keine Station.
  const kandidaten=tpFilteredOpts("main").filter(x=>x.f&&x.f.kat!=="mindset"&&tpStationTauglich(x.f)&&!/^freies spiel/i.test(x.f.name)&&!weg.has(x.i));
  if(!kandidaten.length)return null;
  const grenze=new Date(new Date(datum||isoLokal()).getTime()-14*86400000).toISOString().slice(0,10);
  let best=null;
  kandidaten.forEach(x=>{
    const passt=tpGruppePasst(x.i,g);
    const ki=thema.kats.indexOf(x.f.kat);
    const hist=(typeof tpGetExerciseHistory==="function")?tpGetExerciseHistory(x.i):[];
    const kuerzlich=hist.some(d=>d>=grenze&&d<(datum||"9999"));
    /* Spielform vor Übungsform: Die Trainingsphilosophie rechnet in Spielzeit. Gilt die
       Einordnung des Teams (team_config), sonst der Vorschlag aus data.js. Koordination und
       Rituale („weder“) gehören nicht an eine Station. */
    const art=(typeof _tpArt==="function"&&_tpArt(x.f))||(typeof _tpArtVorschlag==="function"&&_tpArtVorschlag(x.f))||"";
    const artWert=art==="spiel"?0:art==="uebung"?2:art==="weder"?6:3;
    const dmin=tpDauerMin(x.f), zuLang=opt.dauer>0&&dmin>opt.dauer+2;
    const bw=(opt.betreut===false&&typeof tpBetreuungWert==="function")?tpBetreuungWert(x.f):null, braucht=!!(bw&&bw.wert!=="allein");
    const wert=passt*10+(thema.bevorzugt.has(x.i)?0:ki===0?1:ki>0?2:5)+artWert+(kuerzlich?3:0)+(zuLang?2:0)+(braucht?3:0)+zufall();
    if(!best||wert<best.wert)best={i:x.i,wert,passt};
  });
  return best;
}
async function tpGenerate(){
  const trainerCount=tpGetTrainerCount();
  if(trainerCount<1){toast("Mindestens 1 Trainer auswählen","err");return;}
  const datum=_tgDatum();
  if(typeof uebungMetaLoad==="function")await uebungMetaLoad();   // v716: Archiv und Einordnung kennen
  /* Erst die Gruppen: so viele wie Feldtrainer (tgBedarf). Ohne Aufteilung entsteht sie hier,
     eine bestehende wächst nur – wie beim Übernehmen einer Vorlage (v570). */
  try{
    if(typeof tpRsvpBereit==="function")await tpRsvpBereit(datum);
    if(typeof tgSync==="function")await tgSync();
    const bedarf=tgBedarf(), tg=tgFor(), jetzt=(tg&&Array.isArray(tg.gruppen))?tg.gruppen.length:0;
    if(bedarf>jetzt){ if(jetzt)tgErweitern(bedarf); else tgBilden(bedarf); }
  }catch(e){}
  const haupt=()=>tpSlots.map((s,i)=>({s,i})).filter(x=>x.s&&tpIstHauptteil(x.s.typ));
  const wert=(si,p)=>tpWahlIdx(`tp-form-${si}-${p}`);   // v883: aus dem Zustand
  const hatPlan=haupt().some(x=>wert(x.i,0)!=null);
  let regelZiel=null;      // v834: der eine Hauptteil, der eine Zusatzregel bekommen darf
  if(!hatPlan){
    const k=Math.max(2,Math.min(4,trainerCount));
    const farben=["#1a56db","#7c3aed","#0e7490","#b45309"];
    /* v802 (Charles 07.11.: „10-Minuten-Durchgänge“): Bei zwei Stationen blieb jede Gruppe 20 Minuten an einer Übung –
       der Tipp im Plan rät ab ~10 Minuten zum Variieren. Ab 18 Minuten je Block wird deshalb doppelt so oft gewechselt:
       vier Blöcke à 10 Minuten statt zwei à 20. Dieselben Stationen, die Gruppen wechseln je Block (tpVersatz). */
    /* v834: 34 Minuten Hauptteil wie im Konzept. Ein Trainer bekommt EINE Spielform in drei
       Stufen (frei → eine Regel → offen) statt vier verschiedener Übungen zu je zehn Minuten:
       ein Aufbau, eine Erklärung. Ab zwei Trainern bleibt es bei Stationen im Wechsel. */
    let hauptteile;
    if(trainerCount===1){
      hauptteile=[["Stufe 1 – frei",12],["Stufe 2 – eng: eine Regel dazu",12],["Stufe 3 – offen: Regel weg, Feld größer",10]]
        .map(([label,dauer],n)=>({label,dauer,farbe:farben[n?1:0],typ:"main"}));
      regelZiel=hauptteile[1];
    }else{
      const bloecke=Math.round(34/k)>=17?k*2:k;
      hauptteile=Array.from({length:bloecke},(_,n)=>({label:`Hauptteil ${n+1}`,dauer:Math.floor(34/bloecke)+(n<34%bloecke?1:0),farbe:farben[n%farben.length],typ:"main"}));
    }
    tpSlots=TP_RAHMEN_KOPF.map(x=>({...x})).concat(hauptteile).concat([{...TP_RAHMEN_ENDE}]);
    try{ await tpTorwartMontag(datum); }catch(e){}   // v959: montags der Torwart-Block
  }
  /* v887: kein Warten mehr (vorher 60 ms) – Felder und Wahl kommen aus Modell und Zustand. Das Zeichnen
     selbst speichert nicht (wie bisher); gespeichert wird über die Wahl unten (verzögert). */
  tpGeaendert({speichern:"nein"});
  const thema=await _tpThemaFuer(datum);
  const alle=tpAllForms();
  // Die Vorlage gibt das Thema vor: ihre Kategorien zuerst, Tagebuch/Monat danach.
  const vorlageKats=[...new Set(haupt().map(x=>wert(x.i,0)).filter(v=>v!=null).map(v=>(alle[v]||{}).kat).filter(k=>k&&k!=="mindset"))];
  const th={quelle:thema.quelle,bevorzugt:thema.bevorzugt,kats:[...new Set(tpFokusKats(datum).concat(vorlageKats,thema.kats))]};   // v865: Fokus zuerst
  const tg=tgFor(), groessen=(tg&&Array.isArray(tg.gruppen))?tg.gruppen.map(x=>(x.kinder||[]).length).filter(Boolean):[];
  const kinder=_tgPool().namen.length;
  const stationen=Math.max(1,...haupt().map(x=>tpFelderZahl(x.i)));   // v881: aus dem Modell
  const g=groessen.length?Math.max(...groessen):Math.max(1,Math.ceil(kinder/stationen));
  const zufall=_tpSaat("adler-"+datum);
  const weg=new Set();
  haupt().forEach(x=>{ for(let p=0;p<stationen;p++){ const v=wert(x.i,p); if(v!=null)weg.add(v); } });
  /* v884: Feld aus dem Modell, Angebot über tpWahlZulaessig, gewählt über den Zustand */
  const setze=(si,p,i)=>{ if(p>=tpFelderZahl(si)||!tpWahlZulaessig(si,i))return false; tpWahlWaehlen(`tp-form-${si}-${p}`,i); return true; };
  let gesetzt=0, eng=0;
  // Aufwärmen: leer → „Warm up Adler“, sonst eine Aufwärmform
  tpSlots.forEach((s,si)=>{
    if(!s||s.typ!=="warmup"||(typeof tpFreiesFenster==="function"&&tpFreiesFenster(s))||wert(si,0)!=null)return;
    const w=tpFilteredOpts("warmup"); if(!w.length)return;
    const adler=w.find(x=>/^warm up adler$/i.test(x.f.name));
    if(setze(si,0,(adler||w[Math.floor(zufall()*w.length)]).i))gesetzt++;
  });
  /* Hat der Plan Stationsblöcke (Vorlage mit `stationen`), ist ein Hauptteil OHNE Stationen
     dort die offene Stufe: beide Gruppen spielen auf einem Feld gegeneinander („Hauptteil 3 –
     offen: 3+1 gegen FUNiño, beide Gruppen“, 14 Vorlagen). Der bleibt, wie er ist. */
  const mitStationen=tpSlots.some(sl=>sl&&Number(sl.stationen)>1);
  const hs=haupt().filter(x=>!(mitStationen&&!(Number(x.s.stationen)>1)&&wert(x.i,0)!=null));
  if(stationen>1){
    // Rotation: Station p hat in jedem Hauptteil dieselbe Übung.
    for(let p=1;p<stationen;p++){
      let fest=null;
      /* v834: Stufen bleiben zusammen – Feld p spielt dort, was Feld 1 spielt. Dasselbe gilt für
         den EINEN Hauptteil einer Sondereinheit (Technik-Parcours: acht Stationen für alle). */
      const zusammen=x=>tpIstStufe(x.s)||(hs.length===1&&!tpIstStandardHauptteil(x.s)&&wert(x.i,0)!=null);
      const frei=hs.filter(x=>!zusammen(x));
      hs.filter(zusammen).forEach(x=>{ const v0=wert(x.i,0); if(v0!=null&&wert(x.i,p)==null&&setze(x.i,p,v0))gesetzt++; });
      if(!frei.length)continue;
      frei.forEach(x=>{ const v=wert(x.i,p), v0=wert(x.i,0); if(v!=null&&v!==v0&&fest==null)fest=v; });
      if(fest==null){ const b=tpStationWahl(g,th,weg,datum,zufall,{dauer:Math.min(...frei.map(x=>Number(x.s.dauer)||99)),betreut:p<trainerCount}); if(!b)continue; fest=b.i; weg.add(fest); if(b.passt>1)eng++; }
      frei.forEach(x=>{ const v=wert(x.i,p), v0=wert(x.i,0); if(v==null||v===v0){ if(setze(x.i,p,fest))gesetzt++; } });
    }
  }
  // Feld 1: leer → eigene Übung je Hauptteil (bei einer Station) bzw. eine für alle (Rotation)
  let fest0=null;
  hs.forEach(x=>{
    if(wert(x.i,0)!=null){ if(fest0==null)fest0=wert(x.i,0); return; }
    if((stationen<=1&&!tpIstStufe(x.s))||fest0==null){ const b=tpStationWahl(g,th,weg,datum,zufall,{dauer:Number(x.s.dauer)||0,betreut:tpIstStufe(x.s)?trainerCount>=stationen:trainerCount>0}); if(!b)return; weg.add(b.i); if(b.passt>1)eng++; if(stationen>1||tpIstStufe(x.s))fest0=b.i; if(setze(x.i,0,b.i))gesetzt++; }
    else if(setze(x.i,0,fest0))gesetzt++;
  });
  /* v864: Stufen spielen auf jedem Feld dieselbe Übung. Die Kopie oben lief, bevor Feld 1 gefüllt war –
     bei leerem Plan und zwei Feldern (ein Trainer ab zehn Kindern) blieb Feld 2 sonst leer. */
  if(stationen>1)hs.filter(x=>tpIstStufe(x.s)).forEach(x=>{ const v0=wert(x.i,0); if(v0==null)return; for(let p=1;p<stationen;p++){ if(wert(x.i,p)==null&&setze(x.i,p,v0))gesetzt++; } });
  /* v714: Je Hauptteil eine Zusatzregel als Provokationsregel für alle Stationen – passend zum
     Thema, in jedem Hauptteil eine andere. Was der Trainer weggetippt hat (regel===null) oder
     selbst gesetzt hat, bleibt. */
  /* v834 (Charles 17.11.): höchstens EINE automatische Regel je Einheit, und nie in einem Block
     aus einer Vorlage oder mit eigenem Namen („frei“, „offen“). Sie gehört in die zweite Stufe
     bzw. den zweiten Hauptteil – erst frei spielen, dann die Regel. Ganztagsformen („…-Tag“)
     sind keine Regel für zwölf Minuten. */
  const regeln=alle.map((f,i)=>({f,i})).filter(x=>tpIstZusatzregel(x.f)&&!/-Tag$/.test(x.f.name));
  const regelWeg=new Set(tpSlots.map(sl=>sl&&sl.regel).filter(Boolean));
  let regelNeu=0;
  if(!regelZiel&&!regelWeg.size){ const st=haupt().filter(x=>tpIstStandardHauptteil(x.s)&&x.s.regel===undefined); regelZiel=(st[1]||st[0]||{}).s||null; }
  if(regelWeg.size||haupt().some(x=>x.s.regel===null))regelZiel=null;   // schon eine da, oder der Trainer hat sie weggetippt
  haupt().forEach(x=>{
    if(x.s!==regelZiel||x.s.regel!==undefined||!regeln.length)return;
    let best=null;
    regeln.forEach(r=>{ if(regelWeg.has(r.f.name))return; const ki=th.kats.indexOf(r.f.kat); const w=(ki===0?0:ki>0?1:3)+zufall(); if(!best||w<best.w)best={w,n:r.f.name}; });
    if(best){ x.s.regel=best.n; regelWeg.add(best.n); regelNeu++; }
  });
  if(regelNeu)tpGeaendert({speichern:"verzoegert"});
  tpRenderTeamFokus();
  tpRenderMindsetTip();
  const teile=[`${stationen} ${stationen===1?"Feld":"Felder"}`,`Gruppen bis ${g} Kinder`];
  if(stationen>1)teile.push("Gruppen wechseln je Hauptteil");
  if(th.quelle)teile.push("Thema: "+th.quelle);
  toast(gesetzt?`🪄 Training gefüllt – ${teile.join(" · ")}${eng?` · ${eng===1?"ein Feld":eng+" Felder"} ohne passende Größe, bitte prüfen`:""}`:"Alles belegt – nichts zu füllen",gesetzt?"":"");
  return {stationen,g,gesetzt,eng,thema:th.quelle};
}

/* v714: Die Provokationsregel steht als eine Zeile im Hauptteil – ansehen oder wegtippen.
   Weggetippt bleibt weg (regel=null), auch beim nächsten „Training füllen“. */
function tpRegelZeile(si,slot){
  const alle=tpAllForms(), ri=alle.findIndex(f=>f&&f.name===slot.regel), f=alle[ri];
  if(!f)return "";
  const knopf="min-height:44px;min-width:44px;justify-content:center;font-size:var(--s-klein)";   // v877: .btn.btn-sm, hier nur Platz
  return `<div class="tp-regel" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:var(--s-klein);color:var(--text);background:var(--surface2);border:1px solid var(--rand-bedien);border-radius:8px;padding:6px 8px;margin:2px 0 6px">
    <span style="flex:1;min-width:180px;line-height:1.45">📏 <b>Zusatzregel für alle Felder</b>${typeof infoTipp==="function"?infoTipp("Zusatzregel",INFO_ZUSATZREGEL):""}<b>:</b> ${esc(f.name)}${f.kurz?` – ${esc(f.kurz)}`:""}</span>
    <button class="btn btn-sm" type="button" onclick="tpShowExercise(${ri})" style="${knopf}" aria-label="Regel ${esc(f.name)} ansehen"><i class="ti ti-eye"></i></button>
    <button class="btn btn-sm" type="button" onclick="tpRegelWeg(${si})" style="${knopf}" aria-label="Regel ${esc(f.name)} entfernen">✕</button>
  </div>`;
}
function tpRegelWeg(si){
  if(!tpSlots[si])return;
  tpSlots[si].regel=null;
  tpGeaendert({speichern:"verzoegert"});
}
/* v719 „Plan anpassen“ – PO 02.10.: „Ich habe einen Trainingsplan schon angelegt. Jetzt haben
   noch zwei Kinder abgesagt und ein Trainer ist dazugekommen oder weggefallen … wenn vorher drei
   Trainer da waren mit drei Stationen, dann zwei Stationen draus gemacht werden, geschaut wird, ob
   die Übungen, die dann noch da sind, auf die Anzahl der Spieler passen.“ Kachel: „Mit Vorschau“.
   Ablauf: Zu- und Absagen neu lesen → ausrechnen, was sich ändern müsste → im Fenster zeigen →
   erst „Übernehmen“ ändert Gruppen und Plan. „Training füllen“ bleibt, wie es ist: es füllt nur
   Lücken und nimmt nie etwas weg. */
async function tpAnpassen(){
  const datum=_tgDatum();
  if(typeof uebungMetaLoad==="function")await uebungMetaLoad();
  // Zu- und Absagen von Trainern und Kindern frisch – von Hand gesetzte Häkchen bleiben
  const manuell={...(typeof TP_TRAINER_MANUELL==="object"&&TP_TRAINER_MANUELL||{})};
  try{ if(typeof tpTrainerRsvpLaden==="function")await tpTrainerRsvpLaden(datum); }catch(e){}
  try{ Object.assign(TP_TRAINER_MANUELL,manuell); if(typeof tpTrainerChipsRender==="function")tpTrainerChipsRender(); }catch(e){}
  try{ if(typeof tgSync==="function")await tgSync(); }catch(e){}
  const v=tpAnpassenVorschlag();
  if(v.fehler){toast(v.fehler,"err");return v;}
  tpAnpassenFenster(v);
  return v;
}
/* Rechnet nur, ändert nichts. Rückgabe: was sich an Kindern, Gruppen, Stationen und Übungen
   ändern würde – die Grundlage für Fenster und Übernehmen. */
function tpAnpassenVorschlag(){
  const haupt=tpSlots.map((s,i)=>({s,i})).filter(x=>x.s&&tpIstHauptteil(x.s.typ));
  const wert=(si,p)=>tpWahlIdx(`tp-form-${si}-${p}`);   // v883: aus dem Zustand
  if(!haupt.some(x=>wert(x.i,0)!=null))return {fehler:"Noch kein Plan – erst „Training füllen“ oder eine Vorlage übernehmen"};
  const trainer=tpGetCheckedTrainers();
  if(!trainer.length)return {fehler:"Mindestens 1 Trainer anhaken"};
  const tg=tgFor(), gruppen=(tg&&Array.isArray(tg.gruppen))?tg.gruppen:[];
  const pool=_tgPool(), soll=new Set(pool.namen);
  // Kinder: wer abgesagt hat, geht raus; wer neu dabei ist, kommt in die kleinste Gruppe
  const drin=new Set(); gruppen.forEach(g=>(g.kinder||[]).forEach(n=>drin.add(n)));
  const raus=[...drin].filter(n=>!soll.has(n)), rein=pool.namen.filter(n=>!drin.has(n));
  // Stationen = Trainer (wie „Training füllen“); der gemeinsame Block ohne Stationen bleibt
  const mitStationen=tpSlots.some(sl=>sl&&Number(sl.stationen)>1);
  const hs=haupt.filter(x=>!(mitStationen&&!(Number(x.s.stationen)>1)&&wert(x.i,0)!=null));
  const felder=si=>tpFelderZahl(si);   // v881: aus dem Modell
  /* Wie viele Stationen hat der Plan? So viele, wie es Gruppen gibt – ein frisch angehakter Trainer
     zeigt sofort ein leeres Feld mehr, das zählt noch nicht. Ohne Gruppen zählen die Felder. */
  const vorher=Math.max(1,gruppen.length?Math.min(gruppen.length,Math.max(...hs.map(x=>felder(x.i)))):Math.max(...hs.map(x=>felder(x.i))));
  const nachher=Math.max(1,Math.min(5,tgBedarf(pool.namen.length)));
  /* Welche Station fällt weg? Die des Trainers, der nicht mehr angehakt ist – sonst die hintere.
     Maßgeblich ist der erste Hauptteil; die Übung hängt an der Station (Rotation). */
  const ref=hs[0]?hs[0].i:null, frei=new Set(trainer);
  const weg=[];
  if(nachher<vorher){
    const kandidaten=Array.from({length:vorher},(_,p)=>p);
    const coach=p=>ref!=null?(tpCoaches[`tp-form-${ref}-${p}`]||""):"";
    kandidaten.filter(p=>coach(p)&&!frei.has(coach(p))).reverse().forEach(p=>{ if(weg.length<vorher-nachher)weg.push(p); });
    for(let p=vorher-1;p>=0&&weg.length<vorher-nachher;p--) if(!weg.includes(p))weg.push(p);
  }
  const bleiben=Array.from({length:vorher},(_,p)=>p).filter(p=>!weg.includes(p));
  // Gruppen: welche wird aufgelöst? Die des fehlenden Trainers, sonst die kleinste (hinterste)
  const kinderZahl=pool.namen.length;
  const g=Math.max(1,Math.ceil(kinderZahl/nachher));
  const alle=tpAllForms();
  const name=i=>(alle[i]||{}).name||"?";
  const wegListe=weg.map(p=>({p,uebung:ref!=null&&wert(ref,p)!=null?name(wert(ref,p)):"",trainer:ref!=null?(tpCoaches[`tp-form-${ref}-${p}`]||""):""}));
  // Übungen der bleibenden Stationen prüfen: passt sie für Gruppen bis g Kinder?
  const genutzt=new Set(); hs.forEach(x=>bleiben.forEach(p=>{ const w=wert(x.i,p); if(w!=null)genutzt.add(w); }));
  const zufall=_tpSaat("anpassen-"+_tgDatum()+"-"+g);
  const tausch=[], schon=new Map();
  hs.forEach(x=>bleiben.forEach((p,neuP)=>{
    const w=wert(x.i,p); if(w==null)return;
    if(tpGruppePasst(w,g)<2)return;   // passt oder ein Kind zu viel (auswechseln, v656)
    let neu=schon.get(w);
    if(neu===undefined){
      const f=alle[w]||{};
      const b=tpStationWahl(g,{quelle:"",kats:[f.kat].filter(Boolean),bevorzugt:new Set()},genutzt,_tgDatum(),zufall);
      neu=(b&&b.passt<2)?b.i:null;
      if(neu!=null)genutzt.add(neu);
      schon.set(w,neu);
    }
    tausch.push({si:x.i,p,neuP,alt:w,neu,altName:name(w),neuName:neu!=null?name(neu):"",block:x.s.label||"Hauptteil"});
  }));
  const dazu=Math.max(0,nachher-vorher);
  return {datum:_tgDatum(),trainer,raus,rein,vorher,nachher,weg,wegListe,bleiben,g,kinderZahl,tausch,dazu,hs:hs.map(x=>x.i),
    nichts:!raus.length&&!rein.length&&!weg.length&&!dazu&&!tausch.length};
}
function tpAnpassenFenster(v){
  document.getElementById("tp-anpassen-modal")?.remove();
  const m=document.createElement("div"); m.id="tp-anpassen-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Plan anpassen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  const zeile=(emo,t)=>`<li style="display:flex;gap:8px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--rand-bedien);line-height:1.45"><span aria-hidden="true">${emo}</span><span>${t}</span></li>`;
  const z=[];
  if(v.raus.length)z.push(zeile("➖",`${v.raus.length===1?"Ein Kind fehlt":v.raus.length+" Kinder fehlen"} jetzt: ${v.raus.map(esc).join(", ")}`));
  if(v.rein.length)z.push(zeile("➕",`${v.rein.length===1?"Ein Kind ist":v.rein.length+" Kinder sind"} neu dabei: ${v.rein.map(esc).join(", ")}`));
  if(v.weg.length)z.push(zeile("🔻",`${v.vorher} → ${v.nachher} Felder. Es fällt weg: ${v.wegListe.map(w=>`Feld ${w.p+1}${w.uebung?` „${esc(w.uebung)}“`:""}${w.trainer?` (${esc(w.trainer)})`:""}`).join(", ")}`));
  if(v.dazu)z.push(zeile("🔺",`${v.vorher} → ${v.nachher} Felder. ${v.dazu===1?"Das neue Feld bekommt":"Die neuen Felder bekommen"} eine passende Übung.`));
  const gesehen=new Set();
  v.tausch.forEach(t=>{ const k=t.alt+">"+t.neu; if(gesehen.has(k))return; gesehen.add(k);
    z.push(zeile(t.neu!=null?"🔁":"⚠️",t.neu!=null?`„${esc(t.altName)}“ passt nicht für Gruppen bis ${v.g} Kinder → „${esc(t.neuName)}“`:`„${esc(t.altName)}“ passt nicht für Gruppen bis ${v.g} Kinder – keine passende Übung gefunden, bleibt stehen`)); });
  const knopf="min-height:48px;font-size:var(--s-text)";   // v877: .btn / .btn-p, hier nur Platz
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("tp-anpassen-modal","🔄","Plan anpassen",`${v.trainer.length} Trainer · ${v.kinderZahl} Kinder · Gruppen bis ${v.g}`,"var(--fam-training)")}
    ${v.nichts?`<div class="tp-anpassen-leer" style="font-size:var(--s-text);color:var(--text2);padding:8px 0 4px">Alles passt – Felder, Gruppen und Übungen stimmen mit den Zu- und Absagen überein.</div>`
      :`<ul class="tp-anpassen-liste" style="list-style:none;margin:0;padding:0;font-size:var(--s-text)">${z.join("")}</ul>
        <div style="font-size:var(--s-klein);color:var(--text2);margin-top:8px">Zusatzregeln, von dir weggelassene Felder und der gemeinsame Block für alle bleiben, wie sie sind.</div>`}
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap">
      <button class="btn" type="button" onclick="document.getElementById('tp-anpassen-modal').remove()" style="${knopf};justify-content:center">${v.nichts?"Schließen":"Abbrechen"}</button>
      ${v.nichts?"":`<button class="btn btn-p" type="button" id="tp-anpassen-ok" onclick="tpAnpassenUebernehmen()" style="${knopf};justify-content:center">Übernehmen</button>`}
    </div></div>`;
  window._tpAnpassen=v;
  document.body.appendChild(m);
}
async function tpAnpassenUebernehmen(){
  const v=window._tpAnpassen; if(!v)return;
  document.getElementById("tp-anpassen-modal")?.remove();
  // 1) Kinder in den Gruppen
  const tg=tgFor();
  if(tg&&Array.isArray(tg.gruppen)&&tg.gruppen.length){
    const raus=new Set(v.raus);
    tg.gruppen.forEach(g=>{ g.kinder=(g.kinder||[]).filter(n=>!raus.has(n)); });
    v.rein.forEach(n=>{ let z=tg.gruppen[0]; tg.gruppen.forEach(g=>{ if((g.kinder||[]).length<(z.kinder||[]).length)z=g; }); (z.kinder=z.kinder||[]).push(n); });
    // 2) Gruppenzahl: erst die Gruppe des fehlenden Trainers auflösen, dann wie gewohnt
    const frei=new Set(v.trainer);
    while(tg.gruppen.length>v.nachher){
      let i=tg.gruppen.findIndex(g=>g.trainer&&!frei.has(g.trainer));
      if(i<0){ i=0; tg.gruppen.forEach((g,j)=>{ if((g.kinder||[]).length<=(tg.gruppen[i].kinder||[]).length)i=j; }); }
      const aufgeloest=tg.gruppen.splice(i,1)[0];
      (aufgeloest.kinder||[]).forEach(k=>{ let z=tg.gruppen[0]; tg.gruppen.forEach(g=>{ if((g.kinder||[]).length<(z.kinder||[]).length)z=g; }); z.kinder.push(k); });
    }
    tgSave(tg);
    if(tg.gruppen.length<v.nachher&&typeof tgErweitern==="function")tgErweitern(v.nachher);
  }else if(typeof tgBilden==="function")tgBilden(v.nachher);
  // 3) Stationen: wegfallende herausnehmen, die dahinter rücken nach – mit Trainer und Marke
  /* v884: im Zustand (tpWahlSetzen) statt im Auswahlfeld; Felder aus dem Modell. Wie bisher ohne
     „hand“ (die Marken der bleibenden Stationen rücken mit) und ohne die geerbte Marke anzufassen. */
  const neuVon=new Map();
  v.hs.forEach(si=>{
    const felder=tpWahlFelder(si);
    const merk=v.bleiben.map(p=>{ const id=`tp-form-${si}-${p}`, w=felder.includes(id)?TP_ZUSTAND.wahl[id]:null; return {i:w?w.i:null,station:w?w.station:undefined,alle:w?w.alle:undefined,coach:tpCoaches[id]}; });
    felder.forEach((id,p)=>{
      const m=merk[p], w=TP_ZUSTAND.wahl[id]||{};
      tpWahlSetzen(id,m?m.i:null,{station:m&&m.station,alle:m&&m.alle,erbt:w.erbt});
      if(m&&m.coach)tpCoaches[id]=m.coach; else delete tpCoaches[id];
    });
    v.bleiben.forEach((p,neuP)=>neuVon.set(si+"-"+p,neuP));
  });
  // 4) Übungen tauschen, die nicht mehr passen (die Marken des Feldes bleiben, wie bisher)
  let getauscht=0;
  v.tausch.forEach(t=>{ if(t.neu==null)return; const id=`tp-form-${t.si}-${t.neuP}`; if(t.neuP<tpFelderZahl(t.si)&&tpWahlZulaessig(t.si,t.neu)){ const w=TP_ZUSTAND.wahl[id]||{}; tpWahlSetzen(id,t.neu,{station:w.station,alle:w.alle,erbt:w.erbt}); getauscht++; } });
  tpGeaendert({speichern:"nein"});   // v887: ohne 60 ms Warten; gespeichert wird unten, nach dem Füllen (wie bisher)
  // 5) Neue Stationen füllt „Training füllen“ – es nimmt nichts weg
  let gefuellt=null;
  if(v.dazu&&typeof tpGenerate==="function")gefuellt=await tpGenerate();
  tpGeaendert({zeichnen:false,speichern:"verzoegert"});
  const teile=[`${v.nachher} ${v.nachher===1?"Feld":"Felder"}`,`Gruppen bis ${v.g} Kinder`];
  if(getauscht)teile.push(`${getauscht===1?"eine Übung":getauscht+" Übungen"} getauscht`);
  if(!v.dazu)toast("🔄 Plan angepasst – "+teile.join(" · "));
  return {getauscht,gefuellt};
}

// E3: schlägt zufällig eine der drei Ritual-Formen als festen Baustein der Einheit vor
// Team-Aggregat: Durchschnitt jeder Dimension über alle bewerteten Spieler
function teamAggregate(){
  const dimKeys=["tech","raute","phys","mental","entw"];
  const sums={},counts={};
  dimKeys.forEach(k=>{sums[k]=0;counts[k]=0;});
  Object.keys(DB).forEach(n=>{
    const pd=getPlayerData(n);
    if(!pd)return;
    /* calcScores liefert für eine Dimension OHNE beantwortete Kriterien 0 (nicht null) –
       z. B. bei Alt-Datensätzen mit inzwischen umbenannten Kriterien. Ohne diesen Filter
       zog jeder solche Spieler den Team-Schnitt als „0 %"-Bewertung nach unten und
       verfälschte damit die Schwerpunkt-Empfehlung. */
    /* v636: calcScores liefert für „nicht bewertet“ jetzt null. 0 heißt „überall Ansatz“ und
       gehört in den Schnitt – vorher fielen genau die Kinder mit dem größten Bedarf heraus. */
    dimKeys.forEach(k=>{if(pd.ds[k]!=null){sums[k]+=pd.ds[k];counts[k]++;}});
  });
  const avg={},n=Object.keys(DB).length;
  dimKeys.forEach(k=>{avg[k]=counts[k]?Math.round(sums[k]/counts[k]):null;});
  return{avg,spielerzahl:counts.tech||0};
}

// Team-Trainingsgenerator: schwächster Mannschaftswert -> passende Übungen aus der Datenbank
function tpRenderTeamFokus(){
  const{avg,spielerzahl}=teamAggregate();
  let box=document.getElementById("tp-team-fokus");
  if(!box){
    box=document.createElement("div");
    box.id="tp-team-fokus";
    // v690: Hinweiskarten stehen unter „Block hinzufügen“ – zwischen Ablauf und diesem Knopf
    // trennten sie die Blöcke von der Handlung, die direkt zu ihnen gehört.
    const anker=document.getElementById("tp-add-slot")||document.getElementById("tp-timeline");
    if(!anker)return;
    anker.insertAdjacentElement("afterend",box);
  }
  if(spielerzahl<3){box.innerHTML="";return;} // zu wenig Daten für ein sinnvolles Team-Bild
  const dimLabel={tech:"Technik & Ball",raute:"Rauten-IQ & Taktik",phys:"Physis & Motorik",mental:"Mentalität & Charakter",entw:"Entwicklungspotenzial"};
  // Dimension -> passende Übungs-Kategorien
  const dimKat={tech:["technik","passspiel"],raute:["raute","pressing","wahrnehmung"],phys:["aufwaermen","individual","spass"],mental:["mindset"],entw:["wahrnehmung","mindset"]};
  const sorted=Object.entries(avg).filter(([,val])=>val!=null).sort((a,b)=>a[1]-b[1]);
  if(!sorted.length){box.innerHTML="";return;}
  const[schwach,schwachVal]=sorted[0];
  const kats=dimKat[schwach]||[];
  const allForms=tpAllForms();
  // Passende Formen: Fokus-Formen bevorzugt, max. 3
  const passende=allForms.map((f,i)=>({i,f})).filter(x=>kats.includes(x.f.kat));
  const gewaehlt=passende.filter(x=>x.f.focus).concat(passende.filter(x=>!x.f.focus)).slice(0,3);
  box.innerHTML=`<div style="margin-top:10px;padding:10px 12px;background:var(--blue-bg);border:1px solid #93c5fd;border-radius:var(--rl)">
    <div style="font-size:var(--s-text);font-weight:800;color:#1e40af;margin-bottom:4px">📊 Team-Schwerpunkt (aus ${spielerzahl} Bewertungen)</div>
    <div style="font-size:var(--s-text);color:var(--text);margin-bottom:6px">Schwächster Mannschaftswert: <strong>${dimLabel[schwach]}</strong> (Ø ${schwachVal}%). Passende Übungen:</div>
    ${gewaehlt.length?gewaehlt.map(x=>`<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px"><button class="btn btn-sm" onclick="tpShowExercise(${x.i})"><i class="ti ti-eye"></i></button><span style="font-size:var(--s-text);color:var(--text)">${esc(x.f.name)}</span></div>`).join(""):'<div style="font-size:var(--s-klein);color:var(--text3)">Keine passende Form gefunden.</div>'}
  </div>`;
}

// Auto-Trainingsplan: aus Monats-Schwerpunkt (Periodisierung) + schwächstem Team-Wert +
// Bibliothek einen kompletten Ablauf bauen (Aufwärmen → Schwerpunkt → Team-Schwäche → Abschluss).
// Reiner Vorschlag – keine Persistenz, „neu würfeln" mischt neu. Läuft im Trainer-Tab.
const AUTOPLAN_DIMKAT={tech:["technik","passspiel"],raute:["raute","pressing","wahrnehmung"],phys:["aufwaermen","individual","spass"],mental:["mindset"],entw:["wahrnehmung","mindset"]};
const AUTOPLAN_DIMLABEL={tech:"Technik & Ball",raute:"Rauten-IQ & Taktik",phys:"Physis & Motorik",mental:"Mentalität & Charakter",entw:"Entwicklung"};
/* autoPlanPick/autoPlanBuild (alte Vorschlags-Box im Formen-Reiter) entfernt: der
   Container #autoplan-box existiert seit dem Formen-Umbau nicht mehr, der Auto-Plan
   der Planung ist tpGenerate(). AUTOPLAN_DIMKAT/-DIMLABEL bleiben – die Uebungs-
   Datenbank markiert damit Uebungen zur schwaechsten Team-Dimension. */
function tpRenderMindsetTip(){
  const allForms=tpAllForms();
  const rituale=["Die Kraft des NOCH","Reset-Knopf","Drei-gute-Dinge-Kreis"];
  const kandidaten=allForms.map((f,i)=>({i,f})).filter(x=>rituale.includes(x.f.name));
  if(!kandidaten.length)return;
  const wahl=kandidaten[Math.floor(Math.random()*kandidaten.length)];
  let box=document.getElementById("tp-mindset-tip");
  if(!box){
    box=document.createElement("div");
    box.id="tp-mindset-tip";
    const anker=document.getElementById("tp-add-slot")||document.getElementById("tp-timeline");   // v690
    if(!anker)return;
    anker.insertAdjacentElement("afterend",box);
  }
  box.innerHTML=`<div style="margin-top:10px;padding:10px 12px;background:var(--green-bg);color:var(--text);border:1px solid var(--green);border-radius:var(--rl)">
    <div style="font-size:var(--s-text);font-weight:800;color:var(--green);margin-bottom:4px">🧠 Mindset-Baustein des Tages</div>
    <div style="font-size:var(--s-text);font-weight:600;color:var(--text)">${esc(wahl.f.name)}</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin:2px 0 6px">${esc(wahl.f.kurz||"")}</div>
    <button class="btn btn-sm" onclick="tpShowExercise(${wahl.i})"><i class="ti ti-eye"></i>Form ansehen</button>
  </div>`;
}

/* ═══════════════════════════════════
   PWA SETUP
═══════════════════════════════════ */
/* ═══ v655 – Die App holt sich Updates selbst ═══
   Ein Browser fragt nur beim LADEN einer Seite nach einem neuen Service Worker. Eine
   App, die im Hintergrund weiterlebt, oder ein Laptop-Tab, der wochenlang offen steht,
   lädt nie – ein Trainer stand so am 28.09. noch auf v514 (Stand 10.09.). Und kam ein
   Update doch an, lud die App nur in der ersten Minute neu, danach gab es einen Toast,
   den niemand sah. Jetzt:
   1. Nachsehen, wenn die App wieder in den Vordergrund kommt (höchstens alle 5 Min.)
      und alle 30 Min., solange sie sichtbar ist.
   2. Ist die neue Version da, wird im passenden Moment neu geladen: sofort in der
      ersten Minute oder wenn die App gerade im Hintergrund ist, sonst beim nächsten
      Wechsel weg von der App oder nach 10 Minuten ohne Eingabe – aber nie, solange
      etwas verloren ginge (offenes Fenster, Text in Arbeit, laufende Uhr, Diktat).
      Bis dahin steht unten ein Knopf „Neu laden“.
   Die Nutzer müssen dafür nichts tun und nichts neu installieren. */
function appNeuLaden(){ location.reload(); }
/* Darf jetzt neu geladen werden, ohne dass jemand etwas verliert? */
function appUpdateSicher(){
  try{
    for(const m of document.querySelectorAll('[aria-modal="true"]'))       // offenes Fenster
      if(m.getClientRects().length)return false;                           // (ausgeblendete zählen nicht)
    const a=document.activeElement;
    // Ein Feld, in dem gerade geschrieben wird – ein leeres (etwa das PIN-Feld mit Fokus) verliert nichts
    if(a&&(a.tagName==="TEXTAREA"||(a.tagName==="INPUT"&&!/^(button|submit|checkbox|radio|range|color|file)$/i.test(a.type||"")))&&String(a.value||"").trim())return false;
    if(a&&a.isContentEditable&&a.textContent.trim())return false;
    for(const t of document.querySelectorAll("textarea"))if(t.value.trim()&&t.offsetParent)return false;
  }catch(e){}
  const laeuft=f=>{ try{ return !!f(); }catch(e){ return false; } };      // Welle 2 kann fehlen
  if(laeuft(()=>mcState&&mcState.clock_status==="running"))return false;  // Spieluhr
  if(laeuft(()=>_stT&&_stT.timer&&!_stT.paused))return false;             // Stationstimer
  if(laeuft(()=>_dk&&_dk.wollen))return false;                             // Diktat
  if(laeuft(()=>voiceOn))return false;                                     // Sprachsteuerung
  return true;
}
function appUpdateHinweis(){
  if(document.getElementById("app-update"))return;
  const d=document.createElement("div");
  d.id="app-update"; d.setAttribute("role","status");
  d.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:calc(76px + env(safe-area-inset-bottom));z-index:9990;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;border-radius:14px;background:var(--text,#0f172a);color:var(--bg,#fff);box-shadow:0 6px 20px rgba(0,0,0,.25);font-size:var(--s-text,13px);font-weight:600;max-width:calc(100vw - 32px)";
  d.innerHTML='<span>🔄 Neue Version bereit</span><button class="btn btn-sm" type="button" style="min-height:44px;font-size:var(--s-text,13px)">Neu laden</button>';
  d.querySelector("button").onclick=appNeuLaden;
  (document.body||document.documentElement).appendChild(d);
}
(function(){
  if(!("serviceWorker" in navigator))return;
  const start=Date.now();
  // Beim allerersten Besuch übernimmt der Worker nur – das ist kein Update, kein Neuladen.
  let hatteWorker=!!navigator.serviceWorker.controller;
  let bereit=false, zuletztGeprueft=start, zuletztAktiv=start;
  function nachsehen(){
    zuletztGeprueft=Date.now();
    navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{});
  }
  function jetztWennSicher(){ if(bereit&&appUpdateSicher())appNeuLaden(); }
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(!hatteWorker){hatteWorker=true;return;}   // erste Übernahme, kein Update
    if(bereit)return;
    bereit=true;
    if(Date.now()-start<60000||document.hidden){ if(appUpdateSicher()){appNeuLaden();return;} }
    appUpdateHinweis();
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){ jetztWennSicher(); return; }                // weg von der App: unbemerkt neu laden
    if(Date.now()-zuletztGeprueft>5*60000)nachsehen();              // zurück: nachsehen
  });
  ["pointerdown","keydown"].forEach(t=>addEventListener(t,()=>{zuletztAktiv=Date.now();},{passive:true,capture:true}));
  setInterval(()=>{
    if(document.hidden)return;
    if(Date.now()-zuletztGeprueft>=30*60000)nachsehen();
    if(bereit&&Date.now()-zuletztAktiv>10*60000)jetztWennSicher(); // Tab steht offen, niemand tippt
  },60000);
})();
(function(){
  // Quiz-Modus: Manifest/Icon kommen aus der Quiz-IIFE – hier nicht überschreiben (B1)
  if(new URLSearchParams(location.search).has("quiz")){
    if("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
    return;
  }
  // Manifest + Apple-Icon kommen statisch aus dem <head> (manifest-trainer.json mit
  // eindeutiger id "adler-u9-trainer" – getrennt installierbar von der Quiz-App)

  // Register Service Worker for offline support
  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
  }

  // Der Install-Hinweis lebt in core.js (pwaInstallNudge/pwaBannerShow): er kennt den
  // Kontext, benennt die richtige App und meldet sich pro App nur einmal. Der frueher
  // hier stehende zweite Banner war kontextblind – er haette im Eltern-Bereich und im
  // Kinder-Quiz die Trainer-App angeboten – und lief als zweiter
  // beforeinstallprompt-Listener parallel. Ersatzlos entfernt.
})();

/* A11y: Icon-only-Buttons (×, ✕, 🗑, Pfeile) bekommen automatisch einen barrierefreien
   Namen, falls keiner gesetzt ist. Screenreader lasen sonst „mal-Zeichen“ oder nichts.
   Eine Stelle deckt ALLE per innerHTML erzeugten Modals ab – heute + kuenftig –, statt
   verstreuter aria-labels. childList/subtree-Observer -> setAttribute loest keine
   attribute-Mutation aus, also keine Schleife. */
(function a11yIconButtons(){
  const MAP={"×":"Schließen","✕":"Entfernen","🗑":"Löschen","🗑️":"Löschen","‹":"Zurück","◀":"Zurück","⟨":"Zurück","›":"Weiter","▶":"Weiter","⟩":"Weiter"};
  const hasName=b=>b.getAttribute("aria-label")||b.getAttribute("title")||b.getAttribute("aria-labelledby");
  function label(b){ if(hasName(b))return; const l=MAP[(b.textContent||"").trim()]; if(l)b.setAttribute("aria-label",l); }
  function scan(n){ if(!n||n.nodeType!==1)return; if(n.tagName==="BUTTON"){label(n);return;} n.querySelectorAll&&n.querySelectorAll("button").forEach(label); }
  function start(){
    scan(document.body);
    try{ new MutationObserver(ms=>{ for(const m of ms) m.addedNodes&&m.addedNodes.forEach(scan); }).observe(document.body,{childList:true,subtree:true}); }catch(e){}
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start); else start();
})();

/* ═══════════════════════════════════
   P2: ÜBUNGS-PICKER – ersetzt die ellenlangen Dropdowns in der Trainings-Planung.
   Das <select> bleibt (versteckt) der Datenträger für Speichern/Laden/Timer; sichtbar
   ist ein großer Auswahl-Button, der dieses Fenster öffnet: Suche, „Zuletzt genutzt",
   4 Kategorie-Gruppen statt 7 Einzelkategorien, ⭐-Schwierigkeit (Startwerte je
   Kategorie, per Tipp korrigierbar – geteilt über team_config.uebung_meta).
═══════════════════════════════════ */
const KAT_GRUPPEN=[
  {key:"technik",  label:"⚽ Technik & Ballgefühl",  kats:["technik","wahrnehmung"]},
  {key:"passen",   label:"🎯 Passen & Spielaufbau",  kats:["passspiel","raute"]},
  {key:"zweikampf",label:"🛡️ 1 gegen 1 & Zweikampf", kats:["pressing"]},
  {key:"kopf",     label:"🎉 Spaß & Kopf",           kats:["spass","mindset"]}
];
const STERN_DEFAULT={aufwaermen:1,spass:1,technik:2,wahrnehmung:2,passspiel:2,individual:2,torwart:2,mindset:2,raute:3,pressing:3};
window._uebungMeta=null;
async function uebungMetaLoad(){
  if(window._uebungMeta)return window._uebungMeta;
  window._uebungMeta={};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/team_config?select=id,uebung_meta,uebung_art,uebung_betreuung,uebung_archiv,netto_richtwert&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok){const row=((await r.json())||[])[0];if(row){window._uebungMeta=row.uebung_meta||{};window._uebungArt=row.uebung_art||{};window._uebungBetreuung=row.uebung_betreuung||{};window._uebungArchiv=Array.isArray(row.uebung_archiv)?row.uebung_archiv:[];window._uebungMetaId=row.id;if(row.netto_richtwert!=null)window._nettoRichtwert=Number(row.netto_richtwert)||TP_NETTO_STANDARD;}}
  }catch(e){}
  window._uebungArt=window._uebungArt||{};
  window._uebungBetreuung=window._uebungBetreuung||{};
  window._uebungArchiv=window._uebungArchiv||[];
  /* v716: Umbenennungen alt → neu, damit Namen aus der Bibliothek, aus Vorlagen-Dateien und aus
     Regeln im Code (Provokations-, Zusatzregeln) die umbenannte Übung weiter finden. */
  try{
    const r2=await fetch(`${SB_URL}/rest/v1/uebung_umbenannt?select=alt,neu&order=id.asc`,{headers:sbAuthHeaders()});
    if(r2.ok){ const m={}; ((await r2.json())||[]).forEach(z=>{ if(z&&z.alt&&z.neu)m[z.alt]=z.neu; }); window._uebungAlias=m; }
  }catch(e){}
  window._uebungAlias=window._uebungAlias||{};
  return window._uebungMeta;
}
/* v716: Name heute (Kette alt → neu → neuer) und ursprünglicher Name (rückwärts). */
function tpNameAktuell(n){ const m=window._uebungAlias||{}; let x=n, i=0; while(x&&m[x]&&i++<10)x=m[x]; return x; }
function tpNameUrsprung(n){ const m=window._uebungAlias||{}; let x=n, i=0, z; while(i++<10&&(z=Object.keys(m).find(k=>m[k]===x)))x=z; return x; }
function tpIstArchiviert(f){ return !!f&&(window._uebungArchiv||[]).includes(f.name); }
/* Archivieren gilt für jede Übung, auch die mitgelieferten: eine Namensliste in team_config.
   Alte Pläne, Bewertungen und Vorlagen behalten die Übung – sie verschwindet nur aus Liste,
   Auswahl, „Training füllen“ und den Vorschlägen. */
async function uebungArchivieren(formIdx,an){
  const f=tpAllForms()[formIdx]; if(!f)return;
  if(window._uebungMetaId==null)await uebungMetaLoad();
  const alt=(window._uebungArchiv||[]).slice();
  const neu=an?Array.from(new Set(alt.concat([f.name]))):alt.filter(n=>n!==f.name);
  try{
    const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.${window._uebungMetaId}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({uebung_archiv:neu})});
    if(typeof sbCheck401==="function"&&sbCheck401(r))return;
    if(!r.ok){toast("Nicht gespeichert – bitte nochmal","err");return;}
  }catch(e){toast("Offline – nicht gespeichert","err");return;}
  window._uebungArchiv=neu;
  document.getElementById("uebung-modal")?.remove();
  renderTraining();
  toast(an?`📦 „${f.name}“ archiviert – unten unter „Archiv“ zurückholen`:`↩ „${f.name}“ ist wieder aktiv`);
}
/* ═══ Übungsform gegen Spielform (Paket 3) ═════════════════════════════════════
   Im Lehrgang ist das die zentrale Unterscheidung: bei einer SPIELFORM entscheidet
   das Kind selbst – Gegner, Richtung, Tor, freie Wahl. Bei einer ÜBUNGSFORM ist der
   Ablauf vorgegeben. Beides wird gebraucht; die App konnte es bisher weder anzeigen
   noch prüfen.

   Das Auftragspaket schlug einen zusätzlichen Blocktyp im Trainingsplan vor. Am
   gerenderten Plan gemessen trägt der das nicht: ein Block mit unbekanntem Typ
   verliert beim Speichern seine Trainerzuordnung, während der Plan die Übung schon
   einem Trainer zurechnet. Die Unterscheidung gehört ohnehin an die ÜBUNG – sie
   bleibt dieselbe, egal in welchem Block die Übung läuft.

   Gespeichert wie die ⭐-Schwierigkeit: Overlay in team_config, Schlüssel ist der
   Übungsname. Nur so sind auch die fest eingebauten Übungen aus data.js erfasst.
   Der Preis ist derselbe wie beim Stern: wird eine Übung umbenannt, ist die
   Einordnung weg. Ein bewusster Tausch gegen „gilt für alle Übungen".

   DREI Zustände. „Noch nicht eingeordnet" ist ein echter Zustand und wird nie
   geraten – eine plausibel aussehende falsche Einordnung wäre schlimmer als keine. */
/* v541: dritter Wert. Torwart-Einlaufen, Koordinationsleiter, Fallschule und Rituale
   sind fachlich WEDER Spielform noch Übungsform. Ein Zwang zur Wahl hätte sie in die
   eine oder andere Schale gedrückt und damit den Spielform-Anteil verzerrt – genau die
   Zahl, für die die Einordnung da ist. */
const UEBUNG_ART={spiel:{kurz:"Spielform", lang:"Spielform – das Kind entscheidet selbst"},
                  uebung:{kurz:"Übungsform", lang:"Übungsform – der Ablauf ist vorgegeben"},
                  weder:{kurz:"weder noch", lang:"weder Spielform noch Übungsform – zählt nicht mit"}};
/* v631: Läuft die Übung ohne Trainer? Drei Stufen, Wort und Bedeutung. */
const UEBUNG_BETREUUNG={allein:{kurz:"läuft allein", lang:"läuft allein – feste Regeln, die Kinder spielen und zählen selbst"},
                        fuehrt:{kurz:"Trainer führt", lang:"Trainer führt – er ruft Kommandos, zählt oder korrigiert; einer reicht für alle, aber er muss dabei sein"},
                        feld:{kurz:"Trainer am Feld", lang:"Trainer am Feld – er ist Teil der Übung (wirft, schießt, spielt ein)"}};
function _tpBetreuung(f){ const a=(window._uebungBetreuung||{})[f&&f.name]; return UEBUNG_BETREUUNG[a]?a:""; }
function _tpBetreuungVorschlag(f){ const q=(typeof UEBUNG_BETREUUNG_VORSCHLAG!=="undefined"?UEBUNG_BETREUUNG_VORSCHLAG:{}), v=q[f&&f.name]||q[f&&tpNameUrsprung(f.name)]; return UEBUNG_BETREUUNG[v]?v:""; }
/* Für Anzeige und Hinweis: bestätigt, sonst der Vorschlag – ausdrücklich als solcher markiert. */
function tpBetreuungWert(f){ const b=_tpBetreuung(f); if(b)return {wert:b,bestaetigt:true}; const v=_tpBetreuungVorschlag(f); return v?{wert:v,bestaetigt:false}:null; }
/* Der Vorschlag aus data.js. Er gilt NICHT als Einordnung: _tpArt liest weiter nur
   team_config.uebung_art. Sichtbar wird er allein in der Durchsicht. */
function _tpArtVorschlag(f){
  const q=(typeof UEBUNG_ART_VORSCHLAG!=="undefined"?UEBUNG_ART_VORSCHLAG:{}), v=q[f&&f.name]||q[f&&tpNameUrsprung(f.name)];   // v716: auch nach Umbenennung
  return UEBUNG_ART[v]?v:"";
}
function _tpArt(f){
  const a=(window._uebungArt||{})[f&&f.name];
  return UEBUNG_ART[a]?a:"";
}
/* Schlichte Kennzeichnung, keine eigene Farbe (Vorgabe des Pakets): dieselbe
   Chip-Form wie die übrigen Merkmale, in den neutralen Tönen der Oberfläche.
   Nicht Eingeordnetes bleibt im Planer still – der Hinweis steht dort, wo er
   etwas ändert (Übungsliste und Vorlagen-Prüfung). */
function tpArtChip(f,auchOffen){
  const a=_tpArt(f);
  /* v562: Als Wort war „noch nicht eingeordnet" in der Übungsliste breiter als alles andere
     in der Zeile – der Name wurde auf drei Zeilen gequetscht, obwohl die Auskunft die
     kleinste der Kachel ist. Jetzt ein Punkt mit Fragezeichen: das Zeichen trägt die
     Bedeutung, nicht die Farbe, und wer die Zeile hört, bekommt sie im aria-label des
     Knopfes, in dem der Punkt sitzt. */
  if(!a)return auchOffen?'<span aria-hidden="true" title="noch nicht eingeordnet" style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;border:1px solid var(--red);background:var(--red-bg);color:var(--red);font-size:var(--s-text);font-weight:900;line-height:1">?</span>':"";
  return `<span style="background:var(--surface2);color:var(--text2);border:var(--border-s);border-radius:6px;padding:1px 6px;font-size:var(--s-klein);font-weight:800;white-space:nowrap">${UEBUNG_ART[a].kurz}</span>`;
}
/* Antippen ordnet ein – wie beim Stern. Drei Zustände im Kreis, damit sich eine
   falsche Einordnung genauso leicht zurücknehmen lässt wie sie entstanden ist. */
async function tpArtTipp(name){
  const folge=["","spiel","uebung","weder"];   // v541: „weder noch" gehört in denselben Kreis
  const f=tpAllForms().find(x=>x.name===name);
  const jetzt=_tpArt(f);
  const neu=folge[(folge.indexOf(jetzt)+1)%folge.length];
  window._uebungArt=window._uebungArt||{};
  if(neu)window._uebungArt[name]=neu; else delete window._uebungArt[name];
  if(document.getElementById("tp-pick-modal"))tpPickerRender();else renderTraining();
  try{
    if(window._uebungMetaId!=null)
      await fetch(`${SB_URL}/rest/v1/team_config?id=eq.${window._uebungMetaId}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({uebung_art:window._uebungArt})});
  }catch(e){}
}
/* ═══════════════════════════════════════════════════════════════════════════
   v541 – DURCHSICHT: Spielform, Übungsform oder keines von beidem

   Der Vorschlag aus data.js wird NIE still angewendet. Diese Liste zeigt ihn, lässt
   ihn Übung für Übung ändern und schreibt erst auf ausdrücklichen Tipp. Bis dahin
   steht in team_config.uebung_art nichts Neues, und die betroffenen Übungen gelten
   weiter als „noch nicht eingeordnet".

   Warum eine eigene Liste und nicht nur der Chip in der Übungsliste: einzeln
   angetippt sind 107 Übungen eine Stunde Arbeit, und man verliert die Übersicht,
   welche noch offen sind. Hier stehen sie nach Vorschlag gruppiert beieinander.
   ═══════════════════════════════════════════════════════════════════════════ */
let _adAuswahl=null;       // {name: art} – die Fassung, die der Trainer gerade sieht
let _adNurOffene=true;     // Standard: nur, was noch nicht eingeordnet ist
function artDurchsichtOffen(){
  // Übungen ohne Einordnung, für die es einen Vorschlag gibt – die Arbeitsmenge.
  return tpAllForms().filter(f=>f&&f.name&&!_tpArt(f)&&_tpArtVorschlag(f));
}
function artDurchsichtOpen(){
  if(typeof sbToken==="function"&&!sbToken()){ toast("Bitte zuerst als Trainer anmelden","err"); return; }
  document.getElementById("ad-modal")?.remove();
  _adNurOffene=true;
  _adAuswahl={};
  tpAllForms().forEach(f=>{ if(f&&f.name){ const v=_tpArt(f)||_tpArtVorschlag(f); if(v)_adAuswahl[f.name]=v; } });
  const m=document.createElement("div");
  m.id="ad-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Übungen einordnen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)artDurchsichtClose(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:520px;width:100%;margin:auto">
    ${mdlHead("ad-modal","⚽","Übungen einordnen","Spielform, Übungsform oder keines von beidem – Vorschlag zum Durchsehen","#7c3aed")}
    <div id="ad-inhalt"></div>
  </div>`;
  document.body.appendChild(m);
  artDurchsichtRender();
}
function artDurchsichtClose(){ document.getElementById("ad-modal")?.remove(); _adAuswahl=null; }
function artDurchsichtFilter(){ _adNurOffene=!_adNurOffene; artDurchsichtRender(); }
/* Ein Tipp ändert nur die Auswahl im Fenster, nicht die Datenbank. Geschrieben wird
   erst über „Einordnung übernehmen" – sonst wäre der Vorschlag durch die Hintertür
   doch eine Einordnung. */
function artDurchsichtTipp(name){
  if(!_adAuswahl)return;
  const folge=["spiel","uebung","weder"];
  const jetzt=_adAuswahl[name]||"";
  _adAuswahl[name]=folge[(folge.indexOf(jetzt)+1)%folge.length];
  artDurchsichtRender();
}
function artDurchsichtRender(){
  const box=document.getElementById("ad-inhalt"); if(!box)return;
  const offen=artDurchsichtOffen();
  const alle=tpAllForms().filter(f=>f&&f.name&&_adAuswahl[f.name]);
  const zeigen=_adNurOffene?offen:alle;
  if(!offen.length&&_adNurOffene){
    box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);line-height:1.6;padding:6px 0">
      Alle Übungen mit einem Vorschlag sind eingeordnet. ${alle.length?`<button class="btn btn-sm" style="min-height:48px;margin-top:8px" onclick="artDurchsichtFilter()">Alle ${alle.length} trotzdem ansehen</button>`:""}</div>
      <div style="display:flex;margin-top:10px"><button class="btn btn-sm" style="margin-left:auto;min-height:48px" onclick="artDurchsichtClose()">Schließen</button></div>`;
    return;
  }
  const nachArt={spiel:[],uebung:[],weder:[]};
  zeigen.forEach(f=>{ const a=_adAuswahl[f.name]; if(nachArt[a])nachArt[a].push(f); });
  const zeile=f=>{
    const a=_adAuswahl[f.name];
    /* Der Knopf trägt den Text der Einordnung, nicht nur eine Farbe – und sagt im
       aria-label, dass ein Tipp weiterschaltet. */
    return `<div style="display:flex;align-items:center;gap:8px;border:var(--border-s);border-radius:10px;padding:8px 10px;margin-bottom:6px;background:var(--surface)">
      <span style="flex:1;min-width:0;font-size:var(--s-text)"><b>${esc(f.name)}</b><span style="display:block;font-size:var(--s-klein);color:var(--text3)">${esc(f.kat||"eigene")}</span></span>
      <button class="btn btn-sm" onclick="artDurchsichtTipp('${String(f.name).replace(/'/g,"\\'")}')" aria-label="${esc(f.name)}: ${UEBUNG_ART[a].lang}. Antippen schaltet weiter." style="flex:none;min-height:48px;font-size:var(--s-klein);white-space:nowrap">${UEBUNG_ART[a].kurz}</button>
    </div>`;
  };
  const block=(key,titel)=>nachArt[key].length
    ? `<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:12px 2px 5px">${titel} · ${nachArt[key].length}</div>${nachArt[key].map(zeile).join("")}`
    : "";
  box.innerHTML=`
    <div style="font-size:var(--s-text);color:var(--text2);line-height:1.55;margin-bottom:8px">
      ${_adNurOffene?`<b>${offen.length}</b> Übungen sind noch nicht eingeordnet. Der Vorschlag steht schon dran – antippen ändert ihn, gespeichert wird erst unten.`
                    :`Alle <b>${alle.length}</b> Übungen mit Einordnung. Antippen ändert, gespeichert wird erst unten.`}
    </div>
    <button class="btn btn-sm" style="min-height:48px;width:100%;justify-content:center" onclick="artDurchsichtFilter()">${_adNurOffene?"Auch die schon eingeordneten zeigen":"Nur die offenen zeigen"}</button>
    ${block("spiel","Spielform")}${block("uebung","Übungsform")}${block("weder","Weder noch")}
    <button class="btn btn-p" onclick="artDurchsichtUebernehmen(this)" style="width:100%;min-height:56px;margin-top:14px;justify-content:center;font-size:var(--s-karte)">💾 Einordnung übernehmen</button>
    <div style="display:flex;margin-top:8px"><button class="btn btn-sm" style="margin-left:auto;min-height:48px" onclick="artDurchsichtClose()">Ohne Speichern schließen</button></div>`;
}
/* Ein Schreibvorgang für alles – nicht 107 einzelne. team_config trägt die Einordnung
   als eine jsonb-Spalte; jede Übung einzeln zu schicken hieße, dieselbe Spalte
   hundertfach zu überschreiben. */
async function artDurchsichtUebernehmen(btn){
  if(!_adAuswahl)return;
  if(btn)btn.disabled=true;
  const vorher=window._uebungArt||{};
  const neu={...vorher};
  const zeigen=_adNurOffene?artDurchsichtOffen():tpAllForms().filter(f=>f&&f.name&&_adAuswahl[f.name]);
  let zahl=0;
  zeigen.forEach(f=>{ const a=_adAuswahl[f.name]; if(a&&neu[f.name]!==a){ neu[f.name]=a; zahl++; } });
  if(!zahl){ toast("Nichts zu ändern"); if(btn)btn.disabled=false; return; }
  try{
    if(window._uebungMetaId!=null){
      const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.${window._uebungMetaId}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({uebung_art:neu})});
      if(!(r.ok||r.status===204)){ toast("Einordnung nicht gespeichert – Server antwortet "+r.status,"err"); if(btn)btn.disabled=false; return; }
    }
    window._uebungArt=neu;
    toast(`⚽ ${zahl} Übung${zahl===1?"":"en"} eingeordnet`);
    artDurchsichtClose();
    if(typeof renderTraining==="function")renderTraining();
  }catch(e){ toast("Kein Netz – Einordnung nicht gespeichert","err"); if(btn)btn.disabled=false; }
}
/* ═══ v631 · DURCHSICHT: Läuft die Übung ohne Trainer? ═══════════════════════════
   Gleiches Muster wie die Durchsicht aus v541: der Vorschlag steht dran, ein Tipp schaltet
   weiter, gespeichert wird erst mit „Einordnung übernehmen“ – in EINEM Schreibvorgang. */
let _bdAuswahl=null, _bdNurOffene=true;
function betrDurchsichtOffen(){ return tpAllForms().filter(f=>f&&f.name&&!_tpBetreuung(f)&&_tpBetreuungVorschlag(f)); }
function betrDurchsichtOpen(){
  if(typeof sbToken==="function"&&!sbToken()){ toast("Bitte zuerst als Trainer anmelden","err"); return; }
  document.getElementById("bd-modal")?.remove();
  _bdNurOffene=true; _bdAuswahl={};
  tpAllForms().forEach(f=>{ if(f&&f.name){ const v=_tpBetreuung(f)||_tpBetreuungVorschlag(f); if(v)_bdAuswahl[f.name]=v; } });
  const m=document.createElement("div");
  m.id="bd-modal"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Läuft die Übung ohne Trainer?");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)betrDurchsichtClose(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:520px;width:100%;margin:auto">
    ${mdlHead("bd-modal","👤","Läuft die Übung ohne Trainer?","Für Tage mit einem Trainer und mehreren Feldern – Vorschlag zum Durchsehen","#7c3aed")}
    <div id="bd-inhalt"></div></div>`;
  document.body.appendChild(m);
  betrDurchsichtRender();
}
function betrDurchsichtClose(){ document.getElementById("bd-modal")?.remove(); _bdAuswahl=null; }
function betrDurchsichtFilter(){ _bdNurOffene=!_bdNurOffene; betrDurchsichtRender(); }
function betrDurchsichtTipp(name){
  if(!_bdAuswahl)return;
  const folge=["allein","fuehrt","feld"];
  _bdAuswahl[name]=folge[(folge.indexOf(_bdAuswahl[name]||"")+1)%folge.length];
  betrDurchsichtRender();
}
function betrDurchsichtRender(){
  const box=document.getElementById("bd-inhalt"); if(!box)return;
  const offen=betrDurchsichtOffen(), alle=tpAllForms().filter(f=>f&&f.name&&_bdAuswahl[f.name]);
  const zeigen=_bdNurOffene?offen:alle;
  if(!offen.length&&_bdNurOffene){
    box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);line-height:1.6;padding:6px 0">Alle Übungen mit einem Vorschlag sind eingeordnet. ${alle.length?`<button class="btn btn-sm" style="min-height:48px;margin-top:8px" onclick="betrDurchsichtFilter()">Alle ${alle.length} trotzdem ansehen</button>`:""}</div>
      <div style="display:flex;margin-top:10px"><button class="btn btn-sm" style="margin-left:auto;min-height:48px" onclick="betrDurchsichtClose()">Schließen</button></div>`;
    return;
  }
  const nach={allein:[],fuehrt:[],feld:[]};
  zeigen.forEach(f=>{ const a=_bdAuswahl[f.name]; if(nach[a])nach[a].push(f); });
  const zeile=f=>{ const a=_bdAuswahl[f.name];
    return `<div style="display:flex;align-items:center;gap:8px;border:var(--border-s);border-radius:10px;padding:8px 10px;margin-bottom:6px;background:var(--surface)">
      <span style="flex:1;min-width:0;font-size:var(--s-text)"><b>${esc(f.name)}</b><span style="display:block;font-size:var(--s-klein);color:var(--text3)">${esc(f.kat||"eigene")}</span></span>
      <button class="btn btn-sm" onclick="betrDurchsichtTipp('${String(f.name).replace(/'/g,"\\'")}')" aria-label="${esc(f.name)}: ${esc(UEBUNG_BETREUUNG[a].lang)}. Antippen schaltet weiter." style="flex:none;min-height:48px;font-size:var(--s-klein);white-space:nowrap">${UEBUNG_BETREUUNG[a].kurz}</button>
    </div>`; };
  const block=(k,t,erkl)=>nach[k].length?`<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:12px 2px 2px">${t} · ${nach[k].length}</div><div style="font-size:var(--s-klein);color:var(--text2);margin:0 2px 5px">${erkl}</div>${nach[k].map(zeile).join("")}`:"";
  box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);line-height:1.55;margin-bottom:8px">
      ${_bdNurOffene?`<b>${offen.length}</b> Übungen sind noch nicht eingeordnet. Der Vorschlag steht dran – antippen ändert ihn, gespeichert wird erst unten.`:`Alle <b>${alle.length}</b> Übungen mit Einordnung. Antippen ändert, gespeichert wird erst unten.`}
      Gebraucht wird das, wenn ein Trainer allein mehrere Felder hat: Felder ohne Trainer bekommen dann nur Übungen, die allein laufen.</div>
    <button class="btn btn-sm" style="min-height:48px;width:100%;justify-content:center" onclick="betrDurchsichtFilter()">${_bdNurOffene?"Auch die schon eingeordneten zeigen":"Nur die offenen zeigen"}</button>
    ${block("allein","Läuft allein","Feste Regeln – die Kinder spielen, zählen und wechseln selbst.")}${block("fuehrt","Trainer führt","Er ruft, zählt oder korrigiert – einer reicht für alle, aber er muss dabei sein.")}${block("feld","Trainer am Feld","Er ist Teil der Übung: wirft, schießt, spielt ein.")}
    <button class="btn btn-p" onclick="betrDurchsichtUebernehmen(this)" style="width:100%;min-height:56px;margin-top:14px;justify-content:center;font-size:var(--s-karte)">💾 Einordnung übernehmen</button>
    <div style="display:flex;margin-top:8px"><button class="btn btn-sm" style="margin-left:auto;min-height:48px" onclick="betrDurchsichtClose()">Ohne Speichern schließen</button></div>`;
}
async function betrDurchsichtUebernehmen(btn){
  if(!_bdAuswahl)return;
  if(btn)btn.disabled=true;
  const neu={...(window._uebungBetreuung||{})};
  const zeigen=_bdNurOffene?betrDurchsichtOffen():tpAllForms().filter(f=>f&&f.name&&_bdAuswahl[f.name]);
  let zahl=0;
  zeigen.forEach(f=>{ const a=_bdAuswahl[f.name]; if(a&&neu[f.name]!==a){ neu[f.name]=a; zahl++; } });
  if(!zahl){ toast("Nichts zu ändern"); if(btn)btn.disabled=false; return; }
  try{
    if(window._uebungMetaId!=null){
      const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.${window._uebungMetaId}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({uebung_betreuung:neu})});
      if(!(r.ok||r.status===204)){ toast("Einordnung nicht gespeichert – Server antwortet "+r.status,"err"); if(btn)btn.disabled=false; return; }
    }
    window._uebungBetreuung=neu;
    toast(`👤 ${zahl} Übung${zahl===1?"":"en"} eingeordnet`);
    betrDurchsichtClose();
    if(typeof renderTraining==="function")renderTraining();
  }catch(e){ toast("Kein Netz – Einordnung nicht gespeichert","err"); if(btn)btn.disabled=false; }
}
function _tpStern(f){
  if(!f)return 2;
  const ov=(window._uebungMeta||{})[f.name];
  if(ov>=1&&ov<=3)return ov;
  // PO: echte Schwierigkeit je Übung (diff-Feld) statt Pauschalwert je Kategorie –
  // sonst haben z. B. ALLE Pressing-Übungen 3 Sterne und der Filter läuft leer.
  if(f.diff>=1&&f.diff<=3)return f.diff;
  return STERN_DEFAULT[f.kat]||2;
}
function _tpGruppeVon(f){
  const g=KAT_GRUPPEN.find(g2=>g2.kats.includes(f&&f.kat));
  return g?g.key:"eigene";
}
let _tpPick={selId:null,gruppe:null,stern:0,suche:""};
function tpPickerOpen(selId){
  _tpPick={selId,gruppe:null,stern:0,suche:""};
  document.getElementById("tp-pick-modal")?.remove();
  const m=document.createElement("div");m.id="tp-pick-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Übung wählen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10004;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("tp-pick-modal","📚","Übung wählen","Suchen, Gruppe antippen oder aus „Zuletzt genutzt“","#16a34a")}
    <input id="tp-pick-suche" type="text" placeholder="Suchen… (z. B. Dribbling)" oninput="_tpPick.suche=this.value;clearTimeout(window._tpPickDeb);window._tpPickDeb=setTimeout(tpPickerRender,160)" style="width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-karte);background:var(--surface2);color:var(--text)">
    <div id="tp-pick-gruppen" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px"></div>
    <div id="tp-pick-sterne" style="display:flex;gap:6px;margin-top:8px"></div>
    <div id="tp-pick-liste" style="margin-top:10px"></div>
  </div>`;
  document.body.appendChild(m);
  uebungMetaLoad().then(()=>tpPickerRender());
  tpPickerRender();
}
function _tpPickItems(){
  const sel=document.getElementById(_tpPick.selId); if(!sel)return [];
  const forms=tpAllForms();
  return [...sel.options].filter(o=>o.value!=="").map(o=>{
    const i=Number(o.value), f=forms[i];
    return (f&&!tpIstArchiviert(f))?{i,f,label:o.textContent}:null;   // v716: Archiv nicht anbieten
  }).filter(Boolean);
}
/* Der Picker zeigt immer nur die Übungen, die zum Typ des Zeitplan-Blocks passen
   (tpFilteredOpts). Die Überschrift sagte trotzdem „Alle Übungen (65)" – als wäre das
   der ganze Bestand. Tatsächlich sind aus dem Hauptteil 45 Übungen ausgeblendet
   (Aufwärmen, Torwart, Einzeltraining). Der PO hat deshalb nachgefragt, wo die
   Torwart- und Einzeltraining-Übungen sind. Jetzt nennt die Überschrift den Block,
   und ein Hinweis sagt, wie viele woanders liegen und wie man dorthin kommt. */
const TP_PICK_TITEL={main:"Übungen für den Hauptteil",warmup:"Aufwärm-Übungen",tw:"Torwart-Übungen",individual:"Übungen fürs Einzeltraining",abschluss:"Übungen für den Abschluss"};
const TP_PICK_ANDERE={main:"Aufwärmen, Torwart, Einzeltraining",warmup:"Hauptteil, Torwart, Einzeltraining",tw:"Hauptteil, Aufwärmen, Einzeltraining",individual:"Hauptteil, Aufwärmen, Torwart"};
function _tpPickTyp(){
  const m=/^tp-form-(\d+)-/.exec(_tpPick.selId||"");
  const slot=(m&&typeof tpSlots!=="undefined")?tpSlots[Number(m[1])]:null;
  return slot?(slot.typ||"main"):"main";
}
function tpPickerRender(){
  const alle=_tpPickItems();
  // Gruppen-Kacheln nur zeigen, wenn die Liste gemischt ist (Aufwärmen/Torwart sind eh vorgefiltert)
  const gruppenIm=new Set(alle.map(x=>_tpGruppeVon(x.f)));
  const gr=document.getElementById("tp-pick-gruppen");
  if(gr){
    const kacheln=KAT_GRUPPEN.filter(g=>gruppenIm.has(g.key));
    if(gruppenIm.has("eigene"))kacheln.push({key:"eigene",label:"🧪 Eigene & KI"});
    gr.style.display=kacheln.length>1?"grid":"none";
    gr.innerHTML=kacheln.map(g=>`<button onclick="_tpPick.gruppe=_tpPick.gruppe==='${g.key}'?null:'${g.key}';tpPickerRender()" aria-pressed="${_tpPick.gruppe===g.key}" style="min-height:56px;border:1px solid var(--rand-bedien);${_tpPick.gruppe===g.key?"background:#15803d;color:#fff;border-color:#15803d;":"background:var(--surface2);color:var(--text2);"}border-radius:12px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer;padding:8px">${_tpPick.gruppe===g.key?"✓ ":""}${g.label}</button>`).join("");
  }
  const st=document.getElementById("tp-pick-sterne");
  if(st)st.innerHTML=[0,1,2,3].map(s=>`<button onclick="_tpPick.stern=${s};tpPickerRender()" aria-pressed="${_tpPick.stern===s}" style="flex:1;min-height:44px;border:1px solid var(--rand-bedien);${_tpPick.stern===s?"background:#15803d;color:#fff;border-color:#15803d;":"background:var(--surface2);color:var(--text2);"}border-radius:10px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer">${_tpPick.stern===s?"✓ ":""}${s===0?"Alle":"⭐".repeat(s)}</button>`).join("");
  const q=(_tpPick.suche||"").trim().toLowerCase();
  let items=alle;
  if(q)items=items.filter(x=>(x.f.name+" "+(x.f.kat||"")).toLowerCase().includes(q));
  else if(_tpPick.gruppe)items=items.filter(x=>_tpGruppeVon(x.f)===_tpPick.gruppe);
  if(_tpPick.stern)items=items.filter(x=>_tpStern(x.f)===_tpPick.stern);
  // „Zuletzt genutzt" nur im ungefilterten Zustand oben anbieten
  let html="";
  if(!q&&!_tpPick.gruppe&&!_tpPick.stern){
    const zuletzt=alle.map(x=>({...x,d:tpLastUsedDays(x.i)})).filter(x=>x.d!==null&&x.d<28).sort((a,b)=>a.d-b.d).slice(0,4);
    if(zuletzt.length)html+=`<div style="font-size:var(--s-text);font-weight:800;color:var(--text2);margin:2px 0 6px">🕘 Zuletzt genutzt</div>`+zuletzt.map(_tpPickKarte).join("");
    const typ=_tpPickTyp();
    const versteckt=Math.max(0,((typeof tpAllForms==="function"?tpAllForms():[]).length)-alle.length);
    html+=`<div style="font-size:var(--s-text);font-weight:800;color:var(--text2);margin:10px 0 6px">${TP_PICK_TITEL[typ]||"Übungen"} (${items.length})</div>`;
    if(versteckt&&TP_PICK_ANDERE[typ])
      html+=`<div style="font-size:var(--s-klein);color:var(--text3);line-height:1.5;margin:-2px 0 8px">Nur Übungen für diesen Block – die übrigen ${versteckt} liegen in anderen Blöcken (${TP_PICK_ANDERE[typ]}), anzulegen über „➕ Block hinzufügen“.</div>`;
  }else{
    html+=`<div style="font-size:var(--s-text);font-weight:800;color:var(--text2);margin:2px 0 6px">${items.length} Übung${items.length===1?"":"en"}</div>`;
  }
  html+=items.map(_tpPickKarte).join("")||'<div style="font-size:var(--s-text);color:var(--text3);padding:10px 0">Nichts gefunden.</div>';
  const li=document.getElementById("tp-pick-liste");
  if(li)li.innerHTML=html;
}
function _tpPickKarte(x){
  const frische=_tfFrische(x.f,x.i);   // v539: „neu" = angelegt vor < 4 Wochen
  const stern=_tpStern(x.f);
  return `<div style="display:flex;align-items:center;gap:8px;border:var(--border-s);border-radius:12px;padding:10px 12px;margin-bottom:8px;background:var(--surface)">
    <button onclick="tpPickerSet(${x.i})" style="flex:1;min-width:0;min-height:44px;border:none;background:transparent;color:var(--text);font-family:inherit;text-align:left;cursor:pointer;padding:0">
      <span style="display:block;font-size:var(--s-karte);font-weight:800">${esc(x.f.name)}</span>
      <span style="display:block;font-size:var(--s-klein);color:var(--text2)">${x.f.dauer||"?"} Min. · ${esc((typeof PERIOD_CATS!=="undefined"&&PERIOD_CATS[x.f.kat])||x.f.kat||"eigene")} · ${frische}</span>
      ${(function(){const c=tpArtChip(x.f,false);const b=typeof tpBetreuungWert==="function"?tpBetreuungWert(x.f):null;const a=(b&&b.wert==="allein")?'<span style="background:var(--surface2);color:var(--text2);border:var(--border-s);border-radius:6px;padding:1px 6px;font-size:var(--s-klein);font-weight:800;white-space:nowrap">👤 läuft allein</span>':"";const z=(typeof tpIstZusatzregel==="function"&&tpIstZusatzregel(x.f))?'<span title="Kein eigenes Feld – wird in eine Spielform eingebaut" style="background:var(--surface2);color:var(--text2);border:var(--border-s);border-radius:6px;padding:1px 6px;font-size:var(--s-klein);font-weight:800;white-space:nowrap">📏 Zusatzregel</span>':"";return (c||a||z)?`<span style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px">${c}${a}${z}</span>`:"";})()}
    </button>
    <span role="img" aria-label="Schwierigkeit ${stern} von 3" title="Schwierigkeit – ändern im Übungsdetail" style="min-width:52px;display:inline-flex;align-items:center;justify-content:center;color:#f59e0b;font-size:var(--s-text);letter-spacing:1px">${"⭐".repeat(stern)}</span>
    <button class="btn btn-sm" onclick="tpPickerInfo(${x.i})" aria-label="Übung ansehen" title="Skizze & Beschreibung ansehen" style="min-width:44px;min-height:44px;justify-content:center;font-size:var(--s-karte)">ℹ️</button>
  </div>`;
}
function tpPickerSet(idx){
  const sel=document.getElementById(_tpPick.selId);
  if(sel){try{tpWahlWaehlen(_tpPick.selId,Number(idx));}catch(e){}}   // v884: über den Zustand, die Projektion zieht den Knopf nach
  document.getElementById("tp-pick-modal")?.remove();
}
/* v692 PO 30.09.: Ein Tipp auf die Sterne in der Liste änderte sofort und ohne Rückfrage die
   Schwierigkeit – für das ganze Trainerteam. Ein Fehltipp am Platz verstellte geteilte Daten.
   In Liste und Übungswahl stehen die Sterne jetzt nur da; gesetzt wird im Übungsdetail, mit
   drei Knöpfen für genau die Stufe, die man meint (statt 1 → 2 → 3 → 1 im Kreis). */
async function tpSternSetzen(name,neu){
  neu=Math.max(1,Math.min(3,Number(neu)||1));
  window._uebungMeta=window._uebungMeta||{};
  window._uebungMeta[name]=neu;
  if(document.getElementById("tp-pick-modal"))tpPickerRender();
  if(typeof renderTraining==="function")renderTraining();
  document.querySelectorAll("#uebung-sterne button[data-stern]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.stern)===neu)));
  try{
    if(window._uebungMetaId==null)return;
    const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.${window._uebungMetaId}`,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({uebung_meta:window._uebungMeta})});
    if(r.ok)toast(`Schwierigkeit: ${"⭐".repeat(neu)}`);
    else toast(sbDeniedMsg(r,"Schwierigkeit nicht gespeichert"),"err");
  }catch(e){toast("Kein Netz – Schwierigkeit nur auf diesem Gerät","err");}
}
// Alter Name, falls ein gespeicherter Verweis ihn noch ruft: stellt eine Stufe weiter.
function tpSternTipp(name){ const f=tpAllForms().find(x=>x.name===name); return tpSternSetzen(name,(_tpStern(f)%3)+1); }
// Sichtbaren Auswahl-Button mit dem (versteckten) Select synchron halten
function tpPickSync(selId){
  const sel=document.getElementById(selId), btn=document.getElementById(selId+"-pick");
  if(!sel||!btn)return;
  const o=sel.selectedOptions&&sel.selectedOptions[0];
  btn.textContent=(sel.value&&o)?o.textContent:"— Übung wählen —";
  btn.style.fontWeight=sel.value?"800":"600";
}

/* ═══════════════════════════════════
   P3: TRAININGSSTART – synchroner Ablauf über alle Trainer-Handys (PO).
   Ein Trainer drückt „Trainingsstart“ → bei allen anderen ploppt „Bereit?“ auf.
   Sind alle Pflicht-Trainer bereit, zählt ein 10-Sekunden-Countdown herunter und die
   Station läuft VOLLBILD auf allen Geräten parallel (Anker = slot_start-Zeitstempel in
   training_live; die Geräte pollen alle 3 s – kein Realtime-Framework nötig).
   Jeder Trainer sieht SEINE Übung, hat eine private Stoppuhr und meldet
   „Übung abgeschlossen“; haben alle gemeldet, startet die Bereit-Runde für die nächste
   Station. Ohne Netz: ehrlicher Hinweis + Fallback auf den lokalen Stationstimer.
═══════════════════════════════════ */
let _tl={row:null,poll:null,tick:null,gepfiffen:-1,uhr:{run:false,seit:0,acc:0,laps:[]}};
function _tlHeute(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
/* Snapshot der geplanten Einheit: Slots mit Gruppen (Trainer + Übung + Trainingsgruppe
   samt Kindernamen). Parallele Einzeltrainings werden an ihren Hauptteil angedockt;
   das Einzel-Kind wird in diesem Fenster aus seiner Gruppe herausgenommen. */
function _tlSnapshot(){
  const forms=tpAllForms(), trainers=tpGetCheckedTrainers();
  const tg=(typeof tgFor==="function")?tgFor():null;
  const stationen=[];
  tpSlots.forEach((slot,si)=>{
    if(tpIstParallel(slot))return; // dockt unten an
    const sels=tpWahlFelder(si);   // v883: Felder aus dem Modell, Wahl aus dem Zustand
    /* v573: Der Trainingsstart nimmt DIESELBE Zuordnung wie der Plan – mit Versatz und mit
       dem Ausgleich der Feldstärken. Der Versatz fehlte hier seit v514; auf den Handys am
       Platz stand damit im zweiten Hauptteil eine andere Gruppe am Feld als in der Planung. */
    /* v605: Ein Block mit Durchgängen läuft am Platz als mehrere Stationen hintereinander –
       jede mit eigener Uhr und der weitergerückten Einteilung. Der Pfiff am Ende eines
       Durchgangs ist das Wechselsignal. */
    const nDg=tpDurchgaenge(slot), minuten=tpDurchgangMinuten(slot);
    for(let d=0;d<nDg;d++){
    const gruppen=[];
    const nF=tpFelderZahl(si);   // v881: aus dem Modell
    const felder=(tg&&tg.gruppen&&tpIstHauptteil(slot.typ))?tpFelderGruppen(tg,nF,slot.weg,tpVersatz(si)+d,tpFeldBedarfe(si,nF)):null;
    sels.forEach((id,p)=>{
      const i=tpWahlIdx(id), f=i!=null?forms[i]:null;
      const tgg=felder?felder[p]:null;
      gruppen.push({
        trainer:tpCoaches[id]||(tgg&&tgg.trainer)||trainers[p]||"Alle",
        uebung:f?f.name:"(keine Übung gewählt)",
        gruppe:tgg?`${tgg.emo} ${tgg.name}`:null,
        kinder:tgg?tgg.kinder.slice():null
      });
    });
    if(!gruppen.length)gruppen.push({trainer:"Alle",uebung:(slot.typ==="abschluss"||slot.typ==="turnier")?"Freies Spiel / Trainingsturnier":"(frei)",gruppe:null,kinder:null});
    const label=(slot.label||("Block "+(si+1)))+(nDg>1?` · Durchgang ${d+1}/${nDg}`:"");
    stationen.push({si,label,dauer:nDg>1?minuten[d]:Math.max(1,slot.dauer||10),farbe:slot.farbe||"#16a34a",gruppen});
    }
  });
  /* Parallele Blöcke docken an ihre Ziel-Station an. Die beteiligten Kinder werden dort
     aus den Feldgruppen entfernt – sie sind ja weg. Beim Torwart-Block sind das die
     angehakten Torhüter (mehrere), beim Individual-Block das eine gewählte Kind. */
  tpSlots.forEach((slot,si)=>{
    if(!tpIstParallel(slot))return;
    const ziele=stationen.filter(st=>slot.alle?(!tpIstParallel(tpSlots[st.si]||{})&&tpIstHauptteil((tpSlots[st.si]||{}).typ)):st.si===slot.parallelZu); if(!ziele.length)return;   // v605: bei Durchgängen an jeden; v959: alle Hauptteile
    const selId=tpWahlFelder(si).length?`tp-form-${si}-0`:null, i0=selId?tpWahlIdx(selId):null;   // v883: aus dem Zustand
    const f=i0!=null?forms[i0]:null;
    const twBlock=(slot.typ||"main")==="tw";
    const roll=twBlock?null:tpRollVon(si);   // v977: rollierend – niemand fehlt in den Feldgruppen
    const kinder=twBlock
      ? tpTwAn(si)   // v886: aus dem Zustand
      : roll?[]:tpKinderVon(si);
    ziele.forEach(ziel=>ziel.gruppen.forEach(g=>{if(g.kinder&&kinder.length)g.kinder=g.kinder.filter(k=>!kinder.includes(k));}));
    if(twBlock&&tpTwExtern(slot)){   // v959: ohne Übung, mit dem Torwarttrainer
      if(!kinder.length)return;
      ziele.forEach(ziel=>ziel.gruppen.push({trainer:slot.extern||"Torwarttrainer",uebung:`🧤 Torwart-Training mit ${kinder.join(", ")}`,gruppe:null,kinder,einzel:true}));
      return;
    }
    const titel=twBlock
      ? `🧤 Torwart-Training${kinder.length?" mit "+kinder.join(", "):""}: ${f?f.name:"(Übung wählen)"}`
      : `🎯 Einzeltraining${roll?` · 🔄 ${roll.n} ${roll.n===1?"Kind":"Kinder"} rollierend, Wechsel alle ${roll.takt} Min.`:kinder.length?" mit "+kinder.join(", "):""}: ${f?f.name:"(Übung wählen)"}`;
    ziele.forEach(ziel=>ziel.gruppen.push({trainer:(selId&&tpCoaches[selId])||"?",uebung:titel,gruppe:null,kinder:kinder.length?kinder:null,einzel:true,...(roll?{roll}:{})}));
  });
  return stationen.map(({si,...rest})=>rest);
}
/* Kinder im Live-Plan: kader.id in der Datenbank, Name im Speicher und auf dem Handy */
function _tlPlanMit(plan,f){
  if(!plan||!Array.isArray(plan.slots))return plan;
  return {...plan,slots:plan.slots.map(st=>({...st,gruppen:(st.gruppen||[]).map(g=>({...g,kinder:Array.isArray(g.kinder)?f(g.kinder):g.kinder}))}))};
}
async function _tlFetch(){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/training_live?datum=eq.${_tlHeute()}&select=*`,{headers:sbAuthHeaders()});
    if(r.ok){const row=((await r.json())||[])[0]||null; if(row&&row.plan)row.plan=_tlPlanMit(row.plan,kidListFromIds); return row;}
  }catch(e){}
  return undefined; // undefined = Netzproblem, null = keine Session
}
async function _tlPatch(fields,nurStatus){
  try{
    const url=`${SB_URL}/rest/v1/training_live?datum=eq.${_tlHeute()}${nurStatus?`&status=eq.${nurStatus}`:""}`;
    const r=await fetch(url,{method:"PATCH",headers:sbAuthHeaders(),body:JSON.stringify({...fields,updated_at:new Date().toISOString()})});
    return r.ok||r.status===204;
  }catch(e){return false;}
}
// Start durch einen Trainer: Session anlegen (oder heutige übernehmen) + Lobby öffnen
async function tlStart(){
  const me=await trainerMe();
  // Zwei verschiedene Ursachen, frueher beide mit derselben (falschen) Meldung: gar nicht
  // angemeldet – oder angemeldet, aber ohne Anzeigenamen im Profil. Der Name ist hier keine
  // Deko: die Lobby fuehrt Pflicht- und Fertig-Meldungen unter genau diesem Namen.
  if(!me){
    toast(sbToken()?"Dein Anzeigename fehlt im Profil – ohne ihn kann die Lobby dich nicht zuordnen. Bitte bei den Trainer-Einstellungen eintragen lassen.":"Bitte als Trainer anmelden","err");
    return;
  }
  const pflicht=tpGetCheckedTrainers();
  if(!pflicht.length){toast("Erst oben die Trainer von heute anhaken","err");return;}
  // Ohne Stationen gibt es nichts zu starten – sonst hängt die Runde unaufhaltsam auf „läuft".
  if(!_tlSnapshot().length){toast("Erst Blöcke mit Übungen planen","err");return;}
  if(!pflicht.includes(me)&&pflicht.length)pflicht.push(me);
  const vorhanden=await _tlFetch();
  if(vorhanden===undefined){toast("Kein Netz – nimm den ⏱️ Solo-Timer (läuft ohne Server)","err");return;}
  if(vorhanden&&vorhanden.status!=="fertig"){
    if(vorhanden.status==="lobby"&&(vorhanden.slot||0)===0){
      // BUGFIX (PO-Test): eine hängen gebliebene Lobby (z. B. alte Testrunde mit anderen
      // Trainern) wartete ewig auf Leute, die gar nicht da sind. Ein neuer Start setzt
      // Pflicht-Trainer und Plan frisch auf – solange noch keine Station gelaufen ist.
      await _tlPatch({status:"lobby",slot:0,slot_start:null,bereit:{[me]:true},fertig:{},pflicht,plan:_tlPlanMit({slots:_tlSnapshot()},kidListToIds)});
      const neu=await _tlFetch(); if(neu)_tl.row=neu; else _tl.row=vorhanden;
    }else{
      _tl.row=vorhanden;
    }
    tlOverlayOpen(); _tlPollStart(); await _tlAdvance(); return;
  }
  const body={datum:_tlHeute(),status:"lobby",slot:0,slot_start:null,bereit:{[me]:true},fertig:{},pflicht,plan:_tlPlanMit({slots:_tlSnapshot()},kidListToIds)};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/training_live?on_conflict=datum`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify(body)});
    if(!r.ok&&r.status!==201){toast(sbDeniedMsg(r,"Konnte nicht starten"),"err");return;}
  }catch(e){toast("Kein Netz – nimm den ⏱️ Solo-Timer (ohne Netz)","err");return;}
  _tl.row=body;
  tlOverlayOpen(); _tlPollStart();
  await _tlAdvance(); // Solo-Trainer: nicht auf den ersten Poll-Takt warten – sofort Countdown
}
/* Passive Erkennung (Startseite/Planung, gedrosselt): läuft heute eine Session, in der
   ich gebraucht werde, ploppt das Bereit-Fenster von selbst auf. */
let _tlCheckAt=0;
async function tlCheck(){
  if(Date.now()-_tlCheckAt<30000)return; _tlCheckAt=Date.now();
  if(document.getElementById("tl-ov"))return;
  const row=await _tlFetch(); if(!row||row.status==="fertig")return;
  const me=await trainerMe(); if(!me||!(row.pflicht||[]).includes(me))return;
  _tl.row=row; tlOverlayOpen(); _tlPollStart();
}
function _tlPollStart(){
  if(_tl.poll)clearInterval(_tl.poll);
  _tl.poll=setInterval(async()=>{
    if(!document.getElementById("tl-ov")){_tlPollStop();return;}
    const row=await _tlFetch();
    if(row){_tl.row=row;await _tlAdvance();}
  },3000);
  if(_tl.tick)clearInterval(_tl.tick);
  _tl.tick=setInterval(()=>{if(document.getElementById("tl-ov"))_tlRender();},500);
  try{if(typeof requestWakeLock==="function")requestWakeLock();}catch(e){}
}
function _tlPollStop(){
  if(_tl.poll){clearInterval(_tl.poll);_tl.poll=null;}
  if(_tl.tick){clearInterval(_tl.tick);_tl.tick=null;}
  try{if(typeof releaseWakeLock==="function")releaseWakeLock();}catch(e){}
}
function tlOverlayOpen(){
  document.getElementById("tl-ov")?.remove();
  const ov=document.createElement("div"); ov.id="tl-ov";
  ov.style.cssText="position:fixed;inset:0;background:#0b1220;color:#fff;z-index:11000;overflow-y:auto;padding:18px;text-align:center";
  document.body.appendChild(ov);
  _tlRender();
}
function tlSchliessen(){ document.getElementById("tl-ov")?.remove(); _tlPollStop(); }
/* v836: Rückfragen der Live-Ansicht als eigenes Fenster. Die Live-Ansicht liegt über den
   üblichen Dialog-Ebenen, deshalb hebt sich die Frage ausdrücklich darüber. */
function _tlFrage(o){
  if(typeof frageJaNein!=="function")return Promise.resolve(confirm(o.text||o.titel||""));
  const p=frageJaNein(o);
  const m=document.getElementById("frage-modal"); if(m)m.style.zIndex="11020";
  return p;
}
// Lobby verwerfen (nur vor Station 1): Session löschen, dann oben Trainer anpassen + neu starten
async function tlAbbrechen(){
  if(!await _tlFrage({emoji:"🛑",titel:"Trainingsstart verwerfen?",text:"Der Start wird für ALLE Geräte verworfen. Danach im Trainingsplan anpassen und neu starten.",ja:"Verwerfen",nein:"Zurück",ton:"rot"}))return;
  let _delOk=false;
  try{const r=await fetch(`${SB_URL}/rest/v1/training_live?datum=eq.${_tlHeute()}`,{method:"DELETE",headers:sbAuthHeaders()});_delOk=r.ok;}catch(e){}
  if(!_delOk){toast("Konnte nicht verworfen werden – kein Netz? Nochmal versuchen","err");return;}
  _tl.row=null;
  tlSchliessen();
  toast("Trainingsstart verworfen – Trainer oben anpassen und neu starten");
}
/* Einen Trainer aus der laufenden Runde nehmen (kam nicht, Handy leer …). Nimmt ihn aus
   pflicht UND aus den Stations-Gruppen des Snapshots, damit auch _tlSlotTrainer ihn
   nicht mehr erwartet – sonst hinge die nächste Station wieder. */
async function tlOhne(name){
  const row=_tl.row; if(!row)return;
  if(!await _tlFrage({emoji:"🧢",titel:`Ohne ${name} weitermachen?`,text:`${name} wird aus dieser Trainingsrunde genommen.`,ja:"Ohne weitermachen",nein:"Zurück"}))return;
  const pflicht=(row.pflicht||[]).filter(t=>t!==name);
  if(!pflicht.length){toast("Mindestens ein Trainer muss dabei bleiben","err");return;}
  const plan=JSON.parse(JSON.stringify(row.plan||{slots:[]}));
  (plan.slots||[]).forEach(st=>(st.gruppen||[]).forEach(g=>{if(g.trainer===name)g.trainer="Alle";}));
  const bereit={...(row.bereit||{})}; delete bereit[name];
  await _tlPatch({pflicht,plan,bereit});
  const neu=await _tlFetch(); if(neu)_tl.row=neu;
  toast(`${name} ist raus – weiter geht's`);
  await _tlAdvance();
}
// Zustands-Übergänge, die JEDES Gerät erkennen darf (Guard über status=eq. verhindert Doppel)
async function _tlAdvance(){
  const row=_tl.row; if(!row)return;
  const slots=(row.plan&&row.plan.slots)||[];
  if(row.status==="lobby"){
    /* Es muss GENAU die Menge zählen, die die Lobby auch anzeigt: ab Station 2 sind das
       nur die Trainer dieser Station. Vorher wartete der Übergang auf alle Pflicht-Trainer –
       ein Kollege ohne Gruppe an dieser Station hat das Training stillschweigend blockiert. */
    const noetig=row.slot===0?(row.pflicht||[]):_tlSlotTrainer(row,row.slot);
    const alleBereit=noetig.every(t=>row.bereit&&row.bereit[t]);
    if(alleBereit&&noetig.length){
      await _tlPatch({status:"laeuft",slot_start:new Date(Date.now()+10000).toISOString()},"lobby");
      const neu=await _tlFetch(); if(neu)_tl.row=neu;
    }
  }else if(row.status==="laeuft"){
    const st=slots[row.slot];
    // Ohne Station (leerer Plan / Index über dem Ende) gab es KEINEN Ausweg mehr: die
    // Session blieb auf "laeuft" und riss auf jedem Handy das Vollbild auf.
    if(!st){ await _tlPatch({status:"fertig"},"laeuft"); const n=await _tlFetch(); if(n)_tl.row=n; }
    else{
      const noetig=_tlSlotTrainer(row,row.slot);
      const alleFertig=noetig.every(t=>((row.fertig||{})[t]||[]).includes(row.slot));
      if(alleFertig&&noetig.length){
        if(row.slot+1<slots.length)await _tlPatch({status:"lobby",slot:row.slot+1,slot_start:null,bereit:{}},"laeuft");
        else await _tlPatch({status:"fertig"},"laeuft");
        const neu=await _tlFetch(); if(neu)_tl.row=neu;
      }
    }
  }
  _tlRender();
}
function _tlSlotTrainer(row,slotIdx){
  const st=((row.plan&&row.plan.slots)||[])[slotIdx]; if(!st)return row.pflicht||[];
  const namen=[...new Set(st.gruppen.map(g=>g.trainer))].filter(t=>(row.pflicht||[]).includes(t));
  return namen.length?namen:(row.pflicht||[]);
}
/* Meldungen laufen über die RPC training_live_mark: sie setzt NUR den eigenen Schlüssel
   (jsonb-Merge) statt den ganzen Blob zurückzuschreiben. Vorher galt last-write-wins –
   tippten zwei Trainer in derselben Poll-Lücke, verschwand eine der beiden Meldungen. */
async function _tlMark(feld,slot){
  const me=await trainerMe(); if(!me)return null;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rpc/training_live_mark`,{method:"POST",
      headers:{...sbAuthHeaders(),'Content-Type':'application/json'},
      body:JSON.stringify({p_datum:_tlHeute(),p_feld:feld,p_trainer:me,p_slot:slot??null})});
    if(!r.ok)return null;
    const row=await r.json();
    return (Array.isArray(row)?row[0]:row)||null;
  }catch(e){ return null; }
}
async function tlBereit(){
  const me=await trainerMe(); if(!me)return;
  const neu=await _tlMark("bereit",null);
  if(neu)_tl.row=neu;
  else if(_tl.row){ // Offline-Fallback: wenigstens lokal anzeigen
    _tl.row.bereit={...(_tl.row.bereit||{}),[me]:true};
    await _tlPatch({bereit:_tl.row.bereit});
  }
  await _tlAdvance();
}
async function tlAbgeschlossen(){
  const me=await trainerMe(); if(!me||!_tl.row)return;
  // Meine Stoppuhr endet mit der Übung (PO) – der Stand bleibt bis zur nächsten Station sichtbar
  if(_tl.uhr.run){_tl.uhr.acc+=Date.now()-_tl.uhr.seit;_tl.uhr.run=false;}
  const slot=_tl.row.slot;
  const neu=await _tlMark("fertig",slot);
  if(neu)_tl.row=neu;
  else{ // Offline-Fallback
    const fertig={...(_tl.row.fertig||{})};
    fertig[me]=[...new Set([...(fertig[me]||[]),slot])];
    await _tlPatch({fertig});
    _tl.row.fertig=fertig;
  }
  try{navigator.vibrate&&navigator.vibrate(40);}catch(e){}
  await _tlAdvance();
}
// ── private Stoppuhr (nur lokal) ──
function tlUhrToggle(){
  const u=_tl.uhr;
  if(u.run){u.acc+=Date.now()-u.seit;u.run=false;}
  else{u.seit=Date.now();u.run=true;}
  _tlRender();
}
function tlUhrRunde(){
  const u=_tl.uhr;
  u.laps.unshift(_tlUhrMs());
  if(u.laps.length>5)u.laps.pop();
  _tlRender();
}
function tlUhrReset(){_tl.uhr={run:false,seit:0,acc:0,laps:[]};_tlRender();}
function _tlUhrMs(){const u=_tl.uhr;return u.acc+(u.run?Date.now()-u.seit:0);}
function _tlFmt(ms){const s=Math.floor(ms/1000);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}
/* v835: Die Live-Ansicht nannte nur den Namen der Übung. Für Skizze und Ablauf musste der
   Trainer sie schließen, im Plan zur Station scrollen und ℹ️ tippen – mitten im Training.
   Der Knopf öffnet dieselbe Übungsansicht wie der Plan, über der Live-Ansicht. Gesucht wird
   über den Namen: der Schnappschuss (_tlSnapshot) bleibt, wie er ist – andere Geräte im
   selben Trainingsstart lesen ihn. */
function _tlUebungIdx(name){ return (typeof tfIndexVon==="function"&&name)?tfIndexVon({formName:String(name)}):-1; }
function tlUebungZeigen(name){
  const i=_tlUebungIdx(name); if(i<0||typeof tpShowExercise!=="function")return;
  tpShowExercise(i);
  const m=document.getElementById("uebung-modal"); if(m)m.style.zIndex="11010";
}
function _tlRender(){
  const ov=document.getElementById("tl-ov"); if(!ov)return;
  const row=_tl.row;
  if(!row){ov.innerHTML='<div style="padding:40px">Lade…</div>';return;}
  const slots=(row.plan&&row.plan.slots)||[];
  const me=(typeof _meTrainer==="string")?_meTrainer:"";
  const kopf=`<div style="display:flex;align-items:center;gap:8px;max-width:520px;margin:0 auto">
      <span style="font-size:var(--s-teil)">🏃</span>
      <span style="font-size:var(--s-karte);font-weight:800;flex:1;text-align:left">Trainingsstart · Block ${row.slot+1}/${slots.length||"?"}</span>
      <button class="btn btn-kopf" onclick="tlSchliessen()" aria-label="Schließen" style="font-size:var(--s-teil)">✕</button>
    </div>`;
  if(row.status==="fertig"){
    ov.innerHTML=kopf+`<div style="max-width:520px;margin:8vh auto 0">
      <div style="font-size:64px">🎉</div>
      <div style="font-size:var(--s-seite);font-weight:900;margin:10px 0">Training geschafft!</div>
      <div style="font-size:var(--s-text);opacity:.8">Denkt an die Nachbereitung – jeder bewertet seine eigenen Übungen.</div>
      <button onclick="tlSchliessen()" style="margin-top:24px;padding:14px 28px;border:none;border-radius:12px;background:#15803d;color:#fff;font-size:var(--s-karte);font-weight:800;font-family:inherit;cursor:pointer">Fertig</button>
    </div>`;
    return;
  }
  const st=slots[row.slot]||{label:"Block",dauer:10,gruppen:[]};
  if(row.status==="lobby"){
    const noetig=row.slot===0?(row.pflicht||[]):_tlSlotTrainer(row,row.slot);
    const binBereit=me&&row.bereit&&row.bereit[me];
    ov.innerHTML=kopf+`<div style="max-width:520px;margin:6vh auto 0">
      <div style="font-size:52px">🟢</div>
      <div style="font-size:var(--s-seite);font-weight:900;margin:8px 0">${row.slot===0?"Training startet":"Nächster Block"} – bereit?</div>
      <div style="font-size:var(--s-karte);opacity:.85;margin-bottom:16px">${esc(st.label)} · ${st.dauer} Min.</div>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:20px">
        ${noetig.map(t=>{
          const da=row.bereit&&row.bereit[t];
          // Wer nicht kommt (Handy weg, kurzfristig abgesagt), darf herausgenommen werden –
          // sonst blockiert ein einziger fehlender Trainer die gesamte Runde.
          return `<span style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:18px;font-size:var(--s-text);font-weight:800;background:${da?"#16a34a":"rgba(255,255,255,.12)"}">${da?"✅":"⏳"} ${esc(t)}${da?"":`<button class="btn btn-kopf" onclick="tlOhne('${t.replace(/'/g,"\\'")}')" title="ohne ${esc(t)} weitermachen" aria-label="ohne ${esc(t)} weitermachen" style="font-size:var(--s-text)">✕</button>`}</span>`;
        }).join("")}
      </div>
      ${binBereit?'<div style="font-size:var(--s-karte);opacity:.8">Warten auf die anderen…</div>'
        :`<button onclick="tlBereit()" style="width:100%;max-width:340px;min-height:64px;border:none;border-radius:16px;background:#15803d;color:#fff;font-size:var(--s-teil);font-weight:900;font-family:inherit;cursor:pointer">✅ Bereit!</button>`}
      <button onclick="tlAbbrechen()" style="display:block;margin:18px auto 0;min-height:44px;border:none;background:transparent;color:#94a3b8;font-family:inherit;font-size:var(--s-text);font-weight:700;cursor:pointer;text-decoration:underline">🔁 Abbrechen & neu starten</button>
    </div>`;
    return;
  }
  // status laeuft: 10-s-Countdown, dann Stations-Countdown – Anker slot_start läuft überall parallel
  // Neue Station = frische Stoppuhr (PO: die Uhr gehört zur Übung, nicht zum ganzen Training)
  if(_tl.uhrSlot!==row.slot){_tl.uhr={run:false,seit:0,acc:0,laps:[]};_tl.uhrSlot=row.slot;}
  const startMs=row.slot_start?new Date(row.slot_start).getTime():Date.now();
  const jetzt=Date.now();
  const meine=st.gruppen.filter(g=>g.trainer===me||g.trainer==="Alle");
  const zeigen=meine.length?meine:st.gruppen;
  if(jetzt<startMs){
    const sek=Math.ceil((startMs-jetzt)/1000);
    ov.innerHTML=kopf+`<div style="max-width:520px;margin:8vh auto 0">
      <div style="font-size:var(--s-karte);opacity:.8">${esc(st.label)} – gleich geht's los!</div>
      <div style="font-size:110px;font-weight:900;font-variant-numeric:tabular-nums">${sek}</div>
    </div>`;
    return;
  }
  const rest=Math.max(0,Math.round((startMs+st.dauer*60000-jetzt)/1000));
  if(rest>0&&typeof uhrRest==="function")uhrRest(rest,"in diesem Block");   // v975
  { const roll=(st.gruppen||[]).map(g=>g&&g.roll).find(Boolean); if(roll&&rest>0)einzelRollTick(roll,st.dauer*60-rest,st.dauer*60,_tl,row.slot); }   // v977
  if(rest===0&&_tl.gepfiffen!==row.slot){_tl.gepfiffen=row.slot;try{if(typeof stTimerWhistle==="function")stTimerWhistle();}catch(e){}}
  const ich=me&&((row.fertig||{})[me]||[]).includes(row.slot);
  ov.innerHTML=kopf+`<div style="max-width:520px;margin:2vh auto 0">
    <div style="font-size:56px;font-weight:900;font-variant-numeric:tabular-nums;color:${rest===0?"#f87171":"#fff"}">${rest===0?"Abpfiff!":_tlFmt(rest*1000)}</div>
    <div style="font-size:var(--s-text);opacity:.7;margin-bottom:14px">${esc(st.label)} · läuft auf allen Handys parallel</div>
    ${zeigen.map(g=>`<div style="background:#111c33;border-radius:16px;padding:16px;margin-bottom:10px;text-align:left">
      <div style="font-size:var(--s-klein);font-weight:800;opacity:.7">🧢 ${esc(g.trainer)}${g.gruppe?" · "+esc(g.gruppe):""}${meine.length?"":" (nicht deine Gruppe)"}</div>
      <div style="font-size:var(--s-teil);font-weight:900;margin-top:4px">${esc(g.uebung)}</div>
      ${_tlUebungIdx(g.uebung)>=0?`<button type="button" onclick="tlUebungZeigen(this.dataset.name)" data-name="${esc(g.uebung)}" style="min-height:44px;margin-top:8px;padding:8px 14px;border:1.5px solid rgba(255,255,255,.45);border-radius:12px;background:transparent;color:#fff;font-family:inherit;font-size:var(--s-text);font-weight:700;cursor:pointer"><i class="ti ti-clipboard-list"></i> Skizze und Ablauf</button>`:""}
      ${g.kinder&&g.kinder.length?`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${g.kinder.map(k=>`<span style="padding:5px 10px;border-radius:14px;background:rgba(255,255,255,.12);font-size:var(--s-text);font-weight:700">${esc(k)}</span>`).join("")}</div>`:""}
    </div>`).join("")}
    <div style="background:#111c33;border-radius:16px;padding:14px;margin:14px 0">
      <div style="font-size:var(--s-klein);font-weight:800;opacity:.7;text-align:left">⏱ Meine Stoppuhr</div>
      <div style="font-size:34px;font-weight:900;font-variant-numeric:tabular-nums;margin:4px 0">${_tlFmt(_tlUhrMs())}</div>
      <div style="display:flex;gap:8px;justify-content:center">
        <button onclick="tlUhrToggle()" style="flex:1;min-height:48px;border:none;border-radius:12px;background:#334155;color:#fff;font-weight:800;font-family:inherit;cursor:pointer">${_tl.uhr.run?"⏸ Stopp":"▶ Start"}</button>
        <button onclick="tlUhrRunde()" style="flex:1;min-height:48px;border:none;border-radius:12px;background:#334155;color:#fff;font-weight:800;font-family:inherit;cursor:pointer">🔁 Runde</button>
        <button onclick="tlUhrReset()" style="min-width:64px;min-height:48px;border:none;border-radius:12px;background:#1e293b;color:#94a3b8;font-weight:800;font-family:inherit;cursor:pointer">↺</button>
      </div>
      ${_tl.uhr.laps.length?`<div style="font-size:var(--s-text);opacity:.75;margin-top:8px">${_tl.uhr.laps.map((l,i)=>`R${_tl.uhr.laps.length-i}: ${_tlFmt(l)}`).join(" · ")}</div>`:""}
    </div>
    ${ich?'<div style="font-size:var(--s-karte);font-weight:800;color:#4ade80">✅ Gemeldet – warten auf die anderen…</div>'
      :`<button onclick="tlAbgeschlossen()" style="width:100%;max-width:340px;min-height:60px;border:none;border-radius:16px;background:#15803d;color:#fff;font-size:var(--s-teil);font-weight:900;font-family:inherit;cursor:pointer">✅ Übung abgeschlossen</button>`}
    <button onclick="tlAbbrechen()" style="display:block;margin:14px auto 0;min-height:44px;border:none;background:transparent;color:#94a3b8;font-family:inherit;font-size:var(--s-text);font-weight:700;cursor:pointer;text-decoration:underline">🔁 Abbrechen & neu starten</button>
  </div>`;
}

/* ═══════════════════════════════════
   TRAININGSGRUPPEN (PO): Vor dem Training werden alle anwesenden Kinder in genau so
   viele Gruppen geteilt, wie Trainer angehakt sind (2 Trainer = 2 Gruppen …).
   Namen bewusst wertungsfrei UND farblogisch zu den Leibchen: Blaue Haie, Rote Füchse,
   Grüne Krokodile, Gelbe Löwen. Kinder per Tipp verschiebbar (ungleiche Größen erlaubt),
   Trainer je Gruppe tauschbar, Namen änderbar. Persistenz je Termin im Gerät; die
   Gruppen fließen in die Hauptteil-Stationen UND in den Trainingsstart (jeder Trainer
   sieht seine Gruppe mit Kindernamen; Einzeltrainings-Kinder werden im betroffenen
   Fenster automatisch herausgenommen).
═══════════════════════════════════ */
const TG_NAMEN=[
  {emo:"🔵",name:"Blaue Haie",farbe:"#2563eb"},
  {emo:"🔴",name:"Rote Füchse",farbe:"#dc2626"},
  {emo:"🟢",name:"Grüne Krokodile",farbe:"#16a34a"},
  {emo:"🟡",name:"Gelbe Löwen",farbe:"#eab308"},
  {emo:"🟣",name:"Lila Drachen",farbe:"#7c3aed"}
];
/* Server-Speicherung (PO): Tabelle trainingsgruppen je Termin-Datum – alle Trainer-
   Geräte sehen dieselbe Aufteilung schon VOR dem Trainingsstart. Der Cache hält die
   Render-Pfade synchron; localStorage bleibt Offline-Fallback (write-through). */
let _tgCache={datum:null,tg:null,geladen:false};
let _tgSaveTimer=null;
function _tgDatum(){return document.getElementById("tp-date")?.value||isoLokal();}
function tgFor(){return (_tgCache.datum===_tgDatum())?_tgCache.tg:null;}
/* v577: Zwei Läufe zugleich löschten eine frisch gebildete Einteilung. Der Ablauf war:
   Das Übernehmen einer Vorlage ruft tgSync und wartet; währenddessen zeichnet ein anderer
   Weg den Plan und ruft tgSync ein zweites Mal; beide lesen den noch leeren Serverstand,
   dann bildet das Übernehmen die Gruppen – und der später zurückkommende zweite Lauf
   schreibt seine Leere darüber. Am Platz: Gruppen gebildet, Gruppen weg.
   Zwei Riegel: Ein laufender Abruf zum selben Datum wird geteilt statt verdoppelt, und ein
   leerer Serverstand überschreibt nie eine Einteilung, die inzwischen im Speicher steht. */
let _tgSyncLauf=null, _tgSyncDatum=null;
function tgSync(){
  const d=_tgDatum();
  if(_tgCache.datum===d&&_tgCache.geladen)return Promise.resolve();
  if(_tgSyncLauf&&_tgSyncDatum===d)return _tgSyncLauf;
  _tgSyncDatum=d;
  _tgSyncLauf=_tgSyncIntern(d).finally(()=>{ if(_tgSyncDatum===d){_tgSyncLauf=null;_tgSyncDatum=null;} });
  return _tgSyncLauf;
}
async function _tgSyncIntern(d){
  _tgCache={datum:d,tg:_tgCache.datum===d?_tgCache.tg:null,geladen:true};
  let tg=null, offline=false;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsgruppen?datum=eq.${encodeURIComponent(d)}&select=gruppen,aus_anwesenheit`,{headers:sbAuthHeaders()});
    if(r.ok){const row=((await r.json())||[])[0];if(row)tg={gruppen:_tgMitNamen(row.gruppen),ausAnwesenheit:row.aus_anwesenheit};}
    else offline=true;
  }catch(e){offline=true;}
  if(!tg&&offline){try{tg=JSON.parse(localStorage.getItem("adler_tg_"+d)||"null");}catch(e){}}
  if(_tgDatum()!==d)return; // Termin wurde inzwischen gewechselt
  /* Nichts vom Server, aber inzwischen eine Einteilung im Speicher: Die ist jünger als
     dieser Abruf – sie steht noch nicht in der Datenbank, weil tgSave gebündelt schreibt. */
  if(!tg&&_tgCache.datum===d&&_tgCache.tg&&((_tgCache.tg.gruppen||[]).length))return;
  const vorher=JSON.stringify(_tgCache.tg);
  _tgCache={datum:d,tg,geladen:true};
  if(JSON.stringify(tg)!==vorher&&typeof tpRenderTimeline==="function")tpRenderTimeline();
}
// Gruppen: in der Datenbank kader.id, im Speicher Namen (siehe kidListToIds in views.js)
function _tgMitIds(gruppen){ return (gruppen||[]).map(g=>({...g,kinder:kidListToIds(g.kinder||[])})); }
function _tgMitNamen(gruppen){ return (gruppen||[]).map(g=>({...g,kinder:kidListFromIds(g.kinder||[])})); }
function tgSave(tg){
  const d=_tgDatum();
  _tgCache={datum:d,tg,geladen:true};
  try{localStorage.setItem("adler_tg_"+d,JSON.stringify(tg));}catch(e){}
  if(_tgSaveTimer)clearTimeout(_tgSaveTimer);
  _tgSaveTimer=setTimeout(async()=>{
    try{
      const r=await fetch(`${SB_URL}/rest/v1/trainingsgruppen?on_conflict=datum`,{method:"POST",
        headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},
        body:JSON.stringify({datum:d,gruppen:_tgMitIds(tg.gruppen),aus_anwesenheit:!!tg.ausAnwesenheit,updated_at:new Date().toISOString()})});
      if(!r.ok&&r.status!==201)toast("Gruppen nur lokal gespeichert (kein Trainer-Recht/Netz)","err");
    }catch(e){toast("Kein Netz – Gruppen nur auf diesem Gerät gespeichert","err");}
  },800);
}
/* v570: Ändert sich die Gruppenzahl, ändert sich die Zahl der Felder – und die neuen Felder
   wären leer. Die Übungen stehen aber längst im gespeicherten Plan, jede Station mit ihrer
   Nummer; nur beim Zeichnen fehlte ihnen bisher das Feld. Deshalb den Plan neu EINSETZEN
   statt ihn nur neu zu zeichnen, sonst müsste der Trainer die dritte Station von Hand
   wählen, obwohl sie in der Vorlage steht. */
async function tgFertig(){
  document.getElementById("tg-modal")?.remove();
  const d=_tgDatum();
  if(typeof tpPlanRestore==="function"&&d){ try{ await tpPlanRestore(d); return; }catch(e){} }
  if(typeof tpRenderTimeline==="function")tpRenderTimeline();
}
function tgKachelHtml(){
  const tg=tgFor();
  const hinweis=tg?tgGroessenHinweis(tg):"";
  const quelle=tg?({anwesenheit:"aus der Anwesenheit",vorab:"alle außer Absagen",zusagen:"aus den Zusagen",kader:"aus dem Kader"}[tg.quelle]||""):"";
  const sub=tg?tg.gruppen.map(g=>`${g.emo} ${g.name} (${g.kinder.length})`).join(" · ")
    :"Alle Kinder außer Absagen in so viele Gruppen, wie die Einheit und die Kinderzahl brauchen – antippen";
  return `<button onclick="tgOpen()" style="width:100%;min-height:76px;margin:4px 0 10px;border:1px solid var(--rand-bedien);border-top:3px solid #16a34a;border-radius:14px;background:var(--surface);color:var(--text);cursor:pointer;font-family:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:10px 8px;box-sizing:border-box">
    <span style="font-size:var(--s-karte);font-weight:900">👥 Trainingsgruppen${tg?"":" bilden"}</span>
    <span style="font-size:var(--s-klein);color:var(--text2);text-align:center">${sub}</span>
    ${quelle?`<span style="font-size:var(--s-klein);color:var(--text3)">${quelle}</span>`:""}
    ${hinweis?`<span style="font-size:var(--s-klein);color:var(--amber-text,var(--text2))">ℹ️ ${hinweis}</span>`:""}
  </button>`;
}
/* anzahl (optional): gewuenschte Gruppenzahl. Ohne Angabe wie bisher = Zahl der
   angehakten Trainer. Die Zahl ist NICHT mehr an die Trainerzahl gebunden – je nach
   Uebung braucht man mehr oder weniger Gruppen als Trainer da sind. Obergrenze ist die
   Zahl der Gruppennamen (TG_NAMEN), damit Name und Leibchenfarbe eindeutig bleiben. */
/* Paket C – woher die Kinder kommen, in dieser Reihenfolge:
   1. die gespeicherte Anwesenheit DES PLANTERMINS,
   2. sonst die Zusagen der Eltern für diesen Termin,
   3. sonst der Kader ohne die Absagen.
   Vorher zählte _kgPool() die Anwesenheit von HEUTE – plant man am Montag für Freitag,
   war das die falsche Liste, und sonst stand der ganze Kader in den Gruppen.
   v605 – PO: „Ein Kind ist in der Anwesenheit abgewählt, steht aber in den Gruppen." Die
   Anwesenheit zählte erst am Tag selbst (v475). Die Regel galt einer Liste, die vorab nur
   die Rückmeldungen abschrieb; wer heute Kinder abwählt, meint aber morgen. Jetzt gilt
   die gespeicherte Liste auch vorab – nur eine SPÄTERE Absage der Eltern schlägt sie noch,
   solange der Tag nicht da ist (am Tag selbst ist die Liste die Tatsache). */
function _tgPool(){
  const d=_tgDatum();
  const aktive=KADER.filter(k=>k.aktiv!==false).map(k=>k.name);
  const ohnePause=arr=>arr.filter(n=>!(typeof istPaused==="function"&&istPaused(n)));
  const tag=(typeof AW_DATA==="object"&&AW_DATA)?AW_DATA[d]:null;
  const tatsache=(typeof awZaehltAlsTatsache==="function")?awZaehltAlsTatsache(d):false;
  const absage=new Set(Array.isArray(TP_KIND_ABSAGE)?TP_KIND_ABSAGE:[]);
  const basis=ohnePause(aktive);
  if(tag&&aktive.some(n=>tag[n])){
    let da=aktive.filter(n=>tag[n]&&tag[n].da===true);
    if(!tatsache)da=da.filter(n=>!absage.has(n));
    if(da.length>=2)return {namen:ohnePause(da),quelle:"anwesenheit",basis:basis.length,abgesagt:tatsache?0:basis.filter(n=>tag[n]&&tag[n].da===true&&absage.has(n)).length};
  }
  /* v666 PO (drei Bildschirmfotos zum Fr 02.10.): „Es sind an verschiedenen Stellen
     unterschiedliche Angaben. Einmal 4 Spieler, in der Übersicht keiner und bei Diese Woche 14."
     Ein Training gilt als zugesagt (CLAUDE.md: kein Trainings-Opt-out; so zählt seit v609 auch
     „Diese Woche"). Der Plan nahm dagegen nur die ausdrücklichen Zusagen – vier Kinder, und
     daraus wären die Gruppen entstanden. Vor der Anwesenheit gilt jetzt überall: alle außer
     Absagen. Die Zusagen bleiben als Zahl sichtbar, bilden aber keine Gruppen mehr. */
  return {namen:basis.filter(n=>!absage.has(n)),quelle:"vorab",basis:basis.length,abgesagt:basis.filter(n=>absage.has(n)).length,
          zugesagt:Array.isArray(TP_KIND_RSVP)?TP_KIND_RSVP.length:0};
}
/* Zielgröße vier bis sechs (Auftragspaket). Der Hinweis urteilt nicht, er sagt nur, dass
   eine Gruppe darunter liegt – die Entscheidung bleibt beim Trainer. */
const TG_ZIEL_MIN=4, TG_ZIEL_MAX=6;
/* v573: Und wie viele Gruppen wären für DIESE Einheit die richtigen?

   PO am 18.09.: „zusätzlich überprüfen, ob es für die dann entstehende Trainingsplanung
   sinnvoll ist, zum Beispiel anstatt zwei Trainingsgruppen die Kinder in drei
   Trainingsgruppen aufzuteilen."

   Bis v572 kannte die App nur ihre eigenen Zielgrößen (vier bis sechs je Gruppe) und die
   Zahl der Stationen. Was die Stationen wirklich brauchen, stand in den Übungen – bei L4-8
   vier, vier und sechs aktive Plätze. Jetzt wird jede mögliche Gruppenzahl durchgerechnet:
   die Kinder gleichmäßig verteilt, danach zwischen den Feldern ausgeglichen (v573), und
   gezählt, wie viele Plätze am Ende leer bleiben oder überzählig sind. Die kleinste Summe
   gewinnt, bei Gleichstand die größere Zahl – mehr Felder heißt mehr Ballkontakte.

   Die Probe: Für L4-8 kommt genau heraus, was der Autor in die Skalierungszeilen
   geschrieben hat – 8 und 10 Kinder zwei Felder, 12 und 14 drei. */
function tpGruppenVorschlag(kinder){
  if(typeof tpSlots==="undefined"||!Array.isArray(tpSlots))return null;
  const k=isFinite(kinder)?Number(kinder):((typeof _tgPool==="function")?_tgPool().namen.length:0);
  if(!k||k<TG_ZIEL_MIN)return null;
  /* Der Hauptteil mit den meisten Stationen gibt vor, welche Übungen nebeneinander laufen. */
  let si=-1,max=0;
  tpSlots.forEach((s,i)=>{
    if(!tpIstHauptteil(s&&s.typ))return;
    const n=Math.max(Number(s.stationen)||0,(Array.isArray(s.felder)?s.felder.length:0));
    if(n>max){max=n;si=i;}
  });
  if(si<0)return null;
  /* v656: Mit angehakten Trainern nie mehr Gruppen als Trainer vorschlagen –
     eine weitere Gruppe hätte niemanden. Ein Kind über der Übungsgröße je Feld gilt als
     passend: es wechselt ein und aus (PO 28.09.). */
  const trainer=(typeof tpGetCheckedTrainers==="function")?tpGetCheckedTrainers().length:0;
  const deckel=trainer>0?trainer:TG_NAMEN.length;
  const obergrenze=Math.min(TG_NAMEN.length,deckel,Math.max(1,Math.floor(k/TG_ZIEL_MIN)));
  let beste=null;
  for(let n=1;n<=obergrenze;n++){
    const bedarf=tpFeldBedarfe(si,n);
    if(!bedarf.some(Boolean))continue;
    const felder=Array.from({length:n},(_,i)=>({name:"F"+i,emo:"",kinder:[]}));
    for(let j=0;j<k;j++)felder[j%n].kinder.push("K"+j);   // gleichmäßig, wie tgBilden verteilt
    const ist=tpFelderAusgleich(felder,bedarf).map(f=>f.kinder.length);
    const fehlt=ist.reduce((a,x,i)=>a+Math.max(0,(bedarf[i]||0)-x),0);
    const zuviel=ist.reduce((a,x,i)=>a+Math.max(0,x-(bedarf[i]||x)-1),0);
    const abw=fehlt+zuviel;
    if(!beste||abw<beste.abw||(abw===beste.abw&&n>beste.n))beste={n,abw,fehlt,zuviel,bedarf,ist};
  }
  return beste;
}
/* Ein Satz für die Gruppen-Karte: nur, wenn eine andere Zahl wirklich besser wäre. */
function tgVorschlagText(tg){
  if(typeof tpGruppenVorschlag!=="function")return "";
  const jetzt=((tg&&tg.gruppen)||[]).length;
  const v=tpGruppenVorschlag();
  if(!v||!jetzt||v.n===jetzt)return "";
  const summe=v.bedarf.reduce((a,x)=>a+x,0);
  return `Mit ${v.n} Gruppen ginge die Einheit besser auf: die Felder brauchen ${v.bedarf.join(" + ")} = ${summe} Kinder.`;
}
/* ═══════════════════════════════════════════════════════════════════════════
   v574 – DIE EINTEILUNG FOLGT DER ANWESENHEIT

   PO am 18.09.: „Die Aufteilung der Gruppen müssen sich immer an der tatsächlichen
   Anwesenheit richten."

   Bis v573 entstanden die Gruppen aus dem Pool des Termins (Anwesenheit, sonst Zusagen,
   sonst Kader) – und blieben dann stehen. Der übliche Ablauf ist aber: Plan am Vorabend,
   Anwesenheit am Trainingstag. Wer kurzfristig absagte, stand weiter in seiner Gruppe und
   wurde am Feld mitgezählt; wer unangemeldet kam, tauchte in keiner auf und musste von Hand
   irgendwo eingefügt werden.

   Jetzt gleicht die App bei jedem Zeichnen ab, minimalinvasiv:
   · Wer da ist, aber in keiner Gruppe steht, kommt in die kleinste.
   · Wer in einer Gruppe steht, aber nicht da ist, fliegt raus – aber NUR, wenn die
     Anwesenheit des Tages wirklich erfasst ist (`_tgPool().quelle==="anwesenheit"`).
     Vor dem Trainingstag zählen Zusagen: eine Absage ist dann noch keine Tatsache, und
     wer am Mittwoch absagt und am Freitag doch kommt, soll seine Gruppe wiederfinden.
   Namen, Trainer und die von Hand verschobenen Kinder bleiben unangetastet; neu gemischt
   wird nur auf ausdrücklichen Wunsch.
   ═══════════════════════════════════════════════════════════════════════════ */
function tgAnwesenheitAbgleich(){
  const tg=(typeof tgFor==="function")?tgFor():null;
  if(!tg||!Array.isArray(tg.gruppen)||!tg.gruppen.length)return null;
  if(typeof _tgPool!=="function")return null;
  const pool=_tgPool();
  if(!pool||!Array.isArray(pool.namen)||!pool.namen.length)return null;
  /* Ohne Anwesenheit UND ohne Zusagen ist die Basis der ganze Kader – und der sagt nichts
     darüber, wer heute kommt. Eine Einteilung, die der Trainer aus neun Kindern gebaut hat,
     stillschweigend auf fünfzehn aufzufüllen wäre schlimmer als gar kein Abgleich. Genau das
     haben v451, v457 und v514 beim ersten Anlauf gemeldet. */
  /* v666: Vor der Anwesenheit ist die Basis „alle außer Absagen" (kein Opt-out) – daraus
     ergänzt der Abgleich nichts mehr, sonst stünde jede frische Einteilung sofort voll. Die
     Gruppen entstehen beim Bilden aus dieser Basis; angepasst wird ab der Anwesenheit. */
  if(pool.quelle!=="anwesenheit")return null;
  const soll=new Set(pool.namen), raus=[], rein=[], drin=new Set();
  tg.gruppen.forEach(g=>{ (g.kinder||[]).forEach(n=>drin.add(n)); });
  pool.namen.forEach(n=>{ if(!drin.has(n))rein.push(n); });
  if(pool.quelle==="anwesenheit"){
    tg.gruppen.forEach(g=>{
      const bleibt=[];
      (g.kinder||[]).forEach(n=>{ if(soll.has(n))bleibt.push(n); else raus.push(n); });
      g.kinder=bleibt;
    });
  }
  /* Dazugekommene in die jeweils kleinste Gruppe – wie beim Abspalten (v570) geht es um
     möglichst wenig Bewegung, nicht um eine neue Auslosung. */
  rein.forEach(n=>{
    let z=tg.gruppen[0];
    tg.gruppen.forEach(g=>{ if((g.kinder||[]).length<(z.kinder||[]).length)z=g; });
    (z.kinder=z.kinder||[]).push(n);
  });
  if(!raus.length&&!rein.length)return null;
  tg.ausAnwesenheit=pool.quelle==="anwesenheit";
  tg.quelle=pool.quelle;
  tgSave(tg);
  return {raus,rein,quelle:pool.quelle};
}
/* Einmal je Termin sagen, was sich geändert hat – stillschweigend Kinder zu verschieben
   wäre schlimmer als gar nicht abzugleichen. */
let _tgAbgleichGemeldet="";
function tgAbgleichMelden(erg){
  if(!erg)return;
  const d=(typeof _tgDatum==="function")?_tgDatum():"";
  const schluessel=d+"|"+erg.rein.join(",")+"|"+erg.raus.join(",");
  if(_tgAbgleichGemeldet===schluessel)return;
  _tgAbgleichGemeldet=schluessel;
  const teile=[];
  if(erg.rein.length)teile.push(`${erg.rein.join(", ")} dazu`);
  if(erg.raus.length)teile.push(`${erg.raus.join(", ")} raus`);
  if(typeof toast==="function")toast(`👥 Gruppen an die Anwesenheit angepasst: ${teile.join(" · ")}`);
}
function tgGroessenHinweis(tg){
  const g=(tg&&tg.gruppen)||[]; if(!g.length)return "";
  /* v573: Was die Einheit braucht, wiegt schwerer als die allgemeine Zielgröße. */
  const vor=(typeof tgVorschlagText==="function")?tgVorschlagText(tg):"";
  if(vor)return vor;
  const klein=g.filter(x=>(x.kinder||[]).length<TG_ZIEL_MIN).length;
  const gross=g.filter(x=>(x.kinder||[]).length>TG_ZIEL_MAX).length;
  if(klein)return `${klein===1?"Eine Gruppe liegt":klein+" Gruppen liegen"} unter der Zielgröße von ${TG_ZIEL_MIN} Kindern.`;
  if(gross)return `${gross===1?"Eine Gruppe liegt":gross+" Gruppen liegen"} über der Zielgröße von ${TG_ZIEL_MAX} Kindern.`;
  return "";
}
/* ═══════════════════════════════════════════════════════════════════════════
   v570 – WIE VIELE GRUPPEN BRAUCHT DIESES TRAINING?

   PO am 18.09.: „Es sind aber 13 Kinder, aber das wurde nicht richtig übernommen in der
   Anzahl an Stationen. Es sind nur 2 Stationen übernommen worden, obwohl es 3 Felder sein
   sollen. Auch wenn es nicht genug Trainer für jede Station gibt, besser als wenn Kinder
   in der Warteschlange stehen müssen."

   Bis v569 war die Gruppenzahl allein die Zahl der angehakten FELDTRAINER; die Kinderzahl
   kam nirgends vor. Bei zwei Trainern und dreizehn Kindern standen also zwei Gruppen zu
   sieben auf zwei Feldern, und die dritte Station der Einheit fiel weg – obwohl die App im
   selben Bildschirm meldete „2 Gruppen liegen über der Zielgröße von 6 Kindern". Sie wusste
   es und handelte nicht danach.

   Jetzt entscheidet der BEDARF, und zwar aus drei Quellen:
   · die Stationen der Einheit (`slot.stationen`, kommt aus der Vorlage),
   · die angehakten Feldtrainer (wie bisher, als Untergrenze),
   · die Kinderzahl: höchstens TG_ZIEL_MAX je Gruppe.
   Nach unten begrenzt die Kinderzahl selbst: keine Gruppe unter TG_ZIEL_MIN, sonst ist eine
   Spielform nicht mehr spielbar. Genau diese Rechnung steht schon in den Skalierungszeilen
   der Einheiten – L4-8 sagt bei 8 und 10 Kindern „zwei Felder statt drei", bei 12 und 14
   „drei Gruppen". Ein Feld ohne Trainer ist ausdrücklich erlaubt (PO oben); die Feldzeile
   zeigt dort „👤 Trainer?".
   ═══════════════════════════════════════════════════════════════════════════ */
function tpStationenBedarf(){
  return (typeof tpSlots!=="undefined"?tpSlots:[]).reduce((max,s)=>
    (typeof tpIstHauptteil==="function"&&tpIstHauptteil(s&&s.typ))?Math.max(max,Number(s&&s.stationen)||0):max,0);
}
/* Beide Argumente sind optional – ohne sie zählt der Pool des Termins und der Plan, wie er
   gerade steht. Der Einheiten-Import ruft mit der Stationszahl der Vorlage, weil die Slots
   dort noch nicht gesetzt sind. */
function tgBedarf(kinder,stationen){
  const k=isFinite(kinder)?Number(kinder):_tgPool().namen.length;
  const st=isFinite(stationen)?Number(stationen):tpStationenBedarf();
  const trainer=(typeof tpGetCheckedTrainers==="function")?tpGetCheckedTrainers().length:0;
  /* Zwei getrennte Größen, und das ist wichtig: Der AUFSCHLAG aus Stationen und Kinderzahl
     wird durch die Kinderzahl gedeckelt (keine Gruppe unter TG_ZIEL_MIN – sonst entstünde
     aus dem Wunsch nach mehr Feldern eine Dreiergruppe, die keine Spielform trägt). Die
     TRAINERZAHL bleibt davon unberührt: drei angehakte Feldtrainer haben seit je drei
     Gruppen bekommen, auch bei elf Kindern, und die App sagt dann „eine Gruppe liegt unter
     der Zielgröße“ statt eigenmächtig eine wegzunehmen (v536). */
  /* v656 (PO 28.09.): „Lieber eine Übung mit einem Spieler mehr, den man ein- und
     auswechselt, als eine nicht betreute Gruppe.“ Und: „Wenn es mehr werden, keine neue
     Gruppe aufmachen, sondern eine Übung suchen, die mit mehr Spielern funktioniert.“
     Sind Feldtrainer angehakt, gibt es deshalb so viele Gruppen wie Trainer – die
     Kinderzahl macht keine zusätzliche mehr auf (vorher: höchstens 6 je Gruppe, 14 Kinder
     bei zwei Trainern gaben drei Gruppen, eine davon ohne Trainer). Wird eine Gruppe größer
     als die Übung, sagt es die Station und bietet eine größere Übung oder die KI-Anpassung
     an. Das gilt auch für Einheiten mit drei Stationen (L4-8): PO am 28.09. „Zwei Gruppen“ –
     die dritte Station entfällt, die Leiste sagt es und bietet „3 Gruppen bilden“ für den,
     der es trotzdem will. Ohne angehakte Trainer gilt die alte Rechnung. */
  /* v835 (Charles 17.11.): Unter acht Kindern EINE Gruppe, egal wie viele Trainer da sind.
     Sechs Kinder und zwei Trainer gaben zwei Dreiergruppen – dafür passt keine Spielform, und
     sechs Kinder tragen ein 3 gegen 3. Der zweite Trainer coacht mit oder nimmt Torwart bzw.
     Einzeltraining. Wer es anders will, bildet die Gruppen von Hand. Ab acht bleibt v536/v656.
     Ist die Kinderzahl noch unbekannt (0), gilt die alte Rechnung. */
  if(k>0&&k<2*TG_ZIEL_MIN)return 1;
  /* v864 (Charles 18.11., Bestandsaufnahme 1.8): EIN Trainer und zehn oder mehr Kinder → zwei Felder mit derselben Form.
     Eine Gruppe mit zwölf Kindern trug kaum eine Themenübung – „Training füllen“ wich auf Turnier- und Spaßformen aus,
     nach einer Vorlage saßen vier Kinder auf der Bank. Hebt v656 nur für diesen Fall auf; ab zwei Trainern gilt v656. */
  if(trainer===1&&k>=10)return 2;
  const wunsch=trainer>0?trainer:Math.max(1,st,Math.ceil(k/TG_ZIEL_MAX));
  const platz=Math.max(1,Math.floor(k/TG_ZIEL_MIN));
  return Math.max(1,Math.min(Math.max(Math.min(wunsch,platz),trainer),TG_NAMEN.length));
}
/* Mehr Gruppen, ohne die bestehenden umzuwerfen (PO-Entscheidung 18.09.: „Gruppe abspalten,
   Rest bleibt"). Die neue Gruppe holt sich Kinder von der jeweils größten, bis der Abstand
   höchstens eins beträgt – aus 7/6 wird 5/4/4. Namen, Trainer und die von Hand verschobenen
   Kinder der übrigen Gruppen bleiben unangetastet; neu gemischt wird nur auf ausdrücklichen
   Wunsch („🎲 Neu mischen"). */
function tgErweitern(n){
  const tg=tgFor(); if(!tg||!Array.isArray(tg.gruppen)||!tg.gruppen.length)return null;
  const g=tg.gruppen, trainers=tpGetCheckedTrainers();
  const ziel=Math.min(Number(n)||0,TG_NAMEN.length);
  while(g.length<ziel){
    /* Die neue Gruppe heißt nach ihrer POSITION – zwei Gruppen, also „Grüne Krokodile“.
       Nur wenn der Trainer diesen Namen schon vergeben hat, weicht sie auf den nächsten
       freien aus; sonst stünde „Blaue Haie“ neben „Blau“. */
    const genommen=new Set(g.map(y=>y.name));
    const frei=(TG_NAMEN[g.length]&&!genommen.has(TG_NAMEN[g.length].name))?TG_NAMEN[g.length]
      :(TG_NAMEN.find(x=>!genommen.has(x.name))||TG_NAMEN[g.length%TG_NAMEN.length]);
    const neu={...frei,trainer:trainers[g.length]||"",kinder:[]};
    g.push(neu);
    for(let schutz=0;schutz<200;schutz++){
      let gross=g[0];
      g.forEach(x=>{ if((x.kinder||[]).length>(gross.kinder||[]).length)gross=x; });
      if(gross===neu||gross.kinder.length-neu.kinder.length<=1)break;
      neu.kinder.push(gross.kinder.pop());
    }
  }
  tgSave(tg);
  return tg;
}
/* Gegenstück zu tgErweitern (v571): Die kleinste Gruppe wird aufgelöst, ihre Kinder gehen
   an die jeweils kleinste der übrigen. Namen, Trainer und von Hand verschobene Kinder der
   übrigen bleiben – wie beim Abspalten wird nicht neu gemischt. Vorher warf jedes
   Verkleinern die ganze Einteilung um, obwohl der Trainer sie gerade erst zurechtgeschoben
   hatte; neu gemischt wird nur auf ausdrücklichen Wunsch („🎲 Neu mischen"). */
function tgZusammenlegen(n){
  const tg=tgFor(); if(!tg||!Array.isArray(tg.gruppen)||!tg.gruppen.length)return null;
  const g=tg.gruppen, ziel=Math.max(1,Number(n)||1);
  while(g.length>ziel){
    /* Bei gleicher Größe die HINTERSTE auflösen (v573): Sie ist die zuletzt dazugekommene,
       und die vorderen Gruppen haben ihre Namen und Trainer seit dem Auslosen. Vorher traf es
       bei drei gleich großen Gruppen immer die erste – aus 4/4/4 wurde „Rote Füchse" zuerst. */
    let kleinst=0;
    g.forEach((x,i)=>{ if((x.kinder||[]).length<=(g[kleinst].kinder||[]).length)kleinst=i; });
    const weg=g.splice(kleinst,1)[0];
    (weg.kinder||[]).forEach(k=>{
      let z=g[0];
      g.forEach(x=>{ if((x.kinder||[]).length<(z.kinder||[]).length)z=x; });
      z.kinder.push(k);
    });
  }
  tgSave(tg);
  return tg;
}
/* v720: Die Gruppen rotieren durch alle Stationen – steht an einer davon ein Torwart, braucht
   möglichst jede Gruppe ein Kind mit Torwart-Vorliebe. Getauscht wird nur Torwart-Kind gegen ein
   anderes Kind gleicher Position in der Stärke-Reihe, damit die Gruppen ausgewogen bleiben. Nur beim
   Bilden – eine bestehende, von Hand geschobene Einteilung bleibt unangetastet. */
function tgTorwartVerteilen(gruppen){
  const kader=(typeof KADER!=="undefined"&&Array.isArray(KADER))?KADER:[];
  const istTw=n=>{ const k=kader.find(x=>x&&x.name===n); return !!(k&&k.tw); };
  for(let schutz=0;schutz<20;schutz++){
    const ohne=gruppen.find(g=>!g.kinder.some(istTw)), viele=gruppen.find(g=>g.kinder.filter(istTw).length>1);
    if(!ohne||!viele)break;
    /* v864: Getauscht wird mit dem Kind auf (möglichst) derselben Position der Stärke-Reihe – vorher immer mit dem
       ersten Kind der anderen Gruppe, was die Gruppen aus dem Gleichgewicht bringen konnte. */
    const i=viele.kinder.findIndex(istTw);
    let j=-1; ohne.kinder.forEach((n,x)=>{ if(!istTw(n)&&(j<0||Math.abs(x-i)<Math.abs(j-i)))j=x; });
    if(i<0||j<0)break;
    const a=viele.kinder[i]; viele.kinder[i]=ohne.kinder[j]; ohne.kinder[j]=a;
  }
  return gruppen;
}
function tgBilden(anzahl){
  /* v570: Ohne ausdrückliche Zahl entscheidet der Bedarf (tgBedarf) – Stationen der
     Einheit, Feldtrainer und Kinderzahl. Vorher war es allein die Trainerzahl. */
  const trainers=tpGetCheckedTrainers();
  const pool=_tgPool(); // Anwesenheit des Termins, sonst Zusagen, sonst Kader
  const n=Math.min(TG_NAMEN.length,Math.max(1,anzahl||tgBedarf(pool.namen.length)));
  const staerke=x=>(typeof teamStaerke==="function")?Math.max(0,teamStaerke(x)):0;
  const namen=pool.namen.slice().sort((a,b)=>staerke(b)-staerke(a));
  const gruppen=Array.from({length:n},(_,i)=>({...TG_NAMEN[i%TG_NAMEN.length],trainer:trainers[i]||"",kinder:[]}));
  // Schlangenlinie: ausgewogene Startaufteilung, danach frei verschiebbar
  namen.forEach((k,i)=>{const r=Math.floor(i/n),pos=r%2===0?(i%n):(n-1-(i%n));gruppen[pos].kinder.push(k);});
  tgTorwartVerteilen(gruppen);   // v720
  const tg={gruppen,ausAnwesenheit:pool.quelle==="anwesenheit",quelle:pool.quelle};
  tgSave(tg);
  return tg;
}
async function tgOpen(){
  await tgSync(); // erst den Server-Stand holen – sonst überschreibt ein Gerät die Kollegen
  if(typeof tpRsvpBereit==="function")await tpRsvpBereit();   // v577: erst die Zusagen, dann bilden
  let tg=tgFor()||tgBilden();
  if(typeof tgAnwesenheitAbgleich==="function"){tgAbgleichMelden(tgAnwesenheitAbgleich()); tg=tgFor()||tg;}
  document.getElementById("tg-modal")?.remove();
  const m=document.createElement("div");m.id="tg-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Trainingsgruppen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("tg-modal","👥","Trainingsgruppen","Kind antippen = nächste Gruppe · Größen dürfen ungleich sein","#16a34a")}
    <div id="tg-quelle" style="font-size:var(--s-klein);color:var(--text2);margin-bottom:8px"></div>
    <div id="tg-anzahl" role="group" aria-label="Anzahl der Gruppen" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px"></div>
    <div id="tg-liste"></div>
    <div style="display:flex;gap:8px;margin-top:10px">
      <button class="btn btn-sm" style="flex:1" onclick="tgNeuMischen()">🎲 Neu mischen</button>
      <button class="btn btn-p" style="flex:1" onclick="tgFertig()">✅ Fertig</button>
    </div>
  </div>`;
  document.body.appendChild(m);
  tgRender();
}
function tgRender(){
  const tg=tgFor(); const el=document.getElementById("tg-liste"); if(!el||!tg)return;
  const q=document.getElementById("tg-quelle");
  if(q)q.innerHTML=tg.ausAnwesenheit?"Quelle: Anwesenheit heute":"⚠️ Heute ist noch keine Anwesenheit erfasst – Basis ist der ganze Kader.";
  /* Gruppenzahl frei waehlbar (PO): je nach Uebung braucht man mehr Gruppen als Trainer
     da sind. „1" bleibt drin – das ist der bisherige Fall „alle zusammen" und darf nicht
     verloren gehen. Filterleiste, deshalb sind 40px hier zulaessig (Konvention: 36px nur
     in Listenzeilen/Filterleisten); aria-pressed macht die Wahl ohne Farbe erkennbar. */
  const az=document.getElementById("tg-anzahl");
  if(az){
    const jetzt=tg.gruppen.length;
    const kinder=tg.gruppen.reduce((s,g)=>s+g.kinder.length,0);
    /* v573: Welche Zahl die Einheit braucht, steht am Knopf – als Stern, nicht als Farbe
       allein, und als Satz darunter mit der Rechnung. */
    const vor=(typeof tpGruppenVorschlag==="function")?tpGruppenVorschlag(kinder):null;
    az.innerHTML=`<span style="font-size:var(--s-klein);color:var(--text2);margin-right:2px">Gruppen:</span>`
      +TG_NAMEN.map((_,i)=>{const n=i+1;const an=n===jetzt;const gut=!!(vor&&vor.n===n);
        return `<button onclick="tgAnzahlSetzen(${n})" aria-pressed="${an?"true":"false"}"${gut?' title="Passt zu den Feldern dieser Einheit"':""} style="min-width:44px;min-height:44px;padding:0 12px;border:1px solid ${gut&&!an?"var(--fam-training)":"var(--rand-bedien)"};${an?"border-color:transparent;background:var(--fam-training);color:#fff;":"background:var(--surface2);color:var(--text);"}border-radius:16px;font-family:inherit;font-size:var(--s-text);font-weight:800;cursor:pointer">${an?"✓ ":""}${n}${gut?" ★":""}</button>`;
      }).join("")
      +`<span style="font-size:var(--s-klein);color:var(--text3);margin-left:2px">${kinder} Kinder</span>`
      +(vor?`<div style="flex:1 0 100%;font-size:var(--s-klein);color:var(--text2);padding:4px 0 0;line-height:1.5">★ ${vor.n===jetzt?"passt":"empfohlen"}: die Felder dieser Einheit brauchen ${vor.bedarf.join(" + ")} = ${vor.bedarf.reduce((a,x)=>a+x,0)} Kinder${vor.fehlt?`, ${vor.fehlt} ${vor.fehlt===1?"Platz bleibt":"Plätze bleiben"} leer`:""}${vor.zuviel?`, ${vor.zuviel} ${vor.zuviel===1?"Kind wechselt":"Kinder wechseln"} ein`:""}.</div>`:"");
  }
  el.innerHTML=tg.gruppen.map((g,gi)=>`<div style="border:var(--border-s);border-left:4px solid ${g.farbe};border-radius:12px;padding:10px 12px;margin-bottom:8px">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        <button onclick="tgRename(${gi})" title="Gruppe umbenennen" style="border:none;background:transparent;font-family:inherit;font-size:var(--s-karte);font-weight:900;color:${g.farbe};cursor:pointer;min-height:44px;padding:0;margin:-8px 0">${g.emo} ${esc(g.name)} ✏️</button>
        <span style="font-size:var(--s-klein);color:var(--text3)">${g.kinder.length} Kinder</span>
        <button class="btn btn-sm" onclick="tgTrainerTipp(${gi})" title="Trainer wechseln" style="margin-left:auto;min-height:44px;font-size:var(--s-text)">🧢 ${esc(g.trainer||"– Trainer –")}</button>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
        ${g.kinder.map(k=>`<button class="btn btn-sm" onclick="tgKindTipp(${gi},'${k.replace(/'/g,"\\'")}')" title="Antippen = nächste Gruppe" style="min-height:44px;font-size:var(--s-text)">${esc(k)}</button>`).join("")||'<span style="font-size:var(--s-klein);color:var(--text3)">leer</span>'}
      </div>
    </div>`).join("");
}
function tgKindTipp(gi,kind){
  const tg=tgFor(); if(!tg)return;
  tg.gruppen[gi].kinder=tg.gruppen[gi].kinder.filter(k=>k!==kind);
  tg.gruppen[(gi+1)%tg.gruppen.length].kinder.push(kind);
  tgSave(tg);tgRender();
}
function tgTrainerTipp(gi){
  const tg=tgFor(); if(!tg)return;
  const trainers=tpGetCheckedTrainers(); if(!trainers.length)return;
  const cur=trainers.indexOf(tg.gruppen[gi].trainer);
  tg.gruppen[gi].trainer=trainers[(cur+1)%trainers.length];
  tgSave(tg);tgRender();
}
async function tgRename(gi){
  const tg=tgFor(); if(!tg)return;
  /* v836: eigenes Eingabefenster statt prompt() */
  const roh=(typeof frageText==="function")?await frageText({emoji:"👥",titel:"Gruppe umbenennen",wert:tg.gruppen[gi].name,ja:"Übernehmen"}):prompt("Neuer Gruppenname:",tg.gruppen[gi].name);
  const name=String(roh||"").replace(/\s+/g," ").trim().slice(0,40); if(!name)return;
  tg.gruppen[gi].name=name;
  tgSave(tg);tgRender();
}
// Neu mischen behaelt die eingestellte Gruppenzahl – sonst springt sie beim Wuerfeln
// auf die Trainerzahl zurueck und die eben getroffene Wahl waere weg.
function tgNeuMischen(){const tg=tgFor();tgBilden(tg&&tg.gruppen?tg.gruppen.length:undefined);tgRender();}
/* Gruppenzahl umstellen. v570: MEHR Gruppen spalten ab – die bestehenden behalten ihre
   Kinder, ihren Namen und ihren Trainer (PO-Entscheidung 18.09.). WENIGER Gruppen werden
   neu gebildet: zusammenlegen ginge nur durch Raten, wer zu wem kommt. */
function tgAnzahlSetzen(n){
  const tg=tgFor();
  const da=(tg&&Array.isArray(tg.gruppen))?tg.gruppen.length:0;
  if(da&&n>da)tgErweitern(n);
  else if(da&&n<da)tgZusammenlegen(n);
  else if(!da)tgBilden(n);
  tgRender();
}
// ℹ️ direkt aus dem Übungs-Picker: Detail über dem Picker anzeigen (dessen z-index ist höher)
function tpPickerInfo(idx){
  tpShowExercise(idx);
  const m=document.body.lastElementChild;
  if(m&&m.id!=="tp-pick-modal")m.style.zIndex="10006";
}

/* Deep-Link-Router-Helfer: die Render-Funktionen der Sonderrouten (Ticker, Kind-Link,
   Vertretung, Turnier) leben in Welle-2-Dateien. Im Eltern-Ordner laedt bei Sonderrouten
   alles in EINER Welle, ein Direktlink auf trainer/?handover traefe sie aber leer an.
   Darum kurz warten statt hart aufrufen - und nach 4 s ehrlich Bescheid sagen. */
function routeRender(name,arg){
  if(typeof nutzungLog==="function")nutzungLog("route",name);
  if(typeof window[name]==="function"){window[name](arg);return;}
  let n=0;
  const iv=setInterval(()=>{
    if(typeof window[name]==="function"){clearInterval(iv);window[name](arg);return;}
    if(++n>40){
      clearInterval(iv);
      document.body.innerHTML='<div style="font-family:system-ui;text-align:center;padding:48px;color:#334155">'+
        '<div style="font-size:34px;margin-bottom:10px">📡</div>'+
        '<div style="font-weight:700;margin-bottom:6px">Diese Ansicht konnte nicht geladen werden</div>'+
        '<div style="font-size:var(--s-text);color:#64748b;margin-bottom:16px">Die Verbindung war zu langsam oder ist abgebrochen.</div>'+
        '<button class="btn btn-p" onclick="location.reload()" style="min-height:44px;font-size:var(--s-karte)">Neu laden</button></div>';
    }
  },100);
}


/* v797: Startleiste im Trainingsplan – sichtbar, solange Plan-Blöcke da sind und der echte Startknopf außerhalb des Bildes liegt (seit v820 nur am Trainingstag). */
(function(){
  let io=null, echtImBild=false;
  function leiste(){ return document.getElementById("tp-start-leiste"); }
  function aktualisieren(){
    const l=leiste(); if(!l)return;
    const sub=document.getElementById("train-sub-planung");
    const hatPlan=!!document.querySelector("#tp-timeline .tp-slot");
    const sichtbar=!!(sub&&sub.offsetParent!==null);
    /* v820: nur am Trainingstag. Beim Planen an anderen Tagen lag der Knopf über Chips und Blöcken;
       am Platz bleibt der Start einen Tipp entfernt. */
    const tag=(document.getElementById("tp-date")||{}).value||"";
    const heute=isoLokal();   // Ortszeit (core.js, Welle 1) – ein UTC-„heute“ wäre abends schon morgen
    l.hidden=!(hatPlan&&sichtbar&&!echtImBild&&tag===heute);
  }
  function beobachten(){
    const echt=document.getElementById("tp-start-echt"); if(!echt||io||typeof IntersectionObserver!=="function")return;
    io=new IntersectionObserver(es=>{ echtImBild=es.some(e=>e.isIntersecting); aktualisieren(); });
    io.observe(echt);
  }
  function takt(){ beobachten(); aktualisieren(); }
  setInterval(takt,1500);
  window.tpStartLeisteAktualisieren=takt;
})();
