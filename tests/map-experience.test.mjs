import test from 'node:test';
import assert from 'node:assert/strict';
import {transitionVehicleReports,usefulForDecision} from '../lib/map-experience.ts';
const bus=(x,at='2026-12-10T09:00:00Z',id='BHBC:1')=>({type:'Feature',geometry:{type:'Point',coordinates:[x,50.83]},properties:{id,observedAt:at}});

test('vehicle animation is bounded between received positions and finishes at the exact report',()=>{
 const previous=[bus(-.14)],next=[bus(-.139,'2026-12-10T09:01:00Z')];
 assert.deepEqual(transitionVehicleReports(previous,next,0)[0].geometry.coordinates,previous[0].geometry.coordinates);
 const middle=transitionVehicleReports(previous,next,.5)[0].geometry.coordinates[0];assert.ok(middle>-.14&&middle<-.139);
 assert.strictEqual(transitionVehicleReports(previous,next,1),next);assert.strictEqual(transitionVehicleReports(previous,next,2),next);
 assert.deepEqual(next[0].geometry.coordinates,[-.139,50.83],'rendering must not mutate the source report');
});
test('unreported movement, long gaps, large jumps, new identities and jitter are never animated',()=>{
 const previous=[bus(-.14)];
 for(const next of [[bus(-.139)],[bus(-.139,'2026-12-10T09:05:00Z')],[bus(-.12,'2026-12-10T09:01:00Z')],[bus(-.139,'2026-12-10T09:01:00Z','BHBC:2')],[bus(-.140001,'2026-12-10T09:01:00Z')]])assert.deepEqual(transitionVehicleReports(previous,next,.2),next);
});
test('quick decisions omit only verified ended events, retaining unknown ends and news',()=>{
 const now=new Date('2026-12-10T09:00:00Z'),event={kind:'event',endsAt:'2026-12-10T08:00:00Z'};
 assert.equal(usefulForDecision(event,now),false);assert.equal(usefulForDecision(event,now,true),true);
 assert.equal(usefulForDecision({...event,endsAt:null},now),true);assert.equal(usefulForDecision({...event,endsAt:'unknown'},now),true);
 assert.equal(usefulForDecision({...event,endsAt:'2026-12-10T10:00:00Z'},now),true);assert.equal(usefulForDecision({...event,kind:'news'},now),true);
});
