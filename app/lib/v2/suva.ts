/* Suva-Audit: Jeder Prüfpunkt der Suva-Baustellenkontrolle wird mit dem Nachweis aus der App verknüpft.
   Die Punkte stammen aus der bisherigen SUVA-Checkliste der App (53 Punkte). */
import { abweichend, aktuellePhase, ausbildungGueltig, checklisteOk, datumText, fragen, geraeteProbleme, GRENZEN, instruiert, luftwechsel, maskenzeit, schrittById, schrittErledigt, tagVon, teamIds, uhrzeit } from "./ablauf";
import type { ChecklistenCode } from "./checklisten";
import type { Baustelle, Checkliste, Stammdaten } from "./typen";

export type AuditStand = "ok" | "fehlt" | "spaeter" | "manuell";
export type AuditErgebnis = { stand: AuditStand; nachweis: string };
type Ctx = { b: Baustelle; stamm: Stammdaten; heute: string; phase: number; jetzt: number };
type Punkt = { nr: number; bereich: string; titel: string; pruef: (c: Ctx) => AuditErgebnis };

const sig = (cl?: Checkliste) => (cl?.unterschrift ? `${cl.unterschrift.name}, ${datumText(tagVon(cl.unterschrift.zeit))} ${uhrzeit(cl.unterschrift.zeit)}` : "");
const phaseVon = (id: string) => schrittById(id)?.phase ?? 0;

/** Prüft bestimmte Fragen einer unterschriebenen Checkliste */
const cl = (code: ChecklistenCode, nrs: string[], schritt = code as string) => (c: Ctx): AuditErgebnis => {
  const liste = c.b.checklisten[code];
  if (!liste?.unterschrift) return c.phase <= phaseVon(schritt) ? { stand: "spaeter", nachweis: `Wird mit ${code} erfasst` } : { stand: "fehlt", nachweis: `${code} nicht unterschrieben` };
  const f = fragen(code).filter((x) => nrs.includes(x.nr));
  const schlecht = f.filter((x) => abweichend(code, x.key, liste.a[x.key]) || !liste.a[x.key]);
  return schlecht.length
    ? { stand: "fehlt", nachweis: `${code} ${schlecht.map((x) => x.nr).join(", ")}: abweichend oder offen` }
    : { stand: "ok", nachweis: `${code} ${nrs.join(", ")} bestätigt – ${sig(liste)}` };
};
const schritt = (id: string, text: (c: Ctx) => string) => (c: Ctx): AuditErgebnis =>
  schrittErledigt(c.b, c.stamm, schrittById(id)!, c.heute) ? { stand: "ok", nachweis: text(c) } : c.phase <= phaseVon(id) ? { stand: "spaeter", nachweis: `Wird mit «${schrittById(id)!.titel}» erfasst` } : { stand: "fehlt", nachweis: `«${schrittById(id)!.titel}» fehlt` };
/** Tägliche Checkliste: Punkt an allen Arbeitstagen bestätigt */
const taeglich = (nr: string) => (c: Ctx): AuditErgebnis => {
  const key = fragen("TC").find((f) => f.nr === nr)!.key;
  const tage = Object.entries(c.b.tage).filter(([, t]) => t.tagescheck?.unterschrift);
  if (!tage.length) return { stand: c.phase <= 4 ? "spaeter" : "fehlt", nachweis: "Noch kein Tagescheck" };
  const ok = tage.filter(([, t]) => t.tagescheck!.a[key] === "ja");
  return { stand: ok.length === tage.length ? "ok" : "fehlt", nachweis: `Tagescheck ${nr}: an ${ok.length} von ${tage.length} Tagen bestätigt` };
};
const und = (...f: ((c: Ctx) => AuditErgebnis)[]) => (c: Ctx): AuditErgebnis => {
  const r = f.map((x) => x(c));
  const stand: AuditStand = r.some((x) => x.stand === "fehlt") ? "fehlt" : r.every((x) => x.stand === "ok") ? "ok" : r.some((x) => x.stand === "ok") ? "ok" : "spaeter";
  return { stand, nachweis: r.map((x) => x.nachweis).join(" · ") };
};
const manuell = (hinweis: string) => (): AuditErgebnis => ({ stand: "manuell", nachweis: hinweis });

function unterdruck(c: Ctx): AuditErgebnis {
  const m = Object.values(c.b.tage).flatMap((t) => Object.values(t.messungen || {})).filter((x) => !x.pause);
  if (!m.length) return { stand: c.phase <= 4 ? "spaeter" : "fehlt", nachweis: "Noch keine Messung" };
  const tief = m.filter((x) => x.pa < GRENZEN.unterdruckMin);
  const min = Math.min(...m.map((x) => x.pa));
  return { stand: tief.length ? "fehlt" : "ok", nachweis: `${m.length} Messungen, tiefster Wert ${min} Pa${tief.length ? ` – ${tief.length} unter 20 Pa (als Mangel erfasst)` : ""}` };
}
function arbeitszeit(c: Ctx): AuditErgebnis {
  const tage = [...new Set(Object.values(c.b.zutritte).map((z) => tagVon(z.zeit)))];
  if (!tage.length) return { stand: c.phase <= 4 ? "spaeter" : "fehlt", nachweis: "Noch keine Zutritte" };
  let ueber = 0;
  tage.forEach((d) => teamIds(c.b).forEach((m) => {
    const [j, mo, t] = d.split("-").map(Number);
    if (maskenzeit(c.b, m, Math.min(c.jetzt, new Date(j, mo - 1, t, 23, 59).getTime())).total > GRENZEN.maskeProTagMs) ueber++;
  }));
  return { stand: ueber ? "fehlt" : "ok", nachweis: `Schleusenlog an ${tage.length} Tagen, Zutritt wird nach 7 h gesperrt${ueber ? ` – ${ueber} Überschreitungen` : ""}` };
}
function psaTaeglich(c: Ctx): AuditErgebnis {
  const tage = Object.entries(c.b.psa);
  if (!tage.length) return { stand: c.phase <= 4 ? "spaeter" : "fehlt", nachweis: "Noch keine tägliche PSA-Kontrolle" };
  const n = tage.reduce((s, [, p]) => s + Object.values(p).filter((x) => checklisteOk(x, "PSA")).length, 0);
  return { stand: "ok", nachweis: `${n} PSA-Kontrollen mit Dichtsitz an ${tage.length} Tagen` };
}

export const SUVA_PUNKTE: Punkt[] = [
  { nr: 1, bereich: "Unternehmen", titel: "Ausführendes Asbestsanierungsunternehmen ist von der Suva anerkannt", pruef: (c) => {
    const f = c.stamm.firma;
    if (!f?.suvaAnerkennung) return { stand: "fehlt", nachweis: "Anerkennung in den Stammdaten erfassen" };
    return { stand: !f.anerkennungBis || f.anerkennungBis >= c.heute ? "ok" : "fehlt", nachweis: `Anerkennung ${f.suvaAnerkennung}${f.anerkennungBis ? `, gültig bis ${datumText(f.anerkennungBis)}` : ""}` };
  } },
  { nr: 2, bereich: "Unternehmen", titel: "Spezialist/in verfügt über die erforderlichen Ausbildungsnachweise", pruef: (c) => {
    const t = teamIds(c.b);
    if (!t.length) return { stand: "spaeter", nachweis: "Team noch nicht zugeteilt" };
    const ab = t.filter((m) => !ausbildungGueltig(c.stamm, m, c.heute) || !c.stamm.mitarbeiter[m]?.ausbildungBis);
    return { stand: ab.length ? "fehlt" : "ok", nachweis: ab.length ? `Ausbildung fehlt/abgelaufen: ${ab.map((m) => c.stamm.mitarbeiter[m]?.name).join(", ")}` : `Ausbildung gültig: ${t.map((m) => c.stamm.mitarbeiter[m]?.name).join(", ")}` };
  } },
  { nr: 3, bereich: "Unternehmen", titel: "Notwendige Arbeitsmittel sind vorhanden, geprüft und in einwandfreiem Zustand", pruef: (c) => {
    const p = geraeteProbleme(c.b, c.stamm, c.heute);
    return Object.keys(c.b.geraete).length ? { stand: p.length ? "fehlt" : "ok", nachweis: p.length ? p.join(", ") : `${Object.keys(c.b.geraete).length} Geräte mit gültiger Revision` } : { stand: c.phase <= 3 ? "spaeter" : "fehlt", nachweis: "Keine Geräte zugeteilt" };
  } },
  { nr: 4, bereich: "Unternehmen", titel: "Alle beteiligten Mitarbeitenden sind für die arbeitsmedizinische Vorsorge gemeldet", pruef: (c) => {
    const t = teamIds(c.b);
    if (!t.length) return { stand: "spaeter", nachweis: "Team noch nicht zugeteilt" };
    const ohne = t.filter((m) => !c.stamm.mitarbeiter[m]?.vorsorge);
    return { stand: ohne.length ? "fehlt" : "ok", nachweis: ohne.length ? `Nicht gemeldet: ${ohne.map((m) => c.stamm.mitarbeiter[m]?.name).join(", ")}` : "Alle im Team gemeldet (Stammdaten)" };
  } },
  { nr: 5, bereich: "Information & Instruktion", titel: "Alle Mitarbeitenden sind korrekt über Asbestgefahren und Arbeitsabläufe instruiert", pruef: (c) => {
    const t = teamIds(c.b);
    if (!t.length) return { stand: "spaeter", nachweis: "Team noch nicht zugeteilt" };
    const n = t.filter((m) => instruiert(c.b, c.stamm, m));
    return { stand: n.length === t.length ? "ok" : c.phase <= 2 ? "spaeter" : "fehlt", nachweis: `${n.length} von ${t.length} instruiert und unterschrieben (AS5/AS7)` };
  } },
  { nr: 6, bereich: "Meldung & Arbeitsplanung", titel: "Asbestsanierungsarbeiten wurden ordnungsgemäss gemeldet", pruef: schritt("suva", (c) => `Suva-Meldung vom ${datumText(String(c.b.schritte.suva?.werte?.datum))}, ${c.b.schritte.suva?.werte?.referenz || ""}`) },
  { nr: 7, bereich: "Meldung & Arbeitsplanung", titel: "Ein passendes und nachvollziehbares Schadstoffgutachten liegt vor", pruef: und(schritt("diagnose", (c) => `Gutachten: ${c.b.schritte.diagnose?.dateien?.map((d) => d.name).join(", ")}`), schritt("AS8", (c) => `Plausibilität AS8 – ${sig(c.b.checklisten.AS8)}`)) },
  { nr: 8, bereich: "Meldung & Arbeitsplanung", titel: "Projektbezogener Arbeitsplan ist auf der Baustelle vorhanden", pruef: und(schritt("sanierungsplan", (c) => `Sanierungsplan: ${c.b.schritte.sanierungsplan?.dateien?.map((d) => d.name).join(", ")} – digital auf der Baustelle abrufbar`), cl("AS2", ["A6"])) },
  { nr: 9, bereich: "Meldung & Arbeitsplanung", titel: "Aktuelle Liste aller anwesenden Mitarbeitenden ist vorhanden", pruef: (c) => teamIds(c.b).length ? { stand: "ok", nachweis: `Team in der App, Schleusenlog mit ${Object.keys(c.b.zutritte).length} Buchungen` } : { stand: "spaeter", nachweis: "Team noch nicht zugeteilt" } },
  { nr: 10, bereich: "Grundanforderungen Sanierung", titel: "Baustelle wird durch eine ausgebildete und weisungsbefugte Fachperson überwacht", pruef: und(cl("AS2", ["A1"]), taeglich("1")) },
  { nr: 11, bereich: "Grundanforderungen Sanierung", titel: "Arbeitsverfahren halten die Freisetzung von Asbestfasern möglichst gering", pruef: und(cl("AS2", ["B1"]), cl("AS6", ["C4"])) },
  { nr: 12, bereich: "Grundanforderungen Sanierung", titel: "Mitarbeitende dekontaminieren sich beim Verlassen der Zone vollständig", pruef: cl("AS2", ["D2"]) },
  { nr: 13, bereich: "Sanierungszone", titel: "Sanierungszone ist räumlich abgetrennt", pruef: und(cl("AS2", ["C1", "C2"]), schritt("zone", (c) => `Aufbau bestätigt – ${c.b.schritte.zone?.erledigt?.name}`)) },
  { nr: 14, bereich: "Sanierungszone", titel: "Abtrennmaterialien sind fest, glatt, dicht und abwaschbar", pruef: und(cl("AS2", ["C2"]), taeglich("6")) },
  { nr: 15, bereich: "Sanierungszone", titel: "Mobiliar wurde aus der Sanierungszone entfernt", pruef: manuell("Vor Ort bestätigen (Foto empfohlen)") },
  { nr: 16, bereich: "Sanierungszone", titel: "Feste Einrichtungen und raue Oberflächen sind mit abwaschbarer Folie abgedeckt", pruef: cl("AS2", ["C3"]) },
  { nr: 17, bereich: "Sanierungszone", titel: "Kommunikation und Sichtkontakt zwischen Zone und Umgebung sind gewährleistet", pruef: cl("AS2", ["C4"]) },
  { nr: 18, bereich: "Sanierungszone", titel: "Sanierungszone ist mit Zutrittsverbot und Asbestwarnung gekennzeichnet", pruef: cl("AS2", ["B7"]) },
  { nr: 19, bereich: "Dekontaminationsschleusen", titel: "Personenschleuse zwischen Sanierungszone und Umgebung ist eingerichtet", pruef: schritt("zone", (c) => `Zone und Schleusen aufgebaut – ${c.b.schritte.zone?.erledigt?.name}`) },
  { nr: 20, bereich: "Dekontaminationsschleusen", titel: "Funktionsfähige Dusche mit Warmwasser ist vorhanden", pruef: und(cl("AS2", ["D3"]), taeglich("11")) },
  { nr: 21, bereich: "Dekontaminationsschleusen", titel: "Fachgerecht ausgeführte Materialschleuse ist installiert", pruef: cl("AS6", ["D6"]) },
  { nr: 22, bereich: "Dekontaminationsschleusen", titel: "Materialschleuse ist ausreichend gross und ergonomisch", pruef: manuell("Vor Ort bestätigen") },
  { nr: 23, bereich: "Dekontaminationsschleusen", titel: "Asbestabfallsäcke werden korrekt gereinigt und doppelt verpackt", pruef: und(cl("AS2", ["D4"]), taeglich("12")) },
  { nr: 24, bereich: "Dekontaminationsschleusen", titel: "Abwasser aus Schleusen und Sanierungszone wird vor Einleitung filtriert", pruef: cl("AS2", ["F3"]) },
  { nr: 25, bereich: "Dekontaminationsschleusen", titel: "Kontaminierte Arbeitsmittel werden vor dem Ausschleusen dekontaminiert oder verpackt", pruef: cl("AS2", ["D5"]) },
  { nr: 26, bereich: "Lüftung", titel: "Mindestens 8 Luftwechsel pro Stunde in allen Räumen der Sanierungszone", pruef: und(schritt("luftbilanz", (c) => `Luftbilanz: ${luftwechsel(c.b.schritte.luftbilanz?.werte).toFixed(1)}-facher Luftwechsel`), taeglich("8")) },
  { nr: 27, bereich: "Lüftung", titel: "Lüftungsrate wird vor Inbetriebnahme geprüft und protokolliert", pruef: schritt("rauchtest", (c) => `Rauch-/Nebeltest – ${c.b.schritte.rauchtest?.erledigt?.name}, ${datumText(tagVon(c.b.schritte.rauchtest?.erledigt?.zeit || 0))}`) },
  { nr: 28, bereich: "Lüftung", titel: "Mindestens 10 Luftwechsel pro Stunde in den Dekontaminationsschleusen", pruef: cl("AS2", ["C6"]) },
  { nr: 29, bereich: "Lüftung", titel: "Abluft von UHG und Asbestsaugern wird sicher direkt ins Freie geführt", pruef: und(cl("AS2", ["E2"]), taeglich("9")) },
  { nr: 30, bereich: "Lüftung", titel: "Ausreichende Luftzufuhr in die Sanierungszone ist sichergestellt", pruef: cl("AS6", ["D3"]) },
  { nr: 31, bereich: "Unterdruck", titel: "Während der Arbeit werden mindestens 20 Pa Unterdruck eingehalten", pruef: unterdruck },
  { nr: 32, bereich: "Unterdruck", titel: "Unterdruck wird dauerhaft überwacht und aufgezeichnet", pruef: und(cl("AS2", ["E1"]), (c) => { const t = Object.values(c.b.tage).filter((x) => x.abschluss); const ohne = t.filter((x) => !Object.keys(x.messungen || {}).length).length; return t.length ? { stand: ohne ? "fehlt" : "ok", nachweis: `Protokoll AS11 an ${t.length - ohne} von ${t.length} Arbeitstagen` } : { stand: "spaeter", nachweis: "Noch kein abgeschlossener Tag" }; }) },
  { nr: 33, bereich: "Unterdruck", titel: "Bei Druckabfall wird automatisch ein wahrnehmbarer Alarm ausgelöst", pruef: und(cl("AS2", ["E5"]), taeglich("13")) },
  { nr: 34, bereich: "Asbeststaubsauger & UHG", titel: "Nur geeignete und gekennzeichnete Asbeststaubsauger werden verwendet", pruef: cl("AS6", ["E2"]) },
  { nr: 35, bereich: "Asbeststaubsauger & UHG", titel: "Kontaminierte Asbeststaubsauger werden nicht ausserhalb von Sanierungszonen verwendet", pruef: manuell("Vor Ort bestätigen") },
  { nr: 36, bereich: "Asbeststaubsauger & UHG", titel: "Nächste Wartung und Prüfung ist auf Saugern und UHG sichtbar angeschrieben", pruef: cl("AS2", ["E4"]) },
  { nr: 37, bereich: "Asbeststaubsauger & UHG", titel: "Jährliche technische Kontrolle durch eine ausgebildete Fachperson wurde durchgeführt", pruef: (c) => { const p = geraeteProbleme(c.b, c.stamm, c.heute).filter((x) => /Revision/.test(x)); return Object.keys(c.b.geraete).length ? { stand: p.length ? "fehlt" : "ok", nachweis: p.length ? p.join(", ") : "Revisionsdaten im Geräteinventar gültig" } : { stand: "spaeter", nachweis: "Keine Geräte zugeteilt" }; } },
  { nr: 38, bereich: "Asbestabfälle", titel: "Asbesthaltige Abfälle werden laufend staubdicht verpackt und entfernt", pruef: und(cl("AS2", ["F4"]), taeglich("12")) },
  { nr: 39, bereich: "Asbestabfälle", titel: "Asbestabfälle werden im Freien in geschlossenen Behältern zwischengelagert", pruef: cl("AS2", ["F5"]) },
  { nr: 40, bereich: "Schlussreinigung", titel: "Nach Entfernung der Asbestmaterialien wird eine Schlussreinigung durchgeführt", pruef: cl("AS10", ["G4", "G7", "G8"]) },
  { nr: 41, bereich: "Aufhebung Schutzmassnahmen", titel: "Visuelle Vorabnahme ist durchgeführt und dokumentiert", pruef: cl("AS10", ["G5"]) },
  { nr: 42, bereich: "Aufhebung Schutzmassnahmen", titel: "Sanierungszone ist nach der Schlussreinigung frei von sichtbaren Asbestresten", pruef: cl("AS10", ["G5", "G8", "G9"]) },
  { nr: 43, bereich: "Aufhebung Schutzmassnahmen", titel: "Unabhängige Drittpartei führt visuelle Kontrolle und Zonenfreimessung durch", pruef: und(cl("AS3", ["H2", "H4"]), schritt("freimessung", (c) => `Freimessung: ${c.b.schritte.freimessung?.werte?.resultat || ""} LAF/m³, konform`)) },
  { nr: 44, bereich: "Atemschutz", titel: "In der Sanierungszone werden geeignete Atemschutzgeräte verwendet", pruef: und(cl("AS4", ["A1"]), taeglich("3")) },
  { nr: 45, bereich: "Atemschutz", titel: "Qualität der Druckluft entspricht den Anforderungen", pruef: cl("AS4", ["A5", "A6"]) },
  { nr: 46, bereich: "Atemschutz", titel: "Dichtsitzkontrolle wird vor jeder Verwendung durchgeführt", pruef: psaTaeglich },
  { nr: 47, bereich: "Atemschutz", titel: "Maximale Arbeitszeiten mit Atemschutz werden eingehalten", pruef: arbeitszeit },
  { nr: 48, bereich: "Schutzanzüge", titel: "Alle Mitarbeitenden in der Sanierungszone tragen Schutzanzüge", pruef: und(cl("AS2", ["B3"]), psaTaeglich) },
  { nr: 49, bereich: "Schutzanzüge", titel: "Schutzanzüge entsprechen Kategorie 3 Typ 5/6 und sind korrekt verschlossen", pruef: cl("AS4", ["A7", "A8"]) },
  { nr: 50, bereich: "Notfallmassnahmen", titel: "Verhalten der Mitarbeitenden im Notfall ist geregelt", pruef: und(cl("AS6", ["B7"]), schritt("notfallkonzept", (c) => `Notfallkonzept: Spital ${c.b.notfallkonzept?.spital}, Sammelplatz ${c.b.notfallkonzept?.sammelplatz} – ${c.b.schritte.notfallkonzept?.erledigt?.name}`)) },
  { nr: 51, bereich: "Notfallmassnahmen", titel: "Mitarbeitende sind über das Verhalten in Notfällen instruiert", pruef: und(cl("AS2", ["B5"]), (c) => SUVA_PUNKTE[4].pruef(c)) },
  { nr: 52, bereich: "Notfallmassnahmen", titel: "Fluchtwege sind bekannt und frei von Hindernissen", pruef: und(cl("AS1", ["B18"]), schritt("notfallkonzept", (c) => `Fluchtwege im Notfallkonzept: ${c.b.notfallkonzept?.fluchtwege}`)) },
  { nr: 53, bereich: "Arbeiten geringen Umfangs", titel: "Arbeiten geringen Umfangs werden in einem Arbeitsgang mit erforderlichen Schutzmassnahmen erledigt", pruef: manuell("Nur bei Arbeiten geringen Umfangs, sonst «nicht anwendbar»") },
];

export function suvaAudit(b: Baustelle, stamm: Stammdaten, heute: string, jetzt = Date.now()) {
  const c: Ctx = { b, stamm, heute, phase: aktuellePhase(b, stamm, heute), jetzt };
  return SUVA_PUNKTE.map((p) => {
    const auto = p.pruef(c), m = b.suvaAudit?.[p.nr];
    const stand: AuditStand = m ? (m.status === "nicht" ? "fehlt" : "ok") : auto.stand;
    const nachweis = m ? `${m.status === "na" ? "Nicht anwendbar" : m.status === "erfuellt" ? "Vor Ort bestätigt" : "Nicht erfüllt"} – ${m.unterschrift.name}, ${datumText(tagVon(m.unterschrift.zeit))}${m.notiz ? ` – ${m.notiz}` : ""}${auto.stand !== "manuell" ? ` (automatisch: ${auto.nachweis})` : ""}` : auto.nachweis;
    return { nr: p.nr, bereich: p.bereich, titel: p.titel, stand, nachweis, manuell: Boolean(m) };
  });
}
