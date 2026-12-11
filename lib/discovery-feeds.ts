import {comeAloneImage} from "./source-images.ts";
import {deduplicate,type CityItem,type FeedSource} from "./discovery.ts";
const norm=(v:string)=>v.toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]/g,"");
const validDate=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const sourceLink=(v:unknown)=>typeof v==="string"&&/^https:\/\//.test(v)?v:"";
function venueLocation(venue:string,known:CityItem[]){const item=known.find(i=>norm(i.locationName)===norm(venue)&&i.geometry);return item?{geometry:item.geometry,locationNote:item.locationNote,locationSourceUrl:item.locationSourceUrl}:{geometry:null,locationNote:"Venue name published. Coordinates are not verified; this result appears in the list only."};}
export function normalizeTickts(raw:any,source:FeedSource,known:CityItem[],checkedAt:string):CityItem[]{
  if(!Array.isArray(raw?.events))throw new Error("Invalid tickts feed");const items:CityItem[]=[];
  for(const e of raw.events){if(typeof e.title!=="string"||!sourceLink(e.link))continue;for(const date of e.dates?.length?e.dates:[e]){
    if(!validDate(date.datetime)||e.cancelled===true||/cancelled|canceled/i.test(e.status||""))continue;
    const venue=String(date.venue||e.venue||"Venue not supplied"),activity=/yoga|training|play|pancakes/i.test(e.title),lat=Number(date.lat),lng=Number(date.lng);
    const geometry=Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=50.79&&lat<=50.93&&lng>=-.3&&lng<=.04?{type:"Point",coordinates:[lng,lat]}:null;
    items.push({id:`tickts:${e.guid||e.link}:${date.datetime}`,kind:activity?"activity":"event",title:e.title,summary:`${activity?"Activity":"Event"} at ${venue}. Check the organizer for booking and latest details.`,sourceName:"tickts",sourceId:source.id,sourceUrl:e.link,checkedAt,startsAt:date.datetime,endsAt:null,locationName:venue,...(geometry?{geometry,locationNote:"Event venue coordinates published in the tickts feed.",locationSourceUrl:source.feedUrl}:venueLocation(venue,known)),tags:activity?["activity",/yoga/i.test(e.title)?"wellbeing":"family"]:["event"],isFree:typeof e.price_from==="number"?e.price_from===0:null,priceLabel:typeof e.price_from==="number"?(e.price_from===0?"Free":`From £${e.price_from.toFixed(2)}`):"Check organizer",datePrecision:"time",licence:source.licence,attribution:"Event information from tickts. Original event linked. No publisher images or descriptions reproduced."});
  }}return deduplicate(items);
}
export function normalizeComeAlone(raw:any,source:FeedSource,known:CityItem[],checkedAt:string):CityItem[]{
  if(!Array.isArray(raw?.events))throw new Error("Invalid event feed");const items:CityItem[]=[];
  for(const e of raw.events){if(typeof e.title!=="string"||!validDate(e.start)||!sourceLink(e.source_url)||e.cancelled===true||/cancelled|canceled/i.test(e.status||""))continue;
    const venue=String(e.venue||"Venue not supplied"),previous=known.find(k=>k.sourceUrl===e.source_url&&k.startsAt===e.start),activity=/learning|outdoors|workshop|wellbeing/i.test(e.category||"");
    const sourceImage=comeAloneImage(e.cover_url,e.title);
    items.push({...(sourceImage?{sourceImage}:{}),id:`come-alone:${e.id}`,kind:activity?"activity":"event",title:e.title,summary:previous?.summary||`${e.category||"Event"} at ${venue}. Check the organizer for latest details.`,sourceName:"Come Alone / Meet & Mint",sourceId:source.id,sourceUrl:e.source_url,checkedAt,startsAt:e.start,endsAt:previous?.endsAt&&Date.parse(previous.endsAt)===Date.parse(e.end)?previous.endsAt:null,locationName:venue,...venueLocation(venue,known),tags:[String(e.category||"event").toLowerCase(),...(e.is_free===true?["free"]:[])],isFree:typeof e.is_free==="boolean"?e.is_free:null,priceLabel:e.is_free===true?"Free":String(e.price||"Check organizer"),datePrecision:"time",licence:source.licence,attribution:"Events by Come Alone / Meet & Mint, CC BY 4.0 for their summaries. Event facts linked to the original organizer; location sources separately attributed."});
  }return deduplicate(items);
}
export function calendarTime(value:string,timezone?:string):string|null{
  const match=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(value);if(!match)return null;
  let instant=Date.UTC(...[Number(match[1]),Number(match[2])-1,Number(match[3]),Number(match[4]),Number(match[5]),Number(match[6])] as [number,number,number,number,number,number]);
  if(!match[7]){if(timezone!=="Europe/London")return null;const wall=instant;for(let pass=0;pass<2;pass++){const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date(instant)).map(p=>[p.type,p.value]));const rendered=Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day),Number(p.hour),Number(p.minute),Number(p.second));instant+=wall-rendered;}}
  return new Date(instant).toISOString();
}
export function normalizeBnc(text:string,source:FeedSource,known:CityItem[],checkedAt:string):CityItem[]{
  if(!text.includes("BEGIN:VCALENDAR"))throw new Error("Invalid organizer calendar");const items:CityItem[]=[];
  for(const event of text.replace(/\r?\n[ \t]/g,"").matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)){
    const fields=new Map<string,{value:string;zone?:string}>();for(const line of event[1].split(/\r?\n/)){const m=/^([^:;]+)(?:;TZID=([^:;]+))?[^:]*:(.*)$/.exec(line);if(m)fields.set(m[1],{value:m[3].replace(/\\n/g," ").replace(/\\([,;])/g,"$1"),zone:m[2]});}
    if(fields.get("STATUS")?.value==="CANCELLED")continue;const start=fields.get("DTSTART"),end=fields.get("DTEND"),startsAt=start?calendarTime(start.value,start.zone):null;if(!startsAt)continue;
    const old=known.find(k=>k.sourceId===source.id),venue=fields.get("LOCATION")?.value||old?.locationName||"Venue not supplied",geo=fields.get("GEO")?.value.split(";").map(Number);const geometry=geo?.length===2&&geo[0]>=50.79&&geo[0]<=50.93&&geo[1]>=-.3&&geo[1]<=.04?{type:"Point",coordinates:[geo[1],geo[0]]}:old?.geometry||null;
    const url=sourceLink(fields.get("URL")?.value)||old?.sourceUrl||source.url;
    items.push({id:`bnc:${fields.get("UID")?.value||startsAt}`,kind:"activity",title:fields.get("SUMMARY")?.value||"Community activity",summary:old?.summary||"Community activity from the organizer's public calendar.",sourceName:source.title,sourceId:source.id,sourceUrl:url,checkedAt,startsAt,endsAt:end?calendarTime(end.value,end.zone):null,locationName:venue,geometry,locationNote:geo?"Venue GEO point supplied by the organizer calendar.":old?.locationNote,tags:["community","social","games"],isFree:null,priceLabel:"Check organizer",datePrecision:"time",licence:source.licence,attribution:"Factual event information from Brighton Neurodivergent Community public calendar. Original organizer linked."});
  }return items;
}
export function normalizeTribe(raw:any,source:FeedSource,known:CityItem[],checkedAt:string):CityItem[]{
  if(!Array.isArray(raw?.events))throw new Error("Invalid public calendar");const items:CityItem[]=[];
  for(const e of raw.events){
    if(e.hide_from_listings||e.status!=="publish"||(source.id==="brighton-buddhist-calendar"&&[10006561,10008544].includes(Number(e.id))))continue;
    const startsAt=e.utc_start_date?String(e.utc_start_date).replace(" ","T")+"Z":null;
    if(!validDate(startsAt)||!sourceLink(e.url))continue;
    const rawEnd=e.utc_end_date?String(e.utc_end_date).replace(" ","T")+"Z":null;
    const duration=rawEnd?Date.parse(rawEnd)-Date.parse(startsAt):0;
    const previous=known.find(i=>i.sourceId===source.id&&i.id.endsWith(":"+e.id));
    const venue=String(e.venue?.venue||(source.id==="brighton-buddhist-calendar"?"Brighton Buddhist Centre":"Venue not supplied"));
    const location=previous?{geometry:previous.geometry,locationSourceUrl:previous.locationSourceUrl,locationNote:previous.locationNote}:venueLocation(venue,known);
    items.push({id:`${source.id}:${e.id}`,kind:"activity",title:String(e.title||"Community activity").replace(/&#0?39;|&apos;/g,"'").replace(/&amp;/g,"&"),summary:"Scheduled activity from the organizer's public calendar. Check entry and suitability on the original page.",sourceId:source.id,sourceName:source.title,sourceUrl:e.url,checkedAt,startsAt,endsAt:rawEnd&&duration>0&&duration<=6*3600000?rawEnd:null,datePrecision:"time",locationName:previous?.locationName||venue,...location,tags:source.tags||(source.id==="brighton-buddhist-calendar"?["wellbeing","meditation","community"]:["community","hobbies"]),communityActivity:source.id!=="brighton-buddhist-calendar",isFree:e.cost==="0"?true:null,priceLabel:e.cost||"Check organizer / donation",licence:source.licence,attribution:"Factual schedule from the organizer's public Events Calendar API. Original source linked; no source descriptions, photos, author IDs or attendee details retained."});
  }return deduplicate(items);
}
