/* Beispieldaten für den Demo-Betrieb (ohne Supabase). Werden nie in die Cloud übertragen. */
import { erwartet, fragen, neueBaustelle, NOTFALL_FELDER, tagVon } from "./ablauf";
import type { ChecklistenCode } from "./checklisten";
import type { Baustelle, Checkliste, Stammdaten } from "./typen";

export function demoDaten(jetzt: number): { stamm: Stammdaten; baustellen: Baustelle[] } {
  const tag = (o: number) => { const d = new Date(jetzt); d.setDate(d.getDate() + o); return tagVon(d.getTime()); };
  const vor = (min: number) => jetzt - min * 60000;
  const sig = (name: string, t: number) => ({ name, zeit: t });
  const voll = (code: ChecklistenCode, name = "Marko Ilić", t = vor(60 * 24 * 6)): Checkliste => ({ a: Object.fromEntries(fragen(code).map((f) => [f.key, erwartet(code, f.key) === "nein" ? "nein" : "ja"])), unterschrift: sig(name, t) });
  const pdf = (name: string) => ({ dateien: [{ id: crypto.randomUUID(), name, typ: "application/pdf", groesse: 0, pfad: "demo" }] });

  const stamm: Stammdaten = {
    firma: { name: "B&B Schadstoffsanierung", suvaAnerkennung: "Beispiel-Nr. 0000", anerkennungBis: tag(400) },
    mitarbeiter: {
      w1: { id: "w1", name: "Marko Ilić", rolle: "Vorarbeiter", neu: false, aktiv: true, telefon: "079 000 00 01", ausbildungBis: tag(500), vorsorge: true },
      w2: { id: "w2", name: "Daniel Costa", rolle: "Sanierer", neu: false, aktiv: true, ausbildungBis: tag(300), vorsorge: true, sprache: "Portugiesisch" },
      w3: { id: "w3", name: "Arben Krasniqi", rolle: "Sanierer", neu: false, aktiv: true, ausbildungBis: tag(200), vorsorge: true, sprache: "Albanisch" },
      w4: { id: "w4", name: "Luca Meier", rolle: "Sanierer", neu: true, aktiv: true, ausbildungBis: tag(700), vorsorge: false },
      w5: { id: "w5", name: "Sandro Keller", rolle: "Vorarbeiter", neu: false, aktiv: true, telefon: "079 000 00 05", ausbildungBis: tag(30), vorsorge: true },
    },
    geraete: {
      g1: { id: "g1", name: "UHG", typ: "UHG", nr: "U-01", leistung: 5000, revisionBis: tag(180) },
      g2: { id: "g2", name: "UHG", typ: "UHG", nr: "U-02", leistung: 5000, revisionBis: tag(90) },
      g3: { id: "g3", name: "Asbestsauger", typ: "Sauger", nr: "S-01", revisionBis: tag(120) },
      g4: { id: "g4", name: "Unterdruck-Messgerät", typ: "Messgerät", nr: "M-01", revisionBis: tag(250) },
      g5: { id: "g5", name: "UHG", typ: "UHG", nr: "U-03", leistung: 1400, revisionBis: tag(-5) },
    },
  };

  const a = neueBaustelle("demo-seestrasse", { nr: "B-2026-041", name: "MFH Seestrasse 12", adresse: "Seestrasse 12", ort: "Horgen", start: tag(-4), art: "Plattenkleber und Bodenbeläge, 3 Wohnungen", bauherr: "Beispiel AG", fachbauleitung: "Beispiel Umwelt GmbH" }, vor(60 * 24 * 30));
  a.team = { w1: true, w2: true, w3: true };
  a.geraete = { g1: true, g2: true, g3: true, g4: true };
  a.schritte = {
    diagnose: pdf("Diagnosebericht_Seestrasse.pdf"), sanierungsplan: pdf("Sanierungsplan_Seestrasse.pdf"), zonenplan: pdf("Zonenplan_EG_OG.pdf"),
    luftbilanz: { erledigt: sig("Loris Bürcher", vor(60 * 24 * 20)), werte: { raeume: [{ name: "Wohnung EG", l: 10, b: 6, h: 2.5 }, { name: "Vorraum zu Schleusen", l: 2, b: 2, h: 2.5 }], personenschleuse: "4", materialschleuse: true, leckFaktor: 3, uhgLeistung: 5000, uhgAnsatz: 0.7 } },
    suva: { erledigt: sig("Loris Bürcher", vor(60 * 24 * 24)), werte: { datum: tag(-24), referenz: "Beispiel-Meldung 118734" } },
    uebergabe: { erledigt: sig("Loris Bürcher", vor(60 * 24 * 7)), werte: { notiz: "Schlüssel beim Hauswart (Herr Keller). Mulde wird am Montag geliefert." } },
    zone: { erledigt: sig("Marko Ilić", vor(60 * 24 * 5)) }, rauchtest: { erledigt: sig("Marko Ilić", vor(60 * 24 * 5)) },
  };
  (["AS1", "AS8", "AS6"] as const).forEach((c) => (a.checklisten[c] = voll(c, "Loris Bürcher", vor(60 * 24 * 20))));
  a.kontakte = {
    k1: { rolle: "Bauherrschaft", firma: "Beispiel AG", name: "Anna Muster", telefon: "044 000 00 01" },
    k2: { rolle: "Fachbauleitung Schadstoffe", firma: "Beispiel Umwelt GmbH", name: "Peter Beispiel", telefon: "044 000 00 02" },
    k3: { rolle: "Elektriker", firma: "Elektro Beispiel", name: "Urs Strom", telefon: "044 000 00 03", notiz: "Schaltet Wohnungen EG/OG frei" },
    k4: { rolle: "Hauswart / Schlüssel", name: "Herr Keller", telefon: "079 000 00 04" },
  };
  a.notfallkonzept = { spital: "Spital Zimmerberg, Horgen", ersthelfer: "Marko Ilić", sammelplatz: "Parkplatz vor dem Haus", standorte: "Neben der Personenschleuse im EG", fluchtwege: "Über die Personenschleuse ins Treppenhaus. Notausgang Balkontüre Wohnung EG.", ablauf: NOTFALL_FELDER.find((f) => f.k === "ablauf")!.vorgabe! };
  a.schritte.schnittstellen = { erledigt: sig("Loris Bürcher", vor(60 * 24 * 20)) };
  a.schritte.notfallkonzept = { erledigt: sig("Loris Bürcher", vor(60 * 24 * 20)) };
  a.checklisten.AS4 = voll("AS4"); a.checklisten.AS2 = voll("AS2", "Marko Ilić", vor(60 * 24 * 5));
  ["w1", "w2", "w3"].forEach((m) => (a.instruktionen[m] = { checkliste: voll("AS5"), mitarbeiterUnterschrift: sig("", vor(60 * 24 * 6)) }));
  for (let i = 3; i >= 1; i--) {
    const d = tag(-i), basis = vor(60 * 24 * i);
    a.tage[d] = { tagescheck: voll("TC", "Marko Ilić", basis - 90 * 60000), messungen: { [`m${i}a`]: { zeit: basis - 80 * 60000, pa: 31 + i, name: "Marko Ilić" }, [`m${i}b`]: { zeit: basis + 120 * 60000, pa: 30, name: "Marko Ilić" } }, journal: ["Zone fertig, Wohnung 1 Bodenbelag", "Wohnung 1 und 2 Plattenkleber entfernt", "Wohnung 3 Bodenbelag, Abfälle verpackt"][3 - i], abschluss: sig("Marko Ilić", basis + 8 * 3600000) };
    a.psa[d] = { w1: voll("PSA", "Marko Ilić", basis - 70 * 60000), w2: voll("PSA", "Marko Ilić", basis - 70 * 60000), w3: voll("PSA", "Marko Ilić", basis - 70 * 60000) };
    a.zutritte[`z${i}a`] = { mitarbeiter: "w2", typ: "ein", zeit: basis - 60 * 60000, name: "Marko Ilić" };
    a.zutritte[`z${i}b`] = { mitarbeiter: "w2", typ: "aus", zeit: basis + 110 * 60000, name: "Marko Ilić" };
  }
  a.tage[tag(0)] = { tagescheck: voll("TC", "Marko Ilić", vor(160)), messungen: { h1: { zeit: vor(150), pa: 32, name: "Marko Ilić" }, h2: { zeit: vor(35), pa: 30, name: "Marko Ilić" } } };
  a.psa[tag(0)] = { w1: voll("PSA", "Marko Ilić", vor(140)), w2: voll("PSA", "Marko Ilić", vor(140)) };
  a.zutritte.h1 = { mitarbeiter: "w3", typ: "ein", zeit: vor(170), name: "Marko Ilić" };
  a.zutritte.h2 = { mitarbeiter: "w3", typ: "aus", zeit: vor(55), name: "Marko Ilić" };
  a.zutritte.h3 = { mitarbeiter: "w2", typ: "ein", zeit: vor(80), name: "Marko Ilić" };
  a.maengel.m1 = { text: "UHG U-02: Filterbelastung hoch, Vorfilter wechseln", quelle: "Vorarbeiter", kritisch: false, offen: true, erfasst: sig("Marko Ilić", vor(30)) };
  a.verlauf.v1 = { zeit: vor(160), name: "Marko Ilić", text: "Tagescheck unterschrieben" };

  const b = neueBaustelle("demo-rietli", { nr: "B-2026-044", name: "Schulhaus Rietli", adresse: "Rietlistrasse 3", ort: "Dübendorf", start: tag(16), art: "Asbestzement-Fensterbänke und Kitt, Trakt B" }, vor(60 * 24 * 10));
  b.schritte = { diagnose: pdf("Gutachten_Rietli_2025.pdf"), sanierungsplan: pdf("Sanierungsplan_Rietli.pdf"), schnittstellen: a.schritte.schnittstellen };
  b.kontakte = a.kontakte;
  (["AS1", "AS8", "AS6"] as const).forEach((c) => (b.checklisten[c] = voll(c, "Loris Bürcher", vor(60 * 24 * 3))));

  const c = neueBaustelle("demo-industrie", { nr: "B-2026-038", name: "Gewerbebau Industriestrasse 7", adresse: "Industriestrasse 7", ort: "Dietikon", start: tag(-19), art: "Spritzasbest Lüftungskanal, UG" }, vor(60 * 24 * 40));
  c.team = { w5: true, w4: true };
  c.geraete = { g1: true };
  c.schritte = { ...a.schritte, ende: { erledigt: sig("Sandro Keller", vor(60 * 24 * 2)) } };
  (["AS1", "AS8", "AS6", "AS4", "AS2", "AS10"] as const).forEach((k) => (c.checklisten[k] = voll(k, "Sandro Keller", vor(60 * 24 * 2))));
  c.instruktionen = { w5: { checkliste: voll("AS5"), mitarbeiterUnterschrift: sig("", vor(60 * 24 * 20)) }, w4: { checkliste: voll("AS7"), mitarbeiterUnterschrift: sig("", vor(60 * 24 * 20)) } };
  c.tage[tag(-3)] = { tagescheck: voll("TC", "Sandro Keller", vor(60 * 24 * 3)), messungen: { x: { zeit: vor(60 * 24 * 3), pa: 33, name: "Sandro Keller" } }, journal: "Schlussreinigung", abschluss: sig("Sandro Keller", vor(60 * 24 * 3 - 400)) };

  return { stamm, baustellen: [a, b, c] };
}
