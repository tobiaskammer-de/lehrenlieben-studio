// Persönliche Team-Links: /t/<kürzel> führt in den Teamraum.
// TEAM (Secret): JSON {"<kürzel>": "<Name>", …} · TEAM_RAUM, TEAM_PW (Secrets)
import { teamName, ungueltig, ichCookie } from "../../_lib/gemeinsam.js";
import { teamSeite } from "../../_lib/teamseite.js";

export async function onRequestGet({ params, env, request }) {
  const kuerzel = String(params.kuerzel || "");
  const name = teamName(env, kuerzel);
  if (!name || !env.TEAM_RAUM || !env.TEAM_PW) return ungueltig(env, request);
  const antwort = await teamSeite(env, request, kuerzel, name);
  antwort.headers.append("set-cookie", ichCookie(kuerzel));
  return antwort;
}
