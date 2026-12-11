import type {MapFeature} from "./map.ts";
import type {CityItem} from "./discovery.ts";

/** A short display transition between received reports; never a predicted location. */
export function transitionVehicleReports(previous:MapFeature[],next:MapFeature[],progress:number):MapFeature[]{
  if(progress>=1||progress<0)return next;
  const byId=new Map(previous.map(f=>[f.properties.id,f])),t=Math.max(0,Math.min(1,progress)),ease=1-(1-t)**3;
  return next.map(f=>{
    const old=byId.get(f.properties.id);if(!old||f.geometry.type!=="Point"||old.geometry.type!=="Point")return f;
    const elapsed=Date.parse(String(f.properties.observedAt))-Date.parse(String(old.properties.observedAt));
    const [x,y]=f.geometry.coordinates,[a,b]=old.geometry.coordinates;
    if(![x,y,a,b].every(Number.isFinite)||!Number.isFinite(elapsed)||elapsed<=0||elapsed>120000)return f;
    const distance=Math.hypot((x-a)*111320*Math.cos(y*Math.PI/180),(y-b)*111320);
    // Large jumps, jitter and unknown reporting intervals snap to the real report.
    if(distance<8||distance>300)return f;
    return {...f,geometry:{type:"Point",coordinates:[a+(x-a)*ease,b+(y-b)*ease]}};
  });
}

export function usefulForDecision(item:CityItem,now:Date,includeEnded=false):boolean{
  if(includeEnded||!["event","activity"].includes(item.kind)||!item.endsAt)return true;
  const end=Date.parse(item.endsAt);return !Number.isFinite(end)||end>now.getTime();
}

export function applyCoastalMapTheme(map:any){
  const paints:[string,string,unknown][]=[
    ["background","background-color","#f3f7f8"],["water","fill-color","#82c8de"],
    ["park","fill-color","#c6e4bd"],["landcover_wood","fill-color","#b0d6b8"],
    ["landuse_residential","fill-color","#eef3f2"],["building","fill-color","#d8e2e6"],
    ["building","fill-outline-color","#bfced7"],["waterway","line-color","#55afcf"],
    ["water_name_point_label","text-color","#427c9a"],["water_name_line_label","text-color","#427c9a"]
  ];
  for(const [id,property,value] of paints)if(map.getLayer(id))map.setPaintProperty(id,property,value);
}
