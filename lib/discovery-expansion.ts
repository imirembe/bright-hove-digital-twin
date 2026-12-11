import community from "../data/map/community-events-expansion.json" with {type:"json"};
import venues from "../data/map/venue-events-expansion.json" with {type:"json"};
import social from "../data/map/social-events-expansion.json" with {type:"json"};
import activities from "../data/map/openactive-activities-expansion.json" with {type:"json"};
import {deduplicate,type CityItem,type DiscoveryData,type FeedSource} from "./discovery.ts";
export function expandedDiscovery(base:DiscoveryData):DiscoveryData{
 const extra=[community,venues,social,activities],sources=new Map(base.sources.map(s=>[s.id,s]));
 for(const data of extra)for(const source of data.sources)sources.set(source.id,{...sources.get(source.id),...source} as FeedSource);
 return {...base,sources:[...sources.values()],items:deduplicate([...base.items,...extra.flatMap(d=>d.items as unknown as CityItem[])]),coverage:[...new Set([...base.coverage,...extra.flatMap(d=>d.coverage||[])])]};
}
