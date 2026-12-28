"""python3 assets/finishes.py   Floor and wall finishes: CC0 surface scans from Poly Haven (1k), as WebP, and web/public/finishes.json."""
import json,io,urllib.request,concurrent.futures as cf;from pathlib import Path;from PIL import Image
R=Path(__file__).resolve().parents[1];O=R/'web/public/finishes';O.mkdir(exist_ok=True);UA={'User-Agent':'DollhouseBuilder/1.0 (surface catalogue; CC0 textures)'}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read()
# id, Poly Haven id, zh, en, for, plain colour if the maps fail, tint
L=[('oak-herringbone','herringbone_parquet','人字拼橡木地板','Herringbone parquet','floor'),('wood-planks','wood_floor','木地板','Wood floor','floor'),('laminate-light','laminate_floor_02','浅色木地板','Light laminate','floor'),('laminate-warm','laminate_floor_03','暖色木地板','Warm laminate','floor'),('dark-planks','dark_wooden_planks','深色木板','Dark planks','floor wall'),
('terrazzo','terrazzo_tiles','水磨石','Terrazzo','floor'),('checker','checkered_pavement_tiles','棋盘地砖','Checkered tiles','floor'),('floor-tiles','floor_tiles_06','方地砖','Floor tiles','floor'),('marble','marble_01','大理石','Marble','floor wall'),('white-tiles','long_white_tiles','白色长砖','White metro tiles','wall floor'),('square-tiles','square_tiles_03','方墙砖','Square wall tiles','wall floor'),
('concrete','concrete_floor_worn_001','水泥地','Worn concrete','floor wall ground'),('plaster-white','white_plaster_02','白灰泥','White plaster','wall ceiling'),('plaster-warm','beige_wall_001','米色墙','Beige wall','wall ceiling'),('plaster-grey','grey_plaster','灰泥墙','Grey plaster','wall'),('plaster-blue','blue_plaster_weathered','蓝灰泥','Weathered blue plaster','wall'),('brick-red','red_brick_03','红砖墙','Red brick','wall'),('brick-white','white_bricks','白砖墙','White bricks','wall'),('wood-panel','wood_planks_grey','灰木板墙','Grey boards','wall floor'),
('wallpaper-floral','floral_jacquard','提花壁布','Floral jacquard','wall'),('carpet','dirty_carpet','地毯','Carpet','floor'),('grass','leafy_grass','草地','Grass','ground floor'),('deck','wood_planks','户外木板','Deck boards','floor ground'),('gravel','gravel_floor','碎石地','Gravel','ground'),('patio','patio_tiles','庭院砖','Patio tiles','floor ground')]
def one(e):
    id,ph,zh,en,use=e
    try:
        f=json.loads(get('https://api.polyhaven.com/files/'+ph));info=json.loads(get('https://api.polyhaven.com/info/'+ph));d=dict(id=id,zh=zh,en=en,**{'for':use.split()})
        for key,want in (('map','Diffuse'),('normal','nor_gl'),('rough','Rough')):
            if want in f:im=Image.open(io.BytesIO(get(f[want]['1k']['jpg']['url']))).convert('RGB');n=f'{id}-{key}.webp';im.save(O/n,quality=88);d[key]='finishes/'+n;
            if key=='map' and want in f:c=im.resize((1,1),Image.BOX).getpixel((0,0));d['color']='#%02x%02x%02x'%c
        w=info.get('dimensions') or [2000,2000];d.update(size=[round(w[0]/1000,3),round(w[1]/1000,3)],roughness=.7,source='Poly Haven',licence='CC0',credit=', '.join(info.get('authors',{})),url='https://polyhaven.com/a/'+ph);return d
    except Exception as x:return (id,repr(x)[:100])
with cf.ThreadPoolExecutor(6) as x:r=list(x.map(one,L))
plain=[('paint-white','白漆','White paint','#f3f0e8'),('paint-cream','奶油漆','Cream paint','#eee4d2'),('paint-sage','鼠尾草绿漆','Sage paint','#94a68f'),('paint-blush','淡粉漆','Blush paint','#e9c9c2'),('paint-sky','雾蓝漆','Misty blue paint','#a9bccb'),('paint-ochre','赭黄漆','Ochre paint','#d2a556'),('paint-terracotta','陶土漆','Terracotta paint','#b8694a'),('paint-ink','墨蓝漆','Ink blue paint','#2f3d4f')]
out=[d for d in r if isinstance(d,dict)]
for id,zh,en,c in plain:
    d=dict(id=id,zh=zh,en=en,**{'for':['wall','ceiling']},color=c,roughness=.88,size=[2,2],source='made here',licence='CC0')
    if any(q['id']=='plaster-white' for q in out):q=next(q for q in out if q['id']=='plaster-white');d.update(normal=q['normal'],size=q['size'])
    out.append(d)
# this parquet was scanned freshly polished: at home it is not a mirror
p=O/'oak-herringbone-rough.webp'
if p.exists():
    import numpy as np;x=np.asarray(Image.open(p).convert('RGB')).astype(float)
    if x.mean()<60:Image.fromarray(np.clip(x*.8+110,0,255).astype('uint8')).save(p,quality=88)
# frames, skirting, stairs: straight grain along the member, or plain paint
from PIL import ImageFilter;import numpy as np
def grain(n,rgb,k):
    g=np.random.default_rng(len(n)*7+k);h,w=1024,256;x=np.zeros((h,w))
    for q,a in ((3,.5),(11,.35),(40,.25),(110,.2)):
        r=g.normal(size=(5,q+3));t=np.linspace(0,4,h)[:,None];i=np.minimum(t.astype(int),3);f_=t-i;c=np.linspace(0,q,w);R0=np.stack([np.interp(c,np.arange(q+3),v) for v in r]);x+=a*(R0[i[:,0]]*(1-f_)+R0[i[:,0]+1]*f_)
    x=(x-x.mean())/x.std();c=np.array(rgb)*(1+.07*x[...,None]+.02*g.normal(size=(h,w,1)));Image.fromarray(np.clip(c,0,255).astype('uint8')).save(O/f'{n}-map.webp',quality=90);return f'finishes/{n}-map.webp'
for id,zh,en,c,k in (('trim-oak','浅橡木框','Pale oak trim',(190,150,104),1),('trim-walnut','胡桃木框','Walnut trim',(104,68,44),2)):
    out.append(dict(id=id,zh=zh,en=en,**{'for':['trim']},color='#%02x%02x%02x'%c,map=grain(id,c,k),size=[.25,1.],roughness=.5,source='made here',licence='CC0'))
for id,zh,en,c in (('trim-white','白漆框','White painted trim','#ece9e1'),('trim-black','黑铁框','Black steel trim','#26262a'),('trim-sage','灰绿漆框','Sage painted trim','#7f8f7c')):
    out.append(dict(id=id,zh=zh,en=en,**{'for':['trim']},color=c,size=[1,1],roughness=.45,source='made here',licence='CC0'))
out.append(dict(id='cut',zh='剖面',en='Cut wall',**{'for':[]},color='#4a4744',size=[1,1],roughness=.9,source='made here',licence='CC0'))
# scans that were dirty or too dark for a home: same surface, cleaner and lighter
for id,to,sat in (('plaster-white',(232,227,216),.25),('plaster-warm',(222,205,180),.9),('plaster-grey',(190,188,180),.12),('brick-white',(222,216,204),.25),('marble',(222,216,206),.35),('terrazzo',(214,206,194),.6),('carpet',(188,176,158),.15),('wallpaper-floral',(120,138,122),.6),('white-tiles',(236,234,228),.5),('square-tiles',(188,200,192),.35),('concrete',(168,166,160),.5),('laminate-light',(200,176,142),.8),('grass',(112,128,70),1.)):
    d=next(q for q in out if q['id']==id);p=O/f'{id}-map.webp';x=np.asarray(Image.open(p).convert('RGB')).astype(float);m=x.mean((0,1));l=x.mean(2,keepdims=True);x=(l+(x-l)*sat);x=x-x.mean((0,1));c=np.clip(np.array(to)+x*(.55 if id in('plaster-white','plaster-grey','brick-white','carpet') else .8),0,255);Image.fromarray(c.astype('uint8')).save(p,quality=88);d['color']='#%02x%02x%02x'%to
# Stains and wear that reach further than a board or a hand look like dirt in a small house. Take them out, keep the grain.
def even(p,k=.8):
    from scipy.ndimage import gaussian_filter as blur
    x=np.asarray(Image.open(p).convert('RGB')).astype(float);s=max(x.shape)/28
    low=np.stack([blur(x[...,c],s,mode='wrap') for c in range(3)],-1);Image.fromarray(np.clip(x-(low-x.mean((0,1)))*k,0,255).astype('uint8')).save(p,quality=90)
# Boards outdoors were almost black: a dry, sunlit deck
def lift(p,to,k):
    x=np.asarray(Image.open(p).convert('RGB')).astype(float);l=x.mean(2,keepdims=True);Image.fromarray(np.clip(np.array(to)+(l-l.mean())*k+(x-l-(x-l).mean((0,1)))*.4,0,255).astype('uint8')).save(p,quality=90)
lift(O/'deck-map.webp',(158,122,88),.9);next(q for q in out if q['id']=='deck')['color']='#9e7a58'
for id in ('oak-herringbone','wood-planks','laminate-light','laminate-warm','dark-planks','terrazzo','floor-tiles','marble','white-tiles','square-tiles','concrete','plaster-white','plaster-warm','plaster-grey','plaster-blue','wood-panel','carpet','deck','patio'):
    even(O/f'{id}-map.webp')
(R/'web/public/finishes.json').write_text(json.dumps({'finishes':out},ensure_ascii=False,indent=1));print(len(out),[a for a in r if not isinstance(a,dict)])
# the painted lawn of Formosa Sports (assets/lawn.py paints the map; the page lets paper-cut blades grow on it)
f=json.loads((R/'web/public/finishes.json').read_text())
if (O/'fs-lawn-map.webp').exists() and not any(q['id']=='fs-lawn' for q in f['finishes']):
    f['finishes'].append({'id':'fs-lawn','zh':'手绘剪纸草地','en':'Hand-painted lawn','for':['ground','floor'],'color':'#63a83a','map':'finishes/fs-lawn-map.webp','size':[16,16],'roughness':1,'blades':.17,'source':'Formosa Sports','licence':'CC BY-NC 4.0','credit':'pttangent'});(R/'web/public/finishes.json').write_text(json.dumps(f,ensure_ascii=False,indent=1))

# a phone reads the colour at 256 px, everything else of a surface it leaves away
f=json.loads((R/'web/public/finishes.json').read_text());(O/'small').mkdir(exist_ok=True)
def small_maps(f):
    for q in f['finishes']:
        if q.get('map'):
            n=Path(q['map']).name;x=Image.open(O/n).convert('RGB');k=256/max(x.size)
            x.resize([max(1,round(v*k)) for v in x.size],Image.LANCZOS).save(O/'small'/n,quality=82);q['map_small']='finishes/small/'+n
small_maps(f);(R/'web/public/finishes.json').write_text(json.dumps(f,ensure_ascii=False,indent=1))
