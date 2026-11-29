// Gemeinsame Helfer für die Functions
export const json = (daten, status = 200) =>
  new Response(JSON.stringify(daten), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export function teamName(env, kuerzel) {
  try {
    const team = JSON.parse(env.TEAM || "{}");
    return Object.prototype.hasOwnProperty.call(team, kuerzel) ? team[kuerzel] : null;
  } catch (_) {
    return null;
  }
}

export const slug = (text) => String(text || "").toLowerCase()
  .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
  .replace(/[^a-z0-9]+/g, "").slice(0, 30);

export function zufall(laenge) {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(laenge)), (b) => abc[b % abc.length]).join("");
}

export const seitenKopf = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex, nofollow",
};

// Liefert eine statische Seite und setzt die Daten an die Stelle des Platzhalters.
export async function seiteMitDaten(env, request, pfad, daten) {
  const vorlage = await (await env.ASSETS.fetch(new URL(pfad, request.url))).text();
  const html = vorlage.replace('"__LL_DATEN__"', JSON.stringify(daten).replace(/</g, "\\u003c"));
  return new Response(html, { headers: seitenKopf });
}

export async function ungueltig(env, request) {
  const seite = await env.ASSETS.fetch(new URL("/ungueltig", request.url));
  return new Response(seite.body, { status: 404, headers: seitenKopf });
}
