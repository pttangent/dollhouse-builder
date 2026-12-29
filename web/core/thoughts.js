// What goes through an animal's head while it does something: short, about the thing in its paws or whoever is beside it.
// Worked out from the clock, so that every screen shows the same. What the person or their agent wrote comes first.
import {place} from './people.js'
const ALONE={
  read:[['这一页看了三遍。','Read this page three times.'],['字好小，凑近一点。','Tiny letters. Closer.'],['再看一章就好。','Just one more chapter.'],['书角被谁折过？','Who folded this corner?']],
  work:[['存档。再存一次。','Save. Save again.'],['刚刚那句删掉重写。','Delete that line. Again.'],['键盘缝里有饼干屑。','Crumbs between the keys.'],['还差最后一行。','One line to go.']],
  play:[['差一点就过了！','So close!'],['这关第五次了。','Fifth try at this level.'],['手心有点出汗。','My paws are damp.'],['再一局就关。','One more, then off.']],
  bath:[['水温刚刚好。','Just the right warmth.'],['泡泡跑到鼻子上了。','Foam on my nose.'],['尾巴最难洗。','The tail takes longest.']],
  exercise:[['再三下。','Three more.'],['碰得到脚了！','I can touch my toes!'],['垫子有点滑。','The mat slips a bit.']],
  sleep:[['Zzz…','Zzz…'],['一条很大的鱼……','A very big fish…'],['枕头凉的那面……','The cool side of the pillow…']],
  rest:[['沙发陷下去刚刚好。','The seat sinks in just right.'],['听得到冰箱的声音。','I can hear the fridge.'],['脚不想动。','My feet are staying here.']],
  eat:[['有点烫。','A bit hot.'],['留最后一口。','Saving the last bite.'],['饼干配茶。','A biscuit with it.']],
  cook:[['盐放过了吗？','Did I salt this?'],['快焦了，翻面！','Nearly burnt. Flip!'],['闻起来可以了。','Smells ready.']],
  coffee:[['香味先到了。','The smell gets here first.'],['慢慢滴，不催你。','Drip away, no hurry.'],['胡子沾到奶泡了。','Foam on my whiskers.'],['今天第几杯？','Which cup is this today?']],
  music:[['这段最好听。','This bit is the best.'],['换面再听一次。','Flip it and once more.'],['耳朵自己在动。','My ears move by themselves.'],['小声一点刚刚好。','Just loud enough.']],
  water:[['新叶子！','A new leaf!'],['土还是干的。','The soil is still dry.'],['这盆昨天浇过吗？','Did I water this one yesterday?']],
  dance:[['这首我会！','I know this one!'],['左、右、转圈。','Left, right, turn.'],['尾巴跟不上。','My tail is behind the beat.']],
  stars:[['那颗在闪。','That one twinkles.'],['云快走开。','Move along, cloud.'],['找到了，三颗一排。','There. Three in a row.']],
  window:[['刚刚有鸟。','There was a bird.'],['云走得好慢。','Slow clouds today.'],['外面有风。','It is windy out.']],
  fridge:[['布丁还在。','The pudding is still here.'],['谁喝剩一半？','Who left half of this?'],['好凉。','Nice and cool.']],
  mirror:[['这边的毛翘起来了。','This bit sticks up.'],['左脸比较好看。','The left side is my good side.']],
  stretch:[['嗯——','Mmmh.'],['背喀了一声。','My back clicked.']]
}
const BESIDE={
  read:[['{n}翻页比我快。','{n} turns pages faster.'],['{n}那本好像比较好看。','{n}\'s book looks better.']],
  work:[['{n}打字好大声。','{n} types loudly.'],['等{n}一起休息。','A break when {n} is ready.']],
  play:[['{n}又抢我的金币！','{n} took my coins again!'],['跟{n}同一队。','On {n}\'s team.']],
  bath:[['{n}别泼水！','{n}, no splashing!']],
  exercise:[['{n}比我软。','{n} bends further.'],['跟上{n}。','Keep up with {n}.']],
  sleep:[['{n}在打呼……','{n} is snoring…']],
  rest:[['{n}坐得好近。','{n} sits close.'],['{n}刚刚叹气了。','{n} just sighed.']],
  eat:[['分{n}一半。','Half for {n}.'],['{n}的杯子比较大。','{n} has the bigger cup.']],
  cook:[['{n}偷吃了一块。','{n} stole a piece.'],['{n}切，我炒。','{n} chops, I fry.']],
  coffee:[['也帮{n}做一杯。','One for {n} too.'],['{n}那杯比较香。','{n} got the better cup.']],
  music:[['{n}也在点头。','{n} is nodding too.'],['下一张换{n}选。','{n} picks the next one.']],
  dance:[['{n}踩到我了。','{n} stepped on my foot.'],['学{n}的动作。','Copying {n}.']],
  stars:[['{n}看到了吗？','Did {n} see that?']],
  window:[['{n}也看到那只鸟了。','{n} saw the bird too.']]
}
const WALKING=[['刚刚要拿什么？','What was I getting?'],['地板凉凉的。','The floor is cool.'],['走这边。','This way.']]
const EVERY=22000,LONG=9000
const chance=s=>{let h=2166136261;for (const c of s) h=Math.imul(h^c.charCodeAt(0),16777619);h=Math.imul(h^h>>>15,2246822507);return ((h^h>>>13)>>>0)/4294967296}
// {zh,en,name} with {n} for the name, or {own}: written by somebody, shown as it is
export function thought(p,now,others=[]) {
  if (p.doing?.kind==='out') return
  const mine=p.thought
  if (mine && now-mine.at<600000 && mine.what===p.doing?.what) {
    // First a good while, then now and then
    if (now-mine.at<20000 || (now-mine.at)%45000<LONG) return {own:mine.text,by:mine.by}
  }
  const shift=chance(p.id)*EVERY,turn=Math.floor((now+shift)/EVERY)
  if ((now+shift)%EVERY>LONG) return
  const at=place(p,now)
  if (!at.there) return pick(WALKING,p.id+turn)
  if (!p.doing) return
  const mates=others.filter(q=>q!==p && q.doing?.what===p.doing.what && q.doing.thing===p.doing.thing && place(q,now).there)
  const beside=mates.length && BESIDE[p.doing.what] && chance(p.id+turn+'b')<.6
  const list=beside?BESIDE[p.doing.what]:ALONE[p.doing.what]
  return list && {...pick(list,p.id+turn),...(beside?{name:mates[turn%mates.length].name}:{})}
}
const pick=(list,seed)=>{const [zh,en]=list[Math.floor(chance(seed)*list.length)];return {zh,en}}
