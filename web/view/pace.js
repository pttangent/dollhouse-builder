// Everyone has all their triangles, until the pictures come too slowly: then 15, 10 and 8 thousand, one step at a time.
// ms: what a picture took. Back up only after a long quiet stretch, and later each time that went wrong.
export function pace(change,last=3) {
  let level=0,slow=0,good=0,hold=20,patience=600
  function set(next,wait) {level=next;slow=good=0;hold=wait;change(level)}
  return {
    get level() {return level},
    took(ms) {
      if (hold>0) {hold--;return}
      if (ms>25) {slow++;good=0} else {slow=Math.max(0,slow-.5);if (ms<20) good++}
      if (slow>=8 && level<last) set(level+1,30)
      else if (level && good>=patience) {patience*=2;set(level-1,30)}
    }
  }
}
