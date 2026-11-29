// Leitungsseite: /t/<kürzel>/leitung – Sessions anlegen, Links holen, Aufnahmen laden.
import { teamName, seiteMitDaten, ungueltig } from "../../_lib/gemeinsam.js";

export async function onRequestGet({ params, env, request }) {
  const kuerzel = String(params.kuerzel || "");
  const name = teamName(env, kuerzel);
  if (!name) return ungueltig(env, request);
  return seiteMitDaten(env, request, "/leitung", { name, kuerzel });
}
