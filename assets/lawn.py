"""The painted lawn of Formosa Sports as a ground finish: FORMOSA=.../web/play/bake python3 assets/lawn.py -> finishes/fs-lawn-map.webp
Its broad washes come from meadow.py there. Made to repeat every 16 m; the blades on it take the colour of the place they stand on (web/view/painted.js)."""
import os,sys,json;from pathlib import Path;import numpy as np;from PIL import Image
sys.dont_write_bytecode=True;sys.path.insert(0,os.environ['FORMOSA']);import meadow;from kit import Noise
R=Path(__file__).resolve().parents[1]/'web/public';n=1024;L=16.;t=(np.arange(n)+.5)/n*L;X,Z=np.meshgrid(t,t);N=Noise(5)
f=lambda x,z:meadow.lawn(N,x,z,tones=('#5fa63c','#7fbb3e','#9ecb45','#bdd850'),dry='#cfcf62',size=.42,dryness=.22);u,v=((q/L-.75).clip(0)/.25 for q in(X,Z));u,v=(q*q*(3-2*q) for q in(u,v));u,v=u[...,None],v[...,None]
C=(f(X,Z)*(1-u)+f(X-L,Z)*u)*(1-v)+(f(X,Z-L)*(1-u)+f(X-L,Z-L)*u)*v;Image.fromarray((np.clip(C,0,1)*255).astype('uint8')).save(R/'finishes/fs-lawn-map.webp',quality=88)
