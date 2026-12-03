"use client";
/* Datenhaltung des digitalen Baustellenordners.
   - Cloud-Betrieb (Supabase): versionierte Datensätze über save_app_records; jede Version wird in der
     Datenbank unveränderbar protokolliert (Migration 004).
   - Offline: Jede Eingabe landet sofort in einem lokalen Postausgang (localStorage) und wird übertragen,
     sobald wieder Netz da ist. Bei gleichzeitigen Änderungen werden die Stände zusammengeführt.
   - Demo-Betrieb ohne Supabase: alles lokal mit Beispieldaten. */
import { useSyncExternalStore } from "react";
import { createClient } from "../supabase/client";
import { istSupabaseKonfiguriert } from "../supabase/config";
import { neueBaustelle } from "./ablauf";
import { dateiablageStarten } from "./dateien";
import { demoDaten } from "./demo";
import { zusammenfuehren } from "./merge";
import type { Baustelle, Benutzer, Stammdaten } from "./typen";

type Doc = { value: unknown; version: number };
type Ausgang = { value: unknown; baseVersion: number; base: unknown };
export type Sync = { status: "laden" | "bereit" | "fehler"; fehler: string; online: boolean; wartend: number; zuletzt: number | null; modus: "cloud" | "demo" };

const STAMM = "v2-stamm", BS = "v2-bs-";
const DEMO_BENUTZER: Benutzer[] = [
  { id: "demo-pl", name: "Loris Bürcher", rolle: "admin" },
  { id: "demo-va", name: "Marko Ilić", rolle: "vorarbeiter" },
];

let server = new Map<string, Doc>();
let ausgang: Record<string, Ausgang> = {};
let anfrage: string | null = null;
let unterwegs: Record<string, unknown> | null = null;
let benutzer: Benutzer | null = null;
let organisation: string | null = null;
let sync: Sync = { status: "laden", fehler: "", online: true, wartend: 0, zuletzt: null, modus: istSupabaseKonfiguriert() ? "cloud" : "demo" };
let version = 0;
let gestartet = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const hoerer = new Set<() => void>();

const lsGet = <T,>(k: string, f: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : f; } catch { return f; } };
const lsSet = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* Speicher voll */ } };
const ausgangKey = () => `bb-v2-ausgang-${benutzer?.id}`;
const cacheKey = () => `bb-v2-cache-${benutzer?.id}`;

function melden(teil: Partial<Sync> = {}) {
  sync = { ...sync, ...teil, wartend: Object.keys(ausgang).length };
  version++;
  hoerer.forEach((h) => h());
}
function sichern() {
  if (sync.modus === "demo") { lsSet("bb-v2-demo", Object.fromEntries(server)); return; }
  lsSet(ausgangKey(), { anfrage, ausgang });
  lsSet(cacheKey(), Object.fromEntries(server));
}

export function wert<T>(key: string): T | undefined {
  return (key in ausgang ? ausgang[key].value : server.get(key)?.value) as T | undefined;
}

/* ---------- Start ---------- */
export async function starten() {
  if (gestartet) return;
  gestartet = true;
  window.addEventListener("online", () => { melden({ online: true }); void senden(); });
  window.addEventListener("offline", () => melden({ online: false }));
  if (sync.modus === "demo") {
    benutzer = DEMO_BENUTZER[lsGet("bb-v2-demo-rolle", 0)] || DEMO_BENUTZER[0];
    const gespeichert = lsGet<Record<string, Doc> | null>("bb-v2-demo", null);
    if (gespeichert) server = new Map(Object.entries(gespeichert));
    else demoZuruecksetzen(false);
    melden({ status: "bereit" });
    return;
  }
  try {
    const client = createClient();
    const { data: u, error: e1 } = await client.auth.getUser();
    if (e1 || !u.user) throw new Error("Bitte erneut anmelden.");
    const { data: p, error: e2 } = await client.from("profile").select("id,rolle,organisation_id,name,email").eq("id", u.user.id).eq("aktiv", true).single();
    if (e2 || !p || !["admin", "vorarbeiter"].includes(p.rolle)) throw new Error("Für dieses Konto fehlt die Berechtigung. Bitte die Projektleitung kontaktieren.");
    benutzer = { id: p.id, name: p.name || p.email, rolle: p.rolle };
    organisation = p.organisation_id;
    const lokal = lsGet<{ anfrage: string | null; ausgang: Record<string, Ausgang> }>(ausgangKey(), { anfrage: null, ausgang: {} });
    anfrage = lokal.anfrage; ausgang = lokal.ausgang;
    server = new Map(Object.entries(lsGet<Record<string, Doc>>(cacheKey(), {})));
    dateiablageStarten(organisation);
    await laden();
    setInterval(() => { if (Object.keys(ausgang).length) void senden(); }, 20_000);
  } catch (e) {
    // Ohne Netz mit dem letzten Stand auf dem Gerät weiterarbeiten
    if (benutzer && server.size) melden({ status: "bereit", online: false });
    else melden({ status: "fehler", fehler: e instanceof Error ? e.message : "Daten konnten nicht geladen werden." });
  }
}

async function laden() {
  const client = createClient();
  const neu = new Map<string, Doc>();
  for (let von = 0; ; von += 500) {
    const { data, error } = await client.from("app_records").select("key,value,version").like("key", "v2-%").order("key").range(von, von + 499);
    if (error) throw new Error("Die Ablage ist nicht erreichbar.");
    data.forEach((r) => { if (r.value !== null) neu.set(r.key, { value: JSON.parse(r.value), version: r.version }); });
    if (data.length < 500) break;
  }
  server = neu;
  sichern();
  melden({ status: "bereit", online: true, zuletzt: Date.now(), fehler: "" });
  if (Object.keys(ausgang).length) void senden();
}

/* ---------- Schreiben ---------- */
function schreiben(key: string, value: unknown) {
  if (!(key in ausgang)) {
    const s = server.get(key);
    ausgang[key] = { value, baseVersion: s?.version ?? 0, base: s?.value ?? null };
  } else ausgang[key] = { ...ausgang[key], value };
  if (sync.modus === "demo") {
    server.set(key, { value, version: (server.get(key)?.version ?? 0) + 1 });
    delete ausgang[key];
  }
  sichern();
  melden();
  if (sync.modus === "cloud") { if (timer) clearTimeout(timer); timer = setTimeout(() => void senden(), 400); }
}

async function senden(): Promise<void> {
  if (sync.modus !== "cloud" || unterwegs || !Object.keys(ausgang).length) return;
  anfrage ??= crypto.randomUUID();
  sichern();
  const keys = Object.keys(ausgang).slice(0, 50);
  unterwegs = Object.fromEntries(keys.map((k) => [k, ausgang[k].value]));
  const batch = keys.map((k) => ({ key: k, value: ausgang[k].value === null ? null : JSON.stringify(ausgang[k].value), version: ausgang[k].baseVersion }));
  try {
    const { data, error } = await createClient().rpc("save_app_records", { p_request: anfrage, p_changes: batch });
    if (error) {
      if (error.code === "P0001" && /CONFLICT/.test(error.message)) { await konflikteLoesen(keys); anfrage = null; unterwegs = null; return senden(); }
      if (error.code === "P0001") { anfrage = null; melden({ status: "fehler", fehler: fehlerText(error.message) }); return; }
      melden({ online: false });
      return;
    }
    (data as { key: string; value: string | null; version: number }[]).forEach((r) => {
      const gesendet = unterwegs![r.key];
      server.set(r.key, { value: gesendet, version: r.version });
      if (ausgang[r.key]?.value === gesendet) delete ausgang[r.key];
      else if (ausgang[r.key]) ausgang[r.key] = { ...ausgang[r.key], baseVersion: r.version, base: gesendet };
    });
    anfrage = null;
    sichern();
    melden({ online: true, zuletzt: Date.now(), status: "bereit", fehler: "" });
  } catch {
    melden({ online: false });
  } finally {
    unterwegs = null;
  }
  if (Object.keys(ausgang).length && sync.online) setTimeout(() => void senden(), 300);
}

async function konflikteLoesen(keys: string[]) {
  const { data } = await createClient().from("app_records").select("key,value,version").in("key", keys);
  (data || []).forEach((r) => {
    const a = ausgang[r.key]; if (!a) return;
    const remote = r.value === null ? null : JSON.parse(r.value);
    server.set(r.key, { value: remote, version: r.version });
    ausgang[r.key] = { value: zusammenfuehren(a.base, a.value, remote), baseVersion: r.version, base: remote };
  });
  sichern();
}
function fehlerText(m: string) {
  if (/FORBIDDEN/.test(m)) return "Für diese Änderung fehlt die Berechtigung (z.B. Kopfdaten oder Team nur durch die Projektleitung). Die Änderung wurde nicht gespeichert.";
  if (/TOO_LARGE/.test(m)) return "Der Datensatz ist zu gross. Bitte die Projektleitung informieren.";
  return "Speichern wurde abgelehnt. Bitte die Projektleitung informieren.";
}
export function ausgangVerwerfen() { ausgang = {}; anfrage = null; sichern(); melden({ status: "bereit", fehler: "" }); }

/* ---------- Fachliche Schreibfunktionen ---------- */
export function baustelleAendern(id: string, protokoll: string, f: (b: Baustelle) => void) {
  const alt = wert<Baustelle>(BS + id);
  if (!alt || !benutzer) return;
  const b = structuredClone(alt);
  f(b);
  b.verlauf = b.verlauf || {};
  b.verlauf[crypto.randomUUID()] = { zeit: Date.now(), name: benutzer.name, text: protokoll };
  schreiben(BS + id, b);
}
export function baustelleAnlegen(kopf: Parameters<typeof neueBaustelle>[1]) {
  const id = crypto.randomUUID().slice(0, 8);
  const b = neueBaustelle(id, kopf, Date.now());
  b.verlauf[crypto.randomUUID()] = { zeit: Date.now(), name: benutzer?.name || "", text: "Baustelle angelegt" };
  schreiben(BS + id, b);
  return id;
}
export function stammAendern(f: (s: Stammdaten) => void) {
  const s = structuredClone(wert<Stammdaten>(STAMM) || { mitarbeiter: {}, geraete: {} });
  f(s);
  schreiben(STAMM, s);
}

/* ---------- Demo ---------- */
export function demoZuruecksetzen(neuLaden = true) {
  const d = demoDaten(Date.now());
  server = new Map<string, Doc>([[STAMM, { value: d.stamm, version: 1 }], ...d.baustellen.map((b) => [BS + b.id, { value: b, version: 1 }] as [string, Doc])]);
  sichern();
  if (neuLaden) melden();
}
export function demoRolle(i: number) { lsSet("bb-v2-demo-rolle", i); benutzer = DEMO_BENUTZER[i]; melden(); }
export const demoBenutzer = DEMO_BENUTZER;

/* ---------- React ---------- */
export function abonnieren(h: () => void) { hoerer.add(h); return () => { hoerer.delete(h); }; }
let snap: { version: number; daten: ReturnType<typeof bauen> } | null = null;
function bauen() {
  const baustellen = [...new Set([...server.keys(), ...Object.keys(ausgang)])].filter((k) => k.startsWith(BS)).map((k) => wert<Baustelle>(k)).filter((b): b is Baustelle => Boolean(b)).sort((a, b) => b.angelegt - a.angelegt);
  return { sync, benutzer, stamm: wert<Stammdaten>(STAMM) || { mitarbeiter: {}, geraete: {} }, baustellen };
}
function lesen() { if (!snap || snap.version !== version) snap = { version, daten: bauen() }; return snap.daten; }
const leer = { sync, benutzer: null, stamm: { mitarbeiter: {}, geraete: {} } as Stammdaten, baustellen: [] as Baustelle[] };
export function useDaten() { return useSyncExternalStore(abonnieren, lesen, () => leer); }
