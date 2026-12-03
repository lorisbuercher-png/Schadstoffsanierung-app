"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ausbildungGueltig, checklisteOk, dauerText, gastSperren, GRENZEN, inDerZone, instruiert, letzteMessung, maskenzeit,
  personName, tagVon, teamIds, uhrzeit, zutrittSperren,
} from "../../lib/v2/ablauf";
import { baustelleAendern } from "../../lib/v2/store";
import type { Baustelle, Stammdaten } from "../../lib/v2/typen";

/** Schleusentafel: wer ist drin, wie lange, wer darf hinein – mit Besuch, «Alle raus» und Journal. */
export default function Schleuse({ b, stamm, jetzt, name }: { b: Baustelle; stamm: Stammdaten; jetzt: number; name: string }) {
  const heute = tagVon(jetzt);
  const drin = inDerZone(b, jetzt);
  const drinIds = new Set(drin.map((d) => d.mitarbeiter));
  const draussen = teamIds(b).filter((m) => !drinIds.has(m));
  const m = letzteMessung(b, jetzt);
  const [alleRaus, setAlleRaus] = useState(false);
  const [gast, setGast] = useState({ name: "", firma: "", ok: false });
  const [gastOffen, setGastOffen] = useState(false);
  const gSperren = gastSperren(b, stamm, jetzt);
  const journal = Object.values(b.zutritte).filter((z) => tagVon(z.zeit) === heute && z.zeit <= jetzt).sort((x, y) => y.zeit - x.zeit);

  const buchen = (ids: string[], typ: "ein" | "aus", extra: { grund?: string; gast?: { name: string; firma?: string }; text?: string } = {}) =>
    baustelleAendern(b.id, extra.text || `${ids.map((i) => personName(b, stamm, i)).join(", ")} ${typ === "ein" ? "eingeschleust" : "ausgeschleust"}${extra.grund ? ` – ${extra.grund}` : ""}`, (x) => {
      const t = Date.now();
      ids.forEach((mid) => { x.zutritte[crypto.randomUUID()] = { mitarbeiter: mid, typ, zeit: t, name, ...(extra.grund ? { grund: extra.grund } : {}), ...(extra.gast ? { gast: extra.gast } : {}) }; });
    });

  function gastEin() {
    if (!gast.name.trim() || !gast.ok) return;
    const id = `gast-${crypto.randomUUID().slice(0, 8)}`;
    const g = { name: gast.name.trim(), ...(gast.firma.trim() ? { firma: gast.firma.trim() } : {}) };
    buchen([id], "ein", { gast: g, text: `Besuch ${g.name}${g.firma ? ` (${g.firma})` : ""} eingeschleust – PSA und Instruktion kontrolliert durch ${name}` });
    setGast({ name: "", firma: "", ok: false }); setGastOffen(false);
  }

  return (
    <div className="schleuse">
      <div className="schleuse-kopf">
        <div className={`zaehler ${drin.length ? "rot" : ""}`}><b>{drin.length}</b><span>in der Zone</span></div>
        <div className="zaehler"><b>{draussen.length}</b><span>draussen</span></div>
        <div className={`zaehler ${!m || m.pa < GRENZEN.unterdruckMin ? "rot" : "gruen"}`}><b>{m ? m.pa : "–"}</b><span>Pa {m ? `um ${uhrzeit(m.zeit)}` : "nicht gemessen"}</span></div>
        {drin.length > 0 && !alleRaus && <button className="btn loesch" onClick={() => setAlleRaus(true)}>⚠ Alle ausschleusen</button>}
      </div>
      {alleRaus && (
        <div className="karte stack" style={{ borderColor: "#ff3b30" }}>
          <b>Alle {drin.length} Personen jetzt ausschleusen?</b>
          <div className="row">
            <button className="btn loesch" onClick={() => { buchen([...drinIds], "aus", { grund: "Alarm / Evakuierung" }); setAlleRaus(false); }}>Alarm / Evakuierung</button>
            <button className="btn dk" onClick={() => { buchen([...drinIds], "aus", { grund: "Pause" }); setAlleRaus(false); }}>Pause</button>
            <button className="btn dk" onClick={() => { buchen([...drinIds], "aus", { grund: "Feierabend" }); setAlleRaus(false); }}>Feierabend</button>
            <button className="btn" onClick={() => setAlleRaus(false)}>Abbrechen</button>
          </div>
        </div>
      )}

      <div className="sec">In der Zone</div>
      {!drin.length && <p className="mut" style={{ margin: 0 }}>Niemand in der Zone.</p>}
      <div className="personen">
        {drin.map(({ mitarbeiter: mid, seit }) => {
          const mz = maskenzeit(b, mid, jetzt), amStueck = jetzt - seit;
          const stueck = amStueck / GRENZEN.maskeAmStueckMs, tag = mz.total / GRENZEN.maskeProTagMs;
          const stufe = stueck >= 1 || tag >= 1 ? "rot" : stueck >= 0.83 || tag >= 0.9 ? "gelb" : "";
          const istGast = mid.startsWith("gast-");
          return (
            <div key={mid} className={`person drin ${stufe}`}>
              <div className="person-kopf"><b>{personName(b, stamm, mid)}</b>{istGast ? <span className="tag y">Besuch</span> : <span className="mut">{stamm.mitarbeiter[mid]?.rolle}</span>}</div>
              <div className="uhr">{dauerText(amStueck)}<small> seit {uhrzeit(seit)}</small></div>
              {!istGast && <>
                <Balken wert={stueck} text={`Am Stück ${dauerText(amStueck)} / 3:00 h`} />
                <Balken wert={tag} text={`Heute ${dauerText(mz.total)} / 7:00 h`} />
              </>}
              {stufe === "rot" && <p className="warn" style={{ margin: 0 }}>{stueck >= 1 ? "3 h am Stück erreicht: Pause!" : "Tageslimit 7 h erreicht"}</p>}
              <button className="btn dk gross" onClick={() => buchen([mid], "aus")}>Ausschleusen</button>
            </div>
          );
        })}
      </div>

      <div className="sec">Draussen</div>
      <div className="personen">
        {draussen.map((mid) => {
          const sp = zutrittSperren(b, stamm, mid, jetzt), mz = maskenzeit(b, mid, jetzt);
          const psa = checklisteOk(b.psa[heute]?.[mid], "PSA"), inst = instruiert(b, stamm, mid), ausb = ausbildungGueltig(stamm, mid, heute);
          const andere = sp.filter((s) => !["psa", "instruktion"].includes(s.aktion || "") && !s.text.startsWith("Asbest-Ausbildung"));
          return (
            <div key={mid} className={`person ${sp.length ? "gesperrt" : "bereit"}`}>
              <div className="person-kopf"><b>{stamm.mitarbeiter[mid]?.name || mid}</b><span className="mut">{stamm.mitarbeiter[mid]?.rolle}</span></div>
              <div className="row" style={{ gap: 6 }}>
                <Chip ok={inst} text="Instruktion" href={inst ? undefined : `/baustelle/schritt?id=${b.id}&s=instruktion&w=${mid}`} />
                <Chip ok={psa} text="PSA heute" href={psa ? undefined : `/baustelle/schritt?id=${b.id}&s=psa&w=${mid}`} />
                <Chip ok={ausb} text="Ausbildung" />
              </div>
              <small className="mut">Maske heute {dauerText(mz.total)} von 7:00 h</small>
              {andere.length > 0 && <small className="warn">{andere.map((s) => s.text).join(" · ")}</small>}
              <button className="btn p gross" disabled={sp.length > 0} onClick={() => buchen([mid], "ein")}>{sp.length ? "Gesperrt" : "Einschleusen"}</button>
            </div>
          );
        })}
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn" onClick={() => setGastOffen(!gastOffen)}>{gastOffen ? "Besuch abbrechen" : "+ Besuch einschleusen (Fachbauleitung, Suva …)"}</button>
      </div>
      {gastOffen && (
        <div className="karte stack" style={{ marginTop: 8 }}>
          <div className="felder">
            <label className="feld">Name<input type="text" value={gast.name} onChange={(e) => setGast({ ...gast, name: e.target.value })} /></label>
            <label className="feld">Firma / Funktion<input type="text" value={gast.firma} placeholder="z. B. Fachbauleitung, Suva" onChange={(e) => setGast({ ...gast, firma: e.target.value })} /></label>
          </div>
          <label className="row"><input className="box" type="checkbox" checked={gast.ok} onChange={(e) => setGast({ ...gast, ok: e.target.checked })} /> PSA (Maske, Anzug) kontrolliert und über Verhalten in der Zone instruiert</label>
          {gSperren.length > 0 && <small className="warn">{gSperren.join(" · ")}</small>}
          <button className="btn p" disabled={!gast.name.trim() || !gast.ok || gSperren.length > 0} onClick={gastEin}>Besuch einschleusen</button>
        </div>
      )}

      <details style={{ marginTop: 12 }}>
        <summary>Schleusenjournal heute ({journal.length} Buchungen)</summary>
        <table className="tab" style={{ marginTop: 8 }}><tbody>
          {journal.map((z, i) => (
            <tr key={i}><td style={{ whiteSpace: "nowrap" }}>{uhrzeit(z.zeit)}</td><td>{z.typ === "ein" ? "▶ Ein" : "■ Aus"}</td><td>{personName(b, stamm, z.mitarbeiter)}{z.grund ? <span className="mut"> · {z.grund}</span> : null}</td><td className="mut">gebucht von {z.name}</td></tr>
          ))}
        </tbody></table>
      </details>
      <small className="mut" style={{ display: "block", marginTop: 8 }}>Zutritt nur mit Tagescheck, Unterdruck ab {GRENZEN.unterdruckMin} Pa, gültiger Ausbildung, Instruktion und PSA-Kontrolle des Tages. Maske max. 3 h am Stück und 7 h pro Tag.</small>
    </div>
  );
}

function Balken({ wert, text }: { wert: number; text: string }) {
  const w = Math.min(1, wert);
  return <div className="mbalken"><i style={{ width: `${w * 100}%`, background: wert >= 1 ? "#ff3b30" : wert >= 0.83 ? "#ff9500" : "#34c759" }} /><span>{text}</span></div>;
}
function Chip({ ok, text, href }: { ok: boolean; text: string; href?: string }) {
  const c = <span className={`tag ${ok ? "ok" : "r"}`}>{ok ? "✓" : "✗"} {text}</span>;
  return href ? <Link href={href} style={{ textDecoration: "none" }}>{c}</Link> : c;
}
