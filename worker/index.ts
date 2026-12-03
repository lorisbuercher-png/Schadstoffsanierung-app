/* B&B Baustellenordner – Cloudflare Worker
   - liefert die App (statischer Export unter ./out) aus
   - /api: Anmeldung über Cloudflare Access, versioniertes Speichern mit Konfliktschutz,
     Rollen (Projektleitung/Vorarbeiter), unveränderbare Historie, Dateien in R2
   - täglich eine Sicherung aller Daten in R2 */

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  DATEIEN: R2Bucket;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  ERLAUBTE_DOMAIN: string;
  ADMIN_EMAILS: string;
  /** Nur lokal (.dev.vars): Anmeldung ohne Access für Tests */
  ENTWICKLUNG?: string;
  DEV_EMAIL?: string;
}
type Benutzer = { email: string; name: string | null; rolle: "admin" | "vorarbeiter"; aktiv: number };

const SICHERHEIT: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "X-Robots-Tag": "noindex, nofollow",
};
const KEY = /^(v2-stamm|v2-bs-[A-Za-z0-9_-]{1,80})$/;
const PFAD = /^[A-Za-z0-9_-]{1,80}\/[A-Za-z0-9._-]{1,160}$/;
const KOPF = ["id", "nr", "name", "adresse", "ort", "start", "ende", "art", "bauherr", "fachbauleitung", "team", "angelegt"];
const MAX_DATENSATZ = 1_900_000;
const MAX_DATEI = 25 * 1024 * 1024;

const json = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SICHERHEIT } });
const fehler = (text: string, status: number, extra: Record<string, unknown> = {}) => json({ fehler: text, ...extra }, status);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await api(request, env, url); }
      catch (e) { console.error("API-Fehler", e); return fehler("Interner Fehler", 500); }
    }
    const antwort = await env.ASSETS.fetch(request);
    const neu = new Response(antwort.body, antwort);
    Object.entries(SICHERHEIT).forEach(([k, v]) => neu.headers.set(k, v));
    if ((neu.headers.get("content-type") || "").includes("text/html")) neu.headers.set("cache-control", "no-cache");
    return neu;
  },

  async scheduled(_c: ScheduledController, env: Env): Promise<void> {
    const { results } = await env.DB.prepare("SELECT key, value, version, updated_by, updated_at FROM app_records ORDER BY key").all();
    const { results: benutzer } = await env.DB.prepare("SELECT email, name, rolle, aktiv FROM benutzer").all();
    const tag = new Date().toISOString().slice(0, 10);
    await env.DATEIEN.put(`sicherungen/${tag}.json`, JSON.stringify({ erstellt: new Date().toISOString(), datensaetze: results, benutzer }), { httpMetadata: { contentType: "application/json" } });
  },
};

/* ---------- Anmeldung ---------- */
let zertifikate: { keys: (JsonWebKey & { kid: string })[]; zeit: number } | null = null;
const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

async function accessPruefen(token: string, env: Env): Promise<{ email?: string; name?: string } | null> {
  const teile = token.split(".");
  if (teile.length !== 3) return null;
  const kopf = JSON.parse(new TextDecoder().decode(b64url(teile[0])));
  const inhalt = JSON.parse(new TextDecoder().decode(b64url(teile[1])));
  if (!zertifikate || Date.now() - zertifikate.zeit > 3600_000 || !zertifikate.keys.some((k) => k.kid === kopf.kid)) {
    const r = await fetch(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`);
    zertifikate = { keys: ((await r.json()) as { keys: (JsonWebKey & { kid: string })[] }).keys, zeit: Date.now() };
  }
  const jwk = zertifikate.keys.find((k) => k.kid === kopf.kid);
  if (!jwk || kopf.alg !== "RS256") return null;
  const schluessel = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", schluessel, b64url(teile[2]), new TextEncoder().encode(`${teile[0]}.${teile[1]}`));
  const aud = Array.isArray(inhalt.aud) ? inhalt.aud : [inhalt.aud];
  if (!ok || !aud.includes(env.ACCESS_AUD) || inhalt.iss !== `https://${env.ACCESS_TEAM_DOMAIN}` || !(inhalt.exp * 1000 > Date.now())) return null;
  return inhalt;
}
function cookie(request: Request, name: string) {
  return (request.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || null;
}

async function anmelden(request: Request, env: Env): Promise<Benutzer | Response> {
  let email: string | null = null, name: string | null = null;
  if (env.ENTWICKLUNG === "1") {
    email = request.headers.get("x-test-email") || env.DEV_EMAIL || null;
  } else {
    if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return fehler("Die Anmeldung (Cloudflare Access) ist noch nicht eingerichtet.", 503);
    const token = request.headers.get("cf-access-jwt-assertion") || cookie(request, "CF_Authorization");
    const inhalt = token ? await accessPruefen(token, env).catch(() => null) : null;
    email = inhalt?.email || null; name = inhalt?.name || null;
  }
  if (!email) return fehler("Bitte anmelden.", 401);
  email = email.toLowerCase();
  if (!email.endsWith(`@${env.ERLAUBTE_DOMAIN.toLowerCase()}`)) return fehler("Nur Konten der Firma sind zugelassen.", 403);
  let b = await env.DB.prepare("SELECT email, name, rolle, aktiv FROM benutzer WHERE email = ?").bind(email).first<Benutzer>();
  if (!b) {
    const admins = env.ADMIN_EMAILS.split(",").map((x) => x.trim().toLowerCase());
    const rolle = admins.includes(email) ? "admin" : "vorarbeiter";
    await env.DB.prepare("INSERT OR IGNORE INTO benutzer (email, name, rolle, aktiv, erstellt) VALUES (?, ?, ?, 1, ?)").bind(email, name || email.split("@")[0], rolle, new Date().toISOString()).run();
    b = await env.DB.prepare("SELECT email, name, rolle, aktiv FROM benutzer WHERE email = ?").bind(email).first<Benutzer>();
  }
  if (!b || !b.aktiv) return fehler("Dieses Konto ist gesperrt. Bitte die Projektleitung kontaktieren.", 403);
  return b;
}

/* ---------- API ---------- */
async function api(request: Request, env: Env, url: URL): Promise<Response> {
  const b = await anmelden(request, env);
  if (b instanceof Response) return b;
  const pfad = url.pathname;

  if (pfad === "/api/ich" && request.method === "GET") return json({ email: b.email, name: b.name || b.email, rolle: b.rolle });

  if (pfad === "/api/records" && request.method === "GET") {
    const keys = url.searchParams.get("keys");
    if (keys) {
      const liste = keys.split(",").filter((k) => KEY.test(k)).slice(0, 50);
      if (!liste.length) return json([]);
      const { results } = await env.DB.prepare(`SELECT key, value, version FROM app_records WHERE key IN (${liste.map(() => "?").join(",")})`).bind(...liste).all();
      return json(results);
    }
    const { results } = await env.DB.prepare("SELECT key, value, version FROM app_records WHERE key LIKE 'v2-%' ORDER BY key").all();
    return json(results);
  }

  if (pfad === "/api/records" && request.method === "POST") return speichern(request, env, b);

  if (pfad === "/api/benutzer") {
    if (b.rolle !== "admin") return fehler("Nur für die Projektleitung.", 403);
    if (request.method === "GET") return json((await env.DB.prepare("SELECT email, name, rolle, aktiv, erstellt FROM benutzer ORDER BY email").all()).results);
    if (request.method === "POST") {
      const d = (await request.json()) as { email?: string; name?: string; rolle?: string; aktiv?: boolean };
      const email = String(d.email || "").toLowerCase();
      if (!email.endsWith(`@${env.ERLAUBTE_DOMAIN.toLowerCase()}`)) return fehler("Ungültige E-Mail.", 400);
      if (email === b.email && (d.aktiv === false || d.rolle === "vorarbeiter")) return fehler("Du kannst dich nicht selbst sperren oder herabstufen.", 400);
      const rolle = d.rolle === "admin" ? "admin" : "vorarbeiter";
      await env.DB.prepare("INSERT INTO benutzer (email, name, rolle, aktiv, erstellt) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(email) DO UPDATE SET name = COALESCE(?2, name), rolle = ?3, aktiv = ?4")
        .bind(email, d.name ?? null, rolle, d.aktiv === false ? 0 : 1, new Date().toISOString()).run();
      return json({ ok: true });
    }
  }

  if (pfad.startsWith("/api/dateien/")) {
    const key = decodeURIComponent(pfad.slice("/api/dateien/".length));
    if (!PFAD.test(key)) return fehler("Ungültiger Dateipfad.", 400);
    if (request.method === "GET") {
      const obj = await env.DATEIEN.get(key);
      if (!obj) return fehler("Datei nicht gefunden.", 404);
      return new Response(obj.body, { headers: { "content-type": obj.httpMetadata?.contentType || "application/octet-stream", "cache-control": "private, max-age=31536000, immutable", ...SICHERHEIT } });
    }
    if (request.method === "PUT") {
      const laenge = Number(request.headers.get("content-length") || 0);
      if (laenge > MAX_DATEI) return fehler("Datei zu gross (max. 25 MB).", 413);
      // Dateien werden nie überschrieben: Nachweise bleiben, wie sie hochgeladen wurden
      if (await env.DATEIEN.head(key)) return json({ ok: true, vorhanden: true });
      const daten = await request.arrayBuffer();
      if (daten.byteLength > MAX_DATEI) return fehler("Datei zu gross (max. 25 MB).", 413);
      await env.DATEIEN.put(key, daten, { httpMetadata: { contentType: request.headers.get("content-type") || "application/octet-stream" }, customMetadata: { von: b.email, zeit: new Date().toISOString() } });
      return json({ ok: true });
    }
  }
  return fehler("Nicht gefunden.", 404);
}

/** Feldreihenfolge-unabhängiger Vergleich */
function kanonisch(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(kanonisch).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${kanonisch((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

async function speichern(request: Request, env: Env, b: Benutzer): Promise<Response> {
  const d = (await request.json().catch(() => null)) as { request?: string; changes?: { key: string; value: string; version: number }[] } | null;
  const anfrage = String(d?.request || "");
  const changes = d?.changes;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(anfrage) || !Array.isArray(changes) || changes.length < 1 || changes.length > 50) return fehler("Ungültige Anfrage.", 400);

  // Wiederholte Anfrage (z.B. nach Netzabbruch): gespeichertes Ergebnis zurückgeben
  const quittung = await env.DB.prepare("SELECT email, result FROM write_receipts WHERE request_id = ?").bind(anfrage).first<{ email: string; result: string }>();
  if (quittung) return quittung.email === b.email ? json({ rows: JSON.parse(quittung.result) }) : fehler("Keine Berechtigung.", 403);

  const gesehen = new Set<string>();
  for (const c of changes) {
    if (!KEY.test(c.key) || gesehen.has(c.key)) return fehler("Ungültiger Datensatz.", 400);
    gesehen.add(c.key);
    if (typeof c.value !== "string" || !Number.isInteger(c.version) || c.version < 0) return fehler("Ungültiger Datensatz.", 400);
    if (c.value.length > MAX_DATENSATZ) return fehler("Datensatz zu gross. Bitte die Projektleitung informieren.", 413, { code: "TOO_LARGE" });
    try { const p = JSON.parse(c.value); if (!p || typeof p !== "object" || Array.isArray(p)) throw 0; } catch { return fehler("Ungültige Daten.", 400); }
  }
  const keys = changes.map((c) => c.key);
  const { results } = await env.DB.prepare(`SELECT key, value, version FROM app_records WHERE key IN (${keys.map(() => "?").join(",")})`).bind(...keys).all<{ key: string; value: string; version: number }>();
  const alt = new Map(results.map((r) => [r.key, r]));

  const konflikt = changes.filter((c) => (alt.get(c.key)?.version ?? 0) !== c.version).map((c) => c.key);
  if (konflikt.length) return fehler("CONFLICT", 409, { code: "CONFLICT", keys: konflikt });

  if (b.rolle !== "admin") {
    for (const c of changes) {
      // Vorarbeiter führen alle Protokolle vor Ort, legen aber keine Baustellen an und ändern weder Kopfdaten noch Team
      if (c.key === "v2-stamm") return fehler("Stammdaten pflegt die Projektleitung.", 403, { code: "FORBIDDEN" });
      const vorher = alt.get(c.key);
      if (!vorher) return fehler("Baustellen legt die Projektleitung an.", 403, { code: "FORBIDDEN" });
      const a = JSON.parse(vorher.value), n = JSON.parse(c.value);
      if (KOPF.some((k) => kanonisch(a[k]) !== kanonisch(n[k]))) return fehler("Kopfdaten und Team ändert die Projektleitung.", 403, { code: "FORBIDDEN" });
    }
  }

  const jetzt = new Date().toISOString();
  const rows = changes.map((c) => ({ key: c.key, version: c.version + 1 }));
  const stmts: D1PreparedStatement[] = [
    env.DB.prepare("INSERT INTO write_receipts (request_id, email, result, created_at) VALUES (?, ?, ?, ?)").bind(anfrage, b.email, JSON.stringify(rows), jetzt),
  ];
  for (const c of changes) {
    // Schlägt fehl (NOT NULL), falls jemand anderes den Datensatz inzwischen geändert hat – dann wird nichts gespeichert
    stmts.push(env.DB.prepare("INSERT INTO pruefung (ok) VALUES ((SELECT CASE WHEN COALESCE((SELECT version FROM app_records WHERE key = ?1), 0) = ?2 THEN 1 END))").bind(c.key, c.version));
    stmts.push(env.DB.prepare("INSERT INTO app_records (key, value, version, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(key) DO UPDATE SET value = ?2, version = ?3, updated_by = ?4, updated_at = ?5")
      .bind(c.key, c.value, c.version + 1, b.email, jetzt));
    stmts.push(env.DB.prepare("INSERT INTO app_record_history (key, version, value, changed_by, changed_at, request_id) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(c.key, c.version + 1, c.value, b.email, jetzt, anfrage));
  }
  stmts.push(env.DB.prepare("DELETE FROM pruefung"));
  try {
    await env.DB.batch(stmts);
  } catch (e) {
    const m = String(e);
    if (/write_receipts/.test(m)) {
      const q = await env.DB.prepare("SELECT email, result FROM write_receipts WHERE request_id = ?").bind(anfrage).first<{ email: string; result: string }>();
      if (q && q.email === b.email) return json({ rows: JSON.parse(q.result) });
    }
    if (/pruefung|NOT NULL|app_record_history/.test(m)) return fehler("CONFLICT", 409, { code: "CONFLICT", keys });
    throw e;
  }
  return json({ rows });
}
