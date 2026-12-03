"use client";
import Link from "next/link";
import { baustellenMappe, datumText, tagVon, uebergeben, uhrzeit } from "../../lib/v2/ablauf";
import type { Baustelle } from "../../lib/v2/typen";
import { DateiLink } from "./Dateien";

const ZIEL: Record<string, (id: string) => string> = {
  sanierungsplan: (id) => `/baustelle/sanierungsplan?id=${id}&ansicht=1`,
};

/** Baustellenmappe: alles, was der Vorarbeiter draussen braucht – vom Büro vorbereitet */
export default function Mappe({ b, vorarbeiter }: { b: Baustelle; vorarbeiter: boolean }) {
  const m = baustellenMappe(b), ue = b.schritte.uebergabe, fertig = uebergeben(b);
  const offen = m.filter((x) => !x.ok);
  const diagnose = b.schritte.diagnose?.dateien?.[0];
  const plan = b.schritte.zonenplan?.dateien?.filter((d) => d.typ.startsWith("image/") && !d.name.includes("_3D_")).at(-1);
  return (
    <section className={`karte mappe ${fertig ? "" : "offen"}`}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2>📁 Baustellenmappe</h2>
        {fertig ? <span className="tag ok">✓ Vom Büro übergeben</span> : <span className="tag y">Im Büro in Vorbereitung</span>}
      </div>
      {ue?.erledigt && <p className="mut" style={{ margin: "4px 0 0" }}>Übergeben von {ue.erledigt.name}, {datumText(tagVon(ue.erledigt.zeit))} {uhrzeit(ue.erledigt.zeit)}</p>}
      {typeof ue?.werte?.notiz === "string" && ue.werte.notiz && <div className="notiz-buero"><b>Notiz vom Büro:</b> {ue.werte.notiz}</div>}
      {!fertig && vorarbeiter && <p className="warn" style={{ margin: "8px 0 0" }}>Die Baustelle wird noch im Büro vorbereitet{offen.length ? `. Noch offen: ${offen.map((x) => x.titel).join(", ")}` : ". Sobald die Projektleitung sie übergibt, kannst du starten."}</p>}
      <div className="mappe-liste">
        {m.map((x) => (
          <Link key={x.key} href={ZIEL[x.key]?.(b.id) || `/baustelle/schritt?id=${b.id}&s=${x.key}`} className={`mappe-eintrag ${x.ok ? "" : "fehlt"}`}>
            <span>{x.ok ? "✓" : "○"}</span><b>{x.titel}</b>
          </Link>
        ))}
      </div>
      {(diagnose || plan) && <div className="row" style={{ marginTop: 10 }}>{diagnose && <DateiLink r={diagnose} />}{plan && <DateiLink r={plan} />}</div>}
    </section>
  );
}
