// The cover while the house loads. It goes when the house is there. If it does not come, the cover says what is missing: an empty page tells nobody anything.
(()=>{
  const root=document.documentElement,cover=document.getElementById('waiting'),text=cover.querySelector('p'),[again,skip]=cover.querySelectorAll('button'),start=Date.now()
  const zh=/^zh/i.test(navigator.language),say=(a,b)=>zh?a:b
  let lost,barred=''
  // What the page around this one forbids, in its own word: connect-src, img-src
  addEventListener('securitypolicyviolation',e=>{if (!barred.includes(e.effectiveDirective)) barred+=' · '+e.effectiveDirective})
  again.textContent=say('再試一次','Try again')
  skip.textContent=say('跳過','Skip')
  again.onclick=()=>location.reload()
  const gone=()=>{clearInterval(watch);removeEventListener('error',missed,true);cover.remove()}
  skip.onclick=gone
  // A script that cannot be fetched stops everything without a word
  function missed(e) {const at=e.target?.src??e.filename;if (at && /\.js(\?|$)/.test(at)) lost=at.split('/').slice(-2).join('/')+(e.message?' · '+e.message:'')}
  addEventListener('error',missed,true)
  const draws=()=>{try {return !!document.createElement('canvas').getContext('webgl2')} catch {return false}}
  function stuck(why) {
    cover.classList.add('stuck')
    text.textContent=say('房子打不開：','The house did not open: ')+why+barred+' · '+(root.dataset.pack??'')
    again.hidden=skip.hidden=false
  }
  const can=draws()
  if (!can) stuck(say('這個瀏覽器沒有開 3D 繪圖（WebGL）。到瀏覽器設定打開「硬體加速」，或換一個瀏覽器。','this browser has no 3D graphics (WebGL). Turn on hardware acceleration in its settings, or use another browser.'))
  const watch=setInterval(()=>{
    const {ready,house,failed}=root.dataset,t=Date.now()-start
    if (house==='missing' || ready && (document.body.classList.contains('living') || !('space' in root.dataset))) return gone()
    if ((failed || lost) && can) return stuck(failed||lost)
    if (t>4000) skip.hidden=false
    if (t>25000 && !cover.classList.contains('stuck')) stuck(window.dollhouseStarted?say('資料檔一直沒有回來。','its files do not arrive.'):say('程式檔沒有載完。','its scripts did not all arrive.'))
  },200)
})()
