import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,sample,memoryVault} from './fixture.mjs'
import {setTimeout as sleep} from 'node:timers/promises'
const run=(name,fn)=>test(name,{timeout:8000},async t=>fn(await fixture(t)))
run('anonymous access is confined to four GET routes; management only through owner RPC',async f=>{
  assert.deepEqual([...f.routes.values()].filter(r=>r.auth==='anonymous').map(r=>r.path),
    ['/timeline-view','/timeline-view/app.js','/timeline-view/style.css','/timeline-view/live'])
  assert.equal(f.routes.size,4)
  assert.equal((await fetch(f.url+'/timeline-share/manage',{method:'POST'})).status,404)
  assert.equal((await f.manage('status')).value.url,null)
  assert.equal((await f.open('x')).status,404)
  for(const action of ['status','start','stop']) {
    for(const peer of [null,{}, {principal:{kind:'owner'}},
      {...f.peer,principal:{kind:'viewer'}}, {...f.peer,signal:AbortSignal.abort()}]){
      const r=await f.rpc(action,{sessionId:f.a.id},peer)
      assert.equal(r.error.code,'timeline-share/forbidden')
    }
    for(const payload of [null,{}, {sessionId:''},{sessionId:f.a.id,owner:true},{sessionId:'x'.repeat(257)}]){
      assert.equal((await f.rpc(action,payload)).error.code,'timeline-share/invalid')
    }
  }
  const page=await fetch(f.url+'/timeline-view',{redirect:'error'})
  assert.equal(page.status,200)
  assert.match(page.headers.get('content-security-policy'),/default-src 'none'/)
  assert.match(page.headers.get('cache-control'),/no-store/)
  assert.doesNotMatch(await page.text(),/session-A|hidden/)
  const key=await f.start()
  assert.match(key,/^[\w-]{43}$/)
  assert.equal(key,await f.start())
  assert.equal((await f.open(key,'POST')).status,405)
  assert.equal((await f.rpc('stop',{sessionId:f.a.id},{token:key})).error.code,'timeline-share/forbidden')
  assert.equal((await f.manage('status')).value.url,f.url+'/timeline-view#'+key)
})
run('isolated snapshots, updates, concurrent streams, stop, rotation and cleanup',async f=>{
  const key=await f.start(),other=await f.start(f.b.id)
  assert.notEqual(key,other)
  const reader=async k=>(await f.open(k)).body.pipeThrough(new TextDecoderStream()).getReader()
  const r=await reader(key),r2=await reader(key),b=await reader(other)
  const first=(await r.read()).value
  assert.doesNotMatch(first,/hidden|internal-|contextSeq|session-A|Private B|policy|messages/)
  const {view}=JSON.parse(first)
  assert.equal(view.trees.length,2)
  assert.equal(view.trees[0].tasks[1].history[0].note,'Older note')
  assert.equal(view.reports[1].children[0],view.reports[0].id)
  assert.equal(view.reports[1].period,3600000)
  assert.equal(view.annotations[0].target.tree,view.activeTreeId)
  assert.equal((await r2.read()).value,first)
  assert.match((await b.read()).value,/Private B/)
  await r2.cancel()
  f.change(f.b);f.change(f.a,'chat');f.change({...f.a,timeline:sample('Wrong instance')})
  f.a.timeline=sample('Changed')
  f.change(f.a)
  const next=JSON.parse((await r.read()).value)
  assert.equal(next.view.trees[0].title,'Changed')
  assert.equal(next.view.activeTreeId,view.activeTreeId)
  const late=await reader(key)
  assert.match((await late.read()).value,/Changed/)
  await f.manage('stop')
  for(const client of [r,late]){
    assert.deepEqual(JSON.parse((await client.read()).value),{end:true})
    assert.equal((await client.read()).done,true)
  }
  assert.equal((await f.open(key)).status,404)
  assert.notEqual(await f.start(),key)
  assert.equal((await f.open(key)).status,404)
  assert.match((await b.read()).value,/Private B/)
  f.dispose()
  assert.equal(f.routes.size,0)
  assert.equal((await b.read()).done,true)
  await sleep(50)
  assert.equal(f.live.size,0)
})
run('cold read uses only timeline, releases lease and cannot resurrect a cancelled link',async f=>{
  let disposed=0,ready,release
  const hold=new Promise(r=>release=r),started=new Promise(r=>ready=r)
  f.ctx.sessionQuery.observeSession=async(id,{signal,projectionMode})=>{
    assert.equal(projectionMode,'none')
    ready()
    await hold
    return {header:{id},data:{header:{id,createdAt:123},timeline:sample()},[Symbol.dispose](){disposed++}}
  }
  const pending=f.manage('start','cold')
  await started
  await f.manage('stop','cold')
  release()
  assert.equal((await pending).error.code,'timeline-share/cancelled')
  assert.equal((await f.manage('status','cold')).value.url,null)
  const key=await f.start('cold')
  assert.equal(disposed,2)
  f.events.get('session/disposed')({id:'cold'})
  const restored=await f.open(key)
  assert.equal(restored.status,200)
  await restored.body.cancel()
  assert.equal(disposed,3)
})

test('restart restores anonymous access before owner reconnects, rotates only after stop',async t=>{
  const vault=memoryVault(),f=await fixture(t,vault)
  const [key,other]=await Promise.all([f.start(),f.start(f.b.id)])
  f.dispose()
  const g=await fixture(t,vault)
  const cold=g.a
  g.ctx.sessions.get=id=>id===g.b.id?g.b:undefined
  let observed=0
  g.ctx.sessionQuery.observeSession=async()=>{observed++;return {header:cold.header,data:cold,[Symbol.dispose](){}}}
  const res=await g.open(key)
  assert.equal(res.status,200);await res.body.cancel()
  assert.equal(observed,1)
  assert.equal((await g.manage('status')).value.url,g.url+'/timeline-view#'+key)
  g.ctx.webServer.getOrigin=()=> 'https://new.example:9443'
  assert.equal((await g.manage('start')).value.url,'https://new.example:9443/timeline-view#'+key)
  assert.equal((await g.manage('stop')).ok,true)
  g.dispose()
  const h=await fixture(t,vault)
  assert.equal((await h.open(key)).status,404)
  assert.notEqual(await h.start(),key)
  assert.equal(await h.start(h.b.id),other)
  const isolated=await fixture(t,vault,'different')
  assert.equal((await isolated.open(other)).status,404)
})

test('failed writes do not announce start or revocation; replaced session cannot serve a stale grant',async t=>{
  const vault=memoryVault(),f=await fixture(t,vault),write=vault.modifyRecord
  vault.modifyRecord=async()=>{throw Error('unavailable')}
  assert.equal((await f.manage('start')).error.code,'timeline-share/storage')
  assert.equal((await f.manage('status')).value.url,null)
  vault.modifyRecord=write
  const key=await f.start()
  vault.modifyRecord=async()=>{throw Error('unavailable')}
  assert.equal((await f.manage('stop')).error.code,'timeline-share/storage')
  assert.equal(await f.start(),key)
  f.dispose()
  const g=await fixture(t,vault)
  g.a.header.createdAt++
  assert.equal((await g.open(key)).status,503)
})

run('reject mismatched session and lease identities, stopped projection and cancelled peer',async f=>{
  f.a.header.id=f.b.id
  assert.equal((await f.manage('start')).error.code,'timeline-share/session')
  let released=0
  f.ctx.sessionQuery.observeSession=async id=>({header:{id},data:f.b,[Symbol.dispose](){released++}})
  assert.equal((await f.manage('start','other')).error.code,'timeline-share/session')
  assert.equal(released,1)
  assert.equal((await f.manage('status','other')).value.url,null)
  f.ctx.sessionProjections.getProjections=()=>({values:{timeline:sample()},error:Error('sensitive')})
  assert.equal((await f.manage('start',f.b.id)).error.code,'timeline-share/projection')
  const abort=new AbortController()
  f.ctx.sessionQuery.observeSession=async id=>{
    abort.abort()
    return {header:{id},data:{header:{id},timeline:sample()},[Symbol.dispose](){released++}}
  }
  const r=await f.rpc('start',{sessionId:'cold'},{...f.peer,signal:abort.signal})
  assert.equal(r.error.code,'timeline-share/cancelled')
  assert.equal(released,2)
  assert.equal((await f.manage('status','cold')).value.url,null)
})
