import {readFileSync} from 'node:fs'
import {randomBytes, createHash} from 'node:crypto'
import {display} from './display.js'

export const inject = ['connection','webServer','sessions','sessionProjections','sessionQuery','agents','timeline']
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
    stop(){
      cleanup()
      if(blocked) res.destroy()
      else res.end('{"end":true}\n')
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
  let closed=false
  const sessions=new Map(), tokens=new Map(), starting=new Map()
  const route=(path,auth,handler)=>ctx.effect(()=>ctx.webServer.register({kind:'exact',path,auth,handler}),'timeline-share '+path)
  function stop(id){
    starting.get(id)?.abort()
    starting.delete(id)
    const share=sessions.get(id)
    if(!share) return
    sessions.delete(id)
    tokens.delete(share.token)
    for(const client of share.clients) client.stop()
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
    return {ok:true,value:{url:share?.url ?? null}}
  }

  async function begin(id,peer,requestSignal){
    if(starting.has(id)) return failure('busy')
    const controller=new AbortController()
    starting.set(id,controller)
    const signal=AbortSignal.any([controller.signal,peer.signal,requestSignal,AbortSignal.timeout(15000)])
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
      if(!session) return failure('session')
      const snapshot=ctx.sessionProjections.getProjections(session,['timeline'])
      if('error' in snapshot || !snapshot.values.timeline) return failure('projection')
      // Electron's renderer uses dsh-app://app, which cannot be shared with a browser.
      const origin=new URL(ctx.webServer.getOrigin())
      if(!['http:','https:'].includes(origin.protocol)) return failure('origin')
      const token=randomBytes(32).toString('base64url')
      const share={token,url:origin.origin+root+'#'+token,clients:new Set()}
      publish(id,share,display(snapshot.values.timeline,token))
      signal.throwIfAborted()
      sessions.set(id,share)
      tokens.set(token,share)
      return result(share)
    } catch {
      return failure(signal.aborted?'cancelled':'session')
    } finally {
      lease?.[Symbol.dispose]()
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
    if(method==='stop') stop(id)
    if(method==='start' && !sessions.has(id)) return begin(id,peer,signal)
    return result(sessions.get(id))
  })
  for(const [path,body,type] of [['',html,'text/html'],['/app.js',js,'text/javascript'],['/style.css',css,'text/css']]){
    route(root+path,'anonymous',(req,res)=>req.method==='GET'?send(res,200,body,type):send(res,405))
  }
  route(root+'/live','anonymous',(req,res)=>{
    if(req.method!=='GET') return send(res,405)
    const share=tokens.get(req.headers['x-timeline-link'])
    if(!share) return send(res,404)
    subscribe(share,res)
  })
  ctx.sessionProjections.onChanged((session,key,value)=>{
    if(key!=='timeline') return
    const share=sessions.get(session.id)
    if(!share || ctx.sessions.get(session.id)!==session) return
    try{ publish(session.id,share,display(value,share.token)) }
    catch{ stop(session.id) }
  })
  ctx.on('agent/status',({agent})=>{
    const share=sessions.get(agent.id)
    if(share && ctx.sessions.get(agent.id)===agent.session) publish(agent.id,share,share.view)
  },{global:true})
  ctx.on('session/disposed',session=>stop(session.id),{global:true})
  ctx.effect(()=>()=>{closed=true;for(const id of [...sessions.keys(),...starting.keys()]) stop(id)},'timeline-share: revoke')
}
