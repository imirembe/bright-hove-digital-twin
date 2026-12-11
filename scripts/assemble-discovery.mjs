import fs from "node:fs/promises";
import {pointInBoundary} from "../lib/city-services.ts";
import {normalizePublicCalendar} from "../lib/public-calendar.ts";
import {deduplicate,matchesTime,featureForItem} from "../lib/discovery.ts";
const read=async p=>JSON.parse(await fs.readFile(p,"utf8"));
const events=await read("../research/today-events/events.json"),news=await read("../research/today-news/news.json");
const additions=[];
for(const p of ["../research/broader-events/events.json","../research/broader-events/supplemental.json","../research/broader-activities/activities.json","../research/broader-activities/supplemental.json","../research/broader-news/news.json","../research/broader-news/travel.json","../research/broader-news/supplemental.json","../research/community-feeds/community.json","../research/tab-audit-transport/closures.json"]){try{additions.push(await read(p));}catch(error){if(error.code!=="ENOENT")throw error;}}
const all=[events,news,...additions],sources=new Map();for(const collection of all)for(const source of collection.sources||[])sources.set(source.id,source);
const allowedKinds=new Set(["news","event","activity","travel","alert","project","nature","place","heritage","food","health","funding"]);
const boundary=await read("data/map/initial.json");
let normalized=all.flatMap(c=>c.items||[]).map(item=>({...item,kind:item.kind==="events"?"event":item.kind==="activities"?"activity":item.kind}));
normalized=normalized.filter(item=>item.sourceId!=="street-manager-open-data"||(item.geometry?.type==="Point"&&boundary.boundary.features.some(f=>pointInBoundary(item.geometry.coordinates,f.geometry))));
const calendarSource=sources.get("sussex-digital-community-calendar");if(calendarSource){const calendar=await fs.readFile("../research/community-feeds/sussex-digital-brighton.ics","utf8");normalized.push(...normalizePublicCalendar(calendar,calendarSource,normalized,calendarSource.checkedAt));}
for(const item of normalized)if(!allowedKinds.has(item.kind))throw new Error(`Unknown category for ${item.id}: ${item.kind}`);
for(const source of sources.values()){
 if(source.id==="tickts"){source.rssUrl="https://tickts.co.uk/feed/whats-on/brighton.rss";source.calendarUrl="https://tickts.co.uk/feed/whats-on/brighton.ics";}
 if(source.id==="come-alone")source.rssUrl="https://comealone.app/feed/v1/city/brighton.rss";
}
const items=deduplicate(normalized);
const result={checkedAt:all.map(c=>c.checkedAt).filter(Boolean).sort().at(-1),sources:[...sources.values()],items,coverage:["Public event feeds and a wider crawl of first-party venue, exhibition, community and travel pages. This is a selected collection, not a complete city inventory.","News coverage remains limited where publisher reuse or source access is restricted.","Citywide and unlocated records use the same details column without arbitrary map pins. Source dates, opening calendars and notice-validity windows are kept separate.","Travel notices describe the operator's public list when checked. Recheck the original service page before travelling.","Some sources are checked factual snapshots, while supported public calendars and APIs can refresh on the hosted site."]};
await fs.writeFile("data/map/discovery.json",JSON.stringify(result));
await fs.writeFile("data/map/sources/discovery-audit.json",JSON.stringify({sources:result.sources,coverage:result.coverage,excluded:news.blockedSources}));
const today=items.filter(i=>matchesTime(i,"today",new Date()));
console.log(JSON.stringify({items:items.length,mapped:items.filter(i=>i.geometry).length,sources:result.sources.length,today:today.length,todayMapped:today.filter(featureForItem).length,byKind:Object.fromEntries([...new Set(today.map(i=>i.kind))].map(kind=>[kind,today.filter(i=>i.kind===kind).length]))}));
