// Zonenplan-Editor: Datenmodell und Geometrie. Alle Koordinaten in Metern.
import type { DateiRef } from "./typen";
import type { LuftbilanzWerte, Raum } from "./ablauf";

export type P = { x: number; y: number };
export type SymbolTyp =
  | "ps4" | "ps1" | "ms" | "uhg" | "klappe" | "sauger" | "messung" | "alarm"
  | "wasser" | "filter" | "strom" | "notausgang" | "erstehilfe" | "feuerloescher" | "sammelplatz" | "mulde";

export type Element =
  | { id: string; typ: "zone"; name: string; punkte: P[]; rechteck: boolean; h: number }
  | { id: string; typ: "symbol"; art: SymbolTyp; x: number; y: number; dreh: number }
  | { id: string; typ: "pfeil"; von: P; nach: P }
  | { id: string; typ: "text"; x: number; y: number; text: string };

export type Zonenplan = {
  hintergrund?: DateiRef;
  /** Grösse des Hintergrundbilds in Metern (nach dem Massstab) */
  bgB?: number; bgH?: number;
  massstabGesetzt?: boolean;
  /** Bei PDF-Grundrissen: Papiergrösse in Metern (1:1) und gewählter Planmassstab */
  papierB?: number; papierH?: number; planMassstab?: number;
  uhgLeistung: number;
  elemente: Element[];
};

/** Symbole mit Grösse in Metern (Breite × Höhe), Farbe und Kürzel */
export const SYMBOLE: Record<SymbolTyp, { name: string; b: number; h: number; farbe: string; kurz: string; gruppe: "Zone" | "Lüftung" | "Wasser & Strom" | "Notfall" }> = {
  ps4: { name: "Personenschleuse 4 Kammern", b: 4.8, h: 1.2, farbe: "#ff9500", kurz: "PS", gruppe: "Zone" },
  ps1: { name: "Personenschleuse 1 Kammer", b: 1.2, h: 1.2, farbe: "#ff9500", kurz: "PS", gruppe: "Zone" },
  ms: { name: "Materialschleuse", b: 2.4, h: 1.2, farbe: "#af52de", kurz: "MS", gruppe: "Zone" },
  mulde: { name: "Mulde / Abfall", b: 3, h: 1.8, farbe: "#8e8e93", kurz: "Mulde", gruppe: "Zone" },
  uhg: { name: "Unterdruckhaltegerät (UHG)", b: 1.2, h: 0.8, farbe: "#007aff", kurz: "UHG", gruppe: "Lüftung" },
  klappe: { name: "Zuluftklappe", b: 0.8, h: 0.5, farbe: "#34c759", kurz: "ZK", gruppe: "Lüftung" },
  sauger: { name: "Asbestsauger", b: 0.7, h: 0.7, farbe: "#5856d6", kurz: "S", gruppe: "Lüftung" },
  messung: { name: "Unterdruck-Messgerät", b: 0.7, h: 0.7, farbe: "#0a84ff", kurz: "Pa", gruppe: "Lüftung" },
  alarm: { name: "Alarm (akustisch / visuell)", b: 0.7, h: 0.7, farbe: "#ff3b30", kurz: "!", gruppe: "Lüftung" },
  wasser: { name: "Wasseranschluss", b: 0.7, h: 0.7, farbe: "#32ade6", kurz: "W", gruppe: "Wasser & Strom" },
  filter: { name: "Abwasserfilter", b: 0.9, h: 0.7, farbe: "#30b0c7", kurz: "AF", gruppe: "Wasser & Strom" },
  strom: { name: "Strom / Verteiler mit FI", b: 0.7, h: 0.7, farbe: "#ffcc00", kurz: "⚡", gruppe: "Wasser & Strom" },
  notausgang: { name: "Notausgang", b: 1, h: 0.7, farbe: "#34c759", kurz: "EXIT", gruppe: "Notfall" },
  erstehilfe: { name: "Erste Hilfe / Notfall-Set", b: 0.7, h: 0.7, farbe: "#34c759", kurz: "+", gruppe: "Notfall" },
  feuerloescher: { name: "Feuerlöscher", b: 0.7, h: 0.7, farbe: "#ff3b30", kurz: "FL", gruppe: "Notfall" },
  sammelplatz: { name: "Sammelplatz", b: 1.2, h: 1.2, farbe: "#34c759", kurz: "SP", gruppe: "Notfall" },
};

export const leererPlan = (): Zonenplan => ({ uhgLeistung: 1000, elemente: [] });

/** Fläche eines Polygons (Gauss'sche Trapezformel) */
export function flaeche(p: P[]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
  return Math.abs(s) / 2;
}
export const mitte = (p: P[]) => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length });
export const rechteckPunkte = (a: P, b: P): P[] => [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }];
export const runde = (n: number, s = 2) => Math.round(n * 10 ** s) / 10 ** s;

/** Zonen als Räume für die Luftbilanz. Rechteck: Länge × Breite; Vieleck: Fläche als Länge, Breite 1. */
export function raeumeAusPlan(plan: Zonenplan): Raum[] {
  return plan.elemente.flatMap((e) => {
    if (e.typ !== "zone") return [];
    if (e.rechteck) {
      const xs = e.punkte.map((p) => p.x), ys = e.punkte.map((p) => p.y);
      return [{ name: e.name, l: runde(Math.max(...xs) - Math.min(...xs)), b: runde(Math.max(...ys) - Math.min(...ys)), h: e.h }];
    }
    return [{ name: `${e.name} (Vieleck, Fläche ${runde(flaeche(e.punkte), 1)} m²)`, l: runde(flaeche(e.punkte)), b: 1, h: e.h }];
  });
}

const anzahl = (plan: Zonenplan, art: SymbolTyp) => plan.elemente.filter((e) => e.typ === "symbol" && e.art === art).length;

/** Werte für die Luftbilanz aus dem Plan (bestehende Werte wie Leckagefaktor bleiben erhalten) */
export function luftbilanzAusPlan(plan: Zonenplan, alt?: LuftbilanzWerte): LuftbilanzWerte {
  return {
    ...alt,
    raeume: raeumeAusPlan(plan),
    personenschleuse: anzahl(plan, "ps4") ? "4" : anzahl(plan, "ps1") ? "1" : "keine",
    materialschleuse: anzahl(plan, "ms") > 0,
    klappen: anzahl(plan, "klappe"),
    uhgLeistung: plan.uhgLeistung,
    uhgAnzahl: anzahl(plan, "uhg"),
  };
}

/** Alle Koordinaten mit einem Faktor skalieren (beim Setzen des Massstabs) */
export function skalieren(plan: Zonenplan, f: number): Zonenplan {
  const s = (p: P) => ({ x: p.x * f, y: p.y * f });
  return {
    ...plan,
    bgB: plan.bgB && plan.bgB * f, bgH: plan.bgH && plan.bgH * f,
    elemente: plan.elemente.map((e) => {
      switch (e.typ) {
        case "zone": return { ...e, punkte: e.punkte.map(s) };
        case "pfeil": return { ...e, von: s(e.von), nach: s(e.nach) };
        default: return { ...e, ...s(e) };
      }
    }),
  };
}

/** Element verschieben */
export function verschieben(e: Element, dx: number, dy: number): Element {
  const v = (p: P) => ({ x: p.x + dx, y: p.y + dy });
  switch (e.typ) {
    case "zone": return { ...e, punkte: e.punkte.map(v) };
    case "pfeil": return { ...e, von: v(e.von), nach: v(e.nach) };
    default: return { ...e, x: e.x + dx, y: e.y + dy };
  }
}

/** Ausdehnung von Plan und Hintergrund, für den Bildausschnitt */
export function grenzen(plan: Zonenplan) {
  const pts: P[] = [{ x: 0, y: 0 }, { x: plan.bgB || 20, y: plan.bgH || 14 }];
  plan.elemente.forEach((e) => {
    if (e.typ === "zone") pts.push(...e.punkte);
    else if (e.typ === "pfeil") pts.push(e.von, e.nach);
    else pts.push({ x: e.x - 3, y: e.y - 3 }, { x: e.x + 3, y: e.y + 3 });
  });
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { x: Math.min(...xs) - 1, y: Math.min(...ys) - 1, b: Math.max(...xs) - Math.min(...xs) + 2, h: Math.max(...ys) - Math.min(...ys) + 2 };
}

/** Breite der Legende rechts im Planbild (m) */
export const LEGENDE_B = 7.5;
/** Ausschnitt (in Metern), den das gespeicherte Planbild zeigt */
export function bildBox(plan: Zonenplan) { const g = grenzen(plan); return { ...g, b: g.b + LEGENDE_B }; }
/** Bereich der gezeichneten Elemente mit Rand (m) – für den massstäblichen Ausschnitt */
export function elementBereich(plan: Zonenplan, rand = 2) {
  const pts: P[] = plan.elemente.flatMap((e) => e.typ === "zone" ? e.punkte : e.typ === "pfeil" ? [e.von, e.nach]
    : e.typ === "symbol" ? [{ x: e.x - SYMBOLE[e.art].b, y: e.y - SYMBOLE[e.art].b }, { x: e.x + SYMBOLE[e.art].b, y: e.y + SYMBOLE[e.art].b }] : [{ x: e.x, y: e.y }]);
  if (!pts.length) return null;
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
  return { x: Math.min(...xs) - rand, y: Math.min(...ys) - rand, b: Math.max(...xs) - Math.min(...xs) + 2 * rand, h: Math.max(...ys) - Math.min(...ys) + 2 * rand };
}
/** Normmassstab wählen: gewünschter (meist 1:100) oder der nächstgrössere, damit der Bereich aufs Blatt passt */
export function passenderMassstab(bereichB: number, bereichH: number, platzMmB: number, platzMmH: number, wunsch = 100) {
  const reihe = [50, 100, 200, 250, 500, 1000].filter((m) => m >= Math.min(wunsch, 100));
  return reihe.find((m) => (bereichB * 1000) / m <= platzMmB && (bereichH * 1000) / m <= platzMmH) ?? null;
}
