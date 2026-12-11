import test from "node:test";
import assert from "node:assert/strict";
import {changedVehicleIds} from "../lib/vehicle-updates.ts";
const bus=(id,position,observedAt)=>({type:"Feature",geometry:{type:"Point",coordinates:position},properties:{id,observedAt}});
test("bus tracking compares measured reports rather than inventing continuous movement",()=>{
  const first=[bus("moving",[-.14,50.83],"2026-12-09T19:00:00Z"),bus("stopped",[-.15,50.84],"2026-12-09T19:00:00Z")];
  const next=[bus("moving",[-.139,50.831],"2026-12-09T19:01:00Z"),bus("stopped",[-.15,50.84],"2026-12-09T19:01:00Z"),bus("new",[-.12,50.82],"2026-12-09T19:01:00Z")];
  assert.deepEqual(changedVehicleIds(first,next),["moving"]);
});
test("unchanged, old, out-of-order and jittering bus reports do not imply movement",()=>{
  const original=[bus("one",[-.14,50.83],"2026-12-09T19:00:00Z")];
  assert.deepEqual(changedVehicleIds(original,[bus("one",[-.139,50.831],"2026-12-09T18:59:00Z")]),[]);
  assert.deepEqual(changedVehicleIds(original,[bus("one",[-.139,50.831],"2026-12-09T19:20:00Z")]),[]);
  assert.deepEqual(changedVehicleIds(original,[bus("one",[-.139999,50.830001],"2026-12-09T19:01:00Z")]),[]);
});
