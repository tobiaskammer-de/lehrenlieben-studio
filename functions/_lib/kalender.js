// Liest den veröffentlichten Lehren-Lieben-Kalender (iCloud, nur lesend) und liefert die nächsten Termine.
// KALENDER_URL (Secret): der veröffentlichte Link des Kalenders mit https:// am Anfang.
// Alle Zeiten werden als Ortszeit Europe/Berlin behandelt ("Wanduhr"), intern als UTC-Millisekunden gerechnet.

const TAG = 86400000;
const WOCHENTAGE = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// Jetzt bzw. ein UTC-Zeitpunkt als Berliner Wanduhr
function wanduhr(utcMs) {
  const t = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date(utcMs)).reduce((o, p) => ((o[p.type] = p.value), o), {});
  return Date.UTC(+t.year, +t.month - 1, +t.day, +t.hour % 24, +t.minute);
}

// "DTSTART;TZID=Europe/Berlin:20261204T190000" → { ms, ganztag }
function zeit(zeile) {
  const [kopf, wert] = [zeile.slice(0, zeile.indexOf(":")), zeile.slice(zeile.indexOf(":") + 1).trim()];
  const m = wert.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  if (!m[4] || /VALUE=DATE(?!-TIME)/.test(kopf)) return { ms: Date.UTC(+m[1], +m[2] - 1, +m[3]), ganztag: true };
  const roh = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return { ms: m[7] ? wanduhr(roh) : roh, ganztag: false };
}

const text = (x) => x.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
const iso = (ms) => new Date(ms).toISOString().slice(0, 16);

function wiederholungen(start, regel, bis) {
  const r = Object.fromEntries(regel.split(";").map((t) => t.split("=")));
  const schritt = Math.max(1, +r.INTERVAL || 1);
  const ende = r.UNTIL ? (zeit("X:" + r.UNTIL)?.ms ?? bis) + TAG : bis;
  const anzahl = r.COUNT ? +r.COUNT : Infinity;
  const tage = r.BYDAY ? r.BYDAY.split(",").map((t) => WOCHENTAGE.indexOf(t.slice(-2))).filter((t) => t >= 0) : null;
  const aus = [];
  let gezaehlt = 0;
  const d = new Date(start);
  for (let i = 0; i < 3000 && gezaehlt < anzahl; i++) {
    let ms;
    if (r.FREQ === "DAILY") ms = start + i * schritt * TAG;
    else if (r.FREQ === "WEEKLY") {
      if (tage && tage.length) {
        // Woche für Woche alle genannten Wochentage
        const woche = Math.floor(i / tage.length), wt = [...tage].sort()[i % tage.length];
        const montag = start - ((d.getUTCDay() + 6) % 7) * TAG;
        ms = montag + woche * schritt * 7 * TAG + ((wt + 6) % 7) * TAG;
        if (ms < start) continue;
      } else ms = start + i * schritt * 7 * TAG;
    } else if (r.FREQ === "MONTHLY") ms = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i * schritt, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
    else if (r.FREQ === "YEARLY") ms = Date.UTC(d.getUTCFullYear() + i * schritt, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
    else break;
    if (ms > ende || ms > bis) break;
    gezaehlt++;
    aus.push(ms);
  }
  return aus;
}

export function termineAus(ics, tageVoraus = 60, jetztUtc = Date.now()) {
  const jetzt = wanduhr(jetztUtc);
  const von = jetzt - 3 * 3600000, bis = jetzt + tageVoraus * TAG;
  const roh = ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const ereignisse = [];
  let e = null;
  for (const zeile of roh) {
    if (zeile === "BEGIN:VEVENT") e = { exdates: [] };
    else if (zeile === "END:VEVENT") { if (e && e.start) ereignisse.push(e); e = null; }
    else if (e) {
      const name = zeile.split(/[;:]/, 1)[0];
      if (name === "SUMMARY") e.titel = text(zeile.slice(zeile.indexOf(":") + 1));
      else if (name === "DTSTART") e.start = zeit(zeile);
      else if (name === "DTEND") e.ende = zeit(zeile);
      else if (name === "RRULE") e.regel = zeile.slice(zeile.indexOf(":") + 1);
      else if (name === "UID") e.uid = zeile.slice(zeile.indexOf(":") + 1);
      else if (name === "RECURRENCE-ID") e.ersetzt = zeit(zeile);
      else if (name === "STATUS") e.status = zeile.slice(zeile.indexOf(":") + 1);
      else if (name === "EXDATE") zeile.slice(zeile.indexOf(":") + 1).split(",").forEach((w) => { const z = zeit(zeile.slice(0, zeile.indexOf(":") + 1) + w); if (z) e.exdates.push(z.ms); });
    }
  }
  // Einzelne geänderte Termine einer Serie ersetzen den Serientermin
  const ersetzt = new Set(ereignisse.filter((x) => x.ersetzt).map((x) => x.uid + "@" + x.ersetzt.ms));
  const aus = [];
  for (const x of ereignisse) {
    if (x.status === "CANCELLED") continue;
    const dauer = x.ende ? Math.max(0, x.ende.ms - x.start.ms) : x.start.ganztag ? TAG : 0;
    const starts = x.regel && !x.ersetzt ? wiederholungen(x.start.ms, x.regel, bis) : [x.start.ms];
    for (const ms of starts) {
      if (ms + dauer < von || ms > bis) continue;
      if (x.regel && (x.exdates.includes(ms) || ersetzt.has(x.uid + "@" + ms))) continue;
      aus.push({ titel: x.titel || "Termin", start: iso(ms), ende: iso(ms + dauer), ganztag: x.start.ganztag });
    }
  }
  return aus.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

export async function ladeKalender(env, tageVoraus = 60) {
  if (!env.KALENDER_URL) return { eingerichtet: false, termine: [] };
  const r = await fetch(env.KALENDER_URL, { headers: { accept: "text/calendar" }, cf: { cacheTtl: 300, cacheEverything: true } });
  if (!r.ok) throw new Error("Der Kalender ist gerade nicht erreichbar");
  return { eingerichtet: true, termine: termineAus(await r.text(), tageVoraus) };
}
