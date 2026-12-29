// Run with ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" tests/restart.cjs
// Each phase uses a new process and a temporary, isolated native credential store.
const assert=require('node:assert/strict')
const {mkdtempSync,rmSync,realpathSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join,dirname}=require('node:path')
const {execFileSync}=require('node:child_process')

async function phase(action,dir){
  const root=dirname(process.env.DSH_INSTALL_DIR)
  const {Context}=require(join(root,'cordis/lib/index.js'))
  const {LocalCredentialProvider}=require(join(root,'dsh-credentials-local/lib/index.js'))
  const ctx=new Context(),cleanup=[]
  try{
    const provider=ctx.plugin(LocalCredentialProvider,{path:join(dir,'credentials.yaml'),watch:false})
    await provider.await()
    const {fixture}=await import('./fixture.mjs')
    const host=await fixture({after:fn=>cleanup.push(fn)},ctx.credentials)
    if(action==='start') return process.stdout.write(await host.start())
    const key=require('node:fs').readFileSync(0,'utf8')
    assert.match(key,/^[\w-]{43}$/)
    const res=await host.open(key)
    if(action==='restore'){
      assert.equal(res.status,200)
      await res.body.cancel()
      assert.equal(await host.start(),key)
      assert.equal((await host.manage('stop')).ok,true)
    }else assert.equal(res.status,404)
  }finally{
    for(const fn of cleanup) await fn()
    await ctx.fiber.dispose()
  }
}
if(process.argv[2]) phase(process.argv[2],process.argv[3]).catch(e=>{console.error(e.message);process.exitCode=1})
else{
  const base=realpathSync(tmpdir()),dir=mkdtempSync(join(base,'timeline-restart-'))
  const run=(action,input='')=>execFileSync(process.execPath,[__filename,action,dir],{input,encoding:'utf8',timeout:10000})
  try{
    const key=run('start')
    run('restore',key)
    run('revoked',key)
    console.log('PASS native credentials: restored before owner reconnect, revoked after restart')
  }finally{
    assert.equal(realpathSync(dir),dir)
    assert.equal(dirname(dir),base)
    rmSync(dir,{recursive:true})
  }
}
