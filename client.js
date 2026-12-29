window.__ModuleLoader__.load({
  id:'@local/timeline-share',
  factory(require) {
    const {createElement:h,Fragment,useState,useEffect,useLayoutEffect,useRef,useSyncExternalStore}=require('react')
    const labels={
      zh:{
        short:'分享',on:'分享中',close:'关闭',select:'手动复制链接',manage:'管理时间线分享',
        share:'分享时间线',live:'时间线分享中',start:'开启分享',cancel:'取消',stop:'停止分享',copy:'复制链接',
        warn:'链接可转发。地址不变时，重启后原链接仍可用。地址变化请重新复制。任何持有链接的人都能免登录查看本会话现在和后续的任务、变更历史、报告及讨论。请先检查敏感内容。停止分享无法收回已读内容。',
        storage:'无法读写分享凭据，操作未确认。请检查凭据库并刷新状态。',
        copied:'已复制',manual:'复制失败，请手动复制',ended:'已停止，原链接已失效',fail:'分享服务连接失败，请刷新状态。',forbidden:'仅已认证的所有者可管理分享。',session:'此会话暂不可用，请重新打开会话。',projection:'无法读取本会话的时间线。',busy:'正在开启分享，请稍后刷新。',cancelled:'操作已取消，请刷新状态。',origin:'未取得有效的分享地址。',retry:'刷新状态',wait:'正在处理…'
      },
      en:{
        short:'Share',on:'Sharing',close:'Close',select:'Copy link manually',manage:'Manage timeline sharing',
        share:'Share timeline',live:'Timeline sharing is on',start:'Start sharing',cancel:'Cancel',stop:'Stop sharing',copy:'Copy link',
        warn:'Links can be forwarded and survive restarts at the same address. Copy again if the address changes. Anyone with the link can see this session’s current and future tasks, history, reports and discussions without signing in. Check for sensitive information first. Stopping cannot recall content already seen.',
        storage:'Could not confirm the change. Check credential storage and refresh the status.',
        copied:'Copied',manual:'Copy failed. Copy the link manually.',ended:'Sharing stopped. The old link has expired.',fail:'Could not reach the sharing service. Refresh the status.',forbidden:'Only an authenticated owner can manage sharing.',session:'Session unavailable. Reopen the conversation.',projection:'Timeline unavailable for this session.',busy:'Sharing is starting. Refresh shortly.',cancelled:'Request cancelled. Refresh the status.',origin:'No valid sharing address.',retry:'Refresh status',wait:'Working…'
      }
    }
    const {createPortal}=require('react-dom')
    const ns='localTimelineShare'
    const titleSlot='sidebar.right.pane.tab.title'
    const timeline='@deepseek-ai/dsh-timeline'
    const style=`
.local-tls-trigger,.local-tls-dialog button{box-sizing:border-box;cursor:pointer;font:inherit;line-height:1.45;color:var(--dsw-alias-link);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base);padding:6px 10px}
.local-tls-trigger{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;font-size:12px;margin-inline-start:auto;white-space:nowrap;min-height:30px}
.local-tls-trigger[data-live=true]{color:var(--dsw-alias-state-success-primary);border-color:currentColor}
.local-tls-trigger:hover,.local-tls-dialog button:hover{background:var(--dsw-alias-interactive-bg-hover)}
.local-tls-dialog{pointer-events:auto;box-sizing:border-box;width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:20px;margin:auto;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);box-shadow:var(--dsw-elevation-panel);font:inherit;line-height:1.6}
.local-tls-dialog::backdrop{background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent)}
.local-tls-dialog p{margin:10px 0;overflow-wrap:anywhere;font-size:13px;color:var(--dsw-alias-label-secondary)}
.local-tls-dialog footer{display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap;margin-block-start:16px;font-size:13px}
.local-tls-dialog input{box-sizing:border-box;font:inherit;width:100%;color:inherit;background:var(--dsw-alias-bg-layer-1);padding:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm)}
.local-tls-dialog button[data-stop]{color:var(--dsw-alias-state-error-primary)}
.local-tls-dialog button:disabled{cursor:wait;opacity:.6}
.local-tls-dialog button:focus-visible,.local-tls-trigger:focus-visible{outline:2px solid var(--dsw-alias-link);outline-offset:2px}
`
    // The title slot supplies identity. Only this adapter knows the 0.4.0 panel markup.
    // Never reach outside the selected DockKit section or assume the first Timeline is ours.
    function observeHeader(marker,sessionId,tab,report){
      const seat=marker?.closest('[data-sidebar-right-occurrence]')
      const section=seat?.closest('[data-dockkit-content]')
      const occurrence=seat?.dataset.sidebarRightOccurrence
      if(!section || !occurrence || seat.dataset.sidebarRightTab!==tab.id ||
         section.dataset.dockkitContent!==tab.id ||
         section.closest('[data-sidebar-right-session]')?.dataset.sidebarRightSession!==sessionId) return
      let target=null,closed=false
      // Keep the portal parent ours, even if a future renderer replaces all header children.
      const mount=marker.ownerDocument.createElement('div')
      mount.className='local-tls-mount'
      mount.style.display='contents'
      const release=()=>{mount.remove();report(null)}
      if(typeof ResizeObserver!=='function' || typeof MutationObserver!=='function') return
      const resize=new ResizeObserver(check)
      function check(){
        if(closed) return
        let next=null
        if(section.isConnected && !section.closest('[hidden],[aria-hidden=true],[inert]') &&
           seat.contains(marker) && seat.dataset.sidebarRightOccurrence===occurrence &&
           seat.dataset.sidebarRightTab===tab.id && section.dataset.dockkitContent===tab.id &&
           section.closest('[data-sidebar-right-session]')?.dataset.sidebarRightSession===sessionId && !tab.signal.aborted){
          const matches=[...section.querySelectorAll('.dsh-timeline > header.timeline-panel-header')].filter(el=>{
            const body=el.closest('[data-sidebar-right-occurrence]')
            return body?.dataset.sidebarRightOccurrence===occurrence &&
              body.dataset.sidebarRightTab===tab.id && el.closest('[data-dockkit-content]')===section
          })
          if(matches.length===1) next=matches[0]
        }
        if(target!==next){
          mount.remove()
          resize.disconnect()
          target=next
          if(target) resize.observe(target)
        }
        // Decline an unfamiliar layout, hidden panel or competing toolbar.
        if(!target || target.clientWidth<144 ||
           getComputedStyle(target).display!=='flex' || getComputedStyle(target).flexDirection!=='row' ||
           getComputedStyle(target).visibility!=='visible' ||
           target.matches('[hidden],[inert],[aria-hidden=true],[role=toolbar],[role=button],[tabindex]') ||
           !target.querySelector(':scope > span:only-of-type') ||
           [...target.children].some(el=>el!==mount && el.tagName!=='SPAN') ||
           target.querySelector(':scope > span:is([role=button],[role=toolbar],[tabindex]),:scope > span :is(button,[role=button],a,input,select,[role=toolbar],[tabindex])')){
          release()
          return
        }
        if(mount.parentNode!==target) target.appendChild(mount)
        report(mount,target.clientWidth<270)
      }
      const observer=new MutationObserver(records=>{
        if(records.some(r=>!target?.isConnected || r.target===seat ||
          r.target===target || target.contains(r.target) || r.target.contains(target))) check()
      })
      observer.observe(section,{subtree:true,childList:true,attributes:true,
        attributeFilter:['class','role','tabindex','data-sidebar-right-tab','aria-hidden','hidden','inert','data-sidebar-right-occurrence','data-dockkit-content']})
      function dispose(){
        if(closed) return
        closed=true
        observer.disconnect()
        resize.disconnect()
        tab.signal.removeEventListener('abort',dispose)
        release()
      }
      tab.signal.addEventListener('abort',dispose,{once:true})
      check()
      return dispose
    }

    function Title({useTabInfo,sessionId,register}){
      const {tab}=useTabInfo()
      const marker=useRef(null)
      useLayoutEffect(()=>{
        if(!tab.visible || tab.kind!=='timeline' || !tab.signal || tab.signal.aborted) return
        return observeHeader(marker.current,sessionId,tab,register(sessionId,tab.id))
      },[sessionId,tab.id,tab.signal,tab.visible,tab.kind,register])
      return h(Fragment,null,tab.title,h('span',{hidden:true,ref:marker,'aria-hidden':true}))
    }
    function Dialog({t,url,msg,busy,command,close}){
      const ref=useRef(null)
      const input=useRef(null)
      const [feedback,setFeedback]=useState('')
      useLayoutEffect(()=>{
        const dialog=ref.current
        dialog.showModal()
        return ()=>dialog.close()
      },[])
      async function copy(){
        const field=input.current
        if(!field || field.value!==url) return
        const doc=field.ownerDocument
        function select(){
          field.focus({preventScroll:true})
          field.select()
          field.setSelectionRange(0,url.length)
        }
        setFeedback('')
        select()
        try{
          const clipboard=doc.defaultView.navigator.clipboard
          if(clipboard?.writeText){
            await clipboard.writeText(url)
            setFeedback('copied')
            return
          }
        }catch{}
        if(input.current!==field || field.value!==url) return
        // LAN HTTP lacks Clipboard API. Keep the selection inside the modal.
        select()
        try{if(doc.execCommand('copy')){setFeedback('copied');return}}catch{}
        setFeedback('manual')
      }
      const button=(key,handler,opts)=>h('button',{type:'button',onClick:handler,disabled:busy,...opts},t(key))
      const failure=msg && msg!=='ended'
      return h('dialog',{ref,className:'local-tls-dialog','aria-label':t('manage'),onCancel:close},
        h('strong',null,t(url?'live':'share')),
        !url && !failure && !busy && msg!=='ended' && h('p',null,t('warn')),
        h('p',{role:'status'},busy?t('wait'):msg?t(msg):url&&feedback?t(feedback):null),
        url && h('input',{ref:input,readOnly:true,value:url,'aria-label':t('select'),onFocus:e=>e.target.select(),onClick:e=>e.currentTarget.select()}),
        h('footer',null,
          button(!url&&!msg?'cancel':'close',close,{disabled:false}),
          busy ? null : failure ? button('retry',()=>command('status')) :
          url ? h(Fragment,null,button('stop',()=>command('stop'),{'data-stop':true}),button('copy',copy)) :
          msg!=='ended' && button('start',()=>command('start'))))
    }
    function Share({id,t,connection,anchor,compact,dismiss}){
      const [url,setUrl]=useState(null)
      const [open,setOpen]=useState(!anchor)
      const [msg,setMsg]=useState('')
      const [busy,setBusy]=useState(true)
      const active=useRef(null)
      function unavailable(reason){setUrl(null);setMsg(reason)}
      async function command(action){
        if(active.current) return
        const abort=new AbortController()
        active.current=abort
        setBusy(true)
        setMsg('')
        const timer=setTimeout(()=>abort.abort(),20000)
        abort.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
        try{
          const result=await connection.rpc.call('/local-timeline-share',action,{sessionId:id},abort.signal)
          if(active.current!==abort) return
          if(!result.ok){
            const reason=result.error.code.split('/').at(-1)
            unavailable(['forbidden','session','projection','busy','cancelled','origin','storage'].includes(reason)?reason:'fail')
            return
          }
          const link=result.value.url
          if(link!==null){
            const parsed=new URL(link)
            if(!['http:','https:'].includes(parsed.protocol)||parsed.pathname!=='/timeline-view'||
              !/^#[a-zA-Z0-9_-]{43}$/.test(parsed.hash)) throw Error()
          }
          setUrl(link)
          if(action==='stop') setMsg('ended')
        }catch{if(active.current===abort) unavailable('fail')}
        finally{
          clearTimeout(timer)
          if(active.current===abort){active.current=null;setBusy(false)}
        }
      }
      useEffect(()=>{
        const unsubscribe=connection.state.subscribe(()=>{
          if(connection.state.getSnapshot()==='connected') void command('status')
        })
        void command('status')
        return ()=>{unsubscribe();active.current?.abort();active.current=null}
      },[id,connection])
      function close(){setOpen(false);if(!anchor) dismiss()}
      const unknown=msg && msg!=='ended'
      const label=t(unknown?'manage':url?'live':'share')
      return h(Fragment,null,anchor && createPortal(h('button',{
          type:'button',className:'local-tls-trigger','data-live':!!url,
          title:label,'aria-label':label,'aria-haspopup':'dialog','aria-expanded':open,
          onClick:()=>{setOpen(true);void command('status')}
        },
        h('svg',{width:15,height:15,viewBox:'0 0 20 20',stroke:'currentColor',fill:'none',strokeWidth:1.65,'aria-hidden':true},
          h('path',{d:'M7.1 8.6l5.7-3.2m-5.7 6l5.7 3.2'}),
          ...[[5,10],[15,4],[15,16]].map(([cx,cy])=>h('circle',{key:cy,cx,cy,r:2.5}))),
        !compact && t(unknown?'retry':url?'on':'short'),
        compact && url && h('span',{'aria-hidden':true},'●')),anchor),
        open && h(Dialog,{key:url??'inactive',t,url,msg,busy,command,close}))
    }
    return {
      inject:['slots','locale','connection','sidebarRight','contextMenus'],
      apply(ctx){
        const connection=ctx.get('connection')
        const mounted=ctx.get('sidebarRight').mounted
        ctx.effect(()=>ctx.locale.register(ns,labels),'timeline-share: labels')
        const t=ctx.locale.bind(ns)
        const listeners=new Set()
        const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
        let dead=false,serial=0
        let state={entries:[],pending:null,session:mounted.getSnapshot()}
        function update(patch){
          if(dead) return
          state={...state,...patch}
          for(const fn of listeners) fn()
        }
        const primary=(id,tabId)=>state.entries.some(e=>e.id===id && e.tabId===tabId && e.anchor.isConnected)
        const dismiss=()=>update({pending:null})
        function register(id,tabId){
          const key=++serial
          return (anchor,compact)=>{
            const old=state.entries.find(e=>e.key===key)
            if(dead || (!old && !anchor) || (old?.anchor===anchor && old.compact===compact)) return
            const entries=state.entries.filter(e=>e.key!==key)
            if(anchor) entries.push({key,anchor,compact,id,tabId})
            update({entries,pending:anchor && state.pending?.id===id ? null : state.pending})
          }
        }
        function Manager({t}){
          const {entries,pending,session}=useSyncExternalStore(subscribe,()=>state)
          return h(Fragment,null,h('style',null,style),
            ...entries.filter(e=>e.id===session).map(e=>h(Share,{...e,t,connection})),
            pending && pending.id===session && h(Share,{key:'menu-'+pending.id,id:pending.id,t,connection,dismiss}))
        }
        ctx.effect(()=>{
          const sync=()=>{
            const session=mounted.getSnapshot()
            if(session!==state.session) update({session,pending:null})
          }
          const off=mounted.subscribe(sync)
          sync()
          return ()=>{dead=true;off();listeners.clear();state={entries:[],pending:null}}
        },'timeline-share: session lifetime')
        ctx.effect(()=>ctx.slots.inject('shell.overlay',()=>ctx.slots.register({
          name:'shell.overlay',id:'local-timeline-share',locale:ns
        },Manager)),'timeline-share: controls')
        ctx.effect(()=>ctx.contextMenus.register({
          id:'local-timeline-share',target:'tab',order:90,
          resolve:({sessionId,tab})=>{
            const offered=()=>!dead && sessionId && sessionId===mounted.getSnapshot() &&
              tab.kind==='timeline' && !primary(sessionId,tab.id)
            return offered() ? [{id:'manage',label:t('manage'),run:()=>{
              if(offered()) update({pending:{id:sessionId}})
            }}] : []
          }
        }),'timeline-share: fallback')
        // A native title provider at default priority always wins. Preserve the plain fallback title.
        ctx.effect(()=>ctx.slots.inject(titleSlot,()=>{
          const spec=ctx.slots.spec?.(titleSlot)
          if(spec?.kind!=='keyed' || spec.scope!=='session' || typeof spec.inject?.hooks?.tabInfo!=='function' ||
             ctx.slots.entries(titleSlot).some(e=>e.options.key===timeline)) return ()=>{}
          return ctx.slots.register({
            name:titleSlot,key:timeline,priority:Number.MAX_SAFE_INTEGER,inject:()=>({register})
          },Title)
        }),'timeline-share: title anchor')
      }
    }
  }
})
