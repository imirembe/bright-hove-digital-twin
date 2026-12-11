import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {normaliseRail,normaliseTide,freshObservation,pointInBoundary} from "../lib/city-services.ts";
const coast=JSON.parse(fs.readFileSync(new URL("../data/map/coast.json",import.meta.url)));
const rail=JSON.parse(fs.readFileSync(new URL("../data/map/rail.json",import.meta.url)));
const checkedAt="2026-12-09T18:50:00Z";
test("arrival DTO fallback retains genuine arrival clocks/origins and rejects departure responses",()=>{
  const raw={crs:"BTN",kind:"arrivals",date:"2026-12-09",departures:[{public_dep:"1845",destination:"Bedford Midland",live_train_id:"W45570|BRGHTN",status:"scheduled",etd:null,sched_platform:"5",live_platform:null}]};
  const result=normaliseRail(raw,"BTN","arrivals",checkedAt);
  assert.equal(result.services[0].scheduled,"18:45");assert.equal(result.services[0].place,"Bedford Midland");assert.equal(result.services[0].expected,null);assert.equal(result.services[0].livePlatform,null);assert.equal(result.feedTimestamp,null);
  assert.throws(()=>normaliseRail({...raw,kind:"departures"},"BTN","arrivals",checkedAt));assert.throws(()=>normaliseRail(raw,"HOV","arrivals",checkedAt));
});
test("rail cancellations and estimated/platform values remain distinct from schedules",()=>{
  const result=normaliseRail({crs:"HOV",date:"2026-12-09",departures:[{public_dep:"1900",destination:"Brighton",etd:"19:12",sched_platform:"1",live_platform:"2",cancelled:true,status:"cancelled",reason:"Reported disruption"}]},"HOV","departures",checkedAt);
  assert.deepEqual([result.services[0].scheduled,result.services[0].expected,result.services[0].scheduledPlatform,result.services[0].livePlatform,result.services[0].cancelled],["19:00","19:12","1","2",true]);
});
test("sea-level normalizer accepts negative and zero mAOD, ignores another datum, preserves observed time",()=>{
  const g=coast.observations[0],measure=`https://environment.data.gov.uk/flood-monitoring/id/measures/${g.measureId}`;
  const raw={items:[{"@id":measure,unitName:"mAOD",latestReading:{value:0,dateTime:"2026-12-09T18:30:00Z"}}]};
  const history={items:[{measure,value:-1,dateTime:"2026-12-09T18:15:00Z"},{measure:measure.replace("mAOD","m"),value:5,dateTime:"2026-12-09T18:30:00Z"}]};
  const result=normaliseTide(raw,history,g,checkedAt);assert.equal(result.value,0);assert.equal(result.observedAt,"2026-12-09T18:30:00Z");assert.equal(result.checkedAt,checkedAt);assert.deepEqual(result.history.map(p=>p.value),[-1,0]);
  assert.throws(()=>normaliseTide({items:[{...raw.items[0],unitName:"m"}]},history,g,checkedAt));
});
test("observation age uses measurement time, rejects future/stale times",()=>{
  const now=new Date(checkedAt);assert.equal(freshObservation("2026-12-09T18:49:00Z",now,5),true);assert.equal(freshObservation("2026-12-09T18:40:00Z",now,5),false);assert.equal(freshObservation("2026-12-09T19:00:00Z",now,5),false);assert.equal(freshObservation("invalid",now),false);
});
test("bus city filter handles polygon holes and multiple polygons",()=>{
  const outer=[[0,0],[4,0],[4,4],[0,4],[0,0]],hole=[[1,1],[2,1],[2,2],[1,2],[1,1]],polygon={type:"Polygon",coordinates:[outer,hole]};
  assert.equal(pointInBoundary([.5,.5],polygon),true);assert.equal(pointInBoundary([1.5,1.5],polygon),false);assert.equal(pointInBoundary([8,8],polygon),false);assert.equal(pointInBoundary([.5,.5],{type:"MultiPolygon",coordinates:[[outer]]}),true);
});
test("permanent piers retain real outlines and rail samples contain no invented live forecasts",()=>{
  assert.equal(coast.landmarks.length,3);for(const l of coast.landmarks){assert.equal(l.geometry.type,"Point");assert.equal(l.outline.type,"Polygon");assert.deepEqual(l.outline.coordinates[0][0],l.outline.coordinates[0].at(-1));}
  assert.equal(rail.stations.length,8);assert.notDeepEqual(rail.boards.BTN.arrivals.services.map(s=>s.id),rail.boards.BTN.departures.services.map(s=>s.id));for(const v of Object.values(rail.boards))for(const b of Object.values(v)){assert.equal(b.feedTimestamp,null);assert.ok(b.services.every(s=>s.expected===null));}
  assert.ok(!JSON.stringify(coast).includes("checkedResearchSample"));
});
