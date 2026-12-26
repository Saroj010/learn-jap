# Cuts the blossom branches out of a still from the owner's cherry tree video and saves img/sakura.webp
# and, for the dark theme, img/sakura-night.webp.
# Everything else in the still (garden, stream, mountain, sky) is dropped.
#   ffmpeg -i video.mp4 -frames:v 1 still.png && python3 tools/sakura/cut.py still.png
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

# Blend with the page: away from the top right corner the branches grow fainter and softer, like trees in mist.
y, x = np.mgrid[:H, :W]
away = np.hypot((W - x) / W, y / H * .95)                    # 0 in the corner, about 1 at the tips
mist = ramp(away, .36, 1.1)
mist = mist * mist * (3 - 2 * mist)
full = np.dstack([colour * alpha[..., None], alpha])         # colour times alpha, so that blurring leaves no dark rim
soft = np.dstack([blur(full[..., i], 2.2) for i in range(4)])
full = full * (1 - mist[..., None]) + soft * mist[..., None]
alpha = full[..., 3]
colour = full[..., :3] / np.maximum(alpha, 1e-3)[..., None]


def save(name, colour, alpha):
    colour = np.where((alpha < .02)[..., None], np.array([.7, .45, .55]), colour)
    out = Image.fromarray((np.clip(np.dstack([colour, alpha]), 0, 1) * 255).astype('u1'), 'RGBA')
    out.save(f'img/{name}.webp', quality=62, alpha_quality=60, method=6)
    print(name, out.size)


# By day the pale parts of the blossom become see-through, so the page colour shows in them.
paper = np.array([253, 241, 244], 'f4') / 255
cover = np.clip(((paper - colour) / paper).max(2) * 1.55 + .12, 0, 1)   # how much a spot differs from the page
save('sakura', paper + (colour - paper) / np.maximum(cover, .05)[..., None], alpha * cover * (1 - .93 * mist))
# By night the blossom is dimmed and sinks into the dark page. Gaps get a faint glow, or they would look like holes.
glow = np.dstack([blur(full[..., i], 14) for i in range(4)])
full = full + glow * (1 - alpha[..., None]) * .8
alpha = full[..., 3]
colour = full[..., :3] / np.maximum(alpha, 1e-3)[..., None]
night = np.array([29, 21, 26], 'f4') / 255
save('sakura-night', night + (colour * np.array([.8, .7, .74]) - night) * (.88 - .3 * mist)[..., None], ramp(alpha, .1, 1) * (1 - .96 * mist) * .94)
