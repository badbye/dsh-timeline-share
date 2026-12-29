export * from '../src/primitives.jsx'
export const IconEllipsisOutlineRegular=()=><span>•••</span>
export const IconChevronDownOutlineRegular=()=>null,IconDownloadOutlineRegular=()=>null,
  IconPlusOutlineRegular=()=>null,IconTrashOutlineRegular=()=>null,IconListPenOutlineRegular=()=>null
export function Menu({anchor,open,items,onSelect}){
  return <>{anchor}{open&&<div role="menu">{items.map(item=>
    <button key={item.id} disabled={item.disabled} onClick={()=>onSelect(item.id)}>{item.label}</button>)}</div>}</>
}
