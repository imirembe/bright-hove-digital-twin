import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {cycleFacility,cycleDirection,normalizeCycleLanes,cycleLaneItems} from '../lib/cycle-lanes.ts';
import {pointInBoundary} from '../lib/city-services.ts';
const sourceDate='2026-12-08T21:21:32Z',checkedAt='2026-12-10T13:55:17.980Z';
const geom={type:'LineString',coordinates:[[-.14,50.83],[-.141,50.831]]};
const way=(id,tags,geometry=geom)=>({id,tags,geometry});
test('cycling layer separates lanes, cycle tracks and shared paths; general permission is not a lane',()=>{
 assert.equal(cycleFacility({highway:'residential','cycleway:left':'lane'}).type,'lane');
 assert.equal(cycleFacility({highway:'primary','cycleway:right':'track'}).type,'track');
 assert.equal(cycleFacility({highway:'cycleway',foot:'designated',segregated:'no'}).type,'shared-use');
 assert.equal(cycleFacility({highway:'footway',bicycle:'designated',segregated:'yes'}).type,'track');
 for(const tags of [{highway:'residential',bicycle:'yes'},{highway:'residential',cycleway:'shared_lane'},{highway:'residential',cycleway:'separate'},{amenity:'bicycle_parking'},{highway:'construction',construction:'cycleway'},{highway:'proposed',proposed:'cycleway'},{highway:'cycleway',access:'private'},{highway:'cycleway',bicycle:'no'}])assert.equal(cycleFacility(tags),null);
});
test('cycling direction is source-specific and never inferred from street bearing',()=>{
 assert.equal(cycleDirection({highway:'cycleway'}),'Direction not specified');
 assert.equal(cycleDirection({cycleway:'opposite_lane'}),'Contra-flow section');
 assert.equal(cycleDirection({'oneway:bicycle':'no',oneway:'yes'}),'Two-way cycling mapped');
 assert.equal(cycleDirection({'cycleway:both':'lane'}),'Facilities on both sides');
 assert.equal(cycleDirection({'cycleway:both':'no'}),'Direction not specified');
});
test('normalization preserves exact native segments and dates, deduplicates source IDs and rejects unusable geometry',()=>{
 const multi={type:'MultiLineString',coordinates:[geom.coordinates,[[-.15,50.82],[-.151,50.821]]]};
 const raw={sourceDate,ways:[way(1,{highway:'cycleway',name:'Test track'},multi),way(1,{highway:'cycleway'}),way(2,{highway:'cycleway'},{type:'Point',coordinates:[-.14,50.83]}),way(3,{highway:'cycleway'},{type:'LineString',coordinates:[[10,0],[11,1]]}),way(4,{highway:'cycleway'},{type:'LineString',coordinates:[[-.14,50.83],[-.14,50.83]]})]};
 const snapshot=normalizeCycleLanes(raw,checkedAt);assert.equal(snapshot.counts.total,1);assert.deepEqual(snapshot.features.features[0].geometry,multi);assert.equal(snapshot.sourceDate,sourceDate);assert.equal(snapshot.features.features[0].properties.checkedAt,checkedAt);assert.match(snapshot.features.features[0].properties.sourceUrl,/\/way\/1$/);
 const item=cycleLaneItems(snapshot)[0];assert.equal(item.serviceType,'cycle');assert.equal(item.markerIcon,'cycle');assert.equal(item.facilityType,'track');assert.deepEqual(item.geometry,multi);assert.equal(item.sourceDate,sourceDate);
 assert.throws(()=>normalizeCycleLanes({ways:[]}),/Invalid cycle extract/);
});
test('published snapshot is line infrastructure with complete IDs, attribution and actual city-boundary coordinates',()=>{
 const s=JSON.parse(fs.readFileSync(new URL('../data/map/cycle-lanes.json',import.meta.url)));const boundary=JSON.parse(fs.readFileSync(new URL('../data/map/initial.json',import.meta.url))).boundary.features.map(f=>f.geometry);
 assert.equal(s.counts.total,896);assert.equal(s.counts.lane+s.counts.track+s.counts['shared-use'],s.counts.total);assert.equal(new Set(s.features.features.map(f=>f.properties.id)).size,s.counts.total);assert.equal(s.sourceDate,sourceDate);assert.match(s.licence,/ODbL/);
 for(const f of s.features.features){assert.ok(['LineString','MultiLineString'].includes(f.geometry.type));assert.equal(f.properties.layerId,'cycle-lanes');assert.ok(f.properties.sourceUrl.startsWith('https://www.openstreetmap.org/way/'));assert.ok(f.properties.lengthM>=2);assert.ok(f.properties.direction);assert.match(f.properties.attribution,/OpenStreetMap/);const lines=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;for(const line of lines)for(const point of line)assert.ok(boundary.some(g=>pointInBoundary(point,g)),f.properties.id);}
});
