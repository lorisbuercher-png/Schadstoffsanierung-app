/* Automatisches Auslesen eines Zonenplans für die Luftbilanz.
   Die KI liefert nur Vorschläge; übernommen wird erst nach Prüfung durch einen Menschen. */
import type { LuftbilanzWerte, Raum } from "./ablauf";

export type PlanAuswertung = {
  raeume: { name: string; laenge: number | null; breite: number | null; hoehe: number | null; sicher: boolean }[];
  personenschleuseKammern: number | null;
  materialschleuse: boolean | null;
  klappen: number | null;
  uhg: number | null;
  hinweise: string[];
};

/** JSON-Schema für die strukturierte Antwort des Modells */
export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    raeume: {
      type: "array",
      description: "Alle Räume bzw. Teilbereiche innerhalb der Sanierungszone inkl. Vorraum zu den Schleusen. Die Schleusen selbst NICHT als Raum.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          laenge: { type: ["number", "null"], description: "Meter, nur wenn auf dem Plan bemasst" },
          breite: { type: ["number", "null"], description: "Meter, nur wenn auf dem Plan bemasst" },
          hoehe: { type: ["number", "null"], description: "Raumhöhe in Metern, nur wenn angegeben" },
          sicher: { type: "boolean", description: "true nur wenn alle Masse eindeutig lesbar sind" },
        },
        required: ["name", "laenge", "breite", "hoehe", "sicher"],
      },
    },
    personenschleuseKammern: { type: ["integer", "null"], description: "Anzahl Kammern der Personenschleuse (meist 1 oder 4)" },
    materialschleuse: { type: ["boolean", "null"], description: "Ist eine Materialschleuse eingezeichnet?" },
    klappen: { type: ["integer", "null"], description: "Anzahl eingezeichneter Zuluftklappen/Öffnungen" },
    uhg: { type: ["integer", "null"], description: "Anzahl eingezeichneter Unterdruckhaltegeräte (UHG)" },
    hinweise: { type: "array", items: { type: "string" }, description: "Unklarheiten, fehlende Masse, Annahmen – kurz, auf Deutsch" },
  },
  required: ["raeume", "personenschleuseKammern", "materialschleuse", "klappen", "uhg", "hinweise"],
} as const;

export const PLAN_PROMPT = `Du liest einen Zonenplan einer Asbestsanierung (Schweiz) für die Luftbilanz nach BilBau Heft 3, Kapitel 12.
Erfasse die Räume der Sanierungszone mit Länge, Breite und Höhe in Metern, so wie sie auf dem Plan bemasst sind.
Rate keine Masse: Fehlt ein Mass oder ist es unleserlich, setze null und schreibe einen Hinweis.
Erkenne die Personenschleuse (Anzahl Kammern), ob eine Materialschleuse vorhanden ist, die Anzahl Zuluftklappen/Öffnungen
und die Anzahl eingezeichneter UHG (Ventilator-Symbol). Antworte ausschliesslich über das Werkzeug «zonenplan».`;

const zahl = (v: unknown, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null; };

/** Antwort des Modells prüfen und auf plausible Werte begrenzen */
export function auswertungPruefen(roh: unknown): PlanAuswertung {
  const r = (roh && typeof roh === "object" ? roh : {}) as Record<string, unknown>;
  const raeume = Array.isArray(r.raeume) ? r.raeume.slice(0, 30).map((x) => {
    const o = (x || {}) as Record<string, unknown>;
    const raum = { name: String(o.name || "Raum").slice(0, 60), laenge: zahl(o.laenge, 0.2, 200), breite: zahl(o.breite, 0.2, 200), hoehe: zahl(o.hoehe, 0.5, 30), sicher: o.sicher === true };
    if (raum.laenge === null || raum.breite === null || raum.hoehe === null) raum.sicher = false;
    return raum;
  }) : [];
  const kammern = zahl(r.personenschleuseKammern, 1, 6);
  return {
    raeume,
    personenschleuseKammern: kammern === null ? null : Math.round(kammern),
    materialschleuse: typeof r.materialschleuse === "boolean" ? r.materialschleuse : null,
    klappen: zahl(r.klappen, 0, 50),
    uhg: zahl(r.uhg, 0, 50),
    hinweise: Array.isArray(r.hinweise) ? r.hinweise.slice(0, 10).map((h) => String(h).slice(0, 200)) : [],
  };
}

/** Übernimmt die gelesenen Werte in die Luftbilanz und merkt sich, welche Felder aus dem Plan stammen */
export function auswertungUebernehmen(w: LuftbilanzWerte, a: PlanAuswertung, hoeheStandard?: number): { werte: LuftbilanzWerte; gelesen: string[]; fehlt: string[] } {
  const gelesen: string[] = [], fehlt: string[] = [];
  const neu: LuftbilanzWerte = { ...w };
  if (a.raeume.length) {
    neu.raeume = a.raeume.map((r): Raum => ({ name: r.name, l: r.laenge ?? 0, b: r.breite ?? 0, h: r.hoehe ?? hoeheStandard ?? 0 }));
    a.raeume.forEach((r, i) => {
      (["laenge", "breite", "hoehe"] as const).forEach((k) => { if (r[k] !== null) gelesen.push(`raum${i}.${k[0]}`); else fehlt.push(`${r.name}: ${k === "hoehe" ? "Höhe" : k === "laenge" ? "Länge" : "Breite"}`); });
    });
  } else fehlt.push("Keine Räume erkannt");
  if (a.personenschleuseKammern !== null) { neu.personenschleuse = a.personenschleuseKammern >= 2 ? "4" : "1"; gelesen.push("personenschleuse"); }
  if (a.materialschleuse !== null) { neu.materialschleuse = a.materialschleuse; gelesen.push("materialschleuse"); }
  if (a.klappen !== null && a.klappen > 0) { neu.klappen = a.klappen; gelesen.push("klappen"); }
  if (a.uhg !== null && a.uhg > 0) { neu.uhgAnzahl = a.uhg; gelesen.push("uhgAnzahl"); }
  return { werte: neu, gelesen, fehlt };
}

/** Beispiel aus dem BilBau-Heft (Klassenzimmer) – für den Demo-Betrieb ohne KI-Schlüssel */
export const BEISPIEL_AUSWERTUNG: PlanAuswertung = {
  raeume: [{ name: "Klassenzimmer", laenge: 8.5, breite: 8.5, hoehe: 3.5, sicher: true }, { name: "Vorraum zu Schleusen", laenge: 2, breite: 2, hoehe: null, sicher: false }],
  personenschleuseKammern: 4, materialschleuse: true, klappen: 2, uhg: 2,
  hinweise: ["Höhe des Vorraums nicht angegeben – bitte prüfen (im Heft 2 m)."],
};
