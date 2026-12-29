"""Builds the NetSyon website into _site/: English at the root, French under fr/.

  site.json               company details, privacy contact, analytics
  site/pages/*.html       page texts; [[English||French]] holds both languages
  site/layout.html        header, menu, footer and consent window
  content/services.json   the service pages
  content/guides/         guides in Markdown       (en/ and fr/)
  content/careers/        job openings in Markdown (en/ and fr/)
  projects.json           settings for the Projects page
"""
import datetime, html, itertools, json, os, pathlib, re, shutil, subprocess, urllib.error, urllib.parse, urllib.request
from markdown_it import MarkdownIt

ROOT = pathlib.Path(__file__).parent
SITE, OUT = ROOT / "site", ROOT / "_site"
CI = os.environ.get("CI") == "true"
TODAY = datetime.date.today()
CFG = json.loads((ROOT / "site.json").read_text(encoding="utf-8"))


def site_url():
    """On GitHub, the address where the site really is: github.io first, then the custom domain once it's connected (github.io then redirects to it)."""
    if os.environ.get("SITE_URL"):
        return os.environ["SITE_URL"]
    owner, _, name = os.environ.get("GITHUB_REPOSITORY", "").partition("/")
    if not name:
        return CFG["url"]
    host = f"{owner.lower()}.github.io"
    address = f"https://{host}/" if name.lower() == host else f"https://{host}/{name}/"
    try:
        with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": "netsyon-site"}), timeout=30) as reply:
            return reply.geturl()
    except urllib.error.HTTPError as error:
        return error.geturl() or address
    except (urllib.error.URLError, TimeoutError):  # for example a new domain whose certificate isn't ready
        return CFG["url"]


CFG["url"] = re.sub(r"^http:", "https:", site_url()).rstrip("/")
SERVICES = json.loads((ROOT / "content/services.json").read_text(encoding="utf-8"))
ICONS = json.loads((SITE / "icons.json").read_text())
MONTHS = {
    "en": "January February March April May June July August September October November December".split(),
    "fr": "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(),
}
esc = html.escape
sitemap, search = [], {"en": [], "fr": []}


def pick(text, lang):
    """[[English||French]] becomes the text of one language."""
    return re.sub(r"\[\[((?:(?!\]\]).)*?)\|\|(.*?)\]\]", lambda m: m[1] if lang == "en" else m[2], text, flags=re.S)


def nice(day, lang):
    month = MONTHS[lang][day.month - 1]
    return f"{month} {day.day}, {day.year}" if lang == "en" else f"{'1er' if day.day == 1 else day.day} {month} {day.year}"


def policy():
    connect = "'self' https://api.github.com https://dns.google https://api.pwnedpasswords.com"
    script = "'self'"
    if CFG["analytics"]:
        script += " " + CFG["analytics"]["script_origin"]
        connect += " " + CFG["analytics"]["connect_origin"]
    return (f"default-src 'self'; script-src {script}; style-src 'self'; font-src 'self'; img-src 'self' data: https://raw.githubusercontent.com https://github.com; "
            f"base-uri 'self'; form-action 'none'; object-src 'none'; connect-src {connect}")


PAUSE = '<button class="pause" type="button" aria-label="[[Pause the animations||Mettre les animations en pause]]"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/></svg></button>'


def icon(name):
    return f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="{ICONS[name]}"/></svg>'


DRAWN = {"towers": "enterprise", "shop": "business", "home": "home"}
COPIES = itertools.count(1)


def drawing(name, fit="slice"):
    """One of the animated drawings in site/drawings. Its colour gradients get their own ids, so a page can hold several."""
    n = next(COPIES)
    text = (SITE / "drawings" / f"{name}.svg").read_text(encoding="utf-8").replace("xMidYMid slice", f"xMidYMid {fit}")
    return re.sub(r'(id="|url\(#)((?:dome|bg)-\w)', rf"\g<1>\g<2>{n}", text)


def picture(name, cls="", eager=False, sizes="100vw"):
    if name in DRAWN:
        return f'<span class="an dr {cls}" data-scene="{name}">{drawing(DRAWN[name], "meet")}</span>'
    small, large = f"{{{{root}}}}assets/img/{name}-900.webp", f"{{{{root}}}}assets/img/{name}.webp"
    w, h = json.loads((SITE / "assets/img/sizes.json").read_text())[name]
    image = (f'<img src="{large}" srcset="{small} 900w, {large} {w}w" sizes="{sizes}" width="{w}" height="{h}" alt="" '
             + ('fetchpriority="high">' if eager else 'loading="lazy" decoding="async">'))
    return f'<span class="an {cls}" data-scene="{name}">{image}<canvas aria-hidden="true"></canvas></span>'


def business(lang):
    """What search engines should know about the firm."""
    home = CFG["url"] + "/"
    firm = {"@type": "ProfessionalService", "@id": home + "#business", "name": "NetSyon", "legalName": CFG["legal_name"], "url": home, "logo": home + "assets/icon.png", "image": f"{home}assets/img/city-{lang}.jpg",
            "slogan": pick("[[Secure. Connect. Protect.||Sécuriser. Connecter. Protéger.]]", lang), "email": CFG["email"], "sameAs": [CFG["linkedin"], CFG["github"]],
            "areaServed": [{"@type": "City", "name": pick("[[Montreal||Montréal]]", lang)}, {"@type": "AdministrativeArea", "name": pick("[[Quebec||Québec]]", lang)}, {"@type": "Country", "name": "Canada"}, {"@type": "Place", "name": pick("[[Worldwide||Monde entier]]", lang)}],
            "knowsAbout": ["Cybersecurity", "Microsoft 365", "Microsoft Entra ID", "Microsoft Defender", "Microsoft Purview", "Microsoft Intune", "Microsoft Azure"],
            "makesOffer": [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": pick(s["name"], lang), "url": f"{home}{'' if lang == 'en' else 'fr/'}services/{s['id']}.html"}} for s in SERVICES]}
    if CFG["address"]:
        firm["address"] = CFG["address"]
    return [firm, {"@type": "WebSite", "@id": home + "#website", "name": "NetSyon", "url": home, "inLanguage": ["en-CA", "fr-CA"], "publisher": {"@id": home + "#business"}}]


def page(path, lang, content, title, description, nav="", scripts=(), other=True, index=True, head="", kind="", words="", seo="", data=()):
    """Wraps content in the layout and writes one language of one page. other: the same page exists in the other language.
    seo: a longer title for search engines. data: structured data (schema.org) for this page."""
    full = path if lang == "en" else "fr/" + path
    root = "../" * full.count("/")
    home = "../" * path.count("/")
    if path == "404.html" and CI:  # shown at any missing address, so its links are absolute
        root = urllib.parse.urlsplit(CFG["url"]).path + "/"
        home = root if lang == "en" else root + "fr/"
    title, description = pick(title, lang), re.sub(r"\s+", " ", pick(description, lang)).strip()
    full_title = pick(seo, lang) if seo else title
    full_title = full_title if "NetSyon" in full_title else f"{full_title} | NetSyon"
    # Messages removes a "NetSyon :" prefix from link previews; the look-alike sign U+2236 is used in place of the colon
    share_title = pick("[[NetSyon \u2236 CyberSecurity and IT Solutions||NetSyon \u2236 Cybersécurité et solutions TI]]", lang) if path == "index.html" else full_title
    alt_path = other if isinstance(other, str) else path if other else "index.html"
    alt = root + ("fr/" if lang == "en" else "") + alt_path
    url = f"{CFG['url']}/{full}".replace("index.html", "")
    meta = [f'<meta name="description" content="{esc(description)}">', f'<meta property="og:title" content="{esc(share_title)}">', f'<meta property="og:description" content="{esc(description)}">',
            '<meta property="og:type" content="website">', f'<meta property="og:url" content="{url}">', f'<meta property="og:image" content="{CFG["url"]}/assets/img/city-{lang}.jpg">', '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', '<meta property="og:image:alt" content="NetSyon">', '<meta name="twitter:card" content="summary_large_image">']
    if index:
        meta.append(f'<link rel="canonical" href="{url}">')
        if other:
            en, fr = [f"{CFG['url']}/{p}".replace("index.html", "") for p in ((path, "fr/" + alt_path) if lang == "en" else (alt_path, "fr/" + path))]
            meta += [f'<link rel="alternate" hreflang="en" href="{en}">', f'<link rel="alternate" hreflang="fr" href="{fr}">', f'<link rel="alternate" hreflang="x-default" href="{en}">']
        sitemap.append(url)
        text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", description + " " + words)))
        search[lang].append({"t": html.unescape(title), "d": html.unescape(description), "u": path, "k": kind, "w": text})
    else:
        meta.append('<meta name="robots" content="noindex">')
    data = [*(business(lang) if path == "index.html" else []), *data]
    if index and path.count("/") == 1:
        section = {"services": "Services", "guides": "Guides", "projects": pick("[[Projects||Projets]]", lang), "careers": pick("[[Careers||Carrières]]", lang)}[path.split("/")[0]]
        base = CFG["url"] + ("/" if lang == "en" else "/fr/")
        data.append({"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": n, "name": html.unescape(a), "item": b} for n, (a, b) in enumerate([("NetSyon", base), (section, base + path.split("/")[0] + ".html"), (title, url)], 1)]})
    if data:
        text = json.dumps({"@context": "https://schema.org", "@graph": data}, ensure_ascii=False).replace("<", "\\u003c").replace("{{", "{ {").replace("}}", "} }").replace("[[", "[ [").replace("]]", "] ]")
        meta.append(f'<script type="application/ld+json">{text}</script>')
    for name, tag in (("google_verification", "google-site-verification"), ("bing_verification", "msvalidate.01")):
        if CFG.get(name) and path == "index.html":
            meta.append(f'<meta name="{tag}" content="{esc(CFG[name])}">')
    out = (SITE / "layout.html").read_text(encoding="utf-8")
    for key in [k for k in nav.split() if k]:
        out = out.replace(f'data-p="{key}"', f'data-p="{key}" aria-current="true"')
    out = re.sub(r' data-p="[\w-]+"', "", out)
    values = {
        "content": content, "title": esc(html.unescape(full_title)), "meta": "\n".join(meta), "head": head, "lang": lang, "alt": alt, "alt_lang": "fr" if lang == "en" else "en",
        "csp": f'<meta http-equiv="Content-Security-Policy" content="{policy()}">' if CI or os.environ.get("SITE_CSP") else "",
        "scripts": "\n".join(f'<script src="{{{{root}}}}assets/{s}"></script>' for s in (*scripts, *(["scenes.js"] if "data-scene" in content else []))), "pause": PAUSE,
        "menu_services": "".join(f'<li><a href="{{{{home}}}}services/{s["id"]}.html">{icon(s["icon"])}<span><b>{s["name"]}</b>{s["short"]}</span></a></li>' for s in SERVICES),
        "foot_services": "".join(f'<li><a href="{{{{home}}}}services/{s["id"]}.html">{s["name"]}</a></li>' for s in SERVICES),
        "analytics": esc(json.dumps(CFG["analytics"])) if CFG["analytics"] else "", "year": str(TODAY.year), "address": f'<li>{esc(CFG["address"])}</li>' if CFG["address"] else "",
        **{k: pick(CFG[k], lang) for k in ("whatsapp", "email", "linkedin", "github", "legal_name", "privacy_title", "privacy_email", "careers_email", "law", "area")},
        "privacy_address": f'<br>{esc(CFG["address"])}' if CFG["address"] else "", "legal_updated": nice(datetime.date.fromisoformat(CFG["legal_updated"]), lang),
        "search_path": f"{{{{root}}}}search-{lang}.json", "root": root, "home": home,
    }
    for _ in range(3):  # placeholders may hold placeholders
        out = re.sub(r"\{\{(partner|consent_analytics|cookie_analytics)\}\}", lambda m: optional(m[1]), out)
        out = re.sub(r"\{\{icon:([\w-]+)\}\}", lambda m: icon(m[1]), out)
        for key, value in values.items():
            out = out.replace("{{" + key + "}}", value)
    target = OUT / full
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(pick(out, lang), encoding="utf-8")


def optional(what):
    """Parts that appear only when they are true: a partner badge, analytics."""
    if what == "partner":
        for ext in ("svg", "png", "webp"):
            if (SITE / f"assets/partner-badge.{ext}").exists():
                return f'<img class="badge" src="{{{{root}}}}assets/partner-badge.{ext}" alt="[[Microsoft partner designation||Désignation de partenaire Microsoft]]">'
        return ""
    if not CFG["analytics"]:
        return ""
    name = esc(CFG["analytics"]["name"])
    if what == "consent_analytics":
        return (f'<label class="opt"><span><b>[[Audience measurement||Mesure d’audience]]</b>[[Anonymous visit statistics with {name}, to improve the site.||Statistiques de visite anonymes avec {name}, pour améliorer le site.]]</span>'
                '<input type="checkbox" data-c="analytics"></label>')
    return f'<tr><td>{name}</td><td>[[Audience measurement||Mesure d’audience]]</td><td>[[Visit statistics||Statistiques de visite]]</td><td>[[See the provider’s policy||Voir la politique du fournisseur]]</td></tr>'


def to_html(text):
    body = MarkdownIt("commonmark", {"html": True}).enable(["table", "strikethrough"]).render(text)
    return body.replace("<table>", '<div class="tb"><table>').replace("</table>", "</table></div>")


# ---------------------------------------------------------------- Markdown content: guides and careers

def first_commit_date(path):
    done = subprocess.run(["git", "log", "--follow", "--diff-filter=A", "--format=%as", "--", str(path)], cwd=ROOT, capture_output=True, text=True).stdout.split()
    return done[-1] if done else TODAY.isoformat()


def day_of(value, path):
    try:
        return datetime.date.fromisoformat(value)
    except ValueError:
        raise SystemExit(f"{path}: dates must look like 2027-01-15, not {value!r}")


def read(path, lang):
    text, meta = path.read_text(encoding="utf-8-sig").replace("\r\n", "\n"), {}
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if m:
        for line in m[1].splitlines():
            key, sep, value = line.partition(":")
            if sep:
                meta[key.strip().lower()] = value.strip().strip("\"'")
        text = text[m.end():]
    h1 = re.search(r"^# +(.+?)\s*$", text, re.M)
    if h1:
        meta.setdefault("title", h1[1])
        text = text[:h1.start()] + text[h1.end():]
    meta.setdefault("title", path.stem.replace("-", " ").capitalize())
    body = re.sub(r'(<a [^>]*href="(?!https?:|mailto:|#)[^"]*?)\.md(["#])', r"\1.html\2", to_html(text))
    body = re.sub(r'src="\.\./images/', 'src="{{root}}assets/guides/', body)
    if "summary" not in meta:
        p = re.search(r"<p>(.*?)</p>", body, re.S)
        plain = html.unescape(re.sub(r"<[^>]+>", "", p[1])) if p else ""
        meta["summary"] = plain if len(plain) < 180 else plain[:177].rsplit(" ", 1)[0] + "…"
    return dict(meta, lang=lang, slug=path.stem, day=day_of(meta.get("date") or first_commit_date(path), path), body=body)


def collect(folder):
    """Pairs files that have the same name in en/ and fr/, newest first."""
    pairs = {}
    for lang in ("en", "fr"):
        for path in sorted((ROOT / "content" / folder / lang).glob("*.md")):
            pairs.setdefault(path.stem, {})[lang] = read(path, lang)
    return sorted(pairs.values(), key=lambda p: (max(a["day"] for a in p.values()), max(a["slug"] for a in p.values())), reverse=True)


def link_to(item, ui, folder):
    """The address of an item from the pages in language ui; an item without a translation opens in its own language."""
    if item["lang"] == ui:
        return f'{{{{home}}}}{folder}/{item["slug"]}.html'
    return f'{{{{root}}}}{"fr/" if item["lang"] == "fr" else ""}{folder}/{item["slug"]}.html'


def guides():
    pairs, lists = collect("guides"), {"en": [], "fr": []}
    if (ROOT / "content/guides/images").is_dir():
        shutil.copytree(ROOT / "content/guides/images", OUT / "assets/guides", ignore=shutil.ignore_patterns(".*"))
    for pair in pairs:
        for ui in ("en", "fr"):
            g = pair.get(ui) or next(iter(pair.values()))
            note = [g.get("topic"), nice(g["day"], ui), pick("[[Sample guide||Exemple de guide]]", ui) if g.get("sample") == "true" else "", ("In French" if ui == "en" else "En anglais") if g["lang"] != ui else ""]
            lists[ui].append(f'<a class="g" href="{link_to(g, ui, "guides")}"><span class="m">{esc(", ".join(x for x in note if x))}</span><b>{esc(g["title"])}</b><span class="s">{esc(g["summary"])}</span></a>\n')
        for lang, g in pair.items():
            note = [g.get("topic"), nice(g["day"], lang), pick("[[Sample guide||Exemple de guide]]", lang) if g.get("sample") == "true" else ""]
            page(f"guides/{g['slug']}.html", lang,
                 f'<article class="art"><p class="crumb"><a href="{{{{home}}}}guides.html">[[All guides||Tous les guides]]</a></p><h1>{esc(g["title"])}</h1><p class="m">{esc(", ".join(x for x in note if x))}</p>\n{g["body"]}\n'
                 f'<aside class="help"><b>[[Would you like a hand with this?||Besoin d’un coup de main?]]</b><a class="btn" href="{{{{home}}}}contact.html">[[Contact us||Nous joindre]]</a></aside></article>',
                 esc(g["title"]), g["summary"], "resources guides", other=len(pair) == 2, kind="Guide", words=g["body"],
                 data=[{"@type": "Article", "headline": g["title"], "description": g["summary"], "inLanguage": lang, "datePublished": g["day"].isoformat(), "author": {"@type": "Organization", "name": "NetSyon"}, "publisher": {"@type": "Organization", "name": "NetSyon"}}] if g.get("day") else [])
    return lists


def careers():
    lists = {"en": [], "fr": []}
    for pair in collect("careers"):
        pair = {k: j for k, j in pair.items() if not j.get("closes") or day_of(j["closes"], j["slug"]) >= TODAY}
        for ui in ("en", "fr"):
            if pair:
                j = pair.get(ui) or next(iter(pair.values()))
                facts = ", ".join(x for x in (j.get("type"), j.get("location")) if x)
                lists[ui].append(f'<a class="job" href="{link_to(j, ui, "careers")}"><b>{esc(j["title"])}</b><span>{esc(facts)}</span><span class="s">{esc(j["summary"])}</span></a>\n')
        for lang, j in pair.items():
            rows = [("[[Type||Type]]", j.get("type")), ("[[Location||Lieu]]", j.get("location")), ("[[Posted||Affiché le]]", nice(j["day"], lang)), ("[[Apply by||Postuler avant le]]", nice(day_of(j["closes"], j["slug"]), lang) if j.get("closes") else "")]
            facts = "".join(f"<dt>{k}</dt><dd>{esc(v)}</dd>" for k, v in rows if v)
            subject = urllib.parse.quote(("Application: " if lang == "en" else "Candidature : ") + j["title"])
            page(f"careers/{j['slug']}.html", lang,
                 f'<article class="art"><p class="crumb"><a href="{{{{home}}}}careers.html">[[All openings||Tous les postes]]</a></p><h1>{esc(j["title"])}</h1><dl class="kv">{facts}</dl>\n{j["body"]}\n'
                 f'<aside class="help"><b>[[Send your résumé to {CFG["careers_email"]}||Envoyez votre CV à {CFG["careers_email"]}]]</b><a class="btn" href="mailto:{CFG["careers_email"]}?subject={subject}">[[Apply by email||Postuler par courriel]]</a></aside></article>',
                 esc(j["title"]), j["summary"], "company careers", other=len(pair) == 2, kind="[[Career||Carrière]]", words=j["body"])
    return lists


# ---------------------------------------------------------------- projects from GitHub

def github(path, accept="application/vnd.github+json"):
    request = urllib.request.Request("https://api.github.com" + path, headers={"Accept": accept, "User-Agent": "netsyon-site"})
    if os.environ.get("GITHUB_TOKEN"):
        request.add_header("Authorization", "Bearer " + os.environ["GITHUB_TOKEN"])
    with urllib.request.urlopen(request, timeout=30) as reply:
        return reply.read().decode("utf-8", "replace")


def projects():
    settings = json.loads((ROOT / "projects.json").read_text(encoding="utf-8"))
    settings["hide"].append(os.environ.get("GITHUB_REPOSITORY", "").split("/")[-1] or "website")  # never list this website's own repository
    saved = ROOT / "projects-saved.json"
    try:
        found, n = [], 1
        while True:
            batch = json.loads(github(f"/orgs/{settings['org']}/repos?type=public&per_page=100&page={n}"))
            found, n = found + batch, n + 1
            if len(batch) < 100:
                break
        extra = []  # projects kept outside the organization, until the organization has one with the same name
        for name in settings.get("extra", []):
            if name.split("/")[-1].lower() in {r["name"].lower() for r in found}:
                continue
            try:
                extra.append(json.loads(github("/repos/" + name)))
            except urllib.error.HTTPError as error:
                if error.code != 404:
                    raise
        repos = []
        for r in found + extra:
            if r["private"] or r["archived"] or r["fork"] or r["name"] in settings["hide"]:
                continue
            try:
                readme = github(f"/repos/{r['full_name']}/readme", "application/vnd.github.raw+json")
            except urllib.error.HTTPError as error:
                if error.code != 404:
                    raise
                readme = ""
            licence = (r["license"] or {}).get("spdx_id") or ""
            repos.append({"name": r["name"], "extra": r in extra, "url": r["html_url"], "site": r["homepage"] or "", "about": (r["description"] or "").strip(), "language": r["language"] or "",
                          "stars": r["stargazers_count"], "pushed": r["pushed_at"], "branch": r["default_branch"], "license": "" if licence == "NOASSERTION" else licence, "readme": readme})
        saved.write_text(json.dumps(repos, indent=1, ensure_ascii=False), encoding="utf-8")
    except (urllib.error.URLError, TimeoutError) as error:
        if CI:  # keep the site that is already online rather than publish an old list
            raise
        print(f"GitHub can't be reached ({error}); using projects-saved.json")
        repos = [r for r in json.loads(saved.read_text(encoding="utf-8")) if r["name"] not in settings["hide"]]
    repos.sort(key=lambda r: r["pushed"], reverse=True)
    for r in repos:
        own, tidy = settings["details"].get(r["name"], {}), re.sub(r"[-_]+", " ", r["name"])
        r["title"] = own.get("title") or tidy[:1].upper() + tidy[1:]
        r["title_fr"] = own.get("title_fr") or r["title"]
        r["about_fr"] = own.get("about_fr") or own.get("about") or r["about"]
        r["about"] = own.get("about") or r["about"]
        r["license"] = own.get("license") or r["license"]
        r["license_fr"] = own.get("license_fr") or r["license"]
        readme = r.pop("readme")
        r["page"] = bool(readme.strip())
        if r["page"]:
            project_page(r, readme)
    data = json.dumps({"org": settings["org"], "hide": settings["hide"], "repos": repos}, ensure_ascii=False).replace("<", "\\u003c")
    return f'<script type="application/json" id="repos">{data}</script>', len(repos)


def own_picture(r, tag):
    """Copy a picture from the project's repository into the site. Badges and pictures from elsewhere become text."""
    src, alt = (html.unescape((re.search(rf'\b{a}="([^"]*)"', tag) or ["", ""])[1]) for a in ("src", "alt"))
    path = src.split("?")[0].removeprefix("./").lstrip("/")
    if re.match(r"(?i)[a-z][a-z0-9+.-]*:|//", src) or ".." in path or not re.search(r"(?i)\.(svg|png|jpe?g|webp|gif)$", path):
        return esc(alt)
    name = r["name"] + "-" + re.sub(r"[^A-Za-z0-9._-]", "-", path)
    file = OUT / "assets" / "projects" / name
    if not file.exists():
        address = r["url"].replace("https://github.com/", "https://raw.githubusercontent.com/") + "/" + urllib.parse.quote(r["branch"] + "/" + path)
        try:
            with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": "netsyon-site"}), timeout=30) as reply:
                picture_bytes = reply.read()
        except (urllib.error.URLError, TimeoutError) as error:
            print(f"Picture left out: {address} ({error})")
            return esc(alt)
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(picture_bytes)
    return f'<img src="%%ROOT%%assets/projects/{name}" alt="{esc(alt)}" loading="lazy">'


def project_page(r, readme):
    text = re.sub(r"\A\s*# +.+\n", "", readme)
    text = re.sub(r"(?is)<(script|style|iframe|object|embed|form)\b.*?(</\1\s*>|\Z)", "", text)
    body = to_html(text)
    body = re.sub(r"(?i)\s(on\w+|style)\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", body)
    body = re.sub(r"(?i)(href|src)\s*=\s*([\"'])\s*(javascript|vbscript|data):[^\"']*\2", r'\1="#"', body)

    body = re.sub(r"<img\b[^>]*>", lambda m: own_picture(r, m[0]), body)
    body = re.sub(r"<p[^>]*>\s*(<a [^>]*>\s*(GitHub stars|license)?\s*</a>\s*)+</p>", "", body)  # a row of badges

    def link(m):
        kind, target = m[1], html.unescape(m[2])
        if re.match(r"(?i)[a-z][a-z0-9+.-]*:|#|//|%%ROOT%%", target):
            return m[0]
        return f'{kind}="{esc(r["url"])}/{"raw" if kind == "src" else "blob"}/{urllib.parse.quote(r["branch"])}/{esc(target.lstrip("./"))}"'
    body = re.sub(r'(href|src)="([^"]*)"', link, body)
    body = body.replace("{{", "&#123;&#123;").replace("[[", "&#91;&#91;").replace("%%ROOT%%", "{{root}}")
    url = esc(r["url"])
    live = f'<a class="btn alt" href="{esc(r["site"])}" target="_blank" rel="noopener">[[Open the project||Ouvrir le projet]]</a>' if r["site"].startswith("https://") else ""
    terms = f'<p class="m">[[Licence: {esc(r["license"])}||Licence : {esc(r["license_fr"])}]]</p>' if r["license"] else ""
    for lang in ("en", "fr"):
        page(f"projects/{r['name']}.html", lang,
             f'<article class="art"><p class="crumb"><a href="{{{{home}}}}projects.html">[[All projects||Tous les projets]]</a></p><h1>[[{esc(r["title"])}||{esc(r["title_fr"])}]]</h1>'
             f'<p class="m">[[{esc(r["about"])}||{esc(r["about_fr"])}]]</p><div class="cta"><a class="btn" href="{url}" target="_blank" rel="noopener">[[View the code||Voir le code]]</a>{live}'
             f'<a class="btn alt" href="{url}/archive/refs/heads/{urllib.parse.quote(r["branch"])}.zip">[[Download ZIP||Télécharger en ZIP]]</a></div>{terms}\n{body}\n</article>',
             f'[[{esc(r["title"])}||{esc(r["title_fr"])}]]', f'[[{r["about"] or r["title"]}||{r["about_fr"] or r["title_fr"]}]]', "resources projects", kind="[[Project||Projet]]")


# ---------------------------------------------------------------- services

def service_pages():
    template = (SITE / "service.html").read_text(encoding="utf-8")
    for n, s in enumerate(SERVICES):
        parts = {
            "image": picture(s["image"], eager=True, sizes="(max-width:900px) 100vw, 55vw"), "title": s["title"], "lead": s["lead"], "about": s["about"], "id": s["id"], "name": s["name"],
            "items": "".join(f"<li><h3>{a}</h3><p>{b}</p></li>" for a, b in s["items"]), "signs": "".join(f"<li>{icon('check')}<span>{x}</span></li>" for x in s["signs"]),
            "tech": "".join(f"<li>{x}</li>" for x in s["tech"]), "faq": "".join(f"<details><summary>{a}</summary><p>{b}</p></details>" for a, b in s["faq"]),
            "next": "".join(f'<li><a href="{{{{home}}}}services/{o["id"]}.html">{icon(o["icon"])}<b>{o["name"]}</b><span>{o["short"]}</span></a></li>' for o in (SERVICES[(n + k) % len(SERVICES)] for k in (1, 2, 3))),
        }
        content = template
        for key, value in parts.items():
            content = content.replace("{{s:" + key + "}}", value)
        for lang in ("en", "fr"):
            page(f"services/{s['id']}.html", lang, content, s["name"], s["search_description"], "services", kind="Service", seo=s["search_title"],
                 data=[{"@type": "Service", "name": html.unescape(pick(s["name"], lang)), "description": html.unescape(pick(s["search_description"], lang)), "areaServed": pick(CFG["area"], lang), "provider": {"@type": "ProfessionalService", "@id": CFG["url"] + "/#business", "name": "NetSyon", "url": CFG["url"] + "/"}}], words=pick(s["about"] + " ".join(a + " " + b for a, b in s["items"]) + " ".join(s["tech"]), lang))


# ---------------------------------------------------------------- everything

def main():
    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(SITE / "assets", OUT / "assets")
    lists, jobs = guides(), careers()
    repos, count = projects()
    service_pages()
    share = {
        "service_rows": "".join(f'<li><a href="{{{{home}}}}services/{s["id"]}.html" data-img="{s["image"]}"><b>{s["name"]}</b><span>{s["short"]}</span></a></li>' for s in SERVICES),
        "service_images": "".join(picture(s["image"], "on" if n == 0 else "", sizes="(max-width:900px) 100vw, 45vw") for n, s in enumerate(SERVICES)),
        "service_cards": "".join(f'<article><a href="{{{{home}}}}services/{s["id"]}.html">{picture(s["image"], sizes="(max-width:900px) 100vw, 40vw")}</a><div><h2><a href="{{{{home}}}}services/{s["id"]}.html">{s["name"]}</a></h2><p>{s["lead"]}</p><ul>{"".join(f"<li>{a}</li>" for a, _ in s["items"])}</ul></div></article>' for s in SERVICES),
        "repos": repos,
    }
    no_jobs = '<div class="none"><b>[[No open positions right now||Aucun poste ouvert en ce moment]]</b><p>[[New openings are posted here first. You’re welcome to introduce yourself in the meantime.||Les nouveaux postes sont affichés ici en premier. D’ici là, présentez-vous si le cœur vous en dit.]]</p></div>'
    for source in sorted((SITE / "pages").glob("*.html")):
        head, _, content = source.read_text(encoding="utf-8").partition("\n---\n")
        meta = dict(line.split(": ", 1) if ": " in line else (line.rstrip(":"), "") for line in head.splitlines())
        for lang in ("en", "fr"):
            body = content
            for key, value in share.items():
                body = body.replace("{{" + key + "}}", value)
            body = body.replace("{{jobs}}", "".join(jobs[lang]) or no_jobs)
            body = re.sub(r"\{\{guides:(\w+)\}\}", lambda m: "".join(lists[lang] if m[1] == "all" else lists[lang][:int(m[1])]), body)
            body = re.sub(r"\{\{drawing:(\w+)\}\}", lambda m: drawing(m[1]), body)
            body = re.sub(r"\{\{picture:([\w-]+)(!?)\}\}", lambda m: picture(m[1], eager=bool(m[2])), body)
            page(source.name, lang, body, meta["title"], meta["description"], meta.get("nav", ""), meta.get("scripts", "").split(), index=meta.get("index") != "no", head=meta.get("head", ""), seo=meta.get("search_title", ""),
                 kind="Page", words=pick(re.sub(r"(?s)<script.*?</script>|\{\{.*?\}\}", " ", content), lang))
    for lang in ("en", "fr"):
        for item in search[lang]:
            item["k"] = pick(item["k"], lang)
        (OUT / f"search-{lang}.json").write_text(json.dumps(search[lang], ensure_ascii=False), encoding="utf-8")
    (OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{esc(u)}</loc></url>\n" for u in sitemap) + "</urlset>\n", encoding="utf-8")
    (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {CFG['url']}/sitemap.xml\n", encoding="utf-8")
    print(f"Built {len(sitemap)} pages, {len(lists['en'])} guides, {len(jobs['en'])} openings, {count} projects")


if __name__ == "__main__":
    main()
