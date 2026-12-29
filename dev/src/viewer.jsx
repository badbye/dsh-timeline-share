import {createRoot} from 'react-dom/client'
import {useEffect,useState,useMemo} from 'react'
import {Panel} from '../work/compiled/client/Panel.tsx'
import {en,zh} from '../work/compiled/client/locales.ts'

const chinese=navigator.language.startsWith('zh')
const locale=chinese?'zh-CN':'en'
document.documentElement.lang=locale
const labels=chinese?{...zh,live:'实时更新 · 只读',wait:'正在连接…',retry:'连接中断，正在重连…',end:'分享已停止或链接无效'}:
  {...en,live:'Live · Read only',wait:'Connecting…',retry:'Connection lost. Reconnecting…',end:'Sharing stopped or link invalid'}
const t=(key,args={})=>(labels[key]??key).replace(/\{(\w+)\}/g,(_,k)=>args[k]??'')
document.title=t('title')
const initial=()=>({tree:null,collapsed:{},zoom:null,level:null,scrollMs:0,scrollLeft:0,anchor:null,
  tab:'tasks',historyOpen:false,details:{tasks:[],timeline:[]}})
function Viewer({token}){
  const [data,setData]=useState(null)
  const [status,setStatus]=useState('wait')
  const [state,setState]=useState(initial)
  const [now,setNow]=useState(Date.now)
  const actions=useMemo(()=>({
    update:patch=>setState(s=>({...s,...patch})),
    toggle:(tree,id)=>setState(s=>{
      const ids=s.collapsed[tree]??[]
      return {...s,collapsed:{...s.collapsed,[tree]:ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]}}
    })
  }),[])
  useEffect(()=>{
    const interval=setInterval(()=>setNow(Date.now()),15000)
    return ()=>clearInterval(interval)
  },[])
  useEffect(()=>{
    let closed=false,attempt=0,retry,watch,controller
    const end=()=>{setData(null);setStatus('end')}
    async function listen(){
      if(!/^[\w-]{43}$/.test(token)) return end()
      controller=new AbortController()
      const heartbeat=()=>{clearTimeout(watch);watch=setTimeout(()=>controller.abort(),40000)}
      heartbeat()
      try{
        const r=await fetch('/timeline-view/live',{credentials:'omit',cache:'no-store',redirect:'error',
          headers:{'X-Timeline-Link':token},signal:controller.signal})
        if(closed) return
        if([401,403,404,410].includes(r.status)) return end()
        if(!r.ok) throw Error()
        const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
        let pending=''
        while(!closed){
          const {value,done}=await reader.read()
          if(closed) return
          if(done) throw Error()
          heartbeat()
          const lines=(pending+value).split('\n')
          pending=lines.pop()
          for(const line of lines){
            const frame=JSON.parse(line)
            if(frame.end) return end()
            if(frame.view){
              setData(frame);setStatus('live');attempt=0
            }
          }
        }
      }catch{
        if(!closed){
          setData(null)
          setStatus('retry')
          retry=setTimeout(listen,Math.min(15000,750*2**attempt++))
        }
      }finally{ clearTimeout(watch);controller.abort() }
    }
    listen()
    return ()=>{closed=true;clearTimeout(watch);clearTimeout(retry);controller?.abort()}
  },[token])
  if(!data) return <div className="message" role="status">{t(status)}</div>
  return <Panel view={data.view} running={data.running} {...{state,actions,now,locale,t}} connection={t(status)}/>
}
const root=createRoot(document.getElementById('view'))
function render(){
  const token=location.hash.slice(1)
  root.render(<Viewer key={token} token={token}/>)
}
window.addEventListener('hashchange',render)
window.addEventListener('pagehide',()=>root.render(null))
window.addEventListener('pageshow',render)
render()
