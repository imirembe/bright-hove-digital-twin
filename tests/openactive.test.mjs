import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {collectGoodGym,normalizeGoodGym} from '../lib/openactive.ts';
const initial=JSON.parse(fs.readFileSync(new URL('../data/map/initial.json',import.meta.url))),snapshot=JSON.parse(fs.readFileSync(new URL('../data/map/openactive-activities-expansion.json',import.meta.url))),source=snapshot.sources.find(s=>s.id==='goodgym-openactive');
const root=source.feedUrl,next=root+'?afterId=2&afterTimestamp=3',checked='2026-12-10T18:30:00Z';
function record(id=3,overrides={}){return {id,modified:1796920000,state:'updated',data:{'@type':'Event',name:'Volunteer session',id:'https://www.goodgym.org/v3/sessions/session-'+id,startDate:'2026-12-14T18:00:00Z',endDate:'2026-12-14T20:00:00Z',location:{name:'Local venue',geo:{longitude:-0.14,latitude:50.83}},offers:[{price:0,priceCurrency:'GBP'}],ageRange:{minValue:18},...overrides}};}
test('a complete RPDE walk applies updates and deletions, rejects off-domain or unfinished cursors',async()=>{
 const called=[],pages=new Map([[root,{items:[record(1),record(2)],next}],[next,{items:[{id:1,state:'deleted',modified:1796920001},record(2,{name:'Revised'})],next:next+'&last=1'}],[next+'&last=1',{items:[]}] ]);
 const results=await collectGoodGym(async url=>{called.push(url);return pages.get(url);});assert.equal(called.length,3);assert.equal(results.length,1);assert.equal(results[0].data.name,'Revised');
 await assert.rejects(collectGoodGym(async()=>({items:[record()],next:'https://example.com/api/openactive/events'})),/cursor/);
 await assert.rejects(collectGoodGym(async()=>({items:[record()],next:root})),/repeated/);
 let n=0;await assert.rejects(collectGoodGym(async()=>({items:[record()],next:root+'?page='+(++n)})),/bounded/);
});
test('normalization requires an actual local venue, dates and source link, and does not turn contradictory prices into free entry',()=>{
 const fixtures=[record(),record(4,{location:{name:'London',geo:{longitude:-0.12,latitude:51.5}}}),record(5,{eventStatus:'https://schema.org/EventCancelled'}),record(6,{startDate:'2026-12-09T18:00:00Z',endDate:null}),record(7,{description:'Meal £16.95, signup required'}),record(8,{offers:[]}),record(9,{location:{name:'City name only'}})];
 const items=normalizeGoodGym(fixtures,source,[],initial.boundary,checked);assert.equal(items.length,3);assert.equal(items[0].isFree,true);assert.equal(items.find(i=>i.id.endsWith(':7')).isFree,null);assert.equal(items.find(i=>i.id.endsWith(':8')).isFree,null);assert.ok(items.every(i=>i.geometry&&i.audience.includes('18+')));assert.ok(items.every(i=>!('description'in i)&&!('leader'in i)));
});
test('reviewed native price and multi-venue end-time corrections survive refresh of the same occurrence',()=>{
 const old=snapshot.items.find(i=>i.id.endsWith(':131102')),raw=record(131102,{startDate:old.startsAt,endDate:'2026-12-15T20:00:00Z',description:'Two-course meal £16.95; later choir outing'});raw.modified=Date.parse(old.sourceModifiedAt)/1000;
 const same=normalizeGoodGym([raw],source,snapshot.items,initial.boundary,checked)[0];assert.equal(same.price,16.95);assert.equal(same.isFree,false);assert.equal(same.endsAt,null);assert.equal(same.checkedAt,checked);assert.equal(same.title,old.title);
 raw.modified++;const revised=normalizeGoodGym([raw],source,snapshot.items,initial.boundary,checked)[0];assert.equal(revised.price,16.95);assert.equal(revised.isFree,false);assert.equal(revised.endsAt,null);
});
