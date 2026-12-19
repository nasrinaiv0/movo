"""Rebuild the editable hero rig and transparent Cycles poster from an exported MOVO GLB.
blender -b -t 6 --factory-startup -P scripts/mascot-rig/hero.py -- /path/aries.glb /path/posters
"""
import bpy
import sys
from pathlib import Path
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
mesh.name = 'MOVO_' + name + '_felt'
assert len(bpy.data.actions) >= 11
for track in rig.animation_data.nla_tracks:
    track.mute = True
clip = args[4] if len(args) > 4 and not args[4].startswith('--') else 'welcome'
rig.animation_data.action = bpy.data.actions.get(clip + '_MOVO_' + name)
assert rig.animation_data.action
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0, 60
scene.frame_set(32 if clip == 'welcome' else 14)
scene.render.engine = 'CYCLES'
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = int(args[2]) if len(args) > 2 else 800
scene.cycles.samples = int(args[3]) if len(args) > 3 else 320
scene.cycles.max_bounces = 5
# Debian Blender omits OIDN. Official releases support it.
scene.cycles.use_denoising = '--without-oidn' not in args
if not scene.cycles.use_denoising:
    # Edge-aware low-radius alternative on builds without OpenImageDenoise.
    scene.use_nodes = True
    graph = scene.node_tree
    graph.nodes.clear()
    layers = graph.nodes.new('CompositorNodeRLayers')
    bilateral = graph.nodes.new('CompositorNodeBilateralblur')
    bilateral.iterations = 2
    bilateral.sigma_color = .15
    bilateral.sigma_space = 1.25
    output = graph.nodes.new('CompositorNodeComposite')
    graph.links.new(layers.outputs['Image'], bilateral.inputs[0])
    graph.links.new(layers.outputs['Image'], bilateral.inputs[1])
    graph.links.new(bilateral.outputs[0], output.inputs[0])
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .012
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.world = bpy.data.worlds.new('Ivory studio')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (.29, .31, .37, 1)

mat = mesh.data.materials[0]
mat.name = 'Wool, velvet and polished resin'
nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
bsdf = nodes.get('Principled BSDF')
attr = nodes.new('ShaderNodeAttribute')
attr.attribute_name = '_FINISH'
link(attr.outputs['Fac'], bsdf.inputs['Roughness'])
felt = nodes.new('ShaderNodeMath')
felt.operation = 'GREATER_THAN'
felt.inputs[1].default_value = .70
link(attr.outputs['Fac'], felt.inputs[0])
noise = nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 168
noise.inputs['Detail'].default_value = 3.5
noise.inputs['Roughness'].default_value = .68
noise.inputs['Distortion'].default_value = .25
bump = nodes.new('ShaderNodeBump')
bump.inputs['Distance'].default_value = .47
link(felt.outputs[0], bump.inputs['Strength'])
link(noise.outputs['Fac'], bump.inputs['Height'])
link(bump.outputs['Normal'], bsdf.inputs['Normal'])
sheen = nodes.new('ShaderNodeMath')
sheen.operation = 'MULTIPLY'
sheen.inputs[1].default_value = .22
link(felt.outputs[0], sheen.inputs[0])
link(sheen.outputs[0], bsdf.inputs['Sheen Weight'])
for i, n in enumerate([attr, felt, noise, bump, sheen]):
    n.location = (-890 + i % 2 * 280, -320 - i // 2 * 340)

def aim(o, at=(0, 0, 100)):
    o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()

def area(label, where, size, watts, hue):
    lamp = bpy.data.lights.new(label, type='AREA')
    lamp.shape = 'DISK'
    lamp.energy, lamp.size, lamp.color = watts * .75, size, hue
    obj = bpy.data.objects.new(label, lamp)
    scene.collection.objects.link(obj)
    obj.location = where
    aim(obj)

area('Warm window', (-190, -245, 355), 225, 1700000, (1, .89, .76))
area('Cool fill', (225, -195, 145), 230, 740000, (.76, .87, 1))
area('Rim', (25, 165, 300), 175, 2000000, (1, .88, .68))
bpy.ops.object.camera_add(location=(-114, -610, 165))
camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 232
camera.data.clip_end = 2000
aim(camera, (0, 0, 102))
scene.camera = camera
bpy.ops.mesh.primitive_plane_add(size=1000, location=(0, 0, -.6))
floor = bpy.context.object
floor.name = 'Contact shadow'
floor.is_shadow_catcher = True
scene.render.filepath = str(image)
bpy.ops.wm.save_as_mainfile(filepath=str(project), compress=True)
bpy.ops.render.render(write_still=True)
