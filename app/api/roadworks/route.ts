import initial from "../../../data/map/initial.json";
import {ROADWORKS_URL,normalizeRoadworks} from "../../../lib/roadworks";
import {pointInBoundary} from "../../../lib/city-services";
const KEY="https://brighton-public-data.internal/roadworks-v1";
const edge=():Cache|undefined=>(globalThis.caches as any)?.default;
let memory:{at:number;body:string}|undefined,pending:Promise<string>|undefined;
async function update(){
  const r=await fetch(ROADWORKS_URL,{signal:AbortSignal.timeout(15000),headers:{Accept:"application/json"}});if(!r.ok)throw new Error();
  const text=await r.text();if(text.length>16*1024*1024)throw new Error("Roadworks file too large");
  const snapshot=normalizeRoadworks(JSON.parse(text));
  const inside=(item:(typeof snapshot.items)[number])=>item.geometry?.type==="Point"&&initial.boundary.features.some(f=>pointInBoundary(item.geometry!.coordinates,f.geometry));
  snapshot.items=snapshot.items.filter(inside);snapshot.active=snapshot.active.filter(inside);snapshot.planned=snapshot.planned.filter(inside);snapshot.completionUnknown=snapshot.completionUnknown.filter(inside);
  snapshot.counts={active:snapshot.active.length,planned:snapshot.planned.length,completionUnknown:snapshot.completionUnknown.length,activeClosures:snapshot.active.filter(i=>i.isRoadClosure).length,plannedClosures:snapshot.planned.filter(i=>i.isRoadClosure).length};
  const body=JSON.stringify(snapshot);memory={at:Date.now(),body};return body;
}
export async function GET(){
  const headers={"Content-Type":"application/json","Cache-Control":"public,max-age=600"},cached=await edge()?.match(KEY);if(cached)return new Response(cached.body,{headers});
  if(memory&&Date.now()-memory.at<600000)return new Response(memory.body,{headers});
  try{if(!pending)pending=update().finally(()=>{pending=undefined;});const body=await pending,response=new Response(body,{headers});await edge()?.put(KEY,response.clone());return response;}
  catch{return Response.json({error:"Roadworks feed unavailable. Saved source dates have not changed."},{status:503,headers:{"Cache-Control":"public,max-age=60"}});}
}
