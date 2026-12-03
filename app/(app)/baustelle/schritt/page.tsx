"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ausbildungGueltig, baustellenMappe, checklisteOk, NOTFALL_FELDER, SCHNITTSTELLEN, datumText, geraeteProbleme, instruiert, instruktionsCode, maengelAusCheckliste, sanierungEndeSperren,
  schrittById, schrittErledigt, tagVon, teamIds, uhrzeit, type LuftbilanzWerte, type Schritt,
} from "../../../lib/v2/ablauf";
import { CHECKLISTEN, type ChecklistenCode } from "../../../lib/v2/checklisten";
import { dateiSpeichern, dateiUrl } from "../../../lib/v2/dateien";
import { baustelleAendern, useDaten } from "../../../lib/v2/store";
import type { Baustelle, Checkliste, DateiRef, Kontakt, Stammdaten } from "../../../lib/v2/typen";
import ChecklisteEditor from "../../../components/v2/Checkliste";
import { DateiFeld, DateiLink, DateiListe } from "../../../components/v2/Dateien";
import LuftbilanzRechner from "../../../components/v2/Luftbilanz";
import ZonenEditor from "../../../components/v2/ZonenEditor";
import { Zone3DAnsicht } from "../../../components/v2/Zone3D";
import { herunterladen, zonenplanPdf } from "../../../lib/v2/zonenplanPdf";
import { leererPlan, type Zonenplan } from "../../../lib/v2/zonenplan";
import Unterschrift, { type UnterschriftRef } from "../../../components/v2/Unterschrift";
import { useJetzt } from "../../../components/v2/hooks";

type Ctx = { b: Baustelle; stamm: Stammdaten; name: string; admin: boolean; zurueck: () => void };

function SchrittPageInhalt() {
  const sp = useSearchParams();
  const id = sp.get("id") || "";
  const teil = [sp.get("s") || "", sp.get("w") || ""];
  const { baustellen, stamm, benutzer } = useDaten();
  const router = useRouter();
  const jetzt = useJetzt();
  const b = baustellen.find((x) => x.id === id);
  if (!b || !benutzer) return <main className="seite"><Link className="zurueck" href="/">‹ Baustellen</Link><h1>Nicht gefunden</h1></main>;
  const ctx: Ctx = { b, stamm, name: benutzer.name, admin: benutzer.rolle === "admin", zurueck: () => router.push(`/baustelle?id=${b.id}`) };
  const [art, mid] = teil;
  const s = schrittById(art);
  let titel = s?.titel || "", inhalt: React.ReactNode = null;
  const heute = tagVon(jetzt);

  if (art === "tagescheck") {
    titel = `Tagescheck ${datumText(heute)}`;
    inhalt = <CL ctx={ctx} code="TC" wert={b.tage[heute]?.tagescheck} speichern={(x, cl) => { x.tage[heute] = { ...x.tage[heute], tagescheck: cl }; }} />;
  } else if (art === "psa" && mid) {
    titel = `PSA-Kontrolle ${stamm.mitarbeiter[mid]?.name || ""}`;
    inhalt = <CL ctx={ctx} code="PSA" wert={b.psa[heute]?.[mid]} quelle={`PSA ${stamm.mitarbeiter[mid]?.name}`} speichern={(x, cl) => { x.psa[heute] = { ...x.psa[heute], [mid]: cl }; }} />;
  } else if (art === "instruktion" && mid) {
    const code = instruktionsCode(stamm, mid);
    titel = `${CHECKLISTEN[code].name} · ${stamm.mitarbeiter[mid]?.name}`;
    inhalt = <CL ctx={ctx} code={code} wert={b.instruktionen[mid]?.checkliste} nameLabel="Instruiert durch" weiter={`/baustelle/schritt?id=${b.id}&s=unterschrift&w=${mid}`} speichern={(x, cl) => { x.instruktionen[mid] = { ...x.instruktionen[mid], checkliste: cl }; }} />;
  } else if (art === "unterschrift" && mid) {
    titel = `Bestätigung ${stamm.mitarbeiter[mid]?.name || ""}`;
    inhalt = <MitarbeiterUnterschrift ctx={ctx} mid={mid} />;
  } else if (art === "zonenplan" && mid === "zeichnen") {
    titel = "Zonenplan zeichnen";
    inhalt = <ZonenEditor baustelleId={b.id} start={(b.schritte.zonenplan?.werte?.plan as Zonenplan | undefined) || leererPlan()} luftbilanz={b.schritte.luftbilanz?.werte as LuftbilanzWerte | undefined}
      onSpeichern={async (plan, bild, bild3D) => {
        const zeit = `${heute}_${uhrzeit(Date.now()).replace(":", "")}`;
        const r = await dateiSpeichern(bild, b.id, `Zonenplan_${zeit}.png`);
        const r3 = bild3D ? await dateiSpeichern(bild3D, b.id, `Zonenplan_3D_${zeit}.png`) : null;
        baustelleAendern(b.id, `Zonenplan gezeichnet und gespeichert (${r.name}${r3 ? ", mit 3D-Ansicht" : ""})`, (x) => {
          x.schritte.zonenplan = { ...x.schritte.zonenplan, werte: { ...x.schritte.zonenplan?.werte, plan }, dateien: [...(x.schritte.zonenplan?.dateien || []), r, ...(r3 ? [r3] : [])], erledigt: { name: benutzer.name, zeit: Date.now() } };
        });
      }}
      onBild3D={async (bild) => {
        const r = await dateiSpeichern(bild, b.id, `Zonenplan_3D_${heute}_${uhrzeit(Date.now()).replace(":", "")}.png`);
        baustelleAendern(b.id, `3D-Ansicht der Zone abgelegt (${r.name})`, (x) => { x.schritte.zonenplan = { ...x.schritte.zonenplan, dateien: [...(x.schritte.zonenplan?.dateien || []), r] }; });
      }}
      onPdf={async (plan, bild, bild3D) => herunterladen(await zonenplanPdf(b, plan, bild, bild3D, stamm.firma?.name || "B&B Schadstoffsanierung", b.schritte.luftbilanz?.werte as LuftbilanzWerte | undefined), `Zonenplan_${b.nr || b.name}.pdf`.replace(/[^A-Za-z0-9._-]+/g, "_"))}
      onLuftbilanz={(w) => baustelleAendern(b.id, "Räume, Schleusen, Klappen und UHG aus dem Zonenplan in die Luftbilanz übernommen", (x) => {
        x.schritte.luftbilanz = { werte: w as Record<string, unknown> };
      })} />;
  } else if (s) {
    inhalt = <SchrittInhalt ctx={ctx} s={s} />;
  }
  return (
    <main className={`seite${mid === "zeichnen" ? "" : " schmal"}`}>
      <Link className="zurueck" href={`/baustelle?id=${b.id}`}>‹ {b.name}</Link>
      <h1>{titel || "Unbekannter Schritt"}</h1>
      {s && <p className="sub">{s.hilfe}</p>}
      <div style={{ marginTop: 12 }}>{inhalt}</div>
    </main>
  );
}

/** Checkliste speichern: Mängel aus Nein-Antworten anlegen, Protokolleintrag schreiben */
function CL({ ctx, code, wert, speichern, nameLabel, zeichnen, quelle, weiter }: { ctx: Ctx; code: ChecklistenCode; wert?: Checkliste; speichern: (b: Baustelle, cl: Checkliste) => void; nameLabel?: string; zeichnen?: boolean; quelle?: string; weiter?: string }) {
  const router = useRouter();
  return (
    <ChecklisteEditor code={code} wert={wert} baustelleId={ctx.b.id} standardName={ctx.name} nameLabel={nameLabel} zeichnen={zeichnen} onSpeichern={(cl, korrektur) => {
      const neu = maengelAusCheckliste(cl, code, ctx.name, Date.now(), quelle);
      const fertig = { ...cl, mk: { ...cl.mk, ...Object.fromEntries(neu.map((n) => [n.key, true as const])) } };
      const vorher = wert?.unterschrift ? ` (ersetzt Unterschrift ${wert.unterschrift.name}, ${datumText(tagVon(wert.unterschrift.zeit))} ${uhrzeit(wert.unterschrift.zeit)})` : "";
      baustelleAendern(ctx.b.id, `${CHECKLISTEN[code].name} ${korrektur ? "korrigiert und neu " : ""}unterschrieben von ${cl.unterschrift!.name}${vorher}${neu.length ? ` – ${neu.length} Mängel erfasst` : ""}`, (x) => {
        speichern(x, fertig);
        neu.forEach((n) => { x.maengel[crypto.randomUUID()] = n.mangel; });
      });
      if (weiter && checklisteOk(fertig, code)) router.push(weiter); else ctx.zurueck();
    }} />
  );
}

function SchrittInhalt({ ctx, s }: { ctx: Ctx; s: Schritt }) {
  const { b, stamm, name, admin } = ctx;
  const jetzt = useJetzt(), heute = tagVon(jetzt), d = b.schritte[s.id] || {};
  const erledigt = d.erledigt;
  const signatur = erledigt ? <p className="okt">Erledigt: {erledigt.name}, {datumText(tagVon(erledigt.zeit))} {uhrzeit(erledigt.zeit)}</p> : null;
  const setzeSchritt = (text: string, f: (x: Baustelle) => void) => baustelleAendern(b.id, text, f);

  switch (s.art) {
    case "checkliste":
      return <CL ctx={ctx} code={s.code!} wert={b.checklisten[s.code!]} zeichnen={s.code === "AS3"} nameLabel={s.code === "AS3" ? "Fachbauleitung (Name)" : undefined} speichern={(x, cl) => { x.checklisten[s.code!] = cl; }} />;

    case "sanierungsplan": {
      const sig = d.werte?.sanplanSigniert as { version: number; erstellt?: { name: string; zeit: number } } | undefined;
      return (
        <div className="stack">
          <section className="karte stack">
            <h2>In der App erstellen</h2>
            <p className="mut">Nach eurer Vorlage 5_2. Objekt, Team, Kontakte, Zonenplan, Luftbilanz und Notfallkonzept werden übernommen, der Rest wird angeklickt.</p>
            {sig?.erstellt && <p className="okt">Version {sig.version} unterschrieben von {sig.erstellt.name}, {datumText(tagVon(sig.erstellt.zeit))} {uhrzeit(sig.erstellt.zeit)}</p>}
            {Boolean(d.werte?.sanplan) && !sig && <p className="warn">Entwurf vorhanden, noch nicht unterschrieben.</p>}
            <div className="row">
              <Link className="btn p" href={`/baustelle/sanierungsplan?id=${b.id}`}>{d.werte?.sanplan ? "Sanierungsplan bearbeiten" : "Sanierungsplan erstellen"}</Link>
              {sig && <Link className="btn" href={`/baustelle/sanierungsplan?id=${b.id}&ansicht=1`}>Vorschau / PDF</Link>}
            </div>
          </section>
          <section className="karte">
            <h2>Oder fertiges PDF ablegen</h2>
            <DateiListe dateien={d.dateien} />
            <div style={{ marginTop: 12 }}><DateiFeld baustelleId={b.id} label="PDF hochladen" onNeu={(r) => setzeSchritt(`${s.titel}: ${r.name} abgelegt`, (x) => { x.schritte[s.id] = { ...x.schritte[s.id], dateien: [...(x.schritte[s.id]?.dateien || []), r], erledigt: { name, zeit: Date.now() } }; })} /></div>
          </section>
        </div>
      );
    }

    case "datei":
      return (
        <section className="karte">
          {s.id === "zonenplan" ? <ZonenplanDateien dateien={d.dateien || []} /> : <DateiListe dateien={d.dateien} />}
          {!d.dateien?.length && <p className="mut">Noch keine Datei abgelegt.</p>}
          {s.id === "zonenplan" && <div className="row" style={{ marginTop: 12 }}>
            <Link className="btn p" href={`/baustelle/schritt?id=${b.id}&s=zonenplan&w=zeichnen`}>{d.werte?.plan ? "✏️ Zonenplan bearbeiten" : "✏️ Zonenplan zeichnen"}</Link>
            {Boolean(d.werte?.plan) && <PdfAusGespeichert b={b} firma={stamm.firma?.name || "B&B Schadstoffsanierung"} />}
          </div>}
          {s.id === "zonenplan" && !d.werte?.plan && <p className="mut">Zone, 4-Kammer-Schleuse, Materialschleuse, UHG, Klappen, Wasser und Notfall direkt einzeichnen. Oder einen fertigen Plan hochladen.</p>}
          {s.id === "zonenplan" && Boolean(d.werte?.plan) && <div style={{ marginTop: 12 }}><h3>3D-Ansicht</h3><Zone3DAnsicht plan={d.werte!.plan as Zonenplan} /></div>}
          <div style={{ marginTop: 12 }}><DateiFeld baustelleId={b.id} label="PDF oder Foto hochladen" onNeu={(r) => setzeSchritt(`${s.titel}: ${r.name} abgelegt`, (x) => { x.schritte[s.id] = { ...x.schritte[s.id], dateien: [...(x.schritte[s.id]?.dateien || []), r], erledigt: { name, zeit: Date.now() } }; })} /></div>
        </section>
      );

    case "luftbilanz":
      return <>
        {signatur}
        <LuftbilanzRechner start={d.werte as LuftbilanzWerte} zonenplan={<><DateiListe dateien={b.schritte.zonenplan?.dateien} /><Link className="lnk" href={`/baustelle/schritt?id=${b.id}&s=zonenplan`}>Zonenplan ablegen</Link></>} onSpeichern={(w) => {
          setzeSchritt("Luftbilanz gerechnet und abgeschlossen", (x) => { x.schritte.luftbilanz = { werte: w as Record<string, unknown>, erledigt: { name, zeit: Date.now() } }; });
          ctx.zurueck();
        }} />
      </>;

    case "suva": return <Suva ctx={ctx} />;
    case "schnittstellen": return <Schnittstellen ctx={ctx} />;
    case "uebergabe": return <Uebergabe ctx={ctx} />;
    case "notfallkonzept": return <Notfallkonzept ctx={ctx} />;

    case "team": {
      const t = b.team;
      return (
        <section className="karte">
          {!admin && <p className="warn">Das Team teilt die Projektleitung zu.</p>}
          {Object.values(stamm.mitarbeiter).filter((m) => m.aktiv).map((m) => {
            const gueltig = ausbildungGueltig(stamm, m.id, heute);
            return (
              <label className="zeile" key={m.id} style={{ cursor: admin ? "pointer" : "default" }}>
                <input className="box" type="checkbox" disabled={!admin} checked={Boolean(t[m.id])} onChange={(e) => setzeSchritt(`${m.name} ${e.target.checked ? "ins Team aufgenommen" : "aus dem Team entfernt"}`, (x) => { if (e.target.checked) x.team[m.id] = true; else delete x.team[m.id]; })} />
                <div><b>{m.name}</b><small>{m.rolle}{m.neu ? " · neu, braucht Erstinstruktion AS7" : ""} · <span className={gueltig ? "" : "warn"}>Ausbildung {m.ausbildungBis ? `bis ${datumText(m.ausbildungBis)}` : "nicht erfasst"}</span>{!m.vorsorge ? " · Vorsorge nicht gemeldet" : ""}</small></div>
              </label>
            );
          })}
          {schrittErledigt(b, stamm, s, heute) ? <p className="okt">Team vollständig.</p> : <p className="mut">Mindestens ein Vorarbeiter und ein weiterer Mitarbeiter, alle mit gültiger Ausbildung.</p>}
        </section>
      );
    }

    case "instruktion":
      return (
        <section className="karte">
          <p className="sub">Der Vorarbeiter führt die Instruktion durch (AS5, bei neuen Mitarbeitenden AS7). Danach unterschreibt der Mitarbeiter direkt auf diesem Gerät.</p>
          {teamIds(b).map((mid) => {
            const i = b.instruktionen[mid], code = instruktionsCode(stamm, mid), clOk = checklisteOk(i?.checkliste, code), ok = instruiert(b, stamm, mid);
            return (
              <div className="zeile" key={mid}>
                <span className={`ic ${ok ? "d" : "n"}`}>{ok ? "✓" : ""}</span>
                <div><b>{stamm.mitarbeiter[mid]?.name}</b><small>{code} · {ok ? `unterschrieben am ${datumText(tagVon(i!.mitarbeiterUnterschrift!.zeit))}` : clOk ? "Instruktion erledigt, Unterschrift fehlt" : "noch nicht instruiert"}</small></div>
                <div className="row">
                  {!clOk && <Link className="btn p" href={`/baustelle/schritt?id=${b.id}&s=instruktion&w=${mid}`}>Instruieren</Link>}
                  {clOk && !ok && <Link className="btn p" href={`/baustelle/schritt?id=${b.id}&s=unterschrift&w=${mid}`}>Unterschrift</Link>}
                  {ok && <Link className="btn" href={`/baustelle/schritt?id=${b.id}&s=instruktion&w=${mid}`}>Ansehen</Link>}
                </div>
              </div>
            );
          })}
          {!teamIds(b).length && <p className="mut">Zuerst das Team zuteilen.</p>}
        </section>
      );

    case "geraete": {
      const p = geraeteProbleme(b, stamm, heute);
      return (
        <section className="karte">
          {Object.values(stamm.geraete).map((g) => {
            const abgelaufen = !g.revisionBis || g.revisionBis < heute;
            return (
              <label className="zeile" key={g.id} style={{ cursor: "pointer" }}>
                <input className="box" type="checkbox" checked={Boolean(b.geraete[g.id])} onChange={(e) => setzeSchritt(`${g.name} ${g.nr} ${e.target.checked ? "zugeteilt" : "entfernt"}`, (x) => { if (e.target.checked) x.geraete[g.id] = true; else delete x.geraete[g.id]; })} />
                <div><b>{g.name} {g.nr}</b><small>{g.typ}{g.leistung ? ` · ${g.leistung} m³/h` : ""} · <span className={abgelaufen ? "warn" : ""}>Revision {g.revisionBis ? `bis ${datumText(g.revisionBis)}` : "nicht erfasst"}</span></small></div>
              </label>
            );
          })}
          {!Object.keys(stamm.geraete).length && <p className="mut">Noch keine Geräte in den Stammdaten.</p>}
          {p.length ? <ul className="warn">{p.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="okt">Geräte vollständig und geprüft.</p>}
        </section>
      );
    }

    case "bestaetigung": return <Bestaetigung ctx={ctx} s={s} />;

    case "ende": {
      const r = sanierungEndeSperren(b, jetzt);
      return (
        <section className="karte">
          {signatur}
          {r.length ? <ul className="warn">{r.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="okt">Alle Tage abgeschlossen, keine offenen Mängel.</p>}
          {!erledigt && <button className="btn p" disabled={r.length > 0} onClick={() => { setzeSchritt("Sanierung beendet", (x) => { x.schritte.ende = { erledigt: { name, zeit: Date.now() } }; }); ctx.zurueck(); }}>Sanierung beenden</button>}
        </section>
      );
    }

    case "freimessung": return <Freimessung ctx={ctx} />;
    case "belege": return <Belege ctx={ctx} />;
    default: return <p className="mut">Dieser Schritt wird auf der Baustellenseite unter «Heute» erledigt.</p>;
  }
}

function Suva({ ctx }: { ctx: Ctx }) {
  const { b, name } = ctx, d = b.schritte.suva;
  const [datum, setDatum] = useState(String(d?.werte?.datum || "")), [ref, setRef] = useState(String(d?.werte?.referenz || ""));
  const tage = datum && b.start ? Math.round((Date.parse(b.start) - Date.parse(datum)) / 86400000) : null;
  return (
    <section className="karte stack">
      {d?.erledigt && <p className="okt">Erfasst von {d.erledigt.name}, {datumText(tagVon(d.erledigt.zeit))}</p>}
      <div className="felder">
        <label className="feld">Gemeldet am<input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} /></label>
        <label className="feld">Referenz / Meldungsnummer<input type="text" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
      </div>
      {tage !== null && <p className="mut">{tage} Tage vor Arbeitsbeginn ({datumText(b.start)}). Meldefrist der Suva beachten.</p>}
      <div className="row"><DateiListe dateien={d?.dateien} /><DateiFeld baustelleId={b.id} label="Kopie der Meldung" onNeu={(r) => baustelleAendern(b.id, `Suva-Meldung: ${r.name} abgelegt`, (x) => { x.schritte.suva = { ...x.schritte.suva, dateien: [...(x.schritte.suva?.dateien || []), r] }; })} /></div>
      <button className="btn p" disabled={!datum} onClick={() => { baustelleAendern(b.id, `Suva-Meldung vom ${datumText(datum)} erfasst`, (x) => { x.schritte.suva = { ...x.schritte.suva, werte: { datum, referenz: ref }, erledigt: { name, zeit: Date.now() } }; }); ctx.zurueck(); }}>Speichern</button>
    </section>
  );
}

/** Zonenplan: aktuelle Version gross, frühere Versionen zugeklappt (bleiben für die Nachvollziehbarkeit erhalten) */
function ZonenplanDateien({ dateien }: { dateien: DateiRef[] }) {
  const erzeugt = dateien.filter((x) => x.name.startsWith("Zonenplan_") && x.typ.startsWith("image/"));
  const hochgeladen = dateien.filter((x) => !erzeugt.includes(x));
  const plan = erzeugt.filter((x) => !x.name.includes("_3D_")).at(-1), plan3 = erzeugt.filter((x) => x.name.includes("_3D_")).at(-1);
  const frueher = erzeugt.filter((x) => x !== plan && x !== plan3).reverse();
  const stand = plan?.name.match(/(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})/);
  return (
    <div className="stack">
      {plan && <>
        <h3 style={{ margin: 0 }}>Aktueller Zonenplan{stand ? <span className="mut" style={{ fontWeight: 400 }}> · gespeichert {Number(stand[3])}.{Number(stand[2])}.{stand[1]} {stand[4]}:{stand[5]}</span> : null}</h3>
        <div className="plan-paar">
          <span className="plan-bild"><DateiLink r={plan} gross /></span>
          {plan3 && <span className="plan-bild"><DateiLink r={plan3} gross /></span>}
        </div>
      </>}
      {hochgeladen.length > 0 && <><h3 style={{ margin: 0 }}>Hochgeladene Pläne</h3><DateiListe dateien={hochgeladen} /></>}
      {frueher.length > 0 && (
        <details>
          <summary className="mut">Frühere Versionen ({frueher.length} Bilder) – bleiben zur Nachvollziehbarkeit gespeichert</summary>
          <div style={{ marginTop: 8 }}><DateiListe dateien={frueher} /></div>
        </details>
      )}
    </div>
  );
}

/** Zonenplan-PDF aus den zuletzt gespeicherten Bildern */
function PdfAusGespeichert({ b, firma }: { b: Baustelle; firma: string }) {
  const [laedt, setLaedt] = useState(false);
  const bilder = b.schritte.zonenplan?.dateien?.filter((x) => x.typ.startsWith("image/")) || [];
  const plan2 = bilder.filter((x) => !x.name.includes("_3D_")).at(-1), plan3 = bilder.filter((x) => x.name.includes("_3D_")).at(-1);
  if (!plan2) return null;
  const holen = async (r: DateiRef) => { const u = await dateiUrl(r); return u ? await (await fetch(u)).blob() : null; };
  return (
    <>
      <button className="btn dk" disabled={laedt} onClick={async () => {
        setLaedt(true);
        try {
          const a = await holen(plan2), c = plan3 ? await holen(plan3) : null;
          if (a) herunterladen(await zonenplanPdf(b, b.schritte.zonenplan!.werte!.plan as Zonenplan, a, c, firma, b.schritte.luftbilanz?.werte as LuftbilanzWerte | undefined), `Zonenplan_${b.nr || b.name}.pdf`.replace(/[^A-Za-z0-9._-]+/g, "_"));
        } finally { setLaedt(false); }
      }}>{laedt ? "PDF wird erstellt …" : "⬇ Als PDF herunterladen (Plan + 3D)"}</button>
    </>
  );
}

/** Büro übergibt die vorbereitete Baustelle an den Vorarbeiter */
function Uebergabe({ ctx }: { ctx: Ctx }) {
  const { b, stamm, name, admin } = ctx, d = b.schritte.uebergabe;
  const heute = tagVon(useJetzt());
  const [notiz, setNotiz] = useState(String(d?.werte?.notiz || ""));
  const mappe = baustellenMappe(b);
  const vorher = [schrittById("team")!, schrittById("geraete")!].filter((x) => !schrittErledigt(b, stamm, x, heute));
  const offen = [...mappe.filter((x) => !x.ok).map((x) => x.titel), ...vorher.map((x) => x.titel)];
  const va = teamIds(b).map((m) => stamm.mitarbeiter[m]).find((m) => m?.rolle === "Vorarbeiter");
  return (
    <section className="karte stack">
      {d?.erledigt && <p className="okt">Übergeben von {d.erledigt.name}, {datumText(tagVon(d.erledigt.zeit))} {uhrzeit(d.erledigt.zeit)}</p>}
      <p className="mut" style={{ margin: 0 }}>Das bekommt {va ? va.name : "der Vorarbeiter"} auf der Baustelle in der Mappe:</p>
      <div className="mappe-liste">
        {mappe.map((x) => <div key={x.key} className={`mappe-eintrag ${x.ok ? "" : "fehlt"}`}><span>{x.ok ? "✓" : "○"}</span><b>{x.titel}</b></div>)}
      </div>
      <p className="mut" style={{ margin: 0 }}>Auf der Baustelle erledigt der Vorarbeiter danach nur noch: Instruktion, PSA, Zonenaufbau, Rauchtest, Grünes Licht und den täglichen Betrieb.</p>
      <label className="feld">Notiz an den Vorarbeiter (Schlüssel, Zugang, Besonderheiten)<textarea value={notiz} disabled={!admin} onChange={(e) => setNotiz(e.target.value)} placeholder="z. B. Schlüssel beim Hauswart, Mulde kommt am Montag, Strom im Keller" /></label>
      {offen.length > 0 && <p className="warn" style={{ margin: 0 }}>Noch offen: {offen.join(", ")}</p>}
      {!admin && <p className="mut">Die Übergabe macht die Projektleitung.</p>}
      {admin && <button className="btn p" disabled={offen.length > 0} onClick={() => {
        baustelleAendern(b.id, `Baustelle an ${va?.name || "den Vorarbeiter"} übergeben${notiz.trim() ? ` – Notiz: ${notiz.trim()}` : ""}`, (x) => {
          x.schritte.uebergabe = { werte: { notiz: notiz.trim() }, erledigt: { name, zeit: Date.now() } };
        });
        ctx.zurueck();
      }}>{d?.erledigt ? "Erneut übergeben (Notiz aktualisieren)" : "An die Baustelle übergeben"}</button>}
    </section>
  );
}

/** Projektakte: alle Beteiligten mit Telefon. Vorarbeiter und Projektleitung dürfen ergänzen. */
function Schnittstellen({ ctx }: { ctx: Ctx }) {
  const { b, name } = ctx, d = b.schritte.schnittstellen;
  const [k, setK] = useState<Record<string, Kontakt>>(() => {
    const alt = structuredClone(b.kontakte || {});
    const hat = (r: string) => Object.values(alt).some((x) => x.rolle === r);
    SCHNITTSTELLEN.forEach((r) => { if (!hat(r.rolle)) alt[crypto.randomUUID()] = { rolle: r.rolle, name: r.rolle === "Bauherrschaft" ? b.bauherr : r.rolle === "Fachbauleitung Schadstoffe" ? b.fachbauleitung : undefined }; });
    return alt;
  });
  const [fehler, setFehler] = useState("");
  const setze = (id: string, feld: keyof Kontakt, v: string) => setK((a) => ({ ...a, [id]: { ...a[id], [feld]: v } }));
  const reihenfolge = (x: Kontakt) => { const i = SCHNITTSTELLEN.findIndex((r) => r.rolle === x.rolle); return i < 0 ? 99 : i; };
  const liste = Object.entries(k).sort(([, x], [, y]) => reihenfolge(x) - reihenfolge(y));
  const ausgefuellt = (x: Kontakt) => Boolean((x.name?.trim() || x.firma?.trim()) && x.telefon?.trim());
  const fehlen = SCHNITTSTELLEN.filter((r) => r.pflicht && !Object.values(k).some((x) => x.rolle === r.rolle && ausgefuellt(x))).map((r) => r.rolle);

  function speichern() {
    setFehler("");
    const sauber = Object.fromEntries(Object.entries(k).filter(([, x]) => x.name?.trim() || x.firma?.trim() || x.telefon?.trim() || x.email?.trim())
      .map(([id, x]) => [id, Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === "string" && v.trim()).map(([f, v]) => [f, (v as string).trim()])) as Kontakt]));
    baustelleAendern(b.id, `Schnittstellen gespeichert (${Object.keys(sauber).length} Kontakte)${fehlen.length ? ` – noch offen: ${fehlen.join(", ")}` : ""}`, (x) => {
      x.kontakte = sauber;
      if (!fehlen.length) x.schritte.schnittstellen = { ...x.schritte.schnittstellen, erledigt: { name, zeit: Date.now() } };
    });
    if (fehlen.length) setFehler(`Gespeichert. Für den Abschluss fehlen noch Name und Telefon: ${fehlen.join(", ")}.`); else ctx.zurueck();
  }

  return (
    <div className="stack">
      {d?.erledigt && <p className="okt">Bestätigt von {d.erledigt.name}, {datumText(tagVon(d.erledigt.zeit))} {uhrzeit(d.erledigt.zeit)}</p>}
      {liste.map(([id, x]) => {
        const vorlage = SCHNITTSTELLEN.find((r) => r.rolle === x.rolle);
        return (
          <section className="karte" key={id}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              {vorlage ? <h3 style={{ margin: 0 }}>{x.rolle}{vorlage.pflicht && <span className="tag r" style={{ marginLeft: 8 }}>Pflicht</span>}</h3>
                : <input type="text" aria-label="Rolle" value={x.rolle} onChange={(e) => setze(id, "rolle", e.target.value)} placeholder="Rolle, z. B. Maler" style={{ maxWidth: 260 }} />}
              {!vorlage?.pflicht && <button className="btn" onClick={() => setK((a) => { const n = { ...a }; delete n[id]; return n; })}>Entfernen</button>}
            </div>
            {vorlage?.hilfe && <p className="mut" style={{ margin: "4px 0 0" }}>{vorlage.hilfe}</p>}
            <div className="felder" style={{ marginTop: 10 }}>
              <label className="feld">Firma<input type="text" value={x.firma || ""} onChange={(e) => setze(id, "firma", e.target.value)} /></label>
              <label className="feld">Ansprechperson<input type="text" value={x.name || ""} onChange={(e) => setze(id, "name", e.target.value)} /></label>
              <label className="feld">Telefon<input type="tel" value={x.telefon || ""} onChange={(e) => setze(id, "telefon", e.target.value)} /></label>
              <label className="feld">E-Mail<input type="text" inputMode="email" value={x.email || ""} onChange={(e) => setze(id, "email", e.target.value)} /></label>
            </div>
            <label className="feld" style={{ marginTop: 10 }}>Notiz (Erreichbarkeit, Zuständigkeit)<input type="text" value={x.notiz || ""} onChange={(e) => setze(id, "notiz", e.target.value)} /></label>
          </section>
        );
      })}
      <div className="fuss">
        <button className="btn" onClick={() => setK((a) => ({ ...a, [crypto.randomUUID()]: { rolle: "" } }))}>+ Weitere Schnittstelle</button>
        <button className="btn p" onClick={speichern}>{fehlen.length ? "Speichern" : "Speichern und bestätigen"}</button>
        {fehler && <p className="warn" style={{ flex: "1 1 100%", margin: 0 }}>{fehler}</p>}
      </div>
    </div>
  );
}

function Notfallkonzept({ ctx }: { ctx: Ctx }) {
  const { b, name } = ctx, d = b.schritte.notfallkonzept;
  const [w, setW] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(NOTFALL_FELDER.filter((f) => f.vorgabe).map((f) => [f.k, f.vorgabe!])), ...b.notfallkonzept }));
  const [fehler, setFehler] = useState("");
  const fehlen = NOTFALL_FELDER.filter((f) => f.pflicht && !w[f.k]?.trim()).map((f) => f.label);
  function speichern() {
    const sauber = Object.fromEntries(Object.entries(w).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
    baustelleAendern(b.id, `Notfallkonzept gespeichert${fehlen.length ? ` – noch offen: ${fehlen.join(", ")}` : " und bestätigt"}`, (x) => {
      x.notfallkonzept = sauber;
      if (!fehlen.length) x.schritte.notfallkonzept = { ...x.schritte.notfallkonzept, erledigt: { name, zeit: Date.now() } };
    });
    if (fehlen.length) setFehler(`Gespeichert. Für den Abschluss fehlt noch: ${fehlen.join(", ")}.`); else ctx.zurueck();
  }
  return (
    <div className="stack">
      {d?.erledigt && <p className="okt">Bestätigt von {d.erledigt.name}, {datumText(tagVon(d.erledigt.zeit))} {uhrzeit(d.erledigt.zeit)}</p>}
      <section className="karte stack">
        {NOTFALL_FELDER.map((f) => (
          <label className="feld" key={f.k}>{f.label}{f.pflicht ? " *" : ""}
            {f.lang ? <textarea value={w[f.k] || ""} onChange={(e) => setW((a) => ({ ...a, [f.k]: e.target.value }))} style={f.k === "ablauf" ? { minHeight: 150 } : undefined} />
              : <input type="text" value={w[f.k] || ""} onChange={(e) => setW((a) => ({ ...a, [f.k]: e.target.value }))} />}
          </label>
        ))}
      </section>
      <section className="karte">
        <h3 style={{ marginTop: 0 }}>Rettungsplan / Fluchtwegplan</h3>
        <p className="mut">Optional: Plan mit eingezeichneten Fluchtwegen, Sammelplatz und Standort Erste Hilfe.</p>
        <div className="row"><DateiListe dateien={d?.dateien} /><DateiFeld baustelleId={b.id} label="PDF oder Foto" onNeu={(r) => baustelleAendern(b.id, `Notfallkonzept: ${r.name} abgelegt`, (x) => { x.schritte.notfallkonzept = { ...x.schritte.notfallkonzept, dateien: [...(x.schritte.notfallkonzept?.dateien || []), r] }; })} /></div>
      </section>
      <div className="fuss">
        <span className="mut" style={{ flex: "1 1 auto" }}>Notrufnummern 144, 118, 117 und 1414 sind automatisch enthalten.</span>
        <button className="btn p" onClick={speichern}>{fehlen.length ? "Speichern" : "Speichern und bestätigen"}</button>
        {fehler && <p className="warn" style={{ flex: "1 1 100%", margin: 0 }}>{fehler}</p>}
      </div>
    </div>
  );
}

function Bestaetigung({ ctx, s }: { ctx: Ctx; s: Schritt }) {
  const { b, name } = ctx, d = b.schritte[s.id] || {};
  const [n, setN] = useState(name);
  return (
    <section className="karte stack">
      {d.erledigt && <p className="okt">Bestätigt von {d.erledigt.name}, {datumText(tagVon(d.erledigt.zeit))} {uhrzeit(d.erledigt.zeit)}</p>}
      <div className="row"><DateiListe dateien={d.dateien} /><DateiFeld baustelleId={b.id} kamera label="Foto als Nachweis" accept="image/*" onNeu={(r) => baustelleAendern(b.id, `${s.titel}: Foto abgelegt`, (x) => { x.schritte[s.id] = { ...x.schritte[s.id], dateien: [...(x.schritte[s.id]?.dateien || []), r] }; })} /></div>
      {!d.erledigt && <>
        <label className="feld">Bestätigt von<input type="text" value={n} onChange={(e) => setN(e.target.value)} /></label>
        <button className="btn p" disabled={!n.trim()} onClick={() => { baustelleAendern(b.id, `${s.titel} – bestätigt von ${n.trim()}`, (x) => { x.schritte[s.id] = { ...x.schritte[s.id], erledigt: { name: n.trim(), zeit: Date.now() } }; }); ctx.zurueck(); }}>Bestätigen</button>
      </>}
    </section>
  );
}

function Freimessung({ ctx }: { ctx: Ctx }) {
  const { b, name } = ctx, d = b.schritte.freimessung || {};
  const [wert, setWert] = useState(String(d.werte?.resultat || ""));
  const speichern = (konform: boolean) => {
    baustelleAendern(b.id, `Zonenfreimessung ${konform ? "konform" : "NICHT konform"} (${wert} LAF/m³)`, (x) => {
      x.schritte.freimessung = { ...x.schritte.freimessung, werte: { resultat: wert, konform }, erledigt: { name, zeit: Date.now() } };
      if (!konform) {
        x.maengel[crypto.randomUUID()] = { text: `Freimessung nicht konform (${wert} LAF/m³): Nachreinigung und Nachmessung`, quelle: "Freimessung", kritisch: false, offen: true, erfasst: { name, zeit: Date.now() } };
        delete x.checklisten.AS10; delete x.checklisten.AS3;
      }
    });
    ctx.zurueck();
  };
  return (
    <section className="karte stack">
      {d.erledigt && <p className={d.werte?.konform ? "okt" : "warn"}>{d.werte?.konform ? "Konform" : "Nicht konform"} – {d.erledigt.name}, {datumText(tagVon(d.erledigt.zeit))}</p>}
      <label className="feld">Resultat Labor (LAF/m³)<input type="text" inputMode="decimal" value={wert} onChange={(e) => setWert(e.target.value)} /></label>
      <div className="row"><DateiListe dateien={d.dateien} /><DateiFeld baustelleId={b.id} label="Laborbericht" onNeu={(r) => baustelleAendern(b.id, `Laborbericht ${r.name} abgelegt`, (x) => { x.schritte.freimessung = { ...x.schritte.freimessung, dateien: [...(x.schritte.freimessung?.dateien || []), r] }; })} /></div>
      <div className="row">
        <button className="btn p" disabled={!wert || !d.dateien?.length} onClick={() => speichern(true)}>Zone konform – Rückbau frei</button>
        <button className="btn rot" disabled={!wert} onClick={() => speichern(false)}>Nicht konform</button>
      </div>
      <p className="mut">«Nicht konform» setzt die Kontrollen AS10 und AS3 zurück und erfasst einen Mangel.</p>
    </section>
  );
}

function Belege({ ctx }: { ctx: Ctx }) {
  const { b, name } = ctx, d = b.schritte.belege;
  const [f, setF] = useState(() => ({ nr: "", kg: "", art: "Asbesthaltige Abfälle", datum: tagVon(Date.now()) }));
  const [datei, setDatei] = useState<DateiRef | undefined>();
  const liste = Object.entries(b.belege).sort((x, y) => x[1].datum.localeCompare(y[1].datum));
  const total = liste.reduce((s, [, x]) => s + x.kg, 0);
  return (
    <section className="karte stack">
      {d?.erledigt && <p className="okt">Vollständig bestätigt von {d.erledigt.name}, {datumText(tagVon(d.erledigt.zeit))}</p>}
      <div className="scroll"><table className="tab"><thead><tr><th>Datum</th><th>Begleitschein</th><th>Art</th><th style={{ textAlign: "right" }}>kg</th><th>Beleg</th></tr></thead>
        <tbody>{liste.map(([id, x]) => <tr key={id}><td>{datumText(x.datum)}</td><td>{x.nr}</td><td>{x.art}</td><td style={{ textAlign: "right" }}>{x.kg}</td><td>{x.datei && <DateiLink r={x.datei} />}</td></tr>)}
          <tr><td colSpan={3}><b>Total</b></td><td style={{ textAlign: "right" }}><b>{total}</b></td><td /></tr></tbody></table></div>
      <div className="felder">
        <label className="feld">Begleitschein-Nr.<input type="text" value={f.nr} onChange={(e) => setF({ ...f, nr: e.target.value })} /></label>
        <label className="feld">Menge (kg)<input type="number" inputMode="decimal" value={f.kg} onChange={(e) => setF({ ...f, kg: e.target.value })} /></label>
        <label className="feld">Art<input type="text" value={f.art} onChange={(e) => setF({ ...f, art: e.target.value })} /></label>
        <label className="feld">Datum<input type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></label>
      </div>
      <div className="row">{datei ? <DateiLink r={datei} /> : <DateiFeld baustelleId={b.id} kamera label="Foto/PDF Begleitschein" onNeu={setDatei} />}
        <button className="btn dk" disabled={!f.nr.trim()} onClick={() => { baustelleAendern(b.id, `Entsorgungsbeleg ${f.nr} (${f.kg} kg) erfasst`, (x) => { x.belege[crypto.randomUUID()] = { nr: f.nr.trim(), kg: Number(f.kg) || 0, art: f.art, datum: f.datum, ...(datei ? { datei } : {}) }; }); setF({ ...f, nr: "", kg: "" }); setDatei(undefined); }}>Beleg hinzufügen</button></div>
      {!d?.erledigt && <button className="btn p" disabled={!liste.length} onClick={() => { baustelleAendern(b.id, "Entsorgungsbelege als vollständig bestätigt", (x) => { x.schritte.belege = { erledigt: { name, zeit: Date.now() } }; }); ctx.zurueck(); }}>Alle Belege sind erfasst</button>}
    </section>
  );
}

function MitarbeiterUnterschrift({ ctx, mid }: { ctx: Ctx; mid: string }) {
  const { b, stamm } = ctx, m = stamm.mitarbeiter[mid], i = b.instruktionen[mid];
  const pad = useRef<UnterschriftRef>(null);
  const [ok, setOk] = useState(false), [fehler, setFehler] = useState("");
  if (!checklisteOk(i?.checkliste, instruktionsCode(stamm, mid))) return <p className="warn">Zuerst die Instruktion durchführen und unterschreiben.</p>;
  if (i?.mitarbeiterUnterschrift) return <section className="karte"><p className="okt">{m?.name} hat am {datumText(tagVon(i.mitarbeiterUnterschrift.zeit))} um {uhrzeit(i.mitarbeiterUnterschrift.zeit)} unterschrieben.</p>{i.mitarbeiterUnterschrift.bild && <DateiLink r={i.mitarbeiterUnterschrift.bild} gross />}</section>;
  return (
    <section className="karte stack">
      <p>{m?.name}, du wurdest von {i!.checkliste!.unterschrift!.name} instruiert. Die wichtigsten Regeln:</p>
      <ul>
        <li>Die Maske in der Zone nie ausziehen.</li><li>Beim Verlassen zuerst mit Maske duschen, dann Maske abnehmen.</li>
        <li>Bei Alarm Arbeit einstellen und zur Schleuse.</li><li>Bei Übelkeit oder Atemproblemen sofort raus.</li>
        <li>Höchstens 3 Stunden am Stück und 7 Stunden pro Tag mit Maske.</li>
      </ul>
      {m?.sprache && <p className="mut">Sprache: {m.sprache}. Die Instruktion muss in einer Sprache erfolgen, die {m.name} versteht.</p>}
      <label className="row"><input className="box" type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> Ich habe die Instruktion verstanden und halte mich daran.</label>
      <Unterschrift ref={pad} label={`Unterschrift ${m?.name}`} />
      {fehler && <p className="warn">{fehler}</p>}
      <button className="btn p" onClick={async () => {
        if (!ok) return setFehler("Bitte bestätigen.");
        if (pad.current?.leer()) return setFehler("Bitte unterschreiben.");
        const blob = await pad.current!.alsBlob();
        const bild = blob ? await dateiSpeichern(blob, b.id, `unterschrift-${mid}.png`) : undefined;
        baustelleAendern(b.id, `Instruktion von ${m?.name} unterschrieben`, (x) => { x.instruktionen[mid] = { ...x.instruktionen[mid], mitarbeiterUnterschrift: { name: m?.name || mid, zeit: Date.now(), ...(bild ? { bild } : {}) } }; });
        ctx.zurueck();
      }}>Unterschreiben</button>
    </section>
  );
}

export default function SchrittPage() {
  return <Suspense fallback={<main className="seite"><p className="mut">Wird geladen …</p></main>}><SchrittPageInhalt /></Suspense>;
}
