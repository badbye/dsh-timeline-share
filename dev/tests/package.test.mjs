import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,lstatSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {display} from '../../display.js'
import {sample} from './fixture.mjs'

test('bundle exports, metadata, assets, native module provenance, no management client in viewer',()=>{
  const read=p=>readFileSync(p,'utf8')
  const pkg=JSON.parse(read('../package.json'))
  for(const f of pkg.files.filter(v=>!v.includes('*')))assert.ok(lstatSync('../'+f).isFile())
  for(const locale of ['zh','en','zh-CN']){
    const {meta}=JSON.parse(read('../locale/'+locale+'.json'))
    assert.ok(meta.title && meta.description)
  }
  assert.ok(lstatSync('../icon.svg').size<262144)
  for(const js of ['client','index','display','viewer'])execFileSync(process.execPath,['--check','../'+js+'.js'])
  assert.doesNotMatch(read('../client.js'),/conversation\.input|(?:window|document)\.(?:querySelector|addEventListener)|stopPropagation|preventDefault|innerHTML|fetch\(|location\.origin|x-timeline-owner/i)
  assert.doesNotMatch(read('../viewer.js'),/local-tls-|clipboard\.writeText|local-timeline-share|timeline-share\/manage|x-timeline-owner|__ModuleLoader__|timeline_tasks/)
  assert.doesNotMatch(read('../viewer.css'),/@import|url\(/)
  const inputs=JSON.parse(read('work/modules.json')).outputs['../viewer.js'].inputs
  for(const file of ['Panel','TaskTree','Details','TaskHistory','ReportDetails','Progress','Schedule','Annotations'])
    assert.ok(inputs['work/compiled/client/'+file+'.tsx'].bytesInOutput>0)
  assert.match(read('../NOTICE.txt'),/Magolor/)
})
test('free text and nested metadata are filtered in every display surface',()=>{
  const v=sample()
  v.trees[0].tasks[0].history[0].note='api_key=CANARY'
  v.reports[0].summary.progress=['https://user:CANARY@invalid.example','Authorization: Bearer CANARY']
  v.reports[1].policy='["CANARY"]'
  v.annotations[0].reply={text:'-----BEGIN PRIVATE KEY-----\nCANARY\n-----END PRIVATE KEY-----',raw:'CANARY'}
  v.annotations[0].control={action:'CANARY',outcome:{status:'CANARY'}}
  assert.doesNotMatch(JSON.stringify(display(v,'test')),/CANARY|hidden|internal-/)
})
