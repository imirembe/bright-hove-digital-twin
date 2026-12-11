import type {CityItem,FeedSource} from "./discovery.ts";
import {canonicalNewsUrl,mappedNews,type NewsSourceState} from "./local-news.ts";
export type RssUsage="public-metadata"|"personal-reader"|"permission-needed"|"unverified";
export type NewsRssSource={id:string;title:string;siteUrl:string;feedUrl:string;scope:string;usage:RssUsage;termsUrl:string;evidence:string;lastPublishedAt:string|null;itemCount:number;checkedAt:string;enabled:boolean;minimumCacheSeconds?:number;kind?:"news"|"events";freshnessStatus?:string;technicalStatus?:string};
export function personalReaderMode(url:string):boolean{try{return ["localhost","127.0.0.1","[::1]"].includes(new URL(url).hostname.toLowerCase());}catch{return false;}}
export function rssEnabled(source:NewsRssSource,personal:boolean):boolean{return source.enabled&&source.kind!=="events"&&(source.usage==="public-metadata"||personal&&source.usage==="personal-reader");}
const decode=(value:string)=>value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi,match=>{const named:Record<string,string>={"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'","&nbsp;":" "};if(named[match.toLowerCase()])return named[match.toLowerCase()];const code=parseInt(match.slice(match.toLowerCase().startsWith("&#x")?3:2,-1),match.toLowerCase().startsWith("&#x")?16:10);return code>0&&code<=0x10ffff&&!(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):"";});
const plain=(value:string)=>decode(value).replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
function element(block:string,name:string):string{const m=new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`,"i").exec(block);return m?plain(m[1]):"";}
function publication(value:string):string|null{if(!value)return null;if(/^\d{4}-\d{2}-\d{2}$/.test(value))return Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)?value:null;if(!/(?:Z|GMT|UTC|[+-]\d{2}:?\d{2})$/i.test(value))return null;const date=Date.parse(value);return Number.isFinite(date)?new Date(date).toISOString():null;}
export function parseNewsRss(xml:string,source:NewsRssSource,checkedAt:string):{items:CityItem[];readItems:number;lastPublishedAt:string|null}{
 if(xml.length>2*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(xml)||(!/<(?:[\w.-]+:)?(?:rss|feed)\b/i.test(xml)||!/<\/(?:[\w.-]+:)?(?:rss|feed)\s*>/i.test(xml)))throw new Error("Invalid or oversized RSS/Atom feed");
 const site=new URL(source.siteUrl),items:CityItem[]=[],dates:string[]=[];let readItems=0;
 const entries=xml.matchAll(/<(?:[\w.-]+:)?(item|entry)\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?\1\s*>/gi);
 for(const entry of entries){if(readItems>=120)break;readItems++;const block=entry[2],title=element(block,"title").slice(0,280);if(!title)continue;
  const links=[...block.matchAll(/<(?:[\w.-]+:)?link\b([^>]*)\/?\s*>/gi)],alternate=links.find(m=>!/\brel=["'](?:self|enclosure)["']/i.test(m[1])&&/\bhref=/i.test(m[1]));
  const href=alternate?/\bhref=["']([^"']+)["']/i.exec(alternate[1])?.[1]:element(block,"link");let link:string|null=null;try{link=canonicalNewsUrl(new URL(decode(href||""),source.feedUrl).href);}catch{}
  if(!href||!link||new URL(link).hostname.replace(/^www\./,"")!==site.hostname.replace(/^www\./,""))continue;
  const published=publication(element(block,"pubDate")||element(block,"published")||element(block,"date"));if(published&&Date.parse(published)>Date.parse(checkedAt)+5*60000)continue;if(published)dates.push(published);
  items.push({id:`rss:${source.id}:${link}`,kind:"news",title,summary:`Report from ${source.title}. Open the original story for details.`,sourceName:source.title,sourceId:source.id,sourceUrl:link,publisherUrl:source.siteUrl,checkedAt,publishedAt:published,newsDateKind:"feed-date",newsCollectionMode:"rss-metadata",rssUsage:source.usage,locationName:"Location not verified",geometry:null,tags:["local news","RSS"],licence:source.usage==="public-metadata"?"Publisher's RSS metadata invitation / stated reuse terms; original linked.":"Personal non-commercial RSS reader mode only; original publisher retains rights.",attribution:`Headline and link: ${source.title}. No article text or images reproduced.`,rssFeedUrl:source.feedUrl});
 }
 // No channel build date or retrieval time is substituted for a report date.
 return{items,readItems,lastPublishedAt:dates.sort((a,b)=>Date.parse(b)-Date.parse(a))[0]||null};
}
export function visibleRssItems(items:CityItem[],personal:boolean):CityItem[]{return items.filter(i=>i.rssUsage!=="personal-reader"||personal);}
export function rssSubscriptions(sources:NewsRssSource[]):FeedSource[]{return sources.map(s=>({id:s.id,title:s.title,url:s.siteUrl,rssUrl:s.feedUrl,checkedAt:s.checkedAt,coverage:s.scope,licence:s.evidence,autoRefreshAllowed:s.enabled&&s.usage==="public-metadata",rssUsage:s.usage,technicalStatus:s.technicalStatus,sourceUpdatedAt:s.lastPublishedAt||undefined} as FeedSource));}
type SourceResult={items:CityItem[];state:NewsSourceState;readItems:number;lastPublishedAt:string|null};
type Saved={until:number;result:SourceResult;etag:string|null;modified:string|null};
const cache=new Map<string,Saved>();const pending=new Map<string,Promise<SourceResult>>();
function cacheSeconds(response:Response,source:NewsRssSource){const maxAge=Number(/\bmax-age=(\d+)/i.exec(response.headers.get("cache-control")||"")?.[1])||0,expiry=Date.parse(response.headers.get("expires")||"")-Date.now();return Math.max(1800,source.minimumCacheSeconds||0,maxAge,Number.isFinite(expiry)?Math.ceil(expiry/1000):0);}
async function fetchSource(source:NewsRssSource,checkedAt:string,fetcher:typeof fetch):Promise<SourceResult>{
 const saved=cache.get(source.id);if(saved&&saved.until>Date.now())return saved.result;
 try{const headers:Record<string,string>={Accept:"application/rss+xml,application/atom+xml,application/xml,text/xml"};if(saved?.etag)headers["If-None-Match"]=saved.etag;if(saved?.modified)headers["If-Modified-Since"]=saved.modified;
  const response=await fetcher(source.feedUrl,{headers,signal:AbortSignal.timeout(6000)});
  if(response.status===304&&saved){saved.until=Date.now()+cacheSeconds(response,source)*1000;return saved.result;}
  if(!response.ok||!response.body||Number(response.headers.get("content-length"))>2*1024*1024)throw new Error("Feed unavailable");
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>2*1024*1024)throw new Error("Feed exceeded size limit");chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}const parsed=parseNewsRss(new TextDecoder().decode(bytes),source,checkedAt),items=mappedNews(parsed.items);
  const result:SourceResult={items,readItems:parsed.readItems,lastPublishedAt:parsed.lastPublishedAt,state:{id:source.id,title:source.title,url:source.feedUrl,status:"connected",checkedAt,itemCount:items.length,note:`${parsed.readItems} feed entries checked · ${items.length} verified locations${source.usage==="personal-reader"?" · personal local preview only":""}`}};
  cache.set(source.id,{until:Date.now()+cacheSeconds(response,source)*1000,result,etag:response.headers.get("etag"),modified:response.headers.get("last-modified")});return result;
 }catch{const previous=saved?.result;return{items:previous?.items||[],readItems:previous?.readItems||0,lastPublishedAt:previous?.lastPublishedAt||null,state:{id:source.id,title:source.title,url:source.feedUrl,status:"delayed",checkedAt:previous?.state.checkedAt||null,lastAttemptAt:checkedAt,itemCount:previous?.items.length||0,note:"Feed refresh unavailable; original dated records retained."}};}
}
export async function collectNewsRss(sources:NewsRssSource[],personal:boolean,checkedAt=new Date().toISOString(),fetcher:typeof fetch=fetch){
 const results:SourceResult[]=[],enabled=sources.filter(s=>rssEnabled(s,personal));let cursor=0;
 await Promise.all(Array.from({length:Math.min(4,enabled.length)},async()=>{while(cursor<enabled.length){const source=enabled[cursor++];let task=pending.get(source.id);if(!task){task=fetchSource(source,checkedAt,fetcher).finally(()=>pending.delete(source.id));pending.set(source.id,task);}results.push(await task);}}));
 const off=sources.filter(s=>!rssEnabled(s,personal)).map(s=>({id:s.id,title:s.title,url:s.feedUrl,status:s.usage==="permission-needed"?"restricted":"manual",checkedAt:null,itemCount:0,note:!s.enabled?"Subscription link; automatic checks disabled.":s.usage==="personal-reader"?"Personal RSS reader use only; disabled on public hosts.":"Subscription link; public-site reuse not verified."} as NewsSourceState));
 return{items:mappedNews(results.flatMap(r=>visibleRssItems(r.items,personal))),sources:[...results.map(r=>r.state),...off],errors:results.filter(r=>r.state.status==="delayed").map(r=>`${r.state.title}: feed refresh unavailable`),enabledFeeds:enabled.length,readItems:results.reduce((n,r)=>n+r.readItems,0)};
}
