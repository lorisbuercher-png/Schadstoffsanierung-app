"use client";
import { useEffect, useState } from "react";
import { dateiSpeichern, dateiUrl } from "../../lib/v2/dateien";
import type { DateiRef } from "../../lib/v2/typen";

export function DateiFeld({ baustelleId, onNeu, label = "Foto oder Datei", accept = "image/*,application/pdf", kamera }: { baustelleId: string; onNeu: (r: DateiRef) => void; label?: string; accept?: string; kamera?: boolean }) {
  const [laedt, setLaedt] = useState(false);
  return (
    <label className="btn" style={{ cursor: "pointer" }}>
      {laedt ? "Wird gespeichert …" : label}
      <input type="file" accept={accept} capture={kamera ? "environment" : undefined} style={{ display: "none" }} onChange={async (e) => {
        const files = [...(e.target.files || [])]; e.target.value = "";
        setLaedt(true);
        try { for (const f of files) onNeu(await dateiSpeichern(f, baustelleId)); } finally { setLaedt(false); }
      }} multiple />
    </label>
  );
}

export function DateiLink({ r, gross }: { r: DateiRef; gross?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let a = true; void dateiUrl(r).then((u) => { if (a) setUrl(u); }); return () => { a = false; }; }, [r]);
  const bild = r.typ.startsWith("image/");
  if (gross && bild) return url ? <a href={url} target="_blank" rel="noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={url} alt={r.name} /></a> : <span className="mut">{r.name}</span>;
  return (
    <a className="datei" href={url || undefined} target="_blank" rel="noreferrer" aria-disabled={!url}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {bild && url ? <img src={url} alt="" /> : <span className="tag g">{r.typ.includes("pdf") ? "PDF" : "Datei"}</span>}
      <span style={{ overflowWrap: "anywhere" }}>{r.name}</span>
    </a>
  );
}

export function DateiListe({ dateien }: { dateien?: DateiRef[] }) {
  if (!dateien?.length) return null;
  return <div className="dateien">{dateien.map((d) => <DateiLink key={d.id} r={d} />)}</div>;
}
