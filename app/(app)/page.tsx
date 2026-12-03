"use client";
import Link from "next/link";
import { useState } from "react";
import { aktuellePhase, datumText, inDerZone, letzteMessung, naechsterSchritt, offeneMaengel, PHASE_SANIERUNG, PHASEN, tagVon } from "../lib/v2/ablauf";
import { useDaten } from "../lib/v2/store";
import { useJetzt } from "../components/v2/hooks";
import { MiniRoute } from "../components/v2/Route";

export default function Uebersicht() {
  const { baustellen, stamm, benutzer } = useDaten();
  const jetzt = useJetzt(), heute = tagVon(jetzt);
  const liste = baustellen.map((b) => ({ b, p: aktuellePhase(b, stamm, heute) })).sort((x, y) => (x.p === PHASE_SANIERUNG ? -1 : 0) - (y.p === PHASE_SANIERUNG ? -1 : 0) || x.p - y.p);
  const [tab, setTab] = useState<"aktiv" | "fertig" | "alle">("aktiv");
  const [suche, setSuche] = useState("");
  const q = suche.trim().toLowerCase();
  const treffer = liste.filter(({ b }) => !q || [b.nr, b.name, b.ort, b.adresse, b.bauherr, b.art].some((x) => x?.toLowerCase().includes(q)));
  const aktiv = treffer.filter((x) => x.p < PHASEN.length), fertig = treffer.filter((x) => x.p >= PHASEN.length);
  const anzahl = { aktiv: liste.filter((x) => x.p < PHASEN.length).length, sanierung: liste.filter((x) => x.p === PHASE_SANIERUNG).length, fertig: liste.filter((x) => x.p >= PHASEN.length).length };
  const zeigen = tab === "aktiv" ? aktiv : tab === "fertig" ? fertig : treffer;
  return (
    <main className="seite">
      <div className="kopf">
        <div><h1>Baustellen</h1><p className="meta">{anzahl.aktiv} aktiv · {anzahl.sanierung} in Sanierung · {anzahl.fertig} abgeschlossen</p></div>
        {benutzer?.rolle === "admin" && <Link className="btn p" href="/neu">+ Neue Baustelle</Link>}
      </div>
      <div className="row" style={{ margin: "4px 0 16px", gap: 10 }}>
        <div className="seg">
          <button className={tab === "aktiv" ? "on" : ""} onClick={() => setTab("aktiv")}>Aktiv ({anzahl.aktiv})</button>
          <button className={tab === "fertig" ? "on" : ""} onClick={() => setTab("fertig")}>Abgeschlossen ({anzahl.fertig})</button>
          <button className={tab === "alle" ? "on" : ""} onClick={() => setTab("alle")}>Alle</button>
        </div>
        <input type="text" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Suchen: Name, Nr., Ort, Bauherr …" aria-label="Baustellen suchen" style={{ flex: "1 1 220px", maxWidth: 380 }} />
      </div>
      <div className="karten">
        {zeigen.map(({ b, p }) => {
          const z = inDerZone(b, jetzt), m = letzteMessung(b, jetzt), om = offeneMaengel(b), krit = om.some(([, x]) => x.kritisch);
          const n = naechsterSchritt(b, stamm, heute), fertigB = p >= PHASEN.length;
          const ende = b.schritte.ende?.erledigt?.zeit;
          return (
            <Link key={b.id} href={`/baustelle?id=${b.id}`} className={`bs${fertigB ? " fertig" : ""}`}>
              <small className="mut">{b.nr} · {b.ort}{b.bauherr ? ` · ${b.bauherr}` : ""}</small>
              <b style={{ fontSize: 19, lineHeight: 1.2 }}>{b.name}</b>
              {fertigB ? <span className="mut">Start {datumText(b.start)}{ende ? ` · Sanierung beendet ${datumText(tagVon(ende))}` : ""}</span>
                : <span className="mut">Phase {p + 1}: {PHASEN[p].name}{p !== PHASE_SANIERUNG && n ? ` · Nächster Schritt: ${n.titel}` : ""}</span>}
              {!fertigB && <MiniRoute phase={p} />}
              <span className="row" style={{ marginTop: 6 }}>
                {fertigB && <span className="tag ok">✓ Abgeschlossen</span>}
                {!fertigB && p < 3 && <span className="tag g">🏢 Im Büro in Vorbereitung</span>}
                {p === 3 && <span className="tag y">🦺 Bereit für die Baustelle</span>}
                {p === PHASE_SANIERUNG && <span className="tag y">{z.length} in der Zone</span>}
                {p === PHASE_SANIERUNG && <span className={`tag ${m && m.pa >= 20 ? "ok" : "r"}`}>{m ? `${m.pa} Pa` : "Unterdruck fehlt"}</span>}
                {om.length > 0 && <span className={`tag ${krit ? "r" : "g"}`}>{om.length} {om.length === 1 ? "Mangel" : "Mängel"}</span>}
                {!fertigB && <span className="tag g">Start {datumText(b.start)}</span>}
              </span>
            </Link>
          );
        })}
      </div>
      {!zeigen.length && <p className="sub">{q ? "Keine Baustelle gefunden." : tab === "fertig" ? "Noch keine abgeschlossene Baustelle." : "Noch keine aktive Baustelle."}</p>}
    </main>
  );
}
