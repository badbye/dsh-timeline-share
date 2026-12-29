import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import * as dom from 'react-dom'
import {Panel} from '../work/upstream/client/Panel.tsx'
import {zh} from '../work/compiled/client/locales.ts'

// Native Panel and Timeline views, stubbed side effects and synthetic session shell.
const initial=()=>({tree:null,collapsed:{},zoom:null,level:null,scrollMs:0,scrollLeft:0,anchor:null,
  tab:'tasks',historyOpen:false,details:{tasks:[],timeline:[]},drafts:{}})
const select=data=>fn=>fn(data)
function Content({sessionId,useTabInfo}){
  const [state,set]=useState(initial)
  const actions=React.useMemo(()=>({
    update:patch=>set(s=>({...s,...patch})),
    toggle:(tree,id)=>set(s=>{
      const ids=s.collapsed[tree]??[]
      return {...s,collapsed:{...s.collapsed,[tree]:ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]}}
    })
  }),[])
  return <Panel {...{sessionId,useTabInfo,actions}} useStore={select(state)} useProjection={()=>window.sample}
    useClock={select(Date.now())} useLocale={select({active:'zh-CN'})} useSettings={select({})}
    useSelection={select(null)} useSession={select({running:true})}
    t={(k,args={})=>(zh[k]??k).replace(/\{(\w+)\}/g,(_,k)=>args[k]??'')}/>
}
window.__ModuleLoader__={load(def){
  let current='session-A',menu,ctrl=new AbortController(),loaded=true,active=true,native=false
  const slots=new Map(),cleanup=[],watchers=new Set(),subs=new Set()
  const plugin=def.factory(name=>({react:React,'react-dom':dom})[name])
  const mounted={getSnapshot:()=>current,subscribe(fn){watchers.add(fn);return ()=>watchers.delete(fn)}}
  const connection={rpc:{call:(channel,action,payload,signal)=>{
    signal.throwIfAborted()
    signal.addEventListener('abort',()=>{window.aborts++},{once:true})
    const response=window.testRpc(channel,action,payload)
    if(window.pause){
      window.pause=false
      return new Promise(resolve=>{window.resume=()=>resolve(response)})
    }
    return response
  }},state:{getSnapshot:()=>'connected',subscribe(fn){subs.add(fn);return ()=>subs.delete(fn)}}}
  let dict
  const t=k=>dict[k]
  const ctx={
    connection,sidebarRight:{mounted},get:key=>ctx[key],
    locale:{register(ns,labels){dict=labels.zh;return ()=>{}},bind:()=>t},
    effect(fn){cleanup.push(fn())},
    contextMenus:{register(options){if(options.target!=='tab')throw Error('bad menu');menu=options;return ()=>{menu=null}}},
    slots:{spec:()=>({kind:"keyed",scope:"session",inject:{hooks:{tabInfo:()=>useTabInfo}}}),entries:()=>[],inject(name,fn){return fn()},register(opts,component){
      if(opts.name==='sidebar.right.pane.tab.title'){
        if(opts.key!=='@deepseek-ai/dsh-timeline'||!(opts.priority>0))throw Error('title conflict')
      }else if(opts.name!=='shell.overlay') throw Error('unexpected slot '+opts.name)
      slots.set(opts.name,{...opts,component})
      return ()=>slots.delete(opts.name)
    }}
  }
  plugin.apply(ctx)
  window.aborts=0
  window.reconnect=()=>subs.forEach(fn=>fn())
  const root=createRoot(document.body.appendChild(document.createElement('div')))
  const tab=()=>({id:'tl',kind:'timeline',title:'时间线',signal:ctrl.signal,visible:true})
  const useTabInfo=()=>({tab:tab(),sidebar:{expanded:true}})
  function render(){
    const title=slots.get('sidebar.right.pane.tab.title'),Title=title?.component
    const Manager=slots.get('shell.overlay')?.component
    dom.flushSync(()=>root.render(<>
      <div data-sidebar-right-session={current} style={{width:460}}>
        <section data-dockkit-content={active?'tl':'other'}>
          <span data-sidebar-right-tab="tl" data-sidebar-right-occurrence="7">
            {loaded&&!native?<Title {...title.inject(current)} useTabInfo={useTabInfo} sessionId={current}/>:native?'Future title':tab().title}
          </span>
          <div data-sidebar-right-tab="tl" data-sidebar-right-occurrence="7" style={{height:650}} hidden={!active}>
            <Content key={current} sessionId={current} useTabInfo={useTabInfo}/>
          </div>
        </section>
      </div>
      <div data-shell-overlay="" style={{pointerEvents:'none'}}>{loaded&&<Manager t={t}/>}</div>
    </>))
  }
  window.openSession=id=>{current=id;ctrl=new AbortController();watchers.forEach(fn=>fn());render()}
  window.selectTab=value=>{active=value;render()}
  window.preferNative=value=>{native=value;render()}
  window.closeTab=()=>ctrl.abort()
  window.items=(kind='timeline',id=current)=>menu?.resolve({sessionId:id,tab:{...tab(),kind}})??[]
  window.unload=()=>{loaded=false;render();cleanup.reverse().forEach(fn=>fn());return [watchers.size,subs.size,slots.size,!!menu]}
  const mode=new URLSearchParams(location.search).get('clipboard')
  if(mode!=='native') Object.defineProperty(navigator,'clipboard',{value:mode==='missing'?undefined:{writeText(value){if(window.rejectCopy)throw Error();window.copied=value}}})
  render()
}}
await import('../../client.js')
