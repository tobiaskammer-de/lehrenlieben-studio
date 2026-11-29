# Lehren Lieben. Studio

Eigenes Aufnahme- und Besprechungsstudio von Lehren Lieben. (Tobias Kammer, Alexander Böhle), gedacht für `studio.lehrenlieben.de`.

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
- `/t/<kürzel>` persönlicher Link in den Teamraum

## Team-Links

Drei Secrets im Cloudflare-Pages-Projekt (lokal in `.dev.vars`, nie im Git):

- `TEAM` JSON `{"<kürzel>": "<Name>", …}`
- `TEAM_RAUM` Raumname
- `TEAM_PW` Raumpasswort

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

Ziel ist das Cloudflare-Pages-Projekt `lehrenlieben-studio` (https://lehrenlieben-studio.pages.dev). `npm run deploy` veröffentlicht als Produktion, wenn der Git-Zweig `main` heißt.
