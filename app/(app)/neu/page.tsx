"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { naechsteNummer } from "../../lib/v2/ablauf";
import { baustelleAnlegen, useDaten } from "../../lib/v2/store";

export default function NeueBaustelle() {
  const { benutzer, baustellen, stamm } = useDaten();
  const router = useRouter();
  const [jahr] = useState(() => new Date().getFullYear());
  const [eigeneNr, setEigeneNr] = useState<string | null>(null);
  const autoNr = naechsteNummer(baustellen.map((b) => b.nr), stamm.firma?.nrKuerzel || "BB", jahr);
  const [f, setF] = useState({ name: "", adresse: "", ort: "", start: "", art: "", bauherr: "", fachbauleitung: "" });
  const [fehler, setFehler] = useState("");
  if (benutzer?.rolle !== "admin") return <main className="seite schmal"><h1>Nur für die Projektleitung</h1><p className="sub">Baustellen legt die Projektleitung an.</p></main>;
  const feld = (k: keyof typeof f, label: string, typ = "text") => <label className="feld">{label}<input type={typ} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <main className="seite schmal">
      <Link className="zurueck" href="/">‹ Baustellen</Link>
      <h1>Neue Baustelle</h1>
      <p className="sub">Die Baustelle startet in Phase 1 «Auftrag».</p>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        const nr = (eigeneNr ?? autoNr).trim();
        if (!f.name.trim() || !nr || !f.start) return setFehler("Nummer, Projektname und Start ausfüllen.");
        if (baustellen.some((b) => b.nr.trim().toUpperCase() === nr.toUpperCase())) return setFehler(`Die Nummer ${nr} gibt es schon.`);
        const id = baustelleAnlegen({ ...f, nr, name: f.name.trim() });
        router.push(`/baustelle?id=${id}`);
      }}>
        <div className="karte grau row" style={{ justifyContent: "space-between" }}>
          <div><small className="mut">Baustellennummer (automatisch)</small>
            {eigeneNr === null ? <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: ".5px" }}>{autoNr}</div>
              : <input type="text" aria-label="Eigene Nummer" value={eigeneNr} onChange={(e) => setEigeneNr(e.target.value.toUpperCase())} style={{ fontSize: 18, fontWeight: 600 }} />}
          </div>
          <button type="button" className="btn" onClick={() => setEigeneNr(eigeneNr === null ? autoNr : null)}>{eigeneNr === null ? "Andere Nummer" : "Automatisch"}</button>
        </div>
        <div className="felder">{feld("name", "Projektname")}{feld("adresse", "Adresse")}{feld("ort", "Ort")}{feld("start", "Start", "date")}{feld("art", "Was wird saniert?")}{feld("bauherr", "Bauherrschaft")}{feld("fachbauleitung", "Fachbauleitung / Messung")}</div>
        {fehler && <p className="warn">{fehler}</p>}
        <button className="btn p" type="submit">Baustelle anlegen</button>
      </form>
    </main>
  );
}
