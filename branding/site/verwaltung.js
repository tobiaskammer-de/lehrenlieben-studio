// Verwaltung: Sessions anlegen, Links kopieren, Aufnahmen herunterladen.
// Zugang mit dem Verwaltungspasswort. Den Namen kennt der Server nur auf Geräten mit persönlichem Team-Link.
(() => {
  const $ = (id) => document.getElementById(id);
  const kopf = { "content-type": "application/json" };
  const basis = location.origin;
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
    if (r.status === 401) { zeigeAnmeldung(); throw new Error("Bitte anmelden"); }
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
        const istTon = (s.mime || "").includes("wav");
        const format = istTon ? ` · WAV ${s.rate / 1000} kHz, ${s.bits} Bit, ${s.kanaele === 2 ? "Stereo" : "Mono"}` : s.breite ? ` · ${s.breite}×${s.hoehe}` : "";
        const link = el("a", { href: `/api/datei/${session.id}/${s.take}/${s.spur}`, textContent: "Herunterladen" });
        liste.append(el("li", {}, el("span", {}, el("strong", { textContent: istTon ? s.name + " · nur Ton, verlustfrei" : s.name + " · Bild und Ton" }), el("small", { textContent: `${groesse(s.bytes)}${format} · ${stand}` })), link));
      }
      ziel.replaceChildren(liste);
    } catch (e) { ziel.replaceChildren(el("p", { className: "leise", textContent: e.message })); }
  }

  function karte(session) {
    const gast = `${basis}/gast?f=${session.id}#k=${session.pw}`;
    const check = `${basis}/check?f=${session.id}#k=${session.pw}`;
    const raum = `/gast?f=${session.id}#k=${session.pw}`;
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
    const angaben = [];
    if (session.gast?.name) angaben.push("Gast: " + session.gast.name + (session.gast.mail ? " (" + session.gast.mail + ")" : ""));
    if (session.termin) {
      const t = new Date(session.termin);
      angaben.push("Aufnahme am " + t.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }) + ", " + session.termin.slice(11) + " Uhr");
    }
    const termin = el("p", { className: "angaben", textContent: angaben.join(" · ") });
    if (session.termin) termin.append(" · ", el("a", { href: `/api/sessions/${session.id}/termin.ics`, textContent: "In den Kalender eintragen" }));
    return el("section", { className: "session" },
      el("h2", { textContent: session.titel }),
      ...(angaben.length ? [termin] : []),
      el("p", { className: "leise", textContent: `angelegt am ${datum(session.erstellt)} von ${session.von}` + (session.aufnahme?.laeuft ? " · Aufnahme läuft" : "") }),
      el("div", { className: "knopfzeile" },
        el("a", { className: "knopf klein", href: raum, textContent: "Raum öffnen" }),
        kopierKnopf("Gastlink kopieren", gast),
        kopierKnopf("Link zum Technik-Check kopieren", check)),
      aufnahmen,
      el("div", { className: "textzeile" }, neuLaden, neuPw, weg));
  }

  function zeigeAnmeldung() {
    $("drin").hidden = true; $("abmelden").hidden = true;
    $("anmeldung").hidden = false;
    $("passwort").focus();
  }
  $("anmeldung").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("anmeldefehler").hidden = true;
    const r = await fetch("/api/anmelden", { method: "POST", headers: kopf, body: JSON.stringify({ passwort: $("passwort").value }) }).catch(() => null);
    $("passwort").value = "";
    if (r && r.ok) { $("anmeldung").hidden = true; lade(); }
    else {
      $("anmeldefehler").textContent = r && r.status === 429 ? "Zu viele Versuche. Bitte probier es in einer Viertelstunde noch einmal." : "Das Passwort stimmt nicht";
      $("anmeldefehler").hidden = false;
    }
  });
  $("abmelden").addEventListener("click", async () => {
    await fetch("/api/abmelden", { method: "POST", headers: kopf }).catch(() => {});
    $("liste").replaceChildren();
    zeigeAnmeldung();
  });

  async function lade() {
    melde("");
    try {
      const { sessions } = await api("sessions");
      $("drin").hidden = false; $("abmelden").hidden = false;
      $("liste").replaceChildren(...(sessions.length ? sessions.map(karte) : [el("p", { className: "leise", textContent: "Noch keine Session angelegt" })]));
    } catch (e) { if (e.message !== "Bitte anmelden") melde(e.message); }
  }

  // „Neue Session anlegen“ öffnet ein Fenster über der Seite.
  const fenster = $("neu-fenster");
  $("zuneu").addEventListener("click", (e) => {
    e.preventDefault();
    $("neufehler").hidden = true;
    for (const feld of ["titel", "gastname", "datum", "uhrzeit", "gastmail"]) $(feld).value = "";
    fenster.showModal();
    $("titel").focus();
  });
  $("neu-zu").addEventListener("click", () => fenster.close());
  fenster.addEventListener("click", (e) => { if (e.target === fenster) fenster.close(); });   // Klick neben das Fenster schließt es

  $("neu").addEventListener("submit", async (e) => {
    e.preventDefault();
    const titel = $("titel").value.trim();
    if (!titel) return;
    try {
      const datum = $("datum").value, uhrzeit = $("uhrzeit").value;
      if (!!datum !== !!uhrzeit) throw new Error("Bitte Datum und Uhrzeit zusammen eintragen");
      const eingabe = { titel, gastName: $("gastname").value.trim(), gastMail: $("gastmail").value.trim(), termin: datum ? `${datum}T${uhrzeit}` : "" };
      await api("sessions", { method: "POST", body: JSON.stringify(eingabe) });
      fenster.close();
      await lade();
      $("sessions").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) { $("neufehler").textContent = err.message; $("neufehler").hidden = false; }
  });

  // Start: Ist das Gerät bekannt? Ist es schon angemeldet?
  (async () => {
    const ich = await fetch("/api/ich", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    $("hallo").textContent = `Hallo${ich.name ? " " + ich.name : ""}. Hier legst du Sessions an, holst die Links für Gäste und lädst die fertigen Spuren herunter.`;
    if (ich.angemeldet) lade(); else zeigeAnmeldung();
  })();
})();
