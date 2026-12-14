/* Edge Function push-send — Trainer schickt eine Mitteilung an Eltern oder Trainer.
   v705 (Version 7): beachtet die Ruhezeit je Empfänger (verteilen).
   v1007 (Version 15): art „nominierung“ – Turnier-Nominierung (dabei / diesmal Pause) nach dem Senden aus der Turnier-Einteilung.
   v1038 (Version 18): art „nominierung“ mit `nur` (Liste von Kind-IDs) – Nachrücken: nur diese Familien bekommen „Nachgerückt“, sonst niemand.
   v728 (Version 8): art „ticker_helfer“ – Mitteilung an ein freigeschaltetes Elternkonto.
   v910 (Version 9): art „grill_dienst“ – die für einen Heimtermin eingeteilten Familien.
   v951 (Version 12): art „grill_zeit“ – dieselben Familien erfahren Grillzeit und ob beide Elternteile vor Ort helfen.
                      art „grill_wahl“ (Trainer stellt auf 1 Familie um), „grill_wahl_fertig“ (Familie hat gewählt) und
                      „grill_wahl_auto“ (Job alle 10 Minuten mit Cron-Geheimnis: wählt nach der Frist und meldet es beiden).
   v956 (Version 13): geteilter Grilldienst – die zweite Familie (dienst_einteilung.geteilt_kind) bekommt dieselben Mitteilungen;
                      „Wir teilen uns die Zeit“ (grill_wahl.geteilt) meldet beiden, dass sie sich die Zeit teilen.

   v643: Die VAPID-Schlüssel standen bis dahin als Konstante im Code dieser Funktion. Jetzt
   liegen sie im Supabase Vault (adler_vapid_public / adler_vapid_private) und werden über
   die RPC adler_geheimnis gelesen, die nur die service_role ausführen darf. Im Repo steht
   deshalb kein Schlüssel – der öffentliche steht zusätzlich in core.js (VAPID_PUBLIC). */
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function geheimnis(admin: any, name: string): Promise<string> {
  const { data, error } = await admin.rpc("adler_geheimnis", { p_name: name });
  if (error || !data) throw new Error("Schlüssel " + name + " fehlt im Vault");
  return data as string;
}
let vapidGesetzt = false;
async function vapid(admin: any) {
  if (vapidGesetzt) return;
  webpush.setVapidDetails("mailto:trainer@adler-dellbrueck.de",
    await geheimnis(admin, "adler_vapid_public"), await geheimnis(admin, "adler_vapid_private"));
  vapidGesetzt = true;
}


/* v705: Ruhezeit je Konto (Tabelle push_ruhezeit; ohne eigene Wahl Eltern 21:30–7, Trainer keine).
   Wer gerade ruht, bekommt nichts aufs Handy – die Meldung wartet in push_warteschlange (je Konto
   und Art eine, die neuere ersetzt die ältere) und geht im 5-Minuten-Lauf rufe-push nach dem Ende
   der Ruhezeit raus. Die Test-Meldung an das eigene Gerät ist davon ausgenommen. */
async function verteilen(admin: any, subs: any[], payload: any) {
  const ids = [...new Set((subs || []).map((s: any) => s.user_id).filter(Boolean))];
  const { data: r } = ids.length ? await admin.rpc("push_ruhende", { p_users: ids }) : { data: [] };
  const ruht = new Set(((r || []) as any[]).map((x: any) => x.user_id));
  const warten = [...ruht].map((u) => ({ user_id: u, tag: String(payload.tag || "adler"), payload, erstellt_am: new Date().toISOString() }));
  if (warten.length) await admin.from("push_warteschlange").upsert(warten, { onConflict: "user_id,tag" });
  let sent = 0; const gone: string[] = []; const schon = new Set<string>();
  for (const s of subs || []) {
    if (ruht.has(s.user_id)) continue;
    // v705: Ein Handy kann mehreren Konten gehören (Trainer und Elternteil) – dieselbe Meldung nur einmal
    if (schon.has(s.endpoint)) continue; schon.add(s.endpoint);
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } } as any, JSON.stringify(payload)); sent++; }
    catch (err: any) { const c = err?.statusCode; if (c === 404 || c === 410 || c === 403) gone.push(s.endpoint); }
  }
  if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);
  return { sent, wartet: warten.length, removed: gone.length };
}

/* v951: Konten der Familien zu Kinder-IDs (über eltern_kinder → profiles) */
async function familienKonten(admin: any, kinder: number[]) {
  kinder = [...new Set(kinder.filter((k) => k != null).map(Number))];
  if (!kinder.length) return { ids: [] as string[], familien: 0 };
  const { data: ek } = await admin.from("eltern_kinder").select("email,spieler_id").in("spieler_id", kinder);
  const mails = [...new Set((ek || []).map((x: any) => String(x.email || "").toLowerCase()).filter(Boolean))];
  const { data: profs } = mails.length ? await admin.from("profiles").select("id").in("email", mails) : { data: [] };
  return { ids: (profs || []).map((p: any) => p.id) as string[], familien: new Set((ek || []).map((x: any) => x.spieler_id)).size };
}
const grillTag = (datum: string) => new Date(datum + "T00:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
/* v951: Ergebnis einer Wahl beiden Familien melden – genau einmal (termine.grill_wahl.gemeldet) */
async function grillWahlMelden(admin: any, tid: number) {
  const { data: t } = await admin.from("termine").select("id,datum,grill_wahl").eq("id", tid).maybeSingle();
  const w = t?.grill_wahl; if (!t || !w || w.gemeldet) return { sent: 0 };
  await admin.from("termine").update({ grill_wahl: { ...w, gemeldet: true } }).eq("id", tid);
  await vapid(admin);
  const dat = grillTag(t.datum); let sent = 0;
  if (w.geteilt) {   // v956: beide Familien bleiben, jede hilft die halbe Zeit
    const k = await familienKonten(admin, [w.bleibt, w.mit]);
    if (k.ids.length) {
      const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", k.ids);
      sent += (await verteilen(admin, subs || [], { title: "🔥 Grillhütte " + dat, body: "Ihr teilt euch die Grillhütte mit der anderen Familie – jede hilft die halbe Zeit. Danke!", url: "./eltern/?portal", tag: "adler-grillwahl-" + tid })).sent;
    }
    return { sent };
  }
  const b = await familienKonten(admin, [w.bleibt]);
  if (b.ids.length) {
    const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", b.ids);
    sent += (await verteilen(admin, subs || [], { title: "🔥 Grillhütte " + dat, body: w.auto ? "Die App hat gewählt: Ihr übernehmt die Grillhütte. Danke!" : "Ihr übernehmt die Grillhütte. Danke!", url: "./eltern/?portal", tag: "adler-grillwahl-" + tid })).sent;
  }
  const g = await familienKonten(admin, [w.weg]);
  if (g.ids.length) {
    const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", g.ids);
    sent += (await verteilen(admin, subs || [], { title: "🔥 Grillhütte " + dat, body: "Die andere Familie übernimmt – ihr müsst nichts tun und seid bei der nächsten Einteilung wieder dabei.", url: "./eltern/?portal", tag: "adler-grillwahl-" + tid })).sent;
  }
  return { sent };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey);

    /* v951: Job „adler-grill-wahl“ (alle 10 Minuten, Cron-Geheimnis aus dem Vault) – vor der Anmeldeprüfung, denn der Job hat
       kein Benutzerkonto. Wählt nach der Frist (grill_wahl_auto) und meldet beiden Familien das Ergebnis. */
    if (req.headers.get("x-cron-secret")) {
      let cron = ""; try { cron = await geheimnis(admin, "adler_cron_secret"); } catch (_e) { return json({ error: "forbidden" }, 403); }
      if (req.headers.get("x-cron-secret") !== cron) return json({ error: "forbidden" }, 403);
      const b = await req.json().catch(() => ({}));
      if (b.art !== "grill_wahl_auto") return json({ error: "unbekannt" }, 400);
      const { data: gew, error } = await admin.rpc("grill_wahl_auto");
      if (error) return json({ error: error.message }, 500);
      let sent = 0; for (const g of (gew || []) as any[]) sent += (await grillWahlMelden(admin, Number(g.termin_id))).sent;
      return json({ ok: true, gewaehlt: (gew || []).length, sent });
    }

    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: userData } = await admin.auth.getUser(jwt);
    const uid = userData?.user?.id;
    if (!uid) return json({ error: "auth erforderlich" }, 401);

    const { data: prof } = await admin.from("profiles").select("role").eq("id", uid).single();
    const body = await req.json().catch(() => ({}));

    /* v695: Test-Meldung an das EIGENE Gerät. Darf jede angemeldete Person (Trainer und Eltern),
       geht aber nur an Abos dieses Kontos – mit Endpunkt nur an genau dieses Gerät – und hat
       einen festen Text. Damit kann niemand anderen etwas schicken. */
    if (body.art === "test") {
      let q = admin.from("push_subscriptions").select("endpoint,p256dh,auth").eq("user_id", uid);
      if (body.endpoint) q = q.eq("endpoint", String(body.endpoint));
      const { data: subs } = await q;
      if (!subs || !subs.length) return json({ error: "Auf diesem Gerät sind keine Benachrichtigungen angemeldet." }, 404);
      await vapid(admin);
      // v696: Ziel ist die App, aus der der Test kam – nur die drei Einstiege sind erlaubt
      const ziel = /^\.\/(eltern|trainer|kinder)\/$/.test(String(body.url || "")) ? String(body.url) : "./";
      const payload = { title: "🔔 Test-Benachrichtigung", body: "Es klappt – so kommen Meldungen vom Team auf dieses Handy.", url: ziel, tag: "adler-test" };
      let sent = 0; const gone: string[] = [];
      for (const s of subs) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } } as any, JSON.stringify(payload)); sent++; }
        catch (err: any) { const c = err?.statusCode; if (c === 404 || c === 410 || c === 403) gone.push(s.endpoint); }
      }
      if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);
      if (!sent) return json({ error: "Das Gerät ist nicht mehr erreichbar – bitte Benachrichtigungen aus- und wieder einschalten.", removed: gone.length }, 410);
      return json({ ok: true, sent });
    }

    /* v664: Erinnerung der Kasse. Darf das Trainerteam und wer in kasse_team steht. Der Text
       ist fest, die Empfaenger ergeben sich aus der Datenbank (Familien mit offener Umlage) –
       die Kasse kann damit keine beliebige Mitteilung an alle schicken. Hoechstens einmal
       in 20 Stunden (team_config.kasse_erinnert_am). */
    if (body.art === "kasse_erinnerung") {
      const email = (userData?.user?.email || "").toLowerCase();
      let darf = prof?.role === "trainer";
      if (!darf && email) {
        const { data: kt } = await admin.from("kasse_team").select("email").eq("email", email).maybeSingle();
        darf = !!kt;
      }
      if (!darf) return json({ error: "Nur die Kasse darf erinnern." }, 403);
      const { data: tc } = await admin.from("team_config").select("kasse_erinnert_am").eq("id", 1).maybeSingle();
      const zuletzt = tc?.kasse_erinnert_am ? new Date(tc.kasse_erinnert_am).getTime() : 0;
      if (Date.now() - zuletzt < 20 * 3600 * 1000) return json({ error: "Heute wurde schon erinnert – morgen wieder." }, 429);

      const { data: umlagen } = await admin.from("kasse_umlagen").select("id").eq("aktiv", true);
      const { data: kinder } = await admin.from("kader").select("id").or("aktiv.is.null,aktiv.eq.true");
      const { data: zahl } = await admin.from("kasse_zahlung").select("umlage_id,spieler_id");
      const bezahlt = new Set((zahl || []).map((z: any) => z.umlage_id + "_" + z.spieler_id));
      const offen = (kinder || []).filter((k: any) => (umlagen || []).some((u: any) => !bezahlt.has(u.id + "_" + k.id))).map((k: any) => k.id);
      if (!offen.length) return json({ ok: true, familien: 0, sent: 0 });
      const { data: ek } = await admin.from("eltern_kinder").select("email,spieler_id").in("spieler_id", offen);
      const mails = [...new Set((ek || []).map((x: any) => String(x.email || "").toLowerCase()).filter(Boolean))];
      const familien = new Set((ek || []).map((x: any) => x.spieler_id)).size;
      const { data: profs } = mails.length ? await admin.from("profiles").select("id").in("email", mails) : { data: [] };
      const ids = (profs || []).map((p: any) => p.id);
      await admin.from("team_config").upsert({ id: 1, kasse_erinnert_am: new Date().toISOString() }, { onConflict: "id" });
      if (!ids.length) return json({ ok: true, familien, sent: 0 });
      await vapid(admin);
      const payload = { title: "💰 Mannschaftskasse", body: "Bei euch ist noch ein Beitrag offen. Details im Eltern-Bereich unter „Mehr vom Team“.", url: "./?portal", tag: "adler-kasse" };
      const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", ids);
      const v = await verteilen(admin, subs || [], payload);
      return json({ ok: true, familien, sent: v.sent, wartet: v.wartet });
    }

    /* v702 (Version 6): Erinnerung an die Familien, deren Kind für DIESEN Termin noch keine
       Rückmeldung hat. Vorher schickte der Knopf „Als Push“ über den allgemeinen Weg an alle
       Eltern – auch an die, die längst geantwortet hatten. Empfänger ergeben sich aus der
       Datenbank, der Text ist fest; senden darf nur das Trainerteam. */
    /* v1007 (Version 15): Nominierung eines Turniers. Charles 06.12.: „Eltern werden informiert, wenn wir als Trainer die
       Nominierung aus dem Termin aktiv rausschicken.“ Nur das Trainerteam; nur nach dem Senden (termine.nominierung_gesendet_at).
       Je zugesagtem Kind eine feste Nachricht: dabei oder diesmal Pause – ohne Namen, die Ruhezeit gilt wie überall. */
    if (body.art === "nominierung") {
      if (!prof || prof.role !== "trainer") return json({ error: "nur Trainer duerfen benachrichtigen" }, 403);
      const tid = Number(body.termin_id);
      if (!Number.isFinite(tid) || tid <= 0) return json({ error: "Termin fehlt" }, 400);
      const { data: t } = await admin.from("termine").select("id,typ,titel,datum,uhrzeit,treffzeit,platz_status,nominierung_gesendet_at").eq("id", tid).maybeSingle();
      if (!t) return json({ error: "Termin nicht gefunden" }, 404);
      if ((t as any).platz_status === "abgesagt") return json({ error: "Der Termin fällt aus." }, 409);
      if (!(t as any).nominierung_gesendet_at) return json({ error: "Die Nominierung ist noch nicht freigegeben." }, 409);
      const { data: nom } = await admin.from("nominierungen").select("data").eq("datum", t.datum + "__nom").maybeSingle();
      const d: any = (nom && (nom as any).data) || {};
      const { data: kinder } = await admin.from("kader").select("id,name").or("aktiv.is.null,aktiv.eq.true");
      const { data: rm } = await admin.from("rueckmeldungen").select("spieler_id").eq("termin_id", tid).eq("status", "zugesagt");
      const zu = new Set((rm || []).map((x: any) => x.spieler_id));
      const st = (k: any) => d[String(k.id)] ?? d[k.name] ?? null;
      /* v1038 (Charles 14.12.): Nachrücken nach dem Senden – nur die nachgerückten Kinder (zugesagt und „dabei“) bekommen eine
         Nachricht, alle anderen nichts. */
      const nur = Array.isArray(body.nur) ? new Set(body.nur.map((x: any) => Number(x)).filter((x: number) => Number.isFinite(x) && x > 0)) : null;
      if (nur) { if (!nur.size) return json({ error: "Kein Kind angegeben" }, 400); }
      const dabei = (kinder || []).filter((k: any) => zu.has(k.id) && st(k) === "dabei" && (!nur || nur.has(k.id))).map((k: any) => k.id);
      let pause = (kinder || []).filter((k: any) => zu.has(k.id) && st(k) === "nicht").map((k: any) => k.id);
      if (nur) pause = [];
      await vapid(admin);
      const dat = grillTag(t.datum), was = t.titel || "Turnier";
      const treff = (t as any).treffzeit ? " Treffen " + String((t as any).treffzeit).slice(0, 5) + " Uhr." : "";
      let sent = 0, familien = 0;
      const a = await familienKonten(admin, dabei);
      if (a.ids.length) { const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", a.ids);
        sent += (await verteilen(admin, subs || [], (nur
          ? { title: "🏆 Nachgerückt: " + was, body: `Ein Platz ist frei geworden – euer Kind ist am ${dat} dabei.${treff} Alles Weitere steht im Termin.`, url: "./eltern/?portal", tag: "adler-nom-" + tid + "-d" }
          : { title: "🏆 Nominiert: " + was, body: `Euer Kind ist am ${dat} dabei.${treff} Alles Weitere steht im Termin.`, url: "./eltern/?portal", tag: "adler-nom-" + tid + "-d" }))).sent; }
      const b = await familienKonten(admin, pause);
      if (b.ids.length) { const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", b.ids);
        sent += (await verteilen(admin, subs || [], { title: "🏆 " + was + " – diesmal Pause", body: `Der Kader am ${dat} ist voll – euer Kind pausiert diesmal und ist beim nächsten Turnier wieder an der Reihe.`, url: "./eltern/?portal", tag: "adler-nom-" + tid + "-p" })).sent; }
      familien = a.familien + b.familien;
      return json({ ok: true, familien, dabei: dabei.length, pause: pause.length, sent });
    }

    if (body.art === "rsvp_offen") {
      if (!prof || prof.role !== "trainer") return json({ error: "nur Trainer duerfen erinnern" }, 403);
      const tid = Number(body.termin_id);
      if (!Number.isFinite(tid) || tid <= 0) return json({ error: "Termin fehlt" }, 400);
      const { data: t } = await admin.from("termine").select("id,typ,titel,gegner,datum,uhrzeit,platz_status").eq("id", tid).maybeSingle();
      if (!t) return json({ error: "Termin nicht gefunden" }, 404);
      /* v1003 (Charles 06.12.): an einen abgesagten Termin wird nicht erinnert. */
      if ((t as any).platz_status === "abgesagt") return json({ error: "Der Termin fällt aus – eine Erinnerung braucht es nicht." }, 409);
      const { data: kinder } = await admin.from("kader").select("id").or("aktiv.is.null,aktiv.eq.true");
      const { data: rm } = await admin.from("rueckmeldungen").select("spieler_id").eq("termin_id", tid);
      const geantwortet = new Set((rm || []).map((x: any) => x.spieler_id));
      const offen = (kinder || []).map((k: any) => k.id).filter((id: number) => !geantwortet.has(id));
      if (!offen.length) return json({ ok: true, familien: 0, sent: 0 });
      const { data: ek } = await admin.from("eltern_kinder").select("email,spieler_id").in("spieler_id", offen);
      const mails = [...new Set((ek || []).map((x: any) => String(x.email || "").toLowerCase()).filter(Boolean))];
      const familien = new Set((ek || []).map((x: any) => x.spieler_id)).size;
      const { data: profs } = mails.length ? await admin.from("profiles").select("id").in("email", mails) : { data: [] };
      const ids = (profs || []).map((p: any) => p.id);
      if (!ids.length) return json({ ok: true, familien, sent: 0 });
      await vapid(admin);
      const art: Record<string, string> = { training: "Training", spiel: "Spiel", turnier: "Festival" };
      const was = t.titel || t.gegner || art[t.typ] || "Termin";
      const dat = new Date(t.datum + "T00:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
      const zeit = t.uhrzeit ? " um " + String(t.uhrzeit).slice(0, 5) + " Uhr" : "";
      const payload = { title: "📬 Bitte kurz rückmelden", body: `${was} am ${dat}${zeit} – eine kurze Zu- oder Absage hilft bei der Planung.`, url: "./eltern/?rsvp=" + tid, tag: "reminder" };
      const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", ids);
      const v = await verteilen(admin, subs || [], payload);
      return json({ ok: true, familien, offen: offen.length, sent: v.sent, wartet: v.wartet });
    }

    /* v910 (Version 9): Grillhütten-Dienst. PO 20.11.: „Die Eltern, die es betrifft, sollten direkt informiert werden per
       Push.“ Nur das Trainerteam; Empfänger sind die Familien, die für DIESEN Heimtermin in dienst_einteilung stehen
       (eingeteilt oder übernommen) – auf Wunsch nur die übergebenen Kinder (frisch eingeteilt oder umgebucht). Fester
       Text, keine freie Mitteilung. Ruhezeit wie überall (verteilen). */
    if (body.art === "grill_dienst") {
      if (!prof || prof.role !== "trainer") return json({ error: "nur Trainer duerfen benachrichtigen" }, 403);
      const tid = Number(body.termin_id);
      if (!Number.isFinite(tid) || tid <= 0) return json({ error: "Termin fehlt" }, 400);
      const { data: t } = await admin.from("termine").select("id,typ,titel,gegner,datum,uhrzeit").eq("id", tid).maybeSingle();
      if (!t) return json({ error: "Termin nicht gefunden" }, 404);
      const { data: ds } = await admin.from("dienst_einteilung").select("kind_id,status,uebernommen_kind,geteilt_kind").eq("termin_id", tid).eq("dienst", "grillhuette");
      let kinder = (ds || []).flatMap((d: any) => [d.status === "uebernommen" && d.uebernommen_kind != null ? d.uebernommen_kind : d.kind_id, d.geteilt_kind]).filter((x: any) => x != null);
      const nur = Array.isArray(body.kind_ids) ? body.kind_ids.map(Number).filter(Number.isFinite) : null;
      if (nur) kinder = kinder.filter((k: number) => nur.includes(Number(k)));
      kinder = [...new Set(kinder)];
      if (!kinder.length) return json({ ok: true, familien: 0, sent: 0 });
      const { data: ek } = await admin.from("eltern_kinder").select("email,spieler_id").in("spieler_id", kinder);
      const mails = [...new Set((ek || []).map((x: any) => String(x.email || "").toLowerCase()).filter(Boolean))];
      const familien = new Set((ek || []).map((x: any) => x.spieler_id)).size;
      const { data: profs } = mails.length ? await admin.from("profiles").select("id").in("email", mails) : { data: [] };
      const ids = (profs || []).map((p: any) => p.id);
      if (!ids.length) return json({ ok: true, familien, sent: 0, ohne_konto: kinder.length });
      await vapid(admin);
      const dat = new Date(t.datum + "T00:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
      const was = t.typ === "turnier" ? (t.titel || "Turnier") : ("Heimspiel" + (t.gegner ? " gegen " + t.gegner : ""));
      const payload = { title: "🔥 Grillhütte", body: `Ihr seid am ${dat} dran (${was}). Könnt ihr nicht? Im Eltern-Bereich „Ersatz suchen“.`, url: "./eltern/?portal", tag: "adler-grill-" + tid };
      const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", ids);
      const v = await verteilen(admin, subs || [], payload);
      return json({ ok: true, familien, sent: v.sent, wartet: v.wartet });
    }

    /* v951 (Version 12): Grillzeit und „beide Elternteile vor Ort“ – Charles 22.11.: „Die finale Uhrzeit und ob beide Eltern vor
       Ort helfen müssen, erhalten wir erst einen Tag vorher.“ Das Trainerteam trägt es am Termin ein (termine.grill_zeit,
       termine.grill_beide); Empfänger wie bei grill_dienst: die eingeteilten bzw. übernehmenden Familien. Fester Text. */
    if (body.art === "grill_zeit") {
      if (!prof || prof.role !== "trainer") return json({ error: "nur Trainer duerfen benachrichtigen" }, 403);
      const tid = Number(body.termin_id);
      if (!Number.isFinite(tid) || tid <= 0) return json({ error: "Termin fehlt" }, 400);
      const { data: t } = await admin.from("termine").select("id,datum,grill_zeit,grill_beide").eq("id", tid).maybeSingle();
      if (!t) return json({ error: "Termin nicht gefunden" }, 404);
      const { data: ds } = await admin.from("dienst_einteilung").select("kind_id,status,uebernommen_kind,geteilt_kind").eq("termin_id", tid).eq("dienst", "grillhuette");
      const kinder = [...new Set((ds || []).flatMap((d: any) => [d.status === "uebernommen" && d.uebernommen_kind != null ? d.uebernommen_kind : d.kind_id, d.geteilt_kind]).filter((x: any) => x != null))];
      if (!kinder.length) return json({ ok: true, familien: 0, sent: 0 });
      const { data: ek } = await admin.from("eltern_kinder").select("email,spieler_id").in("spieler_id", kinder);
      const mails = [...new Set((ek || []).map((x: any) => String(x.email || "").toLowerCase()).filter(Boolean))];
      const familien = new Set((ek || []).map((x: any) => x.spieler_id)).size;
      const { data: profs } = mails.length ? await admin.from("profiles").select("id").in("email", mails) : { data: [] };
      const ids = (profs || []).map((p: any) => p.id);
      if (!ids.length) return json({ ok: true, familien, sent: 0 });
      await vapid(admin);
      const dat = new Date(t.datum + "T00:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
      const zeit = String(t.grill_zeit || "").trim();
      const beide = t.grill_beide === true ? "Bitte beide Elternteile vor Ort." : t.grill_beide === false ? "Ein Elternteil genügt." : "";
      const payload = { title: "🔥 Grillhütte " + dat, body: `${zeit ? "Grillhütte " + zeit + " Uhr." : "Die Uhrzeit folgt noch."}${beide ? " " + beide : ""} Danke, dass ihr helft!`, url: "./eltern/?portal", tag: "adler-grillzeit-" + tid };
      const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", ids);
      const v = await verteilen(admin, subs || [], payload);
      return json({ ok: true, familien, sent: v.sent, wartet: v.wartet });
    }

    /* v951: Trainer stellt einen Termin auf 1 Familie um, zwei sind eingeteilt – beide sollen sich in der App einigen. */
    if (body.art === "grill_wahl") {
      if (!prof || prof.role !== "trainer") return json({ error: "nur Trainer duerfen benachrichtigen" }, 403);
      const tid = Number(body.termin_id);
      if (!Number.isFinite(tid) || tid <= 0) return json({ error: "Termin fehlt" }, 400);
      const { data: t } = await admin.from("termine").select("id,datum").eq("id", tid).maybeSingle();
      if (!t) return json({ error: "Termin nicht gefunden" }, 404);
      const { data: ds } = await admin.from("dienst_einteilung").select("kind_id,status,uebernommen_kind,geteilt_kind").eq("termin_id", tid).eq("dienst", "grillhuette");
      const k = await familienKonten(admin, (ds || []).flatMap((d: any) => [d.status === "uebernommen" && d.uebernommen_kind != null ? d.uebernommen_kind : d.kind_id, d.geteilt_kind]));
      if (!k.ids.length) return json({ ok: true, familien: k.familien, sent: 0 });
      const { data: frist } = await admin.rpc("grill_frist", { p_termin: tid });
      const bis = frist ? new Date(frist).toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit" }) : "kurz vorher";
      await vapid(admin);
      const payload = { title: "🔥 Grillhütte " + grillTag(t.datum), body: `Nur eine Familie wird gebraucht. Einigt euch in der App bis ${bis} Uhr – sonst wählt die App.`, url: "./eltern/?portal", tag: "adler-grillwahl-" + tid };
      const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", k.ids);
      const v = await verteilen(admin, subs || [], payload);
      return json({ ok: true, familien: k.familien, sent: v.sent, wartet: v.wartet });
    }

    /* v951: Eine Familie hat gewählt (RPC grill_wahl). Gemeldet wird, was in termine.grill_wahl steht – nur einmal und nur
       innerhalb von 15 Minuten nach der Wahl; der Aufrufer muss zu einer der beiden Familien gehören. */
    if (body.art === "grill_wahl_fertig") {
      const tid = Number(body.termin_id);
      if (!Number.isFinite(tid) || tid <= 0) return json({ error: "Termin fehlt" }, 400);
      const { data: t } = await admin.from("termine").select("grill_wahl").eq("id", tid).maybeSingle();
      const w = t?.grill_wahl;
      if (!w || w.gemeldet || Date.now() - new Date(w.wann).getTime() > 15 * 60 * 1000) return json({ ok: true, sent: 0 });
      const email = (userData?.user?.email || "").toLowerCase();
      const { data: ek } = email ? await admin.from("eltern_kinder").select("spieler_id").ilike("email", email) : { data: [] };
      const meine = new Set((ek || []).map((x: any) => Number(x.spieler_id)));
      if (!meine.has(Number(w.bleibt)) && !meine.has(Number(w.weg)) && !meine.has(Number(w.mit))) return json({ error: "nicht beteiligt" }, 403);
      return json({ ok: true, ...(await grillWahlMelden(admin, tid)) });
    }

    /* v728 (Version 8): Ticker-Helfer freigeschaltet. Nur das Trainerteam, nur an das Konto, das für
       diesen Spieltag in ticker_helfer steht, fester Text – keine freie Mitteilung an Einzelne. */
    if (body.art === "ticker_helfer") {
      if (!prof || prof.role !== "trainer") return json({ error: "nur Trainer duerfen freischalten" }, 403);
      const datum = String(body.datum || ""), team = Number(body.team) || 1, email = String(body.email || "").toLowerCase();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || !email) return json({ error: "Angaben fehlen" }, 400);
      // ilike sucht ohne Groß/klein, „_“ wäre dort ein Platzhalter – deshalb danach exakt vergleichen
      const { data: hs } = await admin.from("ticker_helfer").select("email").eq("datum", datum).eq("team", team).ilike("email", email);
      if (!(hs || []).some((x: any) => String(x.email).toLowerCase() === email)) return json({ error: "nicht freigeschaltet" }, 404);
      const { data: profs } = await admin.from("profiles").select("id,email").ilike("email", email);
      const ids = (profs || []).filter((p: any) => String(p.email || "").toLowerCase() === email).map((p: any) => p.id);
      if (!ids.length) return json({ ok: true, sent: 0 });
      await vapid(admin);
      const tag = new Date(datum + "T00:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
      const payload = { title: "📝 Du bist Ticker-Helfer", body: `Das Trainerteam hat dich für den Liveticker am ${tag}${team > 1 ? " (Adler " + team + ")" : ""} eingeteilt. Am Spieltag tippst du in der Eltern-App auf „Ticker bedienen“.`, url: "./eltern/?portal", tag: "adler-ticker-helfer" };
      const { data: subs } = await admin.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", ids);
      const v = await verteilen(admin, subs || [], payload);
      return json({ ok: true, sent: v.sent, wartet: v.wartet });
    }

    if (!prof || prof.role !== "trainer") return json({ error: "nur Trainer duerfen senden" }, 403);

    await vapid(admin);
    const audience = body.audience || "parents"; // parents | trainers | all
    const payload = {
      title: (body.title || "SV Adler Dellbrueck U9").toString().slice(0, 120),
      body: (body.body || "").toString().slice(0, 400),
      url: (body.url || "./").toString(),
      tag: (body.tag || "adler").toString(),
    };

    let q = admin.from("push_subscriptions").select("endpoint,p256dh,auth,rolle,user_id");
    if (audience === "parents") q = q.eq("rolle", "parent");
    else if (audience === "trainers") q = q.eq("rolle", "trainer");
    const { data: subs } = await q;
    const v = await verteilen(admin, subs || [], payload);
    return json({ ok: true, sent: v.sent, wartet: v.wartet, removed: v.removed, total: (subs || []).length });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
