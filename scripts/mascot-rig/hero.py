"""Rebuild the editable hero rig and transparent Cycles poster from an exported MOVO GLB.
blender -b -t 6 --factory-startup -P scripts/mascot-rig/hero.py -- /path/aries.glb /path/posters
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--")+1:]
source = Path(args[0]).resolve(strict=True)
target = Path(args[1]).resolve()
target.mkdir(parents=True, exist_ok=True)
name = source.stem
image = target / (name+'.png')
project = target / (name+'.blend')
if image.exists() or project.exists():
    raise SystemExit('Choose an unused render destination')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
scene = bpy.context.scene
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
mesh = next(o for o in scene.objects if o.type == 'MESH')
mesh.name = 'MOVO_' + name
assert len(bpy.data.actions) >= 11
for track in rig.animation_data.nla_tracks:
    track.mute = True
clip = args[4] if len(args) > 4 and not args[4].startswith('--') else 'welcome'
# Blender 4.3 adds the armature's name to an imported action. Newer versions keep the plain name.
rig.animation_data.action = bpy.data.actions.get(clip + '_MOVO_' + name) or bpy.data.actions.get(clip)
assert rig.animation_data.action
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0, 60
scene.frame_set(32 if clip == 'welcome' else 14)
scene.render.engine = 'CYCLES'
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = int(args[2]) if len(args) > 2 else 800
scene.cycles.samples = int(args[3]) if len(args) > 3 else 256
scene.cycles.max_bounces = 8
# Debian Blender omits OIDN. Official releases support it.
scene.cycles.use_denoising = '--without-oidn' not in args
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .012
# The app's own tone curve, so this picture can be compared with the live model side by side.
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.world = bpy.data.worlds.new('Soft room')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (.93, .92, .90, 1)
scene.world.node_tree.nodes.get('Background').inputs[1].default_value = .62

# Channels written by src/companion/rig/mesh.js. Finish: roughness, kind, part. Fur: length, curl, strands, clumping.
KNIT, EYE, METAL = 3, 4, 9
data = mesh.data
count = len(data.vertices)
finish = np.empty(count * 3, np.float32)
fur = np.empty(count * 4, np.float32)
data.attributes['_FINISH'].data.foreach_get('vector', finish)
furry = data.attributes['_FUR']
furry.data.foreach_get('color' if 'COLOR' in furry.data_type else 'value', fur)
finish, fur = finish.reshape(-1, 3), fur.reshape(-1, 4)
kind = np.round(finish[:, 1]).astype(int)

def surface(name, rough, soft=0.0, metal=0.0):
    """Matte paint in the companion's own colours. `soft` lets a little light travel under the surface, as in skin or felt."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    bsdf = nodes.get('Principled BSDF')
    paint = nodes.new('ShaderNodeVertexColor')
    paint.layer_name = data.color_attributes[0].name
    link(paint.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Specular IOR Level'].default_value = .3
    bsdf.inputs['Subsurface Weight'].default_value = soft
    bsdf.inputs['Subsurface Radius'].default_value = (4, 1.8, 1.2)
    bsdf.inputs['Subsurface Scale'].default_value = 1
    return mat

def look_at_me(mat):
    """White, iris and pupil by distance from the middle of the eye, as in the app's shader."""
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    where = nodes.new('ShaderNodeAttribute')
    where.attribute_name = '_CLOTH'
    flat = nodes.new('ShaderNodeVectorMath')
    flat.operation = 'MULTIPLY'
    flat.inputs[1].default_value = (1, .94, 0)
    link(where.outputs['Vector'], flat.inputs[0])
    size = nodes.new('ShaderNodeVectorMath')
    size.operation = 'LENGTH'
    link(flat.outputs[0], size.inputs[0])
    ramp = nodes.new('ShaderNodeValToRGB')
    link(size.outputs['Value'], ramp.inputs['Fac'])
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = .49, (.007, .005, .005, 1)
    stops[1].position, stops[1].color = .77, (.93, .91, .88, 1)
    for at, color in ((.52, (.16, .066, .026, 1)), (.68, (.22, .09, .035, 1)), (.745, (.03, .013, .008, 1))):
        stops.new(at).color = color
    link(ramp.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])
    return mat

data.materials.clear()
for mat in (surface('Soft vinyl', .85, .25), look_at_me(surface('Eye', .12)), surface('Metal', .45, 0, 1), surface('Wool and felt', .95, .15)):
    data.materials.append(mat)
slots = np.where(kind == EYE, 1, np.where(np.round(finish[:, 2]) == METAL, 2, np.where(fur[:, 0] > .05, 3, 0)))
corner = np.empty(len(data.loops), np.int32)
data.loops.foreach_get('vertex_index', corner)
data.polygons.foreach_set('material_index', slots[corner[::3]].astype(np.int32))

# Real hair instead of the app's layered fur: tight curls for wool, a short soft nap for everything else.
def grow(name, chosen, amount, curl, thick):
    if not chosen.any():
        return
    longest = float(fur[chosen, 0].max())
    where, length = mesh.vertex_groups.new(name=name), mesh.vertex_groups.new(name=name + ' length')
    for i in np.flatnonzero(chosen):
        where.add([int(i)], 1, 'REPLACE')
        length.add([int(i)], float(fur[i, 0]) / longest, 'REPLACE')
    mesh.modifiers.new(name, 'PARTICLE_SYSTEM')
    system = mesh.particle_systems[-1]
    system.vertex_group_density, system.vertex_group_length = where.name, length.name
    look = system.settings
    look.type, look.count, look.hair_length, look.hair_step = 'HAIR', amount, longest, 4
    look.use_advanced_hair = True
    look.factor_random = .25 * longest
    look.child_type, look.rendered_child_count, look.child_percent = 'INTERPOLATED', 10, 2
    look.clump_factor, look.roughness_2, look.roughness_endpoint = .1 + .12 * curl, .12 * curl, .06 * longest
    if curl:
        look.kink, look.kink_amplitude, look.kink_frequency = 'CURL', .45, 1.6
    look.root_radius, look.tip_radius, look.radius_scale = thick, thick * .35, 1
    look.render_step, look.display_step = 4, 2
    look.material = 4

if '--no-hair' not in args:
    wool = (fur[:, 1] > .8) & (fur[:, 0] > .05)
    nap = (fur[:, 0] > .05) & ~wool & (kind != KNIT)
    grow('Wool', wool, 42000, 1, .15)
    grow('Nap', nap, 26000, 0, .07)

def aim(o, at=(0, 0, 102)):
    o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()

def area(label, where, size, watts, hue):
    lamp = bpy.data.lights.new(label, type='AREA')
    lamp.shape = 'DISK'
    lamp.energy, lamp.size, lamp.color = watts, size, hue
    obj = bpy.data.objects.new(label, lamp)
    scene.collection.objects.link(obj)
    obj.location = where
    aim(obj)

# One large window at the upper left, a gentle fill and a quiet rim.
area('Window', (-190, -330, 390), 260, 3300000, (1, .955, .90))
area('Fill', (330, -260, 90), 320, 700000, (.93, .96, 1))
area('Rim', (120, 330, 330), 240, 1300000, (1, .93, .84))
# The same straight view, size and slight turn as the live mascot on Home.
bpy.ops.object.camera_add(location=(0, -500, 102))
camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 226
camera.data.clip_end = 2000
aim(camera)
scene.camera = camera
turn = bpy.data.objects.new('Turn', None)
scene.collection.objects.link(turn)
top = rig
while top.parent:
    top = top.parent
top.parent = turn
turn.rotation_euler.z = .12
bpy.ops.mesh.primitive_plane_add(size=1000, location=(0, 0, 0))
floor = bpy.context.object
floor.name = 'Contact shadow'
floor.is_shadow_catcher = True
scene.render.filepath = str(image)
bpy.ops.wm.save_as_mainfile(filepath=str(project), compress=True)
bpy.ops.render.render(write_still=True)
