"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { datumText, tagVon, uhrzeit } from "../../../lib/v2/ablauf";
import { KAPITEL, luftbilanzKurz, sanPlanFehlt, sanPlanVorschlag, teamListe, type Abfall, type Material, type SanPlan } from "../../../lib/v2/sanierungsplan";
import { baustelleAendern, useDaten } from "../../../lib/v2/store";
import type { Baustelle, Stammdaten } from "../../../lib/v2/typen";
import SanierungsplanDokument from "../../../components/v2/SanierungsplanDokument";

/** Sanierungsplan erstellen: übernimmt Kopfdaten, Team, Kontakte, Zonenplan, Luftbilanz und Notfallkonzept;
 *  der Rest wird angeklickt statt aus der Word-Vorlage gelöscht. */
function SanierungsplanInhalt() {
  const sp = useSearchParams();
  const id = sp.get("id") || "";
  const { baustellen, stamm, benutzer } = useDaten();
  const b = baustellen.find((x) => x.id === id);
  if (!b || !benutzer) return <main className="seite"><Link className="zurueck" href="/">‹ Baustellen</Link><h1>Nicht gefunden</h1></main>;
  return <Editor key={b.id} b={b} stamm={stamm} name={benutzer.name} vorschau={sp.get("ansicht") === "1"} />;
}

function Editor({ b, stamm, name, vorschau }: { b: Baustelle; stamm: Stammdaten; name: string; vorschau: boolean }) {
  const entwurf = b.schritte.sanierungsplan?.werte?.sanplan as SanPlan | undefined;
  const gespeichert = b.schritte.sanierungsplan?.werte?.sanplanSigniert as SanPlan | undefined;
  const [p, setP] = useState<SanPlan>(() => structuredClone(entwurf || gespeichert) || sanPlanVorschlag(b, name));
  const [hinweis, setHinweis] = useState("");
  const [notizOffen, setNotizOffen] = useState<Record<string, boolean>>({});
  const set = (f: (x: SanPlan) => void) => setP((a) => { const n = structuredClone(a); f(n); return n; });
  const fehlt = sanPlanFehlt(p);
  const team = teamListe(b, stamm);
  const zonenbild = b.schritte.zonenplan?.dateien?.some((d) => d.typ.startsWith("image/"));
  const lb = luftbilanzKurz(b);
  const zurueck = <Link className="zurueck" href={`/baustelle?id=${b.id}`}>‹ {b.name}</Link>;

  if (vorschau) return (
    <main className="seite schmal ordner">
      <div className="nicht-drucken row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <Link className="zurueck" href={`/baustelle/sanierungsplan?id=${b.id}`}>‹ Bearbeiten</Link>
        <button className="btn dk" onClick={() => window.print()}>Drucken / als PDF sichern</button>
      </div>
      <SanierungsplanDokument b={b} stamm={stamm} p={p} />
    </main>
  );

  function speichern(unterschreiben: boolean) {
    const neu: SanPlan = unterschreiben ? { ...p, version: gespeichert ? gespeichert.version + 1 : 1, erstellt: { name, zeit: Date.now() } } : { ...p, erstellt: undefined };
    baustelleAendern(b.id, unterschreiben ? `Sanierungsplan Version ${neu.version} erstellt und unterschrieben von ${name}` : "Sanierungsplan als Entwurf gespeichert", (x) => {
      const w = { ...x.schritte.sanierungsplan?.werte, sanplan: neu, ...(unterschreiben ? { sanplanSigniert: neu } : {}) };
      x.schritte.sanierungsplan = { ...x.schritte.sanierungsplan, werte: w, ...(unterschreiben ? { erledigt: { name, zeit: Date.now() } } : {}) };
    });
    setP(neu);
    setHinweis(unterschreiben ? `Version ${neu.version} unterschrieben. Der Plan liegt im Ordner unter Register 1.` : "Entwurf gespeichert.");
  }

  const toggle = (key: string, opt: string) => set((x) => { const a = x.wahl[key] || []; x.wahl[key] = a.includes(opt) ? a.filter((o) => o !== opt) : [...a, opt]; });
  const matFeld = (i: number, k: keyof Material) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set((x) => { (x.materialien[i] as Record<string, string>)[k] = e.target.value; });
  const abfFeld = (i: number, k: keyof Abfall) => (e: React.ChangeEvent<HTMLInputElement>) => set((x) => { x.abfaelle[i][k] = e.target.value; });

  return (
    <main className="seite schmal">
      {zurueck}
      <h1>Sanierungsplan</h1>
      <p className="sub">Nach eurer Vorlage 5_2. Gelb markierte Angaben stammen aus der App, der Rest wird angeklickt. {gespeichert?.erstellt && <span className="okt">Version {gespeichert.version} unterschrieben von {gespeichert.erstellt.name}, {datumText(tagVon(gespeichert.erstellt.zeit))} {uhrzeit(gespeichert.erstellt.zeit)}</span>}</p>

      <section className="karte stack">
        <h2>Übernommen aus der App</h2>
        <table className="tab auto"><tbody>
          <tr><th>Objekt, Adresse, Nr.</th><td>{b.name}, {b.adresse} {b.ort}, {b.nr}</td></tr>
          <tr><th>Team</th><td>{team.length ? team.map((m) => `${m.name} (${m.rolle})`).join(", ") : <Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=team`}>Team noch nicht zugeteilt</Link>}</td></tr>
          <tr><th>Kontakte (Kap. 1)</th><td>{Object.keys(b.kontakte || {}).length ? `${Object.keys(b.kontakte!).length} Kontakte` : "keine"} · <Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=schnittstellen`}>bearbeiten</Link></td></tr>
          <tr><th>Zonenplan (Beilage 2)</th><td>{zonenbild ? "vorhanden" : "fehlt"} · <Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=zonenplan&w=zeichnen`}>{zonenbild ? "bearbeiten" : "zeichnen"}</Link></td></tr>
          <tr><th>Luftbilanz (Beilage 3)</th><td>{lb || "noch nicht gerechnet"} · <Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=luftbilanz`}>öffnen</Link></td></tr>
          <tr><th>Notfall (Kap. 6)</th><td>{b.notfallkonzept?.spital ? `Spital ${b.notfallkonzept.spital}, Sammelplatz ${b.notfallkonzept.sammelplatz || "–"}` : "Notfallkonzept fehlt"} · <Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=notfallkonzept`}>bearbeiten</Link></td></tr>
        </tbody></table>
        <button className="btn" onClick={() => { const v = sanPlanVorschlag(b, name); set((x) => { x.wahl.ps = v.wahl.ps; x.wahl.ms = v.wahl.ms; x.wahl.notausgang = v.wahl.notausgang; if (!x.materialien.some((m) => m.material)) x.materialien = v.materialien; }); setHinweis("Schleusen, Notausgang und Zonen aus dem Zonenplan übernommen."); }}>Schleusen und Zonen aus dem Zonenplan neu übernehmen</button>
      </section>

      <section className="karte stack">
        <h2>Zeitplan</h2>
        <div className="felder">
          <label className="feld">Start Zonenbau<input type="date" value={p.zeit.zonenbau || ""} onChange={(e) => set((x) => { x.zeit.zonenbau = e.target.value; })} /></label>
          <label className="feld">Start Sanierung<input type="date" value={p.zeit.start || ""} onChange={(e) => set((x) => { x.zeit.start = e.target.value; })} /></label>
          <label className="feld">Ende Sanierung<input type="date" value={p.zeit.ende || ""} onChange={(e) => set((x) => { x.zeit.ende = e.target.value; })} /></label>
          <label className="feld">Projektleiter/in<input type="text" value={p.projektleiter || ""} onChange={(e) => set((x) => { x.projektleiter = e.target.value; })} /></label>
        </div>
      </section>

      <section className="karte stack">
        <h2>2 Ausgangslage</h2>
        <label className="feld">2.1 Bauvorhaben / Projekt-Perimeter<textarea value={p.perimeter} placeholder="z. B. Das Gebäude wird renoviert. Der Umbauperimeter umfasst: Küche und Bad EG" onChange={(e) => set((x) => { x.perimeter = e.target.value; })} /></label>
        <Vorlagen werte={["Das Gebäude wird vollständig zurückgebaut.", "Das Gebäude wird vollständig entkernt.", "Das Gebäude wird renoviert / umgebaut. Der Umbauperimeter umfasst folgende Räume: "]} onWahl={(t) => set((x) => { x.perimeter = t; })} />
        <label className="feld">Parallel stattfindende Arbeiten<textarea value={p.parallel} onChange={(e) => set((x) => { x.parallel = e.target.value; })} style={{ minHeight: 60 }} /></label>
        <label className="feld">Nutzung während der Sanierung<textarea value={p.nutzung} onChange={(e) => set((x) => { x.nutzung = e.target.value; })} style={{ minHeight: 60 }} /></label>
        <Vorlagen werte={["Während der Sanierung wird das Gebäude nicht anderweitig genutzt.", "Das Gebäude wird während der Sanierung genutzt: "]} onWahl={(t) => set((x) => { x.nutzung = t; })} />

        <h3>2.2 Materialien</h3>
        {p.materialien.map((m, i) => (
          <div className="karte grau" key={i} style={{ padding: 12 }}>
            <div className="felder">
              <label className="feld">Zone<input type="text" value={m.zone} onChange={matFeld(i, "zone")} /></label>
              <label className="feld">Raum<input type="text" value={m.raum} onChange={matFeld(i, "raum")} /></label>
              <label className="feld">Material<input type="text" value={m.material} placeholder="z. B. Fliesenkleber Wand" onChange={matFeld(i, "material")} /></label>
              <label className="feld">Ausmass<input type="text" value={m.ausmass} placeholder="52 m²" onChange={matFeld(i, "ausmass")} /></label>
              <label className="feld">Bereich<select value={m.bereich} onChange={matFeld(i, "bereich")}><option value="rot">Rot</option><option value="orange">Orange</option></select></label>
              <label className="feld">Referenz / Bemerkung<input type="text" value={m.referenz} onChange={matFeld(i, "referenz")} /></label>
            </div>
            <button className="btn" style={{ marginTop: 8 }} onClick={() => set((x) => { x.materialien.splice(i, 1); })}>Entfernen</button>
          </div>
        ))}
        <button className="btn" onClick={() => set((x) => { x.materialien.push({ zone: "", raum: "", material: "", ausmass: "", bereich: "rot", referenz: "EKAS 6503, Kap. 7" }); })}>+ Material</button>

        <label className="feld">2.3 Abgrenzung<textarea value={p.abgrenzung} onChange={(e) => set((x) => { x.abgrenzung = e.target.value; })} /></label>
        <Vorlagen werte={["Es werden sämtliche im Bauschadstoff-Gutachten aufgeführten asbesthaltigen Bauteile entfernt / saniert.", "Folgende Bauschadstoffe sind nicht im Auftrag enthalten (Material, Vorkommen, Menge, saniert durch): ", "Teilsanierung – folgende Bauteile werden nur teilweise saniert (schriftliche Bestätigung Auftraggeber!): "]} onWahl={(t) => set((x) => { x.abgrenzung = t; })} />
      </section>

      <section className="karte stack">
        <h2>3 Sanierungsablauf</h2>
        <textarea value={p.ablauf} onChange={(e) => set((x) => { x.ablauf = e.target.value; })} style={{ minHeight: 170 }} aria-label="Sanierungsablauf" />
      </section>

      {KAPITEL.map((k) => (
        <section className="karte stack" key={k.nr}>
          <h2>{k.nr} {k.titel}</h2>
          {k.nr === "6" && <p className="mut" style={{ margin: 0 }}>Spital, Sammelplatz, Ersthelfer und Fluchtwege kommen aus dem Notfallkonzept.</p>}
          {k.nr === "7" && <p className="mut" style={{ margin: 0 }}>Ausschleusen (Zone → 1. Kammer waschen → 2. Kammer doppelt verpacken) ist fest im Plan.</p>}
          {k.gruppen.map((g) => (
            <div key={g.titel}>
              <div className="sec" style={{ marginTop: 6 }}>{g.titel}</div>
              {g.punkte.map((pt) => (
                <div key={pt.key} className="wahl">
                  <b>{pt.label}</b>
                  <div className="row">{pt.optionen.map((o) => <button key={o} type="button" className={`chipwahl${p.wahl[pt.key]?.includes(o) ? " an" : ""}`} onClick={() => toggle(pt.key, o)}>{o}</button>)}
                    <button type="button" className="chipwahl notiz" onClick={() => setNotizOffen((a) => ({ ...a, [pt.key]: !a[pt.key] }))}>{p.notiz[pt.key] ? "✎ Notiz" : "+ Notiz"}</button>
                  </div>
                  {pt.key === "luftwechsel" && lb && <small className="mut">{lb}</small>}
                  {(notizOffen[pt.key] || p.notiz[pt.key]) && <input type="text" aria-label={`Notiz ${pt.label}`} value={p.notiz[pt.key] || ""} placeholder="Ergänzung, Begründung" onChange={(e) => set((x) => { x.notiz[pt.key] = e.target.value; })} />}
                </div>
              ))}
            </div>
          ))}
          {k.nr === "7" && <>
            <h3>7.3 Erwartete Abfallmenge und Destination</h3>
            {p.abfaelle.map((a, i) => (
              <div className="karte grau" key={i} style={{ padding: 12 }}>
                <div className="felder">
                  <label className="feld">Material<input type="text" value={a.material} onChange={abfFeld(i, "material")} /></label>
                  <label className="feld">VeVA-Code<input type="text" value={a.veva} onChange={abfFeld(i, "veva")} /></label>
                  <label className="feld">Menge kg<input type="text" inputMode="numeric" value={a.kg} onChange={abfFeld(i, "kg")} /></label>
                  <label className="feld">Zwischenlager<input type="text" value={a.zwischenlager} onChange={abfFeld(i, "zwischenlager")} /></label>
                  <label className="feld">Deponie Typ<input type="text" value={a.deponie} onChange={abfFeld(i, "deponie")} /></label>
                  <label className="feld">Abnahmebetrieb (Name, Ort)<input type="text" value={a.betrieb} onChange={abfFeld(i, "betrieb")} /></label>
                </div>
                <button className="btn" style={{ marginTop: 8 }} onClick={() => set((x) => { x.abfaelle.splice(i, 1); })}>Entfernen</button>
              </div>
            ))}
            <button className="btn" onClick={() => set((x) => { x.abfaelle.push({ material: "", veva: "17 06 05 S", kg: "", zwischenlager: "", deponie: "Typ E", betrieb: "" }); })}>+ Abfall</button>
          </>}
        </section>
      ))}

      <div className="fuss">
        <span style={{ flex: "1 1 220px" }} className={fehlt.length ? "warn" : "okt"}>{hinweis || (fehlt.length ? `Noch offen: ${fehlt.join(", ")}` : "Vollständig – bereit zum Unterschreiben")}</span>
        <button className="btn" onClick={() => speichern(false)}>Entwurf speichern</button>
        <Link className="btn" href={`/baustelle/sanierungsplan?id=${b.id}&ansicht=1`} onClick={() => speichern(false)}>Vorschau / PDF</Link>
        <button className="btn p" disabled={fehlt.length > 0} onClick={() => speichern(true)}>Erstellen und unterschreiben</button>
      </div>
    </main>
  );
}

function Vorlagen({ werte, onWahl }: { werte: string[]; onWahl: (t: string) => void }) {
  return <div className="row" style={{ marginTop: -6 }}>{werte.map((w) => <button key={w} type="button" className="chipwahl notiz" onClick={() => onWahl(w)}>{w.length > 48 ? `${w.slice(0, 46)}…` : w}</button>)}</div>;
}

export default function SanierungsplanPage() {
  return <Suspense fallback={<main className="seite"><p className="mut">Wird geladen …</p></main>}><SanierungsplanInhalt /></Suspense>;
}
