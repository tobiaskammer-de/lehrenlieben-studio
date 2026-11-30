// Alter Weg zur Verwaltung: /t/<kürzel>/leitung merkt das Gerät und leitet nach /verwaltung weiter.
import { teamName, ungueltig, ichCookie } from "../../_lib/gemeinsam.js";

export async function onRequestGet({ params, env, request }) {
  const kuerzel = String(params.kuerzel || "");
  if (!teamName(env, kuerzel)) return ungueltig(env, request);
  return new Response(null, { status: 302, headers: { location: "/verwaltung", "set-cookie": ichCookie(kuerzel), "cache-control": "no-store" } });
}
