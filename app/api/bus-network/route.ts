import {GTFS_URL,networkDay,parseGtfsZip} from "../../../lib/bus-network";
import additional from "../../../data/map/additional-bus-network.json";
import {mergeBusNetworks,type AdditionalBusNetwork} from "../../../lib/additional-bus-network";
const TTL=6*60*60*1000,KEY="https://brighton-public-data.internal/bus-network-v3-stagecoach";
const edge=():Cache|undefined=>(globalThis.caches as any)?.default;
let memory:{at:number;day:string;body:string}|undefined,pending:Promise<string>|undefined;
async function update(){
  const response=await fetch(GTFS_URL,{signal:AbortSignal.timeout(25000),headers:{Accept:"application/zip"}});
  if(!response.ok||!response.body||Number(response.headers.get("content-length"))>16*1024*1024)throw new Error("Network feed unavailable");
  const reader=response.body.getReader(),parts:Uint8Array[]=[];let size=0;
  try{while(true){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>16*1024*1024)throw new Error("Network download too large");parts.push(p.value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
  const now=new Date(),snapshot=mergeBusNetworks(await parseGtfsZip(bytes,now.toISOString()),additional as unknown as AdditionalBusNetwork,networkDay(now)),body=JSON.stringify(snapshot);memory={at:Date.now(),day:snapshot.serviceDate,body};return body;
}
export async function GET(){
  const day=networkDay(new Date()),key=KEY+"/"+day,headers={"Content-Type":"application/json","Cache-Control":"public,max-age=300"};
  const cached=await edge()?.match(key);if(cached)return new Response(cached.body,{headers});
  if(memory&&memory.day===day&&Date.now()-memory.at<TTL)return new Response(memory.body,{headers});
  try{if(!pending)pending=update().finally(()=>{pending=undefined;});const response=new Response(await pending,{headers});await edge()?.put(key,new Response(response.clone().body,{headers:{...headers,"Cache-Control":"public,max-age=21600"}}));return response;}
  catch{return Response.json({error:"The scheduled bus network could not refresh. Retain the last checked network and its service date."},{status:503,headers:{"Cache-Control":"public,max-age=60"}});}
}
