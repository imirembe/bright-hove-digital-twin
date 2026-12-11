import {dateWindow,localDay,type CityItem,type TimeChoice} from "./discovery.ts";
import type {RoadworksSnapshot} from "./roadworks.ts";
export type RoadWindow={items:CityItem[];fallback:boolean;kind:"today"|"next"|"saved"|"selected"|"unavailable";label:string;note:string;nextStart:string|null};
export function selectRoadworksWindow(snapshot:RoadworksSnapshot,choice:TimeChoice,now=new Date(),date?:string,restriction="all"):RoadWindow{
 const age=now.getTime()-Date.parse(snapshot.dataAsOf),fresh=snapshot.sourceFresh&&age>=-60000&&age<=30*60000;
 const today=localDay(now),[from,to]=dateWindow(choice,now,date),pool=[...new Map([...snapshot.items,...snapshot.active,...snapshot.planned,...snapshot.stale].filter(i=>i.roadworksState!=="completion-unknown"&&(restriction==="all"||i.trafficCategory===restriction)).map(i=>[i.id,i])).values()].sort((a,b)=>String(a.startsAt).localeCompare(String(b.startsAt))||a.title.localeCompare(b.title));
 const covers=(i:CityItem,a:string,b:string)=>!!i.startsAt&&!!i.endsAt&&String(i.startsAt).slice(0,10)<=b&&String(i.endsAt).slice(0,10)>=a;
 const selected=pool.filter(i=>covers(i,from,to)&&(fresh||i.roadworksState==="planned"));
 if(selected.length)return{items:selected.map(i=>({...i,sourceFresh:fresh})),fallback:false,kind:choice==="today"?"today":"selected",label:choice==="today"?"Recorded & scheduled today":"Scheduled works",note:fresh?"":"Plans from the last checked source",nextStart:null};
 if(choice==="today"||choice==="tonight"){
  const future=pool.filter(i=>i.roadworksState==="planned"&&String(i.startsAt).slice(0,10)>today),first=future[0]?.startsAt||null;
  if(first){const end=new Date(Date.parse(String(first).slice(0,10)+"T12:00:00Z")+6*86400000).toISOString().slice(0,10),items=future.filter(i=>String(i.startsAt).slice(0,10)<=end).slice(0,18);return{items:items.map(i=>({...i,sourceFresh:fresh})),fallback:true,kind:"next",label:`Next scheduled · ${shortDay(String(first))}`,note:fresh?"No current matches; showing the next plans in the checked feed.":"Scheduled plans · source delayed",nextStart:String(first)};}
  const saved=pool.filter(i=>covers(i,today,today)&&i.roadworksState==="active").map(i=>({...i,status:"Last reported ongoing",activeAtCheck:false,sourceFresh:false}));
  if(saved.length)return{items:saved,fallback:true,kind:"saved",label:"Last reported works",note:"Current status unconfirmed · check the council map",nextStart:null};
 }
 return{items:[],fallback:false,kind:"unavailable",label:"Check roadwork plans",note:"No matching records in the connected feed",nextStart:null};
}
function shortDay(value:string){return new Date(value.slice(0,10)+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"Europe/London"});}
