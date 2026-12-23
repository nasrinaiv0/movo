"""Path-traced portrait of a posed companion, with every hair grown strand by strand.

node scripts/mascot-rig/scene.mjs ../scene aries welcome 1.33
python scripts/mascot-rig/portrait.py ../scene/aries-welcome.json ../aries.png --size 1600 --samples 256
Needs Blender 5 as a Python module (`pip install bpy`), or: blender -b --factory-startup -P portrait.py -- <arguments>
Lengths are millimetres. The model is Y-up and faces +Z; Blender is Z-up and the camera looks along +Y.
"""
import argparse
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('scene')
parser.add_argument('image')
parser.add_argument('--size', type=int, default=1200)
parser.add_argument('--samples', type=int, default=128)
parser.add_argument('--crop', type=float, nargs=4, help='left bottom right top, 0 to 1')
parser.add_argument('--density', type=float, default=1)
parser.add_argument('--turn', type=float, default=.12)
parser.add_argument('--threads', type=int, default=4)
parser.add_argument('--seconds', type=float, default=0, help='stop sampling after this long, for drafts')
parser.add_argument('--project', help='also save an editable .blend')
opt = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

source = Path(opt.scene)
info = json.loads(source.read_text())
raw = source.with_suffix('.bin').read_bytes()
def load(name):
    at = info['layout'][name]
    block = np.frombuffer(raw, '<' + at['type'], at['count'], at['from'])
    return block.reshape(-1, at['width']).astype(np.int64 if at['type'] == 'u4' else np.float64) if at['width'] > 1 else block.astype(np.int64 if at['type'] == 'u4' else np.float64)

random = np.random.default_rng(20261223)
CAMERA = np.array([0, 106, 900.])   # Y-up, before the character is turned
spun = np.array([[np.cos(-opt.turn), 0, np.sin(-opt.turn)], [0, 1, 0], [-np.sin(-opt.turn), 0, np.cos(-opt.turn)]])
viewer = CAMERA @ spun.T   # the camera as the turned character sees it
HORN, SUEDE, KNIT, EYE, SCALE, METAL = 1, 2, 3, 4, 5, 9
place, normal, rest, color = load('position'), load('normal'), load('rest'), load('color')
finish, cloth, fur, owner = load('finish'), load('cloth'), load('fur'), load('joint').astype(int)
faces = load('index').reshape(-1, 3)
kind = np.round(finish[:, 1]).astype(int)
moves = [np.array(j['move']).reshape(4, 4).T for j in info['joints']]
joint = {j['id']: i for i, j in enumerate(info['joints'])}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
smooth = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
def linear(code):
    c = np.array([int(code[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
blender = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
turn = bpy.data.objects.new('Turn', None)
scene.collection.objects.link(turn)
turn.rotation_euler.z = opt.turn
def link(name, data, material):
    data.materials.append(material)
    thing = bpy.data.objects.new(name, data)
    scene.collection.objects.link(thing)
    thing.parent = turn
    return thing

def solid(name, material, points, triangles, colors=None, normals=None, extra=None):
    used = np.unique(triangles)
    again = np.full(len(points), -1)
    again[used] = np.arange(len(used))
    data = bpy.data.meshes.new(name)
    data.from_pydata(blender(points[used]), [], again[triangles])
    if colors is not None:
        data.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[colors[used], np.ones(len(used))].astype(np.float32).ravel())
    for key, values in (extra or {}).items():
        data.attributes.new(key, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', values[used].astype(np.float32).ravel())
    data.polygons.foreach_set('use_smooth', np.ones(len(triangles), bool))
    if normals is not None:
        data.normals_split_custom_set_from_vertices(blender(unit(normals[used])))
    data.update()
    return link(name, data, material)

def strands(name, material, points, radius, colors):
    """points: strands x steps x 3. radius: the same shape without the last axis. colors: one per strand."""
    n, k = points.shape[:2]
    data = bpy.data.hair_curves.new(name)
    data.add_curves([k] * n)
    data.attributes['position'].data.foreach_set('vector', blender(points).astype(np.float32).ravel())
    data.attributes.new('radius', 'FLOAT', 'POINT').data.foreach_set('value', np.broadcast_to(radius, (n, k)).astype(np.float32).ravel())
    data.attributes.new('tint', 'FLOAT_COLOR', 'CURVE').data.foreach_set('color', np.c_[np.broadcast_to(colors, (n, 3)), np.ones(n)].astype(np.float32).ravel())
    print(f'{name}: {n} strands, {n * k} points', flush=True)
    return link(name, data, material)

# --- Materials -------------------------------------------------------------------------------------------------------
def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    return mat, mat.node_tree.nodes, mat.node_tree.links.new

def tinted(nodes):
    tint = nodes.new('ShaderNodeAttribute')
    tint.attribute_name = 'tint'
    return tint.outputs['Color']

def matte(name, rough, soft=0., metal=0., shine=.35, grain=None, sheen=0.):
    """grain: (size per millimetre, height in millimetres, stretch) of a fine bump that follows the surface."""
    mat, nodes, wire = material(name)
    skin = nodes.get('Principled BSDF')
    wire(tinted(nodes), skin.inputs['Base Color'])
    for key, value in {'Roughness': rough, 'Metallic': metal, 'Specular IOR Level': shine, 'Subsurface Weight': soft, 'Subsurface Scale': 1,
                       'Subsurface Radius': (3.2, 1.5, 1.), 'Sheen Weight': sheen, 'Sheen Roughness': .5}.items():
        skin.inputs[key].default_value = value
    if grain:
        size, height, stretch = grain
        where = nodes.new('ShaderNodeAttribute'); where.attribute_name = 'rest'
        scale = nodes.new('ShaderNodeVectorMath'); scale.operation = 'MULTIPLY'; scale.inputs[1].default_value = stretch
        wire(where.outputs['Vector'], scale.inputs[0])
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = size, 4
        wire(scale.outputs[0], noise.inputs['Vector'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value, bump.inputs['Strength'].default_value = height, 1
        wire(noise.outputs[0], bump.inputs['Height']); wire(bump.outputs[0], skin.inputs['Normal'])
    return mat

def fibre(name, rough, sideways, diffuse=0.):
    """Real hair: light passes through each strand and on to the next. `diffuse` adds the fuzz of very fine fibres."""
    mat, nodes, wire = material(name)
    nodes.remove(nodes.get('Principled BSDF'))
    hair = nodes.new('ShaderNodeBsdfHairPrincipled')
    hair.parametrization = 'COLOR'
    tint = tinted(nodes)
    wire(tint, hair.inputs['Color'])
    for key, value in {'Roughness': rough, 'Radial Roughness': sideways, 'Coat': 0, 'Random Roughness': .25}.items():
        if key in hair.inputs: hair.inputs[key].default_value = value
    last = hair.outputs[0]
    if diffuse:
        plain, mix = nodes.new('ShaderNodeBsdfDiffuse'), nodes.new('ShaderNodeMixShader')
        wire(tint, plain.inputs['Color'])
        mix.inputs[0].default_value = diffuse
        wire(last, mix.inputs[1]); wire(plain.outputs[0], mix.inputs[2])
        last = mix.outputs[0]
    wire(last, nodes.get('Material Output').inputs['Surface'])
    return mat

def clear():
    """The wet front of an eye. Shadow rays pass, or the iris behind it would stay black."""
    mat, nodes, wire = material('Cornea')
    nodes.remove(nodes.get('Principled BSDF'))
    glass, gap, mix, path = (nodes.new('ShaderNode' + n) for n in ('BsdfGlass', 'BsdfTransparent', 'MixShader', 'LightPath'))
    glass.inputs['Roughness'].default_value, glass.inputs['IOR'].default_value = .035, 1.33
    either = nodes.new('ShaderNodeMath'); either.operation = 'MAXIMUM'
    wire(path.outputs['Is Shadow Ray'], either.inputs[0]); wire(path.outputs['Is Diffuse Ray'], either.inputs[1])
    wire(either.outputs[0], mix.inputs[0]); wire(glass.outputs[0], mix.inputs[1]); wire(gap.outputs[0], mix.inputs[2])
    wire(mix.outputs[0], nodes.get('Material Output').inputs['Surface'])
    return mat

SKIN = matte('Skin', .8, .3, grain=(1.2, .05, (1, 1, 1)))
NOSE = matte('Nose', .46, .15, shine=.4, grain=(1.15, .5, (1, 1, 1)))
MOUTH = matte('Mouth', .38, .4, shine=.4, grain=(1.1, .08, (1, 1, 1)))
INK = matte('Lip line', .7, .1)
HOOF = matte('Hoof', .72, .05, shine=.25, grain=(.75, 1.7, (1.5, .16, 1.5)))
HORN_ = matte('Horn', .56, .2, shine=.3, grain=(.42, .5, (1, .5, .5)))
METAL_ = matte('Brass', .32, 0, 1)
PLAIN = matte('Plain', .75, .15)
CORE = matte('Under the wool', .95, 0)
IRIS, CORNEA = matte('Eye', .9, 0, shine=0), clear()
COAT, WOOL, YARN = fibre('Coat', .42, .5, .25), fibre('Fleece', .38, .55, .2), fibre('Yarn', .55, .6, .55)

# --- Bare surfaces ---------------------------------------------------------------------------------------------------
metal = np.round(finish[:, 2]) == METAL
woolly = (fur[:, 1] > .8) & (fur[:, 0] > .05)
pile = [info['surfaces'][k]['rough'] for k in ('coat', 'mane')]
furred = np.isclose(finish[:, :1], pile).any(1) & (kind == 0) & (np.round(finish[:, 2]) != METAL)
nose = np.isclose(finish[:, 0], info['surfaces']['nose']['rough']) & (kind == 0)
satin = np.isclose(finish[:, 0], info['surfaces']['satin']['rough']) & (kind == 0) & (fur[:, 0] == 0)
lip = np.isclose(finish[:, 0], info['surfaces']['ink']['rough']) & (kind == 0) & (fur[:, 0] == 0)
velvet = ~woolly & (kind == 0) & ~metal & ~nose & ~satin & ~lip
def pick(name, mat, chosen, tone=1.):
    of = faces[chosen[faces].all(1)]
    if len(of): solid(name, mat, place, of, color * tone, normal, {'rest': rest})
pick('Skin', SKIN, velvet)
pick('Nose', NOSE, nose)
pick('Mouth', MOUTH, satin)
# A drawn mouth would look like cord here, so it is thinner and lies half in the coat.
color[lip] = [.085, .028, .025]
place[lip] -= normal[lip] * .36
pick('Lips', INK, lip)
# Darker towards the ground and unevenly worn, like real keratin.
worn = (np.sin(rest[:, 0] * .9 + 2 * np.sin(rest[:, 1] * .5)) * np.sin(rest[:, 2] * .8 + rest[:, 1] * .35))[:, None]
low = np.clip((rest[:, 1:2] - rest[:, 1:2].min()) / 16, 0, 1)
pick('Hooves', HOOF, kind == SUEDE, (.40 + .26 * low) * (1 + .16 * worn) * np.array([.92, 1, 1.12]))
pick('Brass', METAL_, metal)
pick('Scales', PLAIN, kind == SCALE)
pick('Fleece core', CORE, woolly, np.array([.78, .74, .68]))

# --- Horns and yarn --------------------------------------------------------------------------------------------------
def ply(paths, thick, turns, colors, name, fuzz=0):
    """Three twisted plies for each path (paths: n x k x 3), and loose fibres that stand off the yarn."""
    n, k = paths.shape[:2]
    ahead = unit(np.gradient(paths, axis=1))
    side = unit(np.cross(ahead, np.broadcast_to([.31, .87, .38], ahead.shape)))
    up = np.cross(ahead, side)
    along = np.cumsum(np.linalg.norm(np.diff(paths, axis=1, prepend=paths[:, :1]), axis=2), axis=1)
    all_ = []
    for j in range(3):
        a = along * turns * 2 * np.pi + j * 2.0944
        all_.append(paths + (side * np.cos(a)[..., None] + up * np.sin(a)[..., None]) * thick * .5)
    strands(name, YARN, np.concatenate(all_), thick * .56, np.concatenate([colors] * 3))
    if fuzz:
        total = int(along[:, -1].sum() * fuzz * opt.density)
        i, j = random.integers(0, n, total), random.integers(1, k - 1, total)
        a = random.uniform(0, 2 * np.pi, total)[:, None]
        out = side[i, j] * np.cos(a) + up[i, j] * np.sin(a)
        run = ahead[i, j] * random.choice([-1, 1], total)[:, None]
        t = np.linspace(0, 1, 5)[None, :, None]
        reach, length = random.uniform(.25, .75, (total, 1, 1)), random.uniform(1.2, 2.6, (total, 1, 1))
        bend = random.normal(0, .35, (total, 1, 3))
        line = paths[i, j][:, None] + out[:, None] * (thick * .8 + reach * np.sin(t * 2.6)) + run[:, None] * length * t + bend * t * t
        strands(name + ' fuzz', YARN, line, .022, colors[i] * 1.12)

for i, tube in enumerate(info['tubes']):
    p, n, uv, shade = (load(f'tube{what}{i}') for what in ('', 'Normal', 'Uv', 'Shade'))
    index, tone = load(f'tubeIndex{i}').reshape(-1, 3), linear(tube['color'])
    wide = tube['sides'] + 1
    if tube['surface'] == 'horn':
        # Growth rings darken towards the groove; the tip is worn smoother and darker.
        end = np.clip(uv[:, 0] / tube['length'], 0, 1)
        streak = .5 + .5 * np.sin(uv[:, 1] * 6.2832 * 23 + 4 * np.sin(uv[:, 0] * .21))
        c = tone * (.55 + .5 * shade[:, None] ** 1.5) * (1 - .10 * streak[:, None]) * (1 - .35 * smooth(.72, 1, end)[:, None])
        c = c * np.where(shade[:, None] < .75, [1, .9, .78], 1)
        solid(f'Horn {i}', HORN_, p, index, c, n, {'rest': np.c_[uv[:, 0], np.cos(uv[:, 1] * 6.2832) * 7, np.sin(uv[:, 1] * 6.2832) * 7]})
        continue
    grid, out = p.reshape(-1, wide, 3)[4:-4], n.reshape(-1, wide, 3)[4:-4]
    if tube['fringe']:
        # A tassel: a few loose yarns.
        middle = grid[:, :-1].mean(1)
        ply(np.stack([middle + random.normal(0, .25, 3) for _ in range(2)]), .5, .3, np.tile(tone, (2, 1)), f'Tassel {i}', 5)
        continue
    solid(f'Scarf core {i}', CORE, p - n * .75, index, np.tile(tone * .35, (len(p), 1)), n)
    height, width = 2.35, 3.1
    around = np.linalg.norm(np.diff(grid, axis=1), axis=2).sum(1).mean()
    wales, courses = max(5, round(around / width)), int(tube['length'] / height)
    u = np.linspace(0, wales, wales * 18 + 1)
    x, y, z = u + .115 * np.sin(4 * np.pi * u), np.cos(2 * np.pi * u) * .86, -np.cos(4 * np.pi * u)
    rows = []
    for r in range(courses + 1):
        a = np.clip(((r + .5) * height + y * height) / tube['length'], 0, 1) * (len(grid) - 1)
        b = (x / wales % 1) * tube['sides']
        a0, b0 = np.minimum(a.astype(int), len(grid) - 2), np.minimum(b.astype(int), tube['sides'] - 1)
        fa, fb = (a - a0)[:, None], (b - b0)[:, None]
        mix = lambda g: (g[a0, b0] * (1 - fb) + g[a0, b0 + 1] * fb) * (1 - fa) + (g[a0 + 1, b0] * (1 - fb) + g[a0 + 1, b0 + 1] * fb) * fa
        rows.append(mix(grid) + mix(out) * (.10 + .55 * z)[:, None])
    shade_ = tone * random.uniform(.9, 1.08, (len(rows), 1))
    ply(np.stack(rows), .60, .34, shade_, f'Scarf {i}', 6)

def frame(ball):
    ca, cb, cc = np.cos([ball['tilt'], ball['yaw'], ball['roll']])
    sa, sb, sc = np.sin([ball['tilt'], ball['yaw'], ball['roll']])
    rx = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]]); ry = np.array([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]]); rz = np.array([[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]])
    move, turned = moves[joint[ball['joint']]], rx @ ry @ rz
    at, radii = np.array(ball['at']), np.array(ball['radii'])
    # From the unit sphere to the posed character. Directions use the inverse radii.
    def point(q): return (at + (q * radii) @ turned.T) @ move[:3, :3].T + move[:3, 3]
    def facing(q): return unit((q / radii) @ turned.T @ move[:3, :3].T)
    def inside(d): return unit((np.linalg.solve(move[:3, :3], d) @ turned) / radii)
    return point, facing, radii, inside

for i, ball in enumerate(info['balls']):
    if ball['surface'] != 'knit': continue
    # The knot: the same stitches around a ball.
    point, facing, radii, _ = frame(ball)
    tone, rows = linear(ball['color']), []
    r = float(np.mean(radii))
    wales, height = round(2 * np.pi * r / 3.1), 2.35
    u = np.linspace(0, wales, wales * 18 + 1)
    x, y, z = u + .115 * np.sin(4 * np.pi * u), np.cos(2 * np.pi * u) * .86, -np.cos(4 * np.pi * u)
    for k in range(int(np.pi * r / height)):
        lat = np.clip(((k + .5) * height + y * height) / r - np.pi / 2, -1.5, 1.5)
        a = x / wales * 2 * np.pi
        q = np.stack([np.cos(lat) * np.sin(a), np.sin(lat), np.cos(lat) * np.cos(a)], -1)
        rows.append(point(q) + facing(q) * (.05 + .42 * z)[:, None])
    ply(np.stack(rows), .66, .34, tone * random.uniform(.92, 1.06, (len(rows), 1)), f'Knot {i}', 5)
pick('Knot core', CORE, (kind == KNIT) & (np.abs(cloth[:, 2] - 7.2 * 1.06) < .1), .35)

# --- Eyes ------------------------------------------------------------------------------------------------------------
def grid_faces(rows, columns):
    a = (np.arange(rows - 1)[:, None] * columns + np.arange(columns - 1)).ravel()
    return np.concatenate([np.c_[a, a + columns, a + 1], np.c_[a + 1, a + columns, a + columns + 1]])

PUPIL, RIM = .53, .855
sparkles, corneas, lids = [], [], []
skin_tone = linear(info['palette'][1])
for ball in info['balls']:
    if not ball['eye']: continue
    point, facing, radii, inside = frame(ball)
    skin_tone = linear(ball['color'])
    closed, slant = info['lids'][ball['eye'] - 1]
    # A dished iris behind a clear, rounded front.
    r = np.r_[np.linspace(0, RIM, 200), np.linspace(RIM, 1, 60)[1:]]
    a = np.linspace(0, 2 * np.pi, 721)
    R, A = np.meshgrid(r, a, indexing='ij')
    depth = np.where(R < RIM, np.sqrt(1 - RIM ** 2) - .02 - .16 * (1 - (R / RIM) ** 2), np.sqrt(np.maximum(0, 1 - R ** 2)))
    # The iris sits in the middle of the eye as the camera sees it, so both eyes meet the viewer.
    view = inside(viewer - point(np.array([[0, 0, 1.]]))[0])
    shift = view[:2] / view[2] * depth[0, 0] * np.array([1.12, 1])
    fade = 1 - smooth(RIM, 1, R)
    q = np.stack([R * np.cos(A) + shift[0] * fade, R * np.sin(A) + (shift[1] - .02) * fade, depth], -1).reshape(-1, 3)
    # Fibres of the iris: several layers of uneven spokes that wander a little on their way out.
    fibres = np.zeros_like(R)
    for spokes, weight in ((37, .30), (71, .28), (123, .24), (211, .18)):
        phase, drift = random.uniform(0, 6.28), random.uniform(-.25, .25)
        fibres += weight * np.sin(A * spokes + phase + 2.2 * np.sin(A * 5 + phase) + drift * np.sin(R * 17 + A * 3) * 3)
    fibres = .5 + .5 * fibres
    out = np.clip((R - PUPIL) / (RIM - PUPIL), 0, 1)
    glow = smooth(.25, -.75, R * np.sin(A) + .18 * R * np.cos(A))
    amber, brown, deep = np.array([.24, .097, .030]), np.array([.10, .036, .011]), np.array([.014, .006, .004])
    iris = brown * (1 - out[..., None]) + amber * out[..., None]
    iris = iris * (.45 + .75 * fibres[..., None]) * (.42 + 1.15 * glow[..., None])
    iris = iris + (deep - iris) * np.maximum(smooth(.74, 1.0, out), .75 * (1 - smooth(.0, .16, out)))[..., None]
    pupil = 1 - smooth(PUPIL - .012, PUPIL + .012, R + .006 * np.sin(A * 31))
    iris = iris * (1 - pupil[..., None]) + np.array([.003, .0025, .0025]) * pupil[..., None]
    white = np.array([.86, .83, .79]) * (1 - .35 * smooth(.9, 1., R))[..., None] * np.array([1, .97, .95])
    c = iris + (white - iris) * smooth(RIM - .012, RIM + .018, R)[..., None]
    solid(f'Eye {ball["eye"]}', IRIS, point(q * .985), grid_faces(len(r), len(a)), c.reshape(-1, 3), None)
    # Cornea: the ball itself, rounder in the middle.
    lat, lon = np.meshgrid(np.linspace(0, np.pi, 120), np.linspace(0, 2 * np.pi, 181), indexing='ij')
    q = np.stack([np.sin(lat) * np.cos(lon), np.sin(lat) * np.sin(lon), np.cos(lat)], -1).reshape(-1, 3)
    bulge = 1 + .07 * smooth(.55, 1, q[:, 2:3])
    corneas.append(solid(f'Cornea {ball["eye"]}', CORNEA, point(q * bulge * 1.005), grid_faces(120, 181)))
    # Where a lamp has to stand so that its reflection falls on this spot of the eye.
    for x, y, wide_, power, reach in ((-.22, .27, 125, 1, 300), (.24, -.36, 6, .12, 24)):  # the small one shines from in front of the fur
        spot = np.array([[x + shift[0] * .5, y, 0]])
        spot[0, 2] = np.sqrt(1 - (spot[0, :2] ** 2).sum())
        here, out_ = point(spot)[0], facing(spot)[0]
        toward = unit(viewer - here)
        sparkles.append((corneas[-1], here + (2 * (out_ @ toward) * out_ - toward) * reach, here, wide_, power))
    # Lids: one soft ring of skin around the opening. It lies on the ball and sinks into the face behind it.
    turnings, steps = 240, 30
    around = np.linspace(0, 2 * np.pi, turnings + 1)
    ca, sa = np.cos(around), np.sin(around)
    top = .71 * (1 - closed) - .70 * closed
    edge = np.stack([.955 * ca, np.where(sa > 0, top * np.abs(sa) ** .9, -.875 * np.abs(sa)) + slant * ca * (sa > 0)], -1)
    span = np.linalg.norm(edge, axis=1)
    ray = edge / span[:, None]
    s_ = np.linspace(0, 1, steps)[:, None]
    wide = np.where(s_ < .6, span + (1 - span) * np.minimum(s_ / .6, 1), 1 - .25 * (s_ - .6) ** 2)
    deep_ = np.where(s_ < .6, np.sqrt(np.maximum(0, 1 - np.minimum(wide, 1) ** 2)), -.9 * (s_ - .6))
    q = np.concatenate([ray[None] * wide[..., None], np.broadcast_to(deep_, wide.shape)[..., None]], -1)
    lift = 1.004 + .078 * smooth(0, .12, s_) - .13 * smooth(.45, 1, s_)
    q = q * lift[..., None]
    lash = smooth(-.05, .45, sa)[None, :, None]
    wet = skin_tone * [.66, .40, .35] * (1 - lash) + np.array([.030, .014, .010]) * lash
    c = skin_tone + (wet - skin_tone) * (1 - smooth(.03, .15 + .05 * lash, s_[..., None]))
    ring = q.reshape(-1, 3)
    around_faces = grid_faces(steps, turnings + 1)[:, ::-1]
    solid(f'Lids {ball["eye"]}', SKIN, point(ring), around_faces, c.reshape(-1, 3), None, {'rest': ring * 12})
    lids.append((point(ring), around_faces, np.repeat(skin_tone[None], len(ring), 0), np.tile(s_, (1, turnings + 1)).ravel(), joint[ball['joint']], ball))
    # Short soft lashes on the upper lid, gathered in twos and threes.
    tufts = np.linspace(.22, np.pi - .22, 19) + random.normal(0, .02, 19)
    where = np.repeat(tufts, 3) + random.normal(0, .035, 57)
    many = len(where)
    pick_ = np.clip(where / (2 * np.pi) * turnings, 0, turnings).astype(int)
    root = q[3, pick_]
    t = np.linspace(0, 1, 9)[None, :, None]
    outer = np.sign(ball['at'][0]) * np.cos(where)
    size = (1.7 + 1.5 * smooth(-.6, .95, outer))[:, None, None] * random.uniform(.8, 1.12, (many, 1, 1))
    ahead_ = facing(root)[:, None]
    tuft_ = np.repeat(np.cos(tufts), 3)
    fan = np.c_[tuft_ * .75 + random.normal(0, .06, many), np.full(many, 1.), np.zeros(many)][:, None]
    line = point(root)[:, None] + size * (ahead_ * (t * .95 - .25 * t * t) + fan * (t ** 1.7 * .85))
    strands(f'Lashes {ball["eye"]}', COAT, line, .10 * (1 - .82 * t[..., 0]), np.array([.022, .011, .008]))

# --- Hair ------------------------------------------------------------------------------------------------------------
def scatter(chosen, per_square, weight=None):
    """Random roots on the chosen skin. Returns position, normal, rest position, colour, pile length and joint."""
    of = faces[chosen[faces].all(1)]
    # Skin that lies inside the eyes grows nothing.
    a, b, c = (place[of[:, k]] for k in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    share = area * (weight[of].mean(1) if weight is not None else 1)
    n = int(share.sum() * per_square * opt.density)
    f = random.choice(len(of), n, p=share / share.sum())
    s, t = np.sqrt(random.random(n)), random.random(n)
    w = np.stack([1 - s, s * (1 - t), s * t], 1)
    take = lambda v: (v[of[f]] * w[..., None]).sum(1)
    return take(place), unit(take(normal)), take(rest), take(color), take(fur[:, :1])[:, 0], owner[of[f, 0]]

# Hair that would start inside the scarf, a horn or another part is never seen.
blocks = []
for i, tube in enumerate(info['tubes']):
    if tube['fringe']: continue
    ring = load(f'tube{i}').reshape(-1, tube['sides'] + 1, 3)[4:-4, :-1]
    blocks.append((ring.mean(1), np.linalg.norm(ring - ring.mean(1, keepdims=True), axis=2).min(1)))
def outside(p, margin=.3):
    keep = np.ones(len(p), bool)
    for middle, radius in blocks:
        for start in range(0, len(middle), 6):
            m, r = middle[start], radius[start] + margin
            near = np.abs(p - m).max(1) < r + 1
            keep[near] &= ((p[near] - m) ** 2).sum(1) > r * r
    return keep
# The face goes on behind the eyeballs. Hair growing there came out through the iris as pale specks.
sockets = []
for ball in info['balls']:
    if ball['eye']:
        spots = frame(ball)[0](np.vstack([np.zeros((1, 3)), np.eye(3)]))
        sockets.append((spots[0], np.linalg.inv(spots[1:] - spots[0])))
def outside_eyes(p): return np.all([(((p - middle) @ back) ** 2).sum(1) > 1 for middle, back in sockets], axis=0)
eye_line = viewer / np.linalg.norm(viewer)
seen = lambda n: n @ eye_line > -.35

def combed(p, n, r, who, wool=False):
    """Which way the coat lies: out from the nose over the face, down the body, towards the tip of an ear."""
    flow = np.tile([0., -1., .12], (len(r), 1))
    names = np.array([j['id'] for j in info['joints']])[who]
    face = (np.char.find(names, 'Head') >= 0) | (np.char.find(names, 'Eye') >= 0)
    middle = np.array([0, 106 * 1.06, 40.])
    away = unit(r - middle)
    flow[face] = unit(away[face] * [1, 1, .6] + [0, -.25, -.15])
    if wool:
        crown = np.array([0, 172 * 1.06, -4.])
        flow[face] = unit((r[face] - crown) * [1, .35, 1.2] + [0, -9, 0])
    ear = np.char.find(names, 'Ear') >= 0
    flow[ear] = np.stack([np.sign(r[ear, 0]), np.full(ear.sum(), -.35), np.zeros(ear.sum())], -1)
    turned = np.stack([m[:3, :3] for m in moves])[who]
    flow = np.einsum('nij,nj->ni', turned, flow)
    flow = unit(flow - n * (flow * n).sum(1, keepdims=True))
    return flow, np.cross(n, flow)

def nap(chosen, per_square, long, thick, name, steps=6):
    # The model thins its pile next to the eyes and nose. Real fur only gets shorter there.
    peak = np.median(fur[chosen, 0])
    p, n, r, c, l, who = scatter(chosen, per_square)
    p, n, r, c, l, who = (v[outside_eyes(p)] for v in (p, n, r, c, l, who))
    l = np.maximum(np.clip(l, 0, peak * 1.6), .3 * peak)
    coat_over(p, n, r, c, l / peak, who, long, thick, name, steps)

def coat_over(p, n, r, c, l, who, long, thick, name, steps):
    ok = outside(p) & seen(n)
    p, n, r, c, l, who = (v[ok] for v in (p, n, r, c, l, who))
    f, b = combed(p, n, r, who)
    m = len(p)
    # Neighbouring hairs share a slow drift, so the coat parts and gathers as real fur does.
    drift = np.sin(r[:, 0] * .31 + 2 * np.sin(r[:, 1] * .17)) * .5 + np.sin(r[:, 1] * .43 + r[:, 2] * .37 + 1.3) * .5
    fine = np.sin(r[:, 0] * 2.1 + 3 * np.sin(r[:, 1] * 1.3)) * np.sin(r[:, 1] * 1.9 + 2 * np.sin(r[:, 2] * 1.7))
    size = long * l * random.uniform(.55, 1.15, m)
    t = np.linspace(0, 1, steps)
    lean = np.radians(np.clip(28 + 48 * t[None] + (random.normal(0, 9, m) + 8 * fine)[:, None], 5, 86))
    d = 1 / (steps - 1)
    high = np.c_[np.zeros(m), np.cumsum(np.cos(lean[:, 1:]) * d, 1)]
    far = np.c_[np.zeros(m), np.cumsum(np.sin(lean[:, 1:]) * d, 1)]
    aside = (.28 * drift + .22 * fine + random.normal(0, .17, m))[:, None] * t ** 1.5
    line = p[:, None] + size[:, None, None] * (n[:, None] * high[..., None] + f[:, None] * far[..., None] + b[:, None] * aside[..., None])
    tone = c ** 1.3 * (1 + random.normal(0, .07, m) + .05 * drift)[:, None]
    strands(name, COAT, line, thick * (1 - .75 * t ** 1.6)[None], np.clip(tone, 0, 1))

def fleece(chosen, gap, each, thick):
    """Wool grows in locks. Each lock is a small open curl; its hairs follow it loosely, and a few escape."""
    p, n, r, c, l, who = scatter(chosen, 2.2 / gap ** 2 * 4)
    ok = outside(p, 0) & seen(n)
    p, n, r, c, who = (v[ok] for v in (p, n, r, c, who))
    kept, cells = [], {}
    for i, q in enumerate(p):
        key = tuple((q // gap).astype(int))
        close = (cells.get((key[0] + a, key[1] + b, key[2] + e), ()) for a in (-1, 0, 1) for b in (-1, 0, 1) for e in (-1, 0, 1))
        if all(((p[j] - q) ** 2).sum() > gap * gap for group in close for j in group):
            kept.append(i); cells.setdefault(key, []).append(i)
    p, n, r, c, who = (v[kept] for v in (p, n, r, c, who))
    m, steps = len(p), 20
    f, b = combed(p, n, r, who, True)
    # A lock rises, falls over the ones below it and winds like a small ringlet. No two rows line up.
    spin = random.normal(0, .75, m)[:, None]
    f, b = f * np.cos(spin) + b * np.sin(spin), b * np.cos(spin) - f * np.sin(spin)
    t = np.linspace(0, 1, steps)
    hand = random.choice([-1, 1], m)[:, None]
    turns, wide = random.uniform(1.5, 2.7, m)[:, None], random.uniform(.25, .38, m)[:, None] * gap
    high, long = random.uniform(.75, 1.15, m)[:, None] * gap, random.uniform(1.1, 2.0, m)[:, None] * gap
    k = m * int(each * opt.density)
    who_ = np.repeat(np.arange(m), int(each * opt.density))
    disc, at = np.sqrt(random.random(k)) * gap * .62, random.uniform(0, 2 * np.pi, k)
    spread = (disc * np.cos(at))[:, None] * f[who_] + (disc * np.sin(at))[:, None] * b[who_]
    gather = (1 - random.uniform(.55, .88, (k, 1)) * smooth(0, .5, t)[None])[..., None]
    # Every hair keeps its own pace, width and height, so a lock is a soft bundle and never a cord.
    own = np.clip(t[None] * random.uniform(.78, 1.1, (k, 1)) + random.normal(0, .03, (k, 1)), 0, 1.12)
    angle = own * turns[who_] * 2 * np.pi * hand[who_] + random.normal(0, .2, (k, 1))
    swell = np.sin(np.clip(own * 3.2, 0, np.pi / 2)) * (1 - .55 * own ** 2) * wide[who_] * random.normal(1, .14, (k, 1))
    over = np.sin(np.clip(own * 1.5, 0, np.pi * .62))
    rise = high[who_] * over + swell * np.sin(angle) * .8
    reach = long[who_] * (own ** 1.35 - .16) * 1.0
    line = (p[who_][:, None] + spread[:, None] * gather + n[who_][:, None] * rise[..., None]
            + f[who_][:, None] * reach[..., None] + b[who_][:, None] * (swell * np.cos(angle))[..., None])
    loose = np.where(random.random(k) < .16, random.uniform(.5, 1.5, k), .14)[:, None, None]
    wave = np.sin(t[None, :, None] * random.uniform(5, 16, (k, 1, 3)) + random.uniform(0, 6.28, (k, 1, 3)))
    line += loose * wave * smooth(0, .5, t)[None, :, None] * .5
    tone = c[who_] ** 1.15 * (1 + random.normal(0, .05, m)[who_] + random.normal(0, .06, k))[:, None]
    strands('Fleece', WOOL, line, thick * (1 - .5 * t ** 2)[None], np.clip(tone, 0, .97))

if furred.any(): nap(furred, 15, 2.3, .05, 'Coat')
for p, of, c, s_, who, ball in lids:
    a, b, e = (p[of[:, k]] for k in range(3))
    cross = np.cross(b - a, e - a)
    area_ = np.linalg.norm(cross, axis=1) / 2 * (s_[of].mean(1) > .17) * (s_[of].mean(1) < .9)
    n = int(area_.sum() * 17 * opt.density)
    f = random.choice(len(of), n, p=area_ / area_.sum())
    u_, v_ = np.sqrt(random.random(n)), random.random(n)
    w = np.stack([1 - u_, u_ * (1 - v_), u_ * v_], 1)[..., None]
    where = (p[of[f]] * w).sum(1)
    middle = frame(ball)[0](np.zeros((1, 3)))[0]
    cross = cross * np.sign((cross * (p[of].mean(1) - middle)).sum(1, keepdims=True))
    undo = np.linalg.inv(moves[who])
    length = .28 + .5 * smooth(.2, .7, (s_[of[f]] * w[..., 0]).sum(1))
    coat_over(where, unit(cross[f]), where @ undo[:3, :3].T + undo[:3, 3], (c[of[f]] * w).sum(1), length, np.full(n, who), 2.3, .045, f'Lid coat {ball["eye"]}', 6)
if woolly.any(): fleece(woolly, 3.9, 190, .042)

# --- Light, camera, render -------------------------------------------------------------------------------------------
def aim(o, at=(0, 0, 104)):
    o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()
def area(label, where, size, watts, hue):
    lamp = bpy.data.lights.new(label, type='AREA')
    lamp.shape, lamp.energy, lamp.size, lamp.color = 'DISK', watts, size, hue
    o = bpy.data.objects.new(label, lamp)
    scene.collection.objects.link(o)
    o.location = where
    aim(o)
area('Window', (-260, -340, 330), 300, 4600000, (1, .94, .86))
area('Fill', (380, -320, 130), 340, 380000, (.92, .96, 1))
area('Rim', (170, 300, 330), 200, 2600000, (1, .94, .86))
# The room lamps do not touch the clear front of the eyes. Each eye has its own two small ones, so both sparkle alike.
# The ground only catches the soft shade of the room, so the figure stands on any background.
bpy.ops.mesh.primitive_plane_add(size=1600, location=(0, 0, 0))
ground = bpy.context.object
ground.is_shadow_catcher = True
rest_ = bpy.data.collections.new('Not lit by the room lamps')
for front in corneas + [ground]:
    rest_.objects.link(front)
for item in rest_.collection_objects:
    item.light_linking.link_state = 'EXCLUDE'
for o in [o for o in scene.objects if o.type == 'LIGHT']:
    o.light_linking.receiver_collection = rest_
for i, (front, where, here, wide_, power) in enumerate(sparkles):
    only = bpy.data.collections.new(f'Eye {i}')
    only.objects.link(front)
    lamp = bpy.data.lights.new(f'Sparkle {i}', type='AREA')
    lamp.shape, lamp.size, lamp.energy = 'DISK', wide_, 340000 * power * (wide_ / 62) ** 2
    o = bpy.data.objects.new(f'Sparkle {i}', lamp)
    scene.collection.objects.link(o)
    o.location = blender(where @ spun)
    aim(o, blender(here @ spun))
    o.light_linking.receiver_collection = only
scene.world = bpy.data.worlds.new('Soft room')
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes.get('Background')
scene.world.cycles_visibility.glossy = False
sky.inputs[0].default_value, sky.inputs[1].default_value = (.95, .93, .90, 1), .30
bpy.ops.object.camera_add(location=(0, -CAMERA[2], CAMERA[1]))
camera = bpy.context.object
camera.data.type, camera.data.lens, camera.data.sensor_width, camera.data.clip_end = 'PERSP', 140, 36, 4000
aim(camera, (0, 0, 103))
scene.camera = camera

scene.render.engine = 'CYCLES'
scene.render.resolution_x = scene.render.resolution_y = opt.size
scene.render.resolution_percentage = 100
if opt.crop:
    scene.render.use_border = scene.render.use_crop_to_border = True
    scene.render.border_min_x, scene.render.border_min_y, scene.render.border_max_x, scene.render.border_max_y = opt.crop
scene.render.threads_mode, scene.render.threads = 'FIXED', opt.threads
c = scene.cycles
c.samples, c.use_adaptive_sampling, c.adaptive_threshold = opt.samples, True, .015
c.time_limit = opt.seconds
c.use_denoising, c.denoiser, c.denoising_input_passes = True, 'OPENIMAGEDENOISE', 'RGB_ALBEDO_NORMAL'
c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 28, 5, 10, 24, 12
c.sample_clamp_indirect, c.blur_glossy, c.caustics_reflective, c.caustics_refractive = 8, 1, False, False
scene.cycles_curves.shape = 'THICK'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.film_transparent = True
scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
scene.render.filepath = str(Path(opt.image).resolve())
if opt.project: bpy.ops.wm.save_as_mainfile(filepath=str(Path(opt.project).resolve()), compress=True)
bpy.ops.render.render(write_still=True)
