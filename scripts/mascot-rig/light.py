"""Work out in Blender how much soft light reaches every point of a companion, for the live three.js model.
blender -b --factory-startup -P scripts/mascot-rig/light.py -- <folder from solids.mjs> <output folder> [sign...]

Each result holds two counts and one byte per point: first the full model, then the light one. The app multiplies its
own live lighting by it, which gives real contact shadow under the chin, between curls and around the scarf.
"""
import sys
import time
from pathlib import Path

import bpy
import numpy as np

args = sys.argv[sys.argv.index("--") + 1:]
source, target = Path(args[0]).resolve(strict=True), Path(args[1]).resolve()
target.mkdir(parents=True, exist_ok=True)
signs = args[2:] or sorted({p.name.split("-")[0] for p in source.glob("*.solid")})
REACH = 48      # millimetres. Farther surfaces do not darken a point.
SAMPLES = 192
BURIED = .035   # a point this dark lies inside another part and is never seen


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = False
    scene.world = bpy.data.worlds.new("Dome")
    scene.world.light_settings.distance = REACH
    return scene


def shade(points, faces):
    scene = fresh()
    data = bpy.data.meshes.new("companion")
    # The app is Y up. Blender is Z up.
    data.from_pydata(np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1), [], faces)
    data.shade_smooth()
    body = bpy.data.objects.new("companion", data)
    scene.collection.objects.link(body)
    data.materials.append(bpy.data.materials.new("clay"))
    bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, 0))
    layer = data.color_attributes.new("light", "FLOAT_COLOR", "POINT")
    data.color_attributes.active_color = layer
    for other in scene.objects:
        other.select_set(other is body)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    out = np.empty(len(points) * 4, np.float32)
    layer.data.foreach_get("color", out)
    return out[::4]


def fill(light, faces):
    """Points inside another part come out black. Give them their visible neighbours' light, so no seam is drawn."""
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    edges = np.concatenate([edges, edges[:, ::-1]])
    known = light > BURIED
    light = np.where(known, light, 0)
    for _ in range(40):
        total, count = np.zeros(len(light)), np.zeros(len(light))
        use = known[edges[:, 1]]
        np.add.at(total, edges[use, 0], light[edges[use, 1]])
        np.add.at(count, edges[use, 0], 1)
        new = ~known & (count > 0)
        if not new.any():
            break
        light[new] = total[new] / count[new]
        known |= new
    light[~known] = .7
    return light


for sign in signs:
    began, parts = time.time(), []
    for detail in ("full", "low"):
        raw = (source / f"{sign}-{detail}.solid").read_bytes()
        count, corners, poses = np.frombuffer(raw, np.uint32, 3)
        faces = np.frombuffer(raw, np.uint32, corners, 12).reshape(-1, 3).astype(np.int32)
        points = np.frombuffer(raw, np.float32, count * 3 * poses, 12 + int(corners) * 4).reshape(poses, count, 3)
        light = np.mean([fill(shade(p, faces), faces) for p in points], 0)
        parts.append(np.clip(light * 255 + .5, 0, 255).astype(np.uint8))
    head = np.array([len(p) for p in parts], np.uint32)
    (target / f"light-{sign}.bin").write_bytes(head.tobytes() + b"".join(p.tobytes() for p in parts))
    print(f"{sign}: {head.tolist()} points, mean {parts[0].mean() / 255:.2f}, {time.time() - began:.0f} s", flush=True)
