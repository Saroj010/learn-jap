# Makes img/sakura.webp (day) and img/sakura-night.webp (dark theme) with Blender, which is free:
#   pip install bpy==5.2.6 pillow       (Python 3.13)
#   python tools/sakura/tree.py         (or, for a first look: tree.py quick sakura)
# A cherry tree is built in 3D, flower by flower, and rendered with real light on a see-through
# background, so there is nothing around the tree to remove. Afterwards copy the printed OUTLINE into
# js/sakura.js. The same seed always gives the same tree.
import math, os, random, sys
import bpy
from mathutils import Matrix, Vector
from PIL import Image

W, H = 1184, 880                      # finished size; 100 px are one unit in the 3D scene
QUICK = 'quick' in sys.argv           # small and grainy, to look at the shape
rnd = random.Random(39)
r = rnd.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------- Materials ----------
def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    def node(kind, inputs=None, **settings):
        n = t.nodes.new('ShaderNode' + kind)
        for k, v in settings.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if isinstance(v, bpy.types.NodeSocket):
                t.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n
    out = node('OutputMaterial')
    t.links.new(build(node), out.inputs['Surface'])
    return m

def ramp(node, value, stops):
    n = node('ValToRGB', {0: value})
    e = n.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for q, (at, colour) in zip(e, stops):
        q.position = at
        q.color = (*colour, 1)
    return n.outputs[0]

def petal(node):
    # u runs from the heart (0) to the rim (1), v across the petal
    uv = node('SeparateXYZ', {0: node('UVMap', uv_map='uv').outputs[0]})
    own = node('ObjectInfo').outputs['Random']   # every flower is a little lighter or pinker
    colour = ramp(node, uv.outputs[0], [(0, (.52, .025, .12)), (.15, (.79, .20, .36)), (.5, (.94, .50, .63)), (1, (.98, .71, .79))])
    veins = node('TexWave', {'Vector': node('CombineXYZ', {0: uv.outputs[1], 1: node('Math', {0: uv.outputs[0], 1: .12}, operation='MULTIPLY').outputs[0]}).outputs[0], 'Scale': 3.2, 'Distortion': 1.5, 'Detail': 2})
    colour = node('Mix', {'Factor': node('Math', {0: veins.outputs['Fac'], 1: .16}, operation='MULTIPLY').outputs[0], 6: colour, 7: (.80, .26, .42, 1)}, data_type='RGBA').outputs[2]
    colour = node('HueSaturation', {'Color': colour, 'Saturation': node('MapRange', {0: own, 3: .72, 4: 1.2}).outputs[0], 'Value': node('MapRange', {0: own, 3: 1.03, 4: .95}).outputs[0]}).outputs[0]
    skin = node('BsdfPrincipled', {'Base Color': colour, 'Roughness': .55, 'Specular IOR Level': .25, 'Sheen Weight': .15})
    through = node('BsdfTranslucent', {'Color': colour})
    return node('MixShader', {0: .42, 1: skin.outputs[0], 2: through.outputs[0]}).outputs[0]

def plain(colour, rough=.6, through=0):
    def build(node):
        own = node('ObjectInfo').outputs['Random']
        c = node('HueSaturation', {'Color': (*colour, 1), 'Value': node('MapRange', {0: own, 3: .8, 4: 1.2}).outputs[0]}).outputs[0]
        skin = node('BsdfPrincipled', {'Base Color': c, 'Roughness': rough, 'Specular IOR Level': .3})
        if not through:
            return skin.outputs[0]
        return node('MixShader', {0: through, 1: skin.outputs[0], 2: node('BsdfTranslucent', {'Color': c}).outputs[0]}).outputs[0]
    return build

def bark(node):
    # uv: length along the branch, and around it
    uv = node('UVMap', uv_map='uv').outputs[0]
    place = node('TexCoord').outputs['Object']
    rough = node('TexNoise', {'Vector': place, 'Scale': 9, 'Detail': 10, 'Roughness': .68}).outputs[0]
    bands = node('TexNoise', {'Vector': node('Mapping', {0: uv, 3: (16, 1.6, 1)}).outputs[0], 'Scale': 1, 'Detail': 6, 'Roughness': .7}).outputs[0]
    # Lenticels: the short pale lines across the bark of a cherry tree
    marks = node('TexVoronoi', {'Vector': node('Mapping', {0: uv, 3: (9, 1.5, 1)}).outputs[0], 'Scale': 1.4, 'Randomness': 1}).outputs[0]
    marks = node('MapRange', {0: marks, 1: .10, 2: .17, 3: 1, 4: 0}).outputs[0]
    colour = ramp(node, node('Mix', {0: .5, 2: rough, 3: bands}).outputs[0], [(.32, (.010, .006, .005)), (.5, (.058, .032, .026)), (.68, (.20, .13, .11))])
    colour = node('Mix', {'Factor': node('Math', {0: marks, 1: .55}, operation='MULTIPLY').outputs[0], 6: colour, 7: (.27, .18, .15, 1)}, data_type='RGBA').outputs[2]
    height = node('Math', {0: node('Math', {0: rough, 1: bands}, operation='ADD').outputs[0], 1: node('Math', {0: marks, 1: .35}, operation='MULTIPLY').outputs[0]}, operation='ADD').outputs[0]
    bump = node('Bump', {'Height': height, 'Strength': .75, 'Distance': .05}).outputs[0]
    return node('BsdfPrincipled', {'Base Color': colour, 'Roughness': .72, 'Normal': bump, 'Specular IOR Level': .35}).outputs[0]

PETAL = material('petal', petal)
FILAMENT = material('filament', plain((.93, .62, .68), through=.3))
POLLEN = material('pollen', plain((.78, .42, .07)))
CALYX = material('calyx', plain((.26, .05, .06), through=.15))
STALK = material('stalk', plain((.27, .19, .07), through=.2))
LEAF = material('leaf', plain((.23, .22, .045), .42, .4))
BUD = material('bud', plain((.72, .10, .24), .5, .25))
BARK = material('bark', bark)


# ---------- Shapes ----------
class Shape:
    """Collects points and faces, each face with a material and texture places."""
    def __init__(self, *materials):
        self.v, self.f, self.m, self.uv, self.materials = [], [], [], [], materials
    def grid(self, rows, mat, uvs, closed=False):
        start, n = len(self.v), len(rows[0])
        for row in rows:
            self.v += row
        for i in range(len(rows) - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                self.f.append([start + i * n + j, start + i * n + k, start + (i + 1) * n + k, start + (i + 1) * n + j])
                self.uv += [uvs(i, j), uvs(i, j + 1), uvs(i + 1, j + 1), uvs(i + 1, j)]
                self.m.append(mat)
    def tube(self, line, radii, sides, mat, lumps=0, length=0):
        """A tube along the points. With lumps the surface is uneven, as on old wood."""
        rows, side = [], None
        for i, p in enumerate(line):
            d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
            side = (side - d * side.dot(d)).normalized() if side else d.orthogonal().normalized()
            up = d.cross(side)
            row = []
            for j in range(sides):
                a = j / sides * math.tau
                n = side * math.cos(a) + up * math.sin(a)
                k = radii[i]
                if lumps:
                    from mathutils import noise
                    k *= 1 + lumps * (noise.noise((p + n * k) * 2.6) + .5 * noise.noise((p + n * k) * 7))
                row.append(p + n * k)
            rows.append(row)
        run = [0]
        for a, b in zip(line, line[1:]):
            run.append(run[-1] + (b - a).length)
        self.grid(rows, mat, lambda i, j: (run[i] + length, j / sides * max(1, round(radii[0] * 12)), 0)[:2], True)
        return self
    def ball(self, at, axis, wide, tall, mat, n=8):
        turn = axis.to_track_quat('Z', 'Y')
        rows = [[at + turn @ Vector((math.cos(j / n * math.tau) * wide * math.sin(a), math.sin(j / n * math.tau) * wide * math.sin(a), -math.cos(a) * tall)) for j in range(n)]
                for a in [.05 + i / (n - 1) * (math.pi - .1) for i in range(n)]]
        self.grid(rows, mat, lambda i, j: (i / n, j / n), True)
        return self
    def mesh(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for m in self.materials:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', self.m)
        me.polygons.foreach_set('use_smooth', [True] * len(self.f))
        me.uv_layers.new(name='uv').data.foreach_set('uv', [c for q in self.uv for c in q])
        me.update()
        return me

def smooth(x):
    x = max(0, min(1, x))
    return x * x * (3 - 2 * x)

UP = Vector((0, 0, 1))

def flower(open_):
    """Five petals with a notch, cupped and slightly curled; open_ 0 = flat, 1 = still half closed."""
    s, size = Shape(PETAL, FILAMENT, POLLEN, CALYX), .17
    for k in range(5):
        lift, curl, twist, long_ = open_ + r(-.1, .12), r(-.16, .1), r(-.22, .22), size * r(.93, 1.06)
        wave, wide = r(0, 6), r(.92, 1.1)
        turn = Matrix.Rotation((k + r(-.06, .06)) / 5 * math.tau, 3, 'Z')
        rows, A, B = [], 11, 11
        for i in range(A):
            u, row = i / (A - 1), []
            for j in range(B):
                v = j / (B - 1) * 2 - 1
                tip = 1 - .15 * math.exp(-(v / .17) ** 2) - .24 * abs(v) ** 2.8
                along = long_ * u * (1 + (tip - 1) * u * u)
                across = v * long_ * .49 * wide * (.13 + .87 * smooth(u / .62)) * (1 - .06 * u)
                a = lift * smooth(u * 1.7) + curl * u * u
                high = along * math.sin(a) + long_ * (.13 * v * v * u + .025 * math.sin(v * 5 + wave) * u * u + .02 * math.sin(u * 7 + wave * 2) * abs(v)) + v * twist * long_ * .22 * u
                row.append(turn @ Vector((across, .012 + along * math.cos(a), .004 + (k % 2) * .004 + high)))
            rows.append(row)
        s.grid(rows, 0, lambda i, j: (i / (A - 1), j / (B - 1)))
    for k in range(20):
        a, out, l = r(0, math.tau), r(.12, .75) * (1 - .5 * open_), size * r(.36, .62)
        d = Vector((math.cos(a) * out, math.sin(a) * out, 1)).normalized()
        end = d * l + UP * .004
        s.tube([Vector((d.x * .01, d.y * .01, 0)), d * l * .5 + UP * .01, end], [.0016, .0014, .001], 4, 1)
        s.ball(end, d, .0048, .0062, 2, 5)
    s.ball(Vector((0, 0, -.024)), UP, .0135, .034, 3)
    for k in range(5):  # sepals
        a = (k + .5) / 5 * math.tau
        d = Vector((math.cos(a), math.sin(a), .12))
        s.tube([d * .008, d * .04, d * .066], [.012, .010, .001], 5, 3)
    return s.mesh('flower')

def bud(k):
    s = Shape(BUD, CALYX)
    s.ball(Vector((0, 0, .042)), UP, .031 * k, .052 * k, 0, 10)
    s.ball(Vector((0, 0, -.014)), UP, .015, .034, 1)
    for i in range(5):
        a = i / 5 * math.tau
        d = Vector((math.cos(a), math.sin(a), 0))
        s.tube([d * .010, d * .024 * k + UP * .02, d * .026 * k + UP * .05], [.009, .008, .001], 4, 1)
    return s.mesh('bud')

def leaf(k):
    s = Shape(LEAF)
    rows = []
    for i in range(12):
        u = i / 11
        w = .072 * math.sin(math.pi * u ** .8) ** .9 * (1 - .25 * u) + .001
        rows.append([Vector((v * w, .30 * u, abs(v) * w * k + .06 * math.sin(u * 2.6) + .004 * math.sin(u * 40) * abs(v))) for v in (-1, -.5, 0, .5, 1)])
    s.grid(rows, 0, lambda i, j: (i / 11, j / 4))
    return s.mesh('leaf')

FLOWERS = [flower(o) for o in (.02, .1, .16, .22, .3, .36, .45, .28, .14, .62, .85, .2)]
BUDS = [bud(k) for k in (.8, 1, 1.2)]
LEAVES = [leaf(k) for k in (.5, .8, 1.2)]

def put(mesh, at, facing, size):
    o = bpy.data.objects.new(mesh.name, mesh)
    o.matrix_world = Matrix.Translation(at) @ facing.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(r(0, 6.3), 4, 'Z') @ Matrix.Scale(size, 4)
    scene.collection.objects.link(o)


# ---------- The tree ----------
# x to the right, z up, y away from the eye
wood, stalks, spurs = Shape(BARK), Shape(STALK), []

def anywhere():
    return Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()

def curve(points, steps):
    at = lambda i: points[max(0, min(len(points) - 1, i))]
    out = []
    for i in range(len(points) - 1):
        a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        for k in range(steps):
            t = k / steps
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [points[-1]]

def bunch(at, along, many):
    """An umbel: a few flowers on thin stalks from one point, hanging a little."""
    out = (anywhere() - along * .3 + Vector((0, -.55, .05))).normalized()
    young = rnd.random() < .16
    for _ in range(many):
        d = (out + anywhere() * .85).normalized()
        l = r(.13, .29)
        end = at + d * l + Vector((0, 0, -l * r(.1, .5)))
        mid = at + d * l * .55
        stalks.tube([at, mid, end], [.007, .0058, .007], 5, 0)
        face = ((end - mid).normalized() + anywhere() * .35 + Vector((0, -.42, .06))).normalized()
        if young or rnd.random() < .07:
            put(rnd.choice(BUDS), end + face * .024, face, r(.72, 1))
        else:
            put(rnd.choice(FLOWERS), end + face * .024, face, r(.68, .9))
    if rnd.random() < .12:
        for _ in range(2):
            put(rnd.choice(LEAVES), at, (out + anywhere() * .6 + UP * .3).normalized(), r(.5, .85))

def twig(at, d, length, thick, depth):
    """Grows from bud to bud, changing direction a little at each one."""
    line, n = [at], max(3, round(length / .135))
    for i in range(n):
        d = (d + anywhere() * .2 + Vector((0, -d.y * .15, .035 if depth else -.02))).normalized()
        line.append(line[-1] + d * length / n)
    fine = curve(line, 3)
    wood.tube(fine, [thick * (1 - .72 * i / len(fine)) * (1.18 if i % 3 == 0 else 1) for i in range(len(fine))], 8, 0, .12)
    for i in range(1, n + 1):
        along = (line[i] - line[i - 1]).normalized()
        if rnd.random() < (.93 if i / n > .3 else .55):
            bunch(line[i], along, rnd.choice((3, 4, 4, 5)) + (2 if i == n else 0))
        if depth and i < n and rnd.random() < .38:
            side = along.cross(anywhere()).normalized()
            twig(line[i], (along + side * r(.7, 1.2) + Vector((-.1, 0, 0))).normalized(), length * r(.3, .6), thick * .55, depth - 1)

def limb(points, w0, w1, bare, gap, long_):
    pts = [Vector((x / 100, y / 100, (H - z) / 100)) for x, z, y in points]
    for p in pts[1:-1]:
        p += anywhere() * .07
    fine = curve(pts, 26)
    n = len(fine)
    for i, p in enumerate(fine):  # small bends, as real wood has
        from mathutils import noise
        p += noise.noise_vector(p * 1.7) * .055 + noise.noise_vector(p * 4) * .014
    radii = [(w1 + (w0 - w1) * (1 - i / n) ** .85) / 200 for i in range(n)]
    wood.tube(fine, radii, 26, 0, .22)
    run, next_ = 0, bare / 100
    for i in range(1, n):
        run += (fine[i] - fine[i - 1]).length
        if run < next_:
            continue
        next_ = run + r(.6, 1.4) * gap / 100
        along, left = (fine[i] - fine[i - 1]).normalized(), 1 - i / n
        side = along.cross(anywhere()).normalized()
        side = (side + Vector((0, -side.y * .5, .12))).normalized()
        if rnd.random() < .22:   # flowers straight from the old wood
            bunch(fine[i] + side * radii[i], along, 4)
        else:
            twig(fine[i], (along * .75 + side * r(.6, 1.1)).normalized(), long_ / 100 * (.55 + .6 * left) * r(.7, 1.25), min(radii[i] * .5, .036), 1 if left > .15 else 0)
    twig(fine[-1], (fine[-1] - fine[-3]).normalized(), .55, radii[-1], 0)

# Each point: x, y in the finished picture, and how far away
limb([(1260, 590, 0), (1130, 415, 0), (990, 312, -10), (800, 250, 0), (590, 232, -20), (390, 178, 0), (190, 132, 0)], 56, 4, 330, 25, 125)
limb([(1010, 322, -5), (955, 190, 40), (820, 100, 60), (650, 50, 40), (500, 34, 40)], 22, 4, 90, 31, 112)
limb([(1105, 395, 0), (1128, 250, 45), (1080, 120, 60), (1110, -40, 60)], 21, 8, 60, 36, 118)
limb([(905, 280, -5), (760, 338, -55), (600, 390, -60), (440, 408, -40), (300, 446, -40)], 19, 3.5, 80, 27, 112)
limb([(1215, 530, 0), (1080, 580, -30), (930, 625, -40), (770, 690, -20), (620, 725, -30), (500, 768, -20)], 27, 3.5, 90, 27, 100)
limb([(725, 350, -50), (650, 450, -20), (565, 530, 0), (500, 590, 0)], 10, 3, 40, 32, 84)
for name, shape in (('wood', wood), ('stalks', stalks)):
    scene.collection.objects.link(bpy.data.objects.new(name, shape.mesh(name)))
print('flowers and buds:', len(scene.collection.objects))


# ---------- Eye and light ----------
eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
eye.data.type, eye.data.ortho_scale = 'ORTHO', W / 100
eye.location, eye.rotation_euler = (W / 200, -20, H / 200), (math.pi / 2, 0, 0)
scene.collection.objects.link(eye)
scene.camera = eye

def sun(direction, strength, colour, soft):
    o = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    o.data.energy, o.data.color, o.data.angle = strength, colour, soft
    o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)
    return o

world = scene.world = bpy.data.worlds.new('sky')
world.use_nodes = True
sky = world.node_tree.nodes['Background']
key = sun((.8, .5, -1), 1, (1, .94, .86), .025)      # from the upper left
back = sun((.35, -.8, -.75), 1, (1, .90, .86), .1)   # from behind: petals glow

scene.render.engine = 'CYCLES'
c = scene.cycles
c.samples, c.use_denoising, c.max_bounces, c.transmission_bounces = (24 if QUICK else 64), True, 8, 6
c.use_adaptive_sampling, c.adaptive_threshold = True, .02
scene.render.film_transparent = True
scale = 1 if QUICK else 2
scene.render.resolution_x, scene.render.resolution_y = W * scale, H * scale
scene.render.image_settings.file_format, scene.render.image_settings.color_mode, scene.render.image_settings.color_depth = 'PNG', 'RGBA', '8'
scene.view_settings.view_transform = 'Standard'
scene.render.use_persistent_data = True

here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'img')
for name, k, b, s, tint in (('sakura', 4.3, 1.9, .62, (1, .95, .97)), ('sakura-night', 2.2, 1.1, .3, (1, .72, .84))):
    if QUICK and name not in sys.argv:
        continue
    key.data.energy, back.data.energy = k, b
    sky.inputs[0].default_value, sky.inputs[1].default_value = (*tint, 1), s
    raw = os.path.join(bpy.app.tempdir, name + '.png')
    scene.render.filepath = raw
    bpy.ops.render.render(write_still=True)
    im = Image.open(raw).convert('RGBa').resize((W, H), Image.LANCZOS).convert('RGBA')
    im.save(os.path.join(here, name + '.webp'), quality=60, alpha_quality=80, method=6)
    print(name, os.path.getsize(os.path.join(here, name + '.webp')) // 1024, 'KB')
    if name == 'sakura':  # where the blossom begins on each of 40 lines, in thousandths of the width
        a = im.getchannel('A').point(lambda q: 255 if q > 60 else 0)
        boxes = [a.crop((0, i * H // 40, W, (i + 1) * H // 40)).getbbox() for i in range(40)]
        print('OUTLINE', [q[0] * 1000 // W if q else 1000 for q in boxes])
