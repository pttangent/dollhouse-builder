"""Stones, a maple and timber steps for courtyards."""
import sys;from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'living'))
from living_tools import *
import living_tools as t

stone,dark,moss,bark = tint('stone','8d8a80',.92,'grain'),tint('dark stone','5f625f',.9,'grain'),tint('moss','6d8a3c',.96,'grain'),tint('bark','6a5140',.9,'grain')
new = [tint('maple '+str(i),c,.6) for i,c in enumerate(('567f2b','6b9433','486f27','83a83f'))]


def rock(m,p,d,seed,flat=.0,n=22):
    """A split boulder: a ball cut by planes, so that it keeps hard faces."""
    g = np.random.default_rng(seed)
    cuts = [(unit(g.normal(size=3)*V((1,1,.7))),g.uniform(.62,.86)) for _ in range(11)]
    a,b,c = V(d)/2
    def shape(u,v):
        q = V((cos(u*tau)*sin(v*pi),sin(u*tau)*sin(v*pi),-cos(v*pi)))
        r = min([1.]+[h/max(1e-3,q@k) for k,h in cuts if q@k>.05])
        r *= 1+.02*sin(q[0]*9+seed)*cos(q[1]*8)
        return (q[0]*r*a,q[1]*r*b,max(-c*.72,q[2]*r*c))
    with at(p,g.uniform(0,tau)):
        grid(m,shape,n,n//2+1,True)


@item
def boulder_tall():
    rock(stone,(0,0,.5),(1.15,.9,1.45),7)
    rock(dark,(.52,-.34,.12),(.5,.42,.4),12,n=16)
    rock(moss,(-.32,-.36,.07),(.5,.3,.2),5,n=14)


@item
def boulder_low():
    rock(stone,(0,0,.2),(1.45,.86,.62),21)


@item
def stones_group():
    rock(dark,(-.3,.05,.15),(.72,.56,.46),3,n=18)
    rock(stone,(.27,-.06,.1),(.52,.46,.34),9,n=16)
    rock(stone,(.05,-.3,.05),(.3,.24,.17),16,n=12)


@item
def stepping_stones():
    g = np.random.default_rng(4)
    for i in range(5):
        w,l = g.uniform(.4,.5),g.uniform(.34,.42)
        n = 11
        rim = [(w/2*g.uniform(.88,1.05)*cos(a),l/2*g.uniform(.88,1.05)*sin(a)) for a in angles(n)]
        with at((-1.04+i*.52,.09*(-1)**i,0),g.uniform(-.3,.3)):
            low,high,top = [[(x*k,y*k,z) for x,y in rim] for k,z in ((1,0),(1,.024),(.95,.03))]
            v = low+high+top
            f = [(r*n+j,r*n+(j+1)%n,(r+1)*n+(j+1)%n,(r+1)*n+j) for r in (0,1) for j in range(n)]
            mesh(dark if i%2 else stone,v,f+[tuple(range(2*n,3*n))])


@item
def maple():
    g = np.random.default_rng(11)
    stems = [[(0,0,0),(.05,.02,.6),(-.03,.05,1.15),(-.32,.1,1.75),(-.62,.02,2.2)],
             [(.04,0,.02),(.12,-.03,.62),(.24,-.1,1.2),(.5,-.2,1.75),(.72,-.16,2.3)],
             [(-.02,.03,.02),(.02,.1,.7),(.06,.26,1.35),(.02,.36,1.95),(.1,.3,2.62)]]
    ends = []
    for s in stems:
        bend(bark,s,[.055,.048]*3+[.04]*5+[.03]*5+[.02]*(5*(len(s)-1)+1-16),7,5)
        for k in (2,3,4):
            p = V(s[k])
            for _ in range(3):
                a = g.uniform(0,tau)
                q = p+V((cos(a)*g.uniform(.3,.6),sin(a)*g.uniform(.3,.55),g.uniform(-.02,.28)))
                tube(bark,[p,(p+q)/2+V((0,0,.05)),q],[.014,.009,.004],5)
                ends.append(q)
    # Leaves lie in flat sprays, as on a maple
    v,f = [[] for _ in new],[[] for _ in new]
    for q in ends:
        for _ in range(46):
            a,r = g.uniform(0,tau),g.uniform(0,.36)**.9
            p = q+V((cos(a)*r,sin(a)*r,g.normal()*.035-.1*r))
            b,k,m = g.uniform(0,tau),g.uniform(.062,.1),int(g.integers(4))
            x,y = V((cos(b),sin(b),g.uniform(-.3,.1))),V((-sin(b),cos(b),g.uniform(-.2,.2)))
            n = len(v[m])
            v[m] += [p-x*k,p+y*k*.75,p+x*k*1.15,p-y*k*.75]
            f[m] += [(n,n+1,n+2),(n,n+2,n+3)]
    for m,name in enumerate(new):
        mesh(name,v[m],f[m])


@item
def garden_spot():
    cyl(ink,(0,0,.01),.05,.02,.002,20)
    rod(ink,(0,0,.01),(0,0,.12),.01,8)
    with at((0,0,.16),basis((0,-.75,1))):
        cyl(ink,(0,0,0),.045,.11,.004,20)
        cyl('glow LED',(0,0,.0562),.036,.004,.001,20)


@item
def stone_lantern():
    cyl(stone,(0,0,.06),.23,.12,.02,8)
    cyl(stone,(0,0,.4),.085,.6,.01,8)
    cyl(stone,(0,0,.73),.2,.09,.02,6)
    for a in angles(6):
        box(stone,(.125*cos(a),.125*sin(a),.87),(.035,.035,.2),.004)
    cyl('glow paper',(0,0,.87),.085,.19,.002,12)
    lathe(stone,(0,0,.97),[(0,0),(.3,0),(.31,.03),(.2,.1),(.07,.17),(0,.18)],6)
    ball(stone,(0,0,1.18),(.055,.055,.07),10)


@item
def water_basin():
    lathe(stone,O,[(0,0),(.27,0),(.33,.12),(.34,.34),(.32,.36),(.25,.36),(.23,.27),(0,.25)],18)
    cyl('water',(0,0,.32),.245,.006,.001,24)
    tube('sage',[(-.42,.05,.0),(-.42,.05,.56)],.02,8)
    tube('sage',[(-.44,.05,.54),(-.08,0,.47)],.014,8)


def slats(w,d,z,y=0):
    n = round(d/.145)
    for i in range(n):
        box('teak',(0,y-d/2+(i+.5)*d/n,z-.014),(w,d/n-.008,.028),.003,seg=1)


@item
def deck_platform():
    slats(2.4,1.2,.3)
    for y in (-.58,.58):
        box('teak',(0,y,.143),(2.38,.03,.286),.003,seg=1)
    for x in both:
        box('teak',(x*1.18,0,.143),(.03,1.13,.286),.003,seg=1)


@item
def deck_step():
    slats(2.4,.36,.15)
    box('teak',(0,-.165,.061),(2.38,.03,.122),.003,seg=1)
    for x in both:
        box('teak',(x*1.18,0,.061),(.03,.3,.122),.003,seg=1)


@item
def stone_bench():
    box(stone,(0,0,.4),(1.5,.42,.1),.012)
    for x in both:
        box(stone,(x*.52,0,.175),(.2,.34,.35),.012)


@item
def bamboo_fence():
    for i in range(24):
        x = -.94+i*.0817
        cyl(tint('bamboo','b9a566',.6),(x,0,.75+.01*(i%3)),.036,1.5,.006,8)
    for z in (.3,.8,1.3):
        rod('bark',(-.98,-.045,z),(.98,-.045,z),.016,6)
