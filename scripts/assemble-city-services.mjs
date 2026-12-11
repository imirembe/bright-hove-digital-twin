import fs from "node:fs";
import {normaliseRail} from "../lib/city-services.ts";
const coast=JSON.parse(fs.readFileSync("../research/coast-live/coast.json","utf8"));
// CCO research samples are not licensed as a recurring keyless application feed.
for(const link of coast.sourceLinks||[])delete link.checkedResearchSample;
fs.writeFileSync("data/map/coast.json",JSON.stringify(coast,null,2)+"\n");
const research=JSON.parse(fs.readFileSync("../research/trains-live/rail.json","utf8"));
const stations=research.stations.map(s=>({crs:s.crs,name:s.name,geometry:s.geometry,sourceUrl:s.geometrySourceUrl,officialUrl:s.departures.officialBoardUrl,checkedAt:s.departures.checkedAt}));
const boards={};for(const s of stations){boards[s.crs]={};for(const kind of ["departures","arrivals"]){const raw=JSON.parse(fs.readFileSync(`../research/trains-live/railinfo-${s.crs}-${kind}.json`,"utf8"));boards[s.crs][kind]=normaliseRail(raw,s.crs,kind,research.checkedAt);}}
fs.writeFileSync("data/map/rail.json",JSON.stringify({checkedAt:research.checkedAt,sourceUrl:"https://railinfo.uk/developers",attribution:research.attribution,stations,boards},null,2)+"\n");
fs.copyFileSync("../research/coast-live/source-audit.json","data/map/sources/coast-audit.json");fs.copyFileSync("../research/trains-live/source-audit.json","data/map/sources/rail-audit.json");
console.log(JSON.stringify({stations:stations.length,boards:Object.keys(boards).length*2,gauges:coast.observations.length,landmarks:coast.landmarks.length}));
