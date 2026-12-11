import test from 'node:test';
import assert from 'node:assert/strict';
import {selectRoadworksWindow} from '../lib/map-relevance.ts';
import {specificMapSelection,isMeetup,bearingLabel} from '../lib/city-selection.ts';
import {matchesMapFilter} from '../lib/map-filters.ts';
import {iconColours,iconSvg,markerShape} from '../lib/map-icons.ts';
import {busItem} from '../lib/city-services.ts';
const now=new Date('2026-12-10T12:00:00Z');
const work=(id,start,end,state='planned')=>({id,title:id,startsAt:start,endsAt:end,roadworksState:state,sourceFresh:true,trafficCategory:'closure'});
const snapshot=items=>({items,active:[],planned:[],stale:[],dataAsOf:'2026-12-10T11:50:00Z',sourceFresh:true});
test('empty Today automatically presents next dated works while respecting restriction and source age',()=>{
 const data=snapshot([work('next','2026-12-11','2026-12-13'),work('later','2026-12-25','2026-12-26'),{...work('signals','2026-12-10','2026-12-12'),trafficCategory:'signals'}]);
 const result=selectRoadworksWindow(data,'today',now,undefined,'closure');assert.equal(result.kind,'next');assert.deepEqual(result.items.map(i=>i.id),['next']);assert.match(result.label,/11 Dec/);assert.equal(result.items[0].startsAt,'2026-12-11');
 data.sourceFresh=false;data.items=[];data.stale=[work('planned','2026-12-12','2026-12-12')];const delayed=selectRoadworksWindow(data,'today',now);assert.equal(delayed.kind,'next');assert.equal(delayed.items[0].sourceFresh,false);assert.match(delayed.note,/delayed/);
});
test('saved source cannot imply current ongoing work even if its original freshness flag was true',()=>{
 const data=snapshot([work('old-active','2026-12-09','2026-12-15','active')]);data.dataAsOf='2026-12-09T10:00:00Z';const r=selectRoadworksWindow(data,'today',now);assert.equal(r.kind,'saved');assert.equal(r.items[0].activeAtCheck,false);assert.equal(r.items[0].sourceFresh,false);
 assert.equal(selectRoadworksWindow(snapshot([]),'today',now).kind,'unavailable');
});
const feature=(id,geometry)=>({type:'Feature',geometry,properties:{id}});
const poly=(id,size)=>feature(id,{type:'Polygon',coordinates:[[[0,0],[size,0],[size,size],[0,size],[0,0]]]});
test('a park click selects one smallest clicked area, points keep only actual co-location',()=>{
 const park=poly('park',1),regional=poly('regional',20);assert.deepEqual(specificMapSelection([{properties:{id:'regional'}},{properties:{id:'park'}}],[regional,park]).map(f=>f.properties.id),['park']);
 const a=feature('a',{type:'Point',coordinates:[.1,.1]}),b=feature('b',{type:'Point',coordinates:[.1,.1]}),c=feature('c',{type:'Point',coordinates:[.11,.1]});assert.deepEqual(specificMapSelection([{properties:{id:'a'}},{properties:{id:'regional'}}],[regional,a,b,c]).map(f=>f.properties.id),['a','b']);
});
test('meetups are disjoint from activities and events, and parks omit regional designations',()=>{
 const meetup={kind:'activity',title:'Weekly knitting meetup',tags:[]};assert.ok(isMeetup(meetup));assert.ok(matchesMapFilter(meetup,{type:'service',id:'community'}));assert.equal(matchesMapFilter(meetup,{type:'interest',id:'activity'}),false);
 const exhibition={kind:'activity',title:'Community art exhibition',tags:[]};assert.equal(isMeetup(exhibition),false);assert.equal(matchesMapFilter({kind:'nature',layerId:'nature-improvement-areas'},{type:'interest',id:'nature'}),false);assert.ok(matchesMapFilter({kind:'nature',layerId:'parks'},{type:'interest',id:'nature'}));
});
test('warnings, closures, meetups, swim and buses use distinct silhouettes; bus direction is preserved',()=>{
 assert.equal(new Set(['alert','closure','meetup','swim','bus','activity','event'].map(markerShape)).size,7);assert.equal(iconColours.alert,'#d12c32');assert.match(iconSvg('alert'),/M20 2 39 36H1Z/);
 const item=busItem({properties:{id:'x',route:'25',bearing:281,destination:'Universities',direction:'inbound'},geometry:{type:'Point',coordinates:[0,0]}});assert.equal(item.bearing,281);assert.equal(item.destination,'Universities');assert.equal(item.direction,'inbound');assert.equal(bearingLabel(item.bearing),'W');assert.equal(bearingLabel(null),null);
});
