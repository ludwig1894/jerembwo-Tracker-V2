"""Télécharge l'onglet Released (CSV et couvertures du Google Sheet publié) dans prod/.

Usage : python sync_sheet.py
Les couvertures sont récupérées depuis le fragment HTML publié (résolution
originale) et remplacées dans prod/assets/ ; si le téléchargement échoue, les
assets existants sont conservés. Les données vont dans prod/catalog.json
(lisible) et prod/catalog.js (chargé par index.html).
"""
import csv
import datetime
import hashlib
import html
import io
import json
import re
import unicodedata
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
SHEET_ID = (
    "https://docs.google.com/spreadsheets/d/e/"
    "2PACX-1vQAw7m2CvBsN9tnbtutALkov_SDPzDxjLtEhx2IEBe6DbfpruZoFLFIm4CYIvza2wGf5GrKCeYiOOoc"
)
SOURCE = SHEET_ID + "/pub?output=csv&gid=199232181&single=true"
HTML_SOURCE = SHEET_ID + "/pubhtml/sheet?headers=false&gid=199232181"
INDEX = HERE / "index.html"
CATALOG = HERE / "catalog.json"
CATALOG_JS = HERE / "catalog.js"
ASSETS = HERE / "assets"
IMAGE_EXTENSIONS = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
TR_RE = re.compile(r"<tr\b[^>]*>(.*?)</tr>", re.S | re.I)
TD_RE = re.compile(r"<td\b[^>]*>(.*?)</td>", re.S | re.I)
IMG_RE = re.compile(r'<img\b[^>]*\bsrc="([^"]+)"', re.I)
TAG_RE = re.compile(r"<[^>]+>")
ALLOWED_LINK_HOSTS = ("youtube.com", "youtu.be", "youtube-nocookie.com", "soundcloud.com", "bandlab.com")

# Corrections éditoriales appliquées au sheet sans le modifier à la main.
ERA_FIXES = {"0%": "0"}
MONTH_FIXES = {
    "Janvier": "January", "Fevrier": "February", "Février": "February", "Mars": "March",
    "Avril": "April", "Mai": "May", "Juin": "June", "Juillet": "July", "Aout": "August",
    "Août": "August", "Septembre": "September", "Octobre": "October", "Novembre": "November",
    "Decembre": "December", "Décembre": "December",
}
ERA_SUMMARIES = {
    "The Needlz": "Point de départ du catalogue : un unique remix perdu, Nobody (Gucci Gang remix).",
    "Pre @jerembwo": "Les premiers essais de jerembwo : deux titres perdus, puis les remix RODEO, Panini et That's a Rack.",
    "bandlab shit": "Premier mixtape sur BandLab, entre featurings et premiers singles, dont « i want to fly ».",
    "!FUCK RONA!": "Sept singles et sept morceaux d'album, majoritairement produits par jerembwo.",
    "BS3": "Vingt-deux titres, des singles de fin 2021 aux morceaux d'album de juin 2022.",
    "0": "Mixtape de l'été 2022 : dix singles et remixes, puis les premiers morceaux de 0%.",
    "BLÜSTAR": "L'ère BLÜSTAR : des singles estivaux aux morceaux d'album de décembre 2022.",
    "0% : Sell in...": "Douze morceaux d'album bouclés en mars 2023, portés par la série des RAGE BEAT.",
    "BLÜSTAR ++": "Extension de BLÜSTAR avec dix morceaux d'album et quelques singles et remixes.",
    "MTW 2024": "Le plus gros volume du catalogue : 31 titres, des featurings de 2023 au projet de février 2024.",
    "Barter 413": "Dix titres d'avril 2024, marqués par la collaboration avec x.ray.vision413.",
    "DeMo": "EP de démos et de featurings, du printemps 2024 aux morceaux d'album de mai 2025.",
    "250": "Trois singles puis neuf morceaux d'album portés par x.ray.vision413.",
    "3%LIA": "Ère la plus récente : dix titres tous liés, du freestyle « hydronomy » à « #HEAVYJUMP ».",
}


def clean(value):
    return re.sub(r"\s+", " ", value or "").strip()


def host_allowed(host):
    host = (host or "").lower()
    return any(host == domain or host.endswith("." + domain) for domain in ALLOWED_LINK_HOSTS)


def clean_link(raw):
    link = (raw or "").strip()
    if not link:
        return ""
    try:
        parsed = urlparse(link)
    except ValueError:
        return ""
    if parsed.scheme not in ("http", "https") or not parsed.hostname or not host_allowed(parsed.hostname):
        return ""
    return link


def validate_catalog(eras, previous_tracks=0):
    if not eras:
        raise ValueError("Catalogue vide")
    total_tracks = 0
    seen_eras = set()
    for era in eras:
        name = era.get("name")
        if not name:
            raise ValueError("Ère sans nom")
        if name in seen_eras:
            raise ValueError(f"Ère en double : {name!r}")
        seen_eras.add(name)
        tracks = era.get("tracks")
        if not isinstance(tracks, list) or not tracks:
            raise ValueError(f"Tracklist vide ou invalide pour l'ère {name!r}")
        seen_tracks = set()
        for track in tracks:
            track_name = track.get("name")
            if not isinstance(track_name, str) or not track_name.strip():
                raise ValueError(f"Morceau sans nom dans l'ère {name!r}")
            key = re.sub(r"\s+", " ", track_name).strip().casefold()
            if key in seen_tracks:
                raise ValueError(f"Morceau en double dans l'ère {name!r} : {track_name!r}")
            seen_tracks.add(key)
            if not isinstance(track.get("link"), str):
                raise ValueError(f"Lien invalide pour {track_name!r}")
            if not isinstance(track.get("year"), str) or not isinstance(track.get("type"), str):
                raise ValueError(f"Champs invalides pour {track_name!r}")
        total_tracks += len(tracks)
    if total_tracks == 0:
        raise ValueError("Aucun morceau trouvé")
    if previous_tracks and total_tracks < previous_tracks * 0.7:
        raise ValueError(f"Baisse brutale du nombre de morceaux : {previous_tracks} → {total_tracks}")
    return total_tracks


def write_atomic(path, text):
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8", newline="\n")
    tmp.replace(path)


def year_of(raw, notes):
    for text in (raw, notes):
        match = re.search(r"\b(19|20)\d{2}\b", clean(text))
        if match:
            return match.group(0)
    return ""


def slugify(value):
    text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return text or "ere"


def era_slug(value):
    text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    text = re.sub(r"\s*\+\+\s*", "-plus", text)
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return text or "ere"


def fetch_era_images():
    with urllib.request.urlopen(HTML_SOURCE, timeout=30) as response:
        page = response.read().decode("utf-8", errors="replace")
    images = {}
    for row in TR_RE.findall(page):
        img = IMG_RE.search(row)
        if not img:
            continue
        name = ""
        for cell in TD_RE.findall(row):
            text = clean(html.unescape(TAG_RE.sub(" ", cell)))
            if text:
                name = ERA_FIXES.get(text, text)
                break
        if not name:
            continue
        src = html.unescape(img.group(1))
        images[name] = re.sub(r"=w\d+-h\d+$", "=s0", src)
    return images


def download_image(url):
    with urllib.request.urlopen(url, timeout=30) as response:
        content_type = response.headers.get_content_type()
        data = response.read()
    extension = IMAGE_EXTENSIONS.get(content_type)
    if not data or not extension:
        raise ValueError(f"type de contenu inattendu : {content_type}")
    return data, extension


def existing_cover(index):
    cover = next(iter(sorted(ASSETS.glob(f"era-{index:02d}-*"))), None)
    return f"assets/{cover.name}" if cover else None


def normalize_notes(value, year):
    text = clean(value)
    for wrong, right in MONTH_FIXES.items():
        text = re.sub(rf"\b{wrong}\b", right, text)
    text = re.sub(r"\bantoo smah\b", "antoo smash", text, flags=re.IGNORECASE)

    def fix_ordinal(match):
        number = int(match.group(1))
        suffix = "th" if 10 <= number % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(number % 10, "th")
        return f"{number}{suffix}"

    text = re.sub(r"\b(\d+)(?:st|nd|rd|th)\b", fix_ordinal, text)
    # Coquille du sheet : l'EP DeMo est daté 2026 alors que la colonne année indique 2025.
    if year == "2025" and "May 12th, 2026" in text:
        text = text.replace("Track #1 on 250. DeMo on May 12th, 2026.", "Track #1 on DeMo. Released on May 12th, 2025.")
        text = text.replace("May 12th, 2026", "May 12th, 2025")
    return text


def main():
    try:
        with urllib.request.urlopen(SOURCE, timeout=30) as response:
            rows = list(csv.reader(io.StringIO(response.read().decode("utf-8-sig"))))
    except Exception as exc:
        raise SystemExit(f"Sheet injoignable, catalogue local conservé ({exc})")

    eras = []
    current = None
    for row in rows:
        cells = {col: clean(value) for col, value in zip("ABCDEF", row[:6])}
        name = cells.get("B", "")
        if not name:
            continue
        if not cells.get("A"):
            name = ERA_FIXES.get(name, name)
            current = {
                "name": name,
                "kind": "Ère",
                "note": cells.get("C", ""),
                "cover": None,
                "tracks": [],
            }
            match = re.search(r'Official Release\s+"[^"]*"\s*-\s*([A-Za-z]+)', current["note"])
            if match:
                current["kind"] = match.group(1)
            eras.append(current)
            continue
        if current is None:
            continue
        year = year_of(cells.get("D", ""), cells.get("C", ""))
        notes = normalize_notes(cells.get("C", ""), year)
        raw_link = cells.get("F", "")
        link = clean_link(raw_link)
        if raw_link and not link:
            print(f"avertissement : lien ignoré pour {name!r} ({raw_link})")
        current["tracks"].append(
            {
                "name": name,
                "notes": notes,
                "year": year,
                "type": cells.get("E", ""),
                "link": link,
            }
        )

    previous_catalog = CATALOG.read_text(encoding="utf-8") if CATALOG.exists() else ""
    previous_tracks = 0
    if previous_catalog:
        try:
            previous_tracks = sum(len(e.get("tracks", [])) for e in json.loads(previous_catalog).get("eras", []))
        except (ValueError, AttributeError):
            previous_tracks = 0
    try:
        validate_catalog(eras, previous_tracks)
    except ValueError as exc:
        raise SystemExit(f"Catalogue rejeté, catalogue local conservé ({exc})")

    try:
        images = fetch_era_images()
    except Exception as exc:
        print(f"avertissement : fragment HTML indisponible ({exc}), couvertures existantes conservées")
        images = {}

    ASSETS.mkdir(exist_ok=True)
    images_changed = 0
    used_slugs = set()
    for index, era in enumerate(eras, 1):
        base = era_slug(era["name"])
        url = images.get(era["name"])
        if url:
            try:
                data, extension = download_image(url)
                matches = sorted(ASSETS.glob(f"era-{index:02d}-*"))
                current = matches[0] if matches else None
                if current and current.suffix.lower() == extension and current.read_bytes() == data:
                    era["cover"] = f"assets/{current.name}"
                else:
                    target = ASSETS / f"era-{index:02d}-{slugify(era['name'])}{extension}"
                    tmp = target.with_name(target.name + ".tmp")
                    tmp.write_bytes(data)
                    tmp.replace(target)
                    for old in matches:
                        if old != target:
                            old.unlink()
                    era["cover"] = f"assets/{target.name}"
                    images_changed += 1
            except Exception as exc:
                print(f"avertissement : couverture de {era['name']!r} non téléchargée ({exc}), asset existant conservé")
                era["cover"] = existing_cover(index)
        else:
            era["cover"] = existing_cover(index)
        era.pop("note", None)
        slug, suffix = base, 2
        while slug in used_slugs:
            slug, suffix = f"{base}-{suffix}", suffix + 1
        used_slugs.add(slug)
        era["slug"] = slug
        if era["name"] in ERA_SUMMARIES:
            era["summary"] = ERA_SUMMARIES[era["name"]]

    catalog = {"eras": eras}
    catalog_text = json.dumps(catalog, ensure_ascii=False, indent=2) + "\n"
    data_changed = catalog_text != previous_catalog
    if data_changed:
        write_atomic(CATALOG, catalog_text)
    payload = json.dumps(catalog, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    catalog_js_text = f"window.JEREMBWO_CATALOG = {payload};\n"
    js_changed = not CATALOG_JS.exists() or CATALOG_JS.read_text(encoding="utf-8") != catalog_js_text
    if js_changed:
        write_atomic(CATALOG_JS, catalog_js_text)
    html = INDEX.read_text(encoding="utf-8")
    old_html = html
    # Paramètre de version sur les assets locaux pour forcer le navigateur à
    # recharger catalog.js / les modules js/ / styles.css quand leur contenu change.
    for asset in (
        "styles.css", "player-core.js", "js/i18n.js", "js/catalog.js", "js/library.js",
        "js/interface.js", "js/filters.js", "js/navigation.js", "js/player.js",
        "js/app.js", "catalog.js",
    ):
        path = HERE / asset
        if not path.exists():
            continue
        version = hashlib.sha256(path.read_bytes()).hexdigest()[:10]
        html = re.sub(
            rf'((?:href|src)="{re.escape(asset)})(?:\?v=[^"]*)?(")',
            lambda m, version=version: m.group(1) + "?v=" + version + m.group(2),
            html,
        )

    total_eras = len(eras)
    total_tracks = sum(len(e["tracks"]) for e in eras)
    total_links = sum(1 for e in eras for t in e["tracks"] if t["link"])
    total_covers = sum(1 for e in eras if e["cover"])
    card_count = min(8, total_eras)
    year_now = datetime.date.today().year
    stats = {"tracks": total_tracks, "eras": total_eras, "links": total_links}

    html = re.sub(
        r'<meta name="description" content="[^"]*">',
        f'<meta name="description" content="Trackeur de jerembwo : {total_eras} Era, {total_tracks} morceaux, notes et liens d\'écoute issus du catalogue.">',
        html,
        count=1,
    )
    for key, value in stats.items():
        html = re.sub(
            rf'(<[a-z]+\b[^>]*data-stat="{key}"[^>]*>)\d+(</[a-z]+>)',
            lambda m, value=value: m.group(1) + str(value) + m.group(2),
            html,
        )
    html = re.sub(
        r'(<span class="count" data-count="cards" data-default=")[^"]*(">)[^<]*(</span>)',
        lambda m: m.group(1) + f"{card_count} éléments" + m.group(2) + f"{card_count} éléments" + m.group(3),
        html,
        count=1,
    )
    html = re.sub(
        r'(<span class="count" data-count="tracks" data-default=")[^"]*(">)[^<]*(</span>)',
        lambda m: m.group(1) + f"{total_tracks} morceaux" + m.group(2) + f"{total_tracks} morceaux" + m.group(3),
        html,
        count=1,
    )
    html = re.sub(r'(<span data-year>)\d{4}(</span>)', lambda m: m.group(1) + str(year_now) + m.group(2), html)
    html_changed = html != old_html
    if html_changed:
        write_atomic(INDEX, html)

    if data_changed or images_changed:
        details = []
        if data_changed:
            details.append("données")
        if images_changed:
            details.append(f"{images_changed} couverture(s)")
        print("Catalogue mis à jour depuis le sheet : " + ", ".join(details) + ".")
    else:
        print("Catalogue déjà à jour : le sheet n'a pas changé.")
    print(f"{total_eras} ères, {total_tracks} morceaux, {total_links} liens, {total_covers} couvertures")
    print(
        f"catalog.json + catalog.js {'écrits' if data_changed or js_changed else 'inchangés'}, "
        f"index.html {'synchronisé' if html_changed else 'inchangé'} (© {year_now})"
    )
    for era in eras:
        print(f"  {era['slug']:<16} {era['name']:<18} {era['kind']:<9} {len(era['tracks']):>3} morceaux  {era['cover'] or '-'}")


if __name__ == "__main__":
    main()
