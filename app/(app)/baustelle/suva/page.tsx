"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { datumText, tagVon, uhrzeit } from "../../../lib/v2/ablauf";
import { baustelleAendern, useDaten } from "../../../lib/v2/store";
import { suvaAudit } from "../../../lib/v2/suva";
import { useJetzt } from "../../../components/v2/hooks";
import type { AuditEintrag } from "../../../lib/v2/typen";

const TEXT = { ok: "Erfüllt", fehlt: "Offen", spaeter: "Später fällig", manuell: "Vor Ort bestätigen" } as const;
const KLASSE = { ok: "ok", fehlt: "r", spaeter: "g", manuell: "y" } as const;

/** Suva-Audit: jeder Prüfpunkt mit dem Nachweis aus der App. Für die Kontrolle durch die Suva vor Ort. */
function SuvaPageInhalt() {
  const id = useSearchParams().get("id") || "";
  const { baustellen, stamm, benutzer } = useDaten();
  const [offen, setOffen] = useState<number | null>(null);
  const [notiz, setNotiz] = useState("");
  const jetzt = useJetzt();
  const b = baustellen.find((x) => x.id === id);
  if (!b || !benutzer) return <main className="seite"><h1>Nicht gefunden</h1></main>;
  const heute = tagVon(jetzt), r = suvaAudit(b, stamm, heute, jetzt);
  const zahl = (s: string) => r.filter((x) => x.stand === s).length;
  const bestaetigen = (nr: number, status: AuditEintrag["status"]) => {
    baustelleAendern(b.id, `Suva-Audit Punkt ${nr}: ${status === "erfuellt" ? "erfüllt" : status === "na" ? "nicht anwendbar" : "nicht erfüllt"}${notiz ? ` – ${notiz}` : ""}`, (x) => {
      x.suvaAudit = { ...x.suvaAudit, [nr]: { status, ...(notiz ? { notiz } : {}), unterschrift: { name: benutzer.name, zeit: Date.now() } } };
    });
    setOffen(null); setNotiz("");
  };
  return (
    <main className="seite">
      <div className="nicht-drucken row" style={{ justifyContent: "space-between" }}>
        <Link className="zurueck" href={`/baustelle?id=${b.id}`}>‹ {b.name}</Link>
        <div className="row"><Link className="btn" href={`/baustelle/ordner?id=${b.id}`}>Ganzer Ordner</Link><button className="btn dk" onClick={() => window.print()}>Drucken / PDF</button></div>
      </div>
      <h1>Suva-Audit · {b.name}</h1>
      <p className="meta">Stand {datumText(heute)} {uhrzeit(jetzt)} · Jeder Punkt zeigt, wo der Nachweis in der App liegt.</p>
      <div className="row" style={{ margin: "16px 0" }}>
        <span className="chip ok">{zahl("ok")} erfüllt</span>
        {zahl("fehlt") > 0 && <span className="chip bad">{zahl("fehlt")} offen</span>}
        <span className="chip run">{zahl("manuell")} vor Ort bestätigen</span>
        <span className="chip" style={{ background: "var(--pan)" }}>{zahl("spaeter")} später fällig</span>
      </div>
      <div className="scroll">
        <table className="tab">
          <thead><tr><th>Nr.</th><th>Prüfpunkt</th><th>Status</th><th>Nachweis</th><th className="nicht-drucken" /></tr></thead>
          <tbody>
            {r.map((p, i) => {
              const kopf = i === 0 || p.bereich !== r[i - 1].bereich ? <tr key={`b${p.nr}`}><td colSpan={5} className="sec" style={{ paddingTop: 18 }}>{p.bereich}</td></tr> : null;
              return [kopf,
                <tr key={p.nr}>
                  <td>{p.nr}</td><td>{p.titel}</td>
                  <td><span className={`tag ${KLASSE[p.stand]}`}>{TEXT[p.stand]}</span></td>
                  <td>{p.nachweis}</td>
                  <td className="nicht-drucken">{(p.stand === "manuell" || p.stand === "fehlt" || p.manuell) && <button className="lnk" onClick={() => setOffen(offen === p.nr ? null : p.nr)}>Bestätigen</button>}</td>
                </tr>,
                offen === p.nr ? <tr key={`f${p.nr}`} className="nicht-drucken"><td /><td colSpan={4}>
                  <div className="stack" style={{ padding: "8px 0" }}>
                    <input type="text" placeholder="Notiz (z.B. Foto im Journal vom …)" value={notiz} onChange={(e) => setNotiz(e.target.value)} aria-label="Notiz" />
                    <div className="row">
                      <button className="btn p" onClick={() => bestaetigen(p.nr, "erfuellt")}>Erfüllt</button>
                      <button className="btn" onClick={() => bestaetigen(p.nr, "na")}>Nicht anwendbar</button>
                      <button className="btn rot" onClick={() => bestaetigen(p.nr, "nicht")}>Nicht erfüllt</button>
                    </div>
                    <small className="mut">Wird mit deinem Namen und der Uhrzeit protokolliert.</small>
                  </div>
                </td></tr> : null];
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export default function SuvaPage() {
  return <Suspense fallback={<main className="seite"><p className="mut">Wird geladen …</p></main>}><SuvaPageInhalt /></Suspense>;
}
