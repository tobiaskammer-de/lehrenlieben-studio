// Leitungsseite: Sessions anlegen, Links kopieren, Aufnahmen herunterladen.
(() => {
  if (typeof daten !== "object") return location.replace("/ungueltig");
  const $ = (id) => document.getElementById(id);
  const kopf = { "x-ll-team": daten.kuerzel, "content-type": "application/json" };
  const basis = location.origin;
  $("hallo").textContent = `Hallo ${daten.name}. Hier legst du Aufnahme-Sessions an, holst die Links für Gäste und lädst die fertigen Spuren herunter.`;
  $("zumteam").href = "/t/" + daten.kuerzel;

  const el = (tag, eigenschaften = {}, ...kinder) => {
    const e = Object.assign(document.createElement(tag), eigenschaften);
    e.append(...kinder);
    return e;
  };
  const datum = (ms) => new Date(ms).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const groesse = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(2).replace(".", ",") + " GB" : Math.max(1, Math.round(b / 1048576)) + " MB");
  // Der Take-Name ist die Startzeit in Weltzeit (UTC); angezeigt wird Ortszeit.
  const takeDatum = (t) => datum(Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(9, 11), +t.slice(11, 13), +t.slice(13, 15))) + " Uhr";

  async function api(pfad, optionen = {}) {
    const r = await fetch("/api/" + pfad, { headers: kopf, cache: "no-store", ...optionen });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.fehler || "Das hat nicht geklappt");
    return d;
  }
  function melde(text) { $("fehler").textContent = text; $("fehler").hidden = !text; }

  function kopierKnopf(text, wert) {
    const k = el("button", { className: "knopf zweit klein", type: "button", textContent: text });
    k.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(wert); k.textContent = "Kopiert"; }
      catch (_) { prompt("Link kopieren:", wert); }
      setTimeout(() => (k.textContent = text), 1800);
    });
    return k;
  }

  async function zeigeAufnahmen(session, ziel) {
    ziel.replaceChildren(el("p", { className: "leise", textContent: "Aufnahmen werden geladen" }));
    try {
      const { spuren } = await api(`sessions/${session.id}/aufnahmen`);
      if (!spuren.length) return ziel.replaceChildren(el("p", { className: "leise", textContent: "Noch keine Aufnahmen" }));
      const liste = el("ul", { className: "spuren" });
      let take = "";
      for (const s of spuren) {
        if (s.take !== take) { take = s.take; liste.append(el("li", { className: "take", textContent: "Aufnahme vom " + takeDatum(take) })); }
        const laeuftNoch = session.aufnahme?.laeuft && session.aufnahme.take === s.take;
        const stand = s.fertig ? "vollständig" : laeuftNoch ? "läuft gerade" : "unvollständig";
        const format = s.breite ? ` · ${s.breite}×${s.hoehe}` : "";
        const link = el("a", { href: `/api/datei/${session.id}/${s.take}/${s.spur}?k=${encodeURIComponent(daten.kuerzel)}`, textContent: "Herunterladen" });
        liste.append(el("li", {}, el("span", {}, el("strong", { textContent: s.name }), el("small", { textContent: `${groesse(s.bytes)}${format} · ${stand}` })), link));
      }
      ziel.replaceChildren(liste);
    } catch (e) { ziel.replaceChildren(el("p", { className: "leise", textContent: e.message })); }
  }

  function karte(session) {
    const gast = `${basis}/gast?f=${session.id}#k=${session.pw}`;
    const check = `${basis}/check?f=${session.id}#k=${session.pw}`;
    const raum = `/gast?f=${session.id}#k=${session.pw}&h=${daten.kuerzel}`;
    const aufnahmen = el("div", { className: "aufnahmen" });
    const neuPw = el("button", { className: "textknopf", type: "button", textContent: "Neues Passwort" });
    neuPw.addEventListener("click", async () => {
      if (!confirm("Neues Passwort erzeugen? Die bisherigen Links für Gäste gelten danach nicht mehr.")) return;
      try { await api(`sessions/${session.id}/passwort`, { method: "POST" }); lade(); } catch (e) { melde(e.message); }
    });
    const weg = el("button", { className: "textknopf", type: "button", textContent: "Session löschen" });
    weg.addEventListener("click", async () => {
      if (!confirm(`„${session.titel}“ mit allen Aufnahmen endgültig löschen? Das lässt sich nicht rückgängig machen.`)) return;
      try { await api(`sessions/${session.id}`, { method: "DELETE" }); lade(); } catch (e) { melde(e.message); }
    });
    const neuLaden = el("button", { className: "textknopf", type: "button", textContent: "Aufnahmen aktualisieren" });
    neuLaden.addEventListener("click", () => zeigeAufnahmen(session, aufnahmen));
    zeigeAufnahmen(session, aufnahmen);
    return el("section", { className: "session" },
      el("h2", { textContent: session.titel }),
      el("p", { className: "leise", textContent: `angelegt am ${datum(session.erstellt)} von ${session.von}` + (session.aufnahme?.laeuft ? " · Aufnahme läuft" : "") }),
      el("div", { className: "knopfzeile" },
        el("a", { className: "knopf klein", href: raum, textContent: "Raum öffnen" }),
        kopierKnopf("Gastlink kopieren", gast),
        kopierKnopf("Link zum Technik-Check kopieren", check)),
      aufnahmen,
      el("div", { className: "textzeile" }, neuLaden, neuPw, weg));
  }

  async function lade() {
    melde("");
    try {
      const { sessions } = await api("sessions");
      $("liste").replaceChildren(...(sessions.length ? sessions.map(karte) : [el("p", { className: "leise", textContent: "Noch keine Session angelegt" })]));
    } catch (e) { melde(e.message); }
  }

  $("neu").addEventListener("submit", async (e) => {
    e.preventDefault();
    const titel = $("titel").value.trim();
    if (!titel) return;
    try { await api("sessions", { method: "POST", body: JSON.stringify({ titel }) }); $("titel").value = ""; lade(); }
    catch (err) { melde(err.message); }
  });
  lade();
})();
