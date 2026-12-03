import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';

// Lädt die TypeScript-Module ohne Build (gleiches Verfahren wie die übrigen Tests).
const cache = {};
function load(name) {
  if (cache[name]) return cache[name];
  const src = readFileSync(new URL(`../app/lib/v2/${name}.ts`, import.meta.url), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('exports', 'require', js)(exports, (p) => load(p.replace('./', '')));
  return (cache[name] = exports);
}
const A = load('ablauf');
const { zusammenfuehren } = load('merge');

const T0 = new Date(2026, 11, 3, 7, 0).getTime();
const heute = A.tagVon(T0);
const min = (m) => T0 + m * 60000;
const sig = { name: 'Test', zeit: T0 };
const voll = (code, antwort = 'ja') => ({ a: Object.fromEntries(A.fragen(code).map((f) => [f.key, antwort])), unterschrift: sig });
const stamm = {
  mitarbeiter: {
    va: { id: 'va', name: 'Marko', rolle: 'Vorarbeiter', neu: false, aktiv: true, ausbildungBis: '2027-12-31' },
    sa: { id: 'sa', name: 'Arben', rolle: 'Sanierer', neu: false, aktiv: true, ausbildungBis: '2027-12-31' },
    neu: { id: 'neu', name: 'Luca', rolle: 'Sanierer', neu: true, aktiv: true, ausbildungBis: '2027-12-31' },
  },
  geraete: { u1: { id: 'u1', name: 'UHG', typ: 'UHG', nr: '1', revisionBis: '2027-06-30', leistung: 1000 } },
};
function freigegeben() {
  const b = A.neueBaustelle('b1', { nr: '1', name: 'Test', adresse: '', ort: '', start: heute, art: '' }, T0);
  b.team = { va: true, sa: true };
  b.geraete = { u1: true };
  for (const s of A.ALLE_SCHRITTE.filter((s) => s.phase < 4)) {
    if (s.art === 'checkliste') b.checklisten[s.code] = voll(s.code);
    if (s.art === 'datei' || s.art === 'sanierungsplan') b.schritte[s.id] = { dateien: [{ id: 'd', name: 'x.pdf', typ: 'application/pdf', groesse: 1, pfad: 'p' }] };
    if (s.art === 'luftbilanz') b.schritte[s.id] = { erledigt: sig, werte: { volumen: 100, leistung: 1000, anzahl: 1 } };
    if (s.art === 'suva') b.schritte[s.id] = { erledigt: sig, werte: { datum: heute } };
    if (s.art === 'bestaetigung') b.schritte[s.id] = { erledigt: sig };
    if (s.art === 'schnittstellen' || s.art === 'notfallkonzept' || s.art === 'uebergabe') b.schritte[s.id] = { erledigt: sig };
  }
  b.kontakte = Object.fromEntries(A.SCHNITTSTELLEN.filter((r) => r.pflicht).map((r, i) => [`k${i}`, { rolle: r.rolle, name: 'X', telefon: '044 000 00 00' }]));
  b.notfallkonzept = Object.fromEntries(A.NOTFALL_FELDER.map((f) => [f.k, 'x']));
  for (const m of ['va', 'sa']) b.instruktionen[m] = { checkliste: voll('AS5'), mitarbeiterUnterschrift: sig };
  return b;
}
function bereitHeute(b) {
  b.tage[heute] = { tagescheck: voll('TC'), messungen: { m1: { zeit: min(5), pa: 32, name: 'x' } } };
  b.psa[heute] = { sa: voll('PSA'), va: voll('PSA') };
  return b;
}

test('Neue Baustelle beginnt in Phase 1 und nennt den ersten Schritt', () => {
  const b = A.neueBaustelle('n', { nr: '1', name: 'N', adresse: '', ort: '', start: heute, art: '' }, T0);
  assert.equal(A.aktuellePhase(b, stamm, heute), 0);
  assert.equal(A.naechsterSchritt(b, stamm, heute).id, 'diagnose');
});

test('Grünes Licht mit einem Nein gibt die Zone nicht frei', () => {
  const b = freigegeben();
  assert.equal(A.aktuellePhase(b, stamm, heute), 4);
  b.checklisten.AS2.a['0.0'] = 'nein';
  assert.equal(A.aktuellePhase(b, stamm, heute), 3);
  assert.match(A.zutrittSperren(b, stamm, 'sa', min(10))[0].text, /Grünes Licht/);
});

test('Ein Nein in einer strikten Liste erzeugt genau einmal einen kritischen Mangel', () => {
  const cl = voll('AS2'); cl.a['4.0'] = 'nein'; cl.bem = { '4.0': 'nur 15 Pa' };
  const m = A.maengelAusCheckliste(cl, 'AS2', 'Marko', T0);
  assert.equal(m.length, 1);
  assert.equal(m[0].mangel.kritisch, true);
  assert.match(m[0].mangel.text, /15 Pa/);
  cl.mk = { '4.0': true };
  assert.equal(A.maengelAusCheckliste(cl, 'AS2', 'Marko', T0).length, 0);
  assert.equal(A.maengelAusCheckliste(voll('AS1', 'nein'), 'AS1', 'x', T0).length, 0, 'Planungslisten erzeugen keine Mängel');
});

test('Zutritt erst mit Tagescheck, Unterdruck ab 20 Pa und PSA-Kontrolle', () => {
  const b = freigegeben();
  const texte = A.zutrittSperren(b, stamm, 'sa', min(10)).map((s) => s.aktion);
  assert.deepEqual(texte.sort(), ['psa', 'tagescheck', 'unterdruck']);
  bereitHeute(b);
  assert.deepEqual(A.zutrittSperren(b, stamm, 'sa', min(10)), []);
  b.tage[heute].messungen.m2 = { zeit: min(20), pa: 18, name: 'x' };
  assert.match(A.zutrittSperren(b, stamm, 'sa', min(30))[0].text, /18 Pa/);
});

test('Wer nicht instruiert oder abgelaufen ausgebildet ist, darf nicht in die Zone', () => {
  const b = bereitHeute(freigegeben());
  delete b.instruktionen.sa.mitarbeiterUnterschrift;
  assert.ok(A.zutrittSperren(b, stamm, 'sa', min(10)).some((s) => s.aktion === 'instruktion'));
  assert.equal(A.aktuellePhase(b, stamm, heute), 4, 'Ein neuer, nicht instruierter Mitarbeiter sperrt nur sich selbst');
  const alt = structuredClone(stamm); alt.mitarbeiter.sa.ausbildungBis = '2020-01-01';
  assert.ok(A.zutrittSperren(b, alt, 'sa', min(10)).some((s) => /Ausbildung/.test(s.text)));
  delete b.checklisten.AS2;
  assert.equal(A.schrittErledigt(b, alt, A.schrittById('team'), heute), false, 'Vor dem Grünen Licht braucht das Team gültige Ausbildungen');
});

test('Neue Mitarbeiter brauchen die Erstinstruktion AS7', () => {
  const b = freigegeben(); b.team.neu = true;
  b.instruktionen.neu = { checkliste: voll('AS5'), mitarbeiterUnterschrift: sig };
  assert.equal(A.instruiert(b, stamm, 'neu'), false);
  b.instruktionen.neu.checkliste = voll('AS7');
  assert.equal(A.instruiert(b, stamm, 'neu'), true);
});

test('Maskenzeit zählt offene Einsätze und sperrt nach 7 Stunden', () => {
  const b = bereitHeute(freigegeben());
  b.zutritte = { a: { mitarbeiter: 'sa', typ: 'ein', zeit: min(10), name: 'x' }, b: { mitarbeiter: 'sa', typ: 'aus', zeit: min(190), name: 'x' }, c: { mitarbeiter: 'sa', typ: 'ein', zeit: min(220), name: 'x' } };
  assert.equal(A.maskenzeit(b, 'sa', min(280)).total, (180 + 60) * 60000);
  assert.deepEqual(A.inDerZone(b, min(280)).map((x) => x.mitarbeiter), ['sa']);
  b.zutritte.d = { mitarbeiter: 'sa', typ: 'aus', zeit: min(460), name: 'x' };
  b.zutritte.e = { mitarbeiter: 'sa', typ: 'ein', zeit: min(470), name: 'x' };
  b.zutritte.f = { mitarbeiter: 'sa', typ: 'aus', zeit: min(480), name: 'x' };
  assert.ok(A.zutrittSperren(b, stamm, 'sa', min(490)).some((s) => /7 h/.test(s.text)));
});

test('Tagesabschluss und Sanierungsende prüfen Zone, Journal und Mängel', () => {
  const b = bereitHeute(freigegeben());
  b.zutritte = { a: { mitarbeiter: 'sa', typ: 'ein', zeit: min(10), name: 'x' } };
  assert.deepEqual(A.tagesabschlussSperren(b, min(60), ''), ['Es ist noch jemand in der Zone', 'Ausgeführte Arbeit eintragen']);
  b.zutritte.b = { mitarbeiter: 'sa', typ: 'aus', zeit: min(50), name: 'x' };
  assert.deepEqual(A.tagesabschlussSperren(b, min(60), 'Boden entfernt'), []);
  b.maengel.m = { text: 'x', quelle: 'x', kritisch: false, offen: true, erfasst: sig };
  assert.ok(A.sanierungEndeSperren(b, min(60)).length >= 2);
  b.maengel.m.offen = false; b.tage[heute].abschluss = sig;
  assert.deepEqual(A.sanierungEndeSperren(b, min(60)), []);
});

test('Luftbilanz verlangt mindestens 8-fachen Luftwechsel, Geräte eine gültige Revision', () => {
  assert.equal(A.luftwechsel({ volumen: 165, leistung: 1000, anzahl: 2 }).toFixed(1), '12.1');
  const b = freigegeben();
  b.schritte.luftbilanz.werte = { volumen: 300, leistung: 1000, anzahl: 2 };
  assert.equal(A.schrittErledigt(b, stamm, A.schrittById('luftbilanz'), heute), false);
  const alt = structuredClone(stamm); alt.geraete.u1.revisionBis = '2025-01-01';
  assert.deepEqual(A.geraeteProbleme(b, alt, heute), ['UHG 1: Revision abgelaufen']);
});

test('Offline-Änderungen zweier Geräte gehen beim Zusammenführen nicht verloren', () => {
  const basis = { name: 'A', zutritte: { a: 1 }, maengel: { m: { offen: true } } };
  const lokal = { name: 'A', zutritte: { a: 1, b: 2 }, maengel: { m: { offen: false } } };
  const server = { name: 'B', zutritte: { a: 1, c: 3 }, maengel: { m: { offen: true }, n: { offen: true } } };
  assert.deepEqual(zusammenfuehren(basis, lokal, server), { name: 'B', zutritte: { a: 1, b: 2, c: 3 }, maengel: { m: { offen: false }, n: { offen: true } } });
  const geloescht = { name: 'A', zutritte: {}, maengel: { m: { offen: true } } };
  assert.deepEqual(zusammenfuehren(basis, geloescht, basis).zutritte, {});
});

test('Der Ordner zeigt 12 Register', () => {
  const r = A.register(freigegeben(), stamm, heute);
  assert.equal(r.length, 12);
  assert.equal(r.find((x) => x.nr === 5).ok, true);
  assert.equal(r.find((x) => x.nr === 8).ok, false);
});

test('Suva-Audit verknüpft alle 53 Punkte mit Nachweisen aus der App', () => {
  const { suvaAudit } = load('suva');
  const b = bereitHeute(freigegeben());
  const st = structuredClone(stamm); st.firma = { name: 'B&B', suvaAnerkennung: 'A-123', anerkennungBis: '2028-01-01' };
  let r = suvaAudit(b, st, heute);
  assert.equal(r.length, 53);
  const p = (nr) => r.find((x) => x.nr === nr);
  for (const n of [1, 12, 31]) assert.equal(p(n).stand, 'ok', n + ': ' + p(n).nachweis);
  assert.equal(p(12).stand, 'ok');
  assert.match(p(12).nachweis, /AS2 D2/);
  assert.equal(p(4).stand, 'fehlt', 'Vorsorge nicht gemeldet');
  assert.equal(p(31).stand, 'ok');
  b.tage[heute].messungen.m2 = { zeit: min(20), pa: 18, name: 'x' };
  r = suvaAudit(b, st, heute);
  assert.equal(r.find((x) => x.nr === 31).stand, 'fehlt');
  b.suvaAudit = { 15: { status: 'erfuellt', unterschrift: sig } };
  assert.equal(suvaAudit(b, st, heute).find((x) => x.nr === 15).stand, 'ok');
  assert.ok(r.every((x) => !/undefined/.test(x.nachweis)), r.filter((x) => /undefined/.test(x.nachweis)).map((x) => x.nr).join());
});

test('Luftbilanz rechnet das Beispiel aus dem BilBau-Heft (Klassenzimmer) nach', () => {
  const basis = {
    raeume: [{ name: 'Klassenzimmer', l: 8.5, b: 8.5, h: 3.5 }, { name: 'Vorraum zu Schleusen', l: 2, b: 2, h: 2 }],
    personenschleuse: '4', materialschleuse: true, leckFaktor: 3,
  };
  const r = A.luftbilanzRechnen({ ...basis, uhgLeistung: 2000 });
  assert.equal(r.volumen.toFixed(1), '260.9');            // Schritt 1 (Heft: 260,8 m³, Klassenzimmer abgerundet)
  assert.equal(Math.round(r.bedarf), 2609);                // Schritt 2: Volumen x 10
  assert.equal(r.schleusenMin, 1500);                      // Schritt 3: 500 + 1000
  assert.equal(r.klappen, 2);                              // Schritt 4: Differenz ~1108 -> 2 Öffnungen à 1000
  assert.equal(Math.round(r.leckagen), 783);               // Schritt 5: 3 x Volumen (Heft 782,4)
  assert.equal(Math.round(r.total), 6283);                 // Schritt 6: 500 + 3000 + 2000 + Leckagen (Heft 6282,4)
  assert.equal(r.uhgReal, 1400);                           // Schritt 7: 2000 m³/h real 1400
  assert.equal(r.uhgAnzahl, 5);                            //            -> 5 UHG = 7000 m³/h
  assert.equal(r.uhgTotal, 7000);
  assert.equal(r.ok, true);
  const gross = A.luftbilanzRechnen({ ...basis, uhgLeistung: 5000 });
  assert.equal(gross.uhgAnzahl, 2);                        //            5000 m³/h real 3500 -> 2 UHG
  const zuWenig = A.luftbilanzRechnen({ ...basis, klappen: 0, uhgLeistung: 2000, uhgAnzahl: 3 });
  assert.equal(zuWenig.ok, false);
  assert.equal(zuWenig.probleme.length, 2);
});

test('Suva-Audit zählt einen laufenden Einsatz nur bis jetzt', () => {
  const { suvaAudit } = load('suva');
  const b = bereitHeute(freigegeben());
  b.zutritte = { a: { mitarbeiter: 'sa', typ: 'ein', zeit: min(10), name: 'x' } };
  assert.equal(suvaAudit(b, stamm, heute, min(70)).find((x) => x.nr === 47).stand, 'ok');
});

test('Erwartete Antworten: «Nein» kann korrekt sein, Abklärungsfragen lassen beides zu', () => {
  // AS8 B2 «Gibt es Bauteile, die nicht untersucht werden konnten?» → Nein ist gut, Ja weicht ab
  assert.equal(A.abweichend('AS8', '1.1', 'nein'), false);
  assert.equal(A.abweichend('AS8', '1.1', 'ja'), true);
  // AS1 A6 «Braucht es Nachuntersuchungen?» → beides korrekt
  assert.equal(A.abweichend('AS1', '0.5', 'nein'), false);
  assert.equal(A.abweichend('AS1', '0.5', 'ja'), false);
  // Standardfrage: Nein weicht ab, N/A nie
  assert.equal(A.abweichend('AS2', '0.0', 'nein'), true);
  assert.equal(A.abweichend('AS2', '0.0', 'na'), false);
  // Vollständig: alle Fragen mit der erwarteten Antwort bzw. Nein bei Abklärungsfragen
  const a = Object.fromEntries(A.fragen('AS8').map((f) => [f.key, A.erwartet('AS8', f.key) === 'nein' ? 'nein' : 'ja']));
  const s = A.checklisteStand({ a }, 'AS8');
  assert.equal(s.vollstaendig, true);
  assert.equal(s.nein.length, 0);
  assert.equal(A.checklisteOk({ a, unterschrift: sig }, 'AS8'), true);
});

test('Projektakte: Schnittstellen und Notfallkonzept brauchen die Pflichtangaben', () => {
  const b = A.neueBaustelle('b2', { nr: '2', name: 'T', adresse: '', ort: '', start: heute, art: '' }, T0);
  const sn = A.schrittById('schnittstellen'), nf = A.schrittById('notfallkonzept');
  b.schritte.schnittstellen = { erledigt: sig };
  b.kontakte = { a: { rolle: 'Bauherrschaft', name: 'Muster AG', telefon: '044' } };
  assert.deepEqual(A.schnittstellenFehlen(b), ['Fachbauleitung Schadstoffe', 'Elektriker']);
  assert.equal(A.schrittErledigt(b, stamm, sn, heute), false);
  b.kontakte.b = { rolle: 'Fachbauleitung Schadstoffe', firma: 'FBL GmbH', telefon: '1' };
  b.kontakte.c = { rolle: 'Elektriker', name: 'Elektro Huber', telefon: '2' };
  assert.equal(A.schrittErledigt(b, stamm, sn, heute), true);
  b.schritte.notfallkonzept = { erledigt: sig };
  b.notfallkonzept = { spital: 'KSA Aarau' };
  assert.equal(A.schrittErledigt(b, stamm, nf, heute), false);
  assert.ok(A.notfallkonzeptFehlt(b).includes('Sammelplatz'));
});

test('Zonenplan: Fläche, Räume und Luftbilanz aus dem Plan', () => {
  const Z = load('zonenplan');
  const plan = { uhgLeistung: 2000, elemente: [
    { id: 'z', typ: 'zone', name: 'Klassenzimmer', punkte: Z.rechteckPunkte({ x: 0, y: 0 }, { x: 10, y: 8 }), rechteck: true, h: 3 },
    { id: 'l', typ: 'zone', name: 'Nische', punkte: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 }], rechteck: false, h: 2 },
    { id: 'p', typ: 'symbol', art: 'ps4', x: 1, y: 1, dreh: 0 },
    { id: 'm', typ: 'symbol', art: 'ms', x: 1, y: 1, dreh: 0 },
    { id: 'u1', typ: 'symbol', art: 'uhg', x: 1, y: 1, dreh: 0 },
    { id: 'u2', typ: 'symbol', art: 'uhg', x: 1, y: 1, dreh: 0 },
  ] };
  assert.equal(Z.flaeche(plan.elemente[1].punkte), 6);
  const r = Z.raeumeAusPlan(plan);
  assert.deepEqual(r[0], { name: 'Klassenzimmer', l: 10, b: 8, h: 3 });
  assert.equal(r[1].l * r[1].b * r[1].h, 12);
  const w = Z.luftbilanzAusPlan(plan, { leckFaktor: 2 });
  assert.equal(w.personenschleuse, '4'); assert.equal(w.materialschleuse, true); assert.equal(w.uhgAnzahl, 2); assert.equal(w.leckFaktor, 2);
  const s = Z.skalieren(plan, 2);
  assert.equal(Z.flaeche(s.elemente[0].punkte), 320);
});

test('Baustellennummer: Kürzel, Jahr und laufende Nummer', () => {
  assert.equal(A.naechsteNummer([], 'BB', 2026), 'BB-2026-001');
  assert.equal(A.naechsteNummer(['BB-2026-001', 'BB-2026-007', 'BB-2025-044', 'B-2026-099'], 'BB', 2026), 'BB-2026-008');
  assert.equal(A.naechsteNummer(['BB-2026-012'], 'BB', 2027), 'BB-2027-001');
  assert.equal(A.naechsteNummer(['AS-2026-003'], 'as', 2026), 'AS-2026-004');
});
