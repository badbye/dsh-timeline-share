import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {fixture,sample} from './fixture.mjs'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'

test('browser: two independent readers, task history, zoom, drill-down, disconnect, revocation', {timeout:35000}, async t=>{
  const f=await fixture(t)
  const key=await f.start()
  const tmp=resolve('work/browser')
  mkdirSync(tmp,{recursive:true})
  const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true,
    env:{...process.env,TMPDIR:tmp},args:['--disable-background-networking','--disable-sync','--no-first-run']})
  try {
    const errors=[],requests=[]
    async function visit(locale,colorScheme,width){
      const p=await browser.newPage({locale,colorScheme,viewport:{width,height:810}})
      p.setDefaultTimeout(3500)
      p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
      p.on('console',m=>{if(m.type()==='error')console.error(m.text().replaceAll(key,'[key]'))})
      p.on('request',req=>requests.push(req.url()))
      await p.route('**/*',route=>route.request().url().startsWith(f.url+'/')?route.continue():route.abort())
      // Observe every render, including details, reconnect and terminal screens.
      await p.addInitScript(()=>{
        window.unsafeControls=false
        const check=()=>{
          if(document.querySelector('.local-tls-trigger,.local-tls-dialog,.timeline-detail-actions,.timeline-tree-actions,form,textarea,input,[contenteditable=true]'))window.unsafeControls=true
          for(const el of document.querySelectorAll('button,[role=button],a,[role=menuitem]')){
            const name=[el.title,el.getAttribute('aria-label'),el.textContent].join(' ')
            if(/分享|复制|停止|编辑|删除|导[入出]|优先级|提交|发送|\b(share|sharing|copy|stop|edit|delete|import|export|priority|submit|send)\b/i.test(name)) window.unsafeControls=true
          }
        }
        new MutationObserver(check).observe(document,{subtree:true,childList:true,attributes:true,characterData:true})
      })
      const response=await p.goto(f.url+'/timeline-view#'+key,{waitUntil:'domcontentloaded'})
      assert.equal(response.status(),200)
      assert.equal(response.request().redirectedFrom(),null)
      await p.locator('.timeline-task-tree').waitFor()
      assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true)
      return p
    }
    const p=await visit('zh-CN','light',900),q=await visit('en-US','dark',375)
    assert.equal(await p.locator('.timeline-overall [role=progressbar]').getAttribute('aria-valuenow'),'50')
    assert.match(await p.locator('.timeline-task-stats').innerText(),/61m|1h/)
    await p.getByLabel('下一棵任务树',{exact:true}).click()
    await p.getByText('Other task',{exact:true}).waitFor()
    assert.equal(await q.locator('.timeline-task').count(),2)
    await p.getByLabel('上一棵任务树',{exact:true}).click()
    await p.locator('.timeline-disclosure').click()
    assert.equal(await p.locator('.timeline-task').count(),1)
    await p.locator('.timeline-disclosure').click()
    await p.getByText('Review',{exact:true}).click()
    await p.getByText('Discussion',{exact:true}).waitFor()
    assert.equal(await p.locator('article img,article script,article a,article textarea,.timeline-detail-actions').count(),0)
    await p.locator('.timeline-task-history summary').click()
    await p.getByText('Older note',{exact:true}).waitFor()
    await p.getByRole('button',{name:'返回'}).click()
    assert.equal(await p.locator('.timeline-tabs .timeline-tab-count').innerText(),'2')
    await p.locator('[data-tab=timeline]').click()
    const height=()=>p.locator('.timeline-canvas').evaluate(el=>el.offsetHeight)
    const before=await height()
    await p.locator('.timeline-scroll').press('-')
    await p.waitForFunction(h=>document.querySelector('.timeline-canvas').offsetHeight!==h,before)
    await p.locator('.timeline-column-headers [data-level="1"]').click()
    const parent=p.locator('.timeline-block[data-level="1"]')
    await parent.click()
    if(!await p.locator('.timeline-summary').count()) await parent.click()
    await p.getByText('Parent summary',{exact:true}).waitFor()
    await p.locator('.timeline-report-children summary').click()
    await p.locator('.timeline-report-link').click()
    await p.getByText('Child summary',{exact:true}).waitFor()
    f.a.timeline=sample('Updated tree')
    f.change(f.a)
    await q.getByText('Updated tree',{exact:true}).waitFor({state:'attached'})
    assert.equal(await p.locator('.timeline-summary').count(),1)
    for(const res of f.live) res.destroy()
    await p.getByText(/重连/).waitFor()
    await p.getByText('Child summary',{exact:true}).waitFor()
    await f.manage('stop')
    await p.getByText(/已停止/).waitFor()
    await q.getByText(/Sharing stopped/).waitFor()
    assert.equal(await p.locator('.dsh-timeline').count(),0)
    for(const page of [p,q]) assert.equal(await page.evaluate(()=>window.unsafeControls),false)
    await p.reload({waitUntil:'domcontentloaded'})
    await p.getByText(/链接无效/).waitFor()
    assert.ok(requests.every(v=>v.startsWith(f.url+'/timeline-view')&&!v.includes(key)))
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})
