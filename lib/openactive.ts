import {localDay,type CityItem,type FeedSource} from "./discovery.ts";
import {pointInBoundary} from "./city-services.ts";
import type {FeatureCollection} from "./map.ts";

const ENDPOINT="https://www.goodgym.org/api/openactive/events";
type RpdeItem={id:string|number;state:string;modified:number;data?:Record<string,any>};
type RpdePage={items:RpdeItem[];next:string;license?:string};
const plain=(v:unknown)=>String(v||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g," ").trim();
function approvedUrl(value:unknown):string|null{try{const u=new URL(String(value));return u.protocol==="https:"&&u.origin==="https://www.goodgym.org"&&u.pathname==="/api/openactive/events"?u.href:null;}catch{return null;}}
function eventUrl(value:unknown):string|null{try{const u=new URL(String(value));if(u.protocol!=="https:"||u.origin!=="https://www.goodgym.org"||!u.pathname.startsWith("/v3/sessions/"))return null;u.search="";u.hash="";return u.href;}catch{return null;}}

/** Complete a bounded RPDE walk. An incomplete walk never replaces checked records. */
export async function collectGoodGym(get:(url:string)=>Promise<unknown>):Promise<RpdeItem[]>{
 let url=ENDPOINT;const seen=new Set<string>(),records=new Map<string,RpdeItem>();
 for(let page=0;page<6;page++){
  if(seen.has(url))throw new Error("OpenActive cursor repeated before completion");seen.add(url);
  const body=await get(url) as RpdePage;
  if(!body||!Array.isArray(body.items)||body.items.length>500||body.items.some(i=>!i||!["updated","deleted"].includes(i.state)||!["string","number"].includes(typeof i.id)||!Number.isFinite(i.modified)))throw new Error("Invalid OpenActive page");
  for(const item of body.items){const key=String(item.id),old=records.get(key);if(!old||item.modified>=old.modified)records.set(key,item);}
  if(body.items.length===0)return [...records.values()].filter(i=>i.state==="updated");
  const next=approvedUrl(body.next);if(!next)throw new Error("Invalid OpenActive cursor");url=next;
 }
 throw new Error("OpenActive feed exceeded bounded page walk");
}

export function normalizeGoodGym(records:RpdeItem[],source:FeedSource,previous:CityItem[],boundary:FeatureCollection,checkedAt:string):CityItem[]{
 const now=new Date(checkedAt),today=localDay(now),last=localDay(new Date(now.getTime()+60*86400000));
 return records.flatMap(record=>{
  const d=record.data;if(record.state!=="updated"||!d||!String(d["@type"]||d.type).includes("Event")||/cancelled|canceled|postponed/i.test(String(d.eventStatus||"")))return [];
  const start=String(d.startDate||""),end=String(d.endDate||""),at=Date.parse(start),until=Date.parse(end),url=eventUrl(d.url||d.id||d["@id"]),location=d.location,coordinates=[location?.geo?.longitude,location?.geo?.latitude];
  if(!Number.isFinite(at)||!url||coordinates.some(v=>typeof v!=="number"||!Number.isFinite(v))||!boundary.features.some(f=>pointInBoundary(coordinates,f.geometry)))return [];
  if(localDay(start)>last||localDay(Number.isFinite(until)&&until>at?end:start)<today)return [];
  const id=`${source.id}:${record.id}`,old=previous.find(i=>i.id===id),modified=new Date(record.modified*1000).toISOString(),unchanged=Date.parse(String(old?.sourceModifiedAt))===record.modified*1000&&old?.startsAt===start;
  if(unchanged)return [{...old!,checkedAt}];
  const title=plain(d.name).slice(0,180),venue=plain(location.name).slice(0,180);if(!title||!venue)return [];
  const offer=(Array.isArray(d.offers)?d.offers:[d.offers]).find(o=>o&&o.priceCurrency==="GBP"&&o.price!==null&&o.price!==undefined&&o.price!==""&&Number.isFinite(Number(o.price))&&Number(o.price)>=0);
  const stated=Number(offer?.price),description=String(d.description||d["beta:formattedDescription"]||""),conflict=stated===0&&/£\s*[1-9]\d*(?:\.\d{1,2})?/.test(description);
  let price=offer&&!conflict?stated:null,isFree=price===null?null:price===0,endsAt=Number.isFinite(until)&&until>at?end:null;
  let priceLabel=price===null?"Check price and signup":isFree?"Free signup":`£${price.toFixed(2)}`;
  // Reviewed correction applies only to this occurrence while its explicit meal price remains stated.
  if(String(record.id)==="131102"&&start==="2026-12-15T18:15:00Z"){
   endsAt=null;if(/£\s*16\.95/.test(description)){price=16.95;isFree=false;priceLabel="£16.95 meal; choir allocation arrangements apply";}
  }
  const minAge=Number(d.ageRange?.minValue),age=Number.isFinite(minAge)?minAge:null,social=/party|social/i.test(String(d.programme?.name||""));
  return [{id,kind:"activity",title,summary:social?"GoodGym group social. Check the organiser’s booking and attendance details.":"GoodGym volunteering session. Sign up with the organiser for task and meeting instructions.",sourceName:"GoodGym",sourceId:source.id,sourceUrl:url,checkedAt,startsAt:start,endsAt,locationName:venue,geometry:{type:"Point",coordinates:coordinates as [number,number]},locationSourceUrl:ENDPOINT,locationNote:"Organiser-published venue point from the GoodGym OpenActive feed.",tags:["activity","community",social?"social":"volunteering"],isFree,price,priceCurrency:price===null?null:"GBP",priceLabel,bookingRequired:true,...(age!==null?{audience:`Ages ${age}+ · GoodGym signup required`}:{}),licence:source.licence,attribution:"GoodGym — CC BY 4.0; factual metadata shortened and adapted.",sourceRecordId:record.id,sourceModifiedAt:modified} as CityItem];
 });
}
