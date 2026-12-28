"""Takes the garden plants out of Formosa Sports (its web/play/bake: kit.py, plants.py, trees.py, props/wood.npz) and keeps them here as plain meshes.
  FORMOSA=/path/to/FormosaSportWeb/web/play/bake python3 extract.py [name ...]     only reads there; writes plants/NAME.npz and bark/*.webp here.
Not needed to use the builder: the results are in the repository."""
import os,sys;from pathlib import Path
os.environ['FOLIAGE']='leaf';sys.dont_write_bytecode=True   # the game's own hand-painted sprays; the page turns them to the eye (web/view/painted.js)
SRC=Path(os.environ['FORMOSA']);HERE=Path(__file__).resolve().parent;sys.path.insert(0,str(SRC))
import numpy as np;from PIL import Image
import kit,plants,trees;from kit import Kit,unit,hexc
def new():
    k=Kit(3)
    for m in('leaf','petal','bark'):k.mat(m)
    k.woods=[];return k
def crown(k,c,R,n,size,seed,col,flat=.8,inner=.5,W=.46,point=.5,m=6):
    """a heap of leaves with depth instead of a ball in the middle: a dark layer within, the light one outside"""
    low,mid,tip=col
    for r,cnt,lo,mi,ti in((.58,int(n*inner),low,low,mid),(1.,n,low,mid,tip)):
        if not cnt:continue
        q=np.random.default_rng(seed*7+int(r*10));d=plants.dome(cnt,seed+r,-.62);d=unit(d+q.normal(size=d.shape)*.16);b=1+.13*np.sin(d[:,0]*5+seed)*np.sin(d[:,2]*5+seed*2)
        O=np.asarray(c)+d*[R*r,R*r*flat,R*r]*(b*q.uniform(.80,1.04,cnt))[:,None];A=unit(d+[0,.30,0]);k.whorls(O,A,size*q.uniform(.8,1.15,cnt),m,2 if r==1 else 0,.95,seed+int(r*9),low=lo,mid=mi,tip=ti,W=W,point=point,hi=False)
def small(k,c,R,n,size,seed,col,flat=.8,W=.5):
    """a crown of many small leaves, two triangles each, folded along the rib: twigs all over the heap, thinner and darker within"""
    low,mid,tip=(hexc(x) for x in col);q=np.random.default_rng(seed);d=plants.dome(n,seed,-.75);d=unit(d+q.normal(size=d.shape)*.15);b=1+.12*np.sin(d[:,0]*4+seed)*np.sin(d[:,2]*4+seed*2);f=1-.55*q.random(n)**2.2;O=np.asarray(c)+d*[R,R*flat,R]*(b*f)[:,None];A=unit(d+[0,.35,0]+q.normal(size=d.shape)*.22);x=unit(np.cross(A,q.normal(size=d.shape)));y=np.cross(A,x);P=[];C=[];N=[]
    for j in range(7):
        a=j*2.39996;L=size*q.uniform(.75,1.2,n)*(1 if j else .8);D=unit(x*np.cos(a)+y*np.sin(a)+A*(.30 if j else 2.)-[0,.18,0]);o=O+D*(size*.10)-A*(size*.30*j/7) if j else O+A*size*.1;U=unit(A-D*(A*D).sum(1,keepdims=True)+1e-6);Sd=np.cross(D,U);w=L*W*.5;tn=(q.normal(1,.07,n)*(.62+.38*(f-.45)/.55))[:,None];u=np.clip(d[:,1:2]*.35+.55,0,1)
        P+=[o,o+(D*.46)*L[:,None]+Sd*w[:,None]+U*(L*.10)[:,None],o+D*L[:,None]-U*(L*.16)[:,None],o+(D*.46)*L[:,None]-Sd*w[:,None]+U*(L*.10)[:,None]];C+=[np.clip(v*tn,0,1) for v in(low*(1-u)+mid*u,mid*(1-u*.35)+tip*u*.35,mid*(1-u)+tip*u,mid*(1-u*.35)+tip*u*.35)];nn=unit(d*.75+U*.6);N+=[nn,unit(nn+Sd*.35),nn,unit(nn-Sd*.35)]
    m=len(P);z=lambda v:np.stack(v,1).reshape(n*m,3);F=(np.arange(n)[:,None,None]*m+np.array([t for j in range(7) for t in([4*j,4*j+1,4*j+2],[4*j,4*j+2,4*j+3])])).reshape(-1,3);k.add('leaf',z(P),F,N=z(N),C=z(C),kind='vtx',name='leaf')
G=dict(longan=('#24532c','#4f8a34','#8fb84a'),camphor=('#2b5f33','#64a040','#a9cc55'),chinaberry=('#2d6238','#6aa646','#b4d262'),dark=('#1f4a2c','#3f7a36','#79a848'),fresh=('#2f6b34','#6fa838','#b4cf56'),grey=('#3b5f48','#6d9470','#a9c096'))
def tree(what,h,w,heaps,R,n,size,seed=1,W=.46,yaw=.4,flat=.8):
    k=new();T=trees.wood(k,what,0,0,0,h,w,yaw,0);q=np.random.default_rng(seed);C=trees.ends(T,heaps);top=T[:,1].max()
    for i,c in enumerate(C):small(k,c+[0,R*.22,0],R*q.uniform(.86,1.16),n,size,seed*10+i,G[what],flat,W=W)
    mid=C.mean(0);small(k,[mid[0],top+R*.25,mid[2]],R*1.12,int(n*1.25),size,seed*10+99,G[what],flat,W=W);return k
def longan():return tree('longan',3.3,3.3,9,.98,460,.155,2,.44)
def camphor():return tree('camphor',3.9,4.0,10,1.12,470,.150,4,.52)
def chinaberry():return tree('chinaberry',3.0,2.4,6,.80,440,.125,5,.36)
def cedar():
    k=new();h=6.2;trees.wood(k,'cedar',0,0,0,h,2.0,.3,0);q=np.random.default_rng(8);O=[];D=[];S=[]
    for y in np.linspace(.17,.985,30):
        r=1.18*(1-y)**.72+.06;m=max(5,int(17*r));a=np.arange(m)*6.283/m+q.uniform(0,6.28)
        for a_ in a:
            for t in np.linspace(.28,1,max(2,int(r*5))):
                rr=r*t*q.uniform(.9,1.08);O.append([np.cos(a_)*rr,y*h-rr*.30*q.uniform(.8,1.2),np.sin(a_)*rr]);D.append(unit([np.cos(a_)*.9,-.10-.25*t,np.sin(a_)*.9]));S.append(.24+.10*t)
    O,D,S=map(np.array,(O,D,S))
    for tw,l in((-.75,.85),(0,1.),(.75,.85),(.35,.7),(-.35,.7)):
        s=np.stack([-D[:,2],0*S,D[:,0]],1);k.oval(O,unit(D+s*tw),[0,1,0],S*l*q.uniform(.85,1.15,len(S)),.26,'#16402d','#2f6b3c','#6f9c4c',bend=.5,point=1.,hi=False,tone=q.normal(1,.06,len(S)))
    return k
def frond(k,o,a,L,lift,q,pairs=17,w=.30,col=('#2c6a35','#5f9f3c','#b3ca58')):
    d=np.array([np.cos(a),0,np.sin(a)]);sd=np.array([-np.sin(a),0,np.cos(a)]);t=np.linspace(0,1,9);c=np.asarray(o)+np.outer(t*L*(.94-.20*t*(1-lift)),d)+np.outer(L*(lift*t-(.62+.35*lift)*t**2.1),[0,1,0])
    k.tube('leaf',c,.022*(1-.8*t)+.003,4,cap=False,kind='vtx',C=hexc(col[1])*.9,name='rib');g=unit(np.gradient(c,axis=0));u=(np.arange(pairs)+1.2)/(pairs+.6);at=lambda v:np.stack([np.interp(u,t,v[:,j]) for j in range(3)],1);p,h=at(c),at(g);up=unit(np.cross(sd,h));up*=np.sign(up[:,1:2]+1e-6);l=L*w*np.sin(np.pi*np.clip(u*.80+.16,0,.97))**.7
    for e in(-1,1):k.oval(p,unit(sd*e+h*.55-up*.10),up,l*q.uniform(.92,1.08,pairs),.115,*col,bend=.45,point=1.,hi=None,tone=.86+.22*u)
def coconut():
    k=new();q=np.random.default_rng(3);t=np.linspace(0,1,14);H=4.3;path=np.stack([.85*np.sin(t*1.35)-.0,H*t,.12*t],1);trees.palm(k,path,.115,2,27,9);o=path[-1]
    for i in range(17):frond(k,o+[0,.03,0],i*2.39996,q.uniform(1.75,2.1),.95-1.05*i/17,q)
    for i in range(5):a=i*1.257+.3;k.puff('bark',o+[np.cos(a)*.17,-.16,np.sin(a)*.17],.115,3,1,'#8a9a3e','#55702c',i,1.1,False,'vtx',0,'nut')
    return k
def areca():      # several thin stems from one root, feathered to the ground: hides a corner of the yard
    k=new();q=np.random.default_rng(6);t=np.linspace(0,1,8)
    for i in range(7):
        a=i*2.39996;r=.05+.045*i;h=q.uniform(.75,1.75);p=np.stack([np.cos(a)*(r+.16*t*t),h*t,np.sin(a)*(r+.16*t*t)],1);trees.culm(k,p,.017,i,10,6,(.95,1.1,.75))
        for j in range(5):frond(k,p[-1],a+j*1.257+q.uniform(-.2,.2),q.uniform(.80,1.05),q.uniform(.95,1.45),q,15,.27,('#2f7236','#74ad3e','#c4d75f'))
    return k
def canes(k,feet,h,seed,leafy=1.):
    q=np.random.default_rng(seed);t=np.linspace(0,1,12)
    for i,(x,z) in enumerate(feet):
        H=h*q.uniform(.80,1.06);a=np.arctan2(z,x)+q.uniform(-.6,.6);b=H*q.uniform(.05,.13);p=np.stack([x+np.cos(a)*b*t**2.4,H*t,z+np.sin(a)*b*t**2.4],1);trees.culm(k,p,.0065*H+.004,seed*50+i,int(8+H*1.6),6,q.uniform(.92,1.08))
        n=int(15*leafy*H/3);u=np.sort(q.uniform(.30,1,n));O=np.stack([np.interp(u,t,p[:,j]) for j in range(3)],1);e=q.uniform(0,6.283,n);R=H*.15*(1.25-.75*u)*q.uniform(.7,1.2,n);E=O+np.stack([np.cos(e)*R,R*.34,np.sin(e)*R],1)
        for o_,e_ in zip(O,E):k.tube('leaf',[o_,(o_+e_)/2+[0,R.mean()*.10,0],e_],[.004,.003,.0015],3,cap=False,kind='vtx',C=hexc('#7f9a45'),name='twig')
        for f in(.45,.75,1.):      # leaves like fingers at every joint of the twig, hanging a little
            c=O+(E-O)*f+[0,.01,0];d0=unit(E-O)
            for tw in(-.8,0,.8):s=np.stack([-d0[:,2],0*u,d0[:,0]],1);k.oval(c,unit(d0+s*tw-[0,.42,0]),[0,1,0],q.uniform(.17,.27,n)*(.7+.1*h),.155,'#3c7a35','#7bab43','#c2d468',bend=.5,point=1.,hi=False,tone=q.normal(1,.07,n))
def bamboo():
    k=new();q=np.random.default_rng(12);a=np.arange(11)*2.39996;r=.09*np.sqrt(np.arange(11)+.4);canes(k,np.stack([np.cos(a)*r,np.sin(a)*r],1)+q.normal(size=(11,2))*.015,3.7,12);return k
def bamboo_screen():
    k=new();q=np.random.default_rng(15);canes(k,np.stack([np.linspace(-.82,.82,15),q.uniform(-.09,.09,15)],1),2.2,15,1.15);return k
def shrub(R,h,n,size,seed,col,flower=None,fl=0,fr=.05,W=.5,m=6):
    k=new();q=np.random.default_rng(seed)
    for i in range(5):      # the heaps sit on the ground: no gap to look under
        a=i*1.257+.4;c=[np.cos(a)*R*.42,h*q.uniform(.26,.40),np.sin(a)*R*.42] if i<4 else [0,h*.58,0];crown(k,c,R*.62,n//5,size,seed*10+i,col,min(1.25,h/R*.62),.5,W,.4,m)
    if flower:
        P=k.parts;V=np.concatenate([p['P'] for p in P]);d=plants.dome(fl,seed+1.3,.02);d=unit(d+q.normal(size=d.shape)*.13);c=np.array([0,h*.45,0]);U=unit(V-c);O=[]      # on the outermost leaf in each direction
        for e in d:w=U@e>.97;O.append(c+e*(np.percentile(((V-c)@e)[w],96) if w.any() else R*.8))
        k.bloom(np.array(O),d+[0,.25,0],flower,fr,seed,kind='vtx',simple=True)
    return k
def boxwood():return shrub(.36,.60,820,.062,3,G['dark'],W=.6,m=5)
def round_bush():return shrub(.52,.78,250,.17,4,G['fresh'])
def azalea():return shrub(.46,.68,250,.13,5,G['dark'],['#e8568f','#f07fae','#f5a3c4'],95,.052)
def hydrangea():
    k=shrub(.50,.66,190,.21,6,G['fresh'],W=.62);q=np.random.default_rng(6);V=np.concatenate([p['P'] for p in k.parts]);d=unit(plants.dome(23,.7,.06));c=np.array([0,.30,0]);U=unit(V-c)
    for i,e in enumerate(d):
        w=U@e>.96;o=c+e*np.percentile(((V-c)@e)[w],90);n=unit(plants.dome(30,i,-.25));M=np.linalg.svd(e[None])[2];k.bloom(o+n*.078,n,[['#7f93de','#94a7ea','#a99ae0'],['#b48fdc','#c9a6e8','#9a9be6']][i%2],.030,i,kind='vtx',petals=4,simple=True,heart='#e9e4c4')
    return k
def hedge(L,h,d,n,seed):
    k=new();q=np.random.default_rng(seed);a=[L*h*2,L*d,d*h*2];P=[]
    for f,c in zip(('z','y','x'),(np.array(a)/sum(a)*n).astype(int)):
        u=q.uniform(-.5,.5,(c,2));s=q.choice([-1,1],c)
        P.append((np.stack([u[:,0]*L,(u[:,1]+.5)*h,s*d/2],1),np.stack([0*s,0*s,s],1)) if f=='z' else (np.stack([u[:,0]*L,0*s+h,u[:,1]*d],1),np.stack([0*s,0*s+1,0*s],1)) if f=='y' else (np.stack([s*L/2,(u[:,1]+.5)*h,u[:,0]*d],1),np.stack([s,0*s,0*s],1)))
    O=np.concatenate([p for p,_ in P]);A=np.concatenate([a for _,a in P]).astype(float);e=.030;O=O-A*q.uniform(.02,.05,len(O))[:,None];O[:,1]=np.maximum(O[:,1],.03);A=unit(A+q.normal(size=A.shape)*.32+[0,.18,0]);low,mid,tip=G['dark']
    k.whorls(O,A,.075*q.uniform(.8,1.2,len(O)),5,1,.95,seed,low=low,mid=mid,tip=tip,W=.58,point=.3,hi=False);b=[L/2-.075,h-.075,d/2-.075];k.box('leaf',[0,(h-.075)/2,0],[2*b[0],h-.075,2*b[2]],C=hexc('#1b3d25'),kind='vtx',name='core') if d>.2 else None;return k
def hedge_low():return hedge(1.0,.55,.36,760,1)
def hedge_tall():return hedge(1.0,1.65,.42,1500,2)
TUFT=plants.Plants.tuft
def tuft(k,x,z,h,n,w,spread,col,seed,arch,seg=3):TUFT(k,x,z,0,h=h,n=n,w=w,spread=spread,low=col[0],mid=col[1],tip=col[2],seed=seed,arch=arch,seg=seg)
def grass_tuft():k=new();tuft(k,0,0,.32,120,.034,.80,('#34692f','#72a43c','#c0d058'),1,.9);return k
def silver_grass():      # Miscanthus: long thin blades and pale feathers
    k=new();q=np.random.default_rng(4);tuft(k,0,0,.95,72,.016,.50,('#3f6a34','#7fa049','#c9c878'),2,1.05,4)
    for i in range(9):
        a=i*2.39996;l=.10+.022*i;t=np.linspace(0,1,7);h=q.uniform(1.25,1.55);p=np.stack([np.cos(a)*(.03+l*t**2),h*t,np.sin(a)*(.03+l*t**2)],1);k.tube('leaf',p,.0045*(1-.6*t)+.0008,4,cap=False,kind='vtx',C=hexc('#a9a45c'),name='stem')
        n=46;u=q.uniform(.74,1.0,n);o=np.stack([np.interp(u,t,p[:,j]) for j in range(3)],1);e=q.uniform(0,6.283,n);d=unit(np.stack([np.cos(e)*.42+np.cos(a)*.3,0*e+.8,np.sin(e)*.42+np.sin(a)*.3],1));k.oval(o,d,[0,1,0],q.uniform(.09,.15,n)*(1.25-.5*(u-.74)/.26),.075,'#b79a76','#dccbb0','#f3ead9',bend=.6,point=1.,hi=False,mat='petal')
    return k
def fern():k=new();k.fern(0,0,0,.40,17,'#2a5f31','#5f9c37','#accb4f',3,pairs=16);[p.update(P=p['P']*[1,1.75,1]) for p in k.parts];return k
def hosta():k=new();k.hosta(0,0,0,.30,26,'#24583a','#5a9345','#a8c666',2,wide=.55);return k
def taro():      # large heart leaves on stalks: the wet corner under the tap
    k=new();q=np.random.default_rng(9)
    for i in range(11):
        a=i*2.39996;f=(i+.5)/11;h=.85-.42*f;r=.10+.34*f;t=np.linspace(0,1,7);d=np.array([np.cos(a),0,np.sin(a)]);p=np.outer(.03+r*t**1.8,d)+np.outer(h*t,[0,1,0]);k.tube('leaf',p,.012*(1-.45*t),5,cap=False,kind='vtx',C=hexc('#6b9a48'),name='stalk');L=q.uniform(.30,.40);u=unit(np.array([0,1,0])+d*.55);b=p[-1];s=np.array([-d[2],0,d[0]])
        for tw,l,w in((0,1.,.62),(2.35,.52,.72),(-2.35,.52,.72)):k.oval([b],unit(np.cos(tw)*(d-[0,.55,0])+np.sin(tw)*s),u,L*l,w,'#2c6a3b','#569648','#94bb5c',bend=.35,point=.8,hi=True,tone=np.array([q.uniform(.92,1.08)]))
    return k
def morning_glory():k=new();yf=lambda x,z:0*np.asarray(x);k.vine(0,0,yf,.55,150,'#2f6b34','#6da53c','#b2cc55',3,flower='#7d78e8',fl=0);q=np.random.default_rng(2);a=q.uniform(0,6.28,13);r=.50*q.random(13)**.6;k.bloom(np.stack([np.cos(a)*r,0*a+.105,np.sin(a)*r],1),np.stack([q.normal(0,.3,13),0*a+1,q.normal(0,.3,13)],1),['#7d78e8','#9b8ff0'],.05,3,kind='vtx',heart='#fff3c9');return k
def daisies():
    k=new();q=np.random.default_rng(7);tuft(k,0,0,.20,46,.045,.95,('#34692f','#6fa23c','#b4cb55'),5,.9);n=19;a=np.arange(n)*2.39996;r=.21*np.sqrt((np.arange(n)+.5)/n);h=q.uniform(.22,.34,n)
    for x,z,y in zip(np.cos(a)*r,np.sin(a)*r,h):k.tube('leaf',[[x*.5,0,z*.5],[x*.85,y*.6,z*.85],[x,y,z]],[.003,.0025,.002],3,cap=False,kind='vtx',C=hexc('#6f9a40'),name='stem')
    k.bloom(np.stack([np.cos(a)*r,h,np.sin(a)*r],1),np.stack([np.cos(a)*.3,0*a+1,np.sin(a)*.3],1),['#ffffff','#fdf6ea'],.030,7,kind='vtx',petals=11);return k
def rice():
    k=new();q=np.random.default_rng(3)
    for i in range(6):a=i*2.39996;r=.05*np.sqrt(i+.5);tuft(k,np.cos(a)*r,np.sin(a)*r,.50,11,.024,.42,('#5b8436','#a3b047','#dcc963'),i,.8)
    for i in range(24):
        a=i*2.39996;r=.02+.018*np.sqrt(i);t=np.linspace(0,1,9);h=q.uniform(.56,.68);p=np.stack([np.cos(a)*(r+.17*t**3),h*(t-.20*np.maximum(t-.6,0)**1.6/.4**1.6),np.sin(a)*(r+.17*t**3)],1);k.tube('leaf',p,.0022*(1-.5*t),3,cap=False,kind='vtx',C=hexc('#b5ac4e'),name='stem');u=np.linspace(.70,1,15);o=np.stack([np.interp(u,t,p[:,j]) for j in range(3)],1);e=q.uniform(0,6.28,15);k.oval(o,unit(np.stack([np.cos(a)*.8+np.cos(e)*.5,0*e-.6,np.sin(a)*.8+np.sin(e)*.5],1)),[0,1,0],.021,.45,'#b98a2e','#dcae45','#f0cf74',point=.8,hi=False,mat='petal')
    return k
def fallen_leaves():k=new();k.litter(0,0,lambda x,z:0*x-.012,.62,95,2,cols=('#c8793a','#dd9a48','#a55a2c'));return k
# ---- hand-painted: heaps of leaf sheets, as in the levels of the game. Small enough for a garden
LAWN=('#3c9040','#7abb3a','#c4d84a')
def ptree(what,h,crown,seed,blobs=6):k=new();k.tree(0,0,0,h,crown,what=what,yaw=.4,seed=seed,blobs=blobs);return k
def longan():return ptree('longan',4.3,1.75,2)
def camphor():return ptree('camphor',5.0,2.15,4,7)
def chinaberry():return ptree('chinaberry',4.1,1.45,5,5)
def cedar():k=new();k.conifer(0,0,0,5.4,1.25,seed=3);return k
def pbush(r,h,seed,**q):k=new();k.bush(0,0,0,r,h,seed=seed,**q);return k
def round_bush():return pbush(.50,.70,4)
def boxwood():return pbush(.36,.55,3,low='#1c5238',col='#438a40',tip='#8ab84a')
def on_top(k,n,seed,low=.05):
    """places on the outermost sheets, for flowers"""
    q=np.random.default_rng(seed);V=np.concatenate([p['P'] for p in k.parts]);c=np.array([0,V[:,1].max()*.38,0]);d=plants.dome(n,seed+1.3,low);d=unit(d+q.normal(size=d.shape)*.10);U=unit(V-c);return np.array([c+e*np.percentile(((V-c)@e)[U@e>.95],88) for e in d]),d
def azalea():k=round_bush();O,d=on_top(k,34,5);k.bloom(O,d+[0,.25,0],['#e8568f','#f07fae','#f5a3c4'],.062,5,kind='vtx');return k
def hydrangea():
    k=pbush(.54,.72,6);O,d=on_top(k,17,6)
    for i,(o,e) in enumerate(zip(O,d)):n=unit(plants.dome(30,i,-.25));k.bloom(o+n*.082,n,[['#7f93de','#94a7ea','#a99ae0'],['#b48fdc','#c9a6e8','#9a9be6']][i%2],.032,i,kind='vtx',petals=4,simple=True,heart='#e9e4c4')
    return k
def phedge(L,h,d,seed):
    k=new();q=np.random.default_rng(seed);s=.27;O=[];A=[]
    for x in np.arange(-L/2+.08,L/2-.05,.115):
        for y in np.arange(.10,h-.04,.115):
            for z in(-1,1):O.append([x,y,z*(d/2-.07)]);A.append([0,.1,z])
        for z in np.arange(-d/2+.09,d/2-.05,.115):O.append([x,h-.09,z]);A.append([0,1,0])
    for y in np.arange(.10,h-.04,.115):
        for z in np.arange(-d/2+.09,d/2-.05,.115):
            for x in(-1,1):O.append([x*(L/2-.07),y,z]);A.append([x,.1,0])
    O=np.array(O)+q.normal(size=(len(O),3))*.022;A=np.array(A,float);u=np.clip(O[:,1]/h,0,1)**1.3;C=plants.ramp(u*.9,'#2f7a3e','#5fa03c','#a3c646')*q.uniform(.95,1.05,(len(O),1));N=unit(A+[0,.45,0]);k.sheets=plants.sheets;plants.sheets(k,O,A,N[:,None].repeat(5,1),s*q.uniform(.85,1.15,len(O)),C[:,None].repeat(5,1),seed);k.mat('treewood') if 0 else None;k.box('leaf',[0,(h-.12)/2,0],[L-.2,h-.12,max(d-.2,.05)],C=hexc('#245c33'),kind='vtx',name='core');return k
def hedge_low():return phedge(1.0,.55,.38,1)
def hedge_tall():return phedge(1.0,1.65,.44,2)
def stand(size,cell,seed,m=3,rad=.12,cols=('#3c8a3e','#79b43c','#c6d84c')):k=new();k.stand(0,0,0,size,cell,cols,seed,m,rad);return k
def fern():return stand(.72,4,3,4)
def hosta():return stand(.62,5,4)
def taro():return stand(1.05,6,5,4,.16)
def low_shrub():return stand(.70,7,6,4,.16)
def pcanes(feet,h,seed,leafy):
    k=new();q=np.random.default_rng(seed);t=np.linspace(0,1,12);O=[];S=[];T=[]
    for i,(x,z) in enumerate(feet):
        H=h*q.uniform(.82,1.06);a=np.arctan2(z,x)+q.uniform(-.6,.6);b=H*q.uniform(.05,.13);p=np.stack([x+np.cos(a)*b*t**2.4,H*t,z+np.sin(a)*b*t**2.4],1);trees.culm(k,p,.0075*H+.005,seed*50+i,int(7+H*1.5),6,q.uniform(.95,1.08));u=np.sort(q.uniform(.34,1,int(leafy*H)));o=np.stack([np.interp(u,t,p[:,j]) for j in range(3)],1);e=q.uniform(0,6.283,len(u));O.append(o+np.stack([np.cos(e),0*e-.4,np.sin(e)],1)*.16*(1.2-u)[:,None]);S.append(H*(.17 if h>3 else .21)*q.uniform(.85,1.15,len(u)));T.append(u)
    O,S,T=(np.concatenate(v) for v in(O,S,T));A=unit(O*[1,0,1]+[0,.3,.01]);plants.sheets(k,O,A,unit(A*.5+[0,1,0])[:,None].repeat(5,1),S,(plants.ramp(T,'#4c9440','#84ba40','#c8d850')*q.uniform(.94,1.05,(len(T),1)))[:,None].repeat(5,1),seed,cells=(8,9,10,11));return k
def bamboo():a=np.arange(7)*2.39996;r=.12*np.sqrt(np.arange(7)+.4);return pcanes(np.stack([np.cos(a)*r,np.sin(a)*r],1),3.7,12,2.0)
def bamboo_screen():return pcanes(np.stack([np.linspace(-.80,.80,11),np.random.default_rng(1).uniform(-.08,.08,11)],1),2.3,15,2.6)
ALL=dict(longan=longan,camphor=camphor,chinaberry=chinaberry,cedar=cedar,coconut=coconut,areca=areca,bamboo=bamboo,bamboo_screen=bamboo_screen,boxwood=boxwood,round_bush=round_bush,azalea=azalea,hydrangea=hydrangea,hedge_low=hedge_low,hedge_tall=hedge_tall,grass_tuft=grass_tuft,silver_grass=silver_grass,fern=fern,hosta=hosta,taro=taro,low_shrub=low_shrub,morning_glory=morning_glory,daisies=daisies,rice=rice,fallen_leaves=fallen_leaves)
def paint(C):
    """the colours of the corners as one small picture: the plane through them that loses least. A picture that is linear stays exact between the corners"""
    m=C.mean(0);w,V=np.linalg.eigh(np.cov((C-m).T)+np.eye(3)*1e-12);A=V[:,[2,1]];q=(C-m)@A;lo,hi=q.min(0)-1e-4,q.max(0)+1e-4;g=(np.arange(64)+.5)/64;u,v=np.meshgrid(g,g);z=(np.stack([u,v],-1)-.5/64)/(1-1/64)*(hi-lo)+lo;return np.clip(m+z@A.T,0,1),(q-lo)/(hi-lo)*(1-1/64)+.5/64
def keep(name):
    k=ALL[name]();o={};n=0;mats=[]
    if not k.woods:[p['P'].__setitem__((slice(None),1),np.maximum(p['P'][:,1],.004)) for p in k.parts]      # nothing reaches into the ground
    L=[p for p in k.parts if p['mat']=='card']
    if L:      # one sheet = middle, half its size, normals of its corners, colour, cell of the picture
        P,N,C,U=(np.concatenate([p[x].reshape(-1,5,p[x].shape[1]) for p in L]) for x in'PNCU');M=P[:,1:].mean(1);u=U[:,0];cane=name.startswith('bamboo');o.update(card_M=M.astype(np.float32),card_S=(np.linalg.norm(P[:,2]-P[:,1],axis=1)/2).astype(np.float32),card_N=(N[:,1:]*127).round().astype(np.int8),card_C=C[:,1:].mean(1).astype(np.float32),card_Q=np.stack([np.floor(u[:,0]*4),np.floor(u[:,1]*2+1e-6)],1).astype(np.int8));n+=2*len(M);print(name,len(M),'sheets',end='  ')
    for mat in('treewood','leaf','petal','bark'):
        for wood in(k.woods if mat=='treewood' else [None]):
            L=[p for p in k.parts if p['mat']==mat and (wood is None or int(p['U'][:,0].min())==k.woods.index(wood))]
            if not L:continue
            s=np.cumsum([0]+[len(p['P']) for p in L]);P,N,C,U=(np.concatenate([p[x] for p in L]) for x in'PNCU');F=np.concatenate([p['F']+a for p,a in zip(L,s)])
            if wood:U=U-[k.woods.index(wood),0];tag='wood_'+wood;Image.open(SRC/f'src_tex/wood_{wood}.png').convert('RGB').resize((512,512),Image.LANCZOS).save(HERE/f'bark/{wood}.webp',quality=86,method=6) if not (HERE/f'bark/{wood}.webp').exists() else None;o[tag+'_T']=(np.clip(C.mean(0),0,1)*255).astype(np.uint8)
            else:tag=mat;img,U=paint(np.clip(C,0,1));o[tag+'_T']=(img*255+.5).astype(np.uint8)
            o[tag+'_P']=P.astype(np.float32);o[tag+'_N']=(N*127).round().astype(np.int8);o[tag+'_U']=U.astype(np.float32);o[tag+'_F']=F.astype(np.uint16 if len(P)<65536 else np.uint32);n+=len(F);mats.append(tag)
    np.savez_compressed(HERE/f'plants/{name}.npz',**o);V=np.concatenate([o[m+'_P'] for m in mats]+([o['card_M']+x*o['card_S'][:,None] for x in(-.8,.8)] if 'card_M' in o else []));print(f'{name:15}{n:7} triangles',(V.max(0)-V.min(0)).round(2),(HERE/f'plants/{name}.npz').stat().st_size>>10,'KB',mats)
if __name__=='__main__':
    for d in('plants','bark'):(HERE/d).mkdir(exist_ok=True)
    im=Image.open(SRC/'../public/fishing.leaf.webp').convert('RGBA');im.save(HERE/'bark/leaf.webp',quality=90,alpha_quality=95,method=6,exact=True)      # the painted leaves: 4 sprays, 4 plants drawn whole, 4 of bamboo
    for n in sys.argv[1:] or ALL:keep(n)
