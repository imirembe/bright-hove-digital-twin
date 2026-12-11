import {freshObservation,pointInBoundary} from "./city-services.ts";
import type {CityItem} from "./discovery.ts";
import type {BusSnapshot} from "./buses.ts";
import type {FeatureCollection,MapFeature} from "./map.ts";
import {normalizeOperator,normalizeRoute} from "./bus-network.ts";
export function sameVehicleRoute(a:MapFeature,b:MapFeature):boolean{
 const operator=normalizeOperator(a.properties.operatorRef),route=normalizeRoute(a.properties.route);
 return !!operator&&!!route&&operator===normalizeOperator(b.properties.operatorRef)&&route===normalizeRoute(b.properties.route);
}
/** Selection highlights its whole operator/route; the rest of the fleet stays normal. */
export function vehicleDisplay(features:MapFeature[],selectedId?:string){
 const selected=features.find(f=>f.properties.id===selectedId);
 if(!selected)return{normal:features,route:[],focused:[]};
 return{normal:features.filter(f=>f!==selected&&!sameVehicleRoute(f,selected)),route:features.filter(f=>f!==selected&&sameVehicleRoute(f,selected)),focused:[selected]};
}

/** Route focus never narrows the city fleet. Only report age and city geography do. */
export function cityVehicleReports(snapshot:BusSnapshot,boundary:FeatureCollection,now:Date,local=false):MapFeature[]{
 return snapshot.features.features.filter(f=>(local||freshObservation(String(f.properties.observedAt),now,5))&&f.geometry.type==="Point"&&boundary.features.some(area=>pointInBoundary(f.geometry.coordinates,area.geometry)));
}

/** A vehicle marker takes priority over a co-located scheduled stop or route line. */
export function busItemsAtHits(hits:MapFeature[],items:CityItem[]):CityItem[]{return hits.map(hit=>items.find(item=>item.id===hit.properties.id&&item.serviceType==="bus")).filter((item):item is CityItem=>!!item);}
