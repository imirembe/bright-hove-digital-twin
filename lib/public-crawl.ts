import {deduplicate,type CityItem,type FeedSource} from "./discovery.ts";
const clean=(v:unknown)=>String(v||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&#0?39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g," ").trim();
const norm=(v:unknown)=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
function http(value:unknown,base:string):string|null{try{const u=new URL(String(value),base);return u.protocol==="https:"?u.href:null;}catch{return null;}}
function validDate(value:unknown):value is string{return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)&&Number.isFinite(Date.parse(value));}
function validOffset(value:string):boolean{return !/T/.test(value)||/(?:Z|\+00:00)$/.test(value)||(/\+01:00$/.test(value)&&Number(new Intl.DateTimeFormat("en-GB",{month:"numeric",timeZone:"Europe/London"}).format(new Date(value)))>=4&&Number(new Intl.DateTimeFormat("en-GB",{month:"numeric",timeZone:"Europe/London"}).format(new Date(value)))<=10);}
export function extractPublicMetadata(html:string,pageUrl:string,source:FeedSource,known:CityItem[],checkedAt:string):CityItem[]{
  const nodes:any[]=[];function walk(v:any){if(!v||typeof v!=="object")return;if(Array.isArray(v)){v.forEach(walk);return;}nodes.push(v);if(v["@graph"])walk(v["@graph"]);for(const key of ["itemListElement","item","subEvent","events","mainEntity"])if(v[key])walk(v[key]);}
  for(const script of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{walk(JSON.parse(script[1].trim()));}catch{/* Keep usable blocks when an unrelated schema block is malformed. */}}
  const items:CityItem[]=[];
  for(const e of nodes){const types=[e["@type"]].flat().map(String),news=types.some(t=>/^(NewsArticle|Article|BlogPosting)$/.test(t)),event=types.some(t=>/Event$/.test(t));if(!news&&!event)continue;
    const title=clean(e.name||e.headline),date=news?e.datePublished:e.startDate;if(!title||!validDate(date)||!validOffset(date))continue;
    if(/EventCancelled|EventPostponed/.test(String(e.eventStatus||"")))continue;
    const url=http(e.url||e.mainEntityOfPage?.["@id"]||pageUrl,pageUrl);if(!url)continue;
    const end=validDate(e.endDate)?e.endDate:null,day=!date.includes("T");
    // A multi-performance programme is not one continuous performance.
    if(event&&!day&&end&&(Date.parse(end)-Date.parse(date)>18*3600000||Date.parse(end)<Date.parse(date)))continue;
    const location=Array.isArray(e.location)?e.location[0]:e.location,place=news?e.contentLocation:location;
    const venue=clean(place?.name|| (news?"Brighton & Hove · citywide":"Venue not supplied")),geo=place?.geo,lat=Number(geo?.latitude),lng=Number(geo?.longitude);
    const locality=clean(place?.address?.addressLocality);if(!news&&locality&&!/Brighton|Hove|Falmer|Portslade|Saltdean|Rottingdean|Stanmer/i.test(locality))continue;
    if(Number.isFinite(lat)&&Number.isFinite(lng)&&(lat<50.79||lat>50.94||lng<-.3||lng>.05))continue;
    const matching=known.filter(i=>i.geometry&&norm(i.locationName)===norm(venue)),unique=new Set(matching.map(i=>JSON.stringify(i.geometry)));
    const matched=unique.size===1?matching[0]:null;
    const geometry=Number.isFinite(lat)&&Number.isFinite(lng)?{type:"Point",coordinates:[lng,lat]}:matched?.geometry||null;
    const activity=types.includes("ExhibitionEvent")||types.includes("EducationEvent"),kind=news?"news":activity?"activity":"event";
    const free=e.isAccessibleForFree===true,offer=Array.isArray(e.offers)?e.offers[0]:e.offers;
    items.push({id:`crawl:${url}:${date}`,kind,title,summary:news?"Public announcement from the linked original source.":`${activity?"Activity":"Event"} at ${venue}. Check the original organizer for details.`,sourceId:source.id,sourceName:source.title,sourceUrl:url,checkedAt,publishedAt:news?date:null,startsAt:event?date:null,endsAt:end,datePrecision:day?"day":"time",locationName:venue,geometry,locationSourceUrl:geo?url:matched?.locationSourceUrl,locationNote:geo?"Venue point published in the event's structured data.":matched?.locationNote||"No specific map location established. Available through Citywide updates.",tags:[kind],isFree:free?true:offer?.price===0||offer?.price==="0"?true:null,priceLabel:free?"Free":offer?.price?`${offer.priceCurrency||""} ${offer.price}`:"Check organizer",licence:source.licence,attribution:`Factual title, schedule and location metadata from ${source.title}. Original source linked; no source article body, description or images reproduced.`});
  }
  return deduplicate(items).map(item=>({...item,crawlDerived:true}));
}
export function eventLinks(html:string,pageUrl:string,limit=2):string[]{const result=new Set<string>(),origin=new URL(pageUrl).origin;for(const a of html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)){const u=http(a[1],pageUrl);if(!u||new URL(u).origin!==origin||!/(?:\/whats-on\/|\/events?\/|\/news\/)/.test(new URL(u).pathname)||/booking|privacy|terms|calendar\/\d|\/feed\/?$/.test(u))continue;result.add(u.split("#")[0]);if(result.size>=limit)break;}return[...result];}
