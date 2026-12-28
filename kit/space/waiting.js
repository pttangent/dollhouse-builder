// The cover while the house loads. It goes when the house is there, after 15 seconds in any case, or when somebody presses.
(()=>{
  const cover=document.getElementById('waiting'),skip=cover.querySelector('button'),start=Date.now()
  skip.textContent=/^zh/i.test(navigator.language)?'跳過':'Skip'
  const gone=()=>{clearInterval(watch);cover.remove()}
  skip.onclick=gone
  const watch=setInterval(()=>{if (document.documentElement.dataset.ready && document.body.classList.contains('living') || document.documentElement.dataset.house==='missing' || Date.now()-start>15000) gone()},200)
})()
