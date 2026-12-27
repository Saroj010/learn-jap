# Cuts the blossom branches out of a still from the owner's cherry tree video, with clean edges, and saves
# img/sakura.webp and, a little dimmer for the dark theme, img/sakura-night.webp.
# Everything else in the still (garden, stream, mountain, sky) is dropped.
#   ffmpeg -i video.mp4 -frames:v 1 still.png && python3 tools/sakura/cut.py still.png
# Needs Pillow, NumPy, SciPy and PyMatting (pip install pymatting). Takes about 40 seconds. Not part of the website.
import sys
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as nd
from pymatting import estimate_alpha_cf, estimate_foreground_ml

UP = 1.6
still = ImageOps.mirror(Image.open(sys.argv[1]).convert('RGB')).crop((155, 0, 895, 550))  # mirrored: the branches reach in from the right
a = np.asarray(still).astype('f8') / 255
H, W = a.shape[:2]
y, x = np.mgrid[:H, :W]
blur = nd.gaussian_filter
ramp = lambda v, lo, hi: np.clip((v - lo) / (hi - lo), 0, 1)
r, g, b = (blur(a[..., i], .8) for i in range(3))
light = .3 * r + .59 * g + .11 * b
share = lambda mask, size: nd.uniform_filter(mask.astype('f8'), size)  # how much of the neighbourhood is in the mask
def parts(mask):
    label, count = nd.label(mask)
    return label, range(1, count + 1)

# 1. What is surely garden or sky: blue, cream, green, red maple. Small pale or green spots inside the crown
#    are white petals and young leaves, so they stay.
garden = (r < g) & (light > .2) | (b < g - .01) & (light > .42) | (r - g > .12) & (b - g < .02) | (g > r + .01) & (light <= .45)
label, ids = parts(nd.binary_opening(garden, iterations=2))
size, bright, blue, green = nd.sum(garden, label, ids), nd.mean(light, label, ids), nd.mean(b - r, label, ids), nd.mean(g - r, label, ids)
garden = np.isin(label, 1 + np.where((size > 4000) | (size > 60) & ((blue > .03) | (green > 0) & (bright < .5)))[0])
maple = (x < 217) & (y > 340) & (y < 460)
# The hazy mauve tree further back shows below the crown
r2, g2, b2 = (blur(a[..., i], 2) for i in range(3))
haze = nd.binary_opening((r2 - b2 < np.where((y > 385) & (x > 440), .085, .055)) & (light > .45) & (light < .86) & (y > 175) & (r2 > g2), iterations=2)
petal = np.hypot(x - 569, y - 418) < 20                                                # a petal in the air
stub = (x > 415) & (x < 468) & (y > 420) & (y < 482) & (light < .42) & (r - g < .12)   # the trunk of the tree further back
away = maple | petal | stub
garden |= haze | away

# 2. What is surely tree: pink blossom, and dark brown wood close to it.
pink = (r - g + b - g > .14) & (b - g > .03) & (r > g + .05) & ~garden
pink &= share(pink, 25) > .12
wood = (light < .4) & (r > g - .01) & (r > b - .03) & (share(pink, 25) > .25)
tree = (pink | wood) & ~nd.binary_dilation(garden)
tree = nd.binary_erosion(tree) | (share(pink, 15) > .8) & ~nd.binary_dilation(garden, iterations=2)

# 3. Everything between is worked out petal by petal, with the colour of the garden taken out of the edges.
known = np.full((H, W), .5)
known[(nd.binary_erosion(garden) | away | (share(pink, 31) < .02)) & ~tree] = 0
known[tree] = 1
alpha = estimate_alpha_cf(a, known)
colour = estimate_foreground_ml(a, alpha)
alpha *= 1 - ramp(blur(colour[..., 2] - colour[..., 0], 1), -.045, .01) * ramp(light, .4, .55)  # leftover specks of sky
label, ids = parts(alpha > .35)
alpha *= nd.binary_dilation(np.isin(label, 1 + np.where(nd.sum(alpha > .35, label, ids) > 1200)[0]), iterations=2)  # loose petals go

# 4. Enlarged with smooth, sharp outlines.
def enlarge(v, how):
    return np.asarray(Image.fromarray(v.astype('f4')).resize((round(W * UP), round(H * UP)), how))
alpha = ramp(blur(enlarge(alpha, Image.BICUBIC), .9), .22, .78)
colour = np.dstack([enlarge(colour[..., i], Image.LANCZOS) for i in range(3)])
colour += .5 * (colour - np.dstack([blur(colour[..., i], 1.4) for i in range(3)]))      # a little sharper
grey = colour @ np.array([.3, .59, .11])


def save(name, c, alpha, hidden):
    c = np.where((alpha < .01)[..., None], np.array(hidden), c)          # colour of the invisible part
    out = Image.fromarray((np.clip(np.dstack([c, alpha]), 0, 1) * 255).round().astype('u1'), 'RGBA')
    out.save(f'img/{name}.webp', quality=72, alpha_quality=80, method=6)
    print(name, out.size)


strong = np.clip(grey[..., None] + (colour - grey[..., None]) * 1.18, 0, 1) ** 1.18
save('sakura', strong, alpha, [.9, .6, .7])

# 5. Night. On a dark page every pale leftover of the sky shines, so the night picture is stricter.
cr, cg, cb = (blur(colour[..., i], 1.2) for i in range(3))
pale = 1 - ramp(cr - cg, .05, .13)                  # white, grey or blue: no pink in it
pale *= ramp(blur(grey, 1.2), .42, .55) * (1 - ramp(cg - cb, .02, .07))                    # not wood, not a young leaf
deep = nd.distance_transform_edt(alpha > .5)
label, ids = parts((pale > .4) & (alpha > .2))
touches = nd.minimum(deep, label, ids) < 3                                                 # pale spots that reach an edge or a gap go
gone = blur(np.isin(label, 1 + np.where(touches)[0]).astype('f8'), 1.2)
dark = alpha * (1 - ramp(gone, .2, .6))
dark = ramp(blur(nd.grey_erosion(dark, size=(3, 3)), .8), .3, .85)                         # one px less all around
label, ids = parts(dark > .6)
dark *= nd.binary_dilation(np.isin(label, 1 + np.where(nd.sum(dark > .3, label, ids) > 4000)[0]), iterations=2)  # no loose tufts
deep = nd.distance_transform_edt(dark > .5)
# White petals inside the crown turn the pink of moonlit blossom, and the rim sinks into the dark.
rose = np.array([1.06, .7, .8]) * np.clip(grey, 0, 1)[..., None] ** 1.55
blossom = ramp(grey, .4, .55) * (1 - ramp(cg - cb, .02, .07))
moon = strong * (1 - .7 * blossom[..., None]) + rose * .7 * blossom[..., None]
moon *= np.array([.9, .83, .86]) * (.76 + .24 * ramp(deep, 0, 16))[..., None]
save('sakura-night', moon, dark, [.4, .26, .32])
# For js/sakura.js: where the blossom begins on each of 40 lines, in thousandths of the width
lines = np.array_split(alpha > .3, 40)
print('OUTLINE', [int(1000 * np.where(q.any(0))[0].min() / q.shape[1]) if q.any() else 1000 for q in lines])
