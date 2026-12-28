"""Original CC0 furnishings for classic interiors. Dimensions in metres."""
from made.furniture.joinery import *


EBONY = 'lacquer ebony'
HIDE = 'leather oxblood'
COAL = 'charred wood'
EMBER = 'glow coals'
PALETTE.update({EBONY: ('262328',.25), HIDE: ('72362c',.51),
                COAL: ('382728',.91), EMBER: ('ff722b',.68)})


def _trim(m,p,size,b=.0015,rot=ZERO):
    w,d,h = size
    b = min(b,min(size)*.29)
    profile(m,[(-h/2,w-b,d-b,b),(-h/2+b,w,d,b),(h/2-b,w,d,b),
               (h/2,w-b,d-b,b)],p,rot,n=1,grain=int(np.argmax(size)))


def _mould(m,x,y,z,w,d,levels):
    profile(m,[(a,w+q,d+q,.005) for a,q in levels],(x,y,z),n=2)


def _panel(m,x,y,z,w,h,depth=.014):
    # Mitered moulding, built from the rear face toward the sight edge.
    section = [(0,0),(.002,.005),(.004,depth),(.009,depth),(.013,.006),(.018,.003),(.018,0)]
    loft(m, [[(s*(w/2-a),-b,t*(h/2-a)) for s,t in ((1,1),(-1,1),(-1,-1),(1,-1))]
             for a,b in section], (x,y,z),cap=False,wrap=True)


def _knob(x,y,z,m=BR):
    lathe(m,(x,y,z),[(0,.022),(.004,.023),(.008,.012),(.021,.008),
                     (.026,.018),(.033,.018),(.038,.014),(.04,.008)],16,(pi/2,0,0))


def _rosette(m,x,y,z,r):
    disc(m,(x,y,z),r,.012,.003,(pi/2,0,0),24)
    for t in np.arange(8)*tau/8:
        _trim(m,(x+.55*r*sin(t),y-.008,z+.55*r*cos(t)),(.24*r,.014,.58*r),
              .004,(0,t,0))
    disc(m,(x,y-.012,z),r*.245,.019,.005,(pi/2,0,0),16)


@piece
def fireplace():
    # A shallow electric insert fits a plain wall, including the hearth.
    _mould(MAR,0,-.02,0,1.48,.456,[(0,0),(.047,0),(.054,-.012),(.067,-.012)])
    box(INK,(0,.081,.47),(1.056,.188,.81),.011)
    box(EBONY,(0,-.019,.457),(.836,.024,.739),.016)
    for s in S:
        x = s*.554
        box(MAR,(x,.038,.511),(.215,.286,.894),.005)
        _mould(MAR,x,.025,.066,.25,.32,[(0,0),(.119,0),(.126,-.016),(.143,-.016),(.16,-.034)])
        _mould(MAR,x,.025,.813,.22,.29,[(0,0),(.022,.014),(.04,.014),(.077,.041),(.151,.041)])
        _rosette(MAR,x,-.144,.922,.033)
        for i in range(-2,3):
            box(MAR,(x+.036*i,-.111,.52),(.019,.022,.543),.008,r=.009,n=2)
        _trim(INK,(s*.39,-.084,.353),(.084,.145,.571))
        _trim(BR,(s*.43,-.159,.309),(.009,.009,.482))
    box(MAR,(0,.033,.92),(.89,.287,.185),.006)
    _panel(MAR,0,-.11,.92,.762,.126)
    _rosette(MAR,0,-.113,.92,.048)
    _mould(MAR,0,.018,.974,1.328,.337,
           [(0,0),(.024,0),(.035,.016),(.08,.103),(.094,.103),(.098,.115)])
    box(MAR,(0,0,1.096),(1.491,.388,.053),.009)
    # A radial cast-iron fan, with a continuous lip on the opening.
    for m,w,h,y,r in ((INK,.395,.232,-.127,.043),(BR,.354,.194,-.153,.006),
                      (BR,.432,.26,-.153,.007)):
        tube(m,[(w*cos(t),y,.55+h*sin(t)) for t in np.linspace(0,pi,39)],r,10)
    for a in np.linspace(.16,pi-.16,15):
        rod(INK,(.348*cos(a),-.143,.55+.195*sin(a)),
            (.431*cos(a),-.143,.55+.259*sin(a)),.009,n=8)
    box(INK,(0,-.106,.115),(.785,.185,.092),.005)
    box(EMBER,(0,-.119,.169),(.59,.116,.024),.011)
    for i in range(7):
        x = (i-3)*.082
        rod(COAL,(x-.05,-.163,.179),(x+.049,-.064,.265+.03*sin(i)),.042,10,.035)
        rod(EMBER,(x-.018,-.172,.186),(x+.045,-.105,.23+.024*sin(i)),.012,8,.004)
    for s in S:
        _trim(BR,(s*.354,-.153,.355),(.009,.009,.393))
    for z in (.194,.259):
        _trim(INK,(0,-.196,z),(.702,.019,.021))
    for i in range(-5,6):
        rod(INK,(.065*i,-.194,.146),(.065*i,-.194,.283),.007,8)
    for s in S:
        lathe(BR,(s*.332,-.193,.072),[(0,.021),(.029,.022),(.041,.014),(.206,.014),
              (.225,.021),(.242,.022),(.26,.01)],12)


def _caster(x,y):
    disc(BR,(x,y,.027),.027,.043,.004,(0,pi/2,0),16)
    _trim(BR,(x,y,.057),(.057,.052,.023))


@piece
def upright_piano():
    box(EBONY,(0,.105,.631),(1.466,.353,1.156),.012)
    _mould(EBONY,0,.11,.053,1.464,.346,[(0,.026),(.047,.026),(.061,0)])
    _panel(EBONY,0,-.071,.395,1.238,.452)
    box(EBONY,(0,-.191,.71),(1.468,.24,.068),.009)
    for s in S:
        x = s*.691
        for y in (-.239,.206):
            _caster(x,y)
        box(EBONY,(x,-.043,.095),(.093,.517,.065),.011)
        lathe(EBONY,(x,-.233,.121),[(0,.032),(.027,.039),(.054,.027),(.059,.033),
             (.079,.027),(.412,.035),(.428,.043),(.447,.034),(.457,.042),(.561,.042)],20)
        disc(BR,(x,-.233,.189),.034,.006,n=16)
        box(EBONY,(x,-.181,.766),(.116,.24,.098),.009)
        _panel(EBONY,.375*s,-.072,1.015,.59,.293)
    box(EBONY,(0,.102,1.231),(1.505,.383,.052),.008)
    box(BR,(0,-.09,1.211),(1.467,.004,.004),.001,n=1)
    box(EBONY,(0,-.092,.853),(1.305,.089,.103),.008,(-.173,0,0))
    box(EBONY,(0,-.142,.91),(.834,.058,.025),.006)
    box(BR,(0,-.17,.916),(.831,.009,.007),.002,n=1)
    box(HIDE,(0,-.135,.785),(1.229,.014,.037),.001)
    # Key tails are cut back next to the accidentals, including the bottom A and top C.
    naturals = [i for i in range(21,109) if i%12 in (0,2,4,5,7,9,11)]
    pitch = .02365
    for i,note in enumerate(naturals):
        x = (i-25.5)*pitch
        left = note-1 not in naturals and i>0
        right = note+1 not in naturals and i<51
        a,b = (pitch-.0009)/2, .0074
        l,r = -a+b*left,a-b*right
        path = [(-a,-.292),(a,-.292),(a,-.239)]
        if right:
            path.append((r,-.239))
        path.extend([(r,-.14),(l,-.14)])
        if left:
            path.append((l,-.239))
        path.append((-a,-.239))
        loft(IV,[[(x+u,v,z) for u,v in path] for z in (.742,.769)])
        if right:
            _trim(EBONY,(x+pitch/2,-.188,.765),(.013,.092,.044),.001)
    for x in (-.072,0,.072):
        box(BR,(x,-.146,.087),(.037,.152,.019),.006,(-.087,0,0),r=.018)
        box(INK,(x,-.075,.081),(.048,.02,.036),.004)


@piece
def piano_bench():
    for s in S:
        for t in S:
            x,y = .239*s,.124*t
            profile(EBONY,[(z,w,w,.005) for z,w in ((0,.038),(.022,.038),(.03,.033),
                        (.055,.037),(.298,.054),(.399,.054))], (x,y,0),n=2,grain=2)
            _trim(BR,(x,y,.024),(.04,.04,.006))
    box(EBONY,(0,0,.359),(.552,.317,.09),.007)
    box(INK,(0,0,.406),(.492,.283,.043),.004)
    box(EBONY,(0,0,.431),(.57,.348,.024),.005)
    for s in S:
        rod(BR,(s*.27,0,.359),(s*.305,0,.359),.01)
        disc(EBONY,(s*.305,0,.359),.033,.033,.006,(0,pi/2,0))
        disc(BR,(s*.322,0,.359),.012,.004,.001,(0,pi/2,0))
    # Pull the leather continuously from the tacks underneath to the button tufts.
    def leather(u,v):
        a,b = 2*u-1,2*v-1
        valley = (cos(4*pi*u)*cos(3*pi*v))**8
        z = .517-.021*(a**10+b**10)-.019*valley
        return (.285*a*(1-.029*b**12),.17*b*(1-.048*a**12),z)
    sheet(HIDE,leather,40,30,.011)
    pts = parts[-1][0]
    top, base = np.split(pts, 2)
    base[:,:2] = top[:,:2]*.992
    base[:,2] = .443
    path = [*range(40),*range(40,1270,41),*range(1270,1230,-1),*range(1230,0,-41)]
    tube(HIDE,top[path],.0027,6,True)
    for x in (-.14,0,.14):
        for y in (-.057,.057):
            disc(HIDE,(x,y,.499),.009,.006,.002,n=12)


def _bay(z,inset,r):
    # The front shoulders of a 45-degree bay extend beyond its back wall.
    f,b,d = 1.204-2.415*inset,.596-.414*inset,.304-inset
    c = np.array([(-f,-d),(f,-d),(b,d),(-b,d)])
    ring = []
    for i,p in enumerate(c):
        a = p+r*(c[i-1]-p)/np.linalg.norm(c[i-1]-p)
        b = p+r*(c[(i+1)%4]-p)/np.linalg.norm(c[(i+1)%4]-p)
        ring.extend([(*((1-u)**2*a+2*u*(1-u)*p+u*u*b),z) for u in np.linspace(0,1,7)])
    return ring


@piece
def bay_bench():
    loft(IV,[_bay(z,k,.019) for z,k in [(0,.057),(.069,.057),(.069,.018),
             (.08,.012),(.096,.012),(.102,.026),(.337,.026),(.352,.01),(.375,.01)]])
    for x in (-.723,0,.723):
        box(IV,(x,-.285,.218),(.706,.029,.213),.004)
        _panel(IV,x,-.299,.218,.644,.155)
        for a in S:
            _knob(x+a*.208,-.299,.218)
    loft(SEA,[_bay(z,k,r) for z,k,r in ((.375,.04,.052),(.381,.022,.055),
              (.402,.011,.061),(.445,.011,.061),(.458,.019,.063),(.468,.047,.066),(.474,.101,.066))])
    for z in (.395,.45):
        tube(FLAX,_bay(z,.012,.061),.003,6,True)
    for s,m in ((-1,FLAX),(1,GOLD)):
        pad(m,(s*.695,.002,.646),(.413,.394,.159),(1.12,0,-.66*s),soft=.91,seed=4*s)


def _turned(x,y,z,h,r,m=NUT):
    lathe(m,(x,y,z),[(h*a,r*b) for a,b in [(0,.51),(.019,.64),(.052,.63),
        (.08,.46),(.11,.52),(.12,.48),(.14,.38),(.64,.68),(.67,.56),(.69,.72),
        (.714,.74),(.738,.62),(.756,.64),(.81,.96),(.858,1),(.89,.84),(.903,.67),
        (.924,.88),(.947,.89),(.951,.78),(1,.76)]],16)


def _drawer(x,y,z,w,h):
    box(NUT,(x,y,z),(w,.023,h),.003,n=2)
    _panel(NUT,x,y-.011,z,w-.035,h-.022,.008)
    _knob(x,y-.011,z)


@piece
def rolltop_desk():
    for s in S:
        for t in S:
            _turned(s*.611,t*.288,0,.622,.052)
        box(NUT,(s*.61,0,.665),(.081,.654,.14),.005)
    box(NUT,(0,0,.675),(1.212,.612,.12),.004)
    for x,w in ((-.434,.256),(0,.584),(.434,.256)):
        _drawer(x,-.313,.673,w,.109)
    _mould(NUT,0,0,.716,1.329,.692,[(0,0),(.014,.01),(.025,.045),(.05,.045),(.055,.036)])
    box('lacquer ink',(0,-.097,.771),(.988,.439,.004),.001,r=.023)
    tube(BR,[(x,y-.097,.773) for x,y in loop(.955,.408,.018)],.0019,6,True)
    box(NUT,(0,.343,.922),(1.282,.031,.318),.005)
    for s in S:
        # The tambour winds behind the pigeonholes.
        curve = [(-.134,.769),(-.134,.808),(-.117,.824),(-.046,.833),
                 (.016,.854),(.051,.895),(.073,.986),(.092,1.022),
                 (.147,1.054),(.201,1.075),(.35,1.075),(.35,.769)]
        loft(NUT,[[(s*.626+p,y,z) for y,z in reversed(curve)] for p in (-.019,.019)],grain=1)
        tube(NUT,[(s*.646,y,z-.012) for y,z in curve[1:-2]],.008,8)
        for x in (.169,.332):
            _trim(NUT,(s*x,.242,.891),(.016,.192,.24))
        for i in range(2):
            _drawer(s*.468,.155,.83+i*.111,.248,.104)
        box(NUT,(s*.468,.249,.891),(.262,.166,.227),.004)
    box(NUT,(0,.234,1.088),(1.324,.268,.036),.007)
    _trim(NUT,(0,.236,.888),(.337,.19,.015))
    for i in range(4):
        box(NUT,(0,.108+i*.011,.998+i*.022),(1.218,.027,.023),.004,n=2)
    for s in S:
        pull(s*.436,.107,1.015,length=.111,depth=.021)



def _bed_end(y,h):
    for s in S:
        x = .845*s
        box(NUT,(x,y,h/2+.024),(.09,.091,h-.048),.007)
        disc(NUT,(x,y,.036),.049,.072,.012,n=16)
        _mould(NUT,x,y,h-.042,.093,.093,[(0,0),(.021,.019),(.042,.019),(.054,.01)])
        lathe(NUT,(x,y,h+.01),[(0,.027),(.015,.023),(.039,.039),(.062,.041),
                               (.084,.026),(.091,.014),(.097,.011)],16)
    box(NUT,(0,y,(h+.16)/2),(1.611,.053,h-.199),.004)
    for s in S:
        _panel(NUT,.393*s,y-.026,(h+.209)/2,.721,h-.329,.023)
    _mould(NUT,0,y,h-.081,1.6,.062,[(0,0),(.014,.007),(.034,.022),(.052,.022),(.061,.013)])


@piece
def panel_bed():
    _bed_end(1.05,1.143)
    _bed_end(-1.05,.579)
    for s in S:
        box(NUT,(s*.806,0,.277),(.053,2.026,.163),.006)
    box(NUT,(0,0,.28),(1.61,2.022,.091),.003)
    box(COT,(0,0,.432),(1.596,2.013,.232),.047,r=.083,n=6)
    for s in S:
        pad(COT,(.393*s,.762,.759),(.748,.521,.177),(.94,0,-.041*s),soft=.92,n=4,seed=s)
        pad(FLAX,(.367*s,.549,.692),(.665,.375,.149),(.813,0,.042*s),soft=.77,n=3)
    pad(RUST,(.01,.35,.702),(.614,.288,.136),(1.19,0,-.041),soft=.72,n=3)
    def cover(u,v):
        a = u*2-1
        t = abs(a)*1.113
        e = max(0,t-.739)
        r = min(pi/2,e/.112)
        y = -.993+v*1.574+.013*sin(6*a)*v**4
        fold = .014*sin(17*y+.49)+.009*sin(29*y+4*a)+.009*cos(9*y+11*t)
        x = min(t,.739)+.112*sin(r)+fold*sin(r)
        quilting = .009*(abs(cos(6*pi*u+4*pi*v))**8+abs(cos(6*pi*u-4*pi*v))**8)
        z = .629-.112*(1-cos(r))-max(0,e-.176)
        z += .009*sin(9*t-3*y)+.014*sin(12*y+5*t)+.025*exp(-((v-.89)/.06)**2)
        z -= quilting*cos(r)
        return (x if a>0 else -x,y,z)
    start = len(parts)
    sheet(SEA,cover,54,34,.031,True,[SEA]*27+[GOLD]+[COT]*6)
    for pts, _, _, _ in parts[start:-1]:
        top, underside = np.split(pts, 2)
        underside[abs(top[:,0])<.802,2] = .546


def _weave(x,y):
    a,b = 2*x-1,3*y-1.5
    edge = np.minimum(1-abs(a),1.5-abs(b))
    wine, navy, sand, straw = [134,49,42],[38,59,73],[215,186,137],[187,133,79]
    rgb = np.broadcast_to(wine, x.shape+(3,)).astype(float).copy()
    def paint(test,ink):
        rgb[test] = ink
    def flower(x,y,r,n,outer,inner):
        angle = np.arctan2(y,x)
        radius = np.hypot(x,y)/r
        petals = (.82+.18*np.cos(angle*n))
        paint(radius<petals,outer)
        paint(radius<petals*.82,inner)
        paint(radius<petals*.49,outer)
        paint(radius<.18,straw)
    paint(edge<.24,navy)
    for k in (.029,.056,.19,.22,.236):
        paint(abs(edge-k)<.006,sand)
    for margin in (.042,.205):
        paint((abs(edge-margin)<.009)&(np.cos((a+b)*tau*19)>0),straw)
    flower((a+.125)%.25-.125,abs(b)-1.378,.069,6,sand,wine)
    flower(abs(a)-.878,(b+.125)%.25-.125,.069,6,sand,wine)
    for side in (-1,1):
        for end in (-1,1):
            flower(a-.731*side,b-1.232*end,.306,10,straw,navy)
    field = (edge>.26)&(np.hypot(a,b*.74)>.49)
    dots = ((a+.084)%.168-.084)**2+((b+.084)%.168-.084)**2
    paint(field&(dots<.00033),sand)
    paint(field&(dots<.00014),navy)
    flower(a,b*.76,.557,12,sand,navy)
    flower(a,b*.76,.365,8,straw,wine)
    flower(a,b,.196,8,sand,navy)
    flower(a,(abs(b)-.819)*.7,.116,6,sand,navy)
    return rgb*(1+.034*np.sin(333*y)+.026*np.cos(590*x))[:,:,None]


@piece
def medallion_rug():
    from made.japanese.make import _print, _panel as fabric
    wool = 'wool madder medallion'
    PALETTE[wool] = ('963d34',.92)
    _print(wool,_weave,1024)
    box('linen ink',(0,0,.0055),(1.8,2.7,.011),.004,r=.013)
    fabric(wool,lambda u,v: (1.8*u-.9,2.7*v-1.35,.014),2,2)
    for s in S:
        tube(HIDE,[(s*.899,-1.348,.01),(s*.899,1.348,.01)],.005,8)
        for i,x in enumerate(np.linspace(-.887,.887,112)):
            a = x+.005*sin(i*27)
            b = s*(1.398+.008*cos(i*9))
            loft(FLAX,[[(u,v,.006+w) for u,w in [(t-.006,-.003),(t-.006,.003),
                        (t+.006,.003),(t+.006,-.003)]] for t,v in ((x,1.343*s),(a,b))[::s]])



@piece
def velvet_drapes():
    cloth = 'linen claret'
    PALETTE[cloth] = ('843c45',.92)
    rod(BR,(-1.14,0,2.367),(1.14,0,2.367),.017)
    for s in S:
        lathe(BR,(1.118*s,0,2.367),[(0,.024),(.023,.024),(.028,.016),(.053,.034),
                  (.076,.036),(.094,.021),(.103,.009)],20,(0,s*pi/2,0))
        rod(BR,(s*1.067,0,2.367),(s*1.067,.105,2.367),.011)
        disc(BR,(s*1.067,.104,2.367),.034,.012,.003,(pi/2,0,0),16)
        def drape(u,v):
            t = abs(v-.39)/(.61 if v>.39 else .39)
            w = .214+(.505 if v>.39 else .373)*(1-exp(-6*t*t))
            x = s*(.917-.242*(1-exp(-6*t*t))+(u-.5)*w)
            a = tau*6*u+.64*sin(8*v+3*u)+.14*cos(tau*v)
            y = -.048+.052*(w/.72)**.59*cos(a)-.031*sin(pi*t)
            return (x, y, .012+2.317*v+.009*cos(a)*(1-v))
        sheet(cloth,drape,43,30,.007,True)
        for u in np.linspace(.046,.954,7):
            x,y,z = drape(u,1)
            tube(BR,[(x,.035*cos(t),2.361+.035*sin(t)) for t in np.arange(14)*tau/14],.004,6,True)
            rod(BR,(x,0,2.327),(x,y,z-.023),.004,8)
        for z in (.893,.91,.927):
            tube(GOLD,[(s*.917+.12*cos(t),-.053+.059*sin(t),z-.013*cos(t))
                       for t in np.arange(26)*tau/26],.008,7,True)
        x = .838*s
        tube(GOLD,[(x,-.097,.906),(x,-.137,.862),(x,-.137,.739)],.006,8)
        lathe(GOLD,(x,-.137,.617),[(0,.033),(.079,.017),(.092,.024),(.107,.024),(.124,.012)],16)
        disc(BR,(x,-.137,.706),.024,.012,n=16)
    for k in (-1,0,1):
        def swag(u,v):
            a = sin(pi*u)
            return (.689*k+.692*(u-.5),-.146-.024*cos(6*pi*v)-.03*a,
                    2.395-.063*(1-v)-(.242*(1-v)+.015)*a)
        sheet(cloth,swag,28,14,.007)
        tube(GOLD,[swag(u,0) for u in np.linspace(0,1,36)],.009,8)
    for x in (-1.033,-.3445,.3445,1.033):
        rod(BR,(x,-.166,2.372),(x,0,2.372),.009,n=10)


@piece
def clawfoot_bath():
    # The rim rises at the reclining end. The inside narrows down to a flat waste.
    def rim(w,d,z,rise):
        return [(w*.5*np.sign(cos(t))*abs(cos(t))**.73,
                 d*.5*np.sign(sin(t))*abs(sin(t))**.73,
                 z+rise*(.5-.5*cos(t))**3) for t in np.arange(72)*tau/72]
    loft(WT,[rim(*level) for level in [
        (1.02,.404,.161,0),(1.114,.47,.168,0),(1.185,.537,.181,0),(1.252,.583,.21,.005),
        (1.34,.619,.286,.013),(1.522,.706,.502,.088),(1.58,.721,.572,.124),
        (1.66,.794,.596,.125),(1.677,.812,.613,.125),(1.673,.806,.632,.125),
        (1.653,.795,.643,.125),(1.565,.702,.646,.125),(1.533,.683,.633,.125),
        (1.521,.676,.601,.124),(1.463,.638,.517,.07),(1.244,.518,.291,.018),
        (1.18,.464,.254,.003),(1.109,.403,.232,0),(.962,.341,.226,0)]])
    disc(BR,(.436,0,.228),.042,.006)
    disc(INK,(.436,0,.232),.031,.003)
    disc(BR,(.436,0,.235),.026,.005)
    disc(BR,(.706,0,.507),.034,.026,.004,(0,pi/2-.33,0))
    for s in S:
        for t in S:
            x,y = s*.502,t*.261
            lathe(BR,(x,y,0),[(0,.03),(.015,.044),(.044,.049),(.07,.038),(.073,.026)],16)
            profile(BR,[(z,w,d,.018,-s*a,-t*a) for z,w,d,a in
                      [(.044,.067,.062,0),(.078,.082,.073,0),(.119,.048,.052,.025),
                       (.171,.07,.066,.042),(.228,.13,.096,.042),(.262,.097,.073,.053)]],
                    (x,y,0),n=3)
            for j in S:
                tube(BR,[(x+.031*j,y+.028*t,.025),(x+.034*j,y+.036*t,.065),
                         (x+.022*j-.019*s,y+.006*t,.104)],.009,8)
    for t in S:
        y = .101*t
        rod(BR,(.874,y,.004),(.874,y,.782),.014)
        disc(BR,(.874,y,.012),.039,.024,.006,n=20)
        disc(BR,(.874,y,.731),.024,.061,.005,n=16)
        for a in range(4):
            x2,y2 = .874+.053*cos(a*pi/2),y+.053*sin(a*pi/2)
            rod(BR,(.874,y,.78),(x2,y2,.78),.006,n=8)
            disc(IV,(x2,y2,.78),.009,.017,.005,n=10)
    rod(BR,(.874,-.101,.73),(.874,.101,.73),.018)
    tube(BR,[(.874,0,.73),(.874,0,.792),*bez([(.874,0,.81),(.873,0,.934),
             (.653,0,.94),(.653,0,.798)],22)],.016,14)
    disc(BR,(.653,0,.794),.021,.03,.004,n=16)


@piece
def glass_reading_lamp():
    metal = 'bronze aged'
    amber, jade, cream = 'glow amber glass','glow jade glass','glow honey glass'
    PALETTE.update({metal:('684534',.41,.71),amber:('dc873d',.33),
                    jade:('489790',.31),cream:('ffdf9a',.36)})
    lathe(metal,ZERO,[(0,.162),(.013,.175),(.026,.175),(.034,.161),(.047,.154),
        (.056,.158),(.067,.147),(.086,.095),(.101,.084),(.135,.063),(.159,.038),
        (.17,.048),(.184,.047),(.214,.026),(.241,.021),(1.104,.017),(1.152,.029),
        (1.174,.038),(1.193,.032),(1.268,.019),(1.39,.017)],32)
    for z,r in ((.044,.157),(.181,.049),(.234,.026),(1.107,.024),(1.162,.037)):
        disc(BR,(0,0,z),r,.012,.003,n=24)
    for a in np.arange(8)*tau/8:
        tube(BR,[(r*cos(a),r*sin(a),h) for r,h in ((.019,.23),(.027,.362),
                (.025,.642),(.015,1.105))],.003,6)
    rod(metal,(0,0,1.27),(0,0,1.557),.01)
    rod(BR,(0,0,1.302),(.074,0,1.302),.007,8)
    rod(BR,(.074,0,1.302),(.074,0,1.085),.002,8)
    lathe(BR,(.074,0,1.05),[(0,.006),(.01,.009),(.031,.006),(.041,.004)],10)
    # Lead cames follow the same scalloped seams as the coloured glass.
    def shade(t,j):
        p = .5-.5*cos(16*t)
        r,z = [(.256,1.299+.026*p),(.247,1.357+.022*p),(.209,1.41+.032*p),
               (.154,1.463+.026*p),(.086,1.512+.015*p),(.046,1.536)][j]
        return (r*cos(t),r*sin(t),z)
    for j in range(6):
        tube(metal,[shade(t,j) for t in np.arange(96)*tau/96],.0035,6,True)
    for i in range(16):
        tube(metal,[shade(i*tau/16,j) for j in range(6)],.0033,6)
        for j,m in enumerate((jade,amber,cream,cream,amber)):
            arc = np.linspace(i*tau/16,(i+1)*tau/16,7)
            pts = [shade(t,l) for l in (j,j+1) for t in arc]
            f = [(k,k+1,k+8,k+7) for k in range(6)]
            mesh(pts,f,m)
            inner = [(x*.992,y*.992,z-.0016) for x,y,z in pts]
            mesh(inner,[q[::-1] for q in f],m)
    lathe(metal,(0,0,1.531),[(0,.06),(.014,.061),(.018,.052),(.034,.031),
                             (.041,.013),(.046,.018),(.064,.015),(.072,.007)],24)

