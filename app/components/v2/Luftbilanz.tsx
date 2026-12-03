"use client";
import { useState } from "react";
import { ERFAHRUNG, GRENZEN, luftbilanzRechnen, type LuftbilanzWerte, type Raum } from "../../lib/v2/ablauf";

const f0 = (n: number) => Math.round(n).toLocaleString("de-CH");
const f1 = (n: number) => n.toLocaleString("de-CH", { maximumFractionDigits: 1 });

/** Luftbilanz in 7 Schritten nach BilBau Heft 3, Kapitel 12 */
export default function LuftbilanzRechner({ start, nurLesen, onSpeichern, zonenplan }: { start?: LuftbilanzWerte; nurLesen?: boolean; onSpeichern?: (w: LuftbilanzWerte) => void; zonenplan?: React.ReactNode }) {
  const [w, setW] = useState<LuftbilanzWerte>(() => ({ raeume: [{ name: "Zone", l: 0, b: 0, h: 0 }], personenschleuse: "4", materialschleuse: true, leckFaktor: 3, uhgAnsatz: ERFAHRUNG.uhgAnsatz.minimal, ...structuredClone(start || {}) }));
  const r = luftbilanzRechnen(w);
  const set = (t: Partial<LuftbilanzWerte>) => setW((a) => ({ ...a, ...t }));
  const raum = (i: number, t: Partial<Raum>) => set({ raeume: (w.raeume || []).map((x, j) => (j === i ? { ...x, ...t } : x)) });
  const num = (v: string) => (v === "" ? undefined : Number(v.replace(",", ".")));
  const dis = nurLesen;

  return (
    <div className="stack">
      <section className="karte">
        <h2>Ergebnis</h2>
        <div className="row" style={{ alignItems: "baseline", gap: 18, marginTop: 8 }}>
          <span className="lw" style={{ color: r.ok ? "var(--grn)" : "var(--red)" }}>{r.uhgAnzahl || "–"} × UHG</span>
          <span className="mut">à {f0(r.uhgNominal)} m³/h nominal · real {f0(r.uhgTotal)} m³/h · {f1(r.luftwechsel)}-facher Luftwechsel</span>
        </div>
        {r.probleme.length ? <ul className="warn" style={{ margin: "10px 0 0", paddingLeft: 20 }}>{r.probleme.map((p) => <li key={p}>{p}</li>)}</ul> : <p className="okt">Luftbilanz geht auf: Die UHG saugen mehr ab, als an Zuluft hereinkommt.</p>}
      </section>

      <section className="karte">
        <h3>Schritt 0 · Zone aufzeichnen</h3>
        <p className="sub">Mit Position der UHG, Schleusen und Klappen. Der Zonenplan gehört in Register 2.</p>
        {zonenplan}
      </section>

      <section className="karte">
        <h3>Schritt 1 · Volumen der Sanierungszone</h3>
        <div className="scroll">
          <table className="tab">
            <thead><tr><th>Raum</th><th>Länge m</th><th>Breite m</th><th>Höhe m</th><th style={{ textAlign: "right" }}>m³</th><th /></tr></thead>
            <tbody>
              {(w.raeume || []).map((x, i) => (
                <tr key={i}>
                  <td><input type="text" value={x.name} disabled={dis} aria-label="Raum" onChange={(e) => raum(i, { name: e.target.value })} /></td>
                  {(["l", "b", "h"] as const).map((k) => <td key={k}><input type="number" inputMode="decimal" step="0.01" min="0" disabled={dis} aria-label={k} value={x[k] || ""} onChange={(e) => raum(i, { [k]: num(e.target.value) || 0 })} style={{ minWidth: 70 }} /></td>)}
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{f1(r.raeume[i]?.volumen || 0)}</td>
                  <td>{!dis && (w.raeume || []).length > 1 && <button className="lnk" onClick={() => set({ raeume: (w.raeume || []).filter((_, j) => j !== i) })}>Entfernen</button>}</td>
                </tr>
              ))}
              <tr><td colSpan={4}><b>Total</b></td><td style={{ textAlign: "right", whiteSpace: "nowrap" }}><b>{f1(r.volumen)} m³</b></td><td /></tr>
            </tbody>
          </table>
        </div>
        {!dis && <button className="btn" style={{ marginTop: 8 }} onClick={() => set({ raeume: [...(w.raeume || []), { name: "Vorraum zu Schleusen", l: 0, b: 0, h: 0 }] })}>+ Raum</button>}
      </section>

      <section className="karte">
        <h3>Schritt 2 · Benötigter Luftaustausch</h3>
        <p className="sub">Gemäss EKAS mindestens {GRENZEN.luftwechselMin}-mal pro Stunde, besser mit {GRENZEN.luftwechselRechenwert}-fach rechnen.</p>
        <p><b className="gross-zahl">{f0(r.bedarf)} <small>m³/h</small></b> <span className="mut">= {f1(r.volumen)} m³ × {GRENZEN.luftwechselRechenwert} (Minimum {f0(r.bedarfMin)} m³/h)</span></p>
      </section>

      <section className="karte">
        <h3>Schritt 3 · Zuluft durch Schleusen</h3>
        <div className="felder">
          <label className="feld">Personenschleuse
            <select value={w.personenschleuse} disabled={dis} onChange={(e) => set({ personenschleuse: e.target.value as LuftbilanzWerte["personenschleuse"], personenschleuseWert: undefined })}>
              <option value="4">4 Kammern (300–500 m³/h, gerechnet {ERFAHRUNG.personenschleuse4})</option>
              <option value="1">1 Kammer ({ERFAHRUNG.personenschleuse1} m³/h)</option>
              <option value="keine">Keine</option>
            </select>
          </label>
          <label className="feld">Eigener Wert m³/h (optional)<input type="number" inputMode="numeric" disabled={dis} value={w.personenschleuseWert ?? ""} onChange={(e) => set({ personenschleuseWert: num(e.target.value) })} /></label>
        </div>
        <label className="row" style={{ marginTop: 12 }}><input className="box" type="checkbox" disabled={dis} checked={w.materialschleuse !== false} onChange={(e) => set({ materialschleuse: e.target.checked })} /> Materialschleuse (Türen zu {f0(ERFAHRUNG.materialschleuse.zu)}, 1 Türe offen {f0(ERFAHRUNG.materialschleuse.offen)} m³/h)</label>
        <p className="mut">Total Schleusen: {f0(r.schleusenMin)} bis {f0(r.schleusenMax)} m³/h</p>
      </section>

      <section className="karte">
        <h3>Schritt 4 · Zuluftklappen</h3>
        <p className="sub">Die kontrollierte Zuluft muss mindestens dem Luftaustausch aus Schritt 2 entsprechen. 1 Öffnung à 20 × 20 cm ≈ {f0(ERFAHRUNG.klappe)} m³/h. Klappen auch gegen tote Zonen.</p>
        <p className="mut">Differenz: {f0(r.bedarf)} − {f0(r.schleusenMin)} = {f0(r.differenz)} m³/h → Vorschlag {r.klappenVorschlag} Klappen</p>
        <label className="feld" style={{ maxWidth: 220 }}>Anzahl Klappen<input type="number" inputMode="numeric" min="0" disabled={dis} value={w.klappen ?? r.klappenVorschlag} onChange={(e) => set({ klappen: num(e.target.value) })} /></label>
      </section>

      <section className="karte">
        <h3>Schritt 5 · Leckagen</h3>
        <p className="sub">Leckage = Faktor × Volumen. Erfahrungswerte (Studie Frankreich):</p>
        <div className="row">
          {ERFAHRUNG.leckFaktoren.map((x) => <button key={x.text} className={`btn ${w.leckFaktor !== undefined && w.leckFaktor >= x.von && w.leckFaktor <= x.bis ? "dk" : ""}`} disabled={dis} onClick={() => set({ leckFaktor: x.von === x.bis ? x.von : Math.round((x.von + x.bis) / 2) })}>{x.text}: {x.von === x.bis ? x.von : `${x.von}–${x.bis}`}</button>)}
        </div>
        <label className="feld" style={{ maxWidth: 220, marginTop: 12 }}>Leckagefaktor<input type="number" inputMode="decimal" step="0.5" min="0" disabled={dis} value={w.leckFaktor ?? ""} onChange={(e) => set({ leckFaktor: num(e.target.value) })} /></label>
        <p className="mut">Leckage: {f1(r.leckFaktor)} × {f1(r.volumen)} = {f1(r.leckagen)} m³/h</p>
      </section>

      <section className="karte">
        <h3>Schritt 6 · Total Zuluft</h3>
        <table className="tab" style={{ maxWidth: 520 }}>
          <tbody>
            <tr><td>Zuluft Personenschleuse</td><td style={{ textAlign: "right" }}>{f0(r.personen)} m³/h</td></tr>
            <tr><td>Zuluft Materialschleuse (Höchstwert)</td><td style={{ textAlign: "right" }}>{f0(r.schleusenMax - r.personen)} m³/h</td></tr>
            <tr><td>Zuluft Klappen ({r.klappen} ×)</td><td style={{ textAlign: "right" }}>{f0(r.zuluftKlappen)} m³/h</td></tr>
            <tr><td>Leckagen</td><td style={{ textAlign: "right" }}>{f1(r.leckagen)} m³/h</td></tr>
            <tr><td><b>Total Zuluft</b></td><td style={{ textAlign: "right" }}><b>{f1(r.total)} m³/h</b></td></tr>
          </tbody>
        </table>
      </section>

      <section className="karte">
        <h3>Schritt 7 · Anzahl UHG</h3>
        <p className="sub">Nie mit voller Leistung rechnen: Durchschnittswert 85 %, Minimalwert 70 %.</p>
        <div className="felder">
          <label className="feld">Nominale Leistung pro UHG (m³/h)<input type="number" inputMode="numeric" disabled={dis} value={w.uhgLeistung ?? ""} onChange={(e) => set({ uhgLeistung: num(e.target.value) })} /></label>
          <label className="feld">Ansatz reale Leistung
            <select value={String(w.uhgAnsatz ?? 0.7)} disabled={dis} onChange={(e) => set({ uhgAnsatz: Number(e.target.value) })}>
              <option value="0.7">70 % (Minimalwert)</option><option value="0.85">85 % (Durchschnitt)</option>
            </select>
          </label>
          <label className="feld">Anzahl UHG<input type="number" inputMode="numeric" min="0" disabled={dis} value={w.uhgAnzahl ?? ""} placeholder={r.uhgNoetig ? `Vorschlag ${r.uhgNoetig}` : ""} onChange={(e) => set({ uhgAnzahl: num(e.target.value) })} /></label>
        </div>
        {r.uhgNominal > 0 && <p className="mut">{f0(r.uhgNominal)} m³/h → real {f0(r.uhgReal)} m³/h. Zuluft {f1(r.total)} m³/h ÷ {f0(r.uhgReal)} = mindestens {r.uhgNoetig} UHG. Gewählt: {r.uhgAnzahl} UHG = {f0(r.uhgTotal)} m³/h.</p>}
      </section>

      {!dis && onSpeichern && <div className="fuss"><span className="mut" style={{ flex: 1 }}>{r.ok ? "Bereit zum Abschliessen." : "Erst abschliessen, wenn die Bilanz aufgeht."}</span><button className="btn p" disabled={!r.ok} onClick={() => onSpeichern(w)}>Luftbilanz abschliessen</button></div>}
    </div>
  );
}
