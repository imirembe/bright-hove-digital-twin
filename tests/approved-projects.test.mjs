import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync(new URL('../data/map/approved-projects.json',import.meta.url))),all=JSON.parse(fs.readFileSync(new URL('../data/map/snapshot.json',import.meta.url))).features.features;
test('approved future projects have distinct approval and dated pre-construction evidence, with native site points',()=>{
 assert.equal(data.items.length,3);assert.equal(new Set(data.items.map(i=>i.id)).size,3);
 for(const item of data.items){assert.equal(item.kind,'project');assert.equal(item.approvedProject,true);assert.ok(!item.projectId,'these locations must not inherit resident finance totals');assert.equal(item.actualStart,null);assert.equal(item.actualCompletion,null);assert.ok(Date.parse(item.approvalAt)<=Date.parse(item.statusAsOf));assert.ok(Date.parse(item.statusAsOf)<=Date.parse(data.checkedAt));assert.ok(item.evidence.some(e=>e.type==='approval'&&e.url===item.approvalSourceUrl));assert.ok(item.evidence.some(e=>e.type==='delivery'&&e.url===item.statusSourceUrl));const source=all.find(f=>f.properties.sourceUrl===item.locationSourceUrl);assert.ok(source);assert.deepEqual(item.geometry,source.geometry);assert.equal(item.geometry.type,'Point');}
});
test('uncertain budgets, draft decisions and old forecasts are not promoted to construction promises',()=>{
 const pool=data.items.find(i=>i.id.endsWith('withdean-community-pool')),gas=data.items.find(i=>i.id.endsWith('brighton-gasworks')),oak=data.items.find(i=>i.id.endsWith('oakley-house'));
 assert.equal(pool.decisionUpdatePending,true);assert.doesNotMatch(pool.statusLabel,/budget decision pending|underway/i);assert.equal(pool.plannedStart,null);assert.equal(gas.deliveryStatus,'paused');assert.equal(gas.plannedStart,null);assert.match(gas.programmeNote,/demolition\/remediation/);assert.equal(oak.deliveryStatus,'pre-construction');assert.match(oak.limitations.join(' '),/23 flats.*20 flats/);assert.ok(data.items.every(i=>!i.budgetTotal&&!i.actualSpent));
});
