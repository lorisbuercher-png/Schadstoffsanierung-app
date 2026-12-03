# Betrieb auf Cloudflare

Eigener Worker `bb-baustellenordner`, getrennt von OSCD.

| Teil | Cloudflare | Zweck |
| --- | --- | --- |
| App + API | Worker `bb-baustellenordner` (`worker/index.ts`) | liefert die Seiten (statischer Export `out/`) und `/api/*` |
| Datenbank | D1 `bb-baustellenordner` (Westeuropa) | Datensätze, unveränderbare Historie, Benutzer |
| Dateien | R2 `bb-baustellenordner-dateien` | Fotos, PDFs, Unterschriften, tägliche Sicherungen (`sicherungen/`) |
| Anmeldung | Cloudflare Access (Zero Trust) | nur Firmenkonten @bb-schadstoffsanierung.ch |

## 1. Worker mit GitHub verbinden (einmalig)

Cloudflare Dashboard → **Workers & Pages → Create → Import a repository** → `Schadstoffsanierung-app`.

- Production branch: `cloudflare`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Danach baut Cloudflare bei jedem Push auf `cloudflare` automatisch neu.

## 2. Anmeldung mit Cloudflare Access

1. Worker **bb-baustellenordner → Settings → Domains & Routes → workers.dev → Cloudflare Access aktivieren**.
2. In **Zero Trust → Access → Applications** die erstellte Anwendung öffnen:
   - Policy: *Include → Emails ending in* `@bb-schadstoffsanierung.ch`
   - Login-Methode: zuerst **One-time PIN** (Code per E-Mail), später Microsoft Entra ID.
3. **Application Audience (AUD) Tag** und die **Team-Domain** (`<team>.cloudflareaccess.com`) in `wrangler.jsonc` unter `vars` eintragen (`ACCESS_AUD`, `ACCESS_TEAM_DOMAIN`) und pushen.

Ohne diese zwei Werte antwortet die API mit «Anmeldung noch nicht eingerichtet» – es sind dann keine Daten erreichbar.

Projektleitung (Admin) sind die Adressen in `ADMIN_EMAILS`. Alle anderen Firmenkonten werden bei der ersten Anmeldung Vorarbeiter;
die Projektleitung kann Rollen und Sperren unter **Stammdaten → Zugänge zur App** ändern.

## Nachweis für die Suva

- Jede gespeicherte Version steht in `app_record_history`. Datenbank-Trigger verhindern Ändern und Löschen.
- Dateien werden nie überschrieben (der Worker lehnt das ab).
- D1 Time Travel: Wiederherstellung auf jede Minute der letzten 7 Tage (Gratis-Plan).
- Zusätzlich täglich 02:15 UTC eine vollständige Sicherung nach R2 `sicherungen/JJJJ-MM-TT.json`.

## Lokal entwickeln

```bash
npm ci
npm run dev            # nur Oberfläche, Demo-Daten (NEXT_PUBLIC_DEMO=1 aus .env.development)
# mit Worker und lokaler Datenbank:
printf 'ENTWICKLUNG=1\nDEV_EMAIL=l.b@bb-schadstoffsanierung.ch\n' > .dev.vars
npx wrangler d1 execute bb-baustellenordner --local --file worker/schema.sql
npm run cf:dev         # http://localhost:8787
```

`ENTWICKLUNG=1` gehört nur in `.dev.vars` (nicht eingecheckt) und niemals in `wrangler.jsonc`.

## Eigene Adresse: app.bb-schadstoffsanierung.ch

- Die Domain bb-schadstoffsanierung.ch ist als Zone in Cloudflare eingetragen (Free-Plan). Alle DNS-Einträge (Website Hostpoint, E-Mail Microsoft 365, Teams) sind **DNS only** übernommen, die SRV-Einträge `_sip._tls` und `_sipfederationtls._tcp` wurden ergänzt.
- Nameserver bei Hostpoint: `adel.ns.cloudflare.com` und `cullen.ns.cloudflare.com` (vorher ns/ns2/ns3.hostpoint.ch). Vor der Umstellung DNSSEC bei Hostpoint ausschalten.
- Die App hängt als Custom Domain am Worker (`routes` in `wrangler.jsonc`). Cloudflare Access schützt den Worker selbst, also auch die neue Adresse (gleiche AUD).
- workers.dev bleibt als Reserve-Adresse aktiv.
