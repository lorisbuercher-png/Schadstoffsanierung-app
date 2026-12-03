"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  aktuellePhase, checklisteOk, datumText, dauerText, GRENZEN, inDerZone, letzteMessung, maskenzeit, naechsterSchritt, NOTFALL, offeneMaengel,
  PHASE_SANIERUNG, PHASEN, register, schrittErledigt, tagesabschlussSperren, tagVon, teamIds, uhrzeit, zutrittSperren,
} from "../../lib/v2/ablauf";
import { baustelleAendern, useDaten } from "../../lib/v2/store";
import type { Baustelle, DateiRef, Stammdaten } from "../../lib/v2/typen";
import { DateiFeld, DateiListe } from "../../components/v2/Dateien";
import { useJetzt } from "../../components/v2/hooks";
import Route from "../../components/v2/Route";

function BaustellePageInhalt() {
  const id = useSearchParams().get("id") || "";
  const { baustellen, stamm, benutzer } = useDaten();
  const jetzt = useJetzt(), heute = tagVon(jetzt);
  const b = baustellen.find((x) => x.id === id);
  const [auswahl, setAuswahl] = useState<number | null>(null);
  if (!b) return <main className="seite"><Link className="zurueck" href="/">‹ Baustellen</Link><h1>Baustelle nicht gefunden</h1></main>;
  const p = aktuellePhase(b, stamm, heute), sel = auswahl ?? Math.min(p, PHASEN.length - 1);
  const z = inDerZone(b, jetzt), krit = offeneMaengel(b).some(([, m]) => m.kritisch), n = naechsterSchritt(b, stamm, heute);

  return (
    <main className="seite">
      <Link className="zurueck" href="/">‹ Baustellen</Link>
      <div className="kopf">
        <div><h1>{b.name}</h1><p className="meta">{b.nr} · {b.adresse ? `${b.adresse}, ` : ""}{b.ort} · Start {datumText(b.start)}{b.art ? ` · ${b.art}` : ""}</p></div>
        {p >= PHASEN.length ? <span className="chip ok">Abgeschlossen</span>
          : p === PHASE_SANIERUNG ? <span className={`chip ${krit ? "bad" : z.length ? "run" : "ok"}`}>{krit ? "Kritischer Mangel offen" : z.length ? `Sanierung läuft · ${z.length} in der Zone` : "Zone freigegeben"}</span>
          : <span className="chip run">Nächster Schritt: {n?.titel}</span>}
      </div>
      <Route b={b} stamm={stamm} heute={heute} sel={sel} onSel={setAuswahl} />
      <div className="cols">
        <div className="stack">
          {sel === PHASE_SANIERUNG && p === PHASE_SANIERUNG && <Heute b={b} stamm={stamm} jetzt={jetzt} name={benutzer!.name} />}
          <PhaseKarte b={b} stamm={stamm} heute={heute} i={sel} p={p} admin={benutzer?.rolle === "admin"} />
        </div>
        <div className="stack">
          <Maengel b={b} name={benutzer!.name} />
          <Ordner b={b} stamm={stamm} heute={heute} />
          <NotfallKarte b={b} />
          <KontakteKarte b={b} />
        </div>
      </div>
    </main>
  );
}

function NotfallKarte({ b }: { b: Baustelle }) {
  const n = b.notfallkonzept || {};
  return (
    <section className="karte">
      <div className="row" style={{ justifyContent: "space-between" }}><h2>Notfall</h2><Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=notfallkonzept`}>{b.notfallkonzept ? "Notfallkonzept" : "Notfallkonzept erfassen"}</Link></div>
      <div className="sos" style={{ marginTop: 10 }}>{NOTFALL.map((x) => <a key={x.nr} href={`tel:${x.nr}`} style={{ color: "inherit", textDecoration: "none" }}><b>{x.nr}</b><small>{x.name}</small></a>)}</div>
      {(n.spital || n.sammelplatz || n.ersthelfer) && <table className="tab" style={{ marginTop: 12 }}><tbody>
        {n.spital && <tr><th>Spital</th><td>{n.spital}{n.spitalAdresse ? ` · ${n.spitalAdresse}` : ""}</td></tr>}
        {n.sammelplatz && <tr><th>Sammelplatz</th><td>{n.sammelplatz}</td></tr>}
        {n.ersthelfer && <tr><th>Ersthelfer</th><td>{n.ersthelfer}</td></tr>}
        {n.standorte && <tr><th>Erste Hilfe</th><td>{n.standorte}</td></tr>}
      </tbody></table>}
    </section>
  );
}

function KontakteKarte({ b }: { b: Baustelle }) {
  const k = Object.values(b.kontakte || {});
  return (
    <section className="karte">
      <div className="row" style={{ justifyContent: "space-between" }}><h2>Kontakte</h2><Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=schnittstellen`}>{k.length ? "Bearbeiten" : "Erfassen"}</Link></div>
      {!k.length && <p className="mut">Noch keine Schnittstellen erfasst.</p>}
      {k.map((x, i) => (
        <div className="zeile" key={i} style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
          <div><b>{x.rolle}</b><small>{[x.firma, x.name].filter(Boolean).join(" · ")}{x.notiz ? ` – ${x.notiz}` : ""}</small></div>
          {x.telefon && <a className="btn" href={`tel:${x.telefon.replace(/\s/g, "")}`}>{x.telefon}</a>}
        </div>
      ))}
    </section>
  );
}

function PhaseKarte({ b, stamm, heute, i, p, admin }: { b: Baustelle; stamm: Stammdaten; heute: string; i: number; p: number; admin: boolean }) {
  const ph = PHASEN[i], gesperrt = i > p;
  return (
    <section className="karte">
      <h2>Phase {i + 1}: {ph.name}</h2>
      <p className="sub">{ph.ziel}</p>
      {ph.schritte.map((s) => {
        const ok = schrittErledigt(b, stamm, s, heute);
        const neinOffen = s.art === "checkliste" && b.checklisten[s.code!]?.unterschrift && !ok;
        const darf = !gesperrt && s.art !== "betrieb" && (!s.nurBuero || admin || ok);
        return (
          <div className="zeile" key={s.id}>
            <span className={`ic ${ok ? "d" : neinOffen ? "x" : gesperrt ? "" : "n"}`}>{ok ? "✓" : neinOffen ? "!" : ""}</span>
            <div><b>{s.titel}</b><small>{status(b, s.id, ok) || s.hilfe}{s.nurBuero && !admin && !ok ? " · durch die Projektleitung" : ""}</small></div>
            {darf && <Link className={`btn ${!ok && i === p ? "p" : ""}`} href={`/baustelle/schritt?id=${b.id}&s=${s.id}`}>{ok ? "Ansehen" : "Öffnen"}</Link>}
          </div>
        );
      })}
      {gesperrt && <div className="gesperrt">Gesperrt, bis Phase {p + 1} ({PHASEN[p].name}) erledigt ist.</div>}
    </section>
  );
}
function status(b: Baustelle, id: string, ok: boolean) {
  const d = b.schritte[id];
  if (id === "betrieb") return `${Object.values(b.tage).filter((t) => t.abschluss).length} abgeschlossene Arbeitstage`;
  if (d?.dateien?.length) return d.dateien.map((x) => x.name).join(", ");
  if (d?.erledigt) return `${d.erledigt.name}, ${datumText(tagVon(d.erledigt.zeit))}`;
  const cl = b.checklisten[id as keyof typeof b.checklisten];
  if (cl?.unterschrift) return ok ? `${cl.unterschrift.name}, ${datumText(tagVon(cl.unterschrift.zeit))}` : "Nein-Punkte offen – Mängel beheben und neu unterschreiben";
  return "";
}

function Heute({ b, stamm, jetzt, name }: { b: Baustelle; stamm: Stammdaten; jetzt: number; name: string }) {
  const heute = tagVon(jetzt), tag = b.tage[heute] || {};
  const [pa, setPa] = useState(""); const [pause, setPause] = useState(false);
  const [journal, setJournal] = useState(tag.journal || ""); const [hinweis, setHinweis] = useState("");
  const m = letzteMessung(b, jetzt), tc = tag.tagescheck, abgeschlossen = Boolean(tag.abschluss);
  const tcOk = checklisteOk(tc, "TC");

  function messen() {
    const wert = Number(pa.replace(",", "."));
    if (!pa || !Number.isFinite(wert)) return;
    const grenze = pause ? GRENZEN.unterdruckPauseMin : GRENZEN.unterdruckMin;
    baustelleAendern(b.id, `Unterdruck ${wert} Pa${pause ? " (Pause)" : ""} erfasst`, (x) => {
      x.tage[heute] = x.tage[heute] || {};
      x.tage[heute].messungen = { ...x.tage[heute].messungen, [crypto.randomUUID()]: { zeit: Date.now(), pa: wert, name, ...(pause ? { pause: true } : {}) } };
      if (wert < grenze) x.maengel[crypto.randomUUID()] = { text: `Unterdruck ${wert} Pa um ${uhrzeit(Date.now())}${pause ? " in der Pause" : ""} – unter ${grenze} Pa. Arbeit stoppen, Ursache suchen.`, quelle: "Unterdruck", kritisch: true, offen: true, erfasst: { name, zeit: Date.now() } };
    });
    setPa("");
  }
  function buchen(mid: string, typ: "ein" | "aus") {
    baustelleAendern(b.id, `${stamm.mitarbeiter[mid]?.name} ${typ === "ein" ? "eingeschleust" : "ausgeschleust"}`, (x) => {
      x.zutritte[crypto.randomUUID()] = { mitarbeiter: mid, typ, zeit: Date.now(), name };
    });
  }
  function abschliessen() {
    const r = tagesabschlussSperren(b, jetzt, journal);
    if (r.length) return setHinweis(r.join(" · "));
    baustelleAendern(b.id, `Arbeitstag ${datumText(heute)} abgeschlossen`, (x) => { x.tage[heute] = { ...x.tage[heute], journal, abschluss: { name, zeit: Date.now() } }; });
    setHinweis("");
  }
  const fotos = (r: DateiRef) => baustelleAendern(b.id, "Foto zum Arbeitstag abgelegt", (x) => { x.tage[heute] = { ...x.tage[heute], fotos: [...(x.tage[heute]?.fotos || []), r] }; });

  return (
    <section className="karte grau">
      <h2>Heute, {datumText(heute)}</h2>
      <p className="sub">{abgeschlossen ? `Abgeschlossen von ${tag.abschluss!.name} um ${uhrzeit(tag.abschluss!.zeit)}.` : "Der Reihe nach von oben nach unten. Alles wird mit Zeit und Name protokolliert."}</p>
      <div className="kacheln">
        <div className="kachel">
          <h3>1 · Tagescheck (Journal AS9)</h3>
          {tcOk ? <span className="okt">Freigegeben – {tc!.unterschrift!.name}, {uhrzeit(tc!.unterschrift!.zeit)}</span> : tc?.unterschrift ? <span className="warn">Nein-Punkte offen</span> : <span className="mut">Noch nicht gemacht</span>}
          <Link className={`btn ${tcOk ? "" : "p"}`} href={`/baustelle/schritt?id=${b.id}&s=tagescheck`}>{tcOk ? "Ansehen" : "Tagescheck machen"}</Link>
        </div>
        <div className="kachel">
          <h3>2 · Unterdruck (Protokoll AS11)</h3>
          <div className={`gross-zahl ${m && m.pa < GRENZEN.unterdruckMin ? "warn" : ""}`}>{m ? <>{m.pa} <small>Pa um {uhrzeit(m.zeit)}</small></> : <>– <small>Pa</small></>}</div>
          {!abgeschlossen && <>
            <div className="row"><input type="number" inputMode="decimal" value={pa} onChange={(e) => setPa(e.target.value)} placeholder="Pa" aria-label="Unterdruck in Pa" style={{ width: 100 }} /><button className="btn" onClick={messen}>Erfassen</button></div>
            <label className="row mut"><input className="box" type="checkbox" checked={pause} onChange={(e) => setPause(e.target.checked)} /> Pause (min. {GRENZEN.unterdruckPauseMin} Pa)</label>
          </>}
          <small className="mut">Normal 30–35 Pa, min. {GRENZEN.unterdruckMin} Pa · {Object.keys(tag.messungen || {}).length} Messungen heute</small>
        </div>
      </div>
      <div className="kachel" style={{ marginTop: 12 }}>
        <h3>3 · Schleuse: Ein- und Austritt</h3>
        {teamIds(b).map((mid) => {
          const mz = maskenzeit(b, mid, jetzt), drin = mz.seit !== null, sperren = zutrittSperren(b, stamm, mid, jetzt), psaOk = checklisteOk(b.psa[heute]?.[mid], "PSA");
          const lang = drin && jetzt - mz.seit! >= GRENZEN.maskeAmStueckMs;
          return (
            <div className="zeile" key={mid} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
              <div>
                <b>{stamm.mitarbeiter[mid]?.name || mid}</b>
                <small>{drin ? <span className={lang ? "warn" : ""}>In der Zone seit {uhrzeit(mz.seit!)} · {dauerText(jetzt - mz.seit!)}{lang ? " – 3 h am Stück: Pause!" : ""}</span>
                  : <>Maske heute {dauerText(mz.total)}{sperren.filter((s) => s.aktion !== "psa").slice(0, 1).map((s) => <span key={s.text} className="warn"> · {s.text}</span>)}</>}</small>
              </div>
              <div className="row">
                {drin ? <button className="btn dk" onClick={() => buchen(mid, "aus")}>Aus</button> : <>
                  {!psaOk && <Link className="btn" href={`/baustelle/schritt?id=${b.id}&s=psa&w=${mid}`}>PSA prüfen</Link>}
                  {!instruiertOk(sperren) && <Link className="btn" href={`/baustelle/schritt?id=${b.id}&s=instruktion`}>Instruktion</Link>}
                  <button className="btn p" disabled={sperren.length > 0} onClick={() => buchen(mid, "ein")}>Ein</button>
                </>}
              </div>
            </div>
          );
        })}
        <small className="mut">Zutritt nur mit Tagescheck, Unterdruck ab {GRENZEN.unterdruckMin} Pa, Instruktion und PSA-Kontrolle des Tages.</small>
      </div>
      <div className="kachel" style={{ marginTop: 12 }}>
        <h3>4 · Tagesabschluss</h3>
        <textarea value={journal} disabled={abgeschlossen} onChange={(e) => setJournal(e.target.value)} placeholder="Ausgeführte Arbeit heute" aria-label="Ausgeführte Arbeit" />
        <div className="row"><DateiListe dateien={tag.fotos} />{!abgeschlossen && <DateiFeld baustelleId={b.id} kamera label="Foto" accept="image/*" onNeu={fotos} />}</div>
        {!abgeschlossen && <button className="btn dk" onClick={abschliessen}>Tag abschliessen</button>}
        {hinweis && <p className="warn" style={{ margin: 0 }}>{hinweis}</p>}
      </div>
    </section>
  );
}
const instruiertOk = (s: { aktion?: string }[]) => !s.some((x) => x.aktion === "instruktion");

function Maengel({ b, name }: { b: Baustelle; name: string }) {
  const offen = offeneMaengel(b);
  const [text, setText] = useState(""); const [krit, setKrit] = useState(false); const [fotos, setFotos] = useState<DateiRef[]>([]);
  const erfassen = () => {
    if (!text.trim()) return;
    baustelleAendern(b.id, `Mangel erfasst: ${text.trim()}`, (x) => { x.maengel[crypto.randomUUID()] = { text: text.trim(), quelle: "Vor Ort", kritisch: krit, offen: true, erfasst: { name, zeit: Date.now() }, fotos }; });
    setText(""); setKrit(false); setFotos([]);
  };
  const beheben = (id: string) => {
    const bem = window.prompt("Was wurde gemacht? (wird protokolliert)") ?? null;
    if (bem === null) return;
    baustelleAendern(b.id, `Mangel behoben: ${b.maengel[id].text}`, (x) => { x.maengel[id] = { ...x.maengel[id], offen: false, behoben: { name, zeit: Date.now(), bemerkung: bem } }; });
  };
  return (
    <section className="karte">
      <h2>Offene Mängel</h2>
      <p className="sub">{offen.length ? `${offen.length} offen${offen.some(([, m]) => m.kritisch) ? " – kritische Mängel sperren den Zutritt" : ""}` : "Keine offenen Mängel."}</p>
      <ul className="liste">
        {offen.map(([id, m]) => (
          <li key={id}>
            <span>{m.kritisch ? <span className="tag r">Kritisch</span> : <span className="tag g">{m.quelle}</span>} {m.text}<br /><small className="mut">{m.erfasst.name}, {datumText(tagVon(m.erfasst.zeit))} {uhrzeit(m.erfasst.zeit)}</small><DateiListe dateien={m.fotos} /></span>
            <button className="btn" onClick={() => beheben(id)}>Behoben</button>
          </li>
        ))}
      </ul>
      <div className="stack" style={{ marginTop: 12 }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Neuer Mangel: Was ist nicht in Ordnung?" aria-label="Neuer Mangel" />
        <div className="row"><DateiListe dateien={fotos} /><DateiFeld baustelleId={b.id} kamera label="Foto" accept="image/*" onNeu={(r) => setFotos((f) => [...f, r])} /></div>
        <div className="row"><label className="row"><input className="box" type="checkbox" checked={krit} onChange={(e) => setKrit(e.target.checked)} /> Kritisch – Arbeit stoppen</label><button className="btn dk" style={{ marginLeft: "auto" }} onClick={erfassen}>Erfassen</button></div>
      </div>
    </section>
  );
}

function Ordner({ b, stamm, heute }: { b: Baustelle; stamm: Stammdaten; heute: string }) {
  const r = register(b, stamm, heute);
  return (
    <section className="karte">
      <h2>Baustellenordner</h2>
      <p className="sub">{r.filter((x) => x.ok).length} von 12 Registern gefüllt</p>
      {r.map((x) => <div className="reg" key={x.nr}><span>{x.nr}</span><span>{x.titel}</span><em className={x.ok ? "f" : ""}>{x.info || (x.ok ? "vorhanden" : "leer")}</em></div>)}
      <div className="row" style={{ marginTop: 14 }}>
        <Link className="btn dk" href={`/baustelle/ordner?id=${b.id}`}>Ordner öffnen / drucken</Link>
        <Link className="btn" href={`/baustelle/suva?id=${b.id}`}>Suva-Audit</Link>
      </div>
    </section>
  );
}

export default function BaustellePage() {
  return <Suspense fallback={<main className="seite"><p className="mut">Wird geladen …</p></main>}><BaustellePageInhalt /></Suspense>;
}
