"""Metres, local grain along U. One mesh per item keeps the batch exporter cheap."""
from math import pi, tau, sin, cos, atan2, exp, hypot
from functools import wraps
from pathlib import Path
import numpy as np

OAK='oak honey'
ASH='ash pale'
NUT='walnut smoked'
IV='lacquer ivory'
INK='steel graphite'
BR='brass satin'
SS='steel brushed'
WT='porcelain'
BL='black rubber'
GL='glass smoke'
ICE='glass clear'
MIR='silver mirror'
MAR='marble Carrara'
SAGE='lacquer thyme'
COT='linen cotton'
FLAX='linen flax'
SEA='linen petrol'
MOSS='linen eucalyptus'
RUST='linen cinnamon'
GOLD='linen ochre'
SKY='linen mist'
CREAM='boucle almond'
PALETTE={
    OAK:('c69864',.49), ASH:('ddb98e',.54), NUT:('78503a',.45), IV:('ebe8de',.44),
    INK:('333637',.39,.65), BR:('d2a364',.33,.84), SS:('b8babc',.31,.86),
    WT:('e9eae7',.30), BL:('252525',.72), GL:('22272b',.32,.19),
    ICE:('94c3c4',.30,.06,.14), MIR:('c3d1d4',.30,.91), MAR:('dfdbd3',.38),
    SAGE:('86958b',.49), COT:('eae6dc',.84), FLAX:('bba68c',.83), SEA:('406a70',.81),
    MOSS:('93a08b',.87), RUST:('b56348',.83), GOLD:('c3934d',.8), SKY:('99b2c3',.82),
    CREAM:('ded3ba',.9), 'linen slate':('565868',.8), 'linen rose':('c38b82',.88),
    'linen voile':('e7e3db',.86,0,.55), 'paper cord':('c99f6e',.85), 'leather':('955737',.51),
    'lacquer clay':('b86546',.49), 'lacquer blue':('627788',.48), 'lacquer ink':('33444b',.46),
    'glow opal':('ece8d9',.4), 'glow amber':('eeb05c',.4), 'glass edge':('678681',.3,.3,.54),
    'linen ink':('353f42',.86), 'stone putty':('d7d0bf',.45), 'steel pewter':('62666a',.33,.8)
}
S=(-1,1)
ZERO=(0,0,0)
def tile(m):
    if m in (OAK,ASH,NUT): return (1.28,.56)
    if m==MAR: return (1.5,1.5)
    if m.startswith(('linen','boucle','paper')): return (.23,.23)
    return (1,1)

def texture(bpy,m,rgb):
    if m==MAR:
        return bpy.data.images.load(str(Path(__file__).resolve().parents[3]/'web/public/finishes/marble-map.webp'),check_existing=True)
    rng=np.random.default_rng(382)
    wood=m in (OAK,ASH,NUT)
    w,h=(1024,512) if wood else (256,256)
    y,x=np.mgrid[:h,:w];x=x/w*tau;y=y/h*tau
    noise=rng.normal(size=(h,w))
    if wood:
        # A wandering quarter-sawn cut, pores and darker bands of latewood.
        t=y+.036*np.sin(x+2*y)+.014*np.cos(2*x-5*y)+.002*np.sin(5*x+11*y)
        t+=.028*np.exp(-7*(2-np.cos(x-2.1)-np.cos(2*y-2.8)))*np.sin(8*y)
        a=t*67+1.7*np.sin(9*t)+2.2*np.cos(5*t+np.sin(x))
        pores=rng.normal(size=(h,w))
        for k in (1,2,5,10):pores=(pores+np.roll(pores,k,1))*.5
        val=1+.045*np.sin(13*t)+.034*np.cos(23*t)+.08*np.sin(a)-.16*(.5+.5*np.sin(a+1))**9
        val+=.032*noise+.061*np.cos(201*t+np.cos(3*x))+.36*pores-.15*(np.sin(177*t+np.sin(x))>.88)
        val+=.065*np.sin(5*t+np.cos(x))+.046*np.cos(3*t)+.042*np.cos(16*t+.3*np.sin(x))
    else:
        twill=np.sin(76*x+.6*np.sin(5*y))*np.sin(76*y+.55*np.cos(4*x))
        val=1+.088*noise+.13*twill+.042*rng.normal(size=(1,w))+.05*rng.normal(size=(h,1))
        if m==CREAM: val+=.115*np.sin(35*x+np.sin(18*y))*np.sin(39*y+np.cos(16*x))
    rgba=np.ones((h,w,4),dtype='f')
    rgba[:,:,:3]=np.clip(val[:,:,None]*rgb,0,1)**(1/2.2)
    im=bpy.data.images.new(m,width=w,height=h,alpha=False)
    im.pixels.foreach_set(rgba.ravel());im.update();im.pack()
    return im

def finish(m):
    import bpy
    if m in bpy.data.materials:return bpy.data.materials[m]
    a=bpy.data.materials.new(m);a.use_nodes=True
    col,rough,*other=PALETTE[m];rgb=(np.array(tuple(bytes.fromhex(col)))/255)**2.2
    tree=a.node_tree;p=tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value=(*rgb,1);p['Roughness'].default_value=rough
    if other:p['Metallic'].default_value=other[0]
    if len(other)>1:
        p['Alpha'].default_value=other[1];a.surface_render_method='BLENDED'
    if tile(m)!=(1,1):
        node=tree.nodes.new('ShaderNodeTexImage');node.image=texture(bpy,m,rgb)
        tree.links.new(node.outputs['Color'],p['Base Color'])
    if m.startswith('glow'):
        p['Emission Color'].default_value=(*rgb,1);p['Emission Strength'].default_value=2.
    return a

def piece(fn):
    @wraps(fn)
    def make():
        parts.clear();fn()
        try:import bpy
        except ModuleNotFoundError:return parts.copy()
        v=[];f=[];uv=[];mi=[];mats={}
        for pts,faces,coords,mat in parts:
            k=len(v);v.extend(pts);f.extend(tuple(k+i for i in face) for face in faces)
            uv.extend(coords);mi.extend([mats.setdefault(mat,len(mats))]*len(faces))
        me=bpy.data.meshes.new(fn.__name__);me.from_pydata(v,[],f);me.update()
        for m in mats:me.materials.append(finish(m))
        me.polygons.foreach_set('material_index',np.array(mi,dtype='i'))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv',np.asarray(uv,dtype='f').ravel())
        me.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
        me.set_sharp_from_angle(angle=.83)
        bpy.context.collection.objects.link(bpy.data.objects.new(fn.__name__,me))
    return make

parts=[]
def rotmat(rot):
    a,b,c=rot;u,v,w=cos(a),cos(b),cos(c);s,t,r=sin(a),sin(b),sin(c)
    return np.array(((v*w,s*t*w-u*r,u*t*w+s*r),(v*r,s*t*r+u*w,u*t*r-s*w),(-t,s*v,u*v)))

def mesh(v,f,m,p=ZERO,rot=ZERO,grain=0,uv=None):
    v=np.asarray(v,float)
    o=len(parts);off=((o*.3713)%1,(o*.7239)%1)
    idx=np.array([i for face in f for i in face])
    if uv is None:
        # Each face gets a metric planar projection, including the end grain.
        tri=v[np.array([q[:3] for q in f])]
        normal=np.argmax(abs(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])),axis=1)
        axis=np.array([sorted([j for j in range(3) if j!=i],key=lambda j:j!=grain) for i in range(3)])
        uvs=np.take_along_axis(v[idx],axis[np.repeat(normal,[len(q) for q in f])],axis=1)
    else:uvs=np.array(uv)[idx]
    coords=uvs/tile(m)+off
    parts.append((v@rotmat(rot).T+p,f,coords,m))

def loop(w,d,r,n=4):
    r=min(w/2-.00001,d/2-.00001,max(.00001,r))
    return [(x*(w/2-r)+r*cos(a),y*(d/2-r)+r*sin(a))
            for k,(x,y) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1)))
            for a in (np.linspace(0,pi/2,n+1)+k*pi/2)]
def strip(n,rows,cap=True,wrap=False):
    f=[]
    for j in range(rows-1+wrap):
        a=j*n;b=((j+1)%rows)*n
        f.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
    if cap:f.extend((tuple(reversed(range(n))),tuple(range((rows-1)*n,rows*n))))
    return f

def loft(m,rings,p=ZERO,rot=ZERO,grain=0,cap=True,wrap=False,inward=False):
    faces=strip(len(rings[0]),len(rings),cap,wrap)
    if inward:faces=[q[::-1] for q in faces]
    mesh([v for ring in rings for v in ring],faces,m,p,rot,grain)
def profile(m,levels,p=ZERO,rot=ZERO,n=6,grain=0,**kw):
    rings=[]
    for z,w,d,r,*xy in levels:
        dx,dy=xy or (0,0)
        rings.append([(x+dx,y+dy,z) for x,y in loop(w,d,r,n)])
    loft(m,rings,p,rot,grain,**kw)
def box(m,p,size,b=.002,rot=ZERO,r=None,n=3,grain=None):
    w,d,h=size
    assert min(size)>0,size
    b=min(min(size)*.46,b);r=min(min(w,d)*.499,r or b+.0001)
    levels=[]
    for side in S:
        for j in range(4):
            t=(3-j if side<0 else j)*pi/6
            a=min(r*.97,b)*(1-cos(t))
            levels.append((side*(h/2-b+b*sin(t)),w-2*a,d-2*a,r-a))
    profile(m,levels,p,rot,n,int(np.argmax(size)) if grain is None else grain)
board=box

def lathe(m,p,levels,n=32,rot=ZERO,**kw):
    loft(m,[[(r*cos(tau*i/n),r*sin(tau*i/n),z) for i in range(n)] for z,r in levels],p,rot,**kw)
def disc(m,p,r,h,b=.0015,rot=ZERO,n=32):
    b=min(b,.44*h,.45*r)
    lathe(m,p,[(side*(h/2-b+b*sin(t)),r-b+b*cos(t)) for side in S
               for t in [(3-j if side<0 else j)*pi/6 for j in range(4)]],n,rot)

def tube(m,path,r,n=12,closed=False):
    path=np.array(path,float)
    delta=np.roll(path,-1,0)-np.roll(path,1,0)
    if not closed:delta[0]=path[1]-path[0];delta[-1]=path[-1]-path[-2]
    t=delta/np.linalg.norm(delta,axis=1)[:,None]
    axis=np.eye(3)[np.argmin(abs(t[0]))];rings=[];uv=[];dist=0
    a=np.arange(n)*tau/n
    for i,(c,u) in enumerate(zip(path,t)):
        if i:dist+=np.linalg.norm(c-path[i-1])
        axis=axis-u*(axis@u);axis/=np.linalg.norm(axis)
        rr=r if np.isscalar(r) else r[i]
        rings.extend(c+rr*(np.outer(np.cos(a),axis)+np.outer(np.sin(a),np.cross(u,axis))))
        uv.extend((dist,v*rr) for v in a)
    mesh(rings,strip(n,len(path),not closed,closed),m,uv=uv)
def rod(m,a,b,r,n=16,end=None):
    a,b=np.array(a),np.array(b);t=(b-a)/np.linalg.norm(b-a)
    s=end or r;e=min(.001,r*.24,s*.24,np.linalg.norm(b-a)*.2)
    tube(m,[a,a+e*t*.29,a+e*t,b-e*t,b-e*t*.29,b],[r-e,r-.29*e,r,s,s-.29*e,s-e],n)
def bez(points,n=16):
    a,b,c,d=np.array(points)
    return [(1-t)**3*a+3*t*(1-t)**2*b+3*t*t*(1-t)*c+t**3*d for t in np.linspace(0,1,n)]
def beam(m,a,b,w,d=None,bvl=.002):
    a,b=np.asarray(a),np.asarray(b);x,y,z=b-a
    box(m,(a+b)/2,(w,d or w,np.linalg.norm(b-a)),bvl,(0,atan2(hypot(x,y),z),atan2(y,x)),grain=2)

def pad(m,p,size,rot=ZERO,soft=.5,n=4,seam=True,seed=0):
    # Boxed upholstery with a rolled lip, compressed centre and puckering at the welt.
    w,d,h=size;rad=min(w*.24,d*.24,h*.42);rings=[]
    path=loop(w,d,rad,n)
    # Additional samples on the long edges keep the fill from looking rigid.
    rim=[]
    for i,pt in enumerate(path):
        rim.append(pt)
        if (i+1)%(n+1)==0:
            q=path[(i+1)%len(path)]
            rim.extend([(pt[0]*(1-t)+q[0]*t,pt[1]*(1-t)+q[1]*t) for t in np.linspace(0,1,2*n+1)[1:-1]])
    for k,z in [(.25,-.48),(.65,-.49),(.92,-.465),(.975,-.42),(1,-.3),(1.006,-.06),
                (1,.25),(.99,.36),(.977,.405),(.95,.43),(.87,.47),(.68,.505),(.44,.51),(.22,.49)]:
        ring=[]
        for x,y in rim:
            t=k*(1-.12*soft*(abs(z)*2)**4)
            u,v=x*2/w,y*2/d
            a=seed+u*16+v*19
            ripple=.45*sin(a)+.24*cos(2*a+3*v)+.32*sin(u*8-v*12)
            puff=1+soft*(.013*ripple-.035*(u*v)**4)
            dz=soft*(.035*ripple*k**4+.025*sin(a*.37)*k-.085*exp(-8*k*k)) if z>0 else 0
            ring.append((t*x*puff,t*y*puff,h*(z+dz)))
        rings.append(ring)
    loft(m,rings,p,rot)
    if seam:tube(m,np.array(rings[8])@rotmat(rot).T+p,min(h*.033,.0032),6,True)

def sheet(m,fn,nx,ny,thick=.006,hem=False,bands=None):
    # The reverse follows the same folds, offset normal to the cloth.
    v=np.array([[fn(i/nx,j/ny) for i in range(nx+1)] for j in range(ny+1)])
    normal=np.cross(np.gradient(v,axis=1),np.gradient(v,axis=0))
    normal/=np.linalg.norm(normal,axis=2)[:,:,None]
    a=nx+1;k=a*(ny+1);f=[(j*a+i,j*a+i+1,j*a+i+1+a,j*a+i+a) for j in range(ny) for i in range(nx)]
    border=list(range(nx))+[j*a+nx for j in range(ny)]+list(range(k-1,k-1-nx,-1))+[j*a for j in range(ny,0,-1)]
    faces=f+[tuple(i+k for i in reversed(q)) for q in f]
    faces.extend((j,i,i+k,j+k) for i,j in zip(border,border[1:]+border[:1]))
    points=v.reshape(-1,3)
    uv=np.stack((np.cumsum(np.linalg.norm(np.diff(v,axis=1,prepend=v[:,:1]),axis=2),axis=1),
                 np.cumsum(np.linalg.norm(np.diff(v,axis=0,prepend=v[:1]),axis=2),axis=0)),axis=2)
    verts=np.vstack((points,(v-normal*thick).reshape(-1,3)))
    coords=np.tile(uv.reshape(-1,2),(2,1))
    if bands is None:
        mesh(verts,faces,m,uv=coords)
    else:
        # Share seam vertices across the changes of weave without internal caps.
        for material in dict.fromkeys(bands):
            selected=[q for q in faces if bands[min(ny-1,min(i%k//a for i in q))]==material]
            mesh(verts,selected,material,uv=coords)
    if hem:tube(m,points[border],min(.003,thick*.45),6,True)
def pull(x,y,z,length=.148,m=BR,vertical=False,depth=.03):
    for s in S:
        dx,dz=(0,s*length*.4) if vertical else (s*length*.4,0)
        rod(m,(x+dx,y+.001,z+dz),(x+dx,y-depth,z+dz),.005,12)
    dx,dz=(0,length/2) if vertical else (length/2,0)
    rod(m,(x-dx,y-depth,z-dz),(x+dx,y-depth,z+dz),.0065,16)
def front(m,x,y,z,w,h,handle=BR,grain=0,cleat=True):
    board(m,(x,y+.01,z),(w-.003,.02,h-.003),.0016,grain=grain)
    # Backing cleats carry the face across the cabinet reveal.
    if cleat:
        box(m,(x,y+.024,z),(w-.013,.012,h-.029),.001,n=1,grain=grain)
    if handle:pull(x,y,z,min(.16,w*.46),handle)
def tap(x,y,z,tall=True,m=SS):
    h=.245 if tall else .113;reach=.194 if tall else .122
    lathe(m,(x,y,z),[(0,.028),(.004,.028),(.006,.023),(.009,.022),(.083,.022),(.086,.02),(.087,.015),(.096,.014)])
    if tall:
        path=[(x,y,z+.09)]+[(x,y-reach/2*(1-cos(t)),z+h+reach/2*sin(t)) for t in np.linspace(0,pi,17)]
        tube(m,path,.012,20)
    else: tube(m,bez([(x,y,z+.08),(x,y,z+.155),(x,y-reach,z+.14),(x,y-reach,z+h)]),.013,20)
    disc(m,(x,y-reach,z+h-.016),.015,.037,n=24)
    disc(BL,(x,y-reach,z+h-.035),.011,.003,n=20)
    rod(m,(x+.012,y,z+.057),(x+.043,y,z+.057),.016)
    rod(m,(x+.036,y,z+.061),(x+.036,y-.023,z+.124),.005)
