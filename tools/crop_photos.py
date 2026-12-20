# Crops of the site photos used on the page, one per layer plus the watering photo.
# Each crop keeps the layer in view and leaves out faces, sponsor boards and number plates.
# usage: python crop_photos.py <folder with the uploaded site photos> <out folder>   (file names as uploaded)
import os, sys
from PIL import Image, ImageOps
SRC, OUT = sys.argv[1], sys.argv[2]
CROPS = {
    'soil':    ('1fb0722b-b82f-43a5-a78c-987b050f9ab0', (400, 800, 900, 1175)),
    'gravel':  ('1fb0722b-b82f-43a5-a78c-987b050f9ab0', (420, 1160, 900, 1520)),
    'liner':   ('981d6ce3-502f-4a99-95f6-ee50fd5112dd', (140, 345, 1100, 720)),
    'wall':    ('e3af0538-5de5-4631-93ba-b160c1747329', (260, 860, 900, 1340)),
    'pipe':    ('9abf4158-5dc1-4aab-9a53-87a4fb3b76dd', (150, 960, 800, 1330)),
    'asphalt': ('845b4cac-f998-42b0-be6e-c6e5dc9e05b7', (430, 330, 1270, 860)),
    'water':   ('8a9cfd9b-2376-441f-933b-f28127e9e9c9', (300, 600, 1200, 1600)),
}
for name, (src, box) in CROPS.items():
    im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, src))).convert('RGB').crop(box)
    w = min(im.width, 760 if name == 'water' else 960)
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', 'WEBP', quality=80, method=6)
    print(name, im.size)
