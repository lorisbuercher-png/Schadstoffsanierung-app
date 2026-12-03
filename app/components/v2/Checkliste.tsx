"use client";
import { Fragment, useRef, useState } from "react";
import { abweichend, checklisteStand, datumText, erwartet, fragen, tagVon, uhrzeit } from "../../lib/v2/ablauf";
import { CHECKLISTEN, type ChecklistenCode } from "../../lib/v2/checklisten";
import { dateiSpeichern } from "../../lib/v2/dateien";
import type { Antwort, Checkliste } from "../../lib/v2/typen";
import { DateiFeld, DateiLink, DateiListe } from "./Dateien";
import Unterschrift, { type UnterschriftRef } from "./Unterschrift";

const OPTIONEN: Antwort[] = ["ja", "nein", "na"];

/** Checkliste ausfüllen und unterschreiben. Nach der Unterschrift ist sie gesperrt; eine Korrektur braucht eine neue Unterschrift
 *  (jede Version bleibt in der Datenbank erhalten). */
export default function ChecklisteEditor({ code, wert, baustelleId, standardName, nameLabel = "Unterschrift von", zeichnen, onSpeichern }: {
  code: ChecklistenCode; wert?: Checkliste; baustelleId: string; standardName: string; nameLabel?: string; zeichnen?: boolean;
  onSpeichern: (cl: Checkliste, korrektur: boolean) => void;
}) {
  const vorlage = CHECKLISTEN[code];
  const [cl, setCl] = useState<Checkliste>(() => structuredClone(wert || { a: {} }));
  const [bearbeiten, setBearbeiten] = useState(!wert?.unterschrift);
  const [name, setName] = useState(standardName);
  const [fehler, setFehler] = useState("");
  const pad = useRef<UnterschriftRef>(null);
  const stand = checklisteStand(cl, code);
  const labels = code === "AS8" ? ["Ja", "Nein", "Unklar"] : ["Ja", "Nein", "N/A"];
  const setze = (f: (c: Checkliste) => void) => setCl((alt) => { const n = structuredClone(alt); f(n); return n; });

  async function unterschreiben() {
    setFehler("");
    if (!stand.vollstaendig) return setFehler(`Noch ${stand.total - stand.beantwortet} Fragen offen.`);
    if (vorlage.strikt && stand.nein.some((f) => !cl.bem?.[f.key]?.trim())) return setFehler("Bei jeder roten Antwort beschreiben, was nicht in Ordnung ist.");
    if (!name.trim()) return setFehler("Name eintragen.");
    if (zeichnen && pad.current?.leer()) return setFehler("Bitte unterschreiben.");
    let bild;
    if (zeichnen) { const blob = await pad.current!.alsBlob(); if (blob) bild = await dateiSpeichern(blob, baustelleId, `unterschrift-${code}.png`); }
    onSpeichern({ ...cl, unterschrift: { name: name.trim(), zeit: Date.now(), ...(bild ? { bild } : {}) } }, Boolean(wert?.unterschrift));
  }

  return (
    <div>
      <p className="sub">
        {stand.vollstaendig ? <span className="okt">✓ Vollständig beantwortet</span> : `${stand.beantwortet} von ${stand.total} beantwortet`}
        {stand.nein.length ? ` · ${stand.nein.length} × abweichend` : ""}
        {vorlage.strikt ? " · Eine rote Antwort erzeugt einen Mangel" : " · Abklärung: orange heisst «bitte festhalten», kein Mangel"}
      </p>
      {wert?.unterschrift && !bearbeiten && (
        <div className="karte grau row" style={{ justifyContent: "space-between" }}>
          <span className="okt">Unterschrieben von {wert.unterschrift.name}, {datumText(tagVon(wert.unterschrift.zeit))} {uhrzeit(wert.unterschrift.zeit)}</span>
          <button className="btn" onClick={() => setBearbeiten(true)}>Korrigieren</button>
        </div>
      )}
      {fragen(code).map((f, i, alle) => {
        const kopf = i === 0 || f.abschnitt !== alle[i - 1].abschnitt ? <div className="sec">{f.abschnitt}</div> : null;
        const v = cl.a[f.key];
        const ab = abweichend(code, f.key, v);
        const farbe = (o: Antwort) => (v !== o ? "" : o === "na" ? "na" : abweichend(code, f.key, o) ? (vorlage.strikt ? "schlecht" : "hinweis") : "gut");
        return (
          <Fragment key={f.key}>
            {kopf}
            <div className="frage">
              <div className="frage-k">
                <span><i>{f.nr}</i>{f.text}</span>
                <div className="yn" role="group" aria-label={f.nr}>
                  {OPTIONEN.map((o, i) => <button key={o} type="button" disabled={!bearbeiten} className={farbe(o)} aria-pressed={v === o} onClick={() => setze((c) => { c.a[f.key] = o; })}>{labels[i]}</button>)}
                </div>
              </div>
              {(ab || cl.bem?.[f.key]) && (
                <div className="frage-d" style={ab && vorlage.strikt ? undefined : { background: ab ? "rgba(255, 149, 0, .12)" : "var(--pan)" }}>
                  <input type="text" aria-label={`Bemerkung ${f.nr}`} placeholder={ab && vorlage.strikt ? "Was ist nicht in Ordnung? Massnahme?" : ab ? "Was genau? Wie wird vorgegangen? (optional)" : "Bemerkung (optional)"} value={cl.bem?.[f.key] || ""} disabled={!bearbeiten} onChange={(e) => setze((c) => { c.bem = { ...c.bem, [f.key]: e.target.value }; })} />
                  <div className="row">
                    <DateiListe dateien={cl.fotos?.[f.key]} />
                    {bearbeiten && <DateiFeld baustelleId={baustelleId} kamera label="Foto" accept="image/*" onNeu={(r) => setze((c) => { c.fotos = { ...c.fotos, [f.key]: [...(c.fotos?.[f.key] || []), r] }; })} />}
                  </div>
                </div>
              )}
            </div>
          </Fragment>
        );
      })}
      {bearbeiten && (
        <div className="fuss">
          {zeichnen && <div style={{ flex: "1 1 100%" }}><Unterschrift ref={pad} /></div>}
          <label className="feld">{nameLabel}<input type="text" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className="btn" title="Füllt offene Fragen mit der erwarteten Antwort. Fragen, bei denen Ja und Nein möglich sind, bleiben offen."
            onClick={() => setze((c) => fragen(code).forEach((f) => { const e = erwartet(code, f.key); if (!c.a[f.key] && e !== "frei") c.a[f.key] = e; }))}>Offene mit Standard</button>
          <button className="btn p" onClick={() => void unterschreiben()}>Unterschreiben</button>
          {fehler && <p className="warn" style={{ flex: "1 1 100%", margin: 0 }}>{fehler}</p>}
        </div>
      )}
    </div>
  );
}

/** Nur-Lese-Darstellung für den Ordner und die Suva-Kontrolle */
export function ChecklisteAnzeige({ code, cl, titel }: { code: ChecklistenCode; cl?: Checkliste; titel?: string }) {
  if (!cl) return <p className="mut">{titel || CHECKLISTEN[code].name}: nicht ausgefüllt.</p>;
  const t = { ja: "Ja", nein: "Nein", na: code === "AS8" ? "Unklar" : "N/A" } as const;
  return (
    <div>
      {titel !== "" && <h3>{titel || CHECKLISTEN[code].name}</h3>}
      <div className="scroll">
        <table className="tab">
          <thead><tr><th>Nr.</th><th>Prüfpunkt</th><th>Antwort</th><th>Bemerkung</th></tr></thead>
          <tbody>
            {fragen(code).map((f) => (
              <tr key={f.key}>
                <td>{f.nr}</td><td>{f.text}</td>
                <td><span className={`tag ${!cl.a[f.key] || cl.a[f.key] === "na" ? "g" : abweichend(code, f.key, cl.a[f.key]) ? (CHECKLISTEN[code].strikt ? "r" : "y") : "ok"}`}>{cl.a[f.key] ? t[cl.a[f.key]] : "offen"}</span></td>
                <td>{cl.bem?.[f.key]}{cl.fotos?.[f.key] && <DateiListe dateien={cl.fotos[f.key]} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mut">{cl.unterschrift ? <>Unterschrieben: {cl.unterschrift.name}, {datumText(tagVon(cl.unterschrift.zeit))} {uhrzeit(cl.unterschrift.zeit)}</> : "Nicht unterschrieben"}</p>
      {cl.unterschrift?.bild && <span className="sig-bild"><DateiLink r={cl.unterschrift.bild} gross /></span>}
    </div>
  );
}
