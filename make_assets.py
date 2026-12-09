#!/usr/bin/env python3
"""PIL assets for TONScope: letter-mark icons + banner (Telegram blue)."""
import os
from PIL import Image, ImageDraw, ImageFont

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site")
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
BG = (14, 22, 33)          # Telegram dark
ACC = (42, 171, 238)       # #2AABEE
WHITE = (255, 255, 255)


def icon(size, path):
    img = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(img)
    m = size * 0.08
    d.rounded_rectangle([m, m, size - m, size - m], radius=size * 0.22, fill=ACC)
    f = ImageFont.truetype(BOLD, int(size * 0.58))
    t = "T"
    bb = d.textbbox((0, 0), t, font=f)
    d.text(((size - (bb[2] - bb[0])) / 2 - bb[0], (size - (bb[3] - bb[1])) / 2 - bb[1]),
           t, font=f, fill=WHITE)
    img.save(path)


icon(192, os.path.join(SITE, "icon-192.png"))
icon(512, os.path.join(SITE, "icon-512.png"))
icon(180, os.path.join(SITE, "apple-touch-icon.png"))

# banner 1200x630
b = Image.new("RGB", (1200, 630), BG)
d = ImageDraw.Draw(b)
for i in range(630):
    c = tuple(int(BG[j] + (ACC[j] - BG[j]) * (i / 630) * 0.30) for j in range(3))
    d.line([(0, i), (1200, i)], fill=c)
f1 = ImageFont.truetype(BOLD, 118)
f2 = ImageFont.truetype(BOLD, 42)
d.text((70, 200), "TONScope", font=f1, fill=WHITE)
d.text((74, 345), "Explore the Telegram & TON ecosystem.", font=f2, fill=(160, 210, 245))
# paper plane in a circle (Telegram-ish), right side
cx, cy, r = 985, 300, 120
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=ACC)
d.polygon([(cx - 62, cy + 6), (cx + 66, cy - 52), (cx + 30, cy + 62), (cx + 8, cy + 20)],
          fill=WHITE)
d.polygon([(cx + 8, cy + 20), (cx + 66, cy - 52), (cx - 10, cy + 2)], fill=(210, 235, 250))
b.save(os.path.join(SITE, "banner.png"))
print("assets written to", SITE)
