"""Original furniture for the house catalogue. Z is up, fronts face -Y."""
from joinery import *


def _legs(w,d,h,r=.024,m=OAK,splay=.02,x=0,y=0):
    for i in S:
        for j in S:
            a=(x+i*(w/2+splay),y+j*(d/2+splay),.003)
            b=(x+i*w/2,y+j*d/2,h+.002)
            disc(BL,(a[0],a[1],.002),r*.74,.004,.0007,n=14)
            # The foot and tenon are level cuts, including on splayed legs.
            rings=[]
            for t,q in ((0,.72),(.013,.78),(.97,.994),(1,1)):
                centre=np.array(a)*(1-t)+np.array(b)*t
                rings.append([centre+[r*q*cos(u),r*q*sin(u),0] for u in np.arange(16)*tau/16])
            loft(m,rings,grain=2)

def _pillow(x,y,z,w,tilt,seed):
    def case(u,v):
        a,b=2*u-1,2*v-1
        fill=max(0,(1-a*a)*(1-b*b))**.52
        crease=sin(25*a+5*b+seed)*b**6+sin(21*b-3*a+seed)*a**6
        xx=.5*w*a*(1-.057*cos(b*pi/2))+.006*crease
        yy=.224*b*(1-.075*cos(a*pi/2))+.007*sin(6*a+seed)
        zz=.068+.111*fill-.021*exp(-6*(a*a+b*b))+.009*crease+.041*b
        return (x+xx*cos(tilt)-yy*sin(tilt),y+yy*cos(tilt)+xx*sin(tilt),z+zz)
    # Both cotton panels are drawn to a single narrow flange.
    nx,ny=21,13
    v=[];f=[]
    for side in (1,-1):
        o=len(v)
        for j in range(ny+1):
            for i in range(nx+1):
                xx,yy,h=case(i/nx,j/ny)
                if side<0:
                    a,b=2*i/nx-1,2*j/ny-1
                    h-=.008+.164*max(0,(1-a*a)*(1-b*b))**.48
                v.append((xx,yy,h))
        for j in range(ny):
            for i in range(nx):
                k=o+j*(nx+1)+i
                f.append((k,k+1,k+nx+2,k+nx+1)[::side])
    a=nx+1;k=a*(ny+1)
    edge=list(range(nx))+[j*a+nx for j in range(ny)]+list(range(k-1,k-1-nx,-1))+[j*a for j in range(ny,0,-1)]
    f.extend((j,i,i+k,j+k) for i,j in zip(edge,edge[1:]+edge[:1]))
    mesh(v,f,COT)
    tube(COT,[v[i] for i in edge],.0035,6,True)

def _bedclothes(w,d,z,m,throw=None,small=False):
    thick=.14 if small else .20
    box(COT,(0,0,z-thick/2),(w,d,thick),.032,r=.063,n=7)
    for a in S:
        tube(COT,[(x,y,z-thick/2+a*(thick/2-.026)) for x,y in loop(w-.001,d-.001,.062,7)],.004,7,True)
    count=2 if w>1.25 else 1
    for i in range(count):
        x=(i-.5*(count-1))*w*.48
        _pillow(x,d/2-.251,z,.872*w/count,.052-i*.116,i*4)
    # Long soft creases turn into vertical flutes where the cover leaves the mattress.
    drop=-.026 if small else .225
    def turn(t,edge):
        q=max(0,t-edge+.058);a=min(q/.112,1)*pi*.5
        return min(t,edge-.058)+.102*sin(a),.083*(1-cos(a))+max(0,q-.112)
    def drape(u,v,extra=0):
        t=(u-.5)*(w+2*drop);s=(d/2-.365)*v-(d/2+drop*.86)*(1-v)
        x,dx=turn(abs(t),w/2);y,dy=turn(-s,d/2)
        if small:x,dx,y,dy=abs(t),0,-s,0
        # Folds fan out from the turned-down edge and run over the hanging sides.
        pull_t=t+.067*sin(4*s+1.4*t)+.025*cos(5*t-8*s)
        ripple=.012*sin(13*pull_t)+.007*sin(25*t+5*s)+.004*cos(41*pull_t-7*s)
        ripple+=.010*sin(10*s-3*t)+.013*exp(-((s-.23-.147*sin(t*4))/.081)**2)
        ripple-=.009*exp(-((s-.162-.147*sin(t*4))/.048)**2)
        edge=.012*sin(24*s+4*t)+.005*cos(38*s+5*t)
        hang=max(dx,dy)+.31*min(dx,dy)
        curl=exp(-((v-.985)/.057)**2)*.027
        f=1-exp(-hang*18)
        return ((1 if t>=0 else -1)*(x+(1-exp(-dx*18))*(edge+.012+extra)),
                -y-.008*sin(9*t+4*s)-(1-exp(-dy*18))*(ripple+.014+extra),
                z+.067-hang+(ripple+curl)*(1-f)+edge*.58+.01*sin(6*t-2*s)+extra*(1-f))
    nx=28 if small else 42
    sheet(m,drape,nx,20 if small else 29,.039,True)
    def cuff(u,v):
        x,y,h=drape(u,.839+.156*v+.012*sin(6*u),.029)
        return x,y+.016*sin(u*8),h+.024*sin(pi*v)+.007*cos(u*17+v)
    sheet(m,cuff,nx,5,.025,True)
    if throw:
        def runner(u,v):
            x,y,h=drape(u,.119+.225*v+.018*sin(5*u)+.028*(u-.5),.038)
            return x,y,h+.008*sin(11*v+2*u)+.005*cos(19*u+6*v)+.009*sin(v*pi)
        sheet(throw,runner,nx,11,.033,True)
        for v in (.09,.15,.88):
            tube(FLAX,[runner(u,v) for u in np.linspace(0,1,45)],.003,6)
        for i in range(29):
            u=.099+.80*i/28
            a=np.array(runner(u,.018));b=np.array(runner(u,0))
            tube(throw,[a,b,b+[.004*sin(i),-.026,-.007],b+[.007*cos(i),-.043,-.019]],.0045,5)

def _frame(w,d,h,m,foot=.135):
    _legs(w-.10,d-.10,foot,.043,m,0)
    box(m,(0,0,h-.016),(w-.046,d-.046,.032))
    for a in S:
        box(m,(0,a*(d/2-.014),(h+foot)/2),(w,.028,h-foot),.003)
        box(m,(a*(w/2-.014),0,(h+foot)/2),(.028,d-.055,h-foot-.001),.003)

@piece
def double_bed():
    _legs(1.51,1.87,.12,.042,NUT)
    box(FLAX,(0,0,.225),(1.692,2.066,.219),.033,r=.055,n=6)
    box(FLAX,(0,1.054,.585),(1.76,.104,1.04),.036,r=.049,n=7)
    for s in S:
        pad(FLAX,(s*.429,.998,.808),(.862,.574,.121),(pi/2,0,0),.25,3)
    _bedclothes(1.60,2,.529,COT,SEA)

@piece
def platform_bed():
    box(NUT,(0,0,.109),(1.53,1.79,.218),.004)
    for i in range(5):
        box(OAK,(0,(i-2)*.426,.23),(1.99,.425,.039),.003)
    for i in range(3):
        box(OAK,(0,1.034,.353+i*.204),(1.99,.039,.201),.004)
    for x in (-.78,0,.78):box(NUT,(x,1.066,.525),(.063,.03,.665))
    _bedclothes(1.8,2,.449,MOSS,COT)

@piece
def single_bed():
    _frame(.968,2.048,.32,ASH)
    for s in S:box(ASH,(s*.446,1.028,.555),(.05,.054,.6),.004)
    for j in range(5):
        box('lacquer blue',(0,1.032,.50+j*.077),(.849,.026,.068),.004)
    _bedclothes(.90,2,.52,SKY,GOLD)

@piece
def bunk_bed():
    for i in S:
        for j in S:
            box(ASH,(i*.485,j*1.012,.875),(.064,.068,1.75),.004)
            for h in (.27,1.235,1.66):
                rod(SS,(i*.51,j*1.012,h),(i*.519,j*1.012,h),.008,12)
        for z in (.287,1.25):
            box(IV,(i*.479,0,z),(.035,1.973,.162),.003)
            box(ASH,(0,i*1.012,z),(.91,.035,.162),.003,n=2)
        for h in (.562,1.519,1.677):
            box(ASH,(0,i*1.015,h),(.91,.032,.109),.003,n=2)
    for z,m in ((.36,MOSS),(1.325,SKY)):
        box(ASH,(0,0,z-.014),(.933,1.985,.028),n=2)
        box(COT,(0,0,z+.067),(.90,1.967,.135),.022,r=.055)
        pad(COT,(0,.756,z+.192),(.70,.393,.14),(.1,0,.05),.93,3)
        sheet(m,lambda u,v:((u-.5)*.916,-.988+v*1.545,z+.161+.009*sin(18*u+4*v)+.007*cos(29*u-6*v)+.009*sin(13*v)),23,19,.029,True)
    for y in (-.93,-.514):
        beam(ASH,(.638,y,.005),(.478,y,1.734),.045,.047)
    for z in np.arange(.23,1.39,.24):
        box(ASH,(.638-.092*z,-.722,z),(.078,.39,.032),.003,n=2)
    for h in (1.529,1.673):
        box(IV,(-.486,0,h),(.03,1.98,.106),.003)
        box(IV,(.486,.235,h),(.03,1.51,.106),.003)

@piece
def junior_bed():
    _frame(.78,1.67,.157,ASH,.051)
    for s in S:
        box(SAGE,(0,s*.834,.248),(.786,.03,.405),.004,r=.014)
        box(ASH,(s*.378,.415,.26),(.028,.814,.253),.004)
        box(ASH,(s*.378,.412,.397),(.039,.824,.028),.004)
    _bedclothes(.71,1.61,.293,'linen rose',small=True)

@piece
def baby_cot():
    for a in S:
        for b in S:
            box(ASH,(a*.335,b*.629,.45),(.047,.05,.90),.004)
        box(IV,(0,a*.63,.532),(.628,.03,.689),.004)
        for z,h in ((.21,.101),(.863,.058)):
            box(ASH,(a*.335,0,z),(.044,1.212,h),.004)
        for j in range(17):
            rod(ASH,(a*.335,(j-8)*.072,.257),(a*.335,(j-8)*.072,.839),.01,10)
    box(ASH,(0,0,.256),(.641,1.219,.034))
    box(COT,(0,0,.329),(.615,1.197,.115),.024,r=.043,n=6)
    tube(COT,[(x,y,.36) for x,y in loop(.616,1.198,.043,6)],.003,7,True)

@piece
def drawer_daybed():
    box(ASH,(0,0,.033),(1.968,.802,.066))
    box(IV,(0,.409,.435),(2.058,.034,.757),.004)
    for a in S:
        box(IV,(a*1.016,-.014,.319),(.028,.856,.638),.004)
        box(ASH,(a*1.016,-.013,.65),(.038,.869,.026),.004)
    box(ASH,(0,0,.307),(2.006,.842,.033))
    box(IV,(0,-.002,.172),(2,.824,.233))
    for i in range(3):front(ASH,(i-1)*.666,-.435,.175,.666,.232,INK)
    box(SKY,(0,-.019,.407),(1.995,.815,.17),.039,r=.047,n=6)
    tube(SKY,[(x,y-.019,.462) for x,y in loop(1.994,.814,.047,6)],.004,8,True)
    for i in range(3):pad(COT,((i-1)*.644,.247,.661),(.659,.41,.185),(1.31,0,.036*i),.9)
    pad(GOLD,(.712,.046,.638),(.391,.371,.143),(1.2,.18,-.33),1)


def _scatter(x,y,z,m,angle=.1,size=.41):
    pad(m,(x,y,z),(size,size,.155),(1.26,angle,-angle*.8),1,5,seed=x*5)

def _sofa(w,depth,m,count,arm,base,chaise=False):
    inner=w-2*arm
    _legs(w-.21,depth-.23,base,.039,INK if chaise else NUT,.014)
    box(m,(0,0,(.29+base)/2),(w-.033,depth-.026,.29-base),.027,r=.049,n=6)
    box(m,(0,depth/2-.084,.492),(w-.014,.166,.478),.044,r=.061,n=6)
    for s in S:
        x=s*(w-arm)/2
        pad(m,(x,-.062,.437),(.421,depth-.125,arm),(0,pi/2,0),.18,4)
    for i in range(count):
        x=(i-(count-1)*.5)*inner/count
        extra=.724 if chaise and i==count-1 else 0
        if extra:
            _legs(inner/count-.17,extra-.13,base,.037,INK,.006,x,-depth/2-extra/2)
            box(m,(x,-depth/2-.353,(.29+base)/2),(inner/count-.006,extra,.29-base),.024,r=.044)
        pad(m,(x,-.087-extra/2,.37),(inner/count-.003,depth-.148+extra,.174),soft=.28,n=4,seed=i)
        pad(m,(x,depth/2-.256,.644),(inner/count,.494,.197),(1.343,0,0),.69,4,seed=i*2)
    _scatter(-inner/2+.20,.018,.613,GOLD if m!=CREAM else RUST,-.21)
    if count>2:_scatter(inner/2-.199,.04,.61,FLAX if chaise else SEA,.24,.385)

@piece
def three_sofa():
    _sofa(2.244,.947,FLAX,3,.149,.144)
    box(NUT,(0,0,.139),(2.167,.864,.024),.004,r=.026)

@piece
def chaise_sofa():
    _sofa(2.715,1.002,'linen slate',3,.193,.069,True)

@piece
def loveseat():
    _sofa(1.543,.883,CREAM,2,.159,.145)
    for s in S:
        pad(CREAM,(s*.685,-.061,.622),(.193,.736,.103),soft=.42)

@piece
def sofa_bed():
    _legs(1.774,.658,.224,.043,OAK,.055)
    box(INK,(0,0,.213),(1.869,.676,.045),.004,r=.029)
    for s in S:
        x=s*.479
        pad(SEA,(x,-.094,.335),(.959,.711,.215),soft=.26,n=6)
        pad(SEA,(x,.315,.632),(.959,.614,.201),(1.216,0,0),.32,6)
        for u in S:
            p=(x+u*.221,.208,.653)
            disc('linen ink',p,.016,.009,.003,(1.216,0,0),24)
        disc(INK,(s*.931,.207,.358),.069,.036,.003,(0,pi/2,0))
        disc(SS,(s*.951,.207,.358),.022,.01,.002,(0,pi/2,0))
    _scatter(.674,.012,.585,GOLD,.27,.388)

def _lounge(m,rock=False):
    box(m,(0,0,.302),(.73,.74,.153),.046,r=.094,n=7)
    pad(m,(0,-.079,.411),(.579,.614,.159),soft=.38,n=6)
    pad(m,(0,.299,.728),(.723,.797,.187),(1.327,0,0),.39,6)
    for s in S:
        x=s*.339
        profile(m,[(.255,.132,.66,.064,0,-.024),(.32,.144,.716,.069,0,-.047),
                   (.564,.142,.714,.069,0,-.049),(.613,.132,.705,.064,0,-.046),
                   (.641,.104,.676,.051,0,-.043),(.65,.047,.611,.022,0,-.035)],(x,0,0),n=9)
        if not rock:
            profile(m,[(.56,.114,.36,.054,0,.144),(.647,.129,.37,.062,0,.129),
                       (.702,.128,.368,.061,s*.002,.124),(.785,.119,.402,.058,s*.013,.125),
                       (.854,.122,.426,.059,s*.023,.128),(.902,.127,.436,.06,s*.028,.135),
                       (.962,.128,.415,.06,s*.028,.152),(1.017,.124,.376,.06,s*.024,.181),
                       (1.063,.115,.307,.054,s*.017,.224),(1.093,.099,.257,.046,s*.008,.241),
                       (1.116,.069,.204,.033,0,.262),(1.122,.036,.141,.017,0,.279)],(x,0,0),n=9)
    pad(m,(0,.188,.772),(.573,.635,.115),(1.326,0,0),.68,6)
    pad(FLAX if rock else GOLD,(0,.043,.546),(.474,.193,.127),(1.19,0,.031),.94,5)

@piece
def wing_chair():
    _legs(.601,.59,.251,.037,NUT,.044)
    _lounge(SEA)
    for s in S:
        # The welt follows the wing profile at the forward roll.
        path=[(s*(.339+dx),y,z) for z,y,dx in ((.63,-.057,0),(.702,-.06,.002),(.785,-.076,.013),(.854,-.085,.023),(.902,-.083,.028),(.962,-.055,.028),(1.017,-.007,.024),(1.063,.071,.017),(1.093,.113,.008),(1.116,.16,0))]
        tube(SEA,path,.004,8)

@piece
def nursing_rocker():
    _lounge(CREAM,True)
    for s in S:
        x=s*.288
        track=[(x,y,.022+.315*y*y) for y in np.linspace(-.49,.548,39)]
        rings=[[(x+dx,y,z+dz) for dx,dz in loop(.048,.044,.006)] for x,y,z in track]
        loft(OAK,rings[::-1],grain=1)
        for a in S:beam(OAK,(x,a*.308,.051),(x,a*.203,.245),.045,.054,.004)
    for y in (-.278,.278):
        rod(OAK,(-.29,y,.102),(.29,y,.102),.016)

@piece
def boucle_pouf():
    disc(NUT,(0,0,.026),.256,.052,.004,n=72)
    rings=[]
    for z,r,amp in ((.046,.257,.004),(.054,.28,.009),(.073,.296,.015),(.095,.301,.017),
                    (.211,.307,.019),(.331,.303,.017),(.356,.296,.013),(.373,.278,.006),
                    (.378,.269,.002),(.388,.253,0),(.397,.19,0),(.402,.116,0),(.398,.051,0)):
        ring=[]
        for a in np.arange(144)*tau/144:
            q=r-amp*(.5+.5*cos(18*a+.04*sin(4*a)))**2
            ring.append((q*cos(a),q*sin(a),z+.0018*sin(8*a)))
        rings.append(ring)
    loft(CREAM,rings)
    tube(FLAX,rings[8],.003,7,True)


@piece
def task_chair():
    m='linen ink'
    for i in range(5):
        a=i*tau/5;u,v=cos(a),sin(a)
        x,y=.324*u,.324*v
        for s in S:
            disc(BL,(x+s*.015,y,.033),.033,.019,.003,(0,pi/2,0),20)
            disc('steel pewter',(x+s*.024,y,.033),.014,.003,.001,(0,pi/2,0),16)
        box(INK,(x,y,.066),(.032,.044,.058),.008,n=2)
        beam(INK,(.023*u,.023*v,.136),(x,y,.087),.034,.045,.004)
    lathe(INK,ZERO,[(.073,.04),(.095,.052),(.149,.054),(.157,.045),(.16,.026),(.298,.026),(.302,.023)])
    disc(SS,(0,0,.325),.017,.088)
    box(INK,(0,0,.372),(.322,.315,.067),.016,r=.056)
    rod(INK,(.075,-.034,.364),(.267,-.045,.348),.007)
    box(BL,(.266,-.048,.346),(.073,.039,.019),.007)
    pad(m,(0,-.032,.443),(.521,.492,.116),soft=.29,n=6)
    for s in S:
        beam(INK,(s*.125,0,.372),(s*.28,.02,.423),.03,.051)
        box(INK,(s*.28,.02,.541),(.034,.063,.272),.009)
        box(BL,(s*.28,-.023,.681),(.086,.252,.037),.014,r=.039)
    tube(INK,bez([(0,.068,.369),(0,.34,.343),(0,.311,.443),(0,.362,.762)]),.03)
    def back(u,v):
        s=2*u-1
        return (.238*s*(1-.11*v-.092*abs(2*v-1)**8),
                .24+.129*v-.062*s*s-.048*sin(v*tau),.468+.559*v-.033*s**8*(2*v-1))
    sheet(m,back,18,21,.015)
    for u in (0,1):tube(INK,[back(u,v) for v in np.linspace(0,1,25)],.016)
    for v in (0,.39,1):
        tube(INK,[np.array(back(u,v))+[0,.019,0] for u in np.linspace(0,1,21)],.018)
    for s in S:
        tube(INK,bez([(0,.329,.62),(s*.107,.326,.597),(s*.174,.259,.664),back(.5+.5*s,.39)]),.013)
    pad(m,(0,.216,.63),(.354,.126,.057),(1.537,0,0),.31,3)
    tube(INK,bez([(0,.358,.73),(0,.508,.856),(0,.389,1.075),(0,.36,1.126)]),.019)
    pad(m,(0,.329,1.129),(.328,.167,.111),(1.406,0,0),.52,4)

@piece
def fork_chair():
    for s in S:
        rod(OAK,(s*.223,-.20,.0008),(s*.221,-.153,.68),.014,20,.021)
        rod(OAK,(s*.213,.203,.0008),(s*.211,.165,.749),.015,20,.021)
        rod(OAK,(s*.221,-.162,.414),(s*.211,.17,.414),.021)
        rod(OAK,(-.223,s*.168,.412),(.223,s*.168,.412),.022)
        rod(OAK,(s*.222,-.191,.23),(s*.215,.193,.23),.012)
        tube(OAK,bez([(0,.192,.485),(s*.014,.223,.664),(s*.094,.26,.69),(s*.156,.233,.757)]),.016,16)
    rod(OAK,(-.214,.01,.23),(.214,.01,.23),.013)
    rod(OAK,(0,.174,.412),(0,.212,.568),.024,20,.018)
    rim=[(.266*sin(t),.263*cos(t),.715+.057*cos(t)) for t in np.linspace(-2.386,2.386,49)]
    tube(OAK,rim,.023,18)
    box('paper cord',(0,-.003,.441),(.421,.412,.041),.013,r=.051,n=7)
    for j in range(57):
        x=(j-28)*.00694
        y=.199-.017*(abs(x)/.195)**8
        tube('paper cord',[(x,-y,.438),(x,-y,.453),(x,-y+.009,.461),(x,0,.461),(x,y-.009,.461),(x,y,.448)],.0034,7)

@piece
def shell_chair():
    _legs(.284,.272,.435,.023,ASH,.073)
    for s in S:
        for t in S:
            rod(INK,(s*.185,t*.181,.178),(-s*.146,t*.143,.413),.004)
            rod(INK,(s*.185,t*.181,.178),(s*.146,-t*.143,.413),.004)
    box(INK,(0,0,.424),(.339,.331,.025),.01,r=.065)
    def seat(u,v):
        s=u*2-1
        bend=max(0,min(1,(v-.46)*5))
        a=bend*pi*.445
        y=-.244+.704*min(.46,v)+.125*sin(a)+.133*max(0,v-.66)
        z=.45+.125*(1-cos(a))+.90*max(0,v-.66)-.03*exp(-v*17)
        lip=.046*s*s*(1+.7*sin(v*pi))
        return (.245*s*(1-.14*v-.18*abs(2*v-1)**10),y-lip*sin(a)+.043*s**8*(1-v)**10,z+lip*cos(a)-.039*s**8*v**9)
    sheet('lacquer clay',seat,32,40,.008,True)

@piece
def dining_chair():
    _legs(.347,.339,.421,.024,NUT,.04)
    box(NUT,(0,0,.401),(.435,.407,.041),.007,r=.047)
    for s in S:beam(NUT,(s*.174,.17,.372),(s*.182,.219,.754),.032,.027)
    pad(CREAM,(0,-.028,.461),(.473,.457,.113),soft=.39,n=7)
    # A bowed walnut back follows the lumbar pad, with open space below it.
    def lumbar(u,v):
        a=u*2-1
        return (.247*a*(1-.108*abs(v*2-1)**6),
                .195+.063*v-.071*a*a-.021*sin(pi*v),.542+.306*v-.023*a**6*(2*v-1))
    sheet(NUT,lambda u,v:np.array(lumbar(u,v))+[0,.028,0],27,15,.015,True)
    sheet(CREAM,lambda u,v:np.array(lumbar(u,v))+[0,-.023*sin(pi*u)*sin(pi*v),0],27,18,.035,True)
    for s in S:disc(BR,(s*.182,.222,.743),.006,.024,.001,(pi/2,0,0),16)

@piece
def counter_stool():
    _legs(.268,.268,.625,.022,NUT,.068)
    for s in S:
        for z in (.212,.568):
            r=.202-.108*z
            rod(BR if z<.3 else NUT,(-r,s*r,z),(r,s*r,z),.011)
            rod(NUT,(s*r,-r,z+.022),(s*r,r,z+.022),.012)
    disc(NUT,(0,0,.62),.198,.037,.004,n=64)
    lathe('leather',ZERO,[(.635,.173),(.639,.19),(.65,.199),(.675,.198),(.686,.184),(.693,.147),(.698,.081),(.696,.029)],64)
    tube('leather',[(.198*cos(a),.198*sin(a),.674) for a in np.arange(64)*tau/64],.003,7,True)

@piece
def hall_bench():
    for s in S:
        for t in S:box(OAK,(s*.485,t*.157,.205),(.042,.041,.41),.004)
        for h in (.086,.369):
            box(OAK,(s*.485,0,h),(.033,.291,.048),.003)
    for i in range(6):box(OAK,(0,(i-2.5)*.049,.118),(.995,.036,.019),.003)
    box(OAK,(0,0,.415),(1.08,.396,.035),.004,r=.029)
    pad(MOSS,(0,0,.472),(1.036,.359,.094),soft=.29,n=8)


@piece
def oak_table():
    for i in range(5):
        board(OAK,(0,(i-2)*.18,.733),(1.84,.1796,.034),.001,n=5)
    for i in S:
        for j in S:
            x,y=i*.794,j*.34
            profile(OAK,[(0,.041,.041,.008,i*.04,j*.033),(.006,.044,.044,.009,i*.04,j*.033),
                         (.573,.072,.072,.012),(.629,.074,.074,.012),(.718,.074,.074,.012)],(x,y,0),grain=2)
            for z in (.658,.692):rod(NUT,(x+i*.033,y,z),(x+i*.038,y,z),.005,12)
        board(OAK,(0,i*.341,.67),(1.519,.025,.095),.003)
        board(OAK,(i*.793,0,.67),(.025,.609,.095),.003)

@piece
def extension_table():
    # The centre leaf is stored below the runners with the two halves closed.
    for s in S:
        arc=[(.557*cos(a),.557*sin(a)) for a in np.linspace(-pi/2,pi/2,57)]
        rings=[]
        for z,r in ((.714,.995),(.715,.998),(.717,1),(.745,1),(.748,.998),(.749,.995)):
            rings.append([(s*(x*r+.0013),s*y*r,z) for x,y in arc])
        loft(ASH,rings)
        box(INK,(0,s*.154,.685),(.767,.036,.061),.003)
        box(SS,(0,s*.175,.684),(.323,.011,.037))
    box(ASH,(0,0,.652),(.72,.418,.033),.003)
    lathe(ASH,ZERO,[(.003,.292),(.008,.299),(.018,.298),(.034,.27),(.079,.196),(.138,.161),
                   (.436,.115),(.544,.124),(.608,.156),(.638,.216)],64,grain=2)
    disc(INK,(0,0,.003),.282,.006,n=56)
    for i in range(38):
        a=i*tau/38
        tube(ASH,[(r*cos(a),r*sin(a),z) for z,r in ((.077,.198),(.139,.162),(.436,.116),(.544,.125),(.61,.157))],.006,8)

def _case(x,y,z,w,d,h,m,back=None):
    # z is the bottom. The back sits in a rebate behind the shelves.
    for s in S:
        board(m,(x+s*(w/2-.009),y,z+h/2),(.018,d,h),.0015)
        board(m,(x,y,z+h/2+s*(h/2-.009)),(w-.035,d-.001,.018),.0015)
    board(back or m,(x,y+d/2-.008,z+h/2),(w-.034,.011,h-.034),.001)

def _drawers(x,y,z,w,h,heights,m,handle=BR):
    for q in heights:
        front(m,x,y,z+q*h/2,w,q*h,handle)
        z+=q*h

@piece
def writing_desk():
    box(IV,(0,0,.73),(1.348,.637,.034),.004,r=.025,n=6)
    _case(.427,.014,.049,.438,.582,.666,IV)
    box(INK,(.427,.024,.026),(.391,.511,.052))
    _drawers(.427,-.299,.05,.435,.661,[.415,.304,.281],IV,INK)
    for y in (-.242,.242):
        box(IV,(-.603,y,.363),(.058,.052,.705),.004)
        disc(INK,(-.603,y,.008),.027,.016)
    box(IV,(-.201,.245,.62),(.801,.028,.19))
    disc(INK,(-.467,.226,.747),.032,.005)
    disc('steel pewter',(-.467,.226,.75),.025,.003)
    box(BL,(-.467,.212,.751),(.029,.012,.003),.001,r=.005)

@piece
def standing_desk():
    board(OAK,(0,0,1.074),(1.54,.751,.032),.004,r=.036,n=6)
    for s in S:
        x=s*.58
        for t in S:disc(BL,(x,t*.273,.007),.032,.014,n=24)
        box(INK,(x,0,.033),(.086,.672,.042),.008,r=.038,n=5)
        for i in range(3):
            a=.092-i*.009
            box(INK,(x,0,.217+i*.319),(a,a-.021,.34),.003,r=.009)
            box(BL,(x,0,.383+i*.319),(a+.003,a-.018,.012),.002,r=.009)
        box(INK,(x,0,1.037),(.12,.57,.049),.004,r=.013)
    for s in S:box(INK,(0,s*.075,1.023),(1.119,.043,.062),.004)
    box(INK,(.479,-.357,1.042),(.189,.061,.033),.004)
    for j in range(5):
        box('steel pewter',(.469+j*.021,-.389,1.042),(.016,.005,.014),.002)
    box(GL,(.422,-.389,1.042),(.049,.004,.018),.001)
    for i in S:
        box(INK,(i*.33,.225,1.004),(.023,.026,.11))
    box(INK,(0,.225,.951),(.92,.129,.022),.004,r=.019)
    for i in S:box(INK,(0,.225+i*.059,.972),(.918,.009,.054),.003)

@piece
def folding_desk():
    board(ASH,(0,-.263,.316),(.965,.499,.032),.003,r=.021)
    box(IV,(0,-.012,.188),(.90,.024,.376),.003)
    for s in S:
        x=s*.354
        for z in (.042,.251):
            rod(SS,(x,-.021,z),(x,-.035,z),.007)
        box(INK,(x,-.036,.159),(.049,.025,.274),.003)
        box(INK,(x,-.225,.286),(.045,.395,.031),.003)
        beam(INK,(x,-.046,.043),(x,-.361,.277),.021,.028)
        rod(SS,(x-.03,-.068,.281),(x+.03,-.068,.281),.014)
        for t in S:
            disc(SS,(x+t*.016,-.214,.17),.014,.008,.001,(0,pi/2,0),20)


@piece
def nest_tables():
    for x,y,r,h,m in ((-.148,.05,.322,.485,NUT),(.282,-.102,.243,.364,OAK)):
        disc(m,(x,y,h-.014),r,.028,.004,n=76)
        disc(INK,(x,y,h-.029),r-.018,.011,n=64)
        angles=np.linspace(.57,5.022,45)
        g=.009 if x<0 else .008
        rail=[(x+(r-.034)*cos(a),y+(r-.034)*sin(a),g) for a in angles]
        tube(INK,rail,g)
        for a in angles[::22]:
            u,v=x+(r-.034)*cos(a),y+(r-.034)*sin(a)
            rod(INK,(u,v,.009),(u,v,h-.029),.009)
            disc(BR,(u,v,h-.047),.011,.028,n=16)

@piece
def marble_table():
    board(MAR,(0,0,.383),(1.21,.662,.034),.004,r=.288,n=15)
    for s in S:
        x=s*.304
        lathe(NUT,(x,0,0),[(0,.136),(.007,.14),(.024,.142),(.336,.142),(.351,.137),(.365,.134)],52,grain=2)
        disc(BR,(x,0,.361),.138,.014,.002,n=48)
        for j in range(32):
            a=tau*j/32
            rod(NUT,(x+.14*cos(a),.14*sin(a),.018),(x+.14*cos(a),.14*sin(a),.347),.009,9)

@piece
def entry_console():
    for s in S:
        for j in S:
            x,y=s*.503,j*.128
            rod(BR,(x,y,0),(x,y,.042),.014)
            rod(INK,(x,y,.04),(x,y,.683),.014)
        rod(INK,(s*.503,-.128,.194),(s*.503,.128,.194),.01)
    box(NUT,(0,0,.211),(1.057,.203,.024),.004,r=.031)
    _case(0,.009,.669,1.115,.303,.147,NUT)
    for s in S:front(NUT,s*.278,-.165,.74,.554,.137)
    box(NUT,(0,0,.824),(1.146,.343,.022),.003,r=.019)

def _mirror(x,y,z,r):
    disc(BR,(x,y,z),r,.028,.003,(pi/2,0,0),80)
    disc(MIR,(x,y-.015,z),r-.009,.005,.0018,(pi/2,0,0),80)
    tube(BR,[(x+(r-.005)*cos(t),y-.015,z+(r-.005)*sin(t)) for t in np.arange(80)*tau/80],.0046,9,True)

@piece
def dressing_table():
    _legs(.865,.316,.633,.03,ASH,.034)
    _case(0,.006,.618,1.019,.418,.125,IV)
    for i in S:
        front(IV,i*.253,-.227,.681,.505,.115,None)
        rod(BR,(i*.254,-.225,.681),(i*.254,-.251,.681),.009)
        disc(BR,(i*.254,-.25,.681),.018,.01,.003,(pi/2,0,0))
        rod(BR,(i*.171,.178,.76),(i*.171,.178,1.143),.009)
        disc(BR,(i*.171,.178,.765),.024,.009)
    board(ASH,(0,0,.753),(1.063,.478,.026),.004,r=.039)
    _mirror(0,.159,1.13,.317)

@piece
def play_table():
    for s in S:
        for j in S:
            x,y=s*.261,j*.208
            a=(x+s*.04,y+j*.043,0)
            rod('lacquer blue',(a[0],a[1],.004),(x,y,.475),.022,24,.032)
            disc(BL,(a[0],a[1],.003),.019,.006,.001,n=20)
            disc(ASH,(x,y,.461),.045,.029,.004)
    box(ASH,(0,0,.482),(.805,.687,.031),.004,r=.165,n=12)
    box(IV,(0,0,.498),(.798,.68,.005),.002,r=.162,n=12)


def _reeds(x,y,z,w,h,count,m,r):
    for j in range(count):
        box(m,(x+w*((j+.5)/count-.5),y,z),(w/count-.003,r*2,h),.002,r=r,n=2,grain=2)

@piece
def sliding_wardrobe():
    box(NUT,(0,.017,.044),(1.93,.524,.088),.003)
    _case(0,.028,.082,2,.571,2.118,OAK)
    for h in (.102,2.18):
        box(INK,(0,-.279,h),(1.969,.068,.018))
        for y in (-.266,-.298):box(SS,(0,y,h), (1.967,.009,.025))
    for s in S:
        x=s*.484;y=-.271+s*.015
        board(IV if s<0 else OAK,(x,y,1.142),(1.011,.022,2.063),.002,grain=2)
        for j in S:
            box('steel pewter',(x+j*.5025,y,1.142),(.012,.026,2.065),.002)
        pull(s*.913,y-.01,1.047,.506,INK,True)
    for x in (-.827,-.156):
        box(OAK,(x,-.301,1.14),(.013,.01,2.052),.002)

@piece
def clothes_rail():
    for s in S:
        x=s*.522
        for j in S:
            rod(INK,(x,j*.218,.014),(x,j*.174,1.715),.016)
            disc(BL,(x,j*.218,.009),.019,.018,n=20)
        for h in (.129,.39,1.705):
            rod(INK,(x,-.219+.025*h,h),(x,.219-.025*h,h),.014)
    board(ASH,(0,0,.156),(1.077,.386,.029),.003,r=.026)
    board(ASH,(0,0,1.734),(1.126,.437,.033),.003,r=.024)
    rod(BR,(-.529,0,1.581),(.529,0,1.581),.014)
    for x in (-.507,.507):
        rod(INK,(x,0,1.58),(x,0,1.728),.011)
        disc(BR,(x,0,1.717),.026,.01)
    for j in range(7):
        board(ASH,(0,(j-3)*.052,.41),(1.051,.038,.021),.003,n=2)
    for s in S:rod(INK,(s*.522,.211,.399),(-s*.522,.183,1.51),.005)

@piece
def tall_bookcase():
    box(NUT,(0,.009,.041),(.834,.267,.082))
    _case(0,0,.078,.89,.312,2.021,OAK,ASH)
    for i in range(1,6):
        z=.096+i*.331
        board(OAK,(0,-.009,z),(.855,.291,.024),.002)
        for s in S:
            for y in (-.104,.094):
                rod(SS,(s*.414,y,z-.015),(s*.429,y,z-.015),.0045,9)
    for s in S:box(OAK,(s*.443,-.151,1.087),(.016,.017,2.021),.003)

@piece
def cube_shelf():
    box(ASH,(0,.009,.028),(1.4,.319,.056),.003)
    for i in range(3):
        box(IV,(0,0,.068+i*.362),(1.469,.382,.026),.002)
    for i in range(5):
        for j in range(2):
            board(ASH if i%4 else IV,((i-2)*.361,0,.249+j*.362),(.024,.379,.337),.002)
    for i,j in ((0,0),(2,1),(3,0)):
        box(ASH,((i-1.5)*.361,.181,.249+j*.362),(.339,.014,.337))

@piece
def floating_shelves():
    for i in range(3):
        x=(i%2-.5)*.174;z=.152+i*.354
        board(OAK,(x,-.121,z),(1.082,.24,.036),.003,r=.008,n=6)
        for s in S:
            box(INK,(x+s*.397,-.009,z-.077),(.042,.018,.15),.003)
            box(INK,(x+s*.397,-.083,z-.023),(.038,.164,.013),.003)
            rod(BR,(x+s*.397,-.017,z-.129),(x+s*.397,-.022,z-.129),.006,12)

@piece
def tv_unit():
    _legs(1.563,.313,.137,.026,INK,.017)
    _case(0,.009,.129,1.80,.402,.335,NUT,'lacquer ink')
    for s in S:
        box(NUT,(s*.321,0,.293),(.02,.388,.305))
        x=s*.611
        front(NUT,x,-.215,.295,.576,.315,None)
        box(NUT,(x,0,.308),(.545,.373,.283))
        _reeds(x,-.218,.296,.567,.303,23,NUT,.008)
        box(BR,(s*.395,-.231,.316),(.026,.019,.127),.004)
    box(NUT,(0,-.003,.296),(.628,.384,.021))
    for h in (.23,.37):
        disc(BL,(0,.195,h),.029,.009,.002,(pi/2,0,0))


def _carcass(w,d,z,h,m,x=0,y=0):
    board(m,(x,y+.001,z+h/2),(w-.035,d-.003,h-.001),.002)
    for s in S:
        board(m,(x+s*(w/2-.009),y,z+h/2),(.018,d,h),.0015)

@piece
def sideboard():
    _legs(1.438,.323,.213,.029,OAK,.022)
    _carcass(1.642,.416,.198,.539,OAK)
    for s in S:
        x=s*.543
        front(SAGE,x,-.23,.466,.541,.528,None,2,False)
        box(SAGE,(x,-.208,.466),(.51,.013,.493),.002)
        pull(x-s*.205,-.23,.466,.216,BR,True)
        for j in S:
            board(SAGE,(x+j*.242,-.234,.466),(.051,.012,.519))
            board(SAGE,(x,-.234,.466+j*.234),(.434,.012,.051))
    _drawers(0,-.23,.202,.543,.528,[.37,.35,.28],OAK)
    board(OAK,(0,0,.749),(1.673,.467,.029),.004,r=.022)

@piece
def drawer_chest():
    box(NUT,(0,.011,.044),(.791,.398,.088))
    _carcass(.87,.433,.083,1.008,IV)
    _drawers(0,-.24,.086,.861,1.0,[.246,.222,.208,.184,.14],ASH,INK)
    board(IV,(0,-.011,1.101),(.891,.472,.023),.003,r=.013)

@piece
def nightstand():
    _legs(.369,.299,.153,.022,NUT,.014)
    _case(0,0,.144,.488,.383,.399,NUT)
    board(NUT,(0,-.009,.347),(.455,.365,.02))
    box(NUT,(0,0,.44),(.452,.337,.159))
    front('lacquer ink',0,-.212,.44,.483,.169,None)
    rod(BR,(0,-.21,.44),(0,-.236,.44),.009)
    disc(BR,(0,-.237,.44),.016,.013,.003,(pi/2,0,0))
    board(NUT,(0,-.01,.553),(.501,.416,.023),.003,r=.027,n=6)

@piece
def shoe_cabinet():
    box(ASH,(0,.013,.059),(.74,.181,.118),.003)
    _carcass(.813,.205,.117,1.059,IV)
    for i in range(3):
        h=.295+i*.351
        # Open slots between the solid slats vent the shoe compartments.
        box(INK,(0,-.104,h),(.794,.009,.338))
        board(IV,(0,-.115,h+.056),(.802,.02,.236),.002)
        for j in range(4):
            board(IV,(0,-.115,h-.078-j*.026),(.8,.02,.021),.002)
        for s in S:
            board(IV,(s*.389,-.112,h-.118),(.024,.015,.107))
        pull(0,-.125,h+.119,.294,OAK)
        for s in S:
            disc(SS,(s*.407,-.034,h-.118),.009,.005,.001,(0,pi/2,0),20)
    board(OAK,(0,-.009,1.187),(.836,.243,.025),.003)

def _hook(x,y,z,m):
    path=bez([(x,y,z),(x,y-.072,z-.047),(x,y-.09,z-.02),(x,y-.092,z+.022)],13)
    tube(m,path,.007,12)
    disc(m,(x,y-.092,z+.023),.012,.017,.004,n=18)
    disc(m,(x,y,z),.017,.011,.002,(pi/2,0,0),20)

@piece
def coat_hooks():
    board(NUT,(0,-.015,.099),(.879,.145,.029),.004,(pi/2,0,0),r=.067,n=8)
    for j in range(5):
        x=(j-2)*.167
        _hook(x,-.031,.073,BR)
        rod(BR,(x,-.03,.092),(x,-.094,.194),.009)
        disc(NUT,(x,-.095,.19),.021,.025,.004,(.61,0,0),24)

def _perforations():
    # A single face grid shares the square boundaries between neighbouring holes.
    v=[];f=[];lookup={}
    def vertex(x,y,z):
        key=round(x,6),y,round(z,6)
        if key not in lookup:lookup[key]=len(v);v.append(key)
        return lookup[key]
    for i in range(17):
        for j in range(10):
            x,z=(i-8)*.05,.032+j*.05
            rings=[]
            for r,y in ((0,-.019),(.006,-.019),(.005,-.018),(.005,-.002)):
                ring=[]
                for a in np.arange(8)*tau/8:
                    b=r or .025/max(abs(cos(a)),abs(sin(a)))
                    ring.append(vertex(x+b*cos(a),y,z+b*sin(a)))
                rings.extend(ring)
            f.extend(tuple(rings[k] for k in q) for q in strip(8,4,False))
    mesh(v,f,ASH)
    box(INK,(0,-.001,.257),(.852,.002,.502),.0006)
    for s in S:
        box(ASH,(s*.429, -.009,.257),(.009,.018,.514),.001)
        box(ASH,(0,-.009,.257+s*.253),(.851,.018,.0075),.001)

@piece
def desk_pegboard():
    _perforations()
    for x,z,w in ((-.2,.179,.385),(.222,.378,.326)):
        board(IV,(x,-.092,z),(w,.148,.019),.002,r=.013)
        for s in S:
            rod(ASH,(x+s*.1,-.011,z-.023),(x+s*.1,-.167,z-.023),.014)
    for i in range(3):_hook(.1+i*.1,-.023,.182,INK)
    for j in S:
        for i in S:
            disc(SS,(i*.402,-.019,.257+j*.225),.009,.005,.001,(pi/2,0,0),16)


# A 100 mm toe space, 768 mm body and 32 mm worktop. The bar pulls stay inside the footprint.
def _kdoor(x,w,bottom,h,hand=0,y=-.266):
    z=bottom+h/2
    front(SAGE,x,y,z,w,h,None,2,False)
    for s in S:
        box(INK,(x+s*(w/2-.022),y+.022,z),(.018,.01,min(.11,h*.5)),.001,n=1)
    if hand:
        pull(x+hand*(w/2-.057),y,bottom+h-.165,.194,BR,True,.0275)
    else:pull(x,y,bottom+h-.064,min(w*.47,.285),BR,False,.025)

def _work(w,x=0,y=0,d=.60):
    board(MAR,(x,y,.884),(w,d,.032),.0025,n=4,grain=0)

def _base(w=.60,top=True,h=.768):
    box('lacquer ink',(0,.053,.051),(w-.001,.491,.102),.0015)
    _carcass(w-.001,.542,.10,h,SAGE,0,.028)
    if top:_work(w)

@piece
def base_60():
    _base()
    _kdoor(0,.60,.101,.766,1)

@piece
def drawers_60():
    _base()
    for b,h in ((.101,.322),(.423,.276),(.699,.168)):_kdoor(0,.60,b,h)

def _cutout(m,w,d,z,h,cw,cd,cy,r,x=0,y=0,rad=.004,n=10):
    # Continuous stone around the opening, with radiused upper arrises.
    b=min(.002,h*.22)
    profile(m,[(0,w-2*b,d-2*b,rad-b),(b,w,d,rad),(h-b,w,d,rad),(h,w-2*b,d-2*b,rad-b),
               (h,cw+2*b,cd+2*b,r+b,0,cy),(h-b,cw,cd,r,0,cy),(0,cw,cd,r,0,cy)],
            (x,y,z),n=n,cap=False,wrap=True)

def _drain(x,y,z,r=.032):
    for i,(m,a,h) in enumerate(((SS,1,.002),(BL,.86,.0028),(SS,.705,.0036))):
        disc(m,(x,y,z+h*.5+i*.00025-.00015),r*a,h,.0007,n=32)
    for i in range(9):
        a=i*tau/9
        disc(INK,(x+r*.45*cos(a),y+r*.45*sin(a),z+.0036),.094*r,.001,.00035,n=10)

@piece
def sink_80():
    _base(.80,False,h=.54)
    for s in S:
        x=s*.39
        board(SAGE,(x,.028,.75),(.018,.54,.239))
        _kdoor(s*.20,.4,.101,.766,-s)
    board(SAGE,(0,.29,.752),(.766,.018,.234))
    _cutout(MAR,.80,.60,.868,.032,.672,.424,-.027,.046)
    profile(SS,[(.671,.531,.298,.051),(.676,.591,.347,.054),(.686,.622,.371,.058),
                (.714,.633,.383,.05),(.892,.643,.4,.035),(.902,.651,.409,.037),
                (.903,.68,.435,.048),(.898,.686,.44,.05),(.696,.653,.401,.05),
                (.675,.627,.383,.052),(.666,.554,.315,.069)],(0,-.027,0),n=10,inward=True)
    _drain(0,.026,.671,.044)
    tap(.04,.241,.9)

@piece
def corner_base():
    # Return along the left wall. The 300 mm inside legs meet at a folding hinge.
    box('lacquer ink',(0,.202,.051),(.899,.493,.102))
    box('lacquer ink',(-.203,-.247,.050),(.492,.404,.100))
    _carcass(.899,.542,.10,.768,SAGE,0,.178)
    _carcass(.542,.355,.1,.768,SAGE,-.178,-.271)
    _work(.90,0,.15)
    _work(.60,-.15,-.3002,.2996)
    _kdoor(.285,.33,.101,.766,0,-.116)
    board(SAGE,(.107,-.284,.484),(.021,.328,.762),.002)
    for h in (.197,.763):disc(BR,(.119,-.117,h),.009,.068,n=18)

@piece
def dishwasher_60():
    _base()
    front(SAGE,0,-.266,.447,.60,.687,None,2,False)
    box(SS,(0,-.242,.531),(.577,.011,.614))
    box(SS,(0,-.256,.829),(.596,.025,.072),.002)
    box(GL,(.147,-.27,.829),(.149,.004,.032),.002,r=.002)
    for i in range(3):disc('glow amber' if i==0 else SS,(.104+i*.026,-.273,.829),.004,.004,.001,(pi/2,0,0),12)
    for x in (-.253,-.204,-.155):disc('steel pewter',(x,-.272,.829),.011,.009,.002,(pi/2,0,0),20)
    pull(0,-.265,.743,.357,BR,False,.025)

@piece
def hob_60():
    _base(top=False)
    _cutout(MAR,.60,.60,.868,.032,.555,.493,.009,.016)
    box(INK,(0,.009,.871),(.544,.484,.032),.002,r=.016)
    box(GL,(0,.009,.89),(.554,.492,.0188),.0015,r=.015,n=5)
    for x,y,r in ((-.13,-.10,.092),(.127,-.10,.071),(-.128,.123,.082),(.127,.123,.104)):
        for rad in (r,r-.005):
            tube('steel pewter',[(x+rad*cos(a),y+rad*sin(a),.89956) for a in np.arange(44)*tau/44],.00044,5,True)
        for j in S:box('steel pewter',(x+.011*j,y,.89961),(.009,.001,.0004),.00016,n=1)
    for i in range(6):disc('glow amber' if i==1 else 'steel pewter',(-.06+i*.024,-.209,.89961),.003,.0006,.0002,n=12)
    _kdoor(0,.6,.101,.139)
    box(INK,(0,-.254,.552),(.596,.024,.619),.003)
    box(GL,(0,-.269,.496),(.581,.012,.493),.003,r=.006)
    box('lacquer ink',(0,-.276,.476),(.501,.004,.324),.001)
    for j in range(3):
        box('steel pewter',(0,-.278,.399+j*.068),(.46,.001,.003),.0004,n=1)
    pull(0,-.274,.695,.484,SS,False,.019)
    box(SS,(0,-.269,.806),(.591,.009,.112),.002)
    box(GL,(0,-.274,.808),(.195,.006,.071),.002)
    for s in S:
        x=s*.212
        disc(INK,(x,-.28,.808),.038,.014,.002,(pi/2,0,0))
        disc(SS,(x,-.291,.808),.034,.016,.003,(pi/2,0,0))
        box(BL,(x,-.299,.83),(.003,.001,.014),.0004)
    for i in range(4):box('glow amber',((i-1.5)*.019,-.277,.808),(.01,.001,.004),.0004,n=1)


@piece
def tall_larder():
    box('lacquer ink',(0,.053,.051),(.598,.492,.102))
    _carcass(.600,.543,.10,2,SAGE,0,.0285)
    _kdoor(0,.60,.101,1.301,1)
    front(SAGE,0,-.266,1.75,.60,.696,None,2)
    pull(.243,-.266,1.567,.194,BR,True,.0275)
    for i in range(4):
        box(INK,(0,-.194,.022+.019*i),(.416,.005,.006),.001)

def _wall_cabinet(w,count):
    _carcass(w,.319,0,.65,SAGE,0,-.16)
    for i in range(count):
        x=(i-(count-1)/2)*w/count
        front(SAGE,x,-.342,.325,w/count,.647,None,2,False)
        pull(x+(w/count/2-.055)*(1-2*i),-.342,.137,.158,BR,True,.025)
        for s in S:
            box(INK,(x,-.32,.326+s*.208),(.093,.013,.036))
    box(SS,(0,-.265,.003),(w-.067,.016,.006))
    box(IV,(0,-.274,.002),(w-.078,.008,.004))

@piece
def wall_60():
    _wall_cabinet(.60,1)

@piece
def wall_80():
    _wall_cabinet(.80,2)

@piece
def cooker_hood():
    box(SS,(0,-.144,.504),(.273,.286,.724),.003,r=.018)
    box('steel pewter',(0,-.143,.662),(.28,.291,.026),.003,r=.017)
    profile(SS,[(.029,.60,.478,.018,0,-.239),(.052,.595,.476,.017,0,-.238),
                (.057,.586,.471,.016,0,-.236),(.164,.284,.292,.016,0,-.146),
                (.17,.276,.288,.016,0,-.144)],n=6)
    box(INK,(0,-.242,.027),(.598,.477,.043),.003,r=.011)
    box(SS,(0,-.484,.029),(.593,.009,.034),.002)
    for i in range(5):rod(INK,((i-2)*.026,-.486,.028),((i-2)*.026,-.492,.028),.006,12)
    for s in S:
        box('steel pewter',(s*.124,-.178,.006),(.235,.286,.011),.002)
        for j in range(11):
            box(INK,(s*.124,-.176+.021*(j-5),.003),(.208,.006,.006),.001,n=1)
        disc('glow opal',(s*.207,-.397,.005),.029,.009,n=24)
        for j in range(7):
            box(INK,(s*.1365,-.119,.694+.017*j),(.003,.164,.007),.001,n=1)

@piece
def kitchen_island():
    _work(1.60,0,0,.9)
    _carcass(1.555,.534,.1,.768,SAGE,0,-.123)
    box('lacquer ink',(0,-.109,.051),(1.46,.459,.102))
    for s in S:
        x=s*.392
        for b,h in ((.101,.322),(.423,.276),(.699,.168)):_kdoor(x,.784,b,h,0,-.414)
        board(OAK,(s*.786,-.093,.481),(.019,.646,.773),.002)
        beam(INK,(s*.606,.159,.721),(s*.606,.355,.85),.025)
        box(INK,(s*.606,.251,.852),(.042,.303,.034))
    board(OAK,(0,.154,.482),(1.559,.021,.766),.002)
    _reeds(0,.17,.482,1.556,.759,54,OAK,.009)


def _tray(w,d):
    profile(WT,[(0,w-.023,d-.023,.018),(.006,w-.002,d-.002,.023),(.011,w,d,.026),
                (.059,w,d,.026),(.065,w-.009,d-.009,.031),(.066,w-.069,d-.069,.027),
                (.06,w-.084,d-.084,.03),(.045,w-.114,d-.114,.048),(.039,w-.14,d-.14,.052),
                (.029,w-.264,.137,.049,0,d/2-.211)],n=9)
    box(SS,(0,d/2-.213,.031),(w-.279,.082,.006),.002,r=.012)
    for i in S:box(INK,(0,d/2-.213+i*.034,.034),(w-.303,.005,.001),.0004)

def _rain(x,y,m=SS):
    box(m,(x,y-.016,1.03),(.201,.028,1.957),.004,r=.011)
    box(m,(x,y-.065,.928),(.266,.086,.018),.004,r=.024)
    for s in S:
        u=x+s*.075
        rod(m,(u,y-.027,1.028),(u,y-.076,1.028),.017)
        rod(m,(u,y-.026,1.028),(u,y-.041,1.028),.034)
        rod(m,(x+s*.10,y-.075,1.028),(x+s*.154,y-.075,1.028),.025)
    rod(m,(x-.112,y-.075,1.028),(x+.112,y-.075,1.028),.026)
    rod(m,(x,y-.075,1.034),(x,y-.075,2.119),.013)
    rod(m,(x,y-.022,1.916),(x,y-.075,1.916),.017)
    tube(m,[(x,y-.128+.053*cos(a),2.117+.053*sin(a)) for a in np.linspace(0,pi/2,13)]+
         [(x,y-.415,2.17),(x,y-.432,2.167),(x,y-.44,2.152),(x,y-.44,2.127)],.013,16)
    disc(m,(x,y-.44,2.123),.124,.019,.003,n=54)
    disc('steel pewter',(x,y-.44,2.113),.116,.005,.001,n=48)
    for n,r in ((7,.036),(13,.07),(18,.099)):
        for a in np.arange(n)*tau/n:disc(BL,(x+r*cos(a),y-.44+r*sin(a),2.11),.003,.003,.0006,n=7)
    # The dock keeps the handpiece off the riser; its hose hangs in a free loop.
    rod(m,(x,y-.073,1.48),(x+.125,y-.086,1.48),.014)
    rod(m,(x+.12,y-.083,1.409),(x+.12,y-.153,1.644),.016)
    disc(m,(x+.12,y-.15,1.642),.053,.034,.005,(1.84,0,0))
    disc('steel pewter',(x+.12,y-.167,1.637),.046,.006,.002,(1.84,0,0))
    tube(SS,bez([(x+.039,y-.08,1.01),(x-.029,y-.15,.288),(x+.298,y-.158,.236),(x+.12,y-.083,1.42)],41),.007,10)

def _screen(x,y,w,h,side=False):
    a=pi/2 if side else 0
    box(ICE,(x,y,.063+h/2),(w,.009,h),.001,(0,0,a),n=2)
    for s in S:
        box('glass edge',(x+s*cos(a)*w/2,y+s*sin(a)*w/2,.063+h/2),(.003,.009,h-.002),.001,(0,0,a),n=2)

@piece
def corner_shower():
    _tray(.90,.90)
    _rain(0,.45)
    _screen(.43,.014,.839,1.966,True)
    _screen(-.278,-.405,.319,1.966)
    _screen(.156,-.407,.535,1.959)
    for x,y in ((-.437,-.405),(.43,-.406),(.43,.437)):
        box(SS,(x,y,1.046),(.025,.026,1.978),.0025)
    for h in (.071,2.028):
        box(SS,(0,-.406,h),(.881,.023,.022))
        box(SS,(.43,.014,h),(.020,.841,.020))
    for h in (.349,1.766):box(SS,(.39,-.407,h),(.083,.031,.055),.004)
    pull(-.057,-.409,1.073,.354,SS,True,.032)

@piece
def walk_in():
    _tray(1.405,.816)
    _screen(-.24,-.386,.895,1.942)
    box(INK,(-.684,-.386,1.034),(.027,.022,1.957),.003)
    box(INK,(-.239,-.386,.072),(.912,.02,.024))
    rod(INK,(.174,-.393,1.982),(.174,.405,1.982),.011)
    box(INK,(.174,-.385,1.982),(.047,.034,.052),.003)
    rod(INK,(.174,.386,1.982),(.174,.407,1.982),.027)
    _rain(-.308,.406,INK)

def _oval(m,p,levels,n=84):
    rings=[]
    for z,w,d,*shift in levels:
        x,y=shift or (0,0)
        rings.append([(x+w*cos(a)/2,y+d*sin(a)/2,z) for a in np.arange(n)*tau/n])
    loft(m,rings,p)

@piece
def freestanding_bath():
    _oval(WT,ZERO,[(0,1.158,.489),(.009,1.207,.514),(.035,1.257,.568),(.122,1.355,.634),
                   (.347,1.564,.757),(.532,1.689,.809),(.562,1.694,.813),(.57,1.688,.808),
                   (.574,1.674,.792),(.573,1.616,.735),(.562,1.606,.726),
                   (.514,1.578,.71),(.355,1.407,.65),(.191,1.21,.545),(.138,1.105,.479),
                   (.112,.974,.398),(.107,.812,.336)],96)
    _drain(.303,0,.107,.038)
    box(SS,(0,.347,.501),(.111,.014,.019),.004)
    box(INK,(0,.338,.501),(.091,.006,.009),.002)
    x,y=-.295,.48
    disc(SS,(x,y,.014),.061,.028,.003)
    rod(SS,(x,y,.015),(x,y,.756),.024)
    rod(SS,(x-.051,y,.708),(x+.051,y,.708),.029)
    rod(SS,(x-.052,y,.709),(x-.052,y-.079,.754),.007)
    tube(SS,bez([(x,y,.746),(x,y,.941),(x,y-.325,.936),(x,y-.325,.736)],28),.014,18)
    disc(SS,(x,y-.325,.73),.018,.031)

def _basin(w,d,h,z,y):
    profile(WT,[(0,w*.61,d*.51,.068,0,-.024),(.009,w*.753,d*.687,.084,0,-.03),
                (h*.53,w*.899,d*.858,.085,0,-.028),(h-.031,w,d,.047),(h-.005,w,d,.047),
                (h,w-.009,d-.009,.048),(h,w-.083,d-.144,.057,0,-.039),
                (h-.005,w-.094,d-.16,.06,0,-.039),(h-.067,w-.121,d-.186,.073,0,-.039),
                (.034,w*.624,d*.416,.074,0,-.035),(.024,w*.448,d*.292,.055,0,-.035)],
            (0,y,z),n=12)
    _drain(0,y-.032,z+.024,.026)
    tap(0,y+d/2-.062,z+h,False)

@piece
def basin_vanity():
    _legs(.786,.372,.209,.023,INK,.0)
    _carcass(.936,.465,.201,.535,OAK,0,.012)
    _drawers(0,-.244,.205,.931,.521,[.5,.5],OAK,INK)
    board(MAR,(0,0,.738),(.96,.508,.024),.003,r=.018)
    _basin(.578,.421,.147,.75,0)

@piece
def wall_basin():
    _basin(.489,.377,.163,.211,-.1885)
    rod(SS,(0,-.221,.024),(0,-.221,.221),.021)
    disc(SS,(0,-.221,.061),.035,.122,.004)
    rod(SS,(0,-.219,.086),(0,-.01,.086),.019)
    rod(SS,(0,-.016,.086),(0,0,.086),.048)
    for s in S:
        box(SS,(s*.161,-.05,.266),(.033,.10,.082),.004)


@piece
def mirror_cabinet():
    _carcass(.856,.147,.013,.706,IV,0,-.0735)
    for s in S:
        x=s*.2135
        box(SS,(x,-.156,.363),(.424,.022,.709),.002)
        box(MIR,(x,-.169,.363),(.42,.006,.705),.002,n=5)
        box(BR,(x-s*.173,-.16,.006),(.071,.036,.012),.002)
    box(SS,(0,-.102,.733),(.874,.215,.03),.003,r=.012)
    box('glow opal',(0,-.209,.733),(.836,.012,.023),.003)
    box('glow opal',(0,-.19,.718),(.817,.032,.005),.001)
    # Solid ledge set below the door swing.
    box(OAK,(0,-.119,-.064),(.906,.239,.026),.004,r=.024,n=6)
    for s in S:
        box(OAK,(s*.416,-.076,-.021),(.021,.148,.084),.003)
        box(BR,(s*.42,-.174,.365),(.006,.008,.688),.002)
    box(OAK,(0,-.013,-.024),(.817,.023,.079),.003)
    box(SS,(0,-.078,.017),(.863,.159,.011),.002)

@piece
def modern_toilet():
    profile(WT,[(0,.296,.566,.14,0,.052),(.01,.304,.572,.147,0,.05),
                (.054,.301,.558,.145,0,.056),(.16,.291,.536,.144,0,.06),
                (.214,.32,.58,.158,0,.031),(.277,.354,.633,.175,0,.005),
                (.353,.376,.673,.184,0,-.013),(.382,.374,.668,.183,0,-.013),
                (.391,.36,.656,.178,0,-.01)],n=13)
    box(WT,(0,.216,.341),(.309,.242,.109),.019,r=.068,n=9)
    profile(WT,[(.390,.303,.162,.04),(.398,.319,.17,.041),(.692,.36,.189,.049),
                (.745,.362,.19,.05),(.749,.359,.188,.049)],(0,.245,0),n=10)
    box(WT,(0,.245,.759),(.37,.195,.021),.006,r=.052,n=10)
    disc(SS,(0,.236,.771),.032,.005)
    disc('steel pewter',(0,.236,.774),.027,.003)
    disc(SS,(.008,.236,.776),.016,.003)
    for s in S:
        disc(SS,(s*.106,.122,.401),.021,.023,n=18)
        rod(SS,(s*.056,.122,.414),(s*.142,.122,.414),.014)
        for y in (-.244,.018):
            disc(IV,(s*.118,y,.396),.015,.013,n=16)
            disc(IV,(s*.118,y,.426),.009,.004,.001,n=16)
    profile(IV,[(.398,.354,.435,.174),(.404,.36,.445,.177),(.421,.361,.445,.178),
                (.425,.352,.435,.175)],(0,-.106,0),n=12)
    profile(WT,[(.427,.361,.461,.171),(.43,.369,.469,.177),(.443,.365,.467,.176),
                (.451,.345,.447,.167),(.456,.283,.38,.14)],(0,-.106,0),n=12)

@piece
def towel_ladder():
    for s in S:
        x=s*.258
        rod(OAK,(x,-.178,.008),(x,.16,1.742),.022,22)
        disc(BL,(x,-.178,.008),.022,.016,.002,n=20)
        disc(BL,(x,.164,1.737),.022,.01,.001,(pi/2,0,0))
    for j in range(5):
        h=.309+.296*j;y=-.18+.195*h
        rod(OAK,(-.262,y,h),(.262,y,h),.016,24)
    def towel(u,v):
        a=min(1,max(0,(v-.438)/.108))*pi
        t=(u-.5)*.377
        h=1.493+.021*sin(a)-max(.438-v,v-.546,0)*.879
        fall=max(0,.438-v)/.438
        y=.111-.023*cos(a)-.066*min(1,fall*1.34)+.005*sin(23*u+v*2)*(1-sin(a))
        return (t+.003*sin(v*8),y,h+.003*cos(14*u)*(1-sin(a)))
    sheet(MOSS,towel,26,34,.006,True)
    for v in (.033,.048,.081):tube(COT,[towel(u,v) for u in np.linspace(0,1,35)],.0028,6)

@piece
def linen_hamper():
    lathe('paper cord',ZERO,[(0,.175),(.008,.183),(.034,.188),(.493,.222),(.536,.224),(.54,.217)],64)
    for j in range(27):
        z=.015+j*.0173;r=.182+.071*z
        tube('paper cord',[(r*cos(t),r*sin(t),z+.0015*sin(22*t)) for t in np.arange(40)*tau/40],.0096,5,True)
    lathe(FLAX,ZERO,[(.471,.225),(.478,.23),(.531,.231),(.544,.224),(.549,.195)],52)
    disc(OAK,(0,0,.558),.225,.021,.004,n=60)
    tube('leather',bez([(-.058,0,.567),(-.046,0,.633),(.046,0,.633),(.058,0,.567)]),.009)
    for s in S:
        disc(BR,(s*.058,0,.57),.013,.008,n=16)
        tube('leather',bez([(s*.225,-.069,.48),(s*.281,-.069,.378),(s*.281,.069,.378),(s*.225,.069,.48)]),.009)

@piece
def washer_shelf():
    for s in S:
        x=s*.347
        for t in S:
            y=t*.155
            box(INK,(x,y,.965),(.026,.027,1.911),.003)
            disc(BL,(x,y,.009),.018,.018,n=16)
        for z in (.196,.972,1.362,1.863):
            box(INK,(x,0,z),(.026,.292,.022),.002)
        rod(INK,(x,.164,.976),(-x,.164,1.85),.005)
    for h in (.995,1.385,1.886):
        board(ASH,(0,0,h),(.673,.332,.026),.003)
        box(ASH,(0,.15,h+.046),(.672,.02,.072))
    box(INK,(0,.153,.221),(.675,.022,.046),.003)

def _track(w,h,m):
    rod(m,(-w/2,-.094,h),(w/2,-.094,h),.014,24)
    for s in S:
        disc(m,(s*(w/2-.012),-.094,h),.023,.021,.003,(0,pi/2,0))
        rod(m,(s*(w/2-.063),-.094,h),(s*(w/2-.063),-.01,h),.009)
        rod(m,(s*(w/2-.063),-.018,h),(s*(w/2-.063),0,h),.028)

def _drape(x,w,h,m,pleats,seed,open_side=0):
    def cloth(u,v):
        # Folds are pinched at the header and release unevenly into the hem.
        fan=sin(4*u+seed)*sin(pi*v)
        a=tau*pleats*u+.56*sin(12*u+seed+v*2)+.49*sin(7*u+seed-2*v)*(1-v)+.37*fan
        flare=(1-v)**1.6
        pinch=1-.143*v*v
        xx=x+(u-.5)*w*pinch+.006*sin(a*.5)*flare+.017*fan
        xx+=open_side*.084*sin(pi*v)*(1-.92*max(0,open_side*(u-.5)*2))
        yy=-.093+(.039+.013*flare)*sin(a)+.012*sin(2*a+seed)*v+.012*cos(13*u+v*4)
        yy+=.006*sin(27*u+v*4)+.013*flare*cos(11*u-5*v)
        zz=.012+v*h+.008*(1-v)*sin(22*u+seed)-.003*cos(a)*v
        return xx,yy,zz
    n=pleats*10
    sheet(m,cloth,n,19,.0025 if m==FLAX else .001)
    for v in (.019,.964):
        tube(m,[cloth(i/n,v) for i in range(n+1)],.0037,6)
    for u in (0,1):tube(m,[cloth(u,j/19) for j in range(20)],.003,6)
    for i in range(pleats):
        x1,y1,z1=cloth((i+.5)/pleats,1)
        tube(BR,[(x1,-.094+.025*cos(a),h+.046+.025*sin(a)) for a in np.arange(14)*tau/14],.0028,6,True)
        rod(BR,(x1,-.094,h+.023),(x1,y1,z1-.007),.0035,8)

@piece
def linen_curtains():
    _track(1.6,2.446,BR)
    for s in S:_drape(s*.475,.613,2.39,FLAX,7,1.1*s,s)

@piece
def sheer_curtain():
    _track(1.819,2.416,SS)
    _drape(0,1.792,2.37,'linen voile',15,.43)

@piece
def roller_blind():
    for s in S:
        box(IV,(s*.611,-.052,1.432),(.022,.104,.108),.004,r=.009)
        disc(SS,(s*.596,-.063,1.43),.035,.019,.003,(0,pi/2,0))
    disc(COT,(0,-.063,1.43),.038,1.179,.002,(0,pi/2,0),56)
    # Continuous roller cloth with woven translucent stripes.
    def panel(u,v):
        j=round(18*v)
        q=(j//2+.69*(j%2))/9
        return ((u-.5)*1.174,-.1+.002*sin(8*u)*sin(pi*q),.021+q*1.412)
    sheet(FLAX,panel,14,18,.0016,bands=[FLAX,'linen voile']*9)
    for x in (-.583,.583):
        rod(FLAX,(x,-.1,.018),(x,-.1,1.435),.0023,8)
    box(SS,(0,-.1,.015),(1.183,.016,.03),.004,r=.007)
    for s in S:
        box(IV,(s*.589,-.1,.015),(.017,.019,.028),.003)
        disc(IV,(s*.6,-.064,1.431),.043,.013,.003,(0,pi/2,0),36)
    box(IV,(0,-.057,1.478),(1.229,.115,.021),.003)
    box(IV,(0,-.115,1.445),(1.229,.013,.082),.003)
    path=[(.591,-.063+.022*cos(a),1.43+.022*sin(a)) for a in np.linspace(0,pi,13)]
    path+=[(.591,-.063+.022*cos(a),.542+.022*sin(a)) for a in np.linspace(pi,tau,13)]
    tube(SS,path,.0018,7,True)
    for s in S:
        for j in range(48):
            disc(IV,(.591,-.063+s*.022,.553+.0182*j),.004,.007,.002,n=7)


@piece
def blanket_bench():
    _legs(.993,.318,.099,.033,NUT,.013)
    box('linen rose',(0,0,.225),(1.176,.449,.274),.027,r=.073,n=8)
    box(NUT,(0,0,.359),(1.138,.407,.026),.004,r=.048)
    box('linen rose',(0,0,.388),(1.19,.462,.044),.014,r=.078,n=7)
    for j in range(10):
        pad('linen rose',((j-4.5)*.116,0,.416),(.118,.449,.081),soft=.28,n=3,seam=False)
    tube('linen rose',[(x,y,.383) for x,y in loop(1.188,.461,.077,9)],.0035,8,True)
    for s in S:
        disc(BR,(s*.056,-.231,.32),.01,.008,.002,(pi/2,0,0),18)
    tube('leather',bez([(-.056,-.23,.32),(-.056,-.273,.367),(.056,-.273,.367),(.056,-.23,.32)]),.009)

@piece
def book_sling():
    for s in S:
        x=s*.345
        box(ASH,(x,.126,.401),(.032,.068,.662),.004,r=.014)
        box(ASH,(x,.005,.039),(.036,.384,.078),.004,r=.017)
        beam(ASH,(x,-.144,.05),(x,.12,.69),.038,.051,.004)
        for z in (.039,.662):
            disc(BR,(x+s*.018,.117,z),.009,.006,.001,(0,pi/2,0),16)
    for i in range(5):
        z=.226+i*.109;y=-.144+(z-.05)*.264/.64
        rod(OAK,(-.352,y,z),(.352,y,z),.012,18)
        if i==4:break
        def pocket(u,v):
            a=v*pi
            return (.632*(u-.5),y+.02248-.032*cos(a),z+.109*v-.194*sin(a)-.022*sin(pi*u)*sin(a))
        sheet([MOSS,COT,GOLD,COT][i],pocket,14,16,.005,True)
    rod(ASH,(-.348,.122,.098),(.348,.122,.098),.015)

@piece
def prep_cart():
    for s in S:
        for t in S:
            x,y=s*.327,t*.188
            disc(BL,(x,y,.044),.044,.03,.004,(0,pi/2,0),22)
            disc(SS,(x,y,.044),.026,.036,.003,(0,pi/2,0),20)
            for j in S:
                box(INK,(x+j*.019,y,.075),(.006,.031,.068),.002)
                rod(SS,(x+j*.014,y,.044),(x+j*.024,y,.044),.009,10)
            box(INK,(x,y,.487),(.034,.036,.769),.003)
            disc(SS,(x,y,.107),.024,.013,.002,n=18)
        for z in (.167,.493):
            board(OAK,(0,s*.16,z+.039),(.632,.018,.054),.002)
        rod(INK,(.324,s*.186,.817),(.46,s*.186,.817),.011)
    for h in (.167,.493):
        box(INK,(0,0,h),(.671,.391,.029),.004,r=.021)
        for s in S:box(INK,(s*.312,0,h+.04),(.017,.316,.065))
    rod(OAK,(.46,-.204,.817),(.46,.204,.817),.018,24)
    board(OAK,(0,0,.882),(.763,.489,.037),.004,r=.028,n=5)
    for j in range(4):
        box(NUT,(0,(j-1.5)*.105,.8994),(.738,.003,.0011),.0005,n=2)

@piece
def pullout_30():
    _base(.30)
    _kdoor(0,.30,.101,.766)
    for h in (.024,.047,.07):
        box(INK,(0,-.194,h),(.207,.005,.01),.001,n=2)

@piece
def linen_tower():
    _legs(.348,.275,.142,.021,INK,0)
    _carcass(.426,.341,.135,.773,SAGE)
    front(SAGE,0,-.194,.517,.419,.754,None,cleat=False)
    box(SAGE,(0,-.172,.517),(.387,.013,.711))
    pull(.154,-.194,.717,.177,BR,True)
    _case(0,0,.907,.426,.342,.988,ASH,IV)
    for h in (1.237,1.558):board(ASH,(0,-.011,h),(.391,.318,.021))
    for h in (1.004,1.319,1.641):
        rod(BR,(-.198,-.135,h),(.198,-.135,h),.0055,14)

@piece
def cheval_mirror():
    for s in S:
        x=s*.304
        box(NUT,(x,0,.035),(.054,.488,.07),.004,r=.026,n=6)
        box(NUT,(x,0,.603),(.045,.047,1.152),.004,r=.015)
        rod(BR,(s*.251,0,1.109),(s*.338,0,1.109),.015,20)
        disc(BR,(s*.336,0,1.109),.028,.02,.003,(0,pi/2,0),24)
    box(NUT,(0,0,.131),(.599,.033,.071),.004)
    angle=1.452
    box(NUT,(0,-.012,1.013),(.535,1.585,.039),.004,(angle,0,0),r=.256,n=14)
    box(MIR,(0,-.033,1.016),(.492,1.542,.006),.002,(angle,0,0),r=.235,n=16)
    tube(BR,np.array([(x,y,.023) for x,y in loop(.50,1.55,.238,16)])@rotmat((angle,0,0)).T+[0,-.012,1.013],.0045,9,True)

