import saved from "../../../data/map/news.json";
import registry from "../../../data/map/rss-feeds.json";
import {GDELT_NEWS_URL,combineNews,type NewsSnapshot,normalizeGdeltNews} from "../../../lib/local-news";
import {collectNewsRss,personalReaderMode,visibleRssItems,type NewsRssSource} from "../../../lib/news-rss";
const seed=saved as unknown as NewsSnapshot,feeds=registry.sources as NewsRssSource[],TTL=30*60000,KEY="https://brighton-public-data.internal/mapped-local-news-v3-rss";
const edge=():Cache|undefined=>(globalThis.caches as any)?.default;
const memory=new Map<string,{at:number;body:string}>(),pending=new Map<string,Promise<string>>();
async function newsIndex(checkedAt:string){const response=await fetch(GDELT_NEWS_URL,{signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}});if(!response.ok||!response.body||Number(response.headers.get("content-length"))>2*1024*1024)throw new Error("News index unavailable");const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>2*1024*1024)throw new Error("News index size limit");chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});}const bytes=new Uint8Array(size);let at=0;for(const part of chunks){bytes.set(part,at);at+=part.length;}return normalizeGdeltNews(JSON.parse(new TextDecoder().decode(bytes)),checkedAt);}
async function refresh(personal:boolean){
 const checkedAt=new Date().toISOString(),mode=personal?"local-reader":"public",prior=memory.get(mode),fallback=prior?JSON.parse(prior.body) as NewsSnapshot:seed;
 const [index,rss]=await Promise.allSettled([newsIndex(checkedAt),collectNewsRss(feeds,personal,checkedAt)]);
 const indexed=index.status==="fulfilled"?index.value:[],rssResult=rss.status==="fulfilled"?rss.value:null;
 const result=combineNews([...indexed,...(rssResult?.items||[])],{...fallback,items:visibleRssItems(fallback.items,personal)},checkedAt,index.status==="rejected"?"News index delayed; dated reports and working RSS feeds retained.":undefined);
 const feedIds=new Set(feeds.map(f=>f.id));result.sources=[...result.sources.filter(s=>!feedIds.has(s.id)),...(rssResult?.sources||[])];result.errors.push(...(rssResult?.errors||[]));if(result.errors.length)result.mode="partial";
 result.rss={mode,enabledFeeds:rssResult?.enabledFeeds||0,checkedFeeds:rssResult?.sources.filter(s=>s.status==="connected").length||0,readItems:rssResult?.readItems||0,mappedItems:rssResult?.items.length||0};
 const body=JSON.stringify(result);memory.set(mode,{at:Date.now(),body});return body;
}
export async function GET(request?:Request){
 const personal=personalReaderMode(request?.url||""),mode=personal?"local-reader":"public",key=KEY+"/"+mode,headers={"Content-Type":"application/json","Cache-Control":personal?"private,max-age=1800":"public,max-age=1800"};
 const cached=!personal?await edge()?.match(key):null;if(cached)return new Response(cached.body,{headers});const existing=memory.get(mode);if(existing&&Date.now()-existing.at<TTL)return new Response(existing.body,{headers});
 let task=pending.get(mode);if(!task){task=refresh(personal).finally(()=>pending.delete(mode));pending.set(mode,task);}const response=new Response(await task,{headers});if(!personal)await edge()?.put(key,response.clone());return response;
}
