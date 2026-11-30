// Liefert die Teamraum-Seite für ein Team-Mitglied.
import { seiteMitDaten } from "./gemeinsam.js";

export async function teamSeite(env, request, kuerzel, name) {
  // Feste, nicht erratbare Kennung je Person: so ersetzt ein Neuladen die eigene Kachel.
  const roh = new TextEncoder().encode("ll-team:" + kuerzel);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", roh));
  const id = Array.from(hash.slice(0, 6), (b) => b.toString(16).padStart(2, "0")).join("");
  return seiteMitDaten(env, request, "/raum-team", { name, raum: env.TEAM_RAUM, pw: env.TEAM_PW, id: "ll" + id });
}
