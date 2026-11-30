// Kurzer Weg in den Teamraum: /teamraum – für Geräte, die den persönlichen Team-Link schon einmal geöffnet haben.
import { teamName, kuerzelAus, seitenKopf } from "./_lib/gemeinsam.js";
import { teamSeite } from "./_lib/teamseite.js";

export async function onRequestGet({ env, request }) {
  const kuerzel = kuerzelAus(request);
  const name = teamName(env, kuerzel);
  if (!name || !env.TEAM_RAUM || !env.TEAM_PW) {
    const seite = await env.ASSETS.fetch(new URL("/unbekannt", request.url));
    return new Response(seite.body, { status: 403, headers: seitenKopf });
  }
  return teamSeite(env, request, kuerzel, name);
}
