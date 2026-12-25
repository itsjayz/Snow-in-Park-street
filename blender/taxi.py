"""Yellow Kolkata taxi, original stylised model. Front faces +X. Run:
blender -b -P blender/taxi.py -- public/models/taxi.glb blender/taxi.blend"""
import bpy, sys, math
out_glb, out_blend = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, rgb, rough=.5, metal=0., emit=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*rgb, 1)
        b.inputs['Emission Strength'].default_value = emit
    return m
Y = mat('taxi_paint', (1.0, .55, .014), .32); BL = mat('taxi_stripe', (.006, .055, .38), .4)
G = mat('taxi_glass', (.028, .062, .115), .22, .26); K = mat('taxi_rubber', (.012, .012, .015), .9)
C = mat('taxi_chrome', (.72, .75, .8), .24, .65); S = mat('taxi_snow', (.86, .9, 1.), .9)
HL = mat('taxi_headlight', (1., .82, .5), .3, 0, 3.); TL = mat('taxi_taillight', (1., .05, .03), .3, 0, 2.)

def finish(o, m, bevel=0, sub=0):
    o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2
    if sub:
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    for p in o.data.polygons: p.use_smooth = True
    return o

def loft(name, rings, m, sub=2):
    """rings: list of (x, halfwidth_bottom, halfwidth_top, z_bottom, z_top)"""
    v, f = [], []
    n = 8
    for x, wb, wt, zb, zt in rings:
        h = zt - zb
        v += [(x, -wb*.86, zb), (x, -wb, zb+h*.22), (x, -(wb+wt)/2, zb+h*.68), (x, -wt*.78, zt),
              (x, wt*.78, zt), (x, (wb+wt)/2, zb+h*.68), (x, wb, zb+h*.22), (x, wb*.86, zb)]
    for r in range(len(rings)-1):
        for i in range(n):
            a = r*n+i; b = r*n+(i+1) % n
            f.append((a, b, b+n, a+n))
    f.append(tuple(range(n))[::-1]); f.append(tuple(range((len(rings)-1)*n, len(rings)*n)))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    return finish(o, m, sub=sub)

def box(loc, size, m, bevel=.02, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object
    o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, m, bevel)
def ball(loc, size, m, seg=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg//2, radius=1, location=loc); o = bpy.context.object
    o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return finish(o, m)
def cyl(loc, r, d, m, rot=(math.pi/2, 0, 0), bevel=.03, seg=24):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=loc, rotation=rot, vertices=seg)
    return finish(bpy.context.object, m, bevel)


from math import pi, sin, cos
from mathutils import Vector
def pipe(points,r,m,loop=False):
    curve=bpy.data.curves.new('Piping','CURVE')
    curve.dimensions='3D'
    curve.bevel_depth=r
    curve.bevel_resolution=0
    spline=curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for point,xyz in zip(spline.points,points):
        point.co=(*xyz,1)
    spline.use_cyclic_u=loop
    obj=bpy.data.objects.new('Trim',curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(m)
    return obj

def letters(text,location,rotation,size,m):
    font=bpy.data.curves.new('Lettering','FONT')
    font.body=text
    font.align_x='CENTER'
    font.align_y='CENTER'
    font.size=size
    font.resolution_u=3
    font.extrude=0
    obj=bpy.data.objects.new(text,font)
    bpy.context.collection.objects.link(obj)
    obj.location=location
    obj.rotation_euler=rotation
    font.materials.append(m)

def bake(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target='MESH')

# Continuous sills, separate wings and recessed wheel wells.
body=box((0,0,.672),(4.16,1.68,.725),Y,.22)
body.modifiers[0].segments=6
wings=[]
for s in (-1,1):
    for x in (-1.29,1.29):
        wing=box((x*1.055,s*.708,.653),(1.39,.394,.676),Y,.194)
        wing.modifiers[0].segments=6
        wings.append(wing)
for part in [body]+wings:
    bake(part)
    for x in (-1.29,1.29):
        if part!=body and part.location.x*x<0:continue
        cut=cyl((x,0,.32),.384,2.4,K,bevel=0,seg=40)
        boolean=part.modifiers.new('Wheel arch','BOOLEAN')
        boolean.operation='DIFFERENCE'
        boolean.object=cut
        bake(part)
        bpy.data.objects.remove(cut,do_unlink=True)
    edge=part.modifiers.new('Rolled edge','BEVEL')
    edge.width=.008
    edge.segments=2
    edge.harden_normals=True
    part.modifiers.new('Panel normals','WEIGHTED_NORMAL')
box((0,0,.405),(3.87,1.29,.31),K,.1)
loft('Bonnet',[(.7,.61,.57,.83,1.065),(1.08,.65,.59,.84,1.115),(1.72,.6,.52,.8,1.083),(2.055,.51,.43,.69,.998),(2.125,.4,.29,.64,.9)],Y)
loft('Boot',[(-2.12,.52,.43,.56,.85),(-1.91,.65,.5,.71,1.01),(-1.43,.69,.57,.8,1.08),(-1.12,.68,.58,.8,1.08)],Y)
# A rounded trapezoid greenhouse with glazing inset into the pillars.
def shell(name,profile,m,bevel):
    verts=[]
    for x,z,w in profile:
        verts.extend([(x,-w,z),(x,w,z)])
    n=len(verts)
    faces=[(j,j+1,(j+3)%n,(j+2)%n) for j in range(0,n,2)]
    faces.extend([tuple(range(0,n,2)),tuple(reversed(range(1,n,2)))])
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    finish(obj,m,bevel)
    obj.modifiers[0].segments=5
    obj.modifiers.new('Soft corners','WEIGHTED_NORMAL')
shell('Cabin',[(-1.47,.977,.774),(1.09,.977,.774),(.572,1.526,.658),(-.936,1.526,.658)],G,.095)
loft('Roof',[(-1.18,.6,.55,1.41,1.48),(-.96,.73,.64,1.46,1.607),(-.44,.76,.67,1.465,1.683),(.22,.75,.66,1.465,1.678),(.59,.69,.59,1.46,1.58),(.76,.58,.47,1.42,1.489)],Y)
for s in (-1,1):
    def side(x,z,offset=0):
        return (x,s*(.776-(z-.977)*.211+offset),z)
    for base,top,w in [(-1.333,-.921,.07),(-.231,-.213,.043),(.97,.542,.049)]:
        pipe([side(base,1.002,-.018),side(top,1.51,-.018)],w,Y)
    pipe([side(-1.06,1.025),side(-.79,1.462)],.013,K)
    pipe([side(-1.302,1.029),side(.963,1.029)],.019,C)
    pipe([side(-.99,1.475),side(.59,1.475)],.019,Y)
    # Bracket, mirror housing and reflective face
    pipe([(.75,s*.756,1.039),(.76,s*.895,1.096),(.76,s*.91,1.145)],.018,C)
    ball((.76,s*.915,1.15),(.049,.084,.066),C,14)
    ball((.733,s*.915,1.15),(.027,.076,.059),G,14)
    for x in (-1.29,1.29):
        cyl((x,s*.753,.332),.332,.238,K,bevel=.048,seg=32)
        cyl((x,s*.876,.332),.219,.022,C,bevel=.01,seg=32)
        cyl((x,s*.892,.332),.189,.02,K,bevel=.009)
        ball((x,s*.907,.332),(.14,.038,.14),C)
        for j in range(8):
            t=pi*j/4
            cyl((x+.168*cos(t),s*.904,.332+.168*sin(t)),.013,.008,C,bevel=0,seg=8)
        pipe([(x+.388*cos(i*pi/24),s*.89,.322+.388*sin(i*pi/24)) for i in range(25)],.012,Y)
    # Follow the bulge of each fender along the waist.
    for a in (-1,1):
        points=[(a*x,s*y,.806) for x,y in [(0,.841),(.65,.841),(.729,.868),(.8,.898),(.879,.906),(1.84,.906),(1.933,.89),(2,.85)]]
        for p,q in zip(points,points[1:]):
            mid=(Vector(p)+Vector(q))*.5
            d=Vector(q)-Vector(p)
            box(mid,(d.length+.004,.009,.081),BL,.003,(0,0,math.atan2(d.y,d.x)))
    pipe([(-.84,s*.836,.345),(.842,s*.836,.345)],.019,C)
    for x in [-.22,.575,-.58]:
        pipe([(x,s*.836,.37),(x,s*.843,.797),(x,s*.83,.898),(x,s*.784,1.013)],.005,K)
    for x,y in [(-.38,.847),(-.98,.884)]:
        box((x,s*y,.906),(.164,.036,.031),C,.014)
    # Metered taxi roundel
    cyl((.255,s*.852,.806),.086,.018,Y,bevel=.005)
    cyl((.255,s*.866,.806),.069,.013,BL,bevel=.004)
    letters('TAXI',(.255,s*.876,.806),(pi/2,0,pi if s>0 else 0),.044,Y)
    # Chrome-bezel headlights and rear lamps
    for x,r,d,m in [(2.015,.183,.16,Y),(2.092,.162,.072,C),(2.129,.139,.024,K)]:
        cyl((x,s*.617,.772),r,d,m,(0,pi/2,0),.012,32)
    ball((2.14,s*.617,.772),(.05,.128,.128),HL)
    cyl((2.09,s*.615,.547),.061,.051,C,(0,pi/2,0),.009)
    ball((2.117,s*.615,.547),(.026,.048,.048),Y,12)
    box((-2.057,s*.653,.706),(.11,.163,.318),C,.047)
    box((-2.095,s*.653,.731),(.064,.126,.218),TL,.031)
    box((-2.099,s*.653,.588),(.046,.119,.049),Y,.017)
# Arched grille and bumpers
ball((2.102,0,.693),(.08,.457,.233),C,32)
ball((2.133,0,.687),(.073,.438,.209),K,32)
for j in range(-3,4):
    z=.687+j*.049
    width=.427*math.sqrt(1-(j*.049/.209)**2)
    pipe([(2.144+.068*sqrt,y*width,z) for y,sqrt in [(k/8,math.sqrt(max(0,1-(k*width/8/.438)**2-(j*.049/.209)**2))) for k in range(-8,9)]],.012,C)
ball((2.117,0,.94),(.027,.066,.025),C,12)
for s in [-1,1]:
    box((2.134*s,0,.405),(.183,1.76,.119),C,.052)
    for y in [-.435,.435]:
        box((2.2*s,y,.445),(.113,.079,.222),C,.033)
        box((2.251*s,y,.445),(.03,.061,.168),K,.015)
    box((2.233*s,0,.419),(.033,.498,.131),K,.012)
    box((2.25*s,0,.419),(.012,.47,.114),Y,.005)
    letters('WB 04  1225',(2.259*s,0,.419),(pi/2,0,s*pi/2),.073,K)
    pipe([(.99,s*.14,1.108),(.93,s*.506,1.177)],.011,K)
box((-2.105,0,.752),(.048,.351,.041),C,.014)
# Low taxi crown and snowfall
box((.22,0,1.763),(.198,.554,.223),Y,.045)
for s in [-1,1]:
    letters('TAXI',(.32 if s>0 else .12,0,1.793),(pi/2,0,s*pi/2),.143,K)
loft('Powder',[(-1.063,.47,.28,1.51,1.57),(-.84,.652,.56,1.548,1.704),(-.5,.678,.58,1.581,1.746),(.13,.661,.51,1.58,1.738),(.44,.61,.48,1.551,1.673),(.664,.4,.32,1.508,1.565)],S)
ball((.212,0,1.872),(.101,.228,.03),S)
ball((1.386,.02,1.083),(.425,.484,.054),S)
ball((-1.557,.02,1.046),(.35,.529,.063),S)
for s in [-1,1]:
    for x in (-1.38,1.4):
        ball((x,.73*s,.989),(.353,.127,.042),S,14)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(__import__('os').path.abspath(out_blend)))
# join per material so the game draws eight meshes, not eighty
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')

for m in list(bpy.data.materials):
    obs = [o for o in bpy.data.objects if o.data.materials and o.data.materials[0] == m]
    if not obs: continue
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    bpy.context.object.name = m.name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if m in (K,C,Y,S):
        reduce=bpy.context.object.modifiers.new('Street detail','DECIMATE')
        reduce.ratio=.63 if m!=Y else .76
        bpy.ops.object.modifier_apply(modifier=reduce.name)
    if m==Y:
        normals=bpy.context.object.modifiers.new('Coachwork highlights','WEIGHTED_NORMAL')
        normals.weight=75
        normals.keep_sharp=True
        bpy.ops.object.modifier_apply(modifier=normals.name)
bpy.ops.export_scene.gltf(filepath=__import__('os').path.abspath(out_glb), export_format='GLB', export_yup=True)
print('TRIS', sum(len(p.vertices)-2 for o in bpy.data.objects for p in o.data.polygons))


