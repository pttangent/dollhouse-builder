"""python3 assets/hant.py   Writes web/core/hant.js: every Simplified character the page can show, with its Traditional one (needs macOS)."""
import re,json,subprocess
from pathlib import Path
from collections import Counter,defaultdict
R=Path(__file__).resolve().parents[1];W=R/'web';text=[]
for p in [*W.glob('*.js'),*W.glob('*.html'),*W.glob('view/**/*.js'),*W.glob('ui/*.js'),*W.glob('core/**/*.js'),*W.glob('public/*.json'),*W.glob('plans/*.json')]:
    if p.name!='hant.js':text+=re.findall(r'[\u3400-\u9fff][\u3400-\u9fff，。、：；！？·0-9a-zA-Z %]*',p.read_text())
text=sorted(set(text))
js="ObjC.import('Foundation');function run(a){const s=$.NSString.stringWithContentsOfFileEncodingError(a[0],4,null);const o=s.stringByApplyingTransformReverse('Hans-Hant',false);o.writeToFileAtomicallyEncodingError(a[1],true,4,null)}"
import tempfile
with tempfile.TemporaryDirectory() as d:
    a,b=Path(d)/'a',Path(d)/'b';a.write_text('\n'.join(text));subprocess.run(['osascript','-l','JavaScript','-e',js,str(a),str(b)],check=True);out=b.read_text().split('\n')
seen=defaultdict(Counter)
for s,h in zip(text,out):
    if len(s)==len(h):
        for x,y in zip(s,h):
            if '\u3400'<=x<='\u9fff':seen[x][y]+=1
one={x:c.most_common(1)[0][0] for x,c in seen.items()}
# what is said in Taiwan, and words where one character has two answers
words={'运动':'運動','懒':'懶','设置':'設定','一只':'一隻','自定连接器':'自訂連接器','谷仓':'穀倉','沙发':'沙發','头发':'頭髮','台灯':'檯燈','台面':'檯面','平台':'平台','阳台':'陽台','台阶':'台階','柜台':'櫃檯','了解':'了解','面积':'面積','布置':'佈置','导出':'匯出','保存链接':'存成連結','链接':'連結','默认':'預設','材质':'材質','清单':'清單','烘焙':'烘焙','搜索':'搜尋','收藏':'收藏','连线':'連線','连接':'連接','撤销':'復原','重做':'重做','俯视':'俯視','打印':'列印','里':'裡','复制':'複製','重复':'重複','复古':'復古','恢复':'恢復','语言':'語言','面条':'麵條','为':'為','着':'著','墙面':'牆面','墙':'牆','周围':'周圍','厘米':'公分','加载':'載入','用户':'使用者','网络':'網路','文件':'檔案','信息':'資訊','视图':'視角','数据':'資料','屏幕':'螢幕'}
pairs=''.join(x+y for x,y in sorted(one.items()) if x!=y and len(x+y)==2)
(W/'core/hant.js').write_text(f"""// Made by assets/hant.py. The page is written in Simplified Chinese, Traditional is made from it when it is shown.
const pairs='{pairs}'
const words={json.dumps(words,ensure_ascii=False)}
const to=new Map(),back=new Map()
for (let i=0;i<pairs.length;i+=2) {{to.set(pairs[i],pairs[i+1]);if (!back.has(pairs[i+1])) back.set(pairs[i+1],pairs[i])}}
const split=new RegExp(Object.keys(words).sort((a,b)=>b.length-a.length).join('|')+'|[\\u3400-\\u9fff]','g')
export const hant=s=>String(s).replace(split,x=>words[x]??to.get(x)??x)
export const hans=s=>String(s).replace(/[\\u3400-\\u9fff]/g,x=>back.get(x)??x)

// Everything shown goes through one gate. What a person has typed into a field stays as it is.
export function traditional(root=document.body) {{
  const names=['title','aria-label','placeholder']
  function change(n) {{
    if (n.nodeType===3) {{
      if (/^(SCRIPT|STYLE|TEXTAREA|OUTPUT|PRE|CODE)$/.test(n.parentNode?.nodeName) || n.parentNode?.closest?.('#agent-out,#agent-in,[data-raw]')) return
      const v=hant(n.data);if (v!==n.data) n.data=v
    }} else if (n.nodeType===1) {{
      for (const a of names) if (n.hasAttribute(a)) {{const v=n.getAttribute(a),h=hant(v);if (h!==v) n.setAttribute(a,h)}}
      for (const c of n.childNodes) change(c)
    }}
  }}
  change(root)
  const watch=new MutationObserver(list=>{{for (const m of list) {{if (m.type==='childList') m.addedNodes.forEach(change);else change(m.target)}}}})
  watch.observe(root,{{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:names}})
  return ()=>watch.disconnect()
}}
""")
print(len(text),'texts',len(pairs)//2,'characters')
