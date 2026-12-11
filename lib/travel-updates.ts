import {deduplicate,matchesTime,type CityItem,type TimeChoice} from "./discovery.ts";
import type {RoadworksSnapshot} from "./roadworks.ts";
import {selectRoadworksWindow} from "./map-relevance.ts";
/** A single travel view keeps dated work plans and current travel warnings together. */
export function selectTravelUpdates(roadworks:RoadworksSnapshot,notices:CityItem[],choice:TimeChoice,now=new Date(),date?:string,restriction="all"){
 const works=selectRoadworksWindow(roadworks,choice,now,date,restriction);
 const alerts=notices.filter(i=>!i.serviceType&&!i.roadworksState&&(i.kind==="travel"||i.kind==="alert")&&matchesTime(i,choice,now,date));
 return {works,alerts,items:deduplicate([...alerts,...works.items])};
}
