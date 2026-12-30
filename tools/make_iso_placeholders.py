#!/usr/bin/env python3
"""Paint placeholder isometric tokens until the real kit lands."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public" / "assets" / "iso" / "placeholders"
ROOT.mkdir(parents=True, exist_ok=True)

def svg(body: str, bg: str = "#2a241c") -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <rect width="96" height="96" fill="{bg}"/>
  <polygon points="48,10 86,32 48,54 10,32" fill="#6d6254" stroke="#c4b08a" stroke-width="2"/>
  <polygon points="10,32 48,54 48,86 10,64" fill="#3d342a"/>
  <polygon points="86,32 48,54 48,86 86,64" fill="#4a4034"/>
  {body}
</svg>
'''

UNITS = {
    "unit-humans-militia.svg": ("#3d6ea8", "M"),
    "unit-humans-swordsmen.svg": ("#2f5f9a", "S"),
    "unit-humans-archers.svg": ("#4d7eb0", "A"),
    "unit-humans-spearmen.svg": ("#355f88", "P"),
    "unit-humans-knights.svg": ("#d4c07a", "K"),
    "unit-humans-monk.svg": ("#cfc6a8", "+"),
    "unit-orcs-grunts.svg": ("#8f2d2a", "G"),
    "unit-orcs-axeThrowers.svg": ("#a33b32", "X"),
    "unit-orcs-brutes.svg": ("#3f7a3a", "B"),
    "unit-orcs-wolfRiders.svg": ("#6a3030", "W"),
    "unit-orcs-shaman.svg": ("#7a4a9a", "*"),
}

HEROES = {
    "hero-kingPupsik.svg": ("#2f5f9a", "KP"),
    "hero-zaziBazazi.svg": ("#8f2d2a", "ZB"),
    "hero-dysonBell.svg": ("#c9a227", "DB"),
    "hero-kirkuDoo.svg": ("#b06a2a", "KD"),
    "hero-johnBlack.svg": ("#2a2a32", "JB"),
    "hero-princeAzaza.svg": ("#7a4a9a", "PA"),
    "hero-ilamDvesti.svg": ("#3f7a3a", "ID"),
}

ITEMS = {
    "item-ringOfJu.svg": "#e0c070",
    "item-jacobsKipa.svg": "#d8d0b0",
    "item-megaBihSword.svg": "#c0c8d0",
    "item-kokayina.svg": "#f0f0f0",
    "item-yablaka.svg": "#c43a32",
    "item-braceletOfSoften.svg": "#d4a0c8",
}

BUILDINGS = {
    "building-farm.svg": "#6a8a32",
    "building-market.svg": "#c9a227",
    "building-barracks.svg": "#8a5a32",
    "building-tower.svg": "#7a7468",
}

def label(text: str, fill: str) -> str:
    return f'<text x="48" y="50" text-anchor="middle" font-size="16" font-family="serif" fill="{fill}">{text}</text>'

for name, (color, mark) in UNITS.items():
    (ROOT / name).write_text(svg(f'<circle cx="48" cy="40" r="12" fill="{color}"/>' + label(mark, "#f4efe2")))

for name, (color, mark) in HEROES.items():
    (ROOT / name).write_text(svg(f'<rect x="34" y="26" width="28" height="28" rx="4" fill="{color}"/>' + label(mark, "#f4efe2"), "#1c1814"))

for name, color in ITEMS.items():
    (ROOT / name).write_text(svg(f'<circle cx="48" cy="40" r="14" fill="{color}" stroke="#1a120e" stroke-width="2"/>', "#241c16"))

for name, color in BUILDINGS.items():
    (ROOT / name).write_text(svg(f'<rect x="30" y="28" width="36" height="22" fill="{color}"/>', "#1e1a16"))

(ROOT / "ui-gold.svg").write_text(svg('<circle cx="48" cy="40" r="12" fill="#e0c070"/>'))
(ROOT / "ui-gem.svg").write_text(svg('<polygon points="48,26 60,40 48,54 36,40" fill="#b07ad4"/>'))
(ROOT / "ui-food.svg").write_text(svg('<ellipse cx="48" cy="40" rx="14" ry="10" fill="#c47a3a"/>'))
print(f"wrote placeholders to {ROOT}")
