"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  dauerText, datumText, instruktionsCode, personName, maskenzeit, NOTFALL, NOTFALL_FELDER, register, tagVon, teamIds, uhrzeit, type LuftbilanzWerte,
} from "../../../lib/v2/ablauf";
import { useDaten } from "../../../lib/v2/store";
import { suvaAudit } from "../../../lib/v2/suva";
import type { Baustelle, Stammdaten } from "../../../lib/v2/typen";
import { ChecklisteAnzeige } from "../../../components/v2/Checkliste";
import { DateiLink, DateiListe } from "../../../components/v2/Dateien";
import SanierungsplanDokument from "../../../components/v2/SanierungsplanDokument";
import type { SanPlan } from "../../../lib/v2/sanierungsplan";
import LuftbilanzRechner from "../../../components/v2/Luftbilanz";
import { useJetzt } from "../../../components/v2/hooks";

/** Der digitale Baustellenordner: alle 12 Register auf einer Seite, druck- und PDF-fähig (Browser «Drucken → Als PDF sichern»). */
function OrdnerPageInhalt() {
  const id = useSearchParams().get("id") || "";
  const { baustellen, stamm } = useDaten();
  const jetzt = useJetzt();
  const b = baustellen.find((x) => x.id === id);
  if (!b) return <main className="seite"><h1>Nicht gefunden</h1></main>;
  const heute = tagVon(jetzt), reg = register(b, stamm, heute);
  const tage = Object.entries(b.tage).sort(([a], [c]) => a.localeCompare(c));
  const vorarbeiter = teamIds(b).map((m) => stamm.mitarbeiter[m]).find((m) => m?.rolle === "Vorarbeiter");
  const datei = (id: string) => <DateiListe dateien={b.schritte[id]?.dateien} />;
  const sec = (nr: number, inhalt: React.ReactNode) => (
    <section id={`register-${nr}`}><span className="regnr">Register {nr}</span><h2>{reg[nr - 1].titel}</h2><div className="stack" style={{ marginTop: 10 }}>{inhalt}</div></section>
  );
  return (
    <main className="seite ordner">
      <div className="nicht-drucken row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <Link className="zurueck" href={`/baustelle?id=${b.id}`}>‹ {b.name}</Link>
        <button className="btn dk" onClick={() => window.print()}>Drucken / als PDF sichern</button>
      </div>
      <section className="erste">
        <span className="regnr">{stamm.firma?.name || "B&B Schadstoffsanierung"} · Baustellenordner</span>
        <h1 style={{ marginTop: 6 }}>{b.name}</h1>
        <table className="tab" style={{ marginTop: 14, maxWidth: 640 }}><tbody>
          <tr><th>Nummer</th><td>{b.nr}</td></tr><tr><th>Adresse</th><td>{b.adresse}, {b.ort}</td></tr><tr><th>Arbeiten</th><td>{b.art}</td></tr>
          <tr><th>Bauherrschaft</th><td>{b.bauherr || "–"}</td></tr><tr><th>Fachbauleitung</th><td>{b.fachbauleitung || "–"}</td></tr>
          <tr><th>Start</th><td>{datumText(b.start)}</td></tr><tr><th>Team</th><td>{teamIds(b).map((m) => `${stamm.mitarbeiter[m]?.name} (${stamm.mitarbeiter[m]?.rolle})`).join(", ")}</td></tr>
          <tr><th>Suva-Anerkennung</th><td>{stamm.firma?.suvaAnerkennung || "–"}</td></tr><tr><th>Stand</th><td>{datumText(heute)} {uhrzeit(jetzt)}</td></tr>
        </tbody></table>
        <h3 style={{ marginTop: 18 }}>Inhalt</h3>
        {reg.map((r) => <div className="reg" key={r.nr}><span>{r.nr}</span><a href={`#register-${r.nr}`}>{r.titel}</a><em className={r.ok ? "f" : ""}>{r.info || (r.ok ? "vorhanden" : "leer")}</em></div>)}
      </section>

      {sec(1, <>{b.schritte.sanierungsplan?.werte?.sanplanSigniert ? <SanierungsplanDokument b={b} stamm={stamm} p={b.schritte.sanierungsplan.werte.sanplanSigniert as SanPlan} /> : null}{datei("sanierungsplan")}<ChecklisteAnzeige code="AS6" cl={b.checklisten.AS6} /></>)}
      {sec(2, <>{(() => { const bild = b.schritte.zonenplan?.dateien?.filter((d) => d.typ.startsWith("image/") && !d.name.includes("_3D_")).at(-1); const d3 = b.schritte.zonenplan?.dateien?.filter((d) => d.name.includes("_3D_")).at(-1); return <>{bild && <span className="plan-bild"><DateiLink r={bild} gross /></span>}{d3 && <><h3>3D-Ansicht</h3><span className="plan-bild"><DateiLink r={d3} gross /></span></>}</>; })()}{datei("zonenplan")}</>)}
      {sec(3, b.schritte.luftbilanz?.werte ? <LuftbilanzRechner nurLesen start={b.schritte.luftbilanz.werte as LuftbilanzWerte} /> : <p className="mut">Nicht gerechnet.</p>)}
      {sec(4, <>{datei("diagnose")}<ChecklisteAnzeige code="AS1" cl={b.checklisten.AS1} /><ChecklisteAnzeige code="AS8" cl={b.checklisten.AS8} /></>)}
      {sec(5, <><Bestaetigt b={b} id="zone" titel="Zone, Schleusen und UHG aufgebaut" /><Bestaetigt b={b} id="rauchtest" titel="Rauch- oder Nebeltest" /><ChecklisteAnzeige code="AS2" cl={b.checklisten.AS2} /></>)}
      {sec(6, <><ChecklisteAnzeige code="AS4" cl={b.checklisten.AS4} /><PsaListe b={b} stamm={stamm} /></>)}
      {sec(7, teamIds(b).map((m) => {
        const i = b.instruktionen[m];
        return <div key={m} className="stack"><ChecklisteAnzeige code={instruktionsCode(stamm, m)} cl={i?.checkliste} titel={`${stamm.mitarbeiter[m]?.name} – ${instruktionsCode(stamm, m)}`} />
          <p>{i?.mitarbeiterUnterschrift ? <>Bestätigt von {stamm.mitarbeiter[m]?.name} am {datumText(tagVon(i.mitarbeiterUnterschrift.zeit))} {uhrzeit(i.mitarbeiterUnterschrift.zeit)}</> : <span className="warn">Unterschrift Mitarbeiter fehlt</span>}</p>
          {i?.mitarbeiterUnterschrift?.bild && <span className="sig"><DateiLink r={i.mitarbeiterUnterschrift.bild} gross /></span>}</div>;
      }))}
      {sec(8, tage.length ? tage.map(([d, t]) => (
        <div key={d} className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <h3>{datumText(d)}</h3>
          <p><b>Ausgeführte Arbeit:</b> {t.journal || "–"}</p>
          <p className="mut">Tagescheck: {t.tagescheck?.unterschrift ? `${t.tagescheck.unterschrift.name}, ${uhrzeit(t.tagescheck.unterschrift.zeit)}` : "fehlt"} · Abschluss: {t.abschluss ? `${t.abschluss.name}, ${uhrzeit(t.abschluss.zeit)}` : "offen"}</p>
          <Schleusenlog b={b} stamm={stamm} tag={d} jetzt={jetzt} />
          {t.tagescheck && <details><summary>Tägliche Checkliste</summary><ChecklisteAnzeige code="TC" cl={t.tagescheck} titel="" /></details>}
          {t.fotos && <div className="fotos"><DateiListe dateien={t.fotos} /></div>}
        </div>
      )) : <p className="mut">Noch keine Arbeitstage.</p>)}
      {sec(9, <><ChecklisteAnzeige code="AS10" cl={b.checklisten.AS10} /><ChecklisteAnzeige code="AS3" cl={b.checklisten.AS3} />
        <p><b>Zonenfreimessung:</b> {b.schritte.freimessung?.werte ? `${b.schritte.freimessung.werte.resultat} LAF/m³ – ${b.schritte.freimessung.werte.konform ? "konform" : "nicht konform"}` : "–"}</p>{datei("freimessung")}</>)}
      {sec(10, <Druckprotokoll b={b} />)}
      {sec(11, <>
        <h3>Notfallkonzept</h3>
        {b.notfallkonzept ? <table className="tab"><tbody>{NOTFALL_FELDER.filter((f) => b.notfallkonzept?.[f.k]).map((f) => <tr key={f.k}><th style={{ width: "32%" }}>{f.label}</th><td style={{ whiteSpace: "pre-line" }}>{b.notfallkonzept![f.k]}</td></tr>)}</tbody></table> : <p className="warn">Kein Notfallkonzept erfasst.</p>}
        <Bestaetigt b={b} id="notfallkonzept" titel="Notfallkonzept" />
        <h3>Schnittstellen und Kontakte</h3>
        {Object.keys(b.kontakte || {}).length ? <table className="tab"><thead><tr><th>Rolle</th><th>Firma</th><th>Ansprechperson</th><th>Telefon</th><th>E-Mail</th><th>Notiz</th></tr></thead>
          <tbody>{Object.values(b.kontakte!).map((k, i) => <tr key={i}><td>{k.rolle}</td><td>{k.firma}</td><td>{k.name}</td><td>{k.telefon}</td><td>{k.email}</td><td>{k.notiz}</td></tr>)}</tbody></table> : <p className="warn">Keine Kontakte erfasst.</p>}
        <Bestaetigt b={b} id="schnittstellen" titel="Schnittstellen" />
        <h3>Warnschild</h3>
        <div style={{ border: "6px solid var(--ink)", padding: 24, textAlign: "center", maxWidth: 560 }}>
          <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1 }}>ACHTUNG ASBEST</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }}>Zutritt verboten</div>
          <p>Zutritt nur für instruierte Personen mit Schutzausrüstung.</p>
          <p><b>Vorarbeiter:</b> {vorarbeiter?.name || "________"} · {vorarbeiter?.telefon || "Tel. ________"}</p>
        </div>
        <h3>Notfallnummern</h3><div className="sos" style={{ maxWidth: 560 }}>{NOTFALL.map((x) => <div key={x.nr}><b>{x.nr}</b><small>{x.name}</small></div>)}</div>
        <p>Baustelle: {b.adresse}, {b.ort}</p>
      </>)}
      {sec(12, <><table className="tab"><thead><tr><th>Datum</th><th>Begleitschein</th><th>Art</th><th style={{ textAlign: "right" }}>kg</th><th>Beleg</th></tr></thead>
        <tbody>{Object.entries(b.belege).map(([k, x]) => <tr key={k}><td>{datumText(x.datum)}</td><td>{x.nr}</td><td>{x.art}</td><td style={{ textAlign: "right" }}>{x.kg}</td><td>{x.datei && <DateiLink r={x.datei} />}</td></tr>)}</tbody></table></>)}

      <section><span className="regnr">Anhang</span><h2>Mängel</h2>
        <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Erfasst</th><th>Mangel</th><th>Status</th></tr></thead><tbody>
          {Object.entries(b.maengel).sort((x, y) => x[1].erfasst.zeit - y[1].erfasst.zeit).map(([k, m]) => <tr key={k}><td>{datumText(tagVon(m.erfasst.zeit))} {uhrzeit(m.erfasst.zeit)}<br />{m.erfasst.name}</td><td>{m.kritisch && <span className="tag r">Kritisch</span>} {m.text}<DateiListe dateien={m.fotos} /></td><td>{m.behoben ? `Behoben ${datumText(tagVon(m.behoben.zeit))} – ${m.behoben.name}${m.behoben.bemerkung ? `: ${m.behoben.bemerkung}` : ""}` : <span className="warn">offen</span>}</td></tr>)}
        </tbody></table>
      </section>
      <section><span className="regnr">Anhang</span><h2>Rückbau und Übergabe</h2><ChecklisteAnzeige code="RB" cl={b.checklisten.RB} /><ChecklisteAnzeige code="DOK" cl={b.checklisten.DOK} /></section>
      <section><span className="regnr">Anhang</span><h2>Suva-Audit</h2>
        <table className="tab" style={{ marginTop: 10 }}><tbody>{suvaAudit(b, stamm, heute, jetzt).map((p) => <tr key={p.nr}><td>{p.nr}</td><td>{p.titel}</td><td><span className={`tag ${p.stand === "ok" ? "ok" : p.stand === "fehlt" ? "r" : "g"}`}>{p.stand === "ok" ? "erfüllt" : p.stand === "fehlt" ? "offen" : p.stand === "spaeter" ? "später" : "vor Ort"}</span></td><td>{p.nachweis}</td></tr>)}</tbody></table>
      </section>
      <section><span className="regnr">Anhang</span><h2>Protokoll aller Eingaben</h2>
        <p className="mut">Jede Eingabe mit Zeit und Name. Zusätzlich speichert die Datenbank jede Version unveränderbar.</p>
        <table className="tab"><tbody>{Object.values(b.verlauf).sort((x, y) => x.zeit - y.zeit).map((v, i) => <tr key={i}><td style={{ whiteSpace: "nowrap" }}>{datumText(tagVon(v.zeit))} {uhrzeit(v.zeit)}</td><td>{v.name}</td><td>{v.text}</td></tr>)}</tbody></table>
      </section>
    </main>
  );
}

function Bestaetigt({ b, id, titel }: { b: Baustelle; id: string; titel: string }) {
  const e = b.schritte[id]?.erledigt;
  return <div><p><b>{titel}:</b> {e ? `bestätigt von ${e.name}, ${datumText(tagVon(e.zeit))} ${uhrzeit(e.zeit)}` : "offen"}</p><DateiListe dateien={b.schritte[id]?.dateien} /></div>;
}
function PsaListe({ b, stamm }: { b: Baustelle; stamm: Stammdaten }) {
  const z = Object.entries(b.psa).sort(([a], [c]) => a.localeCompare(c));
  if (!z.length) return null;
  return <><h3>Tägliche PSA-Kontrollen</h3><table className="tab"><tbody>{z.map(([d, p]) => <tr key={d}><td>{datumText(d)}</td><td>{Object.entries(p).map(([m, cl]) => `${stamm.mitarbeiter[m]?.name} (${cl.unterschrift?.name}, ${cl.unterschrift ? uhrzeit(cl.unterschrift.zeit) : "–"})`).join(", ")}</td></tr>)}</tbody></table></>;
}
function Schleusenlog({ b, stamm, tag, jetzt }: { b: Baustelle; stamm: Stammdaten; tag: string; jetzt: number }) {
  const z = Object.values(b.zutritte).filter((x) => tagVon(x.zeit) === tag).sort((x, y) => x.zeit - y.zeit);
  if (!z.length) return <p className="mut">Keine Zutritte.</p>;
  const [j, m, t] = tag.split("-").map(Number), ende = new Date(j, m - 1, t, 23, 59).getTime();
  const personen = [...new Set(z.map((x) => x.mitarbeiter))];
  return (
    <table className="tab"><thead><tr><th>Name</th><th>Ein / Aus</th><th style={{ textAlign: "right" }}>Maske total</th></tr></thead><tbody>
      {personen.map((p) => <tr key={p}><td>{personName(b, stamm, p)}</td><td>{z.filter((x) => x.mitarbeiter === p).map((x) => `${x.typ === "ein" ? "▶" : "■"} ${uhrzeit(x.zeit)}`).join("  ")}</td><td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{dauerText(maskenzeit(b, p, Math.min(ende, jetzt)).total)}</td></tr>)}
    </tbody></table>
  );
}
function Druckprotokoll({ b }: { b: Baustelle }) {
  const m = Object.values(b.tage).flatMap((t) => Object.values(t.messungen || {})).sort((x, y) => x.zeit - y.zeit);
  if (!m.length) return <p className="mut">Keine Messungen.</p>;
  return <table className="tab"><thead><tr><th>Datum</th><th>Zeit</th><th style={{ textAlign: "right" }}>Pa</th><th>Betrieb</th><th>Gemessen von</th></tr></thead>
    <tbody>{m.map((x, i) => <tr key={i}><td>{datumText(tagVon(x.zeit))}</td><td>{uhrzeit(x.zeit)}</td><td style={{ textAlign: "right" }} className={x.pa < (x.pause ? 10 : 20) ? "warn" : ""}>{x.pa}</td><td>{x.pause ? "Pause" : "Arbeit"}</td><td>{x.name}</td></tr>)}</tbody></table>;
}

export default function OrdnerPage() {
  return <Suspense fallback={<main className="seite"><p className="mut">Wird geladen …</p></main>}><OrdnerPageInhalt /></Suspense>;
}
