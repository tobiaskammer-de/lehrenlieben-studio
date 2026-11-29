// Persönliche Team-Links: /t/<kürzel>
// TEAM (Secret): JSON {"<kürzel>": "<Name>", …} · TEAM_RAUM, TEAM_PW (Secrets)
export async function onRequestGet({ params, env, request }) {
  let team = {};
  try { team = JSON.parse(env.TEAM || "{}"); } catch (_) {}
  const kuerzel = String(params.kuerzel || "");
  const name = Object.prototype.hasOwnProperty.call(team, kuerzel) ? team[kuerzel] : null;
  const kopf = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex, nofollow",
  };
  if (!name || !env.TEAM_RAUM || !env.TEAM_PW) {
    const seite = await env.ASSETS.fetch(new URL("/ungueltig", request.url));
    return new Response(seite.body, { status: 404, headers: kopf });
  }
  // Feste, nicht erratbare Kennung je Person: so ersetzt ein Neuladen die eigene Kachel.
  const roh = new TextEncoder().encode("ll-team:" + kuerzel);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", roh));
  const id = Array.from(hash.slice(0, 6), (b) => b.toString(16).padStart(2, "0")).join("");
  const daten = { name, raum: env.TEAM_RAUM, pw: env.TEAM_PW, id: "ll" + id };
  const vorlage = await (await env.ASSETS.fetch(new URL("/raum-team", request.url))).text();
  const html = vorlage.replace('"__LL_DATEN__"', JSON.stringify(daten).replace(/</g, "\\u003c"));
  return new Response(html, { headers: kopf });
}
