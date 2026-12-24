"""Cuts the emblem out of logo.png and writes every logo file the apps need. The artwork itself is not changed.

Run from the project root: python3 tools/make-logo.py   (needs Pillow)
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

src = Image.open("logo.png").convert("RGB")
w, h = src.size
# The emblem is not a perfect circle, so follow its real edge: flood the black corners and keep the rest.
dark = src.convert("L").point(lambda v: 0 if v < 48 else 255)
flood = dark.copy()
for corner in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
    if flood.getpixel(corner) == 0:
        ImageDraw.floodfill(flood, corner, 128)
mask = flood.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MedianFilter(5))
mask = mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.1))
cut = src.convert("RGBA")
cut.putalpha(mask)
box = mask.point(lambda v: 255 if v > 8 else 0).getbbox()
cut = cut.crop(box)
side = max(cut.size)
emblem = Image.new("RGBA", (side, side), (0, 0, 0, 0))
emblem.paste(cut, ((side - cut.width) // 2, (side - cut.height) // 2))


def save(path, size, background=None, scale=1.0):
    inner = emblem.resize((round(size * scale),) * 2, Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), background or (0, 0, 0, 0))
    canvas.alpha_composite(inner, ((size - inner.width) // 2,) * 2)
    (canvas.convert("RGB") if background else canvas).save(path, **({"quality": 90} if path.endswith("webp") else {}))


IVORY, WINE = (253, 246, 233, 255), (23, 9, 12, 255)
save("backend/assets/logo.png", 320)
for app in ("user", "admin"):
    save(f"{app}/public/logo.webp", 256)
    save(f"{app}/public/favicon.png", 64)
    save(f"{app}/public/apple-touch-icon.png", 180, IVORY, 0.92)
save("user/public/icon-192.png", 192, IVORY, 0.86)
save("user/public/icon-512.png", 512, IVORY, 0.86)
# Sources for @capacitor/assets
save("user/resources/icon-only.png", 1024, IVORY, 0.92)
save("user/resources/icon-foreground.png", 1024, None, 0.66)
Image.new("RGB", (1024, 1024), IVORY[:3]).save("user/resources/icon-background.png")
save("user/resources/splash.png", 2732, IVORY, 0.3)
save("user/resources/splash-dark.png", 2732, WINE, 0.3)
print("Logo files written")
