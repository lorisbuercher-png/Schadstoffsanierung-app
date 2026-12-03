import { CHECKLISTEN, ERWARTET, type ChecklistenCode } from "./checklisten";
import type { Antwort, Baustelle, Checkliste, Mangel, Stammdaten } from "./typen";

/* ---------- Datum ---------- */
const zwei = (n: number) => String(n).padStart(2, "0");
/** Lokales Datum JJJJ-MM-TT (nie UTC) */
export function tagVon(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}
export function datumText(tag?: string) {
  if (!tag) return "–";
  const [j, m, t] = tag.split("-");
  return `${Number(t)}.${Number(m)}.${j}`;
}
export const uhrzeit = (ms: number) => { const d = new Date(ms); return `${zwei(d.getHours())}:${zwei(d.getMinutes())}`; };
export const dauerText = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return `${Math.floor(m / 60)}:${zwei(m % 60)} h`; };

/* ---------- Grenzwerte (Sanierungsplan v5, Handbuch Asbestsanierer) ---------- */
export const GRENZEN = {
  unterdruckMin: 20,
  unterdruckPauseMin: 10,
  luftwechselMin: 8,
  luftwechselRechenwert: 10,
  maskeAmStueckMs: 3 * 3600_000,
  maskeProTagMs: 7 * 3600_000,
};

/* ---------- Checklisten ---------- */
export type Frage = { key: string; nr: string; text: string; abschnitt: string };
export function fragen(code: ChecklistenCode): Frage[] {
  return CHECKLISTEN[code].abschnitte.flatMap((a, ai) =>
    a.fragen.map((text, fi) => { const p = a.titel.split(" ")[0].replace("/", ""); return { key: `${ai}.${fi}`, nr: `${p.length <= 2 ? p : ""}${fi + 1}`, text, abschnitt: a.titel }; }),
  );
}
export const erwartet = (code: ChecklistenCode, key: string) => ERWARTET[code]?.[key] ?? "ja";
/** Weicht die Antwort von der erwarteten ab? N/A und offene Fragen weichen nie ab. */
export function abweichend(code: ChecklistenCode, key: string, antwort?: Antwort) {
  const e = erwartet(code, key);
  return (antwort === "nein" && e === "ja") || (antwort === "ja" && e === "nein");
}
export function checklisteStand(cl: Checkliste | undefined, code: ChecklistenCode) {
  const f = fragen(code), a = cl?.a || {};
  const beantwortet = f.filter((x) => a[x.key]).length;
  const nein = f.filter((x) => abweichend(code, x.key, a[x.key]));
  return { beantwortet, total: f.length, nein, vollstaendig: beantwortet === f.length };
}
/** Vollständig beantwortet, unterschrieben und – bei strikten Listen – ohne Nein */
export function checklisteOk(cl: Checkliste | undefined, code: ChecklistenCode) {
  if (!cl?.unterschrift) return false;
  const s = checklisteStand(cl, code);
  return s.vollstaendig && (!CHECKLISTEN[code].strikt || s.nein.length === 0);
}
/** Neue Mängel für Nein-Antworten einer strikten Liste, die noch keinen Mangel haben */
export function maengelAusCheckliste(cl: Checkliste, code: ChecklistenCode, name: string, zeit: number, quelle?: string): { key: string; mangel: Mangel }[] {
  if (!CHECKLISTEN[code].strikt) return [];
  const kritisch = ["AS2", "TC", "PSA", "AS4"].includes(code);
  return fragen(code)
    .filter((f) => abweichend(code, f.key, cl.a[f.key]) && !cl.mk?.[f.key])
    .map((f) => ({
      key: f.key,
      mangel: {
        text: `${f.nr}: ${f.text}${cl.bem?.[f.key] ? ` – ${cl.bem[f.key]}` : ""}`,
        quelle: quelle || (code === "TC" ? "Tagescheck" : code),
        kritisch, offen: true, erfasst: { name, zeit }, fotos: cl.fotos?.[f.key],
      },
    }));
}

/* ---------- Phasen ---------- */
export type SchrittArt = "checkliste" | "datei" | "luftbilanz" | "suva" | "team" | "instruktion" | "bestaetigung" | "geraete" | "betrieb" | "ende" | "freimessung" | "belege" | "schnittstellen" | "notfallkonzept" | "sanierungsplan" | "uebergabe";
export type Schritt = { id: string; art: SchrittArt; titel: string; hilfe: string; code?: ChecklistenCode; register?: number; nurBuero?: boolean; ort?: "buero" | "baustelle" };
export type Phase = { name: string; ziel: string; ort: "buero" | "baustelle"; schritte: Schritt[] };

export const PHASEN: Phase[] = [
  { name: "Auftrag", ziel: "Im Büro: abklären, ob der Auftrag sicher und vollständig ist.", ort: "buero", schritte: [
    { id: "diagnose", art: "datei", titel: "Diagnosebericht abgelegt", hilfe: "Gutachten als PDF hochladen.", register: 4 },
    { id: "AS1", art: "checkliste", code: "AS1", titel: "Checkliste Auftrag (AS1)", hilfe: "Grundlagen und Schnittstellen klären." },
    { id: "schnittstellen", art: "schnittstellen", titel: "Schnittstellen und Kontakte", hilfe: "Bauherrschaft, Fachbauleitung, Elektriker und alle weiteren Beteiligten mit Telefonnummer.", register: 11 },
    { id: "AS8", art: "checkliste", code: "AS8", titel: "Plausibilität Gutachten (AS8)", hilfe: "Ist das Gutachten vollständig und aktuell?" },
  ] },
  { name: "Planung", ziel: "Im Büro: Sanierungsplan, Zone, Luftwechsel und Notfall festlegen, Suva melden.", ort: "buero", schritte: [
    { id: "sanierungsplan", art: "sanierungsplan", titel: "Sanierungsplan / Arbeitsplan", hilfe: "In der App erstellen (Vorlage 5_2) oder ein fertiges PDF ablegen.", register: 1 },
    { id: "AS6", art: "checkliste", code: "AS6", titel: "Sanierungsplan geprüft (AS6)", hilfe: "Checkliste zum Sanierungsplan." },
    { id: "zonenplan", art: "datei", titel: "Zonenplan abgelegt", hilfe: "Plan mit Zone, Schleusen und UHG.", register: 2 },
    { id: "luftbilanz", art: "luftbilanz", titel: "Luftbilanz gerechnet", hilfe: "Mindestens 8-facher Luftwechsel.", register: 3 },
    { id: "notfallkonzept", art: "notfallkonzept", titel: "Notfallkonzept", hilfe: "Spital, Sammelplatz, Ersthelfer, Flucht- und Rettungswege. Rettungsplan als PDF oder Foto möglich.", register: 11 },
    { id: "suva", art: "suva", titel: "Meldung an die Suva", hilfe: "Datum und Referenz der Meldung." },
  ] },
  { name: "Vorbereitung", ziel: "Team und Geräte zuteilen, dann die Baustelle an den Vorarbeiter übergeben.", ort: "buero", schritte: [
    { id: "team", art: "team", titel: "Team zugeteilt", hilfe: "Vorarbeiter und Sanierer mit gültiger Ausbildung.", nurBuero: true },
    { id: "geraete", art: "geraete", titel: "Geräte zugeteilt, Revision gültig", hilfe: "UHG, Sauger und Messgeräte dieser Baustelle.", nurBuero: true },
    { id: "uebergabe", art: "uebergabe", titel: "An die Baustelle übergeben", hilfe: "Alle Unterlagen sind bereit. Der Vorarbeiter erhält die Baustellenmappe.", nurBuero: true },
  ] },
  { name: "Einrichtung", ziel: "Vor Ort: Team instruieren, Zone aufbauen und mit AS2 freigeben. Ohne Grünes Licht kein Zutritt.", ort: "baustelle", schritte: [
    { id: "instruktion", art: "instruktion", titel: "Alle instruiert (AS5 / AS7)", hilfe: "Instruktion vor Ort, Unterschrift auf dem Gerät.", register: 7 },
    { id: "AS4", art: "checkliste", code: "AS4", titel: "PSA kontrolliert (AS4)", hilfe: "Schutzausrüstung und weitere Gefahren.", register: 6 },
    { id: "zone", art: "bestaetigung", titel: "Zone, Schleusen und UHG aufgebaut", hilfe: "Gemäss Zonenplan, Alarm getestet, Warnschilder und Notfallnummern aufgehängt." },
    { id: "rauchtest", art: "bestaetigung", titel: "Rauch- oder Nebeltest bestanden", hilfe: "Alle Teilzonen durchlüftet, keine toten Ecken." },
    { id: "AS2", art: "checkliste", code: "AS2", titel: "Grünes Licht (AS2)", hilfe: "Freigabe der Zone.", register: 5 },
  ] },
  { name: "Sanierung", ziel: "Jeden Tag: Tagescheck, Unterdruck, Schleuse, Tagesabschluss.", ort: "baustelle", schritte: [
    { id: "betrieb", art: "betrieb", titel: "Täglicher Betrieb", hilfe: "Journal AS9 und Druckprotokoll AS11.", register: 8 },
    { id: "ende", art: "ende", titel: "Sanierung beendet", hilfe: "Wenn alle Mängel behoben und alle Tage abgeschlossen sind." },
  ] },
  { name: "Kontrolle", ziel: "Erst wenn alles sauber ist, wird freigemessen.", ort: "baustelle", schritte: [
    { id: "AS10", art: "checkliste", code: "AS10", titel: "Visuelle Kontrolle Sanierer (AS10)", hilfe: "Schlusskontrolle vor der Messung.", register: 9 },
    { id: "AS3", art: "checkliste", code: "AS3", titel: "Kontrolle Fachbauleitung (AS3)", hilfe: "Fachbauleitung unterschreibt vor Ort." },
    { id: "freimessung", art: "freimessung", titel: "Zonenfreimessung", hilfe: "Laborbericht hochladen, Resultat erfassen." },
  ] },
  { name: "Abschluss", ziel: "Rückbau vor Ort, danach Entsorgungsbelege und Dokumentation im Büro.", ort: "baustelle", schritte: [
    { id: "RB", art: "checkliste", code: "RB", titel: "Rückbau kontrolliert", hilfe: "Abschottungen und Installationen entfernt." },
    { id: "belege", art: "belege", titel: "Entsorgungsbelege (VeVA)", hilfe: "Begleitscheine erfassen.", register: 12 },
    { id: "DOK", art: "checkliste", code: "DOK", titel: "Dokumentation übergeben", hilfe: "Ordner und Schlussbericht an Bauherrschaft." },
  ] },
];
export const ALLE_SCHRITTE = PHASEN.flatMap((p, i) => p.schritte.map((s) => ({ ...s, phase: i })));
export const schrittById = (id: string) => ALLE_SCHRITTE.find((s) => s.id === id);
export const PHASE_SANIERUNG = 4;

/* ---------- Auswertung ---------- */
/* ---------- Luftbilanz (BilBau Heft 3, Kapitel 12) ----------
   Schritt 0 Zone aufzeichnen · 1 Volumen · 2 benötigter Luftaustausch · 3 Zuluft Schleusen ·
   4 Zuluftklappen · 5 Leckagen · 6 Total Zuluft · 7 Anzahl UHG */
export type Raum = { name: string; l: number; b: number; h: number };
export type LuftbilanzWerte = {
  raeume?: Raum[];
  personenschleuse?: "4" | "1" | "keine";
  personenschleuseWert?: number;
  materialschleuse?: boolean;
  klappen?: number;
  leckFaktor?: number;
  uhgLeistung?: number;
  /** Ansatz der realen UHG-Leistung: 0.7 (Minimalwert) oder 0.85 (Durchschnitt) */
  uhgAnsatz?: number;
  uhgAnzahl?: number;
  /** ältere, vereinfachte Erfassung */
  volumen?: number; leistung?: number; anzahl?: number;
};
/** Erfahrungswerte aus BilBau Heft 3, Kapitel 12 */
export const ERFAHRUNG = {
  personenschleuse4: 500,
  personenschleuse1: 1000,
  materialschleuse: { zu: 1000, offen: 3000 },
  klappe: 1000,
  leckFaktoren: [
    { text: "Raum komplett aus Beton", von: 1, bis: 1 },
    { text: "Wände aus Backstein", von: 2, bis: 4 },
    { text: "Staubwände", von: 3, bis: 5 },
    { text: "Fliesenkleber auf Backstein", von: 5, bis: 8 },
    { text: "Wände und Decke aus Holz", von: 8, bis: 10 },
  ],
  uhgAnsatz: { minimal: 0.7, durchschnitt: 0.85 },
};
const zahl = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export function luftbilanzRechnen(w: LuftbilanzWerte = {}) {
  // Schritt 1: Volumen
  const raeume = (w.raeume || []).map((r) => ({ ...r, volumen: zahl(r.l) * zahl(r.b) * zahl(r.h) }));
  const volumen = raeume.length ? raeume.reduce((s, r) => s + r.volumen, 0) : zahl(w.volumen);
  // Schritt 2: benötigter Luftaustausch (EKAS min. 8x, gerechnet wird mit 10x)
  const bedarfMin = volumen * GRENZEN.luftwechselMin;
  const bedarf = volumen * GRENZEN.luftwechselRechenwert;
  // Schritt 3: Zuluft Schleusen
  const ps = w.personenschleuse ?? "4";
  const personen = ps === "keine" ? 0 : zahl(w.personenschleuseWert) || (ps === "1" ? ERFAHRUNG.personenschleuse1 : ERFAHRUNG.personenschleuse4);
  const ms = w.materialschleuse !== false;
  const schleusenMin = personen + (ms ? ERFAHRUNG.materialschleuse.zu : 0);
  const schleusenMax = personen + (ms ? ERFAHRUNG.materialschleuse.offen : 0);
  // Schritt 4: Zuluftklappen à 20x20 cm = 1000 m³/h, gerechnet mit dem Minimalwert der Schleusen
  const differenz = Math.max(0, bedarf - schleusenMin);
  const klappenVorschlag = Math.ceil(Math.round(differenz) / ERFAHRUNG.klappe);
  const klappen = w.klappen ?? klappenVorschlag;
  const zuluftKlappen = klappen * ERFAHRUNG.klappe;
  // Schritt 5: Leckagen = Faktor x Volumen
  const leckFaktor = w.leckFaktor ?? 3;
  const leckagen = leckFaktor * volumen;
  // Schritt 6: Total Zuluft mit Höchstwert der Materialschleuse
  const total = schleusenMax + zuluftKlappen + leckagen;
  // Schritt 7: Anzahl UHG – nie mit voller Leistung rechnen
  const uhgNominal = zahl(w.uhgLeistung ?? w.leistung);
  const uhgAnsatz = w.uhgAnsatz ?? ERFAHRUNG.uhgAnsatz.minimal;
  const uhgReal = uhgNominal * uhgAnsatz;
  const uhgNoetig = uhgReal > 0 ? Math.ceil(total / uhgReal) : 0;
  const uhgAnzahl = zahl(w.uhgAnzahl ?? w.anzahl) || uhgNoetig;
  const uhgTotal = uhgReal * uhgAnzahl;
  const lw = volumen > 0 ? uhgTotal / volumen : 0;
  const probleme: string[] = [];
  if (!volumen) probleme.push("Volumen der Zone fehlt (Schritt 1)");
  if (volumen && schleusenMin + zuluftKlappen < bedarf) probleme.push(`Kontrollierte Zuluft ${Math.round(schleusenMin + zuluftKlappen)} m³/h ist kleiner als der benötigte Luftaustausch ${Math.round(bedarf)} m³/h – mehr Klappen (Schritt 4)`);
  if (volumen && !uhgNominal) probleme.push("Nominale Leistung pro UHG eingeben (Schritt 7)");
  if (volumen && uhgNominal && uhgTotal < total) probleme.push(`Reale UHG-Leistung ${Math.round(uhgTotal)} m³/h reicht nicht für die Zuluft von ${Math.round(total)} m³/h – mindestens ${uhgNoetig} UHG (Schritt 7)`);
  if (volumen && uhgNominal && lw < GRENZEN.luftwechselMin) probleme.push(`Nur ${lw.toFixed(1)}-facher Luftwechsel – mindestens ${GRENZEN.luftwechselMin}`);
  return { raeume, volumen, bedarfMin, bedarf, personen, schleusenMin, schleusenMax, differenz, klappenVorschlag, klappen, zuluftKlappen, leckFaktor, leckagen, total, uhgNominal, uhgAnsatz, uhgReal, uhgNoetig, uhgAnzahl, uhgTotal, luftwechsel: lw, ok: probleme.length === 0, probleme };
}
/** Luftwechsel pro Stunde; ältere Erfassungen ohne Raumliste rechnen direkt mit der eingegebenen Leistung */
export const luftwechsel = (w?: Record<string, unknown>) => {
  if (w && !("raeume" in w)) { const v = zahl(w.volumen), l = zahl(w.leistung), n = zahl(w.anzahl); return v > 0 ? (l * n) / v : 0; }
  return luftbilanzRechnen(w as LuftbilanzWerte).luftwechsel;
};
export const instruktionsCode = (stamm: Stammdaten, mid: string): ChecklistenCode => (stamm.mitarbeiter[mid]?.neu ? "AS7" : "AS5");
export function instruiert(b: Baustelle, stamm: Stammdaten, mid: string) {
  const i = b.instruktionen[mid];
  return Boolean(i?.mitarbeiterUnterschrift && checklisteOk(i.checkliste, instruktionsCode(stamm, mid)));
}
export const teamIds = (b: Baustelle) => Object.keys(b.team).filter((k) => b.team[k]);
export function ausbildungGueltig(stamm: Stammdaten, mid: string, heute: string) {
  const bis = stamm.mitarbeiter[mid]?.ausbildungBis;
  return !bis || bis >= heute;
}
export function geraeteProbleme(b: Baustelle, stamm: Stammdaten, heute: string) {
  const ids = Object.keys(b.geraete).filter((k) => b.geraete[k]);
  const p: string[] = [];
  if (!ids.some((id) => stamm.geraete[id]?.typ === "UHG")) p.push("Kein UHG zugeteilt");
  ids.forEach((id) => { const g = stamm.geraete[id]; if (g && (!g.revisionBis || g.revisionBis < heute)) p.push(`${g.name} ${g.nr}: Revision abgelaufen`); });
  return p;
}

/** Nach dem Grünen Licht fallen Team, Instruktion und Geräte nicht mehr auf eine frühere Phase zurück.
 *  Neue Mitarbeiter oder abgelaufene Geräte sperren dann gezielt den Zutritt (siehe zutrittSperren). */
export const zoneFreigegeben = (b: Baustelle) => checklisteOk(b.checklisten.AS2, "AS2");

export function schrittErledigt(b: Baustelle, stamm: Stammdaten, s: Schritt, heute: string): boolean {
  const d = b.schritte[s.id];
  if ((s.art === "team" || s.art === "instruktion" || s.art === "geraete" || s.art === "schnittstellen" || s.art === "notfallkonzept" || s.art === "uebergabe") && zoneFreigegeben(b)) return true;
  switch (s.art) {
    case "checkliste": return checklisteOk(b.checklisten[s.code!], s.code!);
    case "datei": return Boolean(d?.dateien?.length);
    case "sanierungsplan": return Boolean(d?.dateien?.length || d?.werte?.sanplanSigniert);
    case "luftbilanz": return Boolean(d?.erledigt) && (d?.werte && "raeume" in d.werte ? luftbilanzRechnen(d.werte as LuftbilanzWerte).ok : luftwechsel(d?.werte) >= GRENZEN.luftwechselMin);
    case "suva": return Boolean(d?.erledigt && d.werte?.datum);
    case "team": {
      const t = teamIds(b);
      return t.length >= 2 && t.some((m) => stamm.mitarbeiter[m]?.rolle === "Vorarbeiter") && t.every((m) => ausbildungGueltig(stamm, m, heute));
    }
    case "instruktion": { const t = teamIds(b); return t.length > 0 && t.every((m) => instruiert(b, stamm, m)); }
    case "geraete": return geraeteProbleme(b, stamm, heute).length === 0;
    case "betrieb": return Boolean(b.schritte.ende?.erledigt);
    case "freimessung": return Boolean(d?.erledigt && d.werte?.konform === true);
    case "belege": return Boolean(d?.erledigt) && Object.keys(b.belege).length > 0;
    case "uebergabe": return Boolean(d?.erledigt);
    case "schnittstellen": return Boolean(d?.erledigt) && schnittstellenFehlen(b).length === 0;
    case "notfallkonzept": return Boolean(d?.erledigt) && notfallkonzeptFehlt(b).length === 0;
    default: return Boolean(d?.erledigt);
  }
}
/** Index der aktuellen Phase (7 = abgeschlossen) */
export function aktuellePhase(b: Baustelle, stamm: Stammdaten, heute: string) {
  const i = PHASEN.findIndex((p) => !p.schritte.every((s) => schrittErledigt(b, stamm, s, heute)));
  return i < 0 ? PHASEN.length : i;
}
export const naechsterSchritt = (b: Baustelle, stamm: Stammdaten, heute: string) => {
  const p = aktuellePhase(b, stamm, heute);
  return p < PHASEN.length ? PHASEN[p].schritte.find((s) => !schrittErledigt(b, stamm, s, heute)) : undefined;
};

/* ---------- Schleuse ---------- */
const zutritteHeute = (b: Baustelle, jetzt: number) =>
  Object.values(b.zutritte).filter((z) => tagVon(z.zeit) === tagVon(jetzt) && z.zeit <= jetzt).sort((x, y) => x.zeit - y.zeit);
/** Wer ist gerade in der Zone? (letzte Buchung des Tages = Eintritt) */
export function inDerZone(b: Baustelle, jetzt: number) {
  const letzte = new Map<string, number>();
  const typ = new Map<string, string>();
  zutritteHeute(b, jetzt).forEach((z) => { letzte.set(z.mitarbeiter, z.zeit); typ.set(z.mitarbeiter, z.typ); });
  return [...letzte.entries()].filter(([m]) => typ.get(m) === "ein").map(([mitarbeiter, seit]) => ({ mitarbeiter, seit }));
}
export function maskenzeit(b: Baustelle, mid: string, jetzt: number) {
  let total = 0, seit: number | null = null;
  zutritteHeute(b, jetzt).filter((z) => z.mitarbeiter === mid).forEach((z) => {
    if (z.typ === "ein") seit = seit ?? z.zeit;
    else if (seit !== null) { total += z.zeit - seit; seit = null; }
  });
  return { total: total + (seit !== null ? jetzt - seit : 0), seit };
}
export function letzteMessung(b: Baustelle, jetzt: number) {
  const m = Object.values(b.tage[tagVon(jetzt)]?.messungen || {}).filter((x) => x.zeit <= jetzt).sort((x, y) => x.zeit - y.zeit);
  return m[m.length - 1];
}
export const offeneMaengel = (b: Baustelle) => Object.entries(b.maengel).filter(([, m]) => m.offen);

export type Sperre = { text: string; aktion?: "psa" | "instruktion" | "tagescheck" | "unterdruck" | "maengel" };
/** Gründe, warum ein Mitarbeiter jetzt nicht in die Zone darf */
export function zutrittSperren(b: Baustelle, stamm: Stammdaten, mid: string, jetzt: number): Sperre[] {
  const heute = tagVon(jetzt), p = aktuellePhase(b, stamm, heute), s: Sperre[] = [];
  if (!b.team[mid]) return [{ text: "Nicht im Team dieser Baustelle" }];
  if (p < PHASE_SANIERUNG) return [{ text: "Kein Grünes Licht – Zone noch nicht freigegeben" }];
  if (p > PHASE_SANIERUNG) return [{ text: "Sanierung ist beendet" }];
  if (!ausbildungGueltig(stamm, mid, heute)) s.push({ text: "Asbest-Ausbildung abgelaufen" });
  if (!instruiert(b, stamm, mid)) s.push({ text: "Instruktion fehlt", aktion: "instruktion" });
  geraeteProbleme(b, stamm, heute).forEach((t) => s.push({ text: t }));
  const tag = b.tage[heute];
  if (tag?.abschluss) s.push({ text: "Arbeitstag ist abgeschlossen" });
  if (!checklisteOk(tag?.tagescheck, "TC")) s.push({ text: "Tagescheck heute noch nicht freigegeben", aktion: "tagescheck" });
  const m = letzteMessung(b, jetzt);
  if (!m) s.push({ text: "Unterdruck heute noch nicht gemessen", aktion: "unterdruck" });
  else if (m.pa < GRENZEN.unterdruckMin) s.push({ text: `Unterdruck ${m.pa} Pa – unter ${GRENZEN.unterdruckMin} Pa`, aktion: "unterdruck" });
  if (!checklisteOk(b.psa[heute]?.[mid], "PSA")) s.push({ text: "PSA-Kontrolle heute fehlt", aktion: "psa" });
  offeneMaengel(b).filter(([, x]) => x.kritisch).forEach(([, x]) => s.push({ text: `Kritischer Mangel: ${x.text}`, aktion: "maengel" }));
  if (maskenzeit(b, mid, jetzt).total >= GRENZEN.maskeProTagMs) s.push({ text: "Tageslimit 7 h mit Maske erreicht" });
  return s;
}

/** Name einer Person in der Schleuse (Mitarbeiter oder Besuch) */
export function personName(b: Baustelle, stamm: Stammdaten, id: string) {
  if (stamm.mitarbeiter[id]) return stamm.mitarbeiter[id].name;
  const g = Object.values(b.zutritte).find((z) => z.mitarbeiter === id && z.gast)?.gast;
  return g ? `${g.name}${g.firma ? ` (${g.firma})` : ""}` : id;
}
/** Besuch darf nur bei freigegebener Zone, Tagescheck und genügend Unterdruck hinein */
export function gastSperren(b: Baustelle, stamm: Stammdaten, jetzt: number): string[] {
  const heute = tagVon(jetzt), p = aktuellePhase(b, stamm, heute), r: string[] = [];
  if (p !== PHASE_SANIERUNG) return ["Zone ist nicht freigegeben"];
  if (b.tage[heute]?.abschluss) r.push("Arbeitstag ist abgeschlossen");
  if (!checklisteOk(b.tage[heute]?.tagescheck, "TC")) r.push("Tagescheck heute noch nicht freigegeben");
  const m = letzteMessung(b, jetzt);
  if (!m || m.pa < GRENZEN.unterdruckMin) r.push(`Unterdruck unter ${GRENZEN.unterdruckMin} Pa oder nicht gemessen`);
  return r;
}

export function tagesabschlussSperren(b: Baustelle, jetzt: number, journal: string) {
  const tag = b.tage[tagVon(jetzt)], r: string[] = [];
  if (!checklisteOk(tag?.tagescheck, "TC")) r.push("Tagescheck ist nicht freigegeben");
  if (inDerZone(b, jetzt).length) r.push("Es ist noch jemand in der Zone");
  if (!journal.trim()) r.push("Ausgeführte Arbeit eintragen");
  return r;
}
export function sanierungEndeSperren(b: Baustelle, jetzt: number) {
  const r: string[] = [];
  const offen = offeneMaengel(b).length;
  if (offen) r.push(`${offen} offene Mängel`);
  if (inDerZone(b, jetzt).length) r.push("Es ist noch jemand in der Zone");
  const offeneTage = Object.entries(b.tage).filter(([, t]) => !t.abschluss && (t.tagescheck || Object.keys(t.messungen || {}).length)).map(([d]) => datumText(d));
  if (offeneTage.length) r.push(`Nicht abgeschlossene Tage: ${offeneTage.join(", ")}`);
  if (!Object.values(b.tage).some((t) => t.abschluss)) r.push("Noch kein abgeschlossener Arbeitstag im Journal");
  return r;
}

/* ---------- Baustellenordner ---------- */
export function register(b: Baustelle, stamm: Stammdaten, heute: string) {
  const tage = Object.values(b.tage);
  const t = teamIds(b);
  const ok = (id: string) => schrittErledigt(b, stamm, schrittById(id)!, heute);
  return [
    { nr: 1, titel: "Arbeitsplan / Sanierungsplan", ok: ok("sanierungsplan") && ok("AS6") },
    { nr: 2, titel: "Zonenplan", ok: ok("zonenplan") },
    { nr: 3, titel: "Luftbilanz", ok: ok("luftbilanz") },
    { nr: 4, titel: "Diagnose-Bericht", ok: ok("diagnose") },
    { nr: 5, titel: "Checkliste Grünes Licht (AS2)", ok: ok("AS2") },
    { nr: 6, titel: "Checkliste PSA (AS4)", ok: ok("AS4") },
    { nr: 7, titel: "Instruktion Mitarbeiter (AS5/AS7)", ok: t.length > 0 && ok("instruktion"), info: `${t.filter((m) => instruiert(b, stamm, m)).length}/${t.length}` },
    { nr: 8, titel: "Baustellen-Journal (AS9)", ok: tage.some((x) => x.abschluss), info: `${tage.filter((x) => x.abschluss).length} Tage` },
    { nr: 9, titel: "Visuelle Kontrolle (AS10 / AS3)", ok: ok("AS10") && ok("AS3") },
    { nr: 10, titel: "Protokoll Druckabfall (AS11)", ok: tage.some((x) => Object.keys(x.messungen || {}).length), info: `${tage.reduce((n, x) => n + Object.keys(x.messungen || {}).length, 0)} Messungen` },
    { nr: 11, titel: "Notfallkonzept, Kontakte, Warnschild", ok: ok("notfallkonzept") && ok("schnittstellen") },
    { nr: 12, titel: "Belege Entsorgung (VeVA)", ok: Object.keys(b.belege).length > 0, info: `${Object.keys(b.belege).length} Belege` },
  ];
}

/** Nächste freie Baustellennummer: KÜRZEL-JAHR-001, -002 … (zählt pro Jahr weiter) */
export function naechsteNummer(nummern: string[], kuerzel: string, jahr: number) {
  const k = (kuerzel || "BB").toUpperCase().replace(/[^A-Z]/g, "") || "BB";
  const muster = new RegExp(`^${k}-${jahr}-(\\d+)$`);
  const max = nummern.reduce((m, n) => { const t = n.trim().toUpperCase().match(muster); return t ? Math.max(m, Number(t[1])) : m; }, 0);
  return `${k}-${jahr}-${String(max + 1).padStart(3, "0")}`;
}

export function neueBaustelle(id: string, kopf: Pick<Baustelle, "nr" | "name" | "adresse" | "ort" | "start" | "art"> & Partial<Baustelle>, zeit: number): Baustelle {
  return { team: {}, geraete: {}, schritte: {}, checklisten: {}, instruktionen: {}, tage: {}, psa: {}, zutritte: {}, maengel: {}, belege: {}, verlauf: {}, angelegt: zeit, ...kopf, id };
}
/** Was der Vorarbeiter auf der Baustelle als «Mappe» bekommt – und ob es bereit ist */
export function baustellenMappe(b: Baustelle) {
  const d = (id: string) => b.schritte[id];
  const bild = d("zonenplan")?.dateien?.filter((x) => x.typ.startsWith("image/")) || [];
  return [
    { key: "diagnose", titel: "Diagnosebericht (Gutachten)", ok: Boolean(d("diagnose")?.dateien?.length) },
    { key: "sanierungsplan", titel: "Sanierungsplan", ok: Boolean(d("sanierungsplan")?.dateien?.length || d("sanierungsplan")?.werte?.sanplanSigniert) },
    { key: "zonenplan", titel: "Zonenplan" + (bild.some((x) => x.name.includes("_3D_")) ? " mit 3D-Ansicht" : ""), ok: Boolean(d("zonenplan")?.dateien?.length) },
    { key: "luftbilanz", titel: "Luftbilanz", ok: Boolean(d("luftbilanz")?.erledigt) },
    { key: "notfallkonzept", titel: "Notfallkonzept", ok: Boolean(d("notfallkonzept")?.erledigt) },
    { key: "schnittstellen", titel: "Kontakte (Bauherr, Elektriker, Fachbauleitung …)", ok: Boolean(d("schnittstellen")?.erledigt) },
    { key: "suva", titel: "Suva-Meldung", ok: Boolean(d("suva")?.erledigt) },
    { key: "team", titel: "Team und Geräte", ok: Object.keys(b.team).length > 0 && Object.keys(b.geraete).length > 0 },
  ];
}
export const uebergeben = (b: Baustelle) => Boolean(b.schritte.uebergabe?.erledigt) || zoneFreigegeben(b);

/* ---------- Projektakte: Schnittstellen und Notfallkonzept ---------- */
/** Beteiligte gemäss AS1 «Schnittstellen». Pflicht: mit Name oder Firma und Telefon. */
export const SCHNITTSTELLEN: { rolle: string; pflicht?: boolean; hilfe?: string }[] = [
  { rolle: "Bauherrschaft", pflicht: true, hilfe: "Auftraggeber, unterzeichnet VeVA-Begleitscheine" },
  { rolle: "Bauleitung / Architekt" },
  { rolle: "Schadstoff-Gutachten", hilfe: "Wer hat den Diagnosebericht erstellt?" },
  { rolle: "Fachbauleitung Schadstoffe", pflicht: true, hilfe: "Visuelle Kontrolle und Raumluftmessung" },
  { rolle: "Elektriker", pflicht: true, hilfe: "Schaltet den Sanierungsbereich spannungsfrei" },
  { rolle: "Sanitär", hilfe: "Frischwasser und Abwasser" },
  { rolle: "Brandmeldeanlage / Sprinkler", hilfe: "Abschalten oder schützen" },
  { rolle: "Subunternehmer Sanierung" },
  { rolle: "Gerüstbau" },
  { rolle: "Entsorgung / Mulde" },
  { rolle: "Labor / Raumluftmessung" },
  { rolle: "Hauswart / Schlüssel" },
  { rolle: "Suva" },
];
export function schnittstellenFehlen(b: Baustelle) {
  const k = Object.values(b.kontakte || {});
  return SCHNITTSTELLEN.filter((r) => r.pflicht && !k.some((x) => x.rolle === r.rolle && (x.name?.trim() || x.firma?.trim()) && x.telefon?.trim())).map((r) => r.rolle);
}
export const NOTFALL_FELDER: { k: string; label: string; pflicht?: boolean; lang?: boolean; vorgabe?: string }[] = [
  { k: "spital", label: "Nächstes Spital mit Notfallstation", pflicht: true },
  { k: "spitalAdresse", label: "Adresse / Telefon Spital" },
  { k: "ersthelfer", label: "Ersthelfer auf der Baustelle", pflicht: true },
  { k: "sammelplatz", label: "Sammelplatz", pflicht: true },
  { k: "zufahrt", label: "Zufahrt / Treffpunkt Rettungsdienst" },
  { k: "standorte", label: "Standort Erste Hilfe, Notfall-Set und Feuerlöscher", pflicht: true, vorgabe: "Neben der Personenschleuse" },
  { k: "fluchtwege", label: "Flucht- und Rettungswege aus der Zone", pflicht: true, lang: true },
  { k: "ablauf", label: "Vorgehen bei einem Notfall in der Zone", pflicht: true, lang: true,
    vorgabe: "Unfall: Person aus der Zone evakuieren, Atmung sicherstellen, 144 alarmieren. Im Notfall darf der Aussenbereich kontaminiert werden.\nÜbelkeit oder Atembeschwerden: Zone sofort verlassen.\nAlarm (Unterdruck): Arbeit einstellen, zur Schleuse kommen.\nBrand: 118, Zone über die Schleuse oder den Notausgang verlassen.\nDanach Vorarbeiter und Projektleitung informieren." },
  { k: "besonderes", label: "Besondere Gefahren und Hinweise (Höhe, Strom, enge Räume …)", lang: true },
];
export function notfallkonzeptFehlt(b: Baustelle) {
  return NOTFALL_FELDER.filter((f) => f.pflicht && !b.notfallkonzept?.[f.k]?.trim()).map((f) => f.label);
}

export const NOTFALL = [
  { nr: "144", name: "Ambulanz" }, { nr: "118", name: "Feuerwehr" }, { nr: "117", name: "Polizei" }, { nr: "1414", name: "Rega" },
];
