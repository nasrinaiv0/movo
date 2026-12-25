"""Prepare the Galaxy Zodiac pictures from the drawings MOVO already has. Nothing new is drawn.

    python3 -I scripts/galaxy-mascots/build.py [--out folder] [sign ...]

It cleans the edges, lines the poses up, and cuts the legs of two existing poses to make eight running steps in one
4 x 2 strip, the way the owner's Vayad fox runs. Needs numpy, scipy and Pillow.
"""
import argparse
import importlib.util
import io
import json
import pathlib
import subprocess

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
FOLDER = 'src/assets/galaxy-zodiac'
SOURCE = '904ed70a8f6333c8f9ec41a57a321c13420f02c3'   # the last commit with the untouched drawings
CELL, STEP, SIDE = 512, 320, 256
CALM, JUMP = 0, 5
GROUND = 488.
EDGE = 8
UNDER = 28       # how far a leg reaches up under the clothes

_spec = importlib.util.spec_from_file_location('cuts', HERE / 'cuts.py')
_cuts = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_cuts)
CUTS = _cuts.CUTS


def original(name):
    data = subprocess.run(['git', '-C', str(ROOT), 'show', f'{SOURCE}:{FOLDER}/{name}'], check=True, capture_output=True).stdout
    return np.asarray(Image.open(io.BytesIO(data)).convert('RGBA')).astype(np.float32) / 255


def pose(sheet, index, columns=3):
    size = sheet.shape[1] // columns
    y, x = divmod(index, columns)
    return sheet[y * size:(y + 1) * size, x * size:(x + 1) * size].copy()


def clean(im):
    """Faint stains around the figure go. Edge pixels take the colour of the outline beside them, not of the old backdrop."""
    alpha = im[..., 3]
    solid = alpha > .5
    keep = ndimage.binary_dilation(solid, iterations=2)
    alpha = np.where(keep, alpha, 0)
    alpha = np.clip((alpha - .04) / .94, 0, 1)
    near = ndimage.distance_transform_edt(alpha < .97, return_distances=False, return_indices=True)
    inside = im[near[0], near[1], :3]
    weight = np.clip((alpha - .55) / .42, 0, 1)[..., None]
    return np.dstack([im[..., :3] * weight + inside * (1 - weight), alpha])


# --- Layers are kept with colour already multiplied by alpha, so that moving and shrinking leaves no light rims. ---
def lift(im):
    return np.dstack([im[..., :3] * im[..., 3:], im[..., 3]])


def drop(im):
    a = im[..., 3:]
    return np.dstack([np.where(a > 1e-4, im[..., :3] / np.maximum(a, 1e-4), 0), a[..., 0]]).clip(0, 1)


def over(top, under):
    return top + under * (1 - top[..., 3:])


def shape(points, grow=0):
    k = 4
    m = Image.new('L', (CELL * k, CELL * k))
    ImageDraw.Draw(m).polygon([((x + .5) * k, (y + .5) * k) for x, y in points], fill=255)
    m = np.asarray(m.resize((CELL, CELL), Image.BOX)).astype(np.float32) / 255
    return ndimage.maximum_filter(m, size=2 * grow + 1) if grow else m


def move(im, pivot, to, angle=0., scale=1.):
    """Turn clockwise in degrees around `pivot`, scale, and put that point at `to`."""
    a = np.radians(angle)
    c, s = np.cos(a), np.sin(a)
    m = np.array([[c, -s], [s, c]]) / scale       # rows are (y, x), from the result back to the drawing
    offset = np.array(pivot[::-1]) - m @ np.array(to[::-1])
    return np.dstack([ndimage.affine_transform(im[..., i], m, offset, output_shape=(CELL, CELL), order=1) for i in range(4)])


def spin(point, pivot, to, angle, scale):
    a = np.radians(angle)
    x, y = (point[0] - pivot[0]) * scale, (point[1] - pivot[1]) * scale
    return to[0] + x * np.cos(a) - y * np.sin(a), to[1] + x * np.sin(a) + y * np.cos(a)


def curve(points, steps=8):
    """A soft line through the points (Catmull-Rom)."""
    p = [points[0], *points, points[-1]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for i in range(steps):
            t = i / steps
            out.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t
                                   + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return out + [points[-1]]


def whole(im, legs):
    """What is left of a leg's outline beside the clothes goes too: thin threads first, then loose crumbs."""
    alpha = im[..., 3]
    near = ndimage.binary_dilation(legs > .5, iterations=16)
    thick = ndimage.binary_dilation(ndimage.binary_opening(alpha > .3, iterations=3), iterations=2)
    keep = np.where(near, thick, True) & (alpha > .02)
    names, count = ndimage.label(keep)
    if count > 1:
        sizes = ndimage.sum(np.ones_like(alpha), names, range(1, count + 1))
        keep = names == 1 + int(np.argmax(sizes))
    return im * keep[..., None]


def tone_of(pixels):
    """The lit colour of a leg, without its outline and shadows."""
    solid = pixels[pixels[:, 3] > .95][:, :3]
    light = solid.sum(1)
    return np.median(solid[light >= np.percentile(light, 55)], axis=0)


def longer(leg, full, fade, pivot):
    """The clothes hid the top of the leg and threw a shadow on it. Its first whole row continues up to the hip in the
    lit colour, and turns into the drawing within `fade` rows. The hem covers the join again."""
    x = np.where(leg[full + 1, :, 3] > .9)[0]
    left, right = x[0], x[-1]
    tone = tone_of(leg[full:full + 8].reshape(-1, 4))
    across = (np.arange(CELL) - (left + right) / 2) / ((right - left) / 2)
    row = np.zeros((CELL, 4), np.float32)
    row[left:right + 1, 3] = 1
    row[:, :3] = tone * (1 - .16 * across[:, None] ** 2) * row[:, 3:]
    out = leg.copy()
    out[:full] = 0
    out[int(pivot[1]):full] = row
    for i in range(fade):
        t = (i + .5) / fade
        t = t * t * (3 - 2 * t)
        out[full + i, :, :3] = row[:, :3] * (1 - t) * leg[full + i, :, 3:] + leg[full + i, :, :3] * t
    return out


def jointed(leg, pivot, radius):
    """A round hip, like a paper puppet's: it looks the same at every angle, so no corner shows under the hem."""
    y, x = np.mgrid[0:CELL, 0:CELL]
    disc = np.clip(radius + .5 - np.hypot(x - pivot[0], y - pivot[1]), 0, 1).astype(np.float32)
    tone = tone_of(leg[disc > .5])
    return over(leg, np.dstack([disc[..., None] * tone, disc]))


def outlined(leg, line, width=3.):
    """Where a leg was cut free it gets the same dark outline as the rest of the drawing."""
    alpha = leg[..., 3]
    ring = np.clip(width + .5 - ndimage.distance_transform_edt(alpha > .5), 0, 1)[..., None] * alpha[..., None]
    return np.dstack([leg[..., :3] * (1 - ring) + np.array(line) / 255 * ring, alpha])


def flutter(im, sway, phase):
    y, x = np.mgrid[0:CELL, 0:CELL].astype(np.float32)
    dx, dy = np.zeros_like(x), np.zeros_like(y)
    for cx, cy, reach, far in sway:
        near = np.exp(-(((x - cx) / reach) ** 2 + ((y - cy) / reach) ** 2))
        beat = 2 * np.pi * (2 * phase) - np.hypot(x - 300, y - 300) / 55
        dy += near * far * np.sin(beat)
        dx += near * far * .45 * np.cos(beat)
    return np.dstack([ndimage.map_coordinates(im[..., i], [y - dy, x - dx], order=1) for i in range(4)])


# One stride for a leg: the drawing it uses, its angle and its length. The other leg is half a stride behind.
STRIDE = [('step', -30, 1.), ('step', -13, .98), ('step', 8, .97), ('step', 30, 1.), ('back', 6, .94), ('back', -14, .90),
          ('back', -40, .90), ('step', -44, .92)]
AIR = [0, 0, 0, 9]      # how high the body is after pushing off


def strip(sheet, cut):
    jump, calm = lift(clean(pose(sheet, JUMP))), lift(clean(pose(sheet, CALM)))
    legs = np.maximum(shape(cut['back'], 2), shape(cut['far'], 2))
    hem = cut['hem']
    front = shape(hem + [(hem[-1][0], 250), (hem[0][0], 250)])[..., None]
    left = whole(jump * (1 - legs[..., None] * (1 - front)), legs)
    (top, bottom), colour, line = cut['lining']
    inner = shape(top + curve(bottom))
    y = np.mgrid[0:CELL, 0:CELL][0]
    light = np.interp(y, (min(p[1] for p in top), max(p[1] for p in bottom)), (.62, 1.12))[..., None]
    fill = np.dstack([np.array(colour) / 255 * light, np.ones((CELL, CELL))]).clip(0, 1)
    edge = np.dstack([np.ones((CELL, CELL, 3)) * np.array(line) / 255, np.ones((CELL, CELL))])
    core = ndimage.gaussian_filter((ndimage.distance_transform_edt(inner > .5) > 3.2).astype(np.float32), .7)
    lined = over(fill * core[..., None], edge * inner[..., None])
    body = over(left, lined)
    kicked, stepped = cut['turn']
    step = longer(calm * shape(cut['step'], 1)[..., None], *cut['full'], stepped)
    pieces = {'step': (outlined(jointed(step, stepped, cut['hip'][1]), line), stepped),
              'back': (outlined(jointed(jump * shape(cut['back'], 1)[..., None], kicked, cut['hip'][0]), line), kicked)}
    frames = []
    for k in range(8):
        parts, floor = [], 0.
        for hip, shift, shade in ((cut['hips'][1], 4, .90), (cut['hips'][0], 0, 1.)):
            kind, angle, size = STRIDE[(k + shift) % 8]
            art, pivot = pieces[kind]
            leg = move(art, pivot, hip, angle, size)
            floor = max(floor, np.where(leg[..., 3].max(1) > .5)[0].max())
            leg[..., :3] *= shade
            parts.append(leg)
        im = flutter(body, cut['sway'], k / 8)
        for leg in parts:
            im = over(leg, im)
        im = over(jump * front, im)
        frames.append((im, (300, 300), GROUND - floor - AIR[k % 4], 4 + 1.5 * np.sin(4 * np.pi * k / 8)))
    # One size and one place for all eight steps, so that only the legs, the clothes and the bounce move.
    def spot(size, x, at, down):
        return at[0] + x, GROUND + (at[1] + down - GROUND) * size

    def place(size, x):
        return [move(im, at, spot(size, x, at, down), angle, size) for im, at, down, angle in frames]
    draft = np.max([im[..., 3] for im in place(.8, 0)], axis=0) > .1
    cols, rows = np.where(draft.any(0))[0], np.where(draft.any(1))[0]
    size = .8 * min(1.25, (CELL - 2 * EDGE) / (cols[-1] - cols[0]), (GROUND - EDGE) / (GROUND - rows[0]))
    middle = 300 + ((cols[0] + cols[-1]) / 2 - 300) / .8 * size
    x = CELL / 2 - middle
    # Where the body is in every step, in percent of a pose: a holiday hat is put there, on the head.
    steps = [[round(v / CELL * 100, 1) for v in spot(size, x, at, down)] + [round(angle, 1)] for _, at, down, angle in frames]
    return place(size, x), {'size': round(size, 3), 'steps': steps}


def parts(sheet, cut):
    """The layers the C++ engine moves: the body without its legs, the hem that hangs in front of them, and one whole leg."""
    jump, calm = lift(clean(pose(sheet, JUMP))), lift(clean(pose(sheet, CALM)))
    legs = np.maximum(shape(cut['back'], 2), shape(cut['far'], 2))
    hem = cut['hem']
    front = shape(hem + [(hem[-1][0], 250), (hem[0][0], 250)])[..., None]
    left = whole(jump * (1 - legs[..., None] * (1 - front)), legs)
    (top, bottom), colour, line = cut['lining']
    inner = shape(top + curve(bottom))
    y = np.mgrid[0:CELL, 0:CELL][0]
    light = np.interp(y, (min(p[1] for p in top), max(p[1] for p in bottom)), (.62, 1.12))[..., None]
    fill = np.dstack([np.array(colour) / 255 * light, np.ones((CELL, CELL))]).clip(0, 1)
    edge = np.dstack([np.ones((CELL, CELL, 3)) * np.array(line) / 255, np.ones((CELL, CELL))])
    core = ndimage.gaussian_filter((ndimage.distance_transform_edt(inner > .5) > 3.2).astype(np.float32), .7)
    body = over(left, over(fill * core[..., None], edge * inner[..., None]))
    joint, thick = cut['turn'][1], cut['hip'][1]
    # The leg goes on for a bit above its hip. The hem hides that end, so the leg can slide and turn under it.
    end = (joint[0], joint[1] - UNDER)
    leg = longer(calm * shape(cut['step'], 1)[..., None], *cut['full'], end)
    leg = outlined(jointed(leg, end, thick), line)
    top_row = int(min(cut['hips'][0][1], cut['hips'][1][1])) - 2 * UNDER - thick - 12
    veil = jump * front
    veil[:top_row] = 0
    out = np.zeros((CELL, CELL + SIDE, 4), np.float32)
    out[:, :CELL] = body
    boxes, down = {}, 0
    for name, art in (('front', veil), ('leg', leg)):
        rows, cols = np.where(art[..., 3].max(1) > .01)[0], np.where(art[..., 3].max(0) > .01)[0]
        x, y, w, h = cols[0] - 2, rows[0] - (0 if name == 'front' else 2), cols[-1] - cols[0] + 5, rows[-1] - rows[0] + 5
        assert w <= SIDE and down + h <= CELL, (name, w, h)
        out[down:down + h, CELL:CELL + w] = art[y:y + h, x:x + w]
        boxes[name] = [int(v) for v in (CELL, down, w, h, x, y)]
        down += h + 6
    sole = np.where(leg[..., 3].max(1) > .5)[0].max()
    foot = np.where(leg[sole - 6, :, 3] > .5)[0]
    rig = {'head': cut['head'], 'watch': cut['watch'], 'feet': cut['feet'], 'hips': cut['hips'], 'joint': joint, 'thick': thick,
           'sole': int(sole), 'heel': int(foot[0]), 'toe': int(foot[-1]), **boxes}
    return Image.fromarray((drop(out) * 255 + .5).astype(np.uint8), 'RGBA'), rig


def small(im, size):
    planes = [np.asarray(Image.fromarray(im[..., i].astype(np.float32), 'F').resize((size, size), Image.LANCZOS)) for i in range(4)]
    return drop(np.dstack(planes).clip(0, 1))


def tile(cells, columns):
    size = cells[0].shape[0]
    rows = -(-len(cells) // columns)
    out = np.zeros((rows * size, columns * size, 4), np.float32)
    for i, c in enumerate(cells):
        y, x = divmod(i, columns)
        out[y * size:(y + 1) * size, x * size:(x + 1) * size] = c
    return Image.fromarray((out * 255 + .5).astype(np.uint8), 'RGBA')


def save(im, path, quality):
    im.save(path, 'WEBP', quality=quality, method=6, alpha_quality=100)
    print(path.name, im.size, path.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('signs', nargs='*')
    parser.add_argument('--out', default=str(ROOT / FOLDER))
    parser.add_argument('--parts', action='store_true')
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    if args.parts:
        book = ROOT / 'src/lib/galaxyRigs.json'
        rigs = json.loads(book.read_text()) if book.exists() else {}
        for sign in args.signs or CUTS:
            sheet, rigs[sign] = parts(original(f'galaxy-{sign}.webp'), CUTS[sign])
            save(sheet, out / f'galaxy-parts-{sign}.webp', 90)
        rows = [f'  {json.dumps(sign)}: {json.dumps(rigs[sign])}' for sign in CUTS if sign in rigs]
        book.write_text('{\n' + ',\n'.join(rows) + '\n}\n')
        raise SystemExit
    book = ROOT / 'src/lib/galaxyRunSteps.json'
    known = json.loads(book.read_text()) if book.exists() else {}
    for sign in args.signs or CUTS:
        frames, known[sign] = strip(original(f'galaxy-{sign}.webp'), CUTS[sign])
        save(tile([small(f, STEP) for f in frames], 4), out / f'galaxy-run-{sign}.webp', 86)
    rows = [f'  {json.dumps(sign)}: {json.dumps(known[sign])}' for sign in CUTS if sign in known]
    book.write_text('{\n' + ',\n'.join(rows) + '\n}\n')
