"""Real paintings for ฝันดี & Co.'s office walls, packed into one atlas: public/models/interview/art.webp.

    python3 src/onboard/tools/officeart.py

Fetches public-domain works from the Art Institute of Chicago (API data CC0; these images are public domain),
resamples them smoothly at twice the slot size (a 1024px atlas, full colour, no posterising), lifts the colour a touch and
packs them (rects below are in 512 units; the UVs in office.ts are normalised, so the atlas scale is free):
  catskill  (0, 0, 384, 255)    George Inness, Catskill Mountains, 1870           artic.edu/artworks/68388
  owl       (384, 0, 128, 352)  Utagawa Hiroshige, Small-horned owl, pine, and crescent moon, 1830s  artic.edu/artworks/47526
  chailly   (0, 256, 310, 250)  Frederic Bazille, Landscape at Chailly, 1865      artic.edu/artworks/44017
The rects are mirrored in src/onboard/office.ts (ART).
"""
import io
import os
import urllib.request

from PIL import Image, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'interview', 'art.webp')
WORKS = [
    ('catskill', '842d212c-c755-f372-d73f-7d0581051c46', (0, 0, 384, 255)),
    ('owl', '997dc4f5-3a37-5b64-3fa6-efce356ebe01', (384, 0, 128, 352)),
    ('chailly', 'c4648834-49dd-3589-6ac3-66d41fd574ef', (0, 256, 310, 250)),
]


def fetch(image_id: str) -> Image.Image:
    url = f'https://www.artic.edu/iiif/2/{image_id}/full/1686,/0/default.jpg'
    req = urllib.request.Request(url, headers={'User-Agent': 'curl/8.5.0'})
    return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read())).convert('RGB')


SCALE = 2


def main():
    atlas = Image.new('RGB', (512 * SCALE, 512 * SCALE), (40, 28, 20))
    for name, iid, (x, y, w, h) in WORKS:
        im = fetch(iid)
        x, y, w, h = x * SCALE, y * SCALE, w * SCALE, h * SCALE
        # crop to the slot's aspect, then resample smoothly
        a, b = w / h, im.width / im.height
        if b > a:
            cw = round(im.height * a); im = im.crop(((im.width - cw) // 2, 0, (im.width - cw) // 2 + cw, im.height))
        else:
            ch = round(im.width / a); im = im.crop((0, (im.height - ch) // 2, im.width, (im.height - ch) // 2 + ch))
        im = im.resize((w, h), Image.LANCZOS)
        im = ImageEnhance.Contrast(im).enhance(1.06)
        im = ImageEnhance.Color(im).enhance(1.08)
        atlas.paste(im, (x, y))
        print(name, im.size)
    atlas.save(OUT, 'WEBP', quality=88, method=6)
    print('wrote', OUT, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
