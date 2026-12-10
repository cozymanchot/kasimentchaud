"""Deterministic paper matting and cropping. Requires Pillow; no AI/model or network."""
from pathlib import Path
from statistics import median
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = Image.open(root / 'public/logo.jpeg').convert('RGB')
width, height = source.size
pixels = source.load()
# Sample only the darkest original ink to estimate its actual color.
ink_samples = [p for p in source.get_flattened_data() if max(p) < 100 and p[2] > p[0] + 15]
ink = tuple(int(median(p[c] for p in ink_samples)) for c in range(3))
result = Image.new('RGBA', source.size)
output = result.load()
# The source has clean paper strips on both sides of the mark. Estimate the paper
# on each scanline, including its lighting/color gradient, then solve ink coverage.
for y in range(height):
    strips = []
    for left, right in [(int(width*.05), int(width*.12)), (int(width*.88), int(width*.96))]:
        strips.append(tuple(median(pixels[x,y][c] for x in range(left,right)) for c in range(3)))
    for x in range(width):
        t = min(1, max(0, (x/width-.085)/.835))
        paper = tuple(strips[0][c]*(1-t)+strips[1][c]*t for c in range(3))
        p = pixels[x,y]
        vector = tuple(paper[c]-ink[c] for c in range(3))
        coverage = sum((paper[c]-p[c])*vector[c] for c in range(3))/sum(v*v for v in vector)
        # Suppress paper grain while preserving the antialiased outline.
        alpha = round(255*min(1,max(0,(coverage-.045)/.955)))
        output[x,y] = (*ink,alpha)
bounds = result.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
if not bounds:
    raise RuntimeError('No ink found')
pad = 12
box = (max(0,bounds[0]-pad), max(0,bounds[1]-pad), min(width,bounds[2]+pad), min(height,bounds[3]+pad))
# New pixel-only images: no inherited EXIF, profiles, comments, or generation metadata.
result.crop(box).save(root / 'public/logo-transparent.png', optimize=True)
source.crop(box).save(root / 'public/logo-cropped.png', optimize=True)
print('Original:', source.size, 'Cropped:', result.crop(box).size, 'Ink RGB:', ink, 'Bounds:', box)
