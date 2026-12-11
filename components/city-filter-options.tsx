"use client";
import {useEffect,useRef,useState} from "react";
import {Check} from "lucide-react";
import InterestIcon from "./city-icons";
import {iconColours,type IconKind,type MapIconKind} from "../lib/map-icons";
import type {MapFilter,ServiceFilter} from "../lib/map-filters";
type Choice={label:string;shortLabel:string;icon:MapIconKind;interest?:IconKind;service?:ServiceFilter;home?:boolean};
const groups:{title:string;choices:Choice[]}[]=[
  {title:"What's on",choices:[{label:"For you · find things near me",shortLabel:"For you",icon:"place",home:true},{label:"Events",shortLabel:"Events",icon:"event",interest:"event"},{label:"Activities",shortLabel:"Activities",icon:"activity",interest:"activity"},{label:"Meetups & hobbies",shortLabel:"Meetups",icon:"meetup",service:"community"},{label:"Local news",shortLabel:"News",icon:"news",interest:"news"}]},
  {title:"Getting around",choices:[{label:"Bus routes",shortLabel:"Buses",icon:"bus",service:"bus"},{label:"Train times",shortLabel:"Trains",icon:"train",service:"rail"},{label:"Roadworks & travel alerts",shortLabel:"Travel & works",icon:"alert",service:"roads"},{label:"Cycle lanes",shortLabel:"Cycle lanes",icon:"cycle",service:"cycle"}]},
  {title:"Outdoors & work",choices:[{label:"Beach & swim conditions",shortLabel:"Swim",icon:"swim",service:"coast"},{label:"Parks",shortLabel:"Parks",icon:"nature",interest:"nature"},{label:"Co-working",shortLabel:"Co-working",icon:"cowork",service:"cowork"}]},
  {title:"Council",choices:[{label:"Projects & approved sites",shortLabel:"Projects",icon:"project",interest:"project"}]}
];
export default function CityFilterOptions({active,onInterest,onService,onReset,onForYou,locating=false,variant="drawer"}:{active:MapFilter;onInterest:(kind:IconKind)=>void;onService:(kind:ServiceFilter)=>void;onReset:()=>void;onForYou?:()=>void;locating?:boolean;variant?:"drawer"|"legend"}){
  const rail=useRef<HTMLDivElement>(null),[edges,setEdges]=useState({before:false,after:true});
  useEffect(()=>{
    if(variant!=="legend"||!rail.current)return;const element=rail.current;
    const update=()=>setEdges({before:element.scrollLeft>4,after:element.scrollLeft+element.clientWidth<element.scrollWidth-4});
    const wheel=(event:WheelEvent)=>{if(event.ctrlKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY)||element.scrollWidth<=element.clientWidth)return;const before=element.scrollLeft;element.scrollLeft+=event.deltaY;if(element.scrollLeft!==before)event.preventDefault();};
    update();element.addEventListener("scroll",update,{passive:true});element.addEventListener("wheel",wheel,{passive:false});const observer=new ResizeObserver(update);observer.observe(element);
    return()=>{element.removeEventListener("scroll",update);element.removeEventListener("wheel",wheel);observer.disconnect();};
  },[variant]);
  useEffect(()=>{if(variant!=="legend")return;rail.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({block:"nearest",inline:"nearest",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});},[active.type,active.type==="interest"||active.type==="service"||active.type==="layer"?active.id:"",variant]);
  const isSelected=(choice:Choice)=>choice.home?active.type==="all":choice.interest?active.type==="interest"&&active.id===choice.interest:active.type==="service"&&active.id===choice.service;
  function choose(choice:Choice){if(choice.home)(onForYou||onReset)();else if(choice.interest)onInterest(choice.interest);else if(choice.service)onService(choice.service);}
  if(variant==="legend")return <nav className={`cm-floating-legend ${edges.before?"can-scroll-back":""} ${edges.after?"can-scroll-more":""}`} aria-label="Map categories"><div className="cm-legend-options" ref={rail}>{groups.flatMap(group=>group.choices.map(choice=><button key={choice.label} type="button" className={isSelected(choice)?"selected":""} aria-pressed={isSelected(choice)} aria-label={choice.label} aria-busy={choice.home&&locating||undefined} title={`${group.title} · ${choice.label}`} onClick={()=>choose(choice)}><span className="cm-legend-icon" style={{color:iconColours[choice.icon]}}><InterestIcon kind={choice.icon} size={18}/></span><span>{choice.shortLabel}</span>{isSelected(choice)&&<Check size={13} className="cm-legend-check"/>}</button>))}</div><span className="cm-legend-scroll-hint" aria-hidden="true">Scroll for more categories</span></nav>;
  return <div className="cm-filter-groups">{groups.map(group=><section key={group.title}><h3>{group.title}</h3><div className="cm-interest-grid">{group.choices.map(choice=><button key={choice.label} className={isSelected(choice)?"selected":""} aria-pressed={isSelected(choice)} onClick={()=>choose(choice)}><InterestIcon kind={choice.icon} size={22}/><span>{choice.label}</span>{isSelected(choice)&&<Check size={15}/>}</button>)}</div></section>)}</div>;
}
