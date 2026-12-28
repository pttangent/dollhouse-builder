"""python3 assets/sheet.py out.png [prefix] [from]   Contact sheet of the thumbnails with ids and sizes, 48 at a time."""
import sys,json;from pathlib import Path;from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[1];pre=sys.argv[2] if len(sys.argv)>2 else '';n0=int(sys.argv[3]) if len(sys.argv)>3 else 0
L=sorted(p for p in (R/'web/public/thumbs').glob(pre+'*.webp'))[n0:n0+48];o=Image.new('RGB',(8*200,6*222),(236,230,220));d=ImageDraw.Draw(o)
for i,p in enumerate(L):
    im=Image.open(p).convert('RGBA').resize((196,196));x,y=i%8*200,i//8*222;o.paste(im,(x,y),im);m=R/f'.work/meta/{p.stem}.json';s=json.loads(m.read_text())['size'] if m.exists() else [];d.text((x+3,y+197),p.stem,fill=(40,30,20));d.text((x+3,y+208),'x'.join(f'{v:.2f}' for v in s),fill=(120,90,60))
o.save(sys.argv[1]);print(len(L))
