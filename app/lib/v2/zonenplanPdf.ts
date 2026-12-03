// Zonenplan als PDF: Seite 1 Plan mit Planstempel und Zusammenfassung, Seite 2 3D-Ansicht.
import type { Baustelle } from "./typen";
import { luftbilanzRechnen, type LuftbilanzWerte, datumText, tagVon, uhrzeit } from "./ablauf";
import { bildBox, elementBereich, LEGENDE_B, flaeche, luftbilanzAusPlan, passenderMassstab, runde, SYMBOLE, type SymbolTyp, type Zonenplan } from "./zonenplan";

const blobZuDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });
const bildMass = (url: string) => new Promise<{ w: number; h: number }>((ok) => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.src = url; });
const bildLaden = (url: string) => new Promise<HTMLImageElement>((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nein; i.src = url; });

/** Ausschnitt (in Metern) aus dem Planbild schneiden; das Bild zeigt den Bereich «box» */
async function ausschneiden(bild: Blob, box: { x: number; y: number; b: number; h: number }, aus: { x: number; y: number; b: number; h: number }) {
  const url = URL.createObjectURL(bild);
  try {
    const img = await bildLaden(url), pxM = img.naturalWidth / box.b;
    const c = document.createElement("canvas");
    c.width = Math.round(aus.b * pxM); c.height = Math.round(aus.h * pxM);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, (box.x - aus.x) * pxM, (box.y - aus.y) * pxM, img.naturalWidth, img.naturalHeight);
    // Legende aus dem Planbild ausblenden – das PDF hat rechts eine eigene
    ctx.fillStyle = "#fff"; ctx.fillRect((box.x + box.b - LEGENDE_B - aus.x) * pxM, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.92);
  } finally { URL.revokeObjectURL(url); }
}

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

  // Seite 1: Plan im Massstab (1:100, sonst der nächste passende) + Zusammenfassung rechts
  kopf("Zonenplan");
  const seitenB = 78, planB = W - 2 * R - seitenB - 6, planH = H - 28 - R - 12;
  const box = bildBox(plan), bereich = elementBereich(plan, 2) || box;
  const m = passenderMassstab(bereich.b, bereich.h, planB, planH, plan.planMassstab || 100);
  let massstabText: string;
  if (m) {
    // Ausschnitt so gross wählen, wie das Blatt im gewählten Massstab Platz hat (Zone in der Mitte)
    const aus = { b: (planB * m) / 1000, h: (planH * m) / 1000, x: 0, y: 0 };
    aus.x = bereich.x + bereich.b / 2 - aus.b / 2; aus.y = bereich.y + bereich.h / 2 - aus.h / 2;
    doc.addImage(await ausschneiden(bild, box, aus), "JPEG", R, 28, planB, planH);
    doc.setDrawColor(200); doc.rect(R, 28, planB, planH);
    // Massstabsleiste
    const meter = m <= 100 ? 5 : m <= 250 ? 10 : 20, l = (meter * 1000) / m, sx = R, sy = 28 + planH + 6;
    doc.setFillColor(0, 0, 0); doc.setDrawColor(0, 0, 0);
    for (let i = 0; i < meter; i++) { const w = l / meter; if (i % 2 === 0) doc.rect(sx + i * w, sy - 1.5, w, 1.5, "F"); else doc.rect(sx + i * w, sy - 1.5, w, 1.5); }
    doc.setFontSize(8); doc.setFont("helvetica", "normal");
    doc.text("0", sx, sy + 3.5, { align: "center" }); doc.text(`${meter} m`, sx + l, sy + 3.5, { align: "center" });
    doc.setFont("helvetica", "bold"); doc.text(`Massstab 1:${m}`, sx + l + 8, sy);
    doc.setFont("helvetica", "normal"); doc.text("Drucken in Originalgrösse (100 %, nicht «an Seite anpassen»)", sx + l + 8, sy + 3.5);
    massstabText = `Massstab 1:${m} (A4 quer)`;
  } else {
    const g = { ...box, b: box.b - LEGENDE_B }, f = Math.min(planB / g.b, planH / g.h);
    doc.addImage(await ausschneiden(bild, box, g), "JPEG", R, 28, g.b * f, g.h * f);
    massstabText = "Zone zu gross für A4 – nicht massstäblich";
  }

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
  doc.setFont("helvetica", "bold"); doc.text(massstabText, x + 3, sy + 11.5); doc.setFont("helvetica", "normal");
  doc.text(plan.hintergrund ? (plan.massstabGesetzt ? (plan.planMassstab ? `Grundriss-Vorlage 1:${plan.planMassstab}` : "Grundriss nachgemessen") : "Achtung: Grundriss-Massstab nicht gesetzt") : "Ohne Grundriss, Raster 1 m", x + 3, sy + 16);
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
