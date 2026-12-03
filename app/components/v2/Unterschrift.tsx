"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export type UnterschriftRef = { leer: () => boolean; alsBlob: () => Promise<Blob | null>; loeschen: () => void };

/** Unterschrift mit dem Finger – für Mitarbeitende ohne eigenes Konto und für externe Personen */
const Unterschrift = forwardRef<UnterschriftRef, { label?: string }>(function Unterschrift({ label = "Mit dem Finger unterschreiben" }, ref) {
  const cv = useRef<HTMLCanvasElement>(null);
  const gezeichnet = useRef(false);
  const vorbereiten = () => {
    const c = cv.current; if (!c) return;
    const r = c.getBoundingClientRect(), dp = window.devicePixelRatio || 1;
    c.width = r.width * dp; c.height = r.height * dp;
    const g = c.getContext("2d")!; g.scale(dp, dp); g.lineWidth = 2.5; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#141413";
    gezeichnet.current = false;
  };
  useEffect(() => {
    vorbereiten();
    const c = cv.current!; let an = false;
    const pt = (e: PointerEvent) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.onpointerdown = (e) => { an = true; c.setPointerCapture(e.pointerId); const [x, y] = pt(e); const g = c.getContext("2d")!; g.beginPath(); g.moveTo(x, y); };
    c.onpointermove = (e) => { if (!an) return; const [x, y] = pt(e); const g = c.getContext("2d")!; g.lineTo(x, y); g.stroke(); gezeichnet.current = true; };
    c.onpointerup = () => { an = false; };
  }, []);
  useImperativeHandle(ref, () => ({
    leer: () => !gezeichnet.current,
    alsBlob: () => new Promise((ok) => cv.current ? cv.current.toBlob((b) => ok(b), "image/png") : ok(null)),
    loeschen: vorbereiten,
  }));
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}><span className="mut">{label}</span><button type="button" className="lnk" onClick={vorbereiten}>Löschen</button></div>
      <canvas ref={cv} className="pad" aria-label={label} />
    </div>
  );
});
export default Unterschrift;
