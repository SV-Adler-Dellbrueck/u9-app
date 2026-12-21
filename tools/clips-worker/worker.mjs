/* Adler-Clips · Cloudflare Worker (v1049, Charles 20.12.2026: „kostenlos, über den Tellerrand“)
   Speichert die Clips vom Spieltag in R2 (Binding CLIPS, EU-Rechtsraum) statt im Supabase-Speicher: 10 GB frei, Ansehen ohne
   Datenverkehrs-Grenze. Der Worker kennt kein Geheimnis von Supabase – er reicht das Anmelde-Token der Eltern an Supabase
   weiter und lässt die Datenbank entscheiden (RLS und RPC clip_darf). Den Schlüssel für Abspiel-Adressen erzeugt er beim ersten
   Gebrauch selbst und legt ihn im Bucket ab (_intern/schluessel); er verlässt den Worker nie.

   Variablen (keine Geheimnisse): SB_URL, SB_KEY (öffentlicher Schlüssel der App), ERLAUBT (Herkunft der App, kommagetrennt).

   PUT    /u/clips/<termin>/<konto>/<name>.(mp4|mov)  Hochladen – nur das eigene Konto, nur wenn clip_darf „darf“ sagt, ≤ 100 MB
   POST   /sign  {pfad}                                Abspiel-Adresse (2 h) – nur für angemeldete Adler-Konten, nur angemeldete Clips
   GET    /v/<pfad>?exp=…&sig=…                        Abspielen mit Range (Spulen), ohne Anmeldung, aber nur mit gültiger Signatur
   DELETE /u/<pfad>                                    Datei löschen – erst nachdem clip_entfernen die Zeile entfernt hat; eigenes
                                                        Konto oder Trainer */
const MAX = 100000000;   // v1051: 100 MB – mehr nimmt ein Worker im kostenlosen Tarif je Anfrage nicht an
const PFAD = /^clips\/\d+\/[0-9a-f-]{36}\/[A-Za-z0-9_-]+\.(mp4|mov)$/;

function cors(req, env) {
  const o = req.headers.get("Origin") || "";
  const ok = String(env.ERLAUBT || "").split(",").map(s => s.trim()).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": ok.includes(o) ? o : (ok[0] || ""),
    "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Range",
    "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges",
    "Vary": "Origin"
  };
}
const antwort = (req, env, status, body, extra) =>
  new Response(body == null ? null : (typeof body === "string" ? body : JSON.stringify(body)),
    { status, headers: { ...cors(req, env), ...(body != null && typeof body !== "string" ? { "Content-Type": "application/json" } : {}), ...(extra || {}) } });

async function sb(env, token, pfad, init) {
  return fetch(env.SB_URL + pfad, { ...(init || {}), headers: { apikey: env.SB_KEY, Authorization: "Bearer " + token, "Content-Type": "application/json", ...((init || {}).headers || {}) } });
}
async function konto(env, req) {
  const a = req.headers.get("Authorization") || "", t = a.startsWith("Bearer ") ? a.slice(7) : "";
  if (!t) return null;
  const r = await sb(env, t, "/auth/v1/user");
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u && u.id ? { id: u.id, token: t } : null;
}
async function rpc(env, token, name, body) {
  const r = await sb(env, token, "/rest/v1/rpc/" + name, { method: "POST", body: JSON.stringify(body || {}) });
  return r.ok ? r.json().catch(() => null) : null;
}
async function zeileDa(env, token, pfad) {
  const r = await sb(env, token, "/rest/v1/termin_clip?select=id&pfad=eq." + encodeURIComponent(pfad));
  if (!r.ok) return null;
  const z = await r.json().catch(() => []);
  return Array.isArray(z) && z.length > 0;
}

async function schluessel(env) {
  let o = await env.CLIPS.get("_intern/schluessel");
  let roh;
  if (o) roh = new Uint8Array(await o.arrayBuffer());
  else {   // erster Gebrauch: nur anlegen, wenn noch keiner da ist – zwei gleichzeitige Erstaufrufe einigen sich auf einen
    roh = crypto.getRandomValues(new Uint8Array(32));
    const neu = await env.CLIPS.put("_intern/schluessel", roh, { onlyIf: { etagDoesNotMatch: "*" } });
    if (!neu) roh = new Uint8Array(await (await env.CLIPS.get("_intern/schluessel")).arrayBuffer());
  }
  return crypto.subtle.importKey("raw", roh, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
async function signatur(env, pfad, exp) { return hex(await crypto.subtle.sign("HMAC", await schluessel(env), new TextEncoder().encode(pfad + "|" + exp))); }

async function hochladen(req, env, pfad) {
  const k = await konto(env, req); if (!k) return antwort(req, env, 401, { fehler: "anmeldung" });
  const [, termin, uid] = pfad.split("/");
  if (uid !== k.id) return antwort(req, env, 403, { fehler: "fremder_pfad" });
  const typ = req.headers.get("Content-Type") || "";
  if (!/^video\/(mp4|quicktime)$/.test(typ)) return antwort(req, env, 415, { fehler: "format" });
  const n = Number(req.headers.get("Content-Length") || 0);
  if (!(n > 0 && n <= MAX)) return antwort(req, env, 413, { fehler: "groesse" });
  const d = await rpc(env, k.token, "clip_darf", { p_termin: Number(termin) });
  if (!d || !d.darf) return antwort(req, env, 403, { fehler: (d && d.grund) || "nicht_erlaubt" });
  if (await env.CLIPS.head(pfad)) return antwort(req, env, 409, { fehler: "vorhanden" });
  await env.CLIPS.put(pfad, req.body, { httpMetadata: { contentType: typ } });
  return antwort(req, env, 201, { ok: true });
}
async function signieren(req, env) {
  const k = await konto(env, req); if (!k) return antwort(req, env, 401, { fehler: "anmeldung" });
  const b = await req.json().catch(() => ({}));
  const pfad = String(b.pfad || "");
  if (!PFAD.test(pfad)) return antwort(req, env, 400, { fehler: "pfad" });
  if (!(await zeileDa(env, k.token, pfad))) return antwort(req, env, 404, { fehler: "unbekannt" });   // RLS: nur Adler-Konten sehen die Zeile
  const exp = Math.floor(Date.now() / 1000) + 7200;
  return antwort(req, env, 200, { url: `/v/${pfad}?exp=${exp}&sig=${await signatur(env, pfad, exp)}` });
}
async function abspielen(req, env, pfad, url) {
  const exp = Number(url.searchParams.get("exp") || 0), sig = url.searchParams.get("sig") || "";
  if (!(exp > Date.now() / 1000) || sig !== await signatur(env, pfad, exp)) return antwort(req, env, 403, "abgelaufen");
  const rg = req.headers.get("Range");
  let range;
  const m = rg && rg.match(/^bytes=(\d*)-(\d*)$/);
  if (m) range = m[1] === "" ? { suffix: Number(m[2]) } : (m[2] === "" ? { offset: Number(m[1]) } : { offset: Number(m[1]), length: Number(m[2]) - Number(m[1]) + 1 });
  const o = await env.CLIPS.get(pfad, range ? { range } : undefined);
  if (!o) return antwort(req, env, 404, "fehlt");
  const h = { "Content-Type": (o.httpMetadata && o.httpMetadata.contentType) || "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600", "Content-Disposition": "inline" };
  if (range && o.range) {
    const off = o.range.offset != null ? o.range.offset : o.size - o.range.suffix, len = o.range.length != null ? o.range.length : o.size - off;
    h["Content-Range"] = `bytes ${off}-${off + len - 1}/${o.size}`; h["Content-Length"] = String(len);
    return new Response(o.body, { status: 206, headers: { ...cors(req, env), ...h } });
  }
  h["Content-Length"] = String(o.size);
  return new Response(o.body, { status: 200, headers: { ...cors(req, env), ...h } });
}
async function loeschen(req, env, pfad) {
  const k = await konto(env, req); if (!k) return antwort(req, env, 401, { fehler: "anmeldung" });
  const da = await zeileDa(env, k.token, pfad);
  if (da !== false) return antwort(req, env, 409, { fehler: "erst_entfernen" });   // Rechte prüft clip_entfernen in der Datenbank
  const eigen = pfad.split("/")[2] === k.id;
  if (!eigen && (await rpc(env, k.token, "clip_rolle", {})) !== "trainer") return antwort(req, env, 403, { fehler: "fremd" });
  await env.CLIPS.delete(pfad);
  return antwort(req, env, 204, null);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return antwort(req, env, 204, null);
    try {
      if (url.pathname === "/sign" && req.method === "POST") return await signieren(req, env);
      const u = url.pathname.match(/^\/(u|v)\/(.+)$/);
      if (!u) return antwort(req, env, 404, "Adler-Clips");
      const pfad = decodeURIComponent(u[2]);
      if (!PFAD.test(pfad)) return antwort(req, env, 400, { fehler: "pfad" });
      if (u[1] === "v" && (req.method === "GET" || req.method === "HEAD")) return await abspielen(req, env, pfad, url);
      if (u[1] === "u" && req.method === "PUT") return await hochladen(req, env, pfad);
      if (u[1] === "u" && req.method === "DELETE") return await loeschen(req, env, pfad);
      return antwort(req, env, 405, { fehler: "methode" });
    } catch (e) {
      return antwort(req, env, 500, { fehler: "intern" });
    }
  }
};
