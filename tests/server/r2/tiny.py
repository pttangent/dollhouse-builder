from pathlib import Path
from server.package import prepare,package
from server.jobs import run_blender
import dh,zipfile,json,sys
root=Path('tests/server/r2')
p=dh.core('normalize',dict(rooms=[dict(id='a',poly=[[0,0],[4,0],[4,3.8],[0,3.8]],wall='plaster-warm'),dict(id='b',poly=[[4,0],[7,0],[7,3.8],[4,3.8]],wall='plaster-blue')],openings=[dict(kind='window',edge=3,room='a',at=1.7),dict(kind='window',room='b',edge=0,at=1.5)],roof=dict(kind='gable'),items=[dict(asset='ph-sofa-02',room='a',at=[2,0,1]),dict(asset='dc-pendant-lamp',room='b',at=[5.5,2.7,2],on='ceiling'),dict(asset='mk-tripod-lamp',room='a',at=[3,0,2.4])]))
body=dict(plan=p,shell=dh.core('shell',p),view='a',width=420,height=280)
data,files,t=prepare(body,render='photo' in sys.argv)
package(root/'input.zip',data,files)
with zipfile.ZipFile(root/'input.zip') as z:z.extractall(root)
with (root/'run.log').open('w') as log:run_blender(['TEST'],cwd=root,stdout=log,stderr=-2,check=True,timeout=90)
print((root/'out/light.json').read_text())
