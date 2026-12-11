import type {CityItem} from "./discovery.ts";
import type {FeatureCollection,Geometry,MapFeature} from "./map.ts";
export type CycleFacility="lane"|"track"|"shared-use";
export type CycleLaneSnapshot={checkedAt:string;sourceDate:string;sourceName:string;sourceUrl:string;licence:string;licenceUrl:string;attribution:string;coverage:string[];counts:Record<CycleFacility|"total",number>;features:FeatureCollection};
type Tags=Record<string,string>;
const laneValues=new Set(["lane","opposite_lane"]),trackValues=new Set(["track","opposite_track"]);
/** Physical infrastructure tags only. A route relation or general cycling permission is not a cycle lane. */
export function cycleFacility(tags:Tags):{type:CycleFacility;label:string;separation:string}|null{
 if(["proposed","construction","abandoned","disused","razed"].includes(tags.highway)||tags.proposed||tags.construction||["private","no"].includes(tags.access)||tags.bicycle==="no")return null;
 const entries=Object.entries(tags).filter(([key])=>["cycleway","cycleway:left","cycleway:right","cycleway:both"].includes(key)),values=entries.map(([,value])=>value);
 if(values.some(value=>laneValues.has(value)))return{type:"lane",label:"On-road cycle lane",separation:"Painted lane; physical protection not established"};
 if(values.some(value=>trackValues.has(value)))return{type:"track",label:"Separated cycle track",separation:"Mapped as track alongside the road"};
 if(tags.highway==="cycleway"){
  if(["yes","designated","permissive"].includes(tags.foot)&&tags.segregated!=="yes")return{type:"shared-use",label:"Shared-use cycle path",separation:"Shared with pedestrians"};
  return{type:"track",label:"Cycle track",separation:tags.segregated==="yes"?"Cycling and walking sections separated":"Separate path; protection at junctions not established"};
 }
 if(["path","footway","bridleway"].includes(tags.highway)&&["yes","designated"].includes(tags.bicycle))return tags.segregated==="yes"||tags.foot==="no"?{type:"track",label:"Cycle track",separation:tags.foot==="no"?"Mapped cycling path":"Cycling and walking sections separated"}:{type:"shared-use",label:"Shared-use cycle path",separation:"Shared path; not a dedicated cycle lane"};
 return null;
}
function validLine(value:unknown):value is number[][]{return Array.isArray(value)&&value.length>=2&&value.length<=50000&&value.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=-.31&&p[0]<=.1&&p[1]>=50.79&&p[1]<=50.93);}
function validGeometry(value:unknown):value is Geometry{if(!value||typeof value!=="object")return false;const g=value as Geometry;return g.type==="LineString"?validLine(g.coordinates):g.type==="MultiLineString"&&Array.isArray(g.coordinates)&&g.coordinates.length>0&&g.coordinates.every(validLine);}
function lengthM(geometry:Geometry):number{const lines=geometry.type==="LineString"?[geometry.coordinates]:geometry.coordinates;let distance=0;const rad=(v:number)=>v*Math.PI/180;for(const line of lines)for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],lat=rad(b[1]-a[1]),lon=rad(b[0]-a[0]),h=Math.sin(lat/2)**2+Math.cos(rad(a[1]))*Math.cos(rad(b[1]))*Math.sin(lon/2)**2;distance+=2*6371000*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}return Math.round(distance);}
export function cycleDirection(tags:Tags):string{
 if(Object.values(tags).some(v=>v==="opposite_lane"||v==="opposite_track"))return"Contra-flow section";
 if(tags["oneway:bicycle"]==="no"||tags["cycleway:oneway"]==="no"||tags.oneway==="no")return"Two-way cycling mapped";
 if(tags.oneway==="yes"||tags["oneway:bicycle"]==="yes")return"One-way as mapped";
 if(["lane","track"].includes(tags["cycleway:both"]))return"Facilities on both sides";
 return"Direction not specified";
}
export function normalizeCycleLanes(raw:unknown,checkedAt=new Date().toISOString()):CycleLaneSnapshot{
 const data=raw as {sourceDate?:unknown;ways?:unknown[]};if(!data||!Array.isArray(data.ways)||typeof data.sourceDate!=="string"||!Number.isFinite(Date.parse(data.sourceDate)))throw new Error("Invalid cycle extract");
 const seen=new Set<number>(),features:MapFeature[]=[];
 for(const row of data.ways.slice(0,20000)){
  if(!row||typeof row!=="object")continue;const way=row as {id:number;tags?:Tags;geometry?:unknown};
  if(!Number.isSafeInteger(way.id)||way.id<=0||seen.has(way.id)||!way.tags||!validGeometry(way.geometry))continue;
  const facility=cycleFacility(way.tags);if(!facility)continue;const metres=lengthM(way.geometry);if(metres<2)continue;seen.add(way.id);
  const id=`cycle:osm-way-${way.id}`,name=way.tags.name||way.tags["name:en"]||way.tags.ref||facility.label,direction=cycleDirection(way.tags);
  features.push({type:"Feature",id,geometry:way.geometry,properties:{id,layerId:"cycle-lanes",title:name,summary:facility.separation,sourceUrl:`https://www.openstreetmap.org/way/${way.id}`,sourceDate:data.sourceDate,checkedAt,temporalKind:"context",status:"Mapped infrastructure",colour:facility.type==="shared-use"?"#389782":facility.type==="track"?"#007f78":"#087dcc",iconKind:"cycle",facilityType:facility.type,facilityLabel:facility.label,separation:facility.separation,direction,lengthM:metres,locationName:way.tags.name||way.tags["name:en"]||"Brighton & Hove",locationNote:way.tags.highway==="cycleway"||["path","footway","bridleway"].includes(way.tags.highway)?"Original OpenStreetMap path geometry; not a live closure or surface inspection.":"Original OpenStreetMap road centreline with cycling-facility tags; line does not locate the exact lane edge. Not a live closure or surface inspection.",osmType:"way",osmId:way.id,osmTags:way.tags,licence:"Open Database Licence (ODbL) 1.0",attribution:"© OpenStreetMap contributors. Extracts by Geofabrik.",facts:[{label:"Facility",value:facility.label},{label:"Length",value:metres>=1000?`${(metres/1000).toFixed(1)} km`:`${metres} m`},{label:"Direction",value:direction},...(way.tags.surface?[{label:"Mapped surface",value:way.tags.surface.replaceAll("_"," ")}]:[])]}});
 }
 features.sort((a,b)=>a.properties.title.localeCompare(b.properties.title)||String(a.id).localeCompare(String(b.id)));
 const counts={total:features.length,lane:0,track:0,"shared-use":0};for(const f of features)counts[f.properties.facilityType as CycleFacility]++;
 return{checkedAt,sourceDate:data.sourceDate,sourceName:"OpenStreetMap via Geofabrik",sourceUrl:"https://www.openstreetmap.org/copyright",licence:"Open Database Licence (ODbL) 1.0",licenceUrl:"https://opendatacommons.org/licenses/odbl/1-0/",attribution:"© OpenStreetMap contributors. Contains data from Geofabrik extracts, ODbL 1.0.",coverage:["Mapped cycle lanes, tracks and separately identified shared-use paths within Brighton & Hove. Source ways are split at original nodes outside the city; no guessed connecting segments.","Road-centreline cycling tags locate the street, not the exact lane edge. Separate paths retain native geometry.","Proposed, construction, private/no-access, cycle parking, hire docks, advisory route relations and shared-lane sharrows are excluded.","An OSM extract date is not the date every segment was surveyed. Data can be incomplete or outdated; this is not a routing or current-closure service."],counts,features:{type:"FeatureCollection",features}};
}
export function cycleLaneItems(snapshot:CycleLaneSnapshot):CityItem[]{return snapshot.features.features.map(f=>({id:f.properties.id,kind:"travel",serviceType:"cycle",markerIcon:"cycle",title:f.properties.title,summary:f.properties.summary,sourceName:snapshot.sourceName,sourceUrl:f.properties.sourceUrl,checkedAt:snapshot.checkedAt,sourceDate:snapshot.sourceDate,geometry:f.geometry,locationName:String(f.properties.locationName),locationNote:f.properties.locationNote,tags:["cycle lanes","cycling",String(f.properties.facilityLabel)],facts:f.properties.facts,facilityType:f.properties.facilityType,facilityLabel:f.properties.facilityLabel,separation:f.properties.separation,direction:f.properties.direction,lengthM:f.properties.lengthM,licence:snapshot.licence,attribution:snapshot.attribution}));}
