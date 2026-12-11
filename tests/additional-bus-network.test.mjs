import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {routeForVehicle} from '../lib/bus-network.ts';
import {mergeBusNetworks} from '../lib/additional-bus-network.ts';

const network=JSON.parse(fs.readFileSync(new URL('../data/map/additional-bus-network.json',import.meta.url)));
const audit=JSON.parse(fs.readFileSync(new URL('../data/map/sources/additional-bus-network-audit.json',import.meta.url)));
const covers=(feature,day)=>feature.properties.validFrom<=day&&(!feature.properties.validThrough||day<=feature.properties.validThrough);

test('application network merges the valid Stagecoach edition, preserves other operators and deduplicates physical stops',()=>{
 const base=JSON.parse(fs.readFileSync(new URL('../data/map/bus-network.json',import.meta.url)));
 const input=JSON.stringify(base),merged=mergeBusNetworks(base,network,'2026-12-10');
 assert.equal(JSON.stringify(base),input,'saved GTFS network is not mutated');
 assert.equal(merged.routes.length,base.routes.length+3);
 assert.ok(routeForVehicle(merged,{operatorRef:'COMT',route:'52'}));
 assert.ok(routeForVehicle(merged,{operatorRef:'SCSO',route:'700'}));
 assert.equal(merged.lines.features.filter(f=>f.properties.routeId==='SCSO:700').length,1);
 assert.ok(merged.lines.features.filter(f=>f.properties.operatorRef==='SCSO').every(f=>covers(f,'2026-12-10')));
 assert.equal(new Set(merged.stops.features.map(f=>f.properties.stopId)).size,merged.stops.features.length);
 const sevenHundred=routeForVehicle(merged,{operatorRef:'SCSO',route:'700'});
 assert.equal(sevenHundred.regularDayTrips,184);assert.equal(sevenHundred.scheduledTrips,0,'regular-day counts are not exact-date trip claims');
 assert.ok(merged.stops.features.some(f=>f.properties.routeIds.includes('SCSO:700')));
 const next=mergeBusNetworks(base,network,'2026-12-20');
 assert.equal(routeForVehicle(next,{operatorRef:'SCSO',route:'700'}).sourceDate,'2026-12-09');
 assert.ok(next.lines.features.filter(f=>f.properties.operatorRef==='SCSO').every(f=>String(f.properties.editionId).endsWith(':20261220')));
 assert.equal(mergeBusNetworks(base,network,'2026-01-01'),base,'no supplement before its operating period');
 assert.equal(routeForVehicle(merged,{operatorRef:'NATX',route:'025'}),undefined);
});

test('the photographed Stagecoach 700 matches its own published network and does not match another operator',()=>{
 const route=routeForVehicle(network,{operatorRef:'SCSO',route:'700'});
 assert.equal(route?.id,'SCSO:700');
 assert.equal(route.operatorName,'Stagecoach South');
 assert.equal(routeForVehicle(network,{operatorRef:'BHBC',route:'700'}),undefined);
 assert.equal(routeForVehicle(network,{operatorRef:'SCSO',route:'17'})?.id,'SCSO:17');
 assert.equal(routeForVehicle(network,{operatorRef:'SCSO',route:'N700'})?.id,'SCSO:N700');
 assert.equal(routeForVehicle(network,{operatorRef:'NATX',route:'025'}),undefined);
});

test('published Christmas replacements have no gap or overlap with the current edition',()=>{
 for(const day of ['2026-12-10','2026-12-19','2026-12-20','2027-01-04']){
  for(const route of network.routes){
   const lines=network.lines.features.filter(f=>f.properties.routeId===route.id&&covers(f,day));
   assert.equal(lines.length,1,`${route.name} has one published edition on ${day}`);
   assert.ok(network.stops.features.some(f=>f.properties.routeIds.includes(route.id)&&covers(f,day)));
  }
 }
 assert.equal(network.lines.features.filter(f=>covers(f,'2026-01-01')).length,0);
});

test('700 follows the Brighton seafront corridor and 17 includes its separate northern corridor',()=>{
 const line=name=>network.lines.features.find(f=>f.properties.routeName===name&&covers(f,'2026-12-10')).geometry.coordinates.flat();
 const sevenHundred=line('700'),seventeen=line('17');
 const near=(points,lon,lat)=>points.some(p=>Math.abs(p[0]-lon)<.005&&Math.abs(p[1]-lat)<.003);
 assert.ok(near(sevenHundred,-.1378,50.8205),'700 reaches Old Steine');
 assert.ok(near(sevenHundred,-.188,50.824),'700 passes Hove seafront');
 assert.ok(sevenHundred.some(p=>p[0]<-.28),'700 continues west towards Shoreham');
 assert.ok(seventeen.some(p=>p[1]>50.89),'17 extends north out of Brighton');
 assert.ok(!sevenHundred.some(p=>p[1]>50.86),'700 must not inherit route 17 geometry');
});

test('supplement keeps separate bounded native tracks, exact stop IDs and explicit provenance',()=>{
 const routeIds=new Set(network.routes.map(r=>r.id));
 for(const line of network.lines.features){
  const p=line.properties;
  assert.equal(p.operatorRef,'SCSO');assert.ok(routeIds.has(p.routeId));
  assert.equal(p.geometryKind,'operator-published-track');
  assert.equal(p.sourceKind,'operator-txc-snapshot');
  assert.equal(p.sourceUrl,'https://www.stagecoachbus.com/open-data');
  assert.match(p.sourceFile,/_(17|700|N700)\.xml$/);
  assert.equal(line.geometry.type,'MultiLineString');
  assert.ok(line.geometry.coordinates.length>40,'native links remain separate');
  for(const part of line.geometry.coordinates){
   assert.ok(part.length>=2);
   for(const [lon,lat] of part){
    assert.ok(Number.isFinite(lon)&&Number.isFinite(lat));
    assert.ok(lon>=-.3&&lon<=.1&&lat>=50.79&&lat<=50.93);
   }
  }
 }
 for(const stop of network.stops.features){
  assert.match(stop.properties.stopId,/^(149|440)[A-Z0-9]+$/);
  assert.equal(stop.properties.geometryKind,'naptan-stop-position');
  assert.ok(stop.properties.routeIds.every(id=>routeIds.has(id)));
  assert.match(stop.properties.sourceUrl,/naptan\.api\.dft\.gov\.uk/);
 }
 assert.match(audit.sourceArchiveSha256,/^[a-f0-9]{64}$/);
 assert.equal(audit.checks.allOutputLineCoordinatesTakenFromNativeTracks,true);
 assert.equal(audit.checks.noStraightStopJoinOrGpsReconstruction,true);
 assert.equal(audit.checks.lineFeatureCount,network.lines.features.length);
 assert.equal(audit.checks.stopFeatureCount,network.stops.features.length);
 assert.ok(audit.snapshotBytes<1024*1024,'bundle extracted data rather than the full operator ZIP');
});
