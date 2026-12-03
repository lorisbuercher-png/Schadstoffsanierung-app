"use client";
import { aktuellePhase, PHASEN, schrittErledigt, zoneFreigegeben } from "../../lib/v2/ablauf";
import type { Baustelle, Stammdaten } from "../../lib/v2/typen";

/** Die 7 Phasen als Route – erledigt (schwarz), aktuell (gelb), gesperrt (grau) */
export default function Route({ b, stamm, heute, sel, onSel }: { b: Baustelle; stamm: Stammdaten; heute: string; sel: number; onSel: (i: number) => void }) {
  const p = aktuellePhase(b, stamm, heute), gl = zoneFreigegeben(b);
  return (
    <div className="route">
      <div className="rt">
        {PHASEN.map((ph, i) => {
          const n = ph.schritte.filter((s) => schrittErledigt(b, stamm, s, heute)).length;
          return (
            <button key={ph.name} className={`st ${i < p ? "d" : i === p ? "c" : ""} ${i === sel ? "sel" : ""}`} onClick={() => onSel(i)} aria-current={i === sel ? "step" : undefined}>
              <span className="dot">{i < p ? "✓" : i + 1}</span>
              <b>{ph.name}</b>
              <small>{i < p ? "erledigt" : `${n} von ${ph.schritte.length}`}</small>
            </button>
          );
        })}
        <span className={`gate ${gl ? "" : "no"}`}>{gl ? "Grünes Licht ✓" : "Grünes Licht nötig"}</span>
      </div>
    </div>
  );
}

export function MiniRoute({ phase }: { phase: number }) {
  return <span className="mini">{PHASEN.map((_, i) => <i key={i} className={i < phase ? "d" : i === phase ? "c" : ""} />)}</span>;
}
