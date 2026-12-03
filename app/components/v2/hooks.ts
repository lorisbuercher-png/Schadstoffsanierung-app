"use client";
import { useEffect, useState } from "react";
import { abonnieren } from "../../lib/v2/store";

/** Aktuelle Zeit: alle 20 Sekunden und nach jeder Eingabe neu (für Maskenzeit, Zonenstatus und Tagesdatum) */
export function useJetzt() {
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setJetzt(Date.now()), 20_000);
    const ab = abonnieren(() => setJetzt(Date.now()));
    return () => { clearInterval(t); ab(); };
  }, []);
  return jetzt;
}
