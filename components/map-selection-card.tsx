"use client";
import {useEffect,useRef,useState,type PointerEvent,type ReactNode} from "react";
import {Bookmark,ChevronDown,ChevronUp,Clock3,Flag,MapPin,Navigation,Wind,X} from "lucide-react";
import {createFrameTask} from "../lib/layout-observer";
import SourceImageMedia from "./source-image";
import {sheetAfterGesture,selectionSwipeOffset,type SelectionSheetState} from "../lib/mobile-map";
import {bearingLabel} from "../lib/city-selection";
import type {CityItem} from "../lib/discovery";
import type {SwimBeach} from "../lib/swim";

export function SelectionPeek({item,timeLabel,beach}:{item:CityItem;timeLabel:string;beach?:SwimBeach}){
 return <div className="cm-selection-peek"><div className="cm-peek-copy"><h2>{item.title}</h2>{item.serviceType==="bus"?<><p className="cm-peek-primary"><Navigation size={16}/><span>Towards <strong>{String(item.destination||item.locationName||"Destination not reported").replaceAll("_"," ")}</strong></span>{bearingLabel(item.bearing)&&<b className="cm-peek-direction">{bearingLabel(item.bearing)}</b>}</p><p className="cm-peek-secondary"><Clock3 size={14}/><span>{timeLabel}</span></p></>:beach?<><p className={`cm-peek-primary ${beach.advice==="warning"?"warning":""}`}><Flag size={16}/><span>{beach.advice==="warning"?"Bathing warning":"Check local beach flags"}</span></p><p className="cm-peek-secondary"><Wind size={15}/><span>{beach.weather.windSpeedMph===null?"Wind unavailable":`Wind ${Math.round(beach.weather.windSpeedMph)} mph · forecast`}</span><span>{beach.waterQuality.status==="out-of-season"?"Quality: out of season":"Current advice in details"}</span></p></>:<><p className="cm-peek-primary"><Clock3 size={15}/><span>{timeLabel}</span>{item.isFree===true&&<b className="cm-peek-free">Free</b>}</p><p className="cm-peek-secondary"><MapPin size={14}/><span>{item.locationName}</span>{typeof item.distanceLabel==="string"&&<b className="cm-near-distance" title="Straight-line distance from your selected location">{item.distanceLabel}</b>}</p></>}</div><SourceImageMedia item={item} compact/></div>;
}

export default function MapSelectionCard({category,preview,children,saved,onSave,onClose,onInset,onNavigate,selectionId}:{category:ReactNode;preview:ReactNode;children:ReactNode;saved:boolean;onSave?:()=>void;onClose:()=>void;onInset:(inset:number)=>void;onNavigate?:(offset:-1|1)=>void;selectionId?:string}){
 const [state,setState]=useState<SelectionSheetState>("peek"),card=useRef<HTMLElement>(null),expandButton=useRef<HTMLButtonElement>(null),gesture=useRef<{x:number;y:number;id:number;handle:boolean}|null>(null),suppressClick=useRef(false);
 const expanded=state==="expanded";
 useEffect(()=>{
  const element=card.current;if(!element)return;const media=window.matchMedia("(max-width: 760px)");
  let lastInset=-1;const frame=createFrameTask(()=>{const inset=media.matches?Math.ceil(element.getBoundingClientRect().height+(parseFloat(getComputedStyle(element).bottom)||0)):0;if(inset!==lastInset){lastInset=inset;onInset(inset);}});
  const observer=new ResizeObserver(frame.schedule);observer.observe(element);media.addEventListener("change",frame.schedule);frame.schedule();
  return()=>{observer.disconnect();frame.cancel();media.removeEventListener("change",frame.schedule);onInset(0);};
 },[onInset]);
 useEffect(()=>{gesture.current=null;const scroller=card.current?.querySelector<HTMLElement>(".cm-detail-scroll");if(scroller)scroller.scrollTop=0;card.current?.querySelector(".cm-more-details")?.removeAttribute("open");},[selectionId]);
 function begin(event:PointerEvent<HTMLElement>){
  suppressClick.current=false;if(event.isPrimary===false){gesture.current=null;return;}
  const target=event.target as HTMLElement;if(!window.matchMedia("(max-width: 760px)").matches||event.button!==0||target.closest("button,input,select,textarea,summary,[contenteditable=true],[data-no-swipe]"))return;
  const handle=!!target.closest(".cm-detail-heading,.cm-detail-grip");gesture.current={x:event.clientX,y:event.clientY,id:event.pointerId,handle};if(handle)event.currentTarget.setPointerCapture(event.pointerId);
 }
 function drag(event:PointerEvent<HTMLElement>){const start=gesture.current;if(!start||start.id!==event.pointerId||!onNavigate)return;const dx=event.clientX-start.x,dy=event.clientY-start.y;if(Math.abs(dx)>15&&Math.abs(dx)>Math.abs(dy)*1.4){event.currentTarget.setPointerCapture(event.pointerId);if(event.cancelable)event.preventDefault();}}
 function finish(event:PointerEvent<HTMLElement>){
  const start=gesture.current;gesture.current=null;if(!start||start.id!==event.pointerId)return;
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  const dx=event.clientX-start.x,dy=event.clientY-start.y,offset=selectionSwipeOffset(dx,dy);
  if(offset&&onNavigate){suppressClick.current=true;onNavigate(offset);return;}
  if(start.handle)setState(old=>sheetAfterGesture(old,dx,dy));
 }
 return <aside ref={card} className={`cm-detail cm-selection-card ${expanded?"is-expanded":"is-peek"}`} aria-label="Selected result" aria-describedby={onNavigate?"selected-result-swipe":undefined} aria-keyshortcuts={onNavigate?"ArrowLeft ArrowRight":undefined} tabIndex={onNavigate?0:undefined} onPointerDown={begin} onPointerMove={drag} onPointerUp={finish} onPointerCancel={()=>{gesture.current=null;}} onClickCapture={event=>{if(suppressClick.current){suppressClick.current=false;event.preventDefault();event.stopPropagation();}}} onKeyDown={event=>{if(onNavigate&&["ArrowLeft","ArrowRight"].includes(event.key)&&!(event.target as HTMLElement).closest("input,select,textarea,summary")){event.preventDefault();event.stopPropagation();onNavigate(event.key==="ArrowLeft"?-1:1);}else if(event.key==="Escape"){event.stopPropagation();if(expanded&&window.matchMedia("(max-width: 760px)").matches){setState("peek");expandButton.current?.focus();}else onClose();}}}>
  {onNavigate&&<span className="sr-only" id="selected-result-swipe">Swipe left for the next result or right for the previous result. You can also use the left and right arrow keys.</span>}
  <div className="cm-detail-grip" aria-hidden="true"><span/></div>
  <div className="cm-detail-heading">{category}<div className="cm-detail-actions"><button ref={expandButton} className="cm-detail-expand" aria-label={expanded?"Collapse details":"Expand details"} aria-expanded={expanded} aria-controls="selected-result-detail" title={expanded?"Show compact card":"Show full details"} onClick={()=>setState(expanded?"peek":"expanded")}>{expanded?<ChevronDown size={21}/>:<ChevronUp size={21}/>}</button>{onSave&&<button className="cm-detail-save" aria-label={saved?"Unsave this result":"Save this result"} aria-pressed={saved} title={saved?"Saved on this device":"Save on this device"} onClick={onSave}><Bookmark size={19} fill={saved?"currentColor":"none"}/></button>}<button aria-label="Close result" onClick={onClose}><X size={20}/></button></div></div>
  {preview}
  <div className="cm-detail-expanded" id="selected-result-detail">{children}</div>
 </aside>;
}
