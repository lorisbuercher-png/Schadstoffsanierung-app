/** Dreiwege-Zusammenführung für Baustellendaten, die offline auf mehreren Geräten geändert wurden.
 *  Objekte werden Feld für Feld zusammengeführt; Einträge (Zutritte, Messungen, Mängel) sind Objekte mit IDs
 *  und gehen deshalb nie verloren. Bei echtem Widerspruch im selben Feld gewinnt die lokale Eingabe. */
type J = unknown;
const istObjekt = (v: J): v is Record<string, J> => typeof v === "object" && v !== null && !Array.isArray(v);

export function gleich(a: J, b: J): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as J[]).length && a.every((x, i) => gleich(x, (b as J[])[i]));
  const ka = Object.keys(a as object), kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => gleich((a as Record<string, J>)[k], (b as Record<string, J>)[k]));
}

export function zusammenfuehren(basis: J, lokal: J, server: J): J {
  if (gleich(lokal, basis)) return server;
  if (gleich(server, basis)) return lokal;
  if (istObjekt(lokal) && istObjekt(server)) {
    const b = istObjekt(basis) ? basis : {};
    const out: Record<string, J> = {};
    new Set([...Object.keys(lokal), ...Object.keys(server)]).forEach((k) => {
      const wert = zusammenfuehren(b[k], lokal[k], server[k]);
      if (wert !== undefined) out[k] = wert;
    });
    return out;
  }
  return lokal;
}
