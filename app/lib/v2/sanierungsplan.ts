// Sanierungsplan nach B&B-Vorlage 5_2 (Version 5). Was die App schon weiss, wird übernommen;
// die übrigen Punkte sind Auswahllisten statt «Nichtzutreffendes löschen».
import type { Baustelle, Stammdaten, Unterschrift } from "./typen";
import { luftbilanzRechnen, type LuftbilanzWerte } from "./ablauf";
import { flaeche, runde, type Zonenplan } from "./zonenplan";

export type Material = { zone: string; raum: string; material: string; ausmass: string; bereich: "rot" | "orange"; referenz: string };
export type Abfall = { material: string; veva: string; kg: string; zwischenlager: string; deponie: string; betrieb: string };
export type SanPlan = {
  version: number;
  zeit: { zonenbau?: string; start?: string; ende?: string };
  projektleiter?: string;
  perimeter: string; parallel: string; nutzung: string;
  materialien: Material[];
  abgrenzung: string;
  ablauf: string;
  wahl: Record<string, string[]>;
  notiz: Record<string, string>;
  abfaelle: Abfall[];
  erstellt?: Unterschrift;
};

export type Punkt = { key: string; label: string; optionen: string[]; vorgabe?: string[] };
export type Kapitel = { nr: string; titel: string; gruppen: { titel: string; punkte: Punkt[] }[] };

export const KAPITEL: Kapitel[] = [
  { nr: "4", titel: "Risiken und Massnahmen für die Schadstoffsanierung", gruppen: [
    { titel: "Sanierung gemäss", punkte: [
      { key: "gemaess", label: "Grundlage", optionen: ["EKAS-Richtlinie 6503, Kap. 7", "Suva Factsheet (Nr. in Notiz)", "Abweichungen von EKAS 6503 Kap. 7 (in Notiz begründen)"], vorgabe: ["EKAS-Richtlinie 6503, Kap. 7"] },
    ] },
    { titel: "Arbeitsweise", punkte: [
      { key: "aufbau", label: "Abnahme der Zone", optionen: ["Durch Asbestsanierer", "Durch Fachbauleitung"], vorgabe: ["Durch Asbestsanierer"] },
      { key: "sanierung", label: "Sanierung", optionen: ["Abspitzen / Abstossen", "Abschleifen", "Abspitzen und anschliessend schleifen", "Fräsen", "In Streifen schneiden und abziehen", "Demontage ganzer Bauteile"] },
      { key: "nachreinigung", label: "Nachreinigung", optionen: ["Flächen absaugen", "Flächen mit Airless benetzen", "Flächen mit Nasssauger absaugen"], vorgabe: ["Flächen absaugen", "Flächen mit Airless benetzen"] },
      { key: "schlusskontrolle", label: "Schlusskontrolle", optionen: ["Visuelle Kontrolle durch Sanierer", "Visuelle Kontrolle Fachbauleitung", "Luftmessung durch Fachbauleitung"], vorgabe: ["Visuelle Kontrolle durch Sanierer", "Visuelle Kontrolle Fachbauleitung", "Luftmessung durch Fachbauleitung"] },
      { key: "faser", label: "Reduktion der Faserfreisetzung", optionen: ["Vorgehend benetzen", "Kontinuierlich benetzen", "Quellabsaugung", "Andere (in Notiz begründen)"], vorgabe: ["Vorgehend benetzen", "Kontinuierlich benetzen", "Quellabsaugung"] },
      { key: "nichtdekont", label: "Nicht dekontaminierbare Elemente", optionen: ["Keine", "Mit Plastikfolie abgedeckt", "Mit Triplex-Platten abgedeckt"], vorgabe: ["Mit Plastikfolie abgedeckt"] },
    ] },
    { titel: "Schleusen", punkte: [
      { key: "ps", label: "Personenschleuse", optionen: ["4 Kammern (90 × 90 cm)", "4 Kammern (75 × 75 cm)", "3 Kammern (kein Platz für 4 Kammern)"] },
      { key: "ms", label: "Materialschleuse", optionen: ["2 Kammern, klein (90 × 90 cm)", "2 Kammern, gross (140 × 140 cm)", "Keine, Platz ungenügend: Ausschleusen über Personenschleuse"] },
      { key: "geraetedekont", label: "Dekontamination Geräte", optionen: ["Keine grösseren Geräte", "Gerüst / Hebebühne / Maschinen: Vorgehen in Notiz"], vorgabe: ["Keine grösseren Geräte"] },
    ] },
    { titel: "Schutz vor Bauschadstoffen", punkte: [
      { key: "atemAufbau", label: "Atemschutz beim Aufbau der Zone", optionen: ["Keiner (keine Gefahr)", "FFP3-Maske"], vorgabe: ["FFP3-Maske"] },
      { key: "atemSanierung", label: "Atemschutz während der Sanierung", optionen: ["Vollmaske P3 mit Druckluft (EKAS 6503 Kap. 7)", "Vollmaske A2P3-Filter", "Halbmaske P3 (gemäss Factsheet)", "FFP3-Maske (gemäss Factsheet)", "Gebläsegerät TM3P mit P3-Filter"], vorgabe: ["Vollmaske P3 mit Druckluft (EKAS 6503 Kap. 7)"] },
      { key: "anzug", label: "Verschleppen von Schadstoffen", optionen: ["Schutzanzug Kat. 3 Typ 5/6, Ärmel und Beine abkleben, nach Gebrauch entsorgen"], vorgabe: ["Schutzanzug Kat. 3 Typ 5/6, Ärmel und Beine abkleben, nach Gebrauch entsorgen"] },
      { key: "haende", label: "Schutz Hände", optionen: ["Asbest: Schutzhandschuhe EN 388 (min. X2X2)", "PAK / PCB: Chemikalienschutz EN 374 Typ A"], vorgabe: ["Asbest: Schutzhandschuhe EN 388 (min. X2X2)"] },
    ] },
    { titel: "Kommunikation", punkte: [
      { key: "signal", label: "Signalisation", optionen: ["Warnschild «Zutritt verboten» an der Schleuse", "Warnschild am Zugang zur Zone, inkl. Tel. Vorarbeiter"], vorgabe: ["Warnschild «Zutritt verboten» an der Schleuse", "Warnschild am Zugang zur Zone, inkl. Tel. Vorarbeiter"] },
      { key: "alarm", label: "Alarm", optionen: ["Visuell und akustisch", "Mehrere Signale / Sirenen (grosse Zone)", "Telealarm (Vorarbeiter in Notiz-Minuten vor Ort)"], vorgabe: ["Visuell und akustisch"] },
      { key: "komm", label: "Kommunikation in die Zone", optionen: ["Durch Plastikfolie (kleine Zone)", "Sichtfenster wird eingebaut", "Funkgerät"], vorgabe: ["Sichtfenster wird eingebaut"] },
    ] },
    { titel: "Überwachung und Kontrolle", punkte: [
      { key: "unterdruck", label: "Unterdruck", optionen: ["Normal 30–35 Pa (min. 20 Pa), Pause 12–15 Pa (min. 10 Pa), permanent überwacht und aufgezeichnet"], vorgabe: ["Normal 30–35 Pa (min. 20 Pa), Pause 12–15 Pa (min. 10 Pa), permanent überwacht und aufgezeichnet"] },
      { key: "luftwechsel", label: "Luftwechsel", optionen: ["Min. 8-fach (gerechnet mit 10), UHG gemäss Luftbilanz (Beilage 3)", "Zu Beginn mit Nebelmaschine geprüft", "Zu Beginn mit Anemometer geprüft"], vorgabe: ["Min. 8-fach (gerechnet mit 10), UHG gemäss Luftbilanz (Beilage 3)", "Zu Beginn mit Nebelmaschine geprüft"] },
      { key: "freimessung", label: "Zonenfreimessung", optionen: ["Durch Fachbauleitung", "Keine notwendig gemäss Suva-Übersicht der Massnahmen"], vorgabe: ["Durch Fachbauleitung"] },
    ] },
    { titel: "Weitere Elemente", punkte: [
      { key: "garderobe", label: "Garderobe", optionen: ["Vor der Schleuse", "Im Baucontainer"], vorgabe: ["Vor der Schleuse"] },
      { key: "licht", label: "Beleuchtung in der Zone", optionen: ["LED-Leuchtband", "Bau-Strahler"], vorgabe: ["LED-Leuchtband"] },
      { key: "stromZone", label: "Strom in der Zone", optionen: ["Über Baustellen-Tableau", "Kleines Elektro-Tableau mit FI in der Zone", "Kabelrolle in der Zone (nach Sanierung einpacken)"], vorgabe: ["Kleines Elektro-Tableau mit FI in der Zone"] },
      { key: "arbeitszeit", label: "Arbeitszeit mit Maske", optionen: ["Max. 3 Std. am Stück und max. 7 Std. pro Tag"], vorgabe: ["Max. 3 Std. am Stück und max. 7 Std. pro Tag"] },
      { key: "speziell", label: "Spezielle Bedingungen", optionen: ["Keine speziellen Bedingungen", "Starker Winddruck auf Unterdruckzone", "Kamin-Effekt bei hohen Zonen", "Lift an Zone (Pumpeffekt)", "Zone auf Gerüst", "Durchbruch- / Einsturzgefahr", "Personenverkehr unmittelbar an der Zone", "Verkehr in Zonennähe", "Zugang nur über Fassadengerüst / temporäre Treppe"], vorgabe: ["Keine speziellen Bedingungen"] },
    ] },
  ] },
  { nr: "5", titel: "Risiken und Massnahmen auf der Baustelle", gruppen: [
    { titel: "Allgemeine Arbeitssicherheit", punkte: [
      { key: "grundpsa", label: "Grund-PSA", optionen: ["Sicherheitsschuhe S3", "Helmtragpflicht ausserhalb Gebäude", "Helmtragpflicht auch im Gebäude", "Gehörschutz ab 85 dB(A)", "Signalweste (Verkehr auf der Baustelle)"], vorgabe: ["Sicherheitsschuhe S3", "Gehörschutz ab 85 dB(A)"] },
    ] },
    { titel: "Absturz", punkte: [
      { key: "hoehe", label: "Arbeitshöhe und Geräte", optionen: ["Dreitritt / Podest", "Bockleiter", "Rollgerüst (Kontrolle gemäss Suva CL 67150)", "Fassadengerüst bauseits (tägliche Kontrolle)", "Treppengerüst", "Bestehende Geländer provisorisch erhöht"], vorgabe: ["Dreitritt / Podest"] },
    ] },
    { titel: "Geräte / Maschinen", punkte: [
      { key: "maschinen", label: "Spezifische Geräte", optionen: ["Keine", "Hubarbeitsbühne (Ausbildung in Notiz)", "Stapler (Ausbildung in Notiz)", "Fräse, wenn möglich mit Galgen"], vorgabe: ["Keine"] },
    ] },
    { titel: "Weitere Gefahren", punkte: [
      { key: "strom", label: "Strom", optionen: ["Arbeitsbereich durch Elektriker spannungsfrei", "Nicht stromfreie Leitungen gekennzeichnet, Arbeiter instruiert", "FI-Schalter an Tableau / Kabelrolle"], vorgabe: ["Arbeitsbereich durch Elektriker spannungsfrei", "FI-Schalter an Tableau / Kabelrolle"] },
      { key: "brand", label: "Brand", optionen: ["Feuerlöscher neben der Schleuse", "Rauchverbot im Gebäude", "Keine Arbeiten mit Schweissbrenner o. ä.", "Gebäude aus Holz / brennbare Materialien: Massnahmen in Notiz"], vorgabe: ["Feuerlöscher neben der Schleuse", "Rauchverbot im Gebäude"] },
      { key: "hitze", label: "Hitze", optionen: ["Keine Temperaturen über 25 °C erwartet", "Über 25 °C: Getränke, Arbeiter sensibilisieren; 27–31 °C max. 2 Std., 32–35 °C max. 1 Std. am Stück, über 35 °C Arbeitshygieniker"], vorgabe: ["Keine Temperaturen über 25 °C erwartet"] },
      { key: "stoffe", label: "Andere gefährliche Stoffe", optionen: ["Keine", "Massnahmen gemäss Sicherheitsdatenblatt"], vorgabe: ["Keine"] },
      { key: "leitungen", label: "Wasser, Gas", optionen: ["Keine Gefahr für Verletzung der Leitungen", "Bestehende Leitungen bekannt und markiert"], vorgabe: ["Bestehende Leitungen bekannt und markiert"] },
    ] },
    { titel: "Weitere Elemente", punkte: [
      { key: "wc", label: "WC", optionen: ["Bestehende Anlagen können benutzt werden", "Bauseits gestellt", "Durch Sanierer organisiert"], vorgabe: ["Bestehende Anlagen können benutzt werden"] },
      { key: "beleuchtung", label: "Beleuchtung", optionen: ["Bestehende Installation ausreichend", "Bauseits gestellt", "Durch Sanierer"], vorgabe: ["Bestehende Installation ausreichend"] },
      { key: "stromVersorgung", label: "Stromversorgung", optionen: ["Über Bauprovisorium (bauseits)", "Über Bauprovisorium (durch Sanierer)", "Über bestehenden Gebäudeanschluss, FI vorhanden", "Bedarf 32 A"], vorgabe: ["Über bestehenden Gebäudeanschluss, FI vorhanden"] },
      { key: "notstrom", label: "Notstrom", optionen: ["Nicht vorgesehen / nicht verlangt", "Notstrom-Aggregat vorgesehen"], vorgabe: ["Nicht vorgesehen / nicht verlangt"] },
    ] },
  ] },
  { nr: "6", titel: "Notfall-Organisation", gruppen: [
    { titel: "Notfall", punkte: [
      { key: "notausgang", label: "Notausgang Zone", optionen: ["Notausgang über die Materialschleuse", "Notausgang in Zone eingebaut und markiert", "Über Personenschleuse (kein Platz für eigenen Notausgang)", "Schutzausrüstung für Rettungspersonal steht bereit"] },
      { key: "zugang", label: "Zugang Baustelle", optionen: ["Direkter Zugang zum Gebäude und zur Zone jederzeit uneingeschränkt möglich", "Grossbaustelle: Zugang über Notiz jederzeit gewährleistet"], vorgabe: ["Direkter Zugang zum Gebäude und zur Zone jederzeit uneingeschränkt möglich"] },
    ] },
  ] },
  { nr: "7", titel: "Entsorgungskonzept", gruppen: [
    { titel: "Ausschleusen der Abfälle", punkte: [
      { key: "zwischenlager", label: "Zwischenlager im Gebäude", optionen: ["Kein Zwischenlager vorgesehen", "Zwischenlager (Ort in Notiz), Folie am Boden, Säcke nicht auftürmen"], vorgabe: ["Kein Zwischenlager vorgesehen"] },
      { key: "transport", label: "Bereitmachen für Transport", optionen: ["Abschliessbare Mulde (unbeobachtet abgeschlossen)", "Im Fahrzeug in sicherem Behälter"], vorgabe: ["Abschliessbare Mulde (unbeobachtet abgeschlossen)"] },
      { key: "abtransport", label: "Abtransport", optionen: ["Zum Werkhof der Sanierungsfirma", "Direkt zur Deponie"], vorgabe: ["Direkt zur Deponie"] },
    ] },
  ] },
];
export const ALLE_PUNKTE = KAPITEL.flatMap((k) => k.gruppen.flatMap((g) => g.punkte));

/** Fester Ablauf beim Ausschleusen (Vorlage Kap. 7.1) */
export const AUSSCHLEUSEN = [
  ["In der Zone", "Abfälle in luftdichte Gewebesäcke packen, max. 12 kg pro Sack"],
  ["Schleuse 1. Kammer", "Säcke werden gewaschen"],
  ["Schleuse 2. Kammer", "Säcke nochmals verpackt: Big-Bags oder Plastiksäcke mit Asbest-Logo, luftdicht verschlossen"],
];

/** Neuer Plan mit allem, was die App schon weiss */
export function sanPlanVorschlag(b: Baustelle, projektleiter: string): SanPlan {
  const plan = b.schritte.zonenplan?.werte?.plan as Zonenplan | undefined;
  const sym = (a: string) => plan?.elemente.some((e) => e.typ === "symbol" && e.art === a) ?? false;
  const wahl: Record<string, string[]> = Object.fromEntries(ALLE_PUNKTE.filter((p) => p.vorgabe).map((p) => [p.key, [...p.vorgabe!]]));
  wahl.ps = [sym("ps1") && !sym("ps4") ? "3 Kammern (kein Platz für 4 Kammern)" : "4 Kammern (90 × 90 cm)"];
  wahl.ms = [plan && !sym("ms") ? "Keine, Platz ungenügend: Ausschleusen über Personenschleuse" : "2 Kammern, klein (90 × 90 cm)"];
  wahl.notausgang = [sym("notausgang") ? "Notausgang in Zone eingebaut und markiert" : sym("ms") || !plan ? "Notausgang über die Materialschleuse" : "Über Personenschleuse (kein Platz für eigenen Notausgang)"];
  const zonen = plan?.elemente.filter((e) => e.typ === "zone") ?? [];
  return {
    version: 1,
    zeit: { zonenbau: b.start, start: b.start, ende: b.ende },
    projektleiter,
    perimeter: "", parallel: "Parallel zur Sanierung finden keine weiteren Arbeiten im Gebäude statt.", nutzung: "Während der Sanierung wird das Gebäude nicht anderweitig genutzt.",
    materialien: zonen.length
      ? zonen.map((z) => ({ zone: z.typ === "zone" ? z.name : "", raum: "", material: "", ausmass: z.typ === "zone" ? `${runde(flaeche(z.punkte), 1)} m²` : "", bereich: "rot" as const, referenz: "EKAS 6503, Kap. 7" }))
      : [{ zone: "1", raum: "", material: b.art || "", ausmass: "", bereich: "rot", referenz: "EKAS 6503, Kap. 7" }],
    abgrenzung: "Es werden sämtliche im Bauschadstoff-Gutachten aufgeführten asbesthaltigen Bauteile entfernt / saniert.",
    ablauf: "1. Installation Baustelle, Schutzabdeckungen ausserhalb der Zone\n2. Aufbau Zone, Schleusen und UHG gemäss Zonenplan\n3. Rauch- oder Nebeltest, Abnahme der Zone (Grünes Licht AS2)\n4. Sanierung mit täglicher Kontrolle (Journal AS9, Unterdruckprotokoll)\n5. Nachreinigung und visuelle Kontrolle durch Sanierer (AS10)\n6. Visuelle Kontrolle und Zonenfreimessung durch Fachbauleitung (AS3)\n7. Rückbau der Zone, Entsorgung, Übergabe der Dokumentation",
    wahl, notiz: {},
    abfaelle: [{ material: b.art || "Asbesthaltiges Material", veva: "17 06 05 S", kg: "", zwischenlager: "Deckelmulde Baustelle", deponie: "Typ E", betrieb: "" }],
  };
}

/** Was im Plan noch fehlt (für den Abschluss) */
export function sanPlanFehlt(p: SanPlan) {
  const f: string[] = [];
  if (!p.zeit.start) f.push("Start Sanierung");
  if (!p.materialien.some((m) => m.material.trim())) f.push("Mindestens ein Material (Kap. 2.2)");
  if (!p.wahl.sanierung?.length) f.push("Sanierungsmethode (Kap. 4)");
  if (!p.wahl.ps?.length) f.push("Personenschleuse (Kap. 4)");
  if (!p.abfaelle.some((a) => a.material.trim() && a.betrieb.trim())) f.push("Abnahmebetrieb / Deponie (Kap. 7.3)");
  return f;
}

/** Kurzangaben aus der Luftbilanz für Kapitel 4 */
export function luftbilanzKurz(b: Baustelle) {
  const w = b.schritte.luftbilanz?.werte as LuftbilanzWerte | undefined;
  if (!w || !("raeume" in w)) return null;
  const r = luftbilanzRechnen(w);
  return `Volumen ${Math.round(r.volumen)} m³, Zuluft total ${Math.round(r.total)} m³/h, ${r.uhgAnzahl} UHG à ${w.uhgLeistung} m³/h, ${runde(r.luftwechsel, 1)}-facher Luftwechsel`;
}

export const teamListe = (b: Baustelle, stamm: Stammdaten) =>
  Object.keys(b.team).map((id) => stamm.mitarbeiter[id]).filter(Boolean).sort((a, c) => (a.rolle === "Vorarbeiter" ? -1 : 0) - (c.rolle === "Vorarbeiter" ? -1 : 0));
