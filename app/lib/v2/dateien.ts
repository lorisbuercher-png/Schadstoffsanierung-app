"use client";
/* Fotos, PDFs und Unterschriften: zuerst sicher auf dem Gerät (IndexedDB), danach in die Cloud-Ablage.
   So geht auf der Baustelle ohne Netz nichts verloren. Dateien werden nie überschrieben oder gelöscht. */
import type { DateiRef } from "./typen";

type Eintrag = { id: string; blob: Blob; pfad: string; hochgeladen: boolean };
const DB = "bb-v2-dateien", STORE = "dateien";
let cloud = false;
let laeuft = false;
const hoerer = new Set<() => void>();
let offen = 0;

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fehler) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fehler(r.error);
  });
}
async function tx<T>(modus: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise((ok, fehler) => {
    const r = f(d.transaction(STORE, modus).objectStore(STORE));
    r.onsuccess = () => ok(r.result as T);
    r.onerror = () => fehler(r.error);
  });
}

/** Bilder auf max. 1600 px und JPEG verkleinern – genügt für Nachweise und spart Datenvolumen */
async function verkleinern(datei: File): Promise<Blob> {
  if (!datei.type.startsWith("image/") || datei.type === "image/svg+xml") return datei;
  try {
    const bild = await createImageBitmap(datei);
    const f = Math.min(1, 1600 / Math.max(bild.width, bild.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
    c.getContext("2d")!.drawImage(bild, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok) => c.toBlob((b) => ok(b || datei), "image/jpeg", 0.8));
  } catch { return datei; }
}

export async function dateiSpeichern(datei: File | Blob, baustelleId: string, name = (datei as File).name || "datei"): Promise<DateiRef> {
  const blob = datei instanceof File ? await verkleinern(datei) : datei;
  const id = crypto.randomUUID();
  const sauber = name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
  const endung = blob.type === "image/jpeg" && !/\.jpe?g$/i.test(sauber) ? ".jpg" : "";
  const pfad = `${baustelleId.replace(/[^A-Za-z0-9_-]/g, "")}/${id}-${sauber}${endung}`;
  await tx("readwrite", (s) => s.put({ id, blob, pfad, hochgeladen: false } satisfies Eintrag));
  void hochladen();
  return { id, name: name + endung, typ: blob.type || "application/octet-stream", groesse: blob.size, pfad };
}

const urls = new Map<string, string>();
export async function dateiUrl(ref: DateiRef): Promise<string | null> {
  if (urls.has(ref.id)) return urls.get(ref.id)!;
  try {
    const e = await tx<Eintrag | undefined>("readonly", (s) => s.get(ref.id));
    if (e) { const u = URL.createObjectURL(e.blob); urls.set(ref.id, u); return u; }
  } catch { /* kein IndexedDB */ }
  if (!cloud) return null;
  // Gleiche Adresse wie die App: die Anmeldung (Cloudflare Access) gilt auch für Dateien
  const u = `/api/dateien/${ref.pfad.split("/").map(encodeURIComponent).join("/")}`;
  urls.set(ref.id, u);
  return u;
}

export const offeneUploads = () => offen;
export function aufUploadsHoeren(f: () => void) { hoerer.add(f); return () => { hoerer.delete(f); }; }
const melden = (n: number) => { offen = n; hoerer.forEach((f) => f()); };

/** Lädt alle noch nicht übertragenen Dateien hoch (nur im Cloud-Betrieb) */
export async function hochladen() {
  if (!cloud || laeuft) return;
  laeuft = true;
  try {
    const alle = await tx<Eintrag[]>("readonly", (s) => s.getAll());
    const warten = alle.filter((e) => !e.hochgeladen);
    melden(warten.length);
    for (const e of warten) {
      const r = await fetch(`/api/dateien/${e.pfad.split("/").map(encodeURIComponent).join("/")}`, { method: "PUT", headers: { "content-type": e.blob.type || "application/octet-stream" }, body: e.blob }).catch(() => null);
      if (!r?.ok) break;
      await tx("readwrite", (s) => s.put({ ...e, hochgeladen: true }));
      melden(--offen);
    }
  } catch { /* nächster Versuch beim nächsten Online-Ereignis */ }
  finally { laeuft = false; }
}
export function dateiablageStarten(aktiv: boolean) {
  cloud = aktiv;
  if (!aktiv) return;
  void hochladen();
  window.addEventListener("online", () => void hochladen());
  setInterval(() => void hochladen(), 60_000);
}
