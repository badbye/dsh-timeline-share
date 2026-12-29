import {execFileSync} from 'node:child_process'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {build} from 'esbuild'
// Use regular package sources or read the Desktop ASAR through its Electron binary.
execFileSync(process.env.DSH_ELECTRON || process.execPath,['extract.cjs'],
  {env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}})
const native=name=>read('work/upstream/'+name,'utf8')
mkdirSync('work/compiled/client',{recursive:true})
// Fail on changed source anchors. Only adapt trusted, pinned Desktop code.
function adapt(name,edits=[]){
  let s=native(name)
  for(const [pattern,replacement=''] of edits){
    const next=s.replace(pattern,replacement)
    if(s===next) throw Error(name+' missing '+pattern)
    s=next
  }
  write('work/compiled/'+name,s)
}
adapt('policy.ts')
adapt('tasks.ts',[
  [/import \{ patchSchema.*\n/],
  [/export function patchTasks[\s\S]*?(?=export function prioritiesOf)/],
  [/export function prioritizedTasks[\s\S]*?(?=export function measureAll)/]
])
adapt('periods.ts',[
  [/import \{ z \}.*\n/],[/const periodPolicy = .*\n/],
  [/export function savedPeriod[\s\S]*?\n\}/,'export function savedPeriod(report) { return report.period }']
])
const client=(name,...edits)=>adapt('client/'+name,edits)
for(const file of ['TimeScale.ts','status.ts','locales.ts','Progress.tsx','TaskHistory.tsx','DetailHeader.tsx']) client(file)
client('Schedule.tsx',['configured[index] ?? (saved && savedPeriod(saved))','(saved && savedPeriod(saved)) ?? configured[index]'])
client('Annotations.tsx',[/import \{ newId \}.*\n/],[/import \{ emptyDraft \}.*\n/],
  [/export function useAnnotationDraft[\s\S]*?(?=const controlStatuses)/],
  [/\/\*\* Edit a discussion[\s\S]*/])
const removeActions=[
  [/import \{ AnnotationEditor.*\n/,"import { Annotations } from './Annotations.tsx'\n"],
  [/  const draft = useAnnotationDraft.*\n.*\n/],
  [/ +<footer className="timeline-detail-actions">[\s\S]*?<\/footer>/],
  [/^ *(?:requestTask|playback|setPriority|annotate|annotationDraft)(?:,|=\{.*\})\n/gm]
]
client('Details.tsx',...removeActions,[/import \{ TaskActions \}.*\n/],
  [/  const toggleNote =[\s\S]*?(?=  if \(tree === undefined \|\| task === undefined\)\n)/])
client('ReportDetails.tsx',...removeActions,[/  const toggleNote =[\s\S]*?(?=  return \(\n    <section)/])
client('TaskTree.tsx',
  [/import \{ (?:TaskActions|TreeTransfer).*\n/g],
  [/  const menuButton =[\s\S]*?(?=  const tree =)/],
  [/    setMenuOpen\(false\)\n/],
  [/  const closeMenu =[\s\S]*?(?=  const selectPrevious)/],
  [/  const selectMenuItem =[\s\S]*?(?=  const clearTree)/],
  [/  const startImport =.*\n/],
  [/        <div className="timeline-tree-actions">[\s\S]*?(?=      \{tree === undefined &&)/,'      </nav>\n'],
  [/              <p className="timeline-muted">\{t\('planHint'\)\}[\s\S]*?<\/Button>/],
  [/<TaskActions[\s\S]*?\n            >/,'<div className="timeline-overall">'],['</TaskActions>','</div>'],
  [/^  (sessionId|requestTask|playback|importTree|removeTree),\n/gm])
client('Panel.tsx',
  [/import \{ emptyDraft \}.*\n/],
  [/export interface PanelInjected[\s\S]*?(?=  const id = useId)/,
  'export function Panel({view,locale,now,running,state,actions,t,connection}){\n  const settings=undefined\n'],
  [/  const locale = useLocale.*\n/],
  [/  const view = useProjection[\s\S]*?(?=  const pages =)/],
  [/  const draftKey =.*\n/],
  [/  const removeTreeAndForget =[\s\S]*?(?=  const toggleHistory)/],
  [/      data-timeline-dock-open=.*\n/],
  ["{t('guide')}","{connection}"],
  [/              requestTask=\{requestTask\}[\s\S]*?(?=              t=\{t\})/,''],
  [/              sessionId=\{sessionId\}\n/],
  [/              requestTask=\{requestTask\}[\s\S]*?(?=              t=\{t\})/,'              running={running}\n'])
const out=await build({entryPoints:['src/viewer.jsx'],outfile:'../viewer.js',bundle:true,metafile:true,
  target:'es2023',minify:true,jsx:'automatic',legalComments:'none',
  define:{'process.env.NODE_ENV':'"production"'},
  alias:{'@deepseek-ai/dsh-client-ui-primitives/client':'./src/primitives.jsx'},
  plugins:[{name:'safe-prose',setup(b){
    b.onResolve({filter:/\/Markdown\.tsx$/},()=>({path:process.cwd()+'/src/primitives.jsx'}))
  }}]})
write('work/modules.json',JSON.stringify(out.metafile,null,2))
const css=native('client/timeline.css')
write('../viewer.css',css.slice(css.indexOf('.dsh-timeline{'))+'\n'+read('src/viewer.css','utf8'))
const names=['react','react-dom','scheduler','d3-time','d3-array','internmap']
write('../NOTICE.txt',['Adapted from @deepseek-ai/dsh-timeline 0.4.0-rc.1\n'+native('LICENSE'),
  ...names.map(n=>n+'\n'+read('node_modules/'+n+'/LICENSE','utf8'))].join('\n\n'))
