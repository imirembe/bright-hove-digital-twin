import type {MapFeature} from "./map.ts";
/** Compare actual reports only. A changed position is not a prediction of future movement. */
export function changedVehicleIds(previous:MapFeature[],next:MapFeature[]):string[]{
  const byId=new Map(previous.map(f=>[f.properties.id,f]));
  return next.filter(f=>{
    const old=byId.get(f.properties.id);if(!old||f.geometry.type!=="Point"||old.geometry.type!=="Point")return false;
    const elapsed=Date.parse(String(f.properties.observedAt))-Date.parse(String(old.properties.observedAt));if(!Number.isFinite(elapsed)||elapsed<=0||elapsed>5*60000)return false;
    const [x,y]=f.geometry.coordinates,[a,b]=old.geometry.coordinates;if(![x,y,a,b].every(Number.isFinite))return false;
    const north=(y-b)*111320,east=(x-a)*111320*Math.cos(y*Math.PI/180);return Math.hypot(north,east)>=8;
  }).map(f=>f.properties.id);
}
