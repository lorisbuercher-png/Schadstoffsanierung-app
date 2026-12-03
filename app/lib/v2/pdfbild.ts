// PDF-Grundriss im Browser in ein Bild umwandeln (pdf.js). Der Worker liegt unter /pdf.worker.min.mjs.

/** 1 PDF-Punkt = 1/72 Zoll = 0.3528 mm auf dem Papier */
export const PT_IN_M = 0.0254 / 72;

export async function pdfSeiteAlsBild(datei: Blob, seite = 1, maxBreite = 3200) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await datei.arrayBuffer()) });
  const doc = await task.promise;
  const s = Math.min(Math.max(1, seite), doc.numPages);
  const page = await doc.getPage(s);
  const roh = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(5, maxBreite / roh.width) });
  const c = document.createElement("canvas");
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.9));
  const seiten = doc.numPages;
  await task.destroy();
  /** Papiergrösse der Seite in Punkten, für den Massstab */
  return { blob, seite: s, seiten, ptB: roh.width, ptH: roh.height };
}
