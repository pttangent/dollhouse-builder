"""Dimensions in mm. Local front is -Y. One mesh keeps the per-object export pass cheap."""
from contextlib import contextmanager
from functools import wraps
from math import pi, sin, cos, sqrt, radians, atan2
import numpy as np

BLACK='ABS charcoal'
INK='rubber graphite'
DARK='anodized graphite'
WHITE='enamel porcelain'
MILK='ABS ivory'
STEEL='steel brushed'
AL='aluminium satin'
CHROME='steel polished'
GLASS='glass midnight'
BLUE='glow ice blue'
GREEN='glow mint'
AMBER='glow amber'
LIGHT='glow opal'
TEAL='enamel eucalyptus'
RED='enamel paprika'
GOLD='copper satin'
WOOD='walnut quarter cut'
MESH='knit slate'
SMOKE='glass smoked'
palette={
    BLACK:((.031,.035,.042),.35), INK:((.019,.021,.024),.72),
    DARK:((.105,.118,.131),.35,1), WHITE:((.79,.81,.82),.29),
    MILK:((.78,.753,.68),.38), STEEL:((.52,.54,.57),.37,1),
    AL:((.69,.71,.74),.29,1), CHROME:((.78,.79,.81),.2,1),
    GLASS:((.013,.021,.03),.2), BLUE:((.28,.77,1),.28,0,2),
    GREEN:((.12,.97,.65),.3,0,2), AMBER:((1,.29,.055),.3,0,1.8),
    LIGHT:((1,.89,.71),.36,0,1.65), TEAL:((.14,.35,.32),.26),
    RED:((.55,.049,.027),.24), GOLD:((.74,.398,.21),.28,1),
    WOOD:((.24,.102,.05),.46), MESH:((.044,.052,.068),.78),
    SMOKE:((.11,.16,.19),.2,0,0,.31),
    'pale oak':((.6,.38,.19),.51), 'ceramic sand':((.64,.54,.43),.31),
    'moulded pewter':((.21,.24,.28),.5), 'ABS mist':((.49,.55,.57),.41),
    'satin navy':((.034,.077,.127),.37), 'ABS coral':((.71,.138,.06),.4),
    'lens':((.034,.092,.119),.2,1), 'paper':((.82,.8,.74),.78),
    'glass clear':((.5,.68,.73),.2,0,0,.18), 'water':((.24,.59,.67),.2,0,0,.35), 'coffee':((.08,.026,.009),.4),
}
# The image buffer is sRGB. Give the exporter a packed image even on a headless machine.
def material(name):
    import bpy
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    tree=mat.node_tree
    p=tree.nodes.get('Principled BSDF')
    color,rough,metal,emission,alpha=props(name)
    for key,value in [('Base Color',(*color,1)),('Roughness',rough),('Metallic',metal),
                      ('Emission Color',(*color,1)),('Emission Strength',emission),('Alpha',alpha)]:
        p.inputs[key].default_value=value
    if alpha<1:
        mat.surface_render_method='BLENDED'
        mat.use_backface_culling=True
    if name in paints:
        rgb=paints[name]
        h,w=rgb.shape[:2]
        pic=bpy.data.images.new(name,width=w,height=h,alpha=False)
        rgba=np.ones((h,w,4),np.float32)
        rgba[:,:,:3]=np.clip(rgb,0,1)
        pic.pixels.foreach_set(rgba.ravel())
        pic.pack()
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.image=pic
        tree.links.new(tex.outputs[0],p.inputs['Base Color'])
        if emission:tree.links.new(tex.outputs[0],p.inputs['Emission Color'])
    return mat

def props(name):
    values=palette.get(name,((1,1,1),.22,0,.65))
    return values+(0,0,1)[len(values)-2:]

def publish(name):
    import bpy
    m=bpy.data.meshes.new(name)
    m.from_pydata((np.concatenate(verts)*.001).tolist(),[],faces)
    for key in slots:m.materials.append(material(key))
    m.polygons.foreach_set('material_index',np.array(indices,np.int32))
    m.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
    m.update()
    m.set_sharp_from_angle(angle=radians(53))
    if paints:
        uv=m.uv_layers.new(name='UVMap')
        ix=np.empty(len(m.loops),np.int32)
        m.loops.foreach_get('vertex_index',ix)
        uv.data.foreach_set('uv',np.asarray(np.concatenate(uvs)[ix],np.float32).ravel())
    ob=bpy.data.objects.new(name,m)
    bpy.context.collection.objects.link(ob)
    # Keep broad panels optically flat up to the first bevel.
    mod=ob.modifiers.new('Panel normals','WEIGHTED_NORMAL')
    mod.keep_sharp=True
    mod.weight=65
    mod.mode='FACE_AREA_WITH_ANGLE'

def product(fn):
    @wraps(fn)
    def assemble():
        global verts,faces,uvs,indices,slots,paints,basis,origin,offset
        verts,faces,uvs,indices,slots,paints=[],[],[],[],{},{}
        basis,origin,offset=np.eye(3),np.zeros(3),0
        fn()
        publish(fn.__name__)
    return assemble

@contextmanager
def frame(x=0,y=0,z=0,rx=0,ry=0,rz=0,matrix=None):
    global basis,origin
    old=basis,origin
    origin=origin+basis@[x,y,z]
    if matrix is None:
        for deg,k in [(rz,2),(ry,1),(rx,0)]:
            if not deg:continue
            a=radians(deg)
            rot=np.roll(np.roll([[1,0,0],[0,cos(a),-sin(a)],[0,sin(a),cos(a)]],k,0),k,1)
            basis=basis@rot
    else:basis=basis@matrix
    try:yield
    finally:basis,origin=old

def part(mat,v,f,uv=None):
    global offset
    v=np.asarray(v,float)
    verts.append(v@basis.T+origin)
    faces.extend(tuple(i+offset for i in face) for face in f)
    indices.extend([slots.setdefault(mat,len(slots))]*len(f))
    if uv is None:
        if mat in (WOOD,'pale oak'):
            pos=verts[-1]
            uv=np.column_stack(((pos[:,0]+pos[:,1])*.003,pos[:,2]*.0013+pos[:,1]*.0005))
        elif mat==MESH:uv=np.column_stack(((v[:,0]+v[:,1])*.018,v[:,2]*.018))
        else:uv=np.zeros((len(v),2))
    uvs.append(uv)
    offset+=len(v)
    if mat in (WOOD,'pale oak',MESH) and mat not in paints:
        y,x=np.mgrid[:512,:512]/512
        rng=np.random.default_rng(115)
        if mat==MESH:
            g=.8+.28*np.sin(x*32*pi+np.cos(y*32*pi))*.9+.35*np.cos(y*64*pi)+.1*rng.normal(size=x.shape)
        else:
            t=x+.007*np.sin(2*pi*y+3*np.sin(x*6*pi))+.002*np.cos(8*pi*y)
            g=1+.082*np.cos(62*pi*t)+.044*np.sin(174*pi*t)+.072*np.cos(10*pi*t)+.03*rng.normal(size=x.shape)
        paints[mat]=g[:,:,None]*np.power(palette[mat][0],1/2.2)

def skin(mat,rings,loop=False,caps=True):
    n=len(rings[0])
    end=n*(len(rings)-1)
    f=[]
    for i in range(len(rings) if loop else len(rings)-1):
        b=i*n
        c=(b+n)%(end+n)
        f.extend((b+j,b+(j+1)%n,c+(j+1)%n,c+j) for j in range(n))
    if caps and not loop:f.extend([tuple(reversed(range(n))),tuple(range(end,end+n))])
    part(mat,np.concatenate(rings),f)

def corners(w,d,r,n):
    r=max(.001,min(r,min(w,d)*.4999))
    return [(i*(w/2-r)+r*cos(a),j*(d/2-r)+r*sin(a))
            for k,(i,j) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)])
            for a in np.linspace(k*pi/2,(k+1)*pi/2,n+1)]

def box(mat,x,y,z,w,d,h,r=2,b=None,n=3):
    """Corner radius in plan and edge roll are independent on thin sheet goods."""
    r=min(r,w*.49,d*.49)
    b=min(r*.94,h*.47,4 if b is None else b)
    profile=[(-h/2,b),(-h/2+.293*b,.293*b),(-h/2+b,0),(h/2-b,0),
             (h/2-.293*b,.293*b),(h/2,b)] if b else [(-h/2,0),(h/2,0)]
    skin(mat,[[(x+i,y+j,z+k) for i,j in corners(w-2*t,d-2*t,r-t,n)] for k,t in profile])

def face(mat,x,y,z,w,h,d,r=2,b=None,n=3):
    with frame(x,y,z,90):box(mat,0,0,0,w,h,d,r,b,n)

def lathe(mat,x,y,z,profile,n=40,loop=False,caps=True):
    skin(mat,[[(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n),z+h) for i in range(n)] for r,h in profile],loop,caps)

def disc(mat,x,y,z,r,h,b=1,n=32):
    b=min(b,r*.4,h*.43)
    p=[(r-b,-h/2),(r-.29*b,-h/2+.29*b),(r,-h/2+b),(r,h/2-b),
       (r-.29*b,h/2-.29*b),(r-b,h/2)] if b else [(r,-h/2),(r,h/2)]
    lathe(mat,x,y,z,p,n)

def button(mat,x,y,z,r,h,b=1,n=32):
    with frame(x,y,z,90):disc(mat,0,0,0,r,h,b,n)

def ring(mat,x,y,z,r,t,n=48,m=8):
    lathe(mat,x,y,z,[(r+t*cos(a*2*pi/m),t*sin(a*2*pi/m)) for a in range(m)],n,True)

def rim(mat,x,y,z,r,t,n=48,m=8):
    with frame(x,y,z,90):ring(mat,0,0,0,r,t,n,m)

def loft(mat,x,y,rows,p=3,n=40):
    """Rows give height, full width and depth, then optional centre offsets."""
    def power(t):return np.sign(t)*abs(t)**(2/p)
    unit=[(power(cos(i*2*pi/n)),power(sin(i*2*pi/n))) for i in range(n)]
    rings=[]
    for h,w,d,*shift in rows:
        dx,dy=shift or (0,0)
        rings.append([(x+dx+a*w*.5,y+dy+b*d*.5,h) for a,b in unit])
    skin(mat,rings)

def cushion(mat,x,y,z,w,d,h,p=3,n=28):
    loft(mat,x,y,[(z+a*h,w*s,d*s) for a,s in [(-.5,.5),(-.44,.83),(-.26,.97),(0,1),(.27,.96),(.44,.77),(.5,.4)]],p,n)

def unit(v):return v/np.linalg.norm(v)

def tube(mat,points,r,n=12,rounding=0):
    """Quadratic fillets and parallel transport avoid twists through the bends."""
    pts=np.array(points,float)
    if rounding:
        q=[pts[0]]
        for a,b,c in zip(pts,pts[1:],pts[2:]):
            l=min(np.linalg.norm(a-b)*.49,np.linalg.norm(c-b)*.49,rounding)
            u,v=b+l*unit(a-b),b+l*unit(c-b)
            q.extend((1-t)**2*u+2*t*(1-t)*b+t*t*v for t in np.linspace(0,1,6))
        pts=np.array([*q,pts[-1]])
    rings=[]
    for i,v in enumerate(pts):
        t=unit(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)])
        if not i:a=np.eye(3)[np.argmin(abs(t))]
        a=unit(a-np.dot(a,t)*t)
        b=np.cross(t,a)
        rings.append([v+r*(cos(j*2*pi/n)*a+sin(j*2*pi/n)*b) for j in range(n)])
    skin(mat,rings)

def print_panel(mat,x,y,z,w,d,r=1,n=4):
    # Flat inserts, markings and grille perforations have no visible edge thickness.
    xy=corners(w,d,r,n)
    part(mat,[(x+i,y+j,z) for i,j in xy],[tuple(range(len(xy)))],[(i/w+.5,j/d+.5) for i,j in xy])

def mark(mat,x,y,z,w,h,r=1,n=3):
    with frame(x,y,z,90):print_panel(mat,0,0,0,w,h,r,n)

def picture(name,pixels,x,y,z,w,h,r=1):
    paints['screen '+name]=pixels
    mark('screen '+name,x,y,z,w,h,r,6)
