"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { baustelleAnlegen, useDaten } from "../../../lib/v2/store";

export default function NeueBaustelle() {
  const { benutzer, baustellen } = useDaten();
  const router = useRouter();
  const [f, setF] = useState({ nr: `B-${new Date().getFullYear()}-${String(baustellen.length + 1).padStart(3, "0")}`, name: "", adresse: "", ort: "", start: "", art: "", bauherr: "", fachbauleitung: "" });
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
        if (!f.name.trim() || !f.nr.trim() || !f.start) return setFehler("Nummer, Projektname und Start ausfüllen.");
        const id = baustelleAnlegen({ ...f, name: f.name.trim() });
        router.push(`/baustellen/${id}`);
      }}>
        <div className="felder">{feld("nr", "Nummer")}{feld("name", "Projektname")}{feld("adresse", "Adresse")}{feld("ort", "Ort")}{feld("start", "Start", "date")}{feld("art", "Was wird saniert?")}{feld("bauherr", "Bauherrschaft")}{feld("fachbauleitung", "Fachbauleitung / Messung")}</div>
        {fehler && <p className="warn">{fehler}</p>}
        <button className="btn p" type="submit">Baustelle anlegen</button>
      </form>
    </main>
  );
}
