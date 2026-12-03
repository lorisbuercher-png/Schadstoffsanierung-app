"use client";
import { datumText, NOTFALL, NOTFALL_FELDER, SCHNITTSTELLEN, tagVon, uhrzeit } from "../../lib/v2/ablauf";
import { AUSSCHLEUSEN, KAPITEL, luftbilanzKurz, teamListe, type SanPlan } from "../../lib/v2/sanierungsplan";
import type { Baustelle, Stammdaten } from "../../lib/v2/typen";
import { DateiLink } from "./Dateien";

/** Sanierungsplan als Dokument (Vorlage 5_2) – für Vorschau, Druck/PDF und Register 1 */
export default function SanierungsplanDokument({ b, stamm, p }: { b: Baustelle; stamm: Stammdaten; p: SanPlan }) {
  const team = teamListe(b, stamm);
  const kontakte = Object.values(b.kontakte || {}).sort((x, y) => idx(x.rolle) - idx(y.rolle));
  const zonenbild = b.schritte.zonenplan?.dateien?.filter((d) => d.typ.startsWith("image/") && !d.name.includes("_3D_")).at(-1);
  const lb = luftbilanzKurz(b);
  const n = b.notfallkonzept || {};
  return (
    <article className="sanplan">
      <header>
        <span className="regnr">{stamm.firma?.name || "B&B Schadstoffsanierung"}</span>
        <h2 style={{ margin: "4px 0 0" }}>Arbeitsplan Asbest-Sanierung</h2>
        <p className="mut" style={{ margin: 0 }}>Sicherheits- und Gesundheitsschutzkonzept</p>
      </header>
      <table className="tab"><tbody>
        <tr><th>Objekt</th><td>{b.name}</td></tr>
        <tr><th>Adresse</th><td>{b.adresse}{b.adresse ? ", " : ""}{b.ort}</td></tr>
        <tr><th>Zeitplan</th><td>Start Zonenbau {datumText(p.zeit.zonenbau)} · Start Sanierung {datumText(p.zeit.start)} · Ende Sanierung {datumText(p.zeit.ende)}</td></tr>
        <tr><th>Projekt-Nummer</th><td>{b.nr}</td></tr>
        <tr><th>Datum / Version</th><td>{p.erstellt ? `${datumText(tagVon(p.erstellt.zeit))}, Version ${p.version}` : `Entwurf, Version ${p.version}`}</td></tr>
      </tbody></table>
      <div className="sos" style={{ maxWidth: 560, margin: "12px 0" }}>{NOTFALL.map((x) => <div key={x.nr}><b>{x.nr}</b><small>{x.name}</small></div>)}</div>

      <h3>Team</h3>
      <table className="tab"><thead><tr><th>Funktion</th><th>Name</th><th>Tel.</th><th>Weisungsbefugt</th></tr></thead><tbody>
        <tr><td>Projektleiter/in</td><td>{p.projektleiter}</td><td></td><td>✓</td></tr>
        {team.map((m) => <tr key={m.id}><td>{m.rolle}</td><td>{m.name}</td><td>{m.telefon}</td><td>{m.rolle === "Vorarbeiter" ? "✓" : ""}</td></tr>)}
      </tbody></table>

      <h3>1 Organisation / Kontaktpersonen</h3>
      <table className="tab"><thead><tr><th>Rolle</th><th>Firma</th><th>Zuständige Person</th><th>Telefon / E-Mail</th></tr></thead><tbody>
        {kontakte.map((k, i) => <tr key={i}><td>{k.rolle}</td><td>{k.firma}</td><td>{k.name}</td><td>{[k.telefon, k.email].filter(Boolean).join(" · ")}</td></tr>)}
      </tbody></table>

      <h3>2 Ausgangslage und Zielsetzungen</h3>
      <h4>2.1 Bauvorhaben / Projekt-Perimeter</h4>
      <Text t={p.perimeter} /><Text t={p.parallel} /><Text t={p.nutzung} />
      <h4>2.2 Auftrag: folgende Materialien sind zu sanieren</h4>
      <table className="tab"><thead><tr><th>Zone</th><th>Raum</th><th>Material</th><th>Ausmass</th><th>Bereich</th><th>Referenz / Bemerkung</th></tr></thead><tbody>
        {p.materialien.filter((m) => m.material || m.raum).map((m, i) => <tr key={i}><td>{m.zone}</td><td>{m.raum}</td><td>{m.material}</td><td>{m.ausmass}</td><td>{m.bereich === "rot" ? "Rot" : "Orange"}</td><td>{m.referenz}</td></tr>)}
      </tbody></table>
      <h4>2.3 Abgrenzung</h4><Text t={p.abgrenzung} />

      <h3>3 Sanierungsablauf</h3><Text t={p.ablauf} />

      {KAPITEL.map((k) => (
        <section key={k.nr}>
          <h3>{k.nr} {k.titel}</h3>
          <table className="tab"><tbody>
            {k.gruppen.flatMap((g) => g.punkte.map((pt, i) => {
              const w = p.wahl[pt.key] || [];
              if (!w.length && !p.notiz[pt.key]) return null;
              return (
                <tr key={pt.key}>
                  <th style={{ width: "34%" }}>{i === 0 && <small className="mut" style={{ display: "block" }}>{g.titel}</small>}{pt.label}</th>
                  <td>{w.map((x) => <div key={x}>{x}</div>)}
                    {pt.key === "luftwechsel" && lb && <div className="mut">{lb}</div>}
                    {p.notiz[pt.key] && <div style={{ whiteSpace: "pre-line" }}><i>{p.notiz[pt.key]}</i></div>}</td>
                </tr>
              );
            }))}
            {k.nr === "6" && NOTFALL_FELDER.filter((f) => n[f.k]).map((f) => <tr key={f.k}><th>{f.label}</th><td style={{ whiteSpace: "pre-line" }}>{n[f.k]}</td></tr>)}
            {k.nr === "7" && AUSSCHLEUSEN.map(([a, t]) => <tr key={a}><th>{a}</th><td>{t}</td></tr>)}
          </tbody></table>
          {k.nr === "7" && <>
            <h4>7.3 Erwartete Abfallmenge und Destination</h4>
            <table className="tab"><thead><tr><th>Material</th><th>VeVA-Code</th><th>kg</th><th>Zwischenlager</th><th>Deponie</th><th>Abnahmebetrieb</th></tr></thead><tbody>
              {p.abfaelle.filter((a) => a.material).map((a, i) => <tr key={i}><td>{a.material}</td><td>{a.veva}</td><td>{a.kg}</td><td>{a.zwischenlager}</td><td>{a.deponie}</td><td>{a.betrieb}</td></tr>)}
            </tbody></table>
          </>}
        </section>
      ))}

      <h3>Beilagen</h3>
      <p><b>Beilage 1/2: Zonenplan</b> {zonenbild ? "" : <span className="warn">– noch nicht gezeichnet</span>}</p>
      {zonenbild && <span className="plan-bild"><DateiLink r={zonenbild} gross /></span>}
      <p><b>Beilage 3: Luftbilanz</b> {lb || <span className="warn">– noch nicht gerechnet</span>}</p>
      <p><b>Anhang: Checkliste Sanierungsplan (AS6)</b> {b.checklisten.AS6?.unterschrift ? `unterschrieben von ${b.checklisten.AS6.unterschrift.name}` : <span className="warn">– offen</span>}</p>
      {p.erstellt && <p className="okt">Erstellt und unterschrieben: {p.erstellt.name}, {datumText(tagVon(p.erstellt.zeit))} {uhrzeit(p.erstellt.zeit)}</p>}
    </article>
  );
}

const idx = (r: string) => { const i = SCHNITTSTELLEN.findIndex((x) => x.rolle === r); return i < 0 ? 99 : i; };
const Text = ({ t }: { t?: string }) => (t?.trim() ? <p style={{ whiteSpace: "pre-line" }}>{t}</p> : null);
