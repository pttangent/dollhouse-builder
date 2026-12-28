let nextId = 0
async function rpc(method,params={}) {
  const response = await fetch('/mcp',{method:'POST',
    headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
    body:JSON.stringify({jsonrpc:'2.0',id:++nextId,method,params})})
  const body = await response.json()
  if (body.error) throw Error(body.error.message)
  return body.result
}

export async function answer(question) {
  try {
    const r = await rpc('tools/call',{name:'answer_person',arguments:{question}})
    if (r.isError) return {ok:false,error:r.content[0].text}
    return {ok:true,...r.structuredContent,images:r.content.filter(p=>p.type==='image')}
  } catch {
    return {ok:false,error:'請啟動本機服務 | Start python3 serve.py to read the handbook.'}
  }
}

export async function register(api,follow) {
  const context = navigator.modelContext
  if (!context?.registerTool) return
  try {
    const {tools} = await rpc('tools/list')
    for (const {name,description,inputSchema,annotations} of tools) {
      context.registerTool({name,description,inputSchema,annotations:{readOnlyHint:annotations.readOnlyHint},
        async execute(args={}) {
          try {
            if (name==='start_house' && !args.plan && !args.name) args={plan:(await api.get()).plan}
            const result = await rpc('tools/call',{name,arguments:args})
            if (!result.isError && (name==='start_house' || name==='choose_option' && !args.next_round)) {
              const id = result.structuredContent.id
              api.live?.stop()
              history.replaceState(null,'','/?house='+id)
              await follow(api,id)
            }
            return result
          } catch (e) {
            return {isError:true,content:[{type:'text',text:e.message}]}
          }
        }})
    }
  } catch (e) {
    console.warn('WebMCP: start python3 serve.py to connect.',e.message)
  }
}
