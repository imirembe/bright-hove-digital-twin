import initial from "../../../data/map/initial.json";
import {BODS_BULK_URL,parseBodsZip} from "../../../lib/buses";
import {pointInBoundary} from "../../../lib/city-services";
const KEY="https://brighton-public-data.internal/buses-v1";
const edge=():Cache|undefined=>(globalThis.caches as any)?.default;
let memory:{at:number;body:string}|undefined,pending:Promise<string>|undefined;
async function archive(response:Response){
  if(!response.body)throw new Error("Empty bus download");
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>16*1024*1024)throw new Error("Bus download exceeded size limit");chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}return bytes;
}
async function update(){
  const r=await fetch(BODS_BULK_URL,{signal:AbortSignal.timeout(18000),headers:{Accept:"application/zip"}});if(!r.ok||Number(r.headers.get("content-length"))>16*1024*1024)throw new Error("Bus download unavailable");
  // The national ZIP is inflated and parsed incrementally; browsers receive only city vehicles.
  const snapshot=await parseBodsZip(await archive(r));
  snapshot.features.features=snapshot.features.features.filter(f=>initial.boundary.features.some(area=>pointInBoundary(f.geometry.coordinates,area.geometry)));
  snapshot.layer.count=snapshot.features.features.length;
  snapshot.layer.coverageNote="Operator-reported positions inside the Brighton & Hove boundary, observed within five minutes. Operators not reporting to BODS are absent.";
  const body=JSON.stringify(snapshot);memory={at:Date.now(),body};return body;
}
export async function GET(){
  const headers={"Content-Type":"application/json","Cache-Control":"public,max-age=60"};
  const cached=await edge()?.match(KEY);if(cached)return new Response(cached.body,{headers});
  if(memory&&Date.now()-memory.at<60000)return new Response(memory.body,{headers});
  try{if(!pending)pending=update().finally(()=>{pending=undefined;});const body=await pending,response=new Response(body,{headers});await edge()?.put(KEY,response.clone());return response;}
  catch{return Response.json({error:"Bus positions could not refresh. Check the source before travelling."},{status:503,headers:{"Cache-Control":"public,max-age=30"}});}
}
