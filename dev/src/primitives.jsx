import {cloneElement} from 'react'
export function Button({variant,size,children,...props}){
  return <button type="button" {...props}>{children}</button>
}
export function Tag({children,tone}){return <span className="badge" data-tone={tone}>{children}</span>}
export function Tooltip({label,children,disabled}){return cloneElement(children,{title:disabled?undefined:label})}
const icon=d=>({size=16})=><svg aria-hidden="true" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>
export const IconChevronRightOutlineRegular=icon('M7 4l6 6-6 6')
export const IconChevronLeftOutlineRegular=icon('M13 4l-6 6 6 6')
export const IconCheckOutlineRegular=icon('M3 10l5 5 9-10')
export const IconQuestionOutlineRegular=icon('M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M8 8a2 2 0 1 1 3 2l-1 1m0 3h.01')
export function Markdown({text}){return <p style={{whiteSpace:'pre-wrap'}}>{text}</p>}
