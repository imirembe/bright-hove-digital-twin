import test from 'node:test';
import assert from 'node:assert/strict';
import {distanceToGeometry,nearbyItems,nearbyBounds,locationErrorLabel,validCoordinate} from '../lib/nearby.ts';
import {matchesMapFilter} from '../lib/map-filters.ts';
const origin={kind:'device',coordinates:[-.14,50.83]};
const item=(id,lon,lat)=>({id,title:id,kind:'activity',geometry:{type:'Point',coordinates:[lon,lat]}});
test('nearby results are ordered by physical proximity and never invent a point for unmapped records',()=>{
 const result=nearbyItems([item('far',-.20,50.83),item('near',-.141,50.83),item('middle',-.15,50.83),{id:'unmapped',title:'unmapped',geometry:null}],origin);
 assert.deepEqual(result.items.map(i=>i.id),['near','middle']);assert.equal(result.fallback,false);assert.ok(result.items.every(i=>Number.isFinite(i.distanceM)&&i.distanceLabel));
 const empty=nearbyItems([item('far',-.20,50.83)],origin);assert.equal(empty.fallback,true);assert.equal(empty.items[0].id,'far');assert.ok(empty.items[0].distanceM>2000);
});
test('parks are nearby when the user is inside them; holes and closest line edges are handled',()=>{
 const park={type:'Polygon',coordinates:[[[-.16,50.82],[-.12,50.82],[-.12,50.84],[-.16,50.84],[-.16,50.82]]]};
 assert.equal(distanceToGeometry(origin.coordinates,park),0);
 const hole=[[-.145,50.825],[-.135,50.825],[-.135,50.835],[-.145,50.835],[-.145,50.825]];
 assert.ok(distanceToGeometry(origin.coordinates,{...park,coordinates:[...park.coordinates,hole]})>300);
 const line={type:'LineString',coordinates:[[-.16,50.831],[-.12,50.831]]};assert.ok(distanceToGeometry(origin.coordinates,line)>100&&distanceToGeometry(origin.coordinates,line)<120);
 assert.equal(distanceToGeometry(origin.coordinates,{type:'GeometryCollection',geometries:[park,line]}),0);
});
test('location validation and fallback labels do not imply permission or a precise position',()=>{
 assert.equal(validCoordinate([-.14,50.83]),true);for(const value of [[NaN,50.83],[400,50.83],[0,100],null])assert.equal(validCoordinate(value),false);
 assert.equal(distanceToGeometry(origin.coordinates,{type:'Point',coordinates:[NaN,0]}),Infinity);assert.equal(distanceToGeometry(origin.coordinates,null),Infinity);
 assert.match(locationErrorLabel(1),/access is off/);assert.match(locationErrorLabel(3),/timed out/);
 const bounds=nearbyBounds(origin);assert.ok(bounds[0]<-.14&&bounds[2]>-.14&&bounds[1]<50.83&&bounds[3]>50.83);
});
test('the existing For you category can include nearby parks and workspaces without widening other categories',()=>{
 const park={kind:'nature',layerId:'parks'},workspace={kind:'place',serviceType:'cowork'},bus={kind:'travel',serviceType:'bus'};
 assert.equal(matchesMapFilter(park,{type:'all'}),false);assert.equal(matchesMapFilter(workspace,{type:'all'}),false);
 assert.equal(matchesMapFilter(park,{type:'all',nearby:true}),true);assert.equal(matchesMapFilter(workspace,{type:'all',nearby:true}),true);assert.equal(matchesMapFilter(bus,{type:'all',nearby:true}),false);
 assert.equal(matchesMapFilter(park,{type:'interest',id:'event'}),false);
});
