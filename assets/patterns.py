"""python3 assets/patterns.py   Papers and tiles painted by code (CC0): clouds, stars, stripes, checks, zellige, tatami, stone. Adds them to web/public/finishes.json."""
import json;from pathlib import Path;import numpy as np;from PIL import Image,ImageDraw,ImageFilter
R=Path(__file__).resolve().parents[1]/'web/public';O=R/'finishes';F=R/'finishes.json';N=1024;K=2
rgb=lambda h:tuple(int(h[i:i+2],16) for i in(1,3,5))
def sheet(c):return Image.new('RGB',(N*K,N*K),c)
def done(im,k=.0,seed=1):
    x=np.asarray(im.resize((N,N),Image.LANCZOS)).astype(float);x*=1+k*np.random.default_rng(seed).normal(size=(N,N,1));return Image.fromarray(np.clip(x,0,255).astype('uint8'))
def wrap(d,draw):
    for a in(-1,0,1):
        for b in(-1,0,1):draw(a*N*K,b*N*K)
def clouds():
    im=sheet(rgb('#8fb6d3'));d=ImageDraw.Draw(im);U=N*K/8
    for i,(x,y,s) in enumerate([(1.3,1.2,1.),(5.2,.9,.72),(3.3,3.2,.85),(7.1,3.,1.05),(1.1,5.2,.7),(5.,5.3,1.1),(2.9,7.2,.95),(6.9,7.3,.75)]):
        def one(a,b,x=x,y=y,s=s):
            q=lambda dx,dy,r,c:d.ellipse([a+(x+dx*s-r*s)*U,b+(y+dy*s-r*s)*U,a+(x+dx*s+r*s)*U,b+(y+dy*s+r*s)*U],fill=c)
            for off,c in((.07,'#c9dbe6'),(0,'#f6f3ea')):
                for dx,dy,r in((-.72,.12,.3),(-.3,-.12,.44),(.25,-.2,.5),(.74,.08,.34)):q(dx,dy+off,r,c)
                d.rounded_rectangle([a+(x-1.0*s)*U,b+(y+(.02+off)*s)*U,a+(x+1.07*s)*U,b+(y+(.42+off)*s)*U],radius=.2*s*U,fill=c)
        wrap(d,one)
    return done(im,.008)
def stars():
    im=sheet(rgb('#2f3f63'));d=ImageDraw.Draw(im);g=np.random.default_rng(4);U=N*K
    for i in range(46):
        x,y=(i%7+.5+g.uniform(-.3,.3))/7,(i//7+.5+g.uniform(-.3,.3))/7;r=g.choice([.006,.009,.017]);big=r>.015
        def one(a,b):
            if big:d.polygon([(a+x*U+np.sin(k*np.pi/5)*r*U*(1 if k%2==0 else .45),b+y*U-np.cos(k*np.pi/5)*r*U*(1 if k%2==0 else .45)) for k in range(10)],fill='#f0d58a')
            else:d.ellipse([a+(x-r/2)*U,b+(y-r/2)*U,a+(x+r/2)*U,b+(y+r/2)*U],fill='#e9e4d2')
        wrap(d,one)
    return done(im,.01)
def stripes(a,b):
    im=sheet(rgb(a));d=ImageDraw.Draw(im)
    for i in range(8):d.rectangle([i*N*K/8,0,i*N*K/8+N*K/16,N*K],fill=b)
    return done(im,.008)
def tiles(cs,n,joint,seed=1,vary=.0,order=None,gap=.035):
    im=sheet(rgb(joint));d=ImageDraw.Draw(im);g=np.random.default_rng(seed);U=N*K/n
    for i in range(n):
        for j in range(n):
            c=np.array(rgb(cs[(i+j)%2] if order is None else cs[g.integers(len(cs))]),float)*(1+g.uniform(-vary,vary))
            d.rounded_rectangle([(i+gap/2)*U,(j+gap/2)*U,(i+1-gap/2)*U,(j+1-gap/2)*U],radius=U*.05,fill=tuple(int(min(255,v)) for v in c))
    return done(im,.006)
def tatami():
    # Two mats side by side with their cloth borders
    y,x=np.mgrid[0:N,0:N]/N;g=np.random.default_rng(2);c=np.array(rgb('#c9c08a'),float)*np.ones((N,N,1))
    c*=1+(.035*np.sin(y*2*np.pi*110)+.03*np.repeat(g.normal(size=(N//4,1)),4,0)+.012*g.normal(size=(N,N)))[...,None]
    e=np.minimum(x%.5,.5-x%.5)<.016;c[e]=np.array(rgb('#4b5a45'));e=np.minimum(y,1-y)<.002;c[e]=np.array(rgb('#8d875f'));return Image.fromarray(np.clip(c,0,255).astype('uint8'))
def stone():
    im=sheet(rgb('#b3a996'));d=ImageDraw.Draw(im);g=np.random.default_rng(9);U=N*K;y=0;rows=[.13,.17,.12,.16,.14,.15,.13]
    for h in rows:
        cuts=[0];
        while cuts[-1]<1-.18:cuts.append(cuts[-1]+g.uniform(.14,.32))
        cuts=np.array(cuts+[1.12])/1.12;s=g.uniform(0,1)
        for a,b in zip(cuts,cuts[1:]):
            e=g.uniform(.88,1.06);c=tuple(min(255,int(v*e)) for v in rgb(g.choice(['#cfc4ae','#c2b49b','#d8cdb8','#b9ad98'])))
            for o in(-1,0,1):d.rounded_rectangle([(a+s+o+.004)*U,(y+.004)*U,(b+s+o-.004)*U,(y+h-.004)*U],radius=.014*U,fill=c)
        y+=h
    return done(im.filter(ImageFilter.GaussianBlur(2)),.03)
def roof(c):
    y,x=np.mgrid[0:N,0:N]/N;row=np.floor(y*8);g=np.random.default_rng(3);k=np.floor(x*8)
    s=.72+.32*np.sin((x*8%1)*np.pi)-.22*np.exp(-((y*8%1))*14);v=g.uniform(.9,1.08,(8,8))[row.astype(int),k.astype(int)];return Image.fromarray(np.clip(np.array(rgb(c))*(s*v)[...,None],0,255).astype('uint8'))
def pebbles(cs,n,joint,seed=6):
    # Worley cells that repeat; the seam between two stones is dark
    g=np.random.default_rng(seed);P=(np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1)+g.uniform(.12,.88,(n,n,2)))/n;C=np.array([rgb(c) for c in cs],float)[g.integers(len(cs),size=(n,n))]*g.uniform(.88,1.1,(n,n,1))
    y,x=(np.mgrid[0:N,0:N]+.5)/N;d1=np.full((N,N),9.);d2=d1.copy();c=np.zeros((N,N,3));ix,iy=(x*n).astype(int),(y*n).astype(int)
    for a in(-1,0,1):
        for b in(-1,0,1):
            i,j=(ix+a)%n,(iy+b)%n;q=P[j,i];dx=(x-q[...,0]+.5)%1-.5;dy=(y-q[...,1]+.5)%1-.5;d=np.hypot(dx,dy)*n;m=d<d1;d2=np.where(m,d1,np.minimum(d2,d));c=np.where(m[...,None],C[j,i],c);d1=np.where(m,d,d1)
    e=np.clip((d2-d1)/.22,0,1)[...,None];s=(1.08-.3*d1)[...,None];return Image.fromarray(np.clip(np.array(rgb(joint))*(1-e)+c*s*e,0,255).astype('uint8'))
def water():
    y,x=np.mgrid[0:N,0:N]/N*2*np.pi;w=np.sin(3*x+2*np.sin(2*y)+np.sin(x+3*y))+np.sin(4*y+1.6*np.sin(3*x)-np.sin(2*x-y));k=np.exp(-(w/.34)**2)[...,None];return Image.fromarray(np.clip(np.array(rgb('#3f8f9c'))*(1-.32*k)+np.array(rgb('#a8dcd8'))*.32*k,0,255).astype('uint8'))
def corrugated(c):
    x=np.arange(N)/N;s=.86+.2*np.sin(x*2*np.pi*12)[None,:,None];return Image.fromarray(np.clip(np.array(rgb(c))*np.repeat(s,N,0),0,255).astype('uint8'))
L=[('gravel-dark','深灰碎石','Dark pebbles','ground floor',lambda:pebbles(['#7d8084','#696c70','#8d8f8f','#74777c'],34,'#45484b'),1.5,.95),('gravel-white','白碎石','White pebbles','ground floor',lambda:pebbles(['#e7e3da','#d8d3c8','#f1eee6','#ccc7bb'],38,'#a39d92'),1.4,.95),
('water','水面','Water','floor ground',water,2.6,.12),('pavers-white','白色大石板','Large white pavers','floor ground',lambda:tiles(['#e6e3db','#dedad1','#ebe8e1'],2,'#b9b4a9',2,.012,1,.012),1.6,.6),('pavers-grey','灰色大石板','Large grey pavers','floor ground',lambda:tiles(['#a9a9a6','#b1b0ac','#a2a3a1'],2,'#83837f',2,.015,1,.012),1.6,.8),
('steel-red','红色浪板','Red corrugated steel','wall roof',lambda:corrugated('#b5543f'),1.8,.55),('steel-blue','蓝色浪板','Blue corrugated steel','wall roof',lambda:corrugated('#4d7f96'),1.8,.55),('steel-white','白色浪板','White corrugated steel','wall roof',lambda:corrugated('#dfddd5'),1.8,.55),
('wallpaper-clouds','云朵壁纸','Cloud wallpaper','wall ceiling',clouds,1.9,.9),('wallpaper-stars','星星壁纸','Star wallpaper','wall ceiling',stars,1.8,.9),('wallpaper-stripes','奶油条纹壁纸','Cream striped wallpaper','wall',lambda:stripes('#f1e8d6','#e2d2b4'),1.2,.9),
('check-pink','粉红格子砖','Pink check tiles','floor wall',lambda:tiles(['#e9b3b0','#f6ece4'],8,'#efe6dc'),1.6,.35),('check-mint','薄荷格子砖','Mint check tiles','floor wall',lambda:tiles(['#a9c9b4','#f4f0e4'],8,'#ece8dc'),1.6,.35),('check-black','黑白格子砖','Black and white check','floor',lambda:tiles(['#3b3a3c','#efeae0'],6,'#d9d3c8'),1.8,.4),
('zellige-blue','蓝绿手工砖','Blue-green handmade tiles','wall floor',lambda:tiles(['#3f7f86','#5b9a98','#2f6a78','#7fb3a8'],10,'#dcd6c6',5,.08,1,.05),1.,.25),('terracotta-tiles','陶土地砖','Terracotta tiles','floor ground',lambda:tiles(['#c47a55','#b86c4a','#cd8a63'],6,'#d8c3a8',3,.06,1,.05),1.8,.75),
('tatami','榻榻米','Tatami','floor',tatami,1.8,.9),('stone-wall','石砌墙','Stone wall','wall ground',stone,2.4,.92),('roof-clay','红陶瓦','Clay roof tiles','roof wall',lambda:roof('#c0704c'),1.8,.85),('roof-slate','深灰瓦','Dark roof tiles','roof wall',lambda:roof('#59616a'),1.8,.8)]
if __name__=='__main__':
    f=json.loads(F.read_text());f['finishes']=[q for q in f['finishes'] if q['id'] not in[e[0] for e in L]]
    for id,zh,en,use,make,size,rough in L:
        im=make();p=O/f'{id}-map.webp';im.save(p,quality=88);im.resize((256,256),Image.LANCZOS).save(O/'small'/p.name,quality=82);c=im.resize((1,1),Image.BOX).getpixel((0,0))
        f['finishes'].append({'id':id,'zh':zh,'en':en,'for':use.split(),'color':'#%02x%02x%02x'%c,'map':f'finishes/{p.name}','size':[size,size],'roughness':rough,'source':'made here','licence':'CC0','map_small':f'finishes/small/{p.name}'})
    F.write_text(json.dumps(f,ensure_ascii=False,indent=1));print(len(f['finishes']))
