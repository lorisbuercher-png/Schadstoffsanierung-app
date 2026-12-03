"use client";
import { useEffect, useRef, useState } from "react";
import { luftbilanzRechnen, type LuftbilanzWerte } from "../../lib/v2/ablauf";
import { dateiSpeichern, dateiUrl } from "../../lib/v2/dateien";
import { pdfSeiteAlsBild, PT_IN_M } from "../../lib/v2/pdfbild";
import Zone3D, { zone3DBild } from "./Zone3D";
import type { DateiRef } from "../../lib/v2/typen";
import {
  flaeche, grenzen, luftbilanzAusPlan, mitte, rechteckPunkte, runde, skalieren, SYMBOLE, verschieben,
  type Element, type P, type SymbolTyp, type Zonenplan,
} from "../../lib/v2/zonenplan";

type Werkzeug = "auswahl" | "radierer" | "rechteck" | "vieleck" | "pfeil" | "text" | "massstab" | SymbolTyp;
const raster = (n: number) => Math.round(n * 10) / 10;
const neueId = () => crypto.randomUUID().slice(0, 8);
const LEGENDE_B = 7.5;

/** Zonenplan zeichnen: Grundriss als Hintergrund, Zone, Schleusen, UHG, Klappen, Wasser, Notfall. */
export default function ZonenEditor({ baustelleId, start, luftbilanz, onSpeichern, onLuftbilanz, onBild3D, onPdf }: {
  baustelleId: string; start: Zonenplan; luftbilanz?: LuftbilanzWerte; onBild3D?: (b: Blob) => void;
  onPdf?: (plan: Zonenplan, bild: Blob, bild3D: Blob | null) => Promise<void>;
  onSpeichern: (plan: Zonenplan, bild: Blob, bild3D: Blob | null) => Promise<void> | void;
  onLuftbilanz: (werte: LuftbilanzWerte) => void;
}) {
  const [plan, setPlan] = useState<Zonenplan>(() => structuredClone(start));
  const [verlauf, setVerlauf] = useState<Zonenplan[]>([]);
  const [wz, setWz] = useState<Werkzeug>("auswahl");
  const [sel, setSel] = useState<string | null>(null);
  const [entwurf, setEntwurf] = useState<P[]>([]);
  const [maus, setMaus] = useState<P | null>(null);
  const [ansicht, setAnsicht] = useState(() => { const g = grenzen(start); return { ...g, b: g.b + LEGENDE_B }; });
  const [bgUrl, setBgUrl] = useState<string | null>(null);
  const [massLaenge, setMassLaenge] = useState("");
  const [status, setStatus] = useState("");
  const [pdf, setPdf] = useState<{ datei: Blob; name: string; seite: number; seiten: number; vorschau: string; blob: Blob; ptB: number; ptH: number } | null>(null);
  const [planMassstab, setPlanMassstab] = useState("100");
  const [laedt, setLaedt] = useState(false);
  const [dreiD, setDreiD] = useState(false);
  const [neuerMassstab, setNeuerMassstab] = useState(String(start.planMassstab || 100));
  const svg = useRef<SVGSVGElement>(null);
  const zug = useRef<{ art: "verschieben" | "pan" | "rechteck"; start: P; id?: string; ansicht?: typeof ansicht } | null>(null);

  useEffect(() => { let a = true; if (plan.hintergrund) void dateiUrl(plan.hintergrund).then((u) => { if (a) setBgUrl(u); }); else setBgUrl(null); return () => { a = false; }; }, [plan.hintergrund]);

  const aendern = (neu: Zonenplan, merken = true) => { if (merken) setVerlauf((v) => [...v.slice(-40), plan]); setPlan(neu); };
  const setzeEl = (id: string, f: (e: Element) => Element, merken = true) => aendern({ ...plan, elemente: plan.elemente.map((e) => (e.id === id ? f(e) : e)) }, merken);
  const loeschen = (id: string) => { aendern({ ...plan, elemente: plan.elemente.filter((e) => e.id !== id) }); setSel(null); };
  const zurueck = () => { const v = verlauf.at(-1); if (v) { setPlan(v); setVerlauf((x) => x.slice(0, -1)); setSel(null); } };
  const werkzeug = (w: Werkzeug) => { setWz(w); setEntwurf([]); setSel(null); setStatus(""); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.key === "Escape") { setEntwurf([]); setSel(null); }
      if ((e.key === "Delete" || e.key === "Backspace") && sel) loeschen(sel);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  function punkt(ev: React.PointerEvent): P {
    const s = svg.current!, pt = s.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(s.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }

  function zoneSchliessen(pts: P[]) {
    if (pts.length < 3) return;
    const n = plan.elemente.filter((e) => e.typ === "zone").length;
    const id = neueId();
    aendern({ ...plan, elemente: [...plan.elemente, { id, typ: "zone", name: `Zone ${String.fromCharCode(65 + n)}`, punkte: pts, rechteck: false, h: 2.5 }] });
    setEntwurf([]); setSel(id); setWz("auswahl");
  }

  function unten(ev: React.PointerEvent, id?: string) {
    const p = punkt(ev), r = { x: raster(p.x), y: raster(p.y) };
    if (wz === "radierer") { if (id) loeschen(id); return; }
    svg.current?.setPointerCapture(ev.pointerId);
    if (wz === "auswahl") {
      if (id) { setSel(id); setVerlauf((v) => [...v.slice(-40), plan]); zug.current = { art: "verschieben", start: r, id }; }
      else { setSel(null); zug.current = { art: "pan", start: { x: ev.clientX, y: ev.clientY }, ansicht }; }
      return;
    }
    if (wz === "rechteck") { zug.current = { art: "rechteck", start: r }; setEntwurf([r, r]); return; }
    if (wz === "vieleck") {
      if (entwurf.length >= 3 && Math.hypot(r.x - entwurf[0].x, r.y - entwurf[0].y) < ansicht.b / 60) return zoneSchliessen(entwurf);
      setEntwurf([...entwurf, r]); return;
    }
    if (wz === "pfeil" || wz === "massstab") {
      if (!entwurf.length) { setEntwurf([wz === "massstab" ? p : r]); return; }
      if (wz === "pfeil") { const nid = neueId(); aendern({ ...plan, elemente: [...plan.elemente, { id: nid, typ: "pfeil", von: entwurf[0], nach: r }] }); setEntwurf([]); setSel(nid); setWz("auswahl"); }
      else { setEntwurf([entwurf[0], p]); setStatus("Wie lang ist diese Strecke in Wirklichkeit?"); }
      return;
    }
    if (wz === "text") { const nid = neueId(); aendern({ ...plan, elemente: [...plan.elemente, { id: nid, typ: "text", x: r.x, y: r.y, text: "Text" }] }); setSel(nid); setWz("auswahl"); return; }
    // Symbol setzen
    const nid = neueId();
    aendern({ ...plan, elemente: [...plan.elemente, { id: nid, typ: "symbol", art: wz, x: r.x, y: r.y, dreh: 0 }] });
    setSel(nid);
  }

  function bewegen(ev: React.PointerEvent) {
    const p = punkt(ev), r = { x: raster(p.x), y: raster(p.y) };
    setMaus(r);
    const z = zug.current;
    if (!z) return;
    if (z.art === "pan" && z.ansicht) {
      const s = svg.current!.getBoundingClientRect(), f = z.ansicht.b / s.width;
      setAnsicht({ ...z.ansicht, x: z.ansicht.x - (ev.clientX - z.start.x) * f, y: z.ansicht.y - (ev.clientY - z.start.y) * f });
    } else if (z.art === "verschieben" && z.id) {
      const dx = r.x - z.start.x, dy = r.y - z.start.y;
      if (dx || dy) { setPlan((pl) => ({ ...pl, elemente: pl.elemente.map((e) => (e.id === z.id ? verschieben(e, dx, dy) : e)) })); z.start = r; }
    } else if (z.art === "rechteck") setEntwurf([z.start, r]);
  }

  function oben() {
    const z = zug.current; zug.current = null;
    if (z?.art === "rechteck" && entwurf.length === 2) {
      const [a, b] = entwurf;
      if (Math.abs(b.x - a.x) > 0.3 && Math.abs(b.y - a.y) > 0.3) {
        const n = plan.elemente.filter((e) => e.typ === "zone").length, id = neueId();
        aendern({ ...plan, elemente: [...plan.elemente, { id, typ: "zone", name: `Zone ${String.fromCharCode(65 + n)}`, punkte: rechteckPunkte(a, b), rechteck: true, h: 2.5 }] });
        setSel(id); setWz("auswahl");
      }
      setEntwurf([]);
    }
  }

  function zoom(f: number) { setAnsicht((a) => ({ x: a.x + (a.b * (1 - f)) / 2, y: a.y + (a.h * (1 - f)) / 2, b: a.b * f, h: a.h * f })); }
  const alles = () => { const g = grenzen(plan); setAnsicht({ ...g, b: g.b + LEGENDE_B }); };

  async function hintergrund(r: DateiRef, papier?: { b: number; h: number }) {
    const u = await dateiUrl(r);
    if (!u) return;
    const img = new Image();
    img.onload = () => {
      const pxProM = 50;
      aendern({ ...plan, hintergrund: r, bgB: img.naturalWidth / pxProM, bgH: img.naturalHeight / pxProM, massstabGesetzt: false, papierB: papier?.b, papierH: papier?.h, planMassstab: undefined });
      const g = { x: -1, y: -1, b: img.naturalWidth / pxProM + 2, h: img.naturalHeight / pxProM + 2 };
      setAnsicht({ ...g, b: g.b + LEGENDE_B });
      werkzeug("massstab");
      setStatus("Massstab setzen: Tippe Anfang und Ende einer bekannten Strecke an (z. B. eine bemasste Wand).");
    };
    img.src = u;
  }

  async function grundrissDatei(f: File) {
    setLaedt(true); setStatus("");
    try {
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) await pdfSeite(f, f.name, 1);
      else await hintergrund(await dateiSpeichern(f, baustelleId));
    } catch { setStatus("Die Datei konnte nicht gelesen werden. Ist es ein PDF oder ein Bild?"); }
    finally { setLaedt(false); }
  }
  async function pdfSeite(datei: Blob, name: string, seite: number) {
    setLaedt(true);
    try {
      const r = await pdfSeiteAlsBild(datei, seite);
      if (pdf?.vorschau) URL.revokeObjectURL(pdf.vorschau);
      setPdf({ datei, name, seite: r.seite, seiten: r.seiten, vorschau: URL.createObjectURL(r.blob), blob: r.blob, ptB: r.ptB, ptH: r.ptH });
    } finally { setLaedt(false); }
  }
  async function pdfUebernehmen(mitMassstab: boolean) {
    if (!pdf) return;
    const m = Number(planMassstab.replace(/^1:/, ""));
    const ref = await dateiSpeichern(pdf.blob, baustelleId, `Grundriss_${pdf.name.replace(/\.pdf$/i, "")}_S${pdf.seite}.jpg`);
    URL.revokeObjectURL(pdf.vorschau); setPdf(null);
    if (mitMassstab && m > 0) {
      const bgB = pdf.ptB * PT_IN_M * m, bgH = pdf.ptH * PT_IN_M * m;
      aendern({ ...plan, hintergrund: ref, bgB, bgH, massstabGesetzt: true, papierB: pdf.ptB * PT_IN_M, papierH: pdf.ptH * PT_IN_M, planMassstab: m });
      setAnsicht({ x: -1, y: -1, b: bgB + 2 + LEGENDE_B, h: bgH + 2 });
      setWz("rechteck");
      setStatus(`Grundriss im Massstab 1:${m} übernommen. Kontrolle: Mit «📏 Massstab» eine bemasste Wand nachmessen.`);
    } else await hintergrund(ref, { b: pdf.ptB * PT_IN_M, h: pdf.ptH * PT_IN_M });
  }

  /** Planmassstab (1:x) nachträglich setzen oder ändern – nur bei PDF-Grundrissen */
  function planMassstabSetzen() {
    const m = Number(neuerMassstab.replace(/^1:/, ""));
    if (!plan.papierB || !plan.bgB || !(m > 0)) return;
    const f = (plan.papierB * m) / plan.bgB;
    aendern({ ...skalieren(plan, f), massstabGesetzt: true, planMassstab: m });
    setAnsicht((a) => ({ x: a.x * f, y: a.y * f, b: a.b * f, h: a.h * f }));
    setStatus(`Massstab 1:${m} gesetzt. Gezeichnete Zonen und Symbole wurden mitskaliert.`);
  }

  function massstabUebernehmen() {
    const m = Number(massLaenge.replace(",", "."));
    if (entwurf.length !== 2 || !(m > 0)) return;
    const d = Math.hypot(entwurf[1].x - entwurf[0].x, entwurf[1].y - entwurf[0].y);
    if (d <= 0) return;
    const f = m / d;
    aendern({ ...skalieren(plan, f), massstabGesetzt: true, planMassstab: undefined });
    setAnsicht((a) => ({ x: a.x * f, y: a.y * f, b: a.b * f, h: a.h * f }));
    setEntwurf([]); setMassLaenge(""); setStatus("Massstab gesetzt. Jetzt die Zone zeichnen."); setWz("rechteck");
  }

  /** Plan als PNG (ohne Auswahl-Markierungen, mit Legende, Hintergrund eingebettet) */
  async function alsBild(ausschnitt = false): Promise<Blob> {
    const g = grenzen(plan);
    let vb = { ...g, b: g.b + LEGENDE_B };
    const k = svg.current!.cloneNode(true) as SVGSVGElement;
    k.querySelectorAll(".nur-editor").forEach((n) => n.remove());
    if (ausschnitt) {
      // Nur die Zone mit Umgebung (für das PDF, das eine eigene Legende hat)
      const pts = plan.elemente.flatMap((e) => e.typ === "zone" ? e.punkte : e.typ === "pfeil" ? [e.von, e.nach] : [{ x: e.x - 1.5, y: e.y - 1.5 }, { x: e.x + 1.5, y: e.y + 1.5 }]);
      if (pts.length) {
        const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), rand = 3;
        vb = { x: Math.min(...xs) - rand, y: Math.min(...ys) - rand, b: Math.max(...xs) - Math.min(...xs) + 2 * rand, h: Math.max(...ys) - Math.min(...ys) + 2 * rand };
        k.querySelector(".legende")?.remove();
      }
    }
    const breite = 2400, hoehe = Math.round((breite * vb.h) / vb.b);
    k.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.b} ${vb.h}`);
    k.setAttribute("width", String(breite)); k.setAttribute("height", String(hoehe));
    k.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const bild = k.querySelector("image");
    if (bild && bgUrl) {
      const blob = await (await fetch(bgUrl)).blob();
      const data = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(blob); });
      bild.setAttribute("href", data);
    }
    const text = new XMLSerializer().serializeToString(k);
    const img = new Image();
    await new Promise((ok, nein) => { img.onload = ok; img.onerror = nein; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text); });
    const c = document.createElement("canvas"); c.width = breite; c.height = hoehe;
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, breite, hoehe); ctx.drawImage(img, 0, 0);
    return await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/png"));
  }

  async function speichern() {
    setStatus("Wird gespeichert …");
    try { await onSpeichern(plan, await alsBild(), await zone3DBild(plan, bgUrl)); setStatus("Gespeichert: Plan und 3D-Ansicht liegen im Register 2."); }
    catch { setStatus("Speichern fehlgeschlagen. Bitte erneut versuchen."); }
  }

  const lb = luftbilanzRechnen(luftbilanzAusPlan(plan, luftbilanz));
  const zonen = plan.elemente.filter((e): e is Extract<Element, { typ: "zone" }> => e.typ === "zone");
  const gewaehlt = plan.elemente.find((e) => e.id === sel);
  const g = grenzen(plan);
  const legendeX = g.x + g.b + 0.5;
  const benutzt = [...new Set(plan.elemente.flatMap((e) => (e.typ === "symbol" ? [e.art] : [])))];
  const fs = Math.max(0.25, ansicht.b / 90);

  const knopf = (w: Werkzeug, t: string) => <button key={w} className={`btn${wz === w ? " p" : ""}`} onClick={() => werkzeug(w)}>{t}</button>;
  const gruppen = ["Zone", "Lüftung", "Wasser & Strom", "Notfall"] as const;

  return (
    <div className="zonen">
      <div className="zonen-werkzeuge karte">
        <div className="row">{knopf("auswahl", "✋ Auswahl")}{knopf("rechteck", "▭ Zone Rechteck")}{knopf("vieleck", "⬠ Zone Vieleck")}{knopf("pfeil", "→ Luftstrom")}{knopf("text", "T Text")}{knopf("massstab", "📏 Massstab")}
          <button className={`btn${dreiD ? " p" : ""}`} onClick={() => { setDreiD(!dreiD); setSel(null); setEntwurf([]); }}>{dreiD ? "✏️ Zurück zum Zeichnen" : "🧊 3D-Ansicht"}</button>
          <button className={`btn${wz === "radierer" ? " loesch" : ""}`} onClick={() => werkzeug("radierer")}>🧽 Radierer</button>
          {sel && <button className="btn loesch" onClick={() => loeschen(sel)}>🗑 Auswahl löschen</button>}</div>
        {gruppen.map((gr) => (
          <div key={gr} className="row" style={{ marginTop: 8, alignItems: "center" }}>
            <small className="mut" style={{ width: 110 }}>{gr}</small>
            {(Object.keys(SYMBOLE) as SymbolTyp[]).filter((s) => SYMBOLE[s].gruppe === gr).map((s) => (
              <button key={s} className={`btn sym${wz === s ? " p" : ""}`} onClick={() => werkzeug(s)} title={SYMBOLE[s].name}>
                <i style={{ background: SYMBOLE[s].farbe }}>{SYMBOLE[s].kurz}</i>{SYMBOLE[s].name}
              </button>
            ))}
          </div>
        ))}
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" onClick={() => zoom(0.8)}>＋</button><button className="btn" onClick={() => zoom(1.25)}>－</button><button className="btn" onClick={alles}>Alles zeigen</button>
          <button className="btn" disabled={!verlauf.length} onClick={zurueck}>↶ Rückgängig</button>
          <label className="btn p" style={{ cursor: "pointer" }}>
            {laedt ? "Wird geladen …" : plan.hintergrund ? "Anderer Grundriss (PDF / Bild)" : "Grundriss einfügen (PDF / Bild)"}
            <input type="file" accept="application/pdf,image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void grundrissDatei(f); }} />
          </label>
          {plan.hintergrund && <button className="btn" onClick={() => aendern({ ...plan, hintergrund: undefined, bgB: undefined, bgH: undefined, papierB: undefined, papierH: undefined, planMassstab: undefined, massstabGesetzt: false })}>Grundriss entfernen</button>}
        </div>
        {plan.hintergrund && (
          <div className="row massstab-zeile">
            <b>Massstab:</b>
            <span className={plan.massstabGesetzt ? "okt" : "warn"}>{plan.massstabGesetzt ? (plan.planMassstab ? `1:${plan.planMassstab}` : "nachgemessen") : "nicht gesetzt"}</span>
            {plan.papierB && <>
              <label className="row" style={{ gap: 6 }}>Plan 1:<input type="text" inputMode="numeric" value={neuerMassstab} onChange={(e) => setNeuerMassstab(e.target.value.replace(/[^0-9]/g, ""))} style={{ width: 80 }} /></label>
              <button className="btn" onClick={planMassstabSetzen}>Übernehmen</button>
            </>}
            <button className="btn" onClick={() => { werkzeug("massstab"); setStatus("Anfang und Ende einer bemassten Wand antippen."); }}>📏 Mit bemasster Wand nachmessen</button>
          </div>
        )}
      </div>

      {pdf && (
        <div className="karte stack" style={{ margin: "10px 0" }}>
          <h3 style={{ margin: 0 }}>Grundriss aus PDF</h3>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pdf.vorschau} alt="Vorschau Grundriss" style={{ maxHeight: 320, objectFit: "contain", background: "#fff", border: "1px solid var(--line)", borderRadius: 12 }} />
          <div className="row">
            {pdf.seiten > 1 && <>
              <button className="btn" disabled={pdf.seite <= 1 || laedt} onClick={() => void pdfSeite(pdf.datei, pdf.name, pdf.seite - 1)}>◀</button>
              <span>Seite {pdf.seite} von {pdf.seiten}</span>
              <button className="btn" disabled={pdf.seite >= pdf.seiten || laedt} onClick={() => void pdfSeite(pdf.datei, pdf.name, pdf.seite + 1)}>▶</button>
            </>}
            <label className="feld" style={{ width: 170 }}>Planmassstab 1:<input type="text" inputMode="numeric" value={planMassstab} onChange={(e) => setPlanMassstab(e.target.value.replace(/[^0-9]/g, ""))} /></label>
          </div>
          <p className="mut" style={{ margin: 0 }}>Der Massstab steht meist im Planstempel (z. B. 1:100 oder 1:50). Gilt nur, wenn der Plan in Originalgrösse als PDF gespeichert wurde, nicht bei Scans.</p>
          <div className="row">
            <button className="btn p" disabled={laedt} onClick={() => void pdfUebernehmen(true)}>Mit Massstab 1:{planMassstab || "?"} übernehmen</button>
            <button className="btn" disabled={laedt} onClick={() => void pdfUebernehmen(false)}>Ohne Massstab (selbst nachmessen)</button>
            <button className="btn" onClick={() => { URL.revokeObjectURL(pdf.vorschau); setPdf(null); }}>Abbrechen</button>
          </div>
        </div>
      )}
      {(status || wz === "vieleck" || wz === "massstab" || wz === "radierer") && (
        <div className="karte grau" style={{ margin: "10px 0" }}>
          {wz === "vieleck" && <p style={{ margin: 0 }}>Ecken nacheinander antippen. Zum Schliessen den ersten Punkt antippen {entwurf.length >= 3 && <button className="btn p" onClick={() => zoneSchliessen(entwurf)}>Zone schliessen</button>}</p>}
          {wz === "radierer" && <p style={{ margin: 0 }}>Radierer: Tippe auf alles, was weg soll. Fertig? Zurück auf «✋ Auswahl». Versehen? «↶ Rückgängig».</p>}
          {wz === "massstab" && entwurf.length === 2 ? (
            <div className="row"><span>{status}</span><input type="text" inputMode="decimal" placeholder="Meter" value={massLaenge} onChange={(e) => setMassLaenge(e.target.value.replace(/[^0-9.,]/g, ""))} style={{ width: 110 }} /><button className="btn p" onClick={massstabUebernehmen}>Übernehmen</button></div>
          ) : <p style={{ margin: 0 }}>{status || (wz === "massstab" ? "Anfang und Ende einer bekannten Strecke antippen." : "")}</p>}
        </div>
      )}
      {plan.hintergrund && !plan.massstabGesetzt && wz !== "massstab" && <p className="warn">Massstab noch nicht gesetzt: Flächen und Luftbilanz stimmen erst danach.</p>}

      {dreiD && <div className="zonen-flaeche" style={{ padding: 10 }}><Zone3D plan={plan} bgUrl={bgUrl} onBild={onBild3D && ((b) => { onBild3D(b); setStatus("3D-Bild im Ordner (Register 2) abgelegt."); })} /></div>}
      <div className="zonen-flaeche" style={dreiD ? { display: "none" } : undefined}>
        <svg ref={svg} fontFamily="-apple-system, Helvetica, Arial, sans-serif" viewBox={`${ansicht.x} ${ansicht.y} ${ansicht.b} ${ansicht.h}`} preserveAspectRatio="xMidYMid meet"
          style={{ touchAction: "none", cursor: wz === "auswahl" ? "grab" : wz === "radierer" ? "not-allowed" : "crosshair" }}
          onPointerDown={(e) => unten(e)} onPointerMove={bewegen} onPointerUp={oben} onPointerLeave={() => setMaus(null)}>
          <defs>
            <pattern id="raster" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M 1 0 L 0 0 0 1" fill="none" stroke="#e5e5ea" strokeWidth="0.02" /></pattern>
            <marker id="spitze" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#007aff" /></marker>
          </defs>
          <rect x={g.x - 50} y={g.y - 50} width={g.b + 100 + LEGENDE_B} height={g.h + 100} fill="url(#raster)" className="nur-editor" />
          {plan.hintergrund && bgUrl && <image href={bgUrl} x={0} y={0} width={plan.bgB} height={plan.bgH} preserveAspectRatio="none" opacity={0.85} />}

          {zonen.map((z) => {
            const m = mitte(z.punkte);
            return (
              <g key={z.id} onPointerDown={(e) => { e.stopPropagation(); unten(e, z.id); }}>
                <polygon points={z.punkte.map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(255,59,48,.14)" stroke="#ff3b30" strokeWidth={0.08} />
                {sel === z.id && <polygon className="nur-editor" points={z.punkte.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#007aff" strokeWidth={0.06} strokeDasharray="0.25 0.15" />}
                <text x={m.x} y={m.y} textAnchor="middle" fontSize={0.5} fontWeight={700} fill="#c4001d">{z.name}</text>
                <text x={m.x} y={m.y + 0.6} textAnchor="middle" fontSize={0.38} fill="#c4001d">{runde(flaeche(z.punkte), 1)} m² · {runde(flaeche(z.punkte) * z.h, 1)} m³</text>
              </g>
            );
          })}

          {plan.elemente.map((e) => {
            if (e.typ === "pfeil") return (
              <g key={e.id} onPointerDown={(ev) => { ev.stopPropagation(); unten(ev, e.id); }}>
                <line x1={e.von.x} y1={e.von.y} x2={e.nach.x} y2={e.nach.y} stroke="transparent" strokeWidth={0.5} />
                <line x1={e.von.x} y1={e.von.y} x2={e.nach.x} y2={e.nach.y} stroke={sel === e.id ? "#ff9500" : "#007aff"} strokeWidth={0.08} strokeDasharray="0.3 0.15" markerEnd="url(#spitze)" />
              </g>
            );
            if (e.typ === "text") return <text key={e.id} x={e.x} y={e.y} fontSize={0.5} fontWeight={600} fill={sel === e.id ? "#007aff" : "#1c1c1e"} onPointerDown={(ev) => { ev.stopPropagation(); unten(ev, e.id); }}>{e.text}</text>;
            if (e.typ !== "symbol") return null;
            const s = SYMBOLE[e.art];
            return (
              <g key={e.id} transform={`translate(${e.x} ${e.y}) rotate(${e.dreh})`} onPointerDown={(ev) => { ev.stopPropagation(); unten(ev, e.id); }}>
                <rect x={-s.b / 2} y={-s.h / 2} width={s.b} height={s.h} rx={0.08} fill={s.farbe} stroke="#1c1c1e" strokeWidth={0.04} />
                {e.art === "ps4" && [1, 2, 3].map((i) => <line key={i} x1={-s.b / 2 + (s.b / 4) * i} y1={-s.h / 2} x2={-s.b / 2 + (s.b / 4) * i} y2={s.h / 2} stroke="#1c1c1e" strokeWidth={0.04} />)}
                {e.art === "ps4" ? [0, 1, 2, 3].map((i) => <text key={i} x={-s.b / 2 + (s.b / 4) * (i + 0.5)} y={0.13} textAnchor="middle" fontSize={0.34} fontWeight={700} fill="#fff">{i + 1}</text>)
                  : <text x={0} y={Math.min(s.h, 0.9) * 0.18} textAnchor="middle" fontSize={Math.min(s.h * 0.5, 0.42)} fontWeight={800} fill="#fff">{s.kurz}</text>}
                {sel === e.id && <rect className="nur-editor" x={-s.b / 2 - 0.12} y={-s.h / 2 - 0.12} width={s.b + 0.24} height={s.h + 0.24} fill="none" stroke="#007aff" strokeWidth={0.06} strokeDasharray="0.2 0.12" />}
              </g>
            );
          })}

          {/* Entwurf */}
          {(wz === "rechteck" && entwurf.length === 2) && <polygon className="nur-editor" points={rechteckPunkte(entwurf[0], entwurf[1]).map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(255,59,48,.1)" stroke="#ff3b30" strokeWidth={0.06} strokeDasharray="0.2 0.1" />}
          {wz === "vieleck" && entwurf.length > 0 && <polyline className="nur-editor" points={[...entwurf, ...(maus ? [maus] : [])].map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(255,59,48,.1)" stroke="#ff3b30" strokeWidth={0.06} />}
          {(wz === "pfeil" || wz === "massstab") && entwurf.length > 0 && <line className="nur-editor" x1={entwurf[0].x} y1={entwurf[0].y} x2={(entwurf[1] || maus || entwurf[0]).x} y2={(entwurf[1] || maus || entwurf[0]).y} stroke={wz === "massstab" ? "#ff9500" : "#007aff"} strokeWidth={0.08} />}
          {entwurf.map((p, i) => <circle key={i} className="nur-editor" cx={p.x} cy={p.y} r={fs * 0.4} fill="#ff9500" />)}

          {/* Löschknopf direkt am gewählten Element */}
          {gewaehlt && wz === "auswahl" && (() => {
            const e = gewaehlt;
            const pos = e.typ === "zone" ? { x: Math.max(...e.punkte.map((q) => q.x)), y: Math.min(...e.punkte.map((q) => q.y)) }
              : e.typ === "pfeil" ? e.nach
              : e.typ === "text" ? { x: e.x + e.text.length * 0.28, y: e.y - 0.5 }
              : { x: e.x + Math.max(SYMBOLE[e.art].b, SYMBOLE[e.art].h) / 2, y: e.y - Math.max(SYMBOLE[e.art].b, SYMBOLE[e.art].h) / 2 };
            const r = Math.max(0.3, ansicht.b / 60);
            return (
              <g className="nur-editor" style={{ cursor: "pointer" }} onPointerDown={(ev) => { ev.stopPropagation(); loeschen(e.id); }}>
                <circle cx={pos.x} cy={pos.y} r={r} fill="#ff3b30" stroke="#fff" strokeWidth={r * 0.15} />
                <path d={`M${pos.x - r * 0.4} ${pos.y - r * 0.4}L${pos.x + r * 0.4} ${pos.y + r * 0.4}M${pos.x + r * 0.4} ${pos.y - r * 0.4}L${pos.x - r * 0.4} ${pos.y + r * 0.4}`} stroke="#fff" strokeWidth={r * 0.22} strokeLinecap="round" pointerEvents="none" />
              </g>
            );
          })()}

          {/* Legende */}
          <g className="legende">
            <rect x={legendeX} y={g.y + 0.5} width={LEGENDE_B - 1} height={1.2 + (benutzt.length + 2) * 0.75} fill="#fff" stroke="#c7c7cc" strokeWidth={0.04} rx={0.15} />
            <text x={legendeX + 0.3} y={g.y + 1.2} fontSize={0.42} fontWeight={700}>Legende</text>
            <rect x={legendeX + 0.3} y={g.y + 1.65} width={0.6} height={0.45} fill="rgba(255,59,48,.14)" stroke="#ff3b30" strokeWidth={0.05} />
            <text x={legendeX + 1.1} y={g.y + 2.02} fontSize={0.34}>Sanierungszone (Schwarzbereich)</text>
            <line x1={legendeX + 0.3} y1={g.y + 2.6} x2={legendeX + 0.9} y2={g.y + 2.6} stroke="#007aff" strokeWidth={0.07} strokeDasharray="0.2 0.1" markerEnd="url(#spitze)" />
            <text x={legendeX + 1.1} y={g.y + 2.72} fontSize={0.34}>Luftstrom</text>
            {benutzt.map((a, i) => (
              <g key={a}>
                <rect x={legendeX + 0.3} y={g.y + 3.05 + i * 0.75} width={0.6} height={0.45} rx={0.06} fill={SYMBOLE[a].farbe} />
                <text x={legendeX + 1.1} y={g.y + 3.42 + i * 0.75} fontSize={0.34}>{SYMBOLE[a].name}</text>
              </g>
            ))}
            <text x={legendeX + 0.3} y={g.y + 3.6 + benutzt.length * 0.75} fontSize={0.28} fill="#8e8e93">{plan.massstabGesetzt || !plan.hintergrund ? "Raster 1 m" : "Massstab nicht gesetzt"}</text>
          </g>
        </svg>
      </div>

      <div className="cols" style={{ marginTop: 12 }}>
        <section className="karte stack">
          <h3 style={{ margin: 0 }}>Auswahl</h3>
          {!gewaehlt && <p className="mut">Element antippen, um es zu bearbeiten oder zu verschieben. Leere Fläche ziehen verschiebt die Ansicht.</p>}
          {gewaehlt?.typ === "zone" && <div className="felder">
            <label className="feld">Name<input type="text" value={gewaehlt.name} onChange={(e) => setzeEl(gewaehlt.id, (x) => ({ ...x, name: e.target.value }) as Element, false)} /></label>
            <label className="feld">Raumhöhe (m)<ZahlFeld key={gewaehlt.id} wert={gewaehlt.h} onWert={(n) => setzeEl(gewaehlt.id, (x) => ({ ...x, h: n }) as Element, false)} /></label>
          </div>}
          {gewaehlt?.typ === "text" && <label className="feld">Text<input type="text" value={gewaehlt.text} onChange={(e) => setzeEl(gewaehlt.id, (x) => ({ ...x, text: e.target.value }) as Element, false)} /></label>}
          {gewaehlt?.typ === "symbol" && <p style={{ margin: 0 }}><b>{SYMBOLE[gewaehlt.art].name}</b></p>}
          {gewaehlt && <div className="row">
            {gewaehlt.typ === "symbol" && <button className="btn" onClick={() => setzeEl(gewaehlt.id, (x) => ({ ...x, dreh: ((x as { dreh: number }).dreh + 90) % 360 }) as Element)}>⟳ Drehen</button>}
            <button className="btn" onClick={() => loeschen(gewaehlt.id)}>Löschen</button>
          </div>}
        </section>
        <section className="karte stack">
          <h3 style={{ margin: 0 }}>Luftwechsel (Kontrolle)</h3>
          {zonen.length ? <table className="tab"><tbody>
            {zonen.map((z) => <tr key={z.id}><td>{z.name}</td><td style={{ textAlign: "right" }}>{runde(flaeche(z.punkte), 1)} m² × {z.h} m = {runde(flaeche(z.punkte) * z.h, 1)} m³</td></tr>)}
            <tr><th>Zuluft total (Schleusen, Klappen, Leckagen)</th><td style={{ textAlign: "right" }}>{Math.round(lb.total)} m³/h</td></tr>
            <tr><th>UHG nötig / gesetzt</th><td style={{ textAlign: "right" }} className={lb.uhgAnzahl < lb.uhgNoetig ? "warn" : ""}>{lb.uhgNoetig} / {lb.uhgAnzahl}</td></tr>
            <tr><th>Luftwechsel</th><td style={{ textAlign: "right" }} className={lb.ok ? "okt" : "warn"}>{runde(lb.luftwechsel, 1)}-fach</td></tr>
          </tbody></table> : <p className="mut">Zuerst eine Zone zeichnen.</p>}
          <label className="feld">Nennleistung pro UHG (m³/h)<ZahlFeld wert={plan.uhgLeistung} onWert={(n) => aendern({ ...plan, uhgLeistung: n }, false)} /></label>
          {lb.probleme.length > 0 && zonen.length > 0 && <ul className="warn" style={{ margin: 0, paddingLeft: 18 }}>{lb.probleme.map((p) => <li key={p}>{p}</li>)}</ul>}
          <button className="btn" disabled={!zonen.length} onClick={() => { onLuftbilanz(luftbilanzAusPlan(plan, luftbilanz)); setStatus("In die Luftbilanz übernommen. Dort prüfen und abschliessen."); }}>In Luftbilanz übernehmen</button>
        </section>
      </div>

      <div className="fuss" style={{ position: "static" }}>
        <span className="mut" style={{ flex: "1 1 auto" }}>{plan.elemente.length} Elemente{status && ` · ${status}`}</span>
        {onPdf && <button className="btn" disabled={!zonen.length || laedt} onClick={async () => {
          setLaedt(true); setStatus("PDF wird erstellt …");
          try { await onPdf(plan, await alsBild(true), await zone3DBild(plan, bgUrl)); setStatus("PDF heruntergeladen."); }
          catch { setStatus("PDF konnte nicht erstellt werden."); } finally { setLaedt(false); }
        }}>⬇ Als PDF herunterladen</button>}
        <button className="btn p" disabled={!zonen.length} onClick={() => void speichern()}>Zonenplan speichern</button>
      </div>
    </div>
  );
}

/** Zahlenfeld, das man ganz leeren kann (keine «0», die sich nicht löschen lässt) */
function ZahlFeld({ wert, onWert }: { wert: number; onWert: (n: number) => void }) {
  const [text, setText] = useState(wert ? String(wert) : "");
  return <input type="text" inputMode="decimal" value={text} onChange={(e) => {
    const t = e.target.value.replace(/[^0-9.,]/g, "");
    setText(t);
    const n = Number(t.replace(",", "."));
    onWert(Number.isFinite(n) ? n : 0);
  }} />;
}
