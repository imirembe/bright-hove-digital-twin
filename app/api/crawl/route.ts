import snapshot from "../../../data/map/discovery.json";
import {deduplicate,type CityItem,type DiscoveryData,type FeedSource} from "../../../lib/discovery";
import {eventLinks,extractPublicMetadata} from "../../../lib/public-crawl";
const base=snapshot as unknown as DiscoveryData,KEY="https://brighton-public-data.internal/public-crawl-v1",TTL=60*60*1000;
let memory:{at:number;body:string}|undefined;
function edgeCache():Cache|undefined{return(globalThis.caches as any)?.default;}
// Registered first-party public programmes only. No arbitrary user-supplied URLs.
const eligible=(s:FeedSource)=>/programme$/.test(s.id)&&!s.feedUrl&&!/news|bbc|imjust|buses|southern/.test(s.id);
async function page(url:string){const r=await fetch(url,{headers:{Accept:"text/html"},signal:AbortSignal.timeout(8500)});if(!r.ok)throw new Error("Page unavailable");const text=await r.text();if(text.length>2500000)throw new Error("Page too large");return text;}
export async function GET(){
  const headers={"Content-Type":"application/json","Cache-Control":"public, max-age=3600"},cached=await edgeCache()?.match(KEY);if(cached)return new Response(cached.body,{headers});if(memory&&Date.now()-memory.at<TTL)return new Response(memory.body,{headers});
  const checkedAt=new Date().toISOString(),sources=base.sources.filter(eligible).slice(0,12),items:CityItem[]=[],errors:string[]=[];let checkedPages=0,successfulSources=0;
  // At most 12 index pages + 24 event pages, below the per-request fetch limit.
  const batch=await Promise.allSettled(sources.map(async source=>{const html=await page(source.url);checkedPages++;const found=extractPublicMetadata(html,source.url,source,base.items,checkedAt);const linked=eventLinks(html,source.url,2);const children=await Promise.allSettled(linked.map(async url=>{const body=await page(url);checkedPages++;return extractPublicMetadata(body,url,source,base.items,checkedAt);}));for(const child of children)if(child.status==="fulfilled")found.push(...child.value);successfulSources++;return found;}));for(let j=0;j<batch.length;j++){const result=batch[j];if(result.status==="fulfilled")items.push(...result.value);else errors.push(`${sources[j].title} could not be crawled; checked records are unchanged.`);}
  if(!successfulSources)return Response.json({error:"Public programme crawl was unavailable. Checked records are unchanged."},{status:503});
  const body=JSON.stringify({checkedAt,items:deduplicate(items),checkedPages,successfulSources,errors,mode:"public-metadata"});memory={at:Date.now(),body};const response=new Response(body,{headers});await edgeCache()?.put(KEY,response.clone());return response;
}
