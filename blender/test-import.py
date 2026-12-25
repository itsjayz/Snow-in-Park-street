# Makes import test files from the reference rigs: plain round trip, T-pose + Mixamo names, and one with a joint missing.
import bpy, sys, math
from mathutils import Matrix
src, out, mode = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
print('BONES', [b.name for b in arm.data.bones], 'MESHES', [m.name for m in meshes])
if mode == 'tpose':
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    for n, s in (('armL', -1), ('armR', 1)):
        pb = arm.pose.bones[n]
        # Blender is Z up and the figure faces -Y: swing the hanging arm out about the Y axis
        h = pb.head.copy()
        pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(s * math.radians(90), 4, 'Y') @ Matrix.Translation(-h) @ pb.matrix
        bpy.context.view_layer.update()
    print('HAND L', tuple(arm.pose.bones['handL'].head), 'HAND R', tuple(arm.pose.bones['handR'].head))
    bpy.ops.object.mode_set(mode='OBJECT')
    for m in meshes:
        bpy.context.view_layer.objects.active = m
        for md in [x for x in m.modifiers if x.type == 'ARMATURE']:
            bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(); bpy.ops.object.mode_set(mode='OBJECT')
    for m in meshes:
        md = m.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    names = dict(hips='Hips', spine='Spine', chest='Spine2', neck='Neck', head='Head')
    for S, W in (('L', 'Left'), ('R', 'Right')):
        names.update({f'arm{S}': W+'Arm', f'fore{S}': W+'ForeArm', f'hand{S}': W+'Hand', f'leg{S}': W+'UpLeg', f'shin{S}': W+'Leg', f'foot{S}': W+'Foot'})
    for a, b in names.items(): arm.data.bones[a].name = 'mixamorig:' + b
if mode == 'broken':
    arm.data.bones['shinL'].name = 'knee_thing'
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB')
