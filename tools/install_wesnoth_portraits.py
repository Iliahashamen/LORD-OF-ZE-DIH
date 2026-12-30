#!/usr/bin/env python3
"""Install army-prep portraits from the RIZHON Wesnoth kit, plus GPL gap fills."""
from __future__ import annotations

import tarfile
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
KIT = Path("/cursor/stores/bot/lozd-art/wesnoth-kit.tgz")
OUT = ROOT / "public" / "assets" / "wesnoth"
OUT.mkdir(parents=True, exist_ok=True)

# Kit frames. Gaps noted in the kit INDEX are filled from Wesnoth mainline.
KIT_FRAMES = {
    "unit-humans-militia.png": "wesnoth-mainline/units/human-loyalists/spearman/spearman-stand-s-1.png",
    "unit-humans-swordsmen.png": "wesnoth-mainline/units/human-loyalists/swordsman/swordsman-defend-1.png",
    "unit-humans-archers.png": "wesnoth-mainline/units/human-loyalists/bowman/bowman-bow.png",
    "unit-humans-spearmen.png": "wesnoth-mainline/units/human-loyalists/pikeman/pikeman-idle-1.png",
    "unit-humans-knights.png": "wesnoth-mainline/units/human-loyalists/knight/knight.png",
    "unit-orcs-grunts.png": "wesnoth-mainline/units/orcs/grunt/grunt-stand-se-1.png",
    "unit-orcs-axeThrowers.png": "wesnoth-mainline/units/orcs/archer/archer-bow.png",
    "unit-orcs-brutes.png": "wesnoth-mainline/units/orcs/warrior/warrior-defend-1.png",
    "hero-kingPupsik.png": "wesnoth-mainline/units/human-loyalists/general/general-leading2.png",
    "hero-zaziBazazi.png": "wesnoth-mainline/units/orcs/warlord/warlord-defend-2.png",
    "hero-dysonBell.png": "wesnoth-mainline/units/human-loyalists/lieutenant/lieutenant-defend.png",
    "hero-kirkuDoo.png": "wesnoth-mainline/units/human-loyalists/horseman/horseman.png",
    "hero-johnBlack.png": "wesnoth-mainline/units/human-loyalists/royalguard/royalguard-defend-1.png",
    "hero-ilamDvesti.png": "wesnoth-mainline/units/human-loyalists/longbowman/longbowman-idle-1.png",
}

GAP_URLS = {
    "unit-humans-monk.png": "https://raw.githubusercontent.com/wesnoth/wesnoth/master/data/core/images/units/human-magi/white-mage.png",
    "unit-orcs-wolfRiders.png": "https://raw.githubusercontent.com/wesnoth/wesnoth/master/data/core/images/units/goblins/direwolver.png",
    "unit-orcs-shaman.png": "https://raw.githubusercontent.com/wesnoth/wesnoth/master/data/core/images/units/trolls/shaman.png",
    "hero-princeAzaza.png": "https://raw.githubusercontent.com/wesnoth/wesnoth/master/data/core/images/units/human-magi/white-mage+female.png",
}

BLUE = (48, 92, 168)
RED = (156, 42, 42)


def is_team(r: int, g: int, b: int, a: int) -> bool:
    if a < 20:
        return False
    return r > 70 and b > 30 and g < r * 0.72 and g + 10 < b + r * 0.35


def recolor(im: Image.Image, team: tuple[int, int, int]) -> Image.Image:
    src = im.convert("RGBA")
    px = src.load()
    tr, tg, tb = team
    for y in range(src.height):
        for x in range(src.width):
            r, g, b, a = px[x, y]
            if not is_team(r, g, b, a):
                continue
            shade = max(r, b) / 214
            px[x, y] = (
                min(255, int(tr * shade + 18)),
                min(255, int(tg * shade + 12)),
                min(255, int(tb * shade + 18)),
                a,
            )
    return src


def load_kit(archive: tarfile.TarFile, name: str) -> Image.Image:
    member = archive.getmember(name)
    raw = archive.extractfile(member)
    if raw is None:
        raise FileNotFoundError(name)
    return Image.open(BytesIO(raw.read()))


def main() -> None:
    with tarfile.open(KIT, "r:gz") as archive:
        for dest, src in KIT_FRAMES.items():
            team = RED if "orcs" in dest or dest == "hero-zaziBazazi.png" else BLUE
            recolor(load_kit(archive, src), team).save(OUT / dest)
            print("kit", dest, src)
        copying = archive.extractfile("wesnoth-mainline/COPYING")
        if copying:
            (OUT / "COPYING").write_bytes(copying.read())
    for dest, url in GAP_URLS.items():
        with urllib.request.urlopen(url) as response:
            im = Image.open(BytesIO(response.read()))
        team = RED if "orcs" in dest else BLUE
        recolor(im, team).save(OUT / dest)
        print("gap", dest)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
