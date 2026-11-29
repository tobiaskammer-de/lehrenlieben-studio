// Persönliche Team-Links: /t/<kürzel> führt in den Teamraum.
// TEAM (Secret): JSON {"<kürzel>": "<Name>", …} · TEAM_RAUM, TEAM_PW (Secrets)
import { teamName, seiteMitDaten, ungueltig } from "../../_lib/gemeinsam.js";

export async function onRequestGet({ params, env, request }) {
  const kuerzel = String(params.kuerzel || "");
  const name = teamName(env, kuerzel);
  if (!name || !env.TEAM_RAUM || !env.TEAM_PW) return ungueltig(env, request);
  // Feste, nicht erratbare Kennung je Person: so ersetzt ein Neuladen die eigene Kachel.
  const roh = new TextEncoder().encode("ll-team:" + kuerzel);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", roh));
  const id = Array.from(hash.slice(0, 6), (b) => b.toString(16).padStart(2, "0")).join("");
  return seiteMitDaten(env, request, "/raum-team", { name, raum: env.TEAM_RAUM, pw: env.TEAM_PW, id: "ll" + id, kuerzel });
}
