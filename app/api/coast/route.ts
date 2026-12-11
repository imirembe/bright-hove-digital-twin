import snapshot from "../../../data/map/coast.json";
import {normaliseTide,type TideGauge} from "../../../lib/city-services";
const KEY="https://brighton-public-data.internal/coast-v1";
let memory:{at:number;body:string}|undefined;
const edge=():Cache|undefined=>(globalThis.caches as any)?.default;
async function get(url:string){const r=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(9000)});if(!r.ok)throw new Error();const s=await r.text();if(s.length>500000)throw new Error();return JSON.parse(s);}
export async function GET(){
  const headers={"Content-Type":"application/json","Cache-Control":"public,max-age=900"};
  const cached=await edge()?.match(KEY);if(cached)return new Response(cached.body,{headers});
  if(memory&&Date.now()-memory.at<900000)return new Response(memory.body,{headers});
  const checkedAt=new Date().toISOString(),errors:string[]=[];
  // Fetch the last 36 hours, then the browser charts the London calendar day (including BST).
  const since=new Date(Date.now()-36*3600000).toISOString();
  const results=await Promise.allSettled((snapshot.observations as TideGauge[]).map(async g=>{
    const [raw,history]=await Promise.all([get(g.apiUrl),get(`https://environment.data.gov.uk/flood-monitoring/id/measures/${encodeURIComponent(g.measureId)}/readings?since=${encodeURIComponent(since)}&_sorted&_limit=200`)]);
    return normaliseTide(raw,history,g,checkedAt);
  }));
  const observations:TideGauge[]=[];results.forEach((r,i)=>{if(r.status==="fulfilled")observations.push(r.value);else errors.push(`${snapshot.observations[i].title} could not update.`);});
  if(!observations.length)return Response.json({error:"Sea-level feeds unavailable"},{status:503});
  const body=JSON.stringify({checkedAt,observations,errors});memory={at:Date.now(),body};const response=new Response(body,{headers});await edge()?.put(KEY,response.clone());return response;
}
