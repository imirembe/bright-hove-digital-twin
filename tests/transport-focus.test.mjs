import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {cityVehicleReports,vehicleDisplay,busItemsAtHits} from '../lib/map-vehicles.ts';
import {selectTravelUpdates} from '../lib/travel-updates.ts';
const now=new Date('2026-12-10T12:00:00Z');
const bus=(id,route,at='2026-12-10T11:59:00Z')=>({type:'Feature',geometry:{type:'Point',coordinates:[-.14,50.83]},properties:{id,route,operatorRef:'BHBC',observedAt:at}});
test('selecting a bus highlights its entire operator/route and leaves other buses normal',()=>{
 const features=[bus('selected','7'),bus('same-route','7'),bus('other-route','25'),{...bus('other-operator','7'),properties:{...bus('other-operator','7').properties,operatorRef:'COMT'}}],snapshot={features:{type:'FeatureCollection',features}},boundary={features:[{geometry:{type:'Polygon',coordinates:[[[-.3,50.79],[.1,50.79],[.1,50.93],[-.3,50.93],[-.3,50.79]]]}}]};
 const fleet=cityVehicleReports(snapshot,boundary,now),shown=vehicleDisplay(fleet,'selected');assert.equal(fleet.length,4);assert.deepEqual(shown.focused.map(f=>f.properties.id),['selected']);assert.deepEqual(shown.route.map(f=>f.properties.id),['same-route']);assert.deepEqual(shown.normal.map(f=>f.properties.id),['other-route','other-operator']);assert.equal(new Set([...shown.normal,...shown.route,...shown.focused].map(f=>f.properties.id)).size,4);assert.strictEqual(shown.focused[0],features[0]);
 const switched=vehicleDisplay(fleet,'other-route');assert.equal(switched.focused[0].properties.route,'25');assert.equal(switched.route.length,0);assert.deepEqual(switched.normal.map(f=>f.properties.id),['selected','same-route','other-operator']);
 const reset=vehicleDisplay(fleet);assert.deepEqual(reset.normal,fleet);assert.equal(reset.route.length,0);assert.equal(vehicleDisplay(fleet,'gone').normal.length,4);
 snapshot.features.features.push(bus('expired','7','2026-12-10T11:00:00Z'));assert.equal(cityVehicleReports(snapshot,boundary,now).length,4,'only expired reports disappear');
});
test('combined travel view contains alerts and upcoming road plans without relabelling future dates',()=>{
 const works={items:[],active:[],planned:[{id:'road',kind:'travel',title:'Future closure',roadworksState:'planned',trafficCategory:'closure',startsAt:'2026-12-12',endsAt:'2026-12-14'}],stale:[],dataAsOf:'2026-12-10T11:50:00Z',sourceFresh:true};
 const alert={id:'alert',kind:'alert',title:'Flood warning',checkedAt:'2026-12-10T11:59:00Z',sourceUrl:'https://example.org/alert',tags:[]};const result=selectTravelUpdates(works,[alert,{...alert,id:'expired',checkedAt:'2026-12-09T11:00:00Z'}],'today',now);assert.equal(result.works.kind,'next');assert.deepEqual(result.items.map(i=>i.id),['alert','road']);assert.equal(result.items[1].startsAt,'2026-12-12');
});

test('a bus remains selectable where its marker overlaps a scheduled stop',()=>{
 const hits=[{properties:{id:'stop'}},{properties:{id:'bus52'}}],items=[{id:'stop',serviceType:'bus-stop'},{id:'bus52',serviceType:'bus',route:'52',operatorRef:'COMT'}];
 assert.deepEqual(busItemsAtHits(hits,items).map(i=>i.id),['bus52']);
});
