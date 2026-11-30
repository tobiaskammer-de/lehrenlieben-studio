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

// ── Anmeldung für die Leitung ──
// Zusätzlich zum persönlichen Kürzel braucht die Leitung ein Passwort (Secret LEITUNG_PW).
// Nach der Anmeldung liegt ein signiertes Cookie im Browser (30 Tage, nur für diese Adresse).
const COOKIE = "ll_leitung";
const TAGE = 30;

async function signatur(env, text) {
  const roh = new TextEncoder().encode(env.LEITUNG_PW + ":" + (env.TEAM_PW || ""));
  const schluessel = await crypto.subtle.importKey("raw", roh, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", schluessel, new TextEncoder().encode(text)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

function gleich(a, b) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

export async function passwortStimmt(env, eingabe) {
  if (!env.LEITUNG_PW) return false;
  // Beide Seiten erst signieren, dann vergleichen: gleiche Länge, kein Rückschluss über die Dauer.
  return gleich(await signatur(env, "pw:" + String(eingabe || "")), await signatur(env, "pw:" + env.LEITUNG_PW));
}

export async function leitungsCookie(env, kuerzel) {
  const bis = Date.now() + TAGE * 86400000;
  const wert = `${bis}.${await signatur(env, bis + ":" + kuerzel)}`;
  return `${COOKIE}=${wert}; Path=/; Max-Age=${TAGE * 86400}; HttpOnly; Secure; SameSite=Strict`;
}

export const leitungsCookieWeg = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

// true, wenn das Kürzel zum Team gehört UND der Browser mit dem Leitungspasswort angemeldet ist.
export async function leitungAngemeldet(env, request, kuerzel) {
  if (!env.LEITUNG_PW || !teamName(env, kuerzel)) return false;
  const treffer = (request.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([0-9]+)\\.([0-9a-f]+)"));
  if (!treffer || +treffer[1] < Date.now()) return false;
  return gleich(treffer[2], await signatur(env, treffer[1] + ":" + kuerzel));
}

// ── Gerät merken ──
// Wer einmal seinen persönlichen Team-Link geöffnet hat, ist auf diesem Gerät bekannt (Cookie ll_ich).
// Damit funktionieren /teamraum und /verwaltung ohne Kürzel in der Adresse.
export const ichCookie = (kuerzel) => `ll_ich=${kuerzel}; Path=/; Max-Age=${400 * 86400}; HttpOnly; Secure; SameSite=Lax`;

export function kuerzelAus(request) {
  const url = new URL(request.url);
  const cookie = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ll_ich=([a-z0-9]{1,40})/);
  return request.headers.get("x-ll-team") || url.searchParams.get("k") || (cookie ? cookie[1] : "");
}
