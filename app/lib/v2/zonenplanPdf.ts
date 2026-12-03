// Zonenplan als PDF: Seite 1 Plan mit Planstempel und Zusammenfassung, Seite 2 3D-Ansicht.
import type { Baustelle } from "./typen";
import { luftbilanzRechnen, type LuftbilanzWerte, datumText, tagVon, uhrzeit } from "./ablauf";
import { flaeche, luftbilanzAusPlan, runde, SYMBOLE, type SymbolTyp, type Zonenplan } from "./zonenplan";

const blobZuDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });
const bildMass = (url: string) => new Promise<{ w: number; h: number }>((ok) => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.src = url; });

export async function zonenplanPdf(b: Baustelle, plan: Zonenplan, bild: Blob, bild3D: Blob | null, firma: string, luftbilanz?: LuftbilanzWerte) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = 297, H = 210, R = 12;
  const jetzt = Date.now();
  const lb = luftbilanzRechnen(luftbilanzAusPlan(plan, luftbilanz));

  const kopf = (titel: string) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(titel, R, 15);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(110);
    doc.text(`${b.name} · ${[b.adresse, b.ort].filter(Boolean).join(", ")} · ${b.nr}`, R, 21);
    doc.text(`${firma} · Stand ${datumText(tagVon(jetzt))} ${uhrzeit(jetzt)}`, W - R, 15, { align: "right" });
    doc.setTextColor(0); doc.setDrawColor(200); doc.line(R, 24, W - R, 24);
  };
  const einpassen = async (blob: Blob, x: number, y: number, bw: number, bh: number) => {
    const url = await blobZuDataUrl(blob), m = await bildMass(url);
    const f = Math.min(bw / m.w, bh / m.h), w = m.w * f, h = m.h * f;
    doc.addImage(url, blob.type.includes("png") ? "PNG" : "JPEG", x + (bw - w) / 2, y + (bh - h) / 2, w, h);
  };

  // Seite 1: Plan + Zusammenfassung rechts
  kopf("Zonenplan");
  const seitenB = 78, planB = W - 2 * R - seitenB - 6;
  await einpassen(bild, R, 28, planB, H - 28 - R);
  let y = 32; const x = W - R - seitenB;
  const zeile = (l: string, r: string, fett = false) => { doc.setFont("helvetica", fett ? "bold" : "normal"); doc.text(l, x, y); doc.text(r, W - R, y, { align: "right" }); y += 5.5; };
  doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text("Zonen", x, y); y += 6; doc.setFontSize(9);
  for (const e of plan.elemente) if (e.typ === "zone") zeile(e.name, `${runde(flaeche(e.punkte), 1)} m2 · ${runde(flaeche(e.punkte) * e.h, 1)} m3 (h ${e.h} m)`);
  y += 3; doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text("Luftbilanz (Kontrolle)", x, y); y += 6; doc.setFontSize(9);
  zeile("Volumen total", `${Math.round(lb.volumen)} m3`);
  zeile("Zuluft total", `${Math.round(lb.total)} m3/h`);
  zeile(`UHG nötig / gesetzt (à ${plan.uhgLeistung} m3/h)`, `${lb.uhgNoetig} / ${lb.uhgAnzahl}`);
  zeile("Luftwechsel", `${runde(lb.luftwechsel, 1)}-fach`, true);
  doc.setTextColor(lb.ok ? 36 : 215, lb.ok ? 138 : 0, lb.ok ? 61 : 21);
  zeile(lb.ok ? "Mindestens 8-fach erfüllt" : "Luftbilanz prüfen!", "", true); doc.setTextColor(0);
  y += 3; doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text("Eingezeichnet", x, y); y += 6; doc.setFontSize(9);
  const zahl = new Map<SymbolTyp, number>();
  plan.elemente.forEach((e) => { if (e.typ === "symbol") zahl.set(e.art, (zahl.get(e.art) || 0) + 1); });
  for (const [art, n] of zahl) { doc.setFillColor(SYMBOLE[art].farbe); doc.roundedRect(x, y - 3, 4, 3.5, 0.6, 0.6, "F"); doc.setFont("helvetica", "normal"); doc.text(`${n} × ${SYMBOLE[art].name}`, x + 6, y); y += 5.5; }
  // Planstempel
  const sy = H - R - 22;
  doc.setDrawColor(0); doc.rect(x, sy, seitenB, 22);
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(b.name, x + 3, sy + 6);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text(`Zonenplan · ${plan.planMassstab ? `Grundriss 1:${plan.planMassstab}` : plan.massstabGesetzt ? "Grundriss nachgemessen" : "Raster 1 m"}`, x + 3, sy + 11.5);
  doc.text("Auf Seite eingepasst, nicht massstäblich", x + 3, sy + 16);
  doc.text(`${b.nr} · ${datumText(tagVon(jetzt))}`, x + 3, sy + 20.5);

  // Seite 2: 3D-Ansicht
  if (bild3D) {
    doc.addPage("a4", "landscape");
    kopf("Zonenplan – 3D-Ansicht");
    await einpassen(bild3D, R, 28, W - 2 * R, H - 28 - R - 6);
    doc.setFontSize(8); doc.setTextColor(110);
    doc.text("Rot: Sanierungszone (Schwarzbereich) · Orange: Personenschleuse · Violett: Materialschleuse · Blau: UHG · Pfeile: Luftstrom", R, H - R);
    doc.setTextColor(0);
  }
  return doc.output("blob");
}

/** Datei im Browser herunterladen */
export function herunterladen(blob: Blob, name: string) {
  const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}
