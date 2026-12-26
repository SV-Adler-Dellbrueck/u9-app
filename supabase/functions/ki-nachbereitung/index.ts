/* Edge Function ki-nachbereitung — Sprachnotiz → Nachbereitung (v627)

   PO (Bildschirmfoto „Einheit bewerten“): „Wenn ich Einheiten nachbewerte, sei es Training,
   Spiele oder Festivals, wäre es gut, dass ich diese auch per Sprachnotiz eingeben kann und
   die KI dann diese Notizen übernimmt und strukturiert.“

   Der Trainer spricht frei („Aufwärmen lief gut, die Kinder hatten Spaß, beim Passspiel
   hat's gehakt …“). Diese Funktion ordnet das Gesagte den Feldern des Bewertungsfensters zu.
   Was nicht gesagt wurde, bleibt null – die KI erfindet keine Bewertung. Gespeichert wird
   hier nichts: der Vorschlag landet im Fenster, der Trainer prüft und speichert selbst.

   Datenschutz: Kindernamen kommen hier nicht an. Der Client ersetzt sie vor dem Senden durch
   „Kind 1“, „Kind 2“ … und übersetzt die Antwort zurück. Geheimnisse (LLM_API_KEY) stehen
   ausschließlich in den Secrets. Tageslimit und Zähler teilt sie mit ki-uebung (ki_usage).

   v679 (Stand der ausgerollten Fassung: Version 7; v791 (art „gedanke“) wartet auf die Ausrollung als Version 8) – Aufträge doku/auftrag-tagebuch-ki-sortieren/:
   · Der Tagebuch-Teil SORTIERT die Worte des Trainers statt sie neu zu schreiben (Ich-Form,
     aha nur wörtlich oder null, höchstens zwei Konsequenzen, höchstens zwei Rückfragen).
   · Dazu To-dos mit Vorschlag für die Zuständigkeit aus den Rollen im Trainerstab – nie zugewiesen.
   · Es gibt keinen zweiten Weg mehr (art „tagebuch“): eine Notiz, ein Aufruf, alles daraus.
   · Ein Termin („fuer“: d2026-09-28 / t123) zählt am Tag einmal ins Limit; Korrekturen nicht.
   · Kein Feld wird mitten im Wort oder Satz gekürzt – wenn überhaupt, am Satzende mit „[gekürzt]“
     (fehlerbild-abgeschnitten.md). */

import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const LIMIT = 20;          // gemeinsam mit ki-uebung, je Trainer und Tag
const JE_TERMIN = 6;       // v679: Auswertungen je Termin und Tag (Korrekturen), zählen einmal ins LIMIT
const MAX_TEXT = 12000;    // etwa fünfzehn Minuten gesprochener Text (v630, vorher 4000)

function j(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

const SYS = `Du bist Assistent eines Kinderfußball-Trainers (U9, SV Adler Dellbrück). Er hat nach einer
Einheit frei gesprochen – eine Sprachnotiz, oft umgangssprachlich, mit Versprechern der
Spracherkennung. Du ordnest das Gesagte den Feldern seines Bewertungsbogens zu.

REGELN
- Nur was gesagt oder eindeutig gemeint ist. Kein Wort dazu → null. Erfinde keine Bewertung,
  auch keine „mittlere“. Lieber ein Feld leer als ein geratenes.
- Skalen: Sterne 1–5 (1 sehr schlecht, 3 okay, 5 hervorragend); Kinder-Sterne 1–3; Stufen
  1–3 (1 schwach, 2 ok, 3 stark). „super/top/richtig gut“ = oben, „ging so/okay“ = Mitte,
  „schlecht/hat nicht geklappt/Chaos“ = unten.
- Übungen und Mannschaften ordnest du über ihre Nummer zu. Nennt er eine Übung ungefähr
  („das Dribbeln“, „das Spiel am Ende“), nimm die passendste – bei echtem Zweifel keine.
- Notizen und Sätze: vollständig und gegliedert, in ganzen Sätzen und in der Sprache des Trainers.
  Alles, was er zu einem Feld gesagt hat, gehört hinein – auch Begründungen, Beispiele und
  Beobachtungen zu einzelnen Kindern. Längere Notizen darfst du in Absätze teilen (\\n). Füllwörter
  und Versprecher weglassen, nichts hinzudichten, keine eigenen Ratschläge ergänzen.
  (v630 PO: „Die Bewertung der Einheiten können durchaus einen größeren Umfang haben … das ist
  auch gewünscht so, weil wir das nachher alles in einem Trainer-Tagebuch festhalten wollen.“)
- Kinder heißen im Text „Kind 1“, „Kind 2“ … Übernimm genau diese Bezeichnung.
- Satzzeichen der Spracherkennung sind unzuverlässig: ein Punkt steht oft nur an einer Denkpause
  mitten im Satz. Lies über solche Punkte hinweg und setze eigene, richtige Sätze. (v638)
- Widerspricht sich der Trainer, gilt das zuletzt Gesagte. Eine Zeile „Korrektur: …“ ist eine
  Nachbesserung zu deiner vorigen Auswertung und hat Vorrang vor allem davor. (v638)
- Antworte AUSSCHLIESSLICH mit einem JSON-Objekt in der verlangten Form.`;

/* v791 · Gedanke ohne Termin (Charles 06.11.: „alles bauen“). Ein frei gesprochener Gedanke wird wie eine
   Nachbereitung SORTIERT, nicht umgeschrieben – nur der Tagebuch-Teil, keine Bewertung. Die Regeln stehen in
   FORM_TAGEBUCH und gelten unverändert; Aha und Konsequenz entstehen nur, wenn er sie selbst gesagt hat. */
const SYS_GEDANKE = `Du bist Assistent eines Kinderfußball-Trainers (U9, SV Adler Dellbrück). Er hat einen Gedanken
frei gesprochen oder getippt, ohne Bezug zu einem Training oder Spiel. Du sortierst ihn in sein Trainertagebuch.

REGELN
- Nur was gesagt oder eindeutig gemeint ist. Erfinde nichts, auch keine Erkenntnis und keinen Schritt.
- Kinder heißen im Text „Kind 1“, „Kind 2“ … Übernimm genau diese Bezeichnung.
- Satzzeichen der Spracherkennung sind unzuverlässig: ein Punkt steht oft nur an einer Denkpause
  mitten im Satz. Lies über solche Punkte hinweg und setze eigene, richtige Sätze.
- Widerspricht sich der Trainer, gilt das zuletzt Gesagte.
- Antworte AUSSCHLIESSLICH mit einem JSON-Objekt in der verlangten Form.`;

const FORM_TRAINING = `{
  "einheit": {"spass": 1-5|null, "umsetzung": 1-5|null, "erfolg": 1-5|null, "notiz": "…"|null},
  "uebungen": [{"nr": <Nummer>, "durchfuehrung": 1-5|null, "spass": 1-5|null, "anforderung": 1-5|null,
                "notiz": "…"|null, "uebersprungen": true|false}],
  "kinder": [{"kind": "Kind 3", "sterne": 1-3}],
  <TAGEBUCH>
}
Bedeutung: einheit.spass = Spaß der Kinder insgesamt; umsetzung = wurde der Plan umgesetzt;
erfolg = wurde das Ziel der Einheit erreicht. Je Übung: durchfuehrung = lief die Übung
organisatorisch; spass = Spaßfaktor Kinder; anforderung = wurde die Anforderung umgesetzt;
uebersprungen = die Übung fand nicht statt. Nur Übungen und Kinder aufführen, zu denen etwas
gesagt wurde.`;

/* v648 (Trainermeeting 27.09.2026): Bis zum Startdatum der Bewertungen (team_einstellungen.
   bewertung_ab, gelesen mit dem Service-Schlüssel – der Client kann es nicht vorgeben) gibt die
   Auswertung KEINE Werte je Kind aus. Ein besonderes Ereignis zu einem Kind landet als Satz in
   der Notiz zur Einheit. */
const FORM_TRAINING_OHNE_KINDER = `{
  "einheit": {"spass": 1-5|null, "umsetzung": 1-5|null, "erfolg": 1-5|null, "notiz": "…"|null},
  "uebungen": [{"nr": <Nummer>, "durchfuehrung": 1-5|null, "spass": 1-5|null, "anforderung": 1-5|null,
                "notiz": "…"|null, "uebersprungen": true|false}],
  <TAGEBUCH>
}
Bedeutung: einheit.spass = Spaß der Kinder insgesamt; umsetzung = wurde der Plan umgesetzt;
erfolg = wurde das Ziel der Einheit erreicht. Je Übung: durchfuehrung = lief die Übung
organisatorisch; spass = Spaßfaktor Kinder; anforderung = wurde die Anforderung umgesetzt;
uebersprungen = die Übung fand nicht statt. Nur Übungen aufführen, zu denen etwas gesagt wurde.
EINZELBEWERTUNG AUSGESETZT: Einzelne Kinder werden derzeit nicht bewertet. Gib keine Sterne,
Noten oder Werte je Kind aus, auch nicht in Übungsfeldern. Hat der Trainer ein besonderes
Ereignis zu einem Kind erzählt, schreibe es als ganzen Satz in einheit.notiz – mit genau der
Bezeichnung „Kind n“ und ohne Wertung in Zahlen.`;

const FORM_SPIEL = `{
  "teams": [{"nr": <Nummer>, "ordnung": 1-3|null, "pass": 1-3|null, "zweikampf": 1-3|null, "spass": 1-3|null}],
  "gaeste": [{"name": "<genau wie vorgegeben>", "einschaetzung": "zu_schwach"|"passend"|"zu_stark"}],
  "getragen": "…"|null,
  "arbeiten": "…"|null,
  "orga": {"zeitplan": 1-3|null, "felder": 1-3|null, "helfer": 1-3|null},
  <TAGEBUCH>
}
Bedeutung: ordnung = verteilt geblieben (3) oder Traube um den Ball (1); pass = kamen Pässe an;
zweikampf = angenommen (3) oder zurückgewichen (1); spass = wie es den Kindern ging.
getragen = was gut lief; arbeiten = woran wir arbeiten – je so ausführlich, wie er es gesagt hat.
orga.zeitplan: 1 zu eng, 2 passte, 3 zu viel Luft; orga.felder: 1 zu klein, 2 passten,
3 zu groß; orga.helfer: 1 zu wenige, 2 knapp, 3 genug. Sagt er „nur eine Mannschaft“ oder
nennt keine, gilt das Gesagte für Mannschaft 1.`;

/* v679 · Sortieren, nicht schreiben (doku/auftrag-tagebuch-ki-sortieren/README.md, Abschnitt 1).
   Vorher verlangte diese Anweisung eine Beobachtung „geordnet und sachlich“ und ein Aha „in Ich-Form
   aus Sicht des Trainers“ – heraus kamen Sätze über „den Trainer“ und Erkenntnisse, die er nie
   gesagt hatte. Grundsatz aus dem Projektgedächtnis: Die App füllt vor, schreibt aber nicht selbst. */
const FORM_TAGEBUCH = `"tagebuch": {"baustein": "ich"|"spiel_spieler"|"organisation"|"system_fussball",
  "beobachtung": "…", "aha": "…"|null, "konsequenzen": ["…"], "schlagworte": ["…"],
  "rueckfragen": [{"frage": "…", "feld": "aha"|"konsequenz"|"beobachtung"}],
  "todos": [{"text": "…", "zustaendig": "organisation"|"skill"|"feldtrainer"|null}]}

Tagebuch: Du SORTIERST die Worte des Trainers, du SCHREIBST sie nicht neu.
- Übernimm seine Sätze. Streiche Füllwörter und Versprecher der Spracherkennung, setze
  richtige Satzzeichen – aber tausche keine Wörter aus, glätte nicht, fasse nicht zusammen.
- Ich-Form, wie er gesprochen hat. Niemals „der Trainer“.
- baustein = worum es im Kern geht: ich (er selbst: Ansprache, Rolle, Haltung), spiel_spieler
  (Spiel, Kinder, Technik, Taktik), organisation (Ablauf, Zeit, Material, Felder, Helfer),
  system_fussball (Verein, Verband, Regeln, Eltern).
- beobachtung = was er über den Ablauf und die Kinder gesagt hat, in seiner Reihenfolge,
  vollständig; bei langer Notiz in Absätzen (\\n). Nichts weglassen, das er gesagt hat.
- aha = NUR Sätze, in denen er selbst sagt, was ihm klar wurde, was er gemerkt, gelernt,
  verstanden hat. Wörtlich übernehmen. Sagt er so etwas nicht: null. Formuliere niemals eine
  Erkenntnis für ihn, auch nicht, wenn sie naheliegt.
- konsequenzen = höchstens ZWEI, die Schritte, die er selbst für sich oder das Training angekündigt
  hat. Nennt er mehr, nimm die, die er betont oder zuerst nennt, und stelle eine Rückfrage, welche zuerst.
- Nichts, was er nicht gesagt hat: keine Ergänzung, keine Deutung, kein Ratschlag.
- rueckfragen = höchstens zwei kurze Fragen, wo etwas fehlt, statt es zu ergänzen; feld sagt, in
  welches Feld die Antwort gehört. Beispiele: {"frage": "Was wurde dir dabei klar?", "feld": "aha"}
  (wenn aha null ist), {"frage": "Welche Konsequenz zuerst?", "feld": "konsequenz"} (wenn er mehr als
  zwei nennt). KEINE Frage nach einem Datum – das fragt die App.
- todos = Aufgaben, die er als zu erledigen ankündigt und die KEINE Konsequenz für sein Training
  sind: Organisatorisches, Material, Absprachen („Hütchen reichen nicht“, „mit dem U8-Trainer die
  Platzübergabe klären“). In seinen Worten, je ein kurzer Satz. zustaendig ist nur ein Vorschlag aus
  den Rollen im Trainerstab: organisation (Material, Orga, Eltern, Räume, Absprachen), skill (Torwart,
  Einzeltraining), feldtrainer (Stationen, Übungen). Unklar → null. Keine Namen.
- schlagworte = 3 bis 5 kurze Themen-Substantive, keine Namen.`;

async function llmRuf(provider: string, key: string, model: string, sys: string, user: string) {
  if (provider === "openai") {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 8000, temperature: 0.1, response_format: { type: "json_object" }, messages: [{ role: "system", content: sys }, { role: "user", content: user }] }),
    });
    if (!r.ok) return { ok: false, status: r.status, text: "" };
    const d = await r.json();
    return { ok: true, status: 200, text: d?.choices?.[0]?.message?.content || "" };
  }
  /* v1056: Ab der Generation 4.6 – also auch claude-sonnet-5 – lehnt die Schnittstelle einen Prefill mit 400 ab,
     Sonnet 5 zusätzlich temperature. Nur die 4.5-Modelle (der Rückfall Haiku 4.5) bekommen beides noch. Alle anderen
     denken mit; dieses Denken zählt in max_tokens und steht als eigener Block vor dem Text. */
  const alt = /-4-5(-|$)/.test(model);
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify(alt
      ? { model, max_tokens: 8000, temperature: 0.1, system: sys,
          messages: [{ role: "user", content: user }, { role: "assistant", content: "{" }] }
      : { model, max_tokens: 12000, thinking: { type: "adaptive" }, output_config: { effort: "low" }, system: sys,
          messages: [{ role: "user", content: user }] }),
  });
  if (!r.ok) {
    console.warn("KI-Aufruf abgelehnt:", model, r.status);   // nur Modell und Status, nie Inhalte
    return { ok: false, status: r.status, text: "" };
  }
  const d = await r.json();
  const text = (Array.isArray(d?.content) ? d.content : []).filter((b: any) => b?.type === "text").map((b: any) => b.text || "").join("");
  return { ok: true, status: 200, text: (alt ? "{" : "") + text };   // Prefill wieder anfügen
}

const BAUSTEINE = ["ich", "spiel_spieler", "organisation", "system_fussball"];
const ROLLEN = ["organisation", "skill", "feldtrainer"];
const FELDER = ["aha", "konsequenz", "beobachtung"];
function sanTagebuch(t: any) {
  if (!t || typeof t !== "object") return null;
  const worte = (Array.isArray(t.schlagworte) ? t.schlagworte : []).map((w: unknown) => wortKurz(w, 40))
    .filter((w: string | null) => w && !/^kind \d+$/i.test(w)).slice(0, 5);
  /* Ältere Antwortform (konsequenz als Text) wird noch gelesen; hart auf zwei gekürzt. */
  const kListe = Array.isArray(t.konsequenzen) ? t.konsequenzen : (t.konsequenz ? [t.konsequenz] : []);
  const konsequenzen = kListe.map((k: unknown) => satz(k, 600)).filter(Boolean).slice(0, 2);
  const rueckfragen = (Array.isArray(t.rueckfragen) ? t.rueckfragen : []).map((r: any) => {
    const frage = wortKurz(typeof r === "string" ? r : r?.frage, 120);
    if (!frage) return null;
    let feld = FELDER.includes(String(r?.feld)) ? String(r.feld) : "";
    if (!feld) feld = /klar|gemerkt|gelernt|erkenn/i.test(frage) ? "aha" : /konsequenz|zuerst|als nächstes|schritt/i.test(frage) ? "konsequenz" : "beobachtung";
    return { frage, feld };
  }).filter(Boolean).slice(0, 2);
  const todos = (Array.isArray(t.todos) ? t.todos : []).map((x: any) => {
    const text = satz(typeof x === "string" ? x : x?.text, 300);
    return text ? { text, zustaendig: ROLLEN.includes(String(x?.zustaendig)) ? String(x.zustaendig) : null } : null;
  }).filter(Boolean).slice(0, 6);
  const out = { baustein: BAUSTEINE.includes(String(t.baustein)) ? String(t.baustein) : "spiel_spieler",
    beobachtung: satz(t.beobachtung, 8000), aha: satz(t.aha, 3000), konsequenzen,
    konsequenz: konsequenzen.length ? konsequenzen.join("\n") : null,   // für ältere Clients
    rueckfragen, todos, schlagworte: worte };
  return (out.beobachtung || out.aha || konsequenzen.length || todos.length || worte.length) ? out : null;
}

const zahl = (v: unknown, max: number) => { const n = Math.round(Number(v)); return (isFinite(n) && n >= 1 && n <= max) ? n : null; };
/* v679 (fehlerbild-abgeschnitten.md): vorher s.slice(0, max) – mitten im Wort, ohne Hinweis. Jetzt
   bleibt alles bis zur Grenze stehen; muss gekürzt werden, dann am letzten Satzende davor, und das
   Feld sagt es mit „[gekürzt]“. Die Grenzen liegen so hoch, dass sie praktisch nie greifen. */
const GEKUERZT = " [gekürzt]";
function kuerzen(s: string, max: number) {
  if (s.length <= max) return s;
  const vorn = s.slice(0, max - GEKUERZT.length);
  const ende = Math.max(vorn.lastIndexOf(". "), vorn.lastIndexOf("! "), vorn.lastIndexOf("? "), vorn.lastIndexOf(".\n"), vorn.lastIndexOf("\n"));
  if (ende > vorn.length * 0.5) return vorn.slice(0, ende + 1).trim() + GEKUERZT;
  const wort = vorn.lastIndexOf(" ");
  return (wort > 0 ? vorn.slice(0, wort) : vorn).trim() + " …" + GEKUERZT;
}
const satz = (v: unknown, max = 200) => { const s = String(v ?? "").trim(); return (s && s.toLowerCase() !== "null") ? kuerzen(s, max) : null; };
/* Kurze Texte (Rückfragen, Schlagworte): an der Wortgrenze, nie im Wort. */
const wortKurz = (v: unknown, max: number) => {
  const s = String(v ?? "").trim(); if (!s || s.toLowerCase() === "null") return null;
  if (s.length <= max) return s;
  const w = s.slice(0, max - 1).lastIndexOf(" ");
  return (w > 0 ? s.slice(0, w) : s.slice(0, max - 1)).trim() + "…";
};

function sanTraining(p: any, nrs: Set<number>, kinder: Set<string>, einzelwerte = true) {
  const e = p?.einheit || {};
  const out: any = {
    einheit: { spass: zahl(e.spass, 5), umsetzung: zahl(e.umsetzung, 5), erfolg: zahl(e.erfolg, 5), notiz: satz(e.notiz, 6000) },
    uebungen: [], kinder: [],
  };
  for (const u of Array.isArray(p?.uebungen) ? p.uebungen : []) {
    const nr = Number(u?.nr); if (!nrs.has(nr)) continue;
    out.uebungen.push({ nr, durchfuehrung: zahl(u.durchfuehrung, 5), spass: zahl(u.spass, 5), anforderung: zahl(u.anforderung, 5),
      notiz: satz(u.notiz, 2000), uebersprungen: u.uebersprungen === true });
  }
  if (einzelwerte) for (const k of Array.isArray(p?.kinder) ? p.kinder : []) {
    const name = String(k?.kind || ""); const s = zahl(k?.sterne, 3);
    if (kinder.has(name) && s) out.kinder.push({ kind: name, sterne: s });
  }
  return out;
}
function sanSpiel(p: any, nrs: Set<number>, gaeste: Set<string>) {
  const GAST = ["zu_schwach", "passend", "zu_stark"];
  const o = p?.orga || {};
  const out: any = { teams: [], gaeste: [], getragen: satz(p?.getragen, 4000), arbeiten: satz(p?.arbeiten, 4000),
    orga: { zeitplan: zahl(o.zeitplan, 3), felder: zahl(o.felder, 3), helfer: zahl(o.helfer, 3) } };
  for (const t of Array.isArray(p?.teams) ? p.teams : []) {
    const nr = Number(t?.nr); if (!nrs.has(nr)) continue;
    out.teams.push({ nr, ordnung: zahl(t.ordnung, 3), pass: zahl(t.pass, 3), zweikampf: zahl(t.zweikampf, 3), spass: zahl(t.spass, 3) });
  }
  for (const g of Array.isArray(p?.gaeste) ? p.gaeste : []) {
    const name = String(g?.name || ""); const e = String(g?.einschaetzung || "");
    if (gaeste.has(name) && GAST.includes(e)) out.gaeste.push({ name, einschaetzung: e });
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return j({ error: "POST erwartet" }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth) return j({ error: "auth required" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: udata } = await userClient.auth.getUser();
    const uid = udata?.user?.id;
    if (!uid) return j({ error: "not authenticated" }, 401);
    const { data: isTrainer, error: rpcErr } = await userClient.rpc("is_trainer");
    if (rpcErr || isTrainer !== true) return j({ error: "Nur Trainer können die Sprachnotiz auswerten lassen." }, 403);

    const svc = createClient(url, svcKey);
    const today = new Date().toISOString().slice(0, 10);
    const { data: usage } = await svc.from("ki_usage").select("count").eq("uid", uid).eq("tag", today).maybeSingle();
    const used = usage?.count ?? 0;

    const body = await req.json().catch(() => ({}));
    /* v679: Der zweite Weg (art „tagebuch“ aus einer gespeicherten Notiz) ist weg – eine Notiz, ein
       Aufruf. Ein älterer Client bekommt eine klare Meldung statt eines zweiten Vorschlags. */
    if (body?.art === "tagebuch") return j({ error: "Den Tagebuch-Vorschlag gibt es jetzt direkt aus der Nachbereitung – bitte die App neu laden." }, 410);
    const art = body?.art === "spiel" ? "spiel" : body?.art === "gedanke" ? "gedanke" : "training";
    const fuer = art !== "gedanke" && /^[dt][0-9-]{1,30}$/.test(String(body?.fuer || "")) ? String(body.fuer) : "";   // ein Gedanke hat keinen Termin: nur das Tageslimit gilt
    let lauf: any = null;
    if (fuer) {
      const { data } = await svc.from("ki_nachbereitung_lauf").select("anzahl").eq("uid", uid).eq("fuer", fuer).eq("tag", today).maybeSingle();
      lauf = data;
      if (lauf && lauf.anzahl >= JE_TERMIN) return j({ error: `Diesen Termin hast du heute schon ${JE_TERMIN}× auswerten lassen. Ändere den Rest bitte von Hand.` }, 429);
    }
    const zaehlt = !lauf;   // der erste Aufruf zu einem Termin zählt ins Tageslimit, Korrekturen nicht
    if (zaehlt && used >= LIMIT) return j({ error: `Tageslimit erreicht (${LIMIT} KI-Anfragen/Tag). Morgen wieder!` }, 429);
    const text = String(body?.text ?? "").trim().slice(0, MAX_TEXT);
    if (text.length < 15) return j({ error: "Die Notiz ist zu kurz – sprich ein paar Sätze zur Einheit." }, 400);

    let user = "", nrs = new Set<number>(), namen = new Set<string>();
    /* v677 PO 29.09.: Die Sterne je Kind nach dem Training sind der Trainingseinsatz (ruhig · gut ·
       stark) und immer erlaubt. Bis zum Stichtag gesperrt ist nur die Profilbewertung – die läuft
       nicht über diese Funktion. v648 hatte hier bewertung_ab gelesen und die Werte je Kind weggelassen. */
    const einzelwerte = true;
    if (art === "training") {
      const ue = (Array.isArray(body?.uebungen) ? body.uebungen : []).slice(0, 30)
        .map((u: any) => ({ nr: Number(u?.nr), name: String(u?.name || "").slice(0, 120), bloecke: String(u?.bloecke || "").slice(0, 160) }))
        .filter((u: any) => isFinite(u.nr));
      const kinder = (Array.isArray(body?.kinder) ? body.kinder : []).slice(0, 30).map((k: unknown) => String(k)).filter((k: string) => /^Kind \d+$/.test(k));
      nrs = new Set(ue.map((u: any) => u.nr)); namen = new Set(kinder);
      user = `ÜBUNGEN DIESER EINHEIT:\n${ue.map((u: any) => `${u.nr}. ${u.name}${u.bloecke ? " (" + u.bloecke + ")" : ""}`).join("\n") || "(keine geplant)"}\n\n`
        + `ANWESENDE KINDER: ${kinder.join(", ") || "(keine erfasst)"}\n\nANTWORTFORM:\n${(einzelwerte ? FORM_TRAINING : FORM_TRAINING_OHNE_KINDER).replace("<TAGEBUCH>", FORM_TAGEBUCH)}\n\nSPRACHNOTIZ:\n"""\n${text}\n"""`;
    } else if (art === "gedanke") {
      user = `ANTWORTFORM:\n{\n${FORM_TAGEBUCH}\n}\n\nGEDANKE:\n"""\n${text}\n"""`;
    } else {
      const teams = (Array.isArray(body?.teams) ? body.teams : []).slice(0, 8)
        .map((t: any) => ({ nr: Number(t?.nr), name: String(t?.name || "").slice(0, 60) })).filter((t: any) => isFinite(t.nr));
      const gaeste = (Array.isArray(body?.gaeste) ? body.gaeste : []).slice(0, 12).map((g: unknown) => String(g).slice(0, 80));
      nrs = new Set(teams.map((t: any) => t.nr)); namen = new Set(gaeste);
      user = `ART: ${body?.festival ? "Festival" : "Spiel"}\nUNSERE MANNSCHAFTEN:\n${teams.map((t: any) => `${t.nr}. ${t.name}`).join("\n")}\n`
        + `GÄSTE / GEGNER: ${gaeste.join(" · ") || "(keine)"}\n\nANTWORTFORM:\n${FORM_SPIEL.replace("<TAGEBUCH>", FORM_TAGEBUCH)}\n\nSPRACHNOTIZ:\n"""\n${text}\n"""`;
    }

    /* v801: Namensliste des Trainerteams. Die Spracherkennung schreibt Trainernamen in mehreren Fassungen
       („Kennis“, „Tennis“ für „Kenneth“). Die KI bekommt die richtigen Schreibweisen und darf NUR diese
       Namen korrigieren – nie Kindernamen (die kommen ohnehin nur als „Kind n“), nie neue Namen erfinden.
       Es sind Vornamen Erwachsener aus der Trainerliste der App; Kindernamen gehen weiterhin nie hinaus. */
    const trainer = (Array.isArray(body?.trainer) ? body.trainer : []).slice(0, 12).map((t: unknown) => String(t).trim())
      .filter((t: string) => /^[\p{L}][\p{L}\- ]{1,29}$/u.test(t));
    if (trainer.length) {
      user = `TRAINERTEAM (Erwachsene, richtige Schreibweise): ${trainer.join(", ")}\n`
        + `Die Spracherkennung schreibt diese Namen oft falsch. Erkennst du in den Worten des Trainers eindeutig einen davon in anderer Schreibweise, schreibe ihn richtig – das ist die einzige Ausnahme vom Austausch-Verbot. `
        + `Im Zweifel lass das Wort stehen; erfinde keine Namen und ändere keine anderen Wörter.\n\n` + user;
    }

    const provider = (Deno.env.get("LLM_PROVIDER") || "anthropic").toLowerCase();
    const key = Deno.env.get("LLM_API_KEY");
    if (!key) return j({ error: "KI ist noch nicht eingerichtet (LLM_API_KEY fehlt)." }, 503);
    const wunsch = Deno.env.get("LLM_MODEL") || (provider === "openai" ? "gpt-4o" : "claude-sonnet-5");
    const rueckfall = provider === "openai" ? "gpt-4o-mini" : "claude-haiku-4-5-20251001";
    let modell = wunsch;
    let res = await llmRuf(provider, key, wunsch, art === "gedanke" ? SYS_GEDANKE : SYS, user);
    if (!res.ok && wunsch !== rueckfall) { modell = rueckfall; res = await llmRuf(provider, key, rueckfall, art === "gedanke" ? SYS_GEDANKE : SYS, user); }
    if (!res.ok) return j({ error: "KI-Dienst nicht erreichbar (" + res.status + ")" }, 502);

    let parsed: any = null;
    try { parsed = JSON.parse(res.text); } catch {
      const m = res.text.match(/\{[\s\S]*\}/); if (m) { try { parsed = JSON.parse(m[0]); } catch { /* unlesbar */ } }
    }
    if (!parsed || typeof parsed !== "object") return j({ error: "Die KI-Antwort war unlesbar. Bitte noch einmal versuchen." }, 502);
    const ergebnis: any = art === "gedanke" ? {} : art === "training" ? sanTraining(parsed, nrs, namen, einzelwerte) : sanSpiel(parsed, nrs, namen);
    ergebnis.tagebuch = sanTagebuch(parsed?.tagebuch);

    if (zaehlt) await svc.from("ki_usage").upsert({ uid, tag: today, count: used + 1 }, { onConflict: "uid,tag" });
    if (fuer) await svc.from("ki_nachbereitung_lauf").upsert({ uid, fuer, tag: today, anzahl: (lauf?.anzahl ?? 0) + 1 }, { onConflict: "uid,fuer,tag" });
    return j({ art, ergebnis, rest: LIMIT - (used + (zaehlt ? 1 : 0)), modell, gezaehlt: zaehlt }, 200);
  } catch (_e) {
    return j({ error: "Serverfehler bei der Sprachnotiz." }, 500);
  }
});
