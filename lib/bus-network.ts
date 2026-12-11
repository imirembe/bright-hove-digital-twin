import type {FeatureCollection,MapFeature} from "./map.ts";

export const NETWORK_URL="https://data.discoverpassenger.com/operator/brightonhove";
export const GTFS_URL=NETWORK_URL+"/dataset/current/download/gtfs";
export const NETWORK_LICENCE="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";
export type BusRoute={id:string;name:string;operatorRef?:string;operatorName?:string;agencyId?:string;colour:string;headsigns:string[];scheduledTrips:number;stopIds:string[];sourceKind?:string;sourceDate?:string;sourceUrl?:string;regularDayTrips?:number;calendarScope?:string};
export type BusNetwork={checkedAt:string;serviceDate:string;sourceUrl:string;downloadUrl:string;licenceUrl:string;attribution:string;routes:BusRoute[];lines:FeatureCollection;stops:FeatureCollection;coverageNote:string};
type Row=Record<string,string>;
// GTFS agency identifiers differ from the vehicle feed's NOC identifiers.
// Verified against the Traveline National Operator Codes register.
export const NETWORK_OPERATORS:Record<string,{ref:string;name:string}>={BH:{ref:"BHBC",name:"Brighton & Hove"},COMT:{ref:"COMT",name:"Compass Travel"},MB:{ref:"METR",name:"Metrobus"}};
export const normalizeRoute=(value:unknown)=>typeof value==="string"||typeof value==="number"?String(value).trim().toUpperCase():"";
export const normalizeOperator=(value:unknown)=>typeof value==="string"?value.trim().toUpperCase():"";

const BOUNDS=[-.3,50.79,.1,50.93],MAX_ZIP=16*1024*1024,MAX_INFLATED=64*1024*1024;
const within=(p:number[])=>p.every(Number.isFinite)&&p[0]>=BOUNDS[0]&&p[0]<=BOUNDS[2]&&p[1]>=BOUNDS[1]&&p[1]<=BOUNDS[3];
export const networkDay=(date:Date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);

// A small CSV reader handles quoted commas, escaped quotes, CRLF and quoted newlines.
export function* csvRows(text:string):Generator<Row>{
  let row:string[]=[],value="",quoted=false,fieldStart=true,header:string[]|null=null;
  for(let i=0;i<=text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else quoted=false;}else if(c===undefined)throw new Error("Truncated quoted GTFS field");else value+=c;continue;}
    if(c==='"'&&fieldStart){quoted=true;fieldStart=false;continue;}
    if(c===','||c==='\n'||c==='\r'||c===undefined){row.push(value);value="";fieldStart=true;if(c===',')continue;if(c==='\r'&&text[i+1]==='\n')i++;
      if(!header){header=row.map((s,j)=>j===0?s.replace(/^\uFEFF/,""):s);}else if(row.some(Boolean)){if(row.length!==header.length)throw new Error("Malformed GTFS CSV row");yield Object.fromEntries(header.map((h,j)=>[h,row[j]]));}row=[];
    }else{value+=c;fieldStart=false;}
  }
}
function compactDate(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+"T12:00:00Z")))throw new Error("Invalid service date");return value.replaceAll("-","");}
export function activeServices(calendar:string,exceptions:string,serviceDate:string):Set<string>{
  const day=compactDate(serviceDate),weekday=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date(serviceDate+"T12:00:00Z").getUTCDay()],active=new Set<string>();
  for(const r of csvRows(calendar))if(r.start_date<=day&&r.end_date>=day&&r[weekday]==="1")active.add(r.service_id);
  for(const r of csvRows(exceptions))if(r.date===day){if(r.exception_type==="1")active.add(r.service_id);else if(r.exception_type==="2")active.delete(r.service_id);}
  return active;
}
function routeColour(name:string,provided:string){
  // White/near-white is the operator feed's placeholder, so use an accessible app palette.
  if(/^[\da-f]{6}$/i.test(provided)){const nums=provided.match(/../g)!.map(x=>parseInt(x,16));if(Math.max(...nums)<225&&Math.min(...nums)<180)return '#'+provided;}
  const palette=["#98529a","#176f89","#b15722","#37794e","#365aa2","#ae3b65","#736329","#167a75"];
  return palette[([...name].reduce((n,c)=>(n*31+c.charCodeAt(0))|0,0)>>>0)%palette.length];
}
// Preserve shape order and separate excursions beyond the city window; never join disconnected segments.
function citySegments(points:number[][]):number[][][]{const result:number[][][]=[];let part:number[][]=[];for(const p of points){if(within(p)){if(!part.length||p[0]!==part.at(-1)![0]||p[1]!==part.at(-1)![1])part.push(p);}else if(part.length){if(part.length>1)result.push(part);part=[];}}if(part.length>1)result.push(part);return result;}
function simplify(points:number[][]):number[][]{if(points.length<3)return points;const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]],tolerance=0.000035**2;while(stack.length){const [a,b]=stack.pop()!,p=points[a],q=points[b],dx=q[0]-p[0],dy=q[1]-p[1],length=dx*dx+dy*dy;let far=-1,max=tolerance;for(let i=a+1;i<b;i++){const v=points[i],t=length?Math.max(0,Math.min(1,((v[0]-p[0])*dx+(v[1]-p[1])*dy)/length)):0,d=(v[0]-p[0]-t*dx)**2+(v[1]-p[1]-t*dy)**2;if(d>max){max=d;far=i;}}if(far>=0){keep.add(far);stack.push([a,far],[far,b]);}}return [...keep].sort((a,b)=>a-b).map(i=>points[i]);}
function feature(id:string,title:string,geometry:MapFeature["geometry"],checkedAt:string,serviceDate:string,extra:Row|Record<string,unknown>):MapFeature{return{type:"Feature",id,geometry,properties:{id,layerId:"bus-network",title,summary:"Published scheduled route; live diversions may differ.",sourceUrl:NETWORK_URL,sourceDate:serviceDate,checkedAt,temporalKind:"context",...extra}};}

export async function buildBusNetwork(read:(name:string)=>Promise<string>,checkedAt=new Date().toISOString(),serviceDate=networkDay(new Date(checkedAt))):Promise<BusNetwork>{
  const active=activeServices(await read("calendar.txt"),await read("calendar_dates.txt"),serviceDate),routes=new Map<string,BusRoute>(),trips=new Map<string,{route:string;shape:string}>(),shapes=new Map<string,Set<string>>();
  for(const r of csvRows(await read("routes.txt")))if(r.route_type==="3"&&NETWORK_OPERATORS[r.agency_id])routes.set(r.route_id,{id:r.route_id,name:r.route_short_name,operatorRef:NETWORK_OPERATORS[r.agency_id].ref,operatorName:NETWORK_OPERATORS[r.agency_id].name,agencyId:r.agency_id,colour:routeColour(r.route_short_name,r.route_color),headsigns:[],scheduledTrips:0,stopIds:[]});
  for(const t of csvRows(await read("trips.txt"))){const r=routes.get(t.route_id);if(!r||!active.has(t.service_id))continue;r.scheduledTrips++;if(t.trip_headsign&&!r.headsigns.includes(t.trip_headsign))r.headsigns.push(t.trip_headsign);trips.set(t.trip_id,{route:t.route_id,shape:t.shape_id});if(t.shape_id){const set=shapes.get(t.shape_id)||new Set<string>();set.add(t.route_id);shapes.set(t.shape_id,set);}}
  const stopRoutes=new Map<string,Set<string>>();
  for(const s of csvRows(await read("stop_times.txt"))){const trip=trips.get(s.trip_id);if(!trip||s.pickup_type==="1"&&s.drop_off_type==="1")continue;const set=stopRoutes.get(s.stop_id)||new Set<string>();set.add(trip.route);stopRoutes.set(s.stop_id,set);}
  const stops:MapFeature[]=[];
  for(const s of csvRows(await read("stops.txt"))){const rs=stopRoutes.get(s.stop_id),point=[Number(s.stop_lon),Number(s.stop_lat)];if(!rs||!s.stop_lon||!s.stop_lat||!within(point))continue;for(const id of rs)routes.get(id)!.stopIds.push(s.stop_id);stops.push(feature(`bus-stop:${s.stop_id}`,s.stop_name,{type:"Point",coordinates:point},checkedAt,serviceDate,{stopId:s.stop_id,routeIds:[...rs],routeNames:[...rs].map(id=>routes.get(id)!.name),summary:"Scheduled stop. Check the operator for closures and live departures."}));}
  const points=new Map<string,{sequence:number;point:number[]}[]>();
  for(const s of csvRows(await read("shapes.txt"))){if(!shapes.has(s.shape_id))continue;const point=[Number(s.shape_pt_lon),Number(s.shape_pt_lat)],sequence=Number(s.shape_pt_sequence);if(!s.shape_pt_lon||!s.shape_pt_lat||!point.every(Number.isFinite)||!Number.isFinite(sequence))continue;const list=points.get(s.shape_id)||[];list.push({sequence,point});points.set(s.shape_id,list);}
  const lines:MapFeature[]=[];
  for(const [shape,rs] of shapes){const segments=citySegments((points.get(shape)||[]).sort((a,b)=>a.sequence-b.sequence).map(v=>v.point)).map(simplify);if(!segments.length)continue;for(const routeId of rs){const r=routes.get(routeId)!;lines.push(feature(`bus-route:${routeId}:${shape}`,`Route ${r.name}`,{type:"MultiLineString",coordinates:segments},checkedAt,serviceDate,{routeId,routeName:r.name,colour:r.colour,operatorRef:r.operatorRef}));}}
  const ids=new Set(lines.map(f=>String(f.properties.routeId)));
  return{checkedAt,serviceDate,sourceUrl:NETWORK_URL,downloadUrl:GTFS_URL,licenceUrl:NETWORK_LICENCE,attribution:"Network © Brighton & Hove, Compass Travel and Metrobus. Stops © operators and Department for Transport. OGL v3.",routes:[...routes.values()].filter(r=>ids.has(r.id)).sort((a,b)=>a.name.localeCompare(b.name,"en",{numeric:true})),lines:{type:"FeatureCollection",features:lines},stops:{type:"FeatureCollection",features:stops},coverageNote:"Scheduled Brighton & Hove, Compass Travel and Metrobus routes for the service date, clipped to the city map window. Includes scheduled variants; does not incorporate live diversions. Operator identity is matched before route number."};
}
export async function parseGtfsZip(input:Uint8Array,checkedAt=new Date().toISOString(),serviceDate=networkDay(new Date(checkedAt))):Promise<BusNetwork>{
  if(input.length>MAX_ZIP||input.length<22)throw new Error("GTFS archive size invalid");const view=new DataView(input.buffer,input.byteOffset,input.byteLength),decoder=new TextDecoder();let end=-1;
  for(let at=input.length-22;at>=Math.max(0,input.length-65557);at--)if(view.getUint32(at,true)===0x06054b50){end=at;break;}
  if(end<0||view.getUint16(end+4,true)!==0||view.getUint16(end+6,true)!==0)throw new Error("GTFS ZIP directory missing");
  const count=view.getUint16(end+10,true),size=view.getUint32(end+12,true),start=view.getUint32(end+16,true);if(start+size>end||count>100)throw new Error("GTFS directory bounds invalid");
  const files=new Map<string,{offset:number;size:number;inflated:number;method:number}>();let cursor=start,total=0;
  for(let i=0;i<count;i++){if(cursor+46>start+size||view.getUint32(cursor,true)!==0x02014b50)throw new Error("GTFS entry missing");const flags=view.getUint16(cursor+8,true),method=view.getUint16(cursor+10,true),compressed=view.getUint32(cursor+20,true),inflated=view.getUint32(cursor+24,true),nameLength=view.getUint16(cursor+28,true),extra=view.getUint16(cursor+30,true),comment=view.getUint16(cursor+32,true),offset=view.getUint32(cursor+42,true);if(flags&1||![0,8].includes(method)||cursor+46+nameLength+extra+comment>start+size||offset+30>start||inflated>MAX_INFLATED)throw new Error("Unsupported GTFS entry");const name=decoder.decode(input.subarray(cursor+46,cursor+46+nameLength));if(files.has(name))throw new Error("Duplicate GTFS entry");if(view.getUint32(offset,true)!==0x04034b50)throw new Error("Missing GTFS local header");const dataOffset=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);if(dataOffset+compressed>start)throw new Error("Truncated GTFS entry");files.set(name,{offset:dataOffset,size:compressed,inflated,method});cursor+=46+nameLength+extra+comment;}
  async function read(name:string){const file=files.get(name);if(!file){if(name==="calendar.txt"||name==="calendar_dates.txt")return "";throw new Error(`Missing GTFS ${name}`);}const bytes=input.slice(file.offset,file.offset+file.size);let stream=new Blob([bytes]).stream();if(file.method===8)stream=stream.pipeThrough(new DecompressionStream("deflate-raw"));const reader=stream.getReader(),chunks:string[]=[],decode=new TextDecoder();let length=0;try{while(true){const r=await reader.read();if(r.done)break;length+=r.value.length;total+=r.value.length;if(length>file.inflated||total>MAX_INFLATED)throw new Error("GTFS inflation limit exceeded");chunks.push(decode.decode(r.value,{stream:true}));}if(length!==file.inflated)throw new Error("Truncated GTFS data");chunks.push(decode.decode());return chunks.join("");}finally{await reader.cancel().catch(()=>{});}}
  return buildBusNetwork(read,checkedAt,serviceDate);
}
export function matchesNetworkBus(properties:Record<string,unknown>,route:BusRoute|undefined){
 if(!route)return true;
 const operator=route.operatorRef||NETWORK_OPERATORS[route.agencyId||route.id.split(":")[0]]?.ref;
 return !!operator&&normalizeOperator(properties.operatorRef)===normalizeOperator(operator)&&normalizeRoute(properties.route)===normalizeRoute(route.name);
}
export function routeForVehicle(network:BusNetwork,properties:Record<string,unknown>):BusRoute|undefined{return network.routes.find(route=>matchesNetworkBus(properties,route));}
