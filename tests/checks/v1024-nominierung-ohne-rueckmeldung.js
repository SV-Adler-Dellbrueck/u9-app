/* v1024 · Charles 11.12.2026: „bei den Eltern, wo keine Zu- oder Absage vorlag, in der Terminkachel ein Hinweis erscheint:
   dein Kind, also der Name des Kindes, ist diesmal leider nicht dabei, weil uns leider keine Rückmeldung vorlag.“
   Dazu: „wenn es mehrere Elternteile gibt, für ein Kind auch alle mit in die Chatgruppe“ – das gilt schon (rufe_turnier_mitglied
   und push-send lesen alle Konten aus eltern_kinder); geprüft wird, dass es so bleibt.

   Nominierung gesendet, drei Kinder einer Familie: Kind A dabei, Kind B ohne Rückmeldung („nicht“), Kind C abgesagt („nicht“).
   a) Terminkachel (pause-card): ein Hinweis nur für Kind B – „ist diesmal leider nicht dabei“, „keine Zu- oder Absage“;
      keiner für A (dabei) und C (abgesagt).
   b) Terminfenster (td-nom): A „nominiert“, B „keine Rückmeldung“, C „abgesagt“ statt „pausiert“.
   c) Kader voll bei Zusage bleibt wie bisher („Diesmal pausiert“), jetzt ohne „er“.
   d) Alle Elternteile: Push (familienKonten) und Turnier-Chat (rufe_turnier_mitglied) gehen über eltern_kinder je Kind.
   e) Charles 11.12.: „Wollte die Einteilung senden, ist aber fehlgeschlagen.“ Der Raumname kam auf 41 Zeichen (Regel: 40) und der
      Fehler im Auslöser brach das Senden ab. Migration v1024: Titel höchstens 31 Zeichen, Fehler beim Raum bricht das Senden nie ab,
      Begrüßung im neuen Raum (still, mit Termin-Karte). Probelauf: tests/sql/v1024-turnierraum-begruessung.sql. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1024 Nominierung: Hinweis bei fehlender Rückmeldung, alle Elternteile im Turnier-Chat";
  const probleme = [];
  const T = { id: 931, typ: "turnier", titel: "Hallenturnier Ost", datum: h.tagePlus(6), nominierung_gesendet_at: new Date().toISOString(), wechsler: 3 };
  const status = { 1: { s: "dabei", z: true }, 2: { s: "nicht", z: false }, 3: { s: "nicht", z: false }, 4: { s: "nicht", z: true } };
  const rm = { 1: "zugesagt", 3: "abgesagt", 4: "zugesagt" };
  const sb = h.supabaseAttrappe({
    rpc: { kind_nominierungsstatus: (u, req) => { const b = JSON.parse(req.postData() || "{}"), x = status[b.p_spieler];
      return { status: 200, body: JSON.stringify({ ok: true, eingeteilt: true, nominiert: x.s === "dabei", zugesagt: x.z, status: x.s, grund: null }) }; } },   // „status“ ist hier ein Feld der Antwort, nicht der HTTP-Code
    rueckmeldungen: u => { const m = /spieler_id=eq\.(\d+)/.exec(decodeURIComponent(u.search)); return m && rm[m[1]] ? [{ status: rm[m[1]] }] : []; }
  });
  const s = await h.starten({ start: "/eltern/index.html", warten: 1000, breite: 360, hoehe: 800, supabase: sb });
  const r = await s.page.evaluate(async t => {
    const w = ms => new Promise(x => setTimeout(x, ms)), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    for (let i = 0; i < 60 && (typeof elternPauseLoad !== "function" || typeof tdNomLoad !== "function"); i++) await w(100);
    if (typeof elternRueckmeldung !== "function") return { alt: true };
    document.body.insertAdjacentHTML("beforeend", '<div id="pause-card"></div><div id="td-nom"></div>');
    const kids = [1, 2, 3].map(id => ({ spieler_id: id, kader: { name: "Kind " + "ABC"[id - 1] } }));
    await elternPauseLoad(t, kids); await tdNomLoad(t, kids);
    const o = { karte: txt(document.getElementById("pause-card")), fenster: [...document.querySelectorAll("#td-nom div")].map(txt) };
    document.getElementById("pause-card").innerHTML = "";
    await elternPauseLoad(t, [{ spieler_id: 4, kader: { name: "Kind D" } }]);
    o.voll = txt(document.getElementById("pause-card"));
    return o;
  }, T).catch(x => ({ fehler: String(x) }));
  const fe = s.fehler(); await s.schliessen();
  if (r.alt) return h.ergebnis(titel, false, ["elternRueckmeldung fehlt (Stand vor v1024)"]);
  if (r.fehler) return h.ergebnis(titel, false, ["Ablauf: " + r.fehler]);
  const k = r.karte;
  if (!/Kind B ist diesmal leider nicht dabei/.test(k) || !/keine Zu- oder Absage/.test(k) || /Kind A|Kind C/.test(k)) probleme.push("a) Terminkachel: " + k);
  const f = r.fenster.join(" | ");
  if (!/Kind A: ✅ nominiert/.test(f) || !/Kind B: 😕 diesmal leider nicht dabei – uns lag keine Rückmeldung vor/.test(f) || !/Kind C: ❌ abgesagt/.test(f)) probleme.push("b) Terminfenster: " + f);
  if (!/Diesmal pausiert Kind D/.test(r.voll) || /\ber\b/.test(r.voll)) probleme.push("c) Kader voll: " + r.voll);
  const ps = fs.readFileSync(path.join(h.REPO, "supabase/functions/push-send/index.ts"), "utf8");
  if (!/familienKonten[\s\S]{0,400}from\("eltern_kinder"\)\.select\("email,spieler_id"\)\.in\("spieler_id"/.test(ps)) probleme.push("d) push-send liest nicht alle Konten je Kind");
  const mig = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261208_v1017_turnier_raum.sql"), "utf8");
  if (!/rufe_turnier_mitglied[\s\S]{0,600}join public\.eltern_kinder e on lower\(e\.email\) = lower\(coalesce\(p_mail,''\)\)/.test(mig)) probleme.push("d) Turnier-Chat nicht über eltern_kinder je Konto");
  const m24 = fs.readFileSync(path.join(h.REPO, "supabase/migrations/20261211_v1024_turnierraum_begruessung.sql"), "utf8");
  if (!/left\(v_titel, 31\)/.test(m24) || !/exception when others then/.test(m24) || !/Wir freuen uns sehr, mit euren Kids zum/.test(m24) || !/Termin-Kachel/.test(m24) || !/r\.id, true\)/.test(m24)) probleme.push("e) Migration v1024: Namenslänge, Absicherung oder Begrüßung fehlt");
  if (fe.length) probleme.push("Konsole: " + fe.slice(0, 2).join(" | "));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : ["a) Kachel nur für das Kind ohne Rückmeldung · b) Fenster: dabei / keine Rückmeldung / abgesagt · c) Kader voll unverändert, ohne „er“ · d) alle Elternteile über eltern_kinder · e) Senden bricht nicht mehr am Raumnamen ab, Begrüßung im neuen Raum"]);
};
