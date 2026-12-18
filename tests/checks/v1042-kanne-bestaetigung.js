/* v1042 · Kannen-Bestätigung am Trainingstag (Charles 14.12.: „Haben die Familien, die eine Kanne haben, auch aktiv zugesagt, dass
   sie die Kanne mitbringen?“ – Entwurf freigegeben 18.12.).
   a) Familie mit Kanne 1, Kind kommt: „Ja, wir bringen Tee mit“ und „Heute nicht – wir sagen Bescheid“ (≥ 44 px). „Heute nicht“ →
      rpc/tee_kanne_heute_nicht {p_nr:1, p_termin_id, p_an:true}; danach „keinen Tee mit“ und „Doch – wir bringen Tee mit“.
   b) Andere Familie: an Kanne 1 „heute kein Tee“, „Heute fehlt eine Kanne“, Knopf für eine eigene Kanne.
   c) Ohne Tagesstand (Datenbank vor v1042: leere Antwort) bleibt es beim alten „Diesmal nicht – nächstes Mal“.
   d) Trainer-Anwesenheit mit Termin: je Kanne „heute nicht“ / „noch keine Antwort“, dazu „Zusätzlich 1 eigene Kanne“.
   e) Migration (RLS, nur angemeldet, Erinnerung nur service_role, „Ja“ nimmt „Heute nicht“ zurück), Cron-Datei mit Warnung,
      push-cron mit {"teil":"tee_heute"} und ohne Vortags-Frage nach „Heute nicht“, Sicherung. */
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async function (h) {
  const titel = "v1042 Kannen-Bestätigung: „Heute nicht“ gespeichert, Stand je Kanne, Push am Termintag";
  const probleme = [], zeilen = [];
  const pruef = (bed, ok, nein) => bed ? zeilen.push(ok) : probleme.push(nein);
  const morgen = h.tagePlus(1);
  const T = [{ id: 300, typ: "training", titel: "Training", datum: morgen, uhrzeit: "17:00:00", platz_status: null }];
  const gesendet = [];
  let stand = [], heute = [], extra = { anzahl: 0, mein: false };
  const attrappe = () => h.supabaseAttrappe({
    kader: h.kaderZeilen(), termine: () => T, rueckmeldungen: [], event_helfer: [],
    rpc: {
      tee_kanne_stand: () => stand, tee_extra_stand: () => extra, tee_vormerk_stand: { anzahl: 0, mein: false, zugeteilt: false, kanne: null },
      tee_kanne_heute: () => heute,
      tee_kanne_heute_nicht: (u, req) => { let b = {}; try { b = req.postDataJSON() || {}; } catch (e) {} gesendet.push(b);
        heute = heute.map(x => Number(x.nr) === Number(b.p_nr) ? Object.assign({}, x, { nicht: !!b.p_an, status: b.p_an ? "nicht" : "offen" }) : x); return true; },
      tee_kanne_bringen: true, xp_events_for: []
    }
  });

  // a) – c) Eltern
  { const s = await h.starten({ start: "/eltern/index.html", warten: 900, breite: 390, hoehe: 900, supabase: attrappe() });
    const zeig = async () => s.page.evaluate(async T => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 60 && typeof teeKachelLoad !== "function"; i++) await w(100);
      window._sbUid = () => "ich"; window._elternKids = [{ spieler_id: 1, kader: { name: "Kind A" } }];
      if (!document.getElementById("td-tee")) { const d = document.createElement("div"); d.id = "td-tee"; document.body.appendChild(d); }
      await teeKachelLoad(T[0], "td-tee"); await w(80);
      const td = document.getElementById("td-tee");
      return { text: td.textContent.replace(/\s+/g, " "), knoepfe: [...td.querySelectorAll("button")].map(b => [b.textContent.trim(), Math.round(b.getBoundingClientRect().height)]) };
    }, T);
    const klick = async txt => s.page.evaluate(async txt => { const b = [...document.querySelectorAll("#td-tee button")].find(x => x.textContent.trim().startsWith(txt)); if (b) b.click(); await new Promise(x => setTimeout(x, 500)); return !!b; }, txt);

    stand = [{ nr: 1, frei: false, mein: true, seit: new Date(Date.now() - 3 * 86400000).toISOString(), name: null, tee_termin_id: null }, { nr: 2, frei: true, mein: false }];
    heute = [{ nr: 1, nicht: false, status: "offen" }, { nr: 2, nicht: false, status: null }];
    const a1 = await zeig();
    const ja = a1.knoepfe.find(k => /^Ja, wir bringen Tee mit/.test(k[0])), nein = a1.knoepfe.find(k => /^Heute nicht – wir sagen Bescheid/.test(k[0]));
    const geklickt = await klick("Heute nicht");
    const a2 = await zeig();
    pruef(ja && nein && ja[1] >= 44 && nein[1] >= 44 && geklickt && gesendet.some(b => b.p_nr === 1 && b.p_termin_id === 300 && b.p_an === true)
        && /keinen Tee mit/.test(a2.text) && a2.knoepfe.some(k => /^Doch – wir bringen Tee mit/.test(k[0])) && !/Diesmal nicht/.test(a1.text),
      `a) Familie mit Kanne: „${ja && ja[0]}“ / „${nein && nein[0]}“ (${nein && nein[1]} px) → gespeichert → „Doch – wir bringen Tee mit“`,
      "a) " + JSON.stringify({ a1, a2, gesendet }));

    stand = [{ nr: 1, frei: false, mein: false, seit: null, name: null, tee_termin_id: null }, { nr: 2, frei: false, mein: false, seit: null, name: null, tee_termin_id: 300 }];
    heute = [{ nr: 1, nicht: true, status: null }, { nr: 2, nicht: false, status: null }];
    const b1 = await zeig();
    pruef(/Kanne 1 \+ Becher\s*heute kein Tee/.test(b1.text) && /Kanne 2 \+ Becher\s*kommt mit Tee/.test(b1.text) && /fehlt eine Kanne/.test(b1.text)
        && b1.knoepfe.some(k => /eigene Kanne mit/.test(k[0])),
      "b) andere Eltern: „heute kein Tee“, „fehlt eine Kanne“, Knopf für eine eigene Kanne", "b) " + JSON.stringify(b1));

    stand = [{ nr: 1, frei: false, mein: true, seit: null, name: null, tee_termin_id: null }, { nr: 2, frei: true, mein: false }];
    heute = [];
    const c1 = await zeig();
    pruef(c1.knoepfe.some(k => /^Diesmal nicht – nächstes Mal/.test(k[0])) && !c1.knoepfe.some(k => /^Heute nicht/.test(k[0])),
      "c) ohne Tagesstand: altes „Diesmal nicht – nächstes Mal“", "c) " + JSON.stringify(c1));
    const fe = s.fehler(); await s.schliessen();
    if (fe.length) probleme.push("Konsole Eltern: " + fe.slice(0, 2).join(" | "));
  }

  // d) Trainer
  { stand = [{ nr: 1, frei: false, mein: false, seit: new Date(Date.now() - 2 * 86400000).toISOString(), name: "Familie A", tee_termin_id: null },
             { nr: 2, frei: false, mein: false, seit: new Date(Date.now() - 1 * 86400000).toISOString(), name: "Familie B", tee_termin_id: null }];
    heute = [{ nr: 1, nicht: true, status: "nicht" }, { nr: 2, nicht: false, status: "offen" }];
    extra = { anzahl: 1, mein: false };
    const s = await h.starten({ supabase: attrappe(), hoehe: 2000 });
    const r = await s.page.evaluate(async () => {
      const w = ms => new Promise(x => setTimeout(x, ms));
      for (let i = 0; i < 60 && typeof teeAnwesenheitRender !== "function"; i++) await w(100);
      if (!document.getElementById("aw-tee")) { const d = document.createElement("div"); d.id = "aw-tee"; document.body.appendChild(d); }
      await teeAnwesenheitRender(300); await w(200);
      const sec = document.getElementById("tee-aw");
      return { text: sec ? sec.textContent.replace(/\s+/g, " ") : "", chips: sec ? [...sec.querySelectorAll(".tee-aw-status")].map(c => c.dataset.status) : [] };
    });
    const fe = s.fehler(); await s.schliessen();
    pruef(/Tee-Staffel · heute/.test(r.text) && /heute nicht/.test(r.text) && /noch keine Antwort/.test(r.text) && /Zusätzlich\s*1 eigene Kanne/.test(r.text)
        && String(r.chips) === "nicht,offen",
      "d) Trainer: „Tee-Staffel · heute“, Kanne 1 „heute nicht“, Kanne 2 „noch keine Antwort“, „Zusätzlich 1 eigene Kanne“", "d) " + JSON.stringify(r));
    if (fe.length) probleme.push("Konsole Trainer: " + fe.slice(0, 2).join(" | "));
  }

  // e) Datenbank, Cron, push-cron, Sicherung
  const lies = f => { try { return fs.readFileSync(path.join(h.REPO, f), "utf8"); } catch (e) { return ""; } };
  const mig = lies("supabase/migrations/20261218_v1042_tee_heute_nicht.sql"), cron = lies("supabase/migrations/20261218_v1042_tee_heute_cron.sql");
  const pc = lies("supabase/functions/push-cron/index.ts"), views = lies("views.js");
  const liste = views.slice(views.indexOf('const tables=["kader"'), views.indexOf("];", views.indexOf('const tables=["kader"')));
  const ok = {
    tabelle: /create table if not exists public\.tee_kanne_nicht/.test(mig) && /alter table public\.tee_kanne_nicht enable row level security/.test(mig) && /alter table public\.tee_heute_push enable row level security/.test(mig),
    anon: /revoke all on function public\.tee_kanne_heute_nicht\(integer, bigint, boolean\) from public, anon/.test(mig) && /revoke all on function public\.tee_kanne_heute\(bigint\) from public, anon/.test(mig),
    service: /revoke all on function public\.tee_heute_erinnern\(\) from public, anon, authenticated;\s*grant execute on function public\.tee_heute_erinnern\(\) to service_role/.test(mig),
    ja: /delete from public\.tee_kanne_nicht where nr = p_nr and termin_id = t\.id;\s+-- v1042/.test(mig),
    trainer: /coalesce\(public\.is_trainer\(\), false\)/.test(mig),
    cron: /ERST EINSPIELEN, WENN push-cron in der Fassung v1042/.test(cron) && /'adler-tee-heute', '5 \* \* \* \*'/.test(cron) && /"teil":"tee_heute"/.test(cron) && /jobname = 'push-reminders-daily'/.test(cron) && !/sb_publishable/.test(cron),
    pushcron: /teil === "tee_heute"/.test(pc) && /admin\.rpc\("tee_heute_erinnern"\)/.test(pc) && /from\("tee_kanne_nicht"\)/.test(pc) && /nichtNr\.has\(Number\(k\.nr\)\)/.test(pc),
    sicherung: /"tee_kanne_nicht"/.test(liste) && /tee_heute_push:"/.test(views)
  };
  pruef(Object.values(ok).every(Boolean), "e) Migration (RLS, ohne anon, Erinnerung nur service_role, „Ja“ nimmt „Heute nicht“ zurück), Cron erst nach push-cron v1042, push-cron-Tageslauf, Sicherung",
    "e) " + JSON.stringify(ok));
  return h.ergebnis(titel, !probleme.length, probleme.length ? probleme : zeilen);
};
