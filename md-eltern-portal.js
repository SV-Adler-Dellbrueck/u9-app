/* ═══════════════════════════════════════════════════════════
   ADLER MATCHDAY & ELTERN LAYER (Modularisierung 7/8)
   1) Eltern-Portal: OTP-Login, Dashboard, RSVP, Carpool, Fanfacts,
      Teamkasse, Kabine (Kids-Mode) + KADER/TRAINER-Stammdaten.
   2) Spieltag/Taktik: Bearbeitbare Aufstellung, Print/PDF,
      Taktik-Board, Canvas-Draw, Video-Taktikboard.
   3) Termine/Match-Zentrale: Kalender, Nominierung+RSVP, Spieluhr,
      Ticker, Spielbericht, Analyse, Blitz, Voice, Live-Aktion.
   Laedt nach quiz.js, vor dem Haupt-Skript.
   Top-Level: nur renderTrainerUI() (blockintern definiert).
   ═══════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════
   ELTERN-PORTAL / OTP-AUTH (Phase 10-L) – Login per 6-stelligem Code. Seit v604 zweiter
   Weg neben E-Mail und Passwort (authPasswortLogin) und der Einladungskarte.
   Bewusst OTP-Code statt Magic-Link: der Code wird IN der PWA eingegeben → Session
   bleibt im selben Kontext (kein Browser-Wechsel). Session-Format = SB_TOKEN_KEY,
   damit Refresh/Header/401-Handling wiederverwendet werden.
   Merksatz: Rollen-Routing = UX, die Sicherheit macht ausschließlich die RLS.
═══════════════════════════════════ */
/* v636: Supabase antwortet englisch („For security purposes, you can only request this after
   60 seconds.“). Eltern sehen nur deutsche Sätze; unbekannte Meldungen bekommen einen Ersatztext. */
function authFehlerDeutsch(m,ersatz){
  m=String(m||"");
  if(/seconds|rate limit|too many/i.test(m))return "Bitte eine Minute warten und dann nochmal – aus Sicherheitsgründen geht das nicht öfter.";
  if(/expired|invalid.*(otp|token)|token.*(expired|invalid)/i.test(m))return "Der Code ist abgelaufen oder falsch. Bitte einen neuen anfordern.";
  if(/invalid login|invalid.*credentials/i.test(m))return "E-Mail oder Passwort stimmt nicht. Noch kein Passwort? Dann unten „Code per E-Mail“.";
  if(/email.*(invalid|valid)|unable to validate email/i.test(m))return "Diese E-Mail-Adresse sieht nicht richtig aus.";
  if(/weak|at least|characters/i.test(m))return "Das Passwort ist zu schwach – bitte "+pwRegelText()+".";
  if(/network|failed to fetch/i.test(m))return "Gerade kein Internet – bitte gleich nochmal.";
  /* v765: Die Datenbank lehnt Adressen ab, die nicht beim Trainerteam hinterlegt sind (Hook hook_restrict_signup_to_whitelist).
     Vorher stand dafür nur „Code konnte nicht gesendet werden“ – eine Mutter kam damit nicht weiter. */
  if(/nicht freigeschaltet|not.*(allowed|whitelist)/i.test(m))return "Diese E-Mail-Adresse ist beim Trainerteam nicht hinterlegt. Bitte genau die Adresse nehmen, die du dem Trainerteam gegeben hast – oder die Einladungskarte benutzen.";
  return ersatz;
}
async function authOtpRequest(email){
  const r=await fetch(`${SB_URL}/auth/v1/otp`,{method:"POST",headers:{'apikey':SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,create_user:true})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(authFehlerDeutsch([data.error_description,data.msg,data.message,data.error,data.error_code].filter(Boolean).join(" "),"Code konnte nicht gesendet werden."));
  return true;
}
async function authOtpVerify(email,token){
  const r=await fetch(`${SB_URL}/auth/v1/verify`,{method:"POST",headers:{'apikey':SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,token,type:"email"})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||!data.access_token)throw new Error(authFehlerDeutsch(data.error_description||data.msg||data.error,"Code ungültig oder abgelaufen."));
  elternSitzungSpeichern(data);
  return true;
}
function elternSitzungSpeichern(data){
  const expiresAt=data.expires_at||(Math.floor(Date.now()/1000)+(data.expires_in||3600));
  localStorage.setItem(SB_TOKEN_KEY_ELTERN,JSON.stringify({access_token:data.access_token,refresh_token:data.refresh_token||null,expires_at:expiresAt})); // eigenes Fach – ueberschreibt den Trainer nicht mehr
}
/* v604: Anmelden mit E-Mail und Passwort. Konten aus der Einladungskarte haben eines;
   aeltere Konten (nur Einmal-Code) nicht – die nehmen den Code und legen im Eltern-Bereich
   eines fest. Kein Mailversand noetig, deshalb der Hauptweg. */
async function authPasswortLogin(email,passwort){
  const r=await fetch(`${SB_URL}/auth/v1/token?grant_type=password`,{method:"POST",headers:{'apikey':SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password:passwort})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||!data.access_token){
    const m=String(data.error_description||data.msg||data.error||"");
    throw new Error(/invalid/i.test(m)?"E-Mail oder Passwort stimmt nicht. Noch kein Passwort? Dann unten „Code per E-Mail“.":authFehlerDeutsch(m,"Anmeldung hat nicht geklappt – bitte nochmal."));
  }
  elternSitzungSpeichern(data);
  return true;
}
/* v636: authRole unterscheidet „kein Profil“ von „kein Netz“. Vorher warf ein Öffnen ohne
   Empfang am Platz die Anmeldung weg (Token samt refresh_token gelöscht). Jetzt gilt bei Netz-
   oder Serverfehler die zuletzt bestätigte Rolle weiter; abgemeldet wird nur bei echter Antwort. */
let _authOffline=false;
async function authRole(){
  _authOffline=false;
  if(!sbToken())return null;
  try{
    /* v731 (PO 03.10.: „Sehe Löschen nicht im Trainerzugang“): ohne Filter kam die erste Zeile zurück, die die
       Datenbank zeigt – Trainer dürfen alle Profile lesen, die erste war ein Elternkonto. Die App hielt das
       Trainerkonto deshalb für „parent“ (kein Löschen in der Galerie u. a.). Immer nur das eigene Profil. */
    const uid=typeof sbUid==="function"?sbUid():null; if(!uid)return null;
    const r=await fetch(`${SB_URL}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(uid)}`,{headers:sbAuthHeaders()});
    if(!r.ok){ if(r.status>=500){_authOffline=true; try{return localStorage.getItem("adler_rolle")||null;}catch(e){return null;}} return null; }
    const rows=await r.json();
    const rolle=(rows[0]&&rows[0].role)||null;
    try{ if(rolle)localStorage.setItem("adler_rolle",rolle); else localStorage.removeItem("adler_rolle"); }catch(e){}
    return rolle;
  }catch(e){ _authOffline=true; try{return localStorage.getItem("adler_rolle")||null;}catch(e2){return null;} }
}
let epEmail="";
async function elternTrainerHatKind(){
  const mail=(typeof sbEmail==="function")?sbEmail():null; if(!mail)return false;
  try{ const r=await fetch(`${SB_URL}/rest/v1/eltern_kinder?email=eq.${encodeURIComponent(mail)}&select=spieler_id&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)return ((await r.json())||[]).length>0; }catch(e){}
  return false;
}
async function renderElternPortal(){
  /* v604: Einladungskarte (?portal&einladung=CODE). Den Code sofort aus der Adresse nehmen
     und nur fuer diesen Tab puffern – ein Lesezeichen oder ein geteilter Bildschirm traegt
     ihn dann nicht weiter. Die Einladungsseite liest ihn aus dem Puffer. */
  try{
    const einlUrl=new URLSearchParams(location.search).get("einladung");
    if(einlUrl){sessionStorage.setItem("adler_einladung",einlUrl);history.replaceState({},"",location.pathname+"?portal");}
  }catch(e){}
  let einl=null; try{einl=sessionStorage.getItem("adler_einladung");}catch(e){}
  /* War die Kabine aktiv (Kids-Modus), legt sich sofort ein Vorhang darueber: sonst sieht
     das Kind nach einem Reload eine Sekunde lang das Eltern-Dashboard. kabineOpen entfernt
     ihn; die Sicherung raeumt ihn weg, falls doch der Login erscheint. */
  try{
    if(!einl&&localStorage.getItem("adler_kabine_aktiv")==="1"&&sbToken()&&!document.getElementById("kabine-splash")){
      const sp=document.createElement("div"); sp.id="kabine-splash";
      sp.style.cssText="position:fixed;inset:0;z-index:10052;background:linear-gradient(160deg,#0f172a,#1e3a8a);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-family:inherit";
      sp.innerHTML='<div style="font-size:52px">🦅</div><div style="font-size:var(--s-karte);font-weight:800">Kabine wird geöffnet…</div>';
      document.body.appendChild(sp);
      setTimeout(()=>{document.getElementById("kabine-splash")?.remove();},12000);
    }
  }catch(e){}
  let root=document.getElementById("eltern-portal");
  if(!root){root=document.createElement("div");root.id="eltern-portal";root.style.cssText="min-height:100vh;background:#f1f5f9;font-family:inherit;padding:16px";document.body.appendChild(root);}
  // UX 5 (Forever-Login): access_token abgelaufen, aber refresh_token noch gültig? Still erneuern,
  // bevor wir zum OTP-Login zurückfallen – Eltern bleiben praktisch dauerhaft eingeloggt.
  if(!sbToken()){const s=sbSession();if(s&&s.refresh_token){root.innerHTML='<div style="text-align:center;padding:48px;color:#64748b">Lade…</div>';await sbRefreshToken();}}
  if(einl)return elternEinladungView(root,einl);
  if(sbToken()){
    root.innerHTML='<div style="text-align:center;padding:48px;color:#64748b">Lade…</div>';
    const role=await authRole();
    if(role==="parent")return elternPortalDashboard(root);
    /* v738 (Markus, 04.10.: „komme gar nicht mehr in die Elternversion … sagt, dass ich als Trainer angemeldet bin“):
       Seit v731 erkennt die App Trainerkonten richtig – und sperrte damit jeden Trainer aus, der selbst Vater oder
       Mutter ist. Ein Trainerkonto mit eigenem Kind öffnet das Eltern-Dashboard (es zeigt nur die Kinder der eigenen
       E-Mail); nur ein Trainerkonto ohne Kind bekommt den Hinweis. */
    if(role==="trainer"){ if(await elternTrainerHatKind())return elternPortalDashboard(root); return elternPortalTrainerNotice(root); }
    if(_authOffline){ root.innerHTML='<div style="text-align:center;padding:48px 20px;color:var(--text2);font-size:var(--s-karte)">📶 Gerade kein Internet.<br><br><button class="btn" style="min-height:48px" onclick="renderElternPortal()">Nochmal versuchen</button></div>'; return; }   // v636: nicht abmelden, nur weil das Netz fehlt
    localStorage.removeItem(SB_TOKEN_KEY_ELTERN); // Session ohne Profil/Rolle → verwerfen
  }
  elternPortalLogin(root);
}
/* v604: Zwei Wege, einer davon ohne E-Mail-Versand. Zuerst E-Mail und Passwort; der
   Einmal-Code bleibt fuer aeltere Konten ohne Passwort und fuer „Passwort vergessen“. */
/* v822: font-family:inherit – Felder und Knöpfe der Anmeldung standen in der Systemschrift statt in der Schrift der App. */
const EP_FELD="font-family:inherit;width:100%;padding:11px;margin:6px 0 12px;border:1px solid var(--rand-bedien);border-radius:10px;font-size:var(--s-karte);box-sizing:border-box";
/* v876: Knöpfe der Anmeldung tragen die Bauarten aus styles.css (.btn-p, .btn-link) – hier steht nur noch Platz. */
const EP_KNOPF="width:100%;justify-content:center;font-size:var(--s-karte)";
const EP_LINK="width:100%;justify-content:center;margin-top:6px";
function elternPortalKopf(){
  return `<div style="text-align:center"><img src="logo.png" alt="SV Adler Dellbrück" width="72" height="72" style="border-radius:50%;background:#fff"></div>
    <div style="text-align:center;font-size:var(--s-teil);font-weight:800;margin-top:6px">Eltern-Bereich</div>
    <div style="text-align:center;font-size:var(--s-text);color:#475569;margin:6px 0 18px">SV Adler Dellbrück U9</div>`;
}
function elternPortalLogin(root,vorEmail){
  root.innerHTML=`<div style="max-width:360px;margin:7vh auto 0;background:#fff;border-radius:16px;padding:24px;box-shadow:0 8px 32px rgba(0,0,0,.1)">
    ${elternPortalKopf()}
    <form id="ep-step-pw" onsubmit="event.preventDefault();elternPortalPasswort()">
      <label for="ep-email" style="font-size:var(--s-text);color:#475569">E-Mail-Adresse</label>
      <input id="ep-email" type="email" inputmode="email" autocomplete="username" placeholder="name@mail.de" style="${EP_FELD}">
      <label for="ep-pw" style="font-size:var(--s-text);color:#475569">Passwort</label>
      <input id="ep-pw" type="password" autocomplete="current-password" style="${EP_FELD}">
      <button id="ep-login" type="submit" class="btn btn-p" style="${EP_KNOPF}">Anmelden</button>
      <button type="button" onclick="elternPortalCodeWeg()" class="btn btn-link" style="${EP_LINK}">Noch kein Passwort oder vergessen? Code per E-Mail</button>
    </form>
    <div id="ep-step-email" style="display:none">
      <div style="font-size:var(--s-text);color:#475569;margin-bottom:8px">Wir schicken dir einen Anmelde-Code. Im Eltern-Bereich kannst du danach ein Passwort festlegen.</div>
      <label for="ep-email2" style="font-size:var(--s-text);color:#475569">E-Mail-Adresse</label>
      <input id="ep-email2" type="email" inputmode="email" autocomplete="email" placeholder="name@mail.de" style="${EP_FELD}">
      <button id="ep-send" onclick="elternPortalSend()" class="btn btn-p" style="${EP_KNOPF}">Code anfordern</button>
      <button onclick="elternPortalHaveCode()" class="btn btn-link" style="${EP_LINK}">Code schon erhalten? → eingeben</button>
      <button onclick="elternPortalLogin(document.getElementById('eltern-portal'))" class="btn btn-link" style="${EP_LINK}">← mit Passwort anmelden</button>
    </div>
    <div id="ep-step-code" style="display:none">
      <div style="font-size:var(--s-text);color:#475569;margin-bottom:6px">Code aus der E-Mail an <b id="ep-email-show"></b>:</div>
      <input id="ep-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Code eingeben" aria-label="Code aus der E-Mail" style="width:100%;padding:11px;margin:6px 0 12px;border:1px solid var(--rand-bedien);border-radius:10px;font-size:var(--s-seite);letter-spacing:4px;text-align:center;box-sizing:border-box">
      <button id="ep-verify" onclick="elternPortalVerify()" class="btn btn-p" style="${EP_KNOPF}">Anmelden</button>
      <button onclick="elternPortalCodeWeg()" class="btn btn-link" style="${EP_LINK}">← andere E-Mail</button>
    </div>
    <div id="ep-err" role="alert" style="font-size:var(--s-text);color:#b91c1c;min-height:16px;margin-top:10px;text-align:center"></div>
    <div style="font-size:var(--s-klein);color:#475569;text-align:center;margin-top:14px">Den Zugang gibt es mit der Einladungskarte vom Trainerteam – persönliche Angaben siehst du nur zu deinem eigenen Kind.</div>
  </div>`;
  if(vorEmail){const e=document.getElementById("ep-email");if(e)e.value=vorEmail;}
  if(typeof elternThemeInit==="function"){ elternThemeInit(); elternThemeSweep(root); } // Login-Screen dem Theme folgen lassen
}
function elternPortalCodeWeg(){
  const mail=(document.getElementById("ep-email")?.value||document.getElementById("ep-email2")?.value||epEmail||"").trim();
  ["ep-step-pw","ep-step-code"].forEach(id=>{const x=document.getElementById(id);if(x)x.style.display="none";});
  const st=document.getElementById("ep-step-email");if(st)st.style.display="";
  const e2=document.getElementById("ep-email2");if(e2){if(mail)e2.value=mail;e2.focus();}
  const err=document.getElementById("ep-err");if(err)err.textContent="";
}
async function elternPortalPasswort(){
  const email=(document.getElementById("ep-email")?.value||"").trim().toLowerCase();
  const pw=document.getElementById("ep-pw")?.value||"";
  const err=document.getElementById("ep-err");if(err)err.textContent="";
  if(!/.+@.+\..+/.test(email)){if(err)err.textContent="Bitte eine gültige E-Mail eingeben";return;}
  if(!pw){if(err)err.textContent="Bitte das Passwort eingeben";return;}
  const btn=document.getElementById("ep-login");if(btn){btn.disabled=true;btn.textContent="Prüfe…";}
  try{
    await authPasswortLogin(email,pw);
    document.getElementById("eltern-portal")?.remove();
    renderElternPortal();
  }catch(e){if(err)err.textContent=e.message;if(btn){btn.disabled=false;btn.textContent="Anmelden";}}
}
async function elternPortalSend(){
  const email=document.getElementById("ep-email2")?.value.trim().toLowerCase();
  const err=document.getElementById("ep-err");if(err)err.textContent="";
  if(!email||!/.+@.+\..+/.test(email)){if(err)err.textContent="Bitte eine gültige E-Mail eingeben";return;}
  const btn=document.getElementById("ep-send");if(btn){btn.disabled=true;btn.textContent="Sende…";}
  try{
    /* v765: Den früheren Vorab-Check per RPC is_email_whitelisted gibt es nicht mehr – die Funktion ist seit dem 27.09. für
       anonyme Aufrufe gesperrt (sie verriet sonst, wer Eltern ist), der Aufruf lief seitdem ins Leere. Die Prüfung macht der Hook
       der Datenbank; authFehlerDeutsch übersetzt seine Antwort. */
    await authOtpRequest(email);
    epEmail=email;
    document.getElementById("ep-step-email").style.display="none";
    document.getElementById("ep-step-code").style.display="";
    document.getElementById("ep-email-show").textContent=email;
    document.getElementById("ep-code")?.focus();
  }catch(e){if(err)err.textContent=e.message;}
  finally{if(btn){btn.disabled=false;btn.textContent="Code anfordern";}}
}
// Direkt zur Code-Eingabe, ohne neu anzufordern (z. B. bei Rate-Limit oder Code schon in der Inbox).
function elternPortalHaveCode(){
  const email=document.getElementById("ep-email2")?.value.trim().toLowerCase();
  const err=document.getElementById("ep-err");if(err)err.textContent="";
  if(!email||!/.+@.+\..+/.test(email)){if(err)err.textContent="Bitte zuerst deine E-Mail eingeben";return;}
  epEmail=email;
  document.getElementById("ep-step-email").style.display="none";
  document.getElementById("ep-step-code").style.display="";
  document.getElementById("ep-email-show").textContent=email;
  document.getElementById("ep-code")?.focus();
}
async function elternPortalVerify(){
  const code=(document.getElementById("ep-code")?.value||"").replace(/\D/g,""); // nur Ziffern, Leerzeichen raus
  const err=document.getElementById("ep-err");if(err)err.textContent="";
  if(!code||code.length<6){if(err)err.textContent="Bitte den Code aus der E-Mail eingeben";return;}
  const btn=document.getElementById("ep-verify");if(btn){btn.disabled=true;btn.textContent="Prüfe…";}
  try{
    await authOtpVerify(epEmail,code);
    document.getElementById("eltern-portal")?.remove();
    renderElternPortal();
    /* v837: „Passwort vergessen“ endete im Dashboard – ohne neues Passwort begann beim nächsten
       Mal alles von vorn. Einmal nach dem Code-Login das Fenster anbieten; schließen heißt „später“. */
    setTimeout(()=>{ if(document.getElementById("ep-dash-body")&&typeof elternPasswortOpen==="function"){ elternPasswortOpen(); toast("Angemeldet ✓ Lege jetzt ein neues Passwort fest – oder schließe das Fenster."); } },1800);
  }catch(e){if(err)err.textContent=e.message;if(btn){btn.disabled=false;btn.textContent="Anmelden";}}
}
function elternPortalLogout(){ localStorage.removeItem(SB_TOKEN_KEY_ELTERN); try{localStorage.removeItem("adler_rolle");localStorage.removeItem("adler_dsgvo_v");localStorage.removeItem("adler_eltern_stand");}catch(e){} document.getElementById("eltern-portal")?.remove(); renderElternPortal(); }
/* ═══ v604: Einladungskarte ═══
   Die Karte traegt einen QR-Code auf eltern/?portal&einladung=CODE. renderElternPortal
   puffert den Code und ruft hierher. Die Edge Function eltern-einladung prueft ihn und
   legt das Konto an – bestaetigt, ohne Mail. Danach meldet sich die Seite mit genau dem
   eben gewaehlten Passwort an, und die Eltern stehen im Dashboard. */
function elternEinladungFn(body){
  const t=sbToken();
  return fetch(`${SB_URL}/functions/v1/eltern-einladung`,{method:"POST",
    headers:{'apikey':SB_KEY,'Authorization':'Bearer '+(t||SB_KEY),'Content-Type':'application/json'},
    body:JSON.stringify(body)}).then(async r=>{const d=await r.json().catch(()=>({}));return {status:r.status,...d};});
}
function elternEinladungVergessen(){ try{sessionStorage.removeItem("adler_einladung");}catch(e){} }
function elternEinladungRahmen(root,inhalt){
  root.innerHTML=`<div style="max-width:380px;margin:5vh auto 0;background:#fff;border-radius:16px;padding:24px;box-shadow:0 8px 32px rgba(0,0,0,.1)">
    ${elternPortalKopf()}${inhalt}
    <div id="einl-err" role="alert" style="font-size:var(--s-text);color:#b91c1c;min-height:16px;margin-top:10px;text-align:center"></div>
  </div>`;
  if(typeof elternThemeInit==="function"){ elternThemeInit(); elternThemeSweep(root); }
}
async function elternEinladungView(root,code){
  elternEinladungRahmen(root,'<div style="text-align:center;color:#475569">Einladung wird geprüft…</div>');
  let info;
  try{info=await elternEinladungFn({aktion:"pruefen",code});}
  catch(e){info={ok:false,fehler:"Keine Verbindung. Bitte WLAN oder mobile Daten prüfen und die Seite neu laden."};}
  if(!info||!info.ok){
    elternEinladungRahmen(root,`<div style="font-size:var(--s-karte);font-weight:800;text-align:center;margin-bottom:8px">Das hat nicht geklappt</div>
      <div style="font-size:var(--s-text);color:#334155;text-align:center">${esc((info&&info.fehler)||"Die Karte konnte nicht geprüft werden.")}</div>
      <button onclick="elternEinladungVergessen();renderElternPortal()" class="btn btn-p" style="${EP_KNOPF};margin-top:16px">Zur Anmeldung</button>`);
    return;
  }
  window._einlCode=code; window._einlVorname=info.vorname||"";
  const fuer=info.vorname?`die Familie von <b>${esc(info.vorname)}</b>`:"eure Familie";   // v710: „Einladung für die eure Familie“
  let rolle=null; if(sbToken())rolle=await authRole();
  if(rolle==="parent"||rolle==="trainer"){
    elternEinladungRahmen(root,`<div style="font-size:var(--s-karte);font-weight:800;text-align:center">Willkommen bei der U9!</div>
      <div style="font-size:var(--s-text);color:#334155;text-align:center;margin:8px 0 14px">Einladung für ${fuer}.<br>Du bist schon angemeldet als <b>${esc(sbEmail()||"")}</b>.</div>
      <button id="einl-ok" onclick="elternEinladungEinloesen()" class="btn btn-p" style="${EP_KNOPF}">Mit diesem Konto verbinden</button>
      <button onclick="elternEinladungAbmelden()" class="btn btn-link" style="${EP_LINK}">Anderes Konto verwenden</button>`);
    return;
  }
  elternEinladungRahmen(root,`<div style="font-size:var(--s-karte);font-weight:800;text-align:center">Willkommen bei der U9!</div>
    <div style="font-size:var(--s-text);color:#334155;text-align:center;margin:8px 0 16px">Einladung für ${fuer}. Leg dir hier deinen Zugang an – das dauert eine Minute.</div>
    <form onsubmit="event.preventDefault();elternEinladungEinloesen()">
      <label for="einl-email" style="font-size:var(--s-text);color:#475569">Deine E-Mail-Adresse</label>
      <input id="einl-email" type="email" inputmode="email" autocomplete="username" placeholder="name@mail.de" style="${EP_FELD}">
      <label for="einl-pw" style="font-size:var(--s-text);color:#475569">Passwort festlegen (${pwRegelText()})</label>
      <input id="einl-pw" type="password" autocomplete="new-password" minlength="10" style="${EP_FELD}">
      <label for="einl-pw2" style="font-size:var(--s-text);color:#475569">Passwort wiederholen</label>
      <input id="einl-pw2" type="password" autocomplete="new-password" minlength="10" style="${EP_FELD}">
      <button id="einl-ok" type="submit" class="btn btn-p" style="${EP_KNOPF}">Zugang anlegen</button>
    </form>
    <button onclick="elternEinladungMitKonto()" class="btn btn-link" style="${EP_LINK}">Ich habe schon ein Konto</button>
    <div style="font-size:var(--s-klein);color:#475569;text-align:center;margin-top:8px">Mit dieser Karte können sich zwei Elternteile anmelden, jede Person mit eigener E-Mail.</div>`);
  document.getElementById("einl-email")?.focus();
}
function elternEinladungAbmelden(){ localStorage.removeItem(SB_TOKEN_KEY_ELTERN); renderElternPortal(); }
/* Wer schon ein Konto hat, meldet sich normal an; die Einladung bleibt im Puffer und
   erscheint nach der Anmeldung als „Mit diesem Konto verbinden“. */
function elternEinladungMitKonto(){ const root=document.getElementById("eltern-portal"); if(root)elternPortalLogin(root); }
async function elternEinladungEinloesen(){
  const err=document.getElementById("einl-err");if(err)err.textContent="";
  const code=window._einlCode; if(!code)return renderElternPortal();
  const angemeldet=!!sbToken();
  let email="",pw="";
  if(!angemeldet){
    email=(document.getElementById("einl-email")?.value||"").trim().toLowerCase();
    pw=document.getElementById("einl-pw")?.value||"";
    const pw2=document.getElementById("einl-pw2")?.value||"";
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){if(err)err.textContent="Bitte eine gültige E-Mail-Adresse eingeben.";return;}
    {const f=pwRegelFehler(pw);if(f){if(err)err.textContent=f;return;}}
    if(pw!==pw2){if(err)err.textContent="Die beiden Passwörter sind nicht gleich.";return;}
  }
  const btn=document.getElementById("einl-ok");if(btn){btn.disabled=true;btn.textContent="Einen Moment…";}
  const fertig=t=>{if(btn){btn.disabled=false;btn.textContent=t;}};
  let r;
  try{r=await elternEinladungFn({aktion:"einloesen",code,email,passwort:pw});}
  catch(e){r={ok:false,fehler:"Keine Verbindung. Bitte gleich noch einmal versuchen."};}
  if(!r||!r.ok){if(err)err.textContent=(r&&r.fehler)||"Das hat nicht geklappt.";fertig(angemeldet?"Mit diesem Konto verbinden":"Zugang anlegen");return;}
  elternEinladungVergessen();
  const root=document.getElementById("eltern-portal");
  if(angemeldet){ if(typeof toast==="function")toast("✅ Verbunden"); return renderElternPortal(); }
  if(r.bestehend){
    /* Die Adresse hatte schon ein Konto. Ein fremdes Passwort setzt die Funktion nie –
       das Kind ist zugeordnet, anmelden geht wie bisher. */
    if(root){elternPortalLogin(root,email);const e=document.getElementById("ep-err");if(e){e.style.color="#047857";e.textContent="Für diese E-Mail gibt es schon ein Konto – das Kind ist jetzt zugeordnet. Bitte mit deinem Passwort anmelden oder unten einen Code anfordern.";}}
    return;
  }
  try{ await authPasswortLogin(email,pw); }
  catch(e){ if(root){elternPortalLogin(root,email);} return; }
  document.getElementById("eltern-portal")?.remove();
  renderElternPortal();
}
/* v604: Passwort festlegen oder aendern – fuer Konten aus der Zeit vor den Karten (nur
   Einmal-Code) und fuer „Passwort vergessen“: Code anfordern, anmelden, hier neu setzen.
   Eigenes Overlay statt prompt() (CLAUDE.md: keine Systemdialoge im Eltern-Bereich). */
function elternPasswortOpen(){
  document.getElementById("ep-pw-modal")?.remove();
  const m=document.createElement("div");m.id="ep-pw-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Passwort festlegen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10040;display:flex;align-items:center;justify-content:center;padding:16px";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<form onsubmit="event.preventDefault();elternPasswortSpeichern()" style="background:var(--surface);color:var(--text);border-radius:16px;padding:20px;max-width:360px;width:100%">
    <div style="font-size:var(--s-karte);font-weight:800;margin-bottom:4px">🔑 Passwort festlegen</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-bottom:10px">Danach kannst du dich mit E-Mail und Passwort anmelden – auch auf einem zweiten Gerät.</div>
    <label for="ep-neu1" style="font-size:var(--s-text);color:var(--text2)">Neues Passwort (${pwRegelText()})</label>
    <input id="ep-neu1" type="password" autocomplete="new-password" minlength="10" style="${EP_FELD}">
    <label for="ep-neu2" style="font-size:var(--s-text);color:var(--text2)">Wiederholen</label>
    <input id="ep-neu2" type="password" autocomplete="new-password" minlength="10" style="${EP_FELD}">
    <div id="ep-neu-err" role="alert" style="font-size:var(--s-text);color:var(--red);min-height:16px;margin-bottom:6px"></div>
    <button id="ep-neu-ok" type="submit" class="btn btn-p" style="${EP_KNOPF}">Speichern</button>
    <button type="button" onclick="document.getElementById('ep-pw-modal').remove()" class="btn btn-link" style="${EP_LINK}">Abbrechen</button>
  </form>`;
  document.body.appendChild(m);
  document.getElementById("ep-neu1")?.focus();
}
async function elternPasswortSpeichern(){
  const a=document.getElementById("ep-neu1")?.value||"", b=document.getElementById("ep-neu2")?.value||"";
  const err=document.getElementById("ep-neu-err");if(err)err.textContent="";
  {const f=pwRegelFehler(a);if(f){if(err)err.textContent=f;return;}}
  if(a!==b){if(err)err.textContent="Die beiden Passwörter sind nicht gleich.";return;}
  const btn=document.getElementById("ep-neu-ok");if(btn){btn.disabled=true;btn.textContent="Speichere…";}
  try{
    const r=await fetch(`${SB_URL}/auth/v1/user`,{method:"PUT",headers:{...sbAuthHeaders(),'apikey':SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({password:a})});
    const d=await r.json().catch(()=>({}));
    if(!r.ok){
      const m=String(d.msg||d.error_description||d.error||"");
      throw new Error(/different from the old|same_password/i.test(m)?"Das ist schon dein Passwort.":/reauth/i.test(m)?"Bitte einmal ab- und mit Code neu anmelden, dann klappt es.":authFehlerDeutsch(m,"Konnte nicht gespeichert werden."));
    }
    document.getElementById("ep-pw-modal")?.remove();
    if(typeof toast==="function")toast("✅ Passwort gespeichert");
  }catch(e){if(err)err.textContent=e.message;if(btn){btn.disabled=false;btn.textContent="Speichern";}}
}
/* v860 (Charles 18.11., Bestandsaufnahme 3.10): Alles, was das eigene Konto betrifft, an einem Ort.
   Vorher lagen Angaben unter „Mehr vom Team“, Push unter „Trainerteam kontaktieren“, Passwort im Kopfmenü
   und Datenexport/Löschen unter „Datenschutz“. Was das Kind betrifft (Foto-Freigabe, Notfallkarte), bleibt
   unter „Freigaben & Notfallkarte“. Die Unterfenster liegen eine Ebene darüber; nach dem Speichern ist man
   wieder hier. */
function elternKontoOpen(){
  document.getElementById("ep-konto-modal")?.remove();
  const m=document.createElement("div");m.id="ep-konto-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Mein Konto");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10000;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  let mail="";
  try{const se=(typeof sbSession==="function")?sbSession():null;const pl=se&&se.access_token?JSON.parse(atob(se.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))):null;mail=(pl&&pl.email)||"";}catch(e){}
  const abschn=t=>`<div style="font-size:var(--s-klein);font-weight:800;color:var(--text2);text-transform:uppercase;letter-spacing:.04em;margin:14px 0 6px">${t}</div>`;
  const zeile=(id,emo,t,d,onclick)=>`<button type="button" id="${id}" onclick="${onclick}" class="btn btn-zeile" style="margin-bottom:8px"><span aria-hidden="true" style="font-size:var(--s-teil);line-height:1">${emo}</span><span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-text);font-weight:700">${t}</span><span style="display:block;font-size:var(--s-klein);color:var(--text2);margin-top:1px">${d}</span></span><span aria-hidden="true" style="font-size:var(--s-karte);color:var(--text3)">›</span></button>`;
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:440px;width:100%;margin:auto 0">
    ${mdlHead("ep-konto-modal","⚙️","Mein Konto",mail?esc(mail):"Angaben, Benachrichtigungen und deine Daten","#1e3a8a")}
    ${abschn("Über mich")}
    ${zeile("konto-angaben","👤","Meine Angaben","Name, Handy, Geburtstag – und der Geburtstag deines Kindes","elternAngabenOpen()")}
    ${zeile("konto-passwort","🔑","Passwort ändern","Für die Anmeldung mit E-Mail und Passwort","elternPasswortOpen()")}
    ${abschn("Meine Pokale")}
    <div id="vitrine-slot"></div>
    ${abschn("Benachrichtigungen")}
    <div style="font-size:var(--s-text);color:var(--text3);margin-bottom:6px">Erinnerungen an Termine, offene Rückmeldungen und Neuigkeiten direkt aufs Handy.</div>
    <div id="push-slot-eltern"></div>
    ${abschn("Meine Daten")}
    ${zeile("konto-export","💾","Meine Daten herunterladen","Alles zu deinem Konto und deinen Kindern als Datei (JSON) – ohne Einschätzungen des Trainerteams","elternDataExport(this)")}
    ${zeile("konto-loeschen","🗑️","Daten löschen","Eigenes Konto sofort löschen · Löschung der Daten deines Kindes beantragen","elternLoeschenOpen()")}
    <button type="button" id="konto-abmelden" onclick="elternPortalLogout()" class="btn btn-link" style="margin-top:6px">Abmelden</button>
  </div>`;
  document.body.appendChild(m);
  if(typeof pushRenderInto==="function")pushRenderInto("push-slot-eltern","parent");
  elternVitrine("vitrine-slot");   // v947: Pokal-Vitrine
  try{ if(typeof elternDarkActive==="function"&&elternDarkActive()&&typeof elternThemeSweep==="function")elternThemeSweep(m); }catch(e){}
  const mn=document.getElementById("ep-menue"); if(mn&&mn.style.display!=="none")elternMenueUmschalten();
  document.getElementById("konto-angaben")?.focus();
}
/* v783: Kopf aufgeräumt – oben nur Rufe und „⋯“; Schrift, Hell/Dunkel, Hilfe, Passwort und Abmelden stehen im aufklappbaren Streifen darunter.
   Die Begrüßung nennt die Kinder und den nächsten Termin (Daten, die das Dashboard ohnehin geladen hat). */
function elternMenueUmschalten(){
  const m=document.getElementById("ep-menue"), k=document.getElementById("ep-menue-knopf"); if(!m)return;
  const auf=m.style.display==="none"; m.style.display=auf?"flex":"none";
  if(k)k.setAttribute("aria-expanded",auf?"true":"false");
}
/* v786 · Einheitliche Linien-Symbole statt Emoji in den runden Scheiben des Eltern-Dashboards (Charles 04.11.: „edler und professioneller“).
   Eine Linienstärke, eine Größe, Farbe über currentColor (die Scheibe setzt sie, im Dunkeln zieht elternThemeSweep mit). Unbekanntes Zeichen → bleibt das Emoji.
   Die Scheiben sind aria-hidden; der Sinn steht im Titel daneben. */
const EP_ICONS={
  "🗣️":'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/><path d="M8.5 11h7M8.5 14h4"/>',
  "📰":'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 12.5h8M8 16h5"/>',
  "📋":'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5h6v2.5H9z"/><path d="m8.5 12.5 1.5 1.5 3-3M8.5 17.5h7"/>',
  "🔒":'<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  "🎮":'<rect x="3" y="8" width="18" height="10" rx="5"/><path d="M8 11v4M6 13h4M15.5 12h.01M17.5 14h.01"/>',
  "🃏":'<rect x="6" y="3.5" width="12" height="17" rx="2"/><path d="m12 8.5 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z"/>',
  "💰":'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 9.8c0-1 1-1.6 2.5-1.6s2.5.6 2.5 1.6-1 1.5-2.5 1.8-2.5.7-2.5 1.8 1 1.6 2.5 1.6 2.5-.6 2.5-1.6"/>',
  "📅":'<rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  "📌":'<path d="m14.5 3.5 6 6-3 .8-3.5 3.7.4 3.8-1.5 1.5-4.2-4.2-5.2 5.2M9.3 9.8l1.5-1.5 3.8.4"/>',
  "📣":'<path d="M4 10.5v3l11 5V5.5z"/><path d="M15 9a3.5 3.5 0 0 1 0 6M7 14.5l1.2 4.5h2.3L9.5 15"/>',
  "📱":'<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'
};
function epIcon(emoji){
  const d=EP_ICONS[emoji]; if(!d)return emoji;
  return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+d+'</svg>';
}
function elternGrussSetzen(kids,termin){
  const g=document.getElementById("ep-gruss"), g2=document.getElementById("ep-gruss2"); if(!g)return;
  const namen=(kids||[]).map(k=>(k.kader&&k.kader.name)||"").filter(Boolean);
  if(namen.length)g.textContent="Hallo, Familie von "+namen.join(" & ");
  if(g2&&termin&&termin.datum){
    const t0=new Date(isoLokal()+"T00:00:00"), t1=new Date(String(termin.datum).slice(0,10)+"T00:00:00");
    const n=Math.round((t1-t0)/864e5);
    const wann=n<=0?"heute":n===1?"morgen":"in "+n+" Tagen";
    const art=termin.typ==="training"?"Training":termin.typ==="spiel"?"Spiel":termin.typ==="turnier"?"Turnier":"Termin";
    if(!isNaN(n))g2.textContent="Nächstes: "+art+" "+wann;
  }
}
function elternPortalDashboard(root){
  root.innerHTML=`<div class="ep-wrap">
    <div id="ep-kopf" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:12px 12px 12px;margin-bottom:12px;background:var(--blue);color:#fff;border-radius:18px;box-shadow:0 2px 8px rgba(26,86,219,.25)">
      <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 150px"><img src="logo.png" alt="" width="40" height="40" style="flex:none;border-radius:50%;background:#fff"><div style="min-width:0"><div style="font-size:var(--s-teil);font-weight:800;line-height:1.15">Eltern-Bereich</div><div id="ep-gruss" style="font-size:var(--s-klein);opacity:.95">SV Adler Dellbrück · U9</div><div id="ep-gruss2" style="font-size:var(--s-klein);opacity:.95"></div></div></div>
      <div style="display:flex;align-items:center;gap:6px;margin-left:auto;flex:none">
        <button type="button" id="rufe-kopf" onclick="rufeEinstieg()" title="Chats – Nachrichten im Team" aria-label="Chats öffnen – Nachrichten im Team" class="btn btn-kopf ep-chats" style="position:relative">💬<span class="ep-chats-wort">Chats</span><span class="rufe-badge" style="display:none;position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#dc2626;color:#fff;font-size:var(--s-klein);font-weight:800;align-items:center;justify-content:center;border:2px solid #fff;box-sizing:border-box"></span></button>
        <button type="button" id="ep-menue-knopf" onclick="elternMenueUmschalten()" aria-expanded="false" aria-controls="ep-menue" aria-label="Mehr: Schriftgröße, Dunkelmodus, Hilfe, Mein Konto" title="Mehr" class="btn btn-kopf" style="font-size:var(--s-teil)">⋯</button>
      </div>
      <div id="ep-menue" style="display:none;flex-basis:100%;flex-wrap:wrap;justify-content:space-around;gap:8px;padding-top:10px;margin-top:2px;border-top:1px solid rgba(255,255,255,.35)">
        <div style="display:flex;flex-direction:column;align-items:center;gap:3px;min-width:56px"><button class="schrift-toggle btn btn-kopf" onclick="schriftWechseln()" aria-label="Schriftgröße umschalten">A</button><span style="font-size:var(--s-klein);color:#fff">Schrift</span></div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:3px;min-width:56px"><button id="theme-toggle" onclick="toggleTheme()" title="Hell / Dunkel umschalten" aria-label="Theme umschalten" class="btn btn-kopf">🌙</button><span style="font-size:var(--s-klein);color:#fff">Hell/Dunkel</span></div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:3px;min-width:56px"><button onclick="elternTourStart()" title="Kurze Tour" aria-label="Hilfe/Tour" class="btn btn-kopf">❓</button><span style="font-size:var(--s-klein);color:#fff">Hilfe</span></div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:3px;min-width:56px"><button id="ep-konto-knopf" onclick="elternKontoOpen()" title="Mein Konto" aria-label="Mein Konto: Angaben, Passwort, Benachrichtigungen, Daten, Abmelden" class="btn btn-kopf">⚙️</button><span style="font-size:var(--s-klein);color:#fff">Mein Konto</span></div>
      </div>
    </div>
    <div id="ep-dash-body"><div style="text-align:center;padding:40px;color:#64748b">Lade…</div></div>
  </div>`;
  if(typeof applyTheme==="function")applyTheme(localStorage.getItem("adler_theme")); // Toggle-Icon + data-theme
  if(typeof applySchrift==="function"){ try{ applySchrift(localStorage.getItem("adler_schrift")); }catch(e){} }   // v632: Knopf beschriften
  let _tourFertig=false; try{ _tourFertig=!!localStorage.getItem("adler_eltern_tour"); }catch(e){}
  if(_tourFertig&&typeof schriftHinweisZeigen==="function"){ const hdr=root.querySelector(".ep-wrap"); if(hdr&&!document.getElementById("schrift-hinweis-eltern")){ const d=document.createElement("div"); d.id="schrift-hinweis-eltern"; const kopf=hdr.firstElementChild; kopf?kopf.after(d):hdr.prepend(d); schriftHinweisZeigen(d); } }   // v632: einmaliger Hinweis
  if(typeof elternThemeInit==="function"){ elternThemeInit(); elternThemeSweep(document.getElementById("eltern-portal")||document.body); } // Kopfzeile bei Dark einfärben
  dsgvoEnsureConsent(elternDashLoad); // Dashboard erst nach Datenschutz-Einwilligung laden
  if(typeof kabineGesperrt==="function"&&kabineGesperrt()&&typeof kabineSperre==="function")kabineSperre();   // v609: Kabinen-Zeit war abgelaufen – erst der Code öffnet
}
// Datenschutz-Einwilligung beim (ersten) Eltern-Login. Server-Nachweis in dsgvo_consent
// (user_id + Version + Zeitstempel). Bei neuer Version (Text-Update) → erneute Einwilligung.
const DSGVO_VERSION="1.1";   // v636: Text an die Technik angeglichen – alle stimmen einmal neu zu
async function dsgvoEnsureConsent(onOk){
  let has=false, netzFehler=false;
  try{const r=await fetch(`${SB_URL}/rest/v1/dsgvo_consent?select=version&version=eq.${encodeURIComponent(DSGVO_VERSION)}`,{headers:sbAuthHeaders()});if(r.ok)has=((await r.json())||[]).length>0;else if(r.status>=500)netzFehler=true;}catch(e){netzFehler=true;}
  /* v636: Ohne Netz gilt die auf diesem Gerät schon gegebene Einwilligung (Nachweis bleibt in
     dsgvo_consent). Vorher erschien offline jedes Mal das Einwilligungsfenster, und „Zustimmen“
     scheiterte mit „Netzwerkfehler“ – das Dashboard war unerreichbar. */
  if(!has&&netzFehler){ try{ has=localStorage.getItem("adler_dsgvo_v")===DSGVO_VERSION; }catch(e){} }
  if(has){ try{localStorage.setItem("adler_dsgvo_v",DSGVO_VERSION);}catch(e){} }
  if(has){onOk();return;}
  dsgvoRenderGate(onOk);
}
/* Pflichtangaben fuers Einwilligungs-Gate. v636: Name und Mail wie auf der Vereinsseite
   (allgemeine Vereinsadresse, keine private). Der Link bleibt leer: die Datenschutzerklaerung
   der Vereins-Website beschreibt die Website, nicht diese App – ein Verweis darauf waere falsch. */
const VEREIN_DS={
  name:"SV Adler Dellbrück 1922 e. V.",
  anschrift:"Thurner Kamp 97, 51069 Köln",
  mail:"info@adlerdellbrueck.de",
  link:""
};
function dsgvoRenderGate(onOk){
  const body=document.getElementById("ep-dash-body"); if(!body){onOk();return;}
  window._dsgvoOnOk=onOk;
  body.innerHTML=`<div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px;font-size:var(--s-text);line-height:1.55;color:#334155">
    <div style="font-size:var(--s-karte);font-weight:800;color:#1a1a2e;margin-bottom:6px">Datenschutz & Einwilligung</div>
    <p style="margin:0 0 8px">Bevor du den Eltern-Bereich nutzt, bitten wir um deine Einwilligung. So gehen wir mit euren Daten um:</p>
    <ul style="margin:0 0 8px 18px;padding:0">
      <li><b>Wozu:</b> Organisation des Trainings- und Spielbetriebs der U9 (Termine, Rückmeldungen, Aufstellung, altersgerechte Förderung).</li>
      <li><b>Zugang:</b> nur per persönlichem Login (E-Mail mit eigenem Passwort oder Einmal-Code). Die Datenbank prüft bei jeder Anfrage, wer fragt – nicht die App.</li>
      <li><b>Nur für euch und das Trainerteam:</b> Notfallkarte, Rückmeldungen, Foto-Freigaben und die Karte eures Kindes. Einschätzungen des Trainerteams bekommt ihr in Worten, nie als Zahl oder Rangliste – auch Kinder sehen keine Zahlen.</li>
      <li><b>Im Team sichtbar</b> (für angemeldete Eltern und die Kabine): Vornamen und Trikotnummern, Helfer- und Fahrgemeinschaftslisten, Fotos nur mit eurer Freigabe. Eine Abholadresse, die ihr freiwillig bei „Mitfahrt gesucht“ angebt, sieht nur die Familie, die euer Kind mitnimmt (und das Trainerteam); am Tag nach dem Termin wird sie gelöscht.</li>
      <li><b>Fotos:</b> in einem privaten Speicher, nur mit ausdrücklicher Freigabe je Kind in drei Stufen (App-intern, Video, öffentlich; Standard: aus). Auf öffentlichen Seiten und im Adler Nest nur mit der Stufe „öffentlich“ – dort zusammen mit Vorname, Anfangsbuchstabe des Nachnamens und Jahrgang, nie mit dem Geburtsdatum.</li>
      <li><b>Keine Weitergabe:</b> keine Werbung, kein Verkauf; keine Zahlungs-/Kontodaten in der App.</li>
      <li><b>Technik und Dienste:</b> Datenbank bei Supabase in Frankfurt (EU); die App-Dateien samt Schrift und Symbolen kommen von GitHub Pages – kein Aufruf bei Google Fonts oder anderen Schriftdiensten; Wetter über open-meteo, Karten über OpenStreetMap (nur Orts- und Termindaten), die Strecke ab Dellbrück rechnet ein Trainergerät einmal über den OpenStreetMap-Routendienst von FOSSGIS – euer Standort wird dafür nicht abgefragt; Push-Mitteilungen über den Dienst eures Browsers (ohne Kindernamen).</li>
      <li><b>KI:</b> Das Trainerteam nutzt einen KI-Dienst (Anbieter in den USA) als Schreibhilfe für Nachbereitung und Berichte. Kindernamen werden vorher durch „Kind 1“, „Kind 2“ ersetzt und erst auf dem Gerät des Trainers zurückübersetzt. Für das „Adler im Porträt“ im Adler Nest gehen die freiwilligen Fan-Fakten und die Antworten aus dem Kabinen-Reporter ebenso ohne Namen und ohne Spitznamen dorthin; der Text erscheint erst, wenn das Trainerteam ihn gelesen hat.</li>
    </ul>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;font-size:var(--s-klein);color:#475569;margin:8px 0">
      <b>Verantwortlich:</b> ${esc(VEREIN_DS.name)}, ${esc(VEREIN_DS.anschrift)}.
      <b>Rechtsgrundlage:</b> deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO; für Gesundheitsangaben der Notfallkarte Art. 9 Abs. 2 lit. a DSGVO).
      <b>Speicherdauer:</b> bis zum Saisonende bzw. bis dein Kind das Team verlässt; Einschätzungen des Trainerteams werden zum Saisonwechsel archiviert (nur Trainerteam), Sicherungskopien bis zu zehn Wochen.
      Auskunft, Löschung und Widerruf sind jederzeit möglich – unter „Mein Konto“ (oben ⋯) mit einem Knopf oder beim Trainerteam${VEREIN_DS.mail?` oder schreib an <a href="mailto:${esc(VEREIN_DS.mail)}" style="color:#1d4ed8">${esc(VEREIN_DS.mail)}</a>`:""}.
      ${VEREIN_DS.link?`<a href="${esc(VEREIN_DS.link)}" target="_blank" rel="noopener" style="color:#1d4ed8">Vollständige Datenschutzerklärung</a>.`:""}
    </div>
    <label style="display:flex;align-items:flex-start;gap:8px;margin:10px 0;font-size:var(--s-text);cursor:pointer">
      <input type="checkbox" id="dsgvo-cb" style="margin-top:1px;width:22px;height:22px;flex:none" onchange="dsgvoKnopf(this.checked)">
      <span>Ich habe die Hinweise gelesen und willige in die beschriebene Verarbeitung ein. Die Einwilligung kann ich jederzeit für die Zukunft widerrufen.</span>
    </label>
    <button id="dsgvo-ok" class="btn" disabled onclick="dsgvoAccept()" style="width:100%;justify-content:center;font-size:var(--s-karte)">Erst oben das Häkchen setzen</button>
    <div style="text-align:center;margin-top:8px"><button class="btn btn-link" onclick="elternPortalLogout()">Ablehnen & abmelden</button></div>
  </div>`;
}
/* v859 (3.14): Der gesperrte Knopf war nur blasser – jetzt sagt er, was fehlt, und sieht anders aus. */
function dsgvoKnopf(an){
  const b=document.getElementById("dsgvo-ok"); if(!b)return;
  b.disabled=!an; b.textContent=an?"Zustimmen & fortfahren":"Erst oben das Häkchen setzen";
  b.classList.toggle("btn-p",an);   // v876: gesperrt = Neben-Aktion mit gestricheltem Rand (styles.css), frei = Hauptaktion
}
async function dsgvoAccept(){
  const btn=document.getElementById("dsgvo-ok"); if(btn)btn.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/dsgvo_consent`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify({version:DSGVO_VERSION})});
    if(sbCheck401(r))return;
    if(!r.ok){toast("Konnte nicht speichern","err");if(btn)btn.disabled=false;return;}
  }catch(e){toast("Netzwerkfehler","err");if(btn)btn.disabled=false;return;}
  try{localStorage.setItem("adler_dsgvo_v",DSGVO_VERSION);}catch(e){}
  toast("Danke – Einwilligung gespeichert ✓");
  const ok=window._dsgvoOnOk; window._dsgvoOnOk=null; if(typeof ok==="function")ok();
}
/* v708: Weiß auf #059669 hatte 3,8:1, auf #ca8a04 2,9:1 – die Töne tragen weiße Schrift und
   stehen als Schrift auf Weiß; beides braucht 4,5:1. */
const EP_RSVP={zugesagt:{lbl:"Zusage",emo:"👍",col:"#047857"},unsicher:{lbl:"Unsicher",emo:"🤔",col:"#a16207"},abgesagt:{lbl:"Absage",emo:"👎",col:"#dc2626"},krank:{lbl:"Krank",emo:"🤒",col:"#b45309"}};
/* v840: EINE Bauart für die Antwortknöpfe. Dieselbe Antwort sah an vier Stellen viermal anders aus
   (mit und ohne Emoji, drei oder vier Stufen, mal mit aria-pressed, mal ohne) – und „Krank“ fehlte
   in „Rückmeldung fehlt“ und in „Alle Termine“. Jetzt überall: vier Stufen, das Wort ohne Emoji
   (ruhig, wie die Terminkarte seit v780), ein Haken vor der gewählten Antwort, aria-pressed und
   ein Name für Vorleseprogramme. `vorab` hebt „Zusage“ hervor, solange nichts gewählt ist. */
function elternAntwortKnopf(o){
  /* v1033 · Feedback einer Mutter (14.12.2026): „Bei mir stand das Turnier die ganze Zeit schon auf ‚Zusage‘ und war farbig hinterlegt.“
     Der gefüllte Vorschlag (vorab) sah aus wie eine gegebene Zusage – ohne Antwort sind jetzt alle Knöpfe weiß mit Rand. */
  const c=EP_RSVP[o.s], on=!!o.on, vor=false;
  return `<button type="button"${o.klasse?` class="${o.klasse}"`:""} onclick="${o.act}" aria-pressed="${on}" aria-label="${esc(o.name||"Kind")}: ${c.lbl}" style="flex:1;min-width:0;min-height:44px;padding:6px 3px;border-radius:12px;border:1.5px solid ${on?c.col:(vor?"var(--blue)":"var(--rand-bedien)")};background:${on?c.col:(vor?"var(--blue)":"#fff")};color:${on||vor?"#fff":"#334155"};font-family:inherit;font-size:var(--s-klein);font-weight:700;line-height:1.15;white-space:nowrap;cursor:pointer">${on?"✓ ":""}${c.lbl}</button>`;
}

/* ── Tag/Nacht-Modus für den Eltern-Bereich ──────────────────────────────────
   Der Eltern-Bereich ist mit festen Hell-Farben (Inline-Styles) gebaut und reagiert
   – anders als die Trainer-App – nicht auf die CSS-Variablen. Statt hunderte Literale
   umzuschreiben, färbt ein zentraler, luminanz-basierter „Sweep" ein: sehr helle
   Flächen → dunkel, sehr dunkler Text → hell. Marken-/Akzentfarben (mittlere Helligkeit)
   bleiben. Läuft nur bei aktivem Dark-Theme, ist idempotent und erfasst per
   MutationObserver auch später geöffnete Modals/Slots. Body-Hintergrund kommt schon
   aus var(--bg) und ist damit ohnehin theme-fähig. */
function elternDarkActive(){
  const a=document.documentElement.getAttribute("data-theme");
  if(a==="dark")return true; if(a==="light")return false;
  return !!(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);
}
function _elRgb(s){ const m=/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(s||""); if(!m)return null; const a=m[4]==null?1:parseFloat(m[4]); return a===0?null:[+m[1],+m[2],+m[3]]; }
function _elLum(c){ return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]; }
function _elMix(c,t,p){ return `rgb(${Math.round(c[0]+(t[0]-c[0])*p)}, ${Math.round(c[1]+(t[1]-c[1])*p)}, ${Math.round(c[2]+(t[2]-c[2])*p)})`; }
function _elSweepOne(el){
  const s=el.style, d=el.dataset; if(!s)return;
  if(d.elSwept||d.elFest)return;   // schon eingefärbt – Original in data-el-* bleibt gesichert; data-el-fest: Farben stimmen in beiden Modi (v614)
  let changed=false;
  const bg=_elRgb(s.backgroundColor);
  if(bg&&_elLum(bg)>216){ d.elBg=s.backgroundColor; s.backgroundColor=_elMix(bg,[17,24,39],0.90); changed=true; }   // helle Fläche → dunkel
  const col=_elRgb(s.color);
  if(col){ const L=_elLum(col);
    if(L<60){ d.elCol=s.color; s.color=_elMix(col,[226,232,240],0.86); changed=true; }        // fast-schwarze Tinte → deutlich hell
    else if(L<128){ d.elCol=s.color; s.color=_elMix(col,[226,232,240],0.62); changed=true; }   // dunkle Marken-/Textfarbe → aufhellen (v614: 0,5 blieb bei 4,4:1 hängen)
  }
  ["Top","Right","Bottom","Left"].forEach(side=>{ const p="border"+side+"Color";
    const b=_elRgb(s[p]); if(b&&_elLum(b)>205){ d["elB"+side]=s[p]; s[p]=_elMix(b,[51,65,85],0.55); changed=true; }   // v861 (3.14): 0,72 ergab 2,4:1 auf der Kartenfläche – Bedienelemente brauchen 3:1
    /* v708: dunkle Markenränder (#1e3a8a, #7c3aed, #1a56db) verschwanden auf dunklem Grund (1,3–2,4:1) – aufhellen. */
    else if(b&&_elLum(b)<100){ d["elB"+side]=s[p]; s[p]=_elMix(b,[226,232,240],0.55); changed=true; }
  });
  if(changed)d.elSwept="1";
}
/* Zurücksetzen bei Dunkel→Hell: der Sweep hat Inline-Farben überschrieben (Original in
   data-el-* gesichert). Deckt auch Kopfzeile/Rahmen ab, die elternDashLoad NICHT neu
   rendert – dort blieb der Hintergrund sonst dunkel hängen (Toggle-Bug). */
function _elUnsweepOne(el){
  const s=el.style, d=el.dataset; if(!s||!d.elSwept)return;
  if("elBg" in d){ s.backgroundColor=d.elBg; delete d.elBg; }
  if("elCol" in d){ s.color=d.elCol; delete d.elCol; }
  ["Top","Right","Bottom","Left"].forEach(side=>{ const k="elB"+side; if(k in d){ s["border"+side+"Color"]=d[k]; delete d[k]; } });
  delete d.elSwept;
}
function elternThemeRestore(root){
  root=root||document.body; if(!root||root.nodeType!==1)return;
  if(root.dataset&&root.dataset.elSwept)_elUnsweepOne(root);
  const list=root.querySelectorAll?root.querySelectorAll("[data-el-swept]"):[];
  for(const el of list)_elUnsweepOne(el);
}
function elternThemeSweep(root){
  if(!elternDarkActive())return;
  root=root||document.body; if(!root||root.nodeType!==1)return;
  if(root.hasAttribute&&root.hasAttribute("style"))_elSweepOne(root);
  const list=root.querySelectorAll?root.querySelectorAll("[style]"):[];
  for(const el of list)_elSweepOne(el);
}
let _elThemeObs=null;
function elternThemeInit(){
  if(_elThemeObs||!document.body)return;
  _elThemeObs=new MutationObserver(muts=>{
    if(!elternDarkActive())return;
    for(const mu of muts) for(const n of mu.addedNodes) if(n.nodeType===1) elternThemeSweep(n);
  });
  _elThemeObs.observe(document.body,{childList:true,subtree:true});
}
// Wird vom globalen toggleTheme (core.js) aufgerufen.
function elternThemeOnToggle(){
  if(!document.getElementById("ep-dash-body"))return;      // nur im Eltern-Dashboard
  if(typeof applyTheme==="function")applyTheme(localStorage.getItem("adler_theme")); // Toggle-Icon
  if(elternDarkActive())elternThemeSweep(document.body);   // dunkel: direkt einfärben
  else { elternThemeRestore(document.body); if(typeof elternDashLoad==="function")elternDashLoad(); } // hell: Inline-Farben überall zurücksetzen (auch Kopfzeile) + Dashboard neu
}
/* Kategorie-Fenster: die Panels liegen (versteckt) im #el-cat-overlay im DOM (damit die
   Async-Loader ihre Slots füllen); der Button zeigt nur das gewählte Panel im Vollbild-Overlay. */
function elternCatOpen(id){
  if(id==="datenschutz")id="regeln";   // v926: Freigaben & Notfallkarte stehen im Bereich „Regeln & Freigaben“
  const ov=document.getElementById("el-cat-overlay"); if(!ov)return;
  if(typeof nutzungLog==="function")nutzungLog("eltern-bereich",id);
  const T={todo:"📌 Zu erledigen",news:"📣 Adler News",mehr:"📰 Mehr vom Team",regeln:"📋 Regeln & Freigaben",datenschutz:"📋 Regeln & Freigaben",kontakt:"🗣️ Trainerteam kontaktieren"};
  ov.querySelectorAll(".el-cat-panel").forEach(p=>p.style.display="none");
  const panel=document.getElementById("cat-"+id); if(panel)panel.style.display="block";
  const ttl=document.getElementById("el-cat-title"); if(ttl)ttl.textContent=T[id]||(panel&&panel.dataset&&panel.dataset.catTitle)||""; // Kind-Panels tragen ihren Titel selbst
  ov.style.display="block"; ov.scrollTop=0;
  /* v708: Das Fenster liegt schon beim Laden im DOM – der Beobachter in core.js sieht es nie
     „neu“ und kennzeichnete es nicht. Deshalb hier: Dialog, Name, Fokus hinein. */
  ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-label",(ttl&&ttl.textContent)||"Bereich");
  if(!ov.hasAttribute("tabindex"))ov.setAttribute("tabindex","-1"); try{ov.focus({preventScroll:true});}catch(e){}
  try{history.pushState({elCat:id},"");}catch(e){} // Zurück-Taste schließt das Fenster (Back-Handler in core.js)
  if(id==="news"&&typeof elternNewsMarkSeen==="function")elternNewsMarkSeen(); // Öffnen = gelesen
  if(typeof elternDarkActive==="function"&&elternDarkActive()&&typeof elternThemeSweep==="function")elternThemeSweep(ov);
}
function elternCatClose(fromPop){
  const ov=document.getElementById("el-cat-overlay"); if(ov)ov.style.display="none";
  // Gelesene News: der Knopf geht mit dem Schließen, nicht schon beim Öffnen (v407).
  const nb=document.getElementById("eltern-news-btn");
  if(nb&&nb.dataset.gelesen==="1"){ nb.style.display="none"; delete nb.dataset.gelesen; }
  // Beim Schließen per ←-Button den History-Eintrag still verbrauchen (fromPop=true kommt
  // von der Zurück-Taste selbst – dann ist der Eintrag schon weg).
  if(!fromPop){ window._mdlSuppress=(window._mdlSuppress||0)+1; try{history.back();}catch(e){window._mdlSuppress--;} }
}
/* „Zu erledigen"-Button aus-/einblenden + Zähler: nur zeigen, wenn mind. ein Slot gefüllt ist. */
function elternTodoSync(){
  const btn=document.getElementById("eltern-todo-btn"); if(!btn)return;
  const n=["eltern-checklist-slot","helfer-todo-slot","eltern-poll-slot","mitbring-slot","buedchen-slot","puls-nudge-slot"].filter(id=>{const el=document.getElementById(id);return el&&el.innerHTML.trim().length>0;}).length;
  btn.style.display=n?"flex":"none";
  const b=document.getElementById("eltern-todo-badge"); if(b)b.textContent=n?String(n):"";
}
/* v716 (PO 02.10.): „… unter der Mannschaftskasse auch einen Hinweis im jeweiligen Elternzugang,
   ob mein Beitrag schon bezahlt ist oder ob er noch offen ist.“ Grundlage sind die Umlagen der
   Kasse und ihre Häkchen „Wer hat bezahlt“ (kasse_zahlung, RLS: nur die eigenen Kinder). Je aktive
   Umlage eine Zeile; bei mehreren Kindern mit Vorname. Ohne Umlage bleibt die Zeile leer. */
async function elternKasseKachelStand(kids, kasse){
  const el=document.getElementById("mk-beitrag-stand"); if(!el)return;
  const umlagen=(kasse&&Array.isArray(kasse.umlagen))?kasse.umlagen:[];
  if(!umlagen.length||!kids||!kids.length){ el.textContent=""; return; }
  let z=[]; try{const r=await fetch(`${SB_URL}/rest/v1/kasse_zahlung?select=umlage_id,spieler_id`,{headers:sbAuthHeaders()});if(r.ok)z=(await r.json())||[];}catch(e){return;}
  const viele=kids.length>1, eur=b=>Number(b||0).toLocaleString("de-DE",{minimumFractionDigits:0,maximumFractionDigits:2})+" €";
  const zeilen=[];
  umlagen.forEach(u=>kids.forEach(k=>{
    const ok=z.some(x=>Number(x.umlage_id)===Number(u.id)&&Number(x.spieler_id)===Number(k.spieler_id));
    const wer=viele?String((k.kader&&k.kader.name)||k.name||"").split(/\s+/)[0]+" · ":"";
    zeilen.push(`${wer}${esc(u.titel||"Beitrag")}: ${ok?"✓ bezahlt":"○ "+eur(u.betrag)+" offen"}`);
  }));
  el.innerHTML=zeilen.join("<br>");
}
/* 📣 Adler News: aggregiert „neu seit letztem Blick" (RPC eltern_news + Federn-Level je Kind).
   Gelesen-Status pro Quelle in localStorage adler_news_seen; Erstbesuch = Baseline (keine Flut). */
async function elternNewsLoad(kids){
  const panel=document.getElementById("cat-news"); if(!panel)return;
  let data=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/eltern_news`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)data=await r.json();}catch(e){}
  if(!data){ panel.innerHTML='<div style="background:#fff;border-radius:14px;padding:20px;text-align:center;color:var(--text3);font-size:var(--s-text)">Neuigkeiten offline nicht verfügbar.</div>'; return; }
  // aktuelle Werte je Quelle
  const cur={ nest:data.nest_at||"", boerse:data.boerse_at||"", fund:data.fund_at||"", skill:data.skill_at||"" };
  /* v733: „Frisch erschienen“ richtet sich nach der neuesten veröffentlichten Ausgabe (heft_ausgabe), nicht
     mehr nach dem alten Einzelheft. Vor der Migration fehlt die Funktion – dann bleibt der alte Wert. */
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/heft_ausgaben_liste`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});
    if(r.ok){const l=(await r.json())||[]; cur.nest=(l[0]&&l[0].veroeffentlicht_am)||"";}}catch(e){}
  (data.lob||[]).forEach(l=>cur["lob_"+l.sid]=l.at);
  const federn={};
  await Promise.all((kids||[]).map(async k=>{ try{federn[k.spieler_id]=await xpTotal(k.spieler_id);}catch(e){federn[k.spieler_id]=0;} }));
  (kids||[]).forEach(k=>{ try{cur["level_"+k.spieler_id]=(xpBadge(federn[k.spieler_id]||0)||{}).t||"";}catch(e){} });
  // H7: Team-Meilensteine (RPC berechnet & persistiert; neuester Stand als Quelle "ms")
  let ms=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/team_meilensteine`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)ms=(await r.json())||[];}catch(e){}
  cur.ms=(ms[0]&&ms[0].erreicht_am)||"";
  // I-A: Adler-Post – neueste ungelesene Nachricht an die eigenen Kinder als News-Quelle
  try{const ids=(kids||[]).map(k=>k.spieler_id).join(",");
    if(ids){const r=await fetch(`${SB_URL}/rest/v1/kabine_post?an_spieler=in.(${ids})&select=created_at&order=created_at.desc&limit=1`,{headers:sbAuthHeaders()});
      if(r.ok){const p=((await r.json())||[])[0];cur.kpost=(p&&p.created_at)||"";}}}catch(e){}
  // J4: Trainings-Rückblick – was zuletzt geübt wurde (RPC, da trainingsplan trainer-only)
  let rueckblick=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/training_rueckblick`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)rueckblick=(await r.json())||[];}catch(e){}
  cur.tr=(rueckblick[0]&&rueckblick[0].datum)||"";
  cur.wn=(typeof ELTERN_WHATSNEW!=="undefined"&&ELTERN_WHATSNEW.key)||""; // L2: „Was ist neu"
  /* v717: „Aus der Adlerschmiede“ – Eltern-Neuerungen aus der Tabelle adlerschmiede ersetzen die
     feste Liste. Schlüssel: Datum + laufende Nummer des neuesten Eintrags. */
  let schmiede=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/adlerschmiede?select=id,datum,emoji,text&order=datum.desc,id.desc&limit=12`,{headers:sbAuthHeaders()});if(r.ok)schmiede=(await r.json())||[];}catch(e){}
  window._adlerschmiede=schmiede;
  if(schmiede.length)cur.wn=String(schmiede[0].datum)+"-"+String(schmiede[0].id).padStart(6,"0");
  window._elternNewsCur=cur;
  let seen=null; try{seen=JSON.parse(localStorage.getItem("adler_news_seen")||"null");}catch(e){}
  if(!seen){ try{localStorage.setItem("adler_news_seen",JSON.stringify(cur));}catch(e){} seen=cur; } // Erstbesuch = Baseline
  const kidName=sid=>{const k=(kids||[]).find(x=>x.spieler_id===sid);return (k&&k.kader&&k.kader.name)||"Dein Kind";};
  const items=[];
  if(cur.nest&&cur.nest>(seen.nest||"")) items.push({emo:"📰",txt:"Das Adler Nest ist frisch erschienen.",sub:kanalUnter("nest"),act:"elternCatClose();if(typeof nestOpen==='function')nestOpen()"});
  if(cur.boerse&&cur.boerse>(seen.boerse||"")) items.push({emo:"🛍️",txt:"Neues in der Adler-Börse.",act:"elternCatClose();boerseOpen()"});
  if(cur.fund&&cur.fund>(seen.fund||"")) items.push({emo:"🧦",txt:"Neues im Fundbüro.",act:"elternCatClose();fundbueroOpen()"});
  if(cur.skill&&cur.skill.slice(0,4)!=="1970"&&cur.skill>(seen.skill||"")) items.push({emo:"⭐",txt:"Neuer Skill des Monats in der Adler-Akademie.",act:"elternCatOpen('mehr')"});
  (data.lob||[]).forEach(l=>{ if(l.at>(seen["lob_"+l.sid]||"")) items.push({emo:"🎧",txt:`Neues vom Trainerteam für ${esc(kidName(l.sid))} (Lob oder Nachricht).`,act:`elternCatClose();lobListeOpen(${l.sid},'${String(kidName(l.sid)).replace(/['\\<>&"]/g,"")}')`});   /* v803: auch Spieltag-Nachrichten, deshalb die Liste statt „jüngstes Lob abspielen“ */ });
  (kids||[]).forEach(k=>{ const lv=cur["level_"+k.spieler_id]; const sv=seen["level_"+k.spieler_id]; if(lv&&sv!=null&&lv!==sv) items.push({emo:"🎉",txt:`${esc(kidName(k.spieler_id))} hat ein neues Level erreicht: ${esc(lv)}!`,act:`elternCatClose();elternCardOpen(${k.spieler_id})`}); });
  if(cur.ms&&cur.ms>(seen.ms||"")) ms.filter(m=>m.erreicht_am>(seen.ms||"")).slice(0,3).forEach(m=>items.push({emo:"🏆",txt:`Team-Meilenstein: ${esc(m.label)}`,act:""})); // H7 · v824: reine Mitteilung – ein Tipp schließt nichts mehr
  if(cur.kpost&&cur.kpost>(seen.kpost||"")) items.push({emo:"📬",txt:"Neue Adler-Post in der Kabine",sub:kanalUnter("post"),act:"elternCatClose();elternKabineStart()"}); // I-A
  if(cur.tr&&cur.tr>(seen.tr||"")){ // J4: Gesprächsfutter für den Abendbrottisch
    const rb=rueckblick[0], heuteStr=isoLokal();
    const themen=(rb.themen||[]).slice(0,3).map(esc).join(", ");
    /* v824 · Charles 10.11.: „Neuigkeiten sind direkt [weg], wenn man sie anklickt, z. B. was trainiert wurde. Man kann es
       gar nicht genau lesen.“ Der Tipp schloss nur das Fenster – und weil Öffnen als gelesen gilt, war die Zeile danach
       fort. Jetzt öffnet er den Rückblick zum Nachlesen (alle Übungen, auch die der Trainings davor). */
    window._elternRueckblick=rueckblick;
    if(themen)items.push({emo:"📖",txt:`${rb.datum===heuteStr?"Heute":"Zuletzt"} im Training geübt: ${themen}${(rb.themen||[]).length>3?" …":""} – tippen zum Nachlesen.`,act:"rueckblickOpen()"});
  }
  if(cur.wn&&cur.wn>(seen.wn||"")){ // L2 → v717: ganz oben
    /* v896 (Beschluss 19.11.): Die Neuerungen der Adlerschmiede laufen als Zeilen in den Adler News mit –
       je neuer Eintrag „🛠️ Neu in der App: <Kurztitel>“ (Form der Tabelle: „Kurztitel: Erklärung“), statt
       eines eigenen Sammel-Eintrags. Ab vier neuen Einträgen stehen zwei da und eine Zeile „noch n weitere“.
       Jede Zeile öffnet die ganze Liste (schmiedeOpen). Schlüssel und Baseline bleiben wie seit v717 (wn). */
    const neu=schmiede.filter(e=>String(e.datum)+"-"+String(e.id).padStart(6,"0")>(seen.wn||""));
    const kurz=e=>{ const t=String(e.text||"").trim(), i=t.indexOf(":"); const k=(i>0?t.slice(0,i):t).trim(); return k.length>60?k.slice(0,57).trim()+" …":k; };
    const liste=neu.length?neu:schmiede.slice(0,1);
    const zeilen=liste.length>3?liste.slice(0,2):liste;
    const schmiedeZeilen=zeilen.map(e=>({emo:"🛠️",txt:`Neu in der App: ${esc(kurz(e))}`,act:"schmiedeOpen()",schmiede:true}));
    if(liste.length>3)schmiedeZeilen.push({emo:"🛠️",txt:`Neu in der App: noch ${liste.length-2} weitere Neuerungen`,act:"schmiedeOpen()",schmiede:true});
    items.unshift(...(schmiede.length?schmiedeZeilen
      :[{emo:"🆕",txt:`${esc(ELTERN_WHATSNEW.titel)} – tippen für die Highlights!`,act:"whatsNewOpen()"}]));
  }
  if(location.hash==="#adlerschmiede"&&schmiede.length){ try{history.replaceState(null,"",location.pathname+location.search);}catch(e){} setTimeout(schmiedeOpen,300); }
  const badge=document.getElementById("eltern-news-badge");
  if(badge){ badge.textContent=items.length?String(items.length):"0"; badge.style.display=items.length?"inline-block":"none"; }
  // Der ganze Knopf verschwindet, wenn nichts Ungelesenes da ist (PO v407).
  const nbtn=document.getElementById("eltern-news-btn");
  if(nbtn)nbtn.style.display=items.length?"flex":"none";
  panel.innerHTML = items.length
    ? items.map(i=>i.act
        ?`<button class="btn btn-zeile${i.schmiede?" news-schmiede":""}" onclick="${i.act}" style="margin-bottom:8px"><span style="font-size:var(--s-teil);line-height:1">${i.emo}</span><span style="flex:1;min-width:0;font-size:var(--s-text);color:#334155;line-height:1.4">${i.txt}${i.sub||""}</span><span style="font-size:var(--s-karte);color:var(--text3)">›</span></button>`
        :`<div class="news-mitteilung" style="display:flex;gap:10px;align-items:center;min-height:48px;background:#fff;border:1px solid var(--rand-bedien);border-radius:12px;padding:12px;margin-bottom:8px"><span style="font-size:var(--s-teil);line-height:1">${i.emo}</span><span style="flex:1;min-width:0;font-size:var(--s-text);color:#334155;line-height:1.4">${i.txt}${i.sub||""}</span></div>`).join("")
    : '<div style="background:#fff;border-radius:14px;padding:24px;text-align:center;color:var(--text3);font-size:var(--s-text)">Aktuell nichts Neues 🦅</div>';
}
/* v824: Trainings-Rückblick zum Nachlesen – was in den letzten Trainings geübt wurde (RPC training_rueckblick, bis zu
   drei Einheiten der letzten sieben Tage). Liegt über dem Neuigkeiten-Fenster; Schließen führt dorthin zurück. */
/* v1032: Rückblick bei Bedarf laden (die Neuigkeiten laden ihn sonst nur beim Öffnen der Startseite) */
async function rueckblickLaden(){
  if(Array.isArray(window._elternRueckblick))return window._elternRueckblick;
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/training_rueckblick`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});
    if(r.ok){ window._elternRueckblick=(await r.json())||[]; return window._elternRueckblick; }}catch(e){}
  return [];
}
async function rueckblickTagOpen(datum){ await rueckblickLaden(); rueckblickOpen(datum); }
/* v1032: Je Übung ein Satz zum Ziel – aus der Datenbank (erster Satz unter „ZIEL“, sonst die Kurzfassung), für Übungen nur aus
   data.js deren Kurzfassung. Ohne beides steht nur der Name. */
function _rbZiel(u){
  if(u&&u.ziel){ const z=String(u.ziel); return z.length>=160&&!/[.!?]$/.test(z)?z.replace(/\s+\S*$/,"")+" …":z; }
  const f=(typeof TRAININGSFORMEN!=="undefined"?TRAININGSFORMEN:[]).find(x=>x&&x.name===(u&&u.name));
  return f&&f.kurz?String(f.kurz):"";
}
function rueckblickOpen(datum){
  const liste=(Array.isArray(window._elternRueckblick)?window._elternRueckblick:[]).filter(r=>r&&((r.uebungen||[]).length||(r.themen||[]).length)&&(!datum||String(r.datum).slice(0,10)===datum));
  if(!liste.length)return;
  const heute=isoLokal();
  const dat=d=>d===heute?"Heute":new Date(String(d)+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"2-digit"});
  document.getElementById("rb-modal")?.remove();
  const m=document.createElement("div");m.id="rb-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Im Training geübt");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:460px;width:100%;max-height:86vh;overflow-y:auto">
    ${mdlHead("rb-modal","📖",datum?"Was haben wir geübt?":"Im Training geübt","Statt „Wie war's?“ – „gut“ 😉 lieber konkret nachfragen, z. B. „Was war das Schwerste?“","#15803d")}
    ${liste.map(r=>`<div class="rb-einheit" style="padding:10px 0;border-top:1px solid var(--rand-bedien)">
      <div style="font-size:var(--s-text);font-weight:800">${esc(dat(r.datum))}</div>
      <ul style="margin:6px 0 0;padding-left:20px;font-size:var(--s-text);line-height:1.5">${((r.uebungen&&r.uebungen.length)?r.uebungen:(r.themen||[]).map(n=>({name:n}))).map(u=>{ const z=_rbZiel(u);
        return `<li class="rb-uebung" style="margin-bottom:6px"><b>${esc(u.name)}</b>${z?`<div style="color:var(--text2)">Ziel: ${esc(z)}</div>`:""}</li>`; }).join("")}</ul>
    </div>`).join("")}
    <button onclick="document.getElementById('rb-modal').remove()" class="btn" style="width:100%;justify-content:center;margin-top:14px">Schließen</button>
  </div>`;
  document.body.appendChild(m);
}
function elternNewsMarkSeen(){
  try{ if(window._elternNewsCur)localStorage.setItem("adler_news_seen",JSON.stringify(window._elternNewsCur)); }catch(e){}
  const b=document.getElementById("eltern-news-badge"); if(b){ b.textContent="0"; b.style.display="none"; }
  /* Der Knopf verschwindet erst beim Schließen: verschwände er unter dem Finger, während
     man noch liest, wäre der Weg zurück weg. Gelesen ist er ab jetzt trotzdem. */
  const btn=document.getElementById("eltern-news-btn"); if(btn)btn.dataset.gelesen="1";
}
/* L3: Saison-Chronik – das laufende Gedächtnis der Saison als Zeitstrahl: Spiele &
   Turniere mit Ergebnis, Events und Team-Meilensteine, nach Monaten gruppiert.
   (Wrapped ist der Jahresrückblick am Ende – die Chronik wächst jede Woche mit.) */
async function chronikOpen(){
  document.getElementById("chronik-modal")?.remove();
  const m=document.createElement("div");m.id="chronik-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div id="chronik-card" style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:520px;width:100%;margin:auto">
    ${mdlHead("chronik-modal","📖","Unsere Saison","Spiele, Feste und Meilensteine – die Chronik der jungen Adler","#1e3a8a")}
    <div id="chronik-body" style="text-align:center;padding:24px;color:var(--text3);font-size:var(--s-text)">Lade die Saison …</div>
  </div>`;
  document.body.appendChild(m);
  const heute=isoLokal();
  const d0=new Date(), saisonAb=`${d0.getMonth()>=6?d0.getFullYear():d0.getFullYear()-1}-07-01`;
  let termine=[],ms=[];
  try{
    const [r1,r2]=await Promise.all([
      fetch(`${SB_URL}/rest/v1/termine?select=id,typ,datum,titel,gegner,ergebnis,heim&typ=in.(spiel,turnier,event)&datum=gte.${saisonAb}&datum=lte.${heute}&order=datum.desc`,{headers:sbAuthHeaders()}),
      fetch(`${SB_URL}/rest/v1/rpc/team_meilensteine`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"})
    ]);
    if(r1.ok)termine=(await r1.json())||[];
    if(r2.ok)ms=((await r2.json())||[]).filter(x=>x.erreicht_am>=saisonAb);
  }catch(e){}
  const box=document.getElementById("chronik-body"); if(!box)return;
  const eintraege=[
    ...termine.map(t=>({datum:t.datum,typ:t.typ,t})),
    ...ms.map(x=>({datum:x.erreicht_am,typ:"meilenstein",x}))
  ].sort((a,b)=>a.datum<b.datum?1:-1);
  if(!eintraege.length){box.innerHTML='<div style="padding:10px;color:var(--text3);font-size:var(--s-text)">Die Saison geht gerade erst los – bald steht hier das erste Kapitel! 🦅</div>';return;}
  let html="",monat="";
  const MON=["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
  eintraege.forEach(e=>{
    const d=new Date(e.datum+"T00:00:00");
    const mLbl=MON[d.getMonth()]+" "+d.getFullYear();
    if(mLbl!==monat){monat=mLbl;html+=`<div style="font-size:var(--s-klein);font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:var(--text3);margin:16px 4px 8px;text-align:left">${mLbl}</div>`;}
    const ds=d.toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"});
    if(e.typ==="meilenstein"){
      html+=`<div style="display:flex;gap:10px;align-items:center;background:linear-gradient(135deg,#fef9c3,#fef3c7);border:1px solid #fde047;border-radius:12px;padding:10px 13px;margin-bottom:8px;text-align:left">
        <span style="font-size:var(--s-teil)">🎉</span><span style="flex:1;font-size:var(--s-text);font-weight:800;color:#78350f">${esc(e.x.label)}</span><span style="font-size:var(--s-klein);color:#a16207">${ds}</span></div>`;
    }else{
      const t=e.t, istSpiel=t.typ!=="event";
      const icon=t.typ==="turnier"?"🏆":t.typ==="event"?"🎉":"⚽";
      const erg=(t.ergebnis||"").trim();
      html+=`<div style="background:var(--surface);border:var(--border);border-left:4px solid ${istSpiel?"#1e3a8a":"#f59e0b"};border-radius:12px;padding:10px 13px;margin-bottom:8px;text-align:left">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:var(--s-teil)">${icon}</span>
          <span style="flex:1;min-width:0;font-size:var(--s-text);font-weight:800;color:var(--text)">${esc(t.titel||t.gegner||(istSpiel?"Spiel":"Event"))}${t.heim===true?' <span style="font-size:var(--s-klein);font-weight:800;color:var(--green)">HEIM</span>':t.heim===false?' <span style="font-size:var(--s-klein);font-weight:800;color:var(--amber)">AUSW.</span>':""}</span>
          <span style="font-size:var(--s-klein);color:var(--text3)">${ds}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:6px">
          ${istSpiel?`<span style="font-size:var(--s-text);font-weight:900;color:${erg?"var(--text)":"var(--text3)"}">${erg?esc(erg):"– Ergebnis folgt –"}</span>`:'<span style="font-size:var(--s-klein);color:var(--text3)">Team-Event</span>'}
          <button onclick="galerieOpen(${Number(t.id)},'${(t.titel||t.gegner||"").replace(/'/g,"")}')" class="btn btn-sm" style="margin-left:auto">📸 Fotos</button>
        </div>
      </div>`;
    }
  });
  box.style.textAlign="left"; box.style.padding="0"; box.style.color="inherit";
  box.innerHTML=html;
}
/* L2: „Was ist neu" – kuratierte Highlights je App-Stand, erscheint EINMALIG in den
   Adler News (seen-Baseline). KONVENTION: Bei eltern-sichtbaren neuen Features den key
   (sortierbares Datum) hochsetzen und die Punkte austauschen – sonst entdecken
   Bestandsfamilien neue Funktionen nie (die Tour läuft nur beim ersten Login).
   v717: Neue Eltern-Funktionen kommen jetzt als Zeile in die Tabelle adlerschmiede (Form
   „Kurztitel: Erklärung“); diese Liste ist nur noch der Rückfall ohne Netz bzw. ohne Einträge. */
const ELTERN_WHATSNEW={key:"2026-09-25",titel:"Neu in eurer App",punkte:[
  "🔑 Anmelden mit E-Mail und Passwort – auch auf einem zweiten Gerät. Über 🔑 oben legst du ein Passwort fest oder änderst es. Der Code per E-Mail bleibt für „Passwort vergessen“.",
  "🎟️ Das zweite Elternteil bekommt mit derselben Einladungskarte einen eigenen Zugang.",
  "⏰ Ist die Kabinen-Zeit um, bleibt das Handy gesperrt, bis ihr den Code eingebt.",
  "🦅 Die Kabine ist aufgeräumt: acht Kacheln vorn, alles Weitere unter „Mehr entdecken“."
]};
/* v717: „Aus der Adlerschmiede“ – was in den letzten sieben Tagen für Eltern neu dazugekommen ist
   (sonntags 18 Uhr kommt dazu ein Push). Keine Fehlerbehebungen, keine Trainer-Funktionen. Ist die
   Woche leer, stehen die letzten fünf Einträge da. */
function schmiedeOpen(){
  const alle=Array.isArray(window._adlerschmiede)?window._adlerschmiede:[];
  if(!alle.length){ whatsNewOpen(); return; }
  const grenze=new Date(Date.now()-6*86400000).toISOString().slice(0,10);
  let liste=alle.filter(e=>String(e.datum)>=grenze); const woche=liste.length>0;
  if(!woche)liste=alle.slice(0,5);
  const dat=d=>new Date(String(d)+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"});
  document.getElementById("wn-modal")?.remove();
  const m=document.createElement("div");m.id="wn-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Aus der Adlerschmiede");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:460px;width:100%;max-height:86vh;overflow-y:auto">
    ${mdlHead("wn-modal","🛠️","Aus der Adlerschmiede",ADLER_KANAELE.schmiede+" · "+(woche?"die letzten sieben Tage":"die letzten Einträge"),"#0284c7")}
    ${liste.map(e=>`<div class="schmiede-eintrag" style="display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--rand-bedien);font-size:var(--s-text);line-height:1.5"><span aria-hidden="true" style="flex:none">${esc(e.emoji||"🛠️")}</span><span><span style="display:block;font-size:var(--s-klein);color:var(--text2)">${esc(dat(e.datum))}</span>${esc(e.text)}</span></div>`).join("")}
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:10px">Jeden Sonntag um 18 Uhr kommt eine Benachrichtigung, wenn es Neues gibt. Abschalten unter „Mein Konto“ (oben ⋯) → Benachrichtigungen.</div>
    <button onclick="document.getElementById('wn-modal').remove()" class="btn" style="width:100%;justify-content:center;margin-top:14px">Super, danke!</button>
  </div>`;
  document.body.appendChild(m);
}
/* v859 (Bestandsaufnahme 3.7): Ansagen verschwanden nach „Gelesen“, Neuigkeiten nach dem Öffnen – es gab
   keinen Ort, an dem man etwas noch einmal nachsehen konnte. Hier stehen die Ansagen der letzten 60 Tage
   (gelesen oder nicht) und die letzten Neuerungen der App. Nur lesen, nichts wird als gelesen markiert. */
async function elternNachlesenOpen(){
  const ab=new Date(Date.now()-60*864e5).toISOString();
  let ansagen=[], schmiede=Array.isArray(window._adlerschmiede)?window._adlerschmiede:[];
  try{const r=await fetch(`${SB_URL}/rest/v1/ansagen?aktiv=eq.true&created_at=gte.${ab}&select=id,text,created_at&order=created_at.desc&limit=30`,{headers:sbAuthHeaders()});if(r.ok)ansagen=(await r.json())||[];}catch(e){}
  if(!schmiede.length){ try{const r=await fetch(`${SB_URL}/rest/v1/adlerschmiede?select=id,datum,emoji,text&order=datum.desc,id.desc&limit=12`,{headers:sbAuthHeaders()});if(r.ok)schmiede=(await r.json())||[];}catch(e){} }
  const tag=d=>new Date(d).toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"});
  document.getElementById("nachlesen-modal")?.remove();
  const m=document.createElement("div"); m.id="nachlesen-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Nachlesen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px";
  m.onclick=e=>{if(e.target===m)m.remove();};
  const zeile=(kopf,text)=>`<div class="nachlesen-eintrag" style="padding:10px 0;border-top:1px solid var(--rand-bedien)"><div style="font-size:var(--s-klein);font-weight:700;color:var(--text2)">${kopf}</div><div style="font-size:var(--s-text);line-height:1.5;white-space:pre-wrap;margin-top:2px">${text}</div></div>`;
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:460px;width:100%;max-height:86vh;overflow-y:auto">
    ${mdlHead("nachlesen-modal","📣","Nachlesen","Ansagen der letzten 60 Tage und Neues in der App","#1e3a8a")}
    <div style="font-size:var(--s-karte);font-weight:800;margin-top:4px">Ansagen vom Trainerteam</div>
    <div id="nachlesen-ansagen">${ansagen.length?ansagen.map(a=>zeile("📣 "+tag(a.created_at),esc(a.text))).join(""):'<div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">In den letzten 60 Tagen gab es keine Ansage.</div>'}</div>
    <div style="font-size:var(--s-karte);font-weight:800;margin-top:14px">Neu in der App</div>
    <div id="nachlesen-schmiede">${schmiede.length?schmiede.slice(0,8).map(e=>zeile(`${esc(e.emoji||"🛠️")} ${tag(String(e.datum)+"T12:00:00")}`,esc(e.text))).join(""):'<div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">Noch keine Einträge.</div>'}</div>
    <button onclick="document.getElementById('nachlesen-modal').remove()" class="btn" style="width:100%;justify-content:center;margin-top:14px">Schließen</button>
  </div>`;
  document.body.appendChild(m);
}
function whatsNewOpen(){
  document.getElementById("wn-modal")?.remove();
  const m=document.createElement("div");m.id="wn-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:460px;width:100%">
    ${mdlHead("wn-modal","🆕",esc(ELTERN_WHATSNEW.titel),"Die wichtigsten Neuigkeiten auf einen Blick","#0284c7")}
    ${ELTERN_WHATSNEW.punkte.map(p=>`<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:var(--border);font-size:var(--s-text);color:var(--text);line-height:1.5">${p}</div>`).join("")}
    <button onclick="document.getElementById('wn-modal').remove()" class="btn" style="width:100%;justify-content:center;margin-top:14px">Super, danke!</button>
  </div>`;
  document.body.appendChild(m);
}
/* 🛡️ Datenschutz-Versprechen: DIE Seite für besorgte Eltern (WhatsApp-Bedenken, „Fotos
   meines Kindes im Netz"). Klare Sprache, ehrlich, ohne Jura-Deutsch – als Modal aus
   der Kategorie „Datenschutz & Freigaben". */
function datenschutzInfoOpen(){
  document.getElementById("dsi-modal")?.remove();
  const m=document.createElement("div");m.id="dsi-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  const punkt=(emo,t,d)=>`<div style="display:flex;gap:12px;align-items:flex-start;padding:11px 0;border-top:var(--border)">
    <span style="font-size:var(--s-teil);line-height:1.2;flex:none">${emo}</span>
    <span><span style="display:block;font-size:var(--s-text);font-weight:800;color:var(--text)">${t}</span>
    <span style="display:block;font-size:var(--s-text);color:var(--text2);line-height:1.55;margin-top:2px">${d}</span></span></div>`;
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:520px;width:100%;margin:auto">
    ${mdlHead("dsi-modal","🛡️","So schützen wir eure Fotos &amp; Daten","Kurz &amp; ehrlich erklärt – für alle, die bei WhatsApp ein mulmiges Gefühl haben","#0f766e")}
    ${punkt("🔐","Geschlossener Team-Bereich","Alles hier ist nur mit Login sichtbar – ausschließlich für die Familien und das Trainerteam unserer U9. Öffentlich (Liveticker, Turnierseite, Stadionheft) erscheinen nur gekürzte Namen, und Fotos nur mit der Freigabe „öffentlich“.")}
    ${punkt("📸","Ihr entscheidet über jedes Bild","Für jedes Kind gibt es drei getrennte Freigaben (App-intern / Trainingsvideos / öffentlich) – jederzeit widerrufbar. Ohne euer Häkchen zeigt die App nur Initialen statt Foto. Beim Aushängen und Verteilen werden Nachnamen automatisch gekürzt („Max M.“).")}
    ${punkt("🇪🇺","Daten in Europa","Die Daten liegen auf Servern in Frankfurt (EU) und unterliegen der DSGVO. Keine Werbung, kein Werbe-Tracking, kein Verkauf von Daten – die App gehört dem Team, niemandem sonst. Schrift und Symbole liefert die App selbst mit, ohne Google Fonts oder andere Schriftdienste. Videos und Musik in der Kabine laden erst, wenn ihr oder euer Kind darauf tippt.")}
    ${punkt("🧽","Löschen ist wirklich Löschen","Ein gelöschtes Foto verschwindet sofort aus der App; in den Sicherungskopien liegt es höchstens noch zehn Wochen. Vieles räumt sich selbst auf: Stimmungen, Grüße und ähnliche Einträge verfallen automatisch nach festen Fristen. Einen Auszug eurer Daten könnt ihr jederzeit herunterladen – eine vollständige Auskunft gibt das Trainerteam.")}
    ${punkt("🚑","Sensibles bleibt beim Trainerteam","Notfallkarte und Gesundheits-Hinweise sehen ausschließlich die Trainer – keine anderen Eltern. Ihr pflegt sie selbst und könnt sie jederzeit leeren.")}
    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:12px;margin-top:14px">
      <div style="font-size:var(--s-text);font-weight:800;color:#166534;margin-bottom:4px">💬 Und warum nicht einfach WhatsApp?</div>
      <div style="font-size:var(--s-text);color:#166534;line-height:1.55">Bei WhatsApp wird jedes Foto sofort als Kopie auf alle Handys der Gruppe verteilt – und landet oft ungefragt in deren Cloud-Backups. Weiterleiten ist ein Fingertipp, Zurückholen unmöglich. Hier bleibt alles im geschützten Bereich, eure Freigaben gelten, und das Trainerteam kann eingreifen. <b>Deshalb: Team-Fotos bitte in die Event-Galerie statt in die Gruppe.</b></div>
    </div>
    <div style="font-size:var(--s-klein);color:var(--text3);margin-top:12px;line-height:1.5">Ganz ehrlich: 100 % Sicherheit gibt es nirgends im Internet. Der Unterschied ist Kontrolle – hier behaltet ihr sie, bei Messenger-Gruppen gebt ihr sie ab. Fragen dazu? Sprecht das Trainerteam einfach an.</div>
    <button onclick="document.getElementById('dsi-modal').remove()" class="btn" style="width:100%;justify-content:center;margin-top:14px">Alles klar 👍</button>
  </div>`;
  document.body.appendChild(m);
}
/* H1 – Team-Ansagen: aktive Ansagen der letzten 14 Tage als Banner ganz oben. „Gelesen &
   verstanden" schreibt eine Zeile in ansagen_gelesen (user_id = auth.uid per Default);
   der Trainer sieht daraus die Quote „X/Y Familien". Gelesene Banner verschwinden. */
async function elternAnsagenLoad(){
  const el=document.getElementById("ansage-slot"); if(!el)return;
  const ab=new Date(Date.now()-14*864e5).toISOString();
  let rows=[],gelesen=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/ansagen?aktiv=eq.true&created_at=gte.${ab}&select=id,text,created_at&order=created_at.desc`,{headers:sbAuthHeaders()});if(r.ok)rows=await r.json();}catch(e){}
  if(!rows.length){el.innerHTML="";return;}
  try{const r=await fetch(`${SB_URL}/rest/v1/ansagen_gelesen?select=ansage_id&ansage_id=in.(${rows.map(a=>a.id).join(",")})`,{headers:sbAuthHeaders()});if(r.ok)gelesen=(await r.json()).map(x=>x.ansage_id);}catch(e){}
  const offen=rows.filter(a=>!gelesen.includes(a.id));
  if(!offen.length){el.innerHTML="";return;}
  el.innerHTML=offen.map(a=>{const d=new Date(a.created_at);
    return `<div id="ansage-${a.id}" style="background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;border-radius:14px;padding:14px;margin-bottom:10px;box-shadow:0 2px 10px rgba(30,58,138,.25)">
      <div style="display:flex;align-items:center;gap:8px;font-size:var(--s-text);font-weight:800;opacity:.9"><span style="font-size:var(--s-karte)">📣</span> Ansage vom Trainerteam · ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})}</div>
      <div style="font-size:var(--s-karte);font-weight:600;line-height:1.5;margin-top:6px;white-space:pre-wrap">${esc(a.text)}</div>
      <button class="btn" onclick="elternAnsageAck(${a.id},this)" style="width:100%;justify-content:center;margin-top:10px">✓ Gelesen &amp; verstanden</button>
    </div>`;}).join("");
}
/* I-A – Genesungsgrüße: pausierte Teamkinder mit Trainer-Freigabe (kind_pause.gruesse_ok,
   RLS zeigt Eltern NUR freigegebene Pausen, nie den Grund). 1 Tap schickt einen vordefinierten
   Gruß im Namen des eigenen Kindes (kabine_post typ=genesung, max 1/Tag per DB-Unique). */
async function elternGenesungLoad(kids){
  const el=document.getElementById("genesung-slot"); if(!el||!kids||!kids.length)return;
  const heute=isoLokal();
  const eigene=kids.map(k=>k.spieler_id);
  let pausen=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/kind_pause?select=spieler_id&bis=gte.${heute}`,{headers:sbAuthHeaders()});if(r.ok)pausen=((await r.json())||[]).map(x=>x.spieler_id).filter(id=>!eigene.includes(id));}catch(e){}
  if(!pausen.length){el.innerHTML="";return;}
  let namen={};
  // RPC statt Direkt-Select: die Eltern-RLS auf kader zeigt nur die eigenen Kinder (Bugfix)
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/kader_namen`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"});if(r.ok)((await r.json())||[]).forEach(k=>namen[k.id]=k.name);}catch(e){}
  // heute schon gegrüßt? (vom ersten eigenen Kind aus)
  let schon=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/kabine_post?von_spieler=eq.${eigene[0]}&datum=eq.${heute}&an_spieler=in.(${pausen.join(",")})&select=an_spieler`,{headers:sbAuthHeaders()});if(r.ok)schon=((await r.json())||[]).map(x=>x.an_spieler);}catch(e){}
  const offen=pausen.filter(id=>!schon.includes(id)&&namen[id]);
  if(!offen.length){el.innerHTML="";return;}
  const G=(typeof GENESUNG_TEXTE!=="undefined")?GENESUNG_TEXTE:["💌 Gute Besserung!","🦅 Wir vermissen dich!","💪 Komm bald wieder!","⚽ Der Platz wartet auf dich!"];
  el.innerHTML=offen.map(id=>`<div id="gen-${id}" style="background:#fff;border-radius:14px;padding:14px;margin-bottom:10px;border-left:4px solid #f43f5e;box-shadow:0 2px 10px rgba(0,0,0,.05)">
    <div style="font-weight:800;font-size:var(--s-text);color:#0f172a">💌 ${esc(namen[id])} fällt gerade aus</div>
    <div style="font-size:var(--s-klein);color:#64748b;margin-top:1px">Schick einen Gruß vom Team – im Namen deines Kindes. ${esc(namen[id])} sieht ihn in der Kabine.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
      ${G.map((t,i)=>`<button onclick="elternGenesungSend(${eigene[0]},${id},${i},this)" class="btn btn-sm" style="flex:1 1 45%;justify-content:center">${esc(t)}</button>`).join("")}
    </div>
  </div>`).join("");
}
async function elternGenesungSend(vonSid,anSid,key,btn){
  if(btn)btn.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kabine_post`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({typ:"genesung",von_spieler:vonSid,an_spieler:anSid,text_key:key,datum:isoLokal()})});
    if(r.status===409){document.getElementById("gen-"+anSid)?.remove();toast("Heute schon gegrüßt 🙂");return;}
    if(!r.ok&&r.status!==201){toast("Konnte nicht senden","err");if(btn)btn.disabled=false;return;}
  }catch(e){toast("Netzwerkfehler","err");if(btn)btn.disabled=false;return;}
  document.getElementById("gen-"+anSid)?.remove();
  toast("💌 Gruß ist unterwegs!");
}
async function elternAnsageAck(id,btn){
  if(btn)btn.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/ansagen_gelesen`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({ansage_id:id})});
    // 409 = schon bestätigt (Doppel-Tap) – dann ebenfalls einfach ausblenden
    if(!r.ok&&r.status!==201&&r.status!==409){toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err");if(btn)btn.disabled=false;return;}
  }catch(e){toast("Netzwerkfehler","err");if(btn)btn.disabled=false;return;}
  document.getElementById("ansage-"+id)?.remove();
  toast("Danke! ✓");
}
/* v837: Ein Tipp auf „Die Kabine“ sperrte den Eltern-Bereich sofort; zurück ging es nur mit dem
   Kabinen-Code, den das Trainerteam mündlich weitergibt. Wer ihn nicht kannte, kam auch an
   Zu- und Absagen nicht mehr. Beim ersten Start auf diesem Gerät fragt die App deshalb nach. */
/* v838: Eine Zonen-Überschrift („Noch offen“, „Neu“) zeigt sich nur, wenn bis zur nächsten
   Überschrift bzw. bis zum Terminbereich etwas Sichtbares steht. Die Slots füllen sich nach und
   nach – deshalb schaut ein Beobachter zu und prüft bei jeder Änderung neu (gebündelt). */
function elternZonenPruefen(){
  document.querySelectorAll("#ep-dash-body .el-zone").forEach(z=>{
    let sichtbar=false;
    for(let n=z.nextElementSibling;n&&!n.classList.contains("el-zone")&&n.id!=="eltern-termine-kopf"&&!n.classList.contains("el-zone-ende");n=n.nextElementSibling){
      if(n.offsetHeight>0){ sichtbar=true; break; }
    }
    if(z.hidden===sichtbar)z.hidden=!sichtbar;
  });
}
function elternZonenBeobachten(){
  const body=document.getElementById("ep-dash-body"); if(!body||typeof MutationObserver==="undefined")return;
  if(window._elZonenObs)window._elZonenObs.disconnect();
  let t=null;
  window._elZonenObs=new MutationObserver(()=>{ clearTimeout(t); t=setTimeout(elternZonenPruefen,60); });
  window._elZonenObs.observe(body,{childList:true,subtree:true,attributes:true,attributeFilter:["style","hidden"]});
  elternZonenPruefen();
}
async function elternKabineStart(){
  let bekannt=false; try{ bekannt=localStorage.getItem("adler_kabine_bekannt")==="1"; }catch(e){}
  if(!bekannt&&typeof frageJaNein==="function"){
    const ja=await frageJaNein({emoji:"🎮",titel:"Die Kabine starten?",
      text:"Die Kabine ist der Bereich für dein Kind. Sie sperrt den Eltern-Bereich, damit dein Kind nicht herauskommt.\n\nZurück geht es nur mit dem Kabinen-Code (vier Ziffern). Den Code bekommst du vom Trainerteam.",
      ja:"Ich kenne den Code – starten",nein:"Noch nicht"});
    if(!ja)return;
    try{ localStorage.setItem("adler_kabine_bekannt","1"); }catch(e){}
  }
  if(typeof kabineOpen==="function")kabineOpen();
}
/* v837: der zuletzt geladene Stand (eigene Kinder, nächste Termine) je Gerät und Konto. Nur für
   den Fall ohne Netz; beim Abmelden weg (sbClear in core.js). Keine Antworten, keine Kontakte. */
const ELTERN_STAND_KEY="adler_eltern_stand";
function elternStandMerken(mail,kids,termine){
  try{ localStorage.setItem(ELTERN_STAND_KEY,JSON.stringify({mail:String(mail||"").toLowerCase(),am:new Date().toISOString(),kids,
    termine:(termine||[]).slice(0,15).map(t=>({id:t.id,datum:t.datum,uhrzeit:t.uhrzeit,uhrzeit_ende:t.uhrzeit_ende,typ:t.typ,titel:t.titel,ort:t.ort,platz:t.platz,treffzeit:t.treffzeit,platz_status:t.platz_status,gegner:t.gegner,spielform:t.spielform,mitbringen:t.mitbringen,eltern_turnier:t.eltern_turnier,ersatz_termin_id:t.ersatz_termin_id,trainer_status:{}}))})); }catch(e){}
}
function elternStandLesen(mail){
  try{ const s=JSON.parse(localStorage.getItem(ELTERN_STAND_KEY)||"null"); return (s&&s.mail===String(mail||"").toLowerCase())?s:null; }catch(e){ return null; }
}
function elternStandZeit(iso){
  const d=new Date(iso); if(isNaN(d))return "letzten Besuch";
  return d.toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"})+", "+d.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})+" Uhr";
}
async function elternDashLoad(){
  try{if(typeof elTickerTimer!=="undefined"&&elTickerTimer){clearInterval(elTickerTimer);elTickerTimer=null;}}catch(e){} // Ticker-Poll endet beim Verlassen der Match-Ansicht
  const body=document.getElementById("ep-dash-body");
  if(!body)return;
  if(typeof freudeStart==="function")freudeStart("eltern");   // v942: Geburtstag oder Meilenstein, einmal je Sitzung
  const card=(inner)=>`<div style="background:#fff;border-radius:14px;padding:16px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.05)">${inner}</div>`;
  const heute=isoLokal();
  // UX 3: kam der Elternteil über einen Deep-Link (?rsvp=…)? Dann Nudge erzwingen + hinscrollen.
  let rsvpIntent=null; try{rsvpIntent=sessionStorage.getItem("adler_rsvp_intent");}catch(e){}
  let kids=[], termin=null, kinderGeladen=false;
  /* ⚠️ Der Filter auf die eigene E-Mail ist KEINE Bequemlichkeit, sondern der Kern.
     Die RLS auf `eltern_kinder` erlaubt „eigene E-Mail ODER is_trainer()" – ein Trainer
     bekommt hier also ALLE Zuordnungen. Ohne Filter war kids[0] die erste Zeile der
     Tabelle, und der Eltern-Zugang eines Trainers zeigte damit ein fremdes Kind:
     dessen Notfallkarte, dessen Foto-Freigaben, dessen Rückmeldungen – bedienbar.
     Fast alle Trainer sind selbst Eltern, der Fall ist also der Normalfall.
     (Dieselbe Falle wie v401: Abfrage ohne Filter, die sich auf eine absichtlich weite
     RLS verlaesst. Wer „meins" meint, muss „meins" hinschreiben.) */
  const meineMail=(typeof sbEmail==="function")?sbEmail():null;
  if(meineMail){
    try{const r=await fetch(`${SB_URL}/rest/v1/eltern_kinder?email=eq.${encodeURIComponent(meineMail)}&select=spieler_id,label,kader(id,name,nr,foto_stadionheft_ok,geb)&order=spieler_id.asc`,{headers:sbAuthHeaders()});if(r.ok){kids=await r.json();kinderGeladen=true;}}catch(e){}
  }
  /* v837: „Kein Netz“ ist nicht „kein Kind“. Scheiterte die Abfrage (Funkloch am Platz,
     Serverfehler), stand hier „Dein Trainer hat diese E-Mail noch keinem Kind zugeordnet“ –
     genau dann, wenn Ort und Treffzeit gebraucht werden. Jetzt zeigt die Seite den zuletzt
     geladenen Stand dieses Geräts mit Zeitangabe; ohne einen solchen eine ehrliche Meldung. */
  const merk=elternStandLesen(meineMail);
  let offlineStand=null;
  if(meineMail&&!kinderGeladen){
    if(merk&&merk.kids&&merk.kids.length){ kids=merk.kids; offlineStand=merk; }
    else{
      body.innerHTML=card('<div style="color:#475569;font-size:var(--s-text);line-height:1.6"><b>Keine Verbindung.</b><br>Die Termine konnten gerade nicht geladen werden.</div><button type="button" onclick="elternDashLoad()" class="btn btn-p" style="width:100%;min-height:56px;margin-top:12px;justify-content:center">Nochmal versuchen</button>');
      return;
    }
  }
  if(!kids.length){ body.innerHTML=card('<div style="color:#475569;font-size:var(--s-text);line-height:1.6">Diese E-Mail-Adresse ist noch <b>keinem Kind</b> zugeordnet.<br>Nimm die Einladungskarte eures Kindes zur Hand oder nenne dem Trainerteam die E-Mail-Adresse, mit der du dich hier angemeldet hast.</div>'); return; }
  window._elternKids=kids;   // fürs Fairplay-Quiz (Federn fürs eigene Kind)
  let termineGeladen=false;
  let termineListe=[]; // UX 6: Timeline – die nächsten Termine, nicht nur der eine
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?select=*&datum=gte.${heute}&order=datum.asc,uhrzeit.asc.nullslast&limit=15`,{headers:sbAuthHeaders()});if(r.ok){termineListe=(await r.json()).filter(t=>!(typeof terminVorbei==="function"&&terminVorbei(t)));termin=termineListe[0]||null;termineGeladen=true;}}catch(e){}
  if(!termineGeladen&&merk&&Array.isArray(merk.termine)){
    termineListe=merk.termine.filter(t=>t&&t.datum>=heute&&!(typeof terminVorbei==="function"&&terminVorbei(t)));
    termin=termineListe[0]||null; offlineStand=offlineStand||merk;
  }
  if(kinderGeladen&&termineGeladen)elternStandMerken(meineMail,kids,termineListe);
  window._elternOfflineStand=offlineStand?offlineStand.am:null;
  ELTERN_TERMINE=termineListe; // für den „Alle Termine"-Dialog + Kalender-Export
  // K1: unabhängige Daten PARALLEL laden statt nacheinander (Dashboard-Tempo auf dem Handy):
  // Rückmeldung zum nächsten Termin, Rückmeldungen fürs Karussell und die Kassen-Zusammenfassung.
  let rsvp={}, rsvpAll={}, kasse=null;
  {
    const kidIds=kids.map(k=>k.spieler_id).join(","), tids=termineListe.map(t=>t.id).join(",");
    const j=r=>(r&&r.ok)?r.json():null;
    const [r1,r2,r3]=await Promise.all([
      termin?fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${termin.id}&spieler_id=in.(${kidIds})&select=spieler_id,status,kommentar`,{headers:sbAuthHeaders()}).then(j).catch(()=>null):Promise.resolve(null),
      (tids&&kidIds)?fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=in.(${tids})&spieler_id=in.(${kidIds})&select=termin_id,spieler_id,status`,{headers:sbAuthHeaders()}).then(j).catch(()=>null):Promise.resolve(null),
      fetch(`${SB_URL}/rest/v1/rpc/kasse_summary`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"}).then(j).catch(()=>null),
      (typeof taAnzahlLaden==="function")?taAnzahlLaden(termineListe.map(t=>t.id)).catch(()=>null):Promise.resolve(null)   // v789: Hinweis „📎 Spielplan“ (füllt window._taAnz)
    ]);
    (r1||[]).forEach(x=>rsvp[x.spieler_id]=x);
    (r2||[]).forEach(x=>{(rsvpAll[x.termin_id]=rsvpAll[x.termin_id]||{})[x.spieler_id]=x.status;});
    kasse=r3;
  }
  /* PO v407: „oben sollte immer der nächste Termin stehen und offenen Rückmeldung für
     Termine der nächsten 14 Tage."
     Die Terminkarte wird deshalb ZUERST gebaut und danach eingehängt – der Platz-Status
     steckt jetzt IN ihr (nur wenn er vom Normalfall abweicht), nicht als eigene Kachel
     davor. Alles Weitere (Ansagen, Pause-Karte, To-Dos, News, Rückblick) rutscht darunter. */
  let html="", terminHtml="";
  /* v467: Die Live-Kachel steht NOCH ueber der Terminkarte – waehrend das Spiel laeuft,
     ist sie das Dringlichste auf der Seite. Sie fuellt sich nur, wenn wirklich getickert
     wird (elternLiveKachelLoad), sonst bleibt der Slot leer und kostet keine Zeile. */
  if(offlineStand)html+=`<div id="eltern-offline" role="status" style="background:#fef3c7;border:1px solid #b45309;border-radius:14px;padding:12px 14px;margin-bottom:12px;color:#78350f;font-size:var(--s-text);line-height:1.5">
      <b>Keine Verbindung.</b> Du siehst den Stand vom ${esc(elternStandZeit(offlineStand.am))}. Antworten gehen erst wieder mit Netz.
      <button type="button" class="btn" onclick="elternDashLoad()" style="width:100%;justify-content:center;margin-top:8px">Nochmal versuchen</button></div>`;
  /* v838 (Charles 17.11.): drei Zonen statt elf Blöcken in gewachsener Reihenfolge.
       JETZT  – was gerade gilt: Live, Ansage des Trainerteams, nächster Termin, Pause, Genesungsgruß
       OFFEN  – was eine Handlung braucht: fehlende Antworten, „Zu erledigen“, Benachrichtigungen, Porträt-Bogen
       NEU    – was man lesen kann: Adler-Rufe, Adler News
     Die Ansage steht jetzt ÜBER der Terminkarte (vorher darunter). Die Weihnachtsfeier bleibt ganz
     oben (v830). Die Zonen sind flach gebaut – Überschrift und Slots sind Geschwister –, und eine
     Überschrift zeigt sich nur, wenn in ihrer Zone etwas steht (elternZonenPruefen). */
  const zone=(id,titel)=>`<div class="el-zone" data-zone="${id}" hidden style="font-size:var(--s-karte);font-weight:900;color:var(--text);margin:16px 4px 8px">${titel}</div>`;
  /* v924 (Charles 21.11., Bild freigegeben): „Für euch“ – ein Karussell ganz oben mit allem, was Eltern gerade tun sollen.
     Die Karten bleiben in ihren Slots (Porträt-Bogen mit Frist zuerst, dann Weihnachtsfeier, dann Steckbrief); die Slots
     sind display:contents, so werden ihre Karten zu Gliedern der Bahn. fuerEuchSync zählt, blendet ein und aus. */
  html+='<div id="saison-slot"></div>';   // v944: Saison-Gruß mit Adler (saisonGruss), direkt unter dem Kopf
  html+=`<section id="fuer-euch" class="fe" aria-label="Für euch" hidden>
    <div class="fe-kopf"><span class="fe-titel">📌 Für euch</span><span id="fe-zahl" class="fe-zahl" aria-live="polite"></span></div>
    <div id="fe-bahn" class="fe-bahn" tabindex="-1"><div id="adlername-slot"></div><div id="video-slot"></div><div id="turniere-slot"></div><div id="akademie-melde-slot"></div><div id="eltern-offen-slot"></div><div id="nest-bogen-slot"></div><div id="skill-feier-slot"></div><div id="feier-slot"></div><div id="mitspielen-slot"></div><div id="mitfahrt-slot"></div><div id="fe-todo-slot"><button id="eltern-todo-btn" class="btn btn-zeile" onclick="elternCatOpen('todo')" style="display:none;">
    <span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:var(--amber-bg);display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1">📌</span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">Zu erledigen</span><span style="display:block;font-size:var(--s-klein);color:var(--text2);font-weight:400;margin-top:1px">Rückmeldungen, Mitbringen, Grillhütte, „Wie war's"</span></span>
    <span id="eltern-todo-badge" style="background:var(--amber-bg);color:var(--amber);border:1px solid var(--amber);font-weight:800;font-size:var(--s-text);border-radius:12px;padding:2px 9px"></span>
    <span style="font-size:var(--s-teil);color:var(--text3)">›</span>
  </button></div><div id="steckbrief-slot"></div><div id="lob-slot"></div><div id="fund-hinweis-slot"></div><div id="boerse-hinweis-slot"></div><div id="push-hinweis-slot"></div></div>
    <div id="fe-punkte" class="fe-punkte" aria-hidden="true"></div></section>`;
  html+='<div id="eltern-live-slot"></div>';
  html+='<div id="ansage-slot"></div>'; // H1: ungelesene Trainer-Ansagen als Banner
  html+='<div id="eltern-top-slot"></div>';        // hier landet die Terminkarte (s. u.)
  if(termin&&(termin.typ==="spiel"||termin.typ==="turnier"))html+='<div id="pause-card"></div>';
  html+='<div id="genesung-slot"></div>'; // I-A: „X fehlt gerade" – 1-Tap-Genesungsgruß (nur mit Trainer-Freigabe)
  /* v926: „Noch offen“ ist in „📌 Für euch“ aufgegangen (Rückmeldung fehlt, Zu erledigen, Benachrichtigungen) */
  // ── 📌 ZU ERLEDIGEN: alle offenen Punkte gebündelt, ganz oben. Die Loader füllen die Slots;
  //    ist alles leer, blendet elternTodoSync() die ganze Sektion aus. ──
  // 📌 To-Do's als Kategorie-Button (optisch wie die Kategorien unten); Inhalt öffnet sich im
  //    Overlay-Panel #cat-todo. Sichtbar nur, wenn offene Punkte da sind (elternTodoSync nach den Loadern).
  /* v734 Porträt-Bogen und v922 Steckbrief stehen seit v924 oben in „Für euch“ */
  html+=zone("neu","💬 Neu für euch");   // v926: Chats und News, direkt unter den Terminen
  html+='<div id="rufe-hinweis"></div>';          // v673: neue Adler-Rufe – nur wenn es welche gibt
  // 📣 Adler News: eigener Button (News ≠ To-Do); Panel #cat-news; roter Badge bei Ungelesenem.
  /* PO v407: „adlernews auch nur wenn etwas drin ist." – wie beim To-Do-Knopf: unsichtbar
     starten, elternNewsLoad blendet ihn nur bei ungelesenen Punkten ein. */
  html+=`<button id="eltern-news-btn" class="btn btn-zeile" onclick="elternCatOpen('news')" style="display:none;margin-bottom:10px">
    <span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1;color:#1e40af">${epIcon("📣")}</span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">Adler News</span>${kanalUnter("news")}</span>
    <span id="eltern-news-badge" style="display:none;background:#ef4444;color:#fff;font-weight:800;font-size:var(--s-text);border-radius:12px;padding:2px 9px">0</span>
    <span style="font-size:var(--s-teil);color:#64748b">›</span>
  </button>`;
  html+='<div class="el-zone-ende" hidden></div>';   // v838: hier enden die Zonen
  html+='<div id="klug-slot"></div>';   // v943: Klugscheißer-Info des Tages (ksKarte)
  // A1: persönlicher Nach-dem-Spiel-Gruß – der Slot steht jetzt UNTER den Terminen (s. u.).
  if(!termin){
    terminHtml=card('<div style="font-weight:700;margin-bottom:2px">📅 Nächster Termin</div><div style="color:#64748b;font-size:var(--s-text)">Aktuell ist kein Termin geplant.</div>');
  }else{
    const m=(typeof TM_META!=="undefined"&&TM_META[termin.typ])||{icon:"📅",label:termin.typ,col:"#1e3a8a"};
    const d=new Date(termin.datum+"T00:00:00");
    const wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
    /* v725 (PO 02.10., Bildschirmfoto): „nur noch die Anstoßzeit … und nicht mehr der Treffpunkt“.
       Seit v686 steht jeder Termin nur einmal – der nächste nicht mehr zusätzlich in der Liste, die
       „Treffen …“ zeigte. Deshalb trägt diese Karte die Treffzeit jetzt selbst, wie das Termin-Fenster. */
    const zeit=elternZeitZeile(termin); // v729: mit Ende
    const faelltAus=_elAbgesagt(termin);   // v741: abgesagt → keine Rückmeldung, kein „fehlt“
    const ohneAntwort=faelltAus?[]:kids.filter(k=>!rsvp[k.spieler_id]);
    const giltZu=elternGiltZugesagt(termin);
    const offen=giltZu?[]:ohneAntwort;      // v838: beim Training wird nicht gemahnt
    const trainerJa=Object.keys(termin.trainer_status||{}).filter(n=>(termin.trainer_status||{})[n]==="ja");
    // Zu-/Absage direkt am Termin – erneuter Klick auf den aktiven Status entfernt ihn wieder.
    const rsvpRows=kids.map(k=>{
      const kd=k.kader||{}, cur=rsvp[k.spieler_id], st=cur?cur.status:null;
      const btns=Object.keys(EP_RSVP).map(s=>{
        const on=st===s, c=EP_RSVP[s];
        const act=on?`elternRsvpClear(${termin.id},${k.spieler_id})`:`elternRsvp(${termin.id},${k.spieler_id},'${s}')`;
        return elternAntwortKnopf({s,on,act,name:kd.name,vorab:!st});
      }).join("");
      return `<div style="border-top:1px solid #f1f5f9;margin-top:10px;padding-top:10px">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">
          <span style="font-weight:700;font-size:var(--s-karte)">${esc(kd.name||"Kind")}</span>
          ${kd.nr!=null?`<span style="color:var(--text3);font-weight:600;font-size:var(--s-text)">#${kd.nr}</span>`:""}
          <span style="margin-left:auto;font-size:var(--s-klein);font-weight:700;color:${st?EP_RSVP[st].col:(giltZu?"#475569":"#b45309")}">${st?EP_RSVP[st].emo+" "+EP_RSVP[st].lbl:(giltZu?"✓ "+EL_GILT_TEXT:"❗ offen")}</span>
        </div>
        ${!st&&!giltZu?`<div class="el-keine-antwort" role="note" style="font-size:var(--s-text);font-weight:800;color:#b45309;margin:0 0 6px">❗ Noch keine Rückmeldung – bitte zu- oder absagen</div>`:""}
        <div style="display:flex;gap:6px">${btns}</div>
        ${cur&&cur.kommentar?`<div style="font-size:var(--s-klein);color:#64748b;margin-top:3px">„${esc(cur.kommentar)}"</div>`:""}
        <!-- v1001: der Knopf „🚗 Fahrgemeinschaft“ je Kind ist in die Mitfahr-Zeile der Karte gewandert (mfZeileHtml) -->
      </div>`;
    }).join("");
    // J5: Rückmelde-Frist – ab dem Vortag wird eine offene Rückmeldung rot & dringlich
    const morgen=new Date(Date.now()+864e5).toISOString().slice(0,10);
    const dringend=offen.length>0&&termin.datum<=morgen;
    /* Der Platz-Status färbt die Karte, wenn er vom Normalfall abweicht – sonst zeigt die
       Umrandung wie bisher die fehlende Rückmeldung an (PO v407: „Entweder über einen
       Hinweis oder eine farbige Umrandung"). */
    const statusRand=(typeof elternPlatzRandFarbe==="function")?elternPlatzRandFarbe(termin):"";
    /* v780 (PO 04.11., Design-Durchsicht): Rot, Gelb, rosa Pille und farbige Schrift zugleich waren Dauerlärm. Jetzt: ein dünner neutraler Rand und
       EIN Farbstreifen links für den Status (Platz-Status, überfällig, offen); der Rest ist Text und die eine Pille. */
    const streifen=statusRand||(offen.length?(dringend?"#dc2626":"#d97706"):"");
    const rand=`border:1px solid #cbd5e1;box-shadow:0 1px 3px rgba(0,0,0,.07),0 1px 2px rgba(0,0,0,.04);${streifen?`border-left:4px solid ${streifen};`:""}`;
    /* v821: Der Kopf der Karte ist ein farbiges Band (terminKarteBand, core.js) mit Datumsblock, Countdown, Wetter und
       rechts dem Stand der eigenen Rückmeldung. Titel und „Nächster Termin“ stehen jetzt dort; alles darunter ist unverändert. */
    const _zu=kids.filter(k=>rsvp[k.spieler_id]&&rsvp[k.spieler_id].status==="zugesagt").length, _st1=kids.length===1&&rsvp[kids[0].spieler_id]?rsvp[kids[0].spieler_id].status:null;
    const _zeichen=faelltAus?null:kids.length===1?(_st1?{symbol:EP_RSVP[_st1].emo,text:"Rückmeldung: "+EP_RSVP[_st1].lbl}:giltZu?{symbol:"✓",text:"Gilt als zugesagt"}:{symbol:"❗",text:"Rückmeldung fehlt"})
      :kids.length?(offen.length?{symbol:"❗",text:`Rückmeldung fehlt für ${offen.length} von ${kids.length} Kindern`}:{symbol:_zu===kids.length?"👍":"✓",text:`${_zu} von ${kids.length} Kindern zugesagt`}):null;
    const _band=terminKarteBand({typ:termin.typ,datum:termin.datum,zeit:elternBandZeit(termin),etikett:"Nächster Termin",wetterId:faelltAus?null:"wetter-eltern",abgesagt:faelltAus,zeichen:_zeichen,
      titelHtml:`${m.icon} ${esc(termin.titel||termin.gegner||m.label)}${heimLabel(termin)?` <span style="font-size:var(--s-klein);font-weight:800;padding:2px 7px;border-radius:10px;background:${termin.heim?"#dcfce7":"#fef3c7"};color:${termin.heim?"#15803d":"#b45309"};white-space:nowrap">${heimLabel(termin)}</span>`:""}`});
    /* v1005 (Charles 06.12., Bildschirmfoto): „Bei ausgefallenen Terminen brauchen wir die ganzen Termindetails nicht mehr
       anzeigen.“ Es bleiben Kopf, der Ausfall-Hinweis und – falls gesetzt – der Ersatztermin. */
    if(faelltAus)terminHtml=`<div id="termin-card" class="termin-faellt-aus" style="background:#fff;border-radius:18px;padding:10px 10px 18px;margin-bottom:12px;${rand}">
      ${_band}
      <div style="padding:10px 8px 0">
      ${(typeof elternPlatzHinweisHtml==="function")?elternPlatzHinweisHtml(termin):""}
      ${elternErsatzHtml(termin)}
      </div></div>`;
    else terminHtml=`<div id="termin-card" style="background:#fff;border-radius:18px;padding:10px 10px 18px;margin-bottom:12px;${rand}">
      ${_band}
      <div style="padding:10px 8px 0">
      <div style="display:flex;align-items:center;gap:8px">
        ${giltZu&&ohneAntwort.length?`<span id="termin-gilt-zu" style="font-size:var(--s-klein);font-weight:700;color:#475569;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:20px;padding:3px 10px;line-height:1.35">✓ Gilt als zugesagt – nur absagen, wenn euer Kind fehlt</span>`:""}
        ${offen.length?(dringend?`<span style="margin-left:auto;font-size:var(--s-klein);font-weight:800;color:#b91c1c;background:#fef2f2;border:1px solid #fca5a5;border-radius:20px;padding:2px 8px">⏰ Rückmeldung überfällig – bitte jetzt</span>`:`<span style="margin-left:auto;font-size:var(--s-klein);font-weight:800;color:#b45309;background:#fffbeb;border:1px solid #fcd34d;border-radius:20px;padding:2px 8px">❗ Rückmeldung fehlt</span>`):""}
      </div>
      ${(typeof elternPlatzHinweisHtml==="function")?elternPlatzHinweisHtml(termin):""}
      ${elternErsatzHtml(termin)}<!-- v1004 -->
      <!-- v1048 · Charles 20.12. (Entwurf freigegeben): Rückmeldung zuerst, Zeiten im Kopfband, Ort und Fahrzeit als eine Zeile,
           Route und Anhang nebeneinander, Seltenes unter „Mehr“. Der Satz zur Aufstellung entfällt. -->
      ${(kids.length>=2&&!faelltAus)?`<button onclick="elternRsvpAllYes(${termin.id})" class="btn" style="width:100%;justify-content:center;margin-top:10px">👍 Alle ${kids.length} Kinder zusagen</button>`:""}
      ${faelltAus?"":rsvpRows}
      <div class="el-chips" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px"><div id="wetter-eltern"></div>${trainerJa.length?`<span class="el-trainer-chip" style="display:inline-flex;align-items:center;gap:5px;font-size:var(--s-klein);color:var(--text);background:var(--surface2);border:var(--border);border-radius:20px;padding:3px 10px;margin-top:6px">👤 ${trainerJa.map(esc).join(", ")}</span>`:""}</div>
      ${elternOrtZeileHtml(termin)}
      ${elternWegKnoepfeHtml(termin)}
      ${typeof tlStartHtml==="function"?tlStartHtml(termin):""}<!-- v1035: Link am Vortag und am Tag -->
      ${termin.typ!=="turnier"&&!faelltAus?tdAushangHtml(termin):""}<!-- v1000: beim Turnier steht der Spielplan in der Turnierplan-Karte -->
      ${typeof mfZeileHtml==="function"?mfZeileHtml(termin):""}<!-- v1001: Mitfahrt auf jedem Auswärtstermin -->
      ${(typeof teeTermin==="function"&&teeTermin(termin))?'<div id="tee-card"></div>':""}<!-- v1028 -->
      ${(termin.typ==="training"&&!faelltAus)?'<div id="betreuung-card"></div>':""}
      ${(termin.typ==="event"&&termin.eltern_turnier&&!faelltAus)?'<div id="mitspieler-card"></div>':""}<!-- v825: Kinder-Eltern-Turnier -->
      ${(termin.heim===true&&(termin.typ==="spiel"||termin.typ==="turnier")&&!faelltAus)?'<div id="ht-spielplan-karte"></div>':""}<!-- v920: Spielplan-Knopf des Heimturniers -->
      <div id="helfer-card"></div><!-- PO: Hilfe wird kurzfristig entschieden, nicht im Voraus -->

      ${termin.typ==="turnier"?'<div id="turnierplan-card"></div>':""}
      ${(termin.datum===heute&&(termin.typ==="spiel"||termin.typ==="turnier"))?elternTickerHtml(termin):""}
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        ${termin.datum>heute?"":`<button onclick="galerieOpen(${termin.id},'${(termin.titel||termin.gegner||m.label).replace(/'/g,'')}')" class="btn" style="flex:1;min-width:130px;justify-content:center">📸 ${fotoLabel(termin.typ)}</button>`}<!-- v926: vor dem Termin kein Fotoknopf (die Spieltagsgalerie steht unter „Mehr vom Team“) -->
        ${termin.datum>heute||!(typeof tcAktiv==="function"&&tcAktiv())||!(termin.typ==="training"||termin.typ==="spiel"||termin.typ==="turnier")?"":`<button type="button" onclick="terminDetailOpen(${termin.id})" class="btn el-clips-knopf" style="flex:1;min-width:130px;justify-content:center">🎬 Clips</button>`}<!-- v1049 -->
        <!-- „Alle Termine" entfernt: die Kachel „Alle Termine & Kalender-Abo" darunter kann dasselbe + mehr (PO) -->
      </div>
      ${elternMehrHtml(termin)}
      </div>
    </div>`;
  }
  const sec=(t)=>`<div style="font-size:var(--s-karte);font-weight:900;color:var(--text);margin:20px 4px 8px">${t}</div>`;   // v686: wie die Überschriften der Trainer-App, keine grauen Versalien
  // Terminkarte und die offenen Rückmeldungen wandern in ihre Slots ganz oben.
  /* Ersatz per FUNKTION, nicht per String: in $-Zeichen der Termindaten („$" im Titel,
     „$&") sieht String.replace sonst Rückverweise und frisst Teile der Karte. */
  const offenHtml=elternOffeneRsvpHtml(termineListe,kids,rsvpAll,termin&&termin.id);
  html=html.replace('<div id="eltern-top-slot"></div>',()=>elternTerminKarussell(terminHtml,termineListe,kids,rsvpAll,termin))
           .replace('<div id="eltern-offen-slot"></div>',()=>`<div id="eltern-offen-slot">${offenHtml}</div>`);   // v926: der Slot bleibt (Glied im Karussell „Für euch“)
  // ── TERMINE ── (Karussell + Kalender-Abo)
  /* v718 „entschlacken“: Überschrift nur, wenn es weitere Termine gibt; „Alle Termine &
     Kalender-Abo“ steht als Kachel unter „Mehr“ statt als eigene Karte mit einem Knopf. */
  /* v811: Kacheln (Wochen zum Wischen), Liste („Danach“) oder beides – die Wahl merkt sich das Gerät */
  /* v926: Die folgenden Termine stehen im Karussell oben; Wochenstreifen und „Alle Termine der Saison“ hier entfallen –
     die Saison steht unter „Fürs Team → Alle Termine“. */
  /* PO: „Rückblick unter Termine setzen." Der Nach-dem-Spiel-Gruß stand über den Terminen
     und drängte sich damit vor das, was zu tun ist. Er bleibt aber eine SICHTBARE Karte und
     wandert bewusst nicht in eine Kategorie: er ist das einzige auf dieser Seite, das nichts
     von einem will – hinter einem Tap versteckt würde er nie gelesen. Jetzt: erst der Termin,
     dann die Antworten, dann die Termine – und danach der schöne Blick zurück. */
  html+=`<div id="match-gruss-slot"></div>`;
  /* Paket 1: „Das kann dein Kind jetzt" – direkt UNTER dem Rückblick. Erst wie es
     ausging, dann was dazugekommen ist. Die Karte baut sich nur, wenn es etwas gibt. */
  html+=`<div id="kann-jetzt-slot"></div>`;
  // ── FÜR DIE KINDER ── (gleiche Button-Optik wie die Kategorien unten: Kabine = Direktstart,
  //    je Kind ein Button, der ein Kind-Fenster im Overlay öffnet)
  // v718: Das Team-Level steht groß in der Kabine (für die Kinder) – hier nicht noch einmal.
  // ── MEHR VOM TEAM (einklappbar – Referenz/Selteneres) · kasse kam schon parallel oben ──
  // ── Kategorie-Buttons: öffnen je ein fokussiertes Fenster (statt Inline-Akkordeon). Die
  //    Inhalte liegen (versteckt) im Overlay, damit die Async-Loader ihre Slots weiter füllen. ──
  // Einheitliche Aktions-Zeile für die Panel-Inhalte (Icon + Titel + Beschreibung + ›, farbiger
  // Akzent links in Tönen der Kategorie-Farbe). noClose=true lässt das Fenster offen (z. B. Export).
  const elRow=(emo,label,d,onclick,col,noClose)=>`<button onclick="${noClose?"":"elternCatClose();"}${onclick}" class="btn btn-zeile" style="margin-bottom:8px"><span style="font-size:var(--s-teil);line-height:1">${emo}</span><span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-text);font-weight:700">${label}</span>${/^<span class="kanal-unter"/.test(d)?d:`<span style="display:block;font-size:var(--s-klein);color:var(--text2);font-weight:400;margin-top:1px">${d}</span>`}</span><span style="font-size:var(--s-karte);color:var(--text3)">›</span></button>`;   // v896: Adler-Kanäle bringen ihre Unterzeile fertig mit (kanalUnter)
  const catBtn=(id,emoji,title,desc,grad)=>`<button onclick="elternCatOpen('${id}')" class="btn btn-zeile"><span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1;color:#1e40af">${epIcon(emoji)}</span><span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">${title}</span><span style="display:block;font-size:var(--s-klein);color:#475569;margin-top:1px">${desc}</span></span><span style="font-size:var(--s-teil);color:#64748b">›</span></button>`;
  /* v862 (Charles 18.11., 3.15): oben „Fürs Team“ (Trainerteam, Termine, Kasse), dann „Für die Kinder“, dann „Mehr“.
     Vorher stand „Für die Kinder“ vor dem Weg zum Trainerteam. */
  /* v926 (Charles 21.11., Bild freigegeben): erst „Für die Kinder“, dann „Fürs Team“ – Kacheln zu zweit statt neun langer
     Zeilen. Mannschaftskasse steht unter „Mehr vom Team“, „Regeln“ und „Freigaben & Notfallkarte“ sind eine Kachel. */
  html+=sec("🎮 Für die Kinder");
  html+='<div class="el-gitter">';
  html+=kids.map(k=>{const kd=k.kader||{};
    return `<button onclick="elternCatOpen('kind-${k.spieler_id}')" class="btn btn-zeile el-breit">
      <span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1;color:#1e40af">${epIcon("🃏")}</span>
      <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">${esc(kd.name||"Kind")}${kd.nr!=null?` <span style="font-weight:600;opacity:.8">#${kd.nr}</span>`:""}</span><span id="xp-chip-${k.spieler_id}" style="display:block;font-size:var(--s-klein);color:#475569;margin-top:1px">Karte, Abzeichen, Sprachlob &amp; Statistik</span></span>
      <span style="font-size:var(--s-teil);color:#64748b">›</span>
    </button>`;
  }).join("");
  html+=`<button onclick="elternKabineStart()" class="btn btn-zeile">
    <span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1;color:#1e40af">${epIcon("🎮")}</span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">Die Kabine</span><span style="display:block;font-size:var(--s-klein);color:#475569;margin-top:1px">Für dein Kind: Galerie, Missionen &amp; Quiz (${XP_ICON} Federn)</span></span>
    <span style="font-size:var(--s-teil);color:#64748b">›</span>
  </button>`;
  html+=`<button onclick="kinderAppOpen()" class="btn btn-zeile">
    <span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1;color:#1e40af">${epIcon("\u{1F4F1}")}</span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">Kinder-App</span><span style="display:block;font-size:var(--s-klein);color:#475569;margin-top:1px">Eigenes Ger\u00e4t koppeln und die Appzeit einstellen</span></span>
    <span style="font-size:var(--s-teil);opacity:.85">\u203a</span>
  </button>`;
  html+='</div>';
  html+=sec("👥 Fürs Team");
  html+='<div class="el-gitter">';
  html+=catBtn('kontakt','🗣️','Trainerteam','Frage oder Elterngespräch','');
  html+=`<button type="button" id="alle-termine-kachel" onclick="elternTermineOpen()" class="btn btn-zeile"><span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1;color:#1e40af">${epIcon("📅")}</span><span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">Alle Termine</span><span style="display:block;font-size:var(--s-klein);color:#475569;margin-top:1px">Monatskalender der Saison, im eigenen Kalender abonnieren</span></span><span aria-hidden="true" style="font-size:var(--s-teil);opacity:.85">›</span></button>`;
  /* v934 (Charles 21.11., Bild freigegeben): Grillhütte & Helfen – wer ist wann dran, wer hat wie oft geholfen. */
  html+=`<button type="button" id="helfen-kachel" onclick="if(typeof elternHelfenOpen==='function')elternHelfenOpen()" class="btn btn-zeile el-breit"><span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:var(--amber-bg);display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1">🔥</span><span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">Grillhütte &amp; Helfen</span><span style="display:block;font-size:var(--s-klein);color:#475569;margin-top:1px">Wer ist wann dran · wer hat wie oft geholfen</span></span><span style="font-size:var(--s-teil);color:#64748b">›</span></button>`;
  html+=catBtn('mehr','📰','Mehr vom Team','Nest, Galerie, Kasse, Börse, Fundbüro','');
  html+=catBtn('regeln','📋','Regeln &amp; Freigaben','Vereinbarung, Quiz, Fotos, Notfallkarte','');
  html+='</div>';
  // Versionszeile: hilft, wenn jemand „bei mir sieht das anders aus" meldet (v409)
  html+=`<div id="app-version-eltern" style="text-align:center;font-size:var(--s-klein);color:var(--text3);margin:16px 0 4px"></div>`;
  html+=`<div id="el-cat-overlay" style="display:none;position:fixed;inset:0;z-index:10000;background:var(--bg,#f1f5f9);overflow-y:auto"><div style="max-width:560px;margin:0 auto;padding:12px 16px 40px">
    <div style="display:flex;align-items:center;gap:10px;position:sticky;top:0;background:var(--bg,#f1f5f9);padding:8px 0 10px;z-index:1">
      <button class="btn" onclick="elternCatClose()" aria-label="Zurück" style="flex:none;min-width:48px;justify-content:center;font-size:var(--s-teil)">←</button>
      <div id="el-cat-title" style="font-size:var(--s-teil);font-weight:800"></div>
    </div>
    <div id="cat-todo" class="el-cat-panel" style="display:none">
      <div id="eltern-checklist-slot"></div>
      <div id="helfer-todo-slot"></div>
      <div id="eltern-poll-slot"></div>
      <div id="mitbring-slot"></div>
      <div id="buedchen-slot"></div>
      <div id="puls-nudge-slot"></div>
    </div>
    <div id="cat-news" class="el-cat-panel" style="display:none"></div>
    ${kids.map(k=>{const kd=k.kader||{};const nn=(kd.name||"").replace(/'/g,"");
      return `<div id="cat-kind-${k.spieler_id}" class="el-cat-panel" data-cat-title="🃏 ${esc(kd.name||"Kind")}" style="display:none">
        ${elRow("🃏","Adler-Karte ansehen","Die Karte deines Kindes – Stärken, Spiele, Trainings, ohne Bewertungszahlen",`elternCardOpen(${k.spieler_id})`,"#5b21b6")}
        ${elRow("⚽","Trainingsplatz · Technik-Abzeichen","Bronze und Silber – Übungen zu Hause abhaken, Federn sammeln",`abzeichenOpen(${k.spieler_id},'${nn}')`,"#6d28d9")}
        ${elRow("🎧","Sprachlob anhören","Alle Lobe vom Trainerteam nach Datum – antippen zum Abhören",`lobListeOpen(${k.spieler_id},'${nn}')`,"#7c3aed")}
        ${elRow("📸","Steckbrief &amp; Fotos","Lieblingsposition, Freundebuch-Fragen, Fotos – nur fürs Team",`elternFanfactsOpen(${k.spieler_id},'${nn}')`,"#8b5cf6")}
        ${(typeof WRAPPED_SICHTBAR!=="undefined"&&WRAPPED_SICHTBAR)?elRow("📊","Saison-Statistik","Spiele, Einsätze &amp; Highlights – ansehen, auf Wunsch teilen",`childWrappedOpen(${k.spieler_id})`,"#a855f7"):""}
      </div>`;}).join("")}
    <div id="cat-mehr" class="el-cat-panel" style="display:none">`;
  const mkSaldo=kasse&&kasse.saldo!=null?`Kassenstand ${Number(kasse.saldo).toLocaleString("de-DE",{minimumFractionDigits:2,maximumFractionDigits:2})} € · Ausgaben und Beiträge`:"Kassenstand, Ausgaben und Beiträge";
  html+=`<button type="button" id="mannschaftskasse-kachel" onclick="if(typeof mannschaftskasseOpen==='function')mannschaftskasseOpen()" class="btn btn-zeile" style="margin-bottom:8px">
    <span aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:var(--s-teil);line-height:1;color:#1e40af">${epIcon("💰")}</span><span style="flex:1;min-width:0"><span style="display:block;font-weight:800;font-size:var(--s-karte)">Mannschaftskasse</span><span style="display:block;font-size:var(--s-klein);color:#475569;margin-top:1px">${mkSaldo}</span><span id="mk-beitrag-stand" style="display:block;font-size:var(--s-klein);font-weight:700;margin-top:3px"></span></span><span aria-hidden="true" style="font-size:var(--s-teil);opacity:.85">›</span></button>`;   // v710: Maße wie catBtn – stand sichtbar aus der Flucht
  html+=`<div id="kasse-verwalten-slot"></div>`;   // v664/v699: „Kasse führen“ – nur für die Kasse
  const grp=t=>`<div style="font-size:var(--s-text);font-weight:800;color:var(--text2);margin:14px 4px 6px">${t}</div>`;   // v862 (3.15): Gruppen statt neun Dinge ohne Ordnung
  html+=grp("Lesen");
  html+=elRow("📣","Nachlesen","Ansagen des Trainerteams und Neues in der App – auch was schon gelesen ist","elternNachlesenOpen()","#1e3a8a");   // v859 (3.7)
  /* v733: Das Adler Nest erscheint nach jedem Spieltag als eigene Ausgabe – zum Lesen und Hören, nur hier im Login. */
  html+=elRow("🪺","Adler Nest",kanalUnter("nest","nach jedem Spieltag, zum Lesen und Hören"),"if(typeof nestOpen==='function')nestOpen()","#0044AA");
  html+=elRow("📖","Unsere Saison (Chronik)","Alle Spiele, Feste &amp; Meilensteine als Zeitstrahl – wächst jede Woche","chronikOpen()","#1d4ed8",true);
  html+=grp("Fotos");
  html+=elRow("📸","Spieltagsgalerie","Fotos von allen Spieltagen – ansehen, groß wischen, selbst hochladen","spieltagGalerieOpen()","#7c3aed");   // v730
  html+=grp("Untereinander");
  html+=`<div id="team-ansprech-slot"></div>`;   // v663: Elternbeirat, Kasse, Beitrag
  html+=elRow("🛍️","Adler-Börse","Zu kleine Schuhe &amp; Trikots an Adler-Kinder weitergeben","boerseOpen()","#2563eb");
  html+=elRow("🧦","Fundbüro","Verlorenes &amp; Gefundenes – hier sammelt das Team","fundbueroOpen()","#3b82f6");
  // v699: Teamkasse-Karte und „Kasse verwalten“ sind in die Kacheln „Mannschaftskasse“ / „Kasse führen“ umgezogen
  html+=`<div id="ak-slot"></div>`; // FEAT Z: Adler-Kasse (async, nur wenn Link gesetzt)
  if(WAESCHE_AKTIV)html+=`<div id="waesche-slot"></div>`;  // Trikot-Wäsche-Rotator (aktuell ausgeblendet)
  html+=`<div id="skill-slot"></div>`;        // Skill der Woche
  html+=`</div>`; // /cat-mehr
  html+=`<div id="cat-regeln" class="el-cat-panel" style="display:none">`;
  html+=elRow("🤝","Unsere Vereinbarung","Fairplay-Codex zum Bestätigen + alles Praktische in 5 Rubriken","vereinbarungOpen()","#15803d");
  const fpqDone=(function(){try{return localStorage.getItem("adler_fpq_done")==="1";}catch(e){return false;}})();
  // PO: einmal gespielt = erledigt. Die Federn vergibt der Server ohnehin nur einmal
  // (xp_award_event ist idempotent) – die Kachel sagt das jetzt auch ehrlich.
  html+=fpqDone
    ? `<div style="display:flex;align-items:center;gap:12px;width:100%;padding:14px;margin-bottom:8px;border-radius:14px;background:#f1f5f9;color:var(--text3)">
        <span style="font-size:var(--s-seite);line-height:1;opacity:.6">🏅</span>
        <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-karte);font-weight:800">Fairplay-Quiz</span><span style="display:block;font-size:var(--s-klein);margin-top:1px">✓ Schon gespielt – die ${XP_LABEL} sind beim Kind angekommen</span></span>
      </div>`
    : elRow("🏅","Fairplay-Quiz spielen",`${XP_ICON} 50 ${XP_LABEL} fürs Kind – kurze Fragen zum Codex`,"fairplayQuizStart(window._elternKids)","#15803d");
  // ── DATENSCHUTZ & FREIGABEN (NEU): Foto/Video + Notfallkarte pro Kind + Datenexport ──
  html+=`<div class="el-grp-titel" style="font-size:var(--s-klein);font-weight:800;color:var(--text2);margin:14px 2px 6px">Freigaben &amp; Notfallkarte</div>`;
  html+=`<div id="cat-datenschutz">`;   // v926: Teil von „Regeln & Freigaben“ (eine Kachel)
  html+=elRow("🛡️","So schützen wir eure Fotos &amp; Daten","Warum die App sicherer ist als die WhatsApp-Gruppe – kurz erklärt","datenschutzInfoOpen()","#115e59",true);
  html+=kids.map(k=>{const kn=esc((k.kader&&k.kader.name)||"Kind");const nn=((k.kader&&k.kader.name)||"").replace(/'/g,"");
    return elRow("📸",`Foto- &amp; Video-Freigabe: ${kn}`,"App-intern / Trainingsvideos / öffentlich – jederzeit widerrufbar",`elternFotoConsentOpen(${k.spieler_id},'${nn}')`,"#0f766e")
         + elRow("🚑",`Notfallkarte: ${kn}`,"Allergien, Medikamente &amp; Notfallkontakt – nur fürs Trainerteam",`notfallOpen(${k.spieler_id},'${nn}')`,"#0d9488");
  }).join("");
  html+=elRow("⚙️","Daten herunterladen oder löschen","Steht jetzt unter „Mein Konto“ (oben ⋯)","elternKontoOpen()","#14b8a6");   // v860
  html+=`</div>`; // /cat-datenschutz
  html+=`</div>`; // /cat-regeln (v926: mit den Freigaben)
  html+=`<div id="cat-kontakt" class="el-cat-panel" style="display:none">`;
  html+=`<div id="eg-slot"></div>`; // Status einer laufenden Elterngespräch-Anfrage
  /* v931: Eine Frage gehört in den privaten Chat, nicht in die Terminanfrage – vorher stand hier nur „Elterngespräch“. */
  html+=elRow("💬","Frage ans Trainerteam","Privat – nur ihr und das Trainerteam, im Chat","rufePrivatEinstieg()","#334155");
  html+=elRow("🗓️","Persönliches Gespräch vereinbaren","Der Trainer meldet sich mit Terminvorschlägen","elternGespraechOpen()","#334155");
  html+=`<div id="eltern-poll-info-slot"></div>`; // Elterngespräch-Terminfindung: beantwortet/entschieden (offene Abstimmungen leben im To-Do-Fenster)
  html+=elRow("🔔","Benachrichtigungen","An/aus, Ruhezeit und Sonntags-Neuigkeiten – unter „Mein Konto“","elternKontoOpen()","#334155");   // v860
  html+=`</div>`; // /cat-kontakt
  html+=`</div></div>`; // /el-cat-overlay
  const scrollVor=_epScrollMerken(body);   // Wischposition der Karussells retten
  const ankerVor=_epAnkerMerken(body);     // v666: senkrechte Lage des Karussells
  body.innerHTML=html;
  elternZonenBeobachten();   // v838
  _epScrollZurueck(scrollVor,body);        // …und sofort wiederherstellen, vor dem ersten Bild
  try{ elternGrussSetzen(kids,termin); }catch(e){}   // v783
  try{ if(window._epPop){ window._epPop=0; const tk=document.getElementById("termin-card"); if(tk){ tk.classList.remove("ep-pop"); void tk.offsetWidth; tk.classList.add("ep-pop"); } } }catch(e){}
  /* v778: Trainer, die hier ihr eigenes Kind sehen, kommen mit einem Tipp zurück in die Trainer-App. */
  try{ if((localStorage.getItem("adler_rolle")||"")==="trainer"&&typeof appRoot==="function"){
    body.insertAdjacentHTML("afterbegin",`<a id="zur-trainer-app" href="${appRoot()}trainer/" style="display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;margin-bottom:12px;border:1.5px solid #1e3a8a;border-radius:12px;background:#fff;color:#1e3a8a;font-size:var(--s-text);font-weight:800;text-decoration:none">🧢 Zur Trainer-App</a>`);
  } }catch(e){}
  _epAnkerHalten(ankerVor,body);
  try{ const tb=document.getElementById("cat-todo"); if(tb){ new MutationObserver(elternTodoSync).observe(tb,{childList:true,subtree:true}); elternTodoSync(); } }catch(e){}
  elternThemeInit();          // Observer für Modals/Slots (einmalig)
  elternThemeSweep(body);     // Dashboard bei Dark-Theme einfärben
  if(termin&&termin.eltern_turnier&&document.getElementById("mitspieler-card"))mitspielerLoad(termin.id,"mitspieler-card");   // v825
  if(termin&&!_elAbgesagt(termin)&&termin.datum){ if(elternHalle(termin))elternHalleHinweis("wetter-eltern",termin); else wetterInto("wetter-eltern",termin.datum,termin.ort,termin.uhrzeit,{spruch:true}); } // Wetter am Termin-Ort + Uhrzeit; v1022: Halle statt Wetter
  if(termin&&termin.typ==="training")elternBetreuungLoad(termin.id,kids); // wer bleibt vor Ort
  if(termin&&!_elAbgesagt(termin))elternHelferKachelLoad(termin);                               // Helfer-Aufgaben kompakt
  if(termin&&!_elAbgesagt(termin)&&typeof teeKachelLoad==="function")teeKachelLoad(termin,"tee-card");   // v1028: Tee-Staffel
  if(termin&&document.getElementById("ht-spielplan-karte"))tdSpielplanLoad(termin,"ht-spielplan-karte");   // v920
  if(termin&&!_elAbgesagt(termin)&&termin.typ==="turnier")elternTurnierplanLoad(termin);        // Begegnungen, Turnierbaum, Aushang
  if(termin&&!_elAbgesagt(termin)&&(termin.typ==="spiel"||termin.typ==="turnier"))elternPauseLoad(termin,kids);
  if(!window._eTourChecked){window._eTourChecked=true;setTimeout(elternTourMaybe,700);} // Eltern-Tour einmalig
  kabineCodeHash().catch(()=>{});   // Hash vorladen, damit die Kabine auch offline wieder aufgeht
  adlerkasseLinkGet().then(l=>{const el=document.getElementById("ak-slot");if(!el)return;el.innerHTML=adlerkasseCardHtml(l)+(l?akShareBtnHtml():"");if(l)window._akLink=l;}).catch(()=>{});
  elternAnsagenLoad();                         // H1: Trainer-Ansagen mit Gelesen-Status
  elternTeamAnsprechLoad();                    // v663: Elternbeirat, Kasse, Beitrag
  if(typeof elternKasseRolleLoad==="function")elternKasseRolleLoad();      // v664: Kasse verwalten
  if(typeof rufeBadgeLoad==="function")rufeBadgeLoad();                    // v670: neue Adler-Rufe
  if(typeof nestBogenKarte==="function")nestBogenKarte(kids);
  if(typeof steckbriefKarte==="function")steckbriefKarte(kids);             // v922: Steckbrief-Karte (md-fanfakten.js, Welle 2)
  fundHinweisKarten();                         // v945: Neues im Fundbüro und in der Börse
  elternAkademieMeldungen(kids);               // v962: „Ich hab's geschafft!“ der Kinder – ganz vorn in „Für euch“
  try{ lobMonatKarte(termineListe,kids,rsvpAll); }catch(e){}   // v947: Monats-Lob
  fuerEuchStart();                             // v924: Karussell „Für euch“ beobachtet seine Slots
  elternTkStart();                             // v926: Termin-Karussell
  ksKarte();                                   // v943: Klugscheißer-Info des Tages
  saisonGruss(termineListe.filter(t=>t.datum===heute));   // v944: Saison-Gruß
  window._elternKids=kids;   // v699: die Mannschaftskasse zeigt den Stand der eigenen Kinder beim Öffnen
  elternKasseKachelStand(kids, kasse);   // v716: „Beitrag bezahlt / offen“ direkt auf der Kachel
  elternGenesungLoad(kids);                    // I-A: Genesungsgrüße für pausierte Teamkinder
  elternHelferTodoLoad();                      // J3: heute als Helfer eingetragen? Erinnerung mit Direktlink
  elternMitbringLoad(kids);                    // Event-Mitbringliste: wer bringt was mit
  elternTurniereObenLoad(kids);                // v1004: alle künftigen Turniere mit Zu-/Absage ganz vorn in „Für euch“
  elternErsatzFuellen();                       // v1004: abgesagter Termin zeigt seinen Ersatztermin
  mitspielenObenLoad();                        // v995: Kinder-Eltern-Turnier – „Spielt ihr mit?“ in „Für euch“
  if(typeof tvFuerEuch==="function")tvFuerEuch();   // v1016: neues Video zu einem Termin – 14 Tage ganz vorn in „Für euch“
  if(typeof adlernameElternKarte==="function")adlernameElternKarte();   // v1016: Namenssuche für den Adler – ganz vorn in „Für euch“
  if(typeof mfFuellen==="function")mfFuellen(); // v1001: Mitfahr-Zeilen und „Mitfahrt gesucht“ in „Für euch“
  if(typeof feierObenLoad==="function")feierObenLoad(kids);   // v830: Karte „Weihnachtsfeier“ ganz oben (Welle 2, deshalb geprüft)
  if(typeof skillFeierEltern==="function")skillFeierEltern(kids);   // v1044: alle haben den Skill des Monats – Feier mit Karte
  elternBuedchenLoad();                        // v646: Grillhütte – eigener Dienst und offene zum Übernehmen
  elternGespraechStatus();                     // laufende Elterngespräch-Anfrage anzeigen
  elternPollLoad();                            // Terminvorschläge des Trainers (Elterngespräch-Doodle)
  if(termin&&!_elAbgesagt(termin))elternTickerLoad(termin);          // Liveticker: Team des Kindes automatisch erkennen
  elternPushHinweis();                          // v694: Hinweis oben, solange keine Benachrichtigungen an sind
  elternMatchGrussLoad(kids);                   // A1/A2: Nach-dem-Spiel-Gruß pro Kind
  elternKannJetztLoad(kids);                    // Paket 1: „Das kann dein Kind jetzt"
  if(WAESCHE_AKTIV)elternWaescheLoad(kids);    // Trikot-Wäsche-Rotator (aktuell ausgeblendet)
  elternSkillLoad(kids);   // Skill der Woche
  pulsNudgeLoad();         // Puls-Erinnerung fürs jüngste Event ohne Feedback
  elternChecklistLoad(kids); // „Erste Schritte"-Checkliste (Adoption)
  elternNewsLoad(kids);    // 📣 Adler News: Neues seit letztem Blick + roter Badge
  if(typeof appVersionInto==="function")appVersionInto("app-version-eltern");
  // Kam das Kind über „← Zurück zur Kabine" aus dem Quiz? Dann nicht im Eltern-Hub landen.
  let backToKabine=false; try{backToKabine=sessionStorage.getItem("adler_open_kabine")==="1";sessionStorage.removeItem("adler_open_kabine");}catch(e){}
  // PO: Reload in der Kabine warf das Kind zurueck in den Eltern-Hub. Der Kids-Modus ist
  // jetzt ein gemerkter Zustand (localStorage) - Ausgang nur ueber den Code.
  if(typeof kabineAktiv==="function"&&kabineAktiv())backToKabine=true;
  if(backToKabine)setTimeout(kabineOpen,50); else document.getElementById("kabine-splash")?.remove();
  // FEAT S: XP-Chips async füllen (RPC xp_total – Eltern sehen nur das eigene Kind)
  kids.forEach(k=>{xpTotal(k.spieler_id).then(t=>{const el=document.getElementById("xp-chip-"+k.spieler_id);if(el){const b=xpBadge(t);el.textContent=`${XP_ICON} ${t} ${XP_LABEL} · ${b.emo} ${b.t}`;}}).catch(()=>{});});
  // UX 3: Deep-Link-Intent genau einmal abarbeiten – zur Termin-Karte scrollen + kurz pulsen lassen
  if(rsvpIntent){
    try{sessionStorage.removeItem("adler_rsvp_intent");}catch(e){}
    const w=document.getElementById("termin-card");
    if(w){
      setTimeout(()=>{w.scrollIntoView({behavior:"smooth",block:"center"});
        try{w.animate([{transform:"scale(1)"},{transform:"scale(1.03)"},{transform:"scale(1)"}],{duration:600,iterations:2});}catch(e){}
      },200);
    }
  }
}

/* Grund zur Ab-/Krankmeldung: Chips fuer die haeufigsten Faelle + freies Feld.
   Aufloesung immer mit einem Wert (auch bei Ueberspringen), damit die Rueckmeldung
   selbst nie an diesem Fenster haengen bleibt. */
/* v774: Beginnt der Termin in weniger als 24 Stunden, ist der Grund Pflicht (Charles 02.11.): kein „Ohne Grund“,
   „Speichern“ erst mit Text oder Auswahl, Abbrechen speichert nichts und liefert false. cfg gilt für das Trainerteam
   (eigener Titel, eigene Auswahl). Ohne Pflicht bleibt alles wie vorher: freiwillig, Abbrechen liefert null. */
function absageKurzfristig(datum,uhrzeit){
  if(!datum)return false;
  const b=new Date(String(datum).slice(0,10)+"T"+String(uhrzeit||"10:00").slice(0,5)+":00");
  if(isNaN(b.getTime()))return false;
  return (b.getTime()-Date.now())<24*3600*1000;
}
async function rsvpPflichtGrund(terminId){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?id=eq.${Number(terminId)}&select=datum,uhrzeit`,{headers:sbAuthHeaders()});
    if(!r.ok)return false;
    const t=(await r.json())[0];
    return !!t&&absageKurzfristig(t.datum,t.uhrzeit);
  }catch(e){ return false; }   // ohne Netz lässt sich ohnehin nichts speichern
}
function rsvpGrundFragen(status,pflicht,cfg){
  cfg=cfg||{};
  return new Promise(res=>{
    document.getElementById("rg-ov")?.remove();
    const chips=cfg.chips||(status==="krank"
      ? ["Erkältung","Fieber","Verletzung","Arzttermin"]
      : ["Urlaub","Familientermin","Schule/Hausaufgaben","Anderer Termin"]);
    const ov=document.createElement("div"); ov.id="rg-ov";
    ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true");
    ov.style.cssText="position:fixed;inset:0;z-index:10060;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center;padding:0";
    const fertig=v=>{ov.remove();res(v||null);};
    const abbruch=()=>{ov.remove();res(pflicht?false:null);};
    ov.onclick=e=>{if(e.target===ov)abbruch();};
    ov.innerHTML=`<div style="background:var(--surface);color:var(--text);width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom))">
      <div style="font-size:var(--s-karte);font-weight:800">${cfg.titel||(status==="krank"?"🤒 Kurzer Hinweis":"📝 Grund der Absage")}</div>
      <div style="font-size:var(--s-text);color:var(--text3);margin:3px 0 12px">${pflicht?(cfg.hinweis||"Der Termin beginnt in weniger als 24 Stunden – bitte nenne kurz den Grund. Ohne Grund lässt sich nicht absagen."):"Freiwillig – hilft dem Trainerteam beim Planen."}</div>
      <div id="rg-chips" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        ${chips.map(c=>`<button data-c="${esc(c)}" class="btn btn-sm">${esc(c)}</button>`).join("")}
      </div>
      <input id="rg-txt" type="text" maxlength="120" placeholder="oder kurz selbst schreiben…" style="width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border:1.5px solid var(--rand-bedien);border-radius:12px;font-family:inherit;font-size:var(--s-karte)">
      <div style="display:flex;gap:8px;margin-top:12px">
        <button id="rg-skip" class="btn" style="flex:1;justify-content:center;font-size:var(--s-karte)">${pflicht?"Abbrechen":"Ohne Grund"}</button>
        <button id="rg-ok" class="btn btn-p" style="flex:1.4;justify-content:center;font-size:var(--s-karte)">${cfg.knopf||"Speichern"}</button>
      </div>
    </div>`;
    document.body.appendChild(ov);
    ov.querySelectorAll("#rg-chips button").forEach(b=>b.onclick=()=>fertig(b.dataset.c));
    ov.querySelector("#rg-skip").onclick=()=>pflicht?abbruch():fertig(null);
    const ok=ov.querySelector("#rg-ok"), txt=ov.querySelector("#rg-txt");
    ok.onclick=()=>{ const v=(txt.value||"").trim(); if(pflicht&&!v){ txt.focus(); return; } fertig(v||null); };
    if(pflicht){
      /* Aus-Zustand ohne Farbe als einziges Zeichen: Text sagt es, Knopf ist gesperrt (aria-disabled) und hell mit dunkler Schrift. */
      const paint=()=>{ const leer=!(txt.value||"").trim(); ok.setAttribute("aria-disabled",leer?"true":"false");
        ok.classList.toggle("btn-p",!leer); ok.textContent=leer?"Erst Grund nennen":(cfg.knopf||"Speichern"); };
      txt.addEventListener("input",paint); paint();
      ov.querySelectorAll("#rg-chips button").forEach(b=>b.onclick=()=>{ txt.value=b.dataset.c; paint(); txt.focus(); });
      setTimeout(()=>txt.focus(),50);
    }
  });
}
async function elternRsvp(terminId,spielerId,status){
  let kommentar=null;
  // Der System-Dialog (prompt) sah fremd aus und riss aus der App heraus (PO) – jetzt ein
  // eigenes Fenster mit Schnellauswahl. Abbrechen = Rueckmeldung trotzdem speichern.
  if(status==="abgesagt"||status==="krank"){
    /* v774: Unter 24 Stunden vor Beginn ist der Grund Pflicht; Abbrechen speichert dann nichts. */
    const pflicht=await rsvpPflichtGrund(terminId);
    kommentar=await rsvpGrundFragen(status,pflicht);
    if(kommentar===false)return;
  }
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?on_conflict=termin_id,spieler_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({termin_id:terminId,spieler_id:spielerId,status,kommentar,updated_at:new Date().toISOString()})});
    if(!r.ok){toast("Konnte nicht speichern","err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  toast("Rückmeldung gespeichert ✓");
  /* v942: kleines Danke bei einer Zusage, danach vielleicht ein Meilenstein (core.js) */
  if(status==="zugesagt"&&typeof freudeHerz==="function")freudeHerz(["Danke! Das Team freut sich.","Super, ihr seid dabei!","Danke – so planen die Trainer leichter."][Math.floor(Math.random()*3)]);
  if(typeof freudeMeilenstein==="function")setTimeout(()=>freudeMeilenstein("eltern"),2800);
  if(status==="zugesagt")window._epPop=1;   // v783: die Terminkarte bestätigt kurz (nach dem Neuzeichnen)
  // FEAT S: XP für Zusagen (idempotent pro Termin via quelle_id, Punktwert bestimmt der Server)
  if(status==="zugesagt"){const d=await xpAward(spielerId,"rsvp","t"+terminId);if(d>0)setTimeout(()=>toast(`${XP_ICON} +${d} ${XP_LABEL} gesammelt!`),1100);}
  elternDashLoad();
}
// Komfort für Mehrkind-Familien: alle eigenen Kinder mit einem Tap zusagen (nur die positive
// Sammel-Aktion, daher ohne Grund-Nachfrage). Federn je Kind idempotent, danach EIN Reload.
async function elternRsvpAllYes(terminId){
  const kids=window._elternKids||[]; let ok=0;
  for(const k of kids){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?on_conflict=termin_id,spieler_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({termin_id:terminId,spieler_id:k.spieler_id,status:"zugesagt",updated_at:new Date().toISOString()})});
      if(r.ok){ok++; xpAward(k.spieler_id,"rsvp","t"+terminId).catch(()=>{});}
    }catch(e){}
  }
  if(ok){toast(`👍 ${ok} Kind${ok>1?"er":""} zugesagt`); try{navigator.vibrate&&navigator.vibrate([30,40,30]);}catch(e){}
    if(typeof freudeHerz==="function")freudeHerz("Danke! Das Team freut sich.");   // v942
    if(typeof freudeMeilenstein==="function")setTimeout(()=>freudeMeilenstein("eltern"),2800);}
  else toast("Konnte nicht speichern","err");
  elternDashLoad();
}
// Rückmeldung wieder entfernen (erneuter Klick auf den aktiven Status). Eltern dürfen nur die
// Zeile des eigenen Kindes löschen (RLS). Gesammelte Adler-Federn bleiben (append-only Ledger).
async function elternRsvpClear(terminId,spielerId){
  try{
    const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${terminId}&spieler_id=eq.${spielerId}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(!r.ok){toast("Konnte nicht entfernen","err");return;}
  }catch(e){toast("Netzwerkfehler","err");return;}
  toast("Rückmeldung entfernt");
  elternDashLoad();
}
/* Schnell-Karussell: alle kommenden Termine als horizontal wischbare Karten, jede mit
   Zusage/Unsicher/Absage je Kind. Nutzt dieselben elternRsvp/elternRsvpClear wie oben. */
/* PO v407: „oben sollte immer der nächste Termin stehen und offenen Rückmeldung für
   Termine der nächsten 14 Tage."
   Der nächste Termin trägt seine Knöpfe selbst, deshalb ist er hier ausgenommen – sonst
   stünde dieselbe Frage zweimal untereinander. Weiter als 14 Tage wird bewusst nicht
   gefragt: eine Zusage für November hilft niemandem und macht den Block unlesbar.
   Gezeigt wird nur, was WIRKLICH offen ist; ist alles beantwortet, ist der Block weg. */
/* v838 (Charles 17.11.): Ein Training gilt als zugesagt – also mahnt die App dort nicht. Die rote
   Mahnung („Rückmeldung fehlt“, „überfällig“) bleibt für Spiel, Turnier und Event, wo eine fehlende
   Antwort wirklich etwas kostet. Die Regel selbst und die Antwortknöpfe bleiben unverändert. */
function elternGiltZugesagt(t){ return !!t&&t.typ==="training"; }
const EL_GILT_TEXT="gilt als zugesagt";
function elternOffeneRsvpHtml(rows,kids,rsvpAll,ausserId){
  const heute=isoLokal();
  const bis=new Date(Date.now()+14*864e5).toISOString().slice(0,10);
  rsvpAll=rsvpAll||{};
  const offen=(rows||[])
    .filter(t=>t.datum>=heute&&t.datum<=bis&&Number(t.id)!==Number(ausserId)&&!_elAbgesagt(t)&&!t.platzhalter&&!elternGiltZugesagt(t)&&!(t.typ==="turnier"&&!elternIstFestival(t)))   // v1004: Turniere stehen in „🏆 Turniere“; v1005: Kinderfestivals bleiben hier (14 Tage)
    .map(t=>({t,kinder:(kids||[]).filter(k=>!((rsvpAll[t.id]||{})[k.spieler_id]))}))
    .filter(x=>x.kinder.length);
  if(!offen.length)return "";
  const anzahl=offen.reduce((n,x)=>n+x.kinder.length,0);
  /* v926: In „Für euch“ steht nur der Hinweis – die Antwortknöpfe stehen einmal, auf der Karte im Termin-Karussell
     (v686: jeder Termin einmal). „Jetzt antworten“ springt dorthin; liegt der Termin nicht im Karussell, öffnet das Fenster. */
  const zeilen=offen.slice(0,3).map(({t,kinder})=>{
    const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ,col:"#1e3a8a"};
    const d=new Date(t.datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
    const zeit=elternZeitKurz(t);
    const wer=(kids||[]).length>1?` · ${kinder.map(k=>esc((k.kader&&k.kader.name)||"Kind")).join(", ")}`:"";
    return `<div class="el-offen-zeile" style="border-top:1px solid #f1f5f9;margin-top:8px;padding-top:8px">
      <div style="font-size:var(--s-text);font-weight:800">${m.icon} ${esc(t.titel||t.gegner||m.label)}</div>
      <div style="font-size:var(--s-klein);color:#64748b">${wtag} ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})}${zeit?" · "+zeit:""}${wer}</div>
      <button type="button" class="btn btn-p el-offen-los" onclick="elternTkZeigen(${Number(t.id)})" style="width:100%;justify-content:center;margin-top:8px">Jetzt antworten</button></div>`;
  }).join("")+(offen.length>3?`<div style="font-size:var(--s-klein);color:#64748b;margin-top:8px">und ${offen.length-3} weitere – im Karussell „Nächste Termine“</div>`:"");
  return `<div id="eltern-offen-card" style="background:#fff;border:1px solid #cbd5e1;border-left:4px solid #d97706;border-radius:14px;padding:14px 16px 16px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.07),0 1px 2px rgba(0,0,0,.04)">
    <div style="display:flex;align-items:baseline;gap:8px">
      <div style="font-size:var(--s-karte);color:#b45309;font-weight:900">❗ Rückmeldung fehlt</div>
      <div style="margin-left:auto;font-size:var(--s-klein);color:#64748b">${anzahl} offen · nächste 14 Tage</div>
    </div>
    ${zeilen}</div>`;
}
/* Jede Antwort baut das Dashboard komplett neu – und ein frisches Element fängt bei
   scrollLeft 0 an. Wer im Termin-Karussell nach rechts gewischt hatte, stand nach dem
   Antippen wieder ganz links und musste sich zum nächsten offenen Termin zurückwischen.
   Elemente mit data-scrollkeep behalten deshalb ihre Position über den Neuaufbau hinweg.
   Wichtig: der Schlüssel steht im Markup, nicht in einer Liste hier – ein neues Karussell
   trägt sein Attribut mit und ist damit automatisch dabei. */
function _epScrollMerken(wurzel){
  const merk={};
  (wurzel||document).querySelectorAll("[data-scrollkeep]").forEach(el=>{
    if(el.scrollLeft>0)merk[el.dataset.scrollkeep]=el.scrollLeft;
  });
  return merk;
}
function _epScrollZurueck(merk,wurzel){
  if(!merk)return;
  (wurzel||document).querySelectorAll("[data-scrollkeep]").forEach(el=>{
    const x=merk[el.dataset.scrollkeep];
    // scroll-snap würde eine sanfte Bewegung mitanimieren – hier soll es einfach dastehen
    if(x>0)el.scrollLeft=x;
  });
}
/* v666 PO: „Wenn ich bei den kommenden Terminen auf den Daumen klicke, dann rutscht das Bild ein
   Stück runter und ich muss wieder hoch scrollen." Nach dem Neuaufbau füllen sich die Karten
   darüber (Wetter, Betreuung, Helfer …) erst nach und nach und schieben alles darunter weg.
   Das Termin-Karussell bleibt deshalb dort stehen, wo es beim Antippen war – solange die
   Karten nachladen, höchstens drei Sekunden und nie gegen eine Bewegung des Nutzers. */
function _epScroller(el){
  for(let p=el&&el.parentElement;p;p=p.parentElement){
    const oy=getComputedStyle(p).overflowY;
    if((oy==="auto"||oy==="scroll")&&p.scrollHeight>p.clientHeight)return p;
  }
  return document.scrollingElement||document.documentElement;
}
function _epAnkerMerken(wurzel){
  const a=(wurzel||document).querySelector('[data-scrollkeep="termine"]'); if(!a)return null;
  const top=a.getBoundingClientRect().top;
  if(top<0||top>window.innerHeight)return null;   // nicht im Blick → nichts festzuhalten
  return {top};
}
function _epAnkerHalten(vor,wurzel){
  if(!vor)return;
  let aus=false; const stopp=()=>{aus=true;};
  const ausrichten=()=>{
    if(aus)return;
    const a=(wurzel||document).querySelector('[data-scrollkeep="termine"]'); if(!a)return;
    const d=a.getBoundingClientRect().top-vor.top;
    if(Math.abs(d)>1){ const sc=_epScroller(a); sc.scrollTop+=d; }
  };
  ausrichten();
  ["touchstart","wheel","keydown"].forEach(ev=>window.addEventListener(ev,stopp,{once:true,passive:true}));
  let ro=null;
  try{ ro=new ResizeObserver(ausrichten); ro.observe(wurzel||document.body); }catch(e){}
  setTimeout(()=>{ aus=true; try{ro&&ro.disconnect();}catch(e){} },3000);
}
/* PO: „Event fotos passt nicht zum training vom wording her. ist ja kein Event."
   Stimmt – „Event" war der Name der Technik (event_helfer, Galerie am Termin), nicht der
   Sache. Der Knopf heißt jetzt, was er zeigt. */
function fotoLabel(typ){
  return {training:"Trainings-Fotos",spiel:"Spiel-Fotos",turnier:"Turnier-Fotos"}[typ]||"Event-Fotos";
}
/* v685/v686 – Aus dem Wisch-Karussell wird eine ruhige Liste. Die Zu-/Absage-Knöpfe standen auf
   dem Dashboard dreimal für dieselben Termine (Nächster Termin, Rückmeldung fehlt, Karussell),
   und was rechts aus dem Bild ragte, sah niemand. Jetzt: je Termin eine Zeile mit dem Stand je
   Kind in Worten und Zeichen – ein Tipp öffnet die Details, dort wird geantwortet. Geantwortet
   wird oben (Nächster Termin, Rückmeldung fehlt), hier wird nur nachgesehen. */
/* v785 · „Diese Woche“ – ein Streifen mit den nächsten sieben Tagen (Charles 04.11.: „Alles außer die offenen Punkte umsetzen“).
   Je Tag mit Termin eine Kachel: Wochentag, Datum, Symbol des Termins und der Antwortstand aller Kinder als Zeichen UND Wort
   (✓ zugesagt · ! offen · ✕ Absage · – fällt aus, seit v859) – Farbe ist nie allein Bedeutungsträger. Tippen öffnet das Termin-Fenster.
   Er erscheint nur, wenn mindestens zwei Termine in der Woche liegen; bei einem steht er ohnehin groß oben. */
function elternWochenleisteHtml(rows,kids,rsvpAll){
  const tage=[], heute=new Date(); heute.setHours(0,0,0,0);
  for(let i=0;i<7;i++){const d=new Date(heute.getTime()+i*864e5); tage.push(d);}
  const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const inWoche=(rows||[]).filter(t=>t.datum>=iso(tage[0])&&t.datum<=iso(tage[6]));
  if(inWoche.length<2)return "";
  rsvpAll=rsvpAll||{};
  const WT=["So","Mo","Di","Mi","Do","Fr","Sa"];
  const zellen=tage.map(d=>_elWocheZelle(d,inWoche,kids,rsvpAll)).join("");
  return `<div id="eltern-woche" style="background:#fff;border-radius:14px;padding:14px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.05)">
    <div style="font-weight:800;font-size:var(--s-karte);margin-bottom:8px">🗓️ Diese Woche</div>
    <div style="display:flex;gap:4px">${zellen}</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:8px"><span style="white-space:nowrap">✓ zugesagt ·</span> <span style="white-space:nowrap">! Rückmeldung offen ·</span> <span style="white-space:nowrap">✕ nicht dabei ·</span> <span style="white-space:nowrap">– fällt aus</span></div>
  </div>`;
}
/* v811: eine Tageszelle des Streifens – gemeinsam für „Diese Woche“ (v785) und die Wochen zum Wischen */
function _elWocheZelle(d,inWoche,kids,rsvpAll){
  const WT=["So","Mo","Di","Mi","Do","Fr","Sa"];
  const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  rsvpAll=rsvpAll||{};
    const ts=inWoche.filter(t=>t.datum===iso(d));
    const kopf=`<span style="display:block;font-size:var(--s-klein);font-weight:700;color:var(--text2)">${WT[d.getDay()]}</span><span style="display:block;font-size:var(--s-text);font-weight:800">${d.getDate()}</span>`;
    if(!ts.length)return `<div style="flex:.55 1 0;min-width:0;text-align:center;padding:8px 0;opacity:.6">${kopf}<span aria-hidden="true" style="display:block;font-size:var(--s-text);color:var(--text3)">·</span></div>`;
    /* v830: Mehrere Termine am Tag (seit v827 erlaubt) zeigt die Kachel alle – ein Symbol samt Antwortzeichen je Termin;
       vorher stand nur der erste da (Charles 10.11.: „nur das Kinder-Eltern-Turnier, nicht die Weihnachtsfeier“).
       Bei einem Termin öffnet der Tipp ihn, bei mehreren eine Auswahl. Weihnachtsfeier 🎄 und Kinder-Eltern-Turnier ⚽
       tragen eigene Symbole, weil beide „Event“ sind und sonst gleich aussähen. */
    const status=t=>{
      if(_elAbgesagt(t))return {zeichen:"–",wort:"fällt aus"};   // v859 (3.13): eigenes Zeichen, „✕“ heißt nur noch „nicht dabei“
      const rr=rsvpAll[t.id]||{}, st=(kids||[]).map(k=>rr[k.spieler_id]||null);
      if(elternGiltZugesagt(t)&&st.every(x=>!x||x==="zugesagt"))return {zeichen:"✓",wort:st.some(x=>!x)?EL_GILT_TEXT:"zugesagt"};   // v838
      if(st.some(x=>!x))return {zeichen:"!",wort:"Rückmeldung offen"};
      if(st.every(x=>x==="zugesagt"))return {zeichen:"✓",wort:"zugesagt"};
      return {zeichen:"✕",wort:"nicht dabei"};
    };
    const symbol=t=>{
      if(t.typ==="event"&&typeof feierFuerTermin==="function"&&feierFuerTermin(t))return "🎄";
      if(t.typ==="event"&&t.eltern_turnier)return "⚽";
      return ((typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅"}).icon;
    };
    const farbeVon=z=>z==="!"?"#b45309":(z==="✓"?"#047857":"var(--text2)");
    const einzeln=ts.slice().sort((x,y)=>String(x.uhrzeit||"").localeCompare(String(y.uhrzeit||"")));
    const info=einzeln.map(t=>({t,s:status(t),ic:symbol(t)}));
    (window._elTagListe=window._elTagListe||{})[iso(d)]=info.map(x=>({id:x.t.id,ic:x.ic,titel:x.t.titel||x.t.gegner||"Termin",uhr:(x.t.uhrzeit||"").slice(0,5),zeichen:x.s.zeichen,wort:x.s.wort}));
    /* v861 (3.13): Tage mit Termin bekommen den Platz der leeren Tage – vorher war jede Kachel auf 360 px nur 39 px breit,
       unter der Mindestgröße für Knöpfe. Leere Tage zeigen nur einen Punkt und dürfen schmal sein. */
    const stil="flex:1.6 1 0;min-width:44px;min-height:64px;text-align:center;padding:6px 0;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:var(--text);font-family:inherit;cursor:pointer";
    const tag=`${WT[d.getDay()]} ${d.getDate()}.`;
    if(info.length===1){
      const x=info[0];
      return `<button type="button" onclick="terminDetailOpen(${x.t.id})" aria-label="${tag}, ${esc(x.t.titel||x.t.gegner||"Termin")}, ${x.s.wort}" style="${stil}">${kopf}<span aria-hidden="true" style="display:block;font-size:var(--s-text);line-height:1.3">${x.ic}</span><span style="display:block;font-size:var(--s-klein);font-weight:800;color:${farbeVon(x.s.zeichen)}">${x.s.zeichen}</span></button>`;
    }
    const zeilen=info.map(x=>`<span aria-hidden="true" style="display:flex;justify-content:center;align-items:center;gap:2px;line-height:1.3"><span style="font-size:var(--s-text)">${x.ic}</span><span style="font-size:var(--s-klein);font-weight:800;color:${farbeVon(x.s.zeichen)}">${x.s.zeichen}</span></span>`).join("");
    return `<button type="button" onclick="elternTagWahl('${iso(d)}')" aria-label="${tag}, ${info.length} Termine: ${info.map(x=>esc(x.t.titel||x.t.gegner||"Termin")+" "+x.s.wort).join("; ")}" style="${stil}">${kopf}${zeilen}</button>`;
  }
/* v830: Auswahl, wenn an einem Tag mehrere Termine stehen – je Termin eine Zeile mit Zeit, Titel und Antwortstand in Worten */
function elternTagWahl(datum){
  const liste=((window._elTagListe||{})[datum])||[];
  if(liste.length===1){ terminDetailOpen(liste[0].id); return; }
  document.getElementById("tag-wahl")?.remove();
  const m=document.createElement("div");
  m.id="tag-wahl"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Termine an diesem Tag");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10030;display:flex;align-items:flex-end;justify-content:center";
  m.onclick=e=>{ if(e.target===m)m.remove(); };
  const d=new Date(datum+"T00:00:00");
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);width:100%;max-width:460px;border-radius:16px 16px 0 0;padding:16px 16px 24px;box-sizing:border-box">
    <div style="font-weight:800;font-size:var(--s-teil);margin-bottom:8px">${d.toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long"})}</div>
    ${liste.map(x=>`<button type="button" onclick="document.getElementById('tag-wahl')?.remove();terminDetailOpen(${Number(x.id)})" class="btn btn-zeile" style="min-height:56px;margin-top:8px"><span aria-hidden="true" style="font-size:var(--s-teil)">${x.ic}</span><span style="flex:1;min-width:0;overflow-wrap:anywhere"><b>${esc(x.titel)}</b>${x.uhr?" · "+esc(x.uhr)+" Uhr":""}<br><span style="color:var(--text2)">${x.zeichen} ${esc(x.wort)}</span></span></button>`).join("")}
    <button type="button" onclick="document.getElementById('tag-wahl')?.remove()" class="btn" style="width:100%;justify-content:center;margin-top:12px">Schließen</button>
  </div>`;
  document.body.appendChild(m);
}
/* v811 · Termine als Kacheln, Liste oder beides (Charles 08.11.2026: Der Streifen zeigte dieselben Termine wie die Liste darunter
   und ließ sich nicht weiterschieben). Kacheln = Wochenstreifen zum Wischen, so weit Termine geladen sind (höchstens fünf Wochen),
   Liste = „Danach“, Beides = beides untereinander. Die Wahl merkt sich das Gerät (localStorage „adler_termin_ansicht“),
   Standard Kacheln. „Alle Termine der Saison“ steht in jeder Ansicht. */
const TERMIN_ANSICHTEN=[["kacheln","▦ Kacheln"],["liste","☰ Liste"],["beides","Beides"]];
let _elTermDaten=null;
function elternTerminAnsicht(){
  try{const a=localStorage.getItem("adler_termin_ansicht"); if(TERMIN_ANSICHTEN.some(x=>x[0]===a))return a;}catch(e){}
  return "kacheln";
}
function elternTerminAnsichtSetzen(a){
  try{localStorage.setItem("adler_termin_ansicht",a);}catch(e){}
  const el=document.getElementById("eltern-termine");
  if(!el||!_elTermDaten)return;
  const box=document.createElement("div"); box.innerHTML=elternTermineHtml.apply(null,_elTermDaten);
  if(box.firstElementChild) el.replaceWith(box.firstElementChild);
  const b=document.querySelector('#eltern-termine-ansicht [aria-pressed="true"]'); if(b)b.focus();
  _elWocheNav();
}
function elternWochenStreifenHtml(rows,kids,rsvpAll){
  const heute=new Date(); heute.setHours(0,0,0,0);
  const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const kommend=(rows||[]).filter(t=>t.datum>=iso(heute));
  if(!kommend.length)return "";
  const letzt=kommend.reduce((m,t)=>t.datum>m?t.datum:m,kommend[0].datum);
  const tageBis=Math.round((new Date(letzt+"T00:00:00")-heute)/864e5)+1;
  const wochen=Math.min(5,Math.max(1,Math.ceil(tageBis/7)));
  const kurz=d=>d.getDate()+"."+(d.getMonth()+1)+".";
  const seiten=[];
  for(let w=0;w<wochen;w++){
    const tage=[]; for(let i=0;i<7;i++)tage.push(new Date(heute.getTime()+(w*7+i)*864e5));
    const inWoche=kommend.filter(t=>t.datum>=iso(tage[0])&&t.datum<=iso(tage[6]));
    const titel=(w===0?"Diese Woche":w===1?"Nächste Woche":"In "+w+" Wochen")+" · "+kurz(tage[0])+"–"+kurz(tage[6]);
    seiten.push(`<div role="group" aria-label="${titel}" style="flex:0 0 100%;min-width:0;scroll-snap-align:start">
      <div style="font-weight:800;font-size:var(--s-karte);margin-bottom:8px">🗓️ ${titel}</div>
      <div style="display:flex;gap:4px">${tage.map(d=>_elWocheZelle(d,inWoche,kids,rsvpAll)).join("")}</div>
    </div>`);
  }
  const pfeil=(r,z,l)=>`<button type="button" id="eltern-woche-${r<0?"zurueck":"weiter"}" onclick="elternWocheBlaettern(${r})" aria-label="${l}"${r<0?" disabled":""} class="btn btn-sm" style="${r<0?"opacity:.45;":""}flex:none;min-width:44px;justify-content:center;font-size:var(--s-teil)">${z}</button>`;
  const nav=wochen>1?`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px">
      ${pfeil(-1,"‹","Woche zurück")}<span id="eltern-woche-pos" aria-live="polite" style="font-size:var(--s-klein);color:var(--text2)">Woche 1 von ${wochen} · wischen oder Pfeil</span>${pfeil(1,"›","Nächste Woche")}
    </div>`:"";
  return `<div id="eltern-woche" style="background:#fff;border-radius:14px;padding:14px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.05)">
    <div id="eltern-woche-band" onscroll="_elWocheNav()" style="display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain">${seiten.join("")}</div>
    ${nav}
    <div style="font-size:var(--s-klein);color:var(--text2);margin-top:8px"><span style="white-space:nowrap">✓ zugesagt ·</span> <span style="white-space:nowrap">! Rückmeldung offen ·</span> <span style="white-space:nowrap">✕ nicht dabei ·</span> <span style="white-space:nowrap">– fällt aus</span></div>
  </div>`;
}
function elternWocheBlaettern(r){
  const b=document.getElementById("eltern-woche-band"); if(!b)return;
  const ruhig=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ziel=Math.max(0,Math.round(b.scrollLeft/b.clientWidth)+r)*b.clientWidth;
  b.scrollTo({left:ziel,behavior:ruhig?"auto":"smooth"});
  setTimeout(_elWocheNav,ruhig?0:400);
}
function _elWocheNav(){
  const b=document.getElementById("eltern-woche-band"); if(!b||!b.clientWidth)return;
  const n=b.children.length, i=Math.min(n-1,Math.round(b.scrollLeft/b.clientWidth));
  const z=document.getElementById("eltern-woche-zurueck"), w=document.getElementById("eltern-woche-weiter"), p=document.getElementById("eltern-woche-pos");
  if(z){z.disabled=i<=0; z.style.opacity=i<=0?".45":"1";}
  if(w){w.disabled=i>=n-1; w.style.opacity=i>=n-1?".45":"1";}
  if(p)p.textContent="Woche "+(i+1)+" von "+n+(i===0?" · wischen oder Pfeil":"");
}
function elternTermineHtml(rows,kids,rsvpAll,ohneId){
  _elTermDaten=[rows,kids,rsvpAll,ohneId];
  // wie bisher (v718): steht nur der Termin von oben an, gibt es keinen eigenen Bereich „Termine“
  if(!(rows||[]).some(t=>Number(t.id)!==Number(ohneId)))return "";
  const a=elternTerminAnsicht();
  const streifen=a!=="liste"?elternWochenStreifenHtml(rows,kids,rsvpAll):"";
  const liste=a!=="kacheln"?elternTermineCarouselHtml(rows,kids,rsvpAll,ohneId,true):"";
  const knopf=TERMIN_ANSICHTEN.map(([k,l])=>`<button type="button" aria-pressed="${a===k}" onclick="elternTerminAnsichtSetzen('${k}')" style="min-height:44px;padding:0 10px;border:0;${k!=="kacheln"?"border-left:1px solid #1e3a8a;":""}background:${a===k?"#1e3a8a":"#fff"};color:${a===k?"#fff":"#1e3a8a"};font-family:inherit;font-size:var(--s-klein);font-weight:800;cursor:pointer;white-space:nowrap">${l}</button>`).join("");
  return `<div id="eltern-termine">
    <div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:20px 4px 8px">
      <div style="flex:1;font-size:var(--s-karte);font-weight:900;color:var(--text)">📅 Termine</div>
      <div id="eltern-termine-ansicht" role="group" aria-label="Termine anzeigen als" style="display:flex;border:1.5px solid #1e3a8a;border-radius:10px;overflow:hidden">${knopf}</div>
    </div>
    ${streifen}${liste}
    <button type="button" id="danach-alle" onclick="elternTermineOpen()" class="btn" style="width:100%;justify-content:center;margin:0 0 12px">Alle Termine der Saison ›</button>
  </div>`;
}
function elternTermineCarouselHtml(rows,kids,rsvpAll,ohneId,ohneKnopf){
  const bis=new Date(Date.now()+14*864e5).toISOString().slice(0,10);
  rsvpAll=rsvpAll||{};
  // was unter „Rückmeldung fehlt“ steht (14 Tage, ein Kind ohne Rückmeldung), steht hier nicht noch einmal
  const offenOben=t=>t.datum<=bis&&!_elAbgesagt(t)&&(kids||[]).some(k=>!((rsvpAll[t.id]||{})[k.spieler_id]));
  const liste=(rows||[]).filter(t=>Number(t.id)!==Number(ohneId)&&!offenOben(t)).slice(0,4);
  if(!liste.length)return "";
  rsvpAll=rsvpAll||{};
  const zeilen=liste.map(t=>{
    const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ,col:"#1e3a8a"};
    const d=new Date(t.datum+"T00:00:00");
    const wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
    // v729: „Treffen 09:45 · bis ca. 11:30“ bzw. „17:00–18:30 Uhr“
    const zeit=t.treffzeit?("Treffen "+String(t.treffzeit).slice(0,5)+(elternEnde(t)?" · bis "+elternEnde(t):"")):elternZeitKurz(t);
    const rr=rsvpAll[t.id]||{};
    const stand=_elAbgesagt(t)?(typeof terminAbsageChip==="function"?terminAbsageChip(t):"🔴 Fällt aus"):(kids||[]).map(k=>{
      const kd=k.kader||{}, st=rr[k.spieler_id]||null, c=st&&EP_RSVP[st];
      const ruhig=!c&&elternGiltZugesagt(t);
      const txt=c?`${c.emo} ${c.lbl}`:ruhig?"✓ "+EL_GILT_TEXT:"❗ offen";
      return `<span style="display:inline-block;font-size:var(--s-klein);font-weight:800;color:${c||ruhig?"var(--text2)":"#b45309"};margin-right:8px">${(kids||[]).length>1?esc(kd.name||"Kind")+": ":""}${txt}</span>`;
    }).join("");
    return `<button type="button" class="btn btn-zeile" onclick="terminDetailOpen(${t.id})" style="min-height:56px;margin-top:8px">
      <span style="font-size:var(--s-teil);line-height:1" aria-hidden="true">${m.icon}</span>
      <span style="flex:1;min-width:0">
        <span style="display:block;font-size:var(--s-text);font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.titel||t.gegner||m.label)}</span>
        <span style="display:block;font-size:var(--s-klein);color:#475569">${wtag} ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})}${zeit?" · "+zeit:""}</span>
        ${typeof taChip==="function"?taChip(t.id):""}
        <span style="display:block;margin-top:2px">${stand}</span>
      </span>
      <span style="font-size:var(--s-teil);color:#64748b" aria-hidden="true">›</span>
    </button>`;
  }).join("");
  return `<div style="background:#fff;border-radius:14px;padding:14px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.05)">
    <div style="font-weight:800;font-size:var(--s-karte)">📅 Danach</div>
    ${zeilen}
    ${ohneKnopf?"":`<button type="button" id="danach-alle" onclick="elternTermineOpen()" class="btn" style="width:100%;justify-content:center;margin-top:10px">Alle Termine der Saison ›</button>`}
  </div>`;
}

/* Großes Termin-Fenster (Eltern): alle Infos zu einem Termin – Adresse, Spielform,
   Rückmeldung je Kind, Betreuung (Training), Büdchen-Einteilung (Heimspiel),
   Nominierungsstatus, Wetter. Aktionen zeichnen das Fenster frisch (terminDetailOpen). */
// Adresse fürs Eltern-Detailfenster: echte Adresse als Karten-Link; beim Heimspiel ohne
// Eintrag die Vereinsadresse; beim Auswärtsspiel ohne Eintrag ein klarer Hinweis.
function tdAdresse(t){
  if(t.ort)return mapsAnchor(t.ort,null,true);
  if(t.heim===true)return mapsAnchor(VEREIN_ADRESSE,null,true);
  if((t.typ==="spiel"||t.typ==="turnier")&&t.heim===false)return '<span style="color:#b45309">folgt – bitte beim Trainer erfragen</span>';
  return "";
}
/* v726 · Anfahrt auf der Karte „Nächster Termin“ (nur auswärts): Strecke und Fahrzeit ab dem Platz
   in Dellbrück (am Termin abgelegt, siehe anfahrtNachziehen in md-gegner.js), daraus die späteste
   Abfahrt (Treffzeit bzw. Anstoß minus Fahrzeit minus 5 Minuten, auf 5 Minuten abgerundet), und
   „Route starten“ – die Karten-App rechnet vom eigenen Standort mit Verkehr. */
/* v729 (PO 03.10.): „In der Eltern-App soll bei Spieltagen zu Hause oder auswärts auch immer das Ende
   angezeigt werden“ – Kachel: „und auch beim Training die Endzeiten anzeigen“. uhrzeit_ende ist bei
   Spielen Pflicht und bei Trainings gepflegt. Spieltage enden selten auf die Minute („ca.“), Trainings
   schon. Eine Stelle für alle Ansichten, damit die Schreibweise überall gleich bleibt. */
/* v1048 · Schlanke Termin-Kachel (Charles 20.12.2026, Entwurf freigegeben) */
function elternBandZeit(t){
  const tz=t&&t.treffzeit?String(t.treffzeit).slice(0,5):"", beg=t&&t.uhrzeit?String(t.uhrzeit).slice(0,5):"";
  const spiel=t&&(t.typ==="spiel"||t.typ==="turnier");
  if(tz&&beg)return `Treffen ${tz} · ${spiel?"Anstoß":"Beginn"} ${beg}`;
  return beg||(tz?"Treffen "+tz:"");
}
function _elternFahrt(t){
  if(!t||t.heim!==false||!(t.typ==="spiel"||t.typ==="turnier")||!t.ort)return null;
  const km=Number(t.anfahrt_km), min=Number(t.anfahrt_min);
  if(!(km>0&&min>0&&t.anfahrt_ort===t.ort))return {min:0,ab:""};
  let ab=""; const m=String(t.treffzeit||t.uhrzeit||"").match(/^(\d{1,2}):(\d{2})/);
  if(m){ let x=(+m[1])*60+(+m[2])-min-5; x=Math.floor(x/5)*5; if(x>0)ab=`${Math.floor(x/60)}:${String(x%60).padStart(2,"0")}`; }
  return {min,ab};
}
function elternOrtZeileHtml(t){
  const e=elternEnde(t), f=_elternFahrt(t);
  const teile=[];
  if(t.ort)teile.push(mapsAnchor(t.ort));   // mapsAnchor bringt das 📍 selbst mit
  if(t.platz)teile.push(`🏟️ ${esc(t.platz)}`);
  if(e&&(t.typ==="spiel"||t.typ==="turnier"))teile.push(`bis ${esc(e)} Uhr`);
  else if(e)teile.push(`${esc(String(t.uhrzeit||"").slice(0,5))}–${esc(e)} Uhr`);
  const fahrt=f&&f.min?`<div class="el-fahrt" style="margin-top:2px">🚗 ${f.min} Min.${f.ab?` · <b>los spätestens ${f.ab} Uhr</b>`:""}</div>`:"";
  if(!teile.length&&!fahrt)return "";
  return `<div class="el-ort" style="font-size:var(--s-text);color:#334155;margin-top:8px;line-height:1.45">${teile.join(" · ")}${fahrt}</div>`;
}
function elternWegKnoepfeHtml(t){
  const f=_elternFahrt(t);
  const route=f?`<a class="btn el-route" href="${(typeof mapsRouteUrl==="function"?mapsRouteUrl:mapsUrl)(t.ort)}" target="_blank" rel="noopener noreferrer" style="flex:1;min-width:140px;min-height:44px;justify-content:center;gap:6px;border:1.5px solid #1e3a8a;background:#eff6ff;color:#1e3a8a;font-weight:800;text-decoration:none">🧭 Route starten</a>`:"";
  const anh=typeof taChip==="function"?taChip(t.id,true):"";
  if(!route&&!anh)return "";
  return `<div class="el-weg" style="display:flex;gap:8px;flex-wrap:wrap;align-items:stretch;margin-top:8px">${route}${anh?`<div style="flex:1;min-width:140px;display:flex">${anh.replace("margin-top:4px","margin-top:0;flex:1;justify-content:center")}</div>`:""}</div>`;
}
function elternMehrHtml(t){
  const kal=elternKalenderKnopf(t), f=_elternFahrt(t);
  const quelle=f&&f.min?`<div style="font-size:var(--s-klein);color:var(--text3);margin-top:8px">Fahrzeit ohne Verkehr ab Platz Dellbrück · Strecke: OSRM · © OpenStreetMap-Mitwirkende</div>`:"";
  if(!kal&&!quelle)return "";
  return `<details class="el-mehr" style="margin-top:12px;border-top:1px solid #e2e8f0;padding-top:4px"><summary style="min-height:44px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;font-size:var(--s-text);font-weight:800;color:#1e3a8a;list-style:none">Mehr: Kalender${quelle?", Strecke":""}<span aria-hidden="true">▾</span></summary>${kal}${quelle}</details>`;
}
function elternEnde(t){
  const e=t&&t.uhrzeit_ende?String(t.uhrzeit_ende).slice(0,5):"";
  return e?(((t.typ==="spiel"||t.typ==="turnier")?"ca. ":"")+e):"";
}
// „🕒 Treffen 09:45 · Anstoß 10:15 · Ende ca. 11:30 Uhr“ bzw. „17:00–18:30 Uhr“
function elternZeitZeile(t){
  const tz=t.treffzeit?String(t.treffzeit).slice(0,5):"", beg=t.uhrzeit?String(t.uhrzeit).slice(0,5):"", e=elternEnde(t);
  const spiel=t.typ==="spiel"||t.typ==="turnier";
  if(beg&&tz)return `🕒 Treffen ${tz} · ${spiel?"Anstoß":"Beginn"} ${beg}${e?" · Ende "+e:""} Uhr`;
  if(beg)return spiel?`${beg}${e?" · Ende "+e:""} Uhr`:`${beg}${e?"–"+e:""} Uhr`;
  return tz?`🕒 Treffen ${tz}`:"";
}
// kurz für Listen: „10:15–11:30 Uhr“
function elternZeitKurz(t){
  const beg=t.uhrzeit?String(t.uhrzeit).slice(0,5):"", e=t.uhrzeit_ende?String(t.uhrzeit_ende).slice(0,5):"";
  return beg?`${beg}${e?"–"+e:""} Uhr`:"";
}
function elternAnfahrtHtml(t){
  if(!t||t.heim!==false||!(t.typ==="spiel"||t.typ==="turnier")||!t.ort)return "";
  const km=Number(t.anfahrt_km), min=Number(t.anfahrt_min);
  let zeile="";
  if(km>0&&min>0&&t.anfahrt_ort===t.ort){
    let ab="";
    const m=String(t.treffzeit||t.uhrzeit||"").match(/^(\d{1,2}):(\d{2})/);
    if(m){ let x=(+m[1])*60+(+m[2])-min-5; x=Math.floor(x/5)*5;
      if(x>0)ab=` · Abfahrt spätestens <b>${Math.floor(x/60)}:${String(x%60).padStart(2,"0")} Uhr</b>`; }
    const kmTxt=String(km<10?km.toFixed(1):Math.round(km)).replace(".",",");
    zeile=`<div style="font-size:var(--s-text);color:var(--text2);margin-top:6px">🚗 ca. ${kmTxt} km · ${min} Min. ab Platz Dellbrück (ohne Verkehr)${ab}</div>
      <div style="font-size:var(--s-klein);color:var(--text3);margin-top:1px">Strecke: OSRM · © OpenStreetMap-Mitwirkende</div>`;
  }
  return zeile+`<a href="${(typeof mapsRouteUrl==="function"?mapsRouteUrl:mapsUrl)(t.ort)}" target="_blank" rel="noopener noreferrer" style="display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:44px;margin-top:8px;border:1.5px solid #1e3a8a;border-radius:10px;background:#eef2ff;color:#1e3a8a;font-family:inherit;font-size:var(--s-text);font-weight:800;text-decoration:none">🧭 Route starten <span style="font-weight:600">(mit Verkehr)</span></a>`;
}
async function terminDetailOpen(id){
  tkDetailsAlleZu();   // v950: die td-…-Felder gibt es nur einmal – eine offene Karte im Karussell klappt zu
  const t=(ELTERN_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(!t){toast("Termin nicht gefunden","err");return;}
  const kids=window._elternKids||[];
  const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ,col:"#1e3a8a"};
  const d=new Date(t.datum+"T00:00:00");
  const wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
  const zeit=t.uhrzeit?elternZeitZeile(t):""; // v729: mit Ende
  const istSpiel=(t.typ==="spiel"||t.typ==="turnier");
  const kidIds=kids.map(k=>k.spieler_id);
  let rsvp={};
  try{const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${t.id}&spieler_id=in.(${kidIds.join(",")})&select=spieler_id,status`,{headers:sbAuthHeaders()});if(r.ok)(await r.json()).forEach(x=>rsvp[x.spieler_id]=x.status);}catch(e){}
  document.getElementById("td-modal")?.remove();
  const modal=document.createElement("div");
  modal.id="td-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Termin-Details");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10040;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const c=document.createElement("div");
  c.style.cssText="background:var(--surface);color:var(--text);max-width:460px;width:100%;margin:auto;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  const faelltAus=_elAbgesagt(t);   // v741
  const rsvpRows=faelltAus?`<div style="font-size:var(--s-text);color:var(--red);font-weight:700;margin-top:4px">Der Termin fällt aus – eine Rückmeldung braucht es nicht.</div>`:kids.map(k=>{
    const kd=k.kader||{}, st=rsvp[k.spieler_id]||null;
    const btns=Object.keys(EP_RSVP).map(s=>{const on=st===s,cc=EP_RSVP[s];
      const act=on?`tdRsvp(${t.id},${k.spieler_id},null)`:`tdRsvp(${t.id},${k.spieler_id},'${s}')`;
      return elternAntwortKnopf({s,on,act,name:kd.name});
    }).join("");
    return `<div style="margin-top:8px"><div style="font-size:var(--s-text);font-weight:700;margin-bottom:4px">${esc(kd.name||"Kind")}</div><div style="display:flex;gap:6px">${btns}</div></div>`;
  }).join("");
  c.innerHTML=`
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:2px">
      <div style="font-size:var(--s-teil);font-weight:800;min-width:0">${m.icon} ${esc(t.titel||t.gegner||m.label)}</div>
      <button class="btn btn-sm" aria-label="Schließen" onclick="document.getElementById('td-modal').remove()" style="flex:none;min-width:44px;justify-content:center;font-size:var(--s-karte)">×</button>
    </div>
    <div style="font-size:var(--s-text);color:var(--text3);margin-bottom:10px">${d.toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long",year:"numeric"})}${zeit?" · "+zeit:""}</div>
    ${tdDetailOben(t)}
    <div style="border-top:var(--border);margin-top:12px;padding-top:10px">
      <div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px">✅ Rückmeldung</div>
      ${rsvpRows||'<div style="font-size:var(--s-text);color:var(--text3)">Kein Kind zugeordnet.</div>'}
    </div>
    ${tdDetailUnten(t)}
    <button class="btn" onclick="document.getElementById('td-modal').remove()" style="width:100%;justify-content:center;margin-top:8px">Schließen</button>`;
  modal.appendChild(c);document.body.appendChild(modal);
  window._tdTermin=t; // fürs Nachladen der Mitbringliste nach dem Eintragen
  if(typeof mfFuellen==="function")mfFuellen();   // v1001: Mitfahr-Zeile im Termin-Fenster
  tdDetailLaden(t,kids);
}
/* v950 · Charles 22.11.: „In der Kachel-Karussellansicht sollen die weiteren Termine auch mit allen Details in der Kachel angezeigt
   werden wie die vom aktuellen Termin. Kann auch eingeklappt sein, muss sich dann aber direkt aufklappen und keine neue Kachel laden.“
   Die Teile des Termin-Fensters sind deshalb eigene Bausteine: tdDetailOben (Wetter, Ort, Platz, Spielform, Anhänge, Spielplan),
   tdDetailUnten (Mitbringen, Vorbericht, Nominierung, Betreuung, Büdchen, Helfer, Mitbringliste, Fotos) und tdDetailLaden. Das
   Fenster und die aufgeklappte Karte im Karussell nutzen dieselben – es gibt also nur eine Fassung. Die Lader schreiben in die
   festen td-…-Felder; deshalb ist immer nur eine Stelle offen (Karte oder Fenster). */
function _tdIstSpiel(t){ return t&&(t.typ==="spiel"||t.typ==="turnier"); }
/* v1000 · Charles 04.12. (Bildschirmfoto): in der aufgeklappten Karussellkarte standen Adresse und Route doppelt – der Kopf der Karte
   zeigt die Adresse schon als Link und auswärts „Route starten“. Mit imKarussell entfallen dort die Zeile „Adresse“ (wenn ein Ort da ist),
   der Routen-Knopf (wenn die Karte schon einen hat) und der Spielplan-Knopf (steht schon auf der Karte). Das Termin-Fenster bleibt vollständig. */
function tdDetailOben(t,opt){
  const istSpiel=_tdIstSpiel(t), faelltAus=_elAbgesagt(t), imK=!!(opt&&opt.imKarussell);
  const karteHatRoute=imK&&typeof elternAnfahrtHtml==="function"&&!!elternAnfahrtHtml(t);
  const infoRow=(icon,label,val)=> val?`<div style="display:flex;gap:8px;font-size:var(--s-text);padding:4px 0"><span style="width:20px">${icon}</span><span style="color:var(--text3);min-width:72px">${label}</span><span style="flex:1;font-weight:600;min-width:0">${val}</span></div>`:"";
  // Rohwerte aus dem Termin ("funino"/"4+1"/"5+1") sagen Eltern nichts - deshalb ausschreiben.
  const SF_KLARTEXT={funino:"FUNiño (3 gegen 3 auf 4 Minitore, ohne Torwart)","3+1":"3+1 (drei Feldspieler + Torwart)","4+1":"4+1 (vier Feldspieler + Torwart)","5+1":"5+1 (fünf Feldspieler + Torwart)"};
  /* v708: mehrere Formen (auswärts bietet der Gastgeber oft zwei an) – je Form eine Zeile. */
  const sfL=sfListe(t.spielform).map(x=>SF_KLARTEXT[x.toLowerCase()]||x);
  const spielformLbl = (istSpiel&&sfL.length)?`${sfL.map(esc).join("<br>")}${t.spieldauer_min?`<br>${t.halbzeiten||1}× ${t.spieldauer_min} Min`:""}`:"";
  return `
    <div id="td-wetter" style="margin-bottom:6px"></div>
    ${istSpiel?infoRow(t.heim===true?"🏠":t.heim===false?"✈️":"❓","Spielort", t.heim===true?"Heimspiel":t.heim===false?"Auswärtsspiel":'<span style="color:var(--amber)">Heim/Auswärts trägt der Trainer noch nach</span>'):""}
    ${imK&&t.ort?"":infoRow("📍","Adresse", tdAdresse(t))}
    ${(t.ort||t.heim===true)&&!karteHatRoute?routeBtn(t.ort||VEREIN_ADRESSE,{block:true}):""}
    ${imK?"":typeof mfZeileHtml==="function"?mfZeileHtml(t):""}
    ${infoRow("🏟️","Platz", t.platz?esc(t.platz):"")}
    ${infoRow("⚽","Spielform", spielformLbl)}
    <div id="td-tee"></div><!-- v1028: Tee-Staffel weit oben im Termin (Becher kommen mit der Kanne) -->
    ${faelltAus&&typeof elternPlatzHinweisHtml==="function"?elternPlatzHinweisHtml(t):""}
    <div id="td-anhang"></div><div id="td-video"></div>
    ${imK?"":tdAushangHtml(t)}
    <div id="td-spielplan"></div>
    ${imK?"":elternKalenderKnopf(t)}<!-- v1006 -->
`;
}
/* v1000 · Charles 04.12.: „Ich habe den Anhang mit dem Spielplan hochgeladen. Den sehe ich in der Eltern-App aber nirgendwo.“ Der Spielplan
   aus dem Spieltag (termine.turnierplan_datei, Bucket termin_media; Link turnierplan_url) stand für Eltern nur in der großen ersten Karte
   am Turnier selbst. Jetzt auch auf jeder Karussellkarte und im Termin-Fenster – Öffnen über elternAushangOeffnen (md-kasse.js). */
function tdAushangHtml(t){
  if(!t||!(t.turnierplan_datei||t.turnierplan_url))return "";
  const st="display:flex;align-items:center;justify-content:center;gap:6px;flex:1;min-width:140px;min-height:46px;margin-top:8px;font-size:var(--s-text)";
  return `<div class="td-aushang" style="display:flex;gap:8px;flex-wrap:wrap">
    ${t.turnierplan_datei?`<button type="button" class="btn" onclick="if(typeof elternAushangOeffnen==='function')elternAushangOeffnen('${jsq(t.turnierplan_datei)}')" style="${st}">📄 Spielplan ansehen</button>`:""}
    ${t.turnierplan_url?`<a class="btn" href="${esc(t.turnierplan_url)}" target="_blank" rel="noopener noreferrer" style="${st};text-decoration:none">🔗 Turnierplan online</a>`:""}
  </div>`;
}
function tdDetailUnten(t){
  return `
    ${tdWasMussMit(t)}
    <div id="td-vorbericht"></div>
    <div id="td-nom"></div>
    <div id="td-betreuung"></div>
    <div id="td-buedchen"></div>
    <div id="td-helfer"></div>
    ${(t.typ==="event"&&t.eltern_turnier)?'<div id="td-mitspieler"></div>':""}
    ${(t.typ==="event"&&typeof feierFuerTermin==="function"&&feierFuerTermin(t))?'<div id="td-feier"></div>':""}
    ${t.typ==="event"?'<div id="td-mitbring"></div>':""}
    ${typeof tcSlotHtml==="function"?tcSlotHtml(t):""}<!-- v1049: Clips vom Spieltag -->
    ${t.datum>isoLokal()?"":`<button onclick="galerieOpen(${Number(t.id)},'${(t.titel||t.gegner||"").replace(/'/g,"")}')" class="btn" style="width:100%;justify-content:center;margin-top:14px">📸 ${fotoLabel(t.typ)} ansehen &amp; hochladen</button>`}
`;
}
function tdDetailLaden(t,kids){
  const istSpiel=_tdIstSpiel(t);
  if(istSpiel&&(t.gegner||t.titel))tdVorberichtLoad(t);
  if(t.datum){ if(elternHalle(t))elternHalleHinweis("td-wetter",t); else wetterInto("td-wetter",t.datum,t.ort,t.uhrzeit); }   // v1022
  if(typeof taEltern==="function")taEltern(t.id);   // v789: Anhänge am Termin (z. B. Spielplan der Gastgeber)
  if(typeof tvEltern==="function")tvEltern(t.id);   // v1016: Video zum Termin (md-termin-anhang.js, Welle 2)
  if(typeof tcEltern==="function")tcEltern(t);   // v1049: Clips vom Spieltag (md-termin-anhang.js, Welle 2)
  tdNomLoad(t,kids);
  if(t.typ==="training")tdBetreuungLoad(t,kids);
  if(istSpiel&&t.heim===true)tdBuedchenLoad(t);
  if(istSpiel&&t.heim===true)tdSpielplanLoad(t);   // v901: Spielplan des Heimturniers, wenn der Trainer ihn freigibt
  tdHelferLoad(t); // G4: Elternhelfer-Board (nur kommende Termine)
  teeKachelLoad(t,"td-tee");   // v1028: Tee-Staffel
  // „Wie war's" (Puls) lebt jetzt NUR im Zu-erledigen-Fenster (PO: der Termin wandert
  // nach der Endzeit ins Archiv, dort würde die Smiley-Frage niemand mehr finden).
  if(t.typ==="event"&&t.mitbringen)tdMitbringLoad(t); // Mitbringliste nur, wenn der Trainer sie eingeschaltet hat (v566)
  if(t.typ==="event"&&t.eltern_turnier)mitspielerLoad(t.id,"td-mitspieler"); // v825: Kinder-Eltern-Turnier
  if(document.getElementById("td-feier")&&typeof feierLoad==="function")feierLoad("td-feier",t); // v828: Mitbringliste (Welle 2, deshalb geprüft)
}
/* v901: Spielplan im Termin. Der Block selbst kommt aus md-turnierplan.js (htTerminBlockHtml, Welle 2 – geprüft).
   heimturnier ist öffentlich lesbar; gezeigt wird nur, wenn der Trainer „Spielplan im Termin“ eingeschaltet hat. */
/* v920 (Charles 20.11., Bild der Startseite): der Knopf stand nur im Termin-Fenster – in der Karte „Nächster
   Termin“, wo Eltern am Spieltag zuerst hinsehen, fehlte er. Ein Lader für beide Stellen, Ziel per id. */
async function tdSpielplanLoad(t,zielId){
  zielId=zielId||"td-spielplan";
  const box=document.getElementById(zielId); if(!box||!t||!t.datum)return;
  let row=null;
  try{ const r=await fetch(`${SB_URL}/rest/v1/heimturnier?datum=eq.${encodeURIComponent(t.datum)}&select=slug,name,datum,config,teams,plan&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)row=((await r.json())||[])[0]||null; }catch(e){}
  if(!row||!(row.config||{}).imTermin)return;
  for(let i=0;i<30&&typeof htTerminBlockHtml!=="function";i++)await new Promise(x=>setTimeout(x,100));   // Welle 2 kommt evtl. später
  if(!document.getElementById(zielId))return;
  box.innerHTML=(typeof htTerminBlockHtml==="function")?htTerminBlockHtml(row):"";
}
/* Mitbringliste im Termin-Detail: gleiche Liste wie im Zu-erledigen-Fenster, aber IMMER
   einsehbar und änderbar – auch nachdem die Familie schon etwas eingetragen hat. */
async function tdMitbringLoad(t){
  const box=document.getElementById("td-mitbring"); if(!box)return;
  const kids=window._elternKids||[];
  let items=[]; try{const map=await mitbringItems([t.id]);items=map[t.id]||[];}catch(e){}
  let uid=""; try{uid=sbUserId()||"";}catch(e){}
  const kidOpts=kids.map(k=>`<option value="${k.spieler_id}">${esc((k.kader&&k.kader.name)||"Kind")}</option>`).join("");
  const liste=items.length
    ? items.map(it=>`<div style="display:flex;align-items:center;gap:8px;font-size:var(--s-text);padding:5px 0;border-top:1px solid #f1f5f9">
        <span style="flex:1">🍽️ <b>${esc(it.was)}</b>${it.wer?` <span style="color:var(--text3)">· ${esc(it.wer)}</span>`:""}</span>
        ${(uid&&it.created_by===uid)?`<button onclick="mitbringDelete(${it.id})" aria-label="Eintrag löschen" class="btn btn-sm btn-d" style="flex:none;min-width:44px;justify-content:center">✕</button>`:""}
      </div>`).join("")
    : '<div style="font-size:var(--s-text);color:var(--text3);padding:4px 0">Noch nichts eingetragen – mach den Anfang! 🎉</div>';
  box.innerHTML=`<div style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px">
    <div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px">🎉 Mitbringliste</div>
    <div style="font-size:var(--s-klein);color:#64748b;margin-bottom:6px">Wer bringt was mit? (Salat, Kuchen, Getränke, Pavillon …)</div>
    ${liste}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
      <input id="mb-was-${t.id}" placeholder="Was bringst du mit?" style="flex:1;min-width:140px;min-height:44px;padding:9px;border:1.5px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text)" onkeydown="if(event.key==='Enter')mitbringAdd(${t.id})">
      ${kids.length>1?`<select id="mb-kid-${t.id}" style="min-height:44px;padding:9px;border:1.5px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);background:#fff">${kidOpts}</select>`:""}
      <button onclick="mitbringAdd(${t.id})" class="btn btn-sm">Eintragen</button>
    </div>
  </div>`;
}
/* v825 · Kinder-Eltern-Turnier (Charles 10.11.2026): „… sollen die Eltern eintragen, ob sie selbst mitspielen wollen, am
   besten per einfachem Klick. Und auch noch andere Personen eintragen können per Namen. … Diese Info dann mit einem netten
   Text im Termin in der Eltern-App anzeigen.“
   Ein Block für beide Stellen (Karte „Nächster Termin“ und Termin-Fenster): Text, Liste aller Mitspieler (alle Eltern
   sehen sie – Entscheidung vom 10.11.), ein Knopf „Ich spiele mit“ (nochmal tippen nimmt es zurück) und ein Feld für
   weitere Personen. Die Kinder werden wie bei jedem Termin über die Rückmeldung an- oder abgemeldet.
   Tabelle event_mitspieler: jeder trägt ein und löscht nur seine eigenen Zeilen; der Trainer darf alle entfernen. */
/* v995 (Charles 28.11., Bild freigegeben): Verhältnis zur Familie und das Kind der Familie, damit das Trainerteam das Turnier je
   Familie vorbereiten kann. Ohne die neuen Spalten (Migration v995 fehlt) lädt die Liste wie bisher. */
const MS_VERHAELTNIS=["Mutter","Vater","Partner(in)","Tochter","Sohn","Oma","Opa","Tante","Onkel","Freund(in)","Sonstige"];
let _msOhneV995=false;
async function mitspielerHolen(terminId){
  try{ const r=await fetch(`${SB_URL}/rest/v1/event_mitspieler?termin_id=eq.${Number(terminId)}&select=id,name,selbst,created_by${_msOhneV995?"":",verhaeltnis,kind_id"}&order=id.asc`,{headers:sbAuthHeaders()});
    if(r.ok)return (await r.json())||[];
    if(r.status===400&&!_msOhneV995){ _msOhneV995=true; return mitspielerHolen(terminId); } }catch(e){}
  return null;
}
function _msKindId(){ const k=(window._elternKids||[])[0]; return k?Number(k.spieler_id)||null:null; }
async function _msEintragen(zeile){
  const senden=z=>fetch(`${SB_URL}/rest/v1/event_mitspieler`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'return=minimal'},body:JSON.stringify(z)});
  let r=await senden(_msOhneV995?zeile:Object.assign({kind_id:_msKindId()},zeile));
  if(!r.ok&&r.status===400&&!_msOhneV995){ _msOhneV995=true; const z=Object.assign({},zeile); delete z.verhaeltnis; r=await senden(z); }
  return r;
}
/* Unter welchem Namen steht der Elternteil selbst in der Liste? Der eigene Vorname aus „Deine Angaben“ (mit Anfangsbuchstabe
   des Nachnamens), sonst „Elternteil von <Kind>“. */
async function mitspielerEigenerName(){
  const uid=_sbUid();
  try{ if(uid){ const r=await fetch(`${SB_URL}/rest/v1/eltern_angaben?user_id=eq.${encodeURIComponent(uid)}&select=vorname,nachname&limit=1`,{headers:sbAuthHeaders()});
      if(r.ok){ const p=((await r.json())||[])[0]; const v=String((p&&p.vorname)||"").trim(), n=String((p&&p.nachname)||"").trim();
        if(v)return (v+(n?" "+n.charAt(0).toUpperCase()+".":"")).slice(0,40); } } }catch(e){}
  const k=(window._elternKids||[])[0]; const kn=(k&&k.kader&&k.kader.name)||"";
  return (kn?"Elternteil von "+kn:"Ein Elternteil").slice(0,40);
}
async function mitspielerLoad(terminId,boxId){
  const box=document.getElementById(boxId); if(!box)return;
  const liste=await mitspielerHolen(terminId);
  if(!document.getElementById(boxId))return;
  if(liste===null){ box.innerHTML=""; return; }   // offline oder vor der Migration: der Termin bleibt ein normales Event
  const uid=_sbUid()||"";
  const ich=liste.find(x=>x.selbst&&x.created_by===uid);
  const zeilen=liste.map(x=>`<div class="ms-zeile" style="display:flex;align-items:center;gap:8px;min-height:44px;border-top:1px solid #f1f5f9;font-size:var(--s-text)">
      <span style="flex:1;min-width:0;overflow-wrap:anywhere">⚽ <b>${esc(x.name)}</b>${x.verhaeltnis?` · ${esc(x.verhaeltnis)}`:x.selbst?" · Elternteil":""}${(x.selbst&&x.created_by===uid)?' <span style="color:#64748b;font-size:var(--s-klein)">· das bist du</span>':""}</span>
      ${(!x.selbst&&x.created_by===uid)?`<button type="button" onclick="mitspielerWeg(${Number(x.id)},${Number(terminId)})" aria-label="${esc(x.name)} wieder austragen" class="btn btn-sm btn-d" style="flex:none;min-width:44px;justify-content:center">✕</button>`:""}
    </div>`).join("");
  box.innerHTML=`<div class="ms-block" data-termin="${Number(terminId)}" style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px">
    <div style="font-weight:800;font-size:var(--s-karte)">⚽ Kinder-Eltern-Turnier</div>
    <div style="font-size:var(--s-text);color:#475569;line-height:1.5;margin:2px 0 8px">Diesmal dürfen die Großen ran: Wir spielen Kinder gegen Eltern! Wer hat Lust mitzukicken? Turnschuhe reichen – der Spaß zählt, nicht das Ergebnis. Auch Geschwister, Großeltern und Freunde sind willkommen.</div>
    <button type="button" class="ms-ich" aria-pressed="${ich?"true":"false"}" onclick="mitspielerIch(${Number(terminId)})" style="width:100%;min-height:48px;padding:10px;border-radius:12px;border:1.5px solid ${ich?"#15803d":"var(--blue)"};background:${ich?"#15803d":"var(--blue)"};color:#fff;font-family:inherit;font-size:var(--s-karte);font-weight:800;cursor:pointer">${ich?"✓ Du spielst mit – zum Zurücknehmen tippen":"⚽ Ich spiele mit"}</button>
    <div style="font-size:var(--s-text);font-weight:700;margin-top:12px">${liste.length?`${liste.length} Erwachsene${liste.length===1?"r":""} ${liste.length===1?"spielt":"spielen"} mit`:"Noch niemand eingetragen – mach den Anfang!"}</div>
    ${zeilen}
    <label for="ms-name-${boxId}" style="display:block;font-size:var(--s-klein);color:#475569;margin-top:10px">Noch jemand dabei? Wer ist es, und wie heißt er oder sie?</label>
    <select id="ms-verh-${boxId}" aria-label="Wer ist das?" style="display:block;width:100%;margin-top:4px;min-height:44px;padding:0 8px;border:1.5px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text)">
      <option value="">Wer ist das? (Oma, Sohn …)</option>${MS_VERHAELTNIS.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("")}</select>
    <div style="display:flex;gap:6px;margin-top:6px">
      <input id="ms-name-${boxId}" maxlength="40" placeholder="Vorname" style="flex:1;min-width:0;min-height:44px;padding:9px;border:1.5px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text)" onkeydown="if(event.key==='Enter')mitspielerDazu(${Number(terminId)},'${boxId}')"><button type="button" onclick="mitspielerDazu(${Number(terminId)},'${boxId}')" class="btn" style="flex:none">Eintragen</button>
    </div>
  </div>`;
  if(typeof elternDarkActive==="function"&&elternDarkActive()&&typeof elternThemeSweep==="function")elternThemeSweep(box);
}
/* v995 · Karte „Spielt ihr mit?“ in „Für euch“ (Charles 28.11.: „Button zu versteckt“, Bild freigegeben).
   Steht da, solange es ein kommendes Kinder-Eltern-Turnier gibt, die Familie noch niemanden eingetragen hat und die
   Karte nicht mit ✕ ausgeblendet wurde. Eine Hauptaktion („Ich spiele mit“), daneben der Weg ins Termin-Fenster,
   wo weitere Mitspieler mit Verhältnis eingetragen werden. Ohne Netz oder ohne Stand: keine Karte statt einer falschen. */
async function mitspielenObenLoad(){
  const slot=document.getElementById("mitspielen-slot"); if(!slot)return;
  const leer=()=>{ const s=document.getElementById("mitspielen-slot"); if(s)s.innerHTML=""; };
  const uid=_sbUid(); if(!uid){ leer(); return; }
  let t=null, eigene=null;
  /* v1031 · Charles 13.12.: „Die Abstimmung für den 16.07. erst 4 Wochen vorher als Kachel oben einblenden.“ Der Termin bleibt in der
     Liste und im Termin-Fenster (dort kann man sich jederzeit eintragen); nur die Karte oben wartet bis 28 Tage vorher. */
  const bis28=isoLokal(new Date(Date.now()+28*864e5));
  try{ const r=await fetch(`${SB_URL}/rest/v1/termine?eltern_turnier=is.true&datum=gte.${isoLokal()}&datum=lte.${bis28}&select=*&order=datum.asc&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)t=(await r.json())[0]||null; }catch(e){}
  if(!t||t.eltern_turnier!==true||_elAbgesagt(t)||String(t.datum).slice(0,10)>bis28){ leer(); return; }
  try{ localStorage.getItem("adler_ms_weg_"+t.id)==="1"&&(t=null); }catch(e){}
  if(!t){ leer(); return; }
  try{ const r=await fetch(`${SB_URL}/rest/v1/event_mitspieler?termin_id=eq.${Number(t.id)}&created_by=eq.${uid}&select=id&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok)eigene=(await r.json()).length; }catch(e){}
  if(eigene!==0||!document.getElementById("mitspielen-slot")){ leer(); return; }
  const d=new Date(t.datum+"T00:00:00");
  const wann=d.toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"})+(t.uhrzeit?" · "+String(t.uhrzeit).slice(0,5)+" Uhr":"");
  const tid=Number(t.id);
  document.getElementById("mitspielen-slot").innerHTML=`<div class="ms-oben" style="background:var(--surface);color:var(--text);border-radius:14px;padding:16px;margin-bottom:12px;border-left:4px solid var(--green);box-shadow:0 2px 10px rgba(0,0,0,.05);display:flex;flex-direction:column">
    <button type="button" class="fe-x" onclick="mitspielenObenWeg(${tid})" aria-label="Ausblenden – eintragen geht weiter im Termin">✕</button>
    <div style="font-size:var(--s-klein);font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.04em;padding-right:44px">Spielt ihr mit?</div>
    <div style="font-size:var(--s-teil);font-weight:800;margin-top:2px;padding-right:44px">⚽ ${esc(t.titel||"Kinder-Eltern-Turnier")}</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-top:2px">${esc(wann)}${t.ort?" · "+esc(t.ort):""}</div>
    <div style="font-size:var(--s-text);margin-top:8px;margin-bottom:12px;line-height:1.5">Damit wir die Teams planen können: Wer aus eurer Familie spielt mit? Oma, Opa, Geschwister – alle sind willkommen.</div>
    <button type="button" class="ms-oben-ich btn" onclick="mitspielenObenIch(${tid})" style="width:100%;min-height:56px;margin-top:auto;font-size:var(--s-karte);justify-content:center">✓ Ich spiele mit</button>
    <button type="button" class="ms-oben-mehr btn" onclick="mitspielenObenMehr(${tid})" style="width:100%;margin-top:8px;justify-content:center">Weitere Mitspieler eintragen ›</button>
  </div>`;
}
async function mitspielenObenIch(tid){ await mitspielerIch(tid); mitspielenObenLoad(); }
function mitspielenObenMehr(tid){
  if(typeof terminDetailOpen!=="function")return;
  terminDetailOpen(tid);
  /* nach dem Öffnen zum Eintragen springen – das Feld lädt nach */
  let n=0; const iv=setInterval(()=>{ const f=document.getElementById("ms-name-td-mitspieler"); if(f||++n>30){ clearInterval(iv); if(f){ f.scrollIntoView({block:"center"}); f.focus({preventScroll:true}); } } },100);
}
function mitspielenObenWeg(tid){
  try{ localStorage.setItem("adler_ms_weg_"+tid,"1"); }catch(e){}
  const sl=document.getElementById("mitspielen-slot"); if(sl)sl.innerHTML="";
  if(typeof toastUndo==="function")toastUndo("Ausgeblendet – eintragen geht weiter im Termin.",()=>{ try{ localStorage.removeItem("adler_ms_weg_"+tid); }catch(e){} mitspielenObenLoad(); });
}
function mitspielerNeuLaden(terminId){ ["td-mitspieler","mitspieler-card"].forEach(id=>{ const b=document.getElementById(id); if(b)mitspielerLoad(terminId,id); }); mitspielenObenLoad(); }
async function mitspielerIch(terminId){
  const uid=_sbUid(); if(!uid){ toast("Bitte zuerst anmelden","err"); return; }
  const liste=(await mitspielerHolen(terminId))||[];
  const ich=liste.find(x=>x.selbst&&x.created_by===uid);
  try{
    const r=ich
      ? await fetch(`${SB_URL}/rest/v1/event_mitspieler?id=eq.${Number(ich.id)}`,{method:"DELETE",headers:sbAuthHeaders()})
      : await _msEintragen({termin_id:Number(terminId),name:await mitspielerEigenerName(),selbst:true});
    if(!r.ok){ toast("Das hat nicht geklappt – bitte nochmal versuchen","err"); return; }
    toast(ich?"Du bist wieder ausgetragen":"⚽ Du spielst mit – schön!");
  }catch(e){ toast("Offline – bitte später nochmal","err"); return; }
  mitspielerNeuLaden(terminId);
}
async function mitspielerDazu(terminId,boxId){
  const feld=document.getElementById("ms-name-"+boxId), name=String((feld&&feld.value)||"").trim().slice(0,40);
  if(!name){ toast("Bitte einen Namen eintragen","err"); if(feld)feld.focus(); return; }
  const verh=String((document.getElementById("ms-verh-"+boxId)||{}).value||"")||null;
  try{ const r=await _msEintragen({termin_id:Number(terminId),name,selbst:false,verhaeltnis:verh});
    if(!r.ok){ toast("Das hat nicht geklappt – bitte nochmal versuchen","err"); return; }
    toast("⚽ "+name+" ist eingetragen");
  }catch(e){ toast("Offline – bitte später nochmal","err"); return; }
  mitspielerNeuLaden(terminId);
}
async function mitspielerWeg(id,terminId){
  try{ const r=await fetch(`${SB_URL}/rest/v1/event_mitspieler?id=eq.${Number(id)}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(!r.ok){ toast("Nicht ausgetragen – bitte nochmal versuchen","err"); return; } }catch(e){ toast("Offline – bitte später nochmal","err"); return; }
  mitspielerNeuLaden(terminId);
}
/* F4: Eltern-Puls – anonyme 1-Tap-Stimmung nach Training/Spiel. Der Trainer sieht nur das
   Aggregat (puls_aggregate, keine user_ids). Ein Datensatz pro Elternteil/Termin (upsert). */
function tdPulsRender(terminId,mine,bare){
  const box=document.getElementById("td-puls"); if(!box)return;
  const moods=[{v:3,e:"😀",l:"Top"},{v:2,e:"😐",l:"Ok"},{v:1,e:"😟",l:"Naja"}];
  const cur=mine?mine.mood:null;
  box.dataset.mood=cur||"";
  box.innerHTML=`<div style="${bare?"":"border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px"}">
    ${bare?"":`<div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px">🌡️ Wie war's? <span style="font-weight:400;color:var(--text3);font-size:var(--s-klein)">(anonym, nur fürs Trainerteam)</span></div>`}
    <div style="display:flex;gap:8px;margin:8px 0">
      ${moods.map(mo=>{const on=cur===mo.v;return `<button onclick="tdPulsSave(${terminId},${mo.v})" aria-pressed="${on}" style="flex:1;padding:10px 6px;border-radius:10px;border:${on?"2.5px solid #1e3a8a":"1.5px solid var(--rand-bedien)"};background:${on?"#eef2ff":"#fff"};cursor:pointer;font-family:inherit"><div style="font-size:var(--s-seite)">${mo.e}</div><div style="font-size:var(--s-klein);color:#64748b">${on?"✓ ":""}${mo.l}</div></button>`;}).join("")}
    </div>
    <input id="td-puls-txt" type="text" maxlength="200" value="${mine&&mine.kommentar?esc(mine.kommentar):""}" placeholder="${cur?"Magst du noch einen Satz dazu schreiben?":"Optional: ein Satz Feedback…"}" aria-label="Kommentar (freiwillig)" onblur="tdPulsSaveText(${terminId})" style="width:100%;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);box-sizing:border-box">
    <div id="td-puls-done" style="font-size:var(--s-klein);color:#15803d;margin-top:4px">${cur?"Danke fürs Feedback ✓":""}</div>
    ${cur?`<button type="button" id="td-puls-fertig" class="btn" onclick="tdPulsFertig(${terminId})" style="width:100%;margin-top:6px;justify-content:center">Fertig</button>`:""}
  </div>`;
}
/* v809 PO 08.11.: „Sobald auf einen der drei Smileys geklickt wird, geht das Fenster direkt zu und man kann keinen
   Kommentar mehr hinterlassen.“ Die Stimmung ist sofort gespeichert; der Kommentar bleibt offen, bis „Fertig“. */
async function tdPulsFertig(terminId){
  await tdPulsSaveText(terminId);
  const nud=document.getElementById("puls-nudge-slot");
  if(nud&&nud.contains(document.getElementById("td-puls"))){ nud.innerHTML=""; pulsNudgeLoad(); return; }
  const f=document.getElementById("td-puls-fertig"); if(f)f.remove();
  const d=document.getElementById("td-puls-done"); if(d)d.textContent="Danke fürs Feedback ✓";
}
async function tdPulsSave(terminId,mood){
  const txt=(document.getElementById("td-puls-txt")?.value||"").trim().slice(0,200);
  try{
    const r=await fetch(`${SB_URL}/rest/v1/event_puls?on_conflict=termin_id,user_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({termin_id:terminId,mood,kommentar:txt||null})});
    if(!r.ok){toast("Konnte nicht speichern","err");return;}
    const imNudge=!!document.getElementById("puls-nudge-slot")?.contains(document.getElementById("td-puls"));
    tdPulsRender(terminId,{mood,kommentar:txt},imNudge);
    try{navigator.vibrate&&navigator.vibrate(40);}catch(e){}
    /* v809: Das To-do schließt nicht mehr von selbst nach 1,4 s – erst „Fertig“ (tdPulsFertig).
       Der Cursor springt ins Kommentarfeld, damit ein Satz ohne weiteren Tipp möglich ist. */
    const feld=document.getElementById("td-puls-txt");
    if(feld&&!txt){ try{ feld.focus({preventScroll:true}); }catch(e){} }
  }catch(e){toast("Netzwerkfehler","err");}
}
async function tdPulsSaveText(terminId){
  const box=document.getElementById("td-puls"); const mood=box&&box.dataset.mood?Number(box.dataset.mood):0;
  if(!mood)return; // Stimmung zuerst wählen (mood ist Pflicht)
  const txt=(document.getElementById("td-puls-txt")?.value||"").trim().slice(0,200);
  try{await fetch(`${SB_URL}/rest/v1/event_puls?on_conflict=termin_id,user_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({termin_id:terminId,mood,kommentar:txt||null})});}catch(e){if(typeof toast==="function")toast("Kommentar konnte nicht gespeichert werden","err");}
}

/* „Erste Schritte"-Checkliste: führt neue Familien durch die Einrichtung (Push, Notfallkarte,
   Foto-Freigabe, Fairplay-Codex). Erkennt den Status live; ausblendbar bis zum nächsten Tag;
   verschwindet ganz, sobald alles erledigt ist. Treibt die Adoption der Eltern-Features. */
async function elternChecklistLoad(kids){
  const slot=document.getElementById("eltern-checklist-slot"); if(!slot)return;
  kids=kids||[];
  try{ if(localStorage.getItem("adler_setup_hide")===isoLokal()){slot.innerHTML="";return;} }catch(e){}
  let committed=false; const notfallIds=new Set();
  try{const r=await fetch(`${SB_URL}/rest/v1/fairplay_commit?select=committed_at&limit=1`,{headers:sbAuthHeaders()});if(r.ok)committed=((await r.json())||[]).length>0;}catch(e){}
  try{const ids=kids.map(k=>k.spieler_id).join(",");if(ids){const r=await fetch(`${SB_URL}/rest/v1/kind_notfall?spieler_id=in.(${ids})&select=spieler_id`,{headers:sbAuthHeaders()});if(r.ok)(await r.json()).forEach(x=>notfallIds.add(x.spieler_id));}}catch(e){}
  /* v636: „geklärt“ heißt: die Familie hat entschieden – Ja ODER Nein. Vorher zählte nur ein Ja,
     wer „Nein“ sagte, wurde dauerhaft gemahnt („ein Nein hat keinerlei Nachteile“). */
  const fotoIds=new Set();
  try{const ids=kids.map(k=>k.spieler_id).join(",");if(ids){const r=await fetch(`${SB_URL}/rest/v1/foto_consent?spieler_id=in.(${ids})&select=spieler_id`,{headers:sbAuthHeaders()});if(r.ok)(await r.json()).forEach(x=>fotoIds.add(x.spieler_id));}}catch(e){}
  /* v660 PO 28.09.: Eltern tragen ihre eigenen Angaben ein, den Geburtstag ihres Kindes und
     dessen Fan-Fakten. Erledigt heißt: alles ausgefüllt. */
  let angaben=null; const fanIds=new Set();
  /* v729 (PO 03.10., Bildschirmfoto): Ein Vater mit Trainerkonto sah unter „Meine Angaben“ die Angaben eines
     anderen Vaters – das Trainerteam darf alle Zeilen lesen, die Abfrage nahm ohne Filter die erste. Darum
     immer nur die eigene Zeile (user_id); ohne bekannte Kennung lieber nichts als etwas Fremdes. */
  const angUid=typeof sbUid==="function"?sbUid():null;
  if(angUid)try{const r=await fetch(`${SB_URL}/rest/v1/eltern_angaben?user_id=eq.${encodeURIComponent(angUid)}&select=vorname,nachname,handy,geburtstag`,{headers:sbAuthHeaders()});if(r.ok)angaben=((await r.json())||[])[0]||null;}catch(e){}
  try{const ids=kids.map(k=>k.spieler_id).join(",");if(ids){const r=await fetch(`${SB_URL}/rest/v1/kind_fanfacts?spieler_id=in.(${ids})&select=spieler_id`,{headers:sbAuthHeaders()});if(r.ok)(await r.json()).forEach(x=>fanIds.add(x.spieler_id));}}catch(e){}
  const angabenOk=!!(angaben&&angaben.vorname&&angaben.nachname&&angaben.handy&&angaben.geburtstag);
  const gebAll=kids.length>0&&kids.every(k=>k.kader&&k.kader.geb);
  const fanAll=kids.length>0&&kids.every(k=>fanIds.has(k.spieler_id));
  const kFan=kids.find(k=>!fanIds.has(k.spieler_id))||kids[0]||{}, nFan=((kFan.kader&&kFan.kader.name)||"").replace(/'/g,"");
  const pushOn=(typeof Notification!=="undefined"&&Notification.permission==="granted");
  const fotoAll=kids.length>0&&kids.every(k=>fotoIds.has(k.spieler_id)||(k.kader&&k.kader.foto_stadionheft_ok));
  const notfallAll=kids.length>0&&kids.every(k=>notfallIds.has(k.spieler_id));
  const k0=kids[0]||{}, n0=((k0.kader&&k0.kader.name)||"").replace(/'/g,"");
  const items=[
    {done:pushOn,     icon:"🔔", label:"Benachrichtigungen aktivieren", act:`pushSubscribe('parent').then(ok=>{if(ok)elternChecklistLoad(window._elternKids||[]);})`},
    {done:notfallAll, icon:"🚑", label:"Notfallkarte hinterlegen",       act:`notfallOpen(${k0.spieler_id},'${n0}')`},
    {done:fotoAll,    icon:"📸", label:"Foto-Freigabe klären",           act:`elternFotoConsentOpen(${k0.spieler_id},'${n0}')`},
    {done:committed,  icon:"🤝", label:"Unsere Vereinbarung bestätigen",  act:`vereinbarungOpen()`},
    {done:angabenOk,  icon:"👤", label:"Deine Angaben eintragen",         act:`elternAngabenOpen()`},
    {done:gebAll,     icon:"🎂", label:kids.length===1?`Geburtstag von ${esc((k0.kader&&k0.kader.name)||"deinem Kind")}`:"Geburtstage deiner Kinder", act:`elternAngabenOpen()`},
    {done:fanAll,     icon:"✏️", label:`Steckbrief von ${esc((kFan.kader&&kFan.kader.name)||"deinem Kind")}`, act:`elternFanfactsOpen(${kFan.spieler_id},'${nFan}')`}
  ];
  const open=items.filter(i=>!i.done).length;
  if(open===0){ slot.innerHTML=""; return; }
  const total=items.length, done=total-open;
  const rows=items.map(i=>`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #f1f5f9">
      <span style="font-size:var(--s-teil);width:24px;text-align:center">${i.done?"✅":i.icon}</span>
      <span style="flex:1;font-size:var(--s-text);${i.done?"color:var(--text3);text-decoration:line-through":"font-weight:600"}">${i.label}</span>
      ${i.done?'<span style="font-size:var(--s-klein);color:#16a34a;font-weight:700">erledigt</span>':`<button class="btn btn-sm" onclick="${i.act}">öffnen</button>`}
    </div>`).join("");
  slot.innerHTML=`<div style="background:#fff;border-radius:14px;padding:16px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.05);border:1.5px solid #bfdbfe">
    <div style="display:flex;align-items:center;gap:8px"><div style="font-weight:800;font-size:var(--s-karte)">🚀 Erste Schritte</div><span style="margin-left:auto;font-size:var(--s-klein);color:#64748b">${done}/${total} erledigt</span></div>
    <div style="height:6px;background:#e2e8f0;border-radius:4px;margin:8px 0;overflow:hidden"><div style="height:100%;width:${Math.round(done/total*100)}%;background:#16a34a;transition:width .3s"></div></div>
    ${rows}
    <button class="btn btn-link" onclick="elternChecklistDismiss()" style="width:100%;justify-content:center;margin-top:10px">Später · für heute ausblenden</button>
  </div>`;
}
function elternChecklistDismiss(){ try{localStorage.setItem("adler_setup_hide",isoLokal());}catch(e){} const s=document.getElementById("eltern-checklist-slot"); if(s)s.innerHTML=""; }
/* Puls-Erinnerung: sanfter Nudge für das jüngste vergangene Training/Spiel (≤14 Tage), zu dem
   dieser Elternteil noch KEIN Puls-Feedback gegeben hat. Ein Tap genügt (nutzt tdPulsRender/Save). */
/* v824 · Charles 10.11. (Bildschirmfoto): „Feedback zum Training nur bei Eltern, wo das Kind auch dabei war … Auch hier
   sollte es einfach wegzuklicken sein.“ Die Karte fragte jede Familie, auch wenn das Kind abgesagt hatte oder fehlte.
   Jetzt entscheidet je Termin, ob mindestens ein eigenes Kind dabei war:
     1. die Anwesenheit der Trainer, wenn sie eingetragen ist (RPC eltern_dabei – Eltern lesen die Tabelle nicht selbst);
     2. sonst die eigene Rückmeldung: abgesagt oder krank heißt nicht dabei; ohne Rückmeldung gilt ein Training als
        zugesagt, ein Spiel oder Turnier nur mit Zusage.
   Gefragt wird nur zum jüngsten solchen Termin. „×“ blendet ihn aus (dieses Gerät), ohne dass ein älterer nachrückt. */
const PULS_WEG_KEY="adler_puls_weg";
function _pulsWeg(){ try{ const a=JSON.parse(localStorage.getItem(PULS_WEG_KEY)||"[]"); return Array.isArray(a)?a.map(Number):[]; }catch(e){ return []; } }
function pulsNudgeWeg(terminId){
  try{ const a=_pulsWeg(); if(a.indexOf(Number(terminId))<0)a.push(Number(terminId)); localStorage.setItem(PULS_WEG_KEY,JSON.stringify(a.slice(-20))); }catch(e){}
  const s=document.getElementById("puls-nudge-slot"); if(s)s.innerHTML="";
  if(typeof elternTodoSync==="function")elternTodoSync();
}
function pulsDabei(t,kids,rsvp,anw){
  if(anw&&typeof anw[t.id]==="boolean")return anw[t.id];
  return (kids||[]).some(k=>{ const st=(rsvp[t.id+":"+k.spieler_id]||null);
    if(st==="abgesagt"||st==="krank")return false;
    return t.typ==="training"?true:st==="zugesagt"; });
}
async function pulsNudgeLoad(){
  const slot=document.getElementById("puls-nudge-slot"); if(!slot)return;
  const heute=isoLokal();
  const vor14=new Date(Date.now()-14*864e5).toISOString().slice(0,10);
  let evs=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/termine?select=id,typ,titel,gegner,datum,platz_status&typ=in.(training,spiel,turnier)&datum=lt.${heute}&datum=gte.${vor14}&order=datum.desc&limit=6`,{headers:sbAuthHeaders()});if(r.ok)evs=await r.json();}catch(e){}
  evs=(evs||[]).filter(e=>!_elAbgesagt(e));   // v1031 · Charles 13.12.: kein „Wie war's?“ zu ausgefallenen Terminen
  if(!evs.length){ slot.innerHTML=""; if(typeof elternTodoSync==="function")elternTodoSync(); return; }
  const ids=evs.map(e=>e.id).join(",");
  let answered=new Set();
  try{const r=await fetch(`${SB_URL}/rest/v1/event_puls?termin_id=in.(${ids})&select=termin_id`,{headers:sbAuthHeaders()});if(r.ok)(await r.json()).forEach(x=>answered.add(x.termin_id));}catch(e){}
  const kids=window._elternKids||[], rsvp={}, anw={};
  try{const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=in.(${ids})&select=termin_id,spieler_id,status`,{headers:sbAuthHeaders()});if(r.ok)((await r.json())||[]).forEach(x=>{rsvp[x.termin_id+":"+x.spieler_id]=x.status;});}catch(e){}
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/eltern_dabei`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_termine:evs.map(e=>e.id)})});
    if(r.ok)((await r.json())||[]).forEach(x=>{ if(x&&typeof x.dabei==="boolean")anw[x.termin_id]=x.dabei; });}catch(e){}   // fehlt die Funktion (vor der Migration), zählt die Rückmeldung
  const first=evs.find(e=>pulsDabei(e,kids,rsvp,anw));
  if(!first||answered.has(first.id)||_pulsWeg().indexOf(Number(first.id))>=0){ slot.innerHTML=""; if(typeof elternTodoSync==="function")elternTodoSync(); return; }
  const m=(typeof TM_META!=="undefined"&&TM_META[first.typ])||{icon:"📅",label:first.typ};
  const d=new Date(first.datum+"T00:00:00"), ds=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]+", "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"});
  /* v1032 · Charles 13.12.: „Einen Satz ergänzen, dass es darum geht, wie das Kind es fand 😀, und einen Knopf, welche Übungen wir
     gemacht haben mit welchem Ziel – kurz, damit die Eltern was zum Besprechen haben. Die Standardantwort der Kinder ist meistens ‚gut‘ 😂“ */
  const kidNamen=[...new Set((kids||[]).map(k=>String((k.kader&&k.kader.name)||"").trim()).filter(Boolean))];
  const wer=kidNamen.length===1?esc(kidNamen[0]):"euer Kind";
  let geuebt=false;
  if(first.typ==="training"){ const rb=await rueckblickLaden(); geuebt=rb.some(r=>r&&String(r.datum).slice(0,10)===String(first.datum).slice(0,10)&&((r.uebungen||[]).length||(r.themen||[]).length)); }
  if(!document.getElementById("puls-nudge-slot"))return;
  slot.innerHTML=`<div id="puls-nudge" style="position:relative;background:#fff;border-radius:14px;padding:16px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.05);border:1.5px solid #bfdbfe">
    <button type="button" onclick="pulsNudgeWeg(${first.id})" aria-label="Frage ausblenden" title="Ausblenden" class="btn btn-sm" style="position:absolute;top:4px;right:4px;min-width:44px;justify-content:center">×</button>
    <div style="font-weight:700;font-size:var(--s-karte);margin-bottom:2px;padding-right:40px">🌡️ Wie war ${m.icon} ${esc(first.titel||first.gegner||m.label)}?</div>
    <div style="font-size:var(--s-klein);color:#64748b">${ds} · anonym, nur fürs Trainerteam – ein Tap genügt.</div>
    <div class="puls-eindruck" style="font-size:var(--s-text);line-height:1.45;background:var(--surface2);border-radius:10px;padding:8px 10px;margin-top:8px">Wie fand <b>${wer}</b> ${first.typ==="training"?"das Training":"den Termin"}? Fragt euer Kind – es geht um seinen Eindruck 😀${geuebt?" Kommt nur „gut“ 😂? Unten steht, was wir geübt haben.":""}</div>
    <div id="td-puls"></div>
    ${geuebt?`<button type="button" class="btn puls-geuebt" onclick="rueckblickTagOpen('${esc(String(first.datum).slice(0,10))}')" style="width:100%;justify-content:center;margin-top:8px">📖 Was haben wir geübt?</button>`:""}
    <button onclick="elternCatClose();galerieOpen(${first.id},'${(first.titel||first.gegner||"").replace(/'/g,"")}')" class="btn" style="width:100%;justify-content:center;margin-top:8px">📸 Fotos davon in die Team-Galerie laden</button>
  </div>`;
  tdPulsRender(first.id,null,true);
  if(typeof elternTodoSync==="function")elternTodoSync();
}
/* J3: Helfer-Erinnerung – hast du dich für HEUTE als Helfer eingetragen (Fotos, Live-Ticker,
   Aufbau, Betreuung)? Dann erscheint ein To-Do mit Direktlink zur passenden Funktion. */
async function elternHelferTodoLoad(){
  const slot=document.getElementById("helfer-todo-slot"); if(!slot)return;
  const uid=_sbUid(); if(!uid){slot.innerHTML="";return;}
  const heute=isoLokal();
  const heutige=(ELTERN_TERMINE||[]).filter(t=>t.datum===heute);
  if(!heutige.length){slot.innerHTML="";return;}
  let rows=[];
  try{const ids=heutige.map(t=>t.id).join(",");
    const r=await fetch(`${SB_URL}/rest/v1/event_helfer?user_id=eq.${uid}&termin_id=in.(${ids})&select=termin_id,aufgabe`,{headers:sbAuthHeaders()});
    if(r.ok)rows=(await r.json())||[];}catch(e){}
  if(!rows.length){slot.innerHTML="";return;}
  slot.innerHTML=rows.map(x=>{
    const t=heutige.find(tt=>tt.id===x.termin_id)||{};
    const titel=esc(t.titel||t.gegner||"heute");
    let aktion="";
    if(x.aufgabe.includes("Ticker"))aktion=`<button onclick="location.href=location.pathname+'?ticker=${t.datum}'" class="btn btn-p" style="width:100%;justify-content:center;margin-top:8px">📻 Zum Liveticker</button>`;
    else if(x.aufgabe.includes("Foto"))aktion=`<button onclick="elternCatClose();galerieOpen(${t.id},'${(t.titel||t.gegner||"").replace(/'/g,"")}')" class="btn" style="width:100%;justify-content:center;margin-top:8px">📸 Zur Event-Galerie</button>`;
    return `<div style="background:#fff;border-radius:14px;padding:14px;margin-bottom:10px;border-left:4px solid #0ea5e9;box-shadow:0 2px 10px rgba(0,0,0,.05)">
      <div style="font-weight:800;font-size:var(--s-text);color:#0f172a">🙌 Heute bist du dran: ${esc(x.aufgabe)}</div>
      <div style="font-size:var(--s-klein);color:#64748b;margin-top:2px">Du hast dich bei „${titel}“ eingetragen – danke, dass du hilfst!</div>
      ${aktion}
    </div>`;}).join("");
}
/* G4: Elternhelfer-Board – pro kommendem Termin tragen sich Eltern für Aufgaben ein
   (Fahren, Aufbau, Fotografieren …). Alle eingeloggten sehen die Liste (Koordination). */
/* PO-Feinschliff: Fahren raus (dafür gibt's die Fahrgemeinschaft), Getränke/Wäsche raus
   (organisiert jede Familie selbst). NEU: Live-Ticker – wer tippt während des Spiels? */
/* PO: „live Ticker und Betreuung unten brauchen wir beim Training nicht. nur bei spiel und
   turnier." Beides hängt am Spielbetrieb: getickert wird ein Spiel, und die Betreuung meint
   die Kinder in den Pausen zwischen den Spielen. Beim Training gibt es weder das eine noch
   das andere – dort steht die Frage „bleibst du vor Ort?" schon eine Karte weiter oben. */
/* PO/Markus: „sinnvoll, wenn wir vorher schreiben, was Hilfe beim Aufbau bedeutet." Bis v426
   stand hier nur ein Wort auf einem Knopf – wer „Aufbau" antippte, sagte etwas zu, das er
   nicht kannte (wann da sein? wie lange? was genau?). Null Eintraege in event_helfer sind
   die Quittung. Jede Aufgabe sagt jetzt Zeitpunkt, Taetigkeit und Dauer.
   ⚠️ Der Aufgaben-TEXT ist der Schluessel: event_helfer.aufgabe speichert ihn woertlich,
   Ein- und Austragen vergleichen darauf. Beschreibungen duerfen sich aendern, `t` NICHT. */
const HELFER_AUFGABEN=[
  /* Beim Training wird nicht „aufgebaut", da werden Tore getragen – und zwar zweierlei.
     Der Trainer sagt am Termin, wie viele; ohne Angabe steht die Aufgabe ohne Zahl da
     (nie eine erfinden), bei ausdruecklicher 0 entfaellt sie ganz (Halle, Techniktraining). */
  {t:"🥅 Funino-Tore",   typen:["training"], zahl:t=>t&&t.helfer_funino, vor:15,
   kurz:t=>helferAnzahl(t&&t.helfer_funino,"Funino-Tore",true),
   d:t=>`${helferAbSatz(t,15)} da sein und ${helferAnzahl(t&&t.helfer_funino,"Funino-Tore")} aufstellen.`},
  {t:"🥅 Jugendtore",    typen:["training"], zahl:t=>t&&t.helfer_jugendtore, vor:15,
   kurz:t=>helferAnzahl(t&&t.helfer_jugendtore,"Jugendtore",true),
   d:t=>`${helferAbSatz(t,15)} da sein und ${helferAnzahl(t&&t.helfer_jugendtore,"Jugendtore")} aufstellen.`},
  /* v580 (PO 19.09.): „Bei Auswärtsspielen ist im Eltern-Zugang der Punkt beim Aufbauen
     helfen nicht relevant." Aufgebaut wird beim Gastgeber – wer auswärts spielt, kommt an
     ein fertiges Feld. Die Aufgabe entfällt deshalb bei einem ausdrücklichen Auswärtsspiel.
     Solange der Trainer Heim/Auswärts noch NICHT eingetragen hat (`heim` ist null), bleibt
     sie stehen: Eine Aufgabe zu früh wegzulassen kostet Helfer, eine zu viel nur einen
     Blick. Wer sich schon eingetragen hatte, findet seinen Eintrag weiter in der Liste
     darüber und kann ihn dort entfernen. */
  {t:"🛠️ Aufbau",        typen:["spiel","turnier","event","training"], vor:30,
   wenn:t=>!(t&&t.heim===false),
   kurz:()=>"Aufbau",
   d:t=>`${helferAbSatz(t,30)} da sein und mit dem Trainerteam Tore, Hütchen und Bälle aufbauen – etwa 15 Minuten.`},
  /* v662: Abbau – PO „kann Aufbau und Abbau betreffen“. */
  {t:"🧹 Abbau",         typen:["spiel","turnier","event","training"],
   kurz:()=>"Abbau",
   d:()=>"Nach dem Ende mit dem Trainerteam Tore, Hütchen und Bälle wegräumen – etwa 15 Minuten."},
  {t:"👀 Betreuung",     typen:["spiel","turnier"],
   kurz:()=>"Betreuung in den Pausen",
   d:()=>"In den Pausen bei den Kindern bleiben, damit das Trainerteam das nächste Spiel vorbereiten kann. Auch eine Halbzeit hilft."},
  {t:"📻 Live-Ticker",   typen:["spiel","turnier"],
   kurz:()=>"Live-Ticker tippen",
   d:()=>"Während des Spiels kurze Meldungen in der App tippen – für alle, die nicht dabei sein können. Trag dich ein – vor dem Spiel teilt das Trainerteam je Team genau eine Person ein. Wer eingeteilt ist, bekommt eine Mitteilung und sieht am Spieltag „Ticker bedienen“."},
  /* v809 „🫖 Tee mitbringen“ (immer da) entfällt mit v1028: die Tee-Staffel steht als eigene Box oben im Termin. */
  {t:"📸 Fotografieren", typen:["spiel","turnier","event"],
   kurz:()=>"Fotos machen",
   d:()=>"Ein paar Fotos machen und sie danach in die Galerie laden. Das Handy reicht völlig."}
];
/* „8 Funino-Tore" wenn die Zahl steht, sonst „die Funino-Tore" – niemals eine geratene Zahl.
   Die 0 kommt hier nie an: sie filtert die Aufgabe vorher aus der Liste.
   `knapp` fuer die Kachel: dort steht die Aufgabe allein in einer Zeile, ein „die" davor
   liest sich wie ein angefangener Satz. */
function helferAnzahl(n,was,knapp){
  if(n==null||n==="")return knapp?was:("die "+was);
  return Number(n)+" "+was;
}
/* „Ab wann?" beantwortet die App selbst, statt eine feste Uhrzeit in den Text zu schreiben.
   Grundlage ist die Treffzeit, wenn es eine gibt (Spiel/Turnier), sonst der Beginn.
   Der Vorlauf haengt an der AUFGABE, nicht an einer allgemeinen Regel: beim Training sind
   zwei Tore in einer Viertelstunde aufgestellt (PO), ein Spieltags-Aufbau dauert laenger.
   Ohne verwertbare Zeit bleibt der Satz allgemein, statt eine Uhrzeit zu erfinden. */
function helferVorlaufWort(min){ return min===15?"Eine Viertelstunde":"Eine halbe Stunde"; }
function helferZeit(t,min){
  const m=String((t&&t.treffzeit)||(t&&t.uhrzeit)||"").match(/(\d{1,2}):(\d{2})/);
  if(!m)return "";
  const x=(+m[1])*60+(+m[2])-(min||30);
  if(x<0)return "";
  return `${String(Math.floor(x/60)).padStart(2,"0")}:${String(x%60).padStart(2,"0")}`;
}
function helferAbSatz(t,min){
  const z=helferZeit(t,min);
  return z?`Ab ${z} Uhr`:`${helferVorlaufWort(min)} vor Beginn`;
}
/* Aufgaben je Termintyp – und eine mit ausdruecklicher 0 faellt raus. Der Termin (t) darf
   fehlen (Notnagel in _helferReload); dann greift nur der Typ-Filter. */
/* v662 PO 28.09.: „hier sollte es nur eine Auswahl geben, wenn wir das in der Trainer-App
   freigeben bzw. die Hilfe brauchen … auch andere Dinge könnten wir dort als Trainer eintragen.“
   Bis v661 standen je Termintyp feste Aufgaben da. Jetzt gilt nur, was der Trainer am Termin
   freigibt (termine.helfer_aufgaben: [{t, n, d?}]) – n = so viele Helfer werden gebraucht.
   Ohne Freigabe: keine Aufgabe. Texte der Vorlagen (HELFER_AUFGABEN) bleiben die Beschreibung;
   eigene Aufgaben des Trainers tragen ihren Hinweis selbst. `t` bleibt der Schlüssel in
   event_helfer.aufgabe. */
const TEE_STANDARD=2;
/* v969 · Tee-Staffel (Charles 26.11.): „Wir haben zwei große Pumpkannen, die Kinder bringen ihre eigenen Becher mit. Wenn jemand
   den Tee in der Kanne mitbringt, müsste ein anderes Elternteil sich schon bereit erklären, fürs nächste Mal Tee zu machen und die
   Kanne mitzunehmen.“ Beschlossen nach Bild: Wer sich für den Tee an einem Termin einträgt, nimmt am Termin DAVOR (letztes
   Training/Spiel/Turnier, das nicht ausfällt) je eine Kanne mit, spült sie und bringt sie mit Tee zurück. Zwei Familien, je eine
   Kanne (TEE_STANDARD). Freiwillig (Charles: „nicht wie bei der Grillhütte als jeder muss es mal machen“) – kein „fehlt“, keine
   Reihenfolge, niemand wird eingeteilt. Gespeichert wird nichts Neues: die Eintragung bleibt event_helfer am Termin MIT Tee; der Termin davor zeigt
   sie nur an („Für den nächsten Tee“) und trägt von dort aus ein. Fehlt jemand, fragt push-cron am Vortag des Termins davor nach. */
const TEE_AUFGABE="🫖 Tee mitbringen", TEE_TYPEN=["training","spiel","turnier"];
function teeTermin(t){ return !!t&&!t.platzhalter&&TEE_TYPEN.includes(t.typ)&&!(typeof terminFaelltAus==="function"&&terminFaelltAus(t)); }
function _teeKey(t){ return String((t&&t.datum)||"")+" "+String((t&&t.uhrzeit)||"99:99").slice(0,5); }
function teeWann(t){
  const d=new Date(String(t.datum)+"T12:00:00");
  return d.toLocaleDateString("de-DE",{weekday:"long"})+", "+d.toLocaleDateString("de-DE",{day:"numeric",month:"numeric"});
}
function teeTypWort(t){ return t&&t.typ==="training"?"Training":(t&&t.typ==="turnier"?"Turnier":"Spiel"); }
function teeKannen(t){
  const f=(t&&Array.isArray(t.helfer_aufgaben))?t.helfer_aufgaben.find(x=>x&&x.t===TEE_AUFGABE):null;
  return f?Math.max(1,Math.min(20,parseInt(f.n,10)||1)):TEE_STANDARD;
}
/* v981 · Tee-Kannen als Gegenstände (Charles 26.11.2026, Bild freigegeben): Bisher leitete die App aus dem Tee-Eintrag am
   nächsten Termin ab, dass dieselbe Familie die Kanne am Termin davor mitnimmt – auch wenn ihr Kind dort gar nicht dabei ist.
   Jetzt tragen sich Familien fürs Mitnehmen einer Kanne ein, die App merkt sich, wer welche Kanne hat, und fragt diese Familie
   beim nächsten Termin, für den ihr Kind zugesagt hat, ob sie die Kanne mit Tee mitbringt (nur dann Hinweis und Erinnerung).
   Die Datenbank (Tabelle tee_kanne, Funktionen tee_kanne_*) prüft dieselben Regeln: mitnehmen nur am Tag des Termins ab Beginn
   und wenn ein Kind kommt; zurückbringen nur zu einem Termin, für den ein Kind zugesagt hat (Training: gilt als zugesagt).
   Mit Beginn des Termins, zu dem die Kanne mit Tee kam, ist sie wieder „am Platz“. Andere Eltern sehen nur „unterwegs“. */
/* v1028 · Tee-Staffel (Charles 11.12.2026, Bild freigegeben): je Kanne ein Satz Becher – sie reisen zusammen. Die Box steht weit
   oben im Termin (Startkarte und Termin-Fenster), die alte Helfer-Aufgabe „🫖 Tee mitbringen“ entfällt. Alle sehen „kommt mit Tee“,
   die Datenbank zählt jedes mitgebrachte Mal (tee_staffel_log → „Grillhütte & Helfen“). Die Kanne gehört der Familie, nicht dem Konto. */
const TEE_KANNE=nr=>`Kanne ${Number(nr)} + Becher`;
async function teeKannenStand(){
  try{ const r=await fetch(`${SB_URL}/rest/v1/rpc/tee_kanne_stand`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:"{}"}); if(r.ok)return (await r.json())||[]; }catch(e){}
  return null;
}
function teeBeginn(t){ return new Date(String(t.datum)+"T"+String(t.uhrzeit||"00:00").slice(0,5)+":00"); }
function teeBegonnen(t){ return teeBeginn(t).getTime()<=Date.now(); }
function teeHeute(t){ return !!t&&t.datum===isoLokal(); }
/* Kommt ein Kind dieser Familie? Wie in der Datenbank: „zugesagt“, beim Training auch ohne Rückmeldung. */
async function teeKindKommt(t){
  const ids=(window._elternKids||[]).map(k=>Number(k.spieler_id)).filter(Boolean); if(!ids.length)return false;
  const st={};
  try{ const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${Number(t.id)}&spieler_id=in.(${ids.join(",")})&select=spieler_id,status`,{headers:sbAuthHeaders()}); if(r.ok)((await r.json())||[]).forEach(x=>{st[x.spieler_id]=x.status;}); }catch(e){}
  return ids.some(id=>st[id]==="zugesagt"||(t.typ==="training"&&!st[id]));
}
function _teeNichtKey(id){ return "adler_tee_nicht_"+Number(id); }
function _teeDatum(iso){ try{ return new Date(iso).toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"}); }catch(e){ return ""; } }
/* Baustein für Termin-Fenster und Startkarte. stand = tee_kanne_stand(), kommt = ein Kind kommt zu t. */
/* v1032 · Charles 13.12.: „Die Möglichkeit, Tee mitzubringen außerhalb des neuen Tee-Service – wenn jemand eine zusätzliche eigene
   Kanne mitbringen will; soll in der Helfer-Übersicht gesammelt werden.“ extra = tee_extra_stand(): {anzahl, mein}. Alle sehen die
   Zahl, die eigene Familie ihren Eintrag; eintragen kann eine Familie, deren Kind kommt, bis zum Ende des Termintags. */
function teeExtraHtml(t,extra,kommt){
  if(!extra)return "";
  const n=Number(extra.anzahl)||0, tid=Number(t.id);
  const zeile=n?`<div class="tee-extra" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px"><span>Eigene Kannen zusätzlich</span><span class="tee-chip" style="flex:none;font-size:var(--s-klein);font-weight:700;border-radius:99px;padding:3px 10px;border:1.5px solid #b45309;color:#92400e;background:#fff7ed">${n} dabei${extra.mein?" · ihr":""}</span></div>`:"";
  if(!kommt&&!extra.mein)return zeile;
  const knopf=extra.mein
    ?`<button class="btn tee-extra-mein" onclick="teeExtraSetzen(${tid},false)" style="width:100%;justify-content:center;margin-top:8px;min-height:48px">✓ Ihr bringt eine eigene Kanne mit – austragen</button>`
    :`<button class="btn tee-extra-an" onclick="teeExtraSetzen(${tid},true)" style="width:100%;justify-content:center;margin-top:8px;min-height:48px">➕ Wir bringen zusätzlich eine eigene Kanne mit</button>`;
  return zeile+knopf;
}
async function teeExtraStand(t){
  const e=await _teeRpc("tee_extra_stand",{p_termin_id:Number(t.id)});
  /* Nur ein echter Stand ({anzahl, mein}) zeigt die eigene Kanne – vor der Migration (oder ohne Netz) bleibt die Box wie bisher. */
  return e.ok&&e.v&&typeof e.v==="object"&&!Array.isArray(e.v)&&"anzahl" in e.v?e.v:null;
}
async function teeExtraSetzen(terminId,an){
  const e=await _teeRpc("tee_extra_setzen",{p_termin_id:Number(terminId),p_an:!!an});
  if(!e.ok){ toast(e.netz?"Kein Netz – nochmal versuchen":"Konnte nicht eintragen","err"); return; }
  if(an){ try{navigator.vibrate&&navigator.vibrate(30);}catch(x){} if(typeof adlerDank==="function")adlerDank(); }
  _teeNeu(terminId);
}
/* v1034 · Charles 13./14.12.2026 (Entwurf freigegeben): Eine Kanne lässt sich im Voraus vormerken – „Wir nehmen nach diesem Termin eine
   Kanne mit“. Mit Beginn teilt die Datenbank die erste freie Kanne der ersten Vormerkung zu (tee_vormerk_stand, tee_kanne_nehmen, Cron).
   vm = tee_vormerk_stand(): {anzahl, mein, zugeteilt, kanne}. */
async function teeVormerkStand(t){
  const e=await _teeRpc("tee_vormerk_stand",{p_termin_id:Number(t.id)});
  return e.ok&&e.v&&typeof e.v==="object"&&!Array.isArray(e.v)&&"anzahl" in e.v?e.v:null;
}
async function teeVormerken(terminId,an){
  const e=await _teeRpc("tee_vormerken",{p_termin_id:Number(terminId),p_an:!!an});
  if(!e.ok){ toast(e.netz?"Kein Netz – nochmal versuchen":"Vormerken geht gerade nicht – vielleicht sind schon zwei Familien vorgemerkt","err"); _teeNeu(terminId); return; }
  if(an){ try{navigator.vibrate&&navigator.vibrate(30);}catch(x){} if(typeof adlerDank==="function")adlerDank(); }
  _teeNeu(terminId);
}
/* v1042 · Kannen-Bestätigung am Trainingstag (Charles 18.12., Entwurf freigegeben): „Heute nicht“ wird gespeichert – alle sehen
   „heute kein Tee“ an der Kanne, die Kanne bleibt bei der Familie. heute = tee_kanne_heute(): [{nr, nicht, status}] (status nur
   für die eigene Kanne und Trainer). Ohne Antwort der Datenbank (vor der Migration) bleibt es beim alten „Diesmal nicht“ auf dem Gerät. */
async function teeHeuteStand(t){
  const e=await _teeRpc("tee_kanne_heute",{p_termin_id:Number(t.id)});
  return e.ok&&Array.isArray(e.v)&&e.v.length?e.v:null;
}
async function teeKanneHeuteNicht(nr,terminId,an){
  const e=await _teeRpc("tee_kanne_heute_nicht",{p_nr:Number(nr),p_termin_id:Number(terminId),p_an:!!an});
  if(!e.ok){ toast(e.netz?"Kein Netz – nochmal versuchen":"Konnte nicht eintragen – hat der Termin schon begonnen?","err"); return; }
  _teeNeu(terminId);
}
function teeVormerkHtml(t,vm,kommt,begonnen){
  if(!vm||begonnen)return "";
  const n=Number(vm.anzahl)||0, tid=Number(t.id), wort=teeTypWort(t);
  const zeile=n?`<div class="tee-vormerk" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px"><span>Nach dem ${esc(wort)}</span><span class="tee-chip" style="flex:none;font-size:var(--s-klein);font-weight:700;border-radius:99px;padding:3px 10px;border:1.5px solid #15803d;color:#166534;background:#f0fdf4">${n} von 2 vorgemerkt</span></div>`:"";
  if(vm.mein)return `<div class="tee-vormerk-mein" style="margin-top:8px;font-weight:700">🙋 Ihr nehmt nach dem ${esc(wort)} eine Kanne mit.</div><div>${vm.kanne?`Mit Beginn bekommt ihr <b>Kanne ${Number(vm.kanne)}</b> – sie kommt mit Tee.`:"Kommt eine Kanne mit oder steht eine am Platz, bekommt ihr sie mit Beginn."}</div>${zeile}<button class="btn tee-vormerk-weg" onclick="teeVormerken(${tid},false)" style="width:100%;justify-content:center;margin-top:8px;min-height:48px">Doch nicht – Vormerkung zurücknehmen</button>`;
  if(!kommt||n>=2)return zeile;
  return zeile+`<button class="btn btn-p tee-vormerk-an" onclick="teeVormerken(${tid},true)" style="width:100%;justify-content:center;margin-top:8px;min-height:48px">🙋 Wir nehmen nach dem ${esc(wort)} eine Kanne mit</button>`;
}
function teeKannenHtml(t,stand,kommt,extra,vm,heute){
  if(!stand||!stand.length)return "";
  const mein=stand.find(k=>k.mein), begonnen=teeBegonnen(t), tid=Number(t.id);
  const hz=nr=>(heute||[]).find(x=>Number(x.nr)===Number(nr))||null;   // v1042
  const ex=teeExtraHtml(t,extra,kommt);
  const box=(innen,id)=>`<div id="${id}" class="tee-kannen" role="group" aria-label="Tee-Staffel" style="border:1.5px solid #d97706;background:#fffbeb;border-radius:12px;padding:8px 10px;margin-top:10px;font-size:var(--s-text);line-height:1.4;color:#1f2937">${innen}${ex}</div>`;
  const kopf=txt=>`<div style="font-weight:800;font-size:var(--s-karte);color:#1f2937">🫖 ${txt}</div>`;
  const knopf=(txt,on,haupt)=>`<button class="btn${haupt?" btn-p":""}" onclick="${on}" style="width:100%;justify-content:center;margin-top:8px;min-height:48px">${txt}</button>`;
  if(mein){
    const nr=Number(mein.nr), seit=mein.seit?`seit ${esc(_teeDatum(mein.seit))}`:"";
    if(Number(mein.tee_termin_id)===tid)
      return box(`${kopf(`Ihr bringt ${TEE_KANNE(nr)} mit warmem Tee mit`)}Danke! Mit Beginn des Termins ist die Kanne wieder „am Platz“.${knopf("Doch nicht – austragen",heute&&!begonnen?`teeKanneHeuteNicht(${nr},${tid},true)`:`teeKanneNichtBringen(${nr},${tid})`)}`,"tee-mein");
    if(mein.tee_termin_id)return box(`${kopf(`Ihr habt ${TEE_KANNE(nr)}`)}${seit?seit+" – ":""}ihr bringt sie zu einem anderen Termin mit Tee mit.`,"tee-mein");
    let nicht=false; try{ nicht=localStorage.getItem(_teeNichtKey(t.id))==="1"; }catch(e){}
    const wann=teeHeute(t)?"heute":"zum "+teeTypWort(t)+" am "+esc(teeWann(t));
    if(heute&&!begonnen&&kommt){   // v1042: Antwort wird gespeichert
      if((hz(nr)||{}).nicht)
        return box(`${kopf(`Ihr habt ${TEE_KANNE(nr)}`)}Ihr bringt ${wann} keinen Tee mit – alle sehen „heute kein Tee“. Die Kanne bleibt bei euch fürs nächste Mal.${knopf("Doch – wir bringen Tee mit",`teeKanneBringen(${nr},${tid})`)}`,"tee-mein-nicht");
      return box(`${kopf(`Ihr habt ${TEE_KANNE(nr)}`)}${seit?seit+" – ":""}bringt ihr sie ${wann} mit warmem Tee mit?${knopf("Ja, wir bringen Tee mit",`teeKanneBringen(${nr},${tid})`,true)}${knopf("Heute nicht – wir sagen Bescheid",`teeKanneHeuteNicht(${nr},${tid},true)`)}`,"tee-mein");
    }
    if(!begonnen&&kommt&&!nicht)
      return box(`${kopf(`Ihr habt ${TEE_KANNE(nr)}`)}${seit?seit+" – ":""}bringt ihr sie ${wann} mit warmem Tee mit?${knopf("Ja, wir bringen Tee mit",`teeKanneBringen(${nr},${tid})`,true)}${knopf("Diesmal nicht – nächstes Mal",`teeKanneNicht(${tid})`)}`,"tee-mein");
    if(begonnen)return box(`${kopf(`Ihr habt ${TEE_KANNE(nr)}`)}Danke! Beim nächsten Termin, zu dem euer Kind kommt, fragt die App hier, ob ihr sie mit warmem Tee mitbringt.`,"tee-mein-ok");
    return ex?box(kopf("Tee-Staffel"),"tee-extra-box"):"";   // Kind kommt nicht oder „Diesmal nicht“: kein Hinweis zur Kanne (v1032: eigene Kanne bleibt möglich)
  }
  const chip=k=>{ const kommtTee=!k.frei&&Number(k.tee_termin_id)===tid, keinTee=!k.frei&&!kommtTee&&!!(hz(k.nr)||{}).nicht;
    const [txt,farbe]=k.frei?["am Platz","#475569;color:#334155;background:#fff"]:kommtTee?["kommt mit Tee","#b45309;color:#92400e;background:#fff7ed"]:keinTee?["heute kein Tee","#b91c1c;color:#991b1b;background:#fef2f2"]:["unterwegs","#b45309;color:#92400e;background:#fff7ed"];
    return `<span class="tee-chip" style="flex:none;font-size:var(--s-klein);font-weight:700;border-radius:99px;padding:3px 10px;border:1.5px solid ${farbe}">${txt}</span>`; };
  const zeilen=stand.map(k=>`<div class="tee-kanne" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px"><span>${TEE_KANNE(k.nr)}</span>${chip(k)}</div>`).join("");
  const frei=stand.find(k=>k.frei), darf=teeHeute(t)&&begonnen&&kommt;
  const kommen=stand.filter(k=>!k.frei&&Number(k.tee_termin_id)===tid).map(k=>Number(k.nr));
  const text=darf&&frei?"Wer nimmt heute eine Kanne mit Bechern mit, spült alles und bringt beim nächsten Termin warmen Tee mit? Ganz freiwillig."
    :kommen.length?`Nach dem ${teeTypWort(t)} kann jemand Kanne ${kommen.join(" oder ")} für das nächste Mal übernehmen.`
    :"Ab Beginn des Termins kann eine Familie, deren Kind dabei ist, eine Kanne mit Bechern mitnehmen – ganz freiwillig.";
  const vmh=teeVormerkHtml(t,vm,kommt,begonnen);
  const fehlt=stand.some(k=>!k.frei&&Number(k.tee_termin_id)!==tid&&(hz(k.nr)||{}).nicht);   // v1042
  const fehltH=fehlt?`<div class="tee-fehlt" style="margin-top:8px"><b>${teeHeute(t)?"Heute":"Diesmal"} fehlt eine Kanne.</b> Habt ihr eine eigene Kanne? Dann bringt gern Tee mit.</div>`:"";
  return box(`${kopf("Tee-Staffel")}${text}${zeilen}${fehltH}${vmh}${darf&&frei?knopf(`Ich nehme ${TEE_KANNE(frei.nr)} mit`,`teeKanneNehmen(${Number(frei.nr)},${tid})`,true):""}`,/tee-vormerk-mein/.test(vmh)?"tee-vormerk-box-mein":"tee-kannen");
}
/* v1028: eine Box für beide Orte – Startkarte (tee-card) und Termin-Fenster (td-tee). Auf der Startkarte bleibt die bloße
   Übersicht eine Zeile zum Aufklappen (v926: Seite kurz halten); offen steht, was die Familie jetzt tun kann oder was kommt. */
async function teeKachelLoad(t,slotId){
  const slot=document.getElementById(slotId); if(!slot)return;
  if(!teeTermin(t)||(typeof terminVorbei==="function"&&terminVorbei(t))){ slot.innerHTML=""; return; }
  _teeOffen[Number(t.id)]=t;
  let stand=null, kommt=false, extra=null, vm=null, heute=null;
  try{ vm=await teeVormerkStand(t); }catch(e){}   // v1034: zuerst – nach Beginn teilt sie Vormerkungen zu
  try{ [stand,kommt,extra,heute]=await Promise.all([teeKannenStand(),teeKindKommt(t),teeExtraStand(t),teeHeuteStand(t)]); }catch(e){}
  const pre=slotId==="td-tee"?"tee-":"hk-tee-inhalt-";
  const h=teeKannenHtml(t,stand,kommt,extra,vm,heute).replace(/id="tee-/g,`id="${pre}`);
  if(!h){ slot.innerHTML=""; return; }
  const offen=slotId==="td-tee"||/-mein"/.test(h)||/teeKanneNehmen\(/.test(h)||/kommt mit Tee/.test(h)||/tee-extra-mein/.test(h)||/tee-vormerk-/.test(h)||/tee-fehlt/.test(h)||/-mein-nicht"/.test(h);
  if(offen){ slot.innerHTML=slotId==="td-tee"?h:`<div id="hk-tee">${h}</div>`; return; }
  const unterwegs=(stand||[]).filter(k=>!k.frei).length;
  slot.innerHTML=`<details class="tk-erledigt" id="hk-tee" style="margin-top:10px"><summary>🫖 Tee-Staffel: ${unterwegs?unterwegs+" unterwegs":"beide Kannen am Platz"}</summary>${h}</details>`;
}
async function _teeRpc(fn,body){
  try{ const r=await fetch(`${SB_URL}/rest/v1/rpc/${fn}`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!r.ok)return {ok:false};
    return {ok:true,v:await r.json()}; }catch(e){ return {ok:false,netz:true}; }
}
async function teeKanneNehmen(nr,terminId){
  const e=await _teeRpc("tee_kanne_nehmen",{p_nr:nr,p_termin_id:terminId,p_name:_helferName()});
  if(!e.ok){ toast(e.netz?"Kein Netz – nochmal versuchen":"Konnte nicht eintragen","err"); return; }
  if(e.v===false)toast("Die Kanne hat gerade jemand anderes genommen");
  else { try{navigator.vibrate&&navigator.vibrate(30);}catch(x){} if(typeof adlerDank==="function")adlerDank(); }
  _teeNeu(terminId);
}
async function teeKanneBringen(nr,terminId){
  const e=await _teeRpc("tee_kanne_bringen",{p_nr:nr,p_termin_id:terminId});
  if(!e.ok){ toast("Konnte nicht eintragen","err"); return; }
  try{navigator.vibrate&&navigator.vibrate(30);}catch(x){} if(typeof adlerDank==="function")adlerDank();
  _teeNeu(terminId);
}
async function teeKanneNichtBringen(nr,terminId){
  const e=await _teeRpc("tee_kanne_nicht_bringen",{p_nr:nr});
  if(!e.ok)toast("Austragen fehlgeschlagen – kein Netz?","err");
  _teeNeu(terminId);
}
function teeKanneNicht(terminId){ try{ localStorage.setItem(_teeNichtKey(terminId),"1"); }catch(e){} _teeNeu(terminId); }
/* Der offene Termin, so wie tdHelferLoad ihn bekam – ELTERN_TERMINE reicht nur 15 Termine weit. */
const _teeOffen={};
function _teeNeu(terminId){
  const t=_teeOffen[Number(terminId)];
  if(!t){ _helferReload(terminId); return; }
  teeKachelLoad(t,"td-tee"); teeKachelLoad(t,"tee-card");   // v1028
}
function helferTasksFuer(typ,t){
  const frei=(t&&Array.isArray(t.helfer_aufgaben))?t.helfer_aufgaben:[];
  /* v809: Aufgaben mit `immer` stehen bei ihren Termintypen auch ohne Freigabe da (Tee). */
  const immer=HELFER_AUFGABEN.filter(a=>a.immer&&a.typen.includes((t&&t.typ)||typ)&&!frei.some(x=>x&&x.t===a.t)).map(a=>({t:a.t,n:TEE_STANDARD}));
  return frei.filter(x=>x&&x.t).concat(immer).map(x=>{
    const v=HELFER_AUFGABEN.find(a=>a.t===x.t);
    const n=Math.max(1,Math.min(20,parseInt(x.n,10)||1));
    if(v)return Object.assign({},v,{n,extra:x.d||""});
    const text=String(x.t).replace(/^\S+\s+/,"");
    return {t:x.t,n,vor:0,kurz:()=>text,d:()=>x.d||"Das Trainerteam freut sich über Unterstützung."};
  });
}
function helferBeschreibung(a,t){ return a.d(t)+(a.extra?" "+a.extra:""); }
function _sbUid(){ try{const t=sbToken();return t?JSON.parse(atob(t.split(".")[1])).sub:null;}catch(e){return null;} }
function _helferName(){ const kids=window._elternKids||[]; const n=(kids[0]&&kids[0].kader&&kids[0].kader.name)?kids[0].kader.name:"Unsere"; return n+" Familie"; }
async function tdHelferLoad(t){
  const box=document.getElementById("td-helfer"); if(!box)return;
  if(t.datum<isoLokal()){box.innerHTML="";return;} // nur kommende Events
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/event_helfer?termin_id=eq.${t.id}&select=id,name,aufgabe,user_id&order=created_at.asc`,{headers:sbAuthHeaders()});if(r.ok)rows=await r.json();}catch(e){}
  const uid=_sbUid();
  const mine=new Set(rows.filter(x=>x.user_id===uid).map(x=>x.aufgabe));
  const list=rows.length?rows.map(x=>`<div style="display:flex;align-items:center;gap:6px;font-size:var(--s-text);padding:3px 0">
      <span style="flex:1">${esc(x.aufgabe)} · <b>${esc(x.name)}</b></span>
      ${x.user_id===uid?`<button class="btn btn-sm btn-d" onclick="tdHelferDel(${x.id},${t.id})" aria-label="Eintrag entfernen" style="flex:none;min-width:44px;justify-content:center">✕</button>`:""}
    </div>`).join(""):'<div style="font-size:var(--s-text);color:var(--text3)">Noch niemand eingetragen – mach den Anfang!</div>';
  /* Zeilen statt Chips: eine Beschreibung braucht Platz, und der Knopf muss sagen, worauf
     man sich einlaesst, BEVOR man tippt. Weisse Karte, deshalb feste helle Farbwerte. */
  const aufgaben=helferTasksFuer(t.typ,t);
  /* v662: Ohne Freigabe kein Bereich – ausser jemand hat sich schon eingetragen, dann bleibt
     die Liste, damit er sich wieder austragen kann. */
  if(!aufgaben.length&&!rows.length){box.innerHTML="";return;}
  const zahl={}; rows.forEach(x=>{zahl[x.aufgabe]=(zahl[x.aufgabe]||0)+1;});
  const buttons=aufgaben.map(a=>{const on=mine.has(a.t);const esct=a.t.replace(/'/g,"");
    const voll=!on&&(zahl[a.t]||0)>=a.n;
    if(voll)return `<div style="display:block;width:100%;margin-top:6px;padding:9px 11px;border:1.5px solid #e2e8f0;border-radius:10px;background:#f8fafc;box-sizing:border-box">
      <span style="font-size:var(--s-text);font-weight:700;color:#475569">${esc(a.t)} · voll (${a.n} von ${a.n})</span>
      <span style="display:block;font-size:var(--s-klein);color:#475569;margin-top:2px">Danke – hier ist schon genug Hilfe da.</span></div>`;
    return `<button onclick="${on?`tdHelferDelTask(${t.id},'${esct}')`:`tdHelferAdd(${t.id},'${esct}')`}" aria-pressed="${on?"true":"false"}" style="display:block;width:100%;text-align:left;margin-top:6px;padding:9px 11px;border-radius:10px;border:1.5px solid ${on?"#16a34a":"var(--rand-bedien)"};background:${on?"#f0fdf4":"#fff"};font-family:inherit;cursor:pointer">
      <span style="font-size:var(--s-text);font-weight:700;color:${on?"#15803d":"#334155"}">${on?"✓ ":""}${esc(a.t)} <span style="font-weight:600;color:#475569">· ${zahl[a.t]||0} von ${a.n}</span></span>
      <span style="display:block;font-size:var(--s-klein);font-weight:400;color:#475569;margin-top:2px;line-height:1.35">${esc(helferBeschreibung(a,t))}</span>
    </button>`;}).join("");
  box.innerHTML=`<div style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px">
    <div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px">🙌 Wer hilft mit?</div>
    <div style="font-size:var(--s-klein);color:#64748b;margin-bottom:6px">Tippe eine Aufgabe an, um dich (als „${esc(_helferName())}“) einzutragen. Nochmal tippen trägt dich wieder aus.</div>
    ${t.helfer_hinweis?`<div style="font-size:var(--s-klein);color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:7px 9px;margin-bottom:8px;line-height:1.4">💬 ${esc(t.helfer_hinweis)}</div>`:""}
    ${list}
    <div style="margin-top:8px">${buttons}</div>
    <!-- Freifeld: was die Liste nicht kennt. Der Text wird zur Aufgabe – deshalb das feste
         ✏️ davor, damit ein getipptes „Aufbau" nie zufaellig auf einen festen Aufgaben-
         schluessel faellt und dessen Knopf als angehakt erscheinen laesst. -->
    ${aufgaben.some(a=>!a.immer)?`<div style="display:flex;gap:6px;margin-top:8px">
      <!-- Rahmen dunkler als bei den Aufgaben-Zeilen darueber (#e2e8f0): einen Knopf erkennt
           man an seiner Beschriftung, ein LEERES Eingabefeld nur an seinem Rand – deshalb
           gilt hier die 3:1-Regel fuer Bedienelemente. #7d8b99 = 3,49:1 auf Weiss. -->
      <input id="helfer-eigen-td" maxlength="60" placeholder="Etwas anderes – was übernimmst du?" aria-label="Eigene Aufgabe eintragen" style="flex:1;min-width:0;min-height:44px;padding:9px;border:1.5px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);box-sizing:border-box" onkeydown="if(event.key==='Enter')tdHelferAddEigen(${Number(t.id)},this)">
      <button onclick="tdHelferAddEigen(${Number(t.id)},this)" aria-label="Eigene Aufgabe eintragen" class="btn" style="flex:none;min-width:52px;justify-content:center;font-size:var(--s-karte)">✓</button>
    </div>`:""}
  </div>`;
}
/* Der Ersatz-Termin braucht seit v420 auch den TYP: ohne ihn fiele die Liste nach dem
   Eintragen auf die Trainings-Auswahl zurück und Live-Ticker/Betreuung verschwänden
   mitten im Spieltag. Seit v427 hängt zusätzlich die Uhrzeit im Aufbau-Text daran.
   Deshalb zuerst der offene Termin-Dialog als Quelle; der Notnagel ganz unten kennt
   beides nicht und fällt bewusst auf den allgemeinen Satz zurück, statt etwas zu erfinden. */
function _helferReload(terminId){
  const t=(ELTERN_TERMINE||[]).find(x=>Number(x.id)===Number(terminId))
    ||((window._tdTermin&&Number(window._tdTermin.id)===Number(terminId))?window._tdTermin:null)
    ||{id:terminId,datum:isoLokal()};
  /* BEIDE Darstellungen nachziehen. Seit die Aufgaben auch in der grossen Kachel stehen,
     wuerde ein Eintrag aus der Kachel sonst erst beim naechsten Laden dort erscheinen –
     man tippt, und nichts passiert. Beide steigen aus, wenn ihr Platz gerade fehlt. */
  tdHelferLoad(t);
  if(typeof elternHelferKachelLoad==="function")elternHelferKachelLoad(t);
}
async function tdHelferAdd(terminId,task){
  /* Doppel-Tap-Sperre je AUFGABE, nicht global. Global hiess: wer eine Aufgabe antippt und
     innerhalb von 1,5 s noch etwas ins Freifeld schreibt, verliert den zweiten Eintrag –
     ohne Meldung. Seit es das Freifeld gibt, ist genau das der Normalfall. */
  const schl=terminId+"|"+task;
  if(!tdHelferAdd._busy)tdHelferAdd._busy=new Set();
  if(tdHelferAdd._busy.has(schl))return;
  tdHelferAdd._busy.add(schl); setTimeout(()=>tdHelferAdd._busy.delete(schl),1500);
  try{const r=await fetch(`${SB_URL}/rest/v1/event_helfer`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({termin_id:terminId,name:_helferName(),aufgabe:task})});if(!r.ok){toast("Konnte nicht eintragen","err");return;}}catch(e){toast("Netzwerkfehler","err");return;}
  try{navigator.vibrate&&navigator.vibrate(30);}catch(e){}
  adlerDank();   // v809: ein Herz fliegt herein – „Die Adler danken“
  _helferReload(terminId);
}
/* v809 PO 08.11.: „wenn jemand einen Helferbutton anklickt sollte ein Herz reingeflogen kommen mit dem Satz
   ‚die Adler danken‘. Schön animiert. vielleicht sogar mehrere solcher Sätze“. Nie zweimal derselbe Satz
   hintereinander. Ohne Bewegung (prefers-reduced-motion) wird es nur eingeblendet. Klicks gehen durch. */
const ADLER_DANK=["Die Adler danken! 💙","Danke, dass du mit anpackst!","Ohne euch läuft nichts – danke!","Starkes Team – auch am Spielfeldrand!","Die Kinder freuen sich – danke!","Ihr seid spitze – die Adler sagen danke!"];
let _adlerDankLetzt=-1;
function adlerDank(){
  let i=Math.floor(Math.random()*ADLER_DANK.length);
  if(ADLER_DANK.length>1&&i===_adlerDankLetzt)i=(i+1)%ADLER_DANK.length;
  _adlerDankLetzt=i;
  if(!document.getElementById("adler-dank-stil")){
    const st=document.createElement("style"); st.id="adler-dank-stil";
    st.textContent=`#adler-dank{position:fixed;inset:0;z-index:10090;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
#adler-dank .ad-herz{font-size:96px;line-height:1;filter:drop-shadow(0 6px 16px rgba(30,58,138,.35));animation:adFlug 2.4s cubic-bezier(.2,.8,.2,1) forwards}
#adler-dank .ad-text{background:#fff;color:#1e3a8a;font-weight:800;font-size:var(--s-karte,18px);padding:10px 18px;border-radius:999px;box-shadow:0 8px 24px rgba(15,23,42,.18);animation:adText 2.4s ease forwards;opacity:0;max-width:86vw;text-align:center}
#adler-dank .ad-klein{position:absolute;font-size:26px;animation:adFunke 1.6s ease-out forwards;opacity:0}
@keyframes adFlug{0%{transform:translateY(55vh) scale(.3) rotate(-20deg);opacity:0}30%{transform:translateY(0) scale(1.25) rotate(8deg);opacity:1}42%{transform:scale(.95) rotate(-4deg)}52%{transform:scale(1.08) rotate(0)}62%{transform:scale(1)}85%{opacity:1;transform:translateY(0) scale(1)}100%{transform:translateY(-18vh) scale(.8);opacity:0}}
@keyframes adText{0%,25%{opacity:0;transform:translateY(12px)}38%{opacity:1;transform:translateY(0)}85%{opacity:1}100%{opacity:0;transform:translateY(-8px)}}
@keyframes adFunke{0%{opacity:0;transform:translate(0,0) scale(.4)}25%{opacity:1}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1)}}
@media (prefers-reduced-motion:reduce){#adler-dank .ad-herz,#adler-dank .ad-text{animation:adRuhig 2.4s ease forwards}#adler-dank .ad-klein{display:none}@keyframes adRuhig{0%,100%{opacity:0}15%,85%{opacity:1}}}`;
    document.head.appendChild(st);
  }
  document.getElementById("adler-dank")?.remove();
  const el=document.createElement("div"); el.id="adler-dank";
  el.setAttribute("role","status"); el.setAttribute("aria-live","polite");
  const funken=[["-90px","-70px"],["95px","-60px"],["-70px","80px"],["80px","90px"],["0px","-120px"]].map(([dx,dy],k)=>`<span class="ad-klein" aria-hidden="true" style="--dx:${dx};--dy:${dy};animation-delay:${.7+k*.08}s">💙</span>`).join("");
  el.innerHTML=`<div class="ad-herz" aria-hidden="true">❤️</div><div class="ad-text">${esc(ADLER_DANK[i])}</div>${funken}`;
  document.body.appendChild(el);
  setTimeout(()=>{ if(el.parentNode)el.remove(); },2600);
}
/* Eigene Aufgabe: freier Text statt einer der vorgegebenen Zeilen. Kein prompt() – im
   Eltern-Bereich verbietet die Hausregel Systemdialoge (v415).
   Das Feld wird ueber das ausloesende ELEMENT gesucht, nicht ueber eine feste ID: seit die
   Aufgaben auch in der grossen Kachel stehen, koennen Kachel und Termin-Fenster gleichzeitig
   offen sein. getElementById haette dann immer das erste im Dokument geliefert – man tippt
   im Fenster und speichert den leeren Kasten der Kachel. */
async function tdHelferAddEigen(terminId,el){
  const feld=el&&(el.tagName==="INPUT"?el:el.parentElement&&el.parentElement.querySelector("input"));
  const txt=((feld&&feld.value)||"").trim().slice(0,60);
  if(!txt){ toast("Schreib kurz, was du übernimmst","err"); if(feld)feld.focus(); return; }
  const btn=(el&&el.tagName==="BUTTON")?el:null;
  if(btn)btn.disabled=true;
  await tdHelferAdd(terminId,"✏️ "+txt);
  if(btn)btn.disabled=false;
}
async function tdHelferDel(id,terminId){
  try{await fetch(`${SB_URL}/rest/v1/event_helfer?id=eq.${id}`,{method:"DELETE",headers:sbAuthHeaders()});}catch(e){if(typeof toast==="function")toast("Austragen fehlgeschlagen – kein Netz?","err");}
  _helferReload(terminId);
}
async function tdHelferDelTask(terminId,task){
  try{await fetch(`${SB_URL}/rest/v1/event_helfer?termin_id=eq.${terminId}&aufgabe=eq.${encodeURIComponent(task)}&user_id=eq.${_sbUid()}`,{method:"DELETE",headers:sbAuthHeaders()});}catch(e){if(typeof toast==="function")toast("Austragen fehlgeschlagen – kein Netz?","err");}
  _helferReload(terminId);
}
/* F1: Notfall-/Gesundheitskarte (Art. 9 DSGVO – Gesundheitsdaten). Eltern pflegen sie fürs
   eigene Kind; der Trainer sieht sie NUR lesend (RLS kn_trainer_read). Speichern nur mit
   ausdrücklicher Einwilligung; Widerruf durch Leeren der Karte. */
const NF_FIELDS=[
  {k:"notfallkontakt",l:"Notfallkontakt (Name)",ph:"z. B. Mama – Anna Muster"},
  {k:"notfall_tel",l:"Notfall-Telefon",ph:"z. B. 0170 …",tel:true},
  {k:"allergien",l:"Allergien",ph:"z. B. Nüsse, Insektenstiche",area:true},
  {k:"medikamente",l:"Medikamente / Bedarf",ph:"z. B. Asthmaspray in der Tasche",area:true},
  {k:"krankenversicherung",l:"Krankenversicherung",ph:"z. B. AOK"},
  {k:"blutgruppe",l:"Blutgruppe (optional)",ph:"z. B. 0+"},
  {k:"arzt",l:"Kinderarzt (optional)",ph:"Name / Telefon"},
  {k:"hinweise",l:"Weitere Hinweise",ph:"was das Trainerteam im Notfall wissen sollte",area:true}
];
async function notfallOpen(spielerId,name){
  let cur={};
  try{const r=await fetch(`${SB_URL}/rest/v1/kind_notfall?spieler_id=eq.${spielerId}&select=*`,{headers:sbAuthHeaders()});if(r.ok)cur=(await r.json())[0]||{};}catch(e){}
  document.getElementById("nf-modal")?.remove();
  const modal=document.createElement("div"); modal.id="nf-modal";
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const c=document.createElement("div");
  c.style.cssText="background:var(--surface);color:var(--text);max-width:480px;width:100%;margin:auto;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  const field=f=>`<label style="display:block;font-size:var(--s-text);font-weight:700;margin-top:10px">${f.l}</label>`+
    (f.area?`<textarea id="nf-${f.k}" rows="2" placeholder="${f.ph}" style="width:100%;margin-top:3px;padding:8px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);box-sizing:border-box;resize:vertical">${esc(cur[f.k]||"")}</textarea>`
      :`<input id="nf-${f.k}" type="${f.tel?"tel":"text"}" placeholder="${f.ph}" value="${esc(cur[f.k]||"")}" style="width:100%;margin-top:3px;padding:9px;border:1px solid var(--rand-bedien);border-radius:8px;font-family:inherit;font-size:var(--s-text);box-sizing:border-box">`);
  c.innerHTML=`
    ${mdlHead("nf-modal","🚑",`Notfallkarte · ${esc(name)}`,"","#dc2626")}
    <div style="font-size:var(--s-klein);color:var(--text3);margin-bottom:6px">Diese Angaben sieht ausschließlich das <b>Trainerteam</b> – schreibgeschützt, damit im Notfall am Platz alles griffbereit ist. Du kannst sie jederzeit ändern oder leeren.</div>
    ${NF_FIELDS.map(field).join("")}
    <label style="display:flex;gap:8px;align-items:flex-start;margin-top:14px;font-size:var(--s-text);background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px">
      <input id="nf-consent" type="checkbox" ${cur.einwilligung?"checked":""} style="margin-top:2px;width:18px;height:18px;flex:none">
      <span>Ich willige ein, dass diese <b>Gesundheitsdaten</b> zum Zweck der Notfallvorsorge gespeichert und dem Trainerteam angezeigt werden (Art. 9 DSGVO). Widerruf jederzeit durch Leeren der Karte.</span>
    </label>
    <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
      <button class="btn btn-p btn-sm" onclick="notfallSave(${spielerId})" style="flex:1;min-height:46px">Speichern</button>
      ${cur.spieler_id?`<button class="btn btn-sm btn-d" onclick="notfallClear(${spielerId})" style="min-height:46px">Karte leeren</button>`:""}
    </div>`;
  modal.appendChild(c); document.body.appendChild(modal);
}
async function notfallSave(spielerId){
  const consent=document.getElementById("nf-consent")?.checked;
  if(!consent){toast("Bitte zuerst der Speicherung zustimmen","err");return;}
  const body={spieler_id:spielerId,einwilligung:true,updated_at:new Date().toISOString()};
  NF_FIELDS.forEach(f=>{const v=(document.getElementById("nf-"+f.k)?.value||"").trim();body[f.k]=v||null;});
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_notfall?on_conflict=spieler_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify(body)});
    if(!r.ok){toast((typeof sbDeniedMsg==="function")?sbDeniedMsg(r):"Konnte nicht speichern","err");return;}
    document.getElementById("nf-modal")?.remove();
    toast("Notfallkarte gespeichert ✓");
  }catch(e){toast("Netzwerkfehler","err");}
}
async function notfallClear(spielerId){
  if(!await frageJaNein({emoji:"🚑",titel:"Notfallkarte leeren?",
    text:"Alle Angaben werden gelöscht – Kontakte, Allergien, Medikamente.",
    ja:"Leeren",ton:"rot"}))return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/kind_notfall?spieler_id=eq.${spielerId}`,{method:"DELETE",headers:sbAuthHeaders()});
    if(!r.ok){toast("Konnte nicht löschen","err");return;}
    document.getElementById("nf-modal")?.remove();
    toast("Notfallkarte geleert ✓");
  }catch(e){toast("Netzwerkfehler","err");}
}

/* v1022 · Charles 11.12.: Turnier in der Halle (termine.untergrund) – statt Wetter steht bei den Eltern der Schuh-Hinweis.
   Ohne Eintrag gilt der Titel („Hallenturnier …“), damit bestehende Termine nicht erst bearbeitet werden müssen. */
function elternHalle(t){ return !!t&&(t.untergrund==="halle"||t.untergrund==="kunstrasen_halle"||(t.untergrund==null&&t.typ==="turnier"&&/halle/i.test(String(t.titel||t.gegner||"")))); }
/* v1047 · Charles 20.12.: Hallenturnier auf Kunstrasen – kein Wetter wie in der Halle, aber Kunstrasenschuhe statt Hallenschuhen. */
function elternKunstrasenHalle(t){ return !!t&&t.untergrund==="kunstrasen_halle"; }
function elternHalleHinweis(elId,t){
  const el=document.getElementById(elId); if(!el)return;
  el.innerHTML=`<span class="halle-hinweis" style="display:inline-flex;align-items:center;gap:5px;font-size:var(--s-klein);color:var(--text);background:var(--surface2);border:var(--border);border-radius:20px;padding:3px 10px;margin-top:6px">${elternKunstrasenHalle(t)?"🏟️ Halle mit Kunstrasen – Kunstrasenschuhe (Multinocken), keine Hallenschuhe":"🏟️ Halle – Hallenschuhe mit heller Sohle"}</span>`;
}
/* v637: „Was muss mit?“ – feste Grundausstattung je Termin-Art. Die Schuhe richten sich nach dem
   Platz, wenn der Trainer ihn eingetragen hat (Halle / Kunstrasen / Rasen). */
function tdWasMussMit(t){
  if(!t||!["training","spiel","turnier"].includes(t.typ))return "";
  const pl=String(t.platz||"").toLowerCase(), halle=elternHalle(t);
  const schuhe=elternKunstrasenHalle(t)?"Fußballschuhe für Kunstrasen (Multinocken)"
    :(halle||/halle/.test(pl))?"Hallenschuhe mit heller Sohle"
    :/kunst/.test(pl)?"Fußballschuhe für Kunstrasen (Multinocken)"
    :/rasen/.test(pl)?"Fußballschuhe mit Nocken"
    :"Fußballschuhe (passend zum Platz)";
  const liste=["Schienbeinschoner",schuhe,"Trinkflasche mit Wasser (mit Namen)",halle?"Etwas Warmes zum Überziehen für die Pausen":"Wetterfeste Kleidung – bei Kälte lange Sachen drunter"];   // v1022: in der Halle kein Wetter
  if(t.typ==="turnier")liste.push("Etwas Kleines zu essen für die Pausen");
  return `<div style="border-top:var(--border);margin-top:12px;padding-top:10px">
    <div style="font-weight:700;font-size:var(--s-text);margin-bottom:4px">🎒 Was muss mit?</div>
    <ul style="margin:0;padding-left:20px;font-size:var(--s-text);color:var(--text);line-height:1.6">${liste.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>
    <button onclick="document.getElementById('td-modal').remove();if(typeof elternGespraechOpen==='function')elternGespraechOpen()" class="btn btn-link" style="margin-top:8px">Frage zum Termin? Trainerteam kontaktieren</button>
  </div>`;
}
/* ── Foto- & Video-Einwilligung (3 Stufen, DSGVO) ──
   Eltern entscheiden pro Kind getrennt: app-intern / Trainingsvideos / öffentlich.
   Zweckgebunden, dokumentiert (updated_at/by serverseitig), jederzeit widerrufbar.
   Stufe 1 spiegelt via DB-Trigger auf kader.foto_stadionheft_ok (Heft/Galerie/Edge-Function).
   v649 (Charles, 27.09.): „Öffentlich“ nennt Vereinsheft, Vereins-Website und Aushänge – soziale
   Netzwerke bleiben draußen. */
const FOTO_STUFEN=[
  {k:"intern",   emo:"🖼️", t:"App-intern (geschlossene Gruppe)", d:"Team-Galerie, Sammelkarte, „Die Kabine“ und das „Adler Nest“. Sichtbar nur für eingeloggte Eltern und das Trainerteam dieses Teams.", risk:"gering"},
  {k:"video",    emo:"🎥", t:"Trainingsvideos zur Analyse",       d:"Kurze Videoclips zur Technik-/Taktik-Analyse. Ausschließlich für das Trainerteam, nicht öffentlich, nach der Saison gelöscht.", risk:"mittel"},
  {k:"public_ok",emo:"🌍", t:"Öffentlich",                        d:"Für das Adler Nest, unser Vereinsheft, und die Vereins-Website. Dort erscheint dein Kind mit Vorname, Anfangsbuchstabe des Nachnamens und Jahrgang. Weil die Website für alle sichtbar ist, fragen wir dafür gesondert. Du kannst die Freigabe jederzeit zurücknehmen.", risk:"hoch"}
];
const FOTO_CONSENT_DEFAULT="Wir bitten um deine Einwilligung, Foto- und Videoaufnahmen deines Kindes im Rahmen des Vereinssports zu verwenden. Du entscheidest für jede der drei Stufen getrennt und kannst jede Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen. Die Teilnahme deines Kindes am Training und an Spielen ist unabhängig von dieser Einwilligung – ein „Nein“ hat keinerlei Nachteile. Rechtsgrundlage: Art. 6 Abs. 1 lit. a DSGVO sowie §§ 22, 23 KunstUrhG.";
async function elternFotoConsentTextLoad(){
  try{const r=await fetch(`${SB_URL}/rest/v1/team_config?select=foto_consent_text&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok){const t=((await r.json())[0]||{}).foto_consent_text; if(t&&t.trim())return t;}}catch(e){}
  return FOTO_CONSENT_DEFAULT;
}
async function elternFotoConsentOpen(spielerId,name){
  let cur={}; let txt=FOTO_CONSENT_DEFAULT;
  try{const r=await fetch(`${SB_URL}/rest/v1/foto_consent?spieler_id=eq.${spielerId}&select=*`,{headers:sbAuthHeaders()});if(r.ok)cur=(await r.json())[0]||{};}catch(e){}
  txt=await elternFotoConsentTextLoad();
  document.getElementById("fc-modal")?.remove();
  const modal=document.createElement("div"); modal.id="fc-modal";
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  /* PO: „Risiko gering/mittel/hoch" klang wie eine Warnung und schreckte ab. Wir benennen
     jetzt die REICHWEITE (sachlich, ohne Alarmfarben) – die Aufklärung bleibt vollständig,
     nur der Ton ist einladend statt abschreckend. */
  const riskCol={gering:"#0f766e",mittel:"#1d4ed8",hoch:"#b45309"};
  const riskTxt={gering:"nur im Team",mittel:"nur fürs Trainerteam",hoch:"auch außerhalb der App"};
  const row=s=>`<label style="display:flex;gap:10px;align-items:flex-start;padding:11px;border:var(--border);border-radius:10px;margin-top:8px;cursor:pointer">
    <input id="fc-${s.k}" type="checkbox" ${cur[s.k]?"checked":""} style="margin-top:2px;width:20px;height:20px;flex:none;accent-color:#7c3aed">
    <span style="flex:1">
      <span style="font-weight:700;font-size:var(--s-text)">${s.emo} ${s.t} <span style="font-size:var(--s-klein);font-weight:700;color:${riskCol[s.risk]}">· ${riskTxt[s.risk]}</span></span>
      <span style="display:block;font-size:var(--s-klein);color:var(--text3);margin-top:2px;line-height:1.5">${s.d}</span>
    </span></label>`;
  const upd=cur.updated_at?`<div style="font-size:var(--s-klein);color:var(--text3);margin-top:10px">Zuletzt aktualisiert: ${new Date(cur.updated_at).toLocaleDateString("de-DE")}${cur.updated_by?" · "+esc(cur.updated_by):""}</div>`:"";
  const c=document.createElement("div");
  c.style.cssText="background:var(--surface);color:var(--text);max-width:500px;width:100%;margin:auto;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  c.innerHTML=`
    ${mdlHead("fc-modal","📸",`Foto- &amp; Video-Freigabe · ${esc(name)}`,"","#0d9488")}
    <div style="font-size:var(--s-klein);color:var(--text2);line-height:1.6;background:var(--surface2);border:var(--border);border-radius:10px;padding:11px;margin:8px 0 4px">${esc(txt)}</div>
    ${FOTO_STUFEN.map(row).join("")}
    <div style="font-size:var(--s-klein);color:var(--text3);margin-top:10px;line-height:1.5">ℹ️ Bei <b>Gruppenfotos</b> zeigen wir dein Kind öffentlich nur, wenn <u>alle</u> abgebildeten Familien der Stufe „Öffentlich“ zugestimmt haben. Freiwillig &amp; jederzeit widerrufbar.</div>
    ${upd}
    <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
      <button class="btn btn-p btn-sm" onclick="elternFotoConsentSave(${spielerId})" style="flex:1;min-height:46px">Speichern</button>
      <button class="btn btn-sm btn-d" onclick="elternFotoConsentRevoke(${spielerId})" style="min-height:46px">Alles widerrufen</button>
    </div>`;
  modal.appendChild(c); document.body.appendChild(modal);
}
async function elternFotoConsentSave(spielerId){
  const body={spieler_id:spielerId};
  FOTO_STUFEN.forEach(s=>{body[s.k]=!!document.getElementById("fc-"+s.k)?.checked;});
  try{
    const r=await fetch(`${SB_URL}/rest/v1/foto_consent?on_conflict=spieler_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify(body)});
    if(!r.ok){toast((typeof sbDeniedMsg==="function")?sbDeniedMsg(r):"Konnte nicht speichern","err");return;}
    document.getElementById("fc-modal")?.remove();
    toast("Foto-Freigabe gespeichert ✓");
    if(window._elternKids&&typeof elternChecklistLoad==="function")elternChecklistLoad(window._elternKids);
  }catch(e){toast("Netzwerkfehler","err");}
}
async function elternFotoConsentRevoke(spielerId){
  if(!await frageJaNein({emoji:"📷",titel:"Alle Freigaben widerrufen?",
    text:"Dein Kind erscheint dann auf keinem Foto und in keinem Video mehr – auch nicht im geschützten Team-Bereich.\n\nDu kannst jederzeit wieder freigeben.",
    ja:"Widerrufen",ton:"rot"}))return;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/foto_consent?on_conflict=spieler_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({spieler_id:spielerId,intern:false,video:false,public_ok:false})});
    if(!r.ok){toast("Konnte nicht widerrufen","err");return;}
    document.getElementById("fc-modal")?.remove();
    toast("Alle Freigaben widerrufen ✓");
    if(window._elternKids&&typeof elternChecklistLoad==="function")elternChecklistLoad(window._elternKids);
  }catch(e){toast("Netzwerkfehler","err");}
}
async function tdRsvp(terminId,spielerId,status){
  /* v774: Auch im Termin-Fenster – beginnt der Termin in weniger als 24 Stunden, braucht eine Absage einen Grund. */
  let kommentar;
  if(status==="abgesagt"||status==="krank"){
    if(await rsvpPflichtGrund(terminId)){
      kommentar=await rsvpGrundFragen(status,true);
      if(kommentar===false)return;
    }
  }
  try{
    if(status===null){
      const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${terminId}&spieler_id=eq.${spielerId}`,{method:"DELETE",headers:sbAuthHeaders()});
      if(!r.ok){toast("Konnte nicht entfernen","err");return;}
    }else{
      const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?on_conflict=termin_id,spieler_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify(Object.assign({termin_id:terminId,spieler_id:spielerId,status,updated_at:new Date().toISOString()},kommentar?{kommentar}:{}))});
      if(!r.ok){toast("Konnte nicht speichern","err");return;}
    }
  }catch(e){toast("Netzwerkfehler","err");return;}
  tdNeuZeichnen(terminId); // Fenster bzw. aufgeklappte Karte frisch zeichnen (v950)
  /* v771: Die Liste hinter dem Fenster („Danach“, Karte „Nächster Termin“) zeigte weiter die alte Antwort, bis die Seite neu
     geladen wurde – PO 04.11.: abgesagt, aber als „Zusage“ angezeigt. Wie elternRsvp: Startseite neu laden. */
  if(typeof elternDashLoad==="function")elternDashLoad();
  /* Die Federn kommen erst nach dem Neuzeichnen: scheitert die Gutschrift, bleibt die gespeicherte Antwort trotzdem sichtbar. */
  if(status==="zugesagt"){ try{ const dd=await xpAward(spielerId,"rsvp","t"+terminId); if(dd>0)setTimeout(()=>toast(`${XP_ICON} +${dd} ${XP_LABEL} gesammelt!`),900); }catch(e){} }
}
/* v1024 · Charles 11.12.2026: „bei den Eltern, wo keine Zu- oder Absage vorlag, in der Terminkachel ein Hinweis: dein Kind
   ist diesmal leider nicht dabei, weil uns leider keine Rückmeldung vorlag.“ Antwort des Kindes zu einem Termin:
   "zugesagt" / "abgesagt" / "krank" / … oder "" (keine Rückmeldung); null, wenn sie sich nicht lesen ließ. */
async function elternRueckmeldung(terminId,spielerId){
  try{ const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=eq.${Number(terminId)}&spieler_id=eq.${Number(spielerId)}&select=status`,{headers:sbAuthHeaders()});
    if(!r.ok)return null; const z=await r.json(); return (z[0]&&z[0].status)||""; }catch(e){ return null; }
}
async function tdNomLoad(t,kids){
  const box=document.getElementById("td-nom"); if(!box)return;
  if(t.typ!=="spiel"&&t.typ!=="turnier"){box.innerHTML="";return;}
  const zeilen=[];
  for(const k of (kids||[])){
    const nm=esc((k.kader&&k.kader.name)||"Kind");
    try{
      const r=await fetch(`${SB_URL}/rest/v1/rpc/kind_nominierungsstatus`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler:k.spieler_id,p_datum:t.datum})});
      if(!r.ok)continue; const s=await r.json();
      if(!s||!s.ok)continue;
      let html;
      if(s.eingeteilt){
        // Trainer hat final entschieden.
        const rm=s.nominiert||s.status==="verletzt"?null:await elternRueckmeldung(t.id,k.spieler_id);   // v1024
        if(s.nominiert)          html=`<b style="color:#047857">✅ nominiert – dabei!</b>`;
        else if(s.status==="verletzt") html=`<b style="color:#dc2626">🩹 verletzt – diesmal Pause</b>`;
        else if(rm==="")         html=`<b style="color:#b45309">😕 diesmal leider nicht dabei – uns lag keine Rückmeldung vor</b>`;
        else if(rm==="abgesagt"||rm==="krank") html=`<b style="color:#64748b">❌ abgesagt – diesmal nicht dabei</b>`;
        else                     html=`<b style="color:#b45309">😌 diesmal pausiert</b>`;
        if(!s.nominiert&&s.grund) html+=`<div style="font-size:var(--s-klein);color:#64748b">${esc(s.grund)}</div>`;
      }else{
        // Noch keine Entscheidung – nicht als "pausiert" darstellen.
        html=`<span style="color:#64748b">📋 Aufstellung wählt der Trainer noch${s.zugesagt?` · <span style="color:#059669;font-weight:700">deine Zusage liegt vor 👍</span>`:``}</span>`;
      }
      zeilen.push(`<div style="font-size:var(--s-text);padding:3px 0">${nm}: ${html}</div>`);
    }catch(e){}
  }
  box.innerHTML=zeilen.length?`<div style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px"><div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px">📋 Kader-Nominierung</div>${zeilen.join("")}<div style="font-size:var(--s-klein);color:var(--text3);margin-top:5px">Deine Zusage zeigt dem Trainer, wer verfügbar ist. Den endgültigen Kader stellt er daraus zusammen.</div></div>`:"";
}
/* v666 PO: „Ich bleibe vor Ort: die Kachel zum Anklicken braucht den Vornamen des eigenen
   Kindes nicht. Es ist ja der Zugang des Elternteils." Ein Knopf je Elternteil statt einer je
   Kind; bei mehreren Kindern gilt er für alle eigenen Kinder des Termins. */
function betreuungKnopf(terminId,kids,mine,wo){
  const ids=(kids||[]).map(k=>k.spieler_id);
  if(!ids.length)return "";
  const stay=ids.some(id=>mine[id]===true);
  return `<button type="button" id="betreuung-knopf" onclick="betreuungSetzen(${terminId},[${ids.join(",")}],${stay?"false":"true"},'${wo}')" style="width:100%;min-height:48px;margin-top:6px;padding:11px;border:1.5px solid ${stay?"#059669":"var(--rand-bedien)"};border-radius:10px;background:${stay?"#059669":"#fff"};color:${stay?"#fff":"#334155"};font-family:inherit;font-size:var(--s-text);font-weight:700;cursor:pointer">${stay?"✅ Ich bleibe vor Ort":"🙋 Ich bleibe vor Ort"}</button>`;
}
async function betreuungSetzen(terminId,ids,stay,wo){
  let ok=true;
  for(const id of ids){
    try{
      const r=await fetch(`${SB_URL}/rest/v1/betreuung?on_conflict=termin_id,spieler_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({termin_id:terminId,spieler_id:id,will_stay:stay})});
      if(!r.ok)ok=false;
    }catch(e){ok=false;}
  }
  if(!ok){toast("Konnte nicht speichern","err");return;}
  toast(stay?"Danke – du bleibst vor Ort ✓":"Notiert – du bleibst nicht vor Ort");
  if(wo==="td"&&typeof terminDetailOpen==="function")tdNeuZeichnen(terminId); else elternDashLoad();
}
async function tdBetreuungLoad(t,kids){
  const box=document.getElementById("td-betreuung"); if(!box)return;
  const ids=(kids||[]).map(k=>k.spieler_id);
  let mine={}, board=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/betreuung?termin_id=eq.${t.id}&spieler_id=in.(${ids.join(",")})&select=spieler_id,will_stay`,{headers:sbAuthHeaders()});if(r.ok)(await r.json()).forEach(x=>mine[x.spieler_id]=x.will_stay);}catch(e){}
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/betreuung_board`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_termin:t.id})});if(r.ok)board=((await r.json())||[]).map(x=>x.name);}catch(e){}
  const toggles=betreuungKnopf(t.id,kids,mine,"td");
  const list=board.length?`<b style="color:#059669">${board.map(esc).join(", ")}</b>`:`<span style="color:#b45309;font-weight:700">noch niemand – bitte helft mit ⚠️</span>`;
  box.innerHTML=`<div style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px">
    <div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px">🙋 Betreuung beim Training</div>
    <div style="font-size:var(--s-text);margin-bottom:4px">Vor Ort: ${list}</div>${toggles}
</div>`;
}
/* v646: Grillhütte im Termin (md-kasse.js: ghDienste/ghDienstHtml) – ersetzt das Büdchen. */
async function tdBuedchenLoad(t){
  const box=document.getElementById("td-buedchen"); if(!box||typeof ghDienste!=="function")return;
  /* v668: zwei Familien je Termin – die eigene Zeile zuerst, dann eine zum Übernehmen. */
  const ds=(await ghDienste(366)).filter(x=>Number(x.termin_id)===Number(t.id));
  const d=ds.find(x=>x.eigene)||ds.find(x=>x.kann_uebernehmen)||ds[0];
  if(!d){ box.innerHTML=""; return; }
  if(typeof ghFamilieZu==="function"&&!d.familie)d.familie=await ghFamilieZu(d.dienst_id);   // v934: Name der Familie
  box.innerHTML=`<div style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px"><b style="font-size:var(--s-text)">🔥 Grillhütte</b>${(typeof ghElternChip==="function"?ghElternChip(d):ghChip(d.status))}</div>
    ${typeof ghZeitHtml==="function"?ghZeitHtml(t):""}${ghDienstHtml(d)}${(typeof ghVorlaeufig==="function"&&ghVorlaeufig(d.datum))?`<div class="gh-vorl" style="font-size:var(--s-klein);color:var(--text2);margin-top:6px">ℹ️ Termin noch vorläufig – der Spielplan der Rückrunde kann sich ändern.</div>`:""}</div>`;
}
// Alle kommenden Termine als Dialog + Kalender-Export (.ics) – gleiche Quelle wie die Liste.
let ELTERN_TERMINE=[];
// G5: Saison-Kalender-Abo – öffentliche Edge Function liefert ein live-aktualisiertes .ics.
const SEASON_ICS_HTTPS=SB_URL+"/functions/v1/season-ics";
const SEASON_ICS_WEBCAL="webcal://"+SB_URL.replace(/^https?:\/\//,"")+"/functions/v1/season-ics";
function saisonAboCopy(){
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(SEASON_ICS_HTTPS).then(()=>toast("Abo-Link kopiert ✓ – im Kalender 'Aus URL abonnieren' einfügen"),()=>toast("Kopieren nicht möglich","err"));
  else toast("Kopieren nicht möglich","err");
}
/* v741 (PO 04.10.): „Die Eltern müssen auch immer schon alle Termine in der Zukunft zu- und absagen können.“
   „Alle Termine“ lädt deshalb die ganze Saison (nicht nur die 15 der Startseite), zeigt je Kind den Stand mit
   👍/🤔/👎 zum direkten Antippen und öffnet per Tipp auf den Termin die Details. Abgesagte Termine tragen
   „🔴 Fällt aus“ mit Grund und keine Knöpfe. */
function _elAbgesagt(t){ return typeof terminFaelltAus==="function"&&terminFaelltAus(t); }
let _etRsvp={};
async function elternTermineOpen(){
  document.getElementById("et-modal")?.remove(); _etVerg={rows:[],fertig:false};
  const modal=document.createElement("div");
  modal.id="et-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-label","Alle Termine");
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10030;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal)modal.remove();};
  const c=document.createElement("div");
  c.style.cssText="background:var(--surface);color:var(--text);max-width:440px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  c.innerHTML=`${mdlHead("et-modal","📅","Alle Termine","Ganze Saison · Monatskalender · zu- und absagen · Kalender-Abo","#1e3a8a")}
    <div class="seg-ctrl et-reiter" role="group" aria-label="Kommende oder vergangene Termine" style="margin-bottom:10px">
      <button type="button" class="seg-btn active" data-r="k" aria-pressed="true" onclick="elternTermineReiter('k')">✓ Kommende</button>
      <button type="button" class="seg-btn" data-r="v" aria-pressed="false" onclick="elternTermineReiter('v')">Vergangene</button></div>
    <div id="et-vergangen" hidden></div>
    <div id="et-kommend">
    <div id="et-monat">${elternMonatHtml(ELTERN_TERMINE||[])}</div>
    <div id="et-liste" style="max-height:60vh;overflow-y:auto">${elternTermineListeHtml(ELTERN_TERMINE||[])}</div>

    <a href="${SEASON_ICS_WEBCAL}" style="display:block;text-align:center;width:100%;margin-top:8px;padding:11px;border:1.5px solid #16a34a;border-radius:10px;background:#f0fdf4;color:#15803d;font-family:inherit;font-size:var(--s-text);font-weight:700;text-decoration:none;box-sizing:border-box">🔔 Termine abonnieren (aktualisiert sich automatisch)</a>
    <button class="btn" onclick="saisonAboCopy()" style="width:100%;justify-content:center;margin-top:6px">🔗 Abo-Link kopieren (für Google/Apple Kalender)</button>
    </div>
    <button class="btn" onclick="document.getElementById('et-modal').remove()" style="width:100%;justify-content:center;margin-top:8px">Schließen</button>`;
  modal.appendChild(c);document.body.appendChild(modal);
  await elternTermineNachladen();
}
/* v1049 · Charles 20.12. (Entwurf freigegeben): „Die Eltern sollen auch vergangene Termine sehen können und dort Fotos und Videos
   hochladen.“ Reiter „Vergangene“ in „Alle Termine“: die Saison rückwärts, nach Monaten, je 20 Termine, dann „ältere laden“.
   Je Karte die Zahl der Fotos und Clips; „📸 Fotos“ öffnet die Galerie, „🎬 Clips“ den Termin mit dem Clip-Bereich.
   Abgesagte Termine grau, ohne Knöpfe. Keine Rückmeldung mehr. */
let _etVerg={rows:[],fertig:false};
function elternTermineReiter(r){
  document.querySelectorAll(".et-reiter .seg-btn").forEach(b=>{ const an=b.dataset.r===r; b.classList.toggle("active",an); b.setAttribute("aria-pressed",String(an)); b.textContent=(an?"✓ ":"")+(b.dataset.r==="k"?"Kommende":"Vergangene"); });
  const k=document.getElementById("et-kommend"), v=document.getElementById("et-vergangen");
  if(k)k.hidden=r!=="k"; if(v)v.hidden=r!=="v";
  if(r==="v"&&!_etVerg.rows.length&&!_etVerg.fertig)elternVergangeneLaden();
}
function _etSaisonBeginn(){ const d=new Date(); const y=d.getMonth()>=6?d.getFullYear():d.getFullYear()-1; return `${y}-07-01`; }
async function elternVergangeneLaden(){
  const box=document.getElementById("et-vergangen"); if(!box)return;
  if(!_etVerg.rows.length)box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text3);padding:10px 0">Lade vergangene Termine …</div>`;
  const heute=isoLokal(), ab=_etVerg.rows.length;
  let neu=[];
  try{ const r=await fetch(`${SB_URL}/rest/v1/termine?select=*&datum=lte.${heute}&datum=gte.${_etSaisonBeginn()}&typ=neq.trainermeeting&order=datum.desc,uhrzeit.desc.nullslast&limit=21&offset=${ab}`,{headers:sbAuthHeaders()});
    if(r.ok)neu=await r.json(); }catch(e){}
  neu=(neu||[]).filter(t=>t.datum<heute||(typeof terminVorbei==="function"&&terminVorbei(t)));
  _etVerg.fertig=neu.length<20; neu=neu.slice(0,20);
  const da=new Set((ELTERN_TERMINE||[]).map(t=>Number(t.id))); neu.forEach(t=>{ if(!da.has(Number(t.id)))ELTERN_TERMINE.push(t); });
  const ids=neu.map(t=>Number(t.id));
  if(ids.length){
    const zaehl=async(tab)=>{ try{ const r=await fetch(`${SB_URL}/rest/v1/${tab}?termin_id=in.(${ids.join(",")})&select=termin_id`,{headers:sbAuthHeaders()}); return r.ok?await r.json():[]; }catch(e){ return []; } };
    const [f,c]=await Promise.all([zaehl("termin_media"),zaehl("termin_clip")]);
    neu.forEach(t=>{ t._fotos=f.filter(x=>Number(x.termin_id)===Number(t.id)).length; t._clips=c.filter(x=>Number(x.termin_id)===Number(t.id)).length; });
  }
  _etVerg.rows=_etVerg.rows.concat(neu);
  if(document.getElementById("et-vergangen"))document.getElementById("et-vergangen").innerHTML=elternVergangeneHtml(_etVerg.rows,_etVerg.fertig);
}
function elternVergangeneHtml(rows,fertig){
  if(!rows.length)return `<div style="font-size:var(--s-text);color:var(--text3);padding:10px 0">In dieser Saison gab es noch keine Termine.</div>`;
  let mon="";
  const wt=["SO","MO","DI","MI","DO","FR","SA"];
  const html=rows.map(t=>{
    const d=new Date(t.datum+"T12:00:00"), m=t.datum.slice(0,7), ab=_elAbgesagt(t);
    const kopf=m!==mon?`<div class="et-v-monat" style="font-size:var(--s-text);font-weight:900;color:var(--text2);margin:12px 0 6px">${d.toLocaleDateString("de-DE",{month:"long",year:"numeric"})}</div>`:""; mon=m;
    const meta=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ};
    const titel=t.titel||t.gegner||meta.label||"Termin";
    const wo=t.typ==="training"?(t.platz||""):(String(t.ort||"").split(",").slice(-1)[0].replace(/^\s*\d{5}\s*/,"").trim());
    const zahl=ab?"fällt aus":[(t._fotos?`📸 ${t._fotos} ${t._fotos===1?"Foto":"Fotos"}`:""),(t._clips?`🎬 ${t._clips} ${t._clips===1?"Clip":"Clips"}`:"")].filter(Boolean).join(" · ")||"noch keine Fotos";
    const mitClips=["training","spiel","turnier"].includes(t.typ)&&typeof tcAktiv==="function"&&tcAktiv();
    return kopf+`<div class="et-v-karte" data-termin="${Number(t.id)}" style="border:1px solid #cbd5e1;border-radius:14px;padding:10px 12px;margin-bottom:8px;${ab?"opacity:.75;background:var(--surface2)":""}">
      <div style="display:flex;gap:10px;align-items:center"><div aria-hidden="true" style="flex:none;width:44px;text-align:center;font-weight:900;line-height:1.05;border-radius:8px;background:var(--surface2);padding:4px 0;font-size:var(--s-karte)">${d.getDate()}<span style="display:block;font-size:var(--s-klein);color:var(--text2)">${wt[d.getDay()]}</span></div>
        <div style="flex:1;min-width:0"><div style="font-weight:800;font-size:var(--s-text);${ab?"text-decoration:line-through":""}">${meta.icon} ${esc(titel)}</div><div class="et-v-zahl" style="font-size:var(--s-klein);color:var(--text2)">${[wo?esc(wo):"",zahl].filter(Boolean).join(" · ")}</div></div></div>
      ${ab?"":`<div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="btn et-v-fotos" onclick="galerieOpen(${Number(t.id)},'${esc(String(titel).replace(/'/g,""))}')" style="flex:1;min-height:44px;justify-content:center">📸 Fotos</button>${mitClips?`<button type="button" class="btn et-v-clips" onclick="terminDetailOpen(${Number(t.id)})" style="flex:1;min-height:44px;justify-content:center">🎬 Clips</button>`:""}</div>`}
    </div>`;
  }).join("");
  return html+(fertig?"":`<button type="button" class="btn et-v-mehr" onclick="elternVergangeneLaden()" style="width:100%;min-height:44px;justify-content:center;margin-top:4px">Ältere Termine laden</button>`);
}
async function elternTermineNachladen(){
  const heute=isoLokal(), kids=window._elternKids||[];
  let rows=null;
  try{ const r=await fetch(`${SB_URL}/rest/v1/termine?select=*&datum=gte.${heute}&order=datum.asc,uhrzeit.asc.nullslast&limit=300`,{headers:sbAuthHeaders()});
    if(r.ok)rows=(await r.json()).filter(t=>!(typeof terminVorbei==="function"&&terminVorbei(t))&&t.typ!=="trainermeeting"); }catch(e){}
  if(rows){
    // In ELTERN_TERMINE übernehmen, damit Termin-Details und Kalender-Export auch spätere Termine kennen
    const da=new Set((ELTERN_TERMINE||[]).map(t=>Number(t.id)));
    rows.forEach(t=>{ if(!da.has(Number(t.id)))ELTERN_TERMINE.push(t); else { const i=ELTERN_TERMINE.findIndex(x=>Number(x.id)===Number(t.id)); ELTERN_TERMINE[i]=t; } });
  }
  const liste=rows||ELTERN_TERMINE||[];
  _etRsvp={};
  const ids=liste.map(t=>Number(t.id)), kidIds=kids.map(k=>Number(k.spieler_id));
  if(ids.length&&kidIds.length){
    try{ const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=in.(${ids.join(",")})&spieler_id=in.(${kidIds.join(",")})&select=termin_id,spieler_id,status`,{headers:sbAuthHeaders()});
      if(r.ok)(await r.json()).forEach(x=>{ (_etRsvp[x.termin_id]=_etRsvp[x.termin_id]||{})[x.spieler_id]=x.status; }); }catch(e){}
  }
  const box=document.getElementById("et-liste"); if(box)box.innerHTML=elternTermineListeHtml(liste);
  const mb=document.getElementById("et-monat"); if(mb)mb.innerHTML=elternMonatHtml(liste);
}
/* v1009 (Charles 06.12., Bild freigegeben „Wie im Bild“): „Monatsansicht wie ein Kalender … in grün, orange oder rot meine zu- oder
   abgesagten Termine … mit einem Klick auf den Tag in die Terminkachel, um dort zu- oder abzusagen und Details zu sehen.“
   Sitzt in „Alle Termine“ über der Liste. Je Termin ein Schild mit Zeichen (Farbe nie allein): ✓ Zusage (grün), ✓ gestrichelt
   „gilt als zugesagt“ (Training ohne Antwort), ? unsicher (orange), × Absage oder krank (rot), ! Antwort fehlt (weiß, orange Rand),
   – fällt aus (grau, durchgestrichen). Mehrere Kinder: ein Streifen je Kind. Ein Tipp auf den Tag springt zur Terminkarte darunter. */
let _etMonat=null;
const ET_MON_ST={ja:["✓","#047857","#fff","#047857","solid"],gilt:["✓","#ecfdf5","#047857","#047857","dashed"],vl:["?","#b45309","#fff","#b45309","solid"],
  nein:["×","#b91c1c","#fff","#b91c1c","solid"],offen:["!","#fff","#c2410c","#c2410c","solid"],aus:["–","#e2e8f0","#475569","#94a3b8","solid"]};
function elternMonatStufe(t,st){ if(_elAbgesagt(t))return "aus"; if(st==="zugesagt")return "ja"; if(st==="unsicher")return "vl";
  if(st==="abgesagt"||st==="krank")return "nein"; return elternGiltZugesagt(t)?"gilt":"offen"; }
function elternMonatSchild(t){
  const kids=window._elternKids||[], rr=_etRsvp[t.id]||{}, kurz=t.typ==="training"?"Tr":((typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅"}).icon;
  const stufen=_elAbgesagt(t)||!kids.length?[elternMonatStufe(t,null)]:kids.map(k=>elternMonatStufe(t,rr[k.spieler_id]||null));
  const teil=stufen.map((x,i)=>{ const [z,bg,fg,rand,art]=ET_MON_ST[x];
    return `<span class="et-mon-st" data-stufe="${x}" style="flex:1;display:flex;align-items:center;justify-content:center;gap:1px;background:${bg};color:${fg};border:1.5px ${art} ${rand};${stufen.length>1?(i?"border-left:0;":"")+(i<stufen.length-1?"border-right-width:0;":""):""}min-height:20px;font-size:var(--s-klein);font-weight:800;line-height:1.1;${x==="aus"?"text-decoration:line-through;":""}">${x==="aus"?"":z}${stufen.length>1&&i<stufen.length-1?"":kurz}</span>`; }).join("");
  return `<span class="et-mon-termin" style="display:flex;border-radius:6px;overflow:hidden;margin-top:2px">${teil}</span>`;
}
function elternMonatHtml(rows){
  rows=(rows||[]).filter(t=>t&&t.datum&&t.typ!=="trainermeeting");
  const heute=isoLokal(), erst=heute.slice(0,7), letzt=rows.reduce((m,t)=>t.datum.slice(0,7)>m?t.datum.slice(0,7):m,erst);
  if(!_etMonat||_etMonat<erst)_etMonat=erst; if(_etMonat>letzt)_etMonat=letzt;
  const [j,m]=_etMonat.split("-").map(Number), tage=new Date(j,m,0).getDate(), vor=(new Date(j,m-1,1).getDay()+6)%7;
  const proTag={}; rows.forEach(t=>{ if(t.datum.slice(0,7)===_etMonat)(proTag[t.datum]=proTag[t.datum]||[]).push(t); });
  const offen=rows.filter(t=>t.datum>=heute&&elternMonatSchild(t).includes('data-stufe="offen"')).length;
  const nav=(d,dis,lbl,zeichen)=>`<button type="button" class="btn" ${dis?"disabled":""} aria-label="${lbl}" onclick="elternMonatBlaettern(${d})" style="width:48px;min-width:48px;justify-content:center;font-size:var(--s-teil)">${zeichen}</button>`;
  let zellen="";
  for(let i=0;i<vor;i++)zellen+="<span></span>";
  for(let d=1;d<=tage;d++){
    const iso=_etMonat+"-"+String(d).padStart(2,"0"), ts=proTag[iso]||[], ist=iso===heute;
    const rahmen=`border:1.5px solid ${ist?"#1e3a8a":"var(--rand-bedien,#cbd5e1)"};border-radius:8px;min-height:48px;padding:3px 2px;display:flex;flex-direction:column;align-items:stretch;background:var(--surface);color:var(--text);font-family:inherit`;
    const zahl=`<span style="font-size:var(--s-klein);font-weight:${ist?900:700};text-align:center">${d}</span>`;
    zellen+=ts.length?`<button type="button" class="et-mon-tag" data-datum="${iso}" onclick="elternMonatTag('${iso}')" aria-label="${new Date(iso+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long"})}: ${ts.map(t=>esc(t.titel||t.gegner||t.typ)).join(", ")}" style="${rahmen};cursor:pointer;min-width:0">${zahl}${ts.map(elternMonatSchild).join("")}</button>`
      :`<span class="et-mon-tag" style="${rahmen};opacity:.75">${zahl}</span>`;
  }
  const leg=(x,t)=>{ const [z,bg,fg,rand,art]=ET_MON_ST[x]; return `<span style="display:inline-flex;align-items:center;gap:4px;margin:2px 8px 2px 0"><span style="display:inline-flex;justify-content:center;min-width:22px;border-radius:5px;background:${bg};color:${fg};border:1.5px ${art} ${rand};font-size:var(--s-klein);font-weight:800">${z}</span>${t}</span>`; };
  return `<div class="et-kalender" style="margin:4px 0 12px">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">${nav(-1,_etMonat<=erst,"Vorheriger Monat","‹")}
      <h3 style="margin:0;font-size:var(--s-karte);font-weight:800">${new Date(j,m-1,1).toLocaleDateString("de-DE",{month:"long",year:"numeric"})}</h3>${nav(1,_etMonat>=letzt,"Nächster Monat","›")}</div>
    ${offen?`<div class="et-mon-offen" style="font-size:var(--s-klein);font-weight:700;color:#c2410c;margin-bottom:6px">❗ ${offen} ${offen===1?"Rückmeldung":"Rückmeldungen"} offen</div>`:""}
    <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;font-size:var(--s-klein);font-weight:700;color:var(--text3);text-align:center;margin-bottom:3px" aria-hidden="true"><span>Mo</span><span>Di</span><span>Mi</span><span>Do</span><span>Fr</span><span>Sa</span><span>So</span></div>
    <div class="et-mon-raster" style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px">${zellen}</div>
    <div style="font-size:var(--s-klein);color:var(--text2,#475569);margin-top:8px;line-height:1.5">${leg("ja","Zusage")}${leg("gilt",EL_GILT_TEXT)}${leg("vl","unsicher")}${leg("nein","Absage/krank")}${leg("offen","Antwort fehlt")}${leg("aus","fällt aus")}</div>
  </div>`;
}
function elternMonatBlaettern(d){
  const [j,m]=(_etMonat||isoLokal().slice(0,7)).split("-").map(Number), x=new Date(j,m-1+d,1);
  _etMonat=x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0");
  const mb=document.getElementById("et-monat"); if(mb)mb.innerHTML=elternMonatHtml(ELTERN_TERMINE||[]);
}
function elternMonatTag(iso){
  const z=document.querySelector(`#et-liste .et-termin[data-datum="${iso}"]`); if(!z)return;
  z.scrollIntoView({block:"start",behavior:"smooth"});
  z.style.outline="3px solid #1e3a8a"; z.style.outlineOffset="2px"; setTimeout(()=>{ z.style.outline=""; },2500);
  const b=z.querySelector("button"); if(b)b.focus({preventScroll:true});
}
function elternTermineListeHtml(rows){
  const kids=window._elternKids||[];
  if(!rows.length)return '<div style="font-size:var(--s-text);color:var(--text3);padding:10px 0">Aktuell sind keine Termine geplant.</div>';
  /* v995 (Charles 28.11.): „alle Termine an der Liste, gar nicht voneinander abgegrenzt“ – Kopf je Monat, darunter je Kalenderwoche */
  let mon="", kw="";
  return rows.map((t,i)=>{
    const d0=new Date(t.datum+"T12:00:00"), mNeu=t.datum.slice(0,7), kNeu=elternKw(d0);
    let kopf="";
    if(mNeu!==mon){ mon=mNeu; kw=""; kopf+=`<h3 class="et-monat" style="margin:${i?14:2}px 0 4px;font-size:var(--s-karte);font-weight:800;color:var(--text)">${d0.toLocaleDateString("de-DE",{month:"long",year:"numeric"})}</h3>`; }
    if(kNeu!==kw){ kw=kNeu; kopf+=`<div class="et-kw" style="margin:8px 0 2px;font-size:var(--s-klein);font-weight:700;color:#475569;border-bottom:1px solid var(--rand-bedien,#cbd5e1);padding-bottom:2px">KW ${kNeu.split("-")[1]}</div>`; }
    return kopf+elternTerminZeile(t,i,kids);
  }).join("");
}
function elternKw(d){ const x=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())); const tag=x.getUTCDay()||7; x.setUTCDate(x.getUTCDate()+4-tag);
  const j=x.getUTCFullYear(); return j+"-"+String(Math.ceil(((x-Date.UTC(j,0,1))/864e5+1)/7)).padStart(2,"0"); }
function elternTerminZeile(t,i,kids){ {
    const tm=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ,col:"#1e3a8a"};
    const td=new Date(t.datum+"T00:00:00"), twtag=["So","Mo","Di","Mi","Do","Fr","Sa"][td.getDay()], tzeit=elternZeitKurz(t);
    const aus=_elAbgesagt(t), rr=_etRsvp[t.id]||{};
    const kidRows=aus?`<div style="margin-top:4px">${typeof terminAbsageChip==="function"?terminAbsageChip(t):"🔴 Fällt aus"}</div>`:kids.map(k=>{
      const kd=k.kader||{}, st=rr[k.spieler_id]||null;
      const btns=Object.keys(EP_RSVP).map(s=>elternAntwortKnopf({s,on:st===s,klasse:"et-rsvp",name:kd.name,act:`elternTerminRsvp(${Number(t.id)},${Number(k.spieler_id)},'${s}')`})).join("");   // v840
      const stTxt=st&&EP_RSVP[st]?`${EP_RSVP[st].emo} ${EP_RSVP[st].lbl}`:elternGiltZugesagt(t)?"✓ "+EL_GILT_TEXT:"❗ offen";
      return `<div style="margin-top:6px"><div style="font-size:var(--s-klein);font-weight:700;color:#475569;margin-bottom:3px">${kids.length>1?esc(kd.name||"Kind")+" · ":""}${stTxt}</div><div style="display:flex;gap:5px">${btns}</div></div>`;
    }).join("");
    return `<div class="et-termin" data-id="${Number(t.id)}" data-datum="${esc(t.datum)}" style="padding:9px 6px;border-bottom:1px solid #f1f5f9${i===0?";background:#eff6ff;border-radius:8px":""}">
      <button type="button" onclick="document.getElementById('et-modal')?.remove();terminDetailOpen(${Number(t.id)})" class="btn btn-zeile">
        <span style="font-size:var(--s-teil);width:28px;text-align:center" aria-hidden="true">${tm.icon}</span>
        <span style="flex:1;min-width:0"><span style="display:block;font-weight:700;font-size:var(--s-text);${aus?"color:#64748b;":""}">${esc(t.titel||t.gegner||tm.label)}${i===0?' <span style="font-size:var(--s-klein);color:#2563eb;font-weight:800">· NÄCHSTER</span>':""}</span>
          <span style="display:block;font-size:var(--s-klein);color:#64748b">${twtag} ${td.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})}${tzeit?" · "+tzeit:""}${heimLabel(t)?" · "+heimLabel(t):""}${t.ort?" · "+esc(t.ort):""}${t.platz?" · 🏟️ "+esc(t.platz):""}</span></span>
        <span style="font-size:var(--s-klein);font-weight:700;color:${tm.col};background:${tm.col}18;border-radius:6px;padding:3px 7px;white-space:nowrap">${tm.label}</span>
      </button>${kidRows}</div>`;}
}
async function elternTerminRsvp(terminId,spielerId,status){
  const cur=(_etRsvp[terminId]||{})[spielerId]||null;
  if(cur===status){ if(typeof elternRsvpClear==="function")await elternRsvpClear(terminId,spielerId); }
  else await elternRsvp(terminId,spielerId,status);
  await elternTermineNachladen();
}
/* v1006 (Charles 06.12.): „bei jeder einzelnen Terminkachel einen Button ‚in meinen Kalender eintragen‘ – für alle Termine gibt es
   das Abo unter ‚Alle Termine‘“. Der Einmal-Export aller Termine ist entfallen: einmal übernommene Termine blieben bei Änderungen falsch
   im Handy stehen, das Abo zieht sie nach. elternIcsText baut die Datei (eine Quelle für einen und viele Termine). */
function elternIcsText(rows){
  /* v707: icsLocalStart/icsLocalPlus/icsEscape stammen aus md-spielbericht.js (Welle 2) */
  const dtStamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//SV Adler Dellbrück//U9//DE","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:Adler U9 Termine"];
  (rows||[]).forEach(t=>{
    const tm=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{label:t.typ};
    const time=(t.uhrzeit?String(t.uhrzeit).slice(0,5):"")||"17:00";
    const treff=t.treffzeit?String(t.treffzeit).slice(0,5):"";
    lines.push("BEGIN:VEVENT","UID:adler-"+t.id+"-"+t.datum+"@adler-u9","DTSTAMP:"+dtStamp,
      "DTSTART:"+icsLocalStart(t.datum,time),"DTEND:"+(t.uhrzeit&&t.uhrzeit_ende&&String(t.uhrzeit_ende)>String(t.uhrzeit)?icsLocalStart(t.datum,String(t.uhrzeit_ende).slice(0,5)):icsLocalPlus(t.datum,time,90)), // v729: echtes Ende
      "SUMMARY:"+icsEscape((_elAbgesagt(t)?"Fällt aus: ":"")+(tm.label||"Termin")+": "+(t.titel||t.gegner||tm.label||"")));
    if(_elAbgesagt(t))lines.push("STATUS:CANCELLED");   // v741: abgesagt bleibt im Kalender sichtbar, aber als abgesagt
    if(t.ort)lines.push("LOCATION:"+icsEscape(t.ort));
    if(treff)lines.push("DESCRIPTION:"+icsEscape("Treffen "+treff+" Uhr"));
    /* Erinnerung: 30 Minuten vor dem Treffen, ohne Treffzeit eine Stunde vor Beginn */
    const vor=treff&&treff<time?((+time.slice(0,2)*60+ +time.slice(3,5))-(+treff.slice(0,2)*60+ +treff.slice(3,5))+30):60;
    if(!_elAbgesagt(t))lines.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+icsEscape(tm.label||"Termin"),"TRIGGER:-PT"+vor+"M","END:VALARM");
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
function elternIstApple(){ const u=navigator.userAgent||""; return /iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&(navigator.maxTouchPoints||0)>1); }
async function elternTerminInKalender(id){
  if(typeof icsLocalStart!=="function"||typeof icsEscape!=="function"){toast("Der Kalender lädt noch – bitte gleich noch einmal tippen");return;}
  const t=(ELTERN_TERMINE||[]).find(x=>Number(x.id)===Number(id)); if(!t){toast("Termin nicht gefunden","err");return;}
  const text=elternIcsText([t]), name="adler-termin-"+String(t.datum)+".ics";
  const tipp="Tipp: Unter „Alle Termine“ gibt es das Abo – das aktualisiert sich bei Änderungen von selbst.";
  /* Android: Teilen-Menü zeigt alle Kalender-Apps zur Auswahl. iPhone: Datei öffnen → Apples Kalender mit Wahl des Kontos. */
  try{
    const file=new File([text],name,{type:"text/calendar"});
    if(!elternIstApple()&&navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:"Termin in den Kalender"}); toast(tipp); return; }
  }catch(e){ if(e&&e.name==="AbortError")return; }
  const blob=new Blob([text],{type:"text/calendar"});
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast("📅 Kalendertermin erstellt – "+tipp);
}
function elternKalenderKnopf(t){
  if(!t||_elAbgesagt(t)||(typeof terminVorbei==="function"&&terminVorbei(t)))return "";
  return `<button type="button" class="btn el-kal-knopf" onclick="elternTerminInKalender(${Number(t.id)})" style="width:100%;justify-content:center;margin-top:10px">📅 In meinen Kalender</button>`;
}
// Eltern-Betreuung beim Training: wer bleibt vor Ort. Alle Eltern sehen die Liste (betreuung_board).
async function elternBetreuungLoad(terminId,kids){
  const box=document.getElementById("betreuung-card"); if(!box)return;
  const ids=(kids||[]).map(k=>k.spieler_id);
  let mine={};
  try{const r=await fetch(`${SB_URL}/rest/v1/betreuung?termin_id=eq.${terminId}&spieler_id=in.(${ids.join(",")})&select=spieler_id,will_stay`,{headers:sbAuthHeaders()});if(r.ok)(await r.json()).forEach(x=>mine[x.spieler_id]=x.will_stay);}catch(e){}
  let board=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/betreuung_board`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_termin:terminId})});if(r.ok)board=((await r.json())||[]).map(x=>x.name);}catch(e){}
  const toggles=betreuungKnopf(terminId,kids,mine,"dash");
  const list=board.length?`<b style="color:#059669">${board.map(esc).join(", ")}</b>`:`<span style="color:#b45309;font-weight:700">noch niemand – bitte helft mit ⚠️</span>`;
  const inhalt=`<div style="font-size:var(--s-klein);color:#64748b;margin-bottom:6px">Mindestens ein Elternteil sollte während des Trainings vor Ort bleiben.</div>
    <div style="font-size:var(--s-text);margin-bottom:4px">Vor Ort: ${list}</div>
    ${toggles}`;
  /* v926 (Charles 21.11.: „Offenes bleibt groß“): Ist jemand vor Ort eingetragen, steht nur eine Zeile da; ein Tipp klappt auf. */
  box.innerHTML=board.length
    /* v1033 · Charles 13.12.: „Unten die Betreuung ist ausgeblendet. Man sieht zwar, wer da ist, aber ich selber sehe nicht mehr,
       dass ich mich dort auch melden kann.“ – solange die eigene Familie nicht eingetragen ist, sagt die Zeile es. */
    ?`<details class="tk-erledigt" style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:4px"><summary>✓ Betreuung: ${board.map(esc).join(", ")}${Object.values(mine).some(Boolean)?"":`<span class="bt-auch" style="font-weight:600;color:var(--text2)"> · Wir bleiben auch ›</span>`}</summary>${inhalt}</details>`
    :`<div style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:10px">
    <div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px">🙋 Betreuung beim Training</div>
    ${inhalt}
  </div>`;
}
/* Helfer-Aufgaben KOMPAKT in der grossen Termin-Kachel.
   PO: „Hilfe plane ich nicht so weit im Voraus als Eltern, sondern eher am Tag des Trainings,
   ob ich es zeitlich schaffe." Eine Entscheidung, die kurzfristig faellt, gehoert dorthin,
   wo man ohnehin zuerst hinsieht – nicht zwei Tipps tief im Termin-Fenster.
   Kompakt heisst hier: EINE Zeile je Aufgabe. Links was, rechts wann (oder wer schon).
   Die ausfuehrliche Fassung mit ganzen Saetzen bleibt im Termin-Fenster – dieselbe Sache
   in zwei Tiefen, wie bei den Rueckmelde-Knoepfen auch. */
async function elternHelferKachelLoad(t){
  const box=document.getElementById("helfer-card"); if(!box)return;
  const aufgaben=helferTasksFuer(t.typ,t);
  if(!aufgaben.length||(typeof terminVorbei==="function"&&terminVorbei(t))){box.innerHTML="";return;}
  let rows=[];
  try{const r=await fetch(`${SB_URL}/rest/v1/event_helfer?termin_id=eq.${t.id}&select=id,name,aufgabe,user_id&order=created_at.asc`,{headers:sbAuthHeaders()});if(r.ok)rows=await r.json();}catch(e){}
  const uid=_sbUid();
  const je={}; rows.forEach(x=>{(je[x.aufgabe]=je[x.aufgabe]||[]).push(x);});
  const namen=l=>l.length===1?esc(l[0].name):`${esc(l[0].name)} +${l.length-1}`;

  const zeilen=aufgaben.map(a=>{
    const wer=je[a.t]||[];
    const on=wer.some(x=>x.user_id===uid);
    const voll=!on&&wer.length>=a.n;   // v662: genug Helfer – kein weiterer Eintrag
    const esct=a.t.replace(/'/g,"");
    const zeit=a.vor?helferZeit(t,a.vor):"";
    /* Rechts steht das, was gerade zaehlt: solange niemand da ist die Uhrzeit (die
       entscheidet, ob ich es schaffe), danach der Name (der beantwortet die Frage schon). */
    const rechts=`<span style="color:${voll?"#475569":"#334155"};font-weight:700">${wer.length} von ${a.n}${voll?" · voll":""}</span>`
                 +(wer.length?` <span style="color:#15803d;font-weight:700">✓ ${namen(wer)}</span>`:zeit?` <span style="color:#475569">ab ${zeit} Uhr</span>`:"");
    if(voll)return `<div style="display:flex;align-items:center;gap:8px;width:100%;margin-top:6px;padding:10px 12px;min-height:44px;border:1.5px solid #e2e8f0;border-radius:12px;background:#f8fafc;box-sizing:border-box">
      <span style="flex:1;min-width:0;font-size:var(--s-text);font-weight:700;color:#475569">${esc(a.t.split(" ")[0])} ${esc(a.kurz(t))}</span>
      <span style="font-size:var(--s-klein);flex:none">${rechts}</span></div>`;
    return `<button onclick="${on?`tdHelferDelTask(${t.id},'${esct}')`:`tdHelferAdd(${t.id},'${esct}')`}" aria-pressed="${on?"true":"false"}" style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;min-height:44px;margin-top:6px;padding:8px 11px;border-radius:10px;border:1.5px solid ${on?"#16a34a":"var(--rand-bedien)"};background:${on?"#f0fdf4":"#fff"};font-family:inherit;cursor:pointer">
      <span style="flex:1;min-width:0;font-size:var(--s-text);font-weight:700;color:${on?"#15803d":"#334155"}">${on?"✓ ":""}${esc(a.t.split(" ")[0])} ${esc(a.kurz(t))}</span>
      <span style="font-size:var(--s-klein);flex:none">${rechts}</span>
    </button>`;}).join("");

  // Freie Eintraege (✏️ …) gehoeren dazu, sonst waeren sie in der Kachel unsichtbar.
  const feste=new Set(aufgaben.map(a=>a.t));
  const frei=rows.filter(x=>!feste.has(x.aufgabe));
  const freiHtml=frei.map(x=>`<div style="display:flex;align-items:center;gap:6px;font-size:var(--s-klein);color:#475569;padding:3px 2px">
      <span style="flex:1;min-width:0">${esc(x.aufgabe)} · <b>${esc(x.name)}</b></span>
      ${x.user_id===uid?`<button class="btn btn-sm btn-d" onclick="tdHelferDel(${x.id},${t.id})" aria-label="Eintrag entfernen" style="flex:none;min-width:44px;justify-content:center">✕</button>`:""}
    </div>`).join("");

  /* v926: Sind alle Aufgaben besetzt, steht nur eine Zeile da („✓ Wer hilft mit: Tee 2 von 2 · …“); ein Tipp klappt auf. */
  const alleVoll=aufgaben.every(a=>(je[a.t]||[]).length>=a.n);
  const kurzZeile=aufgaben.map(a=>`${esc(a.t.split(" ")[0])} ${(je[a.t]||[]).length} von ${a.n}`).join(" · ");
  box.innerHTML=`<${alleVoll?'details class="tk-erledigt"':'div'} style="border-top:1px solid #f1f5f9;margin-top:12px;padding-top:${alleVoll?4:10}px">
    ${alleVoll?`<summary>✓ Wer hilft mit: ${kurzZeile}</summary>`:""}
    <div style="font-weight:700;font-size:var(--s-text);margin-bottom:2px${alleVoll?";display:none":""}">🙌 Wer hilft mit?</div>
    <div style="font-size:var(--s-klein);color:#64748b;margin-bottom:2px">Ein Tipp genügt – nochmal tippen trägt dich wieder aus.</div>
    ${t.helfer_hinweis?`<div style="font-size:var(--s-klein);color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:6px 9px;margin-top:6px;line-height:1.4">💬 ${esc(t.helfer_hinweis)}</div>`:""}
    ${zeilen}
    ${freiHtml}
    <!-- Das Eingabefeld erscheint erst auf Tippen: sonst kostet es 44 px in einer Kachel,
         die schon lang ist – fuer etwas, das die wenigsten brauchen. -->
    ${aufgaben.some(a=>!a.immer)?`<button id="helfer-eigen-btn" onclick="elternHelferEigenAuf(${Number(t.id)})" class="btn btn-link" style="margin-top:6px">✏️ Etwas anderes eintragen</button>
    <div id="helfer-eigen-box" style="display:none;gap:6px;margin-top:2px">
      <input id="helfer-eigen-k" maxlength="60" placeholder="Was übernimmst du?" aria-label="Eigene Aufgabe eintragen" style="flex:1;min-width:0;min-height:44px;padding:9px;border:1.5px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);box-sizing:border-box" onkeydown="if(event.key==='Enter')tdHelferAddEigen(${Number(t.id)},this)">
      <button onclick="tdHelferAddEigen(${Number(t.id)},this)" aria-label="Eigene Aufgabe eintragen" class="btn" style="flex:none;min-width:52px;justify-content:center;font-size:var(--s-karte)">✓</button>
    </div>`:""}
  </${alleVoll?"details":"div"}>`;
}
function elternHelferEigenAuf(){
  const b=document.getElementById("helfer-eigen-box"); if(!b)return;
  b.style.display="flex";
  document.getElementById("helfer-eigen-btn")?.remove();
  document.getElementById("helfer-eigen-k")?.focus();
}
// Eltern-Feature-Tour: beim ersten Login einmal, jederzeit über ❓ neu.
/* v637: Der Rundgang war zehn Seiten lang – beim ersten Öffnen liest das niemand; fünf Karten.
   v658 (PO 28.09.: „… vor allen Dingen in der Eltern-App … eine geführte Tour durch die
   verschiedenen Bereiche“, Kachel „Geführt mit Zeiger“): Jeder Schritt zeigt jetzt auf die
   Stelle im Dashboard, statt sie zu beschreiben. Kurze Sätze, eine Sache je Schritt; fehlt ein
   Element (kein Termin, kein Ticker), steht der Schritt als Karte in der Mitte. Motor: core.js. */
/* Nur schließen, was offen ist: elternCatClose geht einen Verlaufsschritt zurück – bei
   geschlossenem Fenster hätte das die Seite verlassen. */
const _elZu=()=>{
  const ov=document.getElementById("el-cat-overlay");
  if(ov&&ov.style.display==="block"&&typeof elternCatClose==="function"){ try{ elternCatClose(); }catch(e){} }
  document.getElementById("td-modal")?.remove();
};
/* v862 (Charles 18.11., Bestandsaufnahme 3.9): sechs Schritte statt zwölf – der erste Besuch stapelte
   Einwilligung, Schrift-Hinweis, Tour mit zwölf Schritten und Push-Karte übereinander. Was wegfiel
   (Alles zum Termin, Zu erledigen, Liveticker, Freigaben) steht in der Hilfe. Der letzte Schritt bietet die
   Benachrichtigungen an; Push-Karte und Schrift-Hinweis kommen erst nach der Tour, nie zwei zugleich. */
const ELTERN_TOUR=[
  {emo:"🦅", t:"Willkommen bei den Adlern", vor:_elZu,
   d:"Hier läuft alles rund um dein Kind bei der U9 zusammen. Sechs kurze Schritte zeigen dir, wo was ist – du startest sie jederzeit über ⋯ und ❓ oben neu."},
  {emo:"👍", t:"Die nächsten Termine", sel:["#termin-card"], vor:_elZu,
   d:"Ganz oben steht der nächste Termin. Training gilt als zugesagt – sag nur ab, wenn dein Kind nicht kommt. Bei Spielen und Festivals tippst du auf Zu- oder Absage. Nochmal auf die gewählte Antwort tippen nimmt sie zurück. Ein Tipp auf den Termin zeigt Adresse, Route, „Was muss mit?“ und „Wer hilft mit?“. Unter „Alle Termine“ steht die ganze Saison als Monatskalender: jede Antwort mit Farbe und Zeichen, ein Tipp auf den Tag führt zum Termin."},
  {emo:"📌", t:"Für euch", sel:["#fuer-euch"],
   d:"Ganz oben steht alles, was gerade zu tun ist: eine fehlende Rückmeldung, die Mitbringliste, der Steckbrief, Aufgaben für euch. Zur Seite wischen zeigt die nächste Karte; ✕ blendet aus, was erledigt ist."},
  {emo:"🎮", t:"Für die Kinder", sel:['button[onclick="elternKabineStart()"]'],
   d:"In der Kabine darf dein Kind spielen: Quiz, Missionen, Sammelalbum – zurück geht es nur mit dem Kabinen-Code vom Trainerteam. Darunter: die Kinder-App fürs eigene Gerät und die Karte deines Kindes, ohne Bewertungszahlen."},
  {emo:"🗣️", t:"Trainerteam erreichen", sel:['button[onclick="elternCatOpen(\'kontakt\')"]'],
   d:"Fragen, Hinweise, ein Elterngespräch: So erreichst du uns direkt."},
  {emo:"❓", t:"Hilfe, Schrift und Mein Konto", sel:["#ep-menue-knopf"],
   d:"Oben rechts unter ⋯: ❓ startet diese Tour neu, „A“ macht die Schrift größer, 🌙 schaltet den dunklen Modus, ⚙️ „Mein Konto“ bündelt Angaben, Passwort, Benachrichtigungen und deine Daten. Viel Spaß bei den Adlern!"},
];
function elternTourMaybe(){ try{if(localStorage.getItem("adler_eltern_tour"))return;}catch(e){} elternTourStart(); }
/* v862: Der letzte Schritt bietet an, was für dieses Handy passt: einschalten, die iPhone-Anleitung oder die Sperre lösen. */
async function elternTourStart(){
  let fall=null; try{ if(typeof pushKartenFall==="function")fall=await pushKartenFall(); }catch(e){}
  const extra={aus:{text:"🔔 Benachrichtigungen einschalten",fn:"elternTourPushAn()"},ios:{text:"🔔 Benachrichtigungen auf dem iPhone",fn:"fuehrungEnde();pushAnleitung('ios')"},gesperrt:{text:"🔔 Benachrichtigungen freigeben",fn:"fuehrungEnde();pushAnleitung('gesperrt')"}}[fall];
  const schritte=ELTERN_TOUR.map((x,i)=>i===ELTERN_TOUR.length-1&&extra?Object.assign({},x,{extra}):x);
  fuehrungStart(schritte,{schluessel:"adler_eltern_tour",ende:()=>{ _elZu(); if(typeof elternPushHinweis==="function")elternPushHinweis(); }});
}
async function elternTourPushAn(){
  if(typeof fuehrungLaeuft==="function"&&fuehrungLaeuft())fuehrungEnde();
  const ok=typeof pushSubscribe==="function"?await pushSubscribe("parent"):false;
  if(ok){ if(typeof elternPushHinweis==="function")elternPushHinweis(); if(typeof pushTest==="function")setTimeout(()=>pushTest(null),400); }
}
function elternTourClose(){ if(typeof fuehrungLaeuft==="function"&&fuehrungLaeuft())fuehrungEnde(); else { try{localStorage.setItem("adler_eltern_tour","1");}catch(e){} } }
// Adler-Karte des eigenen Kindes (Eltern-Sicht): Daten kommen aus der security-definer
// RPC my_child_card (kein Direktzugriff auf geschützte Tabellen). Baut dieselbe d-Struktur
// wie adlerCardData und rendert mit adlerCardDraw.
function adlerCardDataFromChild(p){
  /* v563: Ohne Bewertung werden Stärken nicht geraten. Alle Werte stünden auf 0, und die
     Sortierung würde daraus trotzdem drei „stärkste" Merkmale machen – eine Aussage über
     ein Kind, die niemand getroffen hat. Dann lieber keine Merkmale und ein eigenes Thema.

     v593: Auf dem Kindergerät kommt die Karte aus my_child_card_kind() und bringt statt
     der Bewertungswerte nur die drei stärksten Merkmale als Schlüssel mit – dieselbe
     Karte, aber die Zahlen bleiben in der Datenbank. Beide Formen laufen hier zusammen. */
  let keys, bewertet, dim=null;
  if(p.staerken!==undefined){
    keys=(Array.isArray(p.staerken)?p.staerken:(typeof p.staerken==="string"?safeParse(p.staerken,[]):[]))
      .filter(k=>CARD_BADGES[k]).slice(0,3);
    bewertet=keys.length>0;
    dim=bewertet&&typeof feldDimVon==="function"?feldDimVon(keys[0]):null;
  }else{
    const v=typeof p.radios==="string"?safeParse(p.radios,{}):(p.radios||{});
    bewertet=Object.keys(v).length>0;
    keys=typeof staerkenAus==="function"?staerkenAus(v):[];   // v636: eine Regel für alle Geräte
    dim=keys.length&&typeof feldDimVon==="function"?feldDimVon(keys[0]):null;
  }
  const tw1=typeof kartenTorwart==="function"?kartenTorwart(p):!!p.tw;   // v757
  const theme=tw1?CARD_THEMES.keeper:(bewertet?(CARD_THEMES[dim]||CARD_THEMES.tech):CARD_THEMES.neu);
  const posMap={aufpasser:"Aufpasser",jaeger:"Jäger",flitzer_l:"Flitzer",flitzer_r:"Flitzer"};
  const pos=p.lieblingsposition||(tw1?"Torwart":(posMap[p.snap_position]||p.prim_rolle||"Allrounder"));
  const fussMap={L:"linker Fuß",R:"rechter Fuß",B:"beidfüßig"};
  const s=p.stats||{};
  return {name:p.name,nr:p.nr,tw:tw1,geb:p.geb,fotoPath:p.foto_path,pos:cardPosLabel(pos),
    fuss:fussMap[p.starker_fuss||p.strong_foot]||"",
    alter:p.geb?homeAlter(p.geb):(p.age||null), spitzname:p.spitzname||null,
    badges:bewertet?keys.map(k=>CARD_BADGES[k]):[],theme,
    counts:{tore:s.tore||0,paraden:s.paraden||0,aktionen:s.aktionen||0,spiele:s.spiele||0,trainings:s.trainings||0,quizRichtig:s.quizRichtig||0,quizBloecke:s.quizBloecke||0}};
}
async function elternCardOpen(spielerId){
  let p=null;
  /* Auf dem Kindergerät die Fassung ohne Bewertungswerte. my_child_card() lässt eine
     Kind-Sitzung ohnehin nicht durch – dort antwortete die Kachel „Meine Karte" sonst
     mit einer Fehlermeldung. */
  /* v636: Auch Eltern bekommen die Fassung ohne Bewertungswerte. my_child_card() schickte die
     16 Einzelwerte über die Leitung – nicht gezeichnet, aber in den Entwicklerwerkzeugen lesbar.
     Was ein Elternteil nicht sehen soll, gehört nicht in die Antwort (Regel aus v593). */
  const rpc="my_child_card_kind";
  try{const r=await fetch(`${SB_URL}/rest/v1/rpc/${rpc}`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler:spielerId})});if(r.ok)p=await r.json();}catch(e){}
  if(!p){toast("Karte konnte nicht geladen werden","err");return;}
  /* v563: Früher sperrte hier eine rote Meldung die Karte ganz ab, wenn es noch keine
     Bewertung gab. Nach dem Saisonstart – der räumt die Bewertungen ins Archiv – traf das
     jedes Kind: die Kachel „Meine Karte" versprach etwas und antwortete mit einem Fehler.
     Die Karte braucht die Bewertung aber nur für die drei Stärken. Name, Nummer, Foto und
     die Zähler stehen ohne sie; wo die Stärken hingehören, sagt die Karte, dass sie noch
     kommen. */
  const d=adlerCardDataFromChild(p); d.spielerId=spielerId; elternCardShow(d);
}
async function elternCardShow(d){
  const W=500,H=780;
  const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext("2d");
  let rawPhoto=null;
  function render(){ adlerCardDraw(ctx,W,H,d,rawPhoto); canvas.toBlob(b=>{adlerCardBlob=b;},"image/png"); }
  render();
  const modal=document.createElement("div");
  modal.id="adler-card-modal";
  // z-index über der Kabine (10050), damit die Karte auch aus dem Kinder-Modus sichtbar ist.
  /* v566 – PO: „Die Sammelkarte ist nicht ganz sichtbar." `justify-content:center` mit
     `overflow:auto` schneidet oben ab, was nicht passt – der überstehende Teil liegt VOR dem
     Anfang des Scrollbereichs und ist unerreichbar. Ein Innenkasten mit `margin:auto` zentriert,
     solange Platz ist, und scrollt, sobald keiner mehr ist. */
  modal.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:10060;display:flex;flex-direction:column;padding:16px;overflow-y:auto";
  modal.onclick=e=>{if(e.target===modal||e.target===innen)modal.remove();};
  const innen=document.createElement("div");
  innen.style.cssText="margin:auto;display:flex;flex-direction:column;align-items:center;gap:14px;width:100%";
  modal.appendChild(innen);
  canvas.style.cssText="max-width:100%;width:300px;height:auto;border-radius:20px;box-shadow:0 12px 40px rgba(0,0,0,.5)";
  const cardWrap=cardHoloWrap(canvas); // FUT 2.0: Foil-Overlay über der Karte
  innen.appendChild(cardWrap);
  cardApplyGlow(canvas, d.counts&&d.counts.trainings); // Meilenstein-Glanz (Zähler kommen aus der RPC)
  const bar=document.createElement("div");
  bar.style.cssText="display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
  /* v609: In der Kabine kein „Teilen" – es öffnet das Teilen-Menü des Handys mit WhatsApp und
     den Kontakten der Eltern. */
  const inKabine=(typeof isKidsMode!=="undefined"&&isKidsMode);
  bar.innerHTML=`${inKabine?"":`<button class="btn btn-p" onclick="adlerCardShare()"><i class="ti ti-share"></i>Karte teilen</button>`}
    <button class="btn" onclick="document.getElementById('adler-card-modal').remove()">Schließen</button>`;
  innen.appendChild(bar);
  document.body.appendChild(modal);
  /* v744: Sonderkarten (Spieltag, Kapitän, Moment) unter der eigenen Karte (seit v745 auch in der Team-Galerie für alle) */
  if(d.spielerId&&typeof sonderkartenStreifen==="function")sonderkartenStreifen(d.spielerId,innen);
  // Federn-Stand → Karten-Skin (in render() gebacken) + Foil-Tier + Unboxing-Feier + Skin-Galerie
  if(d.spielerId){ xpTotal(d.spielerId).then(f=>{ if(document.getElementById("adler-card-modal")){ d.federn=f; render(); cardHoloSetTier(cardWrap,cardSkinFor(f)); cardTierCelebrateMaybe(cardWrap,d.spielerId,f); modal.appendChild(cardSkinGalleryEl(f)); } }).catch(()=>{}); }
  if(d.fotoPath){ const img=await fotoLoadImage(d.fotoPath); if(img&&document.getElementById("adler-card-modal")){ rawPhoto=img; render(); } }
}

/* Gegner-Vorbericht (Prematch-Muster): letzte Duelle + Bilanz aus der eigenen Termin-
   Historie – nur Ergebnisse, keine Kindernamen. Ergebnis-Format "a:b" aus Adler-Sicht. */
/* ═══ v660: Meine Angaben ═══
   PO 28.09.: „… Name, Handy, E-Mail, Geburtsdatum, damit wir auch den Eltern als Teil der
   Mannschaft gratulieren können. Vom Kind brauchen wir das auch.“
   Die E-Mail steht im Konto und wird nur angezeigt. Die Angaben sehen das Elternteil selbst
   und das Trainerteam (RLS eltern_angaben). Den Geburtstag des Kindes schreibt die Funktion
   eltern_kind_geburtstag – der Kader bleibt für Eltern sonst nur lesbar. */
async function elternAngabenOpen(){
  document.getElementById("angaben-modal")?.remove();
  let a={};
  // v729: nur die eigene Zeile – mit Trainerrechten käme sonst die erste fremde (siehe elternChecklistLoad)
  const uid=typeof sbUid==="function"?sbUid():null;
  if(uid)try{const r=await fetch(`${SB_URL}/rest/v1/eltern_angaben?user_id=eq.${encodeURIComponent(uid)}&select=vorname,nachname,handy,geburtstag,abholadresse`,{headers:sbAuthHeaders()});if(r.ok)a=((await r.json())||[])[0]||{};}catch(e){}
  const kids=window._elternKids||[];
  let mail="";
  try{const s=(typeof sbSession==="function")?sbSession():null;const pl=s&&s.access_token?JSON.parse(atob(s.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))):null;mail=(pl&&pl.email)||"";}catch(e){}
  const feld="width:100%;min-height:48px;padding:10px 12px;margin:4px 0 12px;border:1px solid var(--rand-bedien);border-radius:10px;box-sizing:border-box;font-family:inherit;font-size:var(--s-karte);background:var(--surface);color:var(--text)";
  const lbl="font-size:var(--s-text);color:var(--text);font-weight:600";
  const m=document.createElement("div");m.id="angaben-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Meine Angaben");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10001;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  const kindFelder=kids.map(k=>{const kd=k.kader||{};
    return `<label for="ang-kgeb-${k.spieler_id}" style="${lbl}">Geburtstag von ${esc(kd.name||"deinem Kind")}</label>
      <input id="ang-kgeb-${k.spieler_id}" type="date" data-alt="${esc(kd.geb||"")}" value="${esc(kd.geb||"")}" style="${feld}">`;}).join("");
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:18px;max-width:420px;width:100%;margin:auto">
    ${mdlHead("angaben-modal","👤","Meine Angaben","Für Rückfragen des Trainerteams und zum Gratulieren","#1e3a8a")}
    <div style="font-size:var(--s-text);color:var(--text);line-height:1.5;margin-bottom:12px">Das sieht nur das Trainerteam – keine anderen Eltern, nicht die Kinder, nichts davon wird veröffentlicht. Jedes Elternteil trägt seine eigenen Angaben ein.</div>
    <div style="display:flex;gap:10px">
      <div style="flex:1;min-width:0"><label for="ang-vor" style="${lbl}">Vorname</label><input id="ang-vor" autocomplete="given-name" maxlength="60" value="${esc(a.vorname||"")}" style="${feld}"></div>
      <div style="flex:1;min-width:0"><label for="ang-nach" style="${lbl}">Nachname</label><input id="ang-nach" autocomplete="family-name" maxlength="60" value="${esc(a.nachname||"")}" style="${feld}"></div>
    </div>
    <label for="ang-handy" style="${lbl}">Handynummer</label>
    <input id="ang-handy" type="tel" inputmode="tel" autocomplete="tel" maxlength="25" placeholder="z. B. 0171 1234567" value="${esc(a.handy||"")}" style="${feld}">
    <label for="ang-mail" style="${lbl}">E-Mail</label>
    <input id="ang-mail" type="email" value="${esc(mail)}" readonly aria-readonly="true" style="${feld};background:var(--surface2);color:var(--text)">
    <label for="ang-geb" style="${lbl}">Dein Geburtstag</label>
    <input id="ang-geb" type="date" value="${esc(a.geburtstag||"")}" style="${feld}">
    <label for="ang-abhol" style="${lbl}">🏠 Abholadresse für Fahrgemeinschaften <span style="font-weight:400;color:var(--text2)">(freiwillig)</span></label>
    <input id="ang-abhol" autocomplete="street-address" maxlength="160" placeholder="Straße Nr., PLZ Ort" value="${esc(a.abholadresse||"")}" style="${feld};margin-bottom:2px">
    <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:12px">Wird vorgeschlagen, wenn ihr eine Mitfahrt sucht. Sieht nur die Familie, die eure Anfrage annimmt – und das Trainerteam.</div><!-- v1001 -->
    ${kindFelder}
    <div id="ang-fehler" role="alert" style="font-size:var(--s-text);color:var(--red);min-height:18px;margin-bottom:6px"></div>
    <button id="ang-save" class="btn btn-p" onclick="elternAngabenSave(this)" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)">Angaben speichern</button>
    <button class="btn btn-link" onclick="document.getElementById('angaben-modal').remove()" style="width:100%;justify-content:center;margin-top:8px">Abbrechen</button>
  </div>`;
  document.body.appendChild(m);
}
function _angHandyOk(h){ return !h||/^[0-9 +()\/-]{6,25}$/.test(h); }
async function elternAngabenSave(btn){
  const w=id=>(document.getElementById(id)?.value||"").trim();
  const f=document.getElementById("ang-fehler");
  const body={vorname:w("ang-vor")||null,nachname:w("ang-nach")||null,handy:w("ang-handy")||null,geburtstag:w("ang-geb")||null,updated_at:new Date().toISOString()};
  if(document.getElementById("ang-abhol"))body.abholadresse=w("ang-abhol").slice(0,160)||null;   // v1001
  if(!_angHandyOk(body.handy)){ if(f)f.textContent="Die Handynummer bitte nur mit Ziffern, Leerzeichen, + oder /."; return; }
  if(body.geburtstag&&body.geburtstag>isoLokal()){ if(f)f.textContent="Der Geburtstag liegt in der Zukunft."; return; }
  if(btn){btn.disabled=true;btn.textContent="Speichere …";}
  const zurueck=()=>{if(btn){btn.disabled=false;btn.textContent="Angaben speichern";}};
  try{
    const r=await fetch(`${SB_URL}/rest/v1/eltern_angaben?on_conflict=user_id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(body)});
    if(!r.ok){ if(f)f.textContent="Speichern hat nicht geklappt. Bitte gleich noch einmal versuchen."; return zurueck(); }
    for(const k of (window._elternKids||[])){
      const el=document.getElementById("ang-kgeb-"+k.spieler_id); if(!el)continue;
      const v=el.value; if(!v||v===el.dataset.alt)continue;
      const rr=await fetch(`${SB_URL}/rest/v1/rpc/eltern_kind_geburtstag`,{method:"POST",headers:sbAuthHeaders(),body:JSON.stringify({p_spieler_id:k.spieler_id,p_geb:v})});
      if(!rr.ok){ if(f)f.textContent=`Der Geburtstag von ${(k.kader&&k.kader.name)||"deinem Kind"} passt nicht zur U9 – bitte prüfen.`; return zurueck(); }
      if(k.kader)k.kader.geb=v;
    }
  }catch(e){ if(f)f.textContent="Keine Verbindung. Bitte gleich noch einmal versuchen."; return zurueck(); }
  document.getElementById("angaben-modal")?.remove();
  if(typeof toast==="function")toast("Angaben gespeichert ✓");
  if(typeof elternChecklistLoad==="function")elternChecklistLoad(window._elternKids||[]);
}
/* ═══ v663: Ansprechpartner im Team ═══
   PO 28.09.: „… unter ‚Mehr vom Team' der gewählte Elternbeirat stehen und Kassenwart …
   Mannschaftskasse: 40 €/Saison.“ Die Namen pflegt das Trainerteam (Eltern & Kinder →
   „Elternbeirat & Kasse“); sie stehen in team_config.eltern_team, nie im Repo. Kein Geld in
   der App: der Beitrag ist ein Hinweis, gezahlt wird wie bisher außerhalb. */
async function elternTeamAnsprechLoad(){
  const slot=document.getElementById("team-ansprech-slot"); if(!slot)return;
  let et=null;
  try{const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.1&select=eltern_team`,{headers:sbAuthHeaders()});if(r.ok)et=(((await r.json())||[])[0]||{}).eltern_team||null;}catch(e){}
  const rollen=(et&&Array.isArray(et.rollen)?et.rollen:[]).filter(x=>x&&x.rolle&&x.name);
  const beitrag=et&&et.kasse_beitrag?String(et.kasse_beitrag):"";
  if(!rollen.length&&!beitrag){slot.innerHTML="";return;}
  /* v665 PO: „Pass die neue Kachel optisch den anderen an.“ – derselbe Aufbau wie die Zeilen
     darunter (elRow): weiß, Rand links in Teamfarbe, Zeichen links, Titel fett, Text klein. */
  const zeile=(k,v)=>`<span style="display:block;font-size:var(--s-klein);color:#64748b;margin-top:2px">${esc(k)}: <b style="color:#0f172a;font-weight:700">${esc(v)}</b></span>`;
  slot.innerHTML=`<div id="team-ansprech" style="display:flex;align-items:flex-start;gap:12px;width:100%;box-sizing:border-box;background:#fff;border:1px solid var(--rand-bedien);border-left:4px solid #1e40af;border-radius:12px;padding:13px;margin-bottom:8px">
    <span style="font-size:var(--s-teil);line-height:1">👥</span>
    <span style="flex:1;min-width:0"><span style="display:block;font-size:var(--s-text);font-weight:700;color:#0f172a">Ansprechpartner im Team</span>
      ${rollen.map(x=>zeile(x.rolle,x.name)).join("")}${beitrag?zeile("Mannschaftskasse",beitrag):""}</span>
  </div>`;
}
/* Pflege durch das Trainerteam (Trainer-App → Eltern & Kinder). */
async function elternTeamEditOpen(){
  document.getElementById("et-modal")?.remove();
  let et={};
  try{const r=await fetch(`${SB_URL}/rest/v1/team_config?id=eq.1&select=eltern_team`,{headers:sbAuthHeaders()});if(r.ok)et=(((await r.json())||[])[0]||{}).eltern_team||{};}catch(e){}
  const rollen=Array.isArray(et.rollen)?et.rollen:[];
  const feld="width:100%;min-height:48px;padding:10px 12px;border:1px solid var(--rand-bedien);border-radius:10px;box-sizing:border-box;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)";
  const zeile=i=>{const x=rollen[i]||{};return `<div style="display:flex;gap:8px;margin-bottom:8px">
      <input class="et-rolle" maxlength="30" placeholder="Rolle, z. B. Elternbeirat" aria-label="Rolle ${i+1}" value="${esc(x.rolle||"")}" style="${feld};flex:1">
      <input class="et-name" maxlength="60" placeholder="Name" aria-label="Name ${i+1}" value="${esc(x.name||"")}" style="${feld};flex:1.3"></div>`;};
  const m=document.createElement("div");m.id="et-modal";
  m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","Elternbeirat & Kasse");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{if(e.target===m)m.remove();};
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:460px;width:100%;margin:auto">
    ${mdlHead("et-modal","👥","Elternbeirat & Kasse","Steht bei den Eltern unter „Mehr vom Team“","#1e3a8a")}
    <div style="font-size:var(--s-text);color:var(--text2);margin-bottom:10px">Nur eintragen, wer damit einverstanden ist – alle Eltern der Mannschaft sehen es.</div>
    ${[0,1,2,3].map(zeile).join("")}
    <label for="et-beitrag" style="font-size:var(--s-text);color:var(--text2)">Beitrag Mannschaftskasse</label>
    <input id="et-beitrag" maxlength="40" placeholder="z. B. 40 € pro Saison" value="${esc(et.kasse_beitrag||"")}" style="${feld};margin:4px 0 12px">
    <button id="et-save" class="btn btn-p" style="width:100%;min-height:56px" onclick="elternTeamEditSave(this)">Speichern</button>
    <button class="btn btn-sm" style="width:100%;margin-top:8px" onclick="document.getElementById('et-modal').remove()">Abbrechen</button>
  </div>`;
  document.body.appendChild(m);
}
function elternTeamEditLesen(){
  const r=[...document.querySelectorAll("#et-modal .et-rolle")], n=[...document.querySelectorAll("#et-modal .et-name")];
  const rollen=r.map((e,i)=>({rolle:(e.value||"").trim().slice(0,30),name:((n[i]&&n[i].value)||"").trim().slice(0,60)})).filter(x=>x.rolle&&x.name);
  const beitrag=(document.getElementById("et-beitrag")?.value||"").trim().slice(0,40);
  return (rollen.length||beitrag)?{rollen,kasse_beitrag:beitrag||null}:null;
}
async function elternTeamEditSave(btn){
  const et=elternTeamEditLesen();
  if(btn)btn.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/team_config?on_conflict=id`,{method:"POST",headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'},body:JSON.stringify({id:1,eltern_team:et,updated_at:new Date().toISOString()})});
    if(typeof sbCheck401==="function"&&sbCheck401(r)){if(btn)btn.disabled=false;return;}
    if(!r.ok){toast("Speichern hat nicht geklappt","err");if(btn)btn.disabled=false;return;}
  }catch(e){toast("Keine Verbindung","err");if(btn)btn.disabled=false;return;}
  document.getElementById("et-modal")?.remove();
  toast("Elternbeirat & Kasse gespeichert ✓");
}
async function tdVorberichtLoad(t){
  if(typeof elternEsc!=="function")return;   // v707: elternEsc aus md-matchcard.js (Welle 2); v1029: gelesen wird mit der Anmeldung – termine ist ohne Anmeldung leer
  const box=document.getElementById("td-vorbericht"); if(!box)return;
  const gegner=(t.gegner||t.titel||"").trim(); if(!gegner)return;
  let rows=[];
  try{
    if(typeof sbTokenFrisch==="function")await sbTokenFrisch();   // abgelaufen: sonst anon-Schlüssel und leere Karte
    const r=await fetch(`${SB_URL}/rest/v1/termine?or=(gegner.eq.${encodeURIComponent(gegner)},titel.eq.${encodeURIComponent(gegner)})&typ=in.(spiel,turnier)&datum=lt.${t.datum}&ergebnis=not.is.null&select=datum,ergebnis,heim&order=datum.desc&limit=5`,{headers:sbAuthHeaders()});
    if(r.ok)rows=await r.json();
  }catch(e){}
  rows=rows.filter(x=>/^\d+\s*:\s*\d+/.test(String(x.ergebnis||"")));
  if(!rows.length)return; // erstes Duell – keine Karte
  let s1=0,u=0,n1=0;
  rows.forEach(x=>{const m=String(x.ergebnis).match(/(\d+)\s*:\s*(\d+)/);const a=+m[1],b=+m[2];if(a>b)s1++;else if(a===b)u++;else n1++;});
  const letzte=rows.slice(0,3).map(x=>{
    const d=new Date(x.datum+"T00:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"});
    return `<span style="display:inline-block;background:#f1f5f9;border-radius:8px;padding:3px 8px;font-size:var(--s-klein);font-weight:700;margin:2px 3px 0 0">${d}: ${elternEsc(String(x.ergebnis).trim())}</span>`;
  }).join("");
  box.innerHTML=`<div style="border:1.5px solid #bfdbfe;background:#eff6ff;border-radius:12px;padding:10px 12px;margin-top:12px">
    <div style="font-weight:800;font-size:var(--s-text);color:#1e40af">📰 Vorbericht: ${rows.length+1}. Duell mit ${elternEsc(gegner)}</div>
    <div style="font-size:var(--s-text);color:#334155;margin-top:2px">Bisher: ${s1} Sieg${s1===1?"":"e"} · ${u} Unentschieden · ${n1} Niederlage${n1===1?"":"n"} (aus Adler-Sicht)</div>
    <div style="margin-top:4px">${letzte}</div>
  </div>`;
}

/* ═══ v694 · Benachrichtigungen einschalten – oben auf der Startseite ═══════════════════════
   PO 30.09.: Der Schalter lag nur unter „Trainerteam kontaktieren“ – dort sucht ihn niemand.
   Solange auf diesem Gerät keine Benachrichtigungen an sind, steht oben eine Karte mit einem
   Knopf; ein Tipp holt die Erlaubnis und meldet an. Seit v698 steht sie ganz oben und erscheint
   auch auf dem iPhone im Browser und bei gesperrter Erlaubnis – dann mit Anleitung. */
/* v694/v698: Die Karte selbst lebt in core.js (pushKarteRender) – dieselbe steht auf der
   Trainer-Startseite. Hier nur die Namen, die die Eltern-Startseite und die MODUL_WACHE kennen. */
async function elternPushHinweis(){
  /* v862 (3.9): Beim ersten Besuch bietet der letzte Tour-Schritt die Benachrichtigungen an – die Karte kommt erst nach der Tour. */
  try{ if(!localStorage.getItem("adler_eltern_tour"))return; }catch(e){}
  if(typeof pushKarteRender==="function")return pushKarteRender("push-hinweis-slot","parent");
}
function elternPushHinweisAn(){ if(typeof pushKarteAn==="function")return pushKarteAn("push-hinweis-slot","parent"); }
/* ═══ v924 · „Für euch“ – Karussell oben auf der Eltern-Startseite ═══ */
function fuerEuchKarten(){ const b=document.getElementById("fe-bahn"); if(!b)return []; return [...b.children].flatMap(sl=>[...sl.children]).filter(k=>k.nodeType===1&&!k.hidden&&k.style.display!=="none"&&k.innerHTML.trim()!==""); }
/* v1008 (Charles 06.12., Bildschirmfoto): „Hier ist jetzt leerer Raum zwischen den Kacheln oben und unten.“ Ein Karussell war
   immer so hoch wie seine höchste Karte – unter einer kurzen Karte blieb eine große Lücke. Jetzt folgt die Höhe der sichtbaren
   Karte (die anderen liegen außerhalb des Bildes und dürfen höher sein). Ändert sich eine Karte (aufklappen, nachladen),
   zieht ein ResizeObserver nach. */
function elternBahnHoehe(b,karte){
  if(!b)return;
  if(!karte){ b.style.height=""; return; }
  const cs=getComputedStyle(b), pad=parseFloat(cs.paddingTop||0)+parseFloat(cs.paddingBottom||0);
  const h=karte.offsetHeight+(cs.boxSizing==="border-box"?pad:0);
  if(h>0)b.style.height=Math.ceil(h)+"px";
}
function elternBahnBeobachten(b,sync){
  if(!b||b._hoeheBeob||typeof ResizeObserver!=="function")return;
  b._hoeheBeob=new ResizeObserver(()=>{ clearTimeout(b._hoeheT); b._hoeheT=setTimeout(sync,40); });
  const an=()=>{ [...b.querySelectorAll(".fe-karte,.tk-karte-klein,#termin-card")].forEach(k=>{ if(!k._hoeheBeob){ k._hoeheBeob=1; b._hoeheBeob.observe(k); } }); };
  an(); try{ new MutationObserver(an).observe(b,{childList:true,subtree:true}); }catch(e){}
}
function fuerEuchSync(){
  const sek=document.getElementById("fuer-euch"), b=document.getElementById("fe-bahn"); if(!sek||!b)return;
  const karten=fuerEuchKarten(), n=karten.length;
  sek.hidden=!n; sek.classList.toggle("fe-einzeln",n===1);
  karten.forEach((k,i)=>{ k.classList.add("fe-karte"); k.setAttribute("aria-roledescription","Karte"); k.setAttribute("aria-label",(i+1)+" von "+n); });
  /* Kommt eine Karte dazu oder fällt eine weg, zurück an den Anfang – sonst bleibt der Browser an der bisher
     sichtbaren Karte eingerastet, und die wichtigste (vorn) wäre verdeckt */
  const sig=karten.map(k=>k.className.split(" ")[0]+":"+(k.parentElement&&k.parentElement.id)).join("|");
  if(b._feSig!==sig){ b._feSig=sig; b.scrollLeft=0; }
  const zahl=document.getElementById("fe-zahl"), punkte=document.getElementById("fe-punkte");
  let akt=0; if(n>1){ const w=b.clientWidth||1; akt=Math.min(n-1,Math.round(b.scrollLeft/(karten[0].offsetWidth+10||w))); }
  if(zahl)zahl.textContent=n>1?`${akt+1} von ${n}`:"";
  if(punkte)punkte.innerHTML=n>1?karten.map((_,i)=>`<i class="${i===akt?"an":""}"></i>`).join(""):"";
  elternBahnHoehe(b,karten[akt]);   // v1008
}
function fuerEuchStart(){
  const b=document.getElementById("fe-bahn"); if(!b||b._feBeob)return;
  b._feBeob=true;
  try{ new MutationObserver(()=>fuerEuchSync()).observe(b,{childList:true,subtree:true,attributes:true,attributeFilter:["style","hidden"]}); }catch(e){}
  b.addEventListener("scroll",()=>{ clearTimeout(b._feT); b._feT=setTimeout(fuerEuchSync,80); },{passive:true});
  elternBahnBeobachten(b,fuerEuchSync);   // v1008
  fuerEuchSync();
}

/* ═══ v926 · „📅 Nächste Termine“ als Karussell (Charles 21.11., Bild freigegeben) ═══
   Karte 1 ist die volle Terminkarte wie bisher (mit Wetter, Betreuung, Helfern, Spielplan – deren Bausteine laden über
   feste IDs nach). Dahinter folgen bis zu vier weitere Termine: Datum, Zeit, Adresse mit Route, Rückmeldung je Kind,
   „Hilfe gesucht“, wenn der Termin Aufgaben für Eltern hat, und „Alles zum Termin ›“ (das Termin-Fenster). */
function elternTerminKarussell(erste,rows,kids,rsvpAll,termin){
  if(!termin)return erste;
  const heute=isoLokal();
  const weitere=(rows||[]).filter(t=>Number(t.id)!==Number(termin.id)&&String(t.datum)>=heute&&!(typeof terminVorbei==="function"&&terminVorbei(t)))
    .sort((a,b)=>String(a.datum).localeCompare(String(b.datum))||String(a.uhrzeit||"").localeCompare(String(b.uhrzeit||"")))
    /* v995 (Charles 28.11.): nicht nur vier – alles aus den nächsten 14 Tagen, mindestens vier, höchstens acht.
       Vorher fehlte die Weihnachtsfeier, weil vier Trainings davor lagen. */
    .filter((t,i)=>i<4||(i<8&&String(t.datum)<=elternPlusTage(heute,14)));
  return `<section id="termine-karussell" class="tk-sek" aria-label="Nächste Termine">
    <div class="fe-kopf"><span class="fe-titel">📅 Nächste Termine</span><span id="tk-zahl" class="fe-zahl" aria-live="polite"></span></div>
    <div id="tk-bahn" class="tk-bahn" tabindex="-1" data-scrollkeep="tk">${erste}${weitere.map(t=>elternTerminKarteKlein(t,kids,rsvpAll)).join("")}</div>
    <div id="tk-punkte" class="fe-punkte" aria-hidden="true"></div></section>`;
}
function elternPlusTage(iso,n){ const d=new Date(iso+"T12:00:00"); d.setDate(d.getDate()+n); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function elternTerminKarteKlein(t,kids,rsvpAll){
  kids=kids||[];
  const m=(typeof TM_META!=="undefined"&&TM_META[t.typ])||{icon:"📅",label:t.typ};
  const ab=_elAbgesagt(t), giltZu=elternGiltZugesagt(t), r=(rsvpAll||{})[t.id]||{};
  const st=k=>{ const c=r[k.spieler_id]; return c?(typeof c==="string"?c:c.status):null; };
  const offen=ab||giltZu?[]:kids.filter(k=>!st(k));
  const st1=kids.length===1?st(kids[0]):null;
  const zeichen=ab?null:kids.length===1?(st1&&EP_RSVP[st1]?{symbol:EP_RSVP[st1].emo,text:"Rückmeldung: "+EP_RSVP[st1].lbl}:giltZu?{symbol:"✓",text:"Gilt als zugesagt"}:{symbol:"❗",text:"Rückmeldung fehlt"})
    :(offen.length?{symbol:"❗",text:`Rückmeldung fehlt für ${offen.length} von ${kids.length} Kindern`}:{symbol:"✓",text:"Alle Kinder haben geantwortet"});
  const band=terminKarteBand({typ:t.typ,datum:t.datum,zeit:elternBandZeit(t),etikett:"",abgesagt:ab,zeichen,
    titelHtml:`${m.icon} ${esc(t.titel||t.gegner||m.label)}`});
  const rsvpRows=ab?"":kids.map(k=>{ const kd=k.kader||{}, s=st(k);
    const btns=Object.keys(EP_RSVP).map(x=>{ const on=s===x; return elternAntwortKnopf({s:x,on,act:on?`elternRsvpClear(${t.id},${k.spieler_id})`:`elternRsvp(${t.id},${k.spieler_id},'${x}')`,name:kd.name,vorab:!s}); }).join("");
    return `<div style="margin-top:10px"><div style="display:flex;align-items:center;gap:6px;margin-bottom:6px"><span style="font-weight:700;font-size:var(--s-text)">${esc(kd.name||"Kind")}</span>
      <span class="tk-stand" style="margin-left:auto;font-size:var(--s-klein);font-weight:700;color:${s&&EP_RSVP[s]?EP_RSVP[s].col:(giltZu?"#475569":"#b45309")}">${s&&EP_RSVP[s]?EP_RSVP[s].emo+" "+EP_RSVP[s].lbl:(giltZu?"✓ "+EL_GILT_TEXT:"❗ offen")}</span></div>
      <div style="display:flex;gap:6px">${btns}</div></div>`; }).join("");
  const aufgaben=(typeof helferTasksFuer==="function")?helferTasksFuer(t.typ,t):[];
  const hilfe=ab?[]:[t.typ==="training"?"Betreuung vor Ort":"",...aufgaben.map(a=>`${a.t.split(" ")[0]} ${a.kurz(t)}`)].filter(Boolean);
  return `<div class="tk-karte-klein" data-termin="${Number(t.id)}" style="background:#fff;border-radius:18px;padding:10px 10px 14px;border:1px solid #cbd5e1;box-shadow:0 1px 3px rgba(0,0,0,.07)">
    ${band}
    <div style="padding:10px 8px 0">
      ${ab?((typeof elternPlatzHinweisHtml==="function")?elternPlatzHinweisHtml(t):""):""}
      ${elternErsatzHtml(t)}<!-- v1004 -->
      <!-- v1048: dieselbe Ordnung wie die erste Karte – Rückmeldung zuerst, Ort und Fahrzeit als eine Zeile, Kalender unter „Alle Details“ -->
      ${rsvpRows}
      ${ab?"":elternOrtZeileHtml(t)}
      ${ab?"":elternWegKnoepfeHtml(t)}
      ${ab?"":tdAushangHtml(t)}
      ${ab?"":(typeof mfZeileHtml==="function"?mfZeileHtml(t):"")}<!-- v1001: Mitfahrt; v1005: nicht bei Ausfall -->
      ${hilfe.length?`<div class="tk-hilfe" style="margin-top:10px;font-size:var(--s-text);color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px">🙌 Hilfe gesucht: ${hilfe.map(esc).join(" · ")}</div>`:""}
${ab?"":`      <button type="button" class="btn tk-details-knopf" aria-expanded="false" aria-controls="tk-details-${Number(t.id)}" onclick="tkDetailsUmschalten(${Number(t.id)})" style="width:100%;justify-content:center;margin-top:10px">Alle Details ▾</button>
      <div class="tk-details" id="tk-details-${Number(t.id)}" hidden></div>`}
    </div></div>`;
}
/* v950: weitere Termine im Karussell direkt in der Karte aufklappen – mit denselben Bausteinen wie das Termin-Fenster. */
let _tkOffen=null;
function tkDetailsAlleZu(){
  document.querySelectorAll(".tk-details").forEach(b=>{ b.innerHTML=""; b.hidden=true; });
  document.querySelectorAll(".tk-details-knopf").forEach(k=>{ k.setAttribute("aria-expanded","false"); k.textContent="Alle Details ▾"; });
  _tkOffen=null;
}
function tkDetailsZeigen(id){
  const t=(typeof ELTERN_TERMINE!=="undefined"?ELTERN_TERMINE:[]).find(x=>Number(x.id)===Number(id)); if(!t)return;
  const box=document.getElementById("tk-details-"+Number(id)); if(!box)return;
  document.getElementById("td-modal")?.remove();
  box.innerHTML=`<div class="tk-details-innen">${elternKalenderKnopf(t)}${tdDetailOben(t,{imKarussell:true})}${tdDetailUnten(t)}</div>`;   // v1048: Kalender hier
  box.hidden=false; _tkOffen=Number(id); window._tdTermin=t;
  const k=document.querySelector(`.tk-details-knopf[aria-controls="tk-details-${Number(id)}"]`); if(k){ k.setAttribute("aria-expanded","true"); k.textContent="Weniger ▴"; }
  try{ if(typeof elternDarkActive==="function"&&elternDarkActive()&&typeof elternThemeSweep==="function")elternThemeSweep(box); }catch(e){}
  tdDetailLaden(t,window._elternKids||[]);
}
function tkDetailsUmschalten(id){
  const offen=_tkOffen===Number(id);
  tkDetailsAlleZu();
  if(!offen)tkDetailsZeigen(id);
}
function tdNeuZeichnen(id){
  if(_tkOffen===Number(id)&&document.getElementById("tk-details-"+Number(id)))tkDetailsZeigen(id);
  else terminDetailOpen(id);
}
function elternTkZeigen(id){
  const b=document.getElementById("tk-bahn"), k=b&&[...b.children].find(x=>Number(x.dataset.termin)===Number(id));
  if(!k){ if(typeof terminDetailOpen==="function")terminDetailOpen(id); return; }
  const sek=document.getElementById("termine-karussell");
  if(sek&&sek.scrollIntoView)sek.scrollIntoView({block:"start",behavior:"smooth"});
  b.scrollTo({left:k.offsetLeft-b.children[0].offsetLeft,behavior:"smooth"});
  setTimeout(()=>{ const x=k.querySelector("button[aria-pressed]"); if(x)try{x.focus({preventScroll:true});}catch(e){} elternTkSync(); },450);
}
function elternTkSync(){
  const sek=document.getElementById("termine-karussell"), b=document.getElementById("tk-bahn"); if(!sek||!b)return;
  const karten=[...b.children], n=karten.length;
  sek.classList.toggle("tk-einzeln",n<2);
  karten.forEach((k,i)=>{ k.setAttribute("aria-roledescription","Karte"); k.setAttribute("aria-label",`Termin ${i+1} von ${n}`); });
  let akt=0; if(n>1&&karten[1]){ const schritt=(karten[1].offsetLeft-karten[0].offsetLeft)||1; akt=Math.max(0,Math.min(n-1,Math.round(b.scrollLeft/schritt))); }
  const z=document.getElementById("tk-zahl"), pk=document.getElementById("tk-punkte");
  if(z)z.textContent=n>1?`${akt+1} von ${n}`:"";
  if(pk)pk.innerHTML=n>1?karten.map((_,i)=>`<i class="${i===akt?"an":""}"></i>`).join(""):"";
  elternBahnHoehe(b,karten[akt]);   // v1008
}
function elternTkStart(){
  const b=document.getElementById("tk-bahn"); if(!b||b._tkBeob)return;
  b._tkBeob=true;
  b.addEventListener("scroll",()=>{ clearTimeout(b._tkT); b._tkT=setTimeout(elternTkSync,80); },{passive:true});
  elternBahnBeobachten(b,elternTkSync);   // v1008
  elternTkSync();
}

/* ── v943: Klugscheißer-Info des Tages (Charles 22.11.: unnützes Fußballwissen, „Heute vor X Jahren“, allgemeines
   unnützes Wissen). Daten: uebungen/klugscheisser.json – wie kinderfragen.json frisch geholt (der Service Worker lässt
   uebungen/ aus), offline der zuletzt geladene Stand dieses Geräts. Jeder Eintrag hat eine geöffnete Quelle und ist von
   Charles freigegeben; die Karte zeigt die Quelle deshalb mit an. Gibt es zum heutigen Datum ein Ereignis, kommt es
   zuerst („📅 Heute vor 73 Jahren“), sonst wechseln Fußball und Allgemeines Tag für Tag. Seit v950 nur eine Info am Tag – kein „Noch eins“. Keine Kindernamen, keine Bewertungen – reines Wissen. */
const KS_KEY="adler_klugscheisser_v1";
let KS_DATEN=null;
function ksPruefen(j){
  if(!j||j.schema!=="adler-klugscheisser/1"||!Array.isArray(j.fakten))return null;
  const ok=j.fakten.filter(f=>f&&typeof f.id==="string"&&["fussball","tag","allgemein"].includes(f.art)
    &&typeof f.text==="string"&&f.text.length>0&&f.text.length<=200&&/^https:\/\//.test(String(f.quelle||""))
    &&(f.art!=="tag"||(/^\d\d-\d\d$/.test(String(f.datum||""))&&/^\d{4}: /.test(f.text))));
  return ok.length?{stand:j.stand||"",fakten:ok}:null;
}
async function ksLaden(){
  if(KS_DATEN)return KS_DATEN;
  try{ const basis=(typeof appRoot==="function")?appRoot():"../";
    const r=await fetch(basis+"uebungen/klugscheisser.json",{cache:"no-store"});
    if(r.ok){ const d=ksPruefen(await r.json()); if(d){ KS_DATEN=d; try{localStorage.setItem(KS_KEY,JSON.stringify(d));}catch(e){} return d; } } }catch(e){}
  try{ const d=ksPruefen(Object.assign({schema:"adler-klugscheisser/1"},JSON.parse(localStorage.getItem(KS_KEY)||"null")||{})); if(d)KS_DATEN=d; }catch(e){}
  return KS_DATEN;
}
/* Reihenfolge für einen Tag: erst die Ereignisse dieses Datums, dann die übrigen Fakten – Fußball und Allgemeines
   abwechselnd, Startpunkt wandert mit dem Tag weiter, damit jeder Tag etwas anderes zeigt. */
function ksReihe(daten,iso){
  const md=iso.slice(5), tag=daten.fakten.filter(f=>f.art==="tag"&&f.datum===md);
  const fb=daten.fakten.filter(f=>f.art==="fussball"), al=daten.fakten.filter(f=>f.art==="allgemein"), rest=[];
  for(let i=0;i<Math.max(fb.length,al.length);i++){ if(fb[i])rest.push(fb[i]); if(al[i])rest.push(al[i]); }
  const n=Math.floor(Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10))/864e5);
  const ab=rest.length?n%rest.length:0;
  return tag.concat(rest.slice(ab),rest.slice(0,ab));
}
function ksKarteHtml(f,iso){
  let kopf="🤓 Klugscheißer-Info des Tages", text=esc(f.text);
  if(f.art==="tag"){
    const jahr=+f.text.slice(0,4), x=(+iso.slice(0,4))-jahr;
    kopf=x>0?`📅 Heute vor ${x} ${x===1?"Jahr":"Jahren"}`:"📅 Heute";
    text=`<b>${jahr}:</b> ${esc(f.text.slice(6))}`;
  }
  return `<section class="ks-karte" aria-label="${esc(kopf)}">
    <div class="ks-kopf">${kopf}</div>
    <p class="ks-text">${text}</p>
    <div class="ks-fuss"><a class="ks-quelle" href="${esc(f.quelle)}" target="_blank" rel="noopener">Quelle: ${esc(f.quelle_name||"Link")}</a>
</div></section>`;
}
async function ksKarte(){
  const slot=document.getElementById("klug-slot"); if(!slot)return;
  const d=await ksLaden(); if(!d){ slot.innerHTML=""; return; }
  const iso=isoLokal(), reihe=ksReihe(d,iso); if(!reihe.length){ slot.innerHTML=""; return; }
  slot.innerHTML=ksKarteHtml(reihe[0],iso);   // v950 (Charles 22.11.): eine Info am Tag, keine weitere zum Blättern
}

/* ── v944: Saison-Optik (Charles 22.11.: Weihnachten + Silvester, Karneval + Halloween, Ostern + Ferien, Vereinstage,
   Jahreszeiten). Ein Gruß-Streifen oben auf der Eltern-Startseite mit dem passenden Adler aus Maskottchen/varianten
   (acht Saison-Adler, freigegeben 22.11.) und einem Satz. Reihenfolge: Vereinsgeburtstag (09.04., seit v946) → Spieltag heute → Weihnachten → Silvester/Neujahr
   → Karneval → Ostern → Halloween → NRW-Ferien → Jahreszeit. Ostern wird berechnet (Gauß), Karneval hängt daran
   (Weiberfastnacht = Ostern − 52, Veilchendienstag = Ostern − 47), Ferien kommen aus dem Ferien-Radar (ferienLoad).
   „×“ blendet den Gruß aus, bis der nächste Anlass kommt (merkt sich je Anlass und Jahr). Kein Kindername, keine Zahl. */
const SAISON_BILD=n=>"Maskottchen/varianten/adler_winkt_"+n+"/adler_winkt_"+n+"_klein.webp";
function saisonOstern(j){
  const a=j%19,b=Math.floor(j/100),c=j%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),
    h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),
    mo=Math.floor((h+l-7*m+114)/31),ta=((h+l-7*m+114)%31)+1;
  return Date.UTC(j,mo-1,ta);
}
const VEREIN_GEBURTSTAG="1922-04-09";   // v946: Gründung des SV Adler Dellbrück (Palmsonntag 1922, Charles 22.11.)
function saisonFuer(iso,termineHeute,ferien){
  const j=+iso.slice(0,4), md=iso.slice(5), t=Date.UTC(j,+iso.slice(5,7)-1,+iso.slice(8,10)), tag=864e5;
  const os=saisonOstern(j), zw=(a,b)=>md>=a&&md<=b;
  const jz=zw("03-20","06-20")?{id:"fruehling",adler:"bluete",farbe:"gruen",text:"🌼 Frühling – raus auf den Platz!"}
    :zw("06-21","09-22")?{id:"sommer",adler:"sonnenbrille",farbe:"gelb",text:"😎 Sommer, Sonne, Fußball!"}
    :zw("09-23","12-20")?{id:"herbst",adler:"schal",farbe:"orange",text:"🍂 Herbstzeit ist Fußballzeit."}
    :{id:"winter",adler:"vereinsmuetze",farbe:"blau",text:"❄️ Warm anziehen – der Winter ist da."};
  /* v946 · Charles 22.11.: Der SV Adler Dellbrück wurde am 09.04.1922 gegründet (Palmsonntag). Der Vereinsgeburtstag geht
     allem vor – er kommt nur einmal im Jahr –, an einem Spieltag mit dem Zusatz „und Spieltag“. */
  if(md===VEREIN_GEBURTSTAG.slice(5)){
    const x=j-(+VEREIN_GEBURTSTAG.slice(0,4)), spHeute=(termineHeute||[]).some(t=>t&&(t.typ==="spiel"||t.typ==="turnier")&&!(typeof _elAbgesagt==="function"&&_elAbgesagt(t)));
    return {id:"vereinsgeburtstag",adler:"partyhut",farbe:"gold",text:`🎂 Happy Birthday, SV Adler! Heute vor ${x} Jahren wurde unser Verein gegründet${spHeute?" – und heute ist Spieltag":""}.`};
  }
  const sp=(termineHeute||[]).find(x=>x&&(x.typ==="spiel"||x.typ==="turnier")&&!(typeof _elAbgesagt==="function"&&_elAbgesagt(x)));
  if(sp)return {id:"spieltag-"+iso,adler:jz.adler,farbe:"blau",text:sp.typ==="turnier"?"🏆 Heute ist Turniertag – viel Spaß, Adler!":"⚽ Heute ist Spieltag – viel Spaß, Adler!"};
  if(zw("12-24","12-26"))return {id:"weihnachten",adler:"weihnachtsmuetze",farbe:"rot",text:"🎄 Frohe Weihnachten von eurem Adler!"};
  if(zw("12-01","12-23"))return {id:"advent",adler:"weihnachtsmuetze",farbe:"rot",text:"🎄 Eine schöne Adventszeit!"};
  if(zw("12-27","12-31"))return {id:"silvester",adler:"partyhut",farbe:"gold",text:"🎆 Einen guten Rutsch ins neue Jahr!"};
  if(zw("01-01","01-06"))return {id:"neujahr",adler:"partyhut",farbe:"gold",text:"🎆 Frohes neues Jahr, Adler!"};
  if(md==="11-11")return {id:"elfter",adler:"narrenkappe",farbe:"bunt",text:"🎭 Kölle Alaaf – die Session beginnt!"};
  if(t>=os-52*tag&&t<=os-47*tag)return {id:"karneval",adler:"narrenkappe",farbe:"bunt",text:"🎭 Kölle Alaaf!"};
  if(t>=os-3*tag&&t<=os+1*tag)return {id:"ostern",adler:"hasenohren",farbe:"gruen",text:"🐣 Frohe Ostern!"};
  if(zw("10-25","10-31"))return {id:"halloween",adler:"kuerbis",farbe:"orange",text:"🎃 Happy Halloween!"};
  const f=(ferien||[]).find(x=>x&&iso>=x.von&&iso<=x.bis);
  if(f)return {id:"ferien-"+f.von,adler:jz.adler,farbe:jz.farbe,text:"🏖️ Schöne "+f.name+"!"};
  return jz;
}
function _saisonWegKey(s,iso){ return "saison_weg_"+s.id+"_"+iso.slice(0,4); }
async function saisonGruss(termineHeute){
  const slot=document.getElementById("saison-slot"); if(!slot)return;
  const iso=isoLokal();
  let ferien=window._ferien||[];
  if(!ferien.length&&typeof ferienLoad==="function"){ try{ ferien=await ferienLoad(); }catch(e){} }
  const s=saisonFuer(iso,termineHeute,ferien);
  /* v947: Einmal am Tag spricht der Adler zuerst – „Moin!“ als Sprechblase, 🔊 spielt die Adler-Stimme (nur auf Tipp, Browser
     erlauben keinen Ton ohne Berührung). Danach wieder der Saison-Gruß. */
  let moin=false; try{ moin=localStorage.getItem("adler_moin_tag")!==iso; if(moin)localStorage.setItem("adler_moin_tag",iso); }catch(e){}
  if(moin){
    const basisM=(typeof appRoot==="function")?appRoot():"../";
    slot.innerHTML=`<div class="saison saison-moin saison-${s.farbe}" role="note" data-saison="moin">
      <img class="saison-adler" src="${basisM}${SAISON_BILD(s.adler)}" alt="" width="54" height="68" decoding="async" onerror="this.style.display='none'">
      <span class="saison-blase"><b>Moin! 👋</b> Schön, dass ihr da seid.</span>
      <button type="button" class="saison-ton" onclick="moinVorlesen(this)" aria-label="Den Adler sprechen hören">🔊</button>
      <button type="button" class="saison-weg" onclick="document.getElementById('saison-slot').innerHTML=''" aria-label="Gruß schließen">×</button></div>`;
    return;
  }
  try{ if(localStorage.getItem(_saisonWegKey(s,iso))){ slot.innerHTML=""; return; } }catch(e){}
  const basis=(typeof appRoot==="function")?appRoot():"../";
  slot.innerHTML=`<div class="saison saison-${s.farbe}" role="note" data-saison="${s.id}">
    <img class="saison-adler" src="${basis}${SAISON_BILD(s.adler)}" alt="" width="54" height="68" decoding="async" onerror="this.style.display='none'">
    <span class="saison-text">${esc(s.text)}</span>
    <button type="button" class="saison-weg" onclick="saisonWeg('${s.id}')" aria-label="Gruß ausblenden">×</button></div>`;
}
function saisonWeg(id){
  try{ localStorage.setItem("saison_weg_"+id+"_"+isoLokal().slice(0,4),"1"); }catch(e){}
  const slot=document.getElementById("saison-slot"); if(slot)slot.innerHTML="";
}

/* ── v945 · Charles 22.11.: „Wenn etwas in die Fundbörse eingestellt wird, sollte auch da oben bei den Eltern eine
   Nachricht kommen, was eingestellt wurde … und dann wird es auch wieder gelöscht. Beziehungsweise es kann wegge-X'd
   werden.“ (Tiles: Fundbüro und Börse.) Je eine Karte in „📌 Für euch“: was neu ist (Name, bei mehreren „und n weitere“),
   „Ansehen ›“ öffnet das Fundbüro bzw. die Börse. Die Karte verschwindet von selbst, wenn das Stück geklärt, reserviert
   oder gelöscht ist; „✕“ blendet sie aus, bis etwas Neueres eingestellt wird (gemerkt wird die höchste gesehene id).
   Nur Stücke der letzten 21 Tage, eigene Börse-Angebote nicht. Fundbüro über die RPC fundbuero_board (ohne Uploader). */
const FH_TAGE=21;
function _fhWeg(art){ try{ return Number(localStorage.getItem("adler_fh_weg_"+art))||0; }catch(e){ return 0; } }
function fhKarteHtml(art,liste){
  const fund=art==="fund", erst=liste[0], mehr=liste.length-1;
  const titel=fund?"🧦 Neu im Fundbüro":"🛍️ Neu in der Adler-Börse";
  const zusatz=fund?"Gehört das euch? Im Fundbüro könnt ihr es mit einem Tipp als eures markieren."
    :(erst.preis||erst.groesse?[erst.groesse?"Gr. "+erst.groesse:"",erst.preis||""].filter(Boolean).join(" · ")+" – ":"")+"vielleicht passt es eurem Kind.";
  return `<div class="fh-karte fh-${art}" role="region" aria-label="${titel.replace(/^\S+\s/,"")}">
    <button type="button" class="fe-x" onclick="fhWeg('${art}',${Math.max(...liste.map(x=>Number(x.id)||0))})" aria-label="Hinweis ausblenden">✕</button>
    <div class="fh-titel">${titel}</div>
    <div class="fh-was">${esc(erst.titel||"")}${mehr>0?` <span class="fh-mehr">und ${mehr} ${mehr===1?"weiteres":"weitere"}</span>`:""}</div>
    <div class="fh-text">${esc(zusatz)}</div>
    <button type="button" class="btn fh-los" onclick="${fund?"fundbueroOpen()":"boerseOpen()"}">Ansehen ›</button></div>`;
}
async function fundHinweisKarten(){
  const sf=document.getElementById("fund-hinweis-slot"), sb=document.getElementById("boerse-hinweis-slot"); if(!sf&&!sb)return;
  const grenze=new Date(Date.now()-FH_TAGE*864e5), grenzeIso=isoLokal(grenze), ich=(typeof sbUserId==="function")?sbUserId():null;
  const j=r=>(r&&r.ok)?r.json():null;
  const [fu,bo]=await Promise.all([
    fetch(`${SB_URL}/rest/v1/rpc/fundbuero_board`,{method:"POST",headers:sbAuthHeaders(),body:"{}"}).then(j).catch(()=>null),
    fetch(`${SB_URL}/rest/v1/boerse_listings?select=id,titel,groesse,preis,created_by,reserviert_von,created_at&reserviert_von=is.null&created_at=gte.${grenze.toISOString()}&order=id.desc`,{headers:sbAuthHeaders()}).then(j).catch(()=>null)
  ]);
  const fund=(fu||[]).filter(x=>x&&x.status==="offen"&&String(x.gefunden_am||"")>=grenzeIso&&Number(x.id)>_fhWeg("fund")).sort((a,b)=>b.id-a.id);
  const boerse=(bo||[]).filter(x=>x&&!x.reserviert_von&&x.created_by!==ich&&Number(x.id)>_fhWeg("boerse")).sort((a,b)=>b.id-a.id);
  if(sf)sf.innerHTML=fund.length?fhKarteHtml("fund",fund):"";
  if(sb)sb.innerHTML=boerse.length?fhKarteHtml("boerse",boerse):"";
}
/* ── v962 · Charles 24.11.: „Dann muss es eine Nachricht auf der Seite ganz oben in der Eltern-App geben: ‚Dein Kind hat eine Stunde
   oder Übung in der Adler-Akademie absolviert. Bitte gib es frei.‘“ Stunden zählen von selbst (Federn je richtiger Antwort);
   freigeben müssen Eltern nur die Übungen vom Trainingsplatz. Eine Karte je Meldung, ganz vorn in „📌 Für euch“. ── */
async function elternAkademieMeldungen(kids){
  const slot=document.getElementById("akademie-melde-slot"); if(!slot)return;
  const ids=(kids||[]).map(k=>Number(k.spieler_id)).filter(Boolean); if(!ids.length||typeof abzeichenFinden!=="function"){ slot.innerHTML=""; return; }
  let rows=[];
  try{ const r=await fetch(`${SB_URL}/rest/v1/abzeichen_meldung?spieler_id=in.(${ids.join(",")})&select=id,spieler_id,abzeichen,quelle,created_at&order=created_at.asc&limit=12`,{headers:sbAuthHeaders()}); if(r.ok)rows=(await r.json())||[]; }catch(e){}
  const name=sid=>{ const k=(kids||[]).find(x=>Number(x.spieler_id)===Number(sid)); return (k&&k.kader&&k.kader.name)||"Euer Kind"; };
  if(typeof skillMonatLaden==="function"){ try{ await skillMonatLaden(); }catch(e){} }
  const html=rows.map(m=>{ const a=abzeichenFinden(m.abzeichen); if(!a)return "";
    const silber=m.quelle==="abzeichen_silber";
    /* v980: Skill des Monats – abgenommen wird beim Training vom Trainer; die Eltern sehen nur, dass ihr Kind ihn zeigen möchte. */
    if(typeof skillAbzAktiv==="function"&&skillAbzAktiv(a.id))return `<div class="fh-karte ak-melde ak-skill" role="region" aria-label="Skill des Monats: beim Training zeigen" data-melde="${Number(m.id)}">
      <div class="fh-titel">⭐ Skill des Monats</div>
      <div class="fh-was">${esc(name(m.spieler_id))} möchte es beim nächsten Training zeigen: ${a.emo} ${esc(a.name)}</div>
      <div class="fh-text">Ein Trainer schaut beim Training zu und nimmt es ab – dann gibt es das Abzeichen und ${(silber?20:10)+50} Adler-Federn.</div></div>`;
    return `<div class="fh-karte ak-melde" role="region" aria-label="Adler-Akademie: Übung freigeben" data-melde="${Number(m.id)}">
      <div class="fh-titel">🎓 Adler-Akademie</div>
      <div class="fh-was">${esc(name(m.spieler_id))} hat geübt: ${a.emo} ${esc(a.name)}</div>
      <div class="fh-text">${esc(a.desc)} Hat es geklappt? Dann gebt es frei – das bringt ${silber?20:10} Adler-Federn.</div>
      <div class="ak-melde-knoepfe"><button type="button" class="btn btn-p" onclick="elternMeldungJa(${Number(m.spieler_id)},'${jsq(a.id)}','${silber?"abzeichen_silber":"abzeichen"}',this)"><i class="ti ti-check"></i>Ja, geschafft</button>
      <button type="button" class="btn" onclick="elternMeldungNein(${Number(m.spieler_id)},'${jsq(a.id)}',this)">Noch nicht</button></div></div>`; }).join("");
  if(slot._akStand!==html){ slot.innerHTML=html; slot._akStand=html; }   // v964: nur bei Änderung neu zeichnen
}
/* v964 · Charles 24.11.: „Wenn das Kind eine Aufgabe erledigt hat, sollte sie bei den Eltern automatisch auf der Startseite
   erscheinen.“ Die Meldungen werden nachgeladen: wenn die App wieder in den Vordergrund kommt, beim Herunterziehen
   (appRefresh) und jede Minute, solange die Startseite offen und sichtbar ist. Gezeichnet wird nur bei einer Änderung. */
function elternAkademieNachladen(){
  if(document.hidden||!document.getElementById("akademie-melde-slot")||!window._elternKids)return;
  elternAkademieMeldungen(window._elternKids).catch(()=>{});
}
if(!window._akMeldeWache){
  window._akMeldeWache=true;
  document.addEventListener("visibilitychange",()=>{ if(!document.hidden)elternAkademieNachladen(); });
  setInterval(elternAkademieNachladen,60000);
}
async function elternMeldungJa(sid,id,quelle,btn){
  const karte=btn&&btn.closest(".ak-melde"); karte?.querySelectorAll("button").forEach(b=>b.disabled=true);
  if(typeof abzeichenAward==="function")await abzeichenAward(sid,id,null,quelle);   // vergibt die Federn und löscht die Meldung
  /* v963: ist es das Abzeichen des Skills des Monats, gibt es die 50 Federn des Skills dazu (einmal je Skill, quelle_id = Skill) */
  try{ const sk=(typeof skillMonatLaden==="function")?await skillMonatLaden():null;
    if(sk&&sk.abzeichen===id)await fetch(`${SB_URL}/rest/v1/rpc/xp_award_event`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({p_spieler_id:sid,p_quelle:"skillwoche",p_quelle_id:String(sk.id)})});
  }catch(e){}
  karte?.remove();
}
async function elternMeldungNein(sid,id,btn){
  const karte=btn&&btn.closest(".ak-melde"); karte?.querySelectorAll("button").forEach(b=>b.disabled=true);
  if(typeof abzeichenMeldungWeg==="function")await abzeichenMeldungWeg(sid,id);
  karte?.remove(); toast("Alles klar – dann wird weiter geübt 💪");
}
function fhWeg(art,id){
  try{ localStorage.setItem("adler_fh_weg_"+art,String(Math.max(_fhWeg(art),Number(id)||0))); }catch(e){}
  const s=document.getElementById(art==="fund"?"fund-hinweis-slot":"boerse-hinweis-slot"); if(s)s.innerHTML="";
}

/* ── v947 · Kleine Freuden für Eltern (Charles 22.11., freigegeben; nur Eltern-App) ── */
function moinVorlesen(btn){
  const t=(typeof ELTERN_MOIN==="string")?ELTERN_MOIN:"Moin! Schön, dass ihr da seid.";
  if(typeof kfVorlesen==="function")kfVorlesen([t],btn,()=>t);
}
/* Monats-Lob: Sind alle Termine dieses Monats, die eine Antwort brauchen (nicht Training – das gilt als zugesagt –, nicht
   abgesagt), für alle eigenen Kinder beantwortet, sagt „📌 Für euch“ danke. „✕“ blendet bis zum nächsten Monat aus. */
function lobMonatKarte(termine,kids,rsvpAll){
  const slot=document.getElementById("lob-slot"); if(!slot)return;
  const iso=isoLokal(), monat=iso.slice(0,7);
  let weg=false; try{ weg=localStorage.getItem("adler_lob_weg_"+monat)==="1"; }catch(e){}
  const ids=(kids||[]).map(k=>k.spieler_id);
  const offen=(termine||[]).filter(t=>t&&String(t.datum).slice(0,7)===monat&&!(typeof _elAbgesagt==="function"&&_elAbgesagt(t))&&!(typeof elternGiltZugesagt==="function"&&elternGiltZugesagt(t)));
  const alle=offen.length>0&&ids.length>0&&offen.every(t=>ids.every(id=>(rsvpAll||{})[t.id]&&(rsvpAll[t.id][id])));
  if(weg||!alle){ slot.innerHTML=""; return; }
  const mn=new Date(iso+"T00:00:00").toLocaleDateString("de-DE",{month:"long"});
  slot.innerHTML=`<div class="lob-karte" role="region" aria-label="Danke">
    <button type="button" class="fe-x" onclick="lobWeg()" aria-label="Danke ausblenden">✕</button>
    <div class="lob-titel">✓ Alle Termine im ${esc(mn)} beantwortet</div>
    <div class="lob-text">Danke! So kann das Trainerteam gut planen – ihr seid spitze. 💙</div></div>`;
}
function lobWeg(){ try{ localStorage.setItem("adler_lob_weg_"+isoLokal().slice(0,7),"1"); }catch(e){} const s=document.getElementById("lob-slot"); if(s)s.innerHTML=""; }
/* Pokal-Vitrine unter „Mein Konto“: die Meilensteine für Antworten auf Termine (10/25/50/100, dieselben Stufen wie der
   Pokal beim Öffnen). Erreichte Pokale golden, offene mit „noch n“. Nur die eigenen Antworten zählen. */
async function elternVitrine(slotId){
  const slot=document.getElementById(slotId); if(!slot)return;
  const uid=(typeof sbUserId==="function")?sbUserId():null; let n=null;
  if(uid){ try{ const r=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?select=id&updated_by=eq.${encodeURIComponent(uid)}`,{headers:sbAuthHeaders()}); if(r.ok)n=((await r.json())||[]).length; }catch(e){} }
  if(n==null){ slot.innerHTML=`<div class="vitrine-leer">Die Pokale sind gerade nicht erreichbar.</div>`; return; }
  const stufen=(typeof FR_STUFEN!=="undefined"&&FR_STUFEN.eltern)||[10,25,50,100];
  slot.innerHTML=`<div class="vitrine" role="list" aria-label="Pokale für Antworten auf Termine">${stufen.map(st=>{
    const da=n>=st;
    return `<div class="vitrine-pokal${da?" da":""}" role="listitem"><span class="vitrine-bild" aria-hidden="true">${da?"🏆":"🔒"}</span>
      <span class="vitrine-zahl">${st}</span><span class="vitrine-unter">${da?"geschafft":"noch "+(st-n)}</span></div>`; }).join("")}</div>
    <div class="vitrine-stand">${n} ${n===1?"Antwort":"Antworten"} auf Termine bisher – danke!</div>`;
}

/* ═══ v1004 · Turniere oben in „Für euch“ (Charles 06.12.2026) ═══
   „Alle bereits angelegten Turniere mit Zu-/Absage ganz oben.“ Jedes künftige Turnier, für das ein eigenes Kind noch
   keine Rückmeldung hat, steht als Zeile mit Zusage/Absage je Kind – unabhängig von 14 Tagen oder dem Karussell.
   Abgesagte Turniere fehlen. Antwortet die Familie, verschwindet die Zeile beim Neuaufbau (elternRsvp lädt neu). */
/* v1005 (Charles 06.12., Bildschirmfoto): „Die neue Kachel soll nur für Turniere der ganzen Saison sein und nicht für
   Kinderfestivals – da nur die nächsten 14 Tage.“ Festivals sind ebenfalls typ „turnier“; erkannt am Titel. */
function elternIstFestival(t){ return /festival/i.test(String((t&&t.titel)||"")); }
async function elternTurniereObenLoad(kids){
  const slot=document.getElementById("turniere-slot"); if(!slot)return;
  kids=kids||window._elternKids||[];
  if(!kids.length){ slot.innerHTML=""; return; }
  let turniere=[], antworten=[];
  try{
    const r=await fetch(`${SB_URL}/rest/v1/termine?typ=eq.turnier&datum=gte.${isoLokal()}&select=*&order=datum.asc,uhrzeit.asc.nullslast&limit=30`,{headers:sbAuthHeaders()});
    if(r.ok)turniere=(await r.json()).filter(t=>t&&t.typ==="turnier"&&!t.platzhalter&&!elternIstFestival(t)&&!_elAbgesagt(t)&&!(typeof terminVorbei==="function"&&terminVorbei(t)));
    if(turniere.length){
      const r2=await fetch(`${SB_URL}/rest/v1/rueckmeldungen?termin_id=in.(${turniere.map(t=>Number(t.id)).join(",")})&spieler_id=in.(${kids.map(k=>Number(k.spieler_id)).join(",")})&select=termin_id,spieler_id,status`,{headers:sbAuthHeaders()});
      if(r2.ok)antworten=await r2.json();
    }
  }catch(e){}
  const s=document.getElementById("turniere-slot"); if(!s)return;
  s.innerHTML=elternTurniereObenHtml(turniere,kids,antworten);
  /* das Termin-Fenster sucht in ELTERN_TERMINE – ein Turnier jenseits der ersten 15 Termine muss dort auch stehen */
  turniere.forEach(t=>{ if(!(ELTERN_TERMINE||[]).some(x=>Number(x.id)===Number(t.id)))ELTERN_TERMINE.push(t); });
}
function elternTurniereObenHtml(turniere,kids,antworten){
  const hat={}; (antworten||[]).forEach(a=>{ hat[a.termin_id+"_"+a.spieler_id]=a.status; });
  const offen=(turniere||[]).map(t=>({t,kinder:(kids||[]).filter(k=>!hat[t.id+"_"+k.spieler_id])})).filter(x=>x.kinder.length);
  if(!offen.length)return "";
  /* Es können ein Dutzend Turniere offen sein – die nächsten zwei stehen offen, der Rest hinter „Alle … anzeigen“,
     sonst wird die Karte (und mit ihr das ganze Karussell „Für euch“) über zwei Bildschirme hoch. */
  const SICHTBAR=2;
  const zeilen=offen.map(({t,kinder},i)=>{
    const d=new Date(t.datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
    const zeit=t.uhrzeit?String(t.uhrzeit).slice(0,5)+" Uhr":"";
    const jeKind=kinder.map(k=>{ const kd=k.kader||{};
      const knopf=x=>elternAntwortKnopf({s:x,on:false,act:`elternRsvp(${Number(t.id)},${Number(k.spieler_id)},'${x}')`,name:kd.name,vorab:true});
      return `<div style="margin-top:8px">${kids.length>1?`<div style="font-weight:700;font-size:var(--s-text);margin-bottom:4px">${esc(kd.name||"Kind")}</div>`:""}
        <div class="el-keine-antwort" role="note" style="font-size:var(--s-text);font-weight:800;color:#b45309;margin:0 0 6px">❗ Noch keine Rückmeldung – bitte zu- oder absagen</div><div style="display:flex;gap:6px">${knopf("zugesagt")}${knopf("abgesagt")}</div></div>`; }).join("");
    return `<div class="tu-oben-zeile" data-termin="${Number(t.id)}"${i>=SICHTBAR?" hidden":""} style="border-top:1px solid var(--rand,#e2e8f0);margin-top:10px;padding-top:10px">
      <div style="font-size:var(--s-text);font-weight:800">🏆 ${esc(t.titel||t.gegner||"Turnier")}</div>
      <div style="font-size:var(--s-klein);color:#475569">${wtag} ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"})}${zeit?" · "+zeit:""}${t.ort?" · "+esc(t.ort):""}</div>
      ${jeKind}
      <button type="button" class="btn tu-oben-mehr" onclick="terminDetailOpen(${Number(t.id)})" style="width:100%;justify-content:center;margin-top:8px">Alles zum Turnier ›</button></div>`;
  }).join("");
  return `<div id="turniere-oben" style="background:#fff;border:1px solid #cbd5e1;border-left:4px solid #1d4ed8;border-radius:14px;padding:14px 16px 16px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.07)">
    <div style="display:flex;align-items:baseline;gap:8px">
      <div style="font-size:var(--s-karte);color:#1e3a8a;font-weight:900">🏆 Turniere – seid ihr dabei?</div>
      <div style="margin-left:auto;font-size:var(--s-klein);color:#475569">${offen.length} offen</div>
    </div>
    <div style="font-size:var(--s-klein);color:#475569;margin-top:4px">Wer mitfährt, legen die Trainer fest – ihr bekommt dann Bescheid.</div>
    ${zeilen}
    ${offen.length>SICHTBAR?`<button type="button" class="btn tu-oben-alle" aria-expanded="false" onclick="elternTurniereAlle(this)" style="width:100%;justify-content:center;margin-top:10px">Alle ${offen.length} Turniere anzeigen ▾</button>`:""}</div>`;
}
function elternTurniereAlle(knopf){
  const karte=knopf&&knopf.closest("#turniere-oben"); if(!karte)return;
  const auf=knopf.getAttribute("aria-expanded")!=="true";
  [...karte.querySelectorAll(".tu-oben-zeile")].forEach((z,i)=>{ if(i>=2)z.hidden=!auf; });
  knopf.setAttribute("aria-expanded",String(auf));
  knopf.textContent=auf?"Weniger anzeigen ▴":`Alle ${karte.querySelectorAll(".tu-oben-zeile").length} Turniere anzeigen ▾`;
}

/* ═══ v1004 · Ersatztermin (Charles 06.12.2026) ═══
   Ein abgesagter Termin kann auf seinen Ersatz zeigen (termine.ersatz_termin_id, im Termin-Editor gesetzt).
   Die Karte zeigt dann „Ersatztermin“ mit Datum und einem Knopf, der direkt zur Rückmeldung des Ersatzes führt. */
function elternErsatzHtml(t){
  if(!t||!t.ersatz_termin_id||!_elAbgesagt(t))return "";
  const id=Number(t.ersatz_termin_id);
  return `<div class="el-ersatz" data-ersatz="${id}" style="margin-top:10px;background:#eff6ff;border:1px solid #93c5fd;border-radius:12px;padding:10px 12px">
    <div style="font-size:var(--s-text);font-weight:800;color:#1e3a8a">🔁 Ersatztermin</div>
    <div class="el-ersatz-text" style="font-size:var(--s-text);color:#1e293b;margin-top:2px">wird geladen …</div>
    <button type="button" class="btn btn-p" onclick="elternErsatzZeigen(${id})" style="width:100%;justify-content:center;margin-top:8px">Zum Ersatztermin – jetzt antworten</button></div>`;
}
async function elternErsatzFuellen(){
  const boxen=[...document.querySelectorAll(".el-ersatz[data-ersatz]")]; if(!boxen.length)return;
  const ids=[...new Set(boxen.map(b=>Number(b.dataset.ersatz)).filter(Boolean))];
  let rows=(ELTERN_TERMINE||[]).filter(x=>ids.includes(Number(x.id)));
  const fehlt=ids.filter(id=>!rows.some(x=>Number(x.id)===id));
  if(fehlt.length){ try{ const r=await fetch(`${SB_URL}/rest/v1/termine?id=in.(${fehlt.join(",")})&select=*`,{headers:sbAuthHeaders()});
    if(r.ok){ const neu=await r.json(); neu.forEach(t=>{ if(!(ELTERN_TERMINE||[]).some(x=>Number(x.id)===Number(t.id)))ELTERN_TERMINE.push(t); }); rows=rows.concat(neu); } }catch(e){} }
  boxen.forEach(b=>{ const t=rows.find(x=>Number(x.id)===Number(b.dataset.ersatz)), el=b.querySelector(".el-ersatz-text"); if(!el)return;
    if(!t){ b.remove(); return; }
    const d=new Date(t.datum+"T00:00:00"), wtag=["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()];
    el.textContent=`${wtag} ${d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"})}${t.uhrzeit?" · "+String(t.uhrzeit).slice(0,5)+" Uhr":""} · ${t.titel||t.gegner||"Termin"}`; });
}
async function elternErsatzZeigen(id){
  if(!(ELTERN_TERMINE||[]).some(x=>Number(x.id)===Number(id)))await elternErsatzFuellen();
  elternTkZeigen(id);
}

function elternPushHinweisWeg(){ if(typeof pushKarteWeg==="function")pushKarteWeg("push-hinweis-slot"); }
