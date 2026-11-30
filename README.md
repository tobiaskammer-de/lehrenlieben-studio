# Lehren Lieben. Studio

Eigenes Aufnahme- und Besprechungsstudio von Lehren Lieben. (Tobias Kammer, Alexander Böhle), live unter https://studio.lehrenlieben.de.

Die Raum-Technik stammt aus dem Open-Source-Projekt von Steve Seguin (github.com/steveseguin/vdo.ninja, AGPL-3.0). Dieses Repo ist eine veränderte Fassung davon und steht deshalb ebenfalls unter **AGPL-3.0** (`upstream/LICENCE.md`, `upstream/AGPLv3.md`). Es besteht keine Verbindung zum Originalprojekt, dessen Name und Logo werden hier nicht verwendet.

Nicht unter der AGPL stehen das Logo und die Wortmarke von Lehren Lieben. (`branding/site/img/`): Sie gehören Lehren Lieben. und dürfen nicht für andere Angebote verwendet werden. Die Schriften Nunito und Playfair Display stehen unter der SIL Open Font License (`branding/site/fonts/`).

## Aufbau

| Ordner | Inhalt |
|---|---|
| `upstream/` | Originalcode, unverändert, Version siehe `UPSTREAM_VERSION` |
| `branding/site/` | unsere Seiten: Start, Technik-Check, Gast-Empfang, Teamraum |
| `branding/app/app.css` | Farben und Schriften für die Raum-Ansicht |
| `branding/de-overrides.json` | eigene deutsche Texte in der Raum-Ansicht |
| `functions/t/[kuerzel].js` | prüft die persönlichen Team-Links |
| `tools/bauen.py` | legt `branding/` über `upstream/`, Ergebnis in `dist/` |
| `tools/update.sh` | holt eine neue Originalversion und baut neu |

Die Raum-Ansicht liegt unter `/app/` und wird von unseren Seiten eingebettet. Im Original ändern wir nur wenige Stellen (Titel, Kopfzeile, ein Stylesheet). `bauen.py` bricht ab, wenn eine dieser Stellen nach einem Update nicht mehr passt.

## Seiten

- `/` Startseite
- `/check` Technik-Check für Gäste in fünf Schritten (Kamera, Mikrofon mit Probeaufnahme, Kopfhörer). Läuft ganz im Browser, es wird nichts hochgeladen.
- `/gast?f=<folge>#k=<passwort>` Empfang für Gäste, danach der Aufnahmeraum
- `/check?f=<folge>#k=<passwort>` Technik-Check, der am Ende direkt ins Studio führt
- `/t/<kürzel>` persönlicher Link in den Teamraum. Er merkt sich das Gerät (Cookie `ll_ich`).
- `/teamraum` kurzer Weg in den Teamraum für Geräte, die den persönlichen Link schon einmal geöffnet haben
- `/verwaltung` Verwaltung fürs Team: Sessions anlegen, Links für Gäste kopieren, Aufnahmen herunterladen, Passwort der Session erneuern, Session löschen. Zugang auf jedem Gerät mit dem Verwaltungspasswort (Secret `LEITUNG_PW`, danach Cookie `ll_leitung` für 30 Tage). Nach fünf Fehlversuchen von einer Internetadresse ist die Anmeldung von dort 15 Minuten gesperrt, nach 30 Fehlversuchen von unbekannten Geräten insgesamt für alle unbekannten Geräte (Zähler in R2 unter `sperre/`). `/Verwaltung` und der alte Weg `/t/<kürzel>/leitung` leiten dorthin weiter.

## Kalender und Einladungsmail

- **Kalender:** Die Verwaltung zeigt die nächsten 60 Tage des Lehren-Lieben-Kalenders (`functions/_lib/kalender.js`). Gelesen wird der veröffentlichte Link des iCloud-Kalenders (Secret `KALENDER_URL`, nur lesend, fünf Minuten zwischengespeichert). Eintragen kann die Seite dort nichts; je Session gibt es eine Kalenderdatei (`/api/sessions/<id>/termin.ics`).
- **Session mit Gast:** Beim Anlegen lassen sich Name, Termin, Mailadresse, Du/Sie und die Anredezeile eintragen.
- **Einladungsmail:** `functions/_lib/einladung.js` baut Betreff, gestaltete Fassung und Textfassung. Die Verwaltung zeigt sie als Vorschau. Verschickt wird nur auf Knopfdruck und nur, wenn die Secrets `RESEND_API_KEY` und `MAIL_FROM` gesetzt sind (optional `MAIL_REPLY_TO`, `MAIL_KOPIE`). Ohne sie bleibt es bei der Vorschau. Absender ist „Alex und Tobi von Lehren Lieben.“ über hallo@tobiaskammer.de (die einzige beim Maildienst eingerichtete Domain), Antworten und eine Blindkopie gehen an dieselbe Adresse. Nach dem Setzen eines Secrets einmal neu veröffentlichen (`npm run deploy`), erst dann gilt es. Nach dem Anlegen einer Session mit Gast, Termin und Mailadresse öffnet sich die Einladung von selbst.

## Aufnahme und Backend

Jede Person im Aufnahmeraum zeichnet ihre eigene Kamera und ihr eigenes Mikrofon **lokal** auf (`branding/site/aufnahme.js`) und lädt die Teile laufend hoch. Je Person entstehen zwei Spuren:

- Bild mit Ton als MP4 (H.264, bis 1080p, 8 Mbit/s; Ton AAC 320 kbit/s), sonst WebM
- der Ton allein, verlustfrei als WAV (24 Bit, Abtastrate des Geräts, `ton-worklet.js`). Im Speicher liegen die rohen Abtastwerte, den WAV-Kopf setzt der Download davor.

Im Aufnahmeraum sind Echo-Unterdrückung, Rauschfilter und automatische Lautstärke des Browsers aus (`aec=0`, `denoise=0`, `autogain=0`). Deshalb sind Kopfhörer für alle Pflicht. Im Teamraum bleiben die Filter an. Start und Stopp gibt die Leitung im Raum für alle vor. Bricht ein Browser ab, bleibt alles erhalten, was bis dahin hochgeladen war.

Das Backend ist eine Pages Function (`functions/api/[[pfad]].js`) mit einem R2-Speicher (`lehrenlieben-studio`, Speicherort EU, Binding `R2`):

```
sessions/<id>.json                        Session: Titel, Passwort, Aufnahme-Zustand
aufnahmen/<id>/<take>/<spur>/meta.json    Name, Format, Auflösung, Startzeit (Serveruhr, ms)
aufnahmen/<id>/<take>/<spur>/000000 …     Teile in Reihenfolge
aufnahmen/<id>/<take>/<spur>/fertig.json  Spur vollständig hochgeladen
```

Der Download (`/api/datei/<id>/<take>/<spur>?k=<kürzel>`) hängt die Teile zu einer Datei aneinander. Die Startzeiten in `meta.json` erlauben es, die Spuren im Schnitt zueinander auszurichten (Genauigkeit etwa eine Zehntelsekunde).

Zugriff: Verwaltung, Start und Stopp der Aufnahme sowie Downloads nur nach Anmeldung mit dem Verwaltungspasswort. Das Geräte-Cookie vom persönlichen Team-Link liefert dabei nur den Namen. Gäste kommen nur mit dem Session-Passwort (`x-ll-pw`) hinein und dürfen nur den Zustand lesen und ihre eigene Spur hochladen. Wer in der Verwaltung angemeldet ist und einen Session-Link öffnet, leitet die Session.

## Team-Links

Secrets im Cloudflare-Pages-Projekt (lokal in `.dev.vars`, nie im Git, das Repo ist öffentlich):

- `TEAM` JSON `{"<kürzel>": "<Name>", …}`
- `TEAM_RAUM` Raumname
- `TEAM_PW` Raumpasswort
- `LEITUNG_PW` Passwort für die Verwaltung. Ändern meldet alle angemeldeten Geräte ab.

Link verloren: Kürzel in `TEAM` ersetzen, die anderen Links bleiben gültig. Passwort tauschen: `TEAM_PW` ändern, niemand braucht einen neuen Link.

## Lokal starten

```bash
npm install
npm run dev
```

Dann http://localhost:8795. Kamera und Mikrofon brauchen einen echten Browser.

## Update auf eine neue Originalversion

```bash
tools/update.sh v30.2
```

Danach lokal Teamraum, Gastlink und Technik-Check durchklicken, erst dann veröffentlichen.

## Veröffentlichen

```bash
npm run deploy
```

Ziel ist das Cloudflare-Pages-Projekt `lehrenlieben-studio` (https://studio.lehrenlieben.de, auch https://lehrenlieben-studio.pages.dev). Die Domain hängt über einen CNAME `studio` → `lehrenlieben-studio.pages.dev` im Wix-DNS von lehrenlieben.de. `npm run deploy` veröffentlicht als Produktion, wenn der Git-Zweig `main` heißt.
