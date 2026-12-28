"""Domestic objects for the doll-house catalogue."""
from living_tools import *


def shade(radius,height,z):
    a,b = radius,radius*.87
    lathe('glow linen',(0,0,z),[(a,0),(b,height),(b-.002,height),(a-.002,0),(a,0)],64)
    for rad,h in ((a,z),(b,z+height)):
        ring('linen',(0,0,h),rad,.003,64)
    for t in angles(3):
        rod(brass,(0,0,z+.075),(cos(t)*a,sin(t)*a,z),.0025)
    cyl(brass,(0,0,z+.033),.021,.09)
    ball('glow opal',(0,0,z+.096),(.038,.038,.052))


@item
def tripod_lamp():
    for a in angles(3):
        with at(r=a+.4):
            beam(oak,(.289,0,.008),(.022,0,1.25),.034,.032,.003)
            cyl('rubber',(.289,0,.006),.021,.012)
            rod(brass,(.019,0,1.187),(.063,0,1.187),.007)
    cyl(ink,(0,0,1.213),.063,.054,.003)
    cyl(brass,(0,0,1.274),.014,.08)
    with at(r=.4):
        tube('rubber',[(.017,0,1.21),(.25,0,.085),(.256,0,.032),(.25,0,.008),(.227,-.02,.003),(.14,-.087,.003)],.003)
        cyl(ink,(.14,-.087,.009),.034,.018,.004)
        cyl('rubber',(.14,-.087,.019),.021,.006)
    shade(.254,.303,1.30)


def task_head(p,d,r,h,m=ink):
    with at(p,basis(d)):
        lathe(m,O,[(0,0),(r*.51,0),(r*.57,.004),(r*.58,h*.28),(r*.64,h*.36),
                   (r,h*.91),(r,h-.002),(r-.002,h),(r-.005,h),(r-.005,h*.87),(0,h*.87)])
        cyl('glow LED',(0,0,h*.89),r*.91,h*.045)
        ring(brass,(0,0,h*.29),r*.58,.002)
        cyl(brass,(0,0,-.007),r*.27,.021)


@item
def reading_floor():
    cyl(ink,(0,0,.011),.134,.022,.004,56)
    cyl(brass,(0,0,.016),.028,.017)
    rod(ink,(0,0,.013),(0,0,1.137),.012,24)
    cyl(brass,(0,0,1.12),.015,.06)
    bend(ink,[(0,0,1.143),(0,0,1.30),(.024,-.015,1.376),(.095,-.05,1.42),(.285,-.115,1.422)],.0095,12)
    ball(brass,(.285,-.115,1.42),.021)
    task_head((.29,-.12,1.408),(.45,-.45,-1),.082,.142)


def rose(z,r=.066):
    cyl(ink,(0,0,z-.018),r,.036,.002,48)
    cyl(brass,(0,0,z-.04),.012,.014)


@item
def paper_lantern():
    rose(.93)
    rod('rubber',(0,0,.31),(0,0,.89),.003)
    cyl(ink,(0,0,.39),.023,.061)
    ball('glow opal',(0,0,.266),.064)
    def point(a,t):
        b = 1.34*t
        r = .25*cos(b)
        return (r*cos(a),r*sin(a),.221+.225*sin(b))
    lathe('glow paper',O,[(point(0,t)[0],point(0,t)[2]) for t in np.linspace(-1,1,33)],64)
    for i in range(25):
        t = i/12-1
        r,_,z = point(0,t)
        ring('ash' if i in (0,24) else 'ivory',(0,0,z),r,.0025 if abs(t)==1 else .00135,44,6)
    rod(ink,(-.058,0,.44),(.058,0,.44),.002)


def opal(p,r,h):
    x,y,z = p
    ball('glow opal',p,r,40)
    cyl(brass,(x,y,z+r),r*.32,.046,.003)
    cyl(ink,(x,y,z+r+.026),.011,.014)
    rod('rubber',(x,y,z+r+.031),(x,y,h),.003)


@item
def opal_pendant():
    rose(.85)
    opal((0,0,.15),.15,.81)


@item
def linear_pendant():
    box(ink,(0,0,.83),(.47,.064,.04),.004)
    for s in both:
        x = s*.203
        rod(ink,(x,0,.815),(x,0,.054),.002)
        for z in (.059,.806):
            cyl(brass,(x,0,z),.006,.017)
        box(brass,(.597*s,0,.031),(.006,.062,.054),.001)
    box(walnut,(0,0,.036),(1.189,.064,.045),.004)
    box(ink,(0,0,.016),(1.187,.06,.01))
    box('glow LED',(0,0,.007),(1.177,.047,.014),.003)


@item
def cluster_pendant():
    rose(1.12,.24)
    for i,a in enumerate(angles(5)):
        opal((.176*cos(a),.176*sin(a),[.52,.31,.625,.107,.34][i]),.103,1.087)


@item
def flush_light():
    lathe('glow opal',O,[(0,0),(.14,.003),(.19,.012),(.215,.023),(.222,.036),(.222,.059),(0,.059)],72)
    cyl(oak,(0,0,.07),.224,.026,.003,72)
    cyl(ink,(0,0,.089),.194,.015,.002,56)
    ring(brass,(0,0,.057),.222,.002,72)


@item
def led_panel():
    box('enamel',(0,0,.028),(.589,.589,.023),.003)
    box(steel,(0,0,.019),(.599,.599,.009),.002)
    box('glow LED',(0,0,.01),(.574,.574,.017),.003)
    for i in range(4):
        with at(r=i*pi/2):
            box('enamel',(0,.293,.009),(.5718,.014,.018),.0015)
            box(ink,(0,.285,.005),(.568,.002,.004),.0008)
            for s in both:
                cyl(steel,(.245*s,.293,.0002),.003,.0014,n=16)
                box(ink,(.245*s,.293,-.0006),(.0031,.0008,.0005),.0002,seg=1)
    # The backplate is inset from the rolled edge of the frame.
    box('enamel',(0,0,.041),(.525,.525,.008),.003)
    for i in range(4):
        with at(r=i*pi/2):
            box(steel,(0,.271,.039),(.15,.009,.008),.001)

@item
def spot_track():
    box(ink,(0,0,.243),(1.25,.041,.03))
    box('rubber',(0,0,.227),(1.244,.016,.005))
    for i,x in enumerate((-.48,-.16,.16,.48)):
        with at((x,0,.21),[.63,-.27,.2,-.68][i]):
            box(ink,O,(.074,.05,.035),.003)
            rod(brass,(0,0,0),(0,0,-.055),.011)
            cyl(ink,(0,0,-.052),.02,.055,axis=X)
            with at((0,0,-.052),rot(pi-[.77,.4,.08,.57][i],X)):
                cyl(ink,(0,0,.054),.046,.146,.003)
                ring(brass,(0,0,.126),.043,.002)
                cyl('glow LED',(0,0,.128),.034,.003)


@item
def downlight():
    lathe('enamel',O,[(.041,0),(.055,0),(.057,.001),(.057,.005),(.056,.0065),(.044,.0065),(.042,.01),(.04,.009),(.04,.001),(.041,0)],72)
    lathe(ink,O,[(.039,.002),(.041,.002),(.042,.004),(.041,.012),(.039,.014),(.037,.014),(.037,.004),(.039,.002)],64)
    lathe('chrome',O,[(.036,.003),(.037,.005),(.035,.012),(.028,.024),(.024,.026),(.024,.024),(.032,.009),(.036,.003)],64)
    cyl('glow LED',(0,0,.024),.025,.004,.001,48)
    cyl(ink,(0,0,.029),.038,.007,.001,48)
    lathe(ink,O,[(.035,.007),(.038,.007),(.038,.027),(.034,.027),(.035,.007)],48)
    for j in range(4):
        r = .044-j*.001
        lathe(ink,(0,0,.009+j*.005),[(.036,-.001),(r-.001,-.001),(r,0),(r-.001,.001),(.036,.001),(.036,-.001)],48)
    for s in both:
        box(steel,(s*.048,0,.011),(.008,.019,.011),.001)
        box('enamel',(s*.0475,0,.016),(.006,.014,.024),.001)

@item
def ceramic_lamp():
    lathe(tint('celadon glaze','557e76',.31),O,[(0,0),(.058,0),(.061,.005),(.061,.013),(.081,.028),(.098,.055),
          (.105,.085),(.103,.113),(.094,.14),(.071,.174),(.042,.201),(.034,.22),(.034,.242),(0,.242)],56)
    for h,r in ((.008,.06),(.234,.034)):
        ring(brass,(0,0,h),r,.002)
    cyl(brass,(0,0,.256),.024,.039)
    shade(.18,.196,.278)


@item
def clamp_lamp():
    # A spring clip can rest flat on a desk without extending through the top.
    box(ink,(0,0,.009),(.082,.158,.018),.004)
    box('sea',(0,-.002,.035),(.077,.164,.014),.004,rot(.18,X))
    cyl(brass,(0,.003,.027),.014,.085,axis=X)
    a,b,c = (0,.03,.042),(-.092,.036,.326),(.186,-.04,.489)
    for p,q in ((a,b),(b,c)):
        for s in both:
            f = V((0,s*.012,0))
            beam('sea',V(p)+f,V(q)+f,.013,.007)
        cyl('sea',q,.022,.04,axis=Y)
        cyl(brass,q,.009,.046,axis=Y)
    for delta in ((.03,0,.014),(.043,0,-.135)):
        cyl(brass,V(b)+V(delta),.004,.038,n=12,axis=Y)
    for i in range(2):
        p = V(b)+V((.03,.012*(-1)**i,.014))
        q = V(b)+V((.043,.012*(-1)**i,-.135))
        tube(steel,[p+(q-p)*u+V((.004*cos(32*pi*u),.004*sin(32*pi*u),0)) for u in np.linspace(0,1,100)],.0011,5)
    task_head((.19,-.04,.478),(.43,-.41,-1),.086,.136,'sea')


@item
def portable_lamp():
    m = tint('tomato lacquer','af3925',.35)
    lathe(m,O,[(0,0),(.055,0),(.058,.003),(.058,.015),(.055,.023),(.044,.03),(.021,.033),(.014,.041),(.011,.167),(0,.167)],48)
    ring(brass,(0,0,.04),.014,.002)
    ball('glow opal',(0,0,.166),(.082,.082,.038),32)
    lathe(m,O,[(.088,.164),(.09,.167),(.089,.179),(.082,.194),(.068,.21),(.049,.222),(.02,.23),(0,.231)],56)
    cyl(brass,(0,0,.232),.014,.006)
    cyl(m,(0,0,.208),.008,.045)


def wall_plate(z,r,m):
    cyl(m,(0,-.013,z),r,.026,.002,40,Y)
    for s in both:
        cyl(brass,(s*r*.78,-.027,z),.003,.003,n=12,axis=Y)


@item
def wall_reader():
    wall_plate(.115,.068,ink)
    bend(brass,[(0,-.022,.12),(0,-.12,.12),(.022,-.19,.163),(.096,-.205,.163)],.009,12)
    cyl(ink,(.096,-.205,.16),.018,.048,axis=X)
    task_head((.099,-.206,.15),(.25,-.45,-1),.061,.134)
    cyl(brass,(0,-.034,.073),.007,.018,axis=Y)


@item
def picture_light():
    box(brass,(0,-.012,.045),(.18,.024,.09),.003)
    for s in both:
        with at((.065*s,0,0)):
            bend(brass,[(0,-.02,.05),(0,-.089,.05),(0,-.156,.106),(0,-.225,.119)],.007,12)
            cyl(brass,(0,-.225,.114),.034,.015,axis=X)
    with at((0,-.225,.114),rot(-.59,X)):
        cyl(brass,O,.029,.612,.002,48,X)
        box('glow LED',(0,0,-.026),(.573,.025,.01),.003)
        for s in both:
            cyl('bronze',(.307*s,0,0),.028,.007,axis=X)
            cyl(brass,(.311*s,0,0),.021,.005,axis=X)


def candles(lit=True):
    for x,y,h,r in ((-.058,.042,.157,.041),(.039,.047,.114,.038),(-.002,-.037,.074,.037)):
        with at((x,y,0)):
            lathe(tint('beeswax','ebd7ac',.68),O,[(0,0),(r-.002,0),(r,.002),(r,h-.003),(r-.002,h),
                  (r-.005,h),(r-.013,h-.005),(.008,h-.008),(0,h-.008)],40)
            rod('rubber',(0,0,h-.009),(.002,0,h+.005),.00095,8)
            if lit:
                lathe('glow flame',(0,0,h),[(0,0),(.004,.002),(.005,.006),(.004,.012),(.001,.019),(0,.024)],16,(.13,0,1))


@item
def candle_trio():
    candles()


@item
def string_lights():
    def wire(t):
        return ((t-1.5)*.992,-.036,.30-.158*abs(sin(pi*t))**1.55)
    for j in range(4):
        cyl(ink,((j-1.5)*.992,-.019,.30),.012,.038,n=14,axis=Y)
    tube('rubber',[wire(v) for v in np.linspace(0,3,97)],.004)
    for v in np.linspace(.10,2.90,15):
        with at(wire(v)):
            cyl(ink,(0,0,-.023),.016,.05,n=16)
            cyl(brass,(0,0,-.046),.017,.009,n=16)
            ball('glow opal',(0,0,-.076),.033,16)


def cage(z,r,h):
    cyl('glow opal',(0,0,z+h*.5),r*.83,h,.004,48)
    for a in angles(6):
        rod(ink,(r*cos(a),r*sin(a),z),(r*cos(a),r*sin(a),z+h),.004)
    for y in (z,z+h):
        cyl(ink,(0,0,y),r*1.09,.025,.003,48)
    ring(ink,(0,0,z+h*.64),r,.003)
    lathe(ink,(0,0,z+h+.01),[(0,0),(r*1.14,0),(r*1.14,.004),(r,.011),(.018,.034),(0,.035)],48)


@item
def outdoor_sconce():
    box(ink,(0,-.017,.164),(.098,.034,.233),.004)
    for z in (.052,.276):
        beam(ink,(0,-.026,z),(0,-.146,z),.029,.018)
    with at((0,-.146,0)):
        cage(.052,.078,.224)
        cyl(brass,(0,0,.034),.041,.012)


@item
def bollard():
    cyl(ink,(0,0,.014),.085,.028,.003,48)
    cyl(ink,(0,0,.265),.057,.50,.003,48)
    cyl(brass,(0,0,.503),.058,.012)
    for a in angles(4):
        cyl(steel,(.07*cos(a),.07*sin(a),.029),.005,.004,n=8)
    cage(.518,.059,.153)


def carpet(name,w,d,h,base,round_mat=False,fringe=0):
    def dye(x,y):
        c = np.broadcast_to(rgb(base),(*x.shape,3)).copy()
        def mark(mask,colour):
            c[mask] = rgb(colour)
        a,b = (x-.5)*w,(y-.5)*d
        e = np.minimum(w/2-abs(a),d/2-abs(b))
        u,v = np.abs(a),np.abs(b)
        if name=='wool':
            mark((e>.036)&(e<.047),'b9a594')
            mark((e>.055)&(e<.062),'e1d4bc')
            c *= (1+.025*np.sin(110*b+.8*np.sin(4*a))+.015*np.sin(211*b))[:,:,None]
        elif name=='jute':
            r,t = np.hypot(a,b),np.arctan2(b,a)
            q = tau*r/.018+t
            mark(np.isin((r/.018).astype(int),[9,10,21,22,23,36,38,41,42]),'ac7d52')
            c *= (1+.075*np.cos(q)+.12*np.sin(t*np.round(680*r)+q*1.5)-.19*(np.cos(q)<-.87))[:,:,None]
        elif name=='runner':
            mark(e<.073,'343e48')
            mark((abs(e-.039)<.007)|(abs(e-.085)<.006),'e2a76d')
            z = abs((b+.204)%.408-.204)
            m = u+z*1.16
            mark((m<.237)&(e>.09),'ebc493')
            mark((m<.185)&(e>.11),'763934')
            mark((m<.128)|(abs(m-.362)<.017)&(e>.105),'2c555a')
            mark((m<.059)|((abs(u-.25)+z<.035)&(e>.09)),'e8ab52')
        elif name=='berber':
            line = abs(abs((a+.26+.009*np.sin(b*14))%.52-.26)*1.42+abs((b+.37)%.74-.37)-.37)
            mark((line<.015+.004*np.sin(a*83))|(abs(e-.033)<.008),'433d35')
            mark((u<.026)&(abs(v-.37)<.065),'b96843')
        elif name=='rainbow':
            r = np.hypot(a,np.maximum(0,b+.245))
            for i,co in enumerate(['ad533d','d47d53','e9af4e','f6da9d','80a396','43757c']):
                mark((abs(r-.554+.075*i)<.032)&(b>-.40),'%s'%co)
            for i in range(15):
                t = i*tau/15
                mark(np.hypot(a-.68*cos(t),b-.68*sin(t))<.022,'c49550')
            mark(np.hypot(a-.019,b+.215)<.057,'dc9848')
        elif name=='terry':
            mark((abs(e-.036)<.009)|(abs(e-.06)<.005),'4b726d')
            c *= (1+.065*np.sin(tau*53*y))[:,:,None]
        elif name=='coir':
            mark((e<.018)|(abs(e-.041)<.009),'3a352b')
            mark((np.abs((a+b)%.109-.0545)<.009)&(e>.06),'51412d')
            mark((np.abs((a-b)%.109-.0545)<.009)&(e>.06),'51412d')
        elif name=='gingham':
            # A dyed warp or weft alone leaves a pink square at the crossing.
            warp,weft = ((x*11)%1>.5),((y*9)%1>.5)
            mark(warp|weft,'db9383')
            mark(warp&weft,'b63732')
            mark((e<.033)|(abs(e-.052)<.005),'a2312e')
            mark((e<.028)&(e>.022),'f1cd9e')
        noise = np.random.default_rng(9).normal(size=x.shape)
        return c*(1+.045*np.cos(tau*x*277)+.054*np.sin(tau*y*311)+.08*noise)[:,:,None]
    m = picture(name+' pile',dye,1024,.95)
    edge = cloth(name+' binding',base)
    # Multiple contour rings give the nap a soft, slightly irregular rolled edge.
    w,d = w,d-2*fringe
    n = 240
    v,f = [],[]
    for inset,z in ((.006,0),(.002,.09),(0,.36),(.0006,.78),(.004,.95),(.009,1)):
        for i,t in enumerate(angles(n)):
            if round_mat:
                x,y = w/2*cos(t),d/2*sin(t)
            else:
                ratio = max(abs(cos(t)),abs(sin(t)))
                x,y = w/2*cos(t)/ratio,d/2*sin(t)/ratio
            ripple = .004*sin(17*t)+.003*sin(9*t) if name=='gingham' else 0
            v.append((x*(1-2*inset/w+ripple),y*(1-2*inset/d+ripple),h*z*(.975+.022*sin(t*83))))
            if len(v)>n:
                j = len(v)-1
                k = j+1 if i<n-1 else j+1-n
                f.append((j-n,k-n,k,j))
    v.append((0,0,0))
    mesh(edge,v,f+[(len(v)-1,(i+1)%n,i) for i in range(n)])
    top = V(v[-n-1:-1]+[(0,0,h)])
    mesh(m,top,[(i,(i+1)%n,n) for i in range(n)],top[:,:2]/(w,d)+.5)
    if fringe:
        for s in both:
            for x in np.arange(-w*.49,w*.49,.013):
                end = s*(d/2+fringe*rng.uniform(.76,1))
                tube(edge,[(x,s*(d/2-.004),h*.45),(x+.002,s*(d/2+.01),.004),
                           (x+rng.uniform(-.007,.007),end,.003)],.0028,5)


@item
def wool_rug():
    carpet('wool',2,3,.018,'d4c5ae')


@item
def jute_rug():
    carpet('jute',1.6,1.6,.012,'cca273',True)


@item
def hall_runner():
    carpet('runner',.8,2.5,.01,'b45c46',fringe=.043)


@item
def berber_rug():
    carpet('berber',1.6,2.3,.02,'e3d7be',fringe=.05)


@item
def play_rug():
    carpet('rainbow',1.5,1.5,.014,'e9d6b4',True)


@item
def bath_mat():
    carpet('terry',.8,.5,.018,'7fa39a')


@item
def door_mat():
    carpet('coir',.76,.46,.019,'b48854')


@item
def folded_throw():
    m = cloth('rust herringbone','ac5944')
    for i in range(3):
        with at((.006*i,0,.021+.037*i),.02*i):
            folded(m,O,(.526,.34,.042),hem='linen')
            for s in both:
                for j in range(28):
                    y = j*.011-.15
                    tube('linen',[(s*.26,y,.002),(s*.274,y,-.005),(s*rng.uniform(.285,.3),y+.004,-.015)],.002,5)


@item
def towel_stack():
    for i,m in enumerate(('linen',cloth('lagoon terry','779997'),'linen',cloth('teal terry','426966'))):
        with at((.006*sin(i*5),.005*cos(i),.026+.045*i),.05*sin(i*3.8)):
            folded(m,O,(.348,.239,.052))
            for x in (-.126,-.119,.12,.127):
                tube('linen',[(x,.12*cos(t)*abs(cos(t)+1e-9)**(-.44),.026*sin(t)*abs(sin(t)+1e-9)**(-.44)) for t in angles(32)],.0019,6,True)


@item
def cushion_pair():
    def textile(x,y):
        c = np.broadcast_to(rgb('d2af84'),(*x.shape,3)).copy()
        line = abs(x-.5)
        c[((line<.326)&(line>.303))|((line<.275)&(line>.266))] = rgb('7b3f2c')
        c[(abs(x-.5)+abs(y-.5)<.213)&(abs(x-.5)+abs(y-.5)>.184)] = rgb('954d35')
        return c*(1+.1*np.sin(771*x)+.096*np.sin(818*y))[:,:,None]
    front = picture('terracotta embroidery',textile,512,.91)
    for i,(m,w,h) in enumerate(((cloth('fern boucle','436859'),.48,.47),(front,.421,.389))):
        with rest(), at((-.162+.323*i,.074-i*.167,0),rot(.13-.3*i)@rot(1.27-.16*i,X)):
            def panel(u,v,sign):
                x,y = u*2-1,v*2-1
                air = max(0,(1-x*x)*(1-y*y))**.45
                pleat = .004*(sin(x*26+y*4)*abs(y)**7+sin(y*28-x*4)*abs(x)**7)
                z = (.104-.014*i)*air+pleat+.007*sin(4*x+2*y)*air
                return (x*w*(.458+.04*y**4),y*h*(.461+.037*x**4),sign*(z-pleat)+pleat+.009*x*y)
            for sign in both:
                grid(m,lambda u,v:panel(u,v,sign),36,36,flip=sign<0,scale=(1,1) if i else (3,3))
            rim = []
            for u,v,du,dv in ((0,0,1,0),(1,0,0,1),(1,1,-1,0),(0,1,0,-1)):
                rim.extend(panel(u+t*du,v+t*dv,1) for t in np.arange(36)/36)
            tube('linen',rim,.0038,7,True)

@item
def bean_cushion():
    m = cloth('ochre twill','b67837')
    trim = cloth('ochre welt','8f562b')
    def point(a,t):
        r = sin(pi*t)**.54
        fold = (.013*sin(15*a+2.4*t)+.009*sin(26*a-6*t))*r**2
        gather = .032*abs(cos(4*a))**.6
        x = (.47+fold+gather)*r*cos(a)
        y = (.391+fold+gather)*r*sin(a)+.096*t*t
        back = max(0,y+.08)
        z = .39*t+.67*back*t-.217*exp(-4*r*r)*t
        z += .008*sin(10*a+9*t)*r**3+.015*abs(cos(4*a))*r
        return (x,y,max(0,z-.031))
    grid(m,lambda u,v:point(tau*u,.00005+.9999*v),96,44,True,scale=(16,6))
    for a in angles(8):
        tube(trim,[point(a,t) for t in np.linspace(.01,.993,46)],.0027,6)
    ball(trim,point(0,1),(.032,.029,.011))
    a,b = point(pi/2-.12,.68),point(pi/2+.12,.68)
    bend(walnut,[a,V(a)+(0,.011,.039),V(b)+(0,.011,.039),b],.009)

@item
def bathrobe():
    m = cloth('oat waffle cotton','dbccb6')
    trim = cloth('waffle binding','b6a287')
    cyl(brass,(0,-.013,1.139),.041,.026,axis=Y)
    bend(brass,[(0,-.021,1.13),(0,-.116,1.125),(0,-.127,1.16),(0,-.127,1.18)],.009)
    def body(u,t):
        a = u*tau-pi/2
        w = .258-.067*t-.045*exp(-((t-.57)*10)**2)-.157*t**13
        f = (.011*cos(a*13+3*t)+.009*cos(21*a-t*8))*(1.1-.6*t)
        return ((w+f)*cos(a),-.127+(.09+f)*sin(a),.03+1.09*t+.025*(1-t)**5*sin(7*a)+.035*t**8*cos(2*a))
    grid(m,body,80,32,True,scale=(7,7))
    tube(trim,[body(i/80,0) for i in range(80)],.006,6,True)
    for s in both:
        def sleeve(u,v):
            a = u*tau
            w = .071+.007*sin(7*a+v*9)+.006*sin(29*v)
            return (s*(.279-.111*v)+cos(a)*w,-.151+w*sin(a),.405+.608*v+.02*cos(3*a))
        grid(m,sleeve,32,20,True,scale=(3,4))
        tube(trim,[sleeve(j/32,0) for j in range(32)],.009,8,True)
        bend('linen',[(s*.033,-.123,1.114),(s*.105,-.187,1.026),(s*.058,-.217,.849),(-s*.047,-.225,.65)],.025,12)
        bend(m,[(0,-.242,.648),(s*.058,-.259,.616),(s*.055,-.264,.47),(s*.088,-.266,.33)],.016)
    grid(trim,lambda u,v:(.171*cos(tau*u),-.128+.112*sin(tau*u),.618+.061*v+.01*sin(tau*u*3)),56,4,True,scale=(5,.4))
    ball(m,(0,-.246,.639),(.056,.04,.043))
    bend(m,[(-.046,-.117,1.075),(-.012,-.113,1.166),(.015,-.114,1.163),(.04,-.109,1.082)],.009)


def print_art(style):
    def painter(x,y):
        col = np.broadcast_to(rgb('eae3d2'),(*x.shape,3)).copy()
        def dab(mask,code):
            col[mask] = rgb(code)
        a,b = x-.5,y-.5
        noise = np.random.default_rng(2).normal(size=x.shape)
        x = x+.0017*noise+.002*np.sin(y*48)
        if style==0:
            dab((x-.63)**2+(y-.66)**2<.153**2,'cb623a')
            for f,h,amp,k in ((7,.45,.087,'bd995d'),(9,.38,.1,'7f9179'),(6,.31,.076,'3e706f'),(4,.17,.115,'183b48')):
                dab(y<h+amp*np.sin(f*x+f*4)+.009*np.sin(47*x)+noise*.003,k)
        elif style==1:
            dab(((a+.125)/.263)**2+((b-.17)/.292)**2<1,'d69854')
            dab(((a-.20)/.20)**2+((b+.144)/.311)**2<1,'ad4d35')
            dab(((a+.109)/.30)**2+((b+.222)/.159)**2<1,'2f5351')
            for i in range(9):
                r = np.hypot((x-.481)*.72,np.maximum(0,y-.46))
                dab((abs(r-.077-.017*i)<.0034)&(y>.176+.055*i),'282d32')
        else:
            dab((x>.08)&(x<.49)&(y<.75)&(y>.13),'173758')
            dab((x>.51)&(x<.92)&(y<.88)&(y>.25),'d9aa61')
            for i in range(16):
                dab(abs(y-.3-i*.027-.129*np.sin(6*x+i*.166))<.007,'f0e6cd' if i%3 else '438f97')
            dab((x-.291)**2+(y-.79)**2<.078**2,'c66046')
        return col*(1+.025*np.cos(330*y)+.019*np.sin(690*x))[:,:,None]
    return picture(['estuary','clay study','tidal lines'][style],painter,768)


def framed(i,w,h,m):
    frame(m,(0,-.018,h/2),w,h)
    box('paper',(0,-.019,h/2),(w-.032,.005,h-.032),.0008)
    grid(print_art(i),lambda u,v:((u-.5)*(w-.142),-.022,h/2+(v-.5)*(h-.142)),1,1)


@item
def estuary_print():
    framed(0,.88,.65,oak)


@item
def clay_print():
    framed(1,.53,.74,walnut)


@item
def tide_print():
    framed(2,.64,.64,ink)


@item
def pinboard():
    frame(oak,(0,-.016,.295),.91,.59,.022,.032)
    box('cork',(0,-.016,.295),(.876,.019,.556),.002)
    for i,(x,z,w,h,t) in enumerate([(-.31,.385,.164,.232,.105),(-.114,.422,.129,.121,-.08),(.084,.37,.176,.22,-.1),
                                  (.29,.422,.114,.13,.074),(-.157,.172,.186,.14,.057),(.278,.196,.164,.139,-.14),(.072,.155,.098,.087,.17)]):
        with at((x,-.026,z),rot(t,Y)):
            def paper(u,v):
                return ((u-.5)*w,-.001-.012*(1-v)**4*(.38+u*u),(v-.5)*h)
            grid(['paper','ochre','paper','sage','ivory','paper','clay'][i],paper,8,10)
            if i in (0,2,5):
                grid(print_art(i//2),lambda u,v:V(paper(.09+u*.82,.2+v*.72))-[0,.0006,0],8,10)
            rod(steel,(0,0,h*.36),(0,-.012,h*.36),.0014)
            ball(('brick','sea','ochre')[i%3],(0,-.013,h*.36),.006,12)


@item
def wall_mirror():
    cyl(walnut,(0,-.012,.36),.356,.023,.003,96,Y)
    cyl('mirror',(0,-.025,.36),.347,.005,.001,96,Y)
    lathe(brass,(0,0,.36),[(.346,-.039),(.357,-.039),(.36,-.036),(.36,-.003),(.359,0),(.345,0),(.345,-.037),(.346,-.039)],96,Y)


def arch_panel(m,w,z,d,y):
    r = w/2
    path = [(-r,0),(r,0)]+[(r*cos(a),z+r*sin(a)) for a in np.linspace(0,pi,49)]
    n = len(path)
    v = [(x,y+dy,h) for dy in (0,d) for x,h in path]
    mesh(m,v,[list(range(n)),list(reversed(range(n,2*n)))]+[((i+1)%n,i,n+i,n+(i+1)%n) for i in range(n)])


@item
def arch_mirror():
    with at((0,0,.013),rot(-.074,X)):
        arch_panel(walnut,.628,1.389,.029,0)
        arch_panel('mirror',.591,1.389,.005,-.005)
        path = [(-.306,-.006,0)]+[(.306*cos(a),-.006,1.389+.306*sin(a)) for a in np.linspace(pi,0,56)]+[(.306,-.006,0)]
        tube(oak,path,.014,12)
        box(oak,(0,-.005,0),(.638,.027,.026),.004)
        for s in both:
            beam(walnut,(s*.24,.025,1.073),(s*.24,.403,.016),.027,.033)
            cyl(brass,(s*.24,.039,1.061),.019,.031,axis=X)
        box(walnut,(0,.373,.097),(.48,.024,.04))


@item
def art_books():
    for i,(m,w,d,h,t) in enumerate([('sea',.312,.24,.043,.018),('clay',.29,.237,.037,-.053),('ivory',.303,.212,.032,.055)]):
        book(m,(0,0,[.0215,.0615,.096][i]),w,d,h,t)
    with at((0,0,.1124),.055):
        grid(print_art(2),lambda u,v:((u-.5)*.222,(v-.5)*.181,0),1,1)


@item
def book_row():
    x = -.2
    for i,t in enumerate([32,19,36,27,29,44,31,24,21,39,28,27,43]):
        h,d,b = rng.uniform(.197,.287),rng.uniform(.136,.187),t*.000982
        m = ('sea','ivory','brick','ochre','slate','paper','sage',ink,'clay')[i%9]
        book(m,(x+b/2,rng.uniform(-.013,.009),h/2),h,d,b,rot(pi/2,Y))
        x += b+.0006


def dish(m,p,r,h,n=48):
    lathe(m,p,[(0,0),(.53*r,0),(.56*r,.002),(.57*r,.006),(.72*r,.18*h),(.88*r,.5*h),
               (r,h-.004),(r-.001,h),(.974*r,h),(.86*r,.58*h),(.69*r,.19*h+.006),(.46*r,.009),(0,.009)],n)


@item
def candle_tray():
    dish(walnut,O,.171,.026)
    with at((.018,0,.0088)):
        candles(False)
    for i in range(3):
        ball(('ivory','sage','slate')[i],(-.096+i*.023,-.045-.025*i,.022),(.026,.018,.012),16)


@item
def hourglass():
    for z in (.008,.243):
        cyl(walnut,(0,0,z),.073,.016,.003,56)
        ring(brass,(0,0,z),.073,.0012,48)
    for a in angles(3):
        x,y = .062*cos(a),.062*sin(a)
        rod(brass,(x,y,.015),(x,y,.236),.0035,16)
        for z in (.021,.23):
            cyl(brass,(x,y,z),.006,.014,n=16)
    side = [(0,.016),(.033,.016),(.043,.02),(.049,.028),(.052,.04),(.051,.053),(.046,.068),(.033,.086),(.009,.114),(.004,.121)]
    outside = side+[(r,.251-z) for r,z in side[::-1]]
    lathe(glass,O,outside,40)
    lathe(glass,O,[(max(0,r-.0016),z+.0017*(1 if z<.125 else -1)) for r,z in outside[::-1]],40)
    sand = tint('fine sand','d6a365',.87,'grain')
    lathe(sand,O,[(0,.018),(.032,.018),(.043,.023),(.047,.029),(.05,.039),(.048,.052),(.02,.066),(.001,.079),(.001,.145),(.018,.15),(.036,.176),(.036,.179),(0,.178)],36)


greens = [tint('leaf '+str(i),c,.54,'fibre') for i,c in enumerate(('305533','47723e','638443','294d36','749744'))]


def pot(x,y,z,r,h,m='speckled glaze'):
    lathe(m,(x,y,z),[(0,0),(.74*r,0),(.78*r,.004),(.98*r,h*.86),(r,h-.003),(.985*r,h),(.91*r,h),(.899*r,h-.01),(.83*r,.6*h),(0,.57*h)],36)
    cyl('soil',(x,y,z+h*.89),.894*r,.013,.002,32)
    ring(m,(x,y,z+h*.86),r*.975,.003,36,6)


def rosette(p,r,count=14):
    for i in range(count):
        a = i*2.4
        k = (i+1)/count
        b = V(p)+r*V((cos(a)*(1.2-.77*k),sin(a)*(1.2-.77*k),.27+k))
        leaf(greens[i%5],p,b,r*(.17+.12*k),.25*r,.3*sin(i),steps=7)


@item
def plant_shelf():
    box(oak,(0,-.113,.169),(.84,.226,.032),.003)
    for s in both:
        x = .319*s
        box(ink,(x,-.008,.078),(.026,.016,.156))
        beam(ink,(x,0,.016),(x,-.189,.153),.018,.012)
        for z in (.025,.121):
            cyl(brass,(x,-.017,z),.005,.005,axis=Y)
    for i,(x,r,m) in enumerate(((-.262,.087,'clay'),(-.015,.064,'sea'),(.232,.09,'speckled glaze'))):
        pot(x,-.114,.185,r,r*1.29,m)
        rosette((x,-.114,.185+r*1.18),r*(1.39 if i!=1 else 1),13)
    for x in (.203,.253):
        points = [(x,-.115,.294),(x,-.223,.332),(x,-.255,.283),(x+.034,-.266,.164),(x+.017,-.26,.077)]
        trail = [V(points[2])+V((.024*sin(j*.38),-.011,-j*.028)) for j in range(8)]
        bend(greens[0],points[:2]+trail,.002,6)
        for j,p in enumerate(trail):
            leaf(greens[j%5],p,p+V((.046*(-1)**j,-.021,-.056)),.026,.009,.36,'heart',7)


@item
def modern_clock():
    cyl(walnut,(0,-.023,.178),.178,.046,.004,72,Y)
    cyl('ivory',(0,-.046,.178),.164,.005,.001,72,Y)
    ring(walnut,(0,-.05,.178),.171,.007,72,10,Y)
    for i in range(60):
        with at((0,-.049,.178),rot(i*pi/30,Y)):
            h = .018 if i%5==0 else .006
            box(ink,(0,0,.154-h*.5),(.004 if i%5==0 else .0013,.0014,h),.00055,seg=1)
    for i,(a,h,w,m) in enumerate(((-.933,.092,.011,ink),(1.047,.136,.008,ink),(2.99,.147,.002,'brick'))):
        with at((0,-.052-i*.003,.178),rot(a,Y)):
            box(m,(0,0,h/2-.012),(w,.0025,h+.024),.001)
    cyl(brass,(0,-.055,.178),.009,.016,axis=Y)


@item
def blanket_basket():
    cane = tint('willow','bd8756',.65,'wood')
    cyl(walnut,(0,0,.009),.185,.018,.003,48)
    for j in range(19):
        z = .018+j*.016
        pts = [((.185+z*.14+.0055*cos(16*a+j*pi))*cos(a),(.185+z*.14+.0055*cos(16*a+j*pi))*sin(a),z) for a in np.linspace(0,tau,97)]
        woven(cane if j%4 else oak,pts,(0,0,.0157))
    for i,a in enumerate(angles(32)):
        pts = [((.185+z*.14-.0035*cos(pi*j+i*pi))*cos(a),(.185+z*.14-.0035*cos(pi*j+i*pi))*sin(a),z) for j,z in enumerate(np.arange(.018,.33,.016))]
        woven('ash',pts,(.016*sin(a),-.016*cos(a),0))
    for z in (.016,.315,.325):
        ring(cane,(0,0,z),.185+z*.14,.006,64,6)
    for s in both:
        bend(cane,[(s*.208,-.086,.311),(s*.22,-.065,.387),(s*.224,0,.4),(s*.22,.065,.387),(s*.208,.086,.311)],.009)
    # The lower roll fills the basket. A second blanket folds across the lip.
    m = cloth('sage blanket','708879')
    lathe(m,O,[(0,.015),(.171,.015),(.19,.168),(.207,.303),(.201,.353),(.157,.383),(.053,.391),(0,.392)],40)
    folded(m,(-.024,.026,.376),(.323,.211,.058),-.16)
    def drape(u,v):
        x = (u-.5)*.258
        fold = .008*sin(7*pi*u+v*2)+.004*sin(12*pi*u-4*v)
        phase = v*1.52
        y = .117-.358*min(1,phase)+.033*(x/.14)**2
        z = .438-.077*min(1,phase)**4-.029*max(0,1-4*phase)**2-.009*sin(pi*u)
        if phase>1:
            y -= .019*sin((phase-1)*tau)
            z -= .35*(phase-1)
        return (x+.015*sin(v*6),y+fold*min(1,phase),z+fold+.008*sin(8*u-1.5*v))
    grid('linen',drape,40,32,scale=(2,4))
    for s in (0,1):
        tube('linen',[drape(s,v) for v in np.linspace(0,1,37)],.003,6)
    for v in (.85,.895):
        tube(m,[drape(u,v) for u in np.linspace(0,1,45)],.0034,6)
    for u in np.linspace(.01,.99,37):
        p = V(drape(u,1))
        tube('linen',[p,p+(0,-.003,-.011),p+(.005*sin(71*u),-.007,-rng.uniform(.025,.048))],.0024,5)

@item
def fruit_bowl():
    dish('speckled glaze',O,.163,.092)
    for i,a in enumerate(angles(6)+[0,2.3]):
        r = .079 if i<6 else .037
        with at((r*cos(a),r*sin(a),.044 if i<6 else .103),rot(.25*sin(i),Y)@rot(a)):
            m = [tint('apple peel','aa3325',.38,'fibre'),tint('orange peel','ed891f',.56,'grain'),tint('pear skin','afba48',.54,'fibre')][i%3]
            lathe(m,O,[(0,-.031),(.017,-.036),(.029,-.03),(.039,-.007),(.04,.014),(.033,.031),(.02,.038),(0,.029)],24)
            rod(walnut,O,(.007,0,.053),.0017,8)
            if i%2:
                leaf(greens[0],(.006,0,.046),(.053,0,.044),.014,.009,.44)


def vase(m):
    lathe(m,O,[(0,0),(.059,0),(.062,.006),(.067,.028),(.093,.088),(.095,.124),(.085,.16),(.048,.203),(.034,.232),
               (.034,.28),(.032,.283),(.028,.283),(.028,.233),(.044,.20),(.078,.155),(.086,.122),(.057,.028),(0,.01)],48)


@item
def branch_vase():
    vase('speckled glaze')
    for i,a in enumerate(angles(5)):
        p = V((.012*cos(a),.012*sin(a),.258))
        t = V((.243*cos(a),.244*sin(a),.38+.066*i))
        q = p+t*.44+V((-.035,.024,.02))
        bend(walnut,[(0,0,.01),p,q,p+t],.003,7)
        for j in range(5):
            f = .2*j
            b = q*(1-f)+(p+t)*f
            c = b+V((.094*cos(a+j*2.7),.075*sin(a+j*2.7),.093))
            tube(walnut,[b,c],[.0024,.001],6)
            for k in (0,1,2):
                start = c+(b-c)*k*.29
                leaf(greens[(j+k)%5],start,start+V((.067*cos(k*3+a),.055*sin(k*3+a),.041)),rng.uniform(.014,.026),.012,k-.6,steps=7)


@item
def dried_flowers():
    vase('clay')
    for i in range(19):
        a = i*2.4
        s = rng.uniform(.075,.22)
        p = V((.016*cos(a),.016*sin(a),.256))
        d = V((s*cos(a),s*sin(a),rng.uniform(.218,.457)))
        m = ('ivory',tint('wheat','c28b4c'),tint('reed','a47854'))[i%3]
        tube('oak',[(0,0,.036),p,p+d],.0019,6)
        with at(p+d,basis(d)):
            for j in range(18):
                a = j*2.4
                ball(m,(.009*cos(a),.009*sin(a),j*.006-.076),(.006,.005,.027),8,rot(a)@rot(.39,Y))
            rod(oak,(0,0,-.06),(0,0,.033),.0014,6)


@item
def waste_bin():
    m = tint('dusty blue enamel','637d84',.34)
    profile = [(.096,0),(.102,.003),(.104,.012),(.104,.021),(.105,.026),(.125,.273),(.128,.28),(.13,.3),(.128,.305),
               (.125,.305),(.124,.299),(.122,.281),(.121,.272),(.101,.025),(.1,.012),(.096,.009)]
    def ribbed(u,v):
        j = round(v*(len(profile)-1))
        r,z = profile[j]
        if j in (4,5,12,13):
            r += .0026*cos(tau*36*u)
        return (r*cos(tau*u),r*sin(tau*u),z)
    grid(m,ribbed,144,len(profile)-1,True)
    cyl(m,(0,0,.005),.099,.01,.002,56)
    for z,r in ((.014,.104),(.288,.128),(.305,.128)):
        ring(steel if z>.301 else m,(0,0,z),r,.0023,64)
    ring('rubber',(0,0,.004),.101,.003,48)

@item
def pedal_bin():
    cyl('rubber',(0,0,.019),.146,.038,.004,56)
    cyl(steel,(0,0,.299),.144,.535,.004,64)
    cyl(ink,(0,0,.566),.145,.015,.003,64)
    lathe(steel,(0,0,.571),[(0,0),(.15,0),(.151,.004),(.15,.022),(.142,.027),(.088,.032),(0,.032)],64)
    box(ink,(0,.144,.536),(.075,.048,.115),.004)
    cyl(steel,(0,.149,.582),.014,.093,axis=X)
    box(ink,(0,-.147,.043),(.058,.087,.022))
    box('rubber',(0,-.184,.049),(.117,.065,.018),.004)
    for i in range(5):
        box(steel,(0,-.208+.012*i,.058),(.103,.006,.003),.001)


@item
def broom_set():
    box('sage',(0,0,.007),(.289,.239,.014),.004)
    box('sage',(0,.114,.057),(.287,.018,.106),.004)
    for s in both:
        with at((s*.139,0,.011)):
            v = [(x,y,z) for x in (-.004,.004) for y,z in ((-.116,0),(.108,0),(.108,.094),(-.116,.008))]
            mesh('sage',v,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,4+(i+1)%4,4+i) for i in range(4)])
    box('rubber',(0,-.12,.0038),(.29,.021,.007))
    rod(steel,(0,.108,.074),(0,.108,.869),.0125,20)
    cyl('sage',(0,.108,.855),.018,.16)
    box(oak,(0,.009,.115),(.244,.057,.035),.004)
    for i in range(32):
        for j in range(3):
            x = .0073*(i-15.5)
            tube(('ash','oak','walnut')[(i+2*j)%3],[(x*1.093,j*.022-.036,.014),(x,j*.017-.012,.099)],[.0049,.0036],6)
    rod(oak,(0,.01,.126),(0,.01,1.26),.013,24)
    cyl('sage',(0,.01,.151),.02,.055)
    cyl('sage',(0,.01,1.239),.016,.069)
    ring('sage',(0,.01,1.293),.019,.005,24,8,Y)
    box('sage',(0,.055,.726),(.034,.11,.028),.004)


def plate(p,r=.128,axis=Z,m=cream):
    with at(p,basis(axis)):
        dish(m,O,r,.025,36)
        ring('sea',(0,0,.024),r*.986,.0014,36,6)


@item
def dish_rack():
    box('sage',(0,0,.012),(.449,.298,.024),.004)
    for s in both:
        for z in (.027,.106):
            rod(steel,(-.208,s*.129,z),(.208,s*.129,z),.0045)
        for x in (-.209,.209):
            if s>0:
                rod(walnut,(x,-.13,.106),(x,.13,.106),.009,16)
            rod(steel,(x,.13*s,.028),(x,.13*s,.108),.004)
    for i in range(9):
        x = -.18+i*.045
        bend(steel,[(x,-.13,.028),(x,-.084,.035),(x-.02,-.067,.112),(x-.02,.067,.112),(x,.084,.035),(x,.13,.028)],.0033,7,3)
        if 0<i<7:
            plate((x-.008,0,.145),.113,(1,0,.215),cream if i%2 else 'speckled glaze')


@item
def knife_block():
    with at((0,0,.015),rot(-.19,X)):
        box(walnut,(0,0,.108),(.171,.125,.212),.004)
        for i in range(5):
            x,y = (i-2)*.031,.024*(-1)**i
            h = .129-.009*i
            box(ink,(x,y,.214),(.009,.052,.003),.001)
            box(steel,(x,y,.222),(.003,.04,.019),.0008)
            box(brass,(x,y,.232),(.018,.031,.012),.002)
            box(ink,(x,y,.232+h/2),(.019,.028,h),.004)
            for z in (.253,.215+h):
                cyl(steel,(x,y,z),.003,.021,n=12,axis=X)
    box(walnut,(0,.012,.015),(.177,.148,.03),.004)


def jar(p,r,h,m,cap=oak):
    with at(p):
        lathe(glass,O,[(0,0),(r-.004,0),(r,.004),(r,h-.019),(r-.004,h-.012),(r-.005,h),(r-.008,h),(r-.008,h-.015),
                       (r-.003,h-.021),(r-.003,.007),(0,.006)],28)
        cyl(m,(0,0,h*.397),r-.0034,h*.70,.003,28)
        cyl(cap,(0,0,h+.006),r*.987,.019,.003,32)
        ring('rubber',(0,0,h-.003),r*.932,.0018,28,6)


spices = [tint('spice '+str(i),c,.88,'grain') for i,c in enumerate(('bb4824','d49524','56502b','d1ad7d','633323','e1d3b9'))]


@item
def kitchen_jars():
    for i,(x,y,h) in enumerate([(-.123,.034,.215),(.016,.052,.177),(.123,-.038,.134)]):
        jar((x,y,0),.065,h,spices[[3,5,4][i]],walnut)


def stockpot(p,r,h,m):
    with at(p):
        lathe(m,O,[(0,0),(r-.019,0),(r-.008,.004),(r,.017),(r,h-.008),(r+.004,h-.004),(r+.003,h),(r-.006,h),(r-.006,.017),(0,.008)],48)
        ring(steel,(0,0,h),r,.003,48)
        lathe(steel,(0,0,h),[(0,0),(r-.002,0),(r,.003),(r-.002,.007),(.074,.016),(.023,.021),(0,.021)],40)
        cyl(brass,(0,0,h+.026),.012,.013)
        cyl(ink,(0,0,h+.038),.026,.014,.003)
        for s in both:
            bend(steel,[(s*r*.94,-.04,h-.025),(s*(r+.041),-.035,h-.016),(s*(r+.048),0,h-.015),(s*(r+.041),.035,h-.016),(s*r*.94,.04,h-.025)],.007)


@item
def cooking_pots():
    stockpot((-.139,.078,0),.122,.162,'sea')
    stockpot((.144,-.074,0),.097,.098,'enamel')


def stemware(p):
    lathe(glass,p,[(0,0),(.033,0),(.035,.001),(.034,.003),(.01,.005),(.005,.01),(.0034,.02),(.0034,.087),
                    (.005,.095),(.012,.099),(.03,.106),(.041,.118),(.046,.135),(.046,.154),(.042,.175),(.033,.203),
                    (.032,.204),(.031,.203),(.041,.175),(.0445,.153),(.044,.134),(.039,.119),(.029,.109),(.011,.102),(0,.101)],36)


@item
def wine_glasses():
    stemware((-.051,.017,0))
    stemware((.051,-.017,0))


def mug(p,m,a=0):
    with at(p,a):
        lathe(m,O,[(0,0),(.03,0),(.032,.002),(.033,.006),(.039,.014),(.043,.087),(.042,.09),(.039,.09),(.038,.088),
                   (.035,.015),(.031,.009),(0,.009)],40)
        bend(m,[(.039,0,.069),(.059,0,.073),(.072,0,.061),(.069,0,.039),(.052,0,.025),(.036,0,.026)],.0064,12)
        ring('ivory',(0,0,.089),.0406,.0016,40)


@item
def coffee_mugs():
    mug((-.052,.015,0),'speckled glaze',3.76)
    mug((.052,-.018,0),'sea',.22)


@item
def table_for_two():
    for a in (0,pi):
        with at(r=a):
            box(cloth('flax placemat','c2a784'),(0,-.197,.002),(.46,.336,.004),.001,seg=1)
            plate((0,-.207,.004))
            plate((0,-.207,.0129),.093,m='speckled glaze')
            stemware((.178,-.089,.004))
            box(cloth('damask napkin','53746b'),(-.177,-.218,.008),(.078,.238,.009),.003)
            for s in both:
                with at((s*.177,-.22,.015 if s<0 else .007)):
                    box(steel,(0,-.036,0),(.015,.132,.005),.002,seg=1)
                    if s>0:
                        box(steel,(-.004,.063,0),(.022,.093,.0025),.001,seg=1)
                    else:
                        box(steel,(0,.033,0),(.024,.024,.004),.001,seg=1)
                        for j in range(4):
                            beam(steel,(.006*j-.009,.038,0),(.006*j-.009,.083,.003),.003,.002,.0006)


@item
def spice_rack():
    box(oak,(0,-.047,.013),(.488,.094,.026),.003)
    box(oak,(0,-.009,.079),(.455,.017,.106),.002)
    for s in both:
        box(oak,(s*.235,-.048,.078),(.018,.094,.104),.003)
    rod(brass,(-.239,-.089,.074),(.239,-.089,.074),.0045,20)
    for i in range(6):
        jar(((i-2.5)*.073,-.052,.026),.032,.106,spices[i],ink)


@item
def toilet_roll():
    for s in both:
        x = s*.076
        cyl(steel,(x,-.01,.121),.029,.02,axis=Y)
        rod(steel,(x,-.011,.121),(x,-.094,.121),.008,16)
    rod(steel,(-.084,-.088,.121),(.084,-.088,.121),.0182,24)
    lathe('paper',(0,-.088,.121),[(.019,-.055),(.061,-.055),(.062,-.054),(.062,.054),(.061,.055),(.019,.055),(.019,-.055)],64,X)
    lathe('cork',(0,-.088,.121),[(.018,-.056),(.019,-.056),(.019,.056),(.018,.056),(.018,-.056)],32,X)
    grid('paper',lambda u,v:((u-.5)*.109,-.15-.012*(1-v)**2-.002*sin(7*u)*(1-v),v*.122+.003*cos(u*4)),20,16)


@item
def soap_set():
    lathe('speckled glaze',(-.054,0,0),[(0,0),(.033,0),(.04,.006),(.04,.114),(.038,.123),(.018,.134),(0,.134)],40)
    cyl(brass,(-.054,0,.141),.019,.022)
    cyl(steel,(-.054,0,.163),.007,.026)
    cyl(brass,(-.054,0,.179),.014,.012)
    bend(brass,[(-.054,0,.18),(-.084,-.017,.18),(-.106,-.027,.174)],.005)
    lathe('sea',(.052,0,0),[(0,0),(.035,0),(.039,.004),(.044,.102),(.042,.106),(.039,.106),(.035,.009),(0,.009)],40)
    for i in both:
        with at((.052,i*.008,.009),rot(.216*i,Y)):
            box('ash',(0,0,.083),(.011,.009,.165),.004)
            box(oak,(0,0,.168),(.013,.006,.036),.002)
            for j in range(6):
                box('ivory',(0,-.006,.157+.005*j),(.011,.011,.004),.001,seg=1)


@item
def umbrella_stand():
    lathe('sea',O,[(0,0),(.111,0),(.116,.005),(.116,.4),(.114,.404),(.108,.404),(.107,.018),(0,.018)],48)
    for z in (.032,.39):
        ring(brass,(0,0,z),.116,.0025,48)
    for i,m in enumerate((cloth('navy canopy','283d54'),cloth('amber canopy','cc8343'))):
        s = i*2-1
        with at((s*.028,0,.019),rot(s*.104,Y)):
            rod(steel,O,(0,0,.795),.007)
            def pleats(u,v):
                a = u*tau
                r = (.008+.043*v**.7)*(1+.144*sin(9*a+v*6))
                return (r*cos(a),r*sin(a),.04+.634*v+.024*v**4*sin(9*a+v*6))
            grid(m,pleats,54,20,True,scale=(2,4))
            cyl(m,(0,0,.55),.051,.029)
            cyl(brass,(0,0,.735),.013,.031)
            tube(walnut,[(0,0,.748)]+[(s*.052*(1-cos(a)),0,.816+.052*sin(a)) for a in np.linspace(0,pi,23)]+[(s*.104,0,.789)],.013,12)


@item
def coat_tree():
    cyl(ink,(0,0,.018),.172,.036,.004,56)
    cyl(brass,(0,0,.046),.04,.025,.003)
    rod(oak,(0,0,.046),(0,0,1.753),.026,24)
    ball(oak,(0,0,1.752),.026)
    for i in range(8):
        with at((0,0,.853+i*.112),i*2.4):
            rod(oak,(0,0,0),(.177,0,.159),.014,16)
            ball(walnut,(.18,0,.161),.023,16)
            rod(brass,(.036,0,.032),(.046,0,.041),.0148,16)


@item
def key_tray():
    dish('sea',O,.126,.026)
    ring(steel,(-.039,0,.014),.024,.0019,40)
    for i in range(3):
        with at((-.016,-.009,.013+.0026*i),.56*i-.43):
            m = (brass,steel,'bronze')[i]
            ring(m,(.012,0,0),.013,.0032,24)
            box(m,(.044,0,0),(.05,.009,.0029),.001,seg=1)
            for j in range(4):
                box(m,(.064-j*.006,-.005,0),(.003,.005+.004*(j%2),.0026),.0007,seg=1)
    ball(tint('leather','79432c',.61),(-.068,.036,.016),(.036,.021,.006),20,rot(-.85))


@item
def bicycle():
    m = tint('petrol enamel','2e6b6d',.33)
    rear,front = (-.54,0,.345),(.54,0,.345)
    seat,crank,head,stem = (-.24,0,.796),(-.102,0,.302),(.327,0,.79),(.368,0,.678)
    for x in (-.54,.54):
        p = (x,0,.345)
        ring('rubber',p,.322,.023,64,10,Y)
        ring('ivory',p,.311,.012,64,6,Y)
        ring(steel,p,.296,.009,64,6,Y)
        cyl(steel,p,.026,.119,n=20,axis=Y)
        for j,a in enumerate(angles(28)):
            t = a+.49*(-1)**(j//2)
            tube(steel,[(x+.024*cos(t),.034*(-1)**j,.345+.024*sin(t)),(x+.296*cos(a),0,.345+.296*sin(a))],.00125,5)
    for a,b,r in ((seat,crank,.018),(seat,head,.016),(crank,stem,.021),(head,stem,.025)):
        rod(m,a,b,r,16)
    for s in both:
        p = (-.54,.049*s,.345)
        rod(m,p,seat,.009)
        rod(m,p,crank,.011)
        bend(m,[stem,(.39,.05*s,.61),(.48,.05*s,.396),(.54,.05*s,.345)],.012)
    rod(steel,seat,(-.278,0,.923),.013)
    ball(walnut,(-.26,0,.927),(.133,.077,.032),24)
    rod(steel,head,(.282,0,.936),.014)
    rod(steel,(.282,0,.936),(.378,0,.959),.013)
    for s in both:
        bend(steel,[(.378,0,.959),(.378,.118*s,.96),(.351,.17*s,1.018),(.277,.244*s,1.025)],.012)
        rod(walnut,(.309,.215*s,1.022),(.22,.298*s,1.025),.018)
        bend(ink,[(.319,.204*s,1.022),(.386,.172*s,.932),(.398,.086*s,.755),(.401,.049*s,.612)],.0026,6)
        cyl(steel,(-.102,.052*s,.302),.023,.061,n=16,axis=Y)
        rod(steel,(-.102,.079*s,.302),(-.102+s*.12,.079*s,.302+s*.12),.009)
        box(ink,(-.102+s*.12,.127*s,.302+s*.12),(.074,.109,.02),.003,seg=1)
    ring(ink,(-.102,-.058,.302),.091,.008,40,6,Y)
    for a in angles(5):
        tube(steel,[(-.102+.015*cos(a),-.058,.302+.015*sin(a)),(-.102+.091*cos(a),-.058,.302+.091*sin(a))],.006,6)
    ring(steel,(-.54,-.056,.345),.042,.005,24,6,Y)
    for s in both:
        tube(ink,[(-.54,-.056,.345+.042*s),(-.102,-.058,.302+.091*s)],.004,6)
    rod(ink,(-.29,0,.327),(-.39,.16,.005),.007)


@item
def folding_ladder():
    for s in both:
        for t in both:
            beam(steel,(s*.222,t*.362,.019),(s*.184,t*.013,1.337),.044,.03)
            box('rubber',(s*.222,t*.36,.028),(.054,.051,.056),.004)
        cyl('brick',(s*.185,0,1.316),.058,.062,axis=X)
        cyl(steel,(s*.185,0,1.316),.017,.068,axis=X)
        beam(ink,(s*.218,-.18,.699),(s*.218,.18,.699),.017,.023)
    for i in range(5):
        z = .227+i*.231
        y = -.367+.265*z
        w = .432-.054*z
        box(steel,(0,y,z),(w,.105,.027),.003)
        for j in range(3):
            box('rubber',(0,y+(j-1)*.028,z+.014),(w*.92,.009,.003),.001,seg=1)
        if i%2==0:
            beam(steel,(-w/2,-y,z),(w/2,-y,z),.033,.026)
    box('brick',(0,0,1.369),(.411,.145,.035),.004)


@item
def suitcase():
    m = tint('moss luggage shell','53685f',.39)
    for s in both:
        box(m,(0,s*.063,.39),(.428,.121,.642),.032,seg=5)
        for i in range(7):
            box(m,((i-3)*.052,s*.122,.389),(.019,.016,.543),.007,seg=2)
        for t in both:
            x,y = s*.171,t*.079
            cyl(ink,(x,y,.068),.025,.046,n=20)
            cyl('rubber',(x,y,.031),.031,.04,n=20,axis=X)
            cyl(steel,(x,y,.031),.013,.043,n=16,axis=X)
    box('rubber',(0,0,.39),(.426,.014,.638),.007)
    for s in both:
        rod(steel,(s*.083,.083,.697),(s*.083,.083,.958),.009)
    box(ink,(0,.083,.96),(.202,.033,.03),.004)
    bend(ink,[(-.077,-.048,.705),(-.06,-.048,.737),(.06,-.048,.737),(.077,-.048,.705)],.012)


def foliage(species,i):
    def veins(u,v):
        x = abs(u-.5)*2
        t = v-.19*x+.037*x*x
        q = abs((t*9+.5)%1-.5)
        light = 1+.13*u+.12*np.sin(v*3.4)-.12*x+.035*np.cos(t*57)
        light += np.exp(-q*q*300)*.27*(1-x)**.5+.59*np.exp(-x*x*1600)
        if species=='pothos':
            light += .65*(np.sin(22*t+9*u)+np.sin(41*u+7*v)>1.37)
        if species=='paradise':
            light += .085*np.sin(279*t)
        return rgb(['365a2b','426533','285338','547635'][i%4])*light[:,:,None]
    return picture(species+' blade '+str(i%4),veins,256,.48)


@item
def fiddle_fig():
    pot(0,0,0,.194,.348)
    trunk = [(0,0,.307),(.037,.014,.59),(.032,0,.822),(-.013,.023,1.008),(.037,.03,1.45)]
    tube(walnut,trunk,[.025,.019,.015,.012,.007],14)
    for j,a in enumerate((.64,2.74,4.5,1.2)):
        start = V(trunk[1+j%3])
        tip = V((.19*cos(a),.194*sin(a),[1.295,1.641,1.48,1.805][j]))
        if j==3:
            start = V(trunk[-1])
        tube(walnut,[start,(start+tip)*.5+V((.02,-.02,0)),tip],[.014,.009,.004],10)
        for i in range(7):
            t = .094+i*.15
            p = (1-t)*start+tip*t+V((.02,-.02,0))*(1-abs(2*t-1))
            b = a+i*2.4
            k = rng.uniform(.188,.306)
            d = V((cos(b),sin(b),-.52+.15*i))
            base = p+d*.064+V((0,0,.038))
            tube(greens[0],[p,base],[.004,.0025])
            leaf(foliage('fig',i+j),base,base+d*k,k*.403,k*.29,rng.uniform(-.68,.68),'fig',16)


@item
def pothos():
    pot(0,0,.626,.136,.183,'clay')
    rose(1.561,.046)
    ring(ink,(0,0,1.482),.04,.005,24,6,Y)
    for a in angles(3):
        tube('linen',[(.129*cos(a),.129*sin(a),.775),(.138*cos(a),.138*sin(a),.83),(0,0,1.467)],.004)
    for j,a in enumerate(angles(8)):
        length = rng.uniform(.41,.81)
        q = V((.18*cos(a),.18*sin(a),.864))
        path = [(.039*cos(a),.039*sin(a),.78),(.116*cos(a),.116*sin(a),.89)]
        for i in range(11):
            t = i/10
            p = q+V((.03*sin(t*7+a),.027*sin(8*t+2*a),-length*t))
            path.append(p)
            b = a+(-1)**i*.99
            l = .122-.046*t
            d = V((l*cos(b),l*sin(b),-.058-t*.045))
            leaf(foliage('pothos',i),p,p+d,l*.396,.019,rng.uniform(-.6,.6),'heart',10)
        tube(greens[0],path,.0023,6)
    rosette((0,0,.797),.157,21)


@item
def paradise():
    pot(0,0,0,.181,.328,'sea')
    for i in range(14):
        a = i*2.4
        d = V((cos(a),sin(a),0))
        h = .401+i*.064
        p = d*rng.uniform(.015,.089)+V((0,0,.29))
        b = p+d*(.24-i*.014)+V((0,0,h))
        tube(greens[i%4],[p,p*.42+b*.58-d*.06,b],[.012,.008,.005],10)
        tip = b+d*(.472-.018*i)+V((0,0,.085+.037*i))
        leaf(foliage('paradise',i),b,tip,rng.uniform(.101,.146),.142,.65*sin(i),steps=22)


@item
def cactus_group():
    pot(0,0,0,.164,.147,'clay')
    for i,(x,y,r,h) in enumerate([(-.052,.052,.062,.324),(.063,.016,.054,.228),(-.035,-.069,.046,.146)]):
        with at((x,y,.127),rot((i-1)*.097,Y)):
            def rib(u,v):
                a = u*tau
                s = min(1,(1-v)*h/r)
                k = max(.002,r*(.951+.048*cos(12*a))*sqrt(1-(1-s)**2))
                return (k*cos(a),k*sin(a),h*v)
            grid(greens[i+1],rib,60,20,True)
            mesh(greens[i+1],[rib(j/60,1) for j in range(60)],[list(range(60))])
            for j,a in enumerate(angles(12)):
                for t in np.linspace(.18,.91,6):
                    p = V(rib(j/12,t))
                    ball('ivory',p,.0023,6)
                    tube('ivory',[p,p+V((.007*cos(a),.007*sin(a),.008))],[.0012,.00016],4)
            for j,a in enumerate(angles(9)):
                ball('brick' if i==1 else 'ochre',(.011*cos(a),.011*sin(a),h),(.006,.004,.012),10,rot(a)@rot(.83,Y))


@item
def herbs():
    box(oak,(0,0,.008),(.486,.169,.016),.004)
    for j,x in enumerate((-.157,0,.157)):
        pot(x,0,.016,.069,.113,('clay','speckled glaze','sage')[j])
        for i in range(9):
            a = i*2.4
            d = V((cos(a),sin(a),0))
            p = V((x,0,.114))+d*.029
            b = p+d*.04+V((0,0,rng.uniform(.08,.173)))
            tube(greens[0],[p,b],.0015,6)
            for k in range(7):
                q = p+(b-p)*(.28+.12*k)
                c = a+k*2.63
                leaf(greens[(j+k)%5],q,q+V((.044*cos(c),.044*sin(c),.017+.019*j)),[.019,.013,.004][j],.013,.35*sin(k),steps=6)


@item
def lavender():
    box('clay',(0,0,.096),(.68,.229,.192),.004)
    box('soil',(0,0,.194),(.648,.203,.008),.003)
    for s in both:
        box('clay',(0,.111*s,.187),(.696,.019,.052),.003)
        box('clay',(.338*s,0,.187),(.02,.211,.052),.003)
    for j in range(5):
        for i in range(11):
            a = i*2.4+j
            d = V((cos(a),sin(a),0))
            p = V(((j-2)*.124,.012*cos(i),.195))+d*.031
            b = p+d*rng.uniform(.024,.105)+V((0,0,rng.uniform(.184,.316)))
            tube(greens[1],[p,b],.0018,5)
            for k in range(3):
                q = p+(b-p)*(.32+k*.14)
                leaf('sage',q,q+d*.064*(-1)**k+V((0,0,.054)),.006,.009,steps=4)
            with at(b,basis(b-p)):
                for k in range(8):
                    a = 2.39*k
                    m = tint('lavender '+str(k%3),('57416f','806898','aa8ab0')[k%3],.7)
                    ball(m,(.004*cos(a),.004*sin(a),.007*k-.041),(.005,.006,.009),8,rot(a)@rot(.36,Y))


@item
def toy_kitchen():
    for s in both:
        for t in both:
            cyl(oak,(s*.337,t*.139,.053),.025,.106,n=16)
    box('sage',(0,0,.325),(.754,.349,.48),.004)
    box('ash',(0,0,.574),(.794,.381,.035),.004)
    box('ash',(0,.164,.768),(.76,.024,.358),.004)
    box('sage',(0,.105,.946),(.792,.153,.028),.004)
    for i in range(2):
        with at((-.188+i*.376,-.185,.281)):
            box('enamel' if i else 'sage',O,(.357,.027,.356),.004)
            if not i:
                box(ink,(0,-.017,-.02),(.288,.014,.225),.004)
                box('slate',(0,-.024,-.021),(.24,.004,.177),.002)
            for s in both:
                rod(brass,(s*.102,0,.125),(s*.102,-.058,.125),.009)
            rod(oak,(-.124,-.055,.125),(.124,-.055,.125),.013,16)
    for x in (-.299,-.185,-.071):
        cyl(oak,(x,-.19,.511),.035,.043,n=24,axis=Y)
        box('clay',(x,-.214,.524),(.007,.005,.025))
    for i,x in enumerate((-.281,-.106)):
        y = -.034+.058*i
        cyl(ink,(x,y,.596),.079,.01,n=32)
        for r in (.036,.061):
            ring('brick',(x,y,.602),r,.003,32,6)
    dish(steel,(.187,-.021,.591),.132,.056)
    bend(steel,[(.189,.124,.592),(.189,.124,.768),(.189,.025,.791),(.189,-.019,.74)],.013,10)
    rod(brass,(-.34,.099,.863),(.053,.099,.863),.006)
    for x in (-.33,.044):
        rod(brass,(x,.089,.863),(x,.161,.863),.009)
    for i in range(3):
        x = -.27+.12*i
        ring('rubber',(x,.099,.843),.021,.003,16,6,X)
        rod(oak,(x,.099,.83),(x,.099,.723),.008)
        ball(('ochre','clay','sea')[i],(x,.099,.699),(.03,.013,.04),14)


@item
def block_castle():
    for s in both:
        for t in both:
            with at((.162*s,.116*t,0)):
                for j in range(3):
                    box(('ash','sage',oak)[j],(0,0,.038+j*.076),(.078,.078,.0763),.0025)
                cyl('ash',(0,0,.257),.042,.058,.002,24)
                lathe('brick' if s==t else 'sea',(0,0,.286),[(0,0),(.059,0),(.06,.002),(.003,.103),(0,.104)],28)
        for i in range(2):
            box('ash' if i else 'ochre',(.163*s,0,.034+i*.068),(.073,.154,.0683),.002)
            box(oak if i else 'sage',(.091*s,-.116,.039+i*.078),(.062,.076,.0783),.002)
    box('ash',(0,.116,.041),(.244,.078,.0823))
    box('clay',(0,.116,.123),(.244,.078,.0823))
    box('ash',(0,-.116,.184),(.243,.076,.0563),.0025)
    for i in range(3):
        box(('ochre','clay','sage')[i],((i-1)*.094,-.116,.2339),(.047,.069,.044))


@item
def toy_chest():
    for x in (-.311,.311):
        for y in (-.163,.163):
            cyl(oak,(x,y,.052),.031,.104,n=20)
    box('sage',(0,0,.239),(.732,.421,.353),.004)
    for j in range(6):
        box('sage',((j-2.5)*.118,-.213,.235),(.114,.012,.323),.004)
    box(oak,(0,0,.434),(.761,.448,.038),.004)
    for s in both:
        box('bronze',(s*.249,.209,.41),(.066,.016,.061))
        for x in (-.059,.059):
            rod(brass,(s*.356,x,.332),(s*.392,x,.332),.009)
        rod(oak,(s*.393,-.071,.332),(s*.393,.071,.332),.014)
    box(walnut,(0,-.218,.39),(.132,.015,.039),.004)
    for i,m in enumerate(('ivory','ochre','clay','sea','ivory')):
        x = (i-2)*.124
        z = .288+.017*abs(i-2)
        mesh(m,[(x-.056,-.222,z),(x,-.223,z-.087),(x+.056,-.222,z)],[(0,1,2)])
    bend('linen',[(-.355,-.222,.362),(-.21,-.223,.303),(0,-.222,.285),(.21,-.223,.303),(.355,-.222,.362)],.003)


@item
def teepee():
    m = cloth('cotton duck','e2d4b7')
    base = [V((.713*cos(a-pi*.3),.713*sin(a-pi*.3),.008)) for a in angles(5)]
    for p in base:
        rod('ash',p,(-p[0]*.135,-p[1]*.135,1.809),.018,16)
    for i,p in enumerate(base):
        q = base[(i+1)%5]
        def tent(u,v):
            f = p*(1-u)+q*u
            return f*(1-.917*v+.023*sin(u*8*pi)*(1-v)*sin(pi*u))+V((0,0,.011+1.438*v+.019*sin(pi*u)*(1-v)**4))
        for side in (both if i==4 else [0]):
            def panel(u,v):
                if side:
                    gap = .404*max(0,1-v*1.45)**.63
                    u = u*(.5-gap)+(.5+gap if side>0 else 0)
                return tent(u,v)
            grid(m,panel,26,20,scale=(5,9))
            if side:
                tube('clay',[panel(0 if side>0 else 1,t) for t in np.linspace(0,.69,30)],.009)
            for t in (.113,.155):
                grid(cloth('indigo band','486073'),lambda u,v:panel(u,t+.027*v)*V((1.003,1.003,1)),26,2)
    for h in range(6):
        ring('linen',(0,0,1.492+.014*h),.063-.005*h,.008,28,6)
    with rest(.001):
        cushion(cloth('tent pad','b87255'),(0,0,.052),(.944,.911,.10))


@item
def rocking_horse():
    for s in both:
        points = [(x,.151*s,.024+.441*x*x) for x in np.linspace(-.47,.47,36)]
        tube(walnut,points,.024,12)
        for t in both:
            beam(oak,(.252*t,.151*s,.059),(.152*t,.068*s,.388),.054,.046,.004)
            cyl(brass,(.247*t,.175*s,.071),.012,.009,n=12,axis=Y)
    for x in (-.248,.248):
        rod(oak,(x,-.169,.064),(x,.169,.064),.017)
    ball(oak,(0,0,.39),(.289,.114,.124),32)
    ball(oak,(.198,0,.522),(.098,.078,.205),24,rot(.36,Y))
    ball(oak,(.298,0,.671),(.146,.08,.086),28,rot(.26,Y))
    ball('ash',(.398,0,.638),(.071,.074,.061),20)
    for s in both:
        ball(walnut,(.239,s*.043,.757),(.024,.017,.061),14,rot(-.19,Y))
        ball(ink,(.33,s*.073,.695),.012,14)
        ball(walnut,(.439,s*.049,.652),.009,12)
    rod(walnut,(.24,-.187,.619),(.24,.187,.619),.016,20)
    cushion(cloth('saddle','a34835'),(-.041,0,.487),(.291,.212,.065))
    for j in range(8):
        y = (j-3.5)*.007
        bend(walnut,[(-.246,y,.435),(-.325,y,.405),(-.36,y,.341),(-.37+.018*sin(j),y,.244)],.006,6)
        ball(walnut,(.102+j*.014,0,.516+.03*j),(.027,.047,.043),12)


def contour(m,p,w,d,profile,power=.36,n=64):
    def path(u,v):
        k,z = profile[round(v*(len(profile)-1))]
        x,y = [copysign(abs(a)**power,a) for a in (cos(u*tau),sin(u*tau))]
        return (w*x*k/2,d*y*k/2,z)
    with at(p):
        grid(m,path,n,len(profile)-1,True,scale=(9,2))


@item
def cat_tree():
    fur = cloth('oatmeal sherpa','d0bda7')
    sisal = cloth('sisal rope','bd945f')
    box(fur,(0,0,.03),(.67,.49,.06),.014,seg=3)
    for x,y,h in ((-.161,.04,.61),(.169,-.04,.416),(.139,.109,.902)):
        cyl(sisal,(x,y,.058+h/2),.048,h,.003,28)
        for z in np.linspace(.066,.052+h,14):
            ring(sisal,(x,y,z),.048,.0019,18,5)
    for x,y,z in ((.167,-.045,.491),(-.164,.042,.687),(.139,.099,.98)):
        box(fur,(x,y,z),(.379,.316,.052),.016,seg=3)
    cushion(fur,(.139,.099,1.035),(.36,.294,.075))
    tube('linen',[(.279,-.037,.963),(.279,-.037,.699)],.003)
    ball(cloth('wool pom','a85846'),(.279,-.037,.677),.038,16)


@item
def litter_box():
    def shell(m,profile):
        n = 80
        def section(u,v):
            r,h = profile[round(v*(len(profile)-1))]
            a = tau*u
            x,y = [copysign(abs(t)**.38,t) for t in (cos(a),sin(a))]
            dip = .079*max(0,-sin(a))**6*min(1,h/.143)
            return (.277*r*x,.213*r*y,h-dip)
        grid(m,section,n,len(profile)-1,True)
    shell('sage',[(.84,.002),(.872,.006),(.889,.015),(.982,.17),(.987,.185),(.973,.192),(.936,.19),(.924,.17),(.852,.02),(.827,.014)])
    shell('enamel',[(.965,.154),(.998,.155),(1,.16),(.996,.195),(.989,.204),(.97,.208),(.906,.208),(.898,.204),(.894,.181),(.908,.178),(.927,.181)])
    def fill(m,z,rx,ry):
        rim = [(rx*copysign(abs(cos(t))**.38,cos(t)),ry*copysign(abs(sin(t))**.38,sin(t)),z) for t in angles(80)]
        mesh(m,rim+[(0,0,z)],[(i,(i+1)%80,80) for i in range(80)])
    fill('sage',.002,.235,.18)
    sand = tint('clumping litter','bdb3a2',.93,'grain')
    fill(sand,.069,.245,.189)
    for i in range(106):
        ball(sand,(rng.uniform(-.217,.217),rng.uniform(-.151,.151),.069),(.008,.006,.004),8)
    with at((.154,.181,.202),rot(.13,Y)):
        box('sea',(0,0,.022),(.018,.014,.145),.004)
        bend('sea',[(0,0,0),(0,.008,.017),(0,.029,.017),(0,.032,-.021)],.006,6)
        box('sea',(0,-.01,-.074),(.086,.025,.08),.004)
        for i in range(6):
            box(ink,((i-2.5)*.013,-.023,-.076),(.005,.002,.051),.001,seg=1)

@item
def dog_bed():
    canvas = cloth('denim dog bed','435e73')
    def bolster(u,t):
        a,b = u*tau,t*tau
        x,y = [copysign(abs(q)**.65,q) for q in (cos(a),sin(a))]
        k = .809+.192*cos(b)+.006*sin(a*17+b*2)+.004*sin(a*34-b)
        h = .102*(1-.504*max(0,-sin(a))**6+.17*sin(a))
        return (.478*x*k,.36*y*k,.009+h*(1+sin(b))*(1+.014*sin(13*a+b)))
    grid(canvas,bolster,120,28,True,scale=(16,4))
    tube('linen',[bolster(t,.165) for t in np.arange(144)/144],.004,8,True)
    contour(canvas,(0,0,.003),.806,.599,[(.02,0),(.96,0),(.99,.007),(.98,.023),(.015,.024)],.67)
    cushion(cloth('fleece','d5c2a8'),(0,.014,.076),(.724,.537,.128),tuft=.29)
    for s in both:
        with at((.15*s,.023,.135)):
            ball('linen',O,(.019,.019,.007),12)
    with at((.333,-.304,.084),.542):
        box(walnut,O,(.077,.009,.034),.004)
        for x in (-.028,.028):
            cyl(brass,(x,-.005,0),.003,.002,n=12,axis=Y)

@item
def pet_bowls():
    box('sage',(0,0,.004),(.478,.253,.008),.004,seg=3)
    for s in both:
        with at((s*.113,0,.008)):
            lathe('sea',O,[(0,0),(.101,0),(.104,.004),(.086,.067),(.084,.072),(.076,.072),(.063,.013),(0,.013)],48)
            lathe(steel,O,[(0,.014),(.062,.014),(.075,.069),(.08,.07),(.08,.073),(.073,.073),(.061,.018),(0,.018)],36)
            ring('rubber',(0,0,.005),.103,.003)
    cyl('water',(.113,0,.045),.066,.031,.002)
    brown = tint('kibble','754229',.89)
    for i in range(88):
        a,r = i*2.4,sqrt(i/88)*.059
        ball(brown,(-.113+r*cos(a),r*sin(a),.048+.027*(1-r/.059)),(.008,.007,.006),8,rot(a))


@item
def aquarium():
    box(ink,(0,0,.017),(.627,.318,.034),.004)
    box(ink,(0,0,.373),(.629,.322,.041),.004)
    for s in both:
        box(glass,(0,s*.15,.193),(.605,.006,.326),.001)
        box(glass,(s*.3,0,.193),(.006,.293,.326),.001)
    box('water',(0,0,.18),(.593,.292,.284),.002)
    box('glow LED',(0,0,.352),(.551,.054,.012))
    box(tint('aquarium gravel','aa916d',.95,'grain'),(0,0,.051),(.592,.291,.036),.004)
    for i in range(18):
        x,y = rng.uniform(-.244,.243),rng.uniform(-.092,.091)
        ball(('walnut','slate','ivory')[i%3],(x,y,.074),(.043,.027,rng.uniform(.016,.055)),12,rot(i))
    for x in (-.216,-.172,.082,.224):
        for j in range(8):
            p = V((x,.062,.064))
            q = p+V((.059*cos(2.4*j),.047*sin(2.4*j),rng.uniform(.092,.236)))
            leaf(greens[j%5],p,q,.015,.024,j*.43,steps=7)
    for i in range(5):
        with at((-.195+.093*i,-.063+.048*sin(i),.179+.062*sin(2.3*i)),pi*(i%2)+.25*sin(i)):
            ball('ochre',O,(.036,.012,.017),16)
            ball('clay',(-.033,0,0),(.018,.003,.014),12)
            for s in both:
                ball(ink,(.022,.009*s,.003),.0026,8)


@item
def parasol():
    cyl(ink,(0,0,.034),.271,.068,.004,48)
    cyl(steel,(0,0,.128),.038,.165)
    rod('teak',(0,0,.12),(0,0,2.486),.023,24)
    for i in range(10):
        a = i*tau/10
        with at(r=a):
            def cloth_edge(u,v):
                a = (u-.5)*tau/10
                r = .017+v*(1.19+.034*cos(tau*u))
                return (r*cos(a),r*sin(a),2.489-.32*v-.073*v**2-.054*sin(pi*u)*sin(pi*v))
            m = 'linen' if i%2 else cloth('ochre canvas','c99446')
            grid(m,cloth_edge,11,13,scale=(4,7))
            grid(m,lambda u,v:V(cloth_edge(u,1))-V((0,0,v*(.092+.042*sin(pi*u)))),11,3,scale=(4,1))
            tube('teak',[V(cloth_edge(0,t))-V((0,0,.011)) for t in np.linspace(0,1,15)],.009,8)
            rod('teak',(0,0,1.951),V(cloth_edge(0,.49))-V((0,0,.016)),.009)
    cyl(brass,(0,0,1.944),.049,.075)
    ball('teak',(0,0,2.499),(.041,.041,.049))


@item
def sun_lounger():
    for s in both:
        box('teak',(.314*s,0,.269),(.048,1.941,.087),.004)
        beam('teak',(.31*s,-.764,0),(.31*s,-.764,.252),.065,.063)
        cyl('rubber',(.346*s,.767,.115),.115,.056,.004,36,X)
        cyl('teak',(.346*s,.767,.115),.084,.063,.003,28,X)
        rod(steel,(s*.306,.767,.115),(s*.306,.767,.262),.023)
        rod('teak',(.255*s,.849,.292),(.255*s,.645,.615),.022)
    for j in range(13):
        box('teak',(0,-.92+.092*j,.31),(.62,.085,.034),.004,seg=1)
    cushion('linen',(0,-.365,.377),(.636,1.198,.114),cord='sage')
    with at((0,.245,.327),rot(.7,X)):
        for j in range(8):
            box('teak',(0,.05+j*.095,0),(.625,.087,.039),.003,seg=1)
        for s in both:
            box('teak',(.261*s,.38,-.031),(.04,.763,.049),.004,seg=1)
        cushion('linen',(0,.383,.065),(.636,.76,.11),cord='sage')
        cushion(cloth('sea mist','68908b'),(0,.626,.156),(.46,.205,.094))


@item
def kettle_bbq():
    lathe(ink,O,[(0,.484),(.092,.484),(.16,.518),(.217,.571),(.258,.647),(.278,.731),(.278,.77),(0,.77)],64)
    lathe(ink,O,[(0,.776),(.281,.776),(.28,.805),(.259,.866),(.22,.913),(.156,.941),(.081,.956),(0,.96)],64)
    ring(steel,(0,0,.773),.279,.008,56)
    cyl(steel,(0,0,.445),.106,.078,.003)
    for s in both:
        x = s*.218
        rod(steel,(x*.62,.084,.535),(x,.151,.088),.017,16)
        cyl('rubber',(x,.151,.09),.09,.054,.004,32,X)
        cyl('enamel',(x,.151,.09),.062,.061,.003,28,X)
        bend(steel,[(s*.262,-.084,.71),(s*.337,-.084,.722),(s*.337,.084,.722),(s*.262,.084,.71)],.01)
        rod(walnut,(s*.337,-.083,.722),(s*.337,.083,.722),.023)
    rod(steel,(0,-.147,.551),(0,-.259,.013),.018)
    cyl('rubber',(0,-.259,.014),.025,.028)
    ring(steel,(0,.011,.205),.212,.005)
    for i in range(-4,5):
        x = i*.042
        d = sqrt(.212**2-x*x)
        rod(steel,(x,.011-d,.205),(x,.011+d,.205),.003)
    bend(steel,[(-.081,0,.95),(-.081,0,1.01),(.081,0,1.01),(.081,0,.95)],.011)
    rod(walnut,(-.086,0,1.01),(.086,0,1.01),.022)
    with at((.113,-.121,.939),basis((.35,-.34,1))):
        cyl(steel,O,.046,.006)
        for a in angles(4):
            cyl(ink,(.027*cos(a),.027*sin(a),.003),.008,.003,n=16)


@item
def raised_bed():
    for s in both:
        for t in both:
            box('teak',(.568*s,.269*t,.213),(.064,.064,.426),.004)
        for j in range(4):
            box(oak,(0,.302*s,.056+j*.099),(1.201,.036,.096),.003,seg=1)
            box(oak,(.6*s,0,.056+j*.099),(.035,.567,.096),.003,seg=1)
        for x in (-.56,.56):
            for z in (.063,.362):
                cyl(steel,(x,s*.321,z),.006,.005,n=10,axis=Y)
    box('soil',(0,0,.337),(1.173,.566,.059),.003)
    for i in range(5):
        p = V(((i-2)*.224,-.125,.364))
        rosette(p,.124+.016*sin(i*2),7)
    for x in (-.388,0,.388):
        rod('ash',(x,.213,.35),(x,.213,.889),.013,12)
        path = [(x,.117,.361),(x+.035,.172,.561),(x-.036,.168,.687),(x,.204,.864)]
        tube(greens[1],path,[.009,.006,.005,.003],7)
        for i in range(3):
            a = V(path[i])
            b = V(path[i+1])
            for j in range(3):
                p = a+(b-a)*((j+1)/4)
                k = (-1)**(j+i)
                q = p+(.119*k,-.068,.038)
                tube(greens[0],[p,q],.0023,5)
                leaf(greens[(i+j)%4],q,q+(.063*k,-.028,-.041),.031,.02,.052,steps=5)
                if j!=2:
                    leaf(greens[(i+j+1)%4],(p+q)*.5,q+(.004,-.056,-.011),.026,.016,.3,steps=4)
                if j==1:
                    ball('brick' if i!=2 else 'ochre',q-(0,0,.036),(.037,.037,.039),12)
                    for phi in angles(3):
                        leaf(greens[0],q,q+(.023*cos(phi),.023*sin(phi),-.006),.006,.005,steps=3)
    for z in (.56,.792):
        tube('linen',[(-.39,.204,z),(.39,.204,z)],.004)

@item
def garden_swing():
    for s in both:
        for t in both:
            beam('teak',(.918*s,.643*t,.012),(.918*s,.043*t,1.898),.083,.079,.004)
        beam('teak',(.918*s,-.396,.774),(.918*s,.396,.774),.064,.063)
        for t in both:
            rod('linen',(.68*s,0,1.869),(.68*s,t*.273,.405),.009)
        ring(steel,(.68*s,0,1.806),.049,.008,24,6,X)
        box('teak',(.68*s,0,.422),(.067,.623,.063),.004)
        rod('teak',(.68*s,-.208,.434),(.68*s,-.208,.69),.028)
        box('teak',(.68*s,0,.69),(.072,.597,.047),.004)
        beam('teak',(.68*s,.242,.411),(.68*s,.341,1.017),.052,.054)
    box('teak',(0,0,1.89),(2.105,.117,.139),.004)
    for j in range(6):
        box('teak',(0,-.252+.098*j,.456),(1.401,.091,.032),.004,seg=1)
        box('teak',(0,.243+.016*j,.519+.088*j),(1.395,.038,.083),.003,rot(-.16,X),1)
    m = cloth('pine canvas','587366')
    cushion(m,(0,-.024,.527),(1.315,.551,.123),cord='linen')
    for s in both:
        cushion(m,(.324*s,.188,.785),(.659,.505,.145),rot(1.367,X),cord='linen')


@item
def hose_reel():
    for s in both:
        bend(steel,[(s*.186,-.228,.012),(s*.186,.183,.012),(s*.186,.211,.061),(s*.186,.011,.274),(s*.186,.191,.556)],.012)
        cyl('sea',(s*.152,0,.271),.216,.018,.004,48,X)
        ring(ink,(s*.16,0,.271),.207,.009,48,8,X)
        cyl('ochre',(s*.181,0,.271),.061,.051,.003,24,X)
    rod('rubber',(-.199,.191,.556),(.199,.191,.556),.024)
    cyl(ink,(0,0,.271),.094,.324,.003,36,X)
    m = tint('garden hose','39705b',.47)
    tube(m,[(.136-.272*u,.167*cos(tau*14*u),.271+.167*sin(tau*14*u)) for u in np.linspace(0,1,506)],.0097,8)
    bend(m,[(-.136,.167,.271),(-.136,.156,.188),(-.084,.124,.05),(-.04,-.136,.011),(.027,-.281,.011),(.12,-.301,.018)],.0097)
    rod(brass,(.108,-.301,.018),(.197,-.301,.018),.017,20)
    beam('ochre',(.207,0,.271),(.207,.116,.346),.026,.026)
    rod(ink,(.205,.116,.346),(.297,.116,.346),.021)


@item
def picnic_blanket():
    carpet('gingham',1.82,1.48,.008,'e9dfc8',fringe=.053)


@item
def felt_slippers():
    m = cloth('charcoal felt','54575a')
    lining = cloth('shearling','d8c4a5')
    for s in both:
        with at((s*.074,s*.016,0),s*.116):
            def sole(u,v):
                a = tau*u
                r,z = [(.01,0),(.908,0),(.992,.002),(1,.01),(.973,.015),(.954,.018),(.012,.019)][round(v*6)]
                w = .051*(1-.128*sin(a))
                return (r*w*copysign(abs(cos(a))**.69,cos(a)),r*.134*sin(a),z+.013*max(0,-sin(a))**6*r)
            grid('cork',sole,56,6,True)
            def footbed(u,v):
                x,y,z = sole(u,5/6)
                return (x*v,y*v,.021+(z-.018)*v)
            grid(lining,lambda u,t:footbed(u,1-.9999*t),56,8,True,scale=(2,1))
            def upper(u,t):
                a = pi*u
                y = .026-.1598*t-.016*sin(a)*(1-t)
                f = max(.001,1-(y/.133)**2)
                w = .051*(1-.128*y/.134)*f**.345
                z = .018+.013*max(0,-y/.134)**6
                return (w*cos(a),y,z+(.063-.055*t)*sin(a)**.81*f**.38)
            grid(m,upper,28,18,flip=True,scale=(1.5,1.5))
            tube(lining,[upper(u,0) for u in np.linspace(0,1,33)],.005,8)
            def toe(u,v):
                x,y,z = upper(u,1)
                return (x,y-.0001*v,z*(1-v)+.027*v)
            grid(m,toe,28,3)
            tube(m,[upper(u,1) for u in np.linspace(0,1,21)],.0024,6)
            tube('linen',[upper(.5,v) for v in np.linspace(0,1,24)],.0014,6)


@item
def tissue_box():
    box(cloth('flax box','a9a293'),(0,0,.051),(.236,.131,.102),.004,seg=3)
    box(oak,(0,0,.107),(.241,.136,.012),.004,seg=3)
    box(walnut,(0,0,.113),(.161,.028,.003),.001)
    box(ink,(0,0,.114),(.156,.02,.003),.001)
    def tissue(u,v):
        x = u-.5
        h = .067+.018*cos(8*u)+.014*sin(6*u)
        return (x*(.132+.064*v)+.013*v*v,(.007+.018*v)*sin(14*u+1.5*v)+.019*v*v,
                .114+h*v-.027*x*x*v+.005*sin(24*u+v)*v)
    grid('paper',tissue,42,18)
    grid('ivory',lambda u,v:V(tissue(u,v))+V((.002*v,-.003-.006*v,-v*.018)),42,18)


@item
def plant_mister():
    lathe('amber glass',O,[(0,0),(.036,0),(.042,.003),(.051,.014),(.056,.037),(.055,.059),(.047,.076),(.03,.087),(.017,.091),
          (.017,.104),(.014,.104),(.014,.09),(.029,.083),(.044,.074),(.051,.059),(.053,.037),(.048,.015),(.04,.007),(0,.006)],48)
    cyl(brass,(0,0,.104),.021,.024,.002)
    cyl(brass,(0,0,.133),.009,.038)
    cyl(steel,(0,0,.163),.004,.03)
    cyl(brass,(0,0,.179),.02,.008,.002)
    rod(brass,(-.048,0,.128),(0,0,.128),.005)
    cyl(brass,(-.049,0,.128),.008,.015,axis=X)
    ring(brass,(.028,0,.132),.025,.004,36,8,Y)
    rod(steel,(0,0,.018),(0,0,.106),.003)
    for j in range(5):
        ring(brass,(0,0,.098+j*.003),.021,.0008,28,5)


@item
def night_carafe():
    lathe(glass,(-.043,0,0),[(0,0),(.048,0),(.054,.004),(.057,.016),(.057,.127),(.054,.144),(.032,.176),(.029,.191),(.029,.224),
          (.031,.231),(.03,.234),(.027,.234),(.026,.226),(.026,.19),(.029,.175),(.051,.143),(.054,.127),(.054,.017),(.049,.009),(0,.009)],48)
    cyl('water',(-.043,0,.063),.0536,.108,.003,48)
    lathe(glass,(.071,-.025,0),[(0,0),(.036,0),(.038,.003),(.04,.087),(.039,.089),(.037,.089),(.035,.008),(0,.008)],40)
    for i in range(4):
        ring(glass,(.071,-.025,.012+i*.006),.038,.0014,36,6)


@item
def pencil_cup():
    lathe('speckled glaze',O,[(0,0),(.039,0),(.042,.004),(.045,.103),(.044,.106),(.04,.106),(.038,.009),(0,.009)],40)
    for i,m in enumerate(('brick','sea','sage',ink,'ochre','slate','clay')):
        a = 2.4*i
        with at((.013*cos(a),.013*sin(a),.009),rot(a)@rot(.124+.072*sin(i),Y)):
            h = .139+.02*sin(1.71*i)
            cyl(m,(0,0,h/2),.0044,h,.0005,6)
            lathe('ash',(0,0,h),[(0,-.001),(.0044,-.001),(.0012,.013),(0,.013)],6)
            lathe(m,(0,0,h+.012),[(0,0),(.0013,0),(.0003,.005),(0,.005)],8)
    with at((-.016,.01,.009),rot(-.19,Y)):
        for s in both:
            beam(steel,(0,.006*s,0),(0,-.012*s,.144),.004,.008,.001)
            ring('brick',(0,-.017*s,.158),.016,.0045,24,8,X)
        cyl(brass,(0,0,.107),.004,.011,n=12,axis=X)


@item
def pour_over():
    lathe(glass,O,[(0,0),(.049,0),(.059,.004),(.063,.014),(.063,.061),(.044,.098),(.043,.116),(.049,.125),(.047,.128),
          (.045,.128),(.04,.116),(.041,.097),(.06,.06),(.06,.014),(.056,.008),(0,.008)],44)
    cyl(tint('brewed coffee','43200d',.31),(0,0,.032),.0596,.048,.002,40)
    lathe(brass,O,[(.041,.098),(.045,.098),(.045,.111),(.041,.111),(.041,.098)],44)
    ring(brass,(0,0,.033),.063,.002,44)
    bend(walnut,[(.037,0,.105),(.078,0,.11),(.101,0,.097),(.097,0,.062),(.058,0,.031)],.008,10)
    cyl(walnut,(0,0,.132),.066,.01,.002,40)
    lathe('sea',O,[(.011,.131),(.027,.132),(.067,.231),(.067,.234),(.063,.235),(.062,.232),(.023,.139),(.011,.136),(.011,.131)],44)
    lathe('paper',O,[(.015,.142),(.026,.144),(.0648,.241),(.0628,.241),(.02,.147),(.015,.142)],40)
    cyl(tint('coffee grounds','4f301e',.94,'grain'),(0,0,.179),.036,.012,.002)
    bend('sea',[(.058,0,.215),(.085,0,.221),(.093,0,.201),(.079,0,.182),(.042,0,.169)],.005,10)



@item
def pudding():
    # Turned out of its mould: caramel on top, a few drops down the side, a pool round the foot
    lathe(cream,O,[(0,0),(.038,0),(.041,.003),(.066,.008),(.079,.015),(.0805,.017),(.079,.0185),(.065,.0125),(.05,.009),(0,.009)],56)
    caramel = tint('caramel','8a3d10',.12)
    custard = tint('custard','f2c45c',.3)
    lathe(caramel,(0,0,.0088),[(0,.0002),(.05,.0002),(.0555,.0012),(.057,.0026),(.054,.0036),(0,.0036)],56)
    lathe(custard,(0,0,.011),[(0,0),(.044,0),(.0468,.0025),(.0465,.006),(.0375,.044),(.0355,.0475),(.032,.049),(0,.049)],56)
    edge = lambda u: .0415+.0055*max(0,sin(3*tau*u+.6))+.0035*max(0,sin(5*tau*u+2.1))   # it runs further in some places
    def cap(u,v):
        reach = .0335+(edge(u)-.0335)*max(0,v-.6)/.4
        r = .0335*min(1,v/.6) if v<=.6 else .0335+.0058*sin(min(1,(v-.6)/.16)*pi/2)+max(0,reach-.0393)*.22
        drop = 0 if v<=.6 else .0045*(1-cos(min(1,(v-.6)/.16)*pi/2))+max(0,v-.76)/.24*(edge(u)-.036)*1.7
        return (r*cos(tau*u),r*sin(tau*u),.0622-drop)
    grid(caramel,cap,72,20,True)
    # A small spoon on the rim
    with at((.069,-.028,.02),rot(1.18)):
        bend(steel,[(-.052,0,-.001),(-.02,0,.002),(.02,0,.004),(.05,0,.002)],.0017,8)
        ball(steel,(-.062,0,-.002),(.028,.018,.005),20)


@item
def trophy():
    gold = tint('gold satin','e6b13c',.24,metal=.92)
    box(walnut,(0,0,.0225),(.118,.118,.045),.004)
    box(gold,(0,-.0595,.0235),(.062,.0022,.02),.0008)
    lathe(gold,(0,0,.045),[(0,0),(.041,0),(.043,.003),(.042,.008),(.028,.014),(.013,.024),(.0095,.036),(.0095,.046),(.017,.051),(.0185,.056),(.017,.061),
          (.0105,.066),(.011,.073),(.026,.083),(.046,.1),(.058,.124),(.0625,.155),(.064,.192),(.0675,.201),(.0685,.204),(.067,.2065),(.0645,.205),
          (.061,.193),(.0595,.156),(.055,.127),(.043,.104),(.02,.089),(0,.087)],64)
    for s in both:
        bend(gold,[(s*.061,0,.236),(s*.082,0,.243),(s*.101,0,.232),(s*.103,0,.205),(s*.09,0,.178),(s*.068,0,.16),(s*.05,0,.154)],.0045,12)
    # A star on the front
    pts = [((.021 if k%2==0 else .0092)*sin(k*pi/5),(.021 if k%2==0 else .0092)*cos(k*pi/5)) for k in range(10)]
    wall = lambda x,z,out: -sqrt((.0578+z*.0325+max(0,z-.192)*.3)**2-x*x)-out
    v = [(x,wall(x,.166+z,.002),.211+z) for x,z in pts]+[(0,wall(0,.166,.0075),.211)]+[(x,wall(x,.166+z,-.002),.211+z) for x,z in pts]
    mesh(tint('ivory enamel','fbf3dc',.3),v,[(k,10,(k+1)%10) for k in range(10)]+[(k,(k+1)%10,11+(k+1)%10,11+k) for k in range(10)])
