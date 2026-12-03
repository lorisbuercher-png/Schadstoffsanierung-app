"use client";
import { useState } from "react";
import { datumText, tagVon } from "../../lib/v2/ablauf";
import { stammAendern, useDaten } from "../../lib/v2/store";
import { useJetzt } from "../../components/v2/hooks";
import type { Geraet, Mitarbeiter } from "../../lib/v2/typen";

/** Firma, Mitarbeitende und Geräteinventar – nur Projektleitung. Daraus prüft die App Ausbildung, Vorsorge und Revisionen. */
export default function Stammdaten() {
  const { stamm, benutzer } = useDaten();
  const [neuM, setNeuM] = useState(""); const [neuG, setNeuG] = useState("");
  const jetzt = useJetzt();
  if (benutzer?.rolle !== "admin") return <main className="seite schmal"><h1>Nur für die Projektleitung</h1></main>;
  const heute = tagVon(jetzt);
  const m = (id: string, t: Partial<Mitarbeiter>) => stammAendern((s) => { s.mitarbeiter[id] = { ...s.mitarbeiter[id], ...t }; });
  const g = (id: string, t: Partial<Geraet>) => stammAendern((s) => { s.geraete[id] = { ...s.geraete[id], ...t }; });
  const firma = stamm.firma || { name: "B&B Schadstoffsanierung" };
  return (
    <main className="seite">
      <h1>Stammdaten</h1>
      <p className="sub">Änderungen werden sofort gespeichert und protokolliert.</p>
      <section className="karte" style={{ marginTop: 16 }}>
        <h2>Firma</h2>
        <div className="felder" style={{ marginTop: 10 }}>
          <label className="feld">Name<input type="text" defaultValue={firma.name} onBlur={(e) => stammAendern((s) => { s.firma = { ...firma, name: e.target.value }; })} /></label>
          <label className="feld">Suva-Anerkennung Nr.<input type="text" defaultValue={firma.suvaAnerkennung} onBlur={(e) => stammAendern((s) => { s.firma = { ...firma, suvaAnerkennung: e.target.value }; })} /></label>
          <label className="feld">Gültig bis<input type="date" defaultValue={firma.anerkennungBis} onChange={(e) => stammAendern((s) => { s.firma = { ...firma, anerkennungBis: e.target.value }; })} /></label>
        </div>
      </section>
      <section className="karte" style={{ marginTop: 16 }}>
        <h2>Mitarbeitende</h2>
        <div className="scroll"><table className="tab" style={{ marginTop: 10 }}>
          <thead><tr><th>Name</th><th>Rolle</th><th>Neu</th><th>Ausbildung bis</th><th>Vorsorge gemeldet</th><th>Telefon</th><th>Sprache</th><th>Aktiv</th></tr></thead>
          <tbody>{Object.values(stamm.mitarbeiter).sort((a, b) => a.name.localeCompare(b.name)).map((x) => (
            <tr key={x.id}>
              <td><input type="text" defaultValue={x.name} onBlur={(e) => m(x.id, { name: e.target.value })} aria-label="Name" style={{ minWidth: 150 }} /></td>
              <td><select value={x.rolle} onChange={(e) => m(x.id, { rolle: e.target.value as Mitarbeiter["rolle"] })}><option>Vorarbeiter</option><option>Sanierer</option><option>Hilfskraft</option></select></td>
              <td><input className="box" type="checkbox" checked={x.neu} onChange={(e) => m(x.id, { neu: e.target.checked })} aria-label="Neu" /></td>
              <td><input type="date" defaultValue={x.ausbildungBis} onChange={(e) => m(x.id, { ausbildungBis: e.target.value })} aria-label="Ausbildung bis" />{x.ausbildungBis && x.ausbildungBis < heute && <span className="warn">abgelaufen</span>}</td>
              <td><input className="box" type="checkbox" checked={Boolean(x.vorsorge)} onChange={(e) => m(x.id, { vorsorge: e.target.checked })} aria-label="Vorsorge" /></td>
              <td><input type="tel" defaultValue={x.telefon} onBlur={(e) => m(x.id, { telefon: e.target.value })} aria-label="Telefon" style={{ minWidth: 120 }} /></td>
              <td><input type="text" defaultValue={x.sprache} onBlur={(e) => m(x.id, { sprache: e.target.value })} aria-label="Sprache" style={{ minWidth: 110 }} /></td>
              <td><input className="box" type="checkbox" checked={x.aktiv} onChange={(e) => m(x.id, { aktiv: e.target.checked })} aria-label="Aktiv" /></td>
            </tr>))}</tbody>
        </table></div>
        <form className="row" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); if (!neuM.trim()) return; const id = crypto.randomUUID().slice(0, 8); stammAendern((s) => { s.mitarbeiter[id] = { id, name: neuM.trim(), rolle: "Sanierer", neu: true, aktiv: true }; }); setNeuM(""); }}>
          <input type="text" value={neuM} onChange={(e) => setNeuM(e.target.value)} placeholder="Vorname Name" aria-label="Neuer Mitarbeiter" style={{ maxWidth: 280 }} /><button className="btn dk">Hinzufügen</button>
        </form>
      </section>
      <section className="karte" style={{ marginTop: 16 }}>
        <h2>Geräteinventar</h2>
        <div className="scroll"><table className="tab" style={{ marginTop: 10 }}>
          <thead><tr><th>Bezeichnung</th><th>Typ</th><th>Nr.</th><th>Leistung m³/h</th><th>Revision bis</th></tr></thead>
          <tbody>{Object.values(stamm.geraete).sort((a, b) => a.nr.localeCompare(b.nr)).map((x) => (
            <tr key={x.id}>
              <td><input type="text" defaultValue={x.name} onBlur={(e) => g(x.id, { name: e.target.value })} aria-label="Bezeichnung" style={{ minWidth: 150 }} /></td>
              <td><select value={x.typ} onChange={(e) => g(x.id, { typ: e.target.value as Geraet["typ"] })}><option>UHG</option><option>Sauger</option><option>Messgerät</option><option>Anderes</option></select></td>
              <td><input type="text" defaultValue={x.nr} onBlur={(e) => g(x.id, { nr: e.target.value })} aria-label="Nummer" style={{ minWidth: 80 }} /></td>
              <td><input type="number" defaultValue={x.leistung} onBlur={(e) => g(x.id, { leistung: Number(e.target.value) || undefined })} aria-label="Leistung" style={{ minWidth: 90 }} /></td>
              <td><input type="date" defaultValue={x.revisionBis} onChange={(e) => g(x.id, { revisionBis: e.target.value })} aria-label="Revision bis" />{(!x.revisionBis || x.revisionBis < heute) && <span className="warn">{x.revisionBis ? `abgelaufen ${datumText(x.revisionBis)}` : "fehlt"}</span>}</td>
            </tr>))}</tbody>
        </table></div>
        <form className="row" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); if (!neuG.trim()) return; const id = crypto.randomUUID().slice(0, 8); stammAendern((s) => { s.geraete[id] = { id, name: neuG.trim(), typ: "UHG", nr: "" }; }); setNeuG(""); }}>
          <input type="text" value={neuG} onChange={(e) => setNeuG(e.target.value)} placeholder="z.B. UHG 2000" aria-label="Neues Gerät" style={{ maxWidth: 280 }} /><button className="btn dk">Hinzufügen</button>
        </form>
      </section>
    </main>
  );
}
