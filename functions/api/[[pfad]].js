// Backend des Studios. Alles liegt im R2-Speicher (Binding R2):
//   sessions/<id>.json                               eine Session (Titel, Passwort, Aufnahme-Zustand)
//   aufnahmen/<id>/<take>/<spur>/meta.json           wer, welches Format, Startzeit
//   aufnahmen/<id>/<take>/<spur>/<000000…>           Teile der Aufnahme in Reihenfolge
//   aufnahmen/<id>/<take>/<spur>/fertig.json         Spur ist vollständig hochgeladen
// Verwaltung (Team): Anmeldung mit dem Verwaltungspasswort (Cookie ll_leitung), auf jedem Gerät möglich.
// Das Geräte-Cookie ll_ich vom persönlichen Team-Link liefert nur den Namen.
// Gast-Zugriff: Kopfzeile x-ll-pw (Session-Passwort), nur Zustand lesen und eigene Spur hochladen.
import { json, teamName, slug, zufall, passwortStimmt, leitungsCookie, leitungsCookieWeg, leitungAngemeldet, kuerzelAus, anmeldungGesperrt, fehlversuch, versucheZuruecksetzen } from "../_lib/gemeinsam.js";
import { ladeKalender } from "../_lib/kalender.js";
import { einladung, versandEingerichtet, sende } from "../_lib/einladung.js";

const NAME_OK = /^[a-z0-9-]{1,40}$/;
const TAKE_OK = /^[0-9]{8}-[0-9]{6}$/;
const TERMIN_OK = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$/;   // Ortszeit Europe/Berlin
const TERMIN_MINUTEN = 90;
const MAX_TEIL = 64 * 1024 * 1024;

const sessionSchluessel = (id) => `sessions/${id}.json`;

async function ladeSession(env, id) {
  if (!NAME_OK.test(id || "")) return null;
  const o = await env.R2.get(sessionSchluessel(id));
  return o ? o.json() : null;
}
const speichereSession = (env, s) =>
  env.R2.put(sessionSchluessel(s.id), JSON.stringify(s), { httpMetadata: { contentType: "application/json" } });

async function alleSchluessel(env, prefix) {
  const liste = [];
  let cursor;
  do {
    const r = await env.R2.list({ prefix, cursor, limit: 1000 });
    liste.push(...r.objects);
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return liste;
}

function oeffentlich(s) {
  return { id: s.id, titel: s.titel, gast: s.gast?.name || "", termin: s.termin || "", aufnahme: s.aufnahme || { laeuft: false }, jetzt: Date.now() };
}

// Kalenderdatei (.ics) für den Aufnahmetermin einer Session.
function kalenderdatei(s, basis) {
  const z = (n) => String(n).padStart(2, "0");
  const [j, m, t, h, min] = s.termin.match(/[0-9]+/g).map(Number);
  const ende = new Date(Date.UTC(j, m - 1, t, h, min + TERMIN_MINUTEN));
  const lokal = (d) => `${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}T${z(d.getUTCHours())}${z(d.getUTCMinutes())}00`;
  const text = (x) => String(x).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
  const jetzt = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const titel = "Aufnahme: " + s.titel + (s.gast?.name ? " mit " + s.gast.name : "");
  const notiz = `Aufnahme im Lehren Lieben. Studio\nVerwaltung: ${basis}/verwaltung\nLink für den Gast: ${basis}/gast?f=${s.id}#k=${s.pw}`;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lehren Lieben.//Studio//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${s.id}@studio.lehrenlieben.de`, `DTSTAMP:${jetzt}`,
    `DTSTART;TZID=Europe/Berlin:${lokal(new Date(Date.UTC(j, m - 1, t, h, min)))}`, `DTEND;TZID=Europe/Berlin:${lokal(ende)}`,
    `SUMMARY:${text(titel)}`, `DESCRIPTION:${text(notiz)}`, `URL:${basis}/verwaltung`, "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

export async function onRequest({ request, env, params, waitUntil }) {
  if (!env.R2) return json({ fehler: "Speicher nicht eingerichtet" }, 500);
  const url = new URL(request.url);
  const pfad = params.pfad || [];
  const methode = request.method;
  const kuerzel = kuerzelAus(request);
  const mitglied = teamName(env, kuerzel);
  const pw = request.headers.get("x-ll-pw") || "";

  // ── Anmelden und Abmelden der Leitung ──
  if (pfad[0] === "anmelden" && methode === "POST") {
    if (await anmeldungGesperrt(env, request, !!mitglied)) {
      return json({ fehler: "Zu viele Versuche. Bitte probier es in einer Viertelstunde noch einmal." }, 429);
    }
    const { passwort } = await request.json().catch(() => ({}));
    if (!(await passwortStimmt(env, passwort))) {
      await fehlversuch(env, request, !!mitglied);
      await new Promise((ok) => setTimeout(ok, 800));
      return json({ fehler: "Das Passwort stimmt nicht" }, 403);
    }
    await versucheZuruecksetzen(env, request);
    const antwort = json({ ok: true, name: mitglied });
    antwort.headers.append("set-cookie", await leitungsCookie(env));
    return antwort;
  }
  if (pfad[0] === "abmelden" && methode === "POST") {
    const antwort = json({ ok: true });
    antwort.headers.append("set-cookie", leitungsCookieWeg);
    return antwort;
  }

  // Ab hier gilt als Team nur, wer mit dem Verwaltungspasswort angemeldet ist.
  const team = (await leitungAngemeldet(env, request)) ? (mitglied || "Team") : null;

  // Für die Verwaltungsseite: Ist dieses Gerät bekannt, und ist es angemeldet?
  if (pfad[0] === "ich" && methode === "GET") return json({ name: mitglied, angemeldet: !!team });

  // ── Kalender „LehrenLieben“ (nur Team, nur lesend) ──
  if (pfad[0] === "kalender" && methode === "GET") {
    if (!team) return json({ fehler: "Bitte anmelden" }, 401);
    try { return json(await ladeKalender(env)); } catch (e) { return json({ fehler: e.message }, 502); }
  }

  // ── Sessions verwalten (nur Team) ──
  if (pfad[0] === "sessions") {
    if (!team) return json({ fehler: "Bitte anmelden" }, 401);

    if (pfad.length === 1 && methode === "GET") {
      const objekte = await alleSchluessel(env, "sessions/");
      const sessions = (await Promise.all(objekte.map(async (o) => (await env.R2.get(o.key))?.json()))).filter(Boolean);
      sessions.sort((a, b) => (b.erstellt || 0) - (a.erstellt || 0));
      return json({ sessions });
    }

    if (pfad.length === 1 && methode === "POST") {
      const eingabe = await request.json().catch(() => ({}));
      const titel = String(eingabe.titel || "").trim().slice(0, 80);
      if (!titel) return json({ fehler: "Titel fehlt" }, 400);
      let id = slug(titel) || "session";
      if (await env.R2.head(sessionSchluessel(id))) id = (id.slice(0, 24) + zufall(4));
      const session = { id, titel, pw: zufall(16), erstellt: Date.now(), von: team, aufnahme: { laeuft: false }, takes: [] };
      // Angaben zum Gast und zum Termin sind freiwillig (interne Sessions brauchen sie nicht).
      const gastName = String(eingabe.gastName || "").trim().slice(0, 80);
      const gastMail = String(eingabe.gastMail || "").trim().slice(0, 120);
      const termin = String(eingabe.termin || "").trim();
      if (gastMail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gastMail)) return json({ fehler: "Die Mailadresse sieht nicht richtig aus" }, 400);
      if (termin && !TERMIN_OK.test(termin)) return json({ fehler: "Datum oder Uhrzeit fehlt" }, 400);
      const form = eingabe.form === "sie" ? "sie" : "du";
      const anrede = String(eingabe.anrede || "").trim().slice(0, 80);
      if (gastName || gastMail) session.gast = { name: gastName, mail: gastMail, form, anrede };
      if (termin) session.termin = termin;
      await speichereSession(env, session);
      return json({ session }, 201);
    }

    const session = await ladeSession(env, pfad[1]);
    if (!session) return json({ fehler: "Session nicht gefunden" }, 404);

    // Neues Passwort: alte Gast-Links gelten danach nicht mehr.
    if (pfad[2] === "passwort" && methode === "POST") {
      session.pw = zufall(16);
      await speichereSession(env, session);
      return json({ session });
    }

    // Einladungsmail: ansehen (GET) und verschicken (POST)
    if (pfad[2] === "einladung") {
      const mail = einladung(session, url.origin);
      if (!mail) return json({ fehler: "Für die Einladung fehlen Name des Gastes oder Termin" }, 400);
      const stand = { versand: versandEingerichtet(env), gesendet: session.einladung || null };
      if (methode === "GET") return json({ betreff: mail.betreff, html: mail.html, an: mail.an, ...stand });
      if (methode === "POST") {
        if (!mail.an) return json({ fehler: "Die Mailadresse des Gastes fehlt" }, 400);
        if (!stand.versand) return json({ fehler: "Der Mailversand ist noch nicht eingerichtet" }, 503);
        try { await sende(env, mail); } catch (e) { return json({ fehler: e.message }, 502); }
        session.einladung = { am: Date.now(), von: team, an: mail.an };
        await speichereSession(env, session);
        return json({ ok: true, gesendet: session.einladung });
      }
    }

    if (pfad[2] === "termin.ics" && methode === "GET") {
      if (!session.termin) return json({ fehler: "Kein Termin eingetragen" }, 404);
      return new Response(kalenderdatei(session, url.origin), {
        headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="aufnahme-${session.id}.ics"`, "cache-control": "no-store" },
      });
    }

    if (pfad[2] === "aufnahmen" && methode === "GET") {
      const objekte = await alleSchluessel(env, `aufnahmen/${session.id}/`);
      const spuren = {};
      for (const o of objekte) {
        const [, , take, spur, datei] = o.key.split("/");
        const s = (spuren[take + "/" + spur] ||= { take, spur, bytes: 0, teile: 0, fertig: false, name: spur, mime: "" });
        if (datei === "meta.json") Object.assign(s, await (await env.R2.get(o.key)).json());
        else if (datei === "fertig.json") s.fertig = true;
        else { s.bytes += o.size; s.teile += 1; }
      }
      return json({ spuren: Object.values(spuren).sort((a, b) => (a.take + a.name < b.take + b.name ? 1 : -1)) });
    }

    if (pfad.length === 2 && methode === "DELETE") {
      const objekte = await alleSchluessel(env, `aufnahmen/${session.id}/`);
      for (let i = 0; i < objekte.length; i += 1000) await env.R2.delete(objekte.slice(i, i + 1000).map((o) => o.key));
      await env.R2.delete(sessionSchluessel(session.id));
      return json({ geloescht: true, dateien: objekte.length });
    }
    return json({ fehler: "Unbekannt" }, 404);
  }

  // ── Im Raum: Zustand, Start/Stopp, Upload ──
  if (pfad[0] === "s") {
    const session = await ladeSession(env, pfad[1]);
    if (!session) return json({ fehler: "Session nicht gefunden" }, 404);
    const darf = team || (pw && pw === session.pw);
    if (!darf) return json({ fehler: "Kein Zugriff" }, 403);

    if (pfad[2] === "status" && methode === "GET") {
      return json({ ...oeffentlich(session), leitung: team || null });
    }

    if (pfad[2] === "aufnahme" && methode === "POST") {
      if (!team) return json({ fehler: "Nur das Team startet die Aufnahme" }, 403);
      const { aktion } = await request.json().catch(() => ({}));
      if (aktion === "start" && !session.aufnahme?.laeuft) {
        const d = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
        const take = d.slice(0, 8) + "-" + d.slice(8);
        session.aufnahme = { laeuft: true, take, start: Date.now(), von: team };
        session.takes = [...(session.takes || []), take];
      } else if (aktion === "stop" && session.aufnahme?.laeuft) {
        session.aufnahme = { laeuft: false, take: session.aufnahme.take, ende: Date.now() };
      }
      await speichereSession(env, session);
      return json(oeffentlich(session));
    }

    const take = url.searchParams.get("take") || "";
    const spur = url.searchParams.get("spur") || "";
    if ((pfad[2] === "teil" || pfad[2] === "fertig") && (!TAKE_OK.test(take) || !NAME_OK.test(spur) || !(session.takes || []).includes(take))) {
      return json({ fehler: "Aufnahme unbekannt" }, 400);
    }
    const basis = `aufnahmen/${session.id}/${take}/${spur}/`;

    if (pfad[2] === "teil" && methode === "PUT") {
      const n = parseInt(url.searchParams.get("n"), 10);
      if (!(n >= 0 && n < 100000)) return json({ fehler: "Teilnummer fehlt" }, 400);
      const laenge = parseInt(request.headers.get("content-length") || "0", 10);
      if (!laenge || laenge > MAX_TEIL) return json({ fehler: "Teil leer oder zu groß" }, 413);
      if (n === 0) {
        const meta = {
          name: decodeURIComponent(request.headers.get("x-ll-name") || spur).slice(0, 60),
          mime: (request.headers.get("content-type") || "video/webm").slice(0, 80),
          start: parseInt(request.headers.get("x-ll-start") || "0", 10) || Date.now(),
          breite: parseInt(request.headers.get("x-ll-breite") || "0", 10) || 0,
          hoehe: parseInt(request.headers.get("x-ll-hoehe") || "0", 10) || 0,
          rate: parseInt(request.headers.get("x-ll-rate") || "0", 10) || 0,
          kanaele: parseInt(request.headers.get("x-ll-kanaele") || "0", 10) || 0,
          bits: parseInt(request.headers.get("x-ll-bits") || "0", 10) || 0,
        };
        await env.R2.put(basis + "meta.json", JSON.stringify(meta));
      }
      await env.R2.put(basis + String(n).padStart(6, "0"), request.body);
      return json({ ok: true, n });
    }

    if (pfad[2] === "fertig" && methode === "POST") {
      const eingabe = await request.json().catch(() => ({}));
      await env.R2.put(basis + "fertig.json", JSON.stringify({ teile: eingabe.teile || 0, ende: Date.now() }));
      return json({ ok: true });
    }
    return json({ fehler: "Unbekannt" }, 404);
  }

  // ── Download einer Spur als eine Datei (nur angemeldete Leitung): /api/datei/<id>/<take>/<spur> ──
  if (pfad[0] === "datei" && methode === "GET") {
    if (!team) return json({ fehler: "Kein Zugriff" }, 403);
    const [, id, take, spur] = pfad;
    if (!NAME_OK.test(id || "") || !TAKE_OK.test(take || "") || !NAME_OK.test(spur || "")) return json({ fehler: "Unbekannt" }, 404);
    const basis = `aufnahmen/${id}/${take}/${spur}/`;
    const objekte = await alleSchluessel(env, basis);
    const teile = objekte.filter((o) => /\/[0-9]{6}$/.test(o.key)).sort((a, b) => (a.key < b.key ? -1 : 1));
    if (!teile.length) return json({ fehler: "Keine Aufnahme" }, 404);
    const meta = (await (await env.R2.get(basis + "meta.json"))?.json()) || {};
    const istWav = (meta.mime || "").includes("wav");
    const endung = istWav ? "wav" : (meta.mime || "").includes("mp4") ? "mp4" : "webm";
    const gesamt = teile.reduce((s, t) => s + t.size, 0);
    // Die Tonspur liegt als rohe Abtastwerte im Speicher; der WAV-Kopf entsteht erst hier.
    let kopf = new Uint8Array(0);
    if (istWav) {
      const k = meta.kanaele || 1, rate = meta.rate || 48000, bits = meta.bits || 24;
      const v = new DataView(new ArrayBuffer(44));
      const text = (o, t) => [...t].forEach((z, i) => v.setUint8(o + i, z.charCodeAt(0)));
      text(0, "RIFF"); v.setUint32(4, 36 + gesamt, true); text(8, "WAVE"); text(12, "fmt ");
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true); v.setUint32(24, rate, true);
      v.setUint32(28, rate * k * bits / 8, true); v.setUint16(32, k * bits / 8, true); v.setUint16(34, bits, true);
      text(36, "data"); v.setUint32(40, gesamt, true);
      kopf = new Uint8Array(v.buffer);
    }
    const { readable, writable } = new FixedLengthStream(gesamt + kopf.byteLength);
    waitUntil((async () => {
      try {
        if (kopf.byteLength) { const w = writable.getWriter(); await w.write(kopf); w.releaseLock(); }
        for (const t of teile) {
          const o = await env.R2.get(t.key);
          if (o) await o.body.pipeTo(writable, { preventClose: true });
        }
        await writable.close();
      } catch (e) {
        await writable.abort(e).catch(() => {});
      }
    })());
    return new Response(readable, {
      headers: {
        "content-type": (meta.mime || "video/webm").split(";")[0],
        "content-disposition": `attachment; filename="${id}_${take}_${slug(meta.name || spur) || spur}.${endung}"`,
        "cache-control": "no-store",
      },
    });
  }

  return json({ fehler: "Unbekannt" }, 404);
}
