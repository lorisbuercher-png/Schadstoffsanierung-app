"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "../../lib/supabase/client";
import { aufUploadsHoeren, offeneUploads } from "../../lib/v2/dateien";
import { ausgangVerwerfen, demoBenutzer, demoRolle, demoZuruecksetzen, starten, useDaten } from "../../lib/v2/store";

export default function Rahmen({ children }: { children: ReactNode }) {
  const { sync, benutzer } = useDaten();
  const pfad = usePathname();
  const [uploads, setUploads] = useState(0);
  useEffect(() => { void starten(); return aufUploadsHoeren(() => setUploads(offeneUploads())); }, []);
  const wartend = sync.wartend + uploads;
  const status = !sync.online ? "Offline – wird später übertragen" : wartend ? "Wird gespeichert …" : sync.modus === "demo" ? "Demo (nur dieses Gerät)" : "Gespeichert";
  return (
    <>
      <header className="top">
        <Link href="/" className="logo"><Image src="/bb-mark.png" alt="" width={34} height={34} /><span>B&amp;B Baustellenordner</span></Link>
        <nav className="nav">
          <Link href="/" className={pfad === "/" || pfad.startsWith("/baustellen") ? "on" : ""}>Baustellen</Link>
          {benutzer?.rolle === "admin" && <Link href="/stammdaten" className={pfad.startsWith("/stammdaten") ? "on" : ""}>Stammdaten</Link>}
        </nav>
        <div className="sync" role="status" aria-live="polite">
          <i className={!sync.online ? "off" : wartend ? "wait" : ""} />
          <span>{status}{!sync.online && wartend ? ` (${wartend})` : ""}</span>
        </div>
        {sync.modus === "demo" ? (
          <div className="seg" aria-label="Rolle wählen (Demo)">
            {demoBenutzer.map((b, i) => <button key={b.id} className={benutzer?.id === b.id ? "on" : ""} onClick={() => demoRolle(i)}>{b.rolle === "admin" ? "Projektleitung" : "Vorarbeiter"}</button>)}
          </div>
        ) : benutzer && (
          <button className="lnk" onClick={async () => { await createClient().auth.signOut(); window.location.href = "/login"; }}>{benutzer.name} · Abmelden</button>
        )}
      </header>
      {sync.modus === "demo" && <div className="banner info">Demo-Betrieb mit Beispieldaten – ohne Cloud, Daten bleiben auf diesem Gerät. <button className="lnk" onClick={() => demoZuruecksetzen()}>Beispieldaten zurücksetzen</button></div>}
      {sync.status === "fehler" && sync.fehler && benutzer && <div className="banner">{sync.fehler} {sync.wartend > 0 && <button className="lnk" onClick={() => { if (window.confirm("Nicht gespeicherte Änderungen verwerfen?")) ausgangVerwerfen(); }}>Änderungen verwerfen</button>}</div>}
      {sync.status === "laden" && <main className="seite"><p className="mut">Baustellendaten werden geladen …</p></main>}
      {sync.status === "fehler" && !benutzer && <main className="seite schmal"><h1>Keine Verbindung</h1><p className="sub">{sync.fehler}</p><Link className="btn p" href="/login">Zur Anmeldung</Link></main>}
      {sync.status !== "laden" && benutzer && children}
      {benutzer?.rolle === "admin" && (
        <nav className="tabbar" aria-label="Hauptnavigation">
          <Link href="/" className={pfad === "/" || pfad.startsWith("/baustellen") ? "on" : ""}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /><path d="M10 19.5v-5h4v5" /></svg>Baustellen
          </Link>
          {benutzer.rolle === "admin" && <Link href="/baustellen/neu" className={pfad === "/baustellen/neu" ? "on" : ""}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>Neu
          </Link>}
          {benutzer.rolle === "admin" && <Link href="/stammdaten" className={pfad.startsWith("/stammdaten") ? "on" : ""}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><path d="M16 5.5h4.5M16 9.5h4.5M17.5 13.5h3" /></svg>Stammdaten
          </Link>}
        </nav>
      )}
    </>
  );
}
