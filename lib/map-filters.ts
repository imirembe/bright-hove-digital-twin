import type {CityItem} from "./discovery.ts";
import {isMeetup} from "./city-selection.ts";
import type {IconKind} from "./map-icons.ts";
export type ServiceFilter="bus"|"rail"|"coast"|"roads"|"community"|"cowork"|"cycle";
export type MapFilter={type:"all";nearby?:boolean}|{type:"search"}|{type:"interest";id:IconKind}|{type:"service";id:ServiceFilter}|{type:"layer";id:string};
/** A single selected category controls both dated updates and current city layers. */
export function matchesMapFilter(item:CityItem,filter:MapFilter):boolean{
  if(filter.type==="search")return true;
  if(filter.type==="all")return item.serviceType==="landmark"||(!item.serviceType&&["news","event","activity","alert"].includes(item.kind))||filter.nearby===true&&(item.serviceType==="cowork"||["parks","playgrounds"].includes(item.layerId||""));
  if(filter.type==="layer")return item.layerId===filter.id;
  if(filter.type==="interest"){
    if(item.serviceType&&item.serviceType!=="landmark")return false;
    if(item.serviceType==="landmark")return filter.id==="heritage"||filter.id==="place";
    if(["event","activity"].includes(filter.id)&&isMeetup(item))return false;
    if(filter.id==="nature"&&item.layerId&&!["parks","playgrounds"].includes(item.layerId))return false;
    return item.kind===filter.id||(filter.id==="travel"&&item.kind==="alert");
  }
  if(filter.id==="community")return isMeetup(item);
  if(filter.id==="cowork")return item.serviceType==="cowork";
  if(filter.id==="cycle")return item.serviceType==="cycle";
  if(filter.id==="roads")return !item.serviceType&&(item.kind==="travel"||item.kind==="alert");
  return item.serviceType===(filter.id==="coast"?(item.serviceType==="swim"?"swim":"tide"):filter.id);
}
