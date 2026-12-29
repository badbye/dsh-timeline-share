import {apply} from '../../index.js'
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'

export function sample(title='First tree'){
  const end=Math.floor(Date.now()/60000)*60000-60000
  const revision={at:end,progress:.25,previousProgress:0,weight:1,title:'Draft',note:'Older note',status:'active'}
  const task={id:'internal-child',parent:'internal-root',title:'Review',note:'password=hidden',status:'active',timeShare:1,
    done:[1,2],history:[revision],details:'<img src="https://invalid.example/pixel"><script>alert(1)</script>',updatedAt:end,
    description:'Bearer hidden',apiKey:'hidden'}
  const tree={id:'internal-tree',title,createdAt:end-3600000,tasks:[{...task,id:'internal-root',parent:null,title:'Plan'},task]}
  const report={id:'internal-report',start:end-900000,end,source:'model',level:0,children:[],policy:'[900000,4,4]',contextSeq:91,
    summary:{progress:['Child summary'],uncertainties:['Timing'],userActions:[],other:'hidden'},toolCount:2}
  return {trees:[tree,{...tree,id:'second',title:'Second tree',tasks:[{...task,title:'Other task',parent:null}]}],
    activeTreeId:tree.id,reports:[report,{...report,id:'parent',start:end-3600000,level:1,children:[report.id],
      summary:{...report.summary,progress:['Parent summary']}},{...report,id:'idle',source:'no-activity',end:report.start,start:report.start-900000}],
    annotations:[{id:'internal-note',target:{kind:'task',tree:tree.id,task:task.id},text:'Discussion',createdAt:end,reply:null}],
    error:'hidden',sessionId:'hidden',messages:['hidden']}
}

export async function fixture(t,credentials=memoryVault(),profile='test'){
  const routes=new Map(),events=new Map(),effects=[],live=new Set()
  const a={id:'session-A',timeline:sample()},b={id:'session-B',timeline:sample('Private B')}
  for(const s of [a,b]) s.header={id:s.id,createdAt:123456}
  let invoke
  const peer={principal:{kind:'owner'},signal:new AbortController().signal}
  let changed
  const ctx={
    credentials,get:key=>key==='pluginPackages'?{resolution:{profileDir:profile}}:undefined,
    connection:{rpc:{handle(channel,handler){
      assert.equal(channel,'/local-timeline-share')
      invoke=handler
      effects.push(()=>invoke=undefined)
    }}},
    webServer:{getOrigin:()=>url,register(r){
      assert.equal(r.kind,'exact');assert.ok(!routes.has(r.path));routes.set(r.path,r)
      return ()=>routes.delete(r.path)
    }},
    effect(fn){effects.push(fn())},
    on(name,fn){events.set(name,fn);effects.push(()=>events.delete(name))},
    agents:{get:()=>({status:'running'})},
    sessions:{get:id=>[a,b].find(s=>s.id===id)},
    sessionProjections:{
      onChanged(fn){changed=fn;effects.push(()=>changed=null)},
      getProjections(session,keys){
        assert.deepEqual(keys,['timeline'])
        return {values:{timeline:session.timeline,private:'hidden'}}
      }
    },
    sessionQuery:{}
  }
  apply(ctx)
  const dispose=()=>effects.splice(0).reverse().forEach(fn=>fn())
  const server=createServer(async(req,res)=>{
    const r=routes.get(new URL(req.url,'http://localhost').pathname)
    if(!r){res.writeHead(404);res.end();return}
    assert.equal(r.auth,'anonymous')
    if(req.url==='/timeline-view/live'){live.add(res);res.once('close',()=>live.delete(res))}
    await r.handler(req,res)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  t.after(async()=>{dispose();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))})
  const rpc=(action,payload,who=peer,signal=new AbortController().signal)=>invoke(action,payload,signal,who)
  const manage=(action,id=a.id)=>rpc(action,{sessionId:id})
  const start=async(id)=>{
    const r=await manage('start',id)
    assert.equal(r.ok,true,r.error?.code)
    const link=new URL(r.value.url)
    assert.equal(link.origin,url)
    return link.hash.slice(1)
  }
  const open=(key,method='GET')=>fetch(url+'/timeline-view/live',{method,headers:{'x-timeline-link':key}})
  const change=(session,key='timeline')=>changed(session,key,session.timeline)
  return {a,b,url,ctx,routes,events,dispose,manage,start,open,change,live,peer,rpc}
}

export function memoryVault(){
  const data=new Map()
  let writes=Promise.resolve()
  return {
    async readRecord(key){return structuredClone(data.get(key))},
    modifyRecord(key,update){
      const result=writes.then(async()=>{
        const row=await update(structuredClone(data.get(key)))
        if(row) data.set(key,structuredClone(row))
        return data.get(key)
      })
      writes=result.catch(()=>{})
      return result
    }
  }
}
