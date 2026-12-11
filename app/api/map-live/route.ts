import base from "../../../data/map/live-base.json";
import {FLOOD_URL,RAIN_URL,normalizeFloodAlerts,normalizeRainfall} from "../../../lib/map-live";
import type {MapFeature,MapLayer} from "../../../lib/map";

const KEY="https://brighton-public-data.internal/environment-v1";
const maxAge=15*60*1000;
let memory:{at:number;body:string}|undefined;
function edgeCache():Cache|undefined{return(globalThis.caches as any)?.default;}
async function fetchJson(url:string){const response=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(9000)});if(!response.ok)throw new Error(`Source returned ${response.status}`);const text=await response.text();if(text.length>1500000)throw new Error("Source response was unexpectedly large.");return JSON.parse(text);}
export async function GET(){
  const headers={"Content-Type":"application/json","Cache-Control":"public, max-age=900"};
  const cached=await edgeCache()?.match(KEY);if(cached)return new Response(cached.body,{headers});
  if(memory&&Date.now()-memory.at<maxAge)return new Response(memory.body,{headers});
  const checkedAt=new Date().toISOString(),layers:MapLayer[]=[],features:MapFeature[]=[],errors:string[]=[];
  const layer=(id:string)=>base.layers.find(l=>l.id===id) as unknown as MapLayer;
  const results=await Promise.allSettled([fetchJson(FLOOD_URL),fetchJson(RAIN_URL)]);
  try{if(results[0].status!=="fulfilled")throw new Error("unavailable");const l=layer("flood-alerts");const records=normalizeFloodAlerts(results[0].value,base.features as unknown as MapFeature[],l,checkedAt);layers.push({...l,count:records.length,checkedAt,coverageNote:"Current API check, limited to the four published city warning/alert area codes in this map. Neighbouring warnings are excluded. An empty result does not mean no flood risk."});features.push(...records);}catch{errors.push("Flood warnings could not be checked.");}
  try{if(results[1].status!=="fulfilled")throw new Error("unavailable");const l=layer("rainfall-monitoring"),p=base.features.find(f=>f.properties.layerId==="rainfall-monitoring") as unknown as MapFeature;features.push(normalizeRainfall(results[1].value,p,checkedAt));layers.push({...l,checkedAt});}catch{errors.push("Rainfall reading could not be checked.");}
  if(!layers.length)return Response.json({error:"Environment feeds could not be checked. Saved source dates are unchanged."},{status:503});
  const body=JSON.stringify({checkedAt,layers,features:{type:"FeatureCollection",features},errors});
  memory={at:Date.now(),body};const response=new Response(body,{headers});await edgeCache()?.put(KEY,response.clone());return response;
}
