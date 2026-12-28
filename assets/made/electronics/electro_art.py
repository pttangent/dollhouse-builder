"""Original screen art, bottom row first."""
import numpy as np

def vista(seed=1,aspect=1.78,desktop=False):
    rng=np.random.default_rng(seed)
    w=min(960,round(540*aspect))
    h=round(w/aspect)
    y,x=np.mgrid[0:h,0:w]/np.array([h,w])[:,None,None]
    blue=seed%2==0
    sky=[.155,.37,.56] if blue else [.27,.24,.48]
    fog=[.98,.86,.7] if blue else [1,.56,.34]
    def blend(a,b,t):return np.asarray(a)+(np.asarray(b)-np.asarray(a))*np.clip(t,0,1)[...,None]
    a=blend(fog,sky,(y-.44)*1.8)
    sun=.31 if blue else .68
    dist=np.hypot((x-sun)*aspect,y-.675)
    a=blend(a,[1,.93,.74],.42*np.exp(-dist*5))
    a[dist<.065]=[1,.97,.81]
    for i in range(5):
        line=np.full(w,.59-i*.057)
        for f in (3,6,10,22,46,91,152,310):
            line+=np.interp(np.linspace(0,f,w),np.arange(f+1),rng.uniform(-1,1,f+1))*.24/f**.8
        line+=.1*np.cos(5*x[0]+seed+i*.9)
        col=blend(fog,[.042,.118,.19] if blue else [.075,.056,.135],np.array(.38+i*.135))
        b=blend(col,fog,.24*np.exp(-abs(line-y)*16))
        a=np.where((y<line)[...,None],b,a)
    water=y<.317
    ripple=rng.normal(0,1,(h,w))
    ripple=sum(np.roll(ripple,i,axis=1) for i in range(12))/4
    iy=np.clip(((.633-y+ripple*.013)*h).astype(int),0,h-1)
    lake=a[iy,np.arange(w)]
    a[water]=blend(lake,[.14,.29,.38] if blue else [.23,.11,.195],.14+.48*(1-y/.32))[water]
    a[water & (abs(x-sun)<(.01+.036*abs(ripple))) & (ripple>.88)]=[1,.8,.56]
    a+=rng.normal(0,.008,(h,w,1))
    if desktop:
        dock=(abs(x-.5)<.21)&(abs(y-.067)<.045)
        a[dock]=a[dock]*.38+.46
        for i,c in enumerate([[.1,.65,.88],[.98,.89,.68],[.86,.32,.2],[.1,.39,.5],[.88,.79,.58],[.37,.69,.72],[.96,.47,.33],[.18,.23,.38]]):
            dx=(x-.5-(i-3.5)*.05)*aspect
            a[(dx/.027)**4+((y-.066)/.027)**4<1]=c
        a[y>.98]*=.45
    return a

def silk(seed,aspect,desktop=True):
    h=min(900,int(920/aspect))
    w=int(h*aspect)
    y,x=np.mgrid[:h,:w]/np.array([h,w])[:,None,None]
    rng=np.random.default_rng(seed)
    a=np.zeros((h,w,3))
    palette=[[.05,.15,.25],[.13,.52,.53],[.94,.81,.58],[.88,.41,.27],[.17,.28,.44],[.06,.12,.22]]
    for i,col in enumerate(palette):
        u=x+y*.23-.4
        curve=.9-i*.19+.17*np.sin(u*(3+i*.6)+seed*.7)+.38*(u-.2)**2
        v=(curve-y)[...,None]
        shade=.72+.29*np.cos(v*11+u[...,None]*3+i)
        a=np.where(v>0,np.array(col)*shade+.12*np.exp(-abs(v)*35),a*.86)
    a+=rng.normal(0,.005,(h,w,1))
    if desktop:
        for i in range(5):
            t=.89-.11*i
            a[(abs(x-.04)<.017)&(abs(y-t)<.026)]=[.6,.82,.92]
            a[(abs(x-.034)<.011)&(abs(y-t-.03)<.006)]=[.68,.83,.94]
        a[y<.052]*=.39
        for i,c in enumerate(palette[1:]):
            a[(abs(x-.44-.03*i)<.01)&(abs(y-.025)<.016)]=c
    return a
