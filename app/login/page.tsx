"use client";

import { sicheresWeiterleitungsziel } from "../lib/auth-policy";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "../lib/supabase/client";
import { erlaubteEmailDomain, istSupabaseKonfiguriert } from "../lib/supabase/config";

export default function LoginPage() {
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState("");
  const konfiguriert = istSupabaseKonfiguriert();

  async function mitMicrosoftAnmelden() {
    if (!konfiguriert) return;

    setLaedt(true);
    setFehler("");

    const nextParameter = new URLSearchParams(window.location.search).get("next");
    const next = sicheresWeiterleitungsziel(nextParameter);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "azure",
      options: {
        scopes: "email",
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        queryParams: { prompt: "select_account" },
      },
    });

    if (error) {
      setFehler("Die Microsoft-Anmeldung konnte nicht gestartet werden.");
      setLaedt(false);
    }
  }

  return (
    <main className="seite schmal" style={{ minHeight: "100vh", display: "grid", alignContent: "center" }}>
      <div className="logo" style={{ marginBottom: 28 }}><Image src="/bb-mark.png" alt="" width={44} height={44} /><span>B&amp;B Schadstoffsanierung</span></div>
      <h1>Digitaler Baustellenordner</h1>
      <p className="sub">Alle Protokolle der Baustelle an einem Ort – mit Zeit, Name und Unterschrift. Anmeldung mit dem geschäftlichen Microsoft-365-Konto.</p>
      <button type="button" onClick={mitMicrosoftAnmelden} disabled={!konfiguriert || laedt} className="btn p gross" style={{ marginTop: 18 }}>
        <MicrosoftIcon />{laedt ? "Microsoft wird geöffnet …" : "Mit Microsoft 365 anmelden"}
      </button>
      <p className="mut" style={{ textAlign: "center" }}>Zugelassen: @{erlaubteEmailDomain}</p>
      {!konfiguriert && <p className="karte grau">Die Cloud ist noch nicht eingerichtet. <Link href="/">Demo öffnen</Link></p>}
      {fehler && <p className="warn">{fehler}</p>}
    </main>
  );
}

function MicrosoftIcon() {
  return (
    <span style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, width: 20, height: 20 }} aria-hidden="true">
      <i style={{ background: "#f25022" }} /><i style={{ background: "#7fba00" }} /><i style={{ background: "#00a4ef" }} /><i style={{ background: "#ffb900" }} />
    </span>
  );
}
