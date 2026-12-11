import fs from "node:fs/promises";
import path from "node:path";
const input=path.resolve(process.argv[2]||"../research");
const out=path.resolve("data/map");await fs.mkdir(path.join(out,"sources"),{recursive:true});
const read=async p=>JSON.parse(await fs.readFile(p,"utf8"));
const layers=[],features=[];
const colours={"city-projects":"#b16c37","brownfield-sites":"#9b7151","conservation-areas":"#96824d","listed-buildings":"#91695f","historic-parks-gardens":"#6c8d52","local-nature-reserves":"#4c8462",sssi:"#4a8a70","flood-risk-zones-2023":"#7c89a2","flood-alerts":"#c04e39","rainfall-monitoring":"#4c7f98","food-hygiene":"#6c8047","crime-2026-10":"#8c708f",wards:"#6b8c84",parks:"#5b8752",libraries:"#897351",playgrounds:"#a48645","bus-stops":"#708993","cycle-parking":"#698269",toilets:"#678e8b"};
const ogl="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";
function add(meta,raw){
  if(layers.some(l=>l.id===meta.id))throw new Error(`Duplicate layer ${meta.id}`);
  const colour=colours[meta.id]||["#729171","#8a8062","#6f8b8f","#8a7892","#80965b"][layers.length%5];
  const records=raw.features.map((f,i)=>{
    const p=f.properties||{},id=`${meta.id}:${p.id??f.id??i}`;
    const facts=[];const fact=(label,value)=>{if(value!==null&&value!==undefined&&value!=="")facts.push({label,value:String(value)});};
    fact("Published category",p.businessType||p.categoryLabel||p.category);
    fact("Rating",p.ratingValue);if(p.ratingDate)fact("Inspection / rating date",p.ratingDate);if(p.snapshotDate)fact("Ratings snapshot",p.snapshotDate);
    if(p.newRatingPending)fact("New rating","Pending publication");
    fact("Planning permission",p["planning-permission-status"]?.replaceAll("-"," "));fact("Minimum net homes",p["minimum-net-dwellings"]);fact("Maximum net homes",p["maximum-net-dwellings"]);fact("Site area (ha)",p.hectares);
    fact("Listed grade",p["listed-building-grade"]);fact("First designation",p["start-date"]);fact("Ward",p.wardName||p.ward);
    fact("Anonymised location",p.streetName);fact("Recorded outcome",p.outcome);
    fact("Water body",p.waterBody);fact("Area code",p.areaCode);
    if(p.observations)for(const observation of p.observations){fact(observation.parameter,`${observation.value} ${observation.unit} / ${observation.periodSeconds/60} min`);fact("Observed at",observation.observedAt);}
    for(const [label,tag] of [["Access","access"],["Wheelchair","wheelchair"],["Opening hours","opening_hours"],["Operator","operator"],["Capacity","capacity"]]){if(p.tags?.[tag])fact(label,p.tags[tag]);}
    const sourceDate=p.sourceDate??p.source_date??null;
    return{type:"Feature",id,geometry:f.geometry,properties:{id,layerId:meta.id,title:p.title||p.name||p.WD26NM||p.WD25NM||p.LAD25NM||meta.title,summary:p.summary||p.description||meta.description,sourceUrl:p.sourceUrl||meta.sourceUrl,sourceDate,checkedAt:p.checkedAt||meta.checkedAt,status:p.status||undefined,locationNote:p.locationNote||p.geometryConfidence||p.markerPrecision||"Source-published geometry. See the original record for its full extent and limitations.",temporalKind:meta.kind,facts,colour,projectId:p.projectId||undefined,areaCode:p.areaCode||undefined,observations:p.observations||undefined}};
  }).filter(f=>f.geometry);
  layers.push({...meta,colour,count:records.length});features.push(...records);
}
const planning=await read(path.join(input,"map-planning/manifest.json"));
await fs.copyFile(path.join(input,"map-planning/manifest.json"),path.join(out,"sources/planning-manifest.json"));
for(const l of planning.layers){if(l.id==="city-boundary")continue;
  const history=l.id==="flood-risk-zones-2023",nature=/nature|woodland|sssi|national-park|conservation$|air-quality/.test(l.id)&&l.id!=="conservation-areas";
  add({id:l.id,title:l.title,group:history?"Historical context":nature?"Nature & environment":"Planning & heritage",description:l.description,defaultOn:l.id==="brownfield-sites",kind:history?"historical":"context",sourceUrl:l.sourceUrl,downloadUrls:l.downloadUrls,licence:l.licence,licenceUrl:l.licenceUrl,attribution:l.attribution,checkedAt:l.checkedAt,updateFrequency:"Checked snapshot · source-dependent publication",coverageNote:[planning.spatialFilter,l.coverageNote,l.limitations?.join(" ")].filter(Boolean).join(" ")},await read(path.join(input,"map-planning",l.file)));
}
const activity=await read(path.join(input,"map-activity/manifest.json"));
await fs.copyFile(path.join(input,"map-activity/manifest.json"),path.join(out,"sources/activity-manifest.json"));
for(const l of activity.layers){const kind=l.id==="flood-alerts"?"alert":l.id==="rainfall-monitoring"?"monitoring":l.temporalKind==="historical"?"historical":"context";
  add({id:l.id,title:l.id==="crime-2026-10"?"Crime · October 2026":l.id==="food-hygiene"?"Food hygiene ratings":l.title,group:kind==="historical"?"Historical context":l.id==="food-hygiene"?"Everyday places":"Environment monitoring",description:l.description||`${l.source}. ${l.limitations?.[0]||""}`,defaultOn:kind==="alert"||kind==="monitoring",kind,sourceUrl:l.documentation||l.apiUrl,downloadUrls:[l.apiUrl,l.latestMonthApiUrl].filter(Boolean),licence:l.licence,licenceUrl:l.licenceUrl,attribution:l.attribution,checkedAt:l.checkedAt,sourceDate:l.sourceMonth||l.snapshotDate,updateFrequency:l.refreshGuidance,coverageNote:[l.coverage,...l.limitations||[]].filter(Boolean).join(" ")},await read(path.join(input,"map-activity",l.file)));
}
const placesManifest=path.join(input,"map-places/manifest.json");
if(await fs.access(placesManifest).then(()=>true,()=>false)){
  const pm=await read(placesManifest);await fs.copyFile(placesManifest,path.join(out,"sources/places-manifest.json"));
  const all=await read(path.join(input,"map-places/places-markers.geojson"));
  const categories=[...new Set(all.features.flatMap(f=>f.properties.categories))];
  const titles={parks:"Parks & green spaces",playgrounds:"Playgrounds",libraries:"Libraries",education:"Schools & education",health:"Health facilities",community:"Community places",culture:"Culture & heritage","bus-stops":"Bus stops","cycle-parking":"Cycle parking","cycle-hire":"Cycle hire","ev-charging":"EV charging",recycling:"Recycling",toilets:"Public toilets",leisure:"Sport & leisure"};
  for(const cat of categories){const raw={type:"FeatureCollection",features:all.features.filter(f=>f.properties.categories.includes(cat))};
    add({id:cat,title:titles[cat]||cat,group:["bus-stops","cycle-parking","cycle-hire","ev-charging"].includes(cat)?"Getting around":"Everyday places",description:"OpenStreetMap mapped facilities within Brighton & Hove. A mapped feature is not necessarily council owned; public access and opening hours can change.",defaultOn:["parks","libraries"].includes(cat),kind:"context",sourceUrl:"https://www.openstreetmap.org/copyright",downloadUrls:["https://download.geofabrik.de/europe/united-kingdom/england/east-sussex.html","https://download.geofabrik.de/europe/united-kingdom/england/west-sussex.html"],licence:"Open Database Licence (ODbL)",licenceUrl:"https://opendatacommons.org/licenses/odbl/1-0/",attribution:"© OpenStreetMap contributors. Contains data from Geofabrik extracts. OpenStreetMap-derived data is licensed under ODbL.",checkedAt:pm.checkedAt||"2026-12-09",updateFrequency:"Checked extract · source snapshot 8 December 2026",coverageNote:"Community-maintained map features, with coverage gaps and possible duplicate facilities. Representative points for larger sites. Restricted toilets and uncertain private gardens/pools were excluded. Source date is extract date, not the date a facility opened."},raw);
  }
  const wards=await read(path.join(input,"map-places/wards-2026.geojson"));
  const wm=pm.boundaries.find(b=>b.id==="wards");
  add({id:"wards",title:"Council wards",group:"Neighbourhood boundaries",description:"23 Brighton & Hove electoral wards. Office for National Statistics May 2026 boundaries, generalized for display.",defaultOn:false,kind:"context",sourceUrl:wm.sourceUrl,downloadUrls:[wm.downloadUrl],licence:"Open Government Licence v3.0",licenceUrl:ogl,attribution:wm.attribution,checkedAt:pm.checkedAt||"2026-12-09",updateFrequency:"Boundary edition May 2026",coverageNote:"Generalized administrative areas; not a property-level boundary survey."},{...wards,features:wards.features.map(f=>({...f,properties:{...f.properties,title:f.properties.WD26NM||f.properties.WD25NM,sourceDate:"2026-05",sourceUrl:wm.sourceUrl}}))});
}
// Site markers locate the project, not an inferred contractor or spending address.
const projectData=await read("data/resident-projects.json");
const locations=await read("data/map/project-locations.json");
const projectFeatures=projectData.projects.map(p=>{const loc=locations.find(l=>l.id===p.id);if(!loc)throw new Error(`Missing sourced project geometry: ${p.id}`);return{type:"Feature",geometry:loc.geometry,properties:{id:p.id,title:p.name,projectId:p.id,summary:p.description,sourceUrl:p.statusSourceUrl,sourceDate:p.statusAsOf,status:p.statusLabel,locationNote:loc.locationNote,checkedAt:projectData.checkedAt}};});
add({id:"city-projects",title:"City projects & timelines",group:"City projects",description:"Three selected council projects or phases, with published purpose, costs, milestones and expected completion. Reported status is tied to its dated source.",defaultOn:true,kind:"reported",sourceUrl:"https://democracy.brighton-hove.gov.uk/",downloadUrls:locations.map(l=>l.sourceUrl),licence:"OGL v3.0 + ODbL for OSM site points",licenceUrl:ogl,attribution:"Council reports paraphrased and linked. Pavilion Gardens and Hove Beach Park site geometry: © OpenStreetMap contributors, ODbL 1.0. Madeira Terrace point: © Historic England 2026, contains OS data © Crown copyright and database right 2026, OGL3. No council expenditure is inferred from marker positions.",checkedAt:projectData.checkedAt,updateFrequency:"Selected dated council reports · manual verification",coverageNote:"Selected examples, not a complete capital programme. A completion forecast is not confirmed delivery. Actual spending remains unknown unless separately evidenced."},{type:"FeatureCollection",features:projectFeatures});
const priority=["City projects","Everyday places","Getting around","Planning & heritage","Nature & environment","Environment monitoring","Neighbourhood boundaries","Historical context"];
layers.sort((a,b)=>priority.indexOf(a.group)-priority.indexOf(b.group));
const boundary=await read(path.join(input,"map-places/city-boundary-2025.geojson"));
const gaps=["Live roadworks and street closures are not connected: the free live Street Manager API requires registration and a subscription to its data feed; the available keyless monthly archives are historical.","The verified Planning Data API did not provide live city planning applications, Tree Preservation Orders or Article 4 coverage. Brownfield register sites are dated planning context.","UK-AIR endpoints returned a maintenance response. Air-quality management areas show designations, not current pollution readings.","Spending and grants without a verified project location stay in the Spending and Research views. Recipient and supplier addresses are not used to locate activity.","Food hygiene: 347 authority records lack usable geocodes and are omitted from the map. Community map facilities have incomplete coverage."];
const result={checkedAt:"2026-12-09",layers,features:{type:"FeatureCollection",features},boundary,gaps};
await fs.writeFile(path.join(out,"snapshot.json"),JSON.stringify(result));
await fs.mkdir("public/map-data",{recursive:true});
for(const l of layers)await fs.writeFile(`public/map-data/${l.id}.geojson`,JSON.stringify({type:"FeatureCollection",features:features.filter(f=>f.properties.layerId===l.id)}));
await fs.writeFile(path.join(out,"initial.json"),JSON.stringify({...result,features:{type:"FeatureCollection",features:features.filter(f=>layers.find(l=>l.id===f.properties.layerId)?.defaultOn)}}));
await fs.writeFile(path.join(out,"live-base.json"),JSON.stringify({layers:layers.filter(l=>["flood-alerts","rainfall-monitoring"].includes(l.id)),features:features.filter(f=>["rainfall-monitoring","flood-warning-areas"].includes(f.properties.layerId))}));
console.log(JSON.stringify({layers:layers.length,features:features.length,defaults:layers.filter(l=>l.defaultOn).map(l=>l.id),bytes:Buffer.byteLength(JSON.stringify(result))}));
