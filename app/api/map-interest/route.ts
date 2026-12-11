import {env} from "cloudflare:workers";
import {validInterestKey} from "../../../lib/map-interest";
import {hashInterestVisitor,readMapInterest,recordMapInterest} from "../../../lib/map-interest-store";
const headers={"Content-Type":"application/json","Cache-Control":"no-store"};
export async function GET(){try{return Response.json(await readMapInterest(env.MAP_INTEREST),{headers});}catch{return Response.json({error:"Recent map interest is unavailable."},{status:503,headers});}}
export async function POST(request:Request){
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin||request.headers.get("sec-fetch-site")==="cross-site")return Response.json({error:"Use the map to record interest."},{status:403,headers});
 if(!request.headers.get("content-type")?.startsWith("application/json")||Number(request.headers.get("content-length"))>4096)return Response.json({error:"Invalid interest record."},{status:400,headers});
 try{
  const reader=request.body?.getReader();if(!reader)throw new Error();let text="",bytes=0;const decoder=new TextDecoder();try{while(true){const p=await reader.read();if(p.done)break;bytes+=p.value.length;if(bytes>4096)throw new Error();text+=decoder.decode(p.value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
  const data=JSON.parse(text);if(!validInterestKey(data.key)||typeof data.visitor!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(data.visitor)||!["view","save"].includes(data.action)||data.action==="save"&&typeof data.saved!=="boolean")throw new Error();
  try{const recorded=await recordMapInterest(env.MAP_INTEREST,data.key,await hashInterestVisitor(data.visitor),data.action,data.saved===true);return Response.json({recorded},{status:recorded?200:429,headers});}catch{return Response.json({error:"Recent map interest could not be saved."},{status:503,headers});}
 }catch{return Response.json({error:"Invalid interest record."},{status:400,headers});}
}
