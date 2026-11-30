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
    const mailKnopf = el("button", { className: "knopf zweit klein", type: "button", textContent: session.einladung ? "Einladung (gesendet)" : "Einladung ansehen" });
    mailKnopf.addEventListener("click", () => zeigeEinladung(session));
    return el("section", { className: "session" },
      el("h2", { textContent: session.titel }),
      ...(angaben.length ? [termin] : []),
      el("p", { className: "leise", textContent: `angelegt am ${datum(session.erstellt)} von ${session.von}` + (session.aufnahme?.laeuft ? " · Aufnahme läuft" : "") }),
      el("div", { className: "knopfzeile" },
        el("a", { className: "knopf klein", href: raum, textContent: "Raum öffnen" }),
        kopierKnopf("Gastlink kopieren", gast),
        kopierKnopf("Link zum Technik-Check kopieren", check),
        ...(session.termin && session.gast?.name ? [mailKnopf] : [])),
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

  // ── Einladungsmail: Vorschau und Versand ──
  const mailFenster = $("mail-fenster");
  let mailSession = null;
  async function zeigeEinladung(session) {
    mailSession = session;
    $("mailfehler").hidden = true;
    try {
      const m = await api(`sessions/${session.id}/einladung`);
      $("mail-kopf").textContent = `An: ${m.an || "keine Mailadresse eingetragen"} · Betreff: ${m.betreff}`;
      $("mail-vorschau").srcdoc = m.html;
      const knopf = $("mail-senden");
      knopf.disabled = !m.versand || !m.an;
      knopf.textContent = m.gesendet ? "Noch einmal senden" : "Jetzt senden";
      if (m.gesendet) { $("mailfehler").textContent = `Gesendet am ${datum(m.gesendet.am)} von ${m.gesendet.von}.`; $("mailfehler").hidden = false; }
      else if (!m.versand) { $("mailfehler").textContent = "Der Mailversand ist noch nicht eingerichtet. Die Vorschau zeigt, was der Gast bekäme."; $("mailfehler").hidden = false; }
      mailFenster.showModal();
    } catch (e) { melde(e.message); }
  }
  $("mail-zu").addEventListener("click", () => mailFenster.close());
  $("mail-senden").addEventListener("click", async () => {
    if (!mailSession || !confirm(`Einladung jetzt an ${mailSession.gast.mail} senden?`)) return;
    $("mail-senden").disabled = true;
    try {
      await api(`sessions/${mailSession.id}/einladung`, { method: "POST" });
      mailFenster.close(); lade();
    } catch (e) { $("mailfehler").textContent = e.message; $("mailfehler").hidden = false; $("mail-senden").disabled = false; }
  });

  // ── Kalender ──
  async function ladeKalender() {
    const ziel = $("termine");
    try {
      const k = await api("kalender");
      if (!k.eingerichtet) return ziel.replaceChildren(el("p", { className: "leise", textContent: "Der Kalender ist noch nicht verbunden" }));
      if (!k.termine.length) return ziel.replaceChildren(el("p", { className: "leise", textContent: "In den nächsten Wochen steht nichts im Kalender" }));
      const liste = el("ul", { className: "termine" });
      const heute = new Date().toLocaleDateString("sv-SE");
      let tag = "";
      k.termine.forEach((t, i) => {
        const d = new Date(t.start + ":00");
        const eigenerTag = t.start.slice(0, 10) !== tag; tag = t.start.slice(0, 10);
        const wann = t.ganztag ? "ganztägig" : `${t.start.slice(11)}–${t.ende.slice(11)}`;
        const zeile = el("li", { className: (eigenerTag ? "neu" : "") + (tag === heute ? " heute" : "") },
          el("span", { className: "tag", textContent: eigenerTag ? d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }) : "" }),
          el("span", { className: "zeit", textContent: wann }), el("span", { className: "was", textContent: t.titel }));
        if (i >= 8) zeile.hidden = true;
        liste.append(zeile);
      });
      ziel.replaceChildren(liste);
      if (k.termine.length > 8) {
        const mehr = el("button", { className: "textknopf", type: "button", textContent: `Alle ${k.termine.length} Termine der nächsten 60 Tage zeigen` });
        mehr.addEventListener("click", () => { liste.querySelectorAll("li").forEach((z) => (z.hidden = false)); mehr.remove(); });
        ziel.append(mehr);
      }
    } catch (e) { ziel.replaceChildren(el("p", { className: "leise", textContent: e.message })); }
  }

  async function lade() {
    melde("");
    try {
      const { sessions } = await api("sessions");
      $("drin").hidden = false; $("abmelden").hidden = false;
      ladeKalender();
      $("liste").replaceChildren(...(sessions.length ? sessions.map(karte) : [el("p", { className: "leise", textContent: "Noch keine Session angelegt" })]));
    } catch (e) { if (e.message !== "Bitte anmelden") melde(e.message); }
  }

  // „Neue Session anlegen“ öffnet ein Fenster über der Seite.
  const fenster = $("neu-fenster");
  // Anredezeile schlägt sich selbst vor, bis jemand sie von Hand ändert.
  let anredeAngefasst = false;
  const anredeVorschlag = () => {
    if (anredeAngefasst) return;
    const name = $("gastname").value.trim();
    if (!name) { $("anrede").value = ""; return; }
    $("anrede").value = $("form").value === "sie" ? `Hallo, Frau/Herr ${name.split(" ").slice(-1)[0]},` : `Hallo ${name.split(" ")[0]},`;
  };
  $("gastname").addEventListener("input", anredeVorschlag);
  $("form").addEventListener("change", anredeVorschlag);
  $("anrede").addEventListener("input", () => { anredeAngefasst = true; });
  $("zuneu").addEventListener("click", (e) => {
    e.preventDefault();
    $("neufehler").hidden = true;
    for (const feld of ["titel", "gastname", "datum", "uhrzeit", "gastmail", "anrede"]) $(feld).value = "";
    $("form").value = "du"; anredeAngefasst = false;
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
      const eingabe = { titel, gastName: $("gastname").value.trim(), gastMail: $("gastmail").value.trim(), termin: datum ? `${datum}T${uhrzeit}` : "", form: $("form").value, anrede: $("anrede").value.trim() };
      if (/Frau\/Herr/.test(eingabe.anrede)) throw new Error("Bitte in der Anrede „Frau“ oder „Herr“ auswählen");
      const { session: neu } = await api("sessions", { method: "POST", body: JSON.stringify(eingabe) });
      fenster.close();
      await lade();
      // Mit Gast, Termin und Mailadresse geht es direkt zur Einladung: ansehen und mit einem Klick senden.
      if (neu.gast?.name && neu.gast?.mail && neu.termin) zeigeEinladung(neu);
      else $("sessions").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) { $("neufehler").textContent = err.message; $("neufehler").hidden = false; }
  });

  // Start: Ist das Gerät bekannt? Ist es schon angemeldet?
  (async () => {
    const ich = await fetch("/api/ich", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    $("hallo").textContent = `Hallo${ich.name ? " " + ich.name : ""}. Hier legst du Sessions an, holst die Links für Gäste und lädst die fertigen Spuren herunter.`;
    if (ich.angemeldet) lade(); else zeigeAnmeldung();
  })();
})();
