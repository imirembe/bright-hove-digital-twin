import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {dateInterval,geometryBounds,intersectsBounds,validFeature,withinPeriod} from "../lib/map.ts";
import {normalizeFloodAlerts,normalizeRainfall} from "../lib/map-live.ts";
const data=JSON.parse(fs.readFileSync(new URL("../data/map/snapshot.json",import.meta.url),"utf8"));
const feature=(date)=>({type:"Feature",geometry:{type:"Point",coordinates:[-0.14,50.83]},properties:{id:"test",layerId:"test",sourceDate:date}});
test("month precision overlaps its full reporting month without inventing an incident day",()=>{
  const [first,last]=dateInterval("2026-10");assert.equal(new Date(first).toISOString(),"2026-10-01T00:00:00.000Z");assert.equal(new Date(last).toISOString(),"2026-10-31T23:59:59.999Z");
  assert.equal(withinPeriod(feature("2026-10"),"2026-10"),true);assert.equal(withinPeriod(feature("2026-10"),"month",new Date("2026-12-09T17:00:00Z")),false);assert.equal(withinPeriod(feature(null),"month"),false);assert.equal(dateInterval("2026-02-30"),null);assert.notEqual(dateInterval("2024-02-29"),null);
});
test("geometry bounds include every multipolygon ring and list area filters use those bounds",()=>{
  const g={type:"MultiPolygon",coordinates:[[[[-0.2,50.8],[-0.1,50.9],[-0.2,50.8]]],[[[0,51],[0.1,51.1],[0,51]]]]};assert.deepEqual(geometryBounds(g),[-0.2,50.8,0.1,51.1]);assert.equal(intersectsBounds({...feature(null),geometry:g},[-0.3,50.7,-0.21,50.79]),false);
});
test("bundled map records have unique IDs, usable geometry, evidence and consistent layer counts",()=>{
  const ids=new Set();for(const f of data.features.features){assert.equal(validFeature(f),true,f.properties.id);assert.equal(ids.has(f.properties.id),false,f.properties.id);ids.add(f.properties.id);assert.match(f.properties.sourceUrl,/^https?:\/\//);assert.ok(data.layers.some(l=>l.id===f.properties.layerId));}
  for(const l of data.layers){assert.equal(l.count,data.features.features.filter(f=>f.properties.layerId===l.id).length,l.id);assert.ok(l.licence);assert.ok(l.attribution);assert.ok(l.checkedAt);}
  assert.equal(data.layers.length,36);assert.equal(data.features.features.length,10068);
});
test("historical records stay historical and only selected source reports become project markers",()=>{
  for(const l of data.layers.filter(l=>l.kind==="historical"))assert.equal(l.defaultOn,false);
  assert.equal(data.features.features.filter(f=>f.properties.projectId).length,3);
  for(const f of data.features.features.filter(f=>f.properties.layerId==="crime-2026-10")){assert.equal(f.properties.temporalKind,"historical");assert.equal(f.properties.sourceDate,"2026-10");assert.match(f.properties.locationNote,/approximate/);}
  assert.equal(data.layers.some(l=>/supplier|recipient/.test(l.id)),false);
});
test("initial data only includes default layers and every optional layer has a complete lazy-load asset",()=>{
  const initial=JSON.parse(fs.readFileSync(new URL("../data/map/initial.json",import.meta.url),"utf8"));assert.equal(initial.features.features.length,310);
  for(const f of initial.features.features)assert.equal(initial.layers.find(l=>l.id===f.properties.layerId).defaultOn,true);
  for(const layer of data.layers){const asset=JSON.parse(fs.readFileSync(new URL(`../public/map-data/${layer.id}.geojson`,import.meta.url),"utf8"));assert.equal(asset.features.length,layer.count);assert.ok(asset.features.every(f=>f.properties.layerId===layer.id));}
});
test("flood feed distinguishes valid empty collections from failed or cleared warnings",()=>{
  const l=data.layers.find(l=>l.id==="flood-alerts"),areas=data.features.features.filter(f=>f.properties.layerId==="flood-warning-areas");
  assert.deepEqual(normalizeFloodAlerts({items:[]},areas,l,"2026-12-09T17:00Z"),[]);assert.throws(()=>normalizeFloodAlerts({},areas,l,"2026-12-09T17:00Z"));
  const raw={floodAreaID:areas[0].properties.areaCode,severityLevel:2,severity:"Flood warning",timeRaised:"2026-12-09T16:00Z",message:"Source message"};
  const [f]=normalizeFloodAlerts({items:[raw]},areas,l,"2026-12-09T17:00Z");assert.equal(f.properties.sourceDate,raw.timeRaised);assert.equal(f.properties.checkedAt,"2026-12-09T17:00Z");assert.deepEqual(f.geometry,areas[0].geometry);
  assert.equal(normalizeFloodAlerts({items:[{...raw,severityLevel:4},{...raw,floodAreaID:"outside-city"}]},areas,l,"now").length,0);
});
test("rainfall preserves measured zero and observation time independently of request time",()=>{
  const prior=data.features.features.find(f=>f.properties.layerId==="rainfall-monitoring");const raw={items:{stationReference:"E8743",measures:{parameter:"rainfall",unitName:"mm",period:900,latestReading:{value:0,dateTime:"2026-12-09T16:45:00Z"}}}};
  const f=normalizeRainfall(raw,prior,"2026-12-09T17:30:00Z");assert.equal(f.properties.observations[0].value,0);assert.equal(f.properties.sourceDate,"2026-12-09T16:45:00Z");assert.equal(f.properties.checkedAt,"2026-12-09T17:30:00Z");assert.throws(()=>normalizeRainfall({items:{stationReference:"E8743"}},prior,"now"));
});
