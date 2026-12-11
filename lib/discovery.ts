import type {MarkerAttention} from "./map-interest.ts";
import type {Geometry,MapFeature} from "./map";
import {iconColours,iconKinds,type MapIconKind,type IconKind} from "./map-icons.ts";
export type CityItem={id:string;kind:IconKind;title:string;summary:string;sourceName:string;sourceUrl:string;sourceId?:string;checkedAt:string;publishedAt?:string|null;startsAt?:string|null;endsAt?:string|null;datePrecision?:"time"|"day";locationName:string;geometry:Geometry|null;locationNote?:string;locationSourceUrl?:string;tags:string[];isFree?:boolean|null;priceLabel?:string;status?:string;licence?:string;attribution?:string;projectId?:string;layerId?:string;facts?:{label:string;value:string}[];[key:string]:unknown};
export type FeedSource={id:string;title:string;url:string;feedUrl?:string;feedType?:"ical"|"rss-events"|"tribe"|"openactive";rssUrl?:string;calendarUrl?:string;tags?:string[];seedUrls?:string[];licence:string;checkedAt:string;refreshMinutes?:number;coverage:string;sourceUpdatedAt?:string;autoRefreshAllowed?:boolean;rssUsage?:string;technicalStatus?:string};
export type DiscoveryData={checkedAt:string;sources:FeedSource[];items:CityItem[];coverage:string[];errors?:string[];mode?:"snapshot"|"refreshed"};
export type TimeChoice="today"|"tonight"|"weekend"|"week"|"all"|"date";
export const interestLabels:Record<IconKind,string>={news:"News",event:"Events",activity:"Activities",travel:"Travel",alert:"Alerts",project:"Council projects",nature:"Nature",place:"Places",heritage:"Heritage",food:"Food & drink",health:"Health",funding:"Funding"};
export const localDay=(value:string|Date):string=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(value));return `${parts.find(p=>p.type==="year")?.value}-${parts.find(p=>p.type==="month")?.value}-${parts.find(p=>p.type==="day")?.value}`;};
const addDays=(day:string,n:number)=>new Date(Date.parse(day+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const hour=(value:string)=>Number(new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"Europe/London"}).format(new Date(value)));
export function dateWindow(choice:TimeChoice,now=new Date(),date?:string):[string,string]{const today=localDay(now);if(choice==="all")return["0000-01-01","9999-12-31"];if(choice==="date")return[date||today,date||today];if(choice==="week")return[today,addDays(today,6)];if(choice==="weekend"){const dow=new Date(today+"T12:00:00Z").getUTCDay();const sat=addDays(today,dow===0?-1:dow===6?0:6-dow);return[sat,addDays(sat,1)];}return[today,today];}
export function matchesTime(item:CityItem,choice:TimeChoice,now=new Date(),date?:string):boolean{
  if(/cancelled|canceled/.test(item.status||""))return false;
  if(item.roadworksState==="completion-unknown")return choice==="all";
  if(["place","nature","heritage","food","health","funding"].includes(item.kind))return true;
  if(item.kind==="alert"){const age=now.getTime()-Date.parse(item.checkedAt);return choice==="all"||(age>=-60000&&age<=30*60000);}
  if(item.kind==="travel"&&item.activeAtCheck===true){
    if(choice==="all")return true;
    const age=now.getTime()-Date.parse(item.checkedAt);if(age< -60000||age>24*60*60000)return false;
    const [from,to]=dateWindow(choice,now,date),start=String(item.validFrom||item.startsAt||item.checkedAt),end=String(item.validThrough||item.endsAt||localDay(item.checkedAt));
    return localDay(start)<=to&&localDay(end)>=from;
  }
  const [from,to]=dateWindow(choice,now,date),start=item.kind==="news"||item.kind==="project"?(item.publishedAt||item.updatedAt as string|null):item.startsAt;
  if(!start||!Number.isFinite(Date.parse(start)))return false;
  const first=localDay(start),end=item.endsAt&&Number.isFinite(Date.parse(item.endsAt))?localDay(item.endsAt):first;
  if(first>to||end<from)return false;
  if(item.datePrecision==="day"&&Array.isArray(item.scheduleWeekdays)&&choice!=="all"){
    let day=first>from?first:from;const last=end<to?end:to;let open=false;
    for(let n=0;n<8&&day<=last;n++,day=addDays(day,1)){const weekday=new Date(day+"T12:00:00Z").getUTCDay();if(item.scheduleWeekdays.includes(weekday)&&!(Array.isArray(item.excludedDates)&&item.excludedDates.includes(day))){open=true;break;}}
    if(!open)return false;
  }
  if(choice==="tonight"&&(item.kind==="event"||item.kind==="activity")){if(item.datePrecision==="day"){const closing=typeof item.closingTime==="string"?/^(\d{1,2}):(\d{2})/.exec(item.closingTime):null;return !closing||Number(closing[1])*60+Number(closing[2])>17*60;}return hour(start)>=17||(!!item.endsAt&&localDay(item.endsAt)===from&&hour(item.endsAt)>=17)||end>from;}
  return true;
}
export type SearchIntent={text:string;time?:TimeChoice;freeOnly:boolean;kinds:IconKind[];service?:"bus"|"rail"|"coast"|"roads"|"community"|"cowork"|"cycle"};
export function parseSearch(query:string):SearchIntent{
  let text=query.toLowerCase().trim(),time:TimeChoice|undefined;
  for(const [phrase,value]of [["this weekend","weekend"],["tonight","tonight"],["today","today"],["this week","week"]] as [string,TimeChoice][]){if(new RegExp(`\\b${phrase}\\b`).test(text)){time=value;text=text.replace(new RegExp(`\\b${phrase}\\b`,"g")," ");break;}}
  const freeOnly=/\bfree\b/.test(text);text=text.replace(/\bfree\b/g," ");
  let service:SearchIntent["service"];
  for(const [pattern,value]of [[/\b(?:cycle lanes?|cycle tracks?|cycling|bike lanes?)\b/g,"cycle"],[/\bco[ -]?work(?:ing)?\b/g,"cowork"],[/\bbus(?:es)?\b/g,"bus"],[/\b(?:trains?|railway|rail)\b/g,"rail"],[/\b(?:swim(?:ming)?|beaches|beach|sea levels?|tides?)\b/g,"coast"],[/\b(?:roadworks|road closures?|travel alerts?|traffic alerts?)\b/g,"roads"],[/\b(?:meetups?|hobbies)\b/g,"community"]]as[RegExp,NonNullable<SearchIntent["service"]>][]){if(pattern.test(text)){service=value;text=text.replace(pattern," ");break;}}
  const kinds:IconKind[]=[];for(const[re,kind]of [[/\bnews\b/g,"news"],[/\bevents?\b/g,"event"],[/\bactivit(?:y|ies)\b/g,"activity"],[/\b(?:roadworks|closures|travel)\b/g,"travel"],[/\balerts?\b/g,"alert"],[/\bprojects?\b/g,"project"]]as[RegExp,IconKind][]){if(re.test(text)){if(!kinds.length)kinds.push(kind);text=text.replace(re," ");}}
  text=text.replace(/\b(?:near me|near|around|in|and|the|things to do)\b/g," ").replace(/\s+/g," ").trim();return{text,time,freeOnly,kinds,service};
}
export function matchesItem(item:CityItem,intent:SearchIntent):boolean{const place=/^Brighton (?:&|and) Hove$/.test(item.locationName)?"":item.locationName;return (!intent.freeOnly||item.isFree===true)&&(!intent.kinds.length||intent.kinds.includes(item.kind))&&intent.text.split(/\s+/).filter(Boolean).every(t=>[item.title,item.summary,place,interestLabels[item.kind],...item.tags].join(" ").toLowerCase().includes(t));}
export function timingLabel(item:CityItem,now=new Date()):string{
  const time=(value:string)=>new Date(value).toLocaleTimeString("en-GB",{timeZone:"Europe/London",hour:"2-digit",minute:"2-digit"});
  const date=(value:string)=>new Date(value).toLocaleDateString("en-GB",{timeZone:"Europe/London",day:"numeric",month:"short"});
  if(item.roadworksState){if(item.roadworksState==="completion-unknown")return "Finish unconfirmed · recheck source";if(item.roadworksState==="planned")return `Planned${item.startUnconfirmed?" · start unconfirmed":""} · ${date(item.startsAt!)}–${date(item.endsAt!)}`;const at=String(item.dataAsOf||item.checkedAt),age=now.getTime()-Date.parse(at);return age<=30*60000?`Recorded ongoing · source ${time(at)}`:`Saved roadwork · source ${date(at)} ${time(at)}`;}
  if(item.kind==="news"||item.kind==="project"){const v=item.publishedAt||item.updatedAt as string|undefined,label=item.publishedAt?"Published":"Updated";return v?`${label} ${v.length===10?date(v):localDay(v)===localDay(now)?time(v):date(v)}`:"Dated source report";}
  if(item.kind==="alert")return now.getTime()-Date.parse(item.checkedAt)<30*60000?"Active notice · recently checked":"Saved alert · recheck source";
  if(item.kind==="travel"&&item.activeAtCheck===true)return now.getTime()-Date.parse(item.checkedAt)<=24*60*60000?`Notice checked today${item.endsAt?` · until ${date(item.endsAt)}`:" · check before travel"}`:"Saved travel notice · recheck source";
  if(item.kind==="travel"&&item.startsAt)return `Planned notice · ${date(item.startsAt)}${item.endsAt?`–${date(item.endsAt)}`:""}`;
  if(!item.startsAt)return "Mapped place";
  if(item.datePrecision==="day"){
    const today=localDay(now),start=localDay(item.startsAt),end=item.endsAt?localDay(item.endsAt):start;
    if(start<=today&&end>=today&&matchesTime(item,"today",now))return item.openingTime&&item.closingTime?`Today · venue ${item.openingTime}–${item.closingTime}`:item.doorsAt?`Today · doors ${item.doorsAt}`:"On today · check opening hours";
    return `${date(item.startsAt)}${item.endsAt?`–${date(item.endsAt)}`:""} · check opening hours`;
  }
  const start=Date.parse(item.startsAt),end=item.endsAt?Date.parse(item.endsAt):null;
  if(end&&start<=now.getTime()&&end>now.getTime())return `On now · until ${time(item.endsAt!)}`;
  if(end&&end<=now.getTime())return `Ended ${localDay(item.endsAt!)===localDay(now)?time(item.endsAt!):date(item.endsAt!)}`;
  const prefix=localDay(item.startsAt)===localDay(now)?"Today":date(item.startsAt);
  return `${prefix} · ${time(item.startsAt)}${item.endsAt?`–${time(item.endsAt)}`:""}`;
}
export function deduplicate(items:CityItem[]):CityItem[]{
  const records=new Map<string,CityItem>(),aliases=new Map<string,string>();
  const normalize=(v:string)=>v.toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]/g,"");
  const canonical=(v:string)=>{try{const u=new URL(v);return u.hostname.replace(/^www\./,"")+u.pathname.replace(/\/$/,"");}catch{return v;}};
  const priority=(v:CityItem)=>/^(come-alone|tickts)$/.test(v.sourceId||"")?0:1;
  for(const item of items){
    const scheduled=item.kind==="event"||item.kind==="activity";
    const time=item.startsAt&&Number.isFinite(Date.parse(item.startsAt))?(item.datePrecision==="day"?localDay(item.startsAt):new Date(item.startsAt).toISOString().slice(0,16)):"";
    const sourceKey=scheduled?`schedule:${canonical(item.sourceUrl)}|${time}`:item.kind==="news"?`news:${canonical(item.sourceUrl)}`:`record:${item.sourceId}:${item.id}`;
    const contentKey=scheduled?`content:${normalize(item.title)}|${normalize(item.locationName)}|${time}`:sourceKey;
    const key=aliases.get(sourceKey)||aliases.get(contentKey)||sourceKey,old=records.get(key);
    if(!old||priority(item)>priority(old)||(priority(item)===priority(old)&&Date.parse(item.checkedAt)>Date.parse(old.checkedAt)))records.set(key,item);
    aliases.set(sourceKey,key);aliases.set(contentKey,key);
  }
  return[...records.values()];
}
export function featureForItem(item:CityItem,attention?:MarkerAttention|null):MapFeature|null{if(!item.geometry)return null;const marker=typeof item.markerIcon==="string"&&iconKinds.includes(item.markerIcon as MapIconKind)?item.markerIcon as MapIconKind:item.roadworksState?item.isRoadClosure&&item.roadworksState==="active"?"closure":"roadworks":item.kind;return{type:"Feature",id:item.id,geometry:item.geometry,properties:{id:item.id,layerId:item.roadworksState?"discover-roadworks":item.layerId||`discover-${item.kind}`,title:item.title,summary:item.summary,sourceUrl:item.sourceUrl,sourceDate:item.publishedAt||item.startsAt||null,checkedAt:item.checkedAt,temporalKind:item.kind==="alert"?"alert":item.kind==="news"||item.kind==="project"?"reported":"context",colour:iconColours[marker],iconKind:marker,...(attention&&typeof attention==="object"&&["popular","widely-reported"].includes(attention.kind)?{markerBadge:"popular",attentionLabel:attention.label,attentionReason:attention.reason}:{}),locationNote:item.locationNote,projectId:item.projectId}};}
export function kindForLayer(id:string):IconKind{if(id==="city-projects")return"project";if(/flood-alert/.test(id))return"alert";if(/bus|cycle|charging/.test(id))return"travel";if(/food/.test(id))return"food";if(/health/.test(id))return"health";if(/park|playground|nature|woodland|sssi|conservation$/.test(id)&&id!=="conservation-areas")return"nature";if(/listed|heritage|monument|conservation/.test(id))return"heritage";return"place";}
export function itemFromFeature(f:MapFeature,layerTitle:string):CityItem{const p=f.properties;return{id:p.id,kind:kindForLayer(p.layerId),title:p.title,summary:p.summary,sourceName:layerTitle,sourceUrl:p.sourceUrl,checkedAt:p.checkedAt,publishedAt:p.sourceDate,geometry:f.geometry,locationName:(p.facts||[]).find(f=>f.label==="Ward")?.value||"Brighton & Hove",locationNote:p.locationNote,tags:[layerTitle,p.layerId],status:p.status,projectId:p.projectId,layerId:p.layerId,facts:p.facts};}
