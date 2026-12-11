import type {CityItem} from "./discovery.ts";
import {pointInBoundary} from "./city-services.ts";
import type {Geometry} from "./map.ts";
export type NearbyOrigin={coordinates:[number,number];kind:"device"|"map";accuracyM?:number};
export const NEARBY_RADIUS_M=2000;
const radians=(v:number)=>v*Math.PI/180;
export function validCoordinate(v:unknown):v is [number,number]{return Array.isArray(v)&&v.length>=2&&typeof v[0]==="number"&&typeof v[1]==="number"&&v.slice(0,2).every(Number.isFinite)&&Math.abs(v[0])<=180&&Math.abs(v[1])<=90;}
export function pointDistance(a:number[],b:number[]):number{const lat=radians(b[1]-a[1]),lon=radians(b[0]-a[0]),h=Math.sin(lat/2)**2+Math.cos(radians(a[1]))*Math.cos(radians(b[1]))*Math.sin(lon/2)**2;return 6371008.8*2*Math.asin(Math.min(1,Math.sqrt(h)));}
export function distanceToGeometry(origin:[number,number],geometry:Geometry|null):number{
 if(!geometry)return Infinity;
 if(geometry.type==="Point")return validCoordinate(geometry.coordinates)?pointDistance(origin,geometry.coordinates):Infinity;
 if(geometry.type==="GeometryCollection")return Math.min(Infinity,...(geometry.geometries||[]).map(g=>distanceToGeometry(origin,g)));
 if(["Polygon","MultiPolygon"].includes(geometry.type)&&pointInBoundary(origin,geometry))return 0;
 const lines:number[][][]=[];
 if(geometry.type==="LineString"||geometry.type==="MultiPoint")lines.push(geometry.coordinates);
 if(geometry.type==="Polygon"||geometry.type==="MultiLineString")lines.push(...geometry.coordinates);
 if(geometry.type==="MultiPolygon")for(const polygon of geometry.coordinates)lines.push(...polygon);
 let best=Infinity;const sx=111195*Math.cos(radians(origin[1])),sy=111195;
 for(const line of lines){for(let i=0;i<line.length;i++){const a=line[i];if(!validCoordinate(a))continue;best=Math.min(best,pointDistance(origin,a));if(i===0||geometry.type==="MultiPoint"||!validCoordinate(line[i-1]))continue;const b=line[i-1],ax=(a[0]-origin[0])*sx,ay=(a[1]-origin[1])*sy,bx=(b[0]-origin[0])*sx,by=(b[1]-origin[1])*sy,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(ax+t*dx,ay+t*dy));}}
 return best;
}
export function distanceLabel(m:number):string{return m<1000?`${Math.max(0,Math.round(m/50)*50)} m`:`${(m/1000).toFixed(1)} km`;}
export function nearbyItems(items:CityItem[],origin:NearbyOrigin,radius=NEARBY_RADIUS_M){const sorted=items.map(item=>({...item,distanceM:distanceToGeometry(origin.coordinates,item.geometry)})).filter(item=>Number.isFinite(item.distanceM)).sort((a,b)=>a.distanceM-b.distanceM||a.title.localeCompare(b.title));const local=sorted.filter(i=>i.distanceM<=radius),fallback=!local.length&&sorted.length>0;return {items:(local.length?local:sorted.slice(0,12)).map(i=>({...i,distanceLabel:distanceLabel(i.distanceM)})),fallback};}
export function nearbyBounds(origin:NearbyOrigin,radius=NEARBY_RADIUS_M):[number,number,number,number]{const [lon,lat]=origin.coordinates,dy=radius/111195,dx=dy/Math.cos(radians(lat));return[lon-dx,lat-dy,lon+dx,lat+dy];}
export function locationErrorLabel(code:number):string{return code===1?"Location access is off":code===3?"Location timed out":"Location unavailable";}
