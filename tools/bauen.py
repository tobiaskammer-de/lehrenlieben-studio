#!/usr/bin/env python3
"""Baut dist/ aus upstream/ (VDO.Ninja, unverändert) und branding/ (unsere Schicht).

Aufruf: python3 tools/bauen.py
Jede Ersetzung muss genau so oft treffen wie erwartet. Trifft sie nicht,
bricht der Bau ab: Dann hat sich upstream geändert und die Stelle muss
hier nachgezogen werden.
"""
import json
import shutil
import sys
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
UPSTREAM = WURZEL / "upstream"
BRANDING = WURZEL / "branding"
DIST = WURZEL / "dist"
APP = DIST / "app"

NAME = "Lehren Lieben. Studio"
QUELLCODE = "https://github.com/tobiaskammer-de/lehrenlieben-studio"

# Nicht mit ausliefern: Doku und Beispiele, die niemand im Studio braucht.
WEG = shutil.ignore_patterns(
    "examples", "rawdoc.md", "README.md", "CONTRIBUTING.md", "IFRAME.md",
    "install.md", "turnserver.md", "turn-credentials-php.sample", "robots.txt",
    "*.md.bak", ".git*",
)


def ersetze(text, alt, neu, anzahl=1, wo=""):
    n = text.count(alt)
    if n != anzahl:
        sys.exit(f"Bau abgebrochen: «{alt[:60]}» {n}× gefunden, erwartet {anzahl}× ({wo})")
    return text.replace(alt, neu)


def app_index():
    p = APP / "index.html"
    t = p.read_text(encoding="utf-8")
    w = "app/index.html"
    t = ersetze(t, "<title>VDO.Ninja</title>", f"<title>{NAME}</title>", wo=w)
    t = ersetze(t, 'name="title" content="VDO.Ninja"', f'name="title" content="{NAME}"', wo=w)
    t = ersetze(t, '<meta name="sourcecode" content="https://github.com/steveseguin/vdo.ninja" />',
                f'<meta name="sourcecode" content="{QUELLCODE}" />', wo=w)
    t = ersetze(t, '<link rel="canonical" href="https://vdo.ninja/">', "", wo=w)
    t = ersetze(t, '<link rel="me" href="https://vdo.ninja/about" />', "", wo=w)
    for alt in ('content="VDO.Ninja">',):
        t = t.replace(alt, f'content="{NAME}">')
    t = ersetze(t, '<span id="qos">V</span>DO.Ninja', '<span id="qos">L</span>ehren Lieben.', wo=w)
    t = ersetze(t, 'session.defaultPassword = "someEncryptionKey123";',
                'session.defaultPassword = "LehrenLiebenStudio2026";', wo=w)
    kopf = (
        '\t\t<meta name="robots" content="noindex, nofollow" />\n'
        '\t\t<link rel="stylesheet" href="./ll/app.css" />\n'
        '\t</head>'
    )
    t = ersetze(t, "</head>", kopf, wo=w)
    p.write_text(t, encoding="utf-8")


def uebersetzung():
    """Legt unsere deutschen Texte über die mitgelieferte Übersetzung."""
    p = APP / "translations" / "de.json"
    de = json.loads(p.read_text(encoding="utf-8"))
    extra = json.loads((BRANDING / "de-overrides.json").read_text(encoding="utf-8"))
    for bereich, eintraege in extra.items():
        de.setdefault(bereich, {}).update(eintraege)
    p.write_text(json.dumps(de, ensure_ascii=False, indent="\t"), encoding="utf-8")


def bilder():
    img = BRANDING / "site" / "img"
    media = APP / "media"
    shutil.copy(img / "favicon-32.png", media / "favicon-32x32.png")
    shutil.copy(img / "favicon-16.png", media / "favicon-16x16.png")
    shutil.copy(img / "favicon-32.png", media / "favicon.ico")
    for alt in ("vdoNinja_logo_full.png", "obsNinja_logo_full.png"):
        shutil.copy(img / "logo.png", media / alt)


def main():
    if not (UPSTREAM / "index.html").exists():
        sys.exit("upstream/ fehlt. Erst tools/update.sh ausführen.")
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(UPSTREAM, APP, ignore=WEG)
    shutil.copytree(BRANDING / "site", DIST, dirs_exist_ok=True)
    shutil.copytree(BRANDING / "app", APP / "ll", dirs_exist_ok=True)
    shutil.copytree(BRANDING / "site" / "fonts", APP / "ll" / "fonts", dirs_exist_ok=True)
    app_index()
    uebersetzung()
    bilder()
    (DIST / "_headers").write_text(
        "/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n"
        "/app/*\n  X-Frame-Options: SAMEORIGIN\n",
        encoding="utf-8",
    )
    dateien = sum(1 for f in DIST.rglob("*") if f.is_file())
    print(f"dist/ gebaut: {dateien} Dateien")


if __name__ == "__main__":
    main()
