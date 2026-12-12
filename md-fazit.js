/* ═══ md-fazit.js · v525 — Spiel und Festival nachbereiten ══════════════════════
   PO: „Gibt es eine Bewertungsmöglichkeit? Spieler und auch Gesamteindruck? Es sollte
   möglich sein, nicht nur die Spieler zu bewerten sondern auch andere Kriterien rund um
   das Festival." Und auf die Frage, was wohin gehört: „Wichtig sind sportlich die
   Positionen im Spiel eingehalten, Passspiel, teamverhalten, Zweikampf. Müssen überlegen
   was eher auf spieler Ebene passt und was auf Mannschaft oder auf beiden. Darf auch nicht
   zu umfangreich werden."

   Die Aufteilung, und warum sie so ist:

   SPIELER — bleibt vollständig beim Blitz-Rating (Einsatz & Zweikampf, Technik am Ball,
   Spielverständnis, Teamverhalten, Tagesform). Hier kommt nichts dazu. „Passspiel" je Kind
   wäre eine sechste Reihe, die sich mit Technik und Spielverständnis überschneidet: mehr
   Tippen, kein zusätzliches Wissen.

   MANNSCHAFT — hier steht, was man am einzelnen Kind gar nicht sehen KANN. „Positionen
   eingehalten" ist das deutlichste Beispiel: ein Achtjähriger, der brav stehen bleibt,
   während die anderen um den Ball trauben, ist nicht der gute Spieler. Die Traube ist ein
   Mannschaftsbild und meist eine Folge von Spielform und Feldgröße — also der Entscheidung
   des Trainers, nicht der des Kindes. Auf Spielerebene bewertet wäre es unfair gegenüber
   dem Kind und nutzlos für den Trainer.

   AUF BEIDEN, mit verschiedener Bedeutung — Passspiel und Zweikampf. Beim Kind sind es
   Gewohnheiten („sucht den Pass", „geht rein"), bei der Mannschaft Ergebnisse („Pässe kamen
   an", „wir haben die Zweikämpfe angenommen statt zurückzuweichen"). Gegen einen deutlich
   stärkeren Gast ist das Zweite die eigentliche Beobachtung des Tages.

   Je Team bewertet, nicht einmal fürs ganze Festival (PO-Entscheidung): Adler 1 und Adler 2
   spielen oft in verschiedenen Formen und gegen verschiedene Gäste — ein gemeinsamer Wert
   mittelt genau das weg, was man wissen will.

   Die Skala ist dieselbe wie beim Blitz-Rating (schwach / ok / stark), damit die Sprache in
   der App eine bleibt und niemand zwei Systeme im Kopf halten muss.

   Gespeichert in event_bewertung, je Trainer eine Zeile pro Termin (upsert auf
   termin_id,autor). Mehrere Meinungen zum selben Tag sind hier der Wert, nicht das Problem
   — anders als beim Blitz-Rating, wo derselbe Trainer dasselbe Kind zweimal bewertete und
   die Auswertung doppelt zählte (v471).

   Den Eltern-Puls holt dieses Fenster NICHT noch einmal ab: er steht im Termin-Fenster
   direkt über dem Knopf, der hierher führt. Zweimal nach derselben Stimmung zu fragen wäre
   der sicherste Weg, dass keiner der beiden Wege gepflegt wird. */

const FZ_REIHEN = [
  { key:"ordnung",   emo:"🧭", label:"Ordnung im Raum", hint:"verteilt geblieben oder Traube um den Ball" },
  { key:"pass",      emo:"🔗", label:"Passspiel",       hint:"kamen Pässe an, gab es Ketten" },
  { key:"zweikampf", emo:"⚔️", label:"Zweikämpfe",      hint:"angenommen oder zurückgewichen" },
  { key:"spass",     emo:"😄", label:"Spaß",            hint:"wie es den Kindern ging" }
];
const FZ_STUFEN = [
  { v:1, l:"schwach", c:"#dc2626" },
  { v:2, l:"ok",      c:"#64748b" },
  { v:3, l:"stark",   c:"#15803d" }
];
/* Der Gast wird sportlich eingeschätzt, nicht benotet. Die Frage dahinter ist die einzige,
   die im nächsten Sommer wirklich schwer ist: wen lädst du ein, damit die Kinder Spiele
   bekommen und keine Vorführungen. */
const FZ_GAST = [
  { v:"zu_schwach", l:"zu schwach", c:"#ca8a04" },
  { v:"passend",    l:"passend",    c:"#15803d" },
  { v:"zu_stark",   l:"zu stark",   c:"#dc2626" }
];
const FZ_ORGA = [
  { key:"zeitplan", emo:"⏱️", label:"Zeitplan", stufen:["zu eng","passte","zu viel Luft"] },
  { key:"felder",   emo:"📐", label:"Felder",   stufen:["zu klein","passten","zu groß"] },
  { key:"helfer",   emo:"🙌", label:"Helfer",   stufen:["zu wenige","knapp","genug"] }
];
/* Im Festival-Plan stehen unsere Mannschaften und die Gäste in EINER Liste. Alles mit
   „Adler" darin ist unseres – der Verein heißt so, und ein Gast mit demselben Namen wäre
   im Spielplan ohnehin nicht auseinanderzuhalten. */
const FZ_EIGEN = /adler/i;

let _FZ = null;   // { termin, autor, teams:[…], gaeste:[…], wert:{teams,gaeste,orga,getragen,arbeiten}, fremde }

function fzLabel(t){ return (t && t.typ === "turnier") ? "Festival" : "Spiel"; }

/* Wie viele Mannschaften hatten wir an dem Tag? Quelle ist die gespeicherte Einteilung
   („<datum>__teams", md-teams.js) – dieselbe, aus der auch der Spielplan gebaut wurde.
   Ohne Einteilung bleibt es bei einer Mannschaft; das Fenster soll nie leer dastehen. */
async function fzTeamsLesen(datum){
  try{
    const r = await fetch(`${SB_URL}/rest/v1/nominierungen?datum=eq.${encodeURIComponent(datum+"__teams")}&select=data`,{headers:sbAuthHeaders()});
    if(!r.ok) return [{ nr:1, name:"Mannschaft", form:"" }];
    const d = (((await r.json())||[])[0]||{}).data || {};
    const form = d._form || {};
    const nrs = new Set();
    Object.keys(d).forEach(k=>{ if(k.charAt(0)!=="_" && d[k]) nrs.add(String(d[k])); });
    Object.keys(form).forEach(k=>nrs.add(String(k)));
    const liste = [...nrs].map(Number).filter(n=>n>0).sort((a,b)=>a-b);
    if(!liste.length) return [{ nr:1, name:"Mannschaft", form:"" }];
    return liste.map(n=>({ nr:n, name:"Adler "+n, form:form[String(n)]||"" }));
  }catch(e){ return [{ nr:1, name:"Mannschaft", form:"" }]; }
}

/* Die Gäste stehen im Festival-Datensatz (heimturnier). Bei einem Auswärtsspiel oder ohne
   Planer bleibt die Liste leer – dann fällt der Block einfach weg, statt drei leere
   Knöpfe anzubieten. */
async function fzGaesteLesen(t){
  const aus = [];
  try{
    const r = await fetch(`${SB_URL}/rest/v1/heimturnier?datum=eq.${encodeURIComponent(t.datum)}&select=teams&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok){
      const row = ((await r.json())||[])[0];
      ((row&&row.teams)||[]).forEach(n=>{ if(n && !FZ_EIGEN.test(n)) aus.push(n); });
    }
  }catch(e){}
  /* Ein normales Spiel hat genau einen Gegner, und der steht am Termin. */
  if(!aus.length && (t.gegner||"").trim()) aus.push(t.gegner.trim());
  return aus;
}

async function fazitOpen(terminId){
  if(!sbToken()){ toast("Bitte als Trainer anmelden","err"); return; }
  document.getElementById("tmd-modal")?.remove();
  document.getElementById("fz-modal")?.remove();

  /* Der Termin kann auf der Startseite unbekannt sein: TM_TERMINE haelt dort nur die
     kommenden, und nachbereitet wird immer ein vergangener. Deshalb holt das Fenster ihn
     notfalls selbst – ohne sich auf eine Funktion aus einem anderen Modul zu verlassen. */
  let t = (typeof TM_TERMINE!=="undefined" ? (TM_TERMINE||[]) : []).find(x=>Number(x.id)===Number(terminId));
  if(!t && typeof tmTerminNachladen==="function") t = await tmTerminNachladen(terminId);
  if(!t){
    try{
      const r = await fetch(`${SB_URL}/rest/v1/termine?select=*&id=eq.${Number(terminId)}&limit=1`,{headers:sbAuthHeaders()});
      if(r.ok) t = ((await r.json())||[])[0]||null;
    }catch(e){}
  }
  if(!t){ toast("Termin nicht gefunden","err"); return; }

  const modal = document.createElement("div");
  modal.id = "fz-modal";
  modal.setAttribute("role","dialog"); modal.setAttribute("aria-modal","true");
  modal.setAttribute("aria-label", fzLabel(t)+" nachbereiten");
  modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10050;display:flex;flex-direction:column;padding:14px;overflow-y:auto";
  modal.onclick = e => { if(e.target===modal) fazitSchliessen(); };
  const c = document.createElement("div");
  c.id = "fz-card";
  c.style.cssText = "background:var(--surface);color:var(--text);max-width:460px;width:100%;margin:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4)";
  c.innerHTML = '<div style="padding:20px;color:var(--text3);font-size:var(--s-text)">Lade …</div>';
  modal.appendChild(c); document.body.appendChild(modal);

  const autor = (typeof trainerMe==="function" ? (await trainerMe()) : "") || "";
  const [teams, gaeste] = await Promise.all([fzTeamsLesen(t.datum), fzGaesteLesen(t)]);
  let meine = null, fremde = 0, fremdeRows = [];
  try{
    const r = await fetch(`${SB_URL}/rest/v1/event_bewertung?termin_id=eq.${Number(t.id)}&select=*`,{headers:sbAuthHeaders()});
    if(r.ok){
      const rows = (await r.json())||[];
      meine = rows.find(x=>x.autor===autor) || null;
      fremde = rows.filter(x=>x.autor!==autor).length;
      fremdeRows = rows.filter(x=>x.autor!==autor);
    }
  }catch(e){}

  _FZ = { termin:t, autor, teams, gaeste, fremde, fremdeRows, stand:(meine&&meine.updated_at)||null,
          wert:{ teams:(meine&&meine.teams)||{}, gaeste:(meine&&meine.gaeste)||{},
                 orga:(meine&&meine.orga)||{}, getragen:(meine&&meine.getragen)||"",
                 arbeiten:(meine&&meine.arbeiten)||"" },
          schon: !!meine };
  fazitRender();
  nbWegStart("spiel");   // v627: geführte Nachbereitung als Standard
}

function fazitSchliessen(){ nbDiktatStop(); _nbWeg=null; document.getElementById("fz-modal")?.remove(); _FZ=null; }   // v628: Notiz und Tagebuch-Vorschlag bleiben bis zum nächsten Termin (nbSprachHtml)

function fzStufenHtml(gruppe, id, stufen, aktuell){
  return `<div style="display:flex;gap:5px">${stufen.map(st=>{
    const an = String(aktuell)===String(st.v);
    return `<button onclick="fazitSet('${gruppe}','${id}','${st.v}')" aria-pressed="${an}" style="flex:1;min-height:44px;font-size:var(--s-text);border:1px solid var(--rand-bedien);border-radius:var(--r);cursor:pointer;font-family:inherit;background:${an?st.c:"var(--surface2)"};color:${an?"#fff":"var(--text2)"};font-weight:${an?"800":"600"}">${an?"✓ ":""}${st.l}</button>`;
  }).join("")}</div>`;
}

function fazitRender(){
  const c = document.getElementById("fz-card"); if(!c||!_FZ) return;
  const t = _FZ.termin, w = _FZ.wert;
  const d = new Date(t.datum+"T00:00:00");
  const datumStr = ["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]+" "+d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"});
  const sec = x => `<div style="font-size:var(--s-text);font-weight:800;color:var(--text);margin:16px 0 6px">${x}</div>`;
  const fld = "width:100%;box-sizing:border-box;padding:9px;border:var(--border-s);border-radius:8px;font-family:inherit;font-size:var(--s-text);background:var(--surface2);color:var(--text)";

  const teamsHtml = _FZ.teams.map(tm=>{
    const v = w.teams[String(tm.nr)] || {};
    return `<div style="border:var(--border-s);border-radius:12px;padding:10px 11px;margin-bottom:8px;background:var(--surface2)">
      <div style="font-size:var(--s-text);font-weight:800;margin-bottom:8px">${esc(tm.name)}${tm.form?`<span style="font-size:var(--s-klein);font-weight:600;color:var(--text3)"> · ${esc(tm.form)}</span>`:""}</div>
      ${FZ_REIHEN.map(re=>`<div style="margin-bottom:7px">
        <div style="font-size:var(--s-klein);font-weight:700;margin-bottom:3px">${re.emo} ${re.label}<span style="font-weight:500;color:var(--text3)"> · ${re.hint}</span></div>
        ${fzStufenHtml("teams", tm.nr+":"+re.key, FZ_STUFEN, v[re.key])}
      </div>`).join("")}
    </div>`;
  }).join("");

  const gaesteHtml = _FZ.gaeste.length ? _FZ.gaeste.map(g=>`<div style="margin-bottom:7px">
      <div style="font-size:var(--s-klein);font-weight:700;margin-bottom:3px">${esc(g)}</div>
      ${fzStufenHtml("gaeste", g, FZ_GAST, w.gaeste[g])}
    </div>`).join("")
    + `<div style="font-size:var(--s-klein);color:var(--text3);margin-top:2px">Landet beim Gegner in der Gegner-Datenbank – für die Einladungsliste des nächsten Festivals.</div>`
    : "";

  const orgaHtml = FZ_ORGA.map(o=>`<div style="margin-bottom:7px">
      <div style="font-size:var(--s-klein);font-weight:700;margin-bottom:3px">${o.emo} ${o.label}</div>
      ${fzStufenHtml("orga", o.key, o.stufen.map((l,i)=>({v:i+1,l,c:i===1?"#15803d":"#64748b"})), w.orga[o.key])}
    </div>`).join("");

  c.innerHTML = `${mdlHead("fz-modal","📋",fzLabel(t)+" nachbereiten",esc(t.titel||fzLabel(t))+" · "+datumStr,"#0891b2")}

    <div style="font-size:var(--s-klein);color:var(--text2);background:var(--surface2);border-radius:10px;padding:9px 11px;line-height:1.5">
      Hier geht es um die <b>Mannschaft</b>. Die einzelnen Kinder stehen im Blitz-Rating – was hier gefragt ist, sieht man am einzelnen Kind gar nicht.
    </div>
    ${nbSprachHtml("spiel", "t"+t.id)}
    ${typeof stempelHtml==="function"?stempelHtml(_FZ.autor||"Trainer",_FZ.stand,_FZ.schon?"· deine Nachbereitung":"· du bewertest"):""}
    ${_FZ.fremde?`<div style="font-size:var(--s-klein);color:var(--text2);margin-top:6px">👥 Auch bewertet von ${esc((_FZ.fremdeRows||[]).map(x=>x.autor).join(", "))} – deine Einschätzung kommt daneben, sie ersetzt nichts.</div>`:""}

    ${sec("Wie hat die Mannschaft gespielt")}
    ${teamsHtml}

    ${_FZ.gaeste.length?sec("Wie stark waren die Gäste")+gaesteHtml:""}

    ${sec("Zwei Sätze")}
    <label style="font-size:var(--s-klein);font-weight:700">Das hat getragen
      <textarea id="fz-getragen" class="wachsen" rows="2" maxlength="4000" style="${fld};margin-top:3px;resize:vertical" placeholder="Was heute gut lief – auch fürs Lob in der Kabine">${esc(w.getragen)}</textarea></label>
    <label style="font-size:var(--s-klein);font-weight:700;display:block;margin-top:8px">Daran arbeiten wir
      <textarea id="fz-arbeiten" class="wachsen" rows="2" maxlength="4000" style="${fld};margin-top:3px;resize:vertical" placeholder="Steht beim nächsten Trainingsplan wieder da">${esc(w.arbeiten)}</textarea></label>

    <details style="margin-top:12px;border:var(--border-s);border-radius:12px;background:var(--surface2)">
      <summary style="cursor:pointer;min-height:44px;display:flex;align-items:center;padding:0 12px;font-size:var(--s-text);font-weight:800;color:var(--text2)">⚙️ Organisation – wenn etwas hakte</summary>
      <div style="padding:2px 12px 12px">${orgaHtml}</div>
    </details>

    <div style="display:flex;gap:8px;margin-top:14px">
      <button class="btn btn-p" style="flex:1;min-height:48px;justify-content:center;font-size:var(--s-karte)" onclick="fazitSpeichern()"><i class="ti ti-check"></i>Speichern</button>
      <button class="btn btn-sm" style="min-height:48px" onclick="fazitSchliessen()">Schließen</button>
    </div>
    <button type="button" class="btn" style="width:100%;min-height:48px;margin-top:8px;justify-content:center" onclick="nbVerzichtOpen('t${Number(t.id)}',{art:'${t.typ==="turnier"?"turnier":"spiel"}',datum:'${esc(String(t.datum||"").slice(0,10))}',titel:'${jsq(t.titel||t.gegner||"")}'})"><i class="ti ti-archive"></i>Nichts eintragen</button>
    <div style="font-size:var(--s-klein);color:var(--text3);margin-top:6px;text-align:center">Alles freiwillig – auch halb ausgefüllt ist besser als gar nicht.</div>`;
  if(typeof felderWachsen==="function") felderWachsen(c);
  if(_nbWeg && _nbWeg.art==="spiel") nbWegZeichnen();   // v627: der Ablauf überlebt das Neuzeichnen des Bogens
}

/* Derselbe Knopf nochmal = Antwort zurücknehmen. Ohne das bleibt ein Fehlgriff für immer
   stehen, und der Trainer hat keinen Weg zurück auf „nicht beantwortet". */
function fazitSet(gruppe, id, wert){
  if(!_FZ) return;
  fazitTexteMerken();
  if(gruppe==="teams"){
    const [nr,key] = id.split(":");
    const v = _FZ.wert.teams[nr] = _FZ.wert.teams[nr] || {};
    v[key] = (String(v[key])===String(wert)) ? undefined : Number(wert);
    if(v[key]===undefined) delete v[key];
  }else{
    const ziel = _FZ.wert[gruppe];
    const neu = (gruppe==="orga") ? Number(wert) : wert;
    if(String(ziel[id])===String(wert)) delete ziel[id]; else ziel[id]=neu;
  }
  fazitRender();
}

/* Die Textfelder leben im DOM, die Antippfelder in _FZ. Jedes Neuzeichnen wirft das DOM
   weg – ohne dieses Merken wäre ein angefangener Satz beim nächsten Tippen verschwunden. */
function fazitTexteMerken(){
  if(!_FZ) return;
  const g = document.getElementById("fz-getragen"), a = document.getElementById("fz-arbeiten");
  /* v679 (fehlerbild-abgeschnitten.md): hier stand .slice(0,300) – der Eintrag vom 26.09. endete
     deshalb mitten im Satz. Das Feld selbst erlaubt 4000 Zeichen; gekürzt wird nicht mehr. */
  if(g) _FZ.wert.getragen = g.value;
  if(a) _FZ.wert.arbeiten = a.value;
}

async function fazitSpeichern(opt){
  if(!_FZ) return;
  fazitTexteMerken();
  const w = _FZ.wert;
  const body = { termin_id:Number(_FZ.termin.id), autor:_FZ.autor, teams:w.teams, gaeste:w.gaeste,
                 orga:w.orga, getragen:w.getragen||null, arbeiten:w.arbeiten||null,
                 updated_at:new Date().toISOString() };
  const notiz = nbSprachnotizFuer("t"+_FZ.termin.id); if(notiz) body.sprachnotiz = notiz;   // v628
  try{
    const r = await fetch(`${SB_URL}/rest/v1/event_bewertung?on_conflict=termin_id,autor`,
      { method:"POST", headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates'}, body:JSON.stringify(body) });
    if(sbCheck401(r)) return;
    if(!r.ok && r.status!==201 && r.status!==204){ toast(sbDeniedMsg(r,"Konnte nicht speichern"),"err"); return; }
  }catch(e){ toast("Netzwerkfehler","err"); return; }
  /* v526: Statt eines weiteren Toasts der Weg ins Tagebuch. Genau hier ist der Moment,
     in dem die Beobachtung noch frisch ist – eine Stunde spaeter wird sie abgeschrieben
     oder gar nicht. Der Eintrag zieht sich Ausloeser und Beobachtung aus dem, was gerade
     gespeichert wurde. */
  const terminId = Number(_FZ.termin.id);
  fazitSchliessen();
  if(typeof trainerTodoLoad==="function") trainerTodoLoad();
  if(opt && typeof opt.danach==="function") return opt.danach();   // v679: „Wie war's?“ geht direkt zur Prüfkarte
  if(typeof tagebuchAusEvent==="function") fzWeiterInsTagebuch(terminId);
  else toast("Gespeichert ✓");
}
/* Kein stiller Sprung: gespeichert ist gespeichert, das Tagebuch ist ein Angebot.
   Ein Fenster, das sich von selbst oeffnet, waere am Spielfeldrand ein Uebergriff. */
function fzWeiterInsTagebuch(terminId){
  document.getElementById("fz-weiter")?.remove();
  /* v679: Liegt aus der Sprachnotiz schon ein gespeicherter Vorschlag, geht es zu dessen Prüfung –
     kein zweiter Eintrag, kein zweiter KI-Aufruf. */
  const vid = (typeof tbVorschlagIdFuer==="function") ? tbVorschlagIdFuer("t"+Number(terminId)) : null;
  if(vid){ nbWeiterZurPruefung(vid, "Gespeichert ✓"); return; }
  const box = document.createElement("div");
  box.id = "fz-weiter";
  box.setAttribute("role","dialog"); box.setAttribute("aria-modal","true");
  box.setAttribute("aria-label","Gespeichert");
  box.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10055;display:flex;align-items:center;justify-content:center;padding:18px";
  box.onclick = e => { if(e.target===box) box.remove(); };
  box.innerHTML = `<div style="background:var(--surface);color:var(--text);max-width:380px;width:100%;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4)">
    <div style="font-size:var(--s-karte);font-weight:800">Gespeichert ✓</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin:6px 0 14px;line-height:1.5">Willst du daraus einen Tagebucheintrag machen? Auslöser und Beobachtung stehen schon da – es fehlen nur dein Aha und die Konsequenz.</div>
    <button class="btn btn-p" onclick="document.getElementById('fz-weiter').remove();tagebuchAusEvent(${Number(terminId)})" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)"><i class="ti ti-book"></i>Ins Tagebuch</button>
    <button class="btn" onclick="document.getElementById('fz-weiter').remove()" style="width:100%;min-height:48px;margin-top:8px;justify-content:center">Später</button>
  </div>`;
  document.body.appendChild(box);
}

/* Welche vergangenen Spiele und Festivals hat DIESER Trainer noch nicht nachbereitet?
   Liefert die Termine, nicht das HTML – das To-Do baut views.js, die Auswertung könnte
   später dieselbe Liste brauchen. */
async function fazitOffene(tage){
  const heute = isoLokal();
  const ab = new Date(Date.now()-(tage||14)*864e5).toISOString().slice(0,10);
  try{
    const r = await fetch(`${SB_URL}/rest/v1/termine?select=id,datum,titel,gegner,typ,uhrzeit_ende,platz_status&typ=in.(spiel,turnier)&datum=gte.${ab}&datum=lte.${heute}&order=datum.desc&limit=5`,{headers:sbAuthHeaders()});
    if(!r.ok) return [];
    /* v1030 · Charles 12.12.: Ein ausgefallenes Spiel oder Festival fragt nicht mehr nach – es steht mit Grund im Tagebuch. */
    const rows = ((await r.json())||[]).filter(t=>(typeof terminVorbei!=="function"||terminVorbei(t)) && !(typeof terminFaelltAus==="function"&&terminFaelltAus(t)));
    if(!rows.length) return [];
    const autor = (typeof trainerMe==="function" ? (await trainerMe()) : "") || "";
    const ids = rows.map(t=>t.id).join(",");
    const b = await fetch(`${SB_URL}/rest/v1/event_bewertung?termin_id=in.(${ids})&select=termin_id,autor`,{headers:sbAuthHeaders()});
    const fertig = new Set(b.ok ? ((await b.json())||[]).filter(x=>x.autor===autor).map(x=>Number(x.termin_id)) : []);
    /* v766: Abgelegtes („Nichts eintragen“) und der Altbestand bis 08.10.2026 gelten als erledigt. */
    const verz = await nbVerzichtLaden(autor);
    return rows.filter(t=>!fertig.has(Number(t.id)) && !verz.has("t"+Number(t.id)) && !nbAltbestand(t.datum));
  }catch(e){ return []; }
}

/* ═══ v766 · Nachbereitung ablehnen ═════════════════════════════════════════════════════
   PO 13.10.: Bewertungen von Trainings und Spielen müssen sich ablehnen lassen – mit freiwilligem Grund
   („war nicht dabei“, „keine Zeit“, „nichts Besonderes festgestellt“, eigener Text). Kein Trainer wird
   gezwungen, etwas einzutragen. Je Trainer und Termin eine Zeile in nachbereitung_verzicht; die Karte
   „Wie war's?“, die To-dos und die Benachrichtigung fragen danach nicht mehr, das Tagebuch führt die
   abgelegten Termine in einem eigenen Abschnitt.
   Altbestand: alles bis einschließlich 08.10.2026 gilt als erledigt (PO 13.10.: „alle vergangenen
   Bewertungen, Stand 08.10.2026, als erledigt ablegen“) – ohne Eintrag, ohne Zeile je Trainer. */
/* v955 · Charles 23.11.: „Alle Rückmeldungen, die älter sind als 2.11.26, ablegen und aus der Erinnerungsliste rausnehmen.“
   Die Grenze rückt auf den 01.11.2026 – für alle Trainer, ohne Zeile je Trainer (wie der Altbestand bis 08.10.). */
const NB_ALTBESTAND_BIS = "2026-11-01";
const NB_GRUENDE = [
  { k:"nicht_dabei",       t:"War nicht dabei" },
  { k:"keine_zeit",        t:"Keine Zeit" },
  { k:"nichts_besonderes", t:"Nichts Besonderes festgestellt" },
  { k:"sonstiges",         t:"Anderer Grund" }
];
function nbGrundText(k){ const g = NB_GRUENDE.find(x=>x.k===k); return g ? g.t : ""; }
/* v957 · Charles 23.11.: „Nur offene Rückmeldungen der letzten 10 Tage anzeigen. Danach automatisch archivieren.“
   Neben der festen Grenze gilt jetzt ein rollendes Fenster: was älter als EB_OFFEN_TAGE (views.js) ist, ist abgelegt –
   für Liste, To-dos, Spiel- und Festival-Erinnerung und das Tagebuch. */
function nbAblageGrenze(){
  const tage = (typeof EB_OFFEN_TAGE!=="undefined") ? EB_OFFEN_TAGE : 10;
  return isoLokal(new Date(Date.now() - tage*864e5));
}
function nbAltbestand(datum){
  if(!datum) return false;
  const d = String(datum).slice(0,10);
  return d <= NB_ALTBESTAND_BIS || d < nbAblageGrenze();
}
/* Menge der abgelegten Schlüssel („d2026-10-08“, „t123“) dieses Trainers; ohne Verbindung oder vor der Migration leer. */
async function nbVerzichtLaden(autor){
  const out = new Set();
  if(!autor || typeof sbToken!=="function" || !sbToken()) return out;
  try{
    const r = await fetch(`${SB_URL}/rest/v1/nachbereitung_verzicht?select=schluessel&autor=eq.${encodeURIComponent(autor)}&limit=500`,{headers:sbAuthHeaders()});
    if(r.ok) ((await r.json())||[]).forEach(x=>out.add(String(x.schluessel)));
  }catch(e){}
  return out;
}
function nbVerzichtNeuZeichnen(){
  if(typeof wieWarsKarte==="function") wieWarsKarte();
  if(typeof trainerTodoLoad==="function") trainerTodoLoad();
  if(document.getElementById("tb-liste") && typeof tagebuchListe==="function") tagebuchListe();
}
/* opt: { art:"training|spiel|turnier", datum:"YYYY-MM-DD", titel:"…", danach:fn } */
async function nbVerzichtOpen(schluessel, opt){
  opt = opt || {};
  schluessel = String(schluessel||"");
  if(!/^(d\d{4}-\d{2}-\d{2}|t\d+)$/.test(schluessel)){ toast("Dieser Termin lässt sich nicht ablegen","err"); return; }
  if(typeof sbToken!=="function" || !sbToken()){ toast("Bitte als Trainer anmelden","err"); return; }
  const art = opt.art || (schluessel[0]==="d" ? "training" : "spiel");
  const datum = opt.datum || (schluessel[0]==="d" ? schluessel.slice(1) : "");
  const autor = (typeof trainerMe==="function" ? (await trainerMe()) : "") || "";
  if(!autor){ toast("Dein Trainername ist nicht bekannt – bitte neu anmelden","err"); return; }
  let alt = null;
  try{
    const r = await fetch(`${SB_URL}/rest/v1/nachbereitung_verzicht?select=grund,notiz&autor=eq.${encodeURIComponent(autor)}&schluessel=eq.${encodeURIComponent(schluessel)}&limit=1`,{headers:sbAuthHeaders()});
    if(r.ok) alt = ((await r.json())||[])[0] || null;
  }catch(e){}
  document.getElementById("nb-verzicht")?.remove();
  const wo = art==="training" ? "Training" : art==="turnier" ? "Festival" : "Spiel";
  const wann = datum ? new Date(datum+"T00:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"2-digit"}) : "";
  const box = document.createElement("div");
  box.id = "nb-verzicht"; box.setAttribute("role","dialog"); box.setAttribute("aria-modal","true"); box.setAttribute("aria-label","Nichts eintragen");
  box.dataset.schluessel = schluessel; box.dataset.art = art; box.dataset.datum = datum; box.dataset.grund = alt && alt.grund || "";
  box._danach = opt.danach || null;
  box.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10080;display:flex;align-items:center;justify-content:center;padding:14px;overflow-y:auto";
  box.onclick = e => { if(e.target===box) box.remove(); };
  box.innerHTML = `<div style="background:var(--surface);color:var(--text);max-width:420px;width:100%;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4);margin:auto">
    <div style="font-size:var(--s-karte);font-weight:800">Nichts eintragen</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin:2px 0 4px">${esc(wo)}${opt.titel?" „"+esc(opt.titel)+"“":""}${wann?" · "+esc(wann):""}</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin:0 0 12px;line-height:1.5">Das ist völlig in Ordnung – niemand muss etwas eintragen. Der Termin ist dann abgelegt, die App fragt nicht mehr nach. Ein Grund ist freiwillig.</div>
    <div role="group" aria-label="Grund (freiwillig)" id="nb-verzicht-gruende" style="display:flex;flex-direction:column;gap:8px"></div>
    <label for="nb-verzicht-notiz" style="display:block;font-size:var(--s-klein);color:var(--text2);margin:12px 0 4px">Anmerkung (freiwillig)</label>
    <textarea id="nb-verzicht-notiz" rows="2" maxlength="500" placeholder="z. B. Urlaub, Spätschicht …" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);line-height:1.5;background:var(--surface2);color:var(--text);resize:vertical">${esc(alt&&alt.notiz||"")}</textarea>
    <div id="nb-verzicht-status" role="status" aria-live="polite" style="font-size:var(--s-klein);color:var(--text2);min-height:1em;margin-top:6px"></div>
    <button id="nb-verzicht-ok" class="btn btn-p" onclick="nbVerzichtSpeichern()" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte);margin-top:6px"><i class="ti ti-archive"></i>${alt?"Änderung ablegen":"Ablegen"}</button>
    ${alt?`<button class="btn" onclick="nbVerzichtZurueck()" style="width:100%;min-height:48px;margin-top:8px;justify-content:center"><i class="ti ti-arrow-back-up"></i>Doch eintragen – wieder offen</button>`:""}
    <button class="btn" onclick="document.getElementById('nb-verzicht').remove()" style="width:100%;min-height:48px;margin-top:8px;justify-content:center">Abbrechen</button>
  </div>`;
  document.body.appendChild(box);
  nbVerzichtGruendeZeichnen();
}
/* Aus dem Einstieg der geführten Nachbereitung: Termin und Art kennt der Ablauf selbst. */
function nbVerzichtImWeg(){
  const art = _nbWeg && _nbWeg.art;
  if(art==="training" && typeof EB_DATUM!=="undefined" && EB_DATUM){
    const d = String(EB_DATUM).replace(/[^0-9-]/g,"");
    nbVerzichtOpen("d"+d, { art:"training", datum:d });
  }else if(_FZ && _FZ.termin){
    const t = _FZ.termin;
    nbVerzichtOpen("t"+Number(t.id), { art:t.typ==="turnier"?"turnier":"spiel", datum:String(t.datum||"").slice(0,10), titel:t.titel||t.gegner||"" });
  }
}
function nbVerzichtGruendeZeichnen(){
  const box = document.getElementById("nb-verzicht"), host = document.getElementById("nb-verzicht-gruende"); if(!box || !host) return;
  const gewaehlt = box.dataset.grund || "";
  host.innerHTML = NB_GRUENDE.map(g=>{
    const an = gewaehlt===g.k;
    return `<button type="button" onclick="nbVerzichtGrund('${g.k}')" aria-pressed="${an}" style="display:flex;align-items:center;gap:10px;width:100%;min-height:48px;text-align:left;padding:8px 12px;border-radius:10px;font-family:inherit;font-size:var(--s-karte);font-weight:${an?800:600};cursor:pointer;color:var(--text);background:${an?"var(--surface2)":"var(--surface)"};border:${an?"2px solid var(--purple)":"1px solid var(--rand-bedien)"}"><i class="ti ti-${an?"circle-check-filled":"circle"}" aria-hidden="true"></i><span>${esc(g.t)}</span></button>`;
  }).join("");
}
/* Ein zweiter Tipp nimmt die Wahl zurück – ohne Grund ablegen ist ausdrücklich erlaubt. */
function nbVerzichtGrund(k){
  const box = document.getElementById("nb-verzicht"); if(!box) return;
  box.dataset.grund = box.dataset.grund===k ? "" : k;
  nbVerzichtGruendeZeichnen();
}
async function nbVerzichtSpeichern(){
  const box = document.getElementById("nb-verzicht"); if(!box) return;
  const st = document.getElementById("nb-verzicht-status"), ok = document.getElementById("nb-verzicht-ok");
  if(ok && ok.disabled) return;
  const autor = (typeof trainerMe==="function" ? (await trainerMe()) : "") || "";
  if(!autor){ if(st) st.textContent = "Dein Trainername ist nicht bekannt – bitte neu anmelden."; return; }
  const notiz = (document.getElementById("nb-verzicht-notiz")?.value||"").trim().slice(0,500);
  const body = { autor, schluessel:box.dataset.schluessel, datum:box.dataset.datum || isoLokal(), art:box.dataset.art,
                 grund:box.dataset.grund || null, notiz:notiz || null };
  if(ok){ ok.disabled = true; }
  try{
    const r = await fetch(`${SB_URL}/rest/v1/nachbereitung_verzicht?on_conflict=autor,schluessel`,{ method:"POST",
      headers:{ ...sbAuthHeaders(), 'Prefer':'resolution=merge-duplicates,return=minimal' }, body:JSON.stringify(body) });
    if(typeof sbCheck401==="function" && sbCheck401(r)) return;
    if(!r.ok){ if(ok) ok.disabled = false; if(st) st.textContent = (typeof sbDeniedMsg==="function" ? sbDeniedMsg(r,"Konnte nicht ablegen") : "Konnte nicht ablegen")+" – es wurde nichts verändert."; return; }
  }catch(e){ if(ok) ok.disabled = false; if(st) st.textContent = "Keine Verbindung – es wurde nichts abgelegt. Bitte gleich nochmal."; return; }
  const danach = box._danach;
  box.remove();
  /* Offene Bewertungsfenster schließen: abgelegt heißt, dass hier nichts mehr zu tun ist. */
  document.getElementById("eb-modal")?.remove();
  if(typeof fazitSchliessen==="function" && document.getElementById("fz-modal")) fazitSchliessen();
  toast("Abgelegt ✓ – steht im Tagebuch");
  nbVerzichtNeuZeichnen();
  if(typeof danach==="function") danach();
}
async function nbVerzichtZurueck(){
  const box = document.getElementById("nb-verzicht"); if(!box) return;
  const autor = (typeof trainerMe==="function" ? (await trainerMe()) : "") || "";
  if(!autor) return;
  const st = document.getElementById("nb-verzicht-status");
  try{
    const r = await fetch(`${SB_URL}/rest/v1/nachbereitung_verzicht?autor=eq.${encodeURIComponent(autor)}&schluessel=eq.${encodeURIComponent(box.dataset.schluessel)}`,{ method:"DELETE", headers:sbAuthHeaders() });
    if(typeof sbCheck401==="function" && sbCheck401(r)) return;
    if(!r.ok){ if(st) st.textContent = "Konnte nicht zurücknehmen."; return; }
  }catch(e){ if(st) st.textContent = "Keine Verbindung – nichts verändert."; return; }
  box.remove();
  toast("Wieder offen ✓");
  nbVerzichtNeuZeichnen();
}

/* ═══ v627 · Sprachnotiz → Nachbereitung ═══════════════════════════════════════
   PO (Bildschirmfoto „Einheit bewerten“): „Wenn ich Einheiten nachbewerte, sei es Training,
   Spiele oder Festivals, wäre es gut, dass ich diese auch per Sprachnotiz eingeben kann und die
   KI dann diese Notizen übernimmt und strukturiert.“

   Oben im Fenster ein Kasten: frei erzählen (Mikrofon-Knopf oder das Mikrofon der Tastatur),
   dann „In den Bogen übernehmen“. Die Edge Function ki-nachbereitung ordnet das Gesagte den
   Feldern zu; hier wird es eingetragen – sichtbar, änderbar, NICHT gespeichert. Gespeichert
   wird wie immer mit dem Knopf unten. Was nicht gesagt wurde, bleibt, wie es war.

   Datenschutz: Vor dem Senden werden alle Kindernamen aus dem Kader durch „Kind 1“, „Kind 2“ …
   ersetzt; die Antwort wird zurückübersetzt. Beim Sprachmodell kommt kein Name an. */
let _nbText = "", _nbFuer = "", _nbTb = null;
let _nbTbSichern = Promise.resolve(null), _nbBewertungZeilen = [], _nbSchnell = null;   // v679
let _nbMit = "";   // v806: Schlussfrage „Was nehmen wir mit?“ im Kachel-Weg – wird der Tagebuch-Entwurf
/* v628: Der gesprochene Text wird mit der Nachbereitung gespeichert (Spalte sprachnotiz) –
   vorher ging er beim Schließen verloren. Nur für den Termin, zu dem er gehört. */
/* v679: ohne .slice(0,4000) – die Notiz ist das Original (fehlerbild-abgeschnitten.md). Das Feld
   nimmt 12000 Zeichen an, genau so viel wird gespeichert. */
function nbSprachnotizFuer(fuer){ const t = String(_nbText||"").trim(); return (fuer===_nbFuer && t) ? t : undefined; }
function nbTagebuchVorschlag(fuer){ return (_nbTb && _nbTb.fuer===fuer) ? _nbTb.v : null; }
/* „Kind n“ aus der KI-Antwort → Vorname im Tagebuch der App (v638, PO: „… dass für mein eigenes
   Tagebuch innerhalb der App die Klarnamen, also die Vornamen der Spieler … erfasst werden“).
   Nach außen – Teilen, Export, Lehrgang – ersetzt md-tagebuch.js (tbPseudonym) sie durch Buchstaben.
   Der Name des Schlüssels bleibt, damit ältere Aufrufer nicht brechen. */
function nbTbDecknamen(tb, m){
  if(!tb) return null;
  const um = t => String(t||"").replace(/Kind (\d+)/g, (x,n)=>{
    const name = m && m.zurueck ? m.zurueck["Kind "+n] : null;
    return name ? (typeof tbVorname==="function" ? tbVorname(name) : String(name).split(/\s+/)[0]) : "ein Kind";
  });
  /* v679: Konsequenzen als Liste (höchstens zwei), Rückfragen und To-dos – alle zurückübersetzt. */
  const kons = (Array.isArray(tb.konsequenzen) ? tb.konsequenzen : (tb.konsequenz ? [tb.konsequenz] : [])).map(um).filter(Boolean).slice(0,2);
  return { baustein:tb.baustein, beobachtung:um(tb.beobachtung), aha:um(tb.aha), konsequenzen:kons,
           konsequenz:kons.join("\n"), schlagworte:(tb.schlagworte||[]).map(um),
           rueckfragen:(tb.rueckfragen||[]).map(r=>({ frage:um(r.frage||r), feld:r.feld||"beobachtung" })).slice(0,2),
           todos:(tb.todos||[]).map(t=>({ text:um(t.text), zustaendig:t.zustaendig||null })).filter(t=>t.text) };
}
function nbSprachHtml(art, fuer){
  /* Der Text gehört zu genau einem Termin – wer zum nächsten Tag wechselt, fängt leer an. */
  if(String(fuer||"") !== _nbFuer){ _nbFuer = String(fuer||""); _nbText = ""; _nbTb = null; _nbMit = ""; nbDiktatStop(); }
  const kannHoeren = typeof diktatMoeglich==="function" && diktatMoeglich();
  const fld = "width:100%;box-sizing:border-box;padding:9px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text);resize:vertical";
  return `<div id="nb-box" style="border:1px solid var(--rand-bedien);border-radius:12px;background:var(--surface2);padding:10px 11px;margin:10px 0 4px">
    <div style="font-size:var(--s-text);font-weight:800">🎙️ Per Sprachnotiz ausfüllen</div>
    <div style="font-size:var(--s-klein);color:var(--text2);margin:2px 0 8px;line-height:1.45">Erzähl frei, wie es lief – ${art==="training"?"Einheit, einzelne Übungen, einzelne Kinder":"Mannschaften, Gäste, was getragen hat, woran ihr arbeitet"}. Die KI trägt ein, was du sagst; gespeichert wird erst mit dem Knopf unten.</div>
    <textarea id="nb-text" rows="3" maxlength="12000" style="${fld};max-height:50vh" placeholder="${kannHoeren?"Mikrofon antippen und sprechen – oder hier tippen bzw. das Mikrofon der Tastatur nutzen":"Hier tippen oder das Mikrofon der Tastatur nutzen"}" oninput="_nbText=this.value;nbFeldHoehe(this)">${esc(_nbText)}</textarea>
    <!-- v638: Die Reihe bricht um, statt über den Kasten hinauszuragen (PO-Screenshot: „KI ordnet zu“ ragte rechts heraus). -->
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
      ${kannHoeren?`<button id="nb-mic" class="btn" style="flex:1 1 150px;min-height:48px;justify-content:center" onclick="nbDiktat('${art}')"><i class="ti ti-microphone"></i>${_nbText?"Weiter einsprechen":"Einsprechen"}</button>`:""}
      <button id="nb-gross" class="btn" style="flex:0 0 48px;min-height:48px;justify-content:center" onclick="nbGross('${art}',false)" aria-label="Text groß anzeigen und bearbeiten"><i class="ti ti-arrows-maximize"></i></button>
      <button id="nb-los" class="btn btn-p" style="flex:1 1 150px;min-height:48px;justify-content:center;white-space:nowrap" onclick="nbAuswerten('${art}')"><i class="ti ti-sparkles"></i>Fertig – auswerten</button>
    </div>
    <div id="nb-status" role="status" aria-live="polite" style="font-size:var(--s-klein);color:var(--text2);margin-top:6px;line-height:1.45"></div>
  </div>`;
}
/* v630: Das Einsprechen läuft über den gemeinsamen Diktat-Weg in core.js (diktatStart) –
   Bildschirm bleibt an, keine doppelten Wörter, Anzeige was ankommt, Pause und Weiter. */
function nbDiktatStop(){ if(typeof _dk!=="undefined" && _dk && /^nb-/.test(_dk.feldId)) diktatStop(); }
function nbDiktat(art){ nbGross(art, true); }
function nbFeldHoehe(el){ if(!el) return; el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight + 2, Math.round(window.innerHeight*0.5)) + "px"; }

/* v630 · Vollansicht der Sprachnotiz. PO: „Wenn ich eine längere Sprachnachricht eingebe, wird es
   schwer, diese im Textfeld überhaupt lesen zu können … vielleicht erscheint ein größeres
   Textfenster. Und dann nochmal einen Button KI-Zusammenfassung.“ Kachel: „So bauen, mit in v630“.

   Einsprechen öffnet sie bildschirmfüllend: oben „Hört zu“ mit dem gerade Verstandenen, darunter
   der Text groß und bearbeitbar, unten am Daumen Pause/Weiter, daneben „KI auswerten“. Die KI
   trägt dann NICHT sofort ein, sondern zeigt zuerst, was sie eintragen würde – erst „In den Bogen
   übernehmen“ setzt die Felder. Es gibt kein zweites Textfeld im Speicher: die Vollansicht
   schreibt in dasselbe wie das kleine Feld, und der KI-Weg ist derselbe (nbKiHolen, nbKiAnwenden). */
let _nbGrossErg = null;
/* v805 · Leitfaden vor dem Einsprechen (Charles 08.11.2026): vier Punkte in der Reihenfolge des Ablaufs, dazu zwei Sätze, warum zwei Minuten helfen.
   Training und Spieltag haben je eigene Punkte. „Nichts Besonderes“ ist eine gültige Antwort – sonst wird abgehakt statt erzählt. */
const NB_LEITFADEN = {
  training: ["Ankommen und Aufbau – nur, wenn etwas auffiel.", "Deine Übungen: Was lief gut, was musstest du ändern?", "Die Kinder: Hat es Spaß gemacht? Wer fiel positiv oder anders auf?", "Besonderes, zum Beispiel Verletzung, Streit, Material oder Abbau."],
  spiel: ["Ankunft und Organisation.", "Spielverlauf, Aufstellung und Einsatzzeiten.", "Die Kinder: Spaß, Fairplay, Stimmung.", "Besonderes zu Gegner, Schiedsrichter, Eltern oder Verletzungen."]
};
function nbLeitfadenHtml(art, offen, id){
  const punkte = NB_LEITFADEN[art==="training" ? "training" : "spiel"];
  return `<details id="${id||"nb-leitfaden"}" ${offen?"open":""} style="border:1px solid var(--rand-bedien);border-radius:12px;background:var(--surface2)">
      <summary style="min-height:44px;display:flex;align-items:center;padding:0 12px;font-weight:800;font-size:var(--s-text);cursor:pointer">Woran du beim Erzählen denken kannst</summary>
      <div style="padding:0 12px 10px;font-size:var(--s-text);line-height:1.5">
        <ol style="margin:0 0 8px;padding-left:20px">${punkte.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>
        <div style="color:var(--text2)">Nur, was dir einfällt – „nichts Besonderes“ ist auch eine Antwort. Zwei Minuten reichen: Was du jetzt sagst, wüssten wir in vier Wochen nicht mehr, und es hilft uns, jedes Kind fair zu fördern.</div>
      </div>
    </details>`;
}
function nbGross(art, mikro){
  document.getElementById("nb-gross-ov")?.remove();
  _nbGrossErg = null;
  const kann = typeof diktatMoeglich==="function" && diktatMoeglich();
  const ov = document.createElement("div");
  ov.id = "nb-gross-ov"; ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-label","Sprachnotiz");
  ov.dataset.art = art;
  ov.style.cssText = "position:fixed;inset:0;z-index:10068;background:var(--surface);color:var(--text);display:flex;flex-direction:column;gap:8px;padding:12px 14px calc(12px + env(safe-area-inset-bottom))";
  ov.innerHTML = `<div style="display:flex;align-items:center;gap:8px">
      <div style="flex:1;font-size:var(--s-teil);font-weight:800">🎙️ Erzähl, wie es lief</div>
      <button class="btn" style="min-height:44px" onclick="nbGrossZu()" aria-label="Fertig – zurück zum Bogen, der Text bleibt stehen">Fertig</button>
    </div>
    ${nbLeitfadenHtml(art, !_nbText)}
    <div id="nb-gross-hoer" class="dk-anzeige" style="margin-top:0" hidden></div>
    <textarea id="nb-gross-text" maxlength="12000" aria-label="Text der Sprachnotiz" oninput="nbGrossTipp(this)"
      style="flex:1;min-height:0;width:100%;box-sizing:border-box;padding:12px;border:1px solid var(--rand-bedien);border-radius:12px;font-family:inherit;font-size:var(--s-karte);line-height:1.6;background:var(--surface2);color:var(--text);resize:none"
      placeholder="${kann?"Tippe unten auf „Jetzt aufnehmen“ und erzähl in Ruhe, wie es lief – oder tippe hier.":"Hier tippen oder das Mikrofon der Tastatur nutzen."}">${esc(_nbText)}</textarea>
    <div id="nb-gross-vorschau" hidden style="max-height:45vh;overflow-y:auto;border:1px solid var(--rand-bedien);border-radius:12px;padding:10px 12px;background:var(--surface2)"></div>
    <div id="nb-gross-status" role="status" aria-live="polite" style="font-size:var(--s-klein);color:var(--text2);line-height:1.45"></div>
    <div id="nb-gross-fuss" style="display:flex;flex-direction:column;gap:8px"></div>`;
  document.body.appendChild(ov);
  nbGrossFuss();
  const ta = document.getElementById("nb-gross-text");
  ta.scrollTop = ta.scrollHeight;
  /* v764 · PO: „… sollte nicht sofort Live-Aufnahme starten, sondern unten zwei Buttons: grün Play ‚jetzt
     aufnehmen‘, daneben rot ‚jetzt stoppen oder pausieren‘, so dass ich alles in Ruhe einsprechen kann.“
     Die Vollansicht startet das Mikrofon nie von selbst; ohne Mikrofon-Wunsch landet der Cursor im Feld. */
  nbGrossTasten();
  if(kann){ const hoer = document.getElementById("nb-gross-hoer"); if(hoer) new MutationObserver(nbGrossTasten).observe(hoer, { childList:true, attributes:true, attributeFilter:["hidden"] }); }
  if(!mikro){ try{ ta.focus({preventScroll:true}); ta.setSelectionRange(ta.value.length, ta.value.length); }catch(e){} }
}
function nbGrossFuss(){
  const f = document.getElementById("nb-gross-fuss"), ov = document.getElementById("nb-gross-ov"); if(!f || !ov) return;
  const art = ov.dataset.art;
  const kann = typeof diktatMoeglich==="function" && diktatMoeglich();
  if(_nbGrossErg){
    f.innerHTML = `<div style="display:flex;gap:8px">
      <button class="btn" style="flex:0 0 auto;min-height:56px" onclick="nbGrossVorschauWeg()"><i class="ti ti-pencil"></i>Text ändern</button>
      <button id="nb-gross-ueber" class="btn btn-p" style="flex:1;min-height:56px;justify-content:center" onclick="nbGrossUebernehmen()" ${_nbGrossErg.zeilen.length?"":"disabled"}><i class="ti ti-check"></i>In den Bogen übernehmen</button></div>`;
    return;
  }
  f.innerHTML = `${kann?`<div style="display:flex;gap:8px">
      <button id="nb-gross-mic" type="button" class="btn" style="flex:1 1 0;min-height:56px;justify-content:center;font-size:var(--s-karte);font-weight:800;background:var(--fam-training);border-color:var(--fam-training);color:#fff" onclick="nbGrossStart()" aria-pressed="false"><i class="ti ti-player-play-filled"></i><span>Jetzt aufnehmen</span></button>
      <button id="nb-gross-stopp" type="button" class="btn" style="flex:1 1 0;min-height:56px;justify-content:center;font-size:var(--s-karte);font-weight:800;background:#b91c1c;border-color:#b91c1c;color:#fff" onclick="nbGrossStopp()" aria-label="Aufnahme pausieren oder stoppen – der Text bleibt stehen"><i class="ti ti-player-pause-filled"></i><span>Stopp / Pause</span></button></div>`:""}
    <button id="nb-gross-los" class="btn btn-p" style="min-height:56px;justify-content:center" onclick="nbGrossAuswerten('${art}')"><i class="ti ti-sparkles"></i>Auswerten</button>`;
  nbGrossTasten();
}
/* Grün zeigt, ob gerade aufgenommen wird (Text und aria-pressed, nicht nur Farbe). */
function nbGrossTasten(){
  const g = document.getElementById("nb-gross-mic"); if(!g) return;
  const an = typeof diktatAktiv==="function" && diktatAktiv("nb-gross-text");
  g.setAttribute("aria-pressed", an ? "true" : "false");
  g.querySelector("span").textContent = an ? "Nimmt auf …" : (_nbText ? "Weiter aufnehmen" : "Jetzt aufnehmen");
  g.querySelector("i").className = "ti ti-" + (an ? "microphone" : "player-play-filled");
  g.style.boxShadow = an ? "0 0 0 3px var(--surface), 0 0 0 6px var(--green)" : "none";
}
function nbGrossSync(v){
  _nbText = v;
  const t = document.getElementById("nb-text"); if(t){ t.value = v; nbFeldHoehe(t); }
  const b = document.getElementById("nb-mic"); if(b) b.innerHTML = '<i class="ti ti-microphone"></i>'+(v?"Weiter einsprechen":"Einsprechen");
}
function nbGrossTipp(el){ nbGrossSync(el.value); if(_nbGrossErg) nbGrossVorschauWeg(); }
/* Zwei feste Tasten statt eines Umschalters. Die Tasten beschriftet nbGrossTasten selbst – darum kein knopfId. */
function nbGrossOpt(){ return { feldId:"nb-gross-text", knopfId:"nb-gross-keiner", anzeigeId:"nb-gross-hoer", max:12000, onText:nbGrossSync }; }
function nbGrossStart(){
  if(typeof diktatStart!=="function" || (typeof diktatAktiv==="function" && diktatAktiv("nb-gross-text"))) return;
  diktatStart(nbGrossOpt()); nbGrossTasten();
}
function nbGrossStopp(){
  if(typeof diktatPause!=="function" || !(typeof diktatAktiv==="function" && diktatAktiv("nb-gross-text"))) return;
  diktatPause(); nbGrossTasten();
}
function nbGrossZu(){
  if(typeof _dk!=="undefined" && _dk && _dk.feldId==="nb-gross-text") diktatStop();
  const ta = document.getElementById("nb-gross-text"); if(ta) nbGrossSync(ta.value);
  _nbGrossErg = null;
  document.getElementById("nb-gross-ov")?.remove();
}
function nbGrossVorschauWeg(){
  _nbGrossErg = null;
  const v = document.getElementById("nb-gross-vorschau"); if(v){ v.hidden = true; v.innerHTML = ""; }
  const st = document.getElementById("nb-gross-status"); if(st) st.textContent = "";
  nbGrossFuss();
}
async function nbGrossAuswerten(art){
  const ta = document.getElementById("nb-gross-text"), st = document.getElementById("nb-gross-status");
  const text = (ta&&ta.value||"").trim();
  nbGrossSync(ta ? ta.value : _nbText);
  if(text.length<15){ if(st) st.textContent = "Erzähl ein paar Sätze – dann kann die KI etwas eintragen."; return; }
  /* v679: Das Anhalten der Spracherkennung schrieb ihren Stand ins Feld – was währenddessen getippt
     oder mit dem Tastatur-Mikrofon diktiert wurde, war danach weg, und gespeichert wurde eine leere
     Notiz. Der Text, der zur KI geht, bleibt deshalb auch im Feld stehen. */
  if(typeof diktatAktiv==="function" && diktatAktiv("nb-gross-text") && typeof diktatStop==="function"){
    /* Beenden statt Pausieren: die Pause schreibt ihren Stand erst beim Ende der Sitzung (onend),
       also nach dem Absenden. Nach dem Beenden schreibt nichts mehr ins Feld. */
    const stand = ta.value; diktatStop();
    if(ta.value !== stand){ ta.value = stand; nbGrossSync(stand); }
  }
  const los = document.getElementById("nb-gross-los");
  if(los){ los.disabled = true; los.innerHTML = '<i class="ti ti-loader-2"></i>KI wertet aus … gleich fertig'; }
  if(st) st.textContent = "";
  nbLadeAn();   // v960: rollender Ball über der Erzählung
  let x = null;
  try{ x = await nbKiHolen(art, text); }
  catch(e){
    nbLadeAus();
    if(st) st.textContent = "Nicht ausgewertet: "+(e&&e.message||"keine Verbindung")+". Der Text bleibt stehen.";
    nbGrossFuss(); return;
  }
  nbLadeAus();
  if(!x || !document.getElementById("nb-gross-ov")){ nbGrossFuss(); return; }
  /* v638 · PO: „Es wäre schöner, wenn mir die Zusammenfassung angezeigt wird und ich dann direkt
     in diesem Text Anpassungen vornehmen kann.“ Kein Zwischenschritt „In den Bogen übernehmen“
     mehr: die KI trägt ein, die Vollansicht schließt, und der Bogen – Sterne und Notizen, alles
     änderbar – ist die Zusammenfassung. Gespeichert wird weiter erst mit dem Knopf unten. */
  nbKiAnwenden(art, x.d, x.m);
  nbGrossZu();
  /* v813 · Charles 08.11.2026: „Alles gleich machen“ – jeder Einstieg (Startseite, Spieltag, Termin, To-do) speichert nach der
     KI-Auswertung sofort und öffnet die Prüfkarte; bisher tat das nur die Startseite, die anderen warteten auf „Speichern“. */
  if(!_nbSchnell || _nbSchnell.fuer!==_nbFuer) _nbSchnell = { fuer:_nbFuer, art };
  nbPruefen(art);   // v960: erst zeigen, was die KI verstanden hat – „Passt so“ speichert (nbSchnellAbschluss)
}
/* ═══ v679 · „Wie war's?“ – einmal sprechen, alles andere im Hintergrund ═══════════════
   doku/auftrag-tagebuch-ki-sortieren/prozess-nacherfassung.md. Tippbudget drei: „Erzählen“ auf der
   Karte (öffnet die Nachbereitung und sofort das Mikrofon), „KI-Auswertung“ (hält das Mikrofon an,
   wertet aus, speichert Bewertung und Tagebuch-Vorschlag), „Passt so“ auf der Prüfkarte.
   Es ist dieselbe Nachbereitung wie immer – dieselben Felder, dieselben Tabellen, derselbe
   KI-Aufruf –, nur ohne die Zwischenschritte. */
async function nbSchnellAbschluss(art){
  const s = _nbSchnell; _nbSchnell = null;
  if(_nbWeg && typeof nbWegAus==="function") nbWegAus();   // v806: von der Startseite steht der Einstieg noch da – er wird zum normalen Bogen, dann wie bisher speichern
  const zeilen = _nbBewertungZeilen.slice();
  /* v921: Ergebniskarte – „✅ Ausgewertet und gespeichert“, die Zusammenfassung und (Training) die Kinder, die
     herausstachen. Mit Tagebuch-Vorschlag in der Prüfkarte oben, sonst als eigene kleine Karte. */
  const erg = { art, zeilen, datum:(art==="training" && typeof EB_DATUM!=="undefined") ? EB_DATUM : null };
  erg.ohneKinder = true;   // v960: die Kinder standen schon im Prüfschritt
  const weiter = async () => {
    const id = await _nbTbSichern;
    /* v960: Wer das Tagebuch führt, prüft seinen Entwurf; die anderen Trainer sind fertig – ihr Entwurf geht ohne Rückfragen
       als Trainerbewertung ins Tagebuch (md-tagebuch.js, Welle 2, geprüft). */
    const fuehre = (typeof tbIchFuehre==="function") ? await tbIchFuehre() : true;
    if(!fuehre){ if(id && typeof tbKollegeUebernehmen==="function") await tbKollegeUebernehmen(id); nbDankeOpen(); }
    else if(id && typeof tbPruefenOpen==="function") tbPruefenOpen(id, { bewertung:zeilen, fuer:s.fuer, ergebnis:erg });
    else nbErgebnisOpen(erg);
    if(typeof wieWarsKarte==="function") wieWarsKarte();
    if(typeof trainerTodoLoad==="function") trainerTodoLoad();
  };
  if(art==="training"){
    if(typeof einheitSave==="function") await einheitSave({ danach:()=>{ document.getElementById("eb-modal")?.remove(); return weiter(); } });
  } else await fazitSpeichern({ danach:weiter });
}
/* Nach dem Speichern im Bogen: ist ein Vorschlag da, führt der Knopf zu dessen Prüfung. */
function nbWeiterZurPruefung(id, titel){
  const box = document.createElement("div");
  box.id = "nb-weiter";
  box.setAttribute("role","dialog"); box.setAttribute("aria-modal","true"); box.setAttribute("aria-label", titel);
  box.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10055;display:flex;align-items:center;justify-content:center;padding:18px";
  box.onclick = e => { if(e.target===box) box.remove(); };
  box.innerHTML = `<div style="background:var(--surface);color:var(--text);max-width:380px;width:100%;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.4)">
    <div style="font-size:var(--s-karte);font-weight:800">${esc(titel)}</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin:6px 0 14px;line-height:1.5">Aus deiner Sprachnotiz liegt ein Tagebuch-Vorschlag bereit – deine Worte, sortiert. Prüfen dauert einen Tipp; bis dahin wartet er als „Noch zu bestätigen“.</div>
    <button class="btn btn-p" onclick="document.getElementById('nb-weiter').remove();tbPruefenOpen(${Number(id)},{bewertung:_nbBewertungZeilen})" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)"><i class="ti ti-book"></i>Vorschlag prüfen</button>
    <button class="btn" onclick="document.getElementById('nb-weiter').remove()" style="width:100%;min-height:48px;margin-top:8px;justify-content:center">Später</button>
  </div>`;
  document.body.appendChild(box);
}
function nbGrossUebernehmen(){
  const e = _nbGrossErg; if(!e) return;
  nbKiAnwenden(e.art, e.d, e.m);
  nbGrossZu();
}
/* Lesbare Zusammenfassung dessen, was nbKiAnwenden setzen würde – ohne etwas zu setzen. Im
   Trainer-Bereich stehen die echten Namen (wie im Bogen). */
function nbVorschau(art, e, m){
  e = e || {};
  const S = n => "★".repeat(n), z = [];
  const zur = t => String(t||"").replace(/(Kind|Elternteil) (\d+)/g,(x,w,n)=>(m&&m.zurueck&&m.zurueck[w+" "+n])||x);
  if(art==="training"){
    const ei = e.einheit || {}, t = [];
    if(ei.spass) t.push("Spaß "+S(ei.spass)); if(ei.umsetzung) t.push("Umsetzung "+S(ei.umsetzung)); if(ei.erfolg) t.push("Ziel erreicht "+S(ei.erfolg));
    if(t.length) z.push("Einheit: "+t.join(", "));
    if(ei.notiz) z.push("Notiz zur Einheit: "+zur(ei.notiz));
    const plan = (typeof EB_PLAN!=="undefined"?EB_PLAN:[]);
    for(const u of e.uebungen||[]){
      const n = (plan[u.nr-1]||{}).formName || ("Übung "+u.nr);
      if(u.uebersprungen){ z.push("„"+n+"“: fand nicht statt"); continue; }
      const w = []; if(u.durchfuehrung) w.push("Ablauf "+S(u.durchfuehrung)); if(u.spass) w.push("Spaß "+S(u.spass)); if(u.anforderung) w.push("Anforderung "+S(u.anforderung));
      if(w.length || u.notiz) z.push("„"+n+"“: "+[w.join(", "), u.notiz?zur(u.notiz):""].filter(Boolean).join(" – "));
    }
    if((e.kinder||[]).length) z.push("Kinder: "+e.kinder.map(k=>zur(k.kind)+" "+S(k.sterne)).join(", "));
  }else{
    const W = ["","schwach","ok","stark"], teams = (typeof _FZ!=="undefined"&&_FZ&&_FZ.teams)||[];
    for(const t of e.teams||[]){
      const n = (teams.find(x=>x.nr===t.nr)||{}).name || ("Mannschaft "+t.nr), w = [];
      if(t.ordnung) w.push("Ordnung "+W[t.ordnung]); if(t.pass) w.push("Passspiel "+W[t.pass]); if(t.zweikampf) w.push("Zweikämpfe "+W[t.zweikampf]); if(t.spass) w.push("Spaß "+W[t.spass]);
      if(w.length) z.push(n+": "+w.join(", "));
    }
    const G = { zu_schwach:"zu schwach", passend:"passend", zu_stark:"zu stark" };
    for(const g of e.gaeste||[]) z.push(g.name+": "+(G[g.einschaetzung]||g.einschaetzung));
    if(e.getragen) z.push("Das hat getragen: "+e.getragen);
    if(e.arbeiten) z.push("Daran arbeiten wir: "+e.arbeiten);
    const o = e.orga || {}, OZ = {1:"zu eng",2:"passte",3:"zu viel Luft"}, OF = {1:"zu klein",2:"passten",3:"zu groß"}, OH = {1:"zu wenige",2:"knapp",3:"genug"}, ow = [];
    if(o.zeitplan) ow.push("Zeitplan "+OZ[o.zeitplan]); if(o.felder) ow.push("Felder "+OF[o.felder]); if(o.helfer) ow.push("Helfer "+OH[o.helfer]);
    if(ow.length) z.push("Organisation: "+ow.join(", "));
  }
  if(e.tagebuch) z.push("Tagebuch-Vorschlag"+((e.tagebuch.schlagworte||[]).length?": #"+e.tagebuch.schlagworte.join(" #"):""));
  return z;
}
/* Kindernamen → „Kind n“. Die anwesenden Kinder bekommen ihre Nummer in der Reihenfolge des
   Fensters, alle übrigen Kinder des Kaders danach – auch ein Name, der gar nicht bewertet wird,
   soll nicht beim Sprachmodell landen. Längere Namen zuerst, damit „Ben“ nicht „Benedikt“ zerlegt. */
function nbMaske(anwesend){
  const alle = (typeof KADER!=="undefined"?KADER:[]).map(k=>k.name).filter(Boolean);
  const reihe = [...(anwesend||[]), ...alle.filter(n=>!(anwesend||[]).includes(n))];
  const hin = {}, zurueck = {};
  reihe.forEach((n,i)=>{ hin[n] = "Kind "+(i+1); zurueck["Kind "+(i+1)] = n; });
  /* Ein Durchlauf mit EINEM Muster: nacheinander ersetzt, fasste ein späterer Name die schon
     gesetzten Platzhalter wieder an. Vornamen allein nur, wenn genau ein Kind so heißt. */
  const ziel = {};
  reihe.forEach(n=>{ ziel[String(n).toLowerCase()] = hin[n]; });
  const vorn = {};
  reihe.forEach(n=>{ const v = String(n).split(/\s+/)[0]; if(v && v!==n && v.length>2) (vorn[v.toLowerCase()] = vorn[v.toLowerCase()]||[]).push(hin[n]); });
  Object.keys(vorn).forEach(v=>{ if(vorn[v].length===1 && !ziel[v]) ziel[v] = vorn[v][0]; });
  const schluessel = Object.keys(ziel).sort((a,b)=>b.length-a.length);
  /* v812: auch mit Genitiv-s („Testas Vater“) – wie im Export */
  const re = schluessel.length ? new RegExp("(^|[^\\p{L}])("+schluessel.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")(?:s|’s|'s)?(?![\\p{L}])","giu") : null;
  /* v808: Schreibvarianten (gepflegt oder sicher ähnlich) bekommen denselben Platzhalter wie das Kind – an die KI geht kein Name */
  const proAlias = {}; (typeof KADER!=="undefined"?KADER:[]).forEach(k=>{ if(k&&k.alias&&hin[k.name]) proAlias[k.alias] = hin[k.name]; });
  /* v812: Elternnamen bekommen „Elternteil 1“, „Elternteil 2“ … – die KI sieht keinen Namen, der Entwurf bekommt ihn zurück */
  const eltern = (typeof namenSchreib==="function" ? (namenSchreib().eltern||[]) : []);
  eltern.forEach((n,i)=>{ zurueck["Elternteil "+(i+1)] = n; });
  const reE = eltern.length ? new RegExp("(^|[^\\p{L}])("+eltern.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")(?![\\p{L}])","gu") : null;
  const weg = t => { let a = re ? String(t).replace(re, (all, vor, name)=>vor+(ziel[name.toLowerCase()]||name)) : String(t);
    if(reE) a = a.replace(reE, (all, vor, name)=>vor+"Elternteil "+(eltern.indexOf(name)+1));
    return typeof namenNachbessern==="function" ? namenNachbessern(a, al=>proAlias[al]||"ein Kind") : a; };
  return { weg, zurueck, kinder: (anwesend||[]).map(n=>hin[n]) };
}
/* Holt die KI-Antwort, ohne etwas einzutragen. Wirft bei Fehlern; null, wenn kein Fenster offen ist. */
async function nbKiHolen(art, text){
  let body;
  if(art==="training"){
    const plan = (typeof EB_PLAN!=="undefined"?EB_PLAN:[]), kids = (typeof EB_SPIELER!=="undefined"?EB_SPIELER:[]);
    const m = nbMaske(kids);
    body = { art, text:m.weg(text), kinder:m.kinder,
      uebungen: plan.map((p,i)=>({ nr:i+1, name:p.formName, bloecke:(typeof einheitBlockNamen==="function"?einheitBlockNamen(p).join(", "):"") })) };
    body._m = m;
  }else{
    if(!_FZ) return null;
    fazitTexteMerken();
    const m = nbMaske([]);
    body = { art:"spiel", festival:_FZ.termin&&_FZ.termin.typ==="turnier", text:m.weg(text),
      teams:_FZ.teams.map(t=>({nr:t.nr,name:t.name})), gaeste:_FZ.gaeste };
    body._m = m;
  }
  const m = body._m; delete body._m;
  body.trainer = (typeof TRAINER!=="undefined"&&Array.isArray(TRAINER))?TRAINER:[];   // v801: Namensliste fürs Erkennen falsch geschriebener Trainernamen
  body.fuer = _nbFuer;   // v679: ein Termin zählt am Tag einmal ins KI-Limit, Korrekturen nicht
  const r = await fetch(`${SB_URL}/functions/v1/ki-nachbereitung`,{method:"POST",headers:{...sbAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d = await r.json().catch(()=>null);
  if(!r.ok || !d || !d.ergebnis) throw new Error((d&&d.error)||("Fehler "+r.status));
  return { d, m };
}
/* Trägt die KI-Antwort in den Bogen ein und meldet es unter dem kleinen Feld. */
function nbKiAnwenden(art, d, m){
  _nbTb = d.ergebnis.tagebuch ? { fuer:_nbFuer, v:nbTbDecknamen(d.ergebnis.tagebuch, m) } : null;
  _nbMaskeAktiv = m;
  const bericht = art==="training" ? nbInsTraining(d.ergebnis, m) : nbInsSpiel(d.ergebnis);
  if(_nbTb) bericht.push("Tagebuch-Vorschlag");
  /* v679 (prozess-nacherfassung.md): Der Vorschlag wird sofort gespeichert – wer das Fenster schließt,
     verliert nichts, und die Startseite zeigt ihn als „Noch zu bestätigen“. Aus derselben Notiz,
     ohne zweiten KI-Aufruf. Die Zeilen der Bewertung merkt sich die Prüfkarte für die Anzeige. */
  _nbBewertungZeilen = nbVorschau(art, d.ergebnis, m).filter(z=>!/^Tagebuch-Vorschlag/.test(z));
  _nbTbSichern = (_nbTb && typeof tbVorschlagSichern==="function")
    ? tbVorschlagSichern({ fuer:_nbFuer, art, v:_nbTb.v, diktat:_nbText,
        termin:(art!=="training" && typeof _FZ!=="undefined" && _FZ) ? _FZ.termin : null }).catch(()=>null)
    : Promise.resolve(null);
  const st2 = document.getElementById("nb-status");
  /* v638 · PO: „… oder vielleicht noch mal ein direktes Feedback über das Einsprechen an die KI
     geben kann, Dinge noch mal zu verändern.“ „Korrektur einsprechen“ hängt an die Notiz an; die
     nächste Auswertung ersetzt, was die KI vorher eingetragen hat – das Spätere gilt. */
  const art2 = String(art).replace(/[^a-z]/g,"");
  if(st2) st2.innerHTML = bericht.length
    ? "✨ Eingetragen: "+esc(bericht.join(" · "))+". <b>Im Bogen prüfen, ändern und speichern.</b>"
      + `<div style="margin-top:6px"><button class="btn" style="min-height:44px" onclick="nbKorrektur('${art2}')"><i class="ti ti-microphone"></i>Korrektur einsprechen</button></div>`
    : "Die KI hat in der Notiz nichts gefunden, das zu einem Feld passt – ergänze ein paar Worte zu Übungen oder Kindern.";
  return bericht;
}
/* Korrektur: Vollansicht mit Mikrofon, die Notiz bekommt eine neue Zeile „Korrektur: “. Die KI
   liest den ganzen Text; was später gesagt wird, hat Vorrang (Regel im Prompt von ki-nachbereitung). */
function nbKorrektur(art){
  const v = String(_nbText||"").replace(/\s+$/,"");
  if(!/Korrektur:\s*$/.test(v)) nbGrossSync((v ? v+"\n" : "")+"Korrektur: ");
  nbGross(art, true);
}
async function nbAuswerten(art){
  const ta = document.getElementById("nb-text"), st = document.getElementById("nb-status"), los = document.getElementById("nb-los");
  const text = (ta&&ta.value||"").trim();
  if(text.length<15){ if(st) st.textContent = "Erzähl ein paar Sätze – dann kann die KI etwas eintragen."; return; }
  nbDiktatStop();
  if(los){ los.disabled = true; los.innerHTML = '<i class="ti ti-loader-2"></i>KI wertet aus … gleich fertig'; }
  if(st) st.textContent = "";
  const fertig = () => { const l = document.getElementById("nb-los"); if(l){ l.disabled = false; l.innerHTML = '<i class="ti ti-sparkles"></i>Fertig – auswerten'; } };
  let x = null;
  try{ x = await nbKiHolen(art, text); }
  catch(e){
    fertig();
    if(st) st.textContent = "Nicht übernommen: "+(e&&e.message||"keine Verbindung")+". Die Notiz bleibt stehen.";
    return;
  }
  fertig();
  if(!x) return;
  /* v921 (Charles 21.11., Bild): Nach „KI-Auswertung“ im kleinen Feld stand nur eine graue Zeile – kein Speichern,
     kein nächster Schritt. v813 hatte „alles gleich machen“ für die Vollansicht umgesetzt, dieser Weg fehlte.
     Jetzt wie dort: eintragen, sofort speichern, Ergebniskarte. Hat die KI nichts gefunden, bleibt der Bogen offen. */
  const bericht = nbKiAnwenden(art, x.d, x.m);
  if(!bericht || !bericht.length) return;
  if(!_nbSchnell || _nbSchnell.fuer!==_nbFuer) _nbSchnell = { fuer:_nbFuer, art };
  nbPruefen(art);   // v960: erst zeigen, was die KI verstanden hat – „Passt so“ speichert (nbSchnellAbschluss)
}
/* Sterne setzen wie ein Tipp – über einheitSetStar, damit Anzeige und Wert übereinstimmen. */
function _nbStern(key, wert, max, groesse){
  const box = document.getElementById("eb-stars-"+key); if(!box || !wert) return false;
  box.dataset.val = "0";
  if(typeof einheitSetStar==="function") einheitSetStar(key, wert, max, groesse);
  return true;
}
/* Im Bogen (nur Trainer) stehen die echten Namen – „Kind 2“ aus der KI-Antwort wird zurückübersetzt. */
let _nbMaskeAktiv = null;
function nbZurueck(t){ const m=_nbMaskeAktiv; return String(t||"").replace(/(Kind|Elternteil) (\d+)/g,(x,w,n)=>(m&&m.zurueck&&m.zurueck[w+" "+n])||x); }
/* v638 · PO: „… wenn ich dann wieder KI-Auswertung anklicke, dann setzt er einfach den gleichen Text
   oder einen weiteren Auswertungstext in das große Textfeld hinein, obwohl schon dort was drin steht.“
   Das Feld merkt sich, was die KI zuletzt hineingeschrieben hat (data-ki). Eine neue Auswertung
   ersetzt genau diesen Teil; was der Trainer selbst getippt hat, bleibt stehen. */
/* v679: Muss ein Text in ein Feld mit Grenze, dann am letzten Satzende davor und sichtbar
   („[gekürzt]“) – nie mitten im Wort (fehlerbild-abgeschnitten.md). */
function nbKuerzen(t, max){
  t = String(t||""); if(!max || t.length<=max) return t;
  const M = " [gekürzt]", vorn = t.slice(0, max - M.length);
  const ende = Math.max(vorn.lastIndexOf(". "), vorn.lastIndexOf("! "), vorn.lastIndexOf("? "), vorn.lastIndexOf("\n"));
  if(ende > vorn.length*0.5) return vorn.slice(0, ende+1).trim() + M;
  const w = vorn.lastIndexOf(" ");
  return (w>0 ? vorn.slice(0,w) : vorn).trim() + " …" + M;
}
function _nbTextDazu(el, satz){
  satz = nbZurueck(satz);
  if(!el || !satz) return false;
  let alt = (el.value||"").trim();
  const vorher = el.dataset.ki || "";
  if(vorher && alt.includes(vorher)) alt = alt.replace(vorher, "").replace(/\n{2,}/g,"\n").trim();
  if(alt.includes(satz)){ el.dataset.ki = satz; return false; }
  el.dataset.ki = satz;
  el.value = nbKuerzen(alt ? alt+"\n"+satz : satz, Number(el.getAttribute("maxlength"))||3000);
  if(typeof feldWachsen==="function") feldWachsen(el);
  return true;
}
function nbInsTraining(e, m){
  const b = [];
  const ei = e.einheit || {};
  const n = ["spass","umsetzung","erfolg"].filter(k=>_nbStern(k, ei[k], 5, 24)).length;
  if(n) b.push(`Einheit ${n}×★`);
  if(_nbTextDazu(document.getElementById("eb-notiz"), ei.notiz)) b.push("Notiz");
  const DIM = { durchfuehrung:"Durchführung", spass:"Spaßfaktor Kinder", anforderung:"Anforderung umgesetzt" };
  let ue = 0;
  (e.uebungen||[]).forEach(u=>{
    const i = Number(u.nr)-1; if(!document.getElementById("eb-ue-"+i)) return;
    let hier = false;
    if(u.uebersprungen){ const cb=document.getElementById("eb-skip-"+i); if(cb&&!cb.checked){ cb.checked=true; if(typeof einheitSkipToggle==="function")einheitSkipToggle(i); } hier = true; }
    else Object.keys(DIM).forEach(k=>{ if(_nbStern(`ue-${i}-${DIM[k]}`, u[k], 5, 19)) hier = true; });
    if(_nbTextDazu(document.getElementById("eb-ue-notiz-"+i), u.notiz)) hier = true;
    if(hier) ue++;
  });
  if(ue) b.push(`${ue} Übung${ue>1?"en":""}`);
  const kids = (typeof EB_SPIELER!=="undefined"?EB_SPIELER:[]);
  let ki = 0;
  // v648: vor dem Startdatum der Bewertungen keine Sterne je Kind (der Server liefert dann auch keine)
  /* v677: Einsatz-Sterne immer – nur die Profilbewertung wartet auf den Stichtag. */ (e.kinder||[]).forEach(k=>{ const name = m && m.zurueck[k.kind]; const i = kids.indexOf(name); if(i>=0 && _nbStern(`sp-${i}`, k.sterne, 3, 21)) ki++; });
  if(ki) b.push(`${ki} Kind${ki>1?"er":""}`);
  return b;
}
function nbInsSpiel(e){
  if(!_FZ) return [];
  fazitTexteMerken();
  const w = _FZ.wert, b = [];
  let tm = 0;
  (e.teams||[]).forEach(t=>{
    const nr = String(t.nr); if(!_FZ.teams.some(x=>String(x.nr)===nr)) return;
    const v = w.teams[nr] = w.teams[nr] || {}; let hier = false;
    ["ordnung","pass","zweikampf","spass"].forEach(k=>{ if(t[k]){ v[k] = t[k]; hier = true; } });
    if(hier) tm++;
  });
  if(tm) b.push(`${tm} Mannschaft${tm>1?"en":""}`);
  let g = 0; (e.gaeste||[]).forEach(x=>{ if(_FZ.gaeste.includes(x.name)){ w.gaeste[x.name] = x.einschaetzung; g++; } });
  if(g) b.push(`${g} Gast${g>1?"einschätzungen":"einschätzung"}`);
  /* v638: wie _nbTextDazu – der zuletzt von der KI geschriebene Teil wird ersetzt, nicht verdoppelt. */
  _FZ.kiText = _FZ.kiText || {};
  const dazu = (feld, alt, neu) => {
    if(!neu) return alt; neu = nbZurueck(neu); alt=(alt||"").trim();
    const vorher = _FZ.kiText[feld];
    if(vorher && alt.includes(vorher)) alt = alt.replace(vorher,"").replace(/^\s*·\s*|\s*·\s*$/g,"").replace(/\s*·\s*·\s*/g," · ").trim();
    _FZ.kiText[feld] = neu;
    return alt.includes(neu) ? alt : nbKuerzen(alt ? alt+" · "+neu : neu, 4000);   // v679: vorher .slice(0,300)
  };
  if(e.getragen){ w.getragen = dazu("getragen", w.getragen, e.getragen); b.push("Das hat getragen"); }
  if(e.arbeiten){ w.arbeiten = dazu("arbeiten", w.arbeiten, e.arbeiten); b.push("Daran arbeiten wir"); }
  const o = e.orga||{}; let og = 0; ["zeitplan","felder","helfer"].forEach(k=>{ if(o[k]){ w.orga[k] = o[k]; og++; } });
  if(og) b.push("Organisation");
  fazitRender();
  return b;
}

/* ═══ v627 · Geführte Nachbereitung – Frage für Frage, Antwort-Kacheln ════════════
   PO: „Zusätzlich wäre es super, wenn ich auf Nachbewertung gehe, ich durch einen
   Bewertungsprozess durchlaufe. So wie die Multiple-Choice-Kacheln.“ Kacheln: als Standard,
   Bogen bleibt („Alles auf einen Blick“); Training, Spiel und Festival; Worte mit Sternen.

   Der Ablauf ist eine SCHICHT über dem Bogen, kein zweiter Bogen: jede Kachel setzt genau das
   Feld, das man sonst von Hand setzen würde (Sterne im DOM beim Training, _FZ.wert bei Spiel
   und Festival). Gespeichert wird am Ende über einheitSave()/fazitSpeichern() – derselbe Weg,
   dieselben Tabellen. Schritt 1 bietet die Sprachnotiz an; wer erzählt, findet die Kacheln
   danach schon vorausgewählt. Ein Tipp auf eine Kachel geht weiter; „überspringen“ lässt das
   Feld, wie es war. */
let _nbWeg = null;   // { art, schritte:[…], i }
const NB_STERNE = n => "★".repeat(n);
const NB_W = {
  spass:["kaum","wenig","okay","viel","riesig"],
  umsetzung:["gar nicht","holprig","okay","gut","genau wie geplant"],
  erfolg:["nein","kaum","teilweise","größtenteils","voll"],
  durch:["lief nicht","holprig","okay","gut","top"],
  anf:["gar nicht","selten","teilweise","meistens","durchgehend"]
};
const NB_TEAM = {
  ordnung:["Traube um den Ball","mal so, mal so","gut verteilt"],
  pass:["kaum Pässe","einige kamen an","Ketten gespielt"],
  zweikampf:["zurückgewichen","mal so, mal so","angenommen"],
  spass:["gedrückt","okay","riesig"]
};
/* v806 · Charles 08.11.2026: Wer die Fragen per Kachel beantwortet, soll trotzdem ein Tagebuch haben – ein, zwei Sätze genügen. */
const NB_MIT_FELD = { mit:true, label:"Was nehmen wir mit? Ein, zwei Sätze für dein Tagebuch (optional)" };
function nbWegStart(art){
  const card = document.getElementById(art==="training" ? "eb-card" : "fz-card"); if(!card) return;
  const s = [];
  s.push({ typ:"start", titel:"Nachbewerten" });
  if(art==="training"){
    const plan = (typeof EB_PLAN!=="undefined"?EB_PLAN:[]), kids = (typeof EB_SPIELER!=="undefined"?EB_SPIELER:[]);
    const stern = (key, titel, frage, worte, max, groesse) => ({ typ:"kacheln", titel, frage,
      kacheln: worte.map((w,i)=>({ wert:i+1, label:(max===3?NB_STERNE(i+1)+" ":NB_STERNE(i+1)+" ")+w })),
      lesen:()=>(typeof einheitGetStar==="function"?einheitGetStar(key):0), setzen:v=>_nbStern(key, v, max, groesse) });
    s.push(stern("spass","Die Einheit","Wie viel Spaß hatten die Kinder?",NB_W.spass,5,24));
    s.push(stern("umsetzung","Die Einheit","Wie gut ließ sich der Plan umsetzen?",NB_W.umsetzung,5,24));
    s.push(stern("erfolg","Die Einheit","Wurde das Ziel der Einheit erreicht?",NB_W.erfolg,5,24));
    plan.forEach((p,i)=>{
      const t = `Übung ${i+1} von ${plan.length}: ${p.formName}`;
      const skip = () => !!document.getElementById("eb-skip-"+i)?.checked;
      const d = stern(`ue-${i}-Durchführung`, t, "Wie lief die Durchführung?", NB_W.durch, 5, 19);
      d.extra = { label:"⏭ fand nicht statt", an:skip, tun:()=>{ const cb=document.getElementById("eb-skip-"+i); if(cb&&!cb.checked){ cb.checked=true; if(typeof einheitSkipToggle==="function")einheitSkipToggle(i); } } };
      const setzD = d.setzen; d.setzen = v => { const cb=document.getElementById("eb-skip-"+i); if(cb&&cb.checked){ cb.checked=false; if(typeof einheitSkipToggle==="function")einheitSkipToggle(i); } setzD(v); };
      s.push(d);
      const sp = stern(`ue-${i}-Spaßfaktor Kinder`, t, "Wie viel Spaß hatten die Kinder dabei?", NB_W.spass, 5, 19); sp.weg = skip; s.push(sp);
      const an = stern(`ue-${i}-Anforderung umgesetzt`, t, "Wurde die Anforderung umgesetzt?", NB_W.anf, 5, 19); an.weg = skip;
      an.feld = { id:"eb-ue-notiz-"+i, label:"Kommentar zur Übung (optional) – steht beim nächsten Mal im Plan" };
      s.push(an);
    });
    /* v676 PO 29.09. (Bildschirmfoto): „Ich kann die Kacheln für die Bewertungen nicht anklicken.“
       Vor dem Start der Einzelbewertung (v648, bewertung_ab) stehen im Bogen keine Sterne je Kind –
       die Knöpfe hier schrieben ins Leere. Der Schritt kommt nur, wenn der Bogen die Zeilen hat.
       Seit v677 hat er sie immer (Trainingseinsatz ist nicht gesperrt) – außer ohne erfasste Anwesenheit. */
    if(kids.length && document.getElementById("eb-stars-sp-0")) s.push({ typ:"kinder", titel:"Die Kinder", frage:"Wer stach heute heraus? Nur die antippen – alle anderen bleiben ohne Wertung.", kinder:kids });   // v921: nur Ausreißer
    s.push({ typ:"text", titel:"Zum Schluss", frage:"Noch eine Notiz zur Einheit?", felder:[{ id:"eb-notiz", label:"Notiz zur Einheit (optional)" }, NB_MIT_FELD] });
  }else{
    if(!_FZ) return;
    _FZ.teams.forEach(tm=>{
      FZ_REIHEN.forEach(re=>{
        const nr = String(tm.nr);
        s.push({ typ:"kacheln", titel:tm.name+(tm.form?" · "+tm.form:""), frage:`${re.emo} ${re.label} – ${re.hint}?`,
          kacheln: NB_TEAM[re.key].map((w,i)=>({ wert:i+1, label:w })),
          lesen:()=>((_FZ.wert.teams[nr]||{})[re.key]||0),
          setzen:v=>{ const o=_FZ.wert.teams[nr]=_FZ.wert.teams[nr]||{}; o[re.key]=v; return true; } });
      });
    });
    _FZ.gaeste.forEach(g=>s.push({ typ:"kacheln", titel:"Die Gäste", frage:`Wie stark war ${g}?`,
      kacheln: FZ_GAST.map(x=>({ wert:x.v, label:x.l })), lesen:()=>_FZ.wert.gaeste[g]||0, setzen:v=>{ _FZ.wert.gaeste[g]=v; return true; } }));
    s.push({ typ:"text", titel:"Zwei Sätze", frage:"Was hat getragen – und woran arbeitet ihr?", spiel:true,
      felder:[{ key:"getragen", label:"Das hat getragen" }, { key:"arbeiten", label:"Daran arbeiten wir" }] });
    s.push({ typ:"orga", titel:"Organisation", frage:"Hat bei der Organisation etwas gehakt? (freiwillig)" });
    s.push({ typ:"text", titel:"Zum Schluss", frage:"Was nehmen wir mit?", felder:[NB_MIT_FELD] });
  }
  s.push({ typ:"ende", titel:"Fertig" });
  _nbWeg = { art, schritte:s, i:0 };
  nbWegZeichnen();
}
function nbWegAus(){
  const box = document.getElementById("nb-weg");
  const card = box && box.parentElement;
  const nb = document.getElementById("nb-box");
  const platz = card && card.querySelector("[data-nb-platz]");
  if(platz){ if(nb) platz.replaceWith(nb); else platz.remove(); }
  if(card) card.classList.remove("nb-weg-an");
  box && box.remove();
  _nbWeg = null;
  /* v960: Das kleine Feld war im Ablauf verborgen – seine Höhe stimmt erst, wenn es wieder zu sehen ist. */
  const t = document.getElementById("nb-text"); if(t && typeof nbFeldHoehe==="function") nbFeldHoehe(t);
  if(card) card.scrollIntoView({block:"start"});
}
function nbWegGehe(d){
  if(!_nbWeg) return;
  let i = _nbWeg.i + d;
  const ueber = x => (x.weg && x.weg()) || (_nbWeg.nurOffen && d>0 && x.typ==="kacheln" && x.lesen && x.lesen());   // v960: beim Ergänzen nur, was fehlt
  while(i>0 && i<_nbWeg.schritte.length-1 && ueber(_nbWeg.schritte[i])) i += d>0?1:-1;
  _nbWeg.i = Math.max(0, Math.min(_nbWeg.schritte.length-1, i));
  nbWegZeichnen();
}
function nbWegWahl(wert){
  const st = _nbWeg && _nbWeg.schritte[_nbWeg.i]; if(!st) return;
  if(wert==="extra"){ st.extra && st.extra.tun(); }
  else if(st.lesen() !== wert) st.setzen(wert);
  nbWegFelderMerken();
  nbWegZeichnen();
  setTimeout(()=>nbWegGehe(1), 180);   // die Wahl kurz sehen, dann weiter
}
function nbWegKind(i, wert){
  const key = "sp-"+i;
  if((typeof einheitGetStar==="function"?einheitGetStar(key):0) !== wert) _nbStern(key, wert, 3, 21);
  nbWegZeichnen();
}
function nbWegOrga(key, wert){ if(!_FZ) return; _FZ.wert.orga[key] = (_FZ.wert.orga[key]===wert) ? undefined : wert; if(_FZ.wert.orga[key]===undefined) delete _FZ.wert.orga[key]; nbWegZeichnen(); }
/* Textfelder des Ablaufs schreiben in die Felder des Bogens bzw. in _FZ – beim Weiterblättern. */
function nbWegFelderMerken(){
  document.querySelectorAll("#nb-weg [data-nb-ziel]").forEach(el=>{
    const z = el.dataset.nbZiel;
    if(z==="@mit") _nbMit = el.value;
    else if(z.startsWith("#")){ const f = document.getElementById(z.slice(1)); if(f) f.value = el.value; }
    else if(_FZ) _FZ.wert[z] = el.value;   // v679: vorher .slice(0,300)
  });
}
async function nbWegSpeichern(){
  nbWegFelderMerken();
  const art = _nbWeg && _nbWeg.art;
  /* v806: Schlussfrage → Tagebuch-Entwurf (Gedanke, ohne KI, Wort für Wort). Vor dem Speichern, damit die Prüfkarte ihn findet.
     Gibt es schon einen Vorschlag aus der Sprachnotiz, gilt der. */
  const mit = String(_nbMit||"").trim();
  if(mit && art && _nbFuer && !nbTagebuchVorschlag(_nbFuer) && typeof tbVorschlagSichern==="function"){
    try{ const id = await tbVorschlagSichern({ fuer:_nbFuer, art, diktat:mit, termin:(art!=="training" && typeof _FZ!=="undefined" && _FZ) ? _FZ.termin : null,
      v:{ baustein:null, beobachtung:mit, aha:null, konsequenzen:[], schlagworte:[], rueckfragen:[], todos:[] } });
      if(id && typeof tbIchFuehre==="function" && !(await tbIchFuehre()) && typeof tbKollegeUebernehmen==="function") await tbKollegeUebernehmen(id);   // v960
    }catch(e){}
  }
  nbWegAus();
  if(art==="training"){ if(typeof einheitSave==="function") einheitSave(); }
  else fazitSpeichern();
}
function nbWegZeichnen(){
  if(!_nbWeg) return;
  const card = document.getElementById(_nbWeg.art==="training" ? "eb-card" : "fz-card"); if(!card) return;
  let box = document.getElementById("nb-weg");
  if(!box || box.parentElement!==card){
    box && box.remove();
    box = document.createElement("div"); box.id = "nb-weg";
    card.insertBefore(box, card.children[1]||null);
  }
  card.classList.add("nb-weg-an");
  const st = _nbWeg.schritte[_nbWeg.i], n = _nbWeg.schritte.length, i = _nbWeg.i;
  const kachel = (an, label, onclick, extra) => `<button type="button" class="nb-kachel" aria-pressed="${an}" onclick="${onclick}" style="display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:10px 14px;margin-bottom:8px;border:${an?"2px solid var(--blue)":"1px solid var(--rand-bedien)"};border-radius:12px;background:${an?"var(--blue-bg)":"var(--surface)"};color:var(--text);font-family:inherit;font-size:var(--s-karte);font-weight:${an?800:600};text-align:left;cursor:pointer;${extra||""}"><span style="flex:1;min-width:0">${label}</span>${an?'<span aria-hidden="true" style="color:var(--blue-text);font-weight:900">✓</span>':""}</button>`;
  const fortschritt = `<div style="display:flex;align-items:center;gap:8px;margin:2px 0 10px"><div style="flex:1;height:6px;border-radius:3px;background:var(--surface2);overflow:hidden"><div style="height:100%;width:${Math.round(i/(n-1)*100)}%;background:var(--blue);transition:width .2s"></div></div><span style="font-size:var(--s-klein);color:var(--text2);white-space:nowrap">Schritt ${i+1} von ${n}</span></div>`;
  const fuss = (weiter) => `<div style="display:flex;gap:8px;margin-top:6px">
      ${i>0?`<button type="button" class="btn" style="min-height:48px" onclick="nbWegFelderMerken();nbWegGehe(-1)"><i class="ti ti-arrow-left"></i>Zurück</button>`:""}
      <button type="button" class="btn${weiter?" btn-p":""}" style="flex:1;min-height:48px;justify-content:center" onclick="nbWegFelderMerken();nbWegGehe(1)">${weiter||"überspringen"}</button>
    </div>
    <button class="btn btn-link" type="button" onclick="nbWegFelderMerken();nbWegAus()" style="display:block;margin:10px auto 0;min-height:44px;font-size:var(--s-text)">Alles auf einen Blick</button>`;
  const kopf = `${fortschritt}<div style="font-size:var(--s-text);font-weight:800;color:var(--text)">${esc(st.titel)}</div>${st.frage?`<div style="font-size:var(--s-teil);font-weight:800;margin:4px 0 12px;line-height:1.3">${esc(st.frage)}</div>`:""}`;
  const fld = "width:100%;box-sizing:border-box;padding:9px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-text);background:var(--surface);color:var(--text);resize:vertical";
  let html = "";
  if(_nbWeg.pruefen){
    html = nbPruefenHtml();
  }else if(st.typ==="start"){
    /* v960 · Charles 24.11. (Bild freigegeben): zwei gleichwertige Wege statt fünf Knöpfen – Erzählen (die KI macht den Rest)
       oder selbst eingeben, Frage für Frage; „Heute nichts eintragen“ mit vorgefertigten Gründen. */
    const wkachel = (haupt, emo, titel, text, onclick, cls) => `<button type="button" class="btn${haupt?" btn-p":""} nb-wahl ${cls}" onclick="${onclick}">
        <span class="nb-wahl-t">${emo} ${titel}</span><span class="nb-wahl-s">${text}</span></button>`;
    html = `<div style="font-size:var(--s-teil);font-weight:800;margin:4px 0 4px">Wie willst du es loswerden?</div>
      <div style="font-size:var(--s-text);color:var(--text2);margin-bottom:12px;line-height:1.45">Wähle einen Weg – beides zählt gleich.</div>
      ${wkachel(true,"🎙️","Erzählen","Sprich ein, zwei Minuten frei. Die KI trägt Sterne, Übungen und Notizen ein – du prüfst nur noch.",`nbGross('${_nbWeg.art}',true)`,"nb-wahl-erzaehlen")}
      ${wkachel(false,"✍️","Selbst eingeben","Frage für Frage, nur antippen – ohne ein Wort zu sprechen.","nbWegGehe(1)","nb-wahl-selbst")}
      <button type="button" class="nb-nichts btn btn-link" onclick="nbVerzichtImWeg()" style="display:block;margin:6px auto 0;min-height:44px;font-size:var(--s-text)">Heute nichts eintragen</button>`;
  }else if(st.typ==="kacheln"){
    const akt = st.lesen();
    html = kopf + st.kacheln.map(k=>kachel(String(akt)===String(k.wert), esc(k.label), `nbWegWahl(${typeof k.wert==="number"?k.wert:"'"+k.wert+"'"})`)).join("")
      + (st.extra?kachel(st.extra.an(), esc(st.extra.label), "nbWegWahl('extra')", "border-style:dashed"):"")
      + (st.feld?`<label style="display:block;font-size:var(--s-klein);font-weight:700;color:var(--text2);margin:4px 0 8px">${esc(st.feld.label)}<input data-nb-ziel="#${st.feld.id}" value="${esc(document.getElementById(st.feld.id)?.value||"")}" maxlength="3000" style="${fld};min-height:44px;margin-top:3px"></label>`:"")
      + fuss(akt?"Weiter":"");
  }else if(st.typ==="kinder"){
    html = kopf + st.kinder.map((name,k)=>{
      const v = (typeof einheitGetStar==="function"?einheitGetStar("sp-"+k):0);
      return `<div style="display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:var(--border)"><span style="flex:1;min-width:0;font-size:var(--s-text);font-weight:700">${esc(name)}</span>
        ${[["★","nicht entfaltet"],["★★","normal"],["★★★","besonders stark"]].map(([s,l],j)=>`<button type="button" aria-pressed="${v===j+1}" aria-label="${esc(name)}: ${l}" onclick="nbWegKind(${k},${j+1})" style="min-width:58px;min-height:44px;border:${v===j+1?"2px solid var(--blue)":"1px solid var(--rand-bedien)"};border-radius:10px;background:${v===j+1?"var(--blue-bg)":"var(--surface)"};color:var(--text);font-family:inherit;font-size:var(--s-klein);font-weight:700;line-height:1.1;cursor:pointer">${s}<br>${l}</button>`).join("")}</div>`;
    }).join("") + fuss("Weiter");
  }else if(st.typ==="text"){
    html = kopf + st.felder.map(f=>{
      const wert = f.mit ? _nbMit : st.spiel ? (_FZ&&_FZ.wert[f.key]||"") : (document.getElementById(f.id)?.value||"");
      return `<label style="display:block;font-size:var(--s-klein);font-weight:700;color:var(--text2);margin-bottom:8px">${esc(f.label)}<textarea data-nb-ziel="${f.mit?"@mit":st.spiel?f.key:"#"+f.id}" rows="3" maxlength="4000" style="${fld};margin-top:3px">${esc(wert)}</textarea></label>`;
    }).join("") + fuss("Weiter");
  }else if(st.typ==="orga"){
    html = kopf + FZ_ORGA.map(o=>`<div style="margin-bottom:10px"><div style="font-size:var(--s-text);font-weight:700;margin-bottom:4px">${o.emo} ${o.label}</div>
      <div style="display:flex;gap:6px">${o.stufen.map((l,j)=>{ const an=_FZ&&_FZ.wert.orga[o.key]===j+1; return `<button type="button" aria-pressed="${an}" onclick="nbWegOrga('${o.key}',${j+1})" style="flex:1;min-height:48px;border:${an?"2px solid var(--blue)":"1px solid var(--rand-bedien)"};border-radius:10px;background:${an?"var(--blue-bg)":"var(--surface)"};color:var(--text);font-family:inherit;font-size:var(--s-klein);font-weight:700;cursor:pointer">${esc(l)}</button>`; }).join("")}</div></div>`).join("") + fuss("Weiter");
  }else if(st.typ==="ende"){
    const zusammen = [];
    if(_nbWeg.art==="training"){
      const ist = ["spass","umsetzung","erfolg"].filter(k=>einheitGetStar(k)).length;
      zusammen.push(`Einheit: ${ist} von 3 Fragen beantwortet`);
      const plan = (typeof EB_PLAN!=="undefined"?EB_PLAN:[]);
      const ue = plan.filter((p,k)=>document.getElementById("eb-skip-"+k)?.checked || EB_DIMS.some(d=>einheitGetStar(`ue-${k}-${d.key}`))).length;
      if(plan.length) zusammen.push(`Übungen: ${ue} von ${plan.length}`);
      const kids = (typeof EB_SPIELER!=="undefined"?EB_SPIELER:[]);
      if(kids.length && document.getElementById("eb-stars-sp-0")) zusammen.push(`Kinder: ${kids.filter((x,k)=>einheitGetStar("sp-"+k)).length} von ${kids.length}`);
    }else if(_FZ){
      _FZ.teams.forEach(t=>zusammen.push(`${t.name}: ${Object.keys(_FZ.wert.teams[String(t.nr)]||{}).length} von 4`));
      if(_FZ.gaeste.length) zusammen.push(`Gäste: ${Object.keys(_FZ.wert.gaeste).length} von ${_FZ.gaeste.length}`);
    }
    html = `${fortschritt}<div style="font-size:var(--s-teil);font-weight:800;margin:4px 0 8px">Fertig – so steht es</div>
      <div style="font-size:var(--s-text);color:var(--text2);line-height:1.6;margin-bottom:12px">${zusammen.map(esc).join("<br>")}<br>Offene Fragen bleiben leer – auch halb ausgefüllt ist besser als gar nicht.</div>
      ${_nbWeg.nachKi?`<button type="button" class="btn btn-p nb-passt" onclick="nbPasstSo()" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)"><i class="ti ti-check"></i>Passt so</button>`
        :`<button type="button" class="btn btn-p" onclick="nbWegSpeichern()" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)"><i class="ti ti-check"></i>Speichern</button>`}
      <div style="display:flex;gap:8px;margin-top:8px">
        <button type="button" class="btn" style="min-height:48px" onclick="nbWegGehe(-1)"><i class="ti ti-arrow-left"></i>Zurück</button>
        <button type="button" class="btn" style="flex:1;min-height:48px;justify-content:center" onclick="nbWegAus()">Alles auf einen Blick</button>
      </div>`;
  }
  /* Der Sprachnotiz-Kasten gibt es nur einmal (Kennungen nb-text, nb-mic …). In Schritt 1 steht
     er im Ablauf, sonst an seinem Platz im Bogen. Vor dem Neuzeichnen wird er herausgelöst,
     damit innerHTML ihn nicht mitnimmt. */
  let nb = document.getElementById("nb-box");
  if(nb && box.contains(nb)) nb.remove();
  if(nb && !card.querySelector("[data-nb-platz]") && card.contains(nb)){ const platz=document.createElement("div"); platz.setAttribute("data-nb-platz",""); platz.hidden=true; nb.replaceWith(platz); }
  box.innerHTML = html;
  if(nb){
    const ziel = box.querySelector("[data-nb-start]");   // v960: Start ohne zweites Diktatfeld – der Kasten bleibt an seinem Platz im Bogen
    if(ziel) ziel.replaceWith(nb);
    else{ const platz = card.querySelector("[data-nb-platz]"); if(platz){ platz.after(nb); } }
  }
  try{ box.scrollIntoView({block:"nearest"}); }catch(e){}
}

/* MODUL_WACHE: letzter Name der Datei. Stirbt sie vorher, fehlt genau dieser. */
/* ═══ v921 · Ergebniskarte der Nachbewertung (Charles 21.11.: „maximale Usability … mit minimalem Aufwand
   schnellstmöglich ihre Bewertung abgeben“). Kinder: nur wer heraussticht – ★★★ besonders stark, ★ Potenzial
   heute nicht entfaltet (Kachel „Nur Ausreißer“): alle anderen bleiben ohne Wertung, keine Zahl, die niemand
   vergeben hat. Vorausgewählt ist, was die KI aus der Erzählung eingetragen hat; ein Tipp speichert sofort
   (awQualSetzen, derselbe Weg wie der Bogen), ein zweiter nimmt den eigenen Wert zurück. */
let _nbErg = null;
function _nbErgKinder(){
  const d = _nbErg && _nbErg.datum;
  if(!d || typeof AW_DATA==="undefined" || !AW_DATA[d]) return [];
  const ich = (typeof EB_ME!=="undefined" && EB_ME) || "Trainer";
  return Object.keys(AW_DATA[d]).filter(n=>AW_DATA[d][n] && AW_DATA[d][n].da).sort((a,b)=>a.localeCompare(b,"de"))
    .map(n=>{ const x = AW_DATA[d][n]; const v = (x.qual_von && x.qual_von[ich]) || 0; return { name:n, v }; });
}
function nbErgebnisBlock(erg){
  if(erg) _nbErg = erg;
  if(!_nbErg) return "";
  const z = (_nbErg.zeilen||[]).filter(Boolean);
  const kinder = (_nbErg.art==="training" && !_nbErg.ohneKinder) ? _nbErgKinder() : [];
  _nbErg.kinder = kinder;
  const chips = (v, cls) => kinder.map((k,i)=>`<button type="button" class="nb-erg-chip${cls}" aria-pressed="${k.v===v}" onclick="nbErgKind(${i},${v})">${esc(k.name)}${k.v===v?" ✓":""}</button>`).join("");
  return `<div class="nb-erg-ok" role="status"><div class="nb-erg-titel">✅ Ausgewertet und gespeichert</div>
      ${z.length?`<div class="nb-erg-zeilen">${z.map(x=>`<div>${esc(x)}</div>`).join("")}</div>`:""}</div>
    ${kinder.length?`<div class="nb-erg-sek">Die Kinder – nur wer heute heraussticht</div>
      <div class="nb-erg-hinweis">Alle anderen bleiben ohne Wertung. Antippen speichert, nochmal tippen nimmt zurück.</div>
      <div class="nb-erg-gruppe">★★★ Heute besonders stark</div><div class="nb-erg-chips">${chips(3,"")}</div>
      <div class="nb-erg-gruppe">★ Potenzial heute nicht entfaltet</div><div class="nb-erg-chips">${chips(1," schwach")}</div>`:""}`;
}
async function nbErgKind(i, v){
  const k = _nbErg && _nbErg.kinder && _nbErg.kinder[i]; if(!k || !_nbErg.datum) return;
  const neu = k.v===v ? 0 : v;
  if(typeof awQualSetzen==="function") await awQualSetzen(_nbErg.datum, { [k.name]: neu });
  if(document.getElementById("nb-ergebnis")) nbErgebnisZeichnen();
  if(document.getElementById("tb-pruefen") && typeof tbPruefenZeichnen==="function") tbPruefenZeichnen();
}
function nbErgebnisOpen(erg){
  _nbErg = erg;
  const { karte } = fensterAuf("nb-ergebnis", { mitte:true, breite:480 });
  karte.id = "nb-ergebnis-karte";
  nbErgebnisZeichnen();
}
function nbErgebnisZeichnen(){
  const k = document.getElementById("nb-ergebnis-karte"); if(!k) return;
  k.innerHTML = `${mdlHead("nb-ergebnis","✅","Nachbereitung", _nbErg && _nbErg.art==="training" ? "Training" : "Spieltag","#15803d")}
    ${nbErgebnisBlock()}
    <button type="button" class="btn btn-p" onclick="nbErgebnisZu()" style="width:100%;min-height:56px;margin-top:14px;justify-content:center;font-size:var(--s-karte)"><i class="ti ti-check"></i>Fertig</button>`;
}
function nbErgebnisZu(){
  document.getElementById("nb-ergebnis")?.remove(); _nbErg = null;
  if(typeof wieWarsKarte==="function") wieWarsKarte();
}

/* ═══ v960 · Nachbereitung einfach (Charles 24.11.2026, Bild freigegeben) ═══════════════════════════════════════
   „Wenn ich einspreche und auf ‚auswerten‘ klicke, sehe ich auch optisch, dass sich da was tut … vielleicht dreht sich ein Ball,
   du siehst gleich das Ergebnis und kannst es dann nochmal überprüfen … Am Ende klicke ich auf ‚Passt so‘.“ */
function nbLadeAn(){
  const ov = document.getElementById("nb-gross-ov"); if(!ov || document.getElementById("nb-lade")) return;
  const d = document.createElement("div"); d.id = "nb-lade"; d.setAttribute("role","status"); d.setAttribute("aria-live","polite");
  d.style.cssText = "position:absolute;inset:0;z-index:2;background:var(--surface);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center";
  d.innerHTML = `<span class="nb-lade-ball" aria-hidden="true" style="font-size:72px;line-height:1">⚽</span>
    <div style="font-size:var(--s-teil);font-weight:800;color:var(--text)">Die KI wertet aus …</div>
    <div style="font-size:var(--s-text);color:var(--text2);max-width:320px;line-height:1.45">Gleich siehst du das Ergebnis und kannst alles prüfen und ändern.</div>`;
  ov.appendChild(d);
}
function nbLadeAus(){ document.getElementById("nb-lade")?.remove(); }
/* Prüfschritt: was die KI eingetragen hat, als Zeilen mit Sternen (Tippen ändert), die Kinder, die herausstachen, und „Passt so“. */
function nbPruefen(art){
  const card = document.getElementById(art==="training" ? "eb-card" : "fz-card");
  if(!card){ nbSchnellAbschluss(art); return; }
  if(!_nbWeg || _nbWeg.art!==art) nbWegStart(art);
  if(!_nbWeg){ nbSchnellAbschluss(art); return; }
  _nbWeg.nachKi = true; _nbWeg.pruefen = true; _nbWeg.nurOffen = false;
  nbWegZeichnen();
}
function nbPruefenHtml(){
  const art = _nbWeg.art;
  const stern = (key, label, groesse) => { const v = (typeof einheitGetStar==="function") ? einheitGetStar(key) : 0;
    return `<div class="nb-pr-zeile" style="display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:var(--border)"><span style="flex:1;min-width:0;font-size:var(--s-text)">${esc(label)}</span>
      <span role="group" aria-label="${esc(label)}" style="display:flex">${[1,2,3,4,5].map(n=>`<button type="button" class="nb-pr-stern${n<=v?" an":""}" aria-label="${esc(label)}: ${n} von 5" aria-pressed="${v===n}" onclick="nbPruefStern('${key}',${n},${groesse})">${n<=v?"★":"☆"}</button>`).join("")}</span></div>`; };
  let inhalt = "";
  if(art==="training"){
    inhalt += stern("spass","Spaß der Kinder",24) + stern("umsetzung","Plan umgesetzt",24) + stern("erfolg","Ziel erreicht",24);
    const plan = (typeof EB_PLAN!=="undefined"?EB_PLAN:[]);
    plan.forEach((p,i)=>{ if(document.getElementById("eb-skip-"+i)?.checked) return; if(document.getElementById(`eb-stars-ue-${i}-Durchführung`)) inhalt += stern(`ue-${i}-Durchführung`, p.formName||("Übung "+(i+1)), 19); });
    /* Kinder wie in der Ergebniskarte (v921): nur wer heraussticht – vorausgewählt, was die KI eingetragen hat; Tippen setzt
       oder nimmt zurück (Sterne des Bogens, gespeichert mit „Passt so“). */
    const kids = (typeof EB_SPIELER!=="undefined"?EB_SPIELER:[]).map((n,k)=>({ n, k, v:(typeof einheitGetStar==="function")?einheitGetStar("sp-"+k):0 })).filter(x=>document.getElementById("eb-stars-sp-"+x.k));
    const chips = (v, cls) => kids.map(x=>`<button type="button" class="nb-erg-chip${cls}" aria-pressed="${x.v===v}" onclick="nbPrKind(${x.k},${v})">${esc(x.n)}${x.v===v?" ✓":""}</button>`).join("");
    if(kids.length) inhalt += `<div class="nb-erg-sek">Die Kinder – nur wer heute heraussticht</div>
      <div class="nb-erg-hinweis">Alle anderen bleiben ohne Wertung. Antippen setzt, nochmal tippen nimmt zurück.</div>
      <div class="nb-erg-gruppe">★★★ Heute besonders stark</div><div class="nb-erg-chips">${chips(3,"")}</div>
      <div class="nb-erg-gruppe">★ Potenzial heute nicht entfaltet</div><div class="nb-erg-chips">${chips(1," schwach")}</div>`;
  }else{
    const z = (_nbBewertungZeilen||[]).filter(Boolean);
    inhalt += z.length ? z.map(x=>`<div class="nb-pr-zeile" style="padding:6px 0;border-bottom:var(--border);font-size:var(--s-text)">${esc(x)}</div>`).join("") : `<div style="color:var(--text2)">Die KI hat nichts gefunden – ergänze es Frage für Frage.</div>`;
  }
  return `<div style="font-size:var(--s-teil);font-weight:800;margin:4px 0 4px">So hat die KI es verstanden</div>
    <div style="font-size:var(--s-text);color:var(--text2);margin-bottom:8px;line-height:1.45">${art==="training"?"Tippe auf einen Stern, um etwas zu ändern.":"Stimmt etwas nicht, ergänze es Frage für Frage."}</div>
    <div class="nb-pruefen">${inhalt}</div>
    <button type="button" class="btn btn-link nb-ergaenzen" onclick="nbErgaenzen()" style="display:block;margin:8px auto 0;min-height:44px;font-size:var(--s-text)">Fehlt was? Frage für Frage ergänzen</button>
    <button type="button" class="btn btn-p nb-passt" onclick="nbPasstSo()" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte);margin-top:6px"><i class="ti ti-check"></i>Passt so</button>`;
}
function nbPruefStern(key, n, groesse){ _nbStern(key, n, 5, groesse); nbWegZeichnen(); }
function nbPrKind(k, v){ if(typeof einheitSetStar==="function") einheitSetStar("sp-"+k, v, 3, 21); nbWegZeichnen(); }
function nbErgaenzen(){ if(!_nbWeg) return; _nbWeg.pruefen = false; _nbWeg.nurOffen = true; _nbWeg.i = 0; nbWegGehe(1); }
function nbPasstSo(){
  const art = _nbWeg && _nbWeg.art; if(!art) return;
  if(typeof nbWegFelderMerken==="function") nbWegFelderMerken();
  if(!_nbSchnell) _nbSchnell = { fuer:_nbFuer, art };
  nbSchnellAbschluss(art);
}
/* Für Trainer, die das Tagebuch nicht führen: fertig, ohne weitere Fragen. */
function nbDankeOpen(){
  const { karte } = fensterAuf("nb-danke", { mitte:true, breite:420 });
  karte.innerHTML = `${mdlHead("nb-danke","✅","Gespeichert","Nachbereitung","#15803d")}
    <div style="font-size:var(--s-karte);font-weight:800;margin:4px 0 6px">Danke dir!</div>
    <div style="font-size:var(--s-text);color:var(--text2);line-height:1.5">Das war’s schon. Deine Bewertung ist gespeichert, deine Erzählung steht als Trainerbewertung im Tagebuch.</div>
    <button type="button" class="btn btn-p" onclick="document.getElementById('nb-danke')?.remove()" style="width:100%;min-height:56px;margin-top:14px;justify-content:center;font-size:var(--s-karte)"><i class="ti ti-check"></i>Fertig</button>`;
}

function fazitModulDa(){ return true; }

