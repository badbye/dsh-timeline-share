const fs=require('node:fs')
const {resolve,sep}=require('node:path')
if(!process.env.DSH_TIMELINE_DIR) throw Error('Set DSH_TIMELINE_DIR to the installed @deepseek-ai/dsh-timeline directory')
const src=resolve(process.env.DSH_TIMELINE_DIR)+sep
const read=name=>fs.readFileSync(src+name,'utf8')
const pkg=JSON.parse(read('package.json'))
if(pkg.name!=='@deepseek-ai/dsh-timeline'||pkg.license!=='MIT'||pkg.version!=='0.4.0-rc.1') throw Error('Review Timeline source changes before rebuilding')
fs.mkdirSync('work/upstream/client',{recursive:true})
for(const name of ['policy.ts','periods.ts','tasks.ts',...[
  'Panel.tsx','TaskTree.tsx','Schedule.tsx','Details.tsx','ReportDetails.tsx','DetailHeader.tsx',
  'Progress.tsx','TaskHistory.tsx','TimeScale.ts','Annotations.tsx','status.ts','locales.ts','timeline.css'
].map(n=>'client/'+n)]) fs.writeFileSync('work/upstream/'+name,read('src/'+name))
fs.writeFileSync('work/upstream/LICENSE',read('LICENSE'))
