import {readFileSync} from 'node:fs'
import {randomBytes, createHash} from 'node:crypto'
import {display} from './display.js'

export const inject = ['connection','webServer','sessions','sessionProjections','sessionQuery','agents','timeline','credentials']
const validToken=token=>typeof token==='string' && /^[\w-]{43}$/.test(token)
function records(grant){
  if(grant===undefined) return []
  const rows=grant.payload?.links
  if(grant.kind!=='grant'||!Array.isArray(rows)||rows.some(r=>typeof r?.id!=='string'||!r.id.trim()||
    r.id.length>256||!validToken(r.token)||!Number.isFinite(r.createdAt))||
    new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.token)).size!==rows.length) throw Error('invalid share registry')
  return rows
}
const root = '/timeline-view'
const asset = file => readFileSync(new URL(file,import.meta.url))
const js = asset('viewer.js'), css = asset('viewer.css')
const integrity = 'sha256-' + createHash('sha256').update(js).digest('base64')
const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Timeline</title><link rel="stylesheet" href="/timeline-view/style.css"><script defer integrity="'+integrity+'" src="/timeline-view/app.js"></script></head><body><main id="view"></main></body></html>'
const headers = {
  'Cache-Control':'no-store, no-transform',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; script-src '"+integrity+"'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'",
  'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
  'Cross-Origin-Resource-Policy':'same-origin','Cross-Origin-Opener-Policy':'same-origin',
  'X-Robots-Tag':'noindex, nofollow, noarchive'
}
function send(res,code,body='',type='text/plain'){
  res.writeHead(code,{...headers,'Content-Type':type+'; charset=utf-8'})
  res.end(body)
}

function subscribe(share,res){
  if(share.clients.size>=64) return send(res,429)
  res.writeHead(200,{...headers,'Content-Type':'application/x-ndjson; charset=utf-8','X-Accel-Buffering':'no'})
  let blocked=false, pending=false
  const cleanup=()=>{
    share.clients.delete(client)
    clearInterval(timer)
    res.off('drain',drain)
  }
  function write(frame){
    if(res.destroyed || res.writableEnded) return cleanup()
    if(blocked){ pending=true; return }
    blocked=!res.write(frame)
  }
  function drain(){
    blocked=false
    if(pending){ pending=false; write(share.frame) }
  }
  const client={
    push:()=>write(share.frame),
    stop(revoked){
      cleanup()
      if(blocked) res.destroy()
      else res.end(revoked?'{"end":true}\n':'')
    }
  }
  const timer=setInterval(()=>{if(blocked){cleanup();res.destroy()}else write('{}\n')},15000)
  timer.unref()
  share.clients.add(client)
  res.once('close',cleanup)
  res.on('drain',drain)
  client.push()
}

export function apply(ctx){
  // The credential vault can be shared by several profiles. Never bind links to a port.
  const profile=ctx.get?.('pluginPackages')?.resolution?.profileDir || process.env.DSH_PROFILE_DIR || 'default'
  const grantKey='local-timeline-share/links-'+createHash('sha256').update(profile).digest('hex').slice(0,24)
  let closed=false
  const sessions=new Map(), tokens=new Map(), starting=new Map()
  const route=(path,auth,handler)=>ctx.effect(()=>ctx.webServer.register({kind:'exact',path,auth,handler}),'timeline-share '+path)
  let ready
  function restore(){
    return ready??=ctx.credentials.readRecord(grantKey).then(grant=>{
      if(!closed) for(const row of records(grant)) remember({...row,clients:new Set()})
    }).catch(error=>{ready=undefined;throw error})
  }
  function remember(share){
    sessions.set(share.id,share)
    tokens.set(share.token,share)
  }
  function disconnect(share,revoked=false){
    if(!share) return
    share.loading?.controller.abort()
    share.loading=null
    share.frame=share.view=undefined
    for(const client of share.clients) client.stop(revoked)
  }
  async function stop(id){
    const pending=starting.get(id)
    pending?.abort()
    if(pending?.saving) await pending.saving.catch(()=>{})
    const share=sessions.get(id)
    if(!share) return
    await ctx.credentials.modifyRecord(grantKey,async old=>({kind:'grant',payload:{
      links:records(old).filter(row=>row.token!==share.token)
    }}))
    if(sessions.get(id)===share) sessions.delete(id)
    tokens.delete(share.token)
    disconnect(share,true)
  }
  function publish(id,share,view){
    const running=ctx.agents.get(id)?.status==='running'
    if(share.view===view && share.running===running) return
    share.running=running
    share.frame=JSON.stringify({view,running})+'\n'
    share.view=view
    for(const client of share.clients) client.push()
  }
  function failure(reason){
    return {ok:false,error:{code:'timeline-share/'+reason,message:'Timeline sharing: '+reason,details:{}}}
  }
  function result(share){
    if(!share) return {ok:true,value:{url:null}}
    try{
      const origin=new URL(ctx.webServer.getOrigin())
      if(['http:','https:'].includes(origin.protocol)) return {ok:true,value:{url:origin.origin+root+'#'+share.token}}
    }catch{}
    return failure('origin')
  }

  async function snapshot(share,signal){
    const {id,token}=share
    let lease
    try{
      // Only resolve the selected session in the current Host. Never activate an agent.
      if(!ctx.sessions.get(id)) {
        lease=await ctx.sessionQuery.observeSession(id,{signal,projectionMode:'none'})
        if(lease?.header?.id!==id || lease.data?.header?.id!==id) return failure('session')
      }
      signal.throwIfAborted()
      const live=ctx.sessions.get(id)
      if(live && (live.id!==id || live.header?.id!==id)) return failure('session')
      const session=live ?? lease?.data
      if(!session || !Number.isFinite(session.header.createdAt) ||
        (share.createdAt!==undefined && session.header.createdAt!==share.createdAt)) return failure('session')
      share.createdAt=session.header.createdAt
      const snapshot=ctx.sessionProjections.getProjections(session,['timeline'])
      if('error' in snapshot || !snapshot.values.timeline) return failure('projection')
      publish(id,share,display(snapshot.values.timeline,token))
      signal.throwIfAborted()
      return {ok:true}
    } catch {
      return failure(signal.aborted?'cancelled':'session')
    } finally {
      lease?.[Symbol.dispose]()
    }
  }
  async function begin(id,peer,requestSignal){
    if(starting.has(id)) return failure('busy')
    const controller=new AbortController()
    starting.set(id,controller)
    const signal=AbortSignal.any([controller.signal,peer.signal,requestSignal,AbortSignal.timeout(15000)])
    try{
      const token=randomBytes(32).toString('base64url')
      const share={id,token,clients:new Set()}
      const link=result(share)
      if(!link.ok) return link
      const status=await snapshot(share,signal)
      if(!status.ok) return status
      signal.throwIfAborted()
      controller.saving=ctx.credentials.modifyRecord(grantKey,async old=>{
        signal.throwIfAborted()
        const links=records(old)
        if(links.some(row=>row.id===id)) throw Error('conflicting share')
        return {kind:'grant',payload:{links:[...links,{id,token,createdAt:share.createdAt}]}}
      }).then(()=>{if(!closed) remember(share)})
      await controller.saving
      return signal.aborted?failure('cancelled'):link
    }catch{return failure(signal.aborted?'cancelled':'storage')}
    finally{
      if(starting.get(id)===controller) starting.delete(id)
    }
  }

  // Like the built-in Timeline, use Connection's required-auth channel. The carrier
  // validates request source and credentials before handing us a live Peer.
  ctx.connection.rpc.handle('/local-timeline-share',async(method,payload,signal,peer)=>{
    if(closed || peer?.principal?.kind!=='owner' || peer.signal?.aborted!==false ||
       signal.aborted) return failure('forbidden')
    const id=payload?.sessionId
    if(!['start','status','stop'].includes(method) || typeof id!=='string' ||
       !id.trim() || id.length>256 || Object.keys(payload).length!==1 ||
       !Object.hasOwn(payload,'sessionId')) return failure('invalid')
    try{
      await restore()
      if(closed || signal.aborted || peer.signal.aborted) return failure('cancelled')
      if(method==='stop') await stop(id)
      if(method==='start' && !sessions.has(id)) return begin(id,peer,signal)
      return result(sessions.get(id))
    }catch{return failure('storage')}
  })
  for(const [path,body,type] of [['',html,'text/html'],['/app.js',js,'text/javascript'],['/style.css',css,'text/css']]){
    route(root+path,'anonymous',(req,res)=>req.method==='GET'?send(res,200,body,type):send(res,405))
  }
  route(root+'/live','anonymous',async(req,res)=>{
    if(req.method!=='GET') return send(res,405)
    const token=req.headers['x-timeline-link']
    if(!validToken(token)) return send(res,404)
    try{await restore()}catch{return send(res,503)}
    const share=tokens.get(token)
    if(!share) return send(res,404)
    // Load only the matching session on demand, including before its owner reconnects.
    if(!share.frame){
      if(!share.loading){
        const controller=new AbortController()
        const task={controller}
        share.loading=task
        task.promise=snapshot(share,AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]))
          .finally(()=>{if(share.loading===task) share.loading=null})
      }
      const status=await share.loading.promise
      if(closed || res.destroyed) return res.end()
      if(tokens.get(token)!==share) return send(res,404)
      if(!status.ok || !share.frame) return send(res,503)
    }
    subscribe(share,res)
  })
  ctx.sessionProjections.onChanged((session,key,value)=>{
    if(key!=='timeline') return
    const share=sessions.get(session.id)
    if(!share || ctx.sessions.get(session.id)!==session) return
    if(share.createdAt!==session.header.createdAt) return disconnect(share)
    try{ publish(session.id,share,display(value,share.token)) }
    catch{ disconnect(share) }
  })
  ctx.on('agent/status',({agent})=>{
    const share=sessions.get(agent.id)
    if(share?.view && ctx.sessions.get(agent.id)===agent.session && agent.session.header.createdAt===share.createdAt) publish(agent.id,share,share.view)
  },{global:true})
  ctx.on('session/disposed',session=>disconnect(sessions.get(session.id)),{global:true})
  ctx.effect(()=>()=>{
    closed=true
    for(const controller of starting.values()) controller.abort()
    for(const share of sessions.values()) disconnect(share)
    sessions.clear();tokens.clear()
  },'timeline-share: disconnect')
}
