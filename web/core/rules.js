// Values are metres. A pair gives the comfortable range, a number the minimum.
// A home is not a showroom: advice is only given outside `say`, where it starts to bother someone. A fix aims at `value`.
const rule=(value,kind,where,zh,en,reason,say=value)=>({value,unit:'m',kind,where,zh,en,reason,say})
export const rules={
  passage:rule(.6,'must','walking route','这里过不去','There is no room to pass','A person needs a continuous route.'),
  mainPassage:rule(1,'advice','hall or main route','主通道有点窄','The main passage is narrow','Two people need space to pass.',.85),
  sidePassage:rule(.75,'advice','side aisle','这里走起来有点挤','This aisle feels tight','Leave elbow room along furniture.',.65),
  bedside:rule(.6,'advice','bed side','床边有点挤','Leave more space beside the bed','Allow room to get up and make the bed.',.4),
  storageFront:rule(.9,'advice','wardrobe or drawers','柜子前面太挤，拉不开','Leave room to open the cupboard or drawers','A person stands behind the open drawer.',.6),
  chairBack:rule(.75,'advice','dining chair pulled clear of the table','拉开餐椅后，后面太挤','Leave room behind the pulled-out chair','Someone should be able to pass a seated diner.',.2),
  sofaTable:rule([.3,.45],'advice','sofa to low table','调整沙发和茶几的间距','Adjust the gap between the sofa and coffee table','Leave knee room and keep the table within reach.',[.25,1]),
  counterAisle:rule([1,1.2],'advice','opposing kitchen counters','调整两排橱柜之间的距离','Adjust the gap between the counters','Allow room to turn and open appliances.',[.9,3]),
  sinkHob:rule([.6,.9],'advice','worktop between sink and hob','调整水槽和灶台之间的备菜空间','Adjust the work space between sink and hob','Keep preparation space close to both.',[.3,1.8]),
  toiletSide:rule(.4,'advice','toilet centre to either side','马桶旁边太挤','Leave elbow room beside the toilet','Measure from the centre of the seat.',.35),
  toiletFront:rule(.6,'advice','toilet front','马桶前面太挤','Leave more space in front of the toilet','Allow room to sit down and stand up.'),
  shower:rule(.9,'advice','both sides of shower','淋浴区太小，转身不方便','The shower needs more room to turn','Allow a full square of standing space.'),
  clearHeight:rule(2.4,'advice','finished floor to ceiling','天花板有点低','The ceiling feels low','Leave comfortable standing height.'),
  headroom:rule(2.1,'must','under beams, lofts and hanging lights','这里容易碰头','You could hit your head here','Protect the walking route.'),
  counterHeight:rule([.85,.9],'advice','worktop','调整台面高度','Adjust the worktop height','Keep work near elbow height.',[.8,.95]),
  cupboardHeight:rule([.55,.6],'advice','wall cupboard above worktop','调整吊柜和台面的间距','Adjust the gap above the worktop','Leave room to work below the cupboard.',[.45,.75]),
  tableHeight:rule([.72,.76],'advice','dining tabletop','调整餐桌高度','Adjust the dining table height','Allow space for knees.',[.68,.8]),
  seatHeight:rule([.42,.46],'advice','dining seat surface','调整椅面高度','Adjust the seat height','Feet should rest on the floor.',[.38,.5]),
  pendant:rule([.7,.8],'advice','pendant bottom above table','调整吊灯和桌面的间距','Adjust the gap between the light and table','Light the table without blocking faces.',[.55,1.3]),
  picture:rule([1.5,1.5],'advice','picture centre above floor','调整画的中心高度','Adjust the height of the picture centre','Keep the centre near eye level.',[1.25,1.85]),
  switchHeight:rule([1.2,1.3],'advice','switch centre','调整开关高度','Adjust the switch height','Keep switches within reach.',[.9,1.4]),
  socket:rule([.3,.3],'advice','general socket centre','调整插座高度','Adjust the socket height','Keep plugs clear of the skirting.',[.15,.6]),
  counterSocket:rule([1.1,1.2],'advice','socket over counter','调整台面上方的插座高度','Adjust the socket above the worktop','Keep plugs above the counter.'),
  bedSocket:rule([.6,.7],'advice','bedside socket','调整床边插座高度','Adjust the bedside socket height','Keep plugs within reach from bed.'),
  curtainRail:rule([.15,.2],'advice','rail above window head','调整窗帘杆和窗顶的距离','Adjust the rail above the window','Leave space for gathered fabric.',[.05,.4]),
  entryDoor:rule([.9,1],'advice','entrance door','调整入户门宽度','Adjust the entrance width','Allow room to bring things in.'),
  roomDoor:rule([.8,.9],'advice','room door','调整房门宽度','Adjust the room door width','Leave a comfortable opening.'),
  bathDoor:rule([.7,.8],'advice','bathroom door','调整卫生间门的宽度','Adjust the bathroom door width','Allow passage in a small room.'),
  swing:rule(0,'must','door leaf through its full arc','门会撞到东西','The door hits something','The leaf must open fully.')
}

export const sofa=a=>/\b(sofa|loveseat|couch|sectional)\b/i.test([a.id,a.en,...a.tags??[]].join(' '))
export const lowTable=a=>a.category==='table'&&(a.size[1]<.6||/coffee/i.test([a.id,a.en,...a.tags??[]].join(' ')))

export function difference(key,actual){
  return off(rules[key].value,actual)
}
function off(v,actual){
  const [lo,hi]=Array.isArray(v)?v:[v,Infinity]
  return Math.max(lo,Math.min(hi,actual))-actual
}

export function measure(issue,key,ids,actual,fix,code=key){
  const delta=difference(key,actual)
  if(Math.abs(off(rules[key].say,actual))<.005) return
  const {zh,en,kind}=rules[key],cm=Math.round(Math.abs(delta)*100)
  issue(code,ids,en+(delta>0?' — short by ':' — over by ')+cm+' cm.',
    zh+(delta>0?'，差 ':'，多了 ')+cm+' 厘米。',fix?.(delta),kind==='must'?'error':'warning')
}

// Clip each edge to the width of the aisle before measuring a rotated obstacle.
export function gapTo(center,dir,span,poly){
  const u=dir[0],v=dir[1],half=span/2-.002
  let gap=Infinity,x0,z0
  for(let i=poly.length;i>=0;i--){
    const q=poly[i%poly.length],dx=q[0]-center[0],dz=q[1]-center[1]
    const x=dx*v-dz*u,z=dx*u+dz*v
    if(Math.abs(x)<=half) gap=Math.min(gap,z)
    if(i<poly.length){
      for(const side of [-half,half]) if((x0<side)!==(x<side))
        gap=Math.min(gap,z+(z0-z)*(side-x)/(x0-x))
    }
    x0=x;z0=z
  }
  return gap
}
