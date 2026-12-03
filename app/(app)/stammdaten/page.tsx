"use client";
import { useEffect, useState } from "react";
import { datumText, tagVon } from "../../lib/v2/ablauf";
import { stammAendern, useDaten } from "../../lib/v2/store";
import { useJetzt } from "../../components/v2/hooks";
import type { Geraet, Mitarbeiter } from "../../lib/v2/typen";

/** Firma, Mitarbeitende und Geräteinventar – nur Projektleitung. Daraus prüft die App Ausbildung, Vorsorge und Revisionen. */
export default function Stammdaten() {
  const { stamm, benutzer, sync } = useDaten();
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
          <label className="feld">Kürzel Baustellennummer (Buchstaben)<input type="text" maxLength={5} defaultValue={firma.nrKuerzel || "BB"} onBlur={(e) => stammAendern((s) => { s.firma = { ...firma, nrKuerzel: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") || "BB" }; })} /></label>
          <label className="feld">Suva-Anerkennung Nr.<input type="text" defaultValue={firma.suvaAnerkennung} onBlur={(e) => stammAendern((s) => { s.firma = { ...firma, suvaAnerkennung: e.target.value }; })} /></label>
          <label className="feld">Gültig bis<input type="date" defaultValue={firma.anerkennungBis} onChange={(e) => stammAendern((s) => { s.firma = { ...firma, anerkennungBis: e.target.value }; })} /></label>
        </div>
      </section>
      {sync.modus === "cloud" && <Zugaenge ich={benutzer.id} />}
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

type Zugang = { email: string; name: string | null; rolle: "admin" | "vorarbeiter"; aktiv: number; erstellt: string };
/** Wer sich anmelden darf. Neue Firmenkonten erscheinen hier nach der ersten Anmeldung automatisch als Vorarbeiter. */
function Zugaenge({ ich }: { ich: string }) {
  const [liste, setListe] = useState<Zugang[] | null>(null);
  const [fehler, setFehler] = useState("");
  const laden = () => fetch("/api/benutzer", { cache: "no-store" }).then((r) => r.json()).then((d) => Array.isArray(d) ? setListe(d) : setFehler(d.fehler || "Nicht verfügbar")).catch(() => setFehler("Keine Verbindung"));
  useEffect(() => { void laden(); }, []);
  const aendern = async (z: Zugang, t: Partial<Zugang>) => {
    const r = await fetch("/api/benutzer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: z.email, name: z.name, rolle: t.rolle ?? z.rolle, aktiv: (t.aktiv ?? z.aktiv) ? true : false }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setFehler(d.fehler || "Speichern fehlgeschlagen"); else { setFehler(""); void laden(); }
  };
  return (
    <section className="karte" style={{ marginTop: 16 }}>
      <h2>Zugänge zur App</h2>
      <p className="sub">Wer sich mit einer @bb-schadstoffsanierung.ch-Adresse anmeldet, erscheint hier automatisch als Vorarbeiter.</p>
      {fehler && <p className="warn">{fehler}</p>}
      {!liste ? <p className="mut">Wird geladen …</p> : (
        <div className="scroll"><table className="tab">
          <thead><tr><th>E-Mail</th><th>Name</th><th>Rolle</th><th>Aktiv</th></tr></thead>
          <tbody>{liste.map((z) => (
            <tr key={z.email}>
              <td>{z.email}</td><td>{z.name}</td>
              <td><select value={z.rolle} disabled={z.email === ich} onChange={(e) => void aendern(z, { rolle: e.target.value as Zugang["rolle"] })}><option value="admin">Projektleitung</option><option value="vorarbeiter">Vorarbeiter</option></select></td>
              <td><input className="box" type="checkbox" checked={Boolean(z.aktiv)} disabled={z.email === ich} onChange={(e) => void aendern(z, { aktiv: e.target.checked ? 1 : 0 })} aria-label="Aktiv" /></td>
            </tr>))}</tbody>
        </table></div>
      )}
    </section>
  );
}
