# B&B Baustellenordner

Digitaler Baustellenordner der B&B Schadstoffsanierung. Ziel: kein Papierordner mehr auf der Baustelle.
Jede Asbestsanierung läuft durch einen festen Ablauf, alles wird mit Zeit, Name und Unterschrift protokolliert
und ist für die Suva jederzeit nachweisbar.

## Ablauf (7 Phasen)

| Phase | Schritte | Wer |
| --- | --- | --- |
| 1 Auftrag | Diagnosebericht, AS1, AS8 | Projektleitung |
| 2 Planung | Sanierungsplan, AS6, Zonenplan, Luftbilanz (BilBau Heft 3, Kap. 12), Suva-Meldung | Projektleitung |
| 3 Team | Team (nur Projektleitung), Instruktion AS5/AS7 mit Unterschrift des Mitarbeiters, PSA AS4 | Vorarbeiter vor Ort |
| 4 Einrichtung | Geräte mit gültiger Revision, Zonenaufbau, Rauchtest, **Grünes Licht AS2** | Vorarbeiter vor Ort |
| 5 Sanierung | täglich: Tagescheck (Journal AS9), Unterdruck (AS11), Schleuse ein/aus, Tagesabschluss | Vorarbeiter vor Ort |
| 6 Kontrolle | AS10, AS3 (Fachbauleitung unterschreibt auf dem Gerät), Zonenfreimessung mit Laborbericht | Vor Ort |
| 7 Abschluss | Rückbau, VeVA-Belege, Übergabe der Dokumentation | Vor Ort / Büro |

Eine Phase öffnet sich erst, wenn die vorherige erledigt ist. Wichtige Regeln (`app/lib/v2/ablauf.ts`):

- Ohne Grünes Licht (AS2 ohne Nein) kein Zutritt zur Zone.
- Zutritt pro Person nur mit gültiger Ausbildung, Instruktion, PSA-Kontrolle des Tages, Tagescheck, Unterdruck ≥ 20 Pa,
  gültigen Geräterevisionen und ohne offenen kritischen Mangel. Sperre nach 7 h Maskenzeit, Warnung nach 3 h am Stück.
- Ein «Nein» in strikten Checklisten erzeugt automatisch einen Mangel (mit Bemerkung und Foto).
- Unterdruck unter 20 Pa (Pause: 10 Pa) erzeugt einen kritischen Mangel.
- Tagesabschluss erst, wenn niemand mehr in der Zone ist; Sanierungsende erst ohne offene Mängel.

## Nachweis für die Suva

- **Suva-Audit** pro Baustelle: alle 53 Prüfpunkte mit dem Nachweis aus der App (`app/lib/v2/suva.ts`).
- **Protokoll**: jede Eingabe mit Zeit und Name; unterschriebene Checklisten lassen sich nur mit neuer Unterschrift korrigieren.
- **Datenbank**: jede gespeicherte Version liegt unveränderbar in `app_record_history` (Migration 004).
  Dateien (Fotos, PDFs, Unterschriften) können hochgeladen, aber nicht überschrieben oder gelöscht werden (Migration 005).
- **Baustellenordner** mit Register 1–12 als Druckansicht / PDF (`/baustellen/<id>/ordner`).

## Offline

Eingaben und Fotos werden zuerst auf dem Gerät gespeichert und übertragen, sobald wieder Netz da ist.
Ändern zwei Geräte gleichzeitig, werden die Stände zusammengeführt (`app/lib/v2/merge.ts`); Einträge gehen nicht verloren.
Die App muss einmal mit Netz geöffnet worden sein.

## Entwicklung

```bash
npm ci
npm run dev      # ohne Supabase-Variablen: Demo-Betrieb mit Beispieldaten (nur lokal im Browser)
npm test         # Ablauf, Luftbilanz, Suva-Audit, Datenbankrechte
npm run build
```

## Inbetriebnahme

1. Supabase-Projekt erstellen, Migrationen `supabase/migrations/001` bis `005` der Reihe nach ausführen.
2. Microsoft-Login einrichten: `docs/MICROSOFT_LOGIN_EINRICHTEN.md`.
3. In Vercel `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAIN` setzen.
4. Projektleitung legt in **Stammdaten** Firma (Suva-Anerkennung), Mitarbeitende (Ausbildung, Vorsorge) und Geräte (Revision) an.
5. Mit einer Testbaustelle auf zwei Geräten durchspielen, siehe `docs/LAUNCH.md`.
