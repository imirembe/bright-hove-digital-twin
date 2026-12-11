import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {expandedDiscovery} from '../lib/discovery-expansion.ts';
import {matchesTime} from '../lib/discovery.ts';
import {matchesMapFilter} from '../lib/map-filters.ts';
import {interestKinds} from '../lib/map-icons.ts';
const base=JSON.parse(fs.readFileSync(new URL('../data/map/discovery.json',import.meta.url))),expanded=expandedDiscovery(base);
test('verified event expansion is included once, preserves unknown ends and adds mapped current/forthcoming sessions',()=>{
 const original=new Set(base.items.map(i=>i.id)),added=expanded.items.filter(i=>!original.has(i.id));assert.ok(added.length>=36);assert.ok(added.every(i=>i.geometry?.type==='Point'&&i.sourceUrl&&i.checkedAt&&interestKinds.includes(i.kind)));assert.ok(added.some(i=>matchesTime(i,'today',new Date('2026-12-10T17:00:00Z'))));
 assert.equal(new Set(expanded.items.map(i=>i.id)).size,expanded.items.length);assert.equal(expandedDiscovery(expanded).items.length,expanded.items.length);assert.equal(new Set(expanded.sources.map(s=>s.id)).size,expanded.sources.length);
 assert.equal(added.find(i=>i.title.startsWith('Paddy Young')).endsAt,null);
 assert.equal(added.find(i=>i.sourceId==='brighton-ceilidh-calendar').locationSourceUrl,'https://ratings.food.gov.uk/business/1152126');
});
test('social discoveries preserve original links and keep meetups separate from activities and performances',()=>{
 const social=expanded.items.filter(i=>i.socialDiscoveryMode);assert.equal(social.length,6);
 const meetups=social.filter(i=>matchesMapFilter(i,{type:'service',id:'community'}));assert.equal(meetups.length,2);
 for(const i of meetups){assert.equal(matchesMapFilter(i,{type:'interest',id:'activity'}),false);assert.equal(matchesMapFilter(i,{type:'interest',id:'event'}),false);assert.equal(i.markerIcon,'meetup');}
 assert.ok(social.every(i=>i.socialSourceUrl&&i.nativeOccurrenceVerified&&i.socialPostUrl===null));
 const volunteers=social.find(i=>i.sourceId==='bhfood-social-discovery');assert.match(volunteers.summary,/volunteer|monitor/i);assert.match(volunteers.audience,/volunteer|monitor/i);
});
test('source-checked occurrence dates override broad programme ranges and stale boilerplate times',()=>{
 const garden=expanded.items.filter(i=>i.sourceId==='one-garden-official-expansion');assert.equal(garden.length,3);for(const i of garden){assert.match(i.startsAt,/T12:00:00Z$/);assert.match(i.endsAt,/T17:30:00Z$/);assert.equal(i.isFree,true);}
 const teas=expanded.items.filter(i=>i.id.includes('christmas-regency-cream-tea'));assert.equal(teas.length,2);assert.ok(teas.every(i=>i.startsAt.startsWith('2026-12-15')&&i.endsAt===null));
 const stories=expanded.items.filter(i=>i.id.includes('storytime-father-christmas'));assert.equal(stories.length,2);assert.ok(stories.every(i=>i.datePrecision==='day'&&i.endsAt===null));
});
