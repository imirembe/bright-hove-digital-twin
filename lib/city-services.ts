import type {CityItem} from "./discovery";
import type {Geometry,MapFeature} from "./map";

export type TideReading={observedAt:string;value:number};
export type TideGauge={id:string;title:string;geometry:Geometry;stationId:string;measureId:string;sourceUrl:string;apiUrl:string;historyApiUrl:string;observedAt:string;value:number;unit:string;valueType:string;periodSeconds:number;description:string;locationNote:string;checkedAt:string;attribution:string;history:TideReading[]};
export type Landmark={id:string;title:string;geometry:Geometry;outline:Geometry;officialUrl:string;sourceUrl:string;sourceDate:string;checkedAt:string;description:string;locationNote:string;attribution:string};
export type RailService={id:string;scheduled:string;expected:string|null;place:string;operator:string;scheduledPlatform:string|null;livePlatform:string|null;status:string;cancelled:boolean;reason:string|null;dayOffset:number};
export type RailBoard={station:string;kind:"departures"|"arrivals";date:string;checkedAt:string;source:string;feedTimestamp:string|null;services:RailService[]};
export type RailStation={crs:string;name:string;geometry:Geometry;sourceUrl:string;officialUrl:string;checkedAt:string};
export type RailBoards={departures?:RailBoard;arrivals?:RailBoard};
export const timeOfDay=(value:string)=>new Date(value).toLocaleTimeString("en-GB",{timeZone:"Europe/London",hour:"2-digit",minute:"2-digit"});
export function freshObservation(observedAt:string,now=new Date(),minutes=60){const age=now.getTime()-Date.parse(observedAt);return Number.isFinite(age)&&age>=-120000&&age<=minutes*60000;}
export function normaliseTide(raw:any,history:any,previous:TideGauge,checkedAt:string):TideGauge{
  const measures=Array.isArray(raw?.items)?raw.items:[raw?.items];
  const measure=measures.find((m:any)=>String(m?.["@id"]||"").split("/").pop()===previous.measureId&&m.unitName==="mAOD");
  const reading=measure?.latestReading;
  if(!reading||typeof reading.value!=="number"||!Number.isFinite(reading.value)||!Number.isFinite(Date.parse(reading.dateTime)))throw new Error("Sea-level observation unavailable");
  if(!Array.isArray(history?.items))throw new Error("Sea-level history unavailable");
  const points=new Map<string,TideReading>();
  for(const r of history.items){if(String(r.measure||"").split("/").pop()!==previous.measureId||typeof r.value!=="number"||!Number.isFinite(r.value)||!Number.isFinite(Date.parse(r.dateTime)))continue;points.set(r.dateTime,{observedAt:r.dateTime,value:r.value});}
  points.set(reading.dateTime,{observedAt:reading.dateTime,value:reading.value});
  return {...previous,checkedAt,observedAt:reading.dateTime,value:reading.value,history:[...points.values()].sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt)).slice(-200)};
}
const hhmm=(v:unknown):string|null=>typeof v==="string"&&/^\d{2}:?\d{2}$/.test(v)?`${v.replace(":","").slice(0,2)}:${v.replace(":","").slice(2)}`:null;
export function normaliseRail(raw:any,station:string,kind:"departures"|"arrivals",checkedAt:string):RailBoard{
  // Railinfo uses its shared 'departures' DTO on both endpoints. On the arrivals
  // endpoint public_dep is the arrival clock and destination is the origin.
  // This was independently checked against official board service IDs/times.
  const rows=raw?.[kind]||(raw?.kind===kind?raw.departures:undefined);
  if(raw?.crs!==station||!Array.isArray(rows)||!/^\d{4}-\d{2}-\d{2}$/.test(raw.date))throw new Error("Invalid rail board");
  const services:RailService[]=rows.flatMap((r:any,index:number)=>{
    const shared=kind==="departures"||!Array.isArray(raw.arrivals);
    const scheduled=hhmm(shared?r.public_dep:r.public_arr);if(!scheduled)return[];
    const rawExpected=shared?r.etd:r.eta;
    return[{id:String(r.live_train_id||r.signalling_id||index),scheduled,expected:hhmm(rawExpected),place:String((shared?r.destination:r.origin)||"Not supplied"),operator:String(r.operator||"Operator not supplied"),scheduledPlatform:r.sched_platform==null?null:String(r.sched_platform),livePlatform:r.live_platform==null?null:String(r.live_platform),status:String(r.status||"scheduled"),cancelled:r.cancelled===true,reason:r.reason?String(r.reason):null,dayOffset:Number.isInteger(r.day)?r.day:0}];
  });
  const timestamp=raw.generated_at||raw.updated_at||raw.timestamp;
  return{station,kind,date:raw.date,checkedAt,source:String(raw.source||"railinfo"),feedTimestamp:typeof timestamp==="string"&&Number.isFinite(Date.parse(timestamp))?timestamp:null,services};
}
export function landmarkItem(l:Landmark):CityItem{return{id:`landmark:${l.id}`,kind:"heritage",markerIcon:"landmark",serviceType:"landmark",title:l.title,summary:l.description,sourceName:"OpenStreetMap · landmark",sourceUrl:l.officialUrl,locationSourceUrl:l.sourceUrl,checkedAt:l.checkedAt,geometry:l.geometry,locationName:l.title,locationNote:l.locationNote,attribution:l.attribution,tags:["Permanent landmark"],facts:[{label:"Map data",value:"© OpenStreetMap contributors · ODbL"}]};}
export function tideItem(g:TideGauge):CityItem{return{id:g.id,kind:"nature",markerIcon:"tide",serviceType:"tide",title:`${g.title} · sea level`,summary:g.description,sourceName:"Environment Agency",sourceUrl:g.sourceUrl,checkedAt:g.checkedAt,geometry:g.geometry,locationName:g.title,locationNote:g.locationNote,attribution:g.attribution,tags:["Observed sea level","Tides","Nearby gauge"],facts:[{label:"Datum",value:"Metres relative to Ordnance Datum Newlyn (mAOD)"},{label:"Measurement",value:g.valueType==="mean"?"15-minute mean":"Instantaneous · 15-minute sampling"}]};}
export function stationItem(s:RailStation):CityItem{return{id:`station:${s.crs}`,kind:"travel",markerIcon:"train",serviceType:"rail",stationCode:s.crs,title:`${s.name} station`,summary:"Choose arrivals or departures below. Scheduled times and platforms are shown separately from live estimates.",sourceName:"railinfo · Network Rail & National Rail open feeds",sourceUrl:s.officialUrl,checkedAt:s.checkedAt,geometry:s.geometry,locationName:s.name,locationNote:"Station point from railinfo's published station coordinates. No train position is inferred from its timetable.",tags:["Rail station","Trains","Arrivals","Departures"]};}
export function busItem(f:MapFeature):CityItem{const p=f.properties;return{id:p.id,kind:"travel",markerIcon:"bus",serviceType:"bus",route:p.route,operatorRef:p.operatorRef,bearing:p.bearing,destination:p.destination,origin:p.origin,direction:p.direction,title:`Bus ${String(p.route||"service")}`,summary:p.summary,sourceName:"Department for Transport · Bus Open Data Service",sourceUrl:p.sourceUrl,checkedAt:p.checkedAt,geometry:f.geometry,locationName:String(p.destination||"Recorded vehicle position"),tags:["Observed bus position","Buses","Public transport"],observedAt:p.observedAt,facts:p.facts,locationNote:"Position reported by the operator. Markers move only when a newer observation is received; they are not extrapolated along a timetable."};}
export function pointInBoundary(point:number[],geometry:Geometry):boolean{
  const inside=(ring:number[][])=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
  const polygon=(rings:number[][][])=>rings.length>0&&inside(rings[0])&&!rings.slice(1).some(inside);
  if(geometry.type==="Polygon")return polygon(geometry.coordinates);if(geometry.type==="MultiPolygon")return geometry.coordinates.some(polygon);return false;
}
