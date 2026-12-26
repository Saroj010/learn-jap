# Cuts the blossom branches out of a still from the owner's cherry tree video and saves img/sakura.webp.
# Everything else in the still (garden, stream, mountain, sky) is dropped.
#   ffmpeg -i video.mp4 -frames:v 1 still.png && python3 tools/sakura/cut.py still.png img/sakura.webp
# Needs Pillow, NumPy and SciPy. Not part of the website.
import sys
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as nd

UP = 1.5  # worked on enlarged, so that the cut edges are smooth
still = ImageOps.mirror(Image.open(sys.argv[1]).convert('RGB')).crop((150, 0, 930, 560))  # mirrored: the branches reach in from the right
still = still.resize((round(still.width * UP), round(still.height * UP)), Image.LANCZOS)
W, H = still.size
a = np.asarray(still).astype('f4') / 255
ramp = lambda v, lo, hi: np.clip((v - lo) / (hi - lo), 0, 1)
blur = lambda v, s: nd.gaussian_filter(v, s * UP)
light = a @ np.array([.3, .59, .11], 'f4')
# Video stores colour in coarse blocks, so colour is judged a little blurred and brightness is not.
r, g, b = (blur(a[..., i], 1.6) for i in range(3))

# Blossom: more red and more blue than green. Red maple has little blue, so it stays out.
pink = ramp((r - g) + 1.2 * (b - g), .07, .17) * ramp(b - g, .01, .05) * ramp(light, .28, .45)
crowd = blur(pink, 11)
wood = ramp(-light, -.52, -.38) * ramp(r - g, -.05, 0) * ramp(crowd, .15, .35)  # dark and brown, close to blossom
box = np.zeros((H, W), 'f4'); box[round(170 * UP):round(238 * UP), round(550 * UP):round(665 * UP)] = 1
limb = blur(box, 3) * ramp(-light, -.74, -.6) * ramp(r - b, -.03, .03)           # the big limb has sun on it
inside = ramp(crowd, .5, .75)                                                  # small gaps deep in the crown
alpha = np.maximum.reduce([pink, wood, limb, inside])

# Loose spots (petals in the air, bits of the garden) go.
spots, count = nd.label(alpha > .3)
sizes = nd.sum(np.ones_like(alpha), spots, range(1, count + 1))
alpha = np.minimum(alpha, blur(np.isin(spots, 1 + np.where(sizes > 1500 * UP ** 2)[0]).astype('f4'), 1.5) * 1.6)
alpha = ramp(blur(alpha, .7), .2, .85)

# A piece of a garden tree further back, below the crown
alpha[round(350 * UP):round(425 * UP), round(262 * UP):round(306 * UP)] *= 0

# Edges and gaps carry the colours of the garden: give them the colour of the blossom beside them.
sure = pink * (pink > .9)
near = np.dstack([blur(a[..., i] * sure, 6) for i in range(3)]) / np.maximum(blur(sure, 6), 1e-3)[..., None]
swap = np.clip(1 - np.maximum.reduce([ramp(pink, .5, .95), wood, limb]), 0, 1)[..., None]
colour = np.clip((a * (1 - swap) + near * swap) * 1.03 + .015, 0, 1)

out = Image.fromarray((np.dstack([colour, alpha]) * 255).astype('u1'), 'RGBA')
out.save(sys.argv[2], quality=78, alpha_quality=75, method=6)
print(out.size)
