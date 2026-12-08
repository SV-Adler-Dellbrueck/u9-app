/* v1017 · Turnierraum im Chat (Charles 08.12.2026): je Turnier ein eigener Raum, 7 Tage vorher offen, 7 Tage danach
   im Archiv, Mitglieder sind Trainerteam und die Eltern der nominierten Kinder (bei Turnieren mit Einteilung erst nach
   dem Senden). Wer was sieht, prüft die Probe tests/sql/v1017-turnier-raum.sql gegen ein echtes Postgres; hier steht,
   was am Gerät ankommt, und dass die Migration jede Stelle mit Raumregel kennt.

   a) Eltern: Beim Öffnen der Rufe ruft die App einmal turnier_raeume_pflegen auf; die Raumabfrage fragt termin_id mit;
      der Turnierraum steht in der Leiste, seine Kopfzeile nennt die Mitleser, das Kopfbild ist 🏆, der Leertext
      erklärt Mitleser und Archiv. Der offene Raum bleibt „Eltern und Trainerteam“.
   b) Alte Datenbank (Spalte termin_id fehlt, Antwort 400; Funktion fehlt, 404): die Rufe öffnen mit den alten Räumen.
   c) Statisch: die Migration setzt die Turnierregel an jeder Stelle, die bisher Raumrechte selbst ausrechnet. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1017 Turnierraum im Chat: Raumpflege beim Öffnen, Kopfzeile, alte Datenbank, Regel an jeder Stelle";
  const probleme = [], zeilen = [];
  const token = sub => "x." + Buffer.from(JSON.stringify({ sub })).toString("base64") + ".y";
  const ALLG = { id: 5, name: "Allgemein", emoji: "📣", sort: 0, familie_kind: null };
  const TURNIER = { id: 31, name: "Hallenturnier Musterstadt · 20.12.", emoji: "🏆", sort: 20, familie_kind: null, termin_id: 109 };
  const lauf = async (alteDb) => {
    const angefragt = [], rpcs = [];
    const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 360, hoehe: 800, supabase: h.supabaseAttrappe({
      rufe_raum: (u) => { angefragt.push(String(u.search));
        if (/termin_id/.test(u.search)) return alteDb ? { status: 400, body: JSON.stringify({ code: "42703", message: "column rufe_raum.termin_id does not exist" }) } : [ALLG, TURNIER];
        return [ALLG]; },
      rufe_nachricht: [], rufe_umfrage: [], rufe_reaktion: [], rufe_fixiert: [], rufe_gelesen: [], rufe_push_aus: [],
      rpc: { is_rufe_mod: false, rufe_ungelesen: [], rufe_umfrage_stand: [],
             turnier_raeume_pflegen: () => { rpcs.push("pflegen"); return alteDb ? { status: 404, body: JSON.stringify({ code: "PGRST202" }) } : 0; } } }) });
    const r = await s.page.evaluate(async tok => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 40 && typeof rufeOpen !== "function"; i++) await w(100);
      window.sbToken = () => tok;
      await rufeOpen(5); await w(900);
      const kopf = () => ({ unter: (document.getElementById("rufe-unter") || {}).textContent, bild: (document.getElementById("rufe-kopf-bild") || {}).textContent });
      const out = { chips: [...document.querySelectorAll("#rufe-raeume button")].map(b => b.textContent.trim()), offen: kopf() };
      const t = [...document.querySelectorAll("#rufe-raeume button")].find(b => /Musterstadt/.test(b.textContent));
      if (t) { t.click(); await w(700); out.turnier = kopf(); out.leer = (document.getElementById("rufe-liste") || {}).textContent; }
      out.breite = document.documentElement.scrollWidth;
      return out;
    }, token("u-eltern"));
    const f = s.fehler(); await s.schliessen();
    return { r, angefragt, rpcs, f };
  };
  const neu = await lauf(false);
  if (neu.rpcs.length !== 1) probleme.push("a) turnier_raeume_pflegen nicht genau einmal aufgerufen: " + neu.rpcs.length);
  if (!neu.angefragt.some(x => /termin_id/.test(x))) probleme.push("a) die Raumabfrage fragt termin_id nicht mit");
  if (!neu.r.chips.some(c => /🏆 Hallenturnier Musterstadt/.test(c))) probleme.push("a) Turnierraum fehlt in der Leiste: " + neu.r.chips.join(" | "));
  if (!neu.r.turnier || neu.r.turnier.unter !== "Familien der nominierten Kinder und Trainerteam") probleme.push("a) Kopfzeile im Turnierraum: " + JSON.stringify(neu.r.turnier));
  if (!neu.r.turnier || neu.r.turnier.bild !== "🏆") probleme.push("a) Kopfbild im Turnierraum: " + JSON.stringify(neu.r.turnier));
  if (!/nominierten Kinder/.test(neu.r.leer || "") || !/7 Tage nach dem Turnier/.test(neu.r.leer || "")) probleme.push("a) Leertext im Turnierraum: " + neu.r.leer);
  if (neu.r.offen.unter !== "Eltern und Trainerteam") probleme.push("a) Kopfzeile im offenen Raum: " + neu.r.offen.unter);
  if (neu.r.breite > 360) probleme.push("a) waagerechtes Scrollen bei 360 px");
  if (neu.f.length) probleme.push("a) Konsole: " + neu.f.slice(0, 2).join(" | "));

  const alt = await lauf(true);
  if (!alt.r.chips.some(c => /Allgemein/.test(c)) || alt.r.chips.some(c => /Musterstadt/.test(c))) probleme.push("b) alte Datenbank: Räume " + alt.r.chips.join(" | "));
  if (!alt.angefragt.some(x => !/termin_id/.test(x))) probleme.push("b) keine zweite Abfrage ohne termin_id");
  if (alt.f.length) probleme.push("b) Konsole: " + alt.f.slice(0, 2).join(" | "));

  const sql = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261208_v1017_turnier_raum.sql"), "utf8");
  const muss = [
    ["Spalte und einmal je Termin", /add column if not exists termin_id bigint references public\.termine\(id\) on delete cascade[\s\S]*unique index[\s\S]*where termin_id is not null/],
    ["Fenster ±7 Tage, keine Festivals, nicht abgesagt", /function public\.rufe_turnier_offen[\s\S]*!~\* 'festival'[\s\S]*<> 'abgesagt'[\s\S]*- 7 and[\s\S]*\+ 7/],
    ["erst nach dem Senden", /function public\.rufe_turnier_mitglied[\s\S]*t\.wechsler is null or t\.nominierung_gesendet_at is not null/],
    ["Mitgliedschaft nicht von außen abfragbar", /revoke all on function public\.rufe_turnier_mitglied\(bigint, text\) from public, anon, authenticated/],
    ["Raum sichtbar", /FUNCTION public\.rufe_raum_sichtbar[\s\S]*when r\.termin_id is not null[\s\S]*rufe_turnier_mitglied/],
    ["Raumliste über dieselbe Regel", /create policy rr_lesen on public\.rufe_raum for select to authenticated using \(public\.rufe_raum_sichtbar\(id\)\)/],
    ["kein Turnierraum von Hand", /create policy rr_mod[\s\S]*termin_id is null/],
    ["Push", /FUNCTION public\.rufe_push_faellig[\s\S]*r\.termin_id is null or e\.trainer or public\.rufe_turnier_mitglied/],
    ["Gesehen von (Empfänger)", /FUNCTION public\._rufe_empfaenger[\s\S]*n\.termin_id is null or public\.rufe_turnier_mitglied/],
    ["Mitglieder (@-Erwähnen)", /FUNCTION public\._rufe_raum_konten[\s\S]*r\.termin_id is null or public\.rufe_turnier_mitglied/],
    ["„kein Zugang“-Liste nur im offenen Raum", /FUNCTION public\.rufe_gesehen\([\s\S]*r\.termin_id is null/],
    ["täglich gepflegt", /cron\.schedule\('adler-turnier-raeume'/],
    ["alter Raum ersetzt", /name = 'Turnier 20\.12\.'[\s\S]*not exists\(select 1 from public\.rufe_nachricht/]
  ];
  for (const [n, re] of muss) if (!re.test(sql)) probleme.push("c) Migration: Stelle fehlt – " + n);
  zeilen.push(`Turnierraum angezeigt, alte Datenbank ok, ${muss.length} Stellen in der Migration`);
  return h.ergebnis(titel, !probleme.length, probleme.concat(zeilen));
};
