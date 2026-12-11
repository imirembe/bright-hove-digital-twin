import snapshot from "../../../data/map/rail.json";
import {normaliseRail} from "../../../lib/city-services";
const edge=():Cache|undefined=>(globalThis.caches as any)?.default;
const memory=new Map<string,{at:number;body:string}>();
async function get(crs:string,kind:"departures"|"arrivals",checkedAt:string){const r=await fetch(`https://api.railinfo.uk/boards/${crs}/${kind}?limit=10`,{signal:AbortSignal.timeout(8500),headers:{Accept:"application/json"}});if(!r.ok)throw new Error();const text=await r.text();if(text.length>300000)throw new Error();return normaliseRail(JSON.parse(text),crs,kind,checkedAt);}
export async function GET(request:Request){
  const crs=new URL(request.url).searchParams.get("station")||"BTN";
  if(!snapshot.stations.some(s=>s.crs===crs))return Response.json({error:"Unknown station"},{status:400});
  const key=`https://brighton-public-data.internal/rail-v1/${crs}`,headers={"Content-Type":"application/json","Cache-Control":"public,max-age=60"};
  const cached=await edge()?.match(key);if(cached)return new Response(cached.body,{headers});
  const previous=memory.get(crs);if(previous&&Date.now()-previous.at<60000)return new Response(previous.body,{headers});
  const checkedAt=new Date().toISOString(),results=await Promise.allSettled([get(crs,"departures",checkedAt),get(crs,"arrivals",checkedAt)]);
  const payload:Record<string,unknown>={checkedAt,errors:[]};results.forEach((r,i)=>{const kind=i===0?"departures":"arrivals";if(r.status==="fulfilled")payload[kind]=r.value;else (payload.errors as string[]).push(`${kind} unavailable`);});
  if(!payload.departures&&!payload.arrivals)return Response.json({error:"Train boards unavailable; use the official board link"},{status:503});
  const body=JSON.stringify(payload);memory.set(crs,{at:Date.now(),body});const response=new Response(body,{headers});await edge()?.put(key,response.clone());return response;
}
