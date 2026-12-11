import snapshot from "../../../data/map/discovery.json";
import initial from "../../../data/map/initial.json";
import type {MapSnapshot} from "../../../lib/map";
import {collectGoodGym,normalizeGoodGym} from "../../../lib/openactive";
import {expandedDiscovery} from "../../../lib/discovery-expansion";
import {deduplicate,localDay,type CityItem,type DiscoveryData,type FeedSource} from "../../../lib/discovery";
import {normalizeBnc,normalizeComeAlone,normalizeTickts,normalizeTribe} from "../../../lib/discovery-feeds";
import {normalizePublicCalendar,feedEventLinks} from "../../../lib/public-calendar";
import {extractPublicMetadata} from "../../../lib/public-crawl";
const base=expandedDiscovery(snapshot as unknown as DiscoveryData);
const KEY="https://brighton-public-data.internal/discovery-v6-source-covers",TTL=30*60*1000;
let memory:{at:number;body:string}|undefined;
function edgeCache():Cache|undefined{return(globalThis.caches as any)?.default;}
async function get(url:string,json=true){const r=await fetch(url,{headers:{Accept:json?"application/json":"text/calendar,application/rss+xml,application/atom+xml,text/html"},signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error("Source unavailable");const body=await r.text();if(body.length>2500000)throw new Error("Source response too large");return json?JSON.parse(body):body;}
const calendarCache=new Map<string,{at:number;checkedAt:string;items:CityItem[]}>();
const calendarChecked=new Map<string,string>();
async function refreshCalendar(source:FeedSource,checkedAt:string){
  const key=`https://brighton-public-data.internal/calendar-v1/${encodeURIComponent(source.id)}`,ttl=Math.max(1800,(source.refreshMinutes||30)*60),cached=await edgeCache()?.match(key),saved=calendarCache.get(source.id);
  if(cached){const data=await cached.json() as {checkedAt:string;items:CityItem[]};calendarChecked.set(source.id,data.checkedAt);return data.items;}
  if(saved&&Date.now()-saved.at<ttl*1000){calendarChecked.set(source.id,saved.checkedAt);return saved.items;}
  let items:CityItem[]=[];
  if(source.feedType==="tribe"){
    const u=new URL(source.feedUrl!),day=localDay(new Date());u.searchParams.set("start_date",day);u.searchParams.set("end_date",new Date(Date.parse(day+"T12:00Z")+7*86400000).toISOString().slice(0,10));items=normalizeTribe(await get(u.href),source,base.items,checkedAt);
  }else{
    const raw=await get(source.feedUrl!,false) as string;
    if(source.feedType==="ical")items=normalizePublicCalendar(raw,source,base.items,checkedAt);
    else{
      const origin=new URL(source.feedUrl!).origin,urls=[...new Set([...(source.seedUrls||[]),...feedEventLinks(raw,source.feedUrl!,4)])].filter(v=>{try{const u=new URL(v);return u.origin===origin&&u.protocol==="https:";}catch{return false;}}).slice(0,6);
      const result=await Promise.allSettled(urls.map(async url=>{const html=await get(url,false) as string;const headings=[...html.matchAll(/<(?:h1|title)[^>]*>([\s\S]*?)<\/(?:h1|title)>/gi)].map(m=>m[1].replace(/<[^>]*>/g," "));if(headings.some(h=>/cancelled|canceled|fully booked|sold out/i.test(h)))return[];
        return extractPublicMetadata(html,url,source,base.items,checkedAt).map(item=>({...item,kind:"activity" as const,communityActivity:true,tags:[...item.tags,...(source.tags||["community","meetup"])]}));}));
      items=deduplicate([...base.items.filter(i=>i.sourceId===source.id),...result.flatMap(r=>r.status==="fulfilled"?r.value:[])]);
    }
  }
  calendarCache.set(source.id,{at:Date.now(),checkedAt,items});calendarChecked.set(source.id,checkedAt);await edgeCache()?.put(key,Response.json({checkedAt,items},{headers:{"Cache-Control":`public,max-age=${ttl}`}}));return items;
}
async function govNews(source:FeedSource,checkedAt:string):Promise<CityItem[]>{
  const search=await get(source.feedUrl!);if(!Array.isArray(search.results))throw new Error("News search unavailable");
  const candidates=search.results.filter((r:any)=>typeof r.link==="string"&&r.link.startsWith("/government/")).slice(0,12),items:CityItem[]=[];
  const results=await Promise.allSettled(candidates.map(async(r:any)=>{const page=await get("https://www.gov.uk/api/content"+r.link);const body=String(page.details?.body||"");if(!/\b(?:Brighton|Hove)\b/i.test(body)||!page.first_published_at)return;const sourceUrl="https://www.gov.uk"+r.link,old=base.items.find(i=>i.sourceUrl===sourceUrl);
    return{id:old?.id||`govuk:${page.content_id||r.link}`,kind:"news",title:String(page.title||r.title),summary:old?.summary||"Government announcement mentioning Brighton or Hove. Read the source for its local and regional context.",sourceName:old?.sourceName||"GOV.UK",sourceId:source.id,sourceUrl,publishedAt:page.first_published_at,checkedAt,geometry:null,locationName:old?.locationName||"Brighton & Hove · citywide / regional",locationNote:"A city or regional mention in the official release. No single activity site is established.",tags:old?.tags||["government","public updates"],licence:source.licence,attribution:"Contains public sector information licensed under the Open Government Licence v3.0. Source: GOV.UK."} as CityItem;
  }));for(const result of results)if(result.status==="fulfilled"&&result.value)items.push(result.value);
  // Do not replace known verified stories with an incomplete set after content fetch failures.
  if(results.some(r=>r.status==="rejected"))throw new Error("Some news pages were unavailable");return items;
}
export async function GET(){
  const headers={"Content-Type":"application/json","Cache-Control":"public, max-age=1800"},cached=await edgeCache()?.match(KEY);if(cached)return new Response(cached.body,{headers});if(memory&&Date.now()-memory.at<TTL)return new Response(memory.body,{headers});
  const checkedAt=new Date().toISOString(),sources:FeedSource[]=[],items:CityItem[]=[],errors:string[]=[];
  const refreshable=(s:FeedSource)=>s.autoRefreshAllowed!==false&&!!s.feedUrl&&s.id!=="street-manager-open-data";
  const tasks=base.sources.map(async source=>{if(!refreshable(source))return base.items.filter(i=>i.sourceId===source.id);if(source.id==="govuk-news")return govNews(source,checkedAt);if(source.id==="goodgym-openactive"&&source.feedType==="openactive")return normalizeGoodGym(await collectGoodGym(url=>get(url)),source,base.items,(initial as unknown as MapSnapshot).boundary,checkedAt);if(source.feedType==="ical"||source.feedType==="rss-events"||source.feedType==="tribe")return refreshCalendar(source,checkedAt);let url=source.feedUrl!;if(source.id==="brighton-buddhist-calendar"){const u=new URL(url),day=localDay(new Date());u.searchParams.set("start_date",day);u.searchParams.set("end_date",new Date(Date.parse(day+"T12:00Z")+7*86400000).toISOString().slice(0,10));url=u.href;}const raw=await get(url,source.id!=="bnc");if(source.id==="tickts")return normalizeTickts(raw,source,base.items,checkedAt);if(source.id==="come-alone")return normalizeComeAlone(raw,source,base.items,checkedAt);if(source.id==="bnc")return normalizeBnc(raw,source,base.items,checkedAt);if(source.id==="brighton-buddhist-calendar")return normalizeTribe(raw,source,base.items,checkedAt);throw new Error("Unknown source");});
  const results=await Promise.allSettled(tasks);let success=0;
  results.forEach((result,i)=>{const source=base.sources[i];if(result.status==="fulfilled"){if(refreshable(source))success++;sources.push(refreshable(source)?{...source,checkedAt:calendarChecked.get(source.id)||checkedAt}:source);items.push(...result.value);}else{sources.push(source);items.push(...base.items.filter(item=>item.sourceId===source.id));errors.push(`${source.title} could not be checked; its previous dated records were kept.`);}});
  if(!success)return Response.json({error:"Public feeds could not be checked. Existing snapshots are unchanged."},{status:503});
  const body=JSON.stringify({checkedAt,sources,items:deduplicate(items),coverage:base.coverage,errors,mode:"refreshed"});memory={at:Date.now(),body};const response=new Response(body,{headers});await edgeCache()?.put(KEY,response.clone());return response;
}
