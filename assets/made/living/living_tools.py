"""Metre-scale mesh tools for the living collection. Geometry also runs without bpy."""
from math import sin, cos, pi, tau, sqrt, exp, hypot, copysign
from contextlib import contextmanager
from functools import wraps
from random import Random
import numpy as np

try:
    import bpy
except ImportError:
    bpy = None

V = np.asarray
Z = (0, 0, 1)
O = (0, 0, 0)
X = (1, 0, 0)
Y = (0, 1, 0)
both = (-1, 1)
rng = Random(43)
oak, walnut, brass, steel, ink, cream, glass = 'oak', 'walnut', 'brass', 'steel', 'graphite', 'porcelain', 'clear glass'
palette = {
    oak: ('c59260', .52, 0, 'wood'), walnut: ('744931', .47, 0, 'wood'),
    'ash': ('e3bd89', .57, 0, 'wood'), 'teak': ('a7663e', .56, 0, 'wood'),
    brass: ('dbac68', .32, .88), steel: ('bbc2c4', .33, .9),
    'bronze': ('8e6046', .4, .78), 'chrome': ('d5dadb', .3, .98),
    'mirror': ('eef3f5', .042, 1), glass: ('f6fffb', .065, 0, 'glass'),
    'water': ('d1f3f0', .09, 0, 'glass'), 'amber glass': ('bf722d', .13, 0, 'glass'),
    ink: ('292c2d', .41, .4), 'enamel': ('e5e2d8', .34, .1), cream: ('e7e3da', .31),
    'rubber': ('242324', .84), 'ivory': ('e7dcc2', .66), 'paper': ('ece6d7', .86),
    'sage': ('81978b', .45), 'clay': ('b85437', .65), 'sea': ('29545a', .39),
    'ochre': ('e0a041', .52), 'brick': ('a53e30', .46), 'slate': ('405576', .5),
    'glow opal': ('efe6cf', .38), 'glow LED': ('ecede5', .38), 'glow flame': ('ffb336', .4),
    'glow linen': ('ddc39d', .85, 0, 'weave'), 'glow paper': ('e8dbb9', .84, 0, 'fibre'),
    'vein': ('9caa59', .6), 'soil': ('453124', .95, 0, 'grain'), 'cork': ('bf8654', .94, 0, 'grain'),
    'speckled glaze': ('ded6bf', .35, 0, 'fibre'), 'linen': ('dfd4bf', .94, 0, 'weave'),
}
def tint(name, colour, rough=.55, style=None, metal=0):
    palette[name] = (colour, rough, metal, style)
    return name

def cloth(name, colour):
    return tint(name, colour, .9, 'weave')

def rgb(code):
    return V(list(bytes.fromhex(code)), float)/255

def picture(name, painter, n=512, rough=.83):
    paintings[name] = (painter, n)
    return tint(name, 'ffffff', rough, 'picture')

def paint(name):
    code, _, *args = palette[name]
    style = args[1] if len(args)>1 else None
    painter, n = paintings.get(name, (None, 256))
    y,x = (np.indices((n,n))+.5)/n
    rand = np.random.default_rng(129)
    noise = rand.normal(size=x.shape)
    if painter:
        base = painter(x,y)
        factor = 1 + noise*.038
    else:
        base = rgb(code)
        if style == 'wood':
            a = tau*(y*14+.19*np.sin(tau*x)+.09*np.sin(tau*(x*2+3*y)))
            factor = 1+.046*np.sin(a)+.024*np.sin(a*5)+.034*noise+.045*np.sin(tau*3*y)
        elif style == 'weave':
            a,b = x*tau*48, y*tau*56
            factor = 1+.09*np.cos(a)+.09*np.cos(b)+.13*np.sin(a/2)*np.sin(b/2)+.05*noise
        else:
            factor = 1+noise*(.14 if style=='grain' else .035)-.32*(noise>2.34)
    return np.clip(base*factor[:,:,None],0,1)

def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes.get('Principled BSDF')
    inputs = shader.inputs
    code,rough,*args = palette[name]
    metal = args[0] if args else 0
    style = args[1] if len(args)>1 else None
    inputs['Base Color'].default_value = (*rgb(code)**2.2,1)
    inputs['Roughness'].default_value = rough
    inputs['Metallic'].default_value = metal
    if name.startswith('glow'):
        inputs['Emission Color'].default_value = (1,.78,.5,1) if 'LED' not in name else (1,.94,.82,1)
        inputs['Emission Strength'].default_value = 3 if 'flame' in name else .38
    if style == 'glass':
        inputs['Transmission Weight'].default_value = 1
        inputs['IOR'].default_value = 1.333 if name=='water' else 1.47
    elif style:
        data = paint(name)
        n = len(data)
        im = bpy.data.images.new(name, n, n, alpha=False)
        im.pixels.foreach_set(np.dstack((data,np.ones((n,n)))).astype('f').ravel())
        im.update()
        im.pack()
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = im
        tree.links.new(tex.outputs['Color'], inputs['Base Color'])
    return m

def item(fn):
    @wraps(fn)
    def build():
        global verts, faces, slots, uv, paints, paintings, R, T, rng
        verts,faces,slots,uv,paints,paintings = [],[],[],[],{},{}
        R,T = np.eye(3), V(O)
        rng.seed(43)
        fn()
        floor = min(p[2] for p in verts)
        for p in verts:
            p[2] -= floor
        if not bpy:
            return V(verts),faces,slots,V(uv),paints
        mesh = bpy.data.meshes.new(fn.__name__)
        mesh.from_pydata(verts, [], faces)
        for key in paints:
            mesh.materials.append(material(key))
        mesh.polygons.foreach_set('material_index', V(slots,'i'))
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv',V(uv,'f').ravel())
        mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
        mesh.set_sharp_from_angle(angle=.89)
        mesh.update()
        obj = bpy.data.objects.new(fn.__name__,mesh)
        bpy.context.scene.collection.objects.link(obj)
    return build

def unit(p):
    return V(p)/np.linalg.norm(p)

def rot(a,axis=Z):
    x,y,z = unit(axis)
    k = V([[0,-z,y],[z,0,-x],[-y,x,0]])
    return np.eye(3)+sin(a)*k+(1-cos(a))*(k@k)

def basis(z):
    z = unit(z)
    x = unit(np.cross(Y if abs(z[1])<.92 else Z,z))
    return np.array([x,np.cross(z,x),z]).T

@contextmanager
def at(p=O, r=0):
    global R,T
    old = R,T
    T = R@V(p)+T
    R = R@(rot(r) if np.isscalar(r) else r)
    try:
        yield
    finally:
        R,T = old

@contextmanager
def rest(z=0):
    # Independently settle adjoining soft objects after rotation and deformation.
    start = len(verts)
    yield
    span = verts[start:]
    shift = z-min(v[2] for v in span)
    for v in span:
        v[2] += shift

def mesh(m, v, f, coords=None):
    index = paints.setdefault(m,len(paints))
    v = V(v,float)
    start = len(verts)
    verts.extend((v@R.T+T).tolist())
    # Oblique projection gives grain on all three faces of millwork.
    if coords is None:
        coords = v@V([[1,.08],[.27,.9],[.08,1.]])/(.54 if m in (oak,walnut,'ash','teak') else .16)
    for face in f:
        faces.append(tuple(start+i for i in face))
        slots.append(index)
        uv.extend(coords[i] for i in face)

def angles(n):
    return [tau*i/n for i in range(n)]

def grid(m, fn, nu, nv, loop=False, flip=False, scale=(1,1)):
    v,uvs,f = [],[],[]
    w = nu+1-int(loop)
    for j in range(nv+1):
        for i in range(w):
            u,t = i/nu,j/nv
            v.append(fn(u,t))
            uvs.append((u*scale[0],t*scale[1]))
            if j and i<nu:
                a,b = (j-1)*w+i,(j-1)*w+(i+1)%w
                q = (a,b,b+w,a+w)
                f.append(q[::-1] if flip else q)
    mesh(m,v,f,uvs)
    if loop:
        for j in range(nv):
            k = len(uv)-4*(nu*(nv-j-1)+1)
            for i in (1,2):
                uv[k+i] = (scale[0],uv[k+i][1])

def box(m,p,d,b=.002,r=0,seg=2):
    # Sample a Minkowski sum. Shared corner vertices keep the bevel continuous.
    a = V(d)*.5
    b = min(b,min(a)*.97)
    n = 2*seg+1
    v,f,idx = [],[],{}
    def point(t):
        if t not in idx:
            u = (V(t)-n*.5)
            h = np.sign(u)
            k = u-h*.5
            idx[t] = len(v)
            v.append((a-b)*h+b*unit(k))
        return idx[t]
    for axis in range(3):
        for edge in (0,n):
            for i in range(n):
                for j in range(n):
                    poly = [(edge,i,j),(edge,i+1,j),(edge,i+1,j+1),(edge,i,j+1)]
                    q = [point(t[-axis:]+t[:-axis]) for t in poly]
                    f.append(q if edge else q[::-1])
    with at(p,r):
        mesh(m,v,f)

def lathe(m,p,profile,n=40,axis=Z):
    v,f,coords,rows = [],[],[],[]
    length = 0
    for j,(rad,z) in enumerate(profile):
        if j:
            length += hypot(rad-profile[j-1][0],z-profile[j-1][1])
        row = []
        for i,a in enumerate(angles(n) if rad else [0]):
            row.append(len(v))
            v.append((rad*cos(a),rad*sin(a),z))
            coords.append((i/n,length/.16))
        rows.append(row)
    for low,hi in zip(rows,rows[1:]):
        for i in range(n):
            k = (i+1)%n
            q = ([low[i],low[k]] if len(low)>1 else low)+([hi[k],hi[i]] if len(hi)>1 else hi)
            if len(q)>2:
                f.append(q)
    with at(p,basis(axis)):
        mesh(m,v,f,coords)
    repeats = max(1,round(max(p[0] for p in profile)*tau/.16))
    k = len(uv)-sum(map(len,f))
    for face in f:
        seam = max(coords[i][0] for i in face)>.8
        for i in face:
            u,t = coords[i]
            uv[k] = ((1 if not u and seam else u)*repeats,t)
            k += 1

def cyl(m,p,r,h,b=.001,n=32,axis=Z):
    b = min(b,r*.45,h*.45)
    z = h/2
    pr = [(0,-z),(r-b,-z),(r-.29*b,-z+.29*b),(r,-z+b)]
    lathe(m,p,pr+[(x,-y) for x,y in pr[::-1]],n,axis)

def rod(m,a,b,r,n=12,bevel=.00065):
    a,b = V(a),V(b)
    cyl(m,(a+b)/2,r,np.linalg.norm(b-a),bevel,n,b-a)

def beam(m,a,b,w,d=None,bevel=.002):
    a,b = V(a),V(b)
    box(m,(a+b)/2,(w,d or w,np.linalg.norm(a-b)),bevel,basis(b-a),1)

def ball(m,p,d,n=20,r=0):
    a,b,c = (d,d,d) if np.isscalar(d) else d
    with at(p,r):
        global R
        R = R@np.diag([a,b,c])
        lathe(m,O,[(0,-1)]+[(sin(t),-cos(t)) for t in np.linspace(0,pi,max(5,n//2+1))[1:-1]]+[(0,1)],n)

def tube(m,points,r,n=8,closed=False):
    pts = V(points)
    v,f = [],[]
    for i,p in enumerate(pts):
        t = unit(pts[(i+1)%len(pts) if closed else min(i+1,len(pts)-1)]-pts[i-1 if closed else max(i-1,0)])
        x = basis(t)[:,0] if not i else unit(x-t*x.dot(t))
        y = np.cross(t,x)
        radius = r if np.isscalar(r) else r[i]
        for j,a in enumerate(angles(n)):
            v.append(p+radius*(x*cos(a)+y*sin(a)))
            if i or closed:
                u,k = i*n+j,i*n+(j+1)%n
                f.append(((u-n)% (n*len(pts)),(k-n)%(n*len(pts)),k,u))
    if not closed:
        f.extend((tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))))
    mesh(m,v,f)

def ring(m,p,r,s,n=40,k=8,axis=Z):
    with at(p,basis(axis)):
        tube(m,[(r*cos(a),r*sin(a),0) for a in angles(n)],s,k,True)

def bend(m,pts,r,n=8,steps=5):
    a = [V(pts[0])]+list(map(V,pts))+[V(pts[-1])]
    out = []
    for p,q,s,t in zip(a,a[1:],a[2:],a[3:]):
        out.extend(q+.5*u*(s-p+u*(2*p-5*q+4*s-t+u*(3*(q-s)+t-p))) for u in np.arange(steps)/steps)
    tube(m,out+[a[-1]],r,n)

def cushion(m,p,d,r=0,cord=None,tuft=0):
    w,l,h = V(d)/2
    def shape(a,t):
        x,y = [copysign(abs(v)**.44,v) for v in (cos(a),sin(a))]
        k = cos(t)**.59
        fold = sin(17*a+3*t)+.48*sin(27*a-4*t)
        z = copysign(abs(sin(t))**.75,t)*(1-.37*(x*y*k*k)**2)
        z += .045*fold*k**5 - tuft*exp(-7*k*k)*max(0,sin(t))
        return (w*x*k*(1+.009*fold*k),l*y*k*(1+.012*fold*k),h*z)
    with at(p,r):
        grid(m,lambda u,v:shape(u*tau,(v-.5)*3.139),48,22,True,scale=(8,3))
        for s in both:
            rim = [shape(a,s*1.5695) for a in angles(48)]
            mesh(m,rim,[list(range(48))[::s]])
        tube(cord or m,[shape(a,0) for a in angles(72)],min(.003,h*.06),6,True)

def folded(m,p,d,r=0,hem=None):
    w,l,h = V(d)/2
    def shape(u,t):
        a = u*tau
        y,z = [copysign(abs(s)**.56,s) for s in (cos(a),sin(a))]
        x = t*2-1
        return (w*x,l*y+.003*sin(x*7+z)+.002*cos(17*x),h*z*(1-.09*x*x)+.0025*sin(6*x+2*y)+.001*cos(17*x+5*y))
    with at(p,r):
        grid(m,shape,28,24,True,scale=(max(1,round(l*25)),w*12))
        for end in (0,1):
            v = [shape(a/28,end) for a in range(28)]
            mesh(m,v,[list(range(28))[::1 if end else -1]])
            tube(hem or m,v,.0018,6,True)

def woven(m,points,width):
    v,f = [],[]
    for p in points:
        i = len(v)
        v.extend([V(p)-V(width)/2,V(p)+V(width)/2])
        if i:
            f.append((i-2,i,i+1,i-1))
    mesh(m,v,f)

def leaf(m,a,b,width,curl=.02,twist=0,kind='point',steps=10):
    a,b = V(a),V(b)
    t = unit(b-a)
    side = rot(twist,t)@unit(np.cross(t,Z if abs(t[2])<.98 else Y))
    up = np.cross(side,t)
    def pos(u,v):
        q = 2*u-1
        s = max(.001,sin(pi*v))
        w = s**.7
        if kind=='fig':
            w = s**.46*(.86+.19*sin(3*pi*v))
        if kind=='heart':
            w = s**.58*(1.48-1.2*v)
        return a+(b-a)*v+side*q*width*w*(1+.045*sin(v*24+q*2))+up*(curl*s+width*w*(.24*abs(q)+q*.18*sin(v*6+twist)+.075*sin(v*23)*q*q))
    grid(m,pos,6,steps)
    tube('vein',[pos(.5,v) for v in np.linspace(0,1,steps+1)],np.linspace(width*.028,width*.005,steps+1),5)

def book(m,p,w,d,h,r=0):
    with at(p,r):
        box('paper',(0,.001,0),(w-.006,d-.007,h-.004),.001,seg=1)
        for s in both:
            box(m,(0,0,s*(h-.0025)/2),(w,d,.0025),.001,seg=1)
        box(m,(0,-d/2+.002,0),(w,.005,h-.001),.002,seg=1)
        for x in (-.38,.32,.36):
            box(brass,(x*w,-d/2-.00067,0),(.003,.0007,h*.73),.0003,seg=1)

def frame(m,p,w,h,b=.018,depth=.035):
    with at(p):
        for s in both:
            box(m,(0,0,s*(h-b)/2),(w,depth,b),.0014)
            box(m,(s*(w-b)/2,0,0),(b,depth,h-2*b),.0014)
        box('walnut',(0,depth*.28,0),(w-b,depth*.35,h-b),.001,seg=1)
