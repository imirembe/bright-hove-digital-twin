import {calendarTime} from "./discovery-feeds.ts";
import {deduplicate,type CityItem,type FeedSource} from "./discovery.ts";
const unescape=(v:string)=>v.replace(/\\[nN]/g," ").replace(/\\([,;\\])/g,"$1");
const normal=(v:string)=>v.toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]/g,"");
function location(venue:string,known:CityItem[]){
  const key=normal(venue),matches=known.filter(i=>i.geometry?.type==="Point"&&normal(i.locationName).length>5&&(key===normal(i.locationName)||key.startsWith(normal(i.locationName))));
  const coordinates=new Set(matches.map(i=>JSON.stringify(i.geometry)));
  return coordinates.size===1?matches[0]:null;
}
export function normalizePublicCalendar(text:string,source:FeedSource,known:CityItem[],checkedAt:string):CityItem[]{
  if(!text.includes("BEGIN:VCALENDAR"))throw new Error("Invalid calendar feed");
  const items:CityItem[]=[];
  for(const event of text.replace(/\r?\n[ \t]/g,"").matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)){
    const fields=new Map<string,{value:string;zone?:string;day:boolean}>();
    for(const line of event[1].split(/\r?\n/)){const split=line.indexOf(":");if(split<0)continue;const params=line.slice(0,split),name=params.split(";")[0].toUpperCase();fields.set(name,{value:unescape(line.slice(split+1)),zone:/;TZID=([^;:]+)/.exec(params)?.[1]?.replace(/^"|"$/g,""),day:/;VALUE=DATE(?:;|$)/i.test(params)});}
    if(/CANCELLED|TENTATIVE/i.test(fields.get("STATUS")?.value||""))continue;
    const start=fields.get("DTSTART"),end=fields.get("DTEND"),title=fields.get("SUMMARY")?.value;
    if(!start||!title||fields.has("RRULE"))continue; // Expand only explicitly dated occurrences, never guess recurring holiday sessions.
    const asDay=(v:string)=>/^\d{8}$/.test(v)?`${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6,8)}`:null;
    const startsAt=start.day?asDay(start.value):calendarTime(start.value,start.zone);
    const rawEnd=end?(end.day?asDay(end.value):calendarTime(end.value,end.zone)):null;
    if(!startsAt)continue;
    let endsAt=rawEnd&&Date.parse(rawEnd)>Date.parse(startsAt)?rawEnd:null;
    // Calendar DATE ends are exclusive; CityItem intervals are inclusive calendar dates.
    if(start.day&&endsAt)endsAt=new Date(Date.parse(endsAt)-86400000).toISOString().slice(0,10);
    if(!start.day&&endsAt&&Date.parse(endsAt)-Date.parse(startsAt)>18*3600000)endsAt=null;
    const venue=fields.get("LOCATION")?.value||"Venue not published",geo=fields.get("GEO")?.value.split(";").map(Number),previous=location(venue,known);
    let geometry=geo?.length===2&&geo[0]>=50.79&&geo[0]<=50.93&&geo[1]>=-.3&&geo[1]<=.1?{type:"Point",coordinates:[geo[1],geo[0]]}:previous?.geometry||null;
    // A filtered Brighton feed can include online/local items; reject a published foreign location.
    if(geo?.length===2&&!geometry)continue;
    const url=fields.get("URL")?.value,sourceUrl=url&&/^https:\/\//.test(url)?url:source.url;
    const existing=known.find(i=>(i.sourceUrl===sourceUrl||(Array.isArray(i.alternateSourceUrls)&&i.alternateSourceUrls.includes(sourceUrl)))&&Date.parse(i.startsAt||"")===Date.parse(startsAt));
    if(existing){endsAt=existing.endsAt||null;if(existing.geometry)geometry=existing.geometry;}
    items.push({id:`${source.id}:${fields.get("UID")?.value||sourceUrl}:${startsAt}`,kind:"activity",title:existing?.title||title,summary:existing?.summary||"Dated activity from a public community calendar. Check the organiser for booking, cost and suitability.",sourceName:source.title,sourceId:source.id,sourceUrl,checkedAt,startsAt,endsAt,datePrecision:start.day?"day":"time",locationName:existing?.locationName||previous?.locationName||venue,geometry,locationNote:geo?"Venue coordinates from the organiser calendar.":previous?.locationNote||"Published venue has no verified coordinates. Available as an unlocated result.",locationSourceUrl:existing?.locationSourceUrl||(geo?source.feedUrl:previous?.locationSourceUrl),tags:existing?.tags||["community","meetup"],communityActivity:true,isFree:existing?.isFree??null,priceLabel:existing?.priceLabel||"Check organiser",licence:source.licence,attribution:`Factual schedule from ${source.title}'s public calendar; original event linked.`});
  }
  const endTimes=new Map<string,Set<string>>();for(const item of items){const key=`${normal(item.title)}|${normal(item.locationName)}|${item.startsAt}`;if(!endTimes.has(key))endTimes.set(key,new Set());endTimes.get(key)!.add(item.endsAt||"unknown");}
  for(const item of items){const key=`${normal(item.title)}|${normal(item.locationName)}|${item.startsAt}`;if(endTimes.get(key)!.size>1)item.endsAt=null;}
  return deduplicate(items);
}
export function feedEventLinks(text:string,feedUrl:string,limit=4):string[]{
  if(!/<(?:rss|feed)\b/i.test(text))throw new Error("Invalid RSS or Atom feed");
  const origin=new URL(feedUrl).origin,links=new Set<string>();
  for(const item of text.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)){
    const m=/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>(?:<\/link>)?/i.exec(item[1])||/<link\b[^>]*>([\s\S]*?)<\/link>/i.exec(item[1]);
    if(!m)continue;const raw=m[1].replace(/<!\[CDATA\[|\]\]>/g,"").replace(/&amp;/g,"&").trim();
    try{const u=new URL(raw,feedUrl);if(u.protocol==="https:"&&u.origin===origin&&!u.username&&!u.password)links.add(u.href);}catch{}
    if(links.size>=limit)break;
  }return [...links];
}
