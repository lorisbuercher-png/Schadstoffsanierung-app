"use client";
import Link from "next/link";
import { aktuellePhase, inDerZone, letzteMessung, naechsterSchritt, offeneMaengel, PHASE_SANIERUNG, PHASEN, tagVon } from "../lib/v2/ablauf";
import { useDaten } from "../lib/v2/store";
import { useJetzt } from "../components/v2/hooks";
import { MiniRoute } from "../components/v2/Route";

export default function Uebersicht() {
  const { baustellen, stamm, benutzer } = useDaten();
  const jetzt = useJetzt(), heute = tagVon(jetzt);
  const liste = baustellen.map((b) => ({ b, p: aktuellePhase(b, stamm, heute) })).sort((x, y) => (x.p === PHASE_SANIERUNG ? -1 : 0) - (y.p === PHASE_SANIERUNG ? -1 : 0) || x.p - y.p);
  const aktiv = liste.filter((x) => x.p < PHASEN.length), fertig = liste.filter((x) => x.p >= PHASEN.length);
  return (
    <main className="seite">
      <div className="kopf">
        <div><h1>Baustellen</h1><p className="meta">{aktiv.length} aktiv · {liste.filter((x) => x.p === PHASE_SANIERUNG).length} in Sanierung</p></div>
        {benutzer?.rolle === "admin" && <Link className="btn p" href="/baustellen/neu">+ Neue Baustelle</Link>}
      </div>
      <div className="karten">
        {aktiv.map(({ b, p }) => {
          const z = inDerZone(b, jetzt), m = letzteMessung(b, jetzt), om = offeneMaengel(b), krit = om.some(([, x]) => x.kritisch);
          const n = naechsterSchritt(b, stamm, heute);
          return (
            <Link key={b.id} href={`/baustellen/${b.id}`} className="bs">
              <small className="mut">{b.nr} · {b.ort}</small>
              <b style={{ fontSize: 19, lineHeight: 1.2 }}>{b.name}</b>
              <span className="mut">Phase {p + 1}: {PHASEN[p].name}{p !== PHASE_SANIERUNG && n ? ` · Nächster Schritt: ${n.titel}` : ""}</span>
              <MiniRoute phase={p} />
              <span className="row" style={{ marginTop: 6 }}>
                {p === PHASE_SANIERUNG && <span className="tag y">{z.length} in der Zone</span>}
                {p === PHASE_SANIERUNG && <span className={`tag ${m && m.pa >= 20 ? "ok" : "r"}`}>{m ? `${m.pa} Pa` : "Unterdruck fehlt"}</span>}
                {om.length > 0 && <span className={`tag ${krit ? "r" : "g"}`}>{om.length} {om.length === 1 ? "Mangel" : "Mängel"}</span>}
              </span>
            </Link>
          );
        })}
      </div>
      {!aktiv.length && <p className="sub">Noch keine aktive Baustelle.</p>}
      {fertig.length > 0 && <>
        <h2 style={{ fontSize: 20, marginTop: 36 }}>Abgeschlossen</h2>
        <ul className="liste" style={{ marginTop: 8 }}>{fertig.map(({ b }) => <li key={b.id}><Link href={`/baustellen/${b.id}`}>{b.nr} · {b.name}, {b.ort}</Link><Link className="lnk" href={`/baustellen/${b.id}/ordner`}>Ordner</Link></li>)}</ul>
      </>}
    </main>
  );
}
