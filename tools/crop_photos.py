# Crops of the site photos used on the page, one per layer plus the watering photo.
# Each crop keeps the layer in view and leaves out faces, people, sponsor boards and number plates.
# Soil, gravel, wall, pipe and asphalt are the photos AITCO picked for those layer numbers on 20-12-2026.
# usage: python crop_photos.py <folder with the uploaded site photos> <out folder> [name ...]
#        (file names as uploaded; with names, only those crops are made)
import os, sys
from PIL import Image, ImageOps
SRC, OUT, ONLY = sys.argv[1], sys.argv[2], set(sys.argv[3:])
CROPS = {
    'soil':    ('415bb840-6480-40e5-b8e0-01eb9c3f2af2', (0, 80, 692, 519)),      # top strip of site clutter left out
    'gravel':  ('cfab4a0b-ba6e-4d56-b746-ab47c5c39d5d', (805, 40, 1446, 620)),   # beside the photographer's shadow
    'liner':   ('981d6ce3-502f-4a99-95f6-ee50fd5112dd', (140, 345, 1100, 720)),
    'wall':    ('03eac24d-d75f-4a0a-ae32-b80df9817e98', (0, 276, 709, 551)),     # below the people and signs behind
    'pipe':    ('4ce5e349-5de1-48b6-954e-12640cd96536', (0, 146, 436, 425)),     # below the people and signs behind
    'asphalt': ('efbfc08d-ffaa-44f8-80ed-5b54f4f33aa3', (0, 0, 643, 648)),       # whole photo
    'water':   ('8a9cfd9b-2376-441f-933b-f28127e9e9c9', (330, 600, 1200, 1600)),  # starts right of the cut-off sign and the vest edge
}
for name, (src, box) in CROPS.items():
    if ONLY and name not in ONLY: continue
    im = ImageOps.exif_transpose(Image.open(os.path.join(SRC, src))).convert('RGB').crop(box)
    w = min(im.width, 760 if name == 'water' else 960)
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', 'WEBP', quality=80, method=6)
    print(name, im.size)
