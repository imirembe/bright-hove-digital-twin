import {networkDay,type BusNetwork,type BusRoute} from "./bus-network.ts";
import type {MapFeature} from "./map.ts";

type Edition={editionId:string;validFrom:string;validThrough:string|null;sourceDate:string;stopIds:string[];regularDayTripCounts:Record<string,number>;calendarScope:string};
export type AdditionalBusNetwork=BusNetwork&{routes:(BusRoute&{editions:Edition[]})[]};
const covers=(properties:Record<string,unknown>,day:string)=>typeof properties.validFrom==="string"&&properties.validFrom<=day&&(!properties.validThrough||day<=String(properties.validThrough));

/** Keep the operator's native tracks separate and select the published edition for this day. */
export function mergeBusNetworks(base:BusNetwork,extra:AdditionalBusNetwork,day=networkDay(new Date())):BusNetwork{
 const editions=new Map<string,Edition>(),routes:BusRoute[]=[];
 const weekday=new Intl.DateTimeFormat("en-GB",{weekday:"long",timeZone:"Europe/London"}).format(new Date(day+"T12:00:00Z"));
 for(const route of extra.routes){const edition=route.editions.filter(e=>covers(e,day)).sort((a,b)=>b.validFrom.localeCompare(a.validFrom))[0];if(!edition)continue;editions.set(route.id,edition);
  const {editions:_,...details}=route;
  // The supplement's RegularDayType counts do not resolve bank-holiday/date exceptions.
  routes.push({...details,sourceDate:edition.sourceDate,stopIds:edition.stopIds,scheduledTrips:0,regularDayTrips:edition.regularDayTripCounts[weekday]||0,calendarScope:edition.calendarScope});
 }
 const lines=extra.lines.features.filter(f=>editions.get(String(f.properties.routeId))?.editionId===f.properties.editionId);
 const lineIds=new Set(lines.map(f=>String(f.properties.routeId))),addedRoutes=routes.filter(r=>lineIds.has(r.id));
 if(!addedRoutes.length)return base;
 const addedIds=new Set(addedRoutes.map(r=>r.id)),stops=new Map<string,MapFeature>();
 const mergeStop=(stop:MapFeature)=>{const key=String(stop.properties.stopId||stop.id),old=stops.get(key);if(!old){stops.set(key,stop);return;}
  stops.set(key,{...old,properties:{...old.properties,routeIds:[...new Set([...(old.properties.routeIds as string[]||[]),...(stop.properties.routeIds as string[]||[])])],routeNames:[...new Set([...(old.properties.routeNames as string[]||[]),...(stop.properties.routeNames as string[]||[])])],additionalSourceUrls:[...new Set([...(old.properties.additionalSourceUrls as string[]||[]),String(stop.properties.sourceUrl)])]}});
 };
 base.stops.features.forEach(mergeStop);
 for(const stop of extra.stops.features){if(!covers(stop.properties,day))continue;const ids=(stop.properties.routeIds as string[]||[]).filter(id=>addedIds.has(id));if(!ids.length)continue;mergeStop({...stop,properties:{...stop.properties,routeIds:ids,routeNames:addedRoutes.filter(r=>ids.includes(r.id)).map(r=>r.name)}});}
 return {...base,routes:[...base.routes.filter(r=>!addedIds.has(r.id)),...addedRoutes].sort((a,b)=>a.name.localeCompare(b.name,"en",{numeric:true})||a.id.localeCompare(b.id)),lines:{type:"FeatureCollection",features:[...base.lines.features.filter(f=>!addedIds.has(String(f.properties.routeId))),...lines]},stops:{type:"FeatureCollection",features:[...stops.values()]},attribution:base.attribution+" Stagecoach South published tracks; NaPTAN stops © Department for Transport, OGL v3.",coverageNote:base.coverageNote+" Stagecoach South 17, 700 and N700 use a saved operator TransXChange track edition valid for "+day+"; operating-period variants are shown, with no live-diversion or date-exception claim."};
}
