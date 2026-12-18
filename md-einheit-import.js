/* ═══════════════════════════════════════════════════════════════════════════
   v506 – EINHEIT IMPORTIEREN (Welle 2, nur Trainer)

   Eine fertig konzipierte Trainingseinheit kommt als JSON in einem Rutsch in die App:
   neue Übungen anlegen, Phasenstruktur setzen, Plan für das Datum speichern. Bisher ging
   das nur klickweise über den Trainingsplan.

   Der Import baut KEINE zweite Planungsoberfläche. Er schreibt in genau die Strukturen,
   die der bestehende Trainingsplan liest: `slots` (Phasen) und `plan` (Übungszuordnung)
   in der Tabelle `trainingsplan`, dazu die neue Spalte `kopf`.

   ── Die Falle, um die sich hier alles dreht ──────────────────────────────────
   `plan[i].formIdx` ist ein INDEX in `tpAllForms()` = TRAININGSFORMEN (data.js) plus
   CUSTOM_FORMS (Tabelle `trainingsformen`, Reihenfolge = Antwortreihenfolge von
   PostgREST). Ein Index aus einer fremden Datei bedeutet hier also etwas anderes als
   dort – und `tpPlanRestore()` wirft Einträge weg, deren Index ins Leere zeigt.
   Deshalb steht im Import-JSON kein Index, sondern ein NAME, und der Index wird erst
   aufgelöst, nachdem die neuen Übungen angelegt und `loadCustomForms()` gelaufen ist.
   Seit v872 gibt es die drei Import-Fenster (Einheit, Übungen, Vorlagen) nicht mehr –
   sie hatten seit v538/v539 keinen Knopf. Eingespielt wird nur noch über
   uebungen/bibliothek.json und uebungen/vorlagen.json (bibliothekAbgleich unten);
   Prüfung (_euPruefung, _evPruefung) und Anlegen (_euAnlegen, _evAnlegen) bleiben.
   Seit v586 gilt der Name auch beim LESEN: tpPlanRestore() löst jeden Eintrag über
   `formName` auf (tfIndexVon in boot.js), der gespeicherte Index ist nur noch ein Hinweis.
   ═══════════════════════════════════════════════════════════════════════════ */
/* Bekannte Phasen-Typen. „Ausklang“ kommt als typ „abschluss“ mit eigenem Label – ein
   eigener Typ würde die Gruppenlogik in tpPlanEntries() durchschneiden, wo nur
   warmup, abschluss und tw als gruppenlos gelten. */
/* Paket 3: „spielform" und „uebungsform" kommen dazu. „main" bleibt gültig und wird wie
   eine Spielform gewertet – bestehende Vorlagen laden unverändert. Ein unbekannter Typ
   wird weiterhin in _evPruefung abgewiesen, BEVOR etwas geschrieben wird. */
const EI_TYPEN=["warmup","main","spielform","uebungsform","abschluss","tw","individual"];
/* Farben stehen NICHT im JSON: sie gehören zur Darstellung, nicht zur Einheit.
   Der zweite und jeder weitere Hauptteil bekommt Violett wie in TP_PHASEN. */
const EI_FARBEN={warmup:"#059669",main:"#1a56db",spielform:"#1a56db",uebungsform:"#7c3aed",main_weiter:"#7c3aed",abschluss:"#c2410c",tw:"#854d0e",individual:"#0e7490"};
/* Farbe aus dem Typ – der wievielte Hauptteil es ist, entscheidet über Blau oder Violett. */
function _eiFarbe(typ,mainNr){
  if(typ==="uebungsform")return EI_FARBEN.uebungsform;
  if(typ==="main"||typ==="spielform")return mainNr<=1?EI_FARBEN.main:EI_FARBEN.main_weiter;
  return EI_FARBEN[typ]||EI_FARBEN.main;
}
/* Die Übungs-Auswahl ist im Trainingsplan je Phase GEFILTERT (tpFilteredOpts in boot.js):
   Aufwärmen zeigt nur „aufwaermen“, Torwart nur „torwart“, Einzeltraining nur „individual“,
   der Hauptteil alles Übrige. Eine Übung mit unpassender Kategorie ließe sich dort gar nicht
   einsetzen – und tpPlanRestore() legte sie mangels passendem Feld in die nächste freie
   FREMDE Phase. Deshalb wird die Kategorie geprüft, bevor irgendetwas geschrieben wird.
   Diese Tabelle ist eine Spiegelung; die Prüfung v506 hält sie gegen tpFilteredOpts fest,
   damit sie nicht unbemerkt auseinanderläuft. */
const EI_KAT_PHASE={warmup:"aufwaermen",tw:"torwart",individual:"individual"};
function _eiKatPasst(typ,kat){
  const k=String(kat||"technik");
  if(EI_KAT_PHASE[typ])return k===EI_KAT_PHASE[typ];
  if(typ==="main"||typ==="spielform"||typ==="uebungsform")return !["aufwaermen","torwart","individual"].includes(k);
  return true;
}
/* v511 – Die Kategorien, die es wirklich gibt: dieselben zehn, die der Übungs-Editor
   anbietet (<select id="tf-kat"> in shell.html). tpFilteredOpts() nennt nur die drei
   Sonderfälle beim Namen und wirft alles Übrige in den Hauptteil – eine erfundene
   Kategorie fiele dort also nicht auf, wäre aber in der Formen-Datenbank in keiner
   Gruppe zu finden. Hier gespiegelt, weil der Editor beim Prüfen nicht offen sein muss;
   die Prüfung v511 hält beide Listen gegeneinander. */
const EI_KATS=["aufwaermen","raute","passspiel","wahrnehmung","technik","pressing","spass","torwart","individual","mindset"];
/* v511 – Eine mitgelieferte Zeichnung. Format ist die Beschreibung, die `_skz(spec)` in
   data.js rendert (Zuschnitt 280×180) und die auch der Skizzen-Editor erzeugt. Bewusst
   KEINE tiefe Prüfung: unbekannte Listen überliest der Zeichner ohnehin. Geprüft wird nur,
   dass keine Liste etwas anderes als eine Liste ist – `(o.z||[]).forEach` wirft sonst,
   und ein geworfener Fehler beim Zeichnen risse die ganze Übung mit. */
const EI_SKZ_LISTEN=["z","tor","leiter","wand","p","li","h","s","b","tx","schritte","ger","dtor","kr"];   // v517: „li“ = Mittellinie und Schusszone · v557: „schritte“ · v559: Geräte, Dribbeltore, Kreiszone
/* v557: Für die Schritte reicht „ist eine Liste“ nicht mehr. Ein Schritt, der einen
   Spieler zu viel oder eine Farbe anders nennt, zeichnet zwar – aber dann läuft im
   nächsten Bild ein anderes Kind, ohne dass es jemand merkt, und das Überblenden in
   Scheibe 3 hätte keinen Anhaltspunkt mehr, wer wohin geht. Deshalb wird hier genau
   geprüft und mit BILDNUMMER gemeldet. */
function _eiSkizzeFehler(x){
  if(!x||typeof x!=="object"||Array.isArray(x))return ["ist kein Objekt"];
  const f=[];
  EI_SKZ_LISTEN.forEach(k=>{ if(x[k]!=null&&!Array.isArray(x[k]))f.push(`„${k}“ ist keine Liste`); });
  /* v578: Der Zuschnitt ist eine Entscheidung, kein Inhalt – erlaubt ist nur ja oder nein.
     Eine Zeichenkette („hoch“, „ja“) wäre in JavaScript wahr und legte das Feld still um. */
  if(x.hoch!=null&&typeof x.hoch!=="boolean")f.push("„hoch“ ist kein Ja/Nein-Wert – hochkant wird mit true gesetzt");
  if(x.wurf!=null&&typeof x.wurf!=="boolean")f.push("„wurf“ ist kein Ja/Nein-Wert – ein Wurfspiel wird mit true gesetzt");   // v700
  /* v968: Eine unbekannte Geräteart fiel bisher still weg (skzSpecSaeubern) – das Bild sah dann anders aus als
     gedacht. Jetzt nennt die Prüfung sie, mit den erlaubten Arten. */
  if(Array.isArray(x.ger)&&typeof SKZ_GER_NAME!=="undefined"){
    x.ger.forEach((g,i)=>{ const a=String((g&&g[2])||"stange"); if(!SKZ_GER_NAME[a])f.push(`Gerät ${i+1}: Art „${a}“ gibt es nicht – erlaubt sind ${Object.keys(SKZ_GER_NAME).join(", ")}`); });
  }
  if(f.length)return f;
  if(x.schritte==null)return f;
  const max=(typeof SKZ_SCHRITTE_MAX!=="undefined")?SKZ_SCHRITTE_MAX:6;
  if(x.schritte.length>max)f.push(`${x.schritte.length} Schritte – höchstens ${max} sind erlaubt (also ${max+1} Bilder)`);
  const bewegl=(typeof SKZ_BEWEGLICH!=="undefined")?SKZ_BEWEGLICH:["s","b","p","tx"];
  const basisS=Array.isArray(x.s)?x.s:[], basisB=Array.isArray(x.b)?x.b:[];
  x.schritte.forEach((st,i)=>{
    const nr=i+2;   // Bild 1 ist die Grundbeschreibung
    if(!st||typeof st!=="object"||Array.isArray(st)){ f.push(`Bild ${nr}: kein Objekt`); return; }
    Object.keys(st).forEach(k=>{
      if(!bewegl.includes(k))f.push(`Bild ${nr}: „${k}“ gehört in die Grundbeschreibung – beweglich sind nur ${bewegl.join(", ")}`);
      else if(!Array.isArray(st[k]))f.push(`Bild ${nr}: „${k}“ ist keine Liste`);
    });
    if(Array.isArray(st.s)){
      if(st.s.length!==basisS.length)f.push(`Bild ${nr}: ${st.s.length} Spieler statt ${basisS.length} – in jedem Bild stehen dieselben auf dem Platz`);
      else st.s.forEach((sp,j)=>{
        const b=basisS[j]||[];
        if((sp||[])[2]!==b[2])f.push(`Bild ${nr}, Spieler ${j+1}: Farbe „${(sp||[])[2]}“ statt „${b[2]}“ – sonst wechselt ein Kind die Mannschaft`);
        if(((sp||[])[3]||"")!==(b[3]||""))f.push(`Bild ${nr}, Spieler ${j+1}: Kürzel „${(sp||[])[3]||""}“ statt „${b[3]||""}“`);
      });
    }
    /* v559: Geräte gehören zum Aufbau und damit in Bild 1 – das prüft bereits die
       Schlüsselliste oben, weil „ger“, „dtor“ und „kr“ nicht beweglich sind. */
    if(Array.isArray(st.b)&&st.b.length!==basisB.length)
      f.push(`Bild ${nr}: ${st.b.length} Bälle statt ${basisB.length}`);
  });
  return f;
}
function _eiSkizzeOk(x){ return _eiSkizzeFehler(x).length===0; }
function _eiSkizze(x){ return _eiSkizzeOk(x)?x:null; }
/* Namensvergleich wie ihn ein Mensch erwartet: getrimmt, Groß-/Kleinschreibung egal. */
function _eiNorm(s){ return String(s||"").trim().toLowerCase(); }
function _eiFormIndex(name){
  const n=_eiNorm(name);
  const alle=(typeof tpAllForms==="function"?tpAllForms():[]);
  // v586: die sichtbare Kopie zuerst – eine versteckte Dublette steht in keinem Auswahlfeld
  const k=alle.findIndex((f,i)=>_eiNorm(f&&f.name)===n&&!(typeof tfDublette==="function"&&tfDublette(i)));
  const j=k>=0?k:alle.findIndex(f=>_eiNorm(f&&f.name)===n);
  /* v716: umbenannte Übung – Bibliothek und Vorlagen-Datei kennen noch den alten Namen. */
  if(j<0&&typeof tpNameAktuell==="function"){ const neu=tpNameAktuell(name); if(neu&&neu!==name)return _eiFormIndex(neu); }
  return j;
}
/* Eine neue Übung anlegen – Feldbelegung wie in kiCoachSaveForm(), nur mit tags „Import“. */
/* v585: Die Felder, die aus einer Bibliotheks-Übung eine Datenbankzeile machen – EINE
   Stelle für das Anlegen und für den Vergleich beim Nachziehen. Wer hier eine Spalte
   ergänzt, ergänzt sie damit an beiden Orten. */
function _euForm(u){
  return {
    name:String(u.name||"").slice(0,120),
    kat:u.kat||"technik",
    ablauf:u.ablauf||"",
    /* v917: ganze Beschreibung, im Übungsdetail aufklappbar. null statt "", sonst gälten alle Zeilen ohne
       lange Fassung (Spalte neu, also null) beim Nachziehen als geändert und würden neu geschrieben. */
    ablauf_lang:u.ablauf_lang||null,
    varianten:u.varianten||"",
    coaching:u.coaching||"",
    spieler:u.spieler||"", feld:u.feld||"", dauer:u.dauer!=null?String(u.dauer):"",
    spass:[1,2,3,4,5].includes(u.spass)?u.spass:5,
    diff:[1,2,3].includes(u.diff)?u.diff:2,
    custom:true, focus:false, tags:"Import",
    kurz:String(u.kurz||u.ablauf||"").slice(0,80),
    /* v511: bis dahin fest `null` – eine mitgelieferte Zeichnung ging beim Import verloren
       und die Übung zeigte danach gar kein Bild. */
    skizze:_eiSkizze(u.skizze)
  };
}
async function _eiUebungAnlegen(u){
  const form=_euForm(u);
  const r=await fetch(`${SB_URL}/rest/v1/trainingsformen`,{method:"POST",headers:sbAuthHeaders({'Prefer':'return=minimal'}),body:JSON.stringify(form)});
  if(sbCheck401(r))return false;
  /* v586: Ein Unique-Index auf dem Namen der Import-Zeilen antwortet mit 409, wenn eine
     andere Sitzung dieselbe Übung eben angelegt hat. Das ist kein Fehler – sie steht. */
  if(r.status===409)return "da";
  return r.ok;
}

/* ═══════════════════════════════════════════════════════════════════════════
   v511 – ÜBUNGEN IMPORTIEREN (reiner Bibliotheks-Import)

   Übungen kamen bisher nur als Nebenwirkung eines Einheiten-Imports in die App:
   der Einheiten-Import (bis v871) legte sie an und schrieb danach zwingend einen
   Trainingsplan für ein Datum. Wer nur Trainingsformen sammeln wollte, musste
   also eine Einheit erfinden und den Plan hinterher zurechtziehen.

   Format `adler-uebungen/1`: nur `schema` und die Liste `uebungen`. Kein Datum,
   keine Blöcke, und es wird NICHTS in `trainingsplan` geschrieben.

   Vorhandene Namen werden ÜBERSPRUNGEN, nicht überschrieben: eine Übung, an der
   jemand hier etwas geändert hat (Skizze gezeichnet, Coaching ergänzt), darf ein
   zweiter Import derselben Datei nicht stillschweigend wieder plattmachen.
   ═══════════════════════════════════════════════════════════════════════════ */
const EI_UEB_SCHEMA="adler-uebungen/1";
/* Prüfen: eine Liste im Klartext mit laufender Nummer.
   Solange sie nicht leer ist, wird nichts geschrieben. Pflicht ist nur der Name. */
function _euPruefung(text){
  const fehler=[];
  let d=null;
  try{ d=JSON.parse(text); }
  catch(e){ return {fehler:["Das ist kein gültiges JSON: "+e.message]}; }
  if(!d||typeof d!=="object"||Array.isArray(d))return {fehler:["Die oberste Ebene muss ein Objekt sein."]};
  if(d.schema!==EI_UEB_SCHEMA)fehler.push(`Feld „schema“ muss „${EI_UEB_SCHEMA}“ sein${d.schema?(" – gefunden: „"+String(d.schema)+"“"):" – es fehlt"}.`);
  const ub=Array.isArray(d.uebungen)?d.uebungen:[];
  if(!ub.length)fehler.push("Es braucht mindestens eine Übung in „uebungen“.");
  const gesehen=new Map();
  ub.forEach((u,i)=>{
    const nr=i+1;
    if(!u||typeof u!=="object"||Array.isArray(u)){ fehler.push(`Übung ${nr}: kein Objekt.`); return; }
    const name=String(u.name||"").trim();
    if(!name){ fehler.push(`Übung ${nr}: „name“ fehlt.`); return; }
    const kat=u.kat==null?"technik":String(u.kat);
    if(!EI_KATS.includes(kat))fehler.push(`Übung ${nr} („${name}“): Kategorie „${kat}“ gibt es nicht – erlaubt sind ${EI_KATS.join(", ")}.`);
    if(u.skizze!=null&&!_eiSkizzeOk(u.skizze))fehler.push(`Übung ${nr} („${name}“): „skizze“ stimmt nicht – ${_eiSkizzeFehler(u.skizze).join("; ")}.`);
    /* Zwei gleiche Namen in derselben Datei: die zweite legte sonst eine Dublette an,
       weil die erste beim Prüfen noch gar nicht in der Datenbank steht. */
    const n=_eiNorm(name);
    if(gesehen.has(n))fehler.push(`Übung ${nr} („${name}“): steht in dieser Datei schon als Übung ${gesehen.get(n)}.`);
    else gesehen.set(n,nr);
  });
  return {fehler,daten:d};
}
/* Die Anlege-Schleife – EINE Maschine für den Abgleich beim Öffnen (bis v871 auch für das Import-Fenster).
   Legt nur an, was `neu` ist, und lädt danach nach; ohne Transaktion sagt sie ehrlich,
   wie weit sie gekommen ist. Ein Abbruch ist kein Verlust: dieselbe Datei ein zweites Mal
   überspringt, was schon steht. */
async function _euAnlegen(uebungen){
  const neu=(uebungen||[]).filter(u=>u.neu);
  let angelegt=0, schonDa=0, fehler=null;
  try{
    for(const u of neu){
      const erg=await _eiUebungAnlegen(u);
      if(erg==="da"){ schonDa++; continue; }       // v586: eine andere Sitzung war schneller
      if(!erg){ fehler=u.name; break; }
      angelegt++;
    }
  }catch(e){ fehler=fehler||"__netz"; }
  // Erst danach nachladen: vorher kennt tpAllForms() die neuen Übungen nicht.
  if((angelegt||schonDa)&&typeof loadCustomForms==="function"){ try{ await loadCustomForms(); }catch(e){} }
  return {angelegt, offen:neu.length-angelegt-schonDa, fehler, uebersprungen:(uebungen||[]).length-neu.length+schonDa};
}
/* ═══ v585 – BESTEHENDE BIBLIOTHEKS-ÜBUNGEN NACHZIEHEN ═══════════════════════════
   Bis v584 legte der Abgleich nur an, was namentlich fehlte. Eine geänderte Übung der
   Bibliothek kam auf keinem Gerät je an – die Lehrgangsübung bekam in v584 vier Bilder
   statt zwei, und die App zeigte weiter zwei, bis jemand die Zeile von Hand schrieb.

   Die Regel dazu ist die Hilfe-Zusage von v512, nur schärfer gefasst: Was der Trainer
   angefasst hat, wird nie überschrieben. Woran erkennt man das? Am Kennzeichen `tags`:
   Der Abgleich schreibt „Import", der Skizzen-Editor stellt beim Speichern auf
   „Import (bearbeitet)" um (md-skizze.js). Nachgezogen wird nur, was noch „Import"
   trägt – und dort ALLE Kopien eines Namens gemeinsam, damit die Dubletten aus dem
   Wettlauf vor v585 nicht auseinanderlaufen (welche Kopie ein alter Plan meint, weiß
   niemand mehr, siehe tfDublette in boot.js).

   Verglichen wird kanonisch (Schlüssel sortiert): jsonb liefert die Skizze in anderer
   Schlüsselreihenfolge zurück, als die Datei sie hat – ein naiver Vergleich sähe jede
   Übung bei jedem neuen Stand als geändert an. */
function _euKanon(v){
  if(Array.isArray(v))return v.map(_euKanon);
  if(v&&typeof v==="object")return Object.keys(v).sort().reduce((o,k)=>{ o[k]=_euKanon(v[k]); return o; },{});
  return v;
}
const EU_VERGLEICH=["kat","ablauf","ablauf_lang","varianten","coaching","spieler","feld","dauer","diff","kurz","skizze"];
function _euGleich(form,zeile){
  return EU_VERGLEICH.every(k=>JSON.stringify(_euKanon(form[k]==null?null:form[k]))===JSON.stringify(_euKanon(zeile[k]==null?null:zeile[k])));
}
async function _euNachziehen(uebungen){
  const vorhanden=(uebungen||[]).filter(u=>!u.neu);
  const formen=(typeof CUSTOM_FORMS!=="undefined"&&Array.isArray(CUSTOM_FORMS))?CUSTOM_FORMS:[];
  let aktualisiert=0, belassen=0, fehler=null;
  try{
    for(const u of vorhanden){
      const n=_eiNorm(u.name);
      const kopien=formen.filter(f=>f&&_eiNorm(f.name)===n&&f.tags==="Import"&&f.id!=null);
      if(!kopien.length){ belassen++; continue; }          // eigene oder bearbeitete Übung gleichen Namens: nie anfassen
      const form=_euForm(u);
      const abweichend=kopien.filter(z=>!_euGleich(form,z));
      if(!abweichend.length)continue;
      const {name,custom,focus,tags,...felder}=form;       // Name und Kennzeichen bleiben, wie sie sind
      const ids=kopien.map(z=>z.id).join(",");
      const r=await fetch(`${SB_URL}/rest/v1/trainingsformen?id=in.(${ids})&tags=eq.Import`,{method:"PATCH",headers:sbAuthHeaders({'Prefer':'return=minimal'}),body:JSON.stringify(felder)});
      if(sbCheck401(r)||!r.ok){ fehler=u.name; break; }
      aktualisiert+=kopien.length;
    }
  }catch(e){ fehler=fehler||"__netz"; }
  if(aktualisiert&&typeof loadCustomForms==="function"){ try{ await loadCustomForms(); }catch(e){} }
  return {aktualisiert, belassen, fehler};
}

/* ═══════════════════════════════════════════════════════════════════════════
   v513 – VORLAGEN (Welle 2, nur Trainer)

   `adler-einheit/1` verknüpft Zusammenstellung und Datum fest: Wer eine erprobte
   Einheit zweimal fahren will, muss sie zweimal importieren. Eine VORLAGE ist die
   Ebene dazwischen – eine Zusammenstellung ohne Datum und ohne Kinder. Der
   Trainingsplan wird daraus erzeugt, nicht ersetzt.

   Gebaut wie `adler-uebungen/1` aus v511: prüfen, Vorschau, anlegen, Namensdubletten
   überspringen. Die Blöcke verweisen über den NAMEN auf `trainingsformen` – dieselbe
   Regel wie im Einheiten-Import und aus demselben Grund (ein Index bedeutet in einer
   fremden Datei etwas anderes als hier). Fehlt eine Übung, wird sie beim Prüfen
   benannt und die Vorlage nicht angelegt.

   Fachliche Grundlage: doku/ausbildungskonzept-u9-v3.md.
   ═══════════════════════════════════════════════════════════════════════════ */
const EI_VOR_SCHEMA="adler-vorlagen/1";
const EI_TAGS=["wenig-platz","vor-spieltag","halle","schlechtwetter"];
/* v550 – Die zweite Achse der Vorlagen: wie die Mannschaft im Spiel steht.
   Die Leitfrage sagt, WORUM es geht, nicht WIE gespielt wird – „Wie kriege ich den Ball
   zu einem, der frei ist?" laeuft als Ueberzahl 4 gegen 2 oder als Dreieck 3 gegen 3.
   Nicht „Schwerpunkt" genannt: das waere die Leitfrage in zweiter Sprache, und das
   Ausbildungskonzept Fassung 3 hat sich dagegen entschieden. Nicht „Spielform" genannt:
   das Wort ist zweifach vergeben (4+1/3+1/FUNiNO am Spieltag, Spielform gegen
   Uebungsform seit v533). Leer ist erlaubt und heisst „keine besondere". */
/* v568: Die Spielformen des Spieltags als eigene Ordnungen – „3+1“ (Raute ohne Aufpasser,
   der Torwart spielt mit), „FUNiño“ (Dreieck ohne Jäger, der Aufpasser als Mittelmann) und
   die Kombination „3+1 gegen FUNiño“ (großes Tor gegen zwei kleine). Sie stehen hinter der
   Raute, weil sie aus ihr hervorgehen; „Dreieck (3 gegen 3)“ bleibt die Ordnung ohne Tore
   und ohne Spieltagsbezug. v569: dazu „3+1 und FUNiño“ – beide Formen nebeneinander auf
   getrennten Feldern (L4-8, drei Stationen), nicht gegeneinander. Die Spalte
   trainingsvorlagen.ordnung ist Text ohne Check – nur der Kommentar zieht nach
   (20260918_vorlagen_ordnung_und_skalierung.sql). */
const EI_ORDNUNGEN=["1 gegen 1","2 gegen 2","Dreieck (3 gegen 3)","Raute (4 gegen 4)","3+1","FUNiño","3+1 gegen FUNiño","3+1 und FUNiño","Überzahl","ohne Gegner","Endzone (4 gegen 4)"];   // v700: L5-7 Endzone und Fähnchen
/* Konzept §2: „Spielformen" sind die Blöcke, in denen wirklich gespielt wird –
   Hauptteil und Abschluss. Das Warm-up zählt nicht mit, das Torwart- und
   Einzeltraining läuft parallel und verlängert die Einheit nicht (TP_PARALLEL_TYPEN). */
/* ACHTUNG – hier stehen ZWEI Zahlen nebeneinander, die leicht verwechselt werden:

   · Die NETTOSPIELZEIT (tpNettoMinuten in boot.js, Paket 3) ist die Zusage aus der
     Trainingsphilosophie: nur Spielform-Blöcke, Abschluss ausdrücklich NICHT
     (Abnahme 3 des Auftragspakets). Diese Zahl steht im Trainingsplan und in der Woche.

   · Die Summe HIER ist etwas anderes: die Obergrenze, gegen die der vom Autor einer
     Vorlage EINGETRAGENE Wert `netto_spielform_min` auf Plausibilität geprüft wird.
     Dafür zählen alle Blöcke, in denen wirklich gespielt wird – und das Abschlussspiel
     ist freies Spiel. Nähme man es hier heraus, meldete die App bei jeder bestehenden
     Vorlage „netto kann nicht größer sein als brutto“, obwohl an ihr nichts falsch ist.

   Die Typen sind nur um „spielform“ erweitert; „uebungsform“ bleibt draußen. */
const EI_SPIELFORM_TYPEN=["main","spielform","abschluss"];
/* Konzept §2: brutto rund 50 Minuten, netto 35 bis 40 – der Abzug für Erklären,
   Bälle, Trinken und Wechseln liegt also bei rund einem Viertel. Außerhalb dieses
   Bandes stimmt eine der beiden Zahlen nicht; gesagt wird es als HINWEIS, nicht als
   Fehler – entscheiden soll der Trainer. */
const EI_NETTO_BAND=[0.6,1.0];

/* Paket 3: Bis hierher zählte JEDER Hauptteil als Spielform-Zeit – auch einer, in dem
   geübt und nicht gespielt wird. Damit war die Netto-Prüfung genau bei den Einheiten
   stumpf, für die sie gedacht ist.

   Jetzt entscheidet die Einordnung der ÜBUNG (team_config.uebung_art, siehe boot.js):
   · Abschluss zählt immer – er ist freies Spiel und hat gar kein Übungsfeld.
   · Hauptteil mit einer als Übungsform eingeordneten Übung zählt NICHT mehr mit.
   · Hauptteil ohne Übung oder mit noch nicht eingeordneter Übung zählt weiter mit,
     wie bisher. Stillschweigend anders zu rechnen wäre schlimmer als die alte
     Ungenauigkeit; stattdessen nennt der Hinweis diese Blöcke beim Namen.
   Ohne geladenes Overlay (Welle 1 noch nicht durch, kein Netz) verhält sich alles
   wie vorher. */
/* Paket 3 löst den Widerspruch auf, der mit v533 entstanden wäre: dort entschied die
   Einordnung der ÜBUNG über die Nettozeit, hier entscheidet der BLOCKTYP. Zwei
   Wahrheiten für dieselbe Zahl wären schlimmer als jede von beiden.

   Geregelt ist es jetzt so: Der Blocktyp rechnet – er ist die Erklärung des Trainers
   über diesen Block. Die Einordnung der Übung rechnet NICHT mit, sie widerspricht nur:
   Ein Block, der als Spielform zählt, dessen Übung der Trainer aber als Übungsform
   eingeordnet hat, wird im Hinweis benannt. Das ist genau der Fall, in dem die Zahl zu
   hoch steht – gesagt, statt still korrigiert. */
function _evSpielformSumme(bloecke){
  return (bloecke||[]).reduce((a,b)=>a+(EI_SPIELFORM_TYPEN.includes(b&&b.typ)?Number(b.dauer)||0:0),0);
}
// Zählt als Spielform, trägt aber eine als Übungsform eingeordnete Übung.
function _evUnstimmigeBloecke(bloecke){
  return (bloecke||[]).filter(b=>{
    if(!b||!EI_SPIELFORM_TYPEN.includes(b.typ))return false;
    const un=String(b.uebung_name||"").trim(); if(!un)return false;
    const f=(typeof tpAllForms==="function"?tpAllForms():[]).find(x=>x&&x.name===un);
    if(!f)return false;
    /* v541: „weder noch" ist derselbe Widerspruch wie „Übungsform" – ein Block, der als
       Spielform zählt, dessen Übung aber weder Spielform noch Übungsform ist, verfälscht
       die Nettozahl genauso. */
    const a=(typeof _tpArt==="function")?_tpArt(f):"";
    return a==="uebung"||a==="weder";
  }).map(b=>String(b.uebung_name||b.label||"Block").trim());
}
/* Gibt den Hinweis-Text zurück oder "" – nie einen Fehler. */
function _evNettoHinweis(v){
  const netto=Number(v&&v.netto_spielform_min);
  const brutto=_evSpielformSumme(v&&v.bloecke);
  if(!isFinite(netto)||netto<=0||!brutto)return "";
  const anteil=netto/brutto;
  /* Wo die Rechnung unsicher ist, wird sie benannt statt versteckt: eine Übung ohne
     Einordnung zählt mit, könnte aber eine Übungsform sein und die Zahl verfälschen. */
  const unstimmig=_evUnstimmigeBloecke(v&&v.bloecke);
  const dazu=unstimmig.length?` Zählt als Spielform, die Übung ist aber als Übungsform eingeordnet: ${unstimmig.join(", ")}.`:"";
  if(anteil>EI_NETTO_BAND[1])return `${netto} Spielform-Minuten eingetragen bei ${brutto} Min. Spielform-Blöcken – mehr Spielform-Minuten als Spielform-Blöcke geht nicht.`+dazu;
  if(anteil<EI_NETTO_BAND[0])return `${netto} Spielform-Minuten eingetragen bei ${brutto} Min. Spielform-Blöcken – das ist weniger als sechs Zehntel; laut Konzept bleiben rund drei Viertel übrig.`+dazu;
  return "";
}
function _evNorm(s){ return _eiNorm(s); }
/* Paket B: Was steht in diesem Block? Eine Übung für alle Felder, mehrere Stationen –
   oder gar nichts (freies Spiel). Die tw-Station wird als solche benannt, weil sie im
   Plan kein Feld wird, sondern ein paralleler Torwart-Block. */
function _evBlockText(b){
  const st=(b&&Array.isArray(b.stationen)&&b.stationen.length)?b.stationen:null;
  if(st)return st.map((x,i)=>`${i+1}. ${esc(String((x||{}).uebung_name||""))}${((x||{}).rolle==="tw")?" (Torwart, parallel)":""}`).join(" · ");
  const zusatz=(b&&b.typ==="individual")?[b.ab_anzahl?`erst ab ${Number(b.ab_anzahl)} Kindern`:"",b.rolliert?(b.rolliert.versetzt===true?`versetzt wechseln – jedes Kind gleich lange`:`alle rollierend, Wechsel alle ${Number(b.rolliert.takt)} Min.`):""].filter(Boolean).join(" · "):"";
  return (b&&b.uebung_name?esc(b.uebung_name):"freies Spiel – keine Übung")+(zusatz?" · "+zusatz:"");
}
// Wie viele FELDER braucht dieser Block? Die tw-Station zählt nicht mit.
function _evFelderBedarf(b){
  const st=(b&&Array.isArray(b.stationen)&&b.stationen.length)?b.stationen:null;
  if(!st)return 0;
  return st.filter(x=>(x||{}).rolle!=="tw").length;
}
/* Abnahme 5: „3 Stationen geplant, 2 Felder verfügbar." Gesagt wird es NUR, wenn die
   Felder nicht reichen – reicht es, ist nichts zu melden. */
function _evStationenHinweis(v,felder){
  const bl=(v&&Array.isArray(v.bloecke))?v.bloecke:[];
  const max=bl.reduce((a,b)=>Math.max(a,_evFelderBedarf(b)),0);
  if(!max||!isFinite(felder)||felder<1||max<=felder)return "";
  return `${max} Felder geplant, nur ${felder} verfügbar – ${max-felder===1?"das überzählige Feld entfällt":"die "+(max-felder)+" überzähligen Felder entfallen"}.`;
}

/* v569: Die Skalierungszeile liest ihre Schlüssel aus dem Objekt selbst, numerisch sortiert.
   Bis v568 stand hier die feste Liste ["8","12","16"] – die neun Einheiten für 3+1 und
   FUNiño tragen 8/10/12/14 (der Kader hat höchstens 14 Kinder), und 10 und 14 wären
   stillschweigend aus der Anzeige gefallen. Numerisch, nicht alphabetisch: sonst stünde
   „10“ vor „8“. Nur Ziffern-Schlüssel mit Text; Bestandsvorlagen mit 8/12/16 zeigen
   unverändert ihre drei Werte. */
function _evSkalierungSchluessel(sk){
  if(!sk||typeof sk!=="object"||Array.isArray(sk))return [];
  return Object.keys(sk).filter(k=>/^\d+$/.test(k)&&String(sk[k]||"").trim()).sort((a,b)=>a-b);
}
function _evVorhanden(name){
  const n=_evNorm(name);
  return (typeof VORLAGEN!=="undefined"?VORLAGEN:[]).some(v=>_evNorm(v&&v.name)===n);
}
/* Prüfen: Liste im Klartext mit laufender Nummer. Solange sie nicht leer ist, wird
   nichts geschrieben. Pflicht sind Name und mindestens ein Block. */
function _evPruefung(text){
  const fehler=[];
  let d=null;
  try{ d=JSON.parse(text); }
  catch(e){ return {fehler:["Das ist kein gültiges JSON: "+e.message]}; }
  if(!d||typeof d!=="object"||Array.isArray(d))return {fehler:["Die oberste Ebene muss ein Objekt sein."]};
  if(d.schema!==EI_VOR_SCHEMA)fehler.push(`Feld „schema“ muss „${EI_VOR_SCHEMA}“ sein${d.schema?(" – gefunden: „"+String(d.schema)+"“"):" – es fehlt"}.`);
  const vl=Array.isArray(d.vorlagen)?d.vorlagen:[];
  if(!vl.length)fehler.push("Es braucht mindestens eine Vorlage in „vorlagen“.");
  const gesehen=new Map();
  vl.forEach((v,i)=>{
    const nr=i+1;
    if(!v||typeof v!=="object"||Array.isArray(v)){ fehler.push(`Vorlage ${nr}: kein Objekt.`); return; }
    const name=String(v.name||"").trim();
    if(!name){ fehler.push(`Vorlage ${nr}: „name“ fehlt.`); return; }
    const n=_evNorm(name);
    if(gesehen.has(n))fehler.push(`Vorlage ${nr} („${name}“): steht in dieser Datei schon als Vorlage ${gesehen.get(n)}.`);
    else gesehen.set(n,nr);
    if(!String(v.leitfrage||"").trim())fehler.push(`Vorlage ${nr} („${name}“): „leitfrage“ fehlt – ohne sie lässt sich die Vorlage nicht filtern.`);
    /* v656: Das Ziel für die Kinder ist ein Satz, den ein Achtjähriger liest – kein Absatz. */
    if(v.ziel_kinder!=null&&(typeof v.ziel_kinder!=="string"||v.ziel_kinder.length>160))fehler.push(`Vorlage ${nr} („${name}“): „ziel_kinder“ muss ein Satz mit höchstens 160 Zeichen sein.`);
    (Array.isArray(v.tags)?v.tags:[]).forEach(t=>{
      if(!EI_TAGS.includes(String(t)))fehler.push(`Vorlage ${nr} („${name}“): Tag „${t}“ gibt es nicht – erlaubt sind ${EI_TAGS.join(", ")}.`);
    });
    if(v.ordnung!=null&&String(v.ordnung).trim()&&!EI_ORDNUNGEN.includes(String(v.ordnung)))
      fehler.push(`Vorlage ${nr} („${name}“): Ordnung „${v.ordnung}“ gibt es nicht – erlaubt sind ${EI_ORDNUNGEN.join(", ")}.`);
    const bl=Array.isArray(v.bloecke)?v.bloecke:[];
    if(!bl.length){ fehler.push(`Vorlage ${nr} („${name}“): keine Blöcke.`); return; }
    bl.forEach((b,j)=>{
      const bn=`Vorlage ${nr} („${name}“), Block ${j+1}`;
      if(!b||typeof b!=="object"){ fehler.push(`${bn}: kein Objekt.`); return; }
      if(!String(b.label||"").trim())fehler.push(`${bn}: „label“ fehlt.`);
      if(!EI_TYPEN.includes(b.typ))fehler.push(`${bn}: „typ“ ist „${b.typ==null?"":String(b.typ)}“ – erlaubt sind ${EI_TYPEN.join(", ")}.`);
      const dau=Number(b.dauer);
      if(!isFinite(dau)||dau<=0)fehler.push(`${bn}: „dauer“ muss eine Zahl größer als 0 sein.`);
      /* v1041: Ein Individual-Block kann erst ab einer Kinderzahl entstehen (ab_anzahl) und „Alle rollierend“
         mitbringen (rolliert {takt, im_spiel}: so viele Kinder spielen, der Rest wechselt im Takt durch). */
      if(b.ab_anzahl!=null&&(b.typ!=="individual"||!Number.isInteger(b.ab_anzahl)||b.ab_anzahl<2||b.ab_anzahl>30))fehler.push(`${bn}: „ab_anzahl“ gibt es nur am Individual-Block, als ganze Zahl von 2 bis 30.`);
      if(b.rolliert!=null){ const ro=b.rolliert, takte=(typeof TP_ROLL_TAKT!=="undefined")?TP_ROLL_TAKT:[3,4,5,6,7,8,10];
        /* v1043: versetzt:true (mit im_spiel) – den Takt rechnet die Übernahme aus Kinderzahl und Dauer, ein takt entfällt */
        const versetzt=!!ro&&typeof ro==="object"&&ro.versetzt===true;
        if(b.typ!=="individual"||!ro||typeof ro!=="object"||(versetzt?(ro.takt!=null||!Number.isInteger(ro.im_spiel)):!takte.includes(Number(ro.takt)))||(ro.n!=null&&![1,2,3,4].includes(Number(ro.n)))||(ro.im_spiel!=null&&!(Number.isInteger(ro.im_spiel)&&ro.im_spiel>=2&&ro.im_spiel<=30)))
          fehler.push(`${bn}: „rolliert“ gibt es nur am Individual-Block: {takt: ${takte.join("|")}, dazu n (1–4) oder im_spiel (Kinder im Spiel)} – oder {versetzt: true, im_spiel} ohne takt.`); }
      /* Paket B: Ein Block trägt ENTWEDER eine Übung für alle Felder (uebung_name)
         ODER eine Liste von Stationen. Beides zusammen wäre zweideutig – welche gilt? */
      const hatStationen=Array.isArray(b.stationen)&&b.stationen.length;
      const un=String(b.uebung_name||"").trim();
      if(un&&hatStationen){ fehler.push(`${bn}: „uebung_name“ und „stationen“ zusammen – eines von beidem, nicht beides.`); return; }
      if(Array.isArray(b.stationen)&&!b.stationen.length){ fehler.push(`${bn}: „stationen“ ist leer – entweder Stationen nennen oder das Feld weglassen.`); return; }
      if(!un&&!hatStationen)return;
      /* Der Abschluss ist im Trainingsplan freies Spiel und hat gar kein Übungsfeld –
         dieselbe Falle wie in v506. */
      if(b.typ==="abschluss"){ fehler.push(`${bn}: der Abschluss ist freies Spiel und hat im Trainingsplan kein Feld für eine Übung – bitte „uebung_name“ und „stationen“ weglassen.`); return; }
      /* Eine Station mit rolle "tw" wird im Plan ein paralleler Torwart-Block. Ihre Übung
         wird deshalb gegen den Typ „tw" geprüft, nicht gegen den Typ des Blocks. */
      const einzeln=hatStationen
        ? b.stationen.map((st,k)=>({name:String((st||{}).uebung_name||"").trim(),typ:((st||{}).rolle==="tw")?"tw":b.typ,wo:`${bn}, Station ${k+1}`,rolle:(st||{}).rolle}))
        : [{name:un,typ:b.typ,wo:bn,rolle:null}];
      einzeln.forEach(e=>{
        if(e.rolle!=null&&e.rolle!=="tw"){ fehler.push(`${e.wo}: „rolle“ ist „${String(e.rolle)}“ – erlaubt ist nur „tw“.`); return; }
        if(!e.name){ fehler.push(`${e.wo}: „uebung_name“ fehlt.`); return; }
        const idx=_eiFormIndex(e.name);
        if(idx<0){ fehler.push(`${e.wo}: die Übung „${e.name}“ gibt es nicht. Erst die Übung in uebungen/bibliothek.json anlegen, dann die Vorlage.`); return; }
        const kat=(tpAllForms()[idx]||{}).kat||"technik";
        if(e.typ&&EI_TYPEN.includes(e.typ)&&!_eiKatPasst(e.typ,kat)){
          const soll=EI_KAT_PHASE[e.typ]?("nur Übungen der Kategorie „"+EI_KAT_PHASE[e.typ]+"“"):"keine Aufwärm-, Torwart- oder Einzeltrainings-Übungen";
          fehler.push(`${e.wo}: „${e.name}“ hat die Kategorie „${kat}“ und passt nicht in einen Block vom Typ „${e.typ}“ – dort stehen ${soll}.`);
        }
      });
    });
  });
  return {fehler,daten:d};
}

/* Aus geprüften Daten die Anzeige-Liste bauen – seit v872 nur noch für den Abgleich. */
function _evAufbereiten(daten){
  return (daten.vorlagen||[]).map(v=>({...v,neu:!_evVorhanden(v.name),hinweis:_evNettoHinweis(v)}));
}
/* Eine Vorlage anlegen. Kein Upsert: die Tabelle hat per RLS gar kein UPDATE – was
   einmal steht, bleibt stehen, bis es jemand in Supabase selbst entfernt. */
async function _evVorlageAnlegen(v,stand){
  const zeile={
    name:String(v.name||"").slice(0,160),
    leitfrage:String(v.leitfrage||""),
    folge_nr:isFinite(Number(v.folge_nr))?Number(v.folge_nr):null,
    tags:(Array.isArray(v.tags)?v.tags:[]).filter(t=>EI_TAGS.includes(String(t))),
    ordnung:EI_ORDNUNGEN.includes(String(v.ordnung))?String(v.ordnung):null,
    dauer_min:isFinite(Number(v.dauer_min))?Number(v.dauer_min):null,
    netto_spielform_min:isFinite(Number(v.netto_spielform_min))?Number(v.netto_spielform_min):null,
    skalierung:(v.skalierung&&typeof v.skalierung==="object"&&!Array.isArray(v.skalierung))?v.skalierung:{},
    beobachtung:String(v.beobachtung||""),
    ziel_kinder:String(v.ziel_kinder||"").trim().slice(0,160)||null,   // v656
    bloecke:(Array.isArray(v.bloecke)?v.bloecke:[]).map(b=>({typ:b.typ,label:String(b.label||"").trim(),dauer:Number(b.dauer),
      uebung_name:String(b.uebung_name||"").trim()||null,
      // Paket B: Stationen bleiben erhalten; ohne sie steht wie bisher null.
      stationen:Array.isArray(b.stationen)&&b.stationen.length
        ?b.stationen.map(st=>({uebung_name:String((st||{}).uebung_name||"").trim(),...(((st||{}).rolle==="tw")?{rolle:"tw"}:{})}))
        :null,
      ...(b.typ==="individual"&&Number.isInteger(b.ab_anzahl)?{ab_anzahl:b.ab_anzahl}:{}),
      ...(b.ein_feld===true?{ein_feld:true}:{}),
      ...(b.typ==="individual"&&b.rolliert&&typeof b.rolliert==="object"?{rolliert:b.rolliert}:{})})),
    stand:stand||null
  };
  const r=await fetch(`${SB_URL}/rest/v1/trainingsvorlagen`,{method:"POST",headers:sbAuthHeaders({'Prefer':'return=minimal'}),body:JSON.stringify(zeile)});
  if(sbCheck401(r))return false;
  return r.ok;
}
/* Anlege-Schleife – EINE Maschine für den Abgleich, wie _euAnlegen. */
async function _evAnlegen(vorlagen,stand){
  const neu=(vorlagen||[]).filter(v=>v.neu);
  let angelegt=0, fehler=null;
  try{
    for(const v of neu){
      if(!await _evVorlageAnlegen(v,stand)){ fehler=v.name; break; }
      angelegt++;
    }
  }catch(e){ fehler=fehler||"__netz"; }
  if(angelegt)await vorlagenLaden();
  return {angelegt, offen:neu.length-angelegt, fehler, uebersprungen:(vorlagen||[]).length-neu.length};
}
/* v650 – Aufbauten je Kinderzahl nachziehen. Bisher legte der Abgleich nur NEUE Vorlagen an;
   eine bestehende behielt ihre Skalierung für immer, und ein Nachtrag für 10 und 14 Kinder
   wäre nie angekommen. Jetzt darf genau diese eine Spalte nachgezogen werden (Migration
   20260927_v646_trainingsblock.sql: UPDATE nur auf skalierung). Die Datei gewinnt; alles
   andere an einer Vorlage bleibt, wie es beim Anlegen stand. */
function _evSkalierungGleich(a,b){
  const ka=_evSkalierungSchluessel(a), kb=_evSkalierungSchluessel(b);
  return ka.join()===kb.join()&&ka.every(k=>String(a[k]).trim()===String(b[k]).trim());
}
/* v656: Dasselbe für das Ziel der Kinder (Migration 20260928_v656_ziel_kinder.sql: UPDATE
   auch auf ziel_kinder). Beide Spalten gehen in EINEM Patch, nur die, die sich unterscheiden. */
async function _evSkalierungNachziehen(vorlagen){
  let aktualisiert=0, fehler=null;
  for(const v of (vorlagen||[])){
    if(v.neu)continue;
    const db=(typeof VORLAGEN!=="undefined"?VORLAGEN:[]).find(x=>_evNorm(x.name)===_evNorm(v.name));
    if(!db)continue;
    const patch={};
    const sk=(v.skalierung&&typeof v.skalierung==="object"&&!Array.isArray(v.skalierung))?v.skalierung:null;
    if(sk&&_evSkalierungSchluessel(sk).length&&!_evSkalierungGleich(sk,db.skalierung||{}))patch.skalierung=sk;
    const ziel=String(v.ziel_kinder||"").trim().slice(0,160);
    if(ziel&&ziel!==String(db.ziel_kinder||"").trim())patch.ziel_kinder=ziel;
    if(!Object.keys(patch).length)continue;
    try{
      const r=await fetch(`${SB_URL}/rest/v1/trainingsvorlagen?id=eq.${encodeURIComponent(db.id)}`,{method:"PATCH",headers:sbAuthHeaders({'Prefer':'return=minimal'}),body:JSON.stringify(patch)});
      if(sbCheck401(r)||!r.ok){ fehler=v.name; break; }
      aktualisiert++;
    }catch(e){ fehler="__netz"; break; }
  }
  if(aktualisiert)await vorlagenLaden();
  return {aktualisiert, fehler};
}

/* ── v513: Vorlage übernehmen ────────────────────────────────────────────────
   Der Weg von der Vorlage in den Trainingsplan. Er setzt die PHASEN für ein Datum
   und ordnet die Übungen zu – Kinder und Torhüter bleiben Sache des Trainingsplans,
   genau wie beim Einheiten-Import. Eine bestehende Planung wird nie stillschweigend
   überschrieben: steht für das Datum schon ein Plan, heißt die Hauptaktion
   „Plan ersetzen" und die Vorschau sagt es deutlich.
   ─────────────────────────────────────────────────────────────────────────── */
let VORLAGEN=[];                       // zuletzt geladene Vorlagen (Welle 2, nur Trainer)
let _vuAuswahl=null, _vuFilter={leitfrage:"",tag:"",ordnung:"",suche:""}, _vuPlanDa=false, _vuFilterOffen=false;

async function vorlagenLaden(){
  if(typeof sbToken==="function"&&!sbToken())return VORLAGEN;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsvorlagen?select=*&order=leitfrage.asc,folge_nr.asc`,{headers:sbAuthHeaders()});
    if(sbCheck401(r))return VORLAGEN;
    if(r.ok)VORLAGEN=(await r.json())||[];
  }catch(e){}
  return VORLAGEN;
}
function _vuPasst(v){
  /* v576: Suchfeld zuerst – bei dreißig Einheiten ist Tippen schneller als jeder Filter.
     Gesucht wird in Name und Leitfrage; die Kürzel („L4-8") stehen im Namen. */
  const q=String(_vuFilter.suche||"").trim().toLowerCase();
  if(q&&!((String(v.name||"")+" "+String(v.leitfrage||"")).toLowerCase().includes(q)))return false;
  if(_vuFilter.leitfrage&&String(v.leitfrage||"")!==_vuFilter.leitfrage)return false;
  if(_vuFilter.tag&&!(Array.isArray(v.tags)?v.tags:[]).includes(_vuFilter.tag))return false;
  if(_vuFilter.ordnung&&String(v.ordnung||"")!==_vuFilter.ordnung)return false;
  return true;
}
function vorlageUebernehmenClose(){ document.getElementById("vu-modal")?.remove(); _vuAuswahl=null; }
async function vorlageUebernehmenOpen(){
  if(typeof sbToken==="function"&&!sbToken()){ toast("Bitte zuerst als Trainer anmelden","err"); return; }
  document.getElementById("vu-modal")?.remove();
  _vuAuswahl=null; _vuFilter={leitfrage:"",tag:"",ordnung:"",suche:""}; _vuFilterOffen=false;
  const m=document.createElement("div");
  m.id="vu-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Vorlage übernehmen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)vorlageUebernehmenClose(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:520px;width:100%;margin:auto">
    ${mdlHead("vu-modal","🗂️","Vorlage übernehmen","Fertige Einheit für den gewählten Termin übernehmen","#7c3aed")}
    <div id="vu-inhalt"><div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">Lade Vorlagen …</div></div>
  </div>`;
  document.body.appendChild(m);
  await vorlagenLaden();
  _vuPlanDa=await _vuPlanVorhanden(_vuDatum());
  vorlageUebernehmenRender();
}
function _vuDatum(){ return document.getElementById("tp-date")?.value||""; }
async function _vuPlanVorhanden(datum){
  if(!datum)return false;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?datum=eq.${encodeURIComponent(datum)}&select=datum,slots`,{headers:sbAuthHeaders()});
    if(sbCheck401(r)||!r.ok)return false;
    const z=(await r.json())||[];
    return z.length>0&&Array.isArray(z[0].slots)&&z[0].slots.length>0;
  }catch(e){ return false; }
}
function vuFilterSet(feld,wert){
  _vuFilter[feld]=(_vuFilter[feld]===wert)?"":wert;
  _vuAuswahl=null;
  vorlageUebernehmenRender();
}
function vuWaehlen(id){
  _vuAuswahl=(_vuAuswahl===id)?null:id;
  vorlageUebernehmenRender();
}
/* v576: Die Vorlagen-Schlüssel aus der Datei sind Kleinschreibung mit Bindestrich
   („wenig-platz"). Am Bildschirm hat das nichts zu suchen: Der Trainer sucht „wenig Platz",
   nicht einen Datenbankwert. Unbekannte Schlüssel werden trotzdem lesbar – Bindestrich zu
   Leerzeichen, erster Buchstabe groß –, damit ein neuer Tag nicht erst Code braucht. */
const VU_TAG_LABEL={"wenig-platz":"wenig Platz","halle":"Halle","schlechtwetter":"schlechtes Wetter",
  "vor-spieltag":"vor dem Spieltag","nach-spieltag":"nach dem Spieltag","viele-kinder":"viele Kinder",
  "wenig-kinder":"wenig Kinder","ein-trainer":"ein Trainer allein"};
function vuTagLabel(t){
  const k=String(t||"").trim();
  if(VU_TAG_LABEL[k])return VU_TAG_LABEL[k];
  const s=k.replace(/[-_]+/g," ").trim();
  return s?s.charAt(0).toUpperCase()+s.slice(1):k;
}
/* Die Nummer steckt im Namen („L4-8 Drei Felder …"). Als Gruppenkopf steht sie vor der
   Leitfrage, damit die Reihenfolge des Ausbildungskonzepts sichtbar bleibt. */
function vuGruppenKopf(v){
  const m=/^L(\d+)-/.exec(String(v&&v.name||""));
  const frage=String(v&&v.leitfrage||"").trim();
  return (m?`L${m[1]} · `:"")+(frage||"Ohne Leitfrage");
}
function vuSucheSetzen(wert){
  _vuFilter.suche=String(wert||"");
  _vuAuswahl=null;
  vorlageUebernehmenRender({fokus:"vu-suche"});
}
function vuFilterAuf(){
  _vuFilterOffen=!_vuFilterOffen;
  vorlageUebernehmenRender();
}
/* Was gerade gefiltert wird, in einem Satz – sonst müsste der Trainer die Reihen
   aufklappen, nur um zu sehen, warum er acht statt dreißig Einheiten sieht. */
function vuFilterText(){
  const t=[];
  if(_vuFilter.leitfrage)t.push(_vuFilter.leitfrage);
  if(_vuFilter.ordnung)t.push(_vuFilter.ordnung);
  if(_vuFilter.tag)t.push(vuTagLabel(_vuFilter.tag));
  return t.join(" · ");
}
function vuFilterLeeren(){
  _vuFilter={leitfrage:"",tag:"",ordnung:"",suche:_vuFilter.suche||""};
  _vuAuswahl=null;
  vorlageUebernehmenRender();
}
/* v656 · Themen als Kacheln (PO 28.09.: „… dass die Kacheln der einzelnen Themenschwerpunkte
   gut strukturiert sind, ich sie mir dort anschauen kann und über einfache Wege erkenne,
   worum es geht“). Eine Kachel je Leitfrage: Kürzel, Frage, wie viele Einheiten und ihre
   Kurztitel. Dieselbe Kachel steht im Vorlagen-Fenster und im Trainingsblock – ein Thema
   sieht an beiden Orten gleich aus. `wahl` ist der Klick-Aufruf mit dem Index der Frage. */
function vuThemen(){
  const m=new Map();
  (typeof VORLAGEN!=="undefined"?VORLAGEN:[]).forEach(v=>{
    const f=String(v.leitfrage||"").trim(); if(!f)return;
    if(!m.has(f))m.set(f,[]);
    m.get(f).push(v);
  });
  const nr=f=>{ const x=/^L(\d+)-/.exec(String((m.get(f)[0]||{}).name||"")); return x?Number(x[1]):99; };
  return [...m.keys()].sort((a,b)=>nr(a)-nr(b)).map(f=>({frage:f,kuerzel:nr(f)<99?"L"+nr(f):"",
    einheiten:m.get(f).slice().sort((a,b)=>(Number(a.folge_nr)||999)-(Number(b.folge_nr)||999)||String(a.name).localeCompare(String(b.name)))}));
}
/* „L4-1 Passen – den freien Mitspieler finden“ → „den freien Mitspieler finden“ */
function vuKurztitel(name){
  const s=String(name||"").replace(/^L\d+-\d+\s*/,"");
  const t=s.split(/\s+–\s+/);
  return (t.length>1?t.slice(1).join(" – "):s).trim();
}
/* v1041: eine Einheit ohne Folge steht am Ende ihrer Leitfrage. v833: nurFolgen (Blockplanung) – nur Themen mit einer Leitfragen-Folge (folge_nr > 0). Eine Sondereinheit ohne Folge
   steht im Vorlagen-Fenster, als Block-Thema wäre „Block erfassen“ gesperrt. Der Index bleibt der aus vuThemen(). */
function vuThemenKacheln(wahl,aktiv,nurFolgen){
  return `<div class="vu-themen" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px">${vuThemen().map((t,i)=>{
    if(nurFolgen&&!t.einheiten.some(v=>Number(v.folge_nr)>0))return "";
    const an=aktiv===t.frage;
    return `<button type="button" class="vu-thema" onclick="${wahl}(${i})" aria-pressed="${an?"true":"false"}" style="display:block;width:100%;text-align:left;min-height:48px;padding:12px;border:${an?"2px solid var(--blue)":"1.5px solid var(--rand-bedien)"};border-radius:12px;background:${an?"var(--blue-bg)":"var(--surface)"};color:var(--text);font-family:inherit;cursor:pointer">
      <div style="display:flex;gap:8px;align-items:baseline">${t.kuerzel?`<span style="font-size:var(--s-klein);font-weight:900;color:#fff;background:#7c3aed;border-radius:6px;padding:2px 7px">${esc(t.kuerzel)}</span>`:""}
        <span style="font-size:var(--s-klein);color:var(--text2)">${t.einheiten.length} Einheit${t.einheiten.length===1?"":"en"}</span></div>
      <div style="font-size:var(--s-text);font-weight:800;margin-top:6px;line-height:1.35">${an?"✓ ":""}${esc(t.frage)}</div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-top:6px;line-height:1.45">${t.einheiten.map(v=>esc(vuKurztitel(v.name))).join(" · ")}</div>
    </button>`; }).join("")}</div>`;
}
function vuThemaWaehlen(i){
  const t=vuThemen()[i]; if(!t)return;
  _vuFilter.leitfrage=t.frage; _vuAuswahl=null;
  vorlageUebernehmenRender();
}
function vorlageUebernehmenRender(opt){
  const box=document.getElementById("vu-inhalt"); if(!box)return;
  const datum=_vuDatum();
  const tag=(()=>{ if(!datum)return ""; const x=new Date(datum+"T00:00:00"); return isNaN(x)?datum:x.toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"}); })();
  if(!VORLAGEN.length){
    box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text2);line-height:1.55;padding:6px 0">
      Es gibt noch keine Vorlagen. Sie kommen beim nächsten Öffnen der App von selbst.</div>
      <button onclick="vorlageUebernehmenClose()" class="btn" style="width:100%;min-height:48px;margin-top:10px;justify-content:center">Schließen</button>`;
    return;
  }
  const fragen=[...new Set(VORLAGEN.map(v=>String(v.leitfrage||"")).filter(Boolean))];
  const tags=[...new Set(VORLAGEN.flatMap(v=>Array.isArray(v.tags)?v.tags:[]))];
  /* v550: Nur Ordnungen zeigen, die wirklich vorkommen – eine Reihe leerer Kacheln
     verspricht eine Auswahl, hinter der nichts steht. Reihenfolge wie EI_ORDNUNGEN. */
  const ordnungen=EI_ORDNUNGEN.filter(x=>VORLAGEN.some(v=>String(v.ordnung||"")===x));
  /* v878: gewählt = kräftiger blauer Rand + ✓ (aria-pressed) statt Lila-Fläche – Farbe trägt nicht allein */
  const chip=(an,lbl,fn)=>`<button onclick="${fn}" aria-pressed="${an?"true":"false"}" style="min-height:48px;padding:6px 14px;border:${an?"2px solid var(--blue)":"1.5px solid var(--rand-bedien)"};border-radius:24px;font-family:inherit;font-size:var(--s-text);font-weight:${an?"800":"600"};cursor:pointer;background:${an?"var(--blue-bg)":"var(--surface)"};color:var(--text);text-align:left">${an?"✓ ":""}${esc(lbl)}</button>`;
  const treffer=VORLAGEN.filter(_vuPasst);
  const gewaehlt=VORLAGEN.find(v=>String(v.id)===String(_vuAuswahl))||null;
  /* v576: Die Leitfrage steht als Überschrift über ihrer Gruppe, nicht mehr in jeder Karte –
     dreißig Karten wiederholten sechs Sätze fünfmal. Die Karte nennt dafür, was sie von den
     anderen ihrer Gruppe unterscheidet: Dauer, Nettospielzeit, Ordnung, Rahmen. */
  const karte=v=>{
    const an=String(v.id)===String(_vuAuswahl);
    const bl=Array.isArray(v.bloecke)?v.bloecke:[];
    const summe=bl.reduce((a,b)=>a+(Number(b.dauer)||0),0);
    const meta=[`${bl.length} Blöcke`,`${summe} Min.`];
    if(v.netto_spielform_min)meta.push(`${Number(v.netto_spielform_min)} Min. Spielform`);
    const marken=[];
    if(v.ordnung)marken.push(esc(v.ordnung));
    (Array.isArray(v.tags)?v.tags:[]).forEach(t=>marken.push(esc(vuTagLabel(t))));
    return `<button onclick="vuWaehlen('${esc(String(v.id))}')" aria-pressed="${an?"true":"false"}" style="display:block;width:100%;text-align:left;min-height:48px;padding:10px 12px;margin-bottom:6px;border:${an?"2px solid var(--blue)":"1.5px solid var(--rand-bedien)"};border-radius:12px;background:${an?"var(--blue-bg)":"var(--surface)"};color:var(--text);font-family:inherit;cursor:pointer">
      <div style="font-size:var(--s-text);font-weight:800">${an?"✓ ":""}${esc(v.name)}</div>
      ${v.ziel_kinder?`<div style="font-size:var(--s-klein);color:var(--text);margin-top:4px;line-height:1.45">⚽ ${esc(v.ziel_kinder)}</div>`:""}
      <div style="font-size:var(--s-klein);color:var(--text3);margin-top:3px">${meta.join(" · ")}</div>
      ${marken.length?`<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:5px">${marken.map(x=>`<span style="font-size:var(--s-klein);color:var(--text2);background:var(--surface2);border-radius:6px;padding:2px 7px">${x}</span>`).join("")}</div>`:""}
    </button>`;
  };
  /* Nach Leitfrage gruppiert, in der Reihenfolge der Vorlagen (die kommen sortiert). */
  const gruppen=[];
  treffer.forEach(v=>{
    const kopf=vuGruppenKopf(v);
    const g=gruppen.find(x=>x.kopf===kopf);
    if(g)g.items.push(v); else gruppen.push({kopf,items:[v]});
  });
  /* Keine Versalien: Die Leitfragen sind ganze Fragesätze, und in Großbuchstaben liest sie
     niemand zu Ende. Das Kürzel trägt die Farbe, die Frage bleibt normal gesetzt. */
  /* v835: Die Vorschau klappt direkt unter der gewählten Karte auf (vorher unter der ganzen
     Liste – bei 39 Vorlagen hieß das: wählen, weit scrollen, bestätigen). Als Funktion, weil
     `vorschau` erst weiter unten steht. */
  const listeHtml=()=>gruppen.map(g=>{
    const t=/^(L\d+) · (.*)$/.exec(g.kopf);
    const kopf=t?`<span style="color:#7c3aed;font-weight:900">${esc(t[1])}</span> <span style="font-weight:700">${esc(t[2])}</span>`:`<span style="font-weight:700">${esc(g.kopf)}</span>`;
    return `<div style="font-size:var(--s-klein);color:var(--text2);margin:12px 2px 6px;line-height:1.4">${kopf}</div>${g.items.map(v=>karte(v)+(String(v.id)===String(_vuAuswahl)?vorschau(v):"")).join("")}`;
  }).join("");
  const vorschau=v=>{
    const bl=Array.isArray(v.bloecke)?v.bloecke:[];
    let mainNr=0;
    const zeile=b=>{ if(b.typ==="main"||b.typ==="spielform")mainNr++;
      return `<div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--surface2)">
        <span style="font-size:var(--s-klein);font-weight:800;color:#fff;background:${_eiFarbe(b.typ,mainNr)};border-radius:6px;padding:3px 7px;white-space:nowrap">${Number(b.dauer)} Min.</span>
        <span style="min-width:0"><b style="font-size:var(--s-text)">${esc(b.label)}</b>
          <span style="display:block;font-size:var(--s-klein);color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_evBlockText(b)}</span></span>
      </div>`; };
    const sk=v.skalierung&&typeof v.skalierung==="object"?v.skalierung:{};
    const skZeilen=_evSkalierungSchluessel(sk).map(k=>`<div><b>${k} Kinder:</b> ${esc(String(sk[k]))}</div>`).join("");
    return `<div id="vu-vorschau" style="border:1.5px solid #7c3aed;border-radius:12px;padding:12px;margin:0 0 10px">
      <div style="font-size:var(--s-text);font-weight:800">${esc(v.name)}</div>
      <div style="font-size:var(--s-klein);color:var(--text2);margin-bottom:8px">${esc(v.leitfrage||"")}${tag?" · "+esc(tag):" · kein Termin gewählt"}</div>
      ${v.ziel_kinder?`<div style="font-size:var(--s-text);background:var(--surface2);border-radius:10px;padding:8px 10px;margin-bottom:8px;line-height:1.45"><b>⚽ Für die Kinder:</b> ${esc(v.ziel_kinder)}</div>`:""}
      ${bl.map(zeile).join("")}
      ${bl.some(b=>b.typ==="abschluss")||vuOhneTurnier(v)?"":`<div style="font-size:var(--s-klein);color:var(--text2);padding:5px 0;border-bottom:1px solid var(--surface2)">🏆 <b>+ Abschlussturnier ${VU_TURNIER_MIN} Min.</b> – der letzte Spielblock gibt die Zeit ab</div>`}
      ${skZeilen?`<div style="font-size:var(--s-klein);color:var(--text2);line-height:1.6;margin-top:8px">📐 ${skZeilen}</div>`:""}
      ${v.beobachtung?`<div style="font-size:var(--s-klein);color:var(--text2);line-height:1.5;margin-top:8px">👀 ${esc(v.beobachtung)}</div>`:""}
      ${(function(){
        /* Paket B, Abnahme 5: Reichen die Felder nicht für die geplanten Stationen, wird
           das hier gesagt – vor dem Übernehmen, nicht hinterher.
           v570: Wie viele Felder es am Termin gibt, folgt nicht mehr allein den angehakten
           Feldtrainern, sondern dem Bedarf aus Stationen und KINDERZAHL (`tgBedarf`).
           Sonst warnte die Vorschau vor einer entfallenden Station, die beim Übernehmen
           längst ein Feld bekommt – 13 Kinder tragen drei Felder, auch bei zwei Trainern. */
        const stMax=(Array.isArray(v.bloecke)?v.bloecke:[]).reduce((m,b)=>Math.max(m,_evFelderBedarf(b)),0);
        const felder=(typeof tgBedarf==="function")?tgBedarf(undefined,stMax)
          :((typeof tpGetTrainerCount==="function")?tpGetTrainerCount():0);
        const h=_evStationenHinweis(v,felder);
        return h?`<div style="background:var(--surface2);border:var(--border-s);border-radius:10px;padding:9px 11px;margin-top:10px;font-size:var(--s-text);color:var(--text2);line-height:1.5">ℹ️ ${esc(h)}</div>`:"";
      })()}
      <div style="font-size:var(--s-klein);color:var(--text3);margin-top:8px">Kinder und Torhüter werden nicht zugeteilt – das bleibt im Trainingsplan.</div>
      ${_vuPlanDa?`<div style="background:var(--amber-bg);border:1px solid var(--amber);border-radius:10px;padding:9px 11px;margin-top:10px;font-size:var(--s-text);color:var(--amber);line-height:1.5">
        ⚠️ Für diesen Termin steht schon ein Plan. <b>Er wird vollständig ersetzt</b> – Blöcke und Übungen.</div>`:""}
    </div>`;
  };
  const aktiv=!!(_vuFilter.leitfrage||_vuFilter.tag||_vuFilter.ordnung);
  const themenStart=!aktiv&&!String(_vuFilter.suche||"").trim()&&vuThemen().length>1;
  const filterText=vuFilterText();
  box.innerHTML=`
    ${datum?"":`<div style="background:var(--red-bg);border:1px solid var(--red);border-radius:10px;padding:9px 11px;margin-bottom:8px;font-size:var(--s-text);color:var(--red)">Bitte oben zuerst einen Termin wählen.</div>`}
    <input id="vu-suche" type="text" value="${esc(_vuFilter.suche||"")}" placeholder="Suchen – Name oder Leitfrage" aria-label="Vorlagen durchsuchen"
      oninput="clearTimeout(window._vuDeb);window._vuDeb=setTimeout(()=>vuSucheSetzen(this.value),160)"
      style="width:100%;box-sizing:border-box;min-height:48px;padding:10px 12px;border:1px solid var(--rand-bedien);border-radius:10px;font-family:inherit;font-size:var(--s-karte);background:var(--surface2);color:var(--text)">
    <button class="btn btn-zeile" onclick="vuFilterAuf()" aria-expanded="${_vuFilterOffen?"true":"false"}" style="margin-top:6px;gap:8px;font-size:var(--s-text)">
      <span>🔎</span>
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${aktiv?`<b>${esc(filterText)}</b>`:"Filtern nach Leitfrage, Ordnung, Rahmen"}</span>
      <span style="color:var(--text3)">${_vuFilterOffen?"▲":"▼"}</span>
    </button>
    ${_vuFilterOffen?`<div style="border:1px solid var(--rand-bedien);border-top:none;border-radius:0 0 10px 10px;padding:10px;margin-bottom:6px">
      <div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text2);margin:0 2px 5px">Leitfrage${typeof infoTipp==="function"?infoTipp("Leitfrage",INFO_LEITFRAGE):""}</div>
      <div style="display:flex;gap:6px;flex-direction:column;margin-bottom:9px">${fragen.map(f=>chip(_vuFilter.leitfrage===f,f,`vuFilterSet('leitfrage','${esc(f).replace(/'/g,"&#39;")}')`)).join("")}</div>
      ${ordnungen.length?`<div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text2);margin:2px 2px 5px">Wie sie stehen</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:9px">${ordnungen.map(x=>chip(_vuFilter.ordnung===x,x,`vuFilterSet('ordnung','${esc(x).replace(/'/g,"&#39;")}')`)).join("")}</div>`:""}
      ${tags.length?`<div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text2);margin:2px 2px 5px">Passt wenn …</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${tags.map(t=>chip(_vuFilter.tag===t,vuTagLabel(t),`vuFilterSet('tag','${esc(t)}')`)).join("")}</div>`:""}
      ${aktiv?`<button onclick="vuFilterLeeren()" class="btn btn-sm" style="width:100%;min-height:44px;margin-top:10px;justify-content:center">↩ Filter aufheben</button>`:""}
    </div>`:""}
    <div style="font-size:var(--s-klein);color:var(--text3);margin:8px 2px 0">${treffer.length===VORLAGEN.length?`${VORLAGEN.length} Vorlagen`:`${treffer.length} von ${VORLAGEN.length} Vorlagen`}</div>
    ${themenStart?`<div style="font-size:var(--s-klein);color:var(--text2);margin:10px 2px 6px">Thema wählen – oder oben suchen</div>${vuThemenKacheln("vuThemaWaehlen","")}`
      :_vuFilter.leitfrage&&!_vuFilter.tag&&!_vuFilter.ordnung&&!_vuFilter.suche?`<button type="button" onclick="vuFilterSet('leitfrage',_vuFilter.leitfrage)" class="btn btn-sm" style="min-height:44px;margin-top:10px">← Alle Themen</button>`:""}
    ${themenStart?"":treffer.length?listeHtml():`<div style="font-size:var(--s-text);color:var(--text2);padding:10px 0">Keine Vorlage passt dazu.${(aktiv||_vuFilter.suche)?` <button onclick="vuFilterLeeren();vuSucheSetzen('')" class="btn btn-sm" style="min-height:44px;margin-top:8px">↩ Alle zeigen</button>`:""}</div>`}
    ${gewaehlt&&(themenStart||!treffer.includes(gewaehlt))?vorschau(gewaehlt):""}
    <div id="vu-fuss" style="position:sticky;bottom:-16px;z-index:2;background:var(--surface);margin:12px -4px 0;padding:8px 4px 24px;border-top:1px solid var(--surface2)">
      ${gewaehlt?`<div style="font-size:var(--s-klein);color:var(--text2);margin:0 2px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Gewählt: <b>${esc(gewaehlt.name)}</b>${_vuPlanDa?" · ersetzt den Plan des Termins":""}</div>`:""}
      <button id="vu-haupt" onclick="vorlageUebernehmenSetzen()" class="btn btn-p" style="width:100%;min-height:56px;justify-content:center;font-size:var(--s-karte)"${(!gewaehlt||!datum)?" disabled":""}><i class="ti ti-calendar-plus"></i>${_vuPlanDa?"Plan ersetzen":(datum?"Für "+new Date(String(datum).slice(0,10)+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"2-digit"})+" übernehmen":"Übernehmen")}</button>
    </div>
    <button onclick="vorlageUebernehmenClose()" class="btn" style="width:100%;min-height:48px;margin-top:4px;justify-content:center">Abbrechen</button>`;
  /* Nach dem Neuzeichnen zurück ins Suchfeld – sonst verlöre jeder Tastendruck den Fokus. */
  if(opt&&opt.fokus==="vu-suche"){
    const el=document.getElementById("vu-suche");
    if(el){ const p=el.value.length; el.focus(); try{el.setSelectionRange(p,p);}catch(e){} }
  }
}

/* v656 (PO 28.09.): Jede Einheit endet mit einem kleinen Turnier, rund zehn Minuten. Bringt
   die Vorlage keinen Abschluss mit, gibt der letzte Spielblock zehn Minuten ab – die Einheit
   wird dadurch nicht länger. Der Block behält mindestens zehn Minuten; reicht das nicht,
   wird das Turnier kürzer statt der Block zu klein. */
const VU_TURNIER_MIN=10;
/* v863 (Bestandsaufnahme 1.12): Kein zweites Turnier und keine gebrochene Lehrgangsform.
   L4-5 endet im letzten Spielblock schon mit „Abschlussturnier drei Runden zu 4 Min“ – die App hängte
   ein zweites an und nahm dem Block zehn Minuten. L4-2 ist eine Lehrgangsform 15:30:15:30; der
   30-Minuten-Spielblock ist dort der Abschluss (Charles 18.11.: „Lehrgangsform bleibt“). */
/* v1043 (Charles 18.12.: „nur noch ein Block … auch kein Abschlussspiel mehr“): Eine Vorlage mit einem Spiel für alle (ein_feld)
   endet in diesem Spiel – kein angehängtes Turnier. */
function vuOhneTurnier(v){ return !!v&&Array.isArray(v.bloecke)&&v.bloecke.some(b=>b&&b.ein_feld===true); }
function vuAbschlussturnierSichern(slots,vorlage){
  if(!Array.isArray(slots)||slots.some(s=>s&&s.typ==="abschluss"))return false;
  if(vuOhneTurnier(vorlage))return false;
  if(slots.some(s=>s&&/turnier/i.test(String(s.label||""))))return false;
  if(vorlage&&/lehrgangsform/i.test(String(vorlage.name||"")))return false;
  let k=-1;
  slots.forEach((s,i)=>{ if(s&&(s.typ==="main"||s.typ==="spielform")&&s.parallelZu==null)k=i; });
  if(k<0)return false;
  const vorher=Number(slots[k].dauer)||0;
  const ab=Math.max(0,Math.min(VU_TURNIER_MIN,vorher-10));
  if(ab<5)return false;
  slots[k].dauer=vorher-ab;
  slots.push({label:"Abschlussturnier",dauer:ab,farbe:EI_FARBEN.abschluss,typ:"abschluss"});
  return true;
}

/* Setzt Phasen und Übungszuordnung für das Datum – dieselben Strukturen und
   dieselbe Kopfzeile wie tpPlanSave() und der Einheiten-Import. `kopf` wird bewusst
   NICHT geschrieben: eine Vorlage hat keinen Schwerpunkt für diesen einen Tag. */
/* v657: Aus einer Vorlage Phasen und Übungszuordnung bauen – ohne Datum, ohne Schreiben.
   Genutzt von „Vorlage übernehmen“ (ein Termin) und von der Blockplanung (alle Trainings
   eines Blocks auf einmal). Rückgabe {slots, plan, fehlend}; fehlend nennt eine Übung, die
   es nicht mehr gibt – dann wird nichts geschrieben. */
/* v1043: Takt für den versetzten Wechsel – der größte aus TP_ROLL_TAKT, mit dem alle Kinder in der Blockzeit durchkommen
   ((Kinder+n−1)×T ≤ Dauer). Ohne Kinderzahl rechnet sie mit 12. */
function vuVersetztTakt(kinder,n,dauer){
  const takte=(typeof TP_ROLL_TAKT!=="undefined")?TP_ROLL_TAKT:[3,4,5,6,7,8,10];
  const k=Number.isFinite(kinder)&&kinder>0?kinder:12, nn=Math.max(1,Number(n)||1), d=Number(dauer)||0;
  const passt=takte.filter(t=>(k+nn-1)*t<=d);
  return passt.length?Math.max(...passt):Math.min(...takte);
}
function vuPlanAusVorlage(v,opt){
  /* v1041: opt.kinder = Kinder am Termin (sofern bekannt). Ein Individual-Block mit ab_anzahl entfällt darunter. */
  const kinder=(opt&&Number.isFinite(opt.kinder))?opt.kinder:null;
  const bl=(Array.isArray(v.bloecke)?v.bloecke:[]).filter(b=>!(b&&b.typ==="individual"&&Number.isInteger(b.ab_anzahl)&&kinder!=null&&kinder<b.ab_anzahl));
  let mainNr=0;
  const slots=[], plan=[];
  /* v571: Hauptteil 2 und 3 verweisen auf Hauptteil 1 („Regeln wie in Hauptteil 1") und
     tragen die Feldtexte nicht noch einmal. Der zuletzt gesehene Satz gilt weiter, solange
     die Zahl der Felder dieselbe ist. */
  let letzteTexte=null;
  let fehlend=null;
  for(const b of bl){
    if(b.typ==="main"||b.typ==="spielform")mainNr++;
    const label=String(b.label||"").trim();
    const eigen=slots.length;
    const st=(Array.isArray(b.stationen)&&b.stationen.length)?b.stationen:null;
    /* v570: Der Block merkt sich, wie viele FELDER seine Stationsliste braucht (die
       tw-Station ist keines, sie wird ein paralleler Torwart-Block). Ohne diese Zahl wüsste
       der Trainingsplan nach dem Übernehmen nicht mehr, dass drei Felder gemeint sind – die
       dritte Station verschwand still, sobald weniger Gruppen da waren. Erst ab zwei
       gespeichert, damit die Slots nicht unnötig wachsen. */
    const feldStationen=st?st.filter(x=>(x||{}).rolle!=="tw").length:0;
    /* v571: Was an welchem Feld gilt, steht im Label hinter „|" – und gehört an die
       Station, nicht in eine Zeile über alle drei. Gespeichert wird es mit dem ÜBUNGSNAMEN
       daneben, damit der Text mit der Übung verschwindet, wenn der Trainer sie tauscht. */
    const feldNamen=st?st.filter(x=>(x||{}).rolle!=="tw").map(x=>String((x||{}).uebung_name||"").trim()):[];
    let texte=(typeof tpLabelFeldTexte==="function")?tpLabelFeldTexte(label):null;
    if(!texte&&letzteTexte&&letzteTexte.length===feldNamen.length)texte=letzteTexte;
    if(texte&&texte.length===feldNamen.length)letzteTexte=texte;
    const felder=(texte&&feldNamen.length>1&&texte.length===feldNamen.length&&feldNamen.every(Boolean))
      ? feldNamen.map((u,i)=>({u,t:texte[i]})) : null;
    /* v864 (1.11): Ein eigener Torwart- oder Individual-Block der Vorlage läuft parallel zum letzten Hauptteil DAVOR –
       wie ein von Hand angelegter (tpDoAddSlot). Vorher hängte ihn die Zeitleiste an den ersten Hauptteil: bei L3-1
       stand das Torwarttraining neben „Stufe 1 – frei“ statt neben Stufe 3. */
    let parallel=null;
    if(typeof tpKannParallel==="function"&&tpKannParallel(b.typ)&&typeof tpIstHauptteil==="function"){ slots.forEach((x,i)=>{ if(x&&tpIstHauptteil(x.typ)&&x.parallelZu==null)parallel=i; }); }
    /* v1041: „Alle rollierend“ aus der Vorlage – n fest oder aus den Kindern, die nicht im Spiel sind */
    const ro=(b.typ==="individual"&&b.rolliert&&typeof b.rolliert==="object")?b.rolliert:null;
    const roN=ro?(ro.n!=null?Number(ro.n):(kinder!=null&&Number.isInteger(ro.im_spiel)?Math.max(1,Math.min(4,kinder-ro.im_spiel)):2)):null;
    /* v1043 (Charles 18.12.): versetzt wechseln – alle T Minuten geht ein Kind ans Individualfeld, das Kind, das schon roN Takte
       dort ist, kehrt zurück. So ist jedes Kind roN×T Minuten dran; alle kommen in (Kinder+roN−1)×T Minuten durch. */
    const roT=ro?(ro.versetzt===true?vuVersetztTakt(kinder,roN,Number(b.dauer)):Number(ro.takt)):null;
    slots.push({label,dauer:Number(b.dauer),farbe:_eiFarbe(b.typ,mainNr),typ:b.typ,...(parallel!=null?{parallelZu:parallel}:{}),...(ro?{rolliert:{n:roN,takt:roT,...(ro.versetzt===true?{versetzt:true}:{})}}:{}),...(b.ein_feld===true?{einFeld:true}:{}),...(b.typ==="warmup"&&feldStationen>1?{folge:Math.min(4,feldStationen)}:{}),...(feldStationen>1?{stationen:feldStationen}:{}),...(felder?{felder}:{})});
    if(st){
      /* Paket B: verschiedene Übungen je Station. Die Reihenfolge der Liste ist die
         Reihenfolge der Felder. Gibt es am Termin weniger Felder als Stationen, fällt
         die überzählige beim Einsetzen weg – angekündigt in der Vorschau, nicht still. */
      let feld=0;
      for(const x of st){
        const un=String((x||{}).uebung_name||"").trim(); if(!un)continue;
        const fi=_eiFormIndex(un);
        if(fi<0){ fehlend=un; break; }
        if((x||{}).rolle==="tw"){
          /* Eine tw-Station ist kein Feld: sie wird ein paralleler Torwart-Block, genau
             wie der, den der Trainer von Hand anlegt. Eigenes Label, damit die Zuordnung
             über das Phasen-Label eindeutig bleibt. */
          const twLabel="Torwart · "+label;
          slots.push({label:twLabel,dauer:Number(b.dauer),farbe:EI_FARBEN.tw,typ:"tw",parallelZu:eigen});
          plan.push({formIdx:fi,formName:tpAllForms()[fi].name,trainer:"Alle",slotLabel:twLabel,station:0,key:`${fi}-tw`});
        }else{
          plan.push({formIdx:fi,formName:tpAllForms()[fi].name,trainer:"Alle",slotLabel:label,station:feld,key:`${fi}-${feld}`});
          feld++;
        }
      }
      if(fehlend)break;
      continue;
    }
    const un=String(b.uebung_name||"").trim();
    if(!un)continue;
    const formIdx=_eiFormIndex(un);
    if(formIdx<0){ fehlend=un; break; }
    /* Paket A: `alleFelder` sagt dem Plan, dass diese eine Übung auf JEDES Feld des
       Blocks gehört – nicht nur auf das erste. Eine Vorlage beschreibt den Block, nicht
       die Station; wie viele Felder es gibt, entscheidet sich erst am Termin aus der
       Zahl der Feldtrainer. Deshalb steht hier die Absicht und nicht das Ergebnis.
       Ein Block mit `stationen` läuft oben durch und kommt hier nie an.

       Sobald der Trainer ein Feld von Hand ändert, speichert tpPlanEntries() den Plan
       Station für Station neu – ohne diese Marke. Ab dann gilt seine Hand (Abnahme 3). */
    plan.push({formIdx,formName:tpAllForms()[formIdx].name,trainer:"Alle",slotLabel:label,alleFelder:true,key:`${formIdx}-Alle`});
  }
  if(!fehlend)vuAbschlussturnierSichern(slots,v);
  return {slots,plan,fehlend};
}
/* v657: Einen fertigen Plan an ein Datum schreiben – derselbe Weg und dieselbe Kopfzeile wie
   bisher. Gibt true/false zurück; Meldungen macht der Aufrufer. */
async function vuPlanSchreiben(datum,slots,plan){
  const von=(typeof trainerMe==="function")?(await trainerMe()||null):null;
  if(typeof tpPlanFremdGeschrieben==="function")tpPlanFremdGeschrieben(datum);   // v895: keine veraltete Automatik danach
  const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?on_conflict=datum`,{method:"POST",
    headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify({datum,plan,slots,gespeichert_von:von,updated_at:new Date().toISOString()})});
  if(typeof sbCheck401==="function"&&sbCheck401(r))return false;
  if(r.ok&&typeof TP_STAND!=="undefined")delete TP_STAND[datum];
  return r.ok;
}

async function vorlageUebernehmenSetzen(){
  const datum=_vuDatum();
  const v=VORLAGEN.find(x=>String(x.id)===String(_vuAuswahl));
  if(!v||!datum)return;
  if(typeof sbToken==="function"&&!sbToken()){ toast("Bitte zuerst als Trainer anmelden","err"); return; }
  const haupt=document.getElementById("vu-haupt");
  if(haupt)haupt.disabled=true;
  /* v1041: erst wissen, wie viele Kinder kommen – ein Individual-Block mit ab_anzahl hängt davon ab */
  let kinderZahl=null;
  try{ if(typeof tpRsvpBereit==="function")await tpRsvpBereit(datum); if(typeof _tgPool==="function")kinderZahl=_tgPool().namen.length; }catch(e){}
  const {slots,plan,fehlend}=vuPlanAusVorlage(v,{kinder:kinderZahl});
  if(fehlend){
    toast(`Die Übung „${fehlend}“ gibt es nicht mehr – nichts geändert`,"err");
    if(haupt)haupt.disabled=false; return;
  }
  try{
    const von=(typeof trainerMe==="function")?(await trainerMe()||null):null;
    /* v895: eine ausstehende oder gerade laufende automatische Speicherung des alten Plans darf nicht
       nach der Vorlage ankommen und sie überschreiben. */
    if(typeof tpPlanFremdGeschrieben==="function")tpPlanFremdGeschrieben(datum);
    const r=await fetch(`${SB_URL}/rest/v1/trainingsplan?on_conflict=datum`,{method:"POST",
      headers:{...sbAuthHeaders(),'Prefer':'resolution=merge-duplicates,return=minimal'},
      /* v542: Auch dieser Weg schreibt den Plan – also trägt er ein, wer es war. Ohne das
         stünde nach einer Übernahme „zuletzt gespeichert" ohne Namen da, und schlimmer:
         der Stand-Abgleich in tpPlanSave hielte die eigene Übernahme für die Änderung
         eines anderen und blockierte beim nächsten Tippen. Den gemerkten Stand danach
         verwerfen: tpPlanRestore liest ihn gleich neu. */
      body:JSON.stringify({datum,plan,slots,gespeichert_von:von,updated_at:new Date().toISOString()})});
    if(sbCheck401(r)){ if(haupt)haupt.disabled=false; return; }
    if(!r.ok){ toast(`Nicht gespeichert – Server antwortet ${r.status}`,"err"); if(haupt)haupt.disabled=false; return; }
    if(typeof TP_STAND!=="undefined")delete TP_STAND[datum];
  }catch(e){ toast("Kein Netz – Vorlage nicht übernommen","err"); if(haupt)haupt.disabled=false; return; }
  vorlageUebernehmenClose();
  /* v570 (PO 18.09.): Die Einheit bringt ihren Feldbedarf mit – die Gruppen müssen mitziehen,
     sonst fällt eine Station weg, obwohl Kinder dafür da sind. Reicht die vorhandene Zahl
     nicht, spaltet `tgErweitern` eine Gruppe ab: die bestehenden behalten Kinder, Namen und
     Trainer. Steht noch gar keine Aufteilung, entsteht sie hier. Mehr Gruppen, als die
     Kinderzahl trägt, entstehen nie – das deckelt `tgBedarf` (mindestens vier je Gruppe).
     Weniger wird nie gemacht: eine bestehende Aufteilung schrumpft nur auf ausdrücklichen
     Wunsch im Gruppen-Fenster. */
  let gruppenText="";
  try{
    const maxSt=slots.reduce((m,s)=>Math.max(m,Number(s.stationen)||0),0);
    /* v577: Erst wissen, wer zugesagt hat. Läuft das Laden der Rückmeldungen noch, rechnete
       `tgBedarf` mit dem ganzen Kader und bildete eine Gruppe zu viel – je nachdem, wie
       schnell das Netz war. */
    if(typeof tpRsvpBereit==="function")await tpRsvpBereit(datum);
    if(typeof tgSync==="function")await tgSync();      // erst den Server-Stand der Gruppen
    const bedarf=(typeof tgBedarf==="function")?tgBedarf(undefined,maxSt):0;
    const tg=(typeof tgFor==="function")?tgFor():null;
    const jetzt=(tg&&Array.isArray(tg.gruppen))?tg.gruppen.length:0;
    if(bedarf>jetzt&&!(Array.isArray(v.bloecke)&&v.bloecke.some(b=>b&&b.ein_feld===true))){   // v1041: ein Spiel für alle – keine Gruppen abspalten
      if(jetzt&&typeof tgErweitern==="function")tgErweitern(bedarf);
      else if(typeof tgBilden==="function")tgBilden(bedarf);
      gruppenText=` · ${bedarf} Gruppen`;
    }
  }catch(e){}
  toast(`🗂️ „${v.name}“ übernommen ✓ ${slots.length} ${slots.length===1?"Block":"Blöcke"}${gruppenText}`);
  if(typeof tpPlanRestore==="function")await tpPlanRestore(datum);
  /* v713 (PO 01.10.): Nennt die Vorlage eine Übung für alle Felder, spielten bei zwei oder drei
     Trainern alle Gruppen dasselbe. „Training füllen“ gibt jedem weiteren Feld eine eigene
     Übung passend zu Gruppengröße und Thema – Feld 1 und eigene Stationen der Vorlage bleiben. */
  /* v1041: Ein Block mit ein_feld (ein Spiel für alle, z. B. 4+1 gegen 4+1) bekommt kein zweites Feld – der zweite
     Trainer gehört dann an den Individual-Block. */
  const einFeld=(Array.isArray(v.bloecke)?v.bloecke:[]).some(b=>b&&b.ein_feld===true);
  if(!einFeld&&typeof tpGenerate==="function"&&typeof tpGetTrainerCount==="function"&&tpGetTrainerCount()>=2)await tpGenerate();
  /* v959: montags der Torwart-Block (Welle 1, geprüft) – die Vorlage kennt ihn nicht */
  try{ if(typeof tpTorwartMontag==="function"&&await tpTorwartMontag(datum)&&typeof tpGeaendert==="function")tpGeaendert({speichern:"verzoegert"}); }catch(e){}
}

/* ═══════════════════════════════════════════════════════════════════════════
   v540 – VORLAGEN ANSEHEN

   Bis hierher konnte man eine Vorlage nur SEHEN, indem man sie übernahm – die
   Vorschau steckte im Dialog „Vorlage übernehmen", der an einem Termin hängt.
   Wer nur nachschlagen wollte, welche Einheiten es gibt und was drinsteht,
   musste also so tun, als wolle er planen.

   Diese Ansicht liest nur. Sie schreibt nichts, braucht keinen Termin und hat
   bewusst KEINEN Übernehmen-Knopf: eingesetzt wird eine Vorlage dort, wo der
   Termin steht – im Trainingsplan. Zwei Wege in dieselbe Handlung wären zwei
   Wahrheiten darüber, welcher Termin gemeint ist.

   Gegliedert wird nach LEITFRAGE, nicht nach Name: so ist die Sammlung
   gedacht („Wie behalte ich den Ball, wenn einer kommt?" → Folge 1 bis 4).
   Die Blockdarstellung ist dieselbe wie in der Vorschau (_evBlockText), damit
   beide Orte nicht auseinanderlaufen.
   ═══════════════════════════════════════════════════════════════════════════ */
let _vaOffen=null;      // aufgeklappte Vorlage (id)
let _vaFrage="";        // Filter auf eine Leitfrage
async function vorlagenAnsichtOpen(){
  if(typeof sbToken==="function"&&!sbToken()){ toast("Bitte zuerst als Trainer anmelden","err"); return; }
  document.getElementById("va-modal")?.remove();
  _vaOffen=null; _vaFrage="";
  const m=document.createElement("div");
  m.id="va-modal";
  m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Vorlagen ansehen");
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10002;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto";
  m.onclick=e=>{ if(e.target===m)vorlagenAnsichtClose(); };
  m.innerHTML=`<div style="background:var(--surface);color:var(--text);border-radius:16px;padding:16px;max-width:520px;width:100%;margin:auto">
    ${mdlHead("va-modal","🗂️","Vorlagen","Fertige Einheiten zum Nachschlagen – ohne Datum und ohne Kinder","#7c3aed")}
    <div id="va-inhalt"><div style="font-size:var(--s-text);color:var(--text2);padding:8px 0">Lade Vorlagen …</div></div>
  </div>`;
  document.body.appendChild(m);
  await vorlagenLaden();
  vorlagenAnsichtRender();
}
function vorlagenAnsichtClose(){ document.getElementById("va-modal")?.remove(); _vaOffen=null; }
function vaFrageSet(f){ _vaFrage=(_vaFrage===f)?"":f; _vaOffen=null; vorlagenAnsichtRender(); }
function vaToggle(id){ _vaOffen=(String(_vaOffen)===String(id))?null:id; vorlagenAnsichtRender(); }
/* Der Steckbrief einer Vorlage: alles, was in der Datenbank steht, in Lesefassung.
   Dieselbe Blockzeile wie die Vorschau des Übernehmen-Dialogs. */
function _vaSteckbrief(v){
  const bl=Array.isArray(v.bloecke)?v.bloecke:[];
  let mainNr=0;
  const zeile=b=>{ if(b.typ==="main"||b.typ==="spielform")mainNr++;
    return `<div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:start;padding:5px 0;border-bottom:1px solid var(--surface2)">
      <span style="font-size:var(--s-klein);font-weight:800;color:#fff;background:${_eiFarbe(b.typ,mainNr)};border-radius:6px;padding:3px 7px;white-space:nowrap">${Number(b.dauer)} Min.</span>
      <span style="min-width:0"><b style="font-size:var(--s-text)">${esc(b.label)}</b>
        <span style="display:block;font-size:var(--s-klein);color:var(--text2);line-height:1.5">${_evBlockText(b)}</span></span>
    </div>`; };
  const sk=(v.skalierung&&typeof v.skalierung==="object")?v.skalierung:{};
  const skZeilen=_evSkalierungSchluessel(sk).map(k=>`<div><b>${k} Kinder:</b> ${esc(String(sk[k]))}</div>`).join("");
  return `<div style="padding:2px 0 10px">
    ${bl.map(zeile).join("")||'<div style="font-size:var(--s-text);color:var(--text3);padding:6px 0">Diese Vorlage hat keine Blöcke.</div>'}
    ${skZeilen?`<div style="font-size:var(--s-klein);color:var(--text2);line-height:1.6;margin-top:8px">📐 <b>Skalierung</b><br>${skZeilen}</div>`:""}
    ${v.beobachtung?`<div style="font-size:var(--s-klein);color:var(--text2);line-height:1.5;margin-top:8px">👀 <b>Beobachtungsfrage:</b> ${esc(v.beobachtung)}</div>`:""}
    <div style="font-size:var(--s-klein);color:var(--text3);margin-top:8px">Einsetzen kannst du sie im Trainingsplan über „Vorlage übernehmen" – dort steht der Termin.</div>
  </div>`;
}
/* v904 (Charles 20.11.): keine vorangestellte Folgenummer mehr („6. L5-9 …“). Seit der Neuordnung vom 19.11. passen
   Nummer und Kürzel nicht mehr zusammen; die Liste steht in der beschlossenen Folge, angezeigt wird nur der Name mit Kürzel. */
function vorlagenAnsichtRender(){
  const box=document.getElementById("va-inhalt"); if(!box)return;
  const alle=(typeof VORLAGEN!=="undefined"?VORLAGEN:[]);
  /* Leerer Zustand mit dem Weg dorthin, wo Vorlagen herkommen (cockpit-ui: ein Satz
     plus die passende Aktion). Seit v539 ist das die Datei im Repo, kein Knopf mehr. */
  if(!alle.length){
    box.innerHTML=`<div style="font-size:var(--s-text);color:var(--text3);line-height:1.6;padding:6px 0">
      Noch keine Vorlage hinterlegt. Vorlagen kommen aus <b>uebungen/vorlagen.json</b> im Repo und werden beim Öffnen der App abgeglichen.</div>`;
    return;
  }
  const fragen=[...new Set(alle.map(v=>String(v.leitfrage||"")).filter(Boolean))].sort();
  const liste=_vaFrage?alle.filter(v=>String(v.leitfrage||"")===_vaFrage):alle;
  /* Nach Leitfrage gruppiert, innerhalb der Gruppe nach Folge-Nr: so ist die Sammlung
     gedacht – eine Frage, dazu die Folge von Einheiten, die sie beantworten. */
  const gruppen=[];
  liste.slice().sort((a,b)=>String(a.leitfrage||"").localeCompare(String(b.leitfrage||""))||((a.folge_nr||0)-(b.folge_nr||0)))
    .forEach(v=>{ const f=String(v.leitfrage||"ohne Leitfrage");
      const g=gruppen.find(x=>x.f===f); if(g)g.rows.push(v); else gruppen.push({f,rows:[v]}); });
  /* v878: gewählt = kräftiger blauer Rand + ✓ (aria-pressed) statt Lila-Fläche */
  const chip=(an,txt,fn)=>`<button onclick="${fn}" aria-pressed="${an}" style="min-height:48px;text-align:left;border:${an?"2px solid var(--blue)":"1px solid var(--rand-bedien)"};${an?"background:var(--blue-bg);":"background:var(--surface2);"}color:var(--text);border-radius:10px;padding:9px 11px;font-family:inherit;font-size:var(--s-text);font-weight:${an?800:700};cursor:pointer">${an?"✓ ":""}${esc(txt)}</button>`;
  const karte=v=>{
    const bl=Array.isArray(v.bloecke)?v.bloecke:[];
    const summe=bl.reduce((a,b)=>a+(Number(b.dauer)||0),0);
    const auf=String(_vaOffen)===String(v.id);
    return `<div style="border:var(--border-s);border-radius:12px;margin-bottom:8px;background:var(--surface)">
      <button onclick="vaToggle('${String(v.id).replace(/'/g,"")}')" aria-expanded="${auf}" style="width:100%;min-height:48px;text-align:left;border:none;background:transparent;color:var(--text);font-family:inherit;cursor:pointer;padding:10px 12px">
        <span style="display:block;font-size:var(--s-text);font-weight:800">${esc(v.name)}</span>
        <span style="display:block;font-size:var(--s-klein);color:var(--text3);margin-top:3px">${bl.length} ${bl.length===1?"Block":"Blöcke"} · ${summe} Min.${v.netto_spielform_min?` · ${Number(v.netto_spielform_min)} Min. Spielform`:""}${v.ordnung?" · "+esc(v.ordnung):""}${(Array.isArray(v.tags)&&v.tags.length)?" · "+v.tags.map(esc).join(", "):""}</span>
        <span style="display:block;font-size:var(--s-klein);color:var(--text2);margin-top:3px">${auf?"▾ zugeklappt anzeigen":"▸ Blöcke anzeigen"}</span>
      </button>
      ${auf?`<div style="padding:0 12px">${_vaSteckbrief(v)}</div>`:""}
    </div>`;
  };
  box.innerHTML=`
    <div style="font-size:var(--s-klein);color:var(--text2);line-height:1.5;margin-bottom:9px">${alle.length} ${alle.length===1?"Vorlage":"Vorlagen"} in der Sammlung. Diese Ansicht liest nur – geändert wird hier nichts.</div>
    ${fragen.length>1?`<div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text2);margin:2px 2px 5px">Leitfrage</div>
    <div style="display:flex;gap:6px;flex-direction:column;margin-bottom:10px">${fragen.map(f=>chip(_vaFrage===f,f,`vaFrageSet('${esc(f).replace(/'/g,"&#39;")}')`)).join("")}</div>`:""}
    ${gruppen.map(g=>`<div style="font-size:var(--s-klein);text-transform:uppercase;letter-spacing:.5px;color:var(--text2);margin:10px 2px 5px">${esc(g.f)}</div>${g.rows.map(karte).join("")}`).join("")}
    <div style="display:flex;margin-top:10px"><button class="btn btn-sm" style="margin-left:auto;min-height:48px" onclick="vorlagenAnsichtClose()">Schließen</button></div>`;
}

/* ═══════════════════════════════════════════════════════════════════════════
   v512 – BIBLIOTHEKS-ABGLEICH BEIM ÖFFNEN

   Neue Übungen entstehen im Gespräch und werden als Datei ins Repo gelegt. Bis
   v511 musste der Trainer sie von Hand in „Übungen importieren" einfügen – ein
   Schritt, den niemand braucht. Beim Öffnen holt die App jetzt
   `uebungen/bibliothek.json` und legt still an, was neu ist.

   Es ist KEINE zweite Importmaschine: geprüft wird mit `_euPruefung()`,
   geschrieben mit `_euAnlegen()` – dieselben Funktionen wie früher hinter dem Knopf (das Fenster ist seit v872 entfernt).

   ── Zwei Fallen ─────────────────────────────────────────────────────────────
   1. Der Service Worker cached mit `ignoreSearch`; ein `?cb=…` hilft dort NICHT.
      Ohne eine Ausnahme in `sw.js` läse die App dauerhaft eine alte Fassung, ohne
      dass etwas Rotes erschiene. Die Ausnahme steht dort oben bei den anderen.
   2. Ohne Trainer-Sitzung lehnt die RLS den Schreibvorgang ab. Der Abgleich läuft
      deshalb erst nach der Anmeldung – und still: kein Netz, keine Datei, kaputtes
      JSON heißt „nichts tun und beim nächsten Öffnen wieder".
   ═══════════════════════════════════════════════════════════════════════════ */
const BIB_DATEI="uebungen/bibliothek.json";
const BIB_STAND_KEY="adler-bibliothek-stand";
/* v513: Die Vorlagen ziehen mit – dieselbe Datei-Mechanik, eigener Stand. */
const VOR_DATEI="uebungen/vorlagen.json";
const VOR_STAND_KEY="adler-vorlagen-stand";
function _bibStandGelesen(k){ try{ return localStorage.getItem(k||BIB_STAND_KEY)||""; }catch(e){ return ""; } }
function _bibStandMerken(v,k){ try{ localStorage.setItem(k||BIB_STAND_KEY,String(v||"")); }catch(e){} }
/* Eine Datei holen und ihren Stand prüfen. Gibt null zurück, wenn nichts zu tun ist –
   kein Netz, keine Datei, kaputtes JSON oder derselbe Stand wie beim letzten Mal. */
async function _bibHolen(datei,standKey){
  const url=(typeof appRoot==="function"?appRoot():"")+datei;
  let d=null;
  try{
    const r=await fetch(url,{cache:"no-store"});
    if(!r.ok)return null;
    d=await r.json();
  }catch(e){ return null; }
  const stand=String((d&&d.stand)||"");
  if(stand&&stand===_bibStandGelesen(standKey))return null;
  return {d,stand};
}
let _bibLaeuft=false;
async function bibliothekAbgleich(){
  if(_bibLaeuft)return null;
  if(typeof sbToken==="function"&&!sbToken())return null;      // ohne Sitzung: RLS sagt ohnehin nein
  _bibLaeuft=true;                                             // VOR dem Warten – sonst laufen Start und doLogin() beide los
  try{
    /* v585: Erst wissen, was schon da ist. `neu` heißt „steht nicht in CUSTOM_FORMS" –
       solange die Antwort der Datenbank aussteht, ist die Liste leer, und JEDE Übung der
       Bibliothek sähe neu aus. Genau so entstanden am 14. und 15.09. je 24 Dubletten.
       Ist die Antwort ausgeblieben (kein Netz, 5xx), passiert nichts; der nächste Start
       versucht es wieder. */
    if(typeof customFormsGeladen==="function")await customFormsGeladen();
    if(typeof CUSTOM_FORMS_OK!=="undefined"&&!CUSTOM_FORMS_OK)return null;
    let erg=null;
    // ── 1) Übungen ────────────────────────────────────────────────────────────
    const bib=await _bibHolen(BIB_DATEI,BIB_STAND_KEY);
    if(bib){
      const {fehler,daten}=_euPruefung(JSON.stringify(bib.d));
      if(!fehler.length){                                       // kaputte Datei: still, beim nächsten Mal wieder
        const uebungen=daten.uebungen.map(u=>({...u,kat:u.kat==null?"technik":String(u.kat),neu:_eiFormIndex(u.name)<0}));
        const e=await _euAnlegen(uebungen);
        const n=await _euNachziehen(uebungen);                  // v585: Geändertes nachziehen, Bearbeitetes belassen
        /* Den Stand erst merken, wenn wirklich alles durchgelaufen ist – sonst bliebe der
           Rest der Datei für immer liegen. Bricht es ab, versucht es der nächste Start neu
           und überspringt, was schon steht. */
        if(!e.fehler&&!n.fehler&&bib.stand)_bibStandMerken(bib.stand,BIB_STAND_KEY);
        if(typeof toast==="function"){
          const teile=[];
          if(e.angelegt)teile.push(`${e.angelegt} neue Übung${e.angelegt===1?"":"en"}`);
          if(n.aktualisiert)teile.push(`${n.aktualisiert} aktualisiert`);
          if(teile.length)toast("📚 "+teile.join(" · "));
        }
        erg={...e,aktualisiert:n.aktualisiert,belassen:n.belassen,fehler:e.fehler||n.fehler};
      }
    }
    /* ── 2) Vorlagen, IMMER nach den Übungen ────────────────────────────────────
       Eine Vorlage verweist über den Namen auf eine Übung. Liefe sie zuerst, würde
       jede Vorlage abgewiesen, deren Übung im selben Durchgang erst entsteht – und
       ihr Stand wäre trotzdem gemerkt. */
    const vor=await _bibHolen(VOR_DATEI,VOR_STAND_KEY);
    if(vor){
      const {fehler,daten}=_evPruefung(JSON.stringify(vor.d));
      if(!fehler.length){
        await vorlagenLaden();
        const liste=_evAufbereiten(daten);
        const v=await _evAnlegen(liste,vor.stand);
        const s=v.fehler?{aktualisiert:0,fehler:null}:await _evSkalierungNachziehen(liste);   // v650
        if(!v.fehler&&!s.fehler&&vor.stand)_bibStandMerken(vor.stand,VOR_STAND_KEY);
        if(typeof toast==="function"){
          const teile=[];
          if(v.angelegt)teile.push(`${v.angelegt} neue Vorlage${v.angelegt===1?"":"n"}`);
          if(s.aktualisiert)teile.push(`${s.aktualisiert} nachgezogen`);
          if(teile.length)toast("🗂️ "+teile.join(" · "));
        }
        erg=erg?{...erg,vorlagen:v}:{angelegt:0,offen:0,fehler:null,uebersprungen:0,vorlagen:v};
      }
    }
    return erg;
  }finally{ _bibLaeuft=false; }
}
