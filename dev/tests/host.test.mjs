import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,sample} from './fixture.mjs'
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
  assert.match((await b.read()).value,/"end":true/)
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
    return {header:{id},data:{header:{id},timeline:sample()},[Symbol.dispose](){disposed++}}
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
  assert.equal((await f.open(key)).status,404)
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
