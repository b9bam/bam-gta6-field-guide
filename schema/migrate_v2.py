#!/usr/bin/env python3
"""One time migration from the v1 site data to schema_version 2.

Reads the v1 snapshot (default /tmp/v1data) and the cheat attribution
file from the research pack. Writes data/*.json in the repo. Does not
invent URLs. Second sources are pages opened on 2026-12-06.
"""
import json, re, os, collections, argparse
from urllib.parse import urlparse

TODAY = "2026-12-06"
DOM = {
    "Game8": "game8.co",
    "Output Lag": "outputlag.com",
    "Games.gg": "games.gg",
    "GamesRadar": "gamesradar.com",
    "Radar Leonida": "radarleonida.com",
    "GameSpot": "gamespot.com",
    "Polygon": "polygon.com",
    "GTA wiki": "gta.wiki",
    "Game Rant": "gamerant.com",
    "GTABase": "gtabase.com",
    "PC Gamer": "pcgamer.com",
    "Dot Esports": "dotesports.com",
}
URLS = {
    "outputlag": ("Output Lag", "https://outputlag.com/guides/gta-6-make-money-fast/", "2026-11-22"),
    "polygon-money": ("Polygon", "https://www.polygon.com/gta-6-how-to-make-money-become-rich-fast-grand-theft-auto/", "2026-11-19"),
    "polygon-heat": ("Polygon", "https://www.polygon.com/gta-6-wanted-level-heat-how-to-lower-grand-theft-auto/", "2026-11-19"),
    "polygon-begin": ("Polygon", "https://www.polygon.com/gta-6-grand-theft-auto-beginners-tips-tricks/", "2026-11-19"),
    "polygon-cheats": ("Polygon", "https://www.polygon.com/gta-6-cheat-codes-list-unlock/", "2026-11-21"),
    "gr-cheats": ("GamesRadar", "https://www.gamesradar.com/games/grand-theft-auto/gta-6-cheats/", "2026-11-27"),
    "gr-heat": ("GamesRadar", "https://www.gamesradar.com/games/grand-theft-auto/gta-6-wanted-levels-heat/", "2026-11-23"),
    "gr-cut": ("GamesRadar", "https://www.gamesradar.com/games/grand-theft-auto/gta-6-cut-off-tool-how-to-unlock/", "2026-11-21"),
    "gr-buildings": ("GamesRadar", "https://www.gamesradar.com/games/grand-theft-auto/gta-6-buildings-enter/", "2026-12-04"),
    "gr-activities": ("GamesRadar", "https://www.gamesradar.com/games/grand-theft-auto/gta-6-side-activities/", "2026-11-24"),
    "pcgamer": ("PC Gamer", "https://www.pcgamer.com/games/grand-theft-auto/gta-6-cheats-list/", "2026-11-30"),
    "gamespot": ("GameSpot", "https://www.gamespot.com/articles/best-standout-vehicles-to-find-in-gta-6/", "2026-12-01"),
    "gamesgg": ("Games.gg", "https://games.gg/grand-theft-auto-vi/guides/grand-theft-auto-6-luxury-car-locations-how-to-get-them/", "2026-11-23"),
    "gamesgg-paragon": ("Games.gg", "https://games.gg/grand-theft-auto-vi/guides/where-to-find-ascot-queen-bee-paragon-gta-6/", None),
    "dot": ("Dot Esports", "https://dotesports.com/gta/guides/gta-6-free-roam-after-story", "2026-11-24"),
    "game8-story": ("Game8", "https://game8.co/games/GTA-6/archives/638071", "2026-12-03"),
    "game8-optional": ("Game8", "https://game8.co/games/GTA-6/archives/638130", "2026-11-30"),
    "game8-paragon": ("Game8", "https://game8.co/games/GTA-6/archives/645799", "2026-12-04"),
    "game8-devanity": ("Game8", "https://game8.co/games/GTA-6/archives/642446", "2026-12-04"),
    "game8-knife": ("Game8", "https://game8.co/games/GTA-6/archives/640519", "2026-12-04"),
    "game8-exotic": ("Game8", "https://game8.co/games/GTA-6/archives/639814", "2026-11-24"),
    "game8-sell": ("Game8", "https://game8.co/games/GTA-6/archives/638560", "2026-11-19"),
    "game8-house": ("Game8", "https://game8.co/games/GTA-6/archives/639832", "2026-12-01"),
    "gamerant-donnie": ("Game Rant", "https://gamerant.com/gta-6-where-find-donnie-hat-knife-legendary-variant-location-how-get/", "2026-11-28"),
    "radar-spider": ("Radar Leonida", "https://radarleonida.com/en/article/how-to-get-the-spider-man-car-in-gta-6/", "2026-12-02"),
    "radar-pink": ("Radar Leonida", "https://radarleonida.com/en/article/how-to-find-gta-6-s-pink-garage-with-2-cars-inspired-by-porsche/", "2026-11-28"),
    "radar-manatee": ("Radar Leonida", "https://radarleonida.com/en/article/where-to-find-the-manatees-car-and-2-collectible-cards-in-gta-6/", "2026-11-26"),
    "gtabase-queen": ("GTABase", "https://www.gtabase.com/gta-6/vehicles/queen-bee-paragon", None),
    "wiki": ("GTA wiki", "https://gta.wiki/w/Random_Events_in_GTA_VI", None),
    "x-void": ("Void_Forc", "https://x.com/Void_Forc/status/2129259085451178188", "2026-12-05"),
}
# Extra sources confirmed by opening the page. Keyed by item id.
# Donnie's Hat stays single source: the Game8 knife page does not mention the hat,
# and other pages that do are rewrites of the Game Rant article.
EXTRA = {
    "quest:get-shirleys-rum": ["game8-exotic"],
    "collectible:donnies-knife": ["game8-knife"],
    "collectible:flamingo-set": ["pcgamer", "polygon-cheats"],
    "car:queen-bee-paragon": ["gamesgg-paragon", "gtabase-queen"],
    "car:spiderweb-coquette": ["radar-spider"],
    "house:jasons-house": ["game8-house"],
    "house:pink-house-waning-sands": ["gamesgg-paragon", "gtabase-queen"],
    "activity:kenton-treasure-dives": ["outputlag"],
    "activity:moses-cars": ["game8-sell"],
    "activity:focus-loot": ["outputlag"],
}
ARROW = {"↑": "DPAD_UP", "↓": "DPAD_DOWN", "←": "DPAD_LEFT", "→": "DPAD_RIGHT"}
BAD = ("\u2014", "\u2013", "&", "PS5", "PlayStation", "Cross button", "Circle button")


def host(url):
    h = (urlparse(url).hostname or "").lower()
    return h[4:] if h.startswith("www.") else h


def root_domain(h):
    p = h.split(".")
    if len(p) > 2 and p[-2] not in ("co", "com"):
        return ".".join(p[-2:])
    return h


def parse_names(s):
    s = re.sub(r"\b(Dec|Nov|Oct) \d{1,2}, 20\d\d", "", s)
    s = re.sub(r"single source|cheat lists|main mission index", "", s, flags=re.I)
    s = re.sub(r",\s*and\b|\band\b", ",", s)
    return [n.strip(" ,") for n in s.split(",") if n.strip(" ,")]


def pubdate(s):
    m = re.search(r"(Dec|Nov|Oct) (\d{1,2}), (20\d\d)", s or "")
    if not m:
        return None
    mo = {"Oct": 10, "Nov": 11, "Dec": 12}[m.group(1)]
    return f"{m.group(3)}-{mo:02d}-{int(m.group(2)):02d}"


def slug(s):
    s = s.lower().replace("'", "")
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return re.sub(r"(^-|-$)", "", s)


def source(name, url, published=None, source_type=None):
    row = {"source_name": name, "source_url": url, "checked_date": TODAY}
    if published:
        row["published_date"] = published
    if source_type:
        row["source_type"] = source_type
    elif url and "gta.wiki" in url:
        row["source_type"] = "wiki"
    elif url and ("x.com/" in url or "twitter.com/" in url):
        row["source_type"] = "social"
    return row


def from_key(key):
    name, url, published = URLS[key]
    return source(name, url, published)


def domains_of(sources):
    out = set()
    for s in sources:
        if s.get("source_url"):
            out.add(root_domain(host(s["source_url"])))
    return out


def status_for(sources, rumor=False):
    if rumor:
        return "rumor"
    if not any(s.get("source_url") for s in sources):
        return "source_missing"
    return "verified" if len(domains_of(sources)) >= 2 else "single_source"


def check_text(label, text):
    for bad in BAD:
        if bad in (text or ""):
            raise SystemExit(f"forbidden text in {label}: {bad}")


def tip(tid, name, section, body, sources, kind="tip", unlock=1, focus=None, tags=None, details=None, input_=None, rumor=False):
    if len(body) > 320:
        raise SystemExit(f"body too long {tid} {len(body)}")
    check_text(tid, body + (details or "") + name)
    row = {
        "id": tid,
        "name": name,
        "section": section,
        "kind": kind,
        "body": body,
        "unlock_chapter": unlock,
        "sources": sources,
        "verification_status": status_for(sources, rumor=rumor),
        "tags": tags or [],
        "added": TODAY,
        "updated": TODAY,
    }
    if focus is not None:
        row["focus_chapter"] = focus
    if details:
        row["details"] = details
    if input_:
        row["input"] = input_
    return row


def build_items(v1):
    out = []
    for it in v1["items"]:
        names = parse_names(it["source"])
        h = host(it["href"])
        srcs = []
        used = False
        for n in names:
            dom = DOM.get(n, "")
            if dom and dom == h and not used:
                row = source(n, it["href"], pubdate(it["source"]))
                srcs.append(row)
                used = True
            elif dom and dom == h and used:
                continue
            else:
                # Named outlet with no URL of its own. Drop it unless EXTRA supplies one.
                continue
        if not used:
            # Fall back to the host we actually have.
            name = next((n for n, d in DOM.items() if d == h), h)
            srcs = [source(name, it["href"], pubdate(it["source"]))]
        have = {s["source_name"] for s in srcs}
        for key in EXTRA.get(it["id"], []):
            extra = from_key(key)
            if extra["source_name"] not in have and root_domain(host(extra["source_url"])) not in domains_of(srcs):
                srcs.append(extra)
                have.add(extra["source_name"])
            elif extra["source_name"] not in have:
                srcs.append(extra)
                have.add(extra["source_name"])
        m = re.search(r"Chapter (\d)", it.get("region") or "") or re.search(r"Chapter (\d)", it.get("unlock") or "")
        ch = int(m.group(1)) if m else None
        if ch is not None and not 1 <= ch <= 6:
            ch = None
        region = None if (it.get("region") or "").startswith("Chapter") else it.get("region")
        grid = it.get("grid") if region else None
        if grid and not re.fullmatch(r"[A-M][1-9]", grid):
            grid = None
        row = {
            "id": it["id"],
            "name": it["name"],
            "category": it["category"],
            "region": region,
            "grid": grid,
            "unlock_chapter": ch,
            "unlock": it.get("unlock") or "",
            "how": it.get("how") or "",
            "sources": srcs,
            "verification_status": status_for(srcs),
            "tags": [],
            "added": v1["updated"],
            "updated": v1["updated"],
        }
        check_text(it["id"], row["name"] + row["how"] + row["unlock"])
        out.append(row)
    return out


def build_cheats(v1_cheats, attributed):
    def norm(s):
        return re.sub(r"[^a-z0-9]", "", s.lower()).replace("stanier", "stainer")

    by_name = {norm(r["name"]): r for r in attributed}
    seen = collections.Counter()
    out = []
    url_for = {
        "GamesRadar": from_key("gr-cheats"),
        "PC Gamer": from_key("pcgamer"),
        "Polygon": from_key("polygon-cheats"),
    }
    for c in v1_cheats["cheats"]:
        base = "cheat:" + slug(c["name"])
        seen[base] += 1
        cid = base if seen[base] == 1 else f"{base}-{seen[base]}"
        attr = by_name[norm(c["name"])]
        srcs = [dict(url_for[name]) for name in attr["sources"]]
        toks = [ARROW[a] for a in c["dpad"] if a in ARROW]
        note = None
        # Short disagreement notes where the outlets do not say the same thing.
        if c["name"] == "$250,000":
            note = "GamesRadar says finish the story. Polygon says make $250,000 from fenced goods. PC Gamer lists no requirement."
        elif c["name"] == "Max Ammo":
            note = "GamesRadar and Polygon say 25 bronze medals. PC Gamer says 20."
        elif c["name"] in ("Unlimited Focus", "Attack Force") and "PC Gamer" in attr["sources"]:
            note = "GamesRadar gives the unlock as complete the story. PC Gamer lists the code and no requirement."
        row = {
            "id": cid,
            "name": c["name"],
            "type": c["type"],
            "unlock": c["unlock"],
            "unlock_chapter": 6,
            "input": [
                {"mode": "hold", "buttons": ["LB", "RB"]},
                {"mode": "press", "buttons": toks},
            ],
            "sources": srcs,
            "verification_status": status_for(srcs),
            "tags": [],
            "added": v1_cheats["updated"],
            "updated": v1_cheats["updated"],
            "xbox_input_tested": None,
        }
        if note:
            row["note"] = note
        check_text(cid, row["name"] + row["unlock"] + (note or ""))
        out.append(row)
    return out


def build_leads(v1):
    month = {"Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4, "May": 5, "Jun": 6, "Jul": 7, "Aug": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12}
    out = []
    for lead in v1["leads"]:
        m = re.match(r"([A-Za-z]+)\s+(\d{1,2})", lead["date"])
        posted = f"2026-{month[m.group(1)]:02d}-{int(m.group(2)):02d}"
        author = lead["detail"].split(",")[0].split(".")[0].strip()
        author = author.replace(" on X", "")
        if len(author) > 80 or re.search(r"\b(and|,)\b|\d{4}", author):
            author = "X post"
        row = {
            "id": "lead:" + slug(lead["title"])[:70].strip("-"),
            "name": lead["title"],
            "unlock_chapter": None,
            "posted": posted,
            "detail": lead["detail"][:320],
            "sources": [source(author, lead["href"], posted, "social")],
            "verification_status": "rumor",
            "tags": [],
            "added": v1["updated"],
            "updated": v1["updated"],
        }
        check_text(row["id"], row["name"] + row["detail"])
        out.append(row)
    return out


def build_tips():
    ol = [from_key("outputlag")]
    poly_m = [from_key("polygon-money")]
    both_money = [from_key("outputlag"), from_key("polygon-money")]
    heat_p = [from_key("polygon-heat")]
    heat_both = [from_key("polygon-heat"), from_key("gr-heat")]
    begin = [from_key("polygon-begin")]
    cheats_both = [from_key("gr-cheats"), from_key("polygon-cheats")]
    cheats_three = [from_key("gr-cheats"), from_key("pcgamer"), from_key("polygon-cheats")]
    gs = [from_key("gamespot")]
    gg = [from_key("gamesgg")]
    dot = [from_key("dot")]
    cut = [from_key("gr-cut")]
    buildings = [from_key("gr-buildings")]
    hold_lb = [{"mode": "hold", "buttons": ["LB", "RB"]}]
    tips = [
        tip("tip:cheats-save-first", "Save first", "cheats-howto",
            "Any cheat turns off saving and achievements for the rest of that session. Quit and reload to get both back.",
            cheats_both, kind="callout", tags=["cheats"]),
        tip("tip:cheats-unlock-finish-story", "Finish every main mission", "cheats-howto",
            "Cheats do nothing until the story is complete, even if you already know the code. PC Gamer counts 91 story missions.",
            cheats_three, kind="step", tags=["cheats"]),
        tip("tip:cheats-unlock-open-menu", "Open the Cheats menu", "cheats-howto",
            "Open the pause menu, press RB to reach the Progress tab, then open Cheats. The menu is not there before the story ends.",
            cheats_both, kind="step", tags=["cheats"],
            input_=[{"mode": "press", "buttons": ["RB"]}]),
        tip("tip:cheats-unlock-challenge", "Clear each cheat challenge", "cheats-howto",
            "A pop-up tells you when a cheat unlocks, and the menu swaps the requirement for the code. Progress from before the ending counts.",
            cheats_both, kind="step", tags=["cheats"]),
        tip("tip:cheats-enter-phone", "Open the phone", "cheats-howto",
            "In free roam, press D-pad Up to take out your phone.",
            cheats_both, kind="step", tags=["cheats"],
            input_=[{"mode": "press", "buttons": ["DPAD_UP"]}]),
        tip("tip:cheats-enter-hold", "Hold LB and RB", "cheats-howto",
            "On the phone home screen, hold LB and RB together. Then enter the D-pad sequence while still holding both.",
            cheats_both, kind="step", tags=["cheats"], input_=hold_lb),
        tip("tip:cheats-enter-sequence", "Enter the sequence", "cheats-howto",
            "Enter the D-pad sequence while holding LB and RB. Read the arrows from left to right. Your Cheats menu is the final word on each code.",
            cheats_both, kind="step", tags=["cheats"]),
        tip("tip:money-bank-it", "Bank it, or lose it", "money",
            "Dying or getting busted costs the cash in your pocket. Stash it under the bedroom floor, then use an ATM once BuckMe is open.",
            both_money, kind="callout", focus=1, tags=["early-money"]),
        tip("tip:money-check-the-mailbox", "Check the mailbox outside Jason's house", "money",
            "Mission pay and money from Donnie and Brian often lands in the mailbox. Check it every time you leave the house.",
            ol, focus=1, tags=["early-money"]),
        tip("tip:money-kenton-dives", "Kenton treasure dives", "money",
            "After Island Dreams, purple chest icons mark wrecks. The first pays about $1,400 in cash and nobody shoots at you.",
            [from_key("outputlag"), from_key("gr-activities")], focus=1, tags=["early-money"]),
        tip("tip:money-shirleys-rum", "Cash at the rum store", "money",
            "At the liquor store, go around the left wall into the backyard, deal with the guards, and talk to the parrot. About $1,300 is in a wall vent by the generator.",
            [from_key("outputlag"), from_key("game8-exotic")], focus=1, tags=["early-money"]),
        tip("tip:money-random-events", "Random events pay well", "money",
            "A smuggler plane crashes near the long bridge toward Hamlet, and exploding boats drop packages worth about $1,500 to $2,000.",
            ol, focus=1, tags=["early-money"]),
        tip("tip:money-brian-lockup", "Sell to Brian, then check the mailbox", "money",
            "Sell drugs, jewelry and marked bills at Brian's lockup. He pays later at the house. The keypad code 7700 is from one source.",
            ol, focus=1, tags=["early-money"]),
        tip("tip:money-focus-loot", "Use Focus to spot cash", "money",
            "Outside fights, click both sticks. Focus lights up loose cash and loot. It does not drain outside combat.",
            [from_key("outputlag"), from_key("gr-buildings")], focus=1, tags=["early-money"],
            input_=[{"mode": "click", "buttons": ["LS_CLICK", "RS_CLICK"]}]),
        tip("tip:money-skip-mugging", "Skip mugging", "money",
            "Mugging pays about $100 to $200. In a store, ignore customers, go to the register, then look for a safe.",
            both_money, focus=1, tags=["early-money"]),
        tip("tip:money-family-savings", "Move cash before Tourist Trap", "money",
            "Before Tourist Trap, move money into BuckMe Family Savings. Cash, the floor stash and the main balance do not carry into Chapter 2.",
            ol, focus=1, tags=["early-money"]),
        tip("tip:money-moses", "Moses buys untracked cars", "money",
            "In Chapter 2, Moses in Port Gellhorn buys untracked cars for about $1,000 to $2,000. Scan first. He refuses tracked cars and cars stolen nearby.",
            [from_key("outputlag"), from_key("game8-sell")], unlock=2, focus=2, tags=["early-money"]),
        tip("tip:money-jewelry", "Back door jewelry stores", "money",
            "In Chapter 3, back door jewelry stores pay about $20,000. Polygon names Victoria Lee Jeweler in Capri and Blanc and Giroux in the Decor District.",
            poly_m, unlock=3, focus=3, tags=["early-money"]),
        tip("tip:money-pay-n-spray", "Pay 'n' Spray cash", "money",
            "In Chapter 3, steal a valuable untracked car next to a Pay 'n' Spray and drive it in. Ocean Beach paid about $7,000 in one test, with a short cooldown.",
            poly_m, unlock=3, focus=3, tags=["early-money"]),
        tip("tip:money-banks", "Bank robberies", "money",
            "At the end of Chapter 3, bank robberies pay about $15,000. Aim at a guard as you walk in, bring your partner, and leave when you hear sirens.",
            poly_m, unlock=3, focus=3, tags=["early-money"]),
        tip("tip:cars-thrax", "Fastest car: Truffade Thrax", "cars",
            "Andrew Node's Truffade Thrax is in the garage of his mansion, south Starfish Island. Follow the NoFlusher tags. About $70,000 to register.",
            gs, focus=1, tags=["cars"]),
        tip("tip:cars-emerus", "Honeycomb Progen Emerus", "cars",
            "Under a yellow tent at a car rental lot in Crosstown, Vice City. Needs the Key Cloner and has an Advanced Tracker. You may need to reload for it to spawn.",
            gs, unlock=3, focus=3, tags=["cars"]),
        tip("tip:cars-elegy", "Annis Drifter Elegy", "cars",
            "Best handling in the GameSpot set. Garage on the north side of Gellhorn International Raceway. A Slim Jim opens it.",
            gs, unlock=2, focus=2, tags=["cars"]),
        tip("tip:cars-alvino", "Principe Burnished Alvino", "cars",
            "Fastest bike in the GameSpot set. Garage of the house just right of Node's mansion on central Starfish Island. Two guards walk the grounds.",
            gs, focus=1, tags=["cars"]),
        tip("tip:cars-vitello", "Dante's Pegassi Vitello", "cars",
            "Garage of Dante Fresh's mansion, west Starfish Island. Key Cloner, Advanced Tracker, and guards. About $43,750 to register.",
            gs, unlock=3, focus=3, tags=["cars"]),
        tip("tip:cars-vespucci", "Red supercar on Vespucci Island", "cars",
            "Middle of the three islands on the Rialto Causeway. In the driveway of a gated house, beside a black SUV.",
            gg, tags=["cars"]),
        tip("tip:cars-casanova", "Gold SUV on Casanova Island", "cars",
            "In the garage of the big house in the middle of Casanova Island. The front plate reads CASHTLKS.",
            gg, tags=["cars"]),
        tip("tip:cars-crimson", "Gold supercar at Crimson Palms", "cars",
            "Beachfront tower north of the Vice Beach label. Take the curved ramp to the covered upper level.",
            gg, tags=["cars"]),
        tip("tip:cars-fountain", "Mansion with a fountain", "cars",
            "East side of the island above the word County on the Vice-Dale County label. The game offers Break In and Clone Key.",
            gg, unlock=3, focus=3, tags=["cars"]),
        tip("tip:cars-scan-first", "Scan the car first", "cars",
            "Scan with WAiNK before you take a car. It shows how to get in, the tracker, the value and the registration price.",
            gg, tags=["cars"]),
        tip("tip:cars-key-cloner", "Keyless cars need the Key Cloner", "cars",
            "Keyless cars need the Key Cloner from Randy in Chapter 3, mission Clonin' Keys, Makin' Gs. Cloning does not remove the tracker.",
            gg, unlock=3, focus=3, tags=["cars"]),
        tip("tip:cars-advanced-tracker", "Plan around an advanced tracker", "cars",
            "An advanced tracker lets police see you when you slow down or stop. Plan the route before you leave the property.",
            gg, tags=["cars"]),
        tip("tip:cars-register", "Register it to keep it", "cars",
            "No tracker: Moses in Port Gellhorn, from Chapter 2. A standard tracker: any Pay 'n' Spray, from early Chapter 3. You also need a free vehicle slot.",
            gg, unlock=2, focus=2, tags=["cars"]),
        tip("tip:police-get-away", "Get away first", "police",
            "Use your fastest vehicle, leave the highway, then go off road. Swapping vehicles, diving, or ducking into a building also breaks the chase.",
            heat_p, kind="step", tags=["heat"]),
        tip("tip:police-watch-stars", "Watch the stars", "police",
            "Flashing stars mean they are losing you. Transparent stars mean a crime was reported but they do not know who did it, so leave before they arrive.",
            heat_p, kind="step", tags=["heat"]),
        tip("tip:police-clear-icons", "Clear every heat icon", "police",
            "Icons under the stars show what the cops know. Fixing one removes that icon at once. The fixes are in the table on this page.",
            heat_both, kind="step", tags=["heat"]),
        tip("tip:police-red-zone", "Leave the red zone", "police",
            "No wanted level applies outside the red zone on the map, and the status fades with time. Do not shoot cops or hit civilians while you leave.",
            heat_p, kind="step", tags=["heat"]),
        tip("tip:police-face", "Face", "police",
            "Put on a cap and sunglasses or get a haircut. Keep a spare pair on you.",
            heat_p, kind="table-row", tags=["heat"]),
        tip("tip:police-clothes", "Clothes", "police",
            "Change outfits. Any clothing store changing room works. You do not have to buy anything.",
            heat_p, kind="table-row", tags=["heat"]),
        tip("tip:police-vehicle", "Vehicle", "police",
            "Swap cars, or respray at a Pay 'n' Spray after you lose the cops. The icon can also drop when you step out after an escape.",
            heat_both, kind="table-row", tags=["heat"]),
        tip("tip:police-weapon", "Weapon", "police",
            "Holster your sidearm. Long guns must be dropped or put in the trunk.",
            heat_p, kind="table-row", tags=["heat"]),
        tip("tip:police-partner", "Partner", "police",
            "Split Jason and Lucia up. If either one gets caught, you are busted.",
            [from_key("gr-heat")], kind="table-row", tags=["heat"]),
        tip("tip:police-camera", "Camera", "police",
            "Destroy the recorder at the scene, usually behind the counter. A cloud icon means the footage is backed up and cannot be wiped.",
            heat_p, kind="table-row", tags=["heat"]),
        tip("tip:police-duck", "Duck while driving", "police",
            "Press B to duck while you drive.",
            heat_p, tags=["heat"], input_=[{"mode": "press", "buttons": ["B"]}]),
        tip("tip:police-shoot-back", "Shoot from a vehicle", "police",
            "Hold LB and press RB to shoot back from a vehicle.",
            heat_p, tags=["heat"],
            input_=[{"mode": "hold", "buttons": ["LB"]}, {"mode": "press", "buttons": ["RB"]}]),
        tip("tip:police-bike-kick", "Kick from a bike", "police",
            "On a bike, press X to kick sideways.",
            heat_p, tags=["heat"], input_=[{"mode": "press", "buttons": ["X"]}]),
        tip("tip:police-uturn", "Sudden U-turn", "police",
            "Hold A, the handbrake, and steer to make a sudden U-turn.",
            heat_p, tags=["heat"], input_=[{"mode": "hold", "buttons": ["A"]}]),
        tip("tip:police-pull-driver", "Pull a driver out", "police",
            "No car nearby? Block a driver's path and pull them out. It is faster than breaking into a parked car.",
            heat_p, tags=["heat"]),
        tip("tip:police-scooter", "Call the impound car", "police",
            "Left a car at the scene? Open the Scooter Bros app and have it delivered from the impound. It costs a bit extra.",
            heat_p, tags=["heat"]),
        tip("tip:police-zombix", "Carry zombix", "police",
            "Zombix is your health item. Buy it at grocery stores, or find it in hideouts and bathrooms. Open your loadout and press the prompt.",
            begin, tags=["heat"]),
        tip("tip:police-focus-aim", "Focus in a fight", "police",
            "Focus slows time in a shootout so you can hit weak spots. Outside combat it does not drain.",
            begin, tags=["heat"]),
        tip("tip:police-limbs", "Aim for arms and legs", "police",
            "Hit arms and legs to put people down without raising your wanted level.",
            begin, tags=["heat"]),
        tip("tip:police-mask", "Wear a mask before the crime", "police",
            "Put a mask on before a crime and take it off after. A mask put on after the crime looks suspicious.",
            begin, tags=["heat"]),
        tip("tip:police-long-gun", "Keep long guns hidden", "police",
            "Carrying a long gun in the open can get you arrested even with no stars. Keep two sidearms hidden on you.",
            begin, tags=["heat"]),
        tip("tip:police-quiet", "Stay where nobody is watching", "police",
            "Crimes with no witnesses, or only other criminals watching, raise no heat. Quiet shops and remote spots work best.",
            begin, tags=["heat"]),
        tip("tip:after-keep-playing", "You keep playing after the ending", "after-story",
            "The game puts you back just before the final mission, with Jason and Lucia both playable. Money, cars, weapons and properties carry over.",
            dot, unlock=6, focus=6, tags=["after-story"]),
        tip("tip:after-replay-ending", "The ending stays on the map", "after-story",
            "The final mission marker stays, so you can replay the ending. There is no menu to replay earlier missions and no New Game Plus.",
            dot, unlock=6, focus=6, tags=["after-story"]),
        tip("tip:after-collect", "Use the free roam list", "after-story",
            "Hunt collectibles, vehicle scans, stunt jumps and shooting range medals. Pool, mini golf, kayaking, scuba, parachuting and the gym are all still there.",
            dot, unlock=6, focus=6, tags=["after-story"]),
        tip("tip:after-cheat-goals", "Cheat unlocks make a goal list", "after-story",
            "The cheat list asks for things like 50 stunt jumps, 100 fish, 50 meditations and 20 watches. Treat that as a goal list, not an outlet's advice.",
            [from_key("gr-cheats")], unlock=6, focus=6, tags=["after-story"]),
        tip("tip:after-scoop", "Open yellow Scoop containers", "after-story",
            "Meet the Heders in Chapter 3 gives you the Cut-Off Tool. Press Y at the doors, then hold RT and keep the gauge in the pink band.",
            cut, unlock=3, focus=3, tags=["after-story"],
            input_=[{"mode": "press", "buttons": ["Y"]}, {"mode": "hold", "buttons": ["RT"]}]),
        tip("tip:after-random", "Stop for street events", "after-story",
            "Random events are not on the map. Stop when you see one. They can lead to odd side activities.",
            begin, tags=["after-story"]),
        tip("tip:begin-cash", "Do not carry cash", "beginner",
            "You lose the cash you are carrying if you die. Bank it or stash it.",
            begin, tags=["beginner"]),
        tip("tip:begin-tourist-trap", "Do not enter Tourist Trap with a full stash", "beginner",
            "Only Family Savings carries into Chapter 2. The stash and the main BuckMe balance do not.",
            ol, tags=["beginner"]),
        tip("tip:begin-saves", "Keep a manual save each chapter", "beginner",
            "You cannot replay missions from a menu. There are 15 manual slots. Keep a save at the start of each chapter.",
            dot, tags=["beginner"]),
        tip("tip:begin-sirens", "Leave when you hear sirens", "beginner",
            "Getting greedy in a robbery is how you get caught. When you hear sirens, stop looting and leave.",
            begin, tags=["beginner"]),
        tip("tip:begin-outfit", "Change outfits between robberies", "beginner",
            "Police remember the clothes you wore last time. Do not rob a store in the same outfit.",
            ol, tags=["beginner"]),
        tip("tip:begin-register-not-mug", "Hit the register, not pedestrians", "beginner",
            "Mugging civilians pays poorly. The register and the safe are the point of a store robbery.",
            begin, tags=["beginner"]),
        tip("tip:begin-zombix", "Restock zombix before a fight", "beginner",
            "Running out of zombix before a fight is a common way to fail it. Buy a spare at a grocery store.",
            begin, tags=["beginner"]),
        tip("tip:begin-helmet", "Wear a helmet on a bike", "beginner",
            "Pick the helmet in your loadout once you are on the bike, or turn on auto equip helmet in the gameplay settings.",
            begin, tags=["beginner"]),
        tip("tip:begin-save-before-cheat", "Save before any cheat", "beginner",
            "Using a cheat turns saving off until you reload. Save first, or skip the cheat.",
            [from_key("polygon-cheats"), from_key("pcgamer")], tags=["beginner", "cheats"]),
        tip("tip:safety-no-login", "Never give out your console login", "safety",
            "Every cheat is unlocked inside the game's own Cheats menu. Do not enter your Xbox login on a cheat site, and do not download a code generator.",
            cheats_both, kind="callout", tags=["cheats"]),
        tip("tip:begin-enter-buildings", "Spot a building you can enter", "beginner",
            "Zoom the in-game map and look for a darker footprint. Entering is often trespassing. This map only lists places with a source.",
            buildings, tags=["beginner"]),
    ]
    return tips


def build_chapters(items, v1):
    by = {i["id"]: i for i in items}
    nxt = collections.defaultdict(list)
    for n in v1["nextIds"]:
        c = by[n]["unlock_chapter"] or 1
        if len(nxt[c]) < 5:
            nxt[c].append(n)
    labels = {1: "Chapter 1", 2: "Chapter 2", 3: "Chapter 3", 4: "Chapter 4", 5: "Chapter 5", 6: "Story complete"}
    return {
        "schema_version": 2,
        "default_chapter": 1,
        "cheats_unlock_chapter": 6,
        "chapters": [{"number": n, "label": labels[n], "next_ids": nxt.get(n, [])} for n in range(1, 7)],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--v1", default="/tmp/v1data")
    ap.add_argument("--cheats-attrib", default="/tmp/sources/cheats.json")
    ap.add_argument("--out", default="/workspace/data")
    a = ap.parse_args()
    items_v1 = json.load(open(os.path.join(a.v1, "items.json")))
    cheats_v1 = json.load(open(os.path.join(a.v1, "cheats.json")))
    leads_v1 = json.load(open(os.path.join(a.v1, "x-leads.json")))
    attributed = json.load(open(a.cheats_attrib))
    items = build_items(items_v1)
    cheats = build_cheats(cheats_v1, attributed)
    leads = build_leads(leads_v1)
    tips = build_tips()
    os.makedirs(a.out, exist_ok=True)
    json.dump({"schema_version": 2, "updated": items_v1["updated"], "regionLabels": items_v1["regionLabels"], "items": items},
              open(os.path.join(a.out, "items.json"), "w"), indent=1)
    json.dump({"schema_version": 2, "updated": cheats_v1["updated"], "cheats": cheats},
              open(os.path.join(a.out, "cheats.json"), "w"), indent=1)
    json.dump({"schema_version": 2, "updated": leads_v1["updated"], "leads": leads},
              open(os.path.join(a.out, "x-leads.json"), "w"), indent=1)
    json.dump({"schema_version": 2, "updated": TODAY, "tips": tips},
              open(os.path.join(a.out, "tips.json"), "w"), indent=1)
    json.dump(build_chapters(items, items_v1), open(os.path.join(a.out, "chapters.json"), "w"), indent=1)
    counts = collections.Counter()
    for group in (items, cheats, tips, leads):
        for r in group:
            counts[r["verification_status"]] += 1
            if any(s.get("needs_backfill") for s in r["sources"]):
                counts["needs_backfill"] += 1
    meta = {
        "schema_version": 2,
        "last_refresh": TODAY,
        "counts": {
            "items": len(items),
            "cheats": len(cheats),
            "tips": len(tips),
            "leads": len(leads),
            "verified": counts["verified"],
            "single_source": counts["single_source"],
            "rumor": counts["rumor"],
            "source_missing": counts["source_missing"],
            "needs_backfill": counts["needs_backfill"],
        },
    }
    json.dump(meta, open(os.path.join(a.out, "meta.json"), "w"), indent=1)
    print(json.dumps(meta["counts"], indent=1))
    print("chapters", [(c["number"], c["next_ids"]) for c in build_chapters(items, items_v1)["chapters"]])
    ids = [i["id"] for i in items]
    assert ids == [i["id"] for i in items_v1["items"]]
    assert len(cheats) == 61 and len(leads) == 9


if __name__ == "__main__":
    main()
