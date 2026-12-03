import { istSupabaseKonfiguriert } from "../../lib/supabase/config";
import { createClient } from "../../lib/supabase/server";
import { zugelassenesProfil } from "../../lib/auth-policy";
import { auswertungPruefen, PLAN_PROMPT, PLAN_SCHEMA } from "../../lib/v2/zonenplan";

export const maxDuration = 60;
const ERLAUBT = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
const MAX_BYTES = 4 * 1024 * 1024;

/** Liest einen Zonenplan (Bild oder PDF) mit Claude aus. Nur für angemeldete, aktive Mitarbeitende. */
export async function POST(request: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ fehler: "Die automatische Auswertung ist noch nicht eingerichtet (ANTHROPIC_API_KEY fehlt)." }, { status: 501 });

  if (istSupabaseKonfiguriert()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return Response.json({ fehler: "Bitte anmelden." }, { status: 401 });
    const { data: profil } = await supabase.from("profile").select("aktiv,rolle").eq("id", data.user.id).single();
    if (!zugelassenesProfil(profil)) return Response.json({ fehler: "Keine Berechtigung." }, { status: 403 });
  } else if (process.env.NODE_ENV === "production") {
    // Ohne Anmeldung keine kostenpflichtigen Aufrufe aus Vorschauen oder ungeschützten Umgebungen
    return Response.json({ fehler: "Die automatische Auswertung braucht die eingerichtete Anmeldung." }, { status: 501 });
  }

  const form = await request.formData().catch(() => null);
  const datei = form?.get("datei");
  if (!(datei instanceof Blob)) return Response.json({ fehler: "Keine Datei erhalten." }, { status: 400 });
  if (!ERLAUBT.includes(datei.type)) return Response.json({ fehler: "Bitte ein PDF oder Foto (JPG, PNG) hochladen." }, { status: 415 });
  if (datei.size > MAX_BYTES) return Response.json({ fehler: "Datei zu gross (max. 4 MB)." }, { status: 413 });

  const daten = Buffer.from(await datei.arrayBuffer()).toString("base64");
  const quelle = datei.type === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: daten } }
    : { type: "image", source: { type: "base64", media_type: datei.type, data: daten } };

  const antwort = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ZONENPLAN_MODELL || "claude-sonnet-5-5",
      max_tokens: 2000,
      tools: [{ name: "zonenplan", description: "Gelesene Angaben aus dem Zonenplan", input_schema: PLAN_SCHEMA }],
      tool_choice: { type: "tool", name: "zonenplan" },
      messages: [{ role: "user", content: [quelle, { type: "text", text: PLAN_PROMPT }] }],
    }),
  }).catch(() => null);
  if (!antwort?.ok) return Response.json({ fehler: "Die Auswertung ist fehlgeschlagen. Bitte später erneut versuchen oder Werte von Hand eingeben." }, { status: 502 });
  const json = await antwort.json() as { content?: { type: string; input?: unknown }[] };
  const tool = json.content?.find((c) => c.type === "tool_use");
  if (!tool) return Response.json({ fehler: "Der Plan konnte nicht gelesen werden." }, { status: 422 });
  return Response.json(auswertungPruefen(tool.input));
}
