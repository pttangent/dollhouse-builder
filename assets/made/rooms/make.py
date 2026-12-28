"""CC0 objects for the house. Metres, front towards -Y."""
from math import cos, sin, pi, tau, tan
import bpy
from mathutils import Vector

X, Y, Z = Vector((1,0,0)), Vector((0,1,0)), Vector((0,0,1))
S = (-1, 1)


def finish(name, rgb, rough=.42, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = [((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(rgb)] + [1]
    p['Metallic'].default_value = metal
    p['Roughness'].default_value = rough
    return m


STEEL = finish('brushed stainless steel', 'c2c9ce', .28, .83)
ALLOY = finish('satin aluminium', 'acb6ba', .39, .62)
GRIP = finish('rubber marine blue', '245664', .61)
PAD = finish('rubber graphite', '343e44', .72)
MILK = finish('polymer warm white', 'f4f3ed', .34)


def mesh(m, verts, faces, caps=0):
    data = bpy.data.meshes.new(m.name)
    data.from_pydata(verts, [], faces)
    data.materials.append(m)
    for p in data.polygons:
        p.use_smooth = p.index >= caps
    data.update()
    o = bpy.data.objects.new(m.name, data)
    bpy.context.collection.objects.link(o)
    return o


def loft(m, rings, closed=False):
    n, k = len(rings[0]), len(rings)
    f = [] if closed else [list(reversed(range(n))), list(range(n*(k-1), n*k))]
    for i in range(k if closed else k-1):
        a, b = i*n, (i+1)%k*n
        for j in range(n):
            t = (j+1)%n
            f.append((a+j, a+t, b+t, b+j))
    return mesh(m, [v for ring in rings for v in ring], f, 0 if closed else 2)


def spindle(m, a, axis, profile, n=24):
    d = Vector(axis).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    circle = [u*cos(i*tau/n)+v*sin(i*tau/n) for i in range(n)]
    return loft(m, [[Vector(a)+d*h+p*r for p in circle] for h, r in profile])


def rod(m, a, b, r, edge=0, n=20):
    d = Vector(b)-Vector(a)
    h = d.length
    profile = [(0,r), (h,r)]
    if edge:
        e = min(edge, r*.9, h*.48)
        profile = [(0,r-e), (.3*e,r-.3*e), (e,r), (h-e,r), (h-.3*e,r-.3*e), (h,r-e)]
    return spindle(m, a, d, profile, n)


def bend(m, path, r, turn, n=16):
    # Round the bends in the centreline so the grip stays the same diameter.
    pts = [Vector(p) for p in path]
    frames = [(pts[0], (pts[1]-pts[0]).normalized())]
    for a,b,c in zip(pts, pts[1:], pts[2:]):
        u,v = (b-a).normalized(), (c-b).normalized()
        angle = u.angle(v)
        w = u.cross(v).normalized().cross(u)
        centre = b-u*turn*tan(angle/2)+w*turn
        for j in range(9):
            t = angle*j/8
            frames.append((centre+turn*(u*sin(t)-w*cos(t)), u*cos(t)+w*sin(t)))
    frames.append((pts[-1], (pts[-1]-pts[-2]).normalized()))
    side = frames[0][1].orthogonal().normalized()
    rings = []
    for p,d in frames:
        up = d.cross(side).normalized()
        side = up.cross(d)
        rings.append([p+r*(side*cos(t*tau/n)+up*sin(t*tau/n)) for t in range(n)])
    return loft(m, rings)


def grab_rail():
    for s in S:
        a = (s*.3, 0, .039)
        spindle(PAD, a, -Y, [(0,.038),(.003,.038),(.004,.037)], 40)
        spindle(STEEL, a, -Y, [(.003,.036),(.004,.037),(.011,.037),(.014,.035),
                               (.016,.031),(.016,.021),(.019,.018),(.023,.017)], 40)
    bend(STEEL, [(-.3,-.018,.039),(-.3,-.068,.039),(.3,-.068,.039),(.3,-.018,.039)], .016, .038, 24)
    rod(GRIP, (-.234,-.068,.039),(.234,-.068,.039), .018, .0018, 32)
    for s in S:
        for i in range(4):
            x = s*(.232-i*.008)
            rod(GRIP, (x-.0015,-.068,.039),(x+.0015,-.068,.039), .0188, .0007, 24)


def box(m, p, size, e=.002, radius=None, axis=Z, n=3):
    # Keep a generous plan radius even on thin moulded seats.
    u,v = (X,Y) if axis==Z else (Y,Z) if axis==X else (X,-Z)
    a,b,h = [s/2 for s in size]
    e = min(e, h*.97, a*.97, b*.97)
    r = min(radius or e*1.05, a*.99, b*.99)
    e = min(e, r*.99)
    rings = []
    for z,dr in [(-h,e),(-h+.3*e,.3*e),(-h+e,0),(h-e,0),(h-.3*e,.3*e),(h,e)]:
        ring = []
        for j,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for k in range(n+1):
                t = (j+k/n)*pi/2
                ring.append(Vector(p)+u*((a-r)*sx+(r-dr)*cos(t))+v*((b-r)*sy+(r-dr)*sin(t))+axis*z)
        rings.append(ring)
    return loft(m, rings)


def shower_seat():
    for s in S:
        x = s*.152
        box(GRIP,(x,-.003,.098),(.079,.196,.006),.002,.022,Y)
        box(STEEL,(x,-.013,.098),(.075,.192,.016),.004,.021,Y)
        for z in (.024,.168):
            rod(ALLOY,(x,-.021,z),(x,-.025,z),.008,.001)
        box(ALLOY,(x,-.042,.118),(.048,.065,.062),.008)
        rod(STEEL,(x,-.041,.047),(x,-.25,.153),.011)
        box(ALLOY,(x,-.024,.044),(.032,.043,.044),.005)
        box(STEEL,(x,-.226,.145),(.032,.35,.03),.005)
        rod(GRIP,(x-.032,-.058,.143),(x+.032,-.058,.143),.025,.003)
        rod(STEEL,(x-.035,-.058,.143),(x+.035,-.058,.143),.016,.002)
    for i in range(5):
        box(MILK,(0,-.093-.071*i,.177),(.45,.063,.034),.007,.024,n=5)
    box(GRIP,(0,-.370,.159),(.112,.062,.009),.003,.024)



def oval(m, p, profile, n=48, axis=Z):
    u,v = (X,Y) if axis==Z else (X,-Z)
    return loft(m, [[Vector(p)+u*a*cos(i*tau/n)+v*b*sin(i*tau/n)+axis*z
                     for i in range(n)] for a,b,z in profile], True)


def ferrule(x,y):
    spindle(PAD,(x,y,0),Z,[(0,.021),(.003,.023),(.009,.023),(.012,.021),
                          (.016,.021),(.036,.016),(.044,.016),(.045,.014)], 20)


def adjustable_leg(x,y,h):
    ferrule(x,y)
    rod(STEEL,(x,y,.04),(x,y,h),.011)
    for i in range(3):
        rod(PAD,(x,y-.010,.064+i*.023),(x,y-.0114,.064+i*.023),.0024,n=10)
    rod(GRIP,(x,y,h-.016),(x,y,h+.002),.0155,.002)


def toilet_frame():
    for s in S:
        x = s*.251
        for y in (-.197,.197):
            adjustable_leg(x,y,.144)
            rod(STEEL,(x,y-.012,.17),(x,y-.016,.17),.004,.001,12)
        bend(ALLOY,[(x,-.197,.136),(x,-.197,.692),(x,.197,.692),(x,.197,.136)],.013,.048)
        rod(GRIP,(x,-.149,.692),(x,.149,.692),.024,.006,24)
        rod(ALLOY,(x,-.197,.468),(x,.197,.468),.013)
        for y in (-.125,.125):
            box(MILK,(s*.203,y,.479),(.12,.055,.035),.008,.015)
            rod(GRIP,(x,y-.021,.468),(x,y+.021,.468),.018,.003)
    oval(MILK,(0,0,.475),[(.173,.207,0),(.184,.219,.007),(.19,.225,.027),
                           (.188,.221,.043),(.177,.21,.051),(.153,.181,.053),
                           (.127,.157,.045),(.115,.147,.035),(.113,.145,.008),(.12,.15,0)])



def walker():
    for s in S:
        x = s*.258
        adjustable_leg(x,-.227,.189)
        bend(ALLOY,[(x,-.227,.182),(x,-.153,.85),(x,.174,.85),(x,.206,.16)],.013,.074,20)
        rod(GRIP,(x,-.088,.85),(x,.092,.85),.021,.006)
        for y in (-.085,.089):
            rod(GRIP,(x,y-.005,.85),(x,y+.005,.85),.024,.002)
        rod(ALLOY,(x,-.201,.423),(x,.194,.423),.011)
        rod(STEEL,(x,.206,.183),(x,.206,.072),.011)
        rod(GRIP,(x,.206,.153),(x,.206,.183),.016,.002)
        # The axle sits outboard, leaving the space between the legs clear.
        a = Vector((x,.206,.072))
        rod(STEEL,a-s*X*.016,a+s*X*.058,.009,.002)
        spindle(PAD,a,s*X,[(.019,.065),(.021,.07),(.026,.072),(.042,.072),(.047,.07),(.049,.065)],32)
        for side,offset in ((-1,.019),(1,.049)):
            q = a+s*X*offset
            spindle(ALLOY,q,s*side*X,[(-.002,.056),(.001,.056),(.003,.052),(.003,.043),(.001,.038)])
            rod(GRIP,q,q+s*side*X*.006,.019,.003)
        for z in (.412,.689):
            y = .174+(.85-z)*.032/.69
            rod(GRIP,(x,y+.001,z-.023),(x,y-.001,z+.023),.018,.003)
            rod(STEEL,(x,y-.016,z),(x,y-.020,z),.006,.001,12)
    for z in (.412,.689):
        y = .174+(.85-z)*.032/.69
        bend(ALLOY,[(-.258,y,z),(-.178,y+.066,z),(.178,y+.066,z),(.258,y,z)],.013,.053)
    box(GRIP,(0,.247,.689),(.164,.036,.044),.009,.016)
    box(MILK,(0,.244,.714),(.096,.024,.009),.003,.01)



AMBER = finish('safety yellow powder coat', 'efb33d', .48)
TREAD = finish('textured charcoal rubber', '525e63', .85)


def plank(m, points, span, axis=X, bevel=.002):
    u,v = (Y,Z) if axis==X else (X,-Z)
    o = loft(m, [[u*a+v*b+axis*c for a,b in points] for c in span])
    for f in o.data.polygons:
        f.use_smooth = False
    mod = o.modifiers.new('edge', 'BEVEL')
    mod.width, mod.segments = bevel, 3
    return o


def threshold_ramp():
    plank(ALLOY,[(-.36,0),(.36,0),(.36,.060),(-.36,.003)],(-.451,.451),bevel=.001)
    def h(y):
        return .003+(y+.36)*.057/.72
    plank(TREAD,[(y,h(y)+z) for y,z in ((-.339,0),(.336,0),(.336,.003),(-.339,.003))],
          (-.426,.426),bevel=.0008)
    for i in range(30):
        y = -.324+i*.0222
        box(PAD,(0,y,h(y)+.0032),(.844,.008,.0034),.0014,.003,n=2)
    for s in S:
        span = sorted((s*.431,s*.451))
        plank(AMBER,[(-.352,.002),(.359,.055),(.359,.086),(-.278,.036),(-.352,.005)],span)
        for y in (-.276,.283):
            x,z = s*.404,h(y)+.003
            rod(ALLOY,(x,y,z-.001),(x,y,z+.001),.009,.0005)
            rod(PAD,(x,y,z),(x,y,z+.0011),.003,n=6)



BEECH = finish('beech clear lacquer', 'd9ab77', .41)
SAGE = finish('silicone sage', '84aca1', .58)
CLAY = finish('powder coat terracotta', 'bb6249')
IVORY = finish('enamel ivory', 'f6f2e8', .28)


def grain():
    # Shared grain runs along each piece, including the end faces of the boards.
    import numpy as np
    y,x = np.mgrid[0:128,0:256]
    a = y+.68*np.sin(x*tau/256+np.sin(y*tau/64))+.32*np.sin(x*tau/128+y*tau/32)
    rng = np.random.default_rng(44)
    f = .84+.035*np.sin(a*.54)+.021*np.cos(a*1.71)+.024*np.sin(a*.2)+rng.normal(0,.013,x.shape)
    rgba = np.ones((128,256,4),dtype=np.float32)
    rgba[:,:,:3] = f[:,:,None]*[1.04,.82,.59]
    image = bpy.data.images.new('beech',width=256,height=128,alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    nodes = BEECH.node_tree
    tex = nodes.nodes.new('ShaderNodeTexImage')
    tex.image = image
    nodes.links.new(tex.outputs['Color'],nodes.nodes['Principled BSDF'].inputs['Base Color'])
    for i,o in enumerate(bpy.context.scene.objects):
        if o.active_material != BEECH:
            continue
        d = o.data
        axis = max(range(3),key=lambda k:max(v.co[k] for v in d.vertices)-min(v.co[k] for v in d.vertices))
        uv = d.uv_layers.new(name='UVMap')
        for l in d.loops:
            p = d.vertices[l.vertex_index].co
            uv.data[l.index].uv = (p[axis]*1.8, (p[(axis+1)%3]+p[(axis+2)%3])*3.2+i*.157)


def high_chair():
    for s in S:
        for j in S:
            a,b = Vector((s*.251,j*.274,.01)),Vector((s*.135,j*.116,.566))
            rod(PAD,(a.x,a.y,0),(a.x,a.y,.02),.019,.003)
            spindle(BEECH,a,b-a,[(0,.016),(.025,.016),((b-a).length,.023)])
            rod(SAGE,a.lerp(b,.86),b,.024,.003)
        box(IVORY,(s*.16,-.032,.643),(.043,.235,.137),.013,.02)
    box(BEECH,(0,-.211,.33),(.406,.127,.022),.005,.025)
    box(IVORY,(0,.012,.563),(.372,.352,.063),.019,.086,n=6)
    box(SAGE,(0,.004,.602),(.292,.291,.03),.013,.056,n=5)
    # Wrap from the arms into a taller back with no seam in the shell.
    rings = []
    for j in range(37):
        t = pi*j/36
        h = .69+.214*sin(t)**1.4
        rings.append([(r*cos(t),.008+r*sin(t)*.95,z) for r,z in
                      ((.157,.566),(.185,.566),(.185,h-.009),(.181,h),(.162,h),(.157,h-.009))])
    loft(IVORY,rings[::-1])
    pad = []
    for j in range(25):
        t = pi*(.23+.54*j/24)
        h = .675+.204*sin(t)**1.4-.021*(j/12-1)**8
        pad.append([(r*cos(t),.008+r*sin(t)*.95,z) for r,z in
                    ((.158,.602),(.14,.602),(.134,h-.012),(.14,h),(.158,h))])
    loft(SAGE,pad)
    box(IVORY,(0,-.122,.661),(.041,.06,.132),.009)
    box(IVORY,(0,-.217,.717),(.444,.242,.035),.012,.077,n=7)
    box(SAGE,(0,-.217,.734),(.407,.209,.005),.002,.067,n=6)
    oval(IVORY,(.125,-.235,.736),[(.046,.046,0),(.045,.045,.006),(.041,.041,.006),(.04,.04,0)],32)
    grain()



COTTON = finish('cotton unbleached', 'eee5cf', .89)
MOSS = finish('paint eucalyptus', '638779', .52)
LINEN = finish('linen caramel', 'cd9661', .89)


def changing_table():
    for s in S:
        for j in S:
            box(BEECH,(s*.369,j*.354,.433),(.045,.046,.866),.005)
        box(IVORY,(s*.364,0,.302),(.023,.68,.33),.003)
        box(BEECH,(s*.381,0,.936),(.027,.787,.132),.006,.016)
    for z in (.125,.477,.851):
        box(BEECH,(0,0,z),(.757,.741,.026),.004)
    for z in (.216,.389):
        box(IVORY,(0,-.005,z),(.684,.686,.164),.004)
        box(MOSS,(0,-.362,z),(.681,.028,.164),.005)
        for s in S:
            rod(BEECH,(s*.069,-.395,z),(s*.069,-.375,z),.009,.002)
        rod(BEECH,(-.088,-.395,z),(.088,-.395,z),.011,.004)
    box(IVORY,(0,.347,.666),(.701,.022,.349),.005)
    # A stack of folded muslins and a handled storage bin share the open shelf.
    for i,m in enumerate((COTTON,LINEN,COTTON,SAGE)):
        z = .515+.05*i
        x = -.179+.009*sin(i*2)
        box(m,(x,-.111,z),(.278,.456,.051),.021,.032)
        box(m,(x,-.332,z+.012),(.255,.021,.018),.008)
    box(COTTON,(.159,-.102,.619),(.307,.481,.258),.018,.03)
    box(LINEN,(.159,-.102,.747),(.317,.491,.024),.005,.038)
    box(BEECH,(.159,-.349,.681),(.106,.016,.037),.006,.018,Y)
    box(IVORY,(0,0,.873),(.796,.789,.026),.005,.018)
    box(BEECH,(0,.379,.939),(.753,.028,.127),.005)
    box(SAGE,(0,-.011,.91),(.694,.721,.049),.017,.045,n=5)
    for s in S:
        box(SAGE,(s*.286,-.009,.941),(.121,.713,.097),.041,.056,n=6)
    box(COTTON,(0,-.013,.936),(.46,.69,.009),.004,.03)
    grain()



HONEY = finish('paint ochre', 'd8a24f', .49)


def climbing_arch():
    for s in S:
        rail = []
        for j in range(53):
            t = pi*j/52
            ring = []
            for a,b in ((.033,-.013),(.036,-.01),(.036,.01),(.033,.013),
                        (-.033,.013),(-.036,.01),(-.036,-.01),(-.033,-.013)):
                ring.append(((.479+a)*cos(t),s*.249+b,(.394+a)*sin(t)))
            rail.append(ring)
        loft(BEECH,rail)
    for j in range(1,14):
        t = j*pi/14
        x,z = .479*cos(t),.394*sin(t)
        m = (BEECH,CLAY,BEECH,HONEY,BEECH,SAGE,BEECH)[min(j,14-j)-1]
        rod(m,(x,-.242,z),(x,.242,z),.017,n=24)
        for s in S:
            rod(ALLOY,(x,s*.261,z),(x,s*.263,z),.006,.0007,12)
            rod(PAD,(x,s*.262,z),(x,s*.2632,z),.0025,n=6)
    grain()



GRAPHITE = finish('enamel graphite','263039',.24,.2)
GLASS = finish('smoked glass','1e3442',.115,.32)
PEARL = finish('enamel pearl white','e2e7e7',.24,.13)


def laundry_tower():
    light = finish('glow white indicator','c0eee8',.23)
    shader = light.node_tree.nodes.get('Principled BSDF').inputs
    shader['Emission Color'].default_value = (.4,.9,.82,1)
    shader['Emission Strength'].default_value = 1.8
    for s in S:
        for j in S:
            rod(PAD,(s*.251,j*.249,0),(s*.251,j*.249,.037),.027,.003,16)
    box(GRAPHITE,(0,0,.04),(.575,.569,.045),.005)
    box(PEARL,(0,.008,.914),(.605,.578,1.736),.009)
    for h in (.453,1.379):
        box(IVORY,(0,-.291,h),(.601,.802,.034),.005,.009,Y)
        a = (0,-.306,h-.004)
        spindle(GRAPHITE,a,-Y,[(0,.248),(.009,.25),(.021,.249),(.031,.243),
                                  (.034,.227),(.03,.19),(.02,.179)],64)
        spindle(STEEL,a,-Y,[(.021,.249),(.023,.25),(.029,.247),(.032,.243),
                              (.032,.239),(.03,.237)],64)
        spindle(GRAPHITE,a,-Y,[(.029,.236),(.034,.235),(.036,.231),(.036,.195),
                                  (.034,.19),(.031,.188)],64)
        spindle(ALLOY,a,-Y,[(.031,.191),(.034,.19),(.034,.186),(.033,.182)],64)
        spindle(GLASS,a,-Y,[(.031,.185),(.034,.178),(.038,.164),(.043,.135),(.047,.081),(.048,.029)],64)
        box(GRAPHITE,(.224,-.338,h),(.031,.108,.013),.005,.015,Y)
    box(GRAPHITE,(0,-.294,.915),(.603,.119,.04),.004,.008,Y)
    for s in S:
        a = (s*.225,-.313,.915)
        spindle(STEEL,a,-Y,[(0,.039),(.019,.039),(.022,.037),(.022,.035)],32)
        rod(GRAPHITE,(s*.225,-.334,.915),(s*.225,-.337,.915),.034,.001,32)
        box(light,(s*.225,-.338,.94),(.003,.002,.011),.0006)
        for j in range(4):
            x = s*(.065+.031*j)
            box(light if j==2 else ALLOY,(x,-.315,.923),(.017,.002,.004),.0005,n=1)
            box(ALLOY,(x,-.315,.901),(.011,.002,.003),.0005,n=1)
    box(GLASS,(0,-.315,.915),(.085,.052,.004),.001,.005,Y)
    box(PEARL,(-.168,-.311,.792),(.225,.081,.012),.003,.004,Y)
    box(ALLOY,(-.168,-.318,.774),(.161,.014,.004),.001,.006,Y)
    box(PEARL,(.192,-.31,.129),(.147,.117,.008),.002,.018,Y)
    for j in range(5):
        box(ALLOY,(-.137,-.309,.1+j*.011),(.237,.003,.004),.001,n=1)
    box(IVORY,(0,.002,1.791),(.608,.61,.022),.005)



BRASS = finish('brass satin','bd904d',.32,.78)
WOOL = finish('wool cinnamon','bb5b37',.91)


def scarf():
    path = [(-pi/2,j/20) for j in range(20,0,-1)]
    path += [(-pi/2+pi*j/12,0) for j in range(13)]
    path += [(pi/2,j/20) for j in range(1,21)]
    rings = []
    for t,f in path:
        y = .105+.029*sin(t)-.024*f*f
        z = 1.421+.029*cos(t)-(.707 if t<0 else .58)*f
        x = -.36+.042*f*sin(t)
        ring = []
        for sign in S[::-1]:
            for i in range(-6,7):
                u = sign*i/6
                d = .002*sign+(.004+.005*f)*sin(8*u+f*2)
                ring.append((x+(.029+.049*f**.4)*u,y+d*sin(t),z+d*cos(t)+f*f*.022*u))
        rings.append(ring)
    loft(WOOL,rings)
    for end in (rings[0],rings[-1]):
        for p in end[:13]:
            rod(WOOL,p,Vector(p)-Z*.031,.0019,n=6)


def coat_wall():
    box(MOSS,(0,.012,.051),(1.088,.404,.102),.004)
    box(BEECH,(0,-.009,.108),(1.146,.442,.031),.004)
    box(BEECH,(0,-.006,.41),(1.158,.45,.035),.005)
    box(LINEN,(0,-.026,.462),(1.048,.387,.073),.033,.055,n=5)
    for i in range(13):
        box(BEECH,((i-6)*.084,.203,1.01),(.083,.02,1.82),.003)
    for s in S:
        box(MOSS,(s*.555,-.004,.255),(.028,.438,.279),.003)
        box(MOSS,(s*.555,.044,1.176),(.028,.34,1.497),.004)
        box(BEECH,(s*.27,-.008,.248),(.532,.397,.25),.003)
        box(MOSS,(s*.27,-.216,.255),(.531,.024,.255),.005)
        box(BRASS,(s*.27,-.235,.324),(.126,.021,.014),.003)
    for z in (1.663,1.936):
        box(MOSS,(0,.034,z),(1.16,.364,.032),.004)
    box(MOSS,(0,.039,1.8),(.024,.346,.252),.003)
    for i in range(4):
        x = (i-1.5)*.24
        rod(BRASS,(x,.18,1.44),(x,.195,1.44),.03,.003,24)
        rod(BRASS,(x,.181,1.44),(x,.053,1.44),.009)
        rod(BRASS,(x,.068,1.44),(x,.054,1.44),.024,.004,24)
    for s in S:
        box(COTTON,(s*.27,.027,1.775),(.428,.301,.192),.017,.036)
        box(LINEN,(s*.27,.027,1.863),(.431,.304,.024),.005,.035)
        box(BEECH,(s*.27,-.13,1.782),(.116,.038,.016),.006,.017,Y)
    scarf()
    grain()



CANVAS = finish('canvas petrol blue','255968',.78)
FRAME = finish('aluminium marine blue','286078',.32,.45)


def hoop(m, p, r, w, n):
    loft(m,[[p+X*(w*sin(j*tau/8))+(Y*cos(t*tau/n)+Z*sin(t*tau/n))*(r+w*cos(j*tau/8))
             for t in range(n)] for j in range(8)],True)


def wheelchair():
    box(PAD,(0,.022,.455),(.434,.443,.04),.011,.026)
    box(CANVAS,(0,.022,.488),(.434,.433,.049),.019,.056,n=4)
    box(CANVAS,(0,.237,.674),(.451,.373,.047),.018,.047,Y,n=5)
    for s in S:
        x = s*.223
        a = Vector((s*.283,.164,.307))
        hoop(PAD,a,.291,.016,56)
        hoop(ALLOY,a,.273,.009,56)
        hoop(STEEL,a+s*.041*X,.255,.009,56)
        rod(STEEL,(x,.164,.307),a+s*.032*X,.013,n=16)
        rod(GRAPHITE,a-s*.025*X,a+s*.025*X,.034,.004,n=20)
        for i in range(20):
            t = i*tau/20
            v = Y*cos(t)+Z*sin(t)
            rod(ALLOY,a+(-1)**i*.018*X+.024*v,a+.273*v,.0018,n=6)
            if i%4==0:
                rod(ALLOY,a+.273*v,a+s*.041*X+.255*v,.005,n=8)
        bend(FRAME,[(x,-.334,.222),(x,.164,.222),(x,.164,.448)],.016,.061)
        bend(FRAME,[(x,-.35,.235),(x,-.17,.45),(x,.237,.45),
                    (x,.237,.912),(x,.438,.912)],.014,.051)
        rod(PAD,(x,.303,.912),(x,.434,.912),.019,.003,n=16)
        rod(FRAME,(x,-.20,.224),(x,-.187,.448),.014)
        bend(ALLOY,[(x,-.139,.449),(x,-.139,.675),(x,.234,.675)],.012,.039)
        box(PAD,(x,.026,.682),(.048,.321,.039),.011,.023)
        box(GRAPHITE,(s*.23,.045,.58),(.012,.38,.175),.004,.005)
        # Offset the swivel forks behind the pivots.
        c = Vector((x,-.283,.079))
        rod(FRAME,(x,-.328,.18),(x,-.328,.272),.021,.003,16)
        hoop(PAD,c,.063,.016,24)
        rod(ALLOY,c-X*.013,c+X*.013,.054,.004,n=20)
        rod(GRAPHITE,c-X*.033,c+X*.033,.014,.002,12)
        for k in S:
            rod(STEEL,c+X*(k*.023),(x+k*.016,-.328,.2),.008,n=10)
        bend(ALLOY,[(x,-.216,.386),(x,-.41,.386),(x,-.469,.121)],.011,.042)
        rod(FRAME,(x,-.469,.12),(s*.12,-.469,.12),.011)
        box(PAD,(s*.123,-.469,.136),(.197,.166,.023),.006,.024)
        for i in range(4):
            box(GRAPHITE,(s*.123,-.42-i*.032,.148),(.167,.007,.004),.001,n=1)
        rod(FRAME,(x,-.119,.22),(-x,-.119,.446),.012,n=12)



TILE = finish('glazed celadon tile','a8c6c1',.26)
GROUT = finish('grout chalk','eeeee6',.87)


def roll_in_shower():
    box(GROUT,(0,-.011,1.08),(1.44,2.16,.022),.002,.006,Y)
    for i in range(4):
        for j in range(6):
            box(TILE,((i-1.5)*.36,-.025,(j+.5)*.36),(.357,.357,.008),.001,.004,Y,n=1)
    for build,z in ((shower_seat,.27),(grab_rail,.814)):
        before = set(bpy.context.scene.objects)
        build()
        for o in set(bpy.context.scene.objects)-before:
            o.location += Vector((-.355,-.029,z))
    for z in (.956,1.884):
        rod(STEEL,(.473,-.028,z),(.473,-.104,z),.022,.003)
    rod(STEEL,(.473,-.089,.917),(.473,-.089,1.917),.013,.003)
    rod(GRIP,(.473,-.089,1.596),(.473,-.089,1.656),.022,.003)
    rod(STEEL,(.473,-.089,1.626),(.386,-.153,1.626),.015)
    rod(GRIP,(.386,-.153,1.604),(.386,-.153,1.651),.023,.006)
    axis = Vector((0,-.33,.944))
    a = Vector((.386,-.125,1.544))
    b = a+axis*.244
    rod(STEEL,a,b,.015,.003)
    d = Vector((0,-.82,-.572))
    spindle(STEEL,b,d,[(-.018,.02),(-.01,.046),(.002,.063),(.014,.065),(.018,.063)],36)
    rod(MILK,b+d*.016,b+d*.021,.059,.002,36)
    for i in range(12):
        t = i*tau/12
        q = b+d*.021+.042*(X*cos(t)+d.cross(X)*sin(t))
        rod(GRIP,q,q+.001*d,.002,n=8)
    for x in (.054,.204):
        rod(STEEL,(x,-.028,1.037),(x,-.119,1.037),.015)
        rod(STEEL,(x,-.028,1.037),(x,-.04,1.037),.033,.003)
    rod(STEEL,(-.017,-.119,1.037),(.275,-.119,1.037),.024,.003)
    for x in (-.013,.271):
        rod(GRIP,(x-.026,-.119,1.037),(x+.026,-.119,1.037),.026,.003)
    rod(STEEL,(.129,-.119,.984),(.129,-.119,1.028),.015,.002)
    bend(ALLOY,[(.129,-.119,.993),(.129,-.17,.462),(.386,-.17,.462),a],.008,.12,12)



CHINA = finish('vitreous china','f6f7f4',.16)
SEAM = finish('grey silicone','87969a',.63)


def wall_toilet():
    def shell(m,profile):
        rings = []
        for z,w,back,r in profile:
            ring = [(w*cos(i*pi/28),-.262+w*1.48*sin(i*pi/28),z) for i in range(28,57)]
            for j in range(2):
                for i in range(8):
                    t = (j+i/7)*pi/2
                    ring.append(((1-2*j)*(w-r)+r*cos(t),back-r+r*sin(t),z))
            rings.append(ring)
        loft(m,rings)
    shell(CHINA,[(0,.093,0,.017),(.01,.115,0,.017),(.04,.134,0,.019),
                 (.15,.15,0,.021),(.188,.171,0,.022),(.216,.182,0,.023),
                 (.286,.183,0,.023),(.298,.18,0,.021),(.302,.175,0,.019)])
    shell(SEAM,[(.302,.165,-.059,.046),(.309,.166,-.059,.046)])
    shell(MILK,[(.308,.174,-.052,.056),(.311,.179,-.052,.056),(.328,.179,-.052,.056),
                (.331,.176,-.052,.056)])
    shell(IVORY,[(.331,.179,-.044,.057),(.334,.183,-.044,.057),(.345,.183,-.044,.057),
                 (.352,.177,-.044,.057),(.355,.149,-.064,.057)])
    for s in S:
        rod(STEEL,(s*.089,-.045,.3),(s*.089,-.045,.337),.016,.002)
    box(STEEL,(0,-.006,.894),(.246,.159,.012),.003,.014,Y)
    for x,r in ((-.045,.046),(.048,.034)):
        rod(PAD,(x,-.011,.894),(x,-.014,.894),r,.0007,36)
        rod(ALLOY,(x,-.013,.894),(x,-.017,.894),r-.002,.001,36)



def double_basin():
    box(MOSS,(0,-.257,.202),(1.396,.514,.404),.008,.014)
    box(IVORY,(0,-.281,.421),(1.43,.562,.037),.004,.017)
    for s in S:
        x = s*.349
        for z in (.103,.302):
            box(BEECH,(x,-.526,z),(.687,.192,.028),.004,.008,Y)
            for k in S:
                rod(BRASS,(x+k*.087,-.539,z+.037),(x+k*.087,-.561,z+.037),.006,n=12)
            rod(BRASS,(x-.104,-.561,z+.037),(x+.104,-.561,z+.037),.008,.002,16)
        # The inner wall returns down to the drain, leaving an open bowl.
        a = (x,-.32,.439)
        spindle(CHINA,a,Z,[(0,.122),(.005,.134),(.018,.155),(.053,.186),
                            (.102,.202),(.126,.204),(.13,.202),(.131,.195),(.127,.192),
                            (.105,.19),(.064,.176),(.034,.144),(.026,.109),(.018,.024)],56)
        rod(STEEL,(x,-.32,.455),(x,-.32,.461),.024,.001,32)
        rod(GRAPHITE,(x,-.32,.46),(x,-.32,.464),.02,.001)
        rod(BRASS,(x,-.32,.463),(x,-.32,.466),.018,.001)
        rod(BRASS,(x,-.069,.436),(x,-.069,.451),.032,.004)
        rod(BRASS,(x,-.069,.449),(x,-.069,.69),.021,.003)
        bend(BRASS,[(x,-.069,.644),(x,-.256,.644),(x,-.256,.616)],.013,.019)
        rod(ALLOY,(x,-.256,.609),(x,-.256,.622),.011,.002)
        rod(BRASS,(x,-.069,.69),(x,-.069,.708),.018,.002)
        rod(BRASS,(x,-.075,.703),(x,-.152,.703),.006,.002)
    grain()



def toy_organizer():
    from mathutils import Matrix
    for s in S:
        plank(BEECH,[(-.26,0),(.217,0),(.217,.773),(.19,.806),(-.102,.806),
                     (-.139,.778),(-.203,.388)],sorted((s*.45,s*.477)),bevel=.009)
    rotation = Matrix.Rotation(.25,4,'X')
    for i,colours in enumerate(((CLAY,IVORY,SAGE),(HONEY,SAGE),(SAGE,HONEY,IVORY))):
        centre = Vector((0,-.045+.055*i,.094+.251*i))
        for j in S:
            pos = centre+rotation@Vector((0,j*.086,-.012))
            rod(ALLOY,pos-X*.459,pos+X*.459,.013,n=12)
            for s in S:
                rod(BRASS,pos+X*(s*.476),pos+X*(s*.479),.008,.001,n=12)
        pitch = .884/len(colours)
        for k,m in enumerate(colours):
            x = (k-(len(colours)-1)/2)*pitch
            rings = []
            for z,add in ((0,-.027),(.008,-.021),(.144,-.005),(.147,0),(.16,0),
                          (.164,-.005),(.164,-.012),(.018,-.03),(.012,-.037)):
                ring = []
                for j,(a,b) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                    for t in range(4):
                        u = pi/2*(j+t/3)
                        ring.append((x+a*(pitch*.5-.037+add)+.03*cos(u),
                                     b*(.121+add)+.03*sin(u),z))
                rings.append(ring)
            loft(m, [[centre+rotation@Vector(p) for p in ring] for ring in rings])
            if i==2 and k==0:
                for dx,dy,mat in ((-.048,-.049,HONEY),(.048,.049,CLAY)):
                    p = centre+rotation@Vector((x+dx,dy,.077))
                    spindle(mat,p,Z,[(.065*sin(t*pi/12.1),.065*cos(t*pi/12.1))
                                    for t in range(-6,7)],18)
