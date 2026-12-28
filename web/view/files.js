import {credits} from './details.js'
export function files(ui) {
  const {$,el,button,pressed,t,run,notice}=ui
  const dialog=$('#files'), menu=$('#file-menu')
  let current,offline=false,busy=false
  function open(title,...children) {
    $('#file-title').textContent=title
    menu.replaceChildren(...children)
    dialog.showModal()
  }
  $('#close').onclick=()=>dialog.close()
  async function importPlan(list) {
    const api=window.house, file=list[0]
    const invalid=()=>notice('请选择一个不超过 4 MB 的房屋 JSON 文件。','Choose one house JSON file up to 4 MB.')
    if (!api || list.length!==1 || !/\.json$/i.test(file.name) || file.size>4*1024**2) return invalid()
    const guard={revision:api.revision,live:api.live}
    let plan
    try {plan=JSON.parse(await file.text())} catch {return invalid()}
    if (!Array.isArray(plan?.rooms)) return invalid()
    const apply=()=>{dialog.close();return run('set',plan,guard)}
    if (!ui.plan?.rooms.length && !guard.live) return apply()
    open(t('打开方案？','Open plan?'),el('p',file.name),
      el('p',t('会替换现在的房子，可以撤销。','This replaces the current house. You can undo it.')),
      button(t('取消','Cancel'),()=>dialog.close()),button(t('打开','Open'),apply))
  }
  for (const event of ['dragover','drop']) document.addEventListener(event,e=>{
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    if (event==='drop') return importPlan(e.dataTransfer.files)
  })
  function choosePlan() {
    const input=Object.assign(el('input'),{type:'file',accept:'.json,application/json'})
    input.onchange=()=>importPlan(input.files)
    input.click()
  }
  $('#save').onclick=async()=>{
    const link=await run('save')
    if (!link.ok) return
    const field=Object.assign(el('input'),{readOnly:true,value:link.url})
    field.setAttribute('aria-label',t('保存链接','Save link'))
    field.onfocus=()=>field.select()
    const copy=async()=>{
      try {
        await navigator.clipboard.writeText(link.url)
        if (dialog.open) dialog.close()
        notice('已复制链接','Link copied')
      } catch {
        if (!dialog.open) open(t('保存链接','Save link'),field,button(t('复制链接','Copy link'),copy))
        field.focus()
        field.select()
      }
    }
    await copy()
  }
  $('#export').onclick=()=>{
    const action=fn=>async()=>{dialog.close();await fn()}
    open(t('导出','Export'),
      button(t('方案 · JSON','Plan · JSON'),action(()=>run('export','plan'))),
      button(t('打开方案 · JSON','Open plan · JSON'),action(choosePlan)),
      button(t('三维模型 · GLB','3D model · GLB'),action(()=>run('export','glb'))),
      button(t('装修图纸','Drawings for a fitter'),action(async()=>{
        const {showPapers}=await import('./papers.js')
        $('#files').close()
        const api=window.house
        const guard=()=>({revision:api.revision,live:api.live})
        let version=guard()
        const onChange=async plan=>{
          const result=await run('set',plan,version)
          if (!result.ok) throw Error(result.error)
          version=guard()
        }
        return showPapers(ui.plan,{items:[...ui.assets.values()]},{lang:document.documentElement.lang,finishes:ui.finishes,onChange})
      })),
      button(t('素材清单 · TXT','Credits · TXT'),action(()=>{
        const file=new Blob([credits(ui.plan,ui.assets,ui.finishes)],{type:'text/plain;charset=utf-8'})
        const href=URL.createObjectURL(file)
        Object.assign(el('a'),{href,download:'credits.txt'}).click()
        setTimeout(()=>URL.revokeObjectURL(href),10000)
      })),
      button(t('各房间照片','Room photos'),action(async()=>{
        const result=await run('photos',{width:1600,height:1000})
        if (!result.ok) return
        open(t('各房间照片','Room photos'),...result.photos.map(({name,url})=>{
          const link=Object.assign(el('a',name),{href:url,download:name+'.png'})
          link.prepend(Object.assign(el('img',null,'detail-photo'),{src:url,alt:''}))
          return link
        }))
      })),
      button(t('图片 · PNG','Image · PNG'),action(async()=>{
        const r=await run('screenshot',{width:2400,height:1600})
        if (r.ok) Object.assign(el('a'),{href:r.url??r.dataURL,download:'house.png'}).click()
      })))
  }
  const slider=$('#compare'),line=$('#split-line')
  slider.oninput=()=>{
    ui.view.compare(slider.value/100)
    line.hidden=slider.value==0 || slider.value==100
    line.style.left=slider.value+'%'
  }
  function active(data) {
    slider.value=0
    line.hidden=true
    $('#comparison').hidden=!data
    current=data?.id
    pressed($('#live'),!current)
    for (const b of ui.all('[data-job]')) pressed(b,b.dataset.job===current)
  }
  $('#live').onclick=()=>run('show_bake',false)
  function label() {
    $('#start span').textContent=offline?t('下载烘焙包','Download bake package'):t('开始烘焙','Start bake')
    if (!busy && offline) $('#state').textContent='python3 dh.py bake bake.zip'
  }
  const sizes=new Map()
  async function measure(base,bake) {
    if (bake.bytes) return bake.bytes
    if (sizes.has(base)) return sizes.get(base)
    const files=['bake.json','preview.webp',bake.mesh,bake.day,bake.detail,...(bake.lamps??[]).map(l=>l.file)].filter(Boolean)
    let bytes=0
    for (const file of files) {
      const response=await fetch(base+encodeURIComponent(file),{method:'HEAD'})
      if (!response.ok) return
      bytes+=Number(response.headers.get('content-length'))
    }
    sizes.set(base,bytes)
    return bytes
  }
  async function list() {
    const result=await window.house.bakes()
    offline=!result.ok
    label()
    const box=$('#bakes')
    box.replaceChildren()
    const jobs=result.bakes??result.jobs??[]
    for (const j of jobs) {
      if (j.state && j.state!=='done') continue
      const data=j.result??j,base='./public/bakes/'+encodeURIComponent(j.id)+'/'
      const quality=[...$('#quality').options].find(o=>o.value===(data.quality??j.quality))?.textContent
      const title=el('strong',quality??j.id),detail=el('small',Math.round(data.seconds??j.seconds??0)+' s')
      const b=button('',()=>run('show_bake',j.id))
      b.dataset.job=j.id
      b.title=j.id
      b.append(Object.assign(el('img'),{src:j.thumbnail??base+'preview.webp',alt:'',loading:'lazy'}),title,detail)
      pressed(b,j.id===current)
      box.append(b)
      measure(base,data).then(bytes=>{
        if (bytes) detail.textContent+=' · '+(bytes/1048576).toFixed(1)+' MB'
      }).catch(()=>{})
    }
  }
  $('#start').onclick=async()=>{
    if (busy) return
    busy=$('#start').disabled=true
    const progress=$('#progress'), state=$('#state')
    state.textContent=t('正在打包…','Preparing package…')
    progress.hidden=false
    progress.removeAttribute('value')
    try {
      const result=await run('bake',{quality:$('#quality').value,target:$('#target').value})
      if (!result.ok) {state.textContent=result.error;return}
      if (result.command) {
        offline=true
        state.textContent=result.command
        label()
        return
      }
      while (result.id) {
        const status=await run('bake_status',result.id)
        if (!status.ok) {state.textContent=status.error;break}
        const labels={queued:t('排队中','Queued'),sending:t('正在发送','Sending'),baking:t('烘焙中','Baking'),packing:t('打包中','Packing'),failed:t('烘焙失败','Failed'),done:t('已烘焙','Baked')}
        progress.value=status.progress??0
        state.textContent=[labels[status.state],Math.round(progress.value*100)+'%',status.note].filter(Boolean).join(' · ')
        if (status.state==='failed') break
        if (status.state==='done') {
          await list()
          await run('show_bake',result.id)
          break
        }
        await new Promise(resolve=>setTimeout(resolve,1600))
      }
    } finally {
      progress.hidden=true
      busy=$('#start').disabled=false
    }
  }
  active(null)
  return {active,list,open}
}
