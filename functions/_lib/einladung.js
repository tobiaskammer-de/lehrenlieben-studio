// Einladungsmail an den Gast einer Session: Betreff, gestaltete Fassung (HTML) und reine Textfassung.
// Wortlaut von Tobias am 30.11.2026 freigegeben (mit dem Schlusssatz „Wir freuen uns auf das Gespräch“).

const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const TEXTE = {
  du: {
    einstieg: "wir freuen uns total, dass du bei einem Podcast-Gespräch mit uns dabei bist! =) Wir nehmen am {{datum}} um {{uhrzeit}} Uhr auf. Plane etwa eine Stunde ein, wir starten locker mit einem kurzen Vorgespräch.",
    wir: "Wir sind Alex und Tobi, zwei Lehrer, die nach 15 Jahren Berufserfahrung immer noch gerne in die Schule gehen. Meistens jedenfalls. Im Podcast geht es uns um die schönen Seiten des Berufs.",
    technikTitel: "Das brauchst du",
    check: "Eine Profi-Ausstattung brauchst du nicht. Klick dich vorab in drei Minuten durch unseren Technik-Check (Kamera, Mikrofon mit Probeaufnahme, Kopfhörer), dann weißt du, dass am Aufnahmetag alles läuft.",
    tag: "Öffne den Link etwa zehn Minuten vorher: Dein Name steht schon da, du erlaubst nur noch Kamera und Mikrofon. Aufgenommen wird erst, wenn wir es ansagen. Bild und Ton werden bei dir auf dem Gerät aufgezeichnet und zu uns hochgeladen. Lass das Fenster nach dem Gespräch deshalb bitte offen, bis oben „Aufnahme hochgeladen“ steht.",
    schluss: "Sollte vorher noch etwas sein, antworte einfach auf diese Mail. Wir freuen uns auf das Gespräch mit dir!",
    gruss: "Alex und Tobi",
  },
  sie: {
    einstieg: "wir freuen uns sehr, dass Sie bei einem Podcast-Gespräch mit uns dabei sind! Wir nehmen am {{datum}} um {{uhrzeit}} Uhr auf. Planen Sie etwa eine Stunde ein, wir starten locker mit einem kurzen Vorgespräch.",
    wir: "Wir sind Alexander Böhle und Tobias Kammer, zwei Lehrer, die nach 15 Jahren Berufserfahrung immer noch gerne in die Schule gehen. Meistens jedenfalls. Im Podcast geht es uns um die schönen Seiten des Berufs.",
    technikTitel: "Das brauchen Sie",
    check: "Eine Profi-Ausstattung brauchen Sie nicht. Klicken Sie sich vorab in drei Minuten durch unseren Technik-Check (Kamera, Mikrofon mit Probeaufnahme, Kopfhörer), dann wissen Sie, dass am Aufnahmetag alles läuft.",
    tag: "Öffnen Sie den Link etwa zehn Minuten vorher: Ihr Name steht schon da, Sie erlauben nur noch Kamera und Mikrofon. Aufgenommen wird erst, wenn wir es ansagen. Bild und Ton werden bei Ihnen auf dem Gerät aufgezeichnet und zu uns hochgeladen. Lassen Sie das Fenster nach dem Gespräch deshalb bitte offen, bis oben „Aufnahme hochgeladen“ steht.",
    schluss: "Sollte vorher noch etwas sein, antworten Sie einfach auf diese Mail. Wir freuen uns auf das Gespräch mit Ihnen!",
    gruss: "Alexander Böhle und Tobias Kammer",
  },
};
const TECHNIK = [
  "Computer oder Laptop mit Chrome oder Edge, bitte kein Smartphone",
  "Kopfhörer sind Pflicht: Wir nehmen den Ton ungefiltert auf, ohne sie gibt es Echo",
  "Webcam, am besten auf Augenhöhe",
  "Stabiles Internet (LAN ist perfekt, gutes WLAN geht auch)",
  "Ruhiger Raum, Fenster zu, keine lauten Geräte",
  "Kein Konto, keine Installation: Unser Studio läuft im Browser",
];
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const TAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

export function einladung(s, basis) {
  if (!s.termin || !s.gast?.name) return null;
  const [j, m, t] = s.termin.slice(0, 10).split("-").map(Number);
  const datum = `${TAGE[new Date(Date.UTC(j, m - 1, t)).getUTCDay()]}, ${t}. ${MONATE[m - 1]}`;
  const uhrzeit = s.termin.slice(11);
  const form = s.gast.form === "sie" ? "sie" : "du";
  const T = TEXTE[form];
  const anrede = s.gast.anrede || (form === "sie" ? `Hallo ${s.gast.name},` : `Hallo ${s.gast.name.split(" ")[0]},`);
  const check = `${basis}/check?f=${s.id}#k=${s.pw}`, raum = `${basis}/gast?f=${s.id}#k=${s.pw}`;
  const einstieg = T.einstieg.replace("{{datum}}", datum).replace("{{uhrzeit}}", uhrzeit);
  const betreff = `Studio-Link für ${datum}, ${uhrzeit} Uhr: Podcastaufnahme mit Alex und Tobi`;

  const text = [
    anrede, "", einstieg, "", T.wir, "", T.technikTitel + ":", ...TECHNIK.map((p) => "- " + p), "",
    T.check, "Technik-Check starten: " + check, "", "Am Aufnahmetag:", T.tag, "", `TERMIN: ${datum}, ${uhrzeit} Uhr`, "Ins Studio: " + raum, "",
    T.schluss, "", "Herzliche Grüße", T.gruss, "", "Lehren Lieben. · https://lehrenlieben.de",
  ].join("\n");

  // Farben und Schriften wie lehrenlieben.de; Tabellen, damit es in allen Mailprogrammen hält.
  const serif = "'Playfair Display', Georgia, 'Times New Roman', serif", sans = "Nunito, 'Helvetica Neue', Helvetica, Arial, sans-serif";
  const absatz = (x) => `<p style="margin:0 0 16px;font-family:${sans};font-size:17px;line-height:1.65;color:#4A3F35;">${esc(x)}</p>`;
  // Termin fett im Einstieg und noch einmal groß über dem Studio-Knopf
  const wann = `${datum} um ${uhrzeit} Uhr`;
  const einstiegHtml = `<p style="margin:0 0 16px;font-family:${sans};font-size:17px;line-height:1.65;color:#4A3F35;">${esc(einstieg).replace(esc(wann), `<strong style="color:#2A2018;">${esc(wann)}</strong>`)}</p>`;
  const terminZeile = `<p style="margin:4px 0 12px;font-family:${sans};font-size:20px;line-height:1.4;color:#2A2018;font-weight:800;">${esc(datum)}, ${esc(uhrzeit)} Uhr</p>`;
  const titel = (x) => `<h2 style="margin:30px 0 12px;font-family:${serif};font-size:22px;line-height:1.25;color:#2A2018;font-weight:700;">${esc(x)}</h2>`;
  const knopf = (label, ziel, farbe) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 8px;"><tr><td style="border-radius:100px;background:${farbe};"><a href="${esc(ziel)}" style="display:inline-block;padding:14px 32px;font-family:${sans};font-size:17px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:100px;">${esc(label)}</a></td></tr></table>`;
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(betreff)}</title></head>
<body style="margin:0;padding:0;background:#FDF8F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDF8F2;"><tr><td align="center" style="padding:36px 16px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
<tr><td style="padding:0 6px 26px;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:14px;"><img src="${basis}/img/logo-256.png" width="56" height="53" alt="" style="display:block;border:0;"></td>
    <td style="font-family:${serif};font-size:24px;font-weight:700;letter-spacing:1.5px;color:#2A2018;text-transform:uppercase;">Lehren <span style="color:#E8953A;">Lieben.</span></td>
  </tr></table>
</td></tr>
<tr><td style="background:#ffffff;border-radius:20px;padding:34px 34px 30px;">
  ${absatz(anrede)}${einstiegHtml}${absatz(T.wir)}
  ${titel(T.technikTitel)}
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#F5EEE4;border-radius:14px;"><tr><td style="padding:16px 20px 6px;">
    ${TECHNIK.map((p) => `<p style="margin:0 0 10px;font-family:${sans};font-size:16px;line-height:1.5;color:#2A2018;"><span style="color:#E8953A;font-weight:700;">•</span>&nbsp; ${esc(p)}</p>`).join("")}
  </td></tr></table>
  <div style="height:22px;line-height:22px;">&nbsp;</div>
  ${absatz(T.check)}${knopf("Technik-Check starten", check, "#E8953A")}
  ${titel("Am Aufnahmetag")}${absatz(T.tag)}${terminZeile}${knopf("Ins Studio", raum, "#25B397")}
  <div style="height:18px;line-height:18px;">&nbsp;</div>
  ${absatz(T.schluss)}
  <p style="margin:0;font-family:${sans};font-size:17px;line-height:1.65;color:#4A3F35;">Herzliche Grüße<br><strong style="color:#2A2018;">${esc(T.gruss)}</strong></p>
</td></tr>
<tr><td align="center" style="padding:22px 10px 0;font-family:${sans};font-size:13px;line-height:1.6;color:#9A8F87;">
  Lehren Lieben. · <a href="https://lehrenlieben.de" style="color:#9A8F87;">lehrenlieben.de</a> · <a href="https://lehrenlieben.de/impressum" style="color:#9A8F87;">Impressum</a>
</td></tr>
</table></td></tr></table></body></html>`;
  return { betreff, html, text, an: s.gast.mail || "", form };
}

// Versand über Resend. Braucht die Secrets RESEND_API_KEY und MAIL_FROM (optional MAIL_REPLY_TO, MAIL_KOPIE).
export const versandEingerichtet = (env) => !!(env.RESEND_API_KEY && env.MAIL_FROM);

export async function sende(env, mail) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM, to: [mail.an], subject: mail.betreff, html: mail.html, text: mail.text,
      ...(env.MAIL_REPLY_TO ? { reply_to: env.MAIL_REPLY_TO } : {}), ...(env.MAIL_KOPIE ? { bcc: env.MAIL_KOPIE.split(",").map((x) => x.trim()) } : {}),
    }),
  });
  if (!r.ok) throw new Error("Die Mail konnte nicht verschickt werden (" + r.status + ")");
  return true;
}
