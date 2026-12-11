import {geometryBounds,type MapFeature} from "./map.ts";
import {pointKey} from "./map-markers.ts";
import type {CityItem} from "./discovery.ts";
export function isMeetup(item:CityItem):boolean{return !item.serviceType&&!item.layerId&&["event","activity"].includes(item.kind)&&(item.communityActivity===true||/\bmeetup|knitt|crochet|board game|chess club|walking group|running club|book club|repair caf|social group|hobb/i.test([item.title,...item.tags].join(" ")));}
/** Select a point (and only truly co-located records), or the smallest clicked area. */
export function specificMapSelection(hits:{properties?:Record<string,unknown>}[],all:MapFeature[]):MapFeature[]{
 const ids=[...new Set(hits.map(h=>String(h.properties?.id||"")).filter(Boolean))],direct=ids.map(id=>all.find(f=>f.properties.id===id)).filter(Boolean) as MapFeature[];
 const point=direct.find(f=>f.geometry.type==="Point");if(point){const key=pointKey(point);return [point,...all.filter(f=>f!==point&&f.properties.id!==point.properties.id&&f.geometry.type==="Point"&&pointKey(f)===key)];}
 const size=(f:MapFeature)=>{const b=geometryBounds(f.geometry);return b?Math.abs((b[2]-b[0])*(b[3]-b[1])):Infinity;};
 const sorted=direct.sort((a,b)=>size(a)-size(b));return sorted.length?[sorted[0]]:[];
}
export function bearingLabel(value:unknown):string|null{if(typeof value!=="number"||!Number.isFinite(value)||value<0||value>360)return null;return ["N","NE","E","SE","S","SW","W","NW"][Math.round(value/45)%8];}
