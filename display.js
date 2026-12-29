import {createHmac} from 'node:crypto'

// Never spread projection objects. Even opaque relationship keys are scoped to one share.
function text(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-\n]*PRIVATE KEY-----|$)/gi, '[…]')
    .replace(/\b(?:authorization|proxy-authorization|cookie|set-cookie)\s*:[^\r\n]*/gi, '[…]')
    .replace(/\b(?:bearer|basic)\s+\S+|\b(?:sk-|gh[pousr]_|github_pat_|glpat-|xox[bpars]-|AKIA|ASIA|eyJ|AIza|ya29\.|npm_|pypi-|hf_|SG\.|rk_live_|sk_live_|sk_test_|xapp-|dsh-desktop-session=)[a-z0-9._~-]{12,}/gi, '[…]')
    .replace(/(?:\b[\w.-]{0,64}(?:token|password|passwd|secret|api[_-]?key|signature|credential|private[_-]?key|access[_-]?key|authorization|cookie|session[_-]?id)|密码|密钥)["']?\s*[:=：]\s*(?:"[^"]*"|'[^']*'|[^\s&]+)/gi, '[…]')
    .replace(/(:\/\/)[^/\s@]+@/g,'$1[…]@').replace(/\/timeline-view#[\w-]+/g,'/timeline-view#[…]')
}
const num = value => Number.isFinite(value) ? value : 0
const choice = (v, allowed) => allowed.includes(v) ? v : null
const status = v => choice(v,['done','active','pending','blocked','paused','retired']) ?? 'pending'
function period(report) {
  try {
    const data = JSON.parse(report.policy)
    if (Array.isArray(data) && data.length <= 5 && data.length > report.level &&
        data.every(n=>Number.isFinite(n) && n>0 && n<=86400000))
      return data.slice(0,report.level+1).reduce((n,f)=>Math.round(n*f))
  } catch {}
}
export function display(view, key) {
  const id = (type, value) => value == null ? null :
    createHmac('sha256', key).update(type + ':' + value).digest('base64url').slice(0,22)
  const prose = item => ({
    title:text(item.title),description:text(item.description),note:text(item.note),
    details:text(item.details),status:status(item.status)
  })
  return {
    activeTreeId:id('tree',view.activeTreeId),
    trees:view.trees.map(tree=>({
      id:id('tree',tree.id), title:text(tree.title), createdAt:num(tree.createdAt),
      tasks:tree.tasks.map(task=>({
        ...prose(task), id:id('task',task.id),parent:id('task',task.parent),
        timeShare:num(task.timeShare),done:[num(task.done[0]),num(task.done[1])],
        priority:choice(task.priority,['P0','P1','P2','P3']),updatedAt:num(task.updatedAt),
        history:task.history.map(h=>({...prose(h),at:num(h.at),progress:num(h.progress),
          previousProgress:h.previousProgress==null?null:num(h.previousProgress),weight:num(h.weight)}))
      }))
    })),
    reports:view.reports.map(r=>({
      id:id('report',r.id),level:num(r.level),start:num(r.start),end:num(r.end),
      source:r.source==='no-activity'?'no-activity':'model',toolCount:num(r.toolCount),
      workMs:r.workMs==null?undefined:num(r.workMs),period:period(r),
      children:r.children.map(v=>id('report',v)),
      summary:{progress:r.summary.progress.map(text),uncertainties:r.summary.uncertainties.map(text),
        userActions:r.summary.userActions.map(text)}
    })),
    annotations:view.annotations.map(a=>({
      id:id('note',a.id), text:text(a.text),createdAt:num(a.createdAt),
      target:{kind:choice(a.target.kind,['task','tree','report']),tree:id('tree',a.target.tree),
        task:id('task',a.target.task),report:id('report',a.target.report)},
      reply:a.reply?{text:text(a.reply.text),createdAt:num(a.reply.createdAt)}:null,
      control:a.control?{delivery:a.control.delivery==='unknown'?'unknown':undefined,
        outcome:{status:choice(a.control.outcome?.status,['applied','completed','unavailable','answered','superseded'])}}:undefined
    }))
  }
}
