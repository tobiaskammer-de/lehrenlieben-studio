// Kurzer Weg in den Teamraum: /teamraum
// 1. Gerät bekannt (persönlicher Team-Link wurde hier schon geöffnet): direkt hinein.
// 2. In der Verwaltung angemeldet, Gerät noch unbekannt: einmal den eigenen Namen wählen, dann hinein.
// 3. Sonst: Hinweis mit Weg zur Anmeldung.
import { teamName, kuerzelAus, seitenKopf, seiteMitDaten, leitungAngemeldet, ichCookie } from "./_lib/gemeinsam.js";
import { teamSeite } from "./_lib/teamseite.js";

function team(env) {
  try { return JSON.parse(env.TEAM || "{}"); } catch (_) { return {}; }
}

export async function onRequestGet({ env, request }) {
  const kuerzel = kuerzelAus(request);
  const name = teamName(env, kuerzel);
  if (name && env.TEAM_RAUM && env.TEAM_PW) return teamSeite(env, request, kuerzel, name);
  if (await leitungAngemeldet(env, request)) {
    return seiteMitDaten(env, request, "/wer", { namen: Object.values(team(env)) });
  }
  const seite = await env.ASSETS.fetch(new URL("/unbekannt", request.url));
  return new Response(seite.body, { status: 403, headers: seitenKopf });
}

// Namenswahl: merkt sich die Person auf diesem Gerät (nur für angemeldete Geräte).
export async function onRequestPost({ env, request }) {
  if (!(await leitungAngemeldet(env, request))) return new Response(null, { status: 303, headers: { location: "/verwaltung" } });
  const gewaehlt = String((await request.formData().catch(() => new FormData())).get("ich") || "");
  const treffer = Object.entries(team(env)).find(([, n]) => n === gewaehlt);
  const kopf = { location: "/teamraum", "cache-control": "no-store" };
  if (treffer) kopf["set-cookie"] = ichCookie(treffer[0]);
  return new Response(null, { status: 303, headers: kopf });
}
