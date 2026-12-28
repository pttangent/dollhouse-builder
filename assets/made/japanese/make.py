"""Japanese interiors. Original CC0 models, dimensions in metres."""
from made.furniture.joinery import *


INDIGO = 'linen indigo'
RUSH = 'woven rush'
WAVE = 'indigo wave cotton'
IRON = 'iron blackened'
PALETTE.update({INDIGO: ('304666', .86), RUSH: ('c8b67e', .9),
                'paper washi': ('f4edd8', .86), WAVE: ('375477', .86), IRON: ('393239', .43, .52)})


def _print(name, pattern, pixels=256):
    # Pack the repeat so a single UV set works in both versions of the model.
    try:
        import bpy
    except ModuleNotFoundError:
        return
    mat = finish(name)
    y, x = np.mgrid[:pixels, :pixels] / pixels
    rgba = np.ones((pixels, pixels, 4), dtype='f')
    noise = np.random.default_rng(71).normal(0, .025, x.shape)
    rgba[:, :, :3] = np.clip(pattern(x, y) / 255 + noise[:, :, None], 0, 1)
    im = bpy.data.images.new(name, width=pixels, height=pixels, alpha=False)
    im.pixels.foreach_set(rgba.ravel())
    im.update()
    im.pack()
    tree = mat.node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = im
    tree.links.new(node.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])


def _waves(x, y):
    # The next row covers the lower half of each concentric fan.
    x, y = x * 8, y * 8
    ink = np.zeros_like(x)
    for row in (0, 1):
        v = y % 1 - row * .5
        u = (x + (np.floor(y) + row) * .5) % 2 - 1
        r = np.hypot(u, v)
        stroke = np.clip(1.45 - abs((r * 4.5) % 1 - .5) * 5, 0, 1)
        ink = np.where((r < 1) & (v >= 0), stroke, ink)
    return [44, 66, 94] + ink[:, :, None] * [135, 121, 99]


@piece
def tatami():
    def weave(x, y):
        reed = np.sin(tau * y * 167 + .23 * np.sin(tau * x * 8))
        knot = np.cos(tau * x * 8 + np.sin(tau * y * 83) * .4)
        value = 1 + .066 * reed + .044 * knot - .12 * (knot > .89)
        return value[:, :, None] * [201, 189, 136]
    _print(RUSH, weave, 768)
    box(RUSH, (0, 0, .012), (.898, 1.8, .024), .003, grain=0)
    for s in S:
        box(INDIGO, (s * .43, 0, .013), (.04, 1.8, .026), .002)
        for x in (.416, .424, .436, .444):
            box(FLAX, (s * x, 0, .0259), (.0015, 1.796, .0006), .0002, n=1)


def _cushion(w, d, h, y, z, cloth, trim):
    def pillow(u, v):
        a, b = 2*u-1, 2*v-1
        r = a*a + b*b
        t = max(0, (1-a*a)*(1-b*b)) ** .44
        fold = .032 * (a**6 * sin(35*b+4*a) + b**6 * sin(27*a-3*b))
        return (.5*w*a*(.94+.06*b*b), y+.5*d*b*(.94+.06*a*a),
                z+h*(.48+.52*t-.235*exp(-64*r)+fold))
    n = 22
    v = [pillow(i/n, j/n) for j in range(n+1) for i in range(n+1)]
    m = n+1
    f = [(a, a+1, a+1+m, a+m) for a in range(n*m) if a%m != n]
    k = len(v)
    rim = [*range(n), *range(n, k-1, m), *range(k-1, k-m, -1), *range(k-m, 0, -m)]
    f += [tuple(i+k for i in reversed(q)) for q in f]
    f += [(j, i, k+i, k+j) for i, j in zip(rim, rim[1:]+rim[:1])]
    mesh(v + [(x, t, min(p-.002, z+max(0, z+h-p-.006))) for x,t,p in v], f, cloth)
    tube(trim, [v[i] for i in rim], .0022, 6, True)
    for a in range(3):
        t = tau*a/3
        tube(trim, [(u*cos(t), y+u*sin(t), pillow(.5+u*cos(t)/w, .5+u*sin(t)/d)[2]+.001)
                    for u in np.linspace(0, .03, 9)], .0019, 6)


@piece
def zabuton():
    _print(WAVE, _waves)
    _cushion(.55, .59, .091, 0, 0, WAVE, GOLD)


@piece
def zaisu():
    box(NUT, (0, -.014, .012), (.444, .43, .024), .009, r=.068, n=6)
    # A bent shell with an open lower back and a curved top rail.
    for s in S:
        def side(u, v):
            a = pi/2 * v
            return (s*.178+.035*(u-.5), .134+.105*sin(a)+.033*v, .024+.32*(1-cos(a)))
        sheet(NUT, side, 3, 16, .019)
    def back(u, v):
        a = 2*u-1
        return (a*(.202+.019*v), .278+.026*v-.044*a*a, .189+.228*v-.023*a*a)
    sheet(NUT, back, 22, 8, .018)
    _cushion(.422, .398, .069, -.023, .024, RUST, FLAX)


@piece
def chabudai():
    lathe(NUT, (0,0,0), [(.282,.417),(.285,.427),(.297,.442),(.303,.45),
                          (.322,.45),(.328,.447),(.33,.443)], 72)
    lathe(OAK, ZERO, [(.306,.449),(.306,.4506),(.309,.4506),(.309,.449)], 72, cap=False, wrap=True)
    lathe(NUT, ZERO, [(.229,.335),(.232,.341),(.285,.341),(.285,.32),(.229,.32)], 56, cap=False, wrap=True)
    for i in S:
        for j in S:
            x,y = i*.21,j*.21
            profile(NUT, [(z,w,d,.012,x*t,y*t) for z,w,d,t in
                          [(0,.053,.046,1.15),(.008,.06,.052,1.15),(.23,.078,.06,1),
                           (.28,.074,.064,1),(.283,.068,.06,1)]], n=3, grain=2)


@piece
def kotatsu():
    # Unwrap along the hems to carry the printed fans over the four corners.
    _print(WAVE, _waves, 512)
    rings, uv = [], []
    levels = [(0,.245,.013),(.04,.249,.023),(.12,.234,.043),(.24,.19,.073),
              (.5,.114,.163),(.72,.064,.253),(.89,.036,.316),(1,-.002,.337)]
    path = loop(1.03, .73, .057, 8)
    for t, extra, z in levels:
        ring = []
        for i, (x, y) in enumerate(path):
            a = (i//9+i%9/8)*pi/2
            nx, ny = path[(i+1)%len(path)]
            steps = (26 if i in (8,26) else 20) if i%9==8 else 1
            for u in range(steps):
                X, Y = x+(nx-x)*u/steps, y+(ny-y)*u/steps
                b = atan2(Y,X)+.11*sin(4*atan2(Y,X))
                fold = .012*sin(17*b+1.3*t)+.008*cos(31*b-2*t)+.014*sin(11*b)
                r = extra+fold*(1-t)
                h = z+.003*(1+sin(13*b))*(1-t)+.005*sin(19*b)*sin(pi*t)
                ring.append((X+r*cos(a),Y+r*sin(a),h))
        rings.append(ring+[ring[0]])
    n = len(rings[0])
    length = np.cumsum([0]+[np.linalg.norm(np.subtract(a,b)) for a,b in zip(rings[4],rings[4][1:])])
    for t, _, _ in levels:
        uv.append([(u/length[-1]*5,t*.44) for u in length])
    for j, m in enumerate((INDIGO, GOLD, INDIGO, WAVE)):
        end = len(rings) if j==3 else j+2
        v = np.concatenate(rings[j:end])
        f = [(a,a+1,a+n+1,a+n) for a in range(len(v)-n) if a%n!=n-1]
        mesh(v, f, m, uv=np.concatenate(uv[j:end]))
    tube(INDIGO, rings[0][:-1], .013, 8, True)
    inner = [[(x*.976,y*.976,z) for x,y,z in r[:-1]] for r in rings]
    loft(INDIGO, [rings[0][:-1]]+inner, cap=False, inward=True)
    for x in (-.441,.441):
        for y in (-.291,.291):
            box(NUT, (x,y,.163), (.066,.066,.326), .006)
    box(NUT, (0,0,.336), (1.073,.774,.031), .013, r=.054, n=7)
    box(OAK, (0,0,.369), (1.10,.80,.042), .012, r=.057, n=7)



@piece
def futon():
    pad(COT, (0,0,.048), (1.015,2.075,.097), soft=.28)
    pad(COT, (.012,.797,.171), (.605,.395,.157), (.02,0,.043), soft=.81)
    # Stitched channels compress the batting. Let the loose seam fall to the floor.
    def quilt(u, v):
        a = u*2-1
        x = a*(.602-.038*v**9)+.007*sin(11*v+3*u)
        y = -.99+1.566*v+.013*cos(9*a+2*v)+.022*sin(3*a-4*v)+.016*v**5*sin(6*a)
        tuck = max(0, abs(a)-.735)/.265
        seam = (.5+.5*cos(tau*5*u))**4 + (.5+.5*cos(tau*5*v))**5
        fold = .011*sin(16*x+11*y)+.009*cos(25*x-5*y)+.006*sin(17*y+6*x)
        z = .212-.028*seam+fold-.15*tuck**1.52-.024*cos(pi*v)**14
        z += .018*exp(-((v-.938)/.038)**2)+.02*sin(7*a)*v**6
        return (x,y,max(.044,z))
    # The mattress compresses the reverse of the duvet all the way to the foot.
    start = len(parts)
    sheet(MOSS, quilt, 46, 48, .039, False, [MOSS]*40+[FLAX]+[COT]*7)
    for pts, _, _, _ in parts[start:]:
        top, bottom = np.split(pts, 2)
        support = .094 - np.maximum(abs(top[:,0])-.47,0)*.68
        bottom[:,2] = np.maximum(.002, np.minimum(top[:,2]-.023, support))
        bottom[:,:2] = top[:,:2] * [.982,.993]


def _rail(m, p, size, b=.001):
    # Light latticework needs only a single chamfer at the edges.
    w,d,h = size
    profile(m, [(-h/2,w-b,d-b,b),(-h/2+b,w,d,b),
                (h/2-b,w,d,b),(h/2,w-b,d-b,b)], p, n=1, grain=int(np.argmax(size)))


def _turn(start, p, yaw):
    for verts, _, _, _ in parts[start:]:
        verts[:] = verts @ rotmat((0,0,yaw)).T + p


@piece
def shoji():
    a = .49
    for i in range(3):
        start = len(parts)
        for s in S:
            _rail(OAK, (s*.247,0,.867), (.036,.032,1.734), .002)
        for z,h in ((.125,.15),(1.706,.056)):
            _rail(OAK, (0,0,z), (.464,.03,h), .002)
        _rail('paper washi', (0,0,.94), (.458,.005,1.48))
        for x in (-.114,0,.114):
            _rail(OAK, (x,0,.94), (.011,.02,1.48))
        for z in np.linspace(.2,1.678,9)[1:-1]:
            _rail(OAK, (0,0,z), (.458,.019,.012))
        _turn(start, ((i-1)*.536*cos(a),0,0), a if i!=1 else -a)
    for s in S:
        for z in (.348,1.394):
            disc(BR, (.268*s*cos(a),-.268*s*sin(a),z), .009,.089,n=10)


@piece
def andon():
    paper = 'glow rice paper'
    PALETTE[paper] = ('ffdfab',.75)
    for i in S:
        for j in S:
            box(NUT,(i*.115,j*.115,.317),(.018,.018,.634),.002,n=2)
    for z in (.083,.582):
        box(NUT,(0,0,z),(.248,.248,.026),.004)
    box(paper,(0,0,.333),(.22,.22,.479),.004)
    for z in (.143,.184,.483,.524):
        for s in S:
            for k in (0,1):
                _rail(NUT, (s*.113*k,s*.113*(1-k),z),
                      (.009 if k else .219,.219 if k else .009,.008))
    for s in S:
        _rail(NUT,(s*.115,0,.624),(.018,.226,.02))
    box(NUT,(0,0,.624),(.216,.025,.02),.003)


def _landscape(x,y):
    sky = np.array([44,65,91])+y[:,:,None]*[13,27,32]
    sky[(x-.67)**2+(y-.71)**2 < .133**2] = [242,209,149]
    for i, color in enumerate(([181,183,165],[116,148,147],[66,100,115],[34,57,76])):
        t = .47-.095*i+.104*np.sin(6*x+2*i)+.046*np.sin(17*x-4*i)
        t += .014*np.sin(37*x+3*i)+.007*np.cos(83*x-i)+.003*np.sin(237*x+2*i)
        sky = np.where((y < t)[:,:,None],color+(t-y)[:,:,None]*[100,87,63],sky)
    return sky


def _panel(m, fn, nx, ny, span=(0,1)):
    sheet(m, fn, nx, ny, .003)
    uv = parts[-1][2]
    uv -= uv.min(axis=0)
    uv /= uv.max(axis=0)
    uv[:,0] = span[0]+uv[:,0]*(span[1]-span[0])


@piece
def noren():
    cloth = 'cotton dusk mountains'
    PALETTE[cloth] = ('354763',.92)
    _print(cloth, _landscape, 512)
    rod(NUT,(-.52,0,.94),(.52,0,.94),.013)
    for s in S:
        disc(BR, (.514*s,0,.94),.017,.018,.002,(0,pi/2,0))
        def curtain(u,v):
            x = .219*s+.431*(u-.5)+.012*s*(1-v)**3
            y = .018*sin(16*u+2*v+s)+.007*cos(24*u-3*v)-.017
            return (x,y,.007+.882*v+.005*sin(16*u+3*s)*(1-v))
        _panel(cloth,curtain,30,15,(0,.497) if s<0 else (.503,1))
        for u in (.09,.49,.91):
            x,y,z = curtain(u,1)
            def tab(a,b):
                t = b*pi
                return (x+.057*(a-.5),y*(1-b)+.016*b-.011*sin(2*t), z-.007+.077*sin(t))
            sheet(INDIGO,tab,3,16,.002)


def _drawer(x, y, z, w, h):
    box(OAK,(x,y,z),(w,.028,h),.003,n=2)
    y -= .015
    for s in S:
        disc(IRON,(x+.059*s,y,z+.01),.018,.006,.001,(pi/2,0,0),n=12)
        rod(IRON,(x+.059*s,y,z+.01),(x+.059*s,y-.019,z+.01),.006,8)
    tube(IRON, [(x+.059*cos(a),y-.018-.009*sin(a),z+.011-.041*sin(a))
                for a in np.linspace(0,pi,14)], .005,8)
    if h>.23:
        disc(IRON,(x,y,z+.084),.023,.004,.001,(pi/2,0,0),n=16)
        box(BR,(x,y-.002,z+.082),(.006,.003,.015),.001,n=1)


@piece
def step_tansu():
    box(NUT,(0,0,.046),(1.435,.423,.092),.008)
    for i in range(4):
        x = (i-1.5)*.36
        h = .395+i*.30
        box(NUT,(x,.014,(h+.088)/2),(.359,.402,h-.088),.005)
        box(OAK,(x,0,h),(.363 if i<3 else .386,.451,.034),.005)
        rows = [(.237,.266)]
        for j in range(i):
            rows += [(.537+j*.30,.274)] if j!=i-1 else [(.464+j*.30,.132),(.61+j*.30,.132)]
        for z, height in rows:
            _drawer(x,-.2,z,.331,height)
        for a in S:
            for z in (.113,h-.032):
                _rail(IRON, (x+a*.156,-.215,z), (.025,.004,.023))
                disc(BR,(x+a*.156,-.218,z),.0035,.003,.0005,(pi/2,0,0),n=8)



@piece
def hinoki_bath():
    # Through joints at the ends of the horizontal cypress boards.
    for x in (-.478,.478):
        box(ASH, (x,0,.042), (.106,.788,.084), .005)
    box(ASH, (0,0,.103), (1.294,.76,.065), .008)
    for i in range(6):
        z = .119+i*.094
        for s in S:
            box(ASH, (0,s*.382,z), (1.328 if i%2 else 1.226,.05,.094),.002)
            box(ASH, (s*.637,0,z), (.05,.714 if i%2 else .818,.094),.002)
            if not i%2:
                for sy in S:
                    disc(OAK, (s*.637,sy*.409,z),.01,.004,.001,(pi/2,0,0),n=12)
    for s in S:
        box(ASH, (0,.389*s,.649), (1.38,.097,.049), .007)
        box(ASH, (.639*s,0,.649), (.102,.682,.049), .007)
    for x in (-.524,-.39):
        box(ASH, (x,0,.318), (.129,.711,.034),.005)
    for y in (-.304,.304):
        box(ASH, (-.465,y,.219), (.222,.047,.168),.003)
    disc(SS,(.407,0,.136),.048,.004)
    disc(INK,(.407,0,.138),.035,.003)
    disc(SS,(.407,0,.14),.031,.004)
    disc(SS,(.609,0,.534),.032,.011,.003,(0,pi/2,0))
    box(INK,(.602,0,.532),(.004,.044,.006),.001)


@piece
def bath_stool():
    profile(ASH, [(.239,.336,.206,.03),(.244,.348,.218,.036),(.267,.348,.218,.036),
                  (.273,.336,.206,.03),(.273,.128,.045,.022),(.27,.122,.039,.019),
                  (.242,.122,.039,.019),(.239,.128,.045,.022)], n=7, cap=False, wrap=True)
    for s in S:
        profile(ASH, [(z,.029,d,.005,s*x,0) for z,d,x in
                [(0,.204,.134),(.008,.211,.134),(.234,.172,.107),(.242,.168,.106)]],grain=2,n=3)
        for y in (-.062,.062):
            disc(OAK,(s*.106,y,.273),.006,.002,.0004,n=12)
    for s in S:
        box(ASH,(0,s*.067,.164),(.24,.024,.053),.005)
        for a in S:
            disc(OAK,(.131*a,.067*s,.165),.006,.005,.0005,(0,pi/2,0),n=12)


@piece
def wash_bucket():
    disc(ASH,(0,0,.011),.108,.022,.003)
    for i in range(22):
        t = tau*i/22
        v = [(r*cos(a),r*sin(a),z) for z,r in ((.005,.112),(.142,.128),(.142,.114),(.018,.099))
             for a in (t,t+tau/22-.0015)]
        mesh(v,strip(2,4,False,True)[::2]+[(0,2,4,6),(7,5,3,1)],ASH,grain=2)
    for z,r in ((.036,.1158),(.11,.1244)):
        lathe(BR, ZERO, [(z-.006,r+.0005),(z-.005,r+.002),(z+.005,r+.003),
                         (z+.006,r+.002),(z+.006,r-.001),(z-.006,r-.002)],48,cap=False,wrap=True)
    def towel(u,v):
        a = 2*u-1
        t = v*pi
        return (.064*a-.021,.123-.023*cos(t)-.012*a*a+.004*sin(10*a),
                .053+.106*sin(t)+.004*cos(9*a)+.012*v-.01*a*v)
    sheet(SKY,towel,20,26,.006,True,[SKY]*21+[COT,SKY,COT,SKY,SKY])


def _plum(x,y):
    rgb = np.broadcast_to([233.,222.,195.], x.shape+(3,)).copy()
    rng = np.random.default_rng(203)
    # Ink pools at the bends of the bough and fades at the tips.
    def brush(u,v,r,ink):
        d = (x-u)**2+(y-v)**2*3.5
        rgb[d<r*r] = ink
    trunk = [(.99,.125),(.33,.22),(.66,.62),(.16,.86)]
    roots = bez(trunk,104)
    for curve, width in [
            (trunk,.036),
            ([roots[51],(.43,.59),(.84,.61),(.88,.82)],.018),
            ([roots[23],(.35,.36),(.32,.26),(.07,.50)],.02),
            ([roots[78],(.29,.68),(.23,.61),(-.02,.67)],.011),
            ([roots[90],(.30,.87),(.45,.86),(.392,.96)],.009)]:
        for i,(u,v) in enumerate(bez(curve,104)):
            brush(u+.004*sin(i*.43),v,width*(1-.83*i/104)*rng.uniform(.85,1.25),
                  np.array([50,44,41])+rng.random()*27)
    for x0,y0 in ((.15,.85),(.35,.78),(.78,.72),(.68,.623),(.31,.618),(.14,.451),(.38,.338),(.4,.925)):
        for _ in range(4):
            a,b = x0+rng.normal(0,.046), y0+rng.normal(0,.024)
            r = rng.uniform(.011,.022)
            for t in np.arange(5)*tau/5:
                brush(a+r*cos(t),b+.54*r*sin(t),.82*r,[150+rng.uniform(0,47),47,40])
            brush(a,b,r*.44,[239,180,82])
    return rgb


@piece
def plum_scroll():
    art = 'ink plum on silk'
    PALETTE[art] = ('e3d7c2',.85)
    _print(art,_plum,512)
    box('linen ink',(0,0,.575),(.518,.006,1.095),.001)
    box(FLAX,(0,-.004,.561),(.451,.004,.861),.001)
    _panel(art,lambda u,v: ((u-.5)*.419,-.008,.169+v*.784),2,2)
    for z in (.158,.965):
        _rail(GOLD,(0,-.007,z),(.42,.003,.009))
    for z,r in ((.024,.024),(1.122,.012)):
        rod(NUT,(-.27,0,z),(.27,0,z),r)
        for s in S:
            disc(BR,(.271*s,0,z),r*1.05,.012,.002,(0,pi/2,0),n=16)
            if z<1:
                disc(IRON,(.29*s,0,z),.021,.031,.003,(0,pi/2,0),n=16)
    tube('paper cord',[(-.2,0,1.127),(0,0,1.265),(.2,0,1.127)],.003,8)


@piece
def ikebana():
    bowl, leaf, bud, twig = 'blue stoneware','leaf jade','petal coral','bark plum'
    PALETTE.update({bowl:('49727b',.29),leaf:('536845',.67),bud:('d85043',.64),twig:('49332b',.78)})
    lathe(bowl,ZERO,[(0,.105),(.008,.105),(.011,.122),(.028,.164),(.064,.185),
                     (.068,.184),(.068,.178),(.041,.153),(.019,.102)],48)
    disc('glass edge',(0,0,.049),.158,.004,n=48)
    disc(IRON,(-.041,0,.031),.044,.028,n=24)
    for i in range(10):
        angle = tau*i/10
        length = .164+.076*sin(7*i)+.07*cos(2*i)
        def blade(u,v):
            w = (u-.5)*.052*sin(pi*(.012+.976*v))**.56
            r = .025+v*length
            return (r*cos(angle)-w*sin(angle)-.041,r*sin(angle)+w*cos(angle),
                    .041+v*(.41+.06*cos(i))-.302*v*v+abs(w)*.38)
        sheet(leaf,blade,4,12,.001)
    def branch(points, r):
        path = bez(points,18)
        tube(twig,path,np.linspace(r,.0017,18),8)
        return path
    for points in ([(-.041,0,.022),(-.125,.028,.302),(-.028,.06,.41),(-.24,.065,.662)],
                   [(-.041,0,.022),(.033,-.04,.204),(.248,-.008,.209),(.377,-.045,.417)],
                   [(-.041,0,.022),(.013,-.09,.162),(-.18,-.114,.263),(-.11,-.155,.409)]):
        path = branch(points,.006)
        for i in (8,12,15,17):
            a = path[i]
            end = a if i==17 else a+[.092*sin(2*i),.061*cos(3*i),.082]
            if i<17:
                branch([a,a+[0,0,.017],end-[0,0,.036],end],.003)
            size = .021 if i!=15 else .012
            for t in np.arange(5)*tau/5:
                centre = end+size*np.array([.53*cos(t),.32*sin(t),.5*sin(t)])
                lathe(bud,centre,[(-size*.38,.003),(0,size*.67),(size*.34,size*.48),
                                  (size*.4,.002)],8,(1.07,0,0))
            disc(GOLD,end+[0,-size*.29,size*.19],size*.3,.006,.001,(1.07,0,0),n=8)

