# Draws the app icon (a stick figure with arms raised) at the sizes phones ask for.
import os, sys
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
BG, FG = (15, 22, 20), (79, 209, 165)

def icon(size, scale=1.0):
    s = 4  # supersample for smooth edges
    n = size * s
    img = Image.new('RGB', (n, n), BG)
    d = ImageDraw.Draw(img)
    def p(x, y):  # figure coordinates (-1..1) -> pixels, shrunk by `scale`
        return (n / 2 + x * scale * n / 2, n / 2 + y * scale * n / 2)
    w = int(0.085 * scale * n)
    def line(a, b):
        d.line([p(*a), p(*b)], fill=FG, width=w)
        for q in (a, b):
            cx, cy = p(*q); d.ellipse([cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2], fill=FG)
    line((0, -0.3), (0, 0.22))                                # trunk
    line((0, -0.2), (-0.46, -0.54)); line((0, -0.2), (0.46, -0.54)) # raised arms
    line((0, 0.22), (-0.26, 0.72)); line((0, 0.22), (0.26, 0.72))   # legs
    cx, cy = p(0, -0.62); r = 0.13 * scale * n
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=FG)      # head
    return img.resize((size, size), Image.LANCZOS)

os.makedirs(OUT, exist_ok=True)
icon(192, 0.82).save(os.path.join(OUT, 'icon-192.png'))
icon(512, 0.82).save(os.path.join(OUT, 'icon-512.png'))
icon(512, 0.62).save(os.path.join(OUT, 'icon-maskable-512.png'))
icon(180, 0.8).save(os.path.join(OUT, 'apple-touch-icon.png'))
print('Wrote icons/')
